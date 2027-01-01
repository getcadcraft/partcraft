/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch3d-ui.js — drawing and relating a sketch in space, over the 3D view (MW.1469; the model and solver: sketch3d.js).
 *
 * The left button draws and picks; the other buttons still turn and move the view. While drawing, the pointer snaps to the
 * sketch's own points, then the model's corners, reference points and the origin, then edge middles, then the direction of an
 * axis from the last point (drawn in that axis's color), and otherwise it lands on the chosen plane. Unless another is chosen,
 * that is the base plane facing the view through the last point (MW.1566): square to the X, Y or Z direction closest to the view.
 * Alt switches snapping off, as in the 2D sketch, and then lands on the plane exactly facing the view. A number typed while a line is pending is
 * its length. Every action is one undo step here; Finish adds or changes one step of the part.
 *
 * Splines (MW.1492): the Spline tool takes control points click by click; double-click or Enter ends, a click on the first
 * point closes, Backspace takes the last one back. The control polygon is dashed, and a side of it is picked and related like a
 * line. A right-click on a side (or the button) adds a control point there.
 *
 * Arcs and circles (MW.1509): an arc takes three clicks (start, end, a point it passes through), a circle its center and then its
 * radius on the chosen plane (clicked or typed). New points snap to their centers, ends and quarter points.
 *
 * Blends (MW.1734): the Blend tool takes two clicks, each on a line, arc or open spline near the end to leave from. Each blend has
 * a row in the list with the continuity (G0 to G4) and the bulge at each of its ends.
 *
 * Intersection curves (ORS4.25): the Intersection tool has a first side (a plane from the list, or the face clicked first) and
 * makes the curves in which every further face clicked meets it (face-meet.js, on the body as the page shows it; the engines make
 * them again at every rebuild).
 */
import { t } from './i18n.js';
import * as S from './sketch3d.js';
import * as PR from './params.js';   // MW.1697: equations in a dimension's box
import * as PP from './params-part.js';
import { parse, compute } from './expr.js';
import { DIAMETER, diameterText, stripDiameter } from './diameter.js';
import { tw } from './s3d-dim-words.js';
import * as P from './part.js';
import * as V from './vec.js';
import * as A from './sketch3d-arc.js';
import { itemWords } from './part-notes.js';
import { nw } from './note-s3d-words.js';
import { planeFrame } from './kernel.js';
import { edgeRef, faceRef, findFace } from './brep.js';
import { meet, faceIn, planeSide, surfaceOf, MeetError } from './face-meet.js';   // ORS4.25

const SVG = 'http://www.w3.org/2000/svg';
const SNAP = 9;   // pixels
const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const AXIS_COLOR = ['var(--layer-red, #c0392b)', 'var(--layer-green, #2e9e5b)', 'var(--layer-blue, #2f6fd6)'];
const AXIS_TYPE = ['alongx', 'alongy', 'alongz'];
const BASE_OF_AXIS = ['right', 'top', 'front'];   // the base plane square to X, Y, Z
const LOOSE = ['free', 'base', 'plane', 'axis'];   // snaps that catch nothing drawn or modeled
const REL = ['coincident', 'fixed', 'alongx', 'alongy', 'alongz', 'parallel', 'perpendicular', 'equal', 'midpoint', 'online', 'onplane', 'tangentend'];
const CURVE_REL = ['oncurve', 'tangent', 'equalradius', 'concentric', 'normalx', 'normaly', 'normalz'];   // shown when an arc or a circle is picked
const fmt = (v) => String(+Number(v).toFixed(3));
const dist = (a, b) => V.len(V.sub(a, b));

export function mountSketch3d(ctx) {
  const { ST, ui, status, commit, renderAll, nameFeatures, flatFaceRef } = ctx;
  let S3 = null;   // the open sketch, or null
  const host = ui.gl.parentElement;
  const h = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (k === 'dataset') Object.assign(e.dataset, v); else if (k === 'style') e.style.cssText = v; else if (v !== undefined) e[k] = v; }
    e.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  };
  const svg = (tag, attrs) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

  // ---------------------------------------------------------------- screen and space
  const rect = () => ui.gl.getBoundingClientRect();
  const vec3 = (p) => new (ST.view.camera.position.constructor)(p[0], p[1], p[2]);
  function screen(p) {
    const r = rect(), v = vec3(p).project(ST.view.camera);
    return [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height, v.z];
  }
  function ray(x, y) {
    const r = rect(), nx = x / r.width * 2 - 1, ny = 1 - y / r.height * 2, cam = ST.view.camera;
    const a = vec3([0, 0, 0]).set(nx, ny, -0.5).unproject(cam), b = vec3([0, 0, 0]).set(nx, ny, 0.5).unproject(cam);
    const o = [a.x, a.y, a.z];
    return { o, d: V.norm(V.sub([b.x, b.y, b.z], o)) };
  }
  const viewNormal = () => { const d = ST.view.camera.getWorldDirection(vec3([0, 0, 0])); return [d.x, d.y, d.z]; };
  function onPlane(x, y, o, n) {
    const r = ray(x, y), den = V.dot(r.d, n);
    if (Math.abs(den) < 1e-6) return null;
    return V.add(r.o, V.mul(r.d, V.dot(V.sub(o, r.o), n) / den));
  }
  /** The point of the line p0 + s·u nearest the pointer's ray. */
  function onLine(x, y, p0, u) {
    const r = ray(x, y), w = V.sub(p0, r.o), b = V.dot(u, r.d), den = 1 - b * b;
    if (den < 1e-4) return null;   // the axis points at the eye
    const s = (b * V.dot(r.d, w) - V.dot(u, w)) / den;
    return V.add(p0, V.mul(u, s));
  }

  // ---------------------------------------------------------------- planes and model references
  const planeChoices = () => [['base', t('s3d.plane.base')], ['view', t('s3d.plane.exact')], ['front', V.PLANE_NAMES.front], ['top', V.PLANE_NAMES.top], ['right', V.PLANE_NAMES.right],
    ...before().filter((f) => f.type === 'plane' && ST.regen?.refGeom?.get(f.id)).map((f) => ['ref:' + f.id, f.name])];
  const planeRef = (v) => (v === 'view' || v === 'base' ? null : v.startsWith('ref:') ? { kind: 'ref', feature: v.slice(4) } : { kind: 'base', name: v });
  function planeFrameOf(ref) {
    if (!ref) return null;
    if (ref.kind === 'ref') return ST.regen?.refGeom?.get(ref.feature)?.frame || null;
    return V.BASE_PLANES[ref.name];
  }
  /** The steps before the one being drawn: only their edges and points can be held to. */
  const before = () => { const all = ST.part.features; const k = S3?.id ? all.findIndex((f) => f.id === S3.id) : P.builtCount(ST.part); return all.slice(0, k < 0 ? all.length : k); };
  function references() {
    const ok = new Set(before().map((f) => f.id)), out = [], seen = new Set();
    const add = (p, bind, kind) => { const key = kind + p.map((v) => v.toFixed(5)).join(); if (!seen.has(key)) { seen.add(key); out.push({ p, bind, kind }); } };
    add([0, 0, 0], { kind: 'origin' }, 'origin');
    for (const f of before()) { const g = f.type === 'point' && ST.regen?.refGeom?.get(f.id); if (g?.p) add([...g.p], { kind: 'ref', feature: f.id }, 'ref'); }
    for (const e of ST.regen?.edges || []) {
      if (!e.a || !e.b) continue;
      const faces = e.faces?.length === 2 && e.faces.every((n) => nameFeatures(n).every((id) => ok.has(id))) ? e.faces : null;
      const at = (e.at || V.mul(V.add(e.a, e.b), 0.5)).map((v) => +v.toFixed(6));
      const bindTo = (kind, more) => (faces ? { kind, faces: [...faces], at, ...more } : undefined);
      if (dist(e.a, e.b) > 1e-7) for (const p of [e.a, e.b]) add([...p], bindTo('corner', { p: p.map((v) => +v.toFixed(6)) }), 'corner');
      if (e.type === 'line') add(V.mul(V.add(e.a, e.b), 0.5), bindTo('mid'), 'mid');
      else if (e.at && e.type === 'circle') add([...e.at], bindTo('mid'), 'mid');
    }
    return out;
  }

  /** The base direction facing the view, kept while the view turns until another is clearly closer (MW.1566). */
  const baseAxis = () => (S3.baseAxis = S.facingAxis(viewNormal(), S3.baseAxis));
  /** Where an empty-space click lands with "Base plane facing the view": the plane through `o` square to that direction. */
  function onBase(x, y, o) {
    const k = baseAxis(), p = onPlane(x, y, o, AXES[k]) || [...o];
    p[k] = o[k];   // exactly in the plane, not to the last bit of the ray
    return { p, kind: 'base', plane: BASE_OF_AXIS[k], o: [...o], k };
  }

  // ---------------------------------------------------------------- snapping
  /** → { p, kind: 'point'|'corner'|'ref'|'origin'|'mid'|'axis'|'plane'|'base'|'free', id?, bind?, axis?, plane?, o?, k?, start? } */
  function snapAt(x, y, alt, skip = null) {
    const last = S3.chain ? S.xyz(S.byId(S3.sk, S3.chain)) : S3.pending.at(-1)?.p || S3.arcPts.at(-1)?.p || null;
    const near = (list) => {
      let best = null;
      for (const c of list) {
        const s = screen(c.p), d = Math.hypot(s[0] - x, s[1] - y);
        if (d <= SNAP && (!best || d < best.d - 1 || (d < best.d + 1 && s[2] < best.z))) best = { ...c, d, z: s[2] };
      }
      return best;
    };
    if (!alt) {
      if (S3.pending.length > 2) { const first = near([{ ...S3.pending[0], close: true }]); if (first) return first; }
      const own = near(S3.sk.points.filter((p) => p.id !== skip && p.id !== S3.chain).map((p) => ({ p: S.xyz(p), kind: 'point', id: p.id })));
      if (own) return own;
      const quarter = near(S.curvesOf(S3.sk).flatMap((e) => { const g = S.curveGeometry(S3.sk, e.id); return A.quarters(g.c, g.n, g.r, g.a, g.b).map((p) => ({ p, kind: 'quarter', curve: e.id })); }));
      if (quarter) return quarter;
      const refs = S3.refs || (S3.refs = references());
      const hard = near(refs.filter((r) => r.kind !== 'mid'));
      if (hard) return hard;
      const mid = near(refs.filter((r) => r.kind === 'mid'));
      if (mid) return mid;
      if (last) {
        const p0 = last, s0 = screen(p0);
        let best = null;
        for (let k = 0; k < 3; k++) {
          const s1 = screen(V.add(p0, V.mul(AXES[k], 10 * ST.view.camera.position.distanceTo(vec3(p0)) / 1000 + 1)));
          const dx = s1[0] - s0[0], dy = s1[1] - s0[1], l = Math.hypot(dx, dy);
          if (l < 1e-6 || Math.hypot(x - s0[0], y - s0[1]) < SNAP) continue;
          const off = Math.abs((x - s0[0]) * dy - (y - s0[1]) * dx) / l;
          if (off <= SNAP && (!best || off < best.off)) { const p = onLine(x, y, p0, AXES[k]); if (p) best = { p, kind: 'axis', axis: k, off }; }
        }
        if (best) return best;
      }
    }
    const fr = planeFrameOf(planeRef(S3.plane));
    if (fr) { const p = onPlane(x, y, fr.o, fr.n); if (p) return { p, kind: 'plane' }; }
    const base = last || (S3.sk.points.length ? S.xyz(S3.sk.points.at(-1)) : [0, 0, 0]);
    if (S3.plane === 'base' && !alt) return { ...onBase(x, y, base), start: !last && !S3.sk.points.length };
    return { p: onPlane(x, y, base, viewNormal()) || base, kind: 'free' };
  }

  /** The sketch point for a snap: the one already there, else a new one (bound when the snap is a model reference). */
  function pointFor(sn) {
    if (sn.kind === 'point') return sn.id;
    const same = S3.sk.points.find((p) => dist(S.xyz(p), sn.p) < 1e-6);
    if (same) return same.id;
    const id = S.addPoint(S3.sk, sn.p, sn.bind);
    if (sn.kind === 'quarter') S.addConstraint(S3.sk, 'oncurve', [id, sn.curve]);
    return id;
  }

  // ---------------------------------------------------------------- actions
  const snapshot = () => JSON.stringify(S3.sk);
  function act(fn) {
    const was = snapshot();
    const r = fn();
    if (snapshot() === was) return r;
    S3.blendFrom = null;   // MW.1734: the end picked first may have moved or gone
    S3.undo.push(was); if (S3.undo.length > 200) S3.undo.shift();
    S3.redo.length = 0;
    solve();
    draw(); panel();
    return r;
  }
  /** An action that the model may refuse (mirror, patterns): the refusal is said in words and nothing changes. */
  function tryAct(fn) {
    try { act(() => { fn(); }); } catch (e) { if (!e.code) throw e; status(copyWords(e), true); return false; }
    if (S3.result?.conflicts.length) status(t('s3d.conflict', { n: S3.result.conflicts.length }), true);
    return true;
  }
  const copyWords = (e) => t('s3d.copy.err.' + e.code, e.data);
  function solve() { S3.result = S.solveSketch3d(S3.sk); return S3.result; }
  function step(from, to) {
    if (S3?.pending.length && from === 'undo') { S3.pending.pop(); hint(); draw(); return; }   // a spline being drawn gives up its last point first
    S3.pending = []; S3.arcPts = []; S3.ring = null; S3.blendFrom = null;
    if (!S3 || !S3[from].length) { status(from === 'undo' ? t('app.undo.nothing_undo') : t('app.undo.nothing_redo')); return; }
    S3[to].push(snapshot());
    S3.sk = JSON.parse(S3[from].pop());
    S3.chain = S3.chain && S.byId(S3.sk, S3.chain) ? S3.chain : null;
    S3.sel = new Set([...S3.sel].filter((id) => S.kindOf(S3.sk, id)));
    if (S3.form) S3.form.message = '';
    solve(); draw(); panel();
  }

  /** Place the next point of the chain at a snap; `length` (typed) sets how far along the snap's direction. */
  function place(sn, length = null) {
    act(() => {
      if (!S3.chain) { S3.chain = pointFor(sn); S3.sel.clear(); return; }
      const from = S.byId(S3.sk, S3.chain);
      let target = sn;
      if (length !== null) {
        const d = V.sub(sn.p, S.xyz(from)), l = V.len(d);
        if (l < 1e-9) return;
        target = { ...sn, kind: sn.kind === 'axis' || sn.kind === 'plane' ? sn.kind : 'free', bind: undefined, p: V.add(S.xyz(from), V.mul(d, length / l)) };
      }
      const to = pointFor(target);
      if (to === from.id) return;
      const line = S.addLine(S3.sk, from.id, to);
      if (target.kind === 'axis') S.addConstraint(S3.sk, AXIS_TYPE[target.axis], [line]);
      if (target.kind === 'plane') S.addConstraint(S3.sk, 'onplane', [to], { plane: planeRef(S3.plane), frame: { o: [...planeFrameOf(planeRef(S3.plane)).o], n: [...planeFrameOf(planeRef(S3.plane)).n] } });
      if (length !== null) S.addConstraint(S3.sk, 'distance', [line], { value: length });
      S3.chain = to;
    });
    draw(); panel();
  }
  const endChain = () => {
    if (!S3.chain) return false;
    const p = S3.chain;
    S3.chain = null;
    if (!S3.sk.lines.some((l) => l.a === p || l.b === p) && !(S3.sk.splines || []).some((c) => c.pts.includes(p)) && !S.curvesOf(S3.sk).some((c) => S.curvePointIds(c).includes(p))) { S.remove(S3.sk, [p]); solve(); }
    draw(); panel();
    return true;
  };

  /** The next control point of the spline being drawn, at a snap (typed `length`: that far along the snap's direction). */
  function splinePoint(sn, length = null) {
    const last = S3.pending.at(-1);
    if (sn.close && S3.pending.length > 2) { endSpline(true); return; }
    let next = sn;
    if (length !== null && last) {
      const d = V.sub(sn.p, last.p), l = V.len(d);
      if (l < 1e-9) return;
      next = { kind: sn.kind === 'axis' || sn.kind === 'plane' ? sn.kind : 'free', axis: sn.axis, p: V.add(last.p, V.mul(d, length / l)), length };
    }
    if (S3.pending.some((q) => dist(q.p, next.p) < 1e-6) || S3.pending.length >= S.SPLINE_MAX) return;
    S3.pending.push(next);
    S3.sel.clear();
    hint(); draw(); panel();
  }
  /** Make the spline of the points clicked (fewer than three: nothing). One undo step. → true when points were pending. */
  function endSpline(closed = false) {
    const list = S3.pending;
    if (!list.length) return false;
    S3.pending = []; S3.typed = '';
    if (list.length < S.SPLINE_MIN) { status(t('s3d.spline.short'), true); draw(); panel(); return true; }
    act(() => {
      const ids = list.map(pointFor), made = S.addSpline(S3.sk, ids, { closed });
      if (!made) return;
      list.forEach((sn, i) => {
        if (sn.kind === 'axis' && i) S.addConstraint(S3.sk, AXIS_TYPE[sn.axis], [S.sideId(made, i - 1)]);
        if (sn.kind === 'plane') { const ref = planeRef(S3.plane), fr = planeFrameOf(ref); if (fr) S.addConstraint(S3.sk, 'onplane', [ids[i]], { plane: ref, frame: { o: [...fr.o], n: [...fr.n] } }); }
        if (sn.length !== undefined && i) S.addConstraint(S3.sk, 'distance', [S.sideId(made, i - 1)], { value: sn.length });
      });
    });
    draw(); panel();
    return true;
  }
  // ---------------------------------------------------------------- arcs and circles (MW.1509)
  const chosenPlane = () => { const ref = planeRef(S3.plane), fr = planeFrameOf(ref); return fr ? { ref, frame: { o: [...fr.o], n: [...fr.n] } } : null; };
  const onIt = (pl, p) => Math.abs(V.dot(V.sub(p, pl.frame.o), pl.frame.n)) < 1e-6;
  /** The next click of an arc: start, end, then a point it passes through. */
  function arcClick(sn) {
    if (S3.arcPts.some((q) => dist(q.p, sn.p) < 1e-6)) return;
    S3.arcPts.push(sn);
    S3.sel.clear();
    if (S3.arcPts.length < 3) { hint(); draw(); panel(); return; }
    const [a, b, via] = S3.arcPts, g = A.through3(a.p, b.p, via.p);
    if (!g) { S3.arcPts.pop(); status(t('s3d.arc.in_line'), true); return; }
    S3.arcPts = [];
    act(() => {
      const ai = pointFor(a), bi = pointFor(b), ci = pointFor({ p: g.c, kind: 'free' });
      const made = S.addArc(S3.sk, ci, ai, bi, g.n);
      const pl = chosenPlane();
      if (made && pl && [a, b, via].every((q) => onIt(pl, q.p))) S.addConstraint(S3.sk, 'onplane', [made], { plane: pl.ref, frame: pl.frame });
    });
    draw(); panel();
  }
  /** The plane of a circle drawn now: the chosen one, the base plane facing the view, else exactly facing the view (and with Alt). */
  function ringPlane(alt) {
    const facing = viewNormal().map((v) => -v), chosen = chosenPlane();
    if (chosen) return { n: chosen.frame.n };
    if (S3.plane !== 'base' || alt) return { n: facing };
    const k = baseAxis();
    return { n: V.mul(AXES[k], facing[k] < 0 ? -1 : 1), k };
  }
  /** Where the radius of the circle being drawn is pointed at: in the circle's own plane. */
  function ringPoint(x, y, sn) {
    const c = S3.ring.sn.p, n = S3.ring.n;
    if (['point', 'corner', 'ref', 'origin', 'mid', 'quarter'].includes(sn.kind)) return V.sub(sn.p, V.mul(n, V.dot(V.sub(sn.p, c), n)));
    return onPlane(x, y, c, n);
  }
  function makeRing(r) {
    const { sn, n } = S3.ring;
    if (!(r > 1e-6)) return;
    S3.ring = null; S3.typed = ''; S3.hover = null;
    act(() => {
      const made = S.addCircle(S3.sk, pointFor(sn), r, n);
      const pl = chosenPlane();
      if (made && pl && onIt(pl, sn.p)) S.addConstraint(S3.sk, 'onplane', [made], { plane: pl.ref, frame: pl.frame });
    });
    draw(); panel();
  }
  function ringClick(x, y, sn, alt) {
    if (!S3.ring) { const pl = ringPlane(alt); S3.ring = { sn, n: V.norm(pl.n), k: pl.k, r: 0 }; S3.sel.clear(); hint(); draw(); panel(); return; }
    const typed = Number(S3.typed), p = ringPoint(x, y, sn);
    makeRing(typed > 0 ? typed : p ? dist(p, S3.ring.sn.p) : 0);
  }
  const isRound = (id) => ['arc', 'circle'].includes(S.kindOf(S3.sk, id));
  /** The points of an arc or a circle of the sketch, on the screen. */
  const roundPoints = (id) => S.curvePoints(S.curveNurbs(S3.sk, id));

  // ---------------------------------------------------------------- blends (MW.1734)
  /** A curve that has ends, as points along it from end 'a' to end 'b'. */
  function endedCurves() {
    const P = (id) => S.xyz(S.byId(S3.sk, id));
    return [...S3.sk.lines.map((l) => ({ id: l.id, pts: [P(l.a), P(l.b)] })),
      ...S.curvesOf(S3.sk).filter((c) => c.a).map((c) => ({ id: c.id, pts: roundPoints(c.id) })),
      ...(S3.sk.splines || []).filter((c) => !c.closed).map((c) => ({ id: c.id, pts: S.curvePoints(S.splineCurve(S3.sk, c)) }))];
  }
  /**
   * The end under the pointer → { curve, end, p } or null: the curve nearest the pointer, and of its two ends the one nearer
   * along it. Where two curves meet, a click a little way along one of them takes that one.
   */
  function endAt(x, y, not = null) {
    let best = null, near = SNAP;
    for (const c of endedCurves()) {
      if (c.id === not) continue;
      const q = c.pts.map(screen);
      let along = 0, hit = null;
      for (let i = 1; i < q.length; i++) {
        const a = q[i - 1], b = q[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
        const k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (l * l || 1)));
        const d = Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy);
        if (d <= near && (!hit || d < hit.d)) hit = { d, at: along + k * l };
        along += l;
      }
      if (!hit) continue;
      near = hit.d;
      const end = hit.at <= along / 2 ? 'a' : 'b';
      best = { curve: c.id, end, p: end === 'a' ? c.pts[0] : c.pts.at(-1) };
    }
    return best;
  }
  const blendTo = (to) => ({ id: '', from: S3.blendFrom, to, g: [2, 2], bulge: [1, 1] });
  /** The first click takes one end, the second the other; the new blend is left picked, its row ready to change. */
  function blendClick(x, y) {
    const hit = endAt(x, y, S3.blendFrom?.curve);
    if (!hit) { status(t('s3d.blend.click'), true); return; }
    S3.sel.clear();
    if (!S3.blendFrom) { S3.blendFrom = hit; hint(); draw(); panel(); return; }
    const from = S3.blendFrom;
    let made = null;
    act(() => { made = S.addBlend(S3.sk, from, hit); if (made) { S3.sel = new Set([made]); S3.blendFrom = null; } });
    if (!made) status(t('s3d.blend.refused'), true);
    hint(); draw(); panel();
  }
  /** A blend's row in the list: what it joins, then the continuity and the bulge at each end. */
  function blendRow(b) {
    const made = S.blendCurveOf(S3.sk, b), end = (e) => t(e.end === 'a' ? 's3d.blend.start_of' : 's3d.blend.end_of', { id: e.curve });
    const change = (key, i, v, box) => {
      const next = [...b[key]];
      next[i] = v;
      let done = null;
      act(() => { done = S.setBlend(S3.sk, b.id, { [key]: next }); });
      if (!done) status(t('s3d.bad_value'), true);
      if (box) box.value = fmt(b[key][i]);   // a bulge held at its limit changes nothing, so no redraw puts it right
    };
    const row = (i) => h('div', { className: 'd-flex gap-1 align-items-center flex-wrap' },
      h('span', { className: 'flex-grow-1' }, end(i ? b.to : b.from)),
      h('select', { className: 'form-select form-select-sm', style: 'width:8rem', ariaLabel: t('s3d.blend.match') + ' · ' + end(i ? b.to : b.from), dataset: { s3dBlend: b.id, s3dKey: 'g' + i },
        onchange: (e) => change('g', i, Number(e.target.value)) }, ...[0, 1, 2, 3, 4].map((k) => h('option', { value: String(k), selected: k === b.g[i] }, t('s3d.blend.g' + k)))),
      h('input', { type: 'number', step: 'any', min: String(S.BULGE_MIN), max: String(S.BULGE_MAX), value: fmt(b.bulge[i]), disabled: !b.g[i], className: 'form-control form-control-sm', style: 'width:4rem', title: t('s3d.blend.bulge'), ariaLabel: t('s3d.blend.bulge') + ' · ' + end(i ? b.to : b.from), dataset: { s3dBlend: b.id, s3dKey: 'bulge' + i },
        onchange: (e) => change('bulge', i, Number(e.target.value), e.target) }));
    return h('li', { className: 'border-top pt-1' + (made ? '' : ' text-danger'), dataset: { s3dBlendRow: b.id } },
      h('div', { className: 'd-flex gap-1 align-items-center' },
        h('button', { type: 'button', className: 'btn btn-link btn-sm p-0 flex-grow-1 text-start text-reset', onclick: () => { S3.sel = new Set([b.id]); draw(); panel(); } }, t('s3d.blend.name', { id: b.id })),
        h('button', { type: 'button', className: 'btn-close', style: 'font-size:.6rem', ariaLabel: t('s3d.blend.remove'), title: t('s3d.blend.remove'), onclick: () => { act(() => { S.remove(S3.sk, [b.id]); S3.sel.delete(b.id); }); } })),
      row(0), row(1), made ? null : h('div', {}, t('s3d.blend.not_made')));
  }

  // ---------------------------------------------------------------- intersection curves (ORS4.25)
  const NO_SOLID = ['sketch', 'sketch3d', 'plane', 'axis', 'point'];
  /** Do steps after this sketch work on the solid? Then the faces in the view are not those the sketch's curves are made from. */
  const laterSteps = () => !!S3.id && ST.part.features.slice(P.indexOf(ST.part, S3.id) + 1, P.builtCount(ST.part)).some((f) => !f.suppressed && !NO_SOLID.includes(f.type));
  /** The named face of the model under the pointer → its number in ST.regen.faces, or null. */
  function faceUnder(e) {
    const hit = ST.view.pickHits(e.clientX, e.clientY, { planes: false, edges: false }).find((k) => k.hit.kind === 'face')?.hit;
    const name = hit && !hit.inst && ST.regen?.faces?.[hit.face]?.name, ok = new Set(before().map((f) => f.id));
    return name && name !== '?' && nameFeatures(name).every((id) => ok.has(id)) ? hit.face : null;
  }
  const faceTris = (i) => { const of = ST.regen.mesh.triFace || ST.regen.triFace, tris = []; for (let k = 0; k < of.length; k++) if (of[k] === i) tris.push(k); return { tris }; };
  function firstSide(side) {
    S3.meetFirst = side;
    const i = side && !side.kind ? findFace(ST.regen.faces, side) : -1;
    ST.view.setHighlight(i < 0 ? null : faceTris(i));
    hint(); draw(); panel();
  }
  /** Out of the tool: its first side and its lit faces go. */
  function leaveMeet() {
    if (S3.tool !== 'meet') return;
    S3.meetFirst = S3.meetHover = null;
    ST.view.setHighlight(null); ST.view.setHover(null);
  }
  const sideName = (s) => (s.kind ? planeChoices().find(([v]) => v === (s.kind === 'ref' ? 'ref:' + s.feature : s.name))?.[1] || P.featureById(ST.part, s.feature)?.name || '' : t('s3d.meet.face_of', { name: P.featureById(ST.part, nameFeatures(s.name)[0])?.name || s.name }));
  function meetClick(e) {
    if (laterSteps()) { status(t('s3d.meet.later'), true); return; }
    const i = faceUnder(e);
    if (i === null) { status(t('s3d.meet.click'), true); return; }
    const ref = faceRef(ST.regen.faces[i]), first = S3.meetFirst;
    let made = null;
    try {
      if (!surfaceOf(ST.regen.faces[i])) throw new MeetError('freeform');
      if (!first) { firstSide(ref); return; }
      const flat = first.kind && planeFrameOf(first), k = first.kind ? (flat ? 0 : -1) : findFace(ST.regen.faces, first);
      if (k < 0) { firstSide(null); throw new MeetError('gone'); }
      const found = meet(flat ? planeSide(flat) : faceIn(ST.regen, k), faceIn(ST.regen, i));
      act(() => { made = S.addMeets(S3.sk, [first, ref], found); if (made?.length) S3.sel = new Set(made); });
    } catch (x) { if (!(x instanceof MeetError)) throw x; status(t('s3d.meet.err.' + x.why), true); return; }
    status(!made ? t('s3d.meet.full') : made.length ? t('s3d.meet.added', { n: made.length }) : t('s3d.meet.there'), !made?.length);
  }
  /** The tool's own line in the panel: the plane or the face every next face is crossed with. */
  function meetCard() {
    if (S3.tool !== 'meet') return '';
    const f = S3.meetFirst, now = !f ? '' : !f.kind ? 'face' : f.kind === 'ref' ? 'ref:' + f.feature : f.name;
    return h('label', { className: 'd-flex gap-1 align-items-center' }, t('s3d.meet.first'),
      h('select', { className: 'form-select form-select-sm', dataset: { s3dMeetFirst: '' }, onchange: (e) => firstSide(e.target.value ? planeRef(e.target.value) : null) },
        ...[['', t('s3d.meet.face')], ...(now === 'face' ? [['face', sideName(f)]] : []), ...planeChoices().filter(([v]) => planeRef(v))].map(([v, l]) => h('option', { value: v, selected: v === now }, l))));
  }
  const meetRow = (m) => h('li', { className: 'border-top pt-1 d-flex gap-1 align-items-center', dataset: { s3dMeetRow: m.id } },
    h('button', { type: 'button', className: 'btn btn-link btn-sm p-0 flex-grow-1 text-start text-reset', onclick: () => { S3.sel = new Set([m.id]); draw(); panel(); } }, t('s3d.meet.name', { id: m.id, a: sideName(m.of[0]), b: sideName(m.of[1]) })),
    h('button', { type: 'button', className: 'btn-close', style: 'font-size:.6rem', ariaLabel: t('s3d.meet.remove'), title: t('s3d.meet.remove'), onclick: () => { act(() => { S.remove(S3.sk, [m.id]); S3.sel.delete(m.id); }); } }));

  const curveId = (id) => S.sideOf(S3.sk, id)?.spline.id || (S.kindOf(S3.sk, id) === 'spline' ? id : null);
  const pickedSide = () => { const list = [...S3.sel]; return list.length === 1 && S.kindOf(S3.sk, list[0]) === 'side' ? list[0] : null; };
  function insertOn(side) {
    if (!side) return;
    try {
      let made = null;
      act(() => { made = S.insertControl(S3.sk, side); if (made) S3.sel = new Set([made.id]); });
      draw(); panel();
      if (!made) status(t('s3d.spline.full'), true); else status(made.dropped ? t('s3d.spline.inserted_dropped', { n: made.dropped }) : t('s3d.spline.inserted'), !!made.dropped);
    } catch (e) { if (!e.code) throw e; status(t('s3d.spline.copy'), true); }
  }
  function togglePolygon() {
    const ids = [...new Set([...S3.sel].map(curveId).filter(Boolean))];
    if (!ids.length) return;
    act(() => {
      const hide = !ids.every((id) => S.byId(S3.sk, id).nopoly);
      for (const id of ids) { const c = S.byId(S3.sk, id); if (hide) c.nopoly = true; else delete c.nopoly; }
      S.syncCopies(S3.sk);
      if (hide) S3.sel = new Set(ids);   // a hidden side cannot stay picked
    });
    draw(); panel();
  }

  function relate(type) {
    const extra = {};
    if (type === 'onplane') {
      const ref = planeRef(S3.plane), fr = planeFrameOf(ref);
      if (!fr) { status(t('s3d.pick_plane_first'), true); return; }
      Object.assign(extra, { plane: ref, frame: { o: [...fr.o], n: [...fr.n] } });
    }
    act(() => S.addConstraint(S3.sk, type, [...S3.sel], extra));
    if (S3.result?.conflicts.length) status(t('s3d.conflict', { n: S3.result.conflicts.length }), true);
  }
  /** What Dimension would make of the picked things; an arc or circle takes the kind chosen beside the box (MW.1697). */
  const dimensionKind = () => {
    const sel = [...S3.sel], line = ['angle', 'distance'].find((k) => S.matchRefs(S3.sk, k, sel));
    const round = !line && S.matchRefs(S3.sk, 'radius', sel);
    if (!round) { S3.kindFor = null; return line || null; }
    if (S3.kindFor !== round[0] || !S.roundKinds(S3.sk, round[0]).includes(S3.kind)) { S3.kindFor = round[0]; S3.kind = S.defaultRoundKind(S3.sk, round[0]); }
    return S3.kind;
  };
  /** The text of a dimension box: a number, or an equation with parameters. → { value, expr: string | null } or null (said). */
  function readValue(text, type) {
    const s = (type === 'diameter' ? stripDiameter(text) : String(text)).trim().replace(/^=\s*/, '');
    if (!s) { status(t('s3d.bad_value'), true); return null; }
    if (Number.isFinite(Number(s))) return { value: Number(s), expr: null };
    const values = ST.part.params ? PR.evaluateVars(ST.part.params).values : new Map();
    const r = compute(s, values);
    if (!r.ok) { status(tw('s3d.dim.bad_equation', { why: r.error }), true); return null; }
    return { value: r.value, expr: parse(s, [...values.keys()]).uses?.length ? s : null };
  }
  const refused = (type) => status(S.ROUND_DIMS.includes(type) ? tw('s3d.bad_round') : t('s3d.bad_value'), true);
  const setValue = (c, got) => { c.value = got.value; if (got.expr) c.expr = got.expr; else delete c.expr; };
  function dimension(text) {
    const type = dimensionKind();
    if (!type) { status(t('s3d.bad_value'), true); return; }
    const got = readValue(text, type);
    if (!got) return;
    const refs = S.matchRefs(S3.sk, type, [...S3.sel]), value = got.value;
    const had = S3.sk.constraints.find((c) => c.type === type && c.refs.join() === refs.join());
    if (!S.valueOk(S3.sk, type, refs, value, had?.id)) { refused(type); return; }
    if (type === 'distance' && S3.sk.constraints.some((c) => c.type === 'offset' && refs.length === 2 && refs.every((id) => c.refs.includes(id)) && !(c.k && c.k2))) {
      tryAct(() => S.spacingFromDistance(S3.sk, refs, value));
      return;
    }
    act(() => {
      if (had) setValue(S3.sk.constraints.find((c) => c.id === had.id), got);
      else S.addConstraint(S3.sk, type, refs, { value, ...(got.expr ? { expr: got.expr } : {}) });
    });
    if (S3.result?.conflicts.length) status(t('s3d.conflict', { n: S3.result.conflicts.length }), true);
  }
  function removeSel() {
    if (!S3.sel.size) return;
    const points = [...S3.sel].filter((id) => S.kindOf(S3.sk, id) === 'point'), whole = new Set([...S3.sel].map(curveId));
    const short = (S3.sk.splines || []).some((c) => !whole.has(c.id) && c.pts.some((p) => points.includes(p)) && c.pts.filter((p) => !points.includes(p)).length < S.SPLINE_MIN);
    if (short) { status(t('s3d.spline.needs_three'), true); return; }
    const count = S3.sk.constraints.length, curves = S3.sk.splines?.length || 0;
    let control = false;
    act(() => { control = points.some((p) => (S3.sk.splines || []).some((c) => c.pts.includes(p))); S.remove(S3.sk, [...S3.sel]); S3.sel.clear(); S3.chain = null; });
    if (control && (S3.sk.splines?.length || 0) === curves && S3.sk.constraints.length < count) status(t('s3d.spline.deleted_dropped', { n: count - S3.sk.constraints.length }), true);
    draw(); panel();
  }

  // ---------------------------------------------------------------- mirror and patterns (MW.1485)
  const COPY_TOOLS = ['mirror', 'linear', 'circular'];
  const EDIT_TOOLS = ['move', 'turn'];   // MW.1758: typed Move and Turn, in the same row and the same kind of card
  const toolName = (kind) => t((EDIT_TOOLS.includes(kind) ? 's3d.edit.' : 's3d.copy.') + kind);
  function openForm(kind) {
    if (S3.form?.kind === kind) { closeForm(); return; }
    endChain(); endSpline(); S3.arcPts = []; S3.ring = null; S3.blendFrom = null;
    const base = { kind, message: '' };
    if (kind === 'mirror') base.plane = planeRef(S3.plane) ? S3.plane : 'right';
    if (kind === 'linear') Object.assign(base, { dir: 'x', n: '3', step: '20', two: false, dir2: 'y', n2: '2', step2: '20' });
    if (kind === 'circular') Object.assign(base, { axis: 'z', through: '', n: '6', mode: 'total', angle: '360' });
    if (kind === 'move') Object.assign(base, { dx: '0', dy: '0', dz: '0' });
    if (kind === 'turn') Object.assign(base, { axis: 'z', through: '', angle: '90' });
    leaveMeet();
    S3.form = base; S3.tool = 'select'; S3.typed = ''; S3.hover = null; S3.axisHover = null;
    panel(); draw();   // the card works out its preview, then it is drawn
  }
  function closeForm() { S3.form = null; S3.preview = null; draw(); panel(); }
  const guideOf = (v) => (/^[xyz]$/.test(v) ? { kind: 'axis', axis: 'xyz'.indexOf(v) } : { kind: 'line', id: v });
  // ---------------------------------------------------------------- MW.1812: the axis picked in the view
  const axisPicking = () => S3?.form?.axis === 'pick';
  /** The line a click would take → { kind: 'edge'|'step'|'base'|'curved', pts, … } or null. A straight edge first (not one behind a face), then an axis step, then X, Y, Z. */
  function axisAt(e) {
    const [x, y] = local(e);
    const front = ST.view.pickHits(e.clientX, e.clientY, { planes: false }).find((h) => h.hit.kind === 'edge' || h.hit.kind === 'face')?.hit;
    const rec = front?.kind === 'edge' && front.edge !== undefined ? ST.regen?.edges?.[front.edge] : null;
    if (rec?.type === 'line' && dist(rec.a, rec.b) > 1e-7) return { kind: 'edge', rec, pts: [rec.a, rec.b] };
    const under = (pts) => {
      const a = screen(pts[0]), b = screen(pts[1]), dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy);
    };
    let best = null, near = SNAP;
    for (const f of before()) {
      const g = f.type === 'axis' && !f.hidden && ST.regen?.refGeom?.get(f.id);
      if (!g || g.kind !== 'axis') continue;
      const half = V.mul(g.d, ST.view.size * 1.4), pts = [V.sub(g.o, half), V.add(g.o, half)], d = under(pts);   // as long as it is drawn
      if (d <= near) { near = d; best = { kind: 'step', feature: f, g, pts }; }
    }
    if (best) return best;
    const L = ST.view.size * 0.15;   // as long as the axes drawn at the origin
    AXES.forEach((u, k) => { const pts = [[0, 0, 0], V.mul(u, L)], d = under(pts); if (d <= near) { near = d; best = { kind: 'base', k, pts }; } });
    return best || (rec ? { kind: 'curved' } : null);
  }
  /** A click while "Pick in the view" is chosen: only an axis is taken, nothing is drawn or picked in the sketch. */
  function takeAxis(e) {
    const f = S3.form, hit = axisAt(e);
    if (!hit) { status(t('s3d.axis.click'), true); return; }
    if (hit.kind === 'curved') { status(t('s3d.axis.curved'), true); return; }
    const pattern = f.kind === 'circular';   // a pattern keeps a reference, so it needs a step before this sketch to hold on to
    if (hit.kind === 'base') { f.axis = 'xyz'[hit.k]; f.through = ''; f.picked = null; }
    else if (hit.kind === 'step') {
      const guide = { kind: 'edge', ...(pattern ? { ref: { feature: hit.feature.id } } : {}), o: [...hit.g.o], d: V.norm(hit.g.d) };
      f.picked = { guide, name: hit.feature.name, pts: hit.pts };
      f.axis = 'picked';
    } else {
      const ok = new Set(before().map((x) => x.id)), rec = hit.rec;
      const ids = (rec.faces || []).flatMap((n) => nameFeatures(n));
      const named = rec.faces?.length === 2 && ids.length && ids.every((id) => ok.has(id));
      if (pattern && !named) { status(t('s3d.axis.not_before'), true); return; }
      let d = V.norm(V.sub(rec.b, rec.a));   // the way X, Y and Z point, not the way the edge happens to be stored
      const big = d.reduce((m, v, k) => (Math.abs(v) > Math.abs(d[m]) ? k : m), 0);
      if (d[big] < 0) d = V.mul(d, -1);
      d = d.map((v) => v + 0);   // no -0
      const guide = { kind: 'edge', ...(pattern ? { ref: edgeRef(rec) } : {}), o: [...rec.a], d };
      const step = ids.length ? P.featureById(ST.part, ids[0]) : null;
      f.picked = { guide, name: step ? t('s3d.axis.edge', { name: step.name }) : t('s3d.axis.edge_plain'), pts: hit.pts };
      f.axis = 'picked';
    }
    S3.axisHover = null;
    panel(); draw();
  }
  const axisGuide = (f) => (f.axis === 'picked' ? f.picked.guide : guideOf(f.axis));
  /** What the card says, done to `sk`. */
  function applyForm(sk, f) {
    const ids = [...S3.sel].filter((id) => S.kindOf(sk, id));
    if (f.kind === 'move') return S.transform3d(sk, ids, { move: [f.dx, f.dy, f.dz].map((v) => (v.trim() === '' ? 0 : Number(v))) });
    if (f.kind === 'turn') return S.transform3d(sk, ids, { axis: axisGuide(f), through: f.through, angle: f.angle.trim() === '' ? NaN : Number(f.angle) });
    if (f.kind === 'mirror') {
      const ref = f.plane === 'face' ? f.face?.ref : planeRef(f.plane), fr = f.plane === 'face' ? f.face?.frame : planeFrameOf(ref);
      return S.addMirror(sk, ids, ref, fr && { o: [...fr.o], n: [...fr.n] });
    }
    if (f.kind === 'linear') {
      return S.addPattern(sk, ids, { kind: 'linear', dir: guideOf(f.dir), n: Number(f.n), step: Number(f.step), ...(f.two ? { dir2: guideOf(f.dir2), n2: Number(f.n2), step2: Number(f.step2) } : {}) });
    }
    const axis = axisGuide(f);
    if (axis.kind === 'axis' && f.through && S.byId(sk, f.through)) axis.through = f.through;
    return S.addPattern(sk, ids, { kind: 'circular', axis, n: Number(f.n), angle: Number(f.angle), total: f.mode === 'total' });
  }
  function preview() {
    const f = S3.form;
    S3.preview = null;
    if (!f) return;
    if (f.axis === 'pick') { f.message = t('s3d.axis.click'); return; }
    if (!S3.sel.size) { f.message = t(EDIT_TOOLS.includes(f.kind) ? 's3d.edit.err.select' : 's3d.copy.err.select'); return; }
    if (EDIT_TOOLS.includes(f.kind)) { previewEdit(f); return; }
    const copy = S.clone3d(S3.sk), had = new Set(copy.points.map((p) => p.id)), hadL = new Set(copy.lines.map((l) => l.id)), hadS = new Set((copy.splines || []).map((c) => c.id));
    try {
      applyForm(copy, f);
      S3.preview = {
        points: copy.points.filter((p) => !had.has(p.id)).map(S.xyz),
        lines: copy.lines.filter((l) => !hadL.has(l.id)).map((l) => [S.xyz(S.byId(copy, l.a)), S.xyz(S.byId(copy, l.b))]),
        curves: (copy.splines || []).filter((c) => !hadS.has(c.id)).map((c) => S.curvePoints(S.splineCurve(copy, c))),
      };
      f.message = S3.preview.curves.length ? t('s3d.copy.will_splines', { points: S3.preview.points.length, lines: S3.preview.lines.length, splines: S3.preview.curves.length })
        : t('s3d.copy.will', { points: S3.preview.points.length, lines: S3.preview.lines.length });
    } catch (e) { if (!e.code) throw e; f.message = copyWords(e); }
  }
  /** MW.1758: where the picked things would go, and what would be taken out. */
  function previewEdit(f) {
    const copy = S.clone3d(S3.sk);
    try {
      const r = applyForm(copy, f);
      const moved = new Set(copy.points.filter((p) => { const was = S.byId(S3.sk, p.id); return dist(S.xyz(p), S.xyz(was)) > 1e-9; }).map((p) => p.id));
      const turned = (e) => dist(e.n, S.curveById(S3.sk, e.id).n) > 1e-9;
      S3.preview = {
        points: copy.points.filter((p) => moved.has(p.id)).map(S.xyz),
        lines: copy.lines.filter((l) => moved.has(l.a) || moved.has(l.b)).map((l) => [S.xyz(S.byId(copy, l.a)), S.xyz(S.byId(copy, l.b))]),
        curves: [...(copy.splines || []).filter((c) => c.pts.some((p) => moved.has(p))).map((c) => S.curvePoints(S.splineCurve(copy, c))),
          ...S.curvesOf(copy).filter((e) => turned(e) || S.curvePointIds(e).some((p) => moved.has(p))).map((e) => S.curvePoints(S.curveNurbs(copy, e.id), 96))],
      };
      f.message = r.removed ? t('s3d.edit.will_remove', { n: r.removed }) : t('s3d.edit.will');
    } catch (e) { if (!e.code) throw e; f.message = editWords(e); }
  }
  const editWords = (e) => t('s3d.edit.err.' + e.code, e.data);
  /** The next click in the view names a flat face of the model as the mirror plane. */
  function takeFace(e) {
    const f = S3.form, ref = flatFaceRef(ST.view.pickAt(e.clientX, e.clientY, { planes: false }));
    const ok = new Set(before().map((x) => x.id));
    const frame = ref && (ref.kind !== 'face' || ok.has(ref.feature)) ? planeFrame(ref, ST.regen, ST.part) : null;
    if (!frame) { status(t('s3d.copy.not_flat'), true); return; }
    f.face = { ref, frame }; f.plane = 'face'; f.picking = false;
    panel(); draw();
  }
  function confirmForm() {
    const f = S3.form;
    if (f.axis === 'pick') { status(t('s3d.axis.click'), true); return; }
    if (EDIT_TOOLS.includes(f.kind)) {   // MW.1758: the things stay picked, so a turn can follow a move
      let r;
      try { act(() => { r = applyForm(S3.sk, f); }); } catch (e) { if (!e.code) throw e; status(editWords(e), true); return; }
      closeForm();
      status(t(f.kind === 'move' ? 's3d.edit.moved' : 's3d.edit.turned') + (r.removed ? ' ' + t('s3d.edit.removed', { n: r.removed }) : ''), true);
      if (S3.result?.conflicts.length) status(t('s3d.conflict', { n: S3.result.conflicts.length }), true);
      return;
    }
    if (tryAct(() => applyForm(S3.sk, f))) { S3.sel.clear(); closeForm(); }
  }
  function formCard() {
    const f = S3.form;
    if (!f) return null;
    const note = h('div', { className: 'pc-muted', dataset: { s3dCopyNote: '' } });
    const update = () => { preview(); note.textContent = f.message; draw(); };
    const row = (label, el) => h('label', { className: 'd-flex gap-1 align-items-center justify-content-between' }, h('span', {}, label), el);
    const select = (key, choices) => h('select', { className: 'form-select form-select-sm', style: 'width:9rem', dataset: { s3dField: key }, onchange: (e) => {
      if (key === 'axis') { f.was = f.axis; S3.axisHover = null; if (!['pick', 'picked'].includes(e.target.value)) f.picked = null; }
      f[key] = e.target.value; update(); if (key === 'mode' || key === 'axis') { panel(); hint(); if (e.target.value === 'pick') status(t('s3d.axis.click'), true); } } },
      ...choices.map(([v, l]) => h('option', { value: v, selected: v === f[key] }, l)));
    const number = (key, min) => h('input', { type: 'number', step: 'any', min, value: f[key], className: 'form-control form-control-sm', style: 'width:9rem', dataset: { s3dField: key },
      oninput: (e) => { f[key] = e.target.value; update(); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); confirmForm(); } } });
    const lineIds = S3.sk.lines.map((l) => [l.id, t('s3d.copy.line', { id: l.id })]);
    const guides = [['x', 'X'], ['y', 'Y'], ['z', 'Z'], ...lineIds];
    const axes = [...guides, ['pick', t('s3d.axis.pick')], ...(f.picked ? [['picked', f.picked.name]] : [])];   // MW.1812
    const rows = [];
    if (f.kind === 'mirror') {
      rows.push(row(t('s3d.copy.plane'), select('plane', [...planeChoices().filter(([v]) => planeRef(v)), ...(f.face ? [['face', t('s3d.copy.face')]] : [])])));
      rows.push(btn(t('s3d.copy.pick_face'), () => { f.picking = !f.picking; panel(); if (f.picking) status(t('s3d.copy.click_face'), true); }, { s3d: 'pick-face' }, { on: !!f.picking }));
    }
    if (f.kind === 'linear') {
      rows.push(row(t('s3d.copy.direction'), select('dir', guides)), row(t('s3d.copy.number'), number('n', '2')), row(t('s3d.copy.spacing'), number('step')));
      rows.push(h('label', { className: 'd-flex gap-1 align-items-center' }, h('input', { type: 'checkbox', checked: f.two, dataset: { s3dField: 'two' }, onchange: (e) => { f.two = e.target.checked; preview(); draw(); panel(); } }), t('s3d.copy.second')));
      if (f.two) rows.push(row(t('s3d.copy.direction2'), select('dir2', guides)), row(t('s3d.copy.number2'), number('n2', '2')), row(t('s3d.copy.spacing2'), number('step2')));
    }
    if (f.kind === 'move') for (const k of ['dx', 'dy', 'dz']) rows.push(row(t('s3d.edit.' + k), number(k)));
    if (f.kind === 'turn') {
      rows.push(row(t('s3d.copy.axis'), select('axis', axes)));
      if (/^[xyz]$/.test(f.axis)) rows.push(row(t('s3d.copy.through'), select('through', [['', t('s3d.snap.origin')], ...S3.sk.points.map((p) => [p.id, t('s3d.copy.point', { id: p.id })])])));
      rows.push(row(t('s3d.angle'), number('angle')));
    }
    if (f.kind === 'circular') {
      rows.push(row(t('s3d.copy.axis'), select('axis', axes)));
      if (/^[xyz]$/.test(f.axis)) rows.push(row(t('s3d.copy.through'), select('through', [['', t('s3d.snap.origin')], ...S3.sk.points.map((p) => [p.id, t('s3d.copy.point', { id: p.id })])])));
      rows.push(row(t('s3d.copy.number'), number('n', '2')), row(t('s3d.copy.angle_kind'), select('mode', [['total', t('s3d.copy.total')], ['step', t('s3d.copy.between')]])), row(t('s3d.angle'), number('angle')));
    }
    preview();
    note.textContent = f.message;
    return h('div', { className: 'border rounded p-1 d-flex flex-column gap-1', dataset: { s3dCopy: f.kind } },
      h('div', { style: 'font-weight:600' }, toolName(f.kind)), h('div', { className: 'pc-muted' }, t(EDIT_TOOLS.includes(f.kind) ? 's3d.edit.pick' : 's3d.copy.pick')), ...rows, note,
      h('div', { className: 'd-flex gap-1' }, btn(t(EDIT_TOOLS.includes(f.kind) ? 's3d.edit.ok' : 's3d.copy.make'), confirmForm, { s3d: 'copy-ok' }, { on: true }), btn(t('s3d.cancel'), closeForm, { s3d: 'copy-cancel' })));
  }

  /** The list's row for a mirror or a pattern: its numbers can be typed, and the x keeps the copies as ordinary geometry. */
  function recordRow(rec) {
    const bad = S3.sk.constraints.some((c) => c.pattern === rec.id && S3.result?.conflicts.includes(c.id));
    const field = (key, label) => h('label', { className: 'd-flex gap-1 align-items-center' }, h('span', {}, label), h('input', { type: 'number', step: 'any', value: fmt(rec[key]), className: 'form-control form-control-sm', style: 'width:4.5rem', dataset: { s3dRecord: rec.id, s3dKey: key },
      onchange: (e) => { const v = Number(e.target.value); if (!tryAct(() => S.setPattern(S3.sk, rec.id, { [key]: v }))) e.target.value = fmt(rec[key]); } }));
    const count = rec.copies.reduce((n, e) => n + (e.ids.some((id, j) => id && id !== rec.of[j]) ? 1 : 0), 0);
    const where = rec.kind === 'mirror' ? (planeChoices().find(([v]) => v === (rec.plane.kind === 'ref' ? 'ref:' + rec.plane.feature : rec.plane.name))?.[1] || t('s3d.copy.face')) : '';
    return h('li', { className: 'border-top pt-1' + (bad ? ' text-danger' : ''), dataset: { s3dPattern: rec.kind } },
      h('div', { className: 'd-flex gap-1 align-items-center' }, h('span', { className: 'flex-grow-1' }, [toolName(rec.kind), where, t('s3d.copy.copies', { n: count })].filter(Boolean).join(' · ')),
        h('button', { type: 'button', className: 'btn-close', style: 'font-size:.6rem', ariaLabel: t('s3d.copy.unlink'), title: t('s3d.copy.unlink'), onclick: () => act(() => S.unlinkPattern(S3.sk, rec.id)) })),
      rec.kind === 'mirror' ? null : h('div', { className: 'd-flex gap-1 flex-wrap' },
        field('n', t('s3d.copy.number')),
        rec.kind === 'linear' ? field('step', t('s3d.copy.spacing')) : field('angle', t(rec.total ? 's3d.copy.total' : 's3d.copy.between')),
        rec.n2 ? field('n2', t('s3d.copy.number2')) : null, rec.n2 ? field('step2', t('s3d.copy.spacing2')) : null));
  }
  const freeable = () => { const c = S.copyIds(S3.sk); return [...S3.sel].some((id) => c.has(id)); };
  const freeSel = () => act(() => { S.freeCopy(S3.sk, [...S3.sel]); });

  // ---------------------------------------------------------------- picking and dragging
  /** The control points that show no grip: inside a spline whose polygon is hidden, and used by nothing else. */
  function hiddenGrips() {
    const out = new Set();
    for (const c of S3.sk.splines || []) if (c.nopoly) c.pts.forEach((p, i) => { if (c.closed || (i && i < c.pts.length - 1)) out.add(p); });
    for (const l of S3.sk.lines) { out.delete(l.a); out.delete(l.b); }
    for (const c of S3.sk.splines || []) if (!c.nopoly) c.pts.forEach((p) => out.delete(p));
    for (const c of S.curvesOf(S3.sk)) S.curvePointIds(c).forEach((p) => out.delete(p));
    return out;
  }
  function pick(x, y) {
    let best = null, near = SNAP;
    const hidden = hiddenGrips();
    for (const p of S3.sk.points) { if (hidden.has(p.id)) continue; const s = screen(S.xyz(p)), d = Math.hypot(s[0] - x, s[1] - y); if (d <= near) { near = d; best = p.id; } }
    if (best) return best;
    near = SNAP;
    const seg = (a, b, id) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy);
      if (d <= near) { near = d; best = id; }
    };
    const at = (id) => screen(S.xyz(S.byId(S3.sk, id)));
    for (const l of S3.sk.lines) seg(at(l.a), at(l.b), l.id);
    for (const c of S3.sk.splines || []) if (!c.nopoly) for (let k = 0; k < S.sideCount(c); k++) seg(at(c.pts[k]), at(c.pts[(k + 1) % c.pts.length]), S.sideId(c.id, k));
    if (best) return best;
    for (const c of S3.sk.splines || []) {
      const q = S.curvePoints(S.splineCurve(S3.sk, c)).map(screen);
      for (let i = 1; i < q.length; i++) seg(q[i - 1], q[i], c.id);
    }
    for (const c of S.curvesOf(S3.sk)) {
      const q = roundPoints(c.id).map(screen);
      for (let i = 1; i < q.length; i++) seg(q[i - 1], q[i], c.id);
    }
    for (const b of S3.sk.blends || []) {
      const curve = S.blendCurveOf(S3.sk, b), q = curve ? S.curvePoints(curve, 48).map(screen) : [];
      for (let i = 1; i < q.length; i++) seg(q[i - 1], q[i], b.id);
    }
    for (const m of S3.sk.meets || []) {
      const q = S.curvePoints(S.meetNurbs(m), 48).map(screen);
      for (let i = 1; i < q.length; i++) seg(q[i - 1], q[i], m.id);
    }
    return best;
  }

  const noteOn = () => !!ST.notes?.cmdActive;
  const local = (e) => { const r = rect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const mine = (e) => S3 && e.target === ui.gl;
  function down(e) {
    if (!mine(e) || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    document.activeElement?.blur?.();
    const [x, y] = local(e);
    if (S3.form?.picking) { takeFace(e); return; }
    if (axisPicking()) { takeAxis(e); return; }   // MW.1812
    if (noteOn()) { const id = pick(x, y); ST.notes.pick3d(S3.id, id, S3.sk, screen, x, y, e); return; }   // MW.1710: the Note command
    if (S3.tool === 'spline') {
      const sn = snapAt(x, y, e.altKey), length = S3.typed ? Number(S3.typed) : null;
      S3.typed = '';
      splinePoint(sn, length > 0 ? length : null);
      return;
    }
    if (S3.tool === 'arc') { arcClick(snapAt(x, y, e.altKey)); return; }
    if (S3.tool === 'blend') { blendClick(x, y); return; }   // MW.1734
    if (S3.tool === 'meet') { meetClick(e); return; }   // ORS4.25
    if (S3.tool === 'circle') { ringClick(x, y, snapAt(x, y, e.altKey), e.altKey); return; }
    if (S3.tool === 'line') {
      const sn = snapAt(x, y, e.altKey);
      const length = S3.typed ? Number(S3.typed) : null;
      S3.typed = '';
      place(sn, length > 0 ? length : null);
      return;
    }
    const id = pick(x, y), add = e.shiftKey || e.ctrlKey || e.metaKey;
    if (!add && !(id && S3.sel.has(id))) S3.sel.clear();
    if (id) { if (add && S3.sel.has(id)) S3.sel.delete(id); else S3.sel.add(id); }
    if (id && !add && S.kindOf(S3.sk, id) === 'point') {
      const p = S.byId(S3.sk, id);
      S3.drag = { id, was: snapshot(), bound: !!p.bind, moved: false, at: S.xyz(p), x, y };
      try { ui.gl.setPointerCapture(e.pointerId); } catch { /* a made-up event */ }
    }
    draw(); panel();
  }
  // the one axis (0, 1 or 2) that the lines ending at this point are held along, or -1 when there is none or more than one
  function heldAxis(id) {
    const axes = new Set();
    for (const c of S3.sk.constraints) {
      const k = AXIS_TYPE.indexOf(c.type);
      if (k < 0) continue;
      if (c.refs.some((r) => { const l = S.lineOf(S3.sk, r); return r === id || l?.a === id || l?.b === id; })) axes.add(k);
    }
    return axes.size === 1 ? [...axes][0] : -1;
  }
  function move(e) {
    if (!mine(e) || (e.buttons & ~1)) return;
    e.stopPropagation();
    const [x, y] = local(e), d = S3.drag;
    if (axisPicking()) { const hit = axisAt(e); S3.axisHover = hit?.pts ? hit : null; S3.hover = null; draw(); hint(); return; }
    if (noteOn() && !d) { const id = pick(x, y); if (id !== S3.noteHover) { S3.noteHover = id; draw(); } hint(); return; }
    if (d) {
      if (!d.moved && Math.hypot(x - d.x, y - d.y) < 3) return;
      if (d.bound) { status(t('s3d.bound_point'), true); return; }
      d.moved = true;
      // a point held on one axis follows the pointer along that axis; any other point moves in the plane an empty click would use:
      // the base plane facing the view, or (that choice off, or Alt) exactly facing the view
      const k = heldAxis(d.id);
      const to = (k >= 0 ? onLine(x, y, d.at, AXES[k]) : null) || (S3.plane === 'base' && !e.altKey ? onBase(x, y, d.at).p : onPlane(x, y, d.at, viewNormal()));
      if (to) { S3.result = S.solveSketch3d(S3.sk, { pin: new Map([[d.id, to]]) }); draw(); }
      return;
    }
    S3.mouse = [x, y, e.altKey];
    if (S3.tool === 'blend') { S3.hover = null; S3.endHover = endAt(x, y, S3.blendFrom?.curve); draw(); hint(); return; }   // MW.1734: ends, not snaps
    if (S3.tool === 'meet') {   // ORS4.25: the face a click would take
      const i = faceUnder(e);
      S3.hover = null;
      if (i !== S3.meetHover) { S3.meetHover = i; ST.view.setHover(i === null ? null : faceTris(i)); }
      return;
    }
    S3.hover = S3.tool !== 'select' ? snapAt(x, y, e.altKey) : null;
    // while a radius is pointed at, empty space is the circle's own plane
    if (S3.ring && S3.hover && ['base', 'free'].includes(S3.hover.kind)) {
      const { k, sn } = S3.ring;
      S3.hover = k === undefined ? { p: S3.hover.p, kind: 'free' } : { p: ringPoint(x, y, S3.hover) || S3.hover.p, kind: 'base', plane: BASE_OF_AXIS[k], o: [...sn.p], k, center: true };
    }
    if (S3.ring && S3.hover) { const p = ringPoint(x, y, S3.hover); S3.ring.r = p ? dist(p, S3.ring.sn.p) : 0; }
    draw(); hint();
  }
  function up(e) {
    if (!S3 || e.button !== 0) return;
    const d = S3.drag;
    if (e.target === ui.gl) e.stopPropagation();
    if (!d) return;
    S3.drag = null;
    if (d.moved && snapshot() !== d.was) { S3.undo.push(d.was); S3.redo.length = 0; }
    draw(); panel();
  }
  function dbl(e) { if (!mine(e)) return; e.preventDefault(); e.stopPropagation(); if (noteOn() || axisPicking()) return; if (S3.tool === 'line') endChain(); if (S3.tool === 'spline') endSpline(); }
  // a right-click on a polygon side adds a control point there (a right drag still moves the view)
  function rightDown(e) { if (mine(e) && e.button === 2) { S3.right = local(e); S3.rightPending = !!pendingShape(); } }
  // MW.1758: a right-click that does not drag, while a line chain, spline, arc or circle is half drawn: Finish or Cancel
  const pendingShape = () => !!S3 && (!!S3.chain || S3.pending.length > 0 || S3.arcPts.length > 0 || !!S3.ring || !!S3.blendFrom);
  function rightUp(e) {
    if (!mine(e) || e.button !== 2) return;
    const had = S3.rightPending; S3.rightPending = false;
    const [x, y] = local(e);
    if (!had || !pendingShape() || !S3.right || Math.hypot(x - S3.right[0], y - S3.right[1]) > 4) return;
    ST.define?.stepMenu(e.clientX, e.clientY, { finish: finishPending, cancel: dropPending });
  }
  /** Finish: the chain ends, the spline is made, a circle takes a typed radius; anything that is not yet a shape is dropped. */
  function finishPending() {
    if (!S3) return;
    if (S3.ring) { const n = Number(S3.typed); if (n > 0) makeRing(n); else dropPending(); return; }
    if (S3.pending.length) { endSpline(); return; }
    if (S3.arcPts.length || S3.blendFrom) { dropPending(); return; }
    endChain();
  }
  function dropPending() {
    if (!S3) return;
    S3.pending = []; S3.arcPts = []; S3.ring = null; S3.blendFrom = null; S3.typed = ''; S3.hover = null;
    endChain(); hint(); draw(); panel();
  }
  function menu(e) {
    if (mine(e) && pendingShape()) { e.preventDefault(); e.stopPropagation(); return; }
    if (!mine(e) || S3.tool !== 'select') return;
    const [x, y] = local(e);
    if (S3.right && Math.hypot(x - S3.right[0], y - S3.right[1]) > 3) return;
    const id = pick(x, y);
    if (id && S.kindOf(S3.sk, id) === 'side') { e.preventDefault(); e.stopPropagation(); insertOn(id); }
  }
  function key(e) {
    if (!S3) return;
    const field = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName || '');
    const k = e.key, mod = e.ctrlKey || e.metaKey, stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (mod && k.toLowerCase() === 'z') { stop(); step(e.shiftKey ? 'redo' : 'undo', e.shiftKey ? 'undo' : 'redo'); return; }
    if (mod && k.toLowerCase() === 'y') { stop(); step('redo', 'undo'); return; }
    if (k === 'Escape' && axisPicking()) { stop(); S3.form.axis = S3.form.was; S3.axisHover = null; panel(); draw(); return; }   // MW.1812: let go of the pick
    if (k === 'Escape' && S3.form) { stop(); closeForm(); return; }
    if (k === 'Escape' && noteOn() && !field) { stop(); ST.notes.keydown(e); return; }
    if (field || mod || e.altKey) return;
    if (e.target?.tagName === 'BUTTON' && (k === 'Enter' || k === ' ')) return;   // a focused button keeps its keys
    if (S3.pending.length) {
      if (/^[0-9.]$/.test(k)) { stop(); S3.typed += k; hint(); draw(); return; }
      if (k === 'Backspace') { stop(); if (S3.typed) S3.typed = S3.typed.slice(0, -1); else S3.pending.pop(); hint(); draw(); panel(); return; }
      if (k === 'Enter') { stop(); const n = Number(S3.typed); if (S3.typed && n > 0 && S3.hover) { S3.typed = ''; splinePoint(S3.hover, n); } else endSpline(); return; }
      if (k === 'Escape') { stop(); if (S3.typed) S3.typed = ''; else S3.pending = []; hint(); draw(); panel(); return; }
    }
    if (S3.ring || S3.arcPts.length) {
      if (S3.ring && /^[0-9.]$/.test(k)) { stop(); S3.typed += k; hint(); draw(); return; }
      if (S3.ring && k === 'Enter') { stop(); const n = Number(S3.typed); if (n > 0) makeRing(n); return; }
      if (k === 'Backspace') { stop(); if (S3.typed) S3.typed = S3.typed.slice(0, -1); else if (S3.arcPts.length) S3.arcPts.pop(); else S3.ring = null; hint(); draw(); panel(); return; }
      if (k === 'Escape') { stop(); if (S3.typed) S3.typed = ''; else { S3.arcPts = []; S3.ring = null; } hint(); draw(); panel(); return; }
    }
    if (S3.meetFirst && k === 'Escape') { stop(); firstSide(null); return; }
    if (S3.blendFrom && k === 'Escape') { stop(); S3.blendFrom = null; hint(); draw(); panel(); return; }
    if (S3.chain && /^[0-9.]$/.test(k)) { stop(); S3.typed += k; hint(); draw(); return; }
    if (S3.typed && k === 'Backspace') { stop(); S3.typed = S3.typed.slice(0, -1); hint(); draw(); return; }
    if (k === 'Enter') { stop(); const n = Number(S3.typed); if (S3.typed && n > 0 && S3.hover) { S3.typed = ''; place(S3.hover, n); } else endChain(); return; }
    if (k === 'Escape') { stop(); if (S3.typed) { S3.typed = ''; hint(); draw(); } else if (!endChain()) { if (S3.sel.size) S3.sel.clear(); else { leaveMeet(); S3.tool = 'select'; } draw(); panel(); } return; }
    if (k === 'Delete' || k === 'Backspace') { stop(); removeSel(); return; }
    if (k.toLowerCase() === 'l') { stop(); setTool('line'); }
    if (k.toLowerCase() === 's') { stop(); setTool('spline'); }
    if (k.toLowerCase() === 'a') { stop(); setTool('arc'); }
    if (k.toLowerCase() === 'c') { stop(); setTool('circle'); }
    if (k.toLowerCase() === 'b') { stop(); setTool('blend'); }
    if (k.toLowerCase() === 'i') { stop(); setTool('meet'); }
  }
  const setTool = (tool) => { leaveMeet(); if (tool !== 'select') { S3.form = null; S3.preview = null; } if (tool !== 'line') endChain(); if (tool !== 'spline') endSpline(); S3.arcPts = []; S3.ring = null; S3.blendFrom = null; S3.endHover = null; S3.tool = tool; S3.typed = ''; S3.hover = null; draw(); panel(); };

  // ---------------------------------------------------------------- drawing
  let layer = null, art = null, card = null, hintEl = null;
  function draw() {
    if (!S3 || !art) return;
    const r = rect(), hr = host.getBoundingClientRect();
    Object.assign(layer.style, { left: r.left - hr.left + 'px', top: r.top - hr.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    art.replaceChildren();
    ST.notes?.update();
    const at = (id) => screen(S.xyz(S.byId(S3.sk, id)));
    const bad = new Set();
    for (const c of S3.sk.constraints) if (S3.result?.conflicts.includes(c.id)) for (const id of c.refs) bad.add(id);
    const path = (pts, more) => art.append(svg('polyline', { points: pts.map((p) => { const q = screen(p); return q[0].toFixed(2) + ',' + q[1].toFixed(2); }).join(' '), fill: 'none', ...more }));
    const color = (id) => (S3.sel.has(id) || (noteOn() && S3.noteHover === id) ? 'var(--layer-orange, #d9822b)' : bad.has(id) ? 'var(--layer-red, #c0392b)' : S3.result?.determined.has(id) ? 'var(--ink, #1d232b)' : 'var(--layer-blue, #2f6fd6)');
    const line = (a, b, more) => art.append(svg('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], ...more }));
    const text = (p, s, more = {}) => { const e = svg('text', { x: p[0] + 8, y: p[1] - 8, fill: 'var(--ink, #1d232b)', 'font-size': 12, stroke: 'var(--sheet, #fff)', 'stroke-width': 3, 'paint-order': 'stroke', ...more }); e.textContent = s; art.append(e); };
    for (const l of S3.sk.lines) line(at(l.a), at(l.b), { stroke: color(l.id), 'stroke-width': S3.sel.has(l.id) ? 3 : 2, ...(l.construction ? { 'stroke-dasharray': '6 5' } : {}), 'data-line': l.id });
    for (const c of S3.sk.splines || []) {
      if (!c.nopoly) for (let k = 0; k < S.sideCount(c); k++) {
        const id = S.sideId(c.id, k);
        line(at(c.pts[k]), at(c.pts[(k + 1) % c.pts.length]), { stroke: color(id), 'stroke-width': S3.sel.has(id) ? 3 : 1, 'stroke-dasharray': '5 4', 'data-side': id });
      }
      // from the solved points at every frame, so it follows the camera
      path(S.curvePoints(S.splineCurve(S3.sk, c)), { stroke: color(c.id), 'stroke-width': S3.sel.has(c.id) ? 3 : 2, ...(c.construction ? { 'stroke-dasharray': '6 5' } : {}), 'data-spline': c.id });
    }
    for (const c of S.curvesOf(S3.sk)) path(roundPoints(c.id), { stroke: color(c.id), 'stroke-width': S3.sel.has(c.id) ? 3 : 2, ...(c.construction ? { 'stroke-dasharray': '6 5' } : {}), ['data-' + (c.a ? 'arc' : 'circle')]: c.id });
    for (const b of S3.sk.blends || []) {
      const curve = S.blendCurveOf(S3.sk, b);
      if (curve) path(S.curvePoints(curve, 48), { stroke: color(b.id), 'stroke-width': S3.sel.has(b.id) ? 3 : 2, ...(b.construction ? { 'stroke-dasharray': '6 5' } : {}), 'data-blend': b.id });
    }
    for (const m of S3.sk.meets || []) path(S.curvePoints(S.meetNurbs(m), 48), { stroke: color(m.id), 'stroke-width': S3.sel.has(m.id) ? 3 : 2, ...(m.construction ? { 'stroke-dasharray': '6 5' } : {}), 'data-meet': m.id });
    const rubber = { stroke: 'var(--layer-blue, #2f6fd6)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' };
    if (S3.tool === 'blend') {
      const from = S3.blendFrom, to = S3.endHover, shown = from && to ? S.blendCurveOf(S3.sk, blendTo(to)) : null;
      if (shown) path(S.curvePoints(shown, 48), { ...rubber, 'data-pending': 'blend' });
      for (const [e, what] of [[from, 'from'], [to, 'to']]) if (e) { const s = screen(e.p); art.append(svg('circle', { cx: s[0], cy: s[1], r: 8, fill: 'none', stroke: 'var(--layer-orange, #d9822b)', 'stroke-width': 2, 'data-blend-end': what })); }
    }
    if (S3.tool !== 'select' && S3.hover?.kind === 'base') drawBase(S3.hover);
    if (S3.tool === 'arc') {
      const pts = [...S3.arcPts.map((q) => q.p), ...(S3.hover ? [S3.hover.p] : [])];
      const g = pts.length === 3 ? A.through3(...pts) : null;
      if (g) path(S.curvePoints(A.arcCurve(g.c, g.n, pts[0], pts[1])), { ...rubber, 'data-pending': 'arc' });
      else if (pts.length > 1) path(pts, { ...rubber, 'data-pending': 'chord' });
      for (const q of S3.arcPts) { const s = screen(q.p); art.append(svg('circle', { cx: s[0], cy: s[1], r: 4, fill: 'var(--layer-blue, #2f6fd6)', 'data-pending': 'point' })); }
    }
    if (S3.ring) {
      const r = Number(S3.typed) > 0 ? Number(S3.typed) : S3.ring.r;
      if (r > 1e-6) path(S.curvePoints(A.circleCurve(S3.ring.sn.p, S3.ring.n, r)), { ...rubber, 'data-pending': 'circle' });
      const s = screen(S3.ring.sn.p);
      art.append(svg('circle', { cx: s[0], cy: s[1], r: 4, fill: 'var(--layer-blue, #2f6fd6)', 'data-pending': 'point' }));
      if (S3.hover && r > 1e-6) text(screen(S3.hover.p), t('s3d.arc.r', { r: S3.typed || fmt(r) }), { 'data-length': '1' });
    }
    if (S3.pending.length) {
      const pts = [...S3.pending.map((q) => q.p), ...(S3.hover && !S3.hover.close ? [S3.hover.p] : [])];
      path(pts, { stroke: 'var(--layer-blue, #2f6fd6)', 'stroke-width': 1, 'stroke-dasharray': '5 4', 'data-pending': 'polygon' });
      if (pts.length >= S.SPLINE_MIN) path(S.curvePoints(S.splineCurve(null, { pts: pts.map((_, i) => i), closed: !!S3.hover?.close }, (i) => pts[i])), { stroke: 'var(--layer-blue, #2f6fd6)', 'stroke-width': 2, 'data-pending': 'curve' });
      for (const q of S3.pending) { const s = screen(q.p); art.append(svg('circle', { cx: s[0], cy: s[1], r: 4, fill: 'var(--layer-blue, #2f6fd6)', 'data-pending': 'point' })); }
      if (S3.typed && S3.hover) text(screen(S3.hover.p), S3.typed + ' mm', { 'data-length': '1' });
    }
    for (const pts of S3.preview?.curves || []) path(pts, { stroke: 'var(--layer-orange, #d9822b)', 'stroke-width': 2, 'stroke-dasharray': '4 3', 'data-preview': 'spline' });
    // MW.1812: the edge or axis under the pointer while one is being picked, then the one taken
    const lit = axisPicking() ? S3.axisHover?.pts : S3.form?.axis === 'picked' ? S3.form.picked.pts : null;
    if (lit) path(lit, { stroke: 'var(--layer-magenta, #b4308f)', 'stroke-width': axisPicking() ? 4 : 2.5, 'data-s3d-axis': axisPicking() ? 'hover' : 'picked' });
    for (const [a, b] of S3.preview?.lines || []) line(screen(a), screen(b), { stroke: 'var(--layer-orange, #d9822b)', 'stroke-width': 2, 'stroke-dasharray': '4 3', 'data-preview': 'line' });
    for (const p of S3.preview?.points || []) { const s = screen(p); art.append(svg('circle', { cx: s[0], cy: s[1], r: 4, fill: 'none', stroke: 'var(--layer-orange, #d9822b)', 'stroke-width': 2, 'data-preview': 'point' })); }
    for (const c of S3.sk.constraints) {
      if (c.type === 'distance') { const ids = c.refs.length === 1 ? (() => { const l = S.lineOf(S3.sk, c.refs[0]); return [l.a, l.b]; })() : c.refs; const a = at(ids[0]), b = at(ids[1]); text([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], fmt(c.value), { 'data-dim': c.id }); }
      if (S.ROUND_DIMS.includes(c.type)) roundDim(c, text, line);
      if (c.type === 'angle') { const l = S.lineOf(S3.sk, c.refs[1]), a = at(l.a), b = at(l.b); text([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 16], fmt(c.value) + '°', { 'data-dim': c.id }); }
    }
    const hidden = hiddenGrips();
    for (const p of S3.sk.points) {
      if (hidden.has(p.id)) continue;
      const s = at(p.id);
      art.append(p.bind ? svg('rect', { x: s[0] - 4, y: s[1] - 4, width: 8, height: 8, fill: color(p.id), 'data-point': p.id }) : svg('circle', { cx: s[0], cy: s[1], r: 4, fill: color(p.id), 'data-point': p.id }));
    }
    const hv = S3.hover;
    if (['spline', 'arc', 'circle'].includes(S3.tool) && hv && !LOOSE.includes(hv.kind)) { const s = screen(hv.p); art.append(svg('circle', { cx: s[0], cy: s[1], r: 8, fill: 'none', stroke: 'var(--layer-orange, #d9822b)', 'stroke-width': 2, 'data-snap': hv.kind })); }
    if (S3.tool === 'line' && hv) {
      const s = screen(hv.p);
      if (S3.chain) {
        const a = at(S3.chain);
        line(a, s, { stroke: hv.kind === 'axis' ? AXIS_COLOR[hv.axis] : 'var(--layer-blue, #2f6fd6)', 'stroke-width': hv.kind === 'axis' ? 2 : 1.5, 'stroke-dasharray': '5 4', 'data-rubber': hv.kind === 'axis' ? 'xyz'[hv.axis] : '' });
        text(s, S3.typed ? S3.typed + ' mm' : fmt(dist(hv.p, S.xyz(S.byId(S3.sk, S3.chain)))) + ' mm', { 'data-length': '1' });
      }
      if (!LOOSE.includes(hv.kind)) art.append(svg('circle', { cx: s[0], cy: s[1], r: 8, fill: 'none', stroke: 'var(--layer-orange, #d9822b)', 'stroke-width': 2, 'data-snap': hv.kind }));
    }
  }
  /** MW.1697: an arc or circle's dimension: "R 5 mm"; the diameter with a line across the center; a length with the arc mark
   *  over it and a thin arc beside the curve, in the curve's own plane. Seen edge on, the number stands off on a leader. */
  function roundDim(c, text, line) {
    const g = S.curveGeometry(S3.sk, c.refs[0]);
    if (!g) return;
    const z = V.norm(g.n), u = g.a ? V.norm(V.sub(g.a, g.c)) : A.frameOfNormal(g.n).x, w = V.cross(z, u);
    const on = (ang, r = g.r) => V.add(g.c, V.add(V.mul(u, r * Math.cos(ang)), V.mul(w, r * Math.sin(ang))));
    const o = screen(g.c), q = [0, Math.PI / 2, Math.PI].map((a) => { const p = screen(on(a)); return [p[0] - o[0], p[1] - o[1]]; });
    const long = Math.max(...q.map((p) => Math.hypot(p[0], p[1]))), edgeOn = long < 1 || Math.abs(q[0][0] * q[1][1] - q[0][1] * q[1][0]) < 0.15 * long * long;
    const ink = { stroke: 'var(--ink, #1d232b)', 'stroke-width': 1 };
    const label = (p, s) => {
      if (edgeOn) { const to = [p[0] + 26, p[1] - 26]; line(p, to, { ...ink, 'data-leader': c.id }); p = to; }
      text(p, s, { 'data-dim': c.id });
      return art.lastChild;
    };
    const mid = g.a ? g.sweep / 2 : Math.PI / 4;
    if (c.type === 'radius') { const pts = roundPoints(c.refs[0]); label(screen(pts[Math.floor(pts.length / 2)]), t('s3d.arc.r', { r: fmt(c.value) })); return; }
    if (c.type === 'diameter') {
      line(screen(on(mid + Math.PI)), screen(on(mid)), { ...ink, 'data-dia-line': c.id });
      label(screen(on(mid, g.r / 2)), diameterText(fmt(c.value), ' ') + ' mm');
      return;
    }
    const perPx = long > 1e-9 ? g.r / long : g.r / 40, out = g.r + 16 * perPx, n = Math.max(8, Math.ceil(g.sweep * 24 / Math.PI));
    const pts = Array.from({ length: n + 1 }, (_, i) => screen(on(g.sweep * i / n, out)));
    art.append(svg('polyline', { points: pts.map((p) => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' '), fill: 'none', ...ink, 'data-arclen': c.id }));
    for (const a of [0, g.sweep]) line(screen(on(a)), screen(on(a, out + 4 * perPx)), ink);
    const e = label(screen(on(g.sweep * 0.3, out)), fmt(c.value) + ' mm');
    const x = Number(e.getAttribute('x')), y = Number(e.getAttribute('y')), half = Math.min((e.getComputedTextLength?.() || 30) / 2, 11), at = x + (e.getComputedTextLength?.() || 30) / 2;
    art.append(svg('path', { d: `M ${at - half} ${y - 11} Q ${at} ${y - 19} ${at + half} ${y - 11}`, fill: 'none', ...ink, 'data-arc-mark': c.id }));
  }
  /** The faint square in the base plane under the pointer, at the point the plane goes through, in the base planes' color. */
  function drawBase({ o, k, plane }) {
    const sides = [0, 1, 2].filter((i) => i !== k), s0 = screen(o);
    // about 120 pixels across on screen, however far the view is zoomed
    const probe = ST.view.camera.position.distanceTo(vec3(o)) / 100 || 1;
    const px = Math.max(...sides.map((i) => { const s = screen(V.add(o, V.mul(AXES[i], probe))); return Math.hypot(s[0] - s0[0], s[1] - s0[1]); }));
    const half = px > 1e-6 ? 60 * probe / px : probe;
    const corner = (u, v) => screen(V.add(o, V.add(V.mul(AXES[sides[0]], u * half), V.mul(AXES[sides[1]], v * half))));
    const color = '#' + ST.view.colors.plane.getHexString();
    art.append(svg('polygon', { points: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const q = corner(u, v); return q[0].toFixed(2) + ',' + q[1].toFixed(2); }).join(' '),
      fill: color, 'fill-opacity': 0.1, stroke: color, 'stroke-opacity': 0.6, 'data-base-plane': plane }));
  }
  function hint() {
    if (!hintEl) return;
    if (axisPicking()) { hintEl.textContent = t('s3d.axis.click'); return; }
    if (noteOn()) {   // MW.1710: what a click would pin a note to
      const item = S3.noteHover && S.byId(S3.sk, S3.noteHover.split(':')[0]) ? itemWords(S3.sk, S3.noteHover) : '';
      hintEl.textContent = !S3.id ? nw('notes.s3d.unfinished') : item ? nw('notes.s3d.hint.on', { item }) : nw('notes.s3d.hint');
      return;
    }
    const hv = S3.hover;
    const words = (v) => (v.kind !== 'base' ? t('s3d.snap.' + v.kind, { axis: 'XYZ'[v.axis] || '' })
      : t(v.center ? 's3d.snap.base_center' : v.start ? 's3d.snap.base_origin' : 's3d.snap.base', { plane: V.PLANE_NAMES[v.plane] }));
    const where = hv && S3.tool !== 'select' ? (hv.close ? t('s3d.spline.snap_close') : words(hv)) : '';
    hintEl.textContent = S3.tool === 'line' ? [t(S3.chain ? 's3d.hint.next' : 's3d.hint.first'), where].filter(Boolean).join(' · ')
      : S3.tool === 'spline' ? [t('s3d.hint.spline', { n: S3.pending.length }), where].filter(Boolean).join(' · ')
      : S3.tool === 'arc' ? [t('s3d.hint.arc' + Math.min(2, S3.arcPts.length)), where].filter(Boolean).join(' · ')
      : S3.tool === 'circle' ? [t(S3.ring ? 's3d.hint.radius' : 's3d.hint.center'), where].filter(Boolean).join(' · ')
      : S3.tool === 'blend' ? t(S3.blendFrom ? 's3d.hint.blend_to' : 's3d.hint.blend_from')
      : S3.tool === 'meet' ? (S3.meetFirst ? t('s3d.hint.meet_next', { side: sideName(S3.meetFirst) }) : t('s3d.hint.meet_first')) : t('s3d.hint.select');
  }

  // ---------------------------------------------------------------- the panel
  const btn = (label, fn, data, { on = false, off = false, title = '' } = {}) => h('button', { type: 'button', className: (on ? 'btn-plot is-primary' : 'btn-line') + ' btn-xs-cc', onclick: fn, disabled: off, dataset: data, title }, label);
  const refName = (id) => { const e = S.sideOf(S3.sk, id); return e ? t('s3d.spline.side', { id: e.spline.id, n: e.side + 1 }) : id; };
  function relWords(c) {
    const names = c.refs.map(refName).join(', ');
    const value = c.type === 'diameter' ? diameterText(fmt(c.value), ' ') : fmt(c.value ?? 0);
    return tw('s3d.rel.' + c.type) + (c.value !== undefined ? ' ' + value + (c.type === 'angle' ? '°' : ' mm') : '') + ' · ' + names;
  }
  /** A dimension's value typed in the list. */
  function editValue(id, box) {
    const c = S3.sk.constraints.find((x) => x.id === id), got = readValue(box.value, c.type);
    if (got && S.valueOk(S3.sk, c.type, c.refs, got.value, id)) { act(() => setValue(S3.sk.constraints.find((x) => x.id === id), got)); return; }
    if (got) refused(c.type);
    box.value = c.expr ?? fmt(c.value);
  }
  /** MW.1697: radius, diameter or length for a dimension already made: the value converts and nothing moves; one undo step. */
  function changeKind(id, type) {
    let dropped = false;
    act(() => {
      const c = S3.sk.constraints.find((x) => x.id === id), was = c.type, expr = c.expr;
      if (!S.setRoundKind(S3.sk, id, type) || !expr || was === type) return;
      if (was === 'radius' && type === 'diameter') c.expr = `2 * (${expr})`;
      else if (was === 'diameter' && type === 'radius') c.expr = `(${expr}) / 2`;
      else { delete c.expr; dropped = true; }
    });
    if (dropped) status(tw('s3d.dim.equation_dropped'), true);
  }
  function panel() {
    if (!S3 || !card) return;
    const res = S3.result, dim = dimensionKind(), sel = [...S3.sel];
    const free = !S3.sk.points.length && !S3.sk.meets ? t('s3d.empty') : res?.conflicts.length ? t('s3d.conflict', { n: res.conflicts.length }) : res?.dof ? t('s3d.free', { n: res.dof }) : t('s3d.full');
    const plane = h('select', { className: 'form-select form-select-sm', dataset: { s3dPlane: '' }, onchange: (e) => { S3.plane = e.target.value; e.target.blur(); } }, ...planeChoices().map(([v, l]) => h('option', { value: v, selected: v === S3.plane }, l)));
    const dimRefs = dim && S.matchRefs(S3.sk, dim, sel), dimHad = dim && S3.sk.constraints.find((c) => c.type === dim && c.refs.join() === dimRefs.join());
    const value = h('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', spellcheck: false, className: 'form-control form-control-sm', style: 'width:6rem', dataset: { s3dValue: '' }, disabled: !dim,
      value: dim ? dimHad?.expr ?? fmt(S.measure(S3.sk, dim, dimRefs)) : '', onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); dimension(e.target.value); } } });
    const roundSel = S.ROUND_DIMS.includes(dim) ? h('select', { className: 'form-select form-select-sm', style: 'width:7rem', title: tw('s3d.dim.kind'), ariaLabel: tw('s3d.dim.kind'), dataset: { s3dKind: '' }, onchange: (e) => { S3.kind = e.target.value; panel(); } },
      ...S.roundKinds(S3.sk, dimRefs[0]).map((k) => h('option', { value: k, selected: k === dim }, tw('s3d.rel.' + k)))) : null;
    const lines = [...new Set(sel.map((id) => (['line', 'blend', 'meet'].includes(S.kindOf(S3.sk, id)) || isRound(id) ? id : curveId(id))).filter(Boolean))];
    const rounds = sel.filter(isRound);
    const curves = [...new Set(sel.map(curveId).filter(Boolean))];
    const reading = curves.map((id) => t('s3d.spline.length', { id, len: fmt(S.splineLength(S3.sk, id)) }));
    for (const id of sel) if (S.kindOf(S3.sk, id) === 'meet') reading.push(t('s3d.spline.length', { id, len: fmt(S.meetLength(S.meetById(S3.sk, id))) }));
    for (const id of rounds) reading.push(tw('s3d.arc.reading_dia', { id, r: fmt(S.curveGeometry(S3.sk, id).r), d: diameterText(fmt(2 * S.curveGeometry(S3.sk, id).r), ' '), len: fmt(S.curveLength(S3.sk, id)) }));
    // a picked point says where it is, so heights can be read (MW.1509)
    for (const id of sel) if (S.kindOf(S3.sk, id) === 'point') { const p = S.byId(S3.sk, id); reading.push(t('s3d.point_at', { id, x: fmt(p.x), y: fmt(p.y), z: fmt(p.z) })); }
    card.replaceChildren(
      h('div', { style: 'font-weight:600' }, t('s3d.title')),
      h('div', { className: 'd-flex gap-1 flex-wrap' },
        btn(t('s3d.tool.line'), () => setTool('line'), { s3d: 'line' }, { on: S3.tool === 'line', title: t('s3d.tool.line.title') }),
        btn(t('s3d.tool.arc'), () => setTool('arc'), { s3d: 'arc' }, { on: S3.tool === 'arc', title: t('s3d.tool.arc.title') }),
        btn(t('s3d.tool.circle'), () => setTool('circle'), { s3d: 'circle' }, { on: S3.tool === 'circle', title: t('s3d.tool.circle.title') }),
        btn(t('s3d.tool.spline'), () => setTool('spline'), { s3d: 'spline' }, { on: S3.tool === 'spline', title: t('s3d.tool.spline.title') }),
        btn(t('s3d.tool.blend'), () => setTool('blend'), { s3d: 'blend' }, { on: S3.tool === 'blend', title: t('s3d.tool.blend.title') }),
        btn(t('s3d.tool.meet'), () => setTool('meet'), { s3d: 'meet' }, { on: S3.tool === 'meet', title: t('s3d.tool.meet.title') }),
        btn(t('s3d.tool.select'), () => setTool('select'), { s3d: 'select' }, { on: S3.tool === 'select' })),
      meetCard(),
      h('label', { className: 'd-flex gap-1 align-items-center' }, t('s3d.plane'), plane),
      h('div', { className: 'd-flex gap-1 flex-wrap' }, ...[...REL, ...(rounds.length ? CURVE_REL : [])].map((k) => btn(t('s3d.rel.' + k), () => relate(k), { s3dRel: k }, { off: !S.matchRefs(S3.sk, k, sel) }))),
      h('div', { className: 'd-flex gap-1 flex-wrap' }, ...[...COPY_TOOLS, ...EDIT_TOOLS].map((k) => btn(toolName(k), () => openForm(k), { s3d: k }, { on: S3.form?.kind === k })),
        freeable() ? btn(t('s3d.copy.free'), freeSel, { s3d: 'free-copy' }) : null),
      formCard() || '',
      h('div', { className: 'd-flex gap-1 align-items-center flex-wrap' }, roundSel || h('span', {}, t(dim === 'angle' ? 's3d.angle' : 's3d.length')), dim === 'diameter' ? h('span', { dataset: { s3dSign: '' } }, DIAMETER) : null, value,
        btn(t('s3d.dimension'), () => dimension(value.value), { s3d: 'dimension' }, { off: !dim }),
        btn(t('s3d.construction'), () => act(() => { const on = !lines.every((id) => S.byId(S3.sk, id).construction); for (const id of lines) { const l = S.byId(S3.sk, id); if (on) l.construction = true; else delete l.construction; } S.syncCopies(S3.sk); }), { s3d: 'construction' }, { off: !lines.length }),
        btn(t('s3d.delete'), removeSel, { s3d: 'delete' }, { off: !sel.length })),
      curves.length ? h('div', { className: 'd-flex gap-1 flex-wrap' },
        btn(t('s3d.spline.insert'), () => insertOn(pickedSide()), { s3d: 'insert' }, { off: !pickedSide(), title: t('s3d.spline.insert.title') }),
        btn(t(curves.every((id) => S.byId(S3.sk, id).nopoly) ? 's3d.spline.show_polygon' : 's3d.spline.hide_polygon'), togglePolygon, { s3d: 'polygon' })) : '',
      reading.length ? h('div', { className: 'pc-muted', dataset: { s3dReading: '' } }, reading.join(' · ')) : '',
      h('ul', { className: 'list-unstyled mb-0', style: 'max-height:12rem;overflow:auto', dataset: { s3dList: '' } }, ...(S3.sk.patterns || []).map(recordRow), ...(S3.sk.blends || []).map(blendRow), ...(S3.sk.meets || []).map(meetRow), ...S3.sk.constraints.filter((c) => !S.TYPES[c.type].tie).map((c) => h('li', { className: 'd-flex gap-1 align-items-center' + (res?.conflicts.includes(c.id) ? ' text-danger' : ''), dataset: { s3dRow: c.type } },
        h('span', { className: 'flex-grow-1' }, relWords(c)),
        S.ROUND_DIMS.includes(c.type) ? h('select', { className: 'form-select form-select-sm', style: 'width:5.5rem', title: tw('s3d.dim.kind'), ariaLabel: tw('s3d.dim.kind'), dataset: { s3dKindEdit: c.id }, onchange: (e) => changeKind(c.id, e.target.value) },
          ...S.roundKinds(S3.sk, c.refs[0]).map((k) => h('option', { value: k, selected: k === c.type }, tw('s3d.rel.' + k)))) : null,
        c.type === 'diameter' ? h('span', { dataset: { s3dSign: c.id } }, DIAMETER) : null,
        c.value !== undefined ? h('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', spellcheck: false, value: c.expr ?? fmt(c.value), className: 'form-control form-control-sm', style: 'width:5rem', ariaLabel: relWords(c), dataset: { s3dEdit: c.id }, onchange: (e) => editValue(c.id, e.target) }) : null,
        h('button', { type: 'button', className: 'btn-close', style: 'font-size:.6rem', ariaLabel: t('s3d.remove_relation'), onclick: () => act(() => { S3.sk.constraints = S3.sk.constraints.filter((x) => x.id !== c.id); }) })))),
      h('div', { dataset: { s3dFree: String(res?.dof ?? '') }, style: 'font-weight:600' }, free),
      h('div', { className: 'd-flex gap-1 flex-wrap' },
        btn(t('s3d.undo'), () => step('undo', 'redo'), { s3d: 'undo' }, { off: !S3.undo.length }),
        btn(t('s3d.redo'), () => step('redo', 'undo'), { s3d: 'redo' }, { off: !S3.redo.length }),
        btn(t('s3d.finish'), finish, { s3d: 'finish' }, { on: true }),
        btn(t('s3d.cancel'), cancel, { s3d: 'cancel' })));
    hintEl = hintEl || h('div', { className: 'pc-muted', dataset: { s3dHint: '' } });
    card.append(hintEl);
    hint();
  }

  // ---------------------------------------------------------------- open and close
  const events = [['pointerdown', down], ['pointerdown', rightDown], ['pointermove', move], ['pointerup', up], ['pointerup', rightUp], ['dblclick', dbl], ['contextmenu', menu]];
  function open(id) {
    if (S3) { if (S3.id !== id) status(t('s3d.busy'), true); return; }
    if (ST.mode !== 'model') { status(t('s3d.model_only'), true); return; }
    const f = id ? P.featureById(ST.part, id) : null;
    const from = S.clone3d(f ? ST.regen?.results.get(id)?.sketch3d || f.sketch3d : S.newSketch3d());
    // the equations that drive its dimensions travel with the relations while the sketch is open (MW.1697)
    for (const c of from.constraints) { delete c.expr; const l = f && ST.part.params?.links?.find((x) => x.target === id + '.' + c.id); if (l) { c.expr = l.expr; c.value = f.sketch3d.constraints.find((x) => x.id === c.id)?.value ?? c.value; } }
    S3 = { id: f ? id : null, part: ST.part, sk: S.clone3d(from), undo: [], redo: [], tool: f ? 'select' : 'line', chain: null, pending: [], right: null, sel: new Set(), arcPts: [], ring: null, blendFrom: null, endHover: null, meetFirst: null, meetHover: null, form: null, preview: null, plane: 'base', baseAxis: null, hover: null, typed: '', drag: null, refs: null, regen: ST.regen, result: null };
    ST.pick = null; ST.view.setHighlight(null);
    art = svg('svg', { width: '100%', height: '100%' });
    // no margin: with several files open the tab bar's rule would push it down once more than the view it is placed on
    layer = h('div', { style: 'position:absolute;margin:0;pointer-events:none;z-index:4;overflow:hidden', dataset: { s3dLayer: '' } });
    layer.append(art);
    card = h('div', { className: 'card p-2 shadow d-flex flex-column gap-1', style: 'position:absolute;z-index:5;top:.5rem;left:.5rem;width:19rem;max-height:calc(100% - 1rem);overflow:auto;font-size:.8125rem', dataset: { s3dPanel: '' }, role: 'group', ariaLabel: t('s3d.title') });
    hintEl = null;
    host.append(layer, card);
    for (const [n, fn] of events) host.addEventListener(n, fn, true);
    window.addEventListener('keydown', key, true);
    solve(); ctx.show(); draw(); panel();
    status(t('s3d.opened'), true);
    ST.notes?.markers();   // MW.1710: this sketch's notes show while it is open
  }
  function close() {
    if (!S3) return;
    for (const [n, fn] of events) host.removeEventListener(n, fn, true);
    window.removeEventListener('keydown', key, true);
    leaveMeet();
    layer.remove(); card.remove(); layer = art = card = hintEl = null;
    S3 = null;
    ctx.show();
  }
  function cancel() { close(); ST.notes?.refresh(); status(t('s3d.cancelled')); }
  function finish() {
    endChain(); endSpline(); S3.arcPts = []; S3.ring = null;
    const { id, sk } = S3;
    if (!sk.lines.length && !sk.splines?.length && !sk.arcs?.length && !sk.circles?.length && !sk.meets?.length && !id) { cancel(); return; }
    const data = S.clone3d(sk);
    for (const m of data.meets || []) delete m.n;   // ORS4.25: seen and accepted as they are now; the next rebuild counts the pieces again
    const equations = new Map();
    for (const c of data.constraints) { if (c.expr) equations.set(c.id, c.expr); delete c.expr; }
    close();
    let made = id;
    if (id) commit(t('s3d.undo_edit'), () => { const f = P.featureById(ST.part, id); if (f) { f.sketch3d = data; keepEquations(id, equations); } });
    else commit(t('s3d.undo_add'), () => { made = P.addFeature(ST.part, 'sketch3d', { sketch3d: data }).id; keepEquations(made, equations); });
    ST.sel = { kind: 'feature', id: made };
    renderAll();
  }

  /** MW.1697: the part's equations for this sketch's dimensions are those the closed sketch holds. */
  function keepEquations(fid, equations) {
    const part = ST.part;
    if (!equations.size && !part.params) return;
    const p = PP.paramsOf(part);
    p.links = p.links.filter((l) => !l.target.startsWith(fid + '.') || equations.has(l.target.slice(fid.length + 1)));
    for (const [cid, expr] of equations) PR.setLink(p, PP.partAdapter, part, fid + '.' + cid, expr);
    PP.tidyParams(part);
  }

  /** Called after the view draws a frame (and when the part under the sketch changes). */
  function redraw() {
    if (!S3) return;
    if (ST.part !== S3.part || ST.mode !== 'model') { close(); return; }   // another file, or another kind of work
    if (ST.regen !== S3.regen) { S3.regen = ST.regen; S3.refs = null; }   // the part was rebuilt: snap to it as it now is
    draw();
  }

  return {
    pending: () => pendingShape() || !!S3?.rightPending,
    open, cancel, finish, redraw,
    get active() { return !!S3; },
    get editing() { return S3?.id ?? null; },
    get sketch() { return S3?.sk ?? null; },
    undo: () => step('undo', 'redo'),
    redo: () => step('redo', 'undo'),
    screen: (p) => screen(p).slice(0, 2),   // tests
    noteMode: () => { if (!S3) return; S3.noteHover = null; draw(); hint(); },   // MW.1710: the Note command went on or off
    select: (item) => { if (!S3) return; S3.sel = new Set([item]); draw(); panel(); },
  };
}
