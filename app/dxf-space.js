/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the engine's words are keys (dxf.sp.*, dxf.sk.*); dxf-sketch-ui.js words them. */
/**
 * dxf-space.js — a DXF file as curves in space, heights kept (0.15). DOM-free, Node-testable. Beside dxf-sketch.js, which
 * lays the same file flat; the reading is the same (dxfread/, copied by tools/dxfread/sync.mjs).
 *
 *   fileHeights(model) -> { varies, min, max }       z over everything that could become a curve, in file units
 *   importCurves(model, { unit: 'auto'|UNIT_KEYS, layers: null|[names], join: mm }) -> { curves, report }
 *     curves = [{ name, layer, curve }]              curve = a cc-nurbs curve { deg, knots, cvs, w }, in mm, x y z as in the file
 *     report = { unit, made: { line, polyline, arc, circle, ellipse, spline }, skipped: { TYPE: n }, notes: [{ key, vars }],
 *                joined: pieces that went into a longer curve, total: curves, points: control points, heights: { min, max } mm | null,
 *                over: null | { key, vars } (too much to add: curves is then empty) }
 *
 * What becomes a curve: LINE (two points), LWPOLYLINE and POLYLINE, 2D and 3D (straights; bulges as arcs in the polyline's own
 * plane), ARC, CIRCLE, ELLIPSE (exact), SPLINE (the same degree, knots, control points and weights; a knot vector that is not
 * clamped is clamped by knot insertion, which does not change the shape; fit points only: a cubic through them), block copies
 *   importSketch3d(model, { unit, layers, join, hold }) -> { sketch, report }   (MW.1509) the same file as a 3D sketch (sketch3d.js):
 *     lines, arcs and circles stay what they are, ellipses and splines become splines, ends within `join` share one point.
 *
 * moved, turned, scaled and tilted. Curves of one layer whose ends meet within the join distance, where exactly two meet, become
 * one curve. POINT and everything that is not a curve is left out and counted by type.
 */
import * as C from './nurbs/curve.js';
import { interpolate } from './nurbs/fit.js';
import { knotProblem } from './nurbs/basis.js';
import * as S3 from './sketch3d.js';
import { sketchSplines } from './dxf-space-fit.js';
import { sketchLines } from './dxf-space-lines.js';
import { describeDxf, modelSpace, layerInfo, unitByKey, bulgeArc, MAX_ENTITIES } from './dxf-sketch.js';

/** Curves one import may add (the Surfaces list shows and draws each one), and control points in all of them together. */
export const MAX_SPACE_CURVES = 1000;
export const MAX_SPACE_POINTS = 100000;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- 3D affine: p' = o + x px + y py + z pz

const IDT = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], o: [0, 0, 0] };
const lin = (m, p) => [0, 1, 2].map((k) => m.x[k] * p[0] + m.y[k] * p[1] + m.z[k] * p[2]);
const apply = (m, p) => lin(m, p).map((v, k) => v + m.o[k]);
const compose = (a, b) => ({ x: lin(a, b.x), y: lin(a, b.y), z: lin(a, b.z), o: apply(a, b.o) });
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit3 = (v) => { const l = Math.hypot(...v); return l > 0 ? v.map((x) => x / l) : null; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const xyz = (p) => [p?.x || 0, p?.y || 0, p?.z || 0];
const move = (m, c) => ({ deg: c.deg, knots: c.knots, cvs: c.cvs.map((p) => apply(m, p)), w: c.w });

/** The plane of an entity with this extrusion direction (the DXF reference's arbitrary axis algorithm), as an affine. */
export function planeOfExtrusion(ex) {
  const n = unit3(xyz(ex || { x: 0, y: 0, z: 1 })) || [0, 0, 1];
  const ax = unit3(Math.abs(n[0]) < 1 / 64 && Math.abs(n[1]) < 1 / 64 ? cross([0, 1, 0], n) : cross([0, 0, 1], n));
  return { x: ax, y: cross(n, ax), z: n, o: [0, 0, 0] };
}

// ---------------------------------------------------------------- entities -> pieces

/** A run of straight segments, repeated points taken out; null when nothing is left of it. */
function straight(pts) {
  const out = [];
  for (const p of pts) if (!out.length || dist(out[out.length - 1], p) > 1e-9) out.push(p);
  return out.length < 2 ? null : C.polyline(out);
}

/** A polyline in its plane (vertices { x, y, bulge }) as one curve in that plane's coordinates, at height `z`. */
function flatPolyline(vs, closed, z) {
  const n = vs.length;
  if (n < 2) return null;
  const P = vs.map((v) => [v.x, v.y, z]);
  if (!vs.some((v, i) => (v.bulge || 0) !== 0 && (closed || i < n - 1))) return straight(closed ? [...P, P[0]] : P);
  const pieces = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = P[i], b = P[(i + 1) % n];
    if (dist(a, b) <= 1e-9) continue;
    const bulge = vs[i].bulge || 0, arc = bulgeArc(a, b, bulge);
    if (!arc) { pieces.push(C.line(a, b)); continue; }
    const a0 = Math.atan2(arc.s[1] - arc.c[1], arc.s[0] - arc.c[0]);
    let a1 = Math.atan2(arc.e[1] - arc.c[1], arc.e[0] - arc.c[0]);
    if (a1 <= a0) a1 += TAU;
    const c = C.arc([arc.c[0], arc.c[1], z], [1, 0, 0], [0, 1, 0], arc.r, a0, a1);
    pieces.push(bulge < 0 ? C.reverse(c) : c);
  }
  if (!pieces.length) return null;
  return pieces.length === 1 ? pieces[0] : C.join(pieces, 1e-6 * Math.max(1, ...P.map((p) => Math.hypot(...p) * 1e-6)));
}

/** The same curve with a clamped knot vector (knot insertion at both ends of its domain, then the outside cut off). */
export function clampCurve(deg, knots, cvs, w) {
  const U = knots.slice();
  let P = cvs.map((p, i) => { const wi = w ? w[i] : 1; return [p[0] * wi, p[1] * wi, p[2] * wi, wi]; });
  const lo = U[deg], hi = U[cvs.length];
  if (!(hi > lo)) return null;
  const mult = (u) => U.reduce((n, v) => n + (v === u ? 1 : 0), 0);
  for (const u of [lo, hi]) {
    while (mult(u) < deg) {
      // Boehm: insert u once, after the last knot <= u
      let k = 0;
      while (k + 1 < U.length && U[k + 1] <= u) k++;
      const Q = [];
      for (let i = 0; i <= P.length; i++) {
        if (i <= k - deg) { Q.push(P[i]); continue; }
        if (i > k) { Q.push(P[i - 1]); continue; }
        const a = (u - U[i]) / (U[i + deg] - U[i]);
        if (a === 0) { Q.push(P[i - 1]); continue; }   // a knot already at u
        Q.push([0, 1, 2, 3].map((j) => (1 - a) * P[i - 1][j] + a * P[i][j]));
      }
      P = Q; U.splice(k + 1, 0, u);
    }
  }
  // the control point at lo and at hi: deg equal knots from index i put the curve through control point i - 1
  const first = U.indexOf(lo) + (mult(lo) - deg) - 1, last = U.indexOf(hi) - 1;
  const cut = P.slice(first, last + 1);
  const mid = U.filter((v) => v > lo && v < hi);
  const full = [...Array(deg + 1).fill(lo), ...mid, ...Array(deg + 1).fill(hi)];
  return { deg, knots: full, cvs: cut.map((q) => [q[0] / q[3], q[1] / q[3], q[2] / q[3]]), w: cut.map((q) => q[3]) };
}

function splineCurve(e, note) {
  const deg = e.degree || 3, ctl = (e.control || []).map(xyz), U = e.knots || [];
  if (deg <= C.MAX_DEG && ctl.length >= deg + 1 && U.length === ctl.length + deg + 1) {
    const w = e.weights && e.weights.length === ctl.length && (e.rational || e.weights.some((v) => v !== e.weights[0])) ? e.weights : null;
    let c = { deg, knots: U.slice(), cvs: ctl, w };
    if (knotProblem(U, deg, ctl.length) === 'nurbs.err.knots_clamp') c = U.every((v, i) => !i || v >= U[i - 1]) ? clampCurve(deg, U, ctl, w) : null;
    if (!c) return null;
    try { return C.cleanCurve(c); } catch { return null; }
  }
  const fit = (e.fit || []).map(xyz).filter((p, i, a) => i === 0 || dist(p, a[i - 1]) > 1e-9);
  if (e.closed && fit.length > 2 && dist(fit[0], fit[fit.length - 1]) > 1e-9) fit.push(fit[0]);
  if (fit.length < 2) return null;
  note('dxf.sp.fit_spline');
  return interpolate(fit, Math.min(3, fit.length - 1));
}

/** The straights and arcs of a polyline with bulges, in its plane: { t: 'line', a, b } | { t: 'arc', c, r, a0, a1 } (CCW). */
function flatSegments(vs, closed, z) {
  const n = vs.length, P = vs.map((v) => [v.x, v.y, z]), out = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = P[i], b = P[(i + 1) % n];
    if (dist(a, b) <= 1e-9) continue;
    const arc = bulgeArc(a, b, vs[i].bulge || 0);
    if (!arc) { out.push({ t: 'line', a, b }); continue; }
    const a0 = Math.atan2(arc.s[1] - arc.c[1], arc.s[0] - arc.c[0]);
    let a1 = Math.atan2(arc.e[1] - arc.c[1], arc.e[0] - arc.c[0]);
    if (a1 <= a0) a1 += TAU;
    out.push({ t: 'arc', c: [arc.c[0], arc.c[1], z], r: arc.r, a0, a1 });
  }
  return out;
}

/** Walk model space (block copies followed) into pieces [{ layer, kind, curve }] in DXF units. */
function collect(model, want, note, skip) {
  const blocks = new Map(model.blocks.map((b) => [b.name, b]));
  const ms = modelSpace(model);
  const out = [];
  let budget = MAX_ENTITIES;
  const walk = (entities, T, depth, inherit) => {
    for (const e of entities) {
      if (budget-- <= 0) { note('dxf.sk.too_many'); return; }
      if (e.invisible) continue;
      const layer = e.layer === '0' && inherit ? inherit : e.layer;
      if (!want(layer)) continue;
      const type = e.type;
      if (type === 'INSERT' || type === 'MINSERT') {
        const b = blocks.get(e.block);
        if (!b || depth > 8) { skip(type); continue; }
        if (type === 'MINSERT') note('dxf.sk.minsert');
        const s = [e.scale?.x ?? 1, e.scale?.y ?? 1, e.scale?.z ?? 1], th = e.rotation || 0, co = Math.cos(th), si = Math.sin(th);
        const R = { x: [co * s[0], si * s[0], 0], y: [-si * s[1], co * s[1], 0], z: [0, 0, s[2]], o: xyz(e.insert) };
        const back = { ...IDT, o: xyz(b.base).map((v) => -v) };
        walk(b.entities, compose(T, compose(planeOfExtrusion(e.extrusion), compose(R, back))), depth + 1, layer);
        continue;
      }
      let curve = null, M = T, kind = null, segs = null;   // segs: what a 3D sketch keeps as it is (lines and arcs)
      try {
        switch (type) {
          case 'LINE': kind = 'line'; curve = straight([xyz(e.start), xyz(e.end)]); break;
          case 'CIRCLE': case 'ARC': {
            const c = xyz(e.center);
            let a0 = 0, a1 = TAU;
            if (type === 'ARC') { a0 = e.startAngle; a1 = e.endAngle; while (a1 <= a0) a1 += TAU; }
            kind = type === 'ARC' ? 'arc' : 'circle';
            if (e.radius > 0) curve = C.arc(c, [1, 0, 0], [0, 1, 0], e.radius, a0, a1);
            if (e.radius > 0) segs = [type === 'CIRCLE' || a1 - a0 >= TAU - 1e-9 ? { t: 'circle', c, r: e.radius } : { t: 'arc', c, r: e.radius, a0, a1 }];
            M = compose(T, planeOfExtrusion(e.extrusion)); break;
          }
          case 'LWPOLYLINE': case 'POLYLINE_2D':
            kind = 'polyline'; curve = flatPolyline(e.vertices, !!e.closed, e.elevation || 0);
            if (curve && curve.deg > 1) segs = flatSegments(e.vertices, !!e.closed, e.elevation || 0);
            M = compose(T, planeOfExtrusion(e.extrusion)); break;
          case 'POLYLINE_3D': {
            // a spline-fitted polyline also lists its frame points (flag 16): they are not on it
            const vs = e.vertices.filter((v) => !((e.flags & 4) && (v.flags & 16))).map(xyz);
            kind = 'polyline'; curve = straight(e.closed && vs.length > 2 ? [...vs, vs[0]] : vs); break;
          }
          case 'ELLIPSE': {
            const c = xyz(e.center), maj = xyz(e.majorAxis), n = planeOfExtrusion(e.extrusion).z;
            let t0 = e.startParam, t1 = e.endParam;
            while (t1 <= t0) t1 += TAU;
            kind = 'ellipse';
            if (Math.hypot(...maj) > 0 && e.ratio > 0) {
              curve = C.arc([0, 0, 0], [1, 0, 0], [0, 1, 0], 1, t0, t1);
              M = compose(T, { x: maj, y: cross(n, maj).map((v) => v * e.ratio), z: n, o: c });
            }
            break;
          }
          case 'SPLINE': kind = 'spline'; curve = splineCurve(e, note); break;
          default: skip(type); continue;
        }
      } catch { curve = null; }
      if (!curve) { skip(type); continue; }
      out.push({ layer, kind, curve: move(M, curve), segs, M });
    }
  };
  if (ms) walk(ms.entities.filter((e) => e.space !== 'paper'), IDT, 0, null);
  return out;
}

/** The lowest and highest z on the curve: its own points for straights, points on it for the rest. */
function zRange(curve, range, tol) {
  const pts = curve.deg === 1 && !curve.w ? curve.cvs : C.tessellate(curve, { tol }).points;
  for (const p of pts) { if (p[2] < range.min) range.min = p[2]; if (p[2] > range.max) range.max = p[2]; }
}

export function fileHeights(model) {
  let min = Infinity, max = -Infinity;
  const take = (z) => { if (z < min) min = z; if (z > max) max = z; };
  // a curve's height changes exactly when its control points' heights do, so they are enough to tell
  for (const q of collect(model, () => true, () => {}, () => {})) for (const p of q.curve.cvs) take(p[2]);
  // points are not curves, but they say whether the file has heights
  for (const e of modelSpace(model)?.entities || []) if (e.type === 'POINT' && e.space !== 'paper') take(e.position?.z || 0);
  if (min > max) return { varies: false, min: 0, max: 0 };
  return { varies: max - min > 1e-9 * Math.max(1, Math.abs(min), Math.abs(max)), min, max };
}

/** MW.1693: the first `max` curves of the file in mm, as they were read and not joined: what the picture shows when there are too many to add. */
export function firstCurves(model, { unit = 'auto', layers = null } = {}, max = MAX_SPACE_CURVES) {
  const info = describeDxf(model), lay = layerInfo(model), chosen = layers ? new Set(layers) : null;
  const want = (name) => (chosen ? chosen.has(name) : !(lay.get(name) && (lay.get(name).off || lay.get(name).frozen)));
  const mm = (unit !== 'auto' && unitByKey(unit)) || info.unit.mm || 1;
  const scale = { x: [mm, 0, 0], y: [0, mm, 0], z: [0, 0, mm], o: [0, 0, 0] };
  return collect(model, want, () => {}, () => {}).slice(0, max).map((q) => ({ curve: move(scale, q.curve) }));
}

// ---------------------------------------------------------------- join runs

/**
 * Curves of one layer chained where exactly two ends meet within `tol`. → [[{ i, flip }]]; a curve whose own ends meet is left alone.
 * Ends are put in cells of size tol and the 27 around a place searched, so thousands of short segments stay quick.
 */
function runsOf(pieces, ends, tol) {
  const cell = new Map(), nodes = [], at = [];
  const size = Math.max(tol, 1e-9);
  const nodeOf = (layer, p) => {
    const c = p.map((v) => Math.floor(v / size));
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      for (const k of cell.get(layer + '\u0000' + (c[0] + x) + ',' + (c[1] + y) + ',' + (c[2] + z)) || []) if (dist(nodes[k].p, p) <= tol) return k;
    }
    const k = nodes.length;
    nodes.push({ p, list: [] });
    const key = layer + '\u0000' + c.join(',');
    if (!cell.has(key)) cell.set(key, []);
    cell.get(key).push(k);
    return k;
  };
  pieces.forEach((q, i) => {
    const [a, b] = ends[i];
    if (!(tol > 0) || dist(a, b) <= tol) return;
    at[i] = [nodeOf(q.layer, a), nodeOf(q.layer, b)];
    nodes[at[i][0]].list.push(i); nodes[at[i][1]].list.push(i);
  });
  const used = new Array(pieces.length).fill(false), runs = [];
  const follow = (i, from) => {
    const run = [];
    let k = from;
    while (i !== undefined && !used[i]) {
      used[i] = true;
      const flip = at[i][0] !== k;
      run.push({ i, flip });
      k = at[i][flip ? 0 : 1];
      i = nodes[k].list.length === 2 ? nodes[k].list.find((j) => j !== i && !used[j]) : undefined;
    }
    return run;
  };
  // open runs start at an end or a branch; what is left after them closes on itself
  pieces.forEach((q, i) => { if (at[i] && !used[i]) for (const k of at[i]) if (nodes[k].list.length !== 2 && !used[i]) runs.push({ first: i, run: follow(i, k) }); });
  pieces.forEach((q, i) => { if (at[i] && !used[i]) runs.push({ first: i, run: follow(i, at[i][0]) }); });
  pieces.forEach((q, i) => { if (!at[i]) runs.push({ first: i, run: [{ i, flip: false }] }); });
  return runs.sort((a, b) => a.first - b.first).map((r) => r.run);
}

function mergeRun(pieces, run, tol) {
  const list = run.map(({ i, flip }) => (flip ? C.reverse(pieces[i].curve) : pieces[i].curve));
  if (list.length === 1) return list[0];
  if (list.every((c) => c.deg === 1 && !c.w)) {
    const pts = [];
    for (const c of list) for (let k = pts.length ? 1 : 0; k < c.cvs.length; k++) pts.push(c.cvs[k]);
    return straight(pts);
  }
  return C.join(list, tol * 1.01 + 1e-9);
}

export function importCurves(model, { unit = 'auto', layers = null, join = 0.01 } = {}) {
  const notes = [], skipped = {};
  const info = describeDxf(model);
  const lay = layerInfo(model);
  const chosen = layers ? new Set(layers) : null;
  const want = (name) => (chosen ? chosen.has(name) : !(lay.get(name) && (lay.get(name).off || lay.get(name).frozen)));
  const note = (key, vars = {}) => { const n = notes.find((x) => x.key === key); if (n) n.vars.n = (n.vars.n || 1) + 1; else notes.push({ key, vars: { n: 1, ...vars } }); };
  const skip = (type) => { skipped[type] = (skipped[type] || 0) + 1; };
  if (!chosen) { const off = info.layers.filter((l) => l.hidden); const n = off.reduce((s, l) => s + l.count, 0); if (n) notes.push({ key: 'dxf.sk.hidden_layers', vars: { n, layers: off.length } }); }
  let mm, from;
  if (unit !== 'auto' && unitByKey(unit)) { mm = unitByKey(unit); from = 'override'; }
  else if (info.unit.mm) { mm = info.unit.mm; from = 'file'; }
  else { mm = 1; from = 'default'; notes.push({ key: 'dxf.sk.no_unit', vars: {} }); }
  const tol = Math.max(0, join) || 0;
  const scale = { x: [mm, 0, 0], y: [0, mm, 0], z: [0, 0, mm], o: [0, 0, 0] };
  const pieces = [], ends = [];
  const made = { line: 0, polyline: 0, arc: 0, circle: 0, ellipse: 0, spline: 0 };
  for (const q of collect(model, want, note, skip)) {
    const c = move(scale, q.curve);
    if (q.kind === 'line' && tol > 0 && dist(c.cvs[0], c.cvs[c.cvs.length - 1]) <= tol * 0.5) { note('dxf.sk.short_line'); continue; }
    const e = C.endsOf(c);
    pieces.push({ layer: q.layer, kind: q.kind, curve: c });
    ends.push([e.start, e.end]);
    made[q.kind]++;
  }
  const runs = runsOf(pieces, ends, tol);
  const report = { unit: { key: info.unit.key && from === 'file' ? info.unit.key : unit !== 'auto' ? unit : 'mm', mm, from, code: info.unit.code },
    made, skipped, notes, joined: 0, total: runs.length, points: 0, heights: null, over: null, version: info.version };
  report.points = pieces.reduce((n, q) => n + q.curve.cvs.length, 0);
  if (runs.length > MAX_SPACE_CURVES) report.over = { key: 'dxf.sp.too_many', vars: { n: runs.length, max: MAX_SPACE_CURVES } };
  else if (report.points > MAX_SPACE_POINTS) report.over = { key: 'dxf.sp.too_many_points', vars: { n: report.points, max: MAX_SPACE_POINTS } };
  if (report.over) return { curves: [], report };

  const curves = [];
  const range = { min: Infinity, max: -Infinity };
  for (const run of runs) {
    const layer = pieces[run[0].i].layer;
    let curve;
    try { curve = C.cleanCurve(mergeRun(pieces, run, tol)); } catch {
      // a run that cannot be made one curve keeps its pieces
      for (const { i } of run) curves.push({ layer: pieces[i].layer, curve: pieces[i].curve });
      continue;
    }
    if (run.length > 1) report.joined += run.length;
    curves.push({ layer, curve });
  }
  const per = new Map(), seen = new Map();
  for (const c of curves) per.set(c.layer, (per.get(c.layer) || 0) + 1);
  for (const c of curves) {
    const n = (seen.get(c.layer) || 0) + 1;
    seen.set(c.layer, n);
    c.name = per.get(c.layer) > 1 ? c.layer + ' ' + n : c.layer;
    zRange(c.curve, range, 0.001);
  }
  if (curves.length) report.heights = { min: range.min, max: range.max };
  report.total = curves.length;
  report.points = curves.reduce((n, c) => n + c.curve.cvs.length, 0);
  return { curves, report };
}

// ---------------------------------------------------------------- as a 3D sketch (MW.1509)

export const FIT_TOL = 0.01;   // mm: an ellipse or a spline that is not already a sketch spline is fitted within this

/** An arc or a circle of the file, moved to mm; null when the block copy it sits in bends it out of round. */
function roundPiece(seg, M) {
  const x = lin(M, [1, 0, 0]), y = lin(M, [0, 1, 0]), lx = Math.hypot(...x), ly = Math.hypot(...y);
  if (!(lx > 0) || Math.abs(lx - ly) > 1e-9 * lx || Math.abs(x[0] * y[0] + x[1] * y[1] + x[2] * y[2]) > 1e-9 * lx * ly) return null;
  const c = apply(M, seg.c), r = seg.r * lx, n = unit3(cross(x, y));
  if (seg.t === 'circle') return { t: 'circle', c, r, n };
  const at = (a) => apply(M, [seg.c[0] + seg.r * Math.cos(a), seg.c[1] + seg.r * Math.sin(a), seg.c[2]]);
  return { t: 'arc', c, r, n, a: at(seg.a0), b: at(seg.a1), sweep: seg.a1 - seg.a0 };
}

/** Make an arc exact for end points that were moved by the join: the center goes to the bisector, the normal square to both. */
function reseat(c, n, a, b) {
  const chord = unit3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), mid = [0, 1, 2].map((k) => (a[k] + b[k]) / 2);
  const d = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const v = [0, 1, 2].map((k) => c[k] - mid[k]), along = d(v, chord), off = v.map((x, k) => x - along * chord[k]), l = Math.hypot(...off);
  const u = l > 1e-9 ? off.map((x) => x / l) : null;
  let m = n.map((x, k) => x - d(n, chord) * chord[k]);
  if (u) { const q = d(m, u); m = m.map((x, k) => x - q * u[k]); }
  return { c: off.map((x, k) => mid[k] + x), n: unit3(m) || n };
}

export function importSketch3d(model, { unit = 'auto', layers = null, join = 0.01, hold = false } = {}) {
  const notes = [], skipped = {};
  const info = describeDxf(model);
  const lay = layerInfo(model);
  const chosen = layers ? new Set(layers) : null;
  const want = (name) => (chosen ? chosen.has(name) : !(lay.get(name) && (lay.get(name).off || lay.get(name).frozen)));
  const note = (key, vars = {}) => { const n = notes.find((x) => x.key === key); if (n) n.vars.n = (n.vars.n || 1) + 1; else notes.push({ key, vars: { n: 1, ...vars } }); };
  const skip = (type) => { skipped[type] = (skipped[type] || 0) + 1; };
  if (!chosen) { const off = info.layers.filter((l) => l.hidden); const n = off.reduce((s, l) => s + l.count, 0); if (n) notes.push({ key: 'dxf.sk.hidden_layers', vars: { n, layers: off.length } }); }
  let mm, from;
  if (unit !== 'auto' && unitByKey(unit)) { mm = unitByKey(unit); from = 'override'; }
  else if (info.unit.mm) { mm = info.unit.mm; from = 'file'; }
  else { mm = 1; from = 'default'; notes.push({ key: 'dxf.sk.no_unit', vars: {} }); }
  const tol = Math.max(1e-7, Number(join) || 0);
  const scale = { x: [mm, 0, 0], y: [0, mm, 0], z: [0, 0, mm], o: [0, 0, 0] };

  // every entity as lines, arcs, circles and curves to be splines, in mm
  const lines = [], round = [], curves = [];
  for (const q of collect(model, want, note, skip)) {
    const M = compose(scale, q.M);
    if (q.segs) {
      const made = q.segs.map((g) => (g.t === 'line' ? { t: 'line', a: apply(M, g.a), b: apply(M, g.b) } : roundPiece(g, M)));
      if (made.every(Boolean)) { for (const g of made) (g.t === 'line' ? lines : round).push({ ...g, kind: q.kind }); continue; }
      curves.push({ curve: move(scale, q.curve), kind: q.kind });
      continue;
    }
    const c = move(scale, q.curve);
    if (c.deg === 1 && !c.w) for (let i = 0; i + 1 < c.cvs.length; i++) lines.push({ t: 'line', a: c.cvs[i], b: c.cvs[i + 1], kind: q.kind });
    else curves.push({ curve: c, kind: q.kind });
  }

  const report = { unit: { key: info.unit.key && from === 'file' ? info.unit.key : unit !== 'auto' ? unit : 'mm', mm, from, code: info.unit.code },
    made: { line: 0, arc: 0, circle: 0, spline: 0 }, skipped, notes, joined: 0, fitted: null, points: 0, heights: null, over: null, free: null, version: info.version };
  const max = S3.LIMITS;
  const over = (vars) => { report.over = { key: 'dxf.s3.too_many', vars: { max: max.points, splines: max.splines, ...vars } }; return { sketch: null, report }; };
  // before any fitting or joining: a file far over the limit is refused at once
  if (lines.length > max.lines || round.length > max.points || curves.length > max.splines) { report.over = { key: 'dxf.s3.too_many_pieces', vars: { lines: lines.length, arcs: round.length, curves: curves.length, max: max.lines, splines: max.splines } }; return { sketch: null, report }; }

  let fit = { curves: 0, pieces: 0, tol: FIT_TOL, dev: 0 };
  const splines = [];
  for (const q of curves) {
    let got = null;
    try { got = sketchSplines(q.curve, FIT_TOL); } catch { got = null; }
    if (!got) { skip(q.kind.toUpperCase()); continue; }
    for (const part of got.parts) splines.push(part.cvs);
    if (!got.exact) { fit.curves++; fit.pieces += got.parts.length; fit.dev = Math.max(fit.dev, got.dev); }
    if (splines.length > max.splines) { report.over = { key: 'dxf.s3.too_many_pieces', vars: { lines: lines.length, arcs: round.length, curves: splines.length, max: max.lines, splines: max.splines } }; return { sketch: null, report }; }
  }
  if (fit.curves) report.fitted = fit;

  const sk = S3.newSketch3d(), cell = new Map();
  let ends = 0, shared = 0;
  const key = (c) => c[0] + ',' + c[1] + ',' + c[2];
  /** The point at an end: the one already within the join distance, else a new one. */
  const node = (p) => {
    const c = p.map((v) => Math.floor(v / tol));
    ends++;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      for (const n of cell.get(key([c[0] + x, c[1] + y, c[2] + z])) || []) if (dist(n.p, p) <= tol) { shared++; return n; }
    }
    const n = { p: p.slice(0, 3), id: null };
    if (!cell.has(key(c))) cell.set(key(c), []);
    cell.get(key(c)).push(n);
    return n;
  };
  // a node becomes a point only when a piece really uses it
  const own = (p) => { sk.points.push({ id: 'P' + (sk.points.length + 1), x: p[0], y: p[1], z: p[2] }); return 'P' + sk.points.length; };
  const at = (n) => n.id || (n.id = own(n.p));
  const list = (k) => (sk[k] ||= []);
  // arcs and curves first: a shared point lands exactly on their ends, the straights follow
  for (const g of round) {
    if (g.t === 'circle') { if (g.r > tol) list('circles').push({ id: 'O' + (list('circles').length + 1), c: own(g.c), r: g.r, n: g.n }); else note('dxf.sk.short_line'); continue; }
    const a = node(g.a), b = node(g.b);
    if (a === b) {   // the ends meet: all the way round is a circle, a sliver is nothing
      if (g.sweep > Math.PI) list('circles').push({ id: 'O' + (list('circles').length + 1), c: own(g.c), r: g.r, n: g.n }); else note('dxf.sk.short_line');
      continue;
    }
    const s = reseat(g.c, g.n, a.p, b.p), ai = at(a), bi = at(b);
    list('arcs').push({ id: 'A' + (list('arcs').length + 1), c: own(s.c), a: ai, b: bi, n: s.n });
  }
  for (const cvs of splines) {
    const a = node(cvs[0]), b = node(cvs[cvs.length - 1]);
    if (a === b || cvs.length < 3) { note('dxf.sk.short_line'); continue; }
    const ids = [at(a), ...cvs.slice(1, -1).map(own), at(b)];
    list('splines').push({ id: 'S' + (list('splines').length + 1), pts: ids, degree: ids.length === 3 ? 2 : 3 });
  }
  for (const g of lines) {
    const a = node(g.a), b = node(g.b);
    if (a === b) { note('dxf.sk.short_line'); continue; }
    sk.lines.push({ id: 'L' + (sk.lines.length + 1), a: at(a), b: at(b) });
  }
  for (const k of ['arcs', 'circles', 'splines']) if (sk[k] && !sk[k].length) delete sk[k];
  report.made = { line: sk.lines.length, arc: sk.arcs?.length || 0, circle: sk.circles?.length || 0, spline: sk.splines?.length || 0 };
  report.joined = shared;
  report.points = sk.points.length;
  if (sk.points.length > max.points || sk.lines.length > max.lines) return over({ points: sk.points.length, lines: sk.lines.length });
  if (hold) for (const p of sk.points) sk.constraints.push({ id: 'C' + (sk.constraints.length + 1), type: 'fixed', refs: [p.id], at: [p.x, p.y, p.z] });
  let lo = Infinity, hi = -Infinity;
  const take = (z) => { if (z < lo) lo = z; if (z > hi) hi = z; };
  // MW.1693: the heights of the curves themselves (an arc can rise above its ends, a spline stays under its control points),
  // from the same points the picture draws, so the two say the same
  for (const line of sketchLines(sk)) for (const p of line.pts) take(p[2]);
  if (lo <= hi) report.heights = { min: lo, max: hi };
  report.total = report.made.line + report.made.arc + report.made.circle + report.made.spline;
  return { sketch: sk, report };
}
