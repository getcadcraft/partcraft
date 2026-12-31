/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ws-form.js — the Form workspace (freeform surfacing, like a T-spline "Form"): push and pull a control cage
 * whose Catmull–Clark limit surface is the shape, then Finish turns it into a `form` feature of the part history
 * (surface.js / form-brep.js build it as exact B-spline patches). DOM-free at the top level; the page is reached
 * only through `host` inside the hooks.
 *
 * State: the cage being edited is the part's study `form` = { cage (form.js), editing: feature id | null } — so
 * every edit is one undo step of the part history (Ctrl+Z works) and an unfinished form is saved with the part.
 * Viewer state (selection, gizmo mode, display, analysis) lives here.
 * Overlays: form-surface (limit surface or the cage's faces), form-cage (edges; creases in the pick colour),
 * form-verts, form-sel (picked edges and faces), form-gizmo (three's TransformControls), form-dots (face clicks).
 * Picking: nearest cage vertex within 9 px, else nearest edge within 7 px, else the face under the pointer
 * (screen-space, own raycast); Shift adds or drops.
 */
import { registerWorkspace } from './workspaces.js';
import { registerStudyReader, nextName } from './part.js';
import * as FM from './form.js';
import { carryFaceIds } from './form-mesh.js';   // MW.1688
import * as FF from './formfill.js';   // MW.1689: From edges, a form sheet on a loop of the body
import { ff } from './formfill-words.js';
import { readFollow } from './surface.js';   // MW.1730
import * as FC from './formface.js';   // MW.1730
import { cagePoints, inWay } from './form-inway.js';   // MW.1730: hide what is in the way while a form is edited
import { listBodies } from './body-shells.js';
import { meshTarget } from './form-pull.js';
import { isBodyHidden } from './bodies.js';
import { referenceImports } from './refimport.js';
import * as V from './vec.js';
import { planeFrame, faceRefAt } from './kernel.js';
import { profile, pointXY, insideLoops, loopArea } from './sketch.js';   // MW.1257: From an outline
import { regionsAt } from './brep-design.js';
import { circleOf } from './snap-marks.js';
import { curvature, zebra } from './surface.js';
import { describeReport } from './form-brep.js';
import { exactWhy } from './exact-client.js';
import { t } from './i18n.js';
import { fw } from './form-weight-words.js';   // MW.1632
import * as PU from './part-units.js';   // MW.1106: the loop's value box reads and shows the part's unit

registerStudyReader('form', (raw, { ids }) => {
  if (!raw || typeof raw !== 'object') throw new Error(t('form.file.study_bad'));
  const cage = FM.readForm(raw.cage);
  const fill = readFill(raw.fill, cage);   // MW.1689
  return { cage, editing: typeof raw.editing === 'string' && ids.has(raw.editing) ? raw.editing : null, ...(fill ? { fill } : {}) };
});

/** MW.1689: what a form made from edges remembers beside its cage (untrusted when it comes from a file; the step's own reader checks it again). */
function readFill(x, cage) {
  if (!x || typeof x !== 'object') return null;
  const ref = (r) => r && typeof r.name === 'string' && r.name.length < 400 && Array.isArray(r.at) && r.at.length === 3 && r.at.every(Number.isFinite);
  if (!Array.isArray(x.hold) || !x.hold.every((h) => Array.isArray(h) && Number.isInteger(h[0]) && h[0] >= 0 && h[0] < cage.verts.length && Number.isFinite(h[1])) || !Number.isInteger(x.sides) || !['replace', 'sheet'].includes(x.mode)) return null;
  const out = { hold: x.hold.map((h) => [h[0], h[1]]), sides: x.sides, mode: x.mode, want: x.want && Array.isArray(x.want.dir) ? { dir: [...x.want.dir], key: typeof x.want.key === 'string' ? x.want.key : null } : null };
  if (typeof x.sheet === 'string') out.sheet = x.sheet;
  else if (ref(x.on)) out.on = { name: x.on.name, at: [...x.on.at] };
  else if (Array.isArray(x.rim) && x.rim.every((e) => Array.isArray(e?.faces) && e.faces.length === 2 && e.faces.every((n) => typeof n === 'string' && n.length < 400) && Array.isArray(e.at) && e.at.every(Number.isFinite))) out.rim = x.rim.map((e) => ({ faces: [...e.faces], at: [...e.at] }));
  else return null;
  if (ref(x.inner)) out.inner = { name: x.inner.name, at: [...x.inner.at] };
  Object.assign(out, out.on && readFollow(x, cage));   // MW.1730
  return out;
}

const S = {
  fill: null,   // MW.1689: From edges, while it is being set up
  hide: 'way', hideKey: '', hideT: 0, onView: null, solids: null,   // MW.1730: what of the part is hidden while a form is edited (view only)
  sel: { verts: [], edges: [], faces: [] }, mode: 'translate', soft: 0, display: 'smooth', analysis: 'none', size: 100, divs: 2,
  dist: 20, crease: FM.SHARP, pweight: 1, symPick: false, symTyped: false, symAt: [0, 0, 0], symDir: [1, 0, 0], symOther: false, held: '', circ: null, circAt: [0, 0, 0], circDir: [0, 1, 0], drawn: '', tc: null, pivot: null, drag: null, check: null, faceDots: null, onCam: null, host: null, openMark: null, loop: null, loopSaid: false, br: null, brRows: 1, brBlend: 0,
  gap: 0, far: 0,   // Pull: the gap off the body, and how far a point may be to take part (0 = no limit), mm
  interp: null,   // MW.1791: what Interpolate last reached, shown while the cage is still that one
  outline: null, out: { height: 40, layers: 1, around: 12, closed: true, sharp: false },   // MW.1257: From an outline, while it is being set up
};
const PRIMS = {
  box: () => FM.box(S.divs, S.divs, S.divs, S.size, S.size, S.size),
  sphere: () => FM.sphere(Math.max(1, S.divs), S.size / 2),
  plane: () => FM.plane(S.divs, S.divs, S.size, S.size),
  cylinder: () => FM.cylinder(Math.max(6, 4 * S.divs), Math.max(1, S.divs), S.size / 2, S.size),
  torus: () => FM.torusFitted(Math.max(6, 4 * S.divs), Math.max(4, 3 * S.divs), S.size * 0.35, S.size * 0.15),
};
const primWord = (kind) => t('form.prim.' + kind);   // looked up on use, never at import

const st = (host) => host.study('form') || null;
const cageOf = (host) => st(host)?.cage || null;
const clearSel = () => { S.sel = { verts: [], edges: [], faces: [] }; };
const selCount = () => S.sel.verts.length + S.sel.edges.length + S.sel.faces.length;
const level = (cage) => (cage.faces.length <= 60 ? 3 : cage.faces.length <= 500 ? 2 : 1);

/** Save a new cage as one undo step (keeps `editing`). A cage made from edges keeps its border: false when the change would move it. */
function save(host, cage, label) {
  const cur = st(host);
  let fill = cur?.fill;
  if (fill) {   // MW.1689
    const hold = FF.carryHold(cur.cage, fill.hold, cage);
    if (!hold) { host.status(ff('formfill.border_held'), true); S.drawn = ''; return false; }
    // MW.1730: an edit that changes the cage's layout gets a start for its new points
    const laid = fill.follow && JSON.stringify(cur.cage.faces) !== JSON.stringify(cage.faces);
    fill = { ...fill, hold, ...(laid ? { start: FC.carryStart(cur.cage, fill.start, cage) } : {}) };
  }
  host.setStudy('form', { cage, editing: cur?.editing ?? null, ...(fill ? { fill } : {}) }, label);
  return true;
}
/** What was done; with circular symmetry, in how many sectors. */
const doneWords = (cage, label) => (cage.sym?.kind === 'circular' ? t('form.status.done_sectors', { label, n: cage.sym.count }) : t('form.status.done', { label }));

/** Run a pure edit on the selection; a refusal becomes a status message. */
function edit(host, label, fn, { keepSel = false } = {}) {
  const cage = cageOf(host);
  if (!cage) { host.status(t('form.start_first')); return false; }
  let next;
  try { next = fn(cage); } catch (e) { host.status(t('form.status.failed', { label, msg: e.message })); return false; }
  if (!keepSel) clearSel();
  if (!save(host, next, label)) { draw(host, true); host.renderPanel(); return false; }
  host.status(doneWords(next, label));
  return true;
}

// ---------------------------------------------------------------- edge loop: the placing step (MW.1106)

const LOOP_END = 0.02;   // never closer than 2 % to an end
const clampT = (x) => Math.max(LOOP_END, Math.min(1 - LOOP_END, x));
const lenWords = (mm) => { const m = PU.markOf(); return PU.show(mm, 'length') + (m ? ' ' + m : ''); };

/** Share along the picked edge (from its first end) nearest the pointer's ray; snaps to the middle within 6 px. */
function loopAt(host, x, y) {
  const cage = cageOf(host);
  const { first, last } = FM.loopEnds(cage, S.loop.key);
  const ray = host.view.ray(x, y).ray, o = ray.origin, d = ray.direction;
  const u = V.sub(last, first), w = [first[0] - o.x, first[1] - o.y, first[2] - o.z], dv = [d.x, d.y, d.z];
  const a = V.dot(u, u), b = V.dot(u, dv), c = V.dot(dv, dv), dd = V.dot(u, w), e = V.dot(dv, w);
  const den = a * c - b * b;
  let tt = Math.abs(den) < 1e-12 * a * c ? 0.5 : (b * e - c * dd) / den;
  tt = clampT(tt);
  const at = (q) => project(host, [0, 1, 2].map((i) => first[i] + u[i] * q));
  const p = at(tt), m = at(0.5);
  if (Math.hypot(p[0] - m[0], p[1] - m[1]) < 6) tt = 0.5;
  return tt;
}
/** The preview line over the cage, the dot at the marked end. */
function drawLoop(host) {
  const { view, THREE } = host;
  const cage = cageOf(host);
  if (!S.loop || !cage) { view.setOverlay('form-loop', null); return; }
  let pv;
  try { pv = FM.loopPreview(cage, S.loop.key, S.loop.t); } catch (e) { view.setOverlay('form-loop', null); return; }
  const tk = host.tokens();
  const g = new THREE.Group();
  for (const ln of pv.lines) {
    const pts = pv.closed ? [...ln, ln[0]] : ln;
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    const l = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: tk.sel, depthTest: false })); l.renderOrder = 6; g.add(l);
  }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(FM.loopEnds(cage, S.loop.key).first, 3));
  const dot = new THREE.Points(dg, new THREE.PointsMaterial({ size: 12, sizeAttenuation: false, color: tk.under, depthTest: false })); dot.renderOrder = 7; g.add(dot);
  view.setOverlay('form-loop', g);
}
function loopShow(host) {
  const cage = cageOf(host);
  if (S.loop?.input && cage) S.loop.input.value = PU.show(S.loop.t * FM.loopEnds(cage, S.loop.key).length, 'length');
  if (S.loop?.pct) S.loop.pct.textContent = Math.round(S.loop.t * 1000) / 10 + ' %';
  drawLoop(host);
}
function onLoopMove(ev) {
  if (!S.loop || !S.host || !cageOf(S.host)) return;
  S.loop.t = loopAt(S.host, ev.clientX, ev.clientY);
  loopShow(S.host);
}
function loopStart(host) {
  if (!cageOf(host)) { host.status(t('form.start_first')); return; }
  if (!S.sel.edges.length) { host.status(t('form.loop.pick')); return; }
  const key = S.sel.edges[0];
  try { FM.loopPreview(cageOf(host), key, 0.5); } catch (e) { host.status(t('form.status.failed', { label: t('form.act.loop'), msg: e.message })); return; }
  loopStop(host, true); bridgeStop(host, true);
  S.loop = { key, t: 0.5, input: null, pct: null };
  placeGizmo(host);
  host.view.canvas.addEventListener('pointermove', onLoopMove);
  host.renderPanel();
  host.status(S.loopSaid ? t('form.loop.placing') : t('form.loop.placing') + ' ' + t('form.loop.share_note'), true);
  S.loopSaid = true;
  loopShow(host);
  S.loop.input?.focus(); S.loop.input?.select();
}
function loopStop(host, quiet = false) {
  if (!S.loop) return;
  S.loop = null;
  placeGizmo(host);
  host.view?.canvas?.removeEventListener('pointermove', onLoopMove);
  host.view?.setOverlay('form-loop', null);
  if (!quiet) { host.renderPanel(); host.status(t('form.loop.stopped')); }
}
/** Read the value box: a number is a distance in the part's unit, a number with % a share → t, or null (said in words). */
function loopRead(host, text) {
  const cage = cageOf(host);
  const raw = String(text ?? '').trim().replace(/(\d),(\d)/g, '$1.$2');   // a decimal comma, as the other value boxes of the app take it (the shared reader itself reads a point only)
  try {
    if (/%$/.test(raw)) {
      const r = PU.read(raw.slice(0, -1).trim(), 'number');
      if (!r.ok) { host.status(r.why); return null; }
      return FM.loopShare(cage, S.loop.key, { percent: r.value });
    }
    const r = PU.read(raw, 'length');
    if (!r.ok) { host.status(r.why); return null; }
    const len = FM.loopEnds(cage, S.loop.key).length;
    if (r.value >= len - 1e-9 * Math.max(1, len) || r.value <= 0) { host.status(t('form.loop.too_long', { len: lenWords(len) })); return null; }
    return FM.loopShare(cage, S.loop.key, { distance: r.value });
  } catch (e) { host.status(e.message); return null; }
}
/** Cut the loop at share tt (or at the typed text when the box holds something other than the pointer's value). */
function loopCut(host, tt) {
  if (!S.loop) return false;
  const key = S.loop.key;
  const ok = edit(host, t('form.act.loop'), (cg) => FM.insertEdgeLoop(cg, key, tt));
  if (ok) loopStop(host, true), host.renderPanel();
  return ok;
}

// ---------------------------------------------------------------- bridge: the panel before the join (MW.1732)

/** The two openings the selection names, or null. */
function bridgePicks() {
  if (S.sel.faces.length === 2) return S.sel.faces.map((face) => ({ face }));
  if (S.sel.edges.length === 2) return S.sel.edges.map((edge) => ({ edge }));
  return null;
}
const bridged = (cage, br) => FM.bridge(cage, br.a, br.b, { segments: br.segments, twist: br.twist, blend: br.blend / 100 });
/** The bridge being set; dropped once the cage or the picks are no longer the ones it was started on. */
function bridgeNow(host) {
  if (S.br && S.br.cage !== JSON.stringify(cageOf(host))) S.br = null;   // an edit says itself what it did
  else if (S.br && S.br.sel !== JSON.stringify(S.sel)) { S.br = null; host.status(t('form.bridge.stopped')); }
  return S.br;
}
function bridgeStart(host) {
  const cage = cageOf(host), picks = bridgePicks();
  if (!picks) { host.status(t('form.bridge.pick')); return; }
  const br = { a: picks[0], b: picks[1], segments: S.brRows, twist: 0, blend: S.brBlend, cage: JSON.stringify(cage), sel: JSON.stringify(S.sel), input: null };
  // a pair that one row cannot join (some on neighbouring sides of a box) may join with two: the panel opens on that then
  let why = null;
  for (const segments of [S.brRows, 2]) { br.segments = segments; try { bridged(cage, br); why = null; break; } catch (e) { why ??= e; } }
  if (why) { host.status(t('form.status.failed', { label: t('form.act.bridge'), msg: why.message })); return; }
  loopStop(host, true);
  S.br = br;
  host.renderPanel();
  host.status(t('form.bridge.placing'), true);
  br.input?.focus(); br.input?.select();
}
function bridgeStop(host, quiet = false) {
  if (!S.br) return;
  S.br = null;
  draw(host); host.renderPanel();   // the preview and the panel go with it, whatever runs next
  if (!quiet) host.status(t('form.bridge.stopped'));
}
/** Join with what the panel shows, as one undo step. */
function bridgeApply(host) {
  const br = bridgeNow(host);
  if (!br) return;
  S.br = null;   // before the save: the panel and the view are drawn again from inside it
  if (edit(host, t('form.act.bridge'), (c) => bridged(c, br))) { S.brRows = br.segments; S.brBlend = br.blend; }
  else S.br = br;
  host.renderPanel();
}
function bridgePanel(host, box, cage, btn) {
  const { el } = host;
  const br = S.br;
  const field = (key, label, min, max) => {
    const i = el('input', { type: 'number', className: 'pc-input', value: String(br[key]), step: '1', min: String(min), max: String(max), 'aria-label': label, dataset: { bridge: key } });
    const read = () => { const v = Number(i.value); return i.value.trim() !== '' && Number.isInteger(v) && v >= min && v <= max ? v : null; };
    i.addEventListener('input', () => { const v = read(); if (v !== null) { br[key] = v; draw(host); } });
    i.addEventListener('change', () => { if (read() === null) { host.status(t('mfg.num.range', { min, max })); i.value = String(br[key]); } });
    i.addEventListener('keydown', (ev) => {
      if (!ev.ctrlKey && !ev.metaKey) ev.stopPropagation();   // Ctrl+S and the like still reach the app
      if (ev.key === 'Enter') { ev.preventDefault(); if (read() !== null) bridgeApply(host); }
      else if (ev.key === 'Escape') { ev.preventDefault(); bridgeStop(host); }
    });
    if (key === 'segments') br.input = i;
    return [el('label', {}, label), i];
  };
  const edges = (x) => (x.face !== undefined ? cage.faces[x.face] : FM.boundaryLoop(cage, x.edge)).length;
  const a = edges(br.a), b = edges(br.b);
  box.append(el('h3', { className: 'pc-h3' }, t('form.act.bridge')),
    el('div', { className: 'pc-props', dataset: { bridgeBox: '' } }, ...field('segments', t('form.bridge.segments'), 1, 32), ...field('twist', t('form.bridge.twist'), -64, 64), ...field('blend', t('form.bridge.blend'), 0, 100)),
    ...(a === b ? [] : [el('p', { className: 'pc-note', dataset: { bridgeCounts: '' } }, t('form.err.bridge_count', { a, b }) + ' ' + t('form.bridge.triangles'))]),
    el('p', { className: 'pc-note' }, t('form.bridge.blend_note')),
    el('div', { className: 'pc-actions' },
      btn(t('form.act.bridge'), () => bridgeApply(host), 'pc-btn btn-plot btn-xs-cc is-primary', { bridgeApply: '' }),
      btn(t('form.bridge.stop'), () => bridgeStop(host), 'pc-btn btn-line btn-xs-cc', { bridgeStop: '' })));
}

// ---------------------------------------------------------------- a cage from an outline (MW.1257)

const OUTLINE_SEG = 720;   // a sketch circle's outline: fine enough that the rim points lie on the circle

/** The sketches that are shown and built, each with its frame and its closed loops (or why it has none). */
function outlineSketches(host) {
  const out = [];
  for (const f of host.part.features) {
    if (f.type !== 'sketch' || !f.sketch || f.hidden === true) continue;
    const frame = host.regen?.frames?.get(f.id);
    if (!frame || host.regen.results.get(f.id)?.status !== 'ok') continue;
    out.push({ f, frame, pr: profile(f.sketch, OUTLINE_SEG) });
  }
  return out;
}

/** The sketch region under the pointer: { d, name, pts3, normal, holes } or { d, why } (an outline that is open), else null. */
function sketchRegionAt(host, ray) {
  const o = [ray.origin.x, ray.origin.y, ray.origin.z], dir = [ray.direction.x, ray.direction.y, ray.direction.z];
  let best = null, open = null;
  for (const { f, frame, pr } of outlineSketches(host)) {
    const den = V.dot(dir, frame.n);
    if (Math.abs(den) < 1e-9) continue;
    const d = V.dot(V.sub(frame.o, o), frame.n) / den;
    if (d <= 0) continue;
    const p = V.toPlane(frame, V.add(o, V.mul(dir, d)));
    if (pr.error) {
      const xy = f.sketch.entities.filter((q) => q.type === 'point').map((q) => pointXY(f.sketch, q.id));
      const inBox = xy.length && [0, 1].every((i) => p[i] >= Math.min(...xy.map((q) => q[i])) && p[i] <= Math.max(...xy.map((q) => q[i])));
      if (inBox && (!open || d < open.d)) open = { d, why: f.name + ': ' + pr.error };
      continue;
    }
    if (!pr.loops.some((l) => insideLoops([l], p))) continue;
    const [r] = regionsAt(pr.loops.map((poly) => ({ poly })), [p], (m) => { throw new Error(m); });
    const loop = pr.loops[r.outer], area = Math.abs(loopArea(loop));
    const near = best && Math.abs(d - best.d) <= 1e-6 * Math.max(1, d);
    if (!best || (near ? area < best.area : d < best.d)) best = { d, area, name: f.name, pts3: loop.map((q) => V.toWorld(frame, q[0], q[1])), normal: [...frame.n], holes: r.holes.length > 0 };
  }
  return best || open;
}

/** The points of one edge of the body, in order from one end to the other (a line or circle exactly, else as drawn). */
function edgePoints(host, i) {
  const e = host.regen?.edges?.[i];
  if (!e) return null;
  if (e.type === 'line') return [[...e.a], [...e.b]];
  const c = e.circ?.n ? circleOf(e) : null;
  if (c) {
    const x = V.norm(V.sub(e.a, c.c)), y = V.norm(V.cross(c.n, x));
    const turn = (p) => (Math.atan2(V.dot(V.sub(p, c.c), y), V.dot(V.sub(p, c.c), x)) + 2 * Math.PI) % (2 * Math.PI);
    let end = c.full ? 2 * Math.PI : turn(e.b);
    if (!c.full && turn(e.at) > end) end -= 2 * Math.PI;   // the other way round
    const n = Math.max(2, Math.ceil(Math.abs(end) / (2 * Math.PI) * OUTLINE_SEG));
    return Array.from({ length: n + 1 }, (_, k) => { const a = end * k / n; return V.add(c.c, V.add(V.mul(x, c.r * Math.cos(a)), V.mul(y, c.r * Math.sin(a)))); });
  }
  const picked = host.view.pickLines(), of = picked.of, pos = picked.lines?.geometry?.attributes?.position;   // MW.1545: smooth edges too
  if (!pos || !of) return null;
  const pts = [];
  for (let s = 0; s < of.length; s++) {
    if (of[s] !== i) continue;
    if (!pts.length) pts.push([pos.getX(2 * s), pos.getY(2 * s), pos.getZ(2 * s)]);
    pts.push([pos.getX(2 * s + 1), pos.getY(2 * s + 1), pos.getZ(2 * s + 1)]);
  }
  return pts.length > 1 ? pts : null;
}

/** Edges of the body joined end to end; corners = the joints where the line turns. */
function edgeLoops(host, ids) {
  const lines = ids.map((i) => edgePoints(host, i)).filter(Boolean);
  const ends = lines.flatMap((l) => [l[0], l[l.length - 1]]);
  const { loops, open } = FM.chainLoops(lines);
  return { open: open || !lines.length, loops: loops.map((pts3) => {
    const size = Math.max(1, ...pts3.map((p) => V.len(V.sub(p, pts3[0]))));
    return { pts3, corners: FM.outlineCorners(pts3).filter((i) => ends.some((q) => V.len(V.sub(q, pts3[i])) <= 1e-6 * size)) };
  }) };
}
/** Which way is up for a loop of picked edges: out of the flat face they all bound (if there is one), so the cage stands on the body. */
function edgesUp(host, ids) {
  const names = ids.map((i) => host.regen.edges[i]?.faces || []);
  const face = (host.regen.faces || []).find((f) => f.type === 'plane' && f.n && names.every((list) => list.includes(f.name)));
  return face ? [...face.n] : null;
}
/** The area a closed space polyline encloses, and its normal. */
function loopNormal(pts) {
  let n = [0, 0, 0];
  pts.forEach((p, i) => { n = V.add(n, V.cross(V.sub(p, pts[0]), V.sub(pts[(i + 1) % pts.length], pts[0]))); });
  return { area: V.len(n) / 2, n };
}

function outlineStart(host) {
  if (st(host)?.editing && st(host)?.fill) { host.status(ff('formfill.border_held'), true); return; }   // MW.1689
  bridgeStop(host, true); fillStop(host, true);
  S.faceDots = null; drawDots(host); S.symPick = false; S.symTyped = false; clearSel();
  S.outline = { loop: null, edges: [], open: false, preview: null, why: '', info: null };
  draw(host, true); drawOutlines(host); host.renderPanel();
  host.status(t('form.outline.pick'), true);
  host.focusStage();
}
function outlineStop(host, quiet = false) {
  if (!S.outline) return;
  S.outline = null;
  host.view?.setOverlay('form-outline', null);
  S.drawn = '';
  if (!quiet) { draw(host, true); host.renderPanel(); host.status(t('form.outline.stopped')); }
}

/** The closed outlines of the shown sketches, and the chosen one (or the picked edges) on top. */
function drawOutlines(host) {
  const { view, THREE } = host;
  if (!S.outline) { view.setOverlay('form-outline', null); return; }
  const tk = host.tokens();
  const g = new THREE.Group();
  const line = (pts, color, closed, order) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute((closed ? [...pts, pts[0]] : pts).flat(), 3));
    const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, depthTest: false }));
    l.renderOrder = order; g.add(l);
  };
  const ink = view.dark ? '#e6ebf0' : '#1d232b';
  for (const { frame, pr } of outlineSketches(host)) for (const loop of pr.loops || []) line(loop.map((q) => V.toWorld(frame, q[0], q[1])), ink, true, 5);
  if (S.outline.loop) line(S.outline.loop.pts3, tk.sel, true, 6);
  else for (const i of S.outline.edges) { const pts = edgePoints(host, i); if (pts) line(pts, tk.sel, false, 6); }
  view.setOverlay('form-outline', g);
}

/** Make the preview cage from the chosen outline and the fields; a refusal is said in words. */
function outlinePreview(host) {
  const o = S.outline;
  if (!o) return;
  o.preview = null; o.why = '';
  if (o.loop) {
    try {
      o.preview = FM.fromOutline(o.loop.pts3, { height: S.out.height, layers: S.out.layers, around: S.out.around, closed: S.out.closed, sharp: S.out.sharp, corners: o.loop.corners ?? null, normal: o.loop.normal });
    } catch (e) { o.why = e.message; host.status(t('form.status.failed', { label: t('form.outline'), msg: e.message })); }
  }
  if (o.info) o.info.textContent = outlineInfo();
  draw(host, true);
}
function outlineInfo() {
  const o = S.outline;
  if (!o?.loop) return o?.open ? t('form.outline.open_edges', { n: o.edges.length }) : t('form.outline.pick');
  if (!o.preview) return o.why;
  const around = o.preview.verts.length / (S.out.layers + 1);
  return t('form.outline.from', { name: o.loop.name, around, faces: o.preview.faces.length }) + (o.loop.holes ? ' ' + t('form.outline.holes') : '');
}
function outlineChoose(host, loop) {
  S.outline.loop = loop; S.outline.open = false;
  outlinePreview(host); drawOutlines(host); host.renderPanel();
  if (S.outline.preview) host.status(loop.holes ? t('form.outline.holes') : t('form.outline.ready'), true);
}

/** A click while "From an outline" is being set up: a sketch region, the rim of a flat face, or an edge of a loop. */
function outlinePick(host, hit, ev) {
  const o = S.outline;
  const ray = host.view.ray(ev.clientX, ev.clientY).ray;
  if (hit?.kind === 'edge' && hit.edge !== undefined && host.regen?.edges?.[hit.edge]) {
    if (o.loop) o.edges = [];
    o.edges = o.edges.includes(hit.edge) ? o.edges.filter((i) => i !== hit.edge) : [...o.edges, hit.edge];
    o.loop = null; o.preview = null;
    const r = edgeLoops(host, o.edges);
    if (!r.open && r.loops.length === 1) { outlineChoose(host, { ...r.loops[0], normal: edgesUp(host, o.edges), name: t('form.outline.edges'), holes: false }); return; }
    o.open = o.edges.length > 0;
    draw(host, true); drawOutlines(host); host.renderPanel();
    host.status(outlineInfo(), true);
    return;
  }
  const sk = sketchRegionAt(host, ray);
  const face = hit?.kind === 'face' && hit.point ? host.regen?.faces?.[hit.face] : null;
  const faceD = face ? ray.origin.distanceTo(new host.THREE.Vector3(...hit.point)) : Infinity;
  if (sk && sk.d <= faceD * (1 + 1e-6) + 1e-6) {
    if (sk.why) { host.status(t('form.status.failed', { label: t('form.outline'), msg: sk.why })); return; }
    o.edges = [];
    outlineChoose(host, { pts3: sk.pts3, normal: sk.normal, holes: sk.holes, name: sk.name });
    return;
  }
  if (face) {
    if (face.type !== 'plane') { host.status(t('form.outline.not_flat'), true); return; }
    const ids = host.regen.edges.map((e, i) => (e.faces?.includes(face.name) && e.faces[0] !== e.faces[1] ? i : -1)).filter((i) => i >= 0);
    const r = edgeLoops(host, ids);
    if (!r.loops.length) { host.status(t('form.status.failed', { label: t('form.outline'), msg: t('form.err.outline_open') })); return; }
    const sized = r.loops.map((l) => ({ ...l, ...loopNormal(l.pts3) })).sort((a, b) => b.area - a.area);
    const outer = sized[0];
    o.edges = [];
    outlineChoose(host, { pts3: outer.pts3, corners: outer.corners, normal: V.dot(outer.n, hit.normal) < 0 ? V.mul(V.norm(outer.n), -1) : V.norm(outer.n), holes: sized.length > 1, name: t('form.outline.face') });
    return;
  }
  host.status(t('form.outline.pick'), true);
}

function outlineOk(host) {
  const o = S.outline;
  if (!o) return;
  if (!o.loop) { host.status(o.open ? t('form.status.failed', { label: t('form.outline'), msg: t('form.err.outline_open') }) : t('form.outline.pick'), true); return; }
  outlinePreview(host);
  const next = o.preview;
  if (!next) return;
  const holes = o.loop.holes;
  const go = () => {
    outlineStop(host, true); clearSel();
    host.setStudy('form', { cage: next, editing: st(host)?.editing ?? null }, t('form.undo.outline'));
    host.status(t('form.outline.done') + (holes ? ' ' + t('form.outline.holes') : ''), true);
  };
  if (!cageOf(host)) { go(); return; }
  host.confirm(t('form.replace.title'), t('form.replace.body', { prim: t('form.outline.word') }), t('form.replace.btn')).then((y) => { if (y && S.outline === o) go(); });
}

/** The panel while the outline and the fields are being set. */
function outlinePanel(host, box, btn) {
  const { el } = host;
  const o = S.outline;
  const info = el('p', { className: 'pc-note', dataset: { outlineInfo: '' } }, outlineInfo());
  o.info = info;
  const enter = (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); outlineOk(host); } else if (ev.key === 'Escape') { ev.preventDefault(); outlineStop(host); } };
  const height = el('input', { type: 'text', className: 'pc-input', inputMode: 'decimal', autocomplete: 'off', value: PU.show(S.out.height, 'length'), dataset: { outlineHeight: '' } });
  height.addEventListener('change', () => {
    const r = PU.read(height.value.trim().replace(/(\d),(\d)/g, '$1.$2'), 'length');
    if (!r.ok) { host.status(r.why); height.value = PU.show(S.out.height, 'length'); return; }
    S.out.height = r.value; outlinePreview(host);
  });
  const whole = (key, min, max, data) => {
    const i = el('input', { type: 'number', className: 'pc-input', step: 1, min, max, value: String(S.out[key]), dataset: { [data]: '' } });
    i.addEventListener('change', () => {
      const v = Number(i.value);
      if (!Number.isFinite(v) || v < min || v > max) { host.status(t('mfg.num.range', { min, max })); i.value = String(S.out[key]); return; }
      S.out[key] = Math.round(v); outlinePreview(host);
    });
    return i;
  };
  const check = (key, label, data) => {
    const i = el('input', { type: 'checkbox', checked: S.out[key], dataset: { [data]: '' } });
    i.addEventListener('change', () => { S.out[key] = i.checked; outlinePreview(host); });
    return el('label', { className: 'span' }, i, ' ', label);
  };
  const inputs = [height, whole('layers', 1, 64, 'outlineLayers'), whole('around', 4, FM.OUTLINE_MAX, 'outlineAround')];
  for (const i of inputs) i.addEventListener('keydown', enter);
  box.append(el('h3', { className: 'pc-h3' }, t('form.outline')), info,
    el('div', { className: 'pc-props' },
      el('label', {}, t('form.outline.height') + (PU.markOf() ? ' (' + PU.markOf() + ')' : '')), inputs[0],
      el('label', {}, t('form.outline.layers')), inputs[1],
      el('label', {}, t('form.outline.around')), inputs[2],
      check('closed', t('form.outline.closed'), 'outlineClosed'),
      check('sharp', t('form.outline.sharp'), 'outlineSharp')),
    el('p', { className: 'pc-note' }, t('form.outline.note')),
    el('div', { className: 'pc-actions' },
      btn(t('form.outline.ok'), () => outlineOk(host), 'pc-btn btn-plot btn-xs-cc is-primary', { outlineOk: '' }),
      btn(t('form.outline.cancel'), () => outlineStop(host), 'pc-btn btn-line btn-xs-cc', { outlineCancel: '' })));
}

// ---------------------------------------------------------------- a form sheet on a loop of the body (MW.1689)

const bodyOf = (host) => ({ mesh: host.regen?.mesh, faces: host.regen?.faces, edges: host.regen?.edges });

function fillStart(host) {
  if (st(host)?.editing && st(host)?.fill) { host.status(ff('formfill.border_held'), true); return; }
  if (!host.regen?.mesh?.triFace && !host.regen?.sheets?.length) { host.status(ff('formfill.err.no_body'), true); return; }
  bridgeStop(host, true); outlineStop(host, true); S.faceDots = null; drawDots(host); S.symPick = false; S.symTyped = false; clearSel();
  S.fill = { edges: [], face: null, sheet: null, per: [2, 2], auto: true, mode: 'replace', side: null, other: false, plan: null, why: '', key: '', regen: null };
  draw(host, true); drawFill(host); host.renderPanel();
  host.status(ff('formfill.pick'), true);
  host.focusStage();
}
function fillStop(host, quiet = false) {
  if (!S.fill) return;
  S.fill = null;
  host.view?.setOverlay('form-fill', null);
  S.drawn = '';
  if (!quiet) { draw(host, true); host.renderPanel(); }
}

/** The loop of what is picked, its cage, or why there is none. */
function fillUpdate(host) {
  const o = S.fill;
  if (!o) return;
  // MW.1730: fitting a curved face takes a moment, so the same pick on the same build is not planned again
  const key = JSON.stringify([o.sheet, o.face, o.edges, o.per, o.auto, o.mode, o.side, o.other]);
  if (o.regen === host.regen && o.key === key && (o.plan || o.why)) return;
  o.key = key; o.regen = host.regen;
  o.plan = null; o.why = '';
  const sheet = o.sheet && host.regen?.sheets?.find((x) => x.feature === o.sheet);
  if (sheet || o.face !== null || o.edges.length) {
    try {
      const spec = sheet ? { sheet } : o.face !== null ? { face: o.face } : { edges: o.edges };
      if (spec.edges) {
        const c = FF.sideCount(bodyOf(host), spec.edges);
        if (!c.closed) { o.why = ff('formfill.sides_open', { e: o.edges.length, n: c.sides }); return; }
      }
      o.plan = FF.planFill(bodyOf(host), spec, { per: o.auto ? [2, 2] : o.per, mode: o.mode, side: o.side, other: o.other, auto: o.auto });
      if (o.auto && !o.plan.per) o.per = [2, 2];   // the points chosen for a curved face do not carry over
      if (o.auto && o.plan.per) { o.per = [...o.plan.per]; o.key = JSON.stringify([o.sheet, o.face, o.edges, o.per, o.auto, o.mode, o.side, o.other]); }
    } catch (e) { o.why = e.message; }
  }
}
const distWords = (d) => String(+d.toFixed(d < 0.01 ? 4 : 3));
const fillWords = () => {
  const o = S.fill;
  if (o.plan?.props.follow) return ff('formfill.sides_loop', { n: o.plan.props.sides }) + ' ' + ff('formfill.left', { d: distWords(o.plan.left) });   // MW.1730
  if (o.plan) return o.plan.props.rim ? ff('formfill.sides', { e: o.plan.props.rim.length, n: o.plan.props.sides }) : ff('formfill.sides_loop', { n: o.plan.props.sides });
  return o.why || ff('formfill.pick');
};

/** The picked edges, the loop and the faces that will be taken away. */
function drawFill(host) {
  const { view, THREE } = host;
  if (!S.fill) { view.setOverlay('form-fill', null); return; }
  const tk = host.tokens(), g = new THREE.Group();
  const line = (pts, closed) => {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute((closed ? [...pts, pts[0]] : pts).flat(), 3));
    const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: tk.sel, depthTest: false })); l.renderOrder = 6; g.add(l);
  };
  const o = S.fill;
  if (o.plan) {
    line(o.plan.found.loop.pts, true);
    const found = o.plan.found;
    if (found.taken && o.mode === 'replace') {
      const pos = [];
      for (const i of found.taken) for (const v of found.body.tris[i]) pos.push(...found.body.P[v]);
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: tk.under, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthTest: false })); m.renderOrder = 5; g.add(m);
    }
  } else for (const i of o.edges) { const pts = edgePoints(host, i); if (pts) line(pts, false); }
  view.setOverlay('form-fill', g);
}

function fillChanged(host) {
  fillUpdate(host); draw(host, true); drawFill(host); host.renderPanel();
  host.status(fillWords(), true);
}

/** A click while From edges is set up: an edge adds to the loop; a face gives its outline, or says which side to take. */
function fillPick(host, hit) {
  const o = S.fill;
  if (hit?.kind === 'edge' && host.regen?.edges?.[hit.edge]) {
    o.edges = o.edges.includes(hit.edge) ? o.edges.filter((i) => i !== hit.edge) : [...o.edges, hit.edge];
    o.face = null; o.sheet = null; o.side = null; o.other = false;
    fillChanged(host);
    return;
  }
  if (hit?.kind === 'face' && host.regen?.faces?.[hit.face]) {
    if (o.edges.length && o.plan) { o.side = hit.face; o.other = false; }
    else { o.face = hit.face; o.edges = []; o.sheet = null; o.side = null; o.other = false; }
    fillChanged(host);
    return;
  }
  host.status(ff('formfill.pick'), true);
}

function fillOk(host) {
  const o = S.fill;
  if (!o) return;
  fillUpdate(host);
  if (!o.plan) { host.status(o.why || ff('formfill.pick'), true); return; }
  const { cage, ...rest } = o.plan.props;
  const fill = readFill({ ...rest, mode: o.mode }, cage);
  const go = () => {
    fillStop(host, true); clearSel();
    host.setStudy('form', { cage, editing: null, fill }, ff('formfill.start'));
    host.status(fill.follow ? ff('formfill.made_face', { d: distWords(o.plan.left) }) : ff('formfill.made'), true);
  };
  if (!cageOf(host)) { go(); return; }
  host.confirm(t('form.replace.title'), t('form.replace.body', { prim: ff('formfill.start') }), t('form.replace.btn')).then((y) => { if (y && S.fill === o) go(); });
}

function fillPanel(host, box, btn, num, sel) {
  const { el } = host;
  const o = S.fill;
  box.append(el('h3', { className: 'pc-h3' }, ff('formfill.title')), el('p', { className: 'pc-note', dataset: { fillInfo: '' } }, fillWords()));
  const sheets = host.regen?.sheets || [];
  if (sheets.length) box.append(el('div', { className: 'pc-actions pc-wrap' }, ...sheets.map((x) => btn(ff('formfill.rim', { name: nameOf(host, x.feature) }), () => { o.sheet = x.feature; o.face = null; o.edges = []; fillChanged(host); }, 'pc-btn btn-line btn-xs-cc', { fillRim: x.feature }))));
  const four = !o.plan || o.plan.props.sides === 4;
  const count = (k) => (v) => { o.auto = false; o.per = [...o.per]; o.per[k] = Math.round(v); if (!four || k === 0 && !o.plan) o.per[1] = o.per[k]; fillChanged(host); };
  const opts = (k) => ({ min: 1, max: o.plan?.props.follow ? FF.MAX_PER_FACE : FF.MAX_PER, step: 1, data: { ['fillPer' + k]: '' } });
  box.append(el('div', { className: 'pc-props' },
    ...(o.plan && four ? [...num(ff('formfill.per_a'), o.per[0], count(0), opts(0)), ...num(ff('formfill.per_b'), o.per[1], count(1), opts(1))] : num(ff('formfill.per'), o.per[0], count(0), opts(0))),
    ...(o.sheet ? [] : sel(ff('formfill.mode'), [['replace', ff('formfill.mode.replace')], ['sheet', ff('formfill.mode.sheet')]], o.mode, (v) => { o.mode = v; fillChanged(host); }, { fillMode: '' }))));
  if (o.plan && !o.sheet && o.mode === 'replace') {
    box.append(el('p', { className: 'pc-note', dataset: { fillTaken: '' } }, ff('formfill.taken', { n: o.plan.found.faces.length })));
    if (o.face === null) box.append(el('div', { className: 'pc-actions' }, btn(ff('formfill.other_side'), () => { o.other = !o.other; fillChanged(host); }, 'pc-btn btn-line btn-xs-cc', { fillOther: '' })));
  }
  box.append(el('p', { className: 'pc-note' }, ff('formfill.note')),
    el('div', { className: 'pc-actions' },
      btn(ff('formfill.make'), () => fillOk(host), 'pc-btn btn-plot btn-xs-cc is-primary', { fillOk: '' }),
      btn(ff('formfill.stop'), () => fillStop(host), 'pc-btn btn-line btn-xs-cc', { fillCancel: '' })));
}

// ---------------------------------------------------------------- symmetry about any plane

/** World frame { o, n } of a reference plane feature (or a base plane) as it is built now, else null. */
const refFrame = (host, id) => planeFrame({ kind: 'ref', feature: id }, host.regen, host.part);
const planeFeatures = (host) => host.part.features.filter((f) => f.type === 'plane' && refFrame(host, f.id));
const nameOf = (host, id) => host.P.featureById(host.part, id)?.name || '';

/** Turn symmetry on about the plane through o with normal n (ref = the reference plane it follows). */
function mirrorAbout(host, o, n, ref = null) {
  const cage = cageOf(host);
  if (!cage) return;
  const typed = S.symTyped;
  let ok = false;
  // the typed fields close before the save draws the panel again
  edit(host, t('form.sym'), (c) => { const next = FM.setSymmetryPlane(c, { o, n, side: S.symOther ? -1 : 1, ref }); ok = true; S.symTyped = false; S.held = ''; return next; });
  if (!ok) { S.symTyped = typed; host.renderPanel(); }   // the list goes back to what the cage has
}

/**
 * The reference plane of the mirror may have moved since the cage was made: take the mirror with it. This is part of
 * building the part (like any other follower of a reference plane), so it is not an undo step of its own.
 */
function follow(host) {
  const s = st(host), ref = s?.cage?.sym?.ref;
  if (!ref) { S.held = ''; return; }
  const circ = s.cage.sym.kind === 'circular';
  const frame = circ ? refLine(host, ref.feature) : refFrame(host, ref.feature);
  if (!frame) return;
  const next = circ ? FM.followAxis(s.cage, frame) : FM.followPlane(s.cage, { o: frame.o, n: frame.n });
  const name = nameOf(host, ref.feature);
  if (next === s.cage) { S.held = ''; return; }
  if (!next) {
    if (S.held !== name) { S.held = name; host.status(t('form.sym.held', { name })); host.renderPanel(); }
    return;
  }
  S.held = '';
  host.P.setStudy(host.part, 'form', { cage: next, editing: s.editing ?? null });
  host.markDirty();
  host.status(t(circ ? 'form.sym.circ_followed' : 'form.sym.followed', { name }));
  draw(host); host.renderPanel();
}
const followWhenBuilt = (host) => host.built().then(() => { if (S.host === host) follow(host); });

/** A click while "A flat face…" is armed: a flat face of the body, or else a flat face of the cage under the pointer. */
function pickSymFace(host, hit, ev) {
  const cage = cageOf(host);
  if (!cage) { S.symPick = false; return; }
  const ray = host.view.ray(ev.clientX, ev.clientY);
  const surf = host.view.overlays.get('form-surface');
  const own = surf && ray.intersectObject(surf, false)[0];
  const solid = hit && hit.kind === 'face' && hit.point && hit.normal ? hit : null;
  const solidD = solid ? ray.ray.origin.distanceTo(new host.THREE.Vector3(...solid.point)) : Infinity;
  let plane = null;
  if (solid && (!own || solidD <= own.distance)) {
    const flat = host.regen?.faces?.[solid.face]?.type === 'plane' || (!!solid.feature && !!host.regen?.candidates && faceRefAt(host.regen, solid.feature, solid.normal, solid.point).kind === 'face');
    if (flat) plane = { o: solid.point, n: solid.normal };
  } else if (own) {
    const pts = cage.faces[surf.userData.faceOfTri[own.faceIndex]].map((v) => cage.verts[v]);
    let n = [0, 0, 0];
    pts.forEach((p, i) => { n = V.add(n, V.cross(p, pts[(i + 1) % pts.length])); });
    n = V.norm(n);
    const size = Math.max(1, ...pts.map((p) => V.len(V.sub(p, pts[0]))));
    if (pts.every((p) => Math.abs(V.dot(V.sub(p, pts[0]), n)) <= 1e-6 * size)) plane = { o: pts[0], n };
  }
  if (!plane) { host.status(t('form.sym.pick_face_bad'), true); return; }
  S.symPick = false;
  // the mirrored half is the one in front of the face's plane unless "Keep the other side" says otherwise
  mirrorAbout(host, plane.o.map((v) => +v.toFixed(9)), plane.n);
  if (cageOf(host)?.sym) host.status(t('form.sym.face_note'));
}

/** The Symmetry list's choice. */
function chooseSym(host, v) {
  S.symPick = false; S.symTyped = false;
  bridgeStop(host, true);   // a bridge being set would take the face pick's click
  const cage = cageOf(host);
  if (v === 'circular') {
    if (cage?.sym?.kind !== 'circular') { S.circ = { axis: 'y', count: 6, mirror: false }; host.status(t('form.sym.circular')); }
    host.renderPanel(); return;
  }
  S.circ = null;
  if (!v) { edit(host, t('form.sym.off'), (c) => FM.clearSymmetry(c)); S.held = ''; return; }
  if (v === 'x' || v === 'y' || v === 'z') { const n = [0, 0, 0]; n['xyz'.indexOf(v)] = 1; mirrorAbout(host, [0, 0, 0], n); return; }
  if (v.startsWith('ref:')) { const id = v.slice(4), fr = refFrame(host, id); if (fr) mirrorAbout(host, [...fr.o], [...fr.n], { feature: id }); return; }
  if (v === 'face') { S.symPick = true; host.renderPanel(); host.status(t('form.sym.pick_face'), true); host.focusStage(); }   // drawn again: closing a bridge panel drew the list before the pick was on
  if (v === 'points') {
    if (S.sel.verts.length !== 3) { host.status(t('form.sym.pick_points')); host.renderPanel(); return; }
    let pl;
    try { pl = FM.planeThrough(...S.sel.verts.map((i) => cage.verts[i])); } catch (e) { host.status(t('form.status.failed', { label: t('form.sym'), msg: e.message })); host.renderPanel(); return; }
    mirrorAbout(host, pl.o, pl.n);
    return;
  }
  if (v === 'typed') { S.symTyped = true; host.renderPanel(); }
}

// ---------------------------------------------------------------- circular symmetry (MW.1428)

/** The line { o, d } of a reference axis as it is built now, else null. */
const refLine = (host, id) => { const g = host.regen?.refGeom?.get(id); return g && g.kind === 'axis' ? { o: g.o, d: g.d } : null; };
const axisFeatures = (host) => host.part.features.filter((f) => f.type === 'axis' && refLine(host, f.id));

/** The line the Axis list's choice names: { origin, axis, ref? }, or null (said in words). */
function circAxis(host, v) {
  if (v === 'x' || v === 'y' || v === 'z') { const axis = [0, 0, 0]; axis['xyz'.indexOf(v)] = 1; return { origin: [0, 0, 0], axis }; }
  if (v.startsWith('ref:')) { const id = v.slice(4), l = refLine(host, id); return l ? { origin: [...l.o], axis: [...l.d], ref: { feature: id } } : null; }
  if (v === 'points') {
    if (S.sel.verts.length !== 2) { host.status(t('form.sym.pick_two'), true); return null; }
    const [a, b] = S.sel.verts.map((i) => cageOf(host).verts[i]);
    return { origin: [...a], axis: V.sub(b, a) };
  }
  if (v === 'typed') return { origin: [...S.circAt], axis: [...S.circDir] };
  const sym = cageOf(host)?.sym;
  return sym?.kind === 'circular' ? { origin: [...sym.origin], axis: [...sym.axis], ref: sym.ref } : null;
}

/** Make (or remake) the cage circular; a refusal is said in words and nothing changes. */
function makeCircular(host, axisChoice, count, mirror) {
  const line = circAxis(host, axisChoice);
  if (!line) { host.renderPanel(); return; }
  const setup = S.circ;
  const was = cageOf(host)?.sym;
  const same = was?.kind === 'circular' && axisChoice === 'current';
  S.circ = null; S.held = '';
  const ok = edit(host, t('form.sym'), (c) => FM.setSymmetryCircular(c, { ...line, count, mirror, start: same ? was.start : null }));
  if (ok) host.status(t(mirror ? 'form.sym.circ_mirrored' : 'form.sym.circ_on', { n: count }), true);
  else { S.circ = setup; host.renderPanel(); }
}

/** The fields under the Symmetry list while Circular is being set up or is on. */
function circularPanel(host, box, btn, sel, num, cage) {
  const { el } = host;
  const sym = cage.sym?.kind === 'circular' ? cage.sym : null;
  if (!S.circ && !sym) return;
  const axes = axisFeatures(host);
  const baseOf = () => { const i = sym.axis.findIndex((x) => Math.abs(x) > 1 - 1e-12); return !sym.ref && i >= 0 && sym.axis[i] > 0 && sym.origin.every((x) => x === 0) ? 'xyz'[i] : 'current'; };
  const value = S.circ ? S.circ.axis : sym.ref && axes.some((f) => f.id === sym.ref.feature) ? 'ref:' + sym.ref.feature : baseOf();
  const options = [...['x', 'y', 'z'].map((a) => [a, t('form.sym.axis_base', { axis: a.toUpperCase() })]),
    ...axes.map((f) => ['ref:' + f.id, t('form.sym.axis_ref', { name: f.name })]), ...(value === 'current' ? [['current', t('form.sym.axis_current')]] : []),
    ['points', t('form.sym.axis_points')], ['typed', t('form.sym.axis_typed')]];
  const count = S.circ ? S.circ.count : sym.count;
  const mirrored = S.circ ? S.circ.mirror : !!sym.mirror;
  const mir = el('input', { type: 'checkbox', checked: mirrored, dataset: { circMirror: '' } });
  mir.addEventListener('change', () => {
    if (S.circ) { S.circ.mirror = mir.checked; return; }
    makeCircular(host, value === 'ref:' + sym.ref?.feature ? value : 'current', sym.count, mir.checked);
  });
  const vec = (label, v, data) => [el('label', {}, label), el('div', { className: 'pc-actions', role: 'group', 'aria-label': label }, ...[0, 1, 2].map((i) => {
    const x = el('input', { type: 'number', step: 'any', className: 'pc-input', value: String(v[i]), 'aria-label': label + ' ' + 'XYZ'[i], dataset: { [data]: 'xyz'[i] } });
    x.style.width = '5.5em';
    x.addEventListener('change', () => { const n = Number(x.value); if (Number.isFinite(n)) v[i] = n; else x.value = String(v[i]); });
    x.addEventListener('keydown', (ev) => ev.stopPropagation());
    return x;
  }))];
  box.append(el('div', { className: 'pc-props', dataset: { circBox: '' } },
    ...sel(t('form.sym.axis'), options, value, (v) => {
      if (S.circ) { S.circ.axis = v; host.renderPanel(); return; }
      if (v === 'typed') { S.circ = { axis: 'typed', count: sym.count, mirror: !!sym.mirror }; host.renderPanel(); return; }
      if (v !== 'current') makeCircular(host, v, sym.count, !!sym.mirror);
    }, { circAxis: '' }),
    ...(S.circ?.axis === 'typed' ? [...vec(t('form.sym.circ_point'), S.circAt, 'circAt'), ...vec(t('form.sym.circ_dir'), S.circDir, 'circDir')] : []),
    ...num(t('form.sym.sectors'), count, (n) => {
      const k = Math.round(n);
      if (S.circ) { S.circ.count = k; return; }
      if (k !== sym.count && edit(host, t('form.sym'), (c) => FM.setSectors(c, k))) host.status(t('form.sym.circ_count_done', { n: k }), true);
    }, { min: 2, max: FM.MAX_SECTORS, step: 1, data: { circCount: '' } }),
    el('label', { className: 'span' }, mir, ' ', t('form.sym.mirror_sector'))));
  if (S.circ) box.append(el('div', { className: 'pc-actions' }, btn(t('form.sym.circ_apply'), () => makeCircular(host, S.circ.axis, S.circ.count, S.circ.mirror), 'pc-btn btn-line btn-xs-cc', { circApply: '' })));
}

/** The sector borders round the axis, the kept sector tinted. */
function drawSectors(host, cage) {
  const { view, THREE } = host;
  const sym = cage.sym, fr = FM.axisFrame(sym);
  let lo = Infinity, hi = -Infinity, R = 0;
  for (const p of cage.verts) {
    const d = V.sub(p, fr.o), h = V.dot(d, fr.a);
    lo = Math.min(lo, h); hi = Math.max(hi, h); R = Math.max(R, V.len(V.sub(d, V.mul(fr.a, h))));
  }
  R = Math.max(1, R) * 1.15;
  const pad = Math.max(R * 0.08, (hi - lo) * 0.08); lo -= pad; hi += pad;
  const at = (angle, r, h) => [0, 1, 2].map((i) => fr.o[i] + fr.a[i] * h + r * (fr.u[i] * Math.cos(angle) + fr.w[i] * Math.sin(angle)));
  const color = host.tokens().sel;
  const g = new THREE.Group();
  const step = 2 * Math.PI / sym.count, kept = FM.keptAngle(sym);
  const lines = (angles, opacity) => {
    const pts = angles.flatMap((a) => [at(a, 0, lo), at(a, R, lo), at(a, R, lo), at(a, R, hi), at(a, R, hi), at(a, 0, hi)]).concat([at(0, 0, lo), at(0, 0, hi)]).flat();
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity })));
  };
  lines(Array.from({ length: sym.count }, (_, k) => k * step), 0.6);
  if (sym.mirror) lines(Array.from({ length: sym.count }, (_, k) => k * step + step / 2), 0.25);
  const fill = [];
  const quad = (a) => fill.push(at(a, 0, lo), at(a, R, lo), at(a, R, hi), at(a, 0, lo), at(a, R, hi), at(a, 0, hi));
  quad(0); quad(kept);
  const n = Math.max(1, Math.ceil(kept / (Math.PI / 18)));
  for (let k = 0; k < n; k++) for (const h of [lo, hi]) fill.push(at(0, 0, h), at(kept * k / n, R, h), at(kept * (k + 1) / n, R, h));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(fill.flat(), 3));
  g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false })));
  view.setOverlay('form-symplane', g);
}

/** The mirror plane drawn as a faint square across the cage. */
function drawSymPlane(host, cage) {
  const { view, THREE } = host;
  if (!cage?.sym || !cage.verts.length) { view.setOverlay('form-symplane', null); return; }
  if (cage.sym.kind === 'circular') { drawSectors(host, cage); return; }
  const pl = FM.symPlane(cage.sym);
  const lo = [0, 1, 2].map((i) => Math.min(...cage.verts.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...cage.verts.map((p) => p[i])));
  const mid = [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2);
  const half = 0.6 * Math.max(1, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
  const fr = V.frameFor(pl.n, pl.o);
  const [cu, cv] = V.toPlane(fr, V.sub(mid, V.mul(pl.n, V.dot(V.sub(mid, pl.o), pl.n))));
  const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => V.toWorld(fr, cu + u * half, cv + v * half));
  const fill = new THREE.BufferGeometry();
  fill.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => q[i]), 3));
  const rim = new THREE.BufferGeometry();
  rim.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 1, 2, 2, 3, 3, 0].flatMap((i) => q[i]), 3));
  const color = host.tokens().sel;
  const g = new THREE.Group();
  g.add(new THREE.Mesh(fill, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false })));
  g.add(new THREE.LineSegments(rim, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.6 })));
  view.setOverlay('form-symplane', g);
}

// ---------------------------------------------------------------- drawing

function draw(host, force = false, preview = null) {
  const br = preview ? null : bridgeNow(host);
  let tube = null;   // MW.1732: the cage as the bridge being set would leave it
  if (br) {
    try {
      tube = bridged(cageOf(host), br);
      if (br.refused) { br.refused = false; host.status(t('form.bridge.placing'), true); }   // the refusal no longer holds
    } catch (e) { br.refused = true; host.status(t('form.status.failed', { label: t('form.act.bridge'), msg: e.message })); }
  }
  const cage = preview || tube || S.fill?.plan?.props.cage || S.outline?.preview || cageOf(host);
  const sel = tube ? { verts: [], edges: [], faces: [] } : S.sel;   // the picks number the cage before the join
  const key = cage ? JSON.stringify(cage) + S.display + S.analysis + JSON.stringify(sel) : '';
  if (!force && key === S.drawn) return;
  S.drawn = key;
  const { view, THREE } = host;
  drawSymPlane(host, cage);
  if (!cage) { for (const id of ['form-surface', 'form-cage', 'form-verts', 'form-sel']) view.setOverlay(id, null); placeGizmo(host); return; }
  const tk = host.tokens();
  // surface
  let geo;
  const faceOfTri = [];
  if (S.display === 'smooth') {
    const lm = FM.limitMesh(cage, level(cage));
    geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(lm.positions, 3));
    geo.setIndex(new THREE.BufferAttribute(lm.indices, 1));
    geo.computeVertexNormals();
    faceOfTri.push(...lm.triFace);
    if (S.analysis !== 'none') colorize(host, geo, lm);
  } else {
    const pos = [];
    cage.faces.forEach((f, fi) => { for (let k = 1; k < f.length - 1; k++) { for (const v of [f[0], f[k], f[k + 1]]) pos.push(...cage.verts[v]); faceOfTri.push(fi); } });
    geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.computeVertexNormals();
  }
  const mat = new THREE.MeshStandardMaterial({ color: S.analysis === 'none' ? (view.dark ? '#9aa6b4' : '#c3cbd5') : '#ffffff', vertexColors: S.analysis !== 'none' && S.display === 'smooth', roughness: 0.45, metalness: 0.05, side: THREE.DoubleSide, flatShading: S.display === 'box', polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.faceOfTri = faceOfTri;
  view.setOverlay('form-surface', mesh);
  // cage edges (creases in the pick colour)
  const edges = FM.cageEdges(cage);
  const lp = [], lc = [];
  const ink = new THREE.Color(view.dark ? '#e6ebf0' : '#1d232b'), cr = new THREE.Color(tk.sel);
  for (const e of edges) { lp.push(...cage.verts[e.a], ...cage.verts[e.b]); const c = e.w > 0 ? cr : ink; lc.push(c.r, c.g, c.b, c.r, c.g, c.b); }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthTest: S.display === 'box' }));
  lines.renderOrder = 2;
  view.setOverlay('form-cage', lines);
  // vertices
  const sv = new Set(FM.selVerts(cage, { verts: sel.verts })), corners = new Set(cage.corners || []);
  const vp = [], vc = [];
  const cs = new THREE.Color(tk.sel), cc = new THREE.Color(tk.under), cw = new THREE.Color(tk.comb);
  const weighted = new Set((cage.weights || []).map(([v]) => v));   // MW.1632: points with a weight have their own colour
  cage.verts.forEach((p, i) => { vp.push(...p); const c = sv.has(i) ? cs : weighted.has(i) ? cw : corners.has(i) ? cc : ink; vc.push(c.r, c.g, c.b); });
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3));
  pg.setAttribute('color', new THREE.Float32BufferAttribute(vc, 3));
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, vertexColors: true, depthTest: false }));
  pts.renderOrder = 3;
  view.setOverlay('form-verts', pts);
  // selection: picked edges as lines on top, picked faces tinted
  const g = new THREE.Group();
  if (sel.edges.length) {
    const ep = [];
    for (const k of sel.edges) { const [a, b] = k.split(',').map(Number); if (cage.verts[a] && cage.verts[b]) ep.push(...cage.verts[a], ...cage.verts[b]); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
    const l = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: tk.sel, depthTest: false })); l.renderOrder = 4; g.add(l);
  }
  if (sel.faces.length) {
    const fp = [];
    for (const fi of sel.faces) { const f = cage.faces[fi]; if (!f) continue; for (let k = 1; k < f.length - 1; k++) for (const v of [f[0], f[k], f[k + 1]]) fp.push(...cage.verts[v]); }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    const m = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: tk.sel, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthTest: false })); m.renderOrder = 4; g.add(m);
  }
  view.setOverlay('form-sel', g);
  placeGizmo(host);
}

/** Vertex colours of the limit mesh: zebra stripes (from the current view direction) or mean curvature. */
function colorize(host, geo, lm) {
  const { THREE, view } = host;
  const n = lm.positions.length / 3;
  const col = new Float32Array(n * 3);
  if (S.analysis === 'zebra') {
    const nr = geo.getAttribute('normal');
    const d = new THREE.Vector3(); view.camera.getWorldDirection(d);
    for (let i = 0; i < n; i++) { const z = zebra([nr.getX(i), nr.getY(i), nr.getZ(i)], [d.x, d.y, d.z], 16); const c = z ? 0.97 : 0.08; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c; }
  } else {
    const { mean } = curvature(lm);
    const abs = [...mean].map(Math.abs).sort((a, b) => a - b);
    const lim = abs[Math.floor(abs.length * 0.95)] || 1;
    for (let i = 0; i < n; i++) {
      const t = Math.max(-1, Math.min(1, mean[i] / lim));
      // diverging: blue (concave) — white (flat) — red (convex)
      const r = t > 0 ? 1 : 1 + t, b = t < 0 ? 1 : 1 - t, gg = 1 - Math.abs(t) * 0.75;
      col[i * 3] = r * (t < 0 ? 0.35 + 0.65 * (1 + t) : 1); col[i * 3 + 1] = gg; col[i * 3 + 2] = b * (t > 0 ? 0.35 + 0.65 * (1 - t) : 1);
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

// ---------------------------------------------------------------- gizmo (three's TransformControls)

function placeGizmo(host) {
  const tc = S.tc, cage = cageOf(host);
  if (!tc || S.drag) return;
  if (!cage || !selCount() || S.loop || S.br || S.outline || S.fill) { for (const c1 of [tc, ...(S.more || [])]) { c1.detach(); c1.getHelper().visible = false; } host.view.render(); return; }   // no handle over the edge while a loop is placed
  const c = FM.selCenter(cage, S.sel);
  S.pivot.position.set(c[0], c[1], c[2]); S.pivot.rotation.set(0, 0, 0); S.pivot.scale.set(1, 1, 1); S.pivot.updateMatrixWorld(true);
  // 0.16 MW.1275: All shows the three handle sets on the one pivot (tc moves; S.more turns and scales); otherwise tc is the chosen one
  const all = S.mode === 'all';
  tc.setMode(all ? 'translate' : S.mode); tc.setSize(all ? GIZMO_ALL.translate : 0.8); tc.enabled = true;
  tc.attach(S.pivot); tc.getHelper().visible = true;
  for (const c2 of S.more || []) { c2.enabled = all; if (all) c2.attach(S.pivot); else c2.detach(); c2.getHelper().visible = all; }
  host.view.render();
}

/** 0.16 MW.1275: All. Stepped sizes keep the sets apart: move arrows inside, scale boxes past their tips, turn rings outside. */
const GIZMO_ALL = { translate: 0.7, scale: 1.15, rotate: 1.55 };
const gizmos = () => (S.tc ? [S.tc, ...(S.more || [])] : []);

/** All: before the controls read the pointer, only the set under it is left listening (arrows first, then boxes, then rings). */
function chooseGizmo(ev) {
  if (S.mode !== 'all' || !S.host) return;
  const list = gizmos(), order = ['translate', 'scale', 'rotate'];
  if (list.some((c) => c.dragging)) return;
  const r = S.host.view.canvas.getBoundingClientRect();
  const pointer = { x: (ev.clientX - r.left) / r.width * 2 - 1, y: -(ev.clientY - r.top) / r.height * 2 + 1, button: ev.button };
  let hit = null;
  for (const c of list.slice().sort((a, b) => order.indexOf(a.mode) - order.indexOf(b.mode))) {
    c.enabled = true; c.pointerHover(pointer);
    if (c.axis !== null && !hit) hit = c;
  }
  for (const c of list) { c.enabled = !hit || c === hit; if (!c.enabled) c.axis = null; }
  S.host.view.render();
}

async function makeGizmo(host) {
  const { TransformControls } = await import('three/addons/controls/TransformControls.js');
  if (S.host !== host || S.tc) return;
  const { view, THREE } = host;
  S.pivot = new THREE.Object3D();
  view.setOverlay('form-pivot', S.pivot);
  const make = (name) => {
    const tc = new TransformControls(view.camera, view.canvas);
    tc.setSize(0.8);
    view.setOverlay(name, tc.getHelper());
    tc.addEventListener('change', () => view.render());
    tc.addEventListener('dragging-changed', (e) => {
      view.controls.enabled = !e.value;
      const cage = cageOf(host);
      if (e.value && cage) { S.pivot.updateMatrixWorld(true); S.drag = { cage, inv: S.pivot.matrixWorld.clone().invert(), last: cage, mode: tc.mode }; return; }
      if (!e.value && S.drag) {
        const d = S.drag; S.drag = null;
        const label = t({ translate: 'form.undo.move_cage', rotate: 'form.undo.rotate_cage', scale: 'form.undo.scale_cage' }[d.mode]);
        const fill = st(host)?.fill;   // MW.1689: a soft drag leaves the border where it is; a picked border point is refused
        if (fill && d.last !== d.cage) {
          const held = new Set(fill.hold.map((h) => h[0]));
          if (!FM.selVerts(d.cage, S.sel).some((v) => held.has(v))) d.last = { ...d.last, verts: d.last.verts.map((p, v) => (held.has(v) ? d.cage.verts[v] : p)) };
        }
        if (d.last !== d.cage) { if (save(host, d.last, label)) { if (d.last.sym?.kind === 'circular') host.status(doneWords(d.last, label)); } else { draw(host, true); } }
        else placeGizmo(host);
      }
    });
    tc.addEventListener('objectChange', () => {
      if (!S.drag) return;
      S.pivot.updateMatrixWorld(true);
      const M = S.pivot.matrixWorld.clone().multiply(S.drag.inv);
      S.drag.last = FM.transform(S.drag.cage, S.sel, M.elements, { soft: S.soft });
      previewCage(host, S.drag.last);
    });
    return tc;
  };
  view.canvas.addEventListener('pointermove', chooseGizmo, true);
  view.canvas.addEventListener('pointerdown', chooseGizmo, true);
  S.tc = make('form-gizmo');
  S.more = ['rotate', 'scale'].map((mode) => { const c = make('form-gizmo-' + mode); c.setMode(mode); c.setSize(GIZMO_ALL[mode]); return c; });
  placeGizmo(host);
}
/** Draw a cage that is not saved yet (during a drag). */
function previewCage(host, cage) { draw(host, true, cage); S.drawn = ''; }

// ---------------------------------------------------------------- picking

function project(host, p) {
  const { view, THREE } = host;
  const r = view.canvas.getBoundingClientRect();
  const v = new THREE.Vector3(p[0], p[1], p[2]).project(view.camera);
  return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top];
}
function pickCage(host, x, y) {
  const cage = cageOf(host);
  if (!cage) return null;
  const sp = cage.verts.map((p) => project(host, p));
  // the surface under the pointer hides the cage behind it: only vertices and edges in front of that hit count
  const surf = host.view.overlays.get('form-surface');
  const ray = host.view.ray(x, y);
  const hit = surf && ray.intersectObject(surf, false)[0];
  let size = 0; for (const p of cage.verts) size = Math.max(size, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
  const o = ray.ray.origin, dr = ray.ray.direction;
  const depth = (p) => (p[0] - o.x) * dr.x + (p[1] - o.y) * dr.y + (p[2] - o.z) * dr.z;
  const front = (p) => !hit || depth(p) <= hit.distance + 0.02 * Math.max(1, size);
  let bv = -1, bd = 9;
  sp.forEach((q, i) => { const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd && front(cage.verts[i])) { bd = d; bv = i; } });
  if (bv >= 0) return { kind: 'vert', id: bv };
  let be = null, ed = 7;
  for (const e of FM.cageEdges(cage)) {
    const a = sp[e.a], b = sp[e.b];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L));
    const d = Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y);
    const pa = cage.verts[e.a], pb = cage.verts[e.b];
    if (d < ed && front([0, 1, 2].map((i) => pa[i] + (pb[i] - pa[i]) * t))) { ed = d; be = e.key; }
  }
  if (be) return { kind: 'edge', id: be };
  if (hit) return { kind: 'face', id: surf.userData.faceOfTri[hit.faceIndex] };
  return null;
}
function toggle(list, id, add) {
  const i = list.indexOf(id);
  if (!add) return [id];
  if (i >= 0) return list.filter((x) => x !== id);
  return [...list, id];
}

// ---------------------------------------------------------------- faces by clicks

function faceClick(host, x, y) {
  const { THREE, view } = host;
  const cage = cageOf(host) || FM.emptyForm();
  let p = null;
  cage.verts.forEach((q) => { const s = project(host, q); if (!p && Math.hypot(s[0] - x, s[1] - y) < 9) p = [...q]; });
  if (!p) {
    const ray = view.ray(x, y).ray;
    const hit = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (!hit) { host.status(t('form.face.click_ground')); return; }
    p = hit.toArray().map((v) => Math.round(v * 1000) / 1000);
  }
  S.faceDots.push(p);
  drawDots(host);
  if (S.faceDots.length === 4) finishFace(host);
  else host.status(t('form.face.point', { n: S.faceDots.length }), true);
}
function drawDots(host) {
  const { THREE, view } = host;
  if (!S.faceDots || !S.faceDots.length) { view.setOverlay('form-dots', null); return; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(S.faceDots.flat(), 3));
  const grp = new THREE.Group();
  grp.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 9, sizeAttenuation: false, color: host.tokens().sel, depthTest: false })));
  grp.add(new THREE.Line(g.clone(), new THREE.LineBasicMaterial({ color: host.tokens().sel, depthTest: false })));
  view.setOverlay('form-dots', grp);
}
function finishFace(host) {
  const pts = S.faceDots;
  S.faceDots = [];
  drawDots(host);
  const cage = cageOf(host) || FM.emptyForm();
  try { const next = FM.addFace(cage, pts, { tol: 1e-6 * Math.max(1, S.size) }); save(host, next, t('form.undo.add_face')); host.status(t('form.face.added'), true); }
  catch (e) { host.status(t('form.face.error', { msg: e.message })); }
}

// ---------------------------------------------------------------- commands

function startPrim(host, kind, ask = true) {
  if (st(host)?.editing && st(host)?.fill) { host.status(ff('formfill.border_held'), true); return; }   // MW.1689
  const go = () => { clearSel(); S.circ = null; S.lastPrim = kind; host.setStudy('form', { cage: PRIMS[kind](), editing: st(host)?.editing ?? null }, t('form.undo.new_prim', { prim: primWord(kind).toLowerCase() })); host.status(t('form.prim.started', { prim: primWord(kind) })); };
  if (!cageOf(host) || !ask) { go(); return; }
  host.confirm(t('form.replace.title'), t('form.replace.body', { prim: primWord(kind).toLowerCase() }), t('form.replace.btn')).then((y) => { if (y) go(); });
}

function extrude(host) {
  if (S.sel.faces.length) return edit(host, t('form.act.extrude'), (c) => FM.extrudeFaces(c, S.sel.faces, S.dist));
  if (S.sel.edges.length) {
    return edit(host, t('form.undo.extrude_edges'), (c) => {
      const topo = FM.topo(FM.meshOf(c));
      let d = [0, 0, 0];
      for (const k of S.sel.edges) {
        const e = topo.E.get(k); if (!e || e.f.length !== 1) throw new Error(t('form.err.extrude_open'));
        const f = c.faces[e.f[0]]; const cen = f.reduce((s, v) => s.map((x, i) => x + c.verts[v][i] / f.length), [0, 0, 0]);
        const mid = [0, 1, 2].map((i) => (c.verts[e.a][i] + c.verts[e.b][i]) / 2);
        d = d.map((x, i) => x + mid[i] - cen[i]);
      }
      const l = Math.hypot(...d) || 1;
      return FM.extrudeEdges(c, S.sel.edges, d.map((x) => x / l * S.dist));
    });
  }
  host.status(t('form.extrude.pick'));
}

/** The triangles Pull may land on: every shown body of the part (imported reference bodies too), without the form being edited. */
function pullMeshes(host) {
  const { part, regen } = host, own = st(host)?.editing;
  const skip = (id) => isBodyHidden(part, id) || (!!own && (id === own || String(id).startsWith(own + ':')));
  const out = [], m = regen?.mesh;
  if (m?.indices?.length) {
    if (m.triFace && regen.faceBody?.length) out.push({ positions: m.positions, indices: m.indices.filter((v, i) => !skip(regen.faceBody[m.triFace[(i / 3) | 0]])) });
    else out.push(m);
  }
  for (const b of referenceImports(part)) if (!skip(b.id)) out.push(b);
  return out;
}

/** Pull the picked cage points (none picked: all) so the smooth surface lies on the part's bodies: one undo step. */
async function pull(host) {
  if (!cageOf(host)) { host.status(t('form.start_first')); return; }
  await host.built();
  const cage = cageOf(host);
  if (S.host !== host || !cage) return;
  const proj = meshTarget(pullMeshes(host));
  if (!proj) { host.status(t('form.pull.no_body'), true); return; }
  let r;
  const held = new Set((st(host)?.fill?.hold || []).map((h) => h[0]));   // MW.1689: Pull leaves a held border
  try { r = FM.pullTo(cage, proj, { verts: selCount() ? FM.selVerts(cage, S.sel).filter((v) => !held.has(v)) : held.size ? cage.verts.map((_, v) => v).filter((v) => !held.has(v)) : null, gap: S.gap, maxDist: S.far > 0 ? S.far : Infinity }); }
  catch (e) { host.status(t('form.status.failed', { label: t('form.act.pull'), msg: e.message })); return; }
  const mm = (x) => String(Math.round(x * 10000) / 10000);
  if (r.moved) save(host, r.form, t('form.act.pull'));
  const said = r.moved ? t('form.pull.done', { n: r.moved, worst: mm(r.worst) }) : r.skipped ? t('form.pull.none_near') : t('form.pull.already');
  host.status(r.skipped ? said + ' ' + t('form.pull.skipped', { n: r.skipped, max: mm(S.far) }) : said, true);
}

/** MW.1791: move the picked cage points (none picked: all) so the smooth surface passes through where they are now: one undo step. */
function interpolate(host) {
  const cage = cageOf(host);
  if (!cage) { host.status(t('form.start_first')); return; }
  const held = new Set((st(host)?.fill?.hold || []).map((h) => h[0]));   // MW.1689: a held border stays, as with Pull
  const picked = selCount() ? FM.selVerts(cage, S.sel) : cage.verts.map((_, v) => v);
  let r;
  try { r = FM.interpolate(cage, { verts: held.size || selCount() ? picked.filter((v) => !held.has(v)) : null }); }
  catch (e) { host.status(t('form.status.failed', { label: t('form.act.interpolate'), msg: e.message })); return; }
  const err = String(Number(r.error.toPrecision(3)));
  let said = !r.exact ? t(r.moved ? 'form.interpolate.inexact' : 'form.interpolate.stuck', { n: r.moved, err }) : r.moved ? t('form.interpolate.done', { n: r.moved, err }) : t('form.interpolate.already');
  if (r.moved && !save(host, r.form, t('form.act.interpolate'))) return;
  S.interp = { said, at: JSON.stringify(cageOf(host).verts) };
  host.status(said, true);
  host.renderPanel();
}

/** again (0.16 MW.1496, Shift+click Finish or Shift+Enter): the form is kept and the workspace stays, with a new form of the same
 *  starting shape and nothing picked; Escape takes that new one back. */
function finish(host, again = false) {
  S.restarted = null;
  const s = st(host);
  if (!s) { host.status(t('form.finish.none')); return; }
  let id = s.editing;
  host.commit(t('form.finish'), () => {
    const P = host.P;
    const f = id && P.featureById(host.part, id);
    if (s.fill) {   // MW.1689: the sheet on a loop of the body is its own step
      const props = { cage: s.cage, hold: s.fill.hold, sides: s.fill.sides, mode: s.fill.mode, want: s.fill.want };
      for (const k of ['rim', 'on', 'sheet', 'inner', 'follow', 'start', 'sig']) if (s.fill[k]) props[k] = structuredClone(s.fill[k]);
      if (f && f.type === 'formfill') {
        const fids = carryFaceIds(f.cage, f.fids, s.cage);
        if (fids.some((x, i) => x !== i)) f.fids = fids; else delete f.fids;
        Object.assign(f, { cage: props.cage, hold: props.hold, mode: props.mode }, props.follow ? { start: props.start, sig: props.sig } : {});
      } else id = P.addFeature(host.part, 'formfill', { ...props, level: null }).id;
    } else if (f && f.type === 'form') {
      const fids = carryFaceIds(f.cage, f.fids, s.cage);   // MW.1688: a face that stays keeps its name
      if (fids.some((id, i) => id !== i)) f.fids = fids; else delete f.fids;
      f.cage = s.cage;
    }
    else { const g = P.addFeature(host.part, 'form', { cage: s.cage, op: 'new' }); id = g.id; }
    P.setStudy(host.part, 'form', null);
  });
  clearSel(); loopStop(host, true); outlineStop(host, true); S.openMark = null; showAll(host);
  const f = host.P.featureById(host.part, id);
  if (again) {
    S.openMark = null;
    const at = host.mark?.();
    startPrim(host, S.lastPrim || 'box', false);
    S.restarted = { at, cage: JSON.stringify(cageOf(host)) };
  } else window.partcraft?.setWorkspace?.('design');
  host.built().then(() => {
    const r = host.regen?.results.get(id);
    host.status(r?.status === 'error' ? t('form.finish.error', { name: f?.name, msg: r.message }) : r?.form ? t('form.finish.done_report', { name: f?.name, report: describeReport(r.form) }) : t('form.finish.done', { name: f?.name }));
  });
}

function command(cmd, host) {
  if (cmd === 'undo' || cmd === 'redo') { clearSel(); loopStop(host, true); outlineStop(host, true); fillStop(host, true); bridgeStop(host, true); return false; }
  if (!cmd.startsWith('form-')) return false;
  if (cmd !== 'form-loop' && cmd !== 'form-cancel') loopStop(host, true);
  if (cmd !== 'form-display' && cmd !== 'form-cancel') outlineStop(host, true);
  if (cmd !== 'form-display' && cmd !== 'form-cancel') fillStop(host, true);   // MW.1689
  if (cmd !== 'form-display' && cmd !== 'form-cancel') bridgeStop(host, true);
  const c = cmd.slice(5);
  if (PRIMS[c]) { startPrim(host, c); return true; }
  switch (c) {
    case 'outline': outlineStart(host); return true;
    case 'fill': fillStart(host); return true;
    case 'face': S.faceDots = []; host.status(t('form.face.start'), true); host.focusStage(); return true;
    case 'edit': {
      const order = ['translate', 'rotate', 'scale', 'all'];
      S.mode = order[(order.indexOf(S.mode) + 1) % 4];
      placeGizmo(host); host.renderPanel();
      host.status(t({ translate: 'form.gizmo.move', rotate: 'form.gizmo.rotate', scale: 'form.gizmo.scale', all: 'form.gizmo.all' }[S.mode]));
      return true;
    }
    case 'extrude': extrude(host); return true;
    case 'loop': loopStart(host); return true;
    case 'crease':
      if (!S.sel.edges.length) { host.status(t('form.crease.pick')); return true; }
      edit(host, t('form.act.crease'), (cg) => FM.crease(cg, S.sel.edges, S.crease), { keepSel: true }); return true;
    case 'pull': pull(host); return true;
    case 'interpolate': interpolate(host); return true;
    case 'display': S.display = S.display === 'smooth' ? 'box' : 'smooth'; draw(host, true); host.renderPanel(); host.status(S.display === 'box' ? t('form.display.box') : t('form.display.smooth')); return true;
    case 'finish': finish(host); return true;
    case 'cancel': if (st(host)?.editing) cancelEdit(host); else discard(host); return true;
  }
  return false;
}

function toolState(cmd, host) {
  const cage = cageOf(host);
  const c = cmd.slice(5);
  if (PRIMS[c] || c === 'face' || c === 'outline' || c === 'fill') return { ok: true };
  if (!cage) return { ok: false, why: t('form.start_first2') };
  if (c === 'extrude' && !S.sel.faces.length && !S.sel.edges.length) return { ok: false, why: t('form.pick.faces_edges') };
  if ((c === 'loop' || c === 'crease') && !S.sel.edges.length) return { ok: false, why: t('form.pick.edge') };
  return { ok: true };
}

// ---------------------------------------------------------------- panel

/** MW.1632: the Point weight field and its Set button. With points of one weight picked the field shows it. */
function weightField(host, cage) {
  const { el } = host;
  const picked = new Set(S.sel.verts.map((v) => FM.weightOf(cage, v)));
  const inp = el('input', { type: 'number', className: 'pc-input', value: String(picked.size === 1 ? [...picked][0] : S.pweight), step: 'any', min: FM.MIN_WEIGHT, max: FM.MAX_WEIGHT, 'aria-label': fw('form.point_weight'), dataset: { pointWeight: '' } });
  inp.style.minWidth = '0';
  const apply = () => {
    const w = inp.value.trim() === '' ? NaN : Number(inp.value);
    if (w >= FM.MIN_WEIGHT && w <= FM.MAX_WEIGHT) S.pweight = w;
    if (!S.sel.verts.length) { host.status(fw('form.err.pick_weight')); return; }
    edit(host, fw('form.act.point_weight'), (c) => FM.setWeights(c, S.sel.verts, w), { keepSel: true });
  };
  inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); apply(); } });
  const set = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: apply, title: fw('form.weight_title', { min: FM.MIN_WEIGHT, max: FM.MAX_WEIGHT }), dataset: { setWeight: '' } }, fw('form.act.set_weight'));
  const line = el('span', {}, inp, set);
  line.style.cssText = 'display:flex;gap:.4rem;align-items:center';
  return [el('label', {}, fw('form.point_weight')), line];
}

// ---------------------------------------------------------------- what is hidden while a form is edited (MW.1730)

const HIDE_MODES = ['way', 'all', 'part'];

/** One line of sight to each sample point of the cage. */
function sights(host, cage) {
  const { view, THREE } = host;
  const r = view.canvas.getBoundingClientRect();
  view.camera.updateMatrixWorld();
  return cagePoints(cage).map((p) => {
    const v = new THREE.Vector3(...p).project(view.camera);
    const { origin, direction } = view.ray((v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top).ray;
    const o = origin.toArray(), d = direction.toArray();
    return { o, d, far: V.dot(V.sub(p, o), d) - 0.05 };
  });
}

/** Show the part as the chosen state says: what is in the way hidden, all shown, or the part hidden. */
function applyHide(host) {
  if (S.host !== host) return;   // not (or no longer) in this workspace: a redraw while leaving must not hide again
  const s = st(host);
  const mode = !s?.cage || S.fill ? 'all' : S.hide;
  host.view.setPartVisible(mode !== 'part');
  if (mode !== 'way' || !host.regen?.mesh) { S.hideKey = ''; host.formHide(null); return; }
  const cam = host.view.camera;
  cam.updateMatrixWorld();
  const key = JSON.stringify([cam.matrixWorld.elements, cam.projectionMatrix.elements, s.cage.verts, s.editing]);
  if (S.solids?.regen !== host.regen) { S.solids = { regen: host.regen, list: listBodies(host.part, host.regen) }; S.hideKey = ''; }
  if (key === S.hideKey) return;
  S.hideKey = key;
  const keep = [s.fill?.on, s.fill?.inner].filter(Boolean).map((x) => x.name).concat((s.fill?.rim || []).flatMap((e) => e.faces));
  host.formHide(inWay(host.regen, S.solids.list, sights(host, s.cage), { own: s.editing ? s.editing + '.face:' : '', keep }));
}

/** Everything shown again (finish, discard, cancel, leaving the workspace). */
function showAll(host) {
  clearTimeout(S.hideT);
  S.hide = 'way'; S.hideKey = ''; S.solids = null;
  host.formHide(null);
  host.view?.setPartVisible(true);
}

function cycleHide(host) {
  S.hide = HIDE_MODES[(HIDE_MODES.indexOf(S.hide) + 1) % HIDE_MODES.length];
  S.hideKey = '';
  applyHide(host); host.renderPanel();
  host.status(ff('formfill.hide.said.' + S.hide));
}

function renderPanel(host, box) {
  const { el } = host;
  const s = st(host);
  const cage = s?.cage;
  const btn = (label, fn, cls = 'pc-btn btn-line btn-xs-cc', data = {}) => el('button', { type: 'button', className: cls, onclick: fn, dataset: data }, label);
  const num = (label, value, onchange, opts = {}) => {
    const i = el('input', { type: 'number', className: 'pc-input', value: String(value), step: opts.step || 'any', min: opts.min ?? '', max: opts.max ?? '', dataset: opts.data || {} });
    i.addEventListener('change', () => { const v = Number(i.value); if (!Number.isFinite(v) || (opts.min !== undefined && v < opts.min) || (opts.max !== undefined && v > opts.max)) { host.status(opts.min !== undefined && opts.max !== undefined ? t('mfg.num.range', { min: opts.min, max: opts.max }) : opts.min !== undefined ? t('mfg.num.from', { min: opts.min }) : opts.max !== undefined ? t('mfg.num.to', { max: opts.max }) : t('mfg.num.any')); i.value = String(value); return; } onchange(v); });
    return [el('label', {}, label), i];
  };
  const sel = (label, options, value, onchange, data = {}) => {
    const x = el('select', { className: 'pc-select', dataset: data }, ...options.map(([v, l]) => el('option', { value: v, selected: v === value }, l)));
    x.addEventListener('change', () => onchange(x.value));
    return [el('label', {}, label), x];
  };
  const forms = host.part.features.filter((f) => f.type === 'form' || f.type === 'formfill');
  syncBar(host);
  if (S.fill) {   // MW.1689
    fillPanel(host, box, btn, num, sel);
    draw(host);
    applyHide(host);
    return t('form.ws.label');
  }
  if (S.outline) {
    outlinePanel(host, box, btn);
    draw(host);
    applyHide(host);
    return t('form.ws.label');
  }
  if (!cage) {
    box.append(
      el('p', { className: 'pc-note' }, t('form.intro')),
      el('div', { className: 'pc-props' }, ...num(t('form.size'), S.size, (v) => { S.size = v; }, { min: 0.01, max: 1e5, data: { formSize: '' } }), ...num(t('form.divs'), S.divs, (v) => { S.divs = Math.round(v); }, { min: 1, max: 8, step: 1 })),
      el('div', { className: 'pc-actions' }, ...Object.keys(PRIMS).map((k) => btn(primWord(k), () => startPrim(host, k, false), 'pc-btn btn-line btn-xs-cc', { prim: k })), btn(t('form.faces_by_clicks'), () => command('form-face', host)), btn(t('form.outline'), () => command('form-outline', host), 'pc-btn btn-line btn-xs-cc', { formOutline: '' }), btn(ff('formfill.start'), () => command('form-fill', host), 'pc-btn btn-line btn-xs-cc', { formFill: '' })),
    );
    if (forms.length) box.append(el('h3', { className: 'pc-h3' }, t('form.in_part')), el('div', { className: 'pc-actions' }, ...forms.map((f) => btn(t('form.edit_feature', { name: f.name }), () => editFeature(f.id, host), 'pc-btn btn-line btn-xs-cc', { editForm: f.id }))));
    draw(host);
    applyHide(host);
    return t('form.ws.label');
  }
  const stx = FM.formStats(cage);
  const dl = el('dl', { className: 'pc-dl' });
  const row = (k, v) => dl.append(el('dt', {}, k), el('dd', {}, v));
  row(t('form.row.editing'), s.editing ? (host.P.featureById(host.part, s.editing)?.name || t('form.row.a_feature')) : t('form.row.new'));
  row(t('form.row.cage'), t(stx.closed ? (stx.nonQuads ? 'form.cage.closed_nq' : 'form.cage.closed') : (stx.nonQuads ? 'form.cage.open_nq' : 'form.cage.open'), { verts: stx.verts, faces: stx.faces, nq: stx.nonQuads, open: stx.boundary }));
  row(t('form.row.extraordinary'), String(stx.extraordinary));
  if (s.fill) row(ff('formfill.row.loop'), ff('formfill.row.sides', { n: s.fill.sides }));   // MW.1689
  row(t('form.row.picked'), selCount() ? ['verts', 'edges', 'faces'].filter((k) => S.sel[k].length).map((k) => t('form.count.' + k, { n: S.sel[k].length })).join(', ') : t('form.row.nothing'));
  box.append(dl);
  if (s.fill && !s.fill.sheet) {   // MW.1689: Replace or Sheet only
    box.append(el('div', { className: 'pc-props' }, ...sel(ff('formfill.mode'), [['replace', ff('formfill.mode.replace')], ['sheet', ff('formfill.mode.sheet')]], s.fill.mode, (v) => { host.setStudy('form', { cage: s.cage, editing: s.editing, fill: { ...s.fill, mode: v } }, ff('formfill.mode')); }, { fillMode: '' })));
  }
  if (S.loop) {
    const inp = el('input', { type: 'text', className: 'pc-input', value: '', inputMode: 'decimal', autocomplete: 'off', 'aria-label': t('form.loop.value'), dataset: { loopValue: '' } });
    const pct = el('span', { className: 'pc-muted', dataset: { loopShare: '' } }, '');
    inp.addEventListener('input', () => { const tt = loopRead(host, inp.value); if (tt !== null) { S.loop.t = tt; drawLoop(host); pct.textContent = Math.round(tt * 1000) / 10 + ' %'; } });
    inp.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter') { ev.preventDefault(); const tt = loopRead(host, inp.value); if (tt !== null) loopCut(host, tt); }
      else if (ev.key === 'Escape') { ev.preventDefault(); loopStop(host); }
    });
    S.loop.input = inp; S.loop.pct = pct;
    loopShow(host);
    box.append(el('div', { className: 'pc-props', dataset: { loopBox: '' } }, el('label', {}, t('form.loop.value') + ' (' + (PU.markOf() || t('form.loop.unit_ftin')) + ')'), inp, el('span', {}, t('form.loop.share')), pct),
      el('p', { className: 'pc-note' }, t('form.loop.note')),
      el('div', { className: 'pc-actions' }, btn(t('form.loop.cut'), () => { const tt = loopRead(host, inp.value); if (tt !== null) loopCut(host, tt); }, 'pc-btn btn-plot btn-xs-cc is-primary', { loopCut: '' }), btn(t('form.loop.stop'), () => loopStop(host), 'pc-btn btn-line btn-xs-cc', { loopStop: '' })));
  }
  if (bridgeNow(host)) bridgePanel(host, box, cage, btn);
  // gizmo
  box.append(el('div', { className: 'pc-actions', role: 'group', 'aria-label': t('form.gizmo') },
    ...[['translate', t('form.gizmo.btn.move')], ['rotate', t('form.gizmo.btn.rotate')], ['scale', t('form.gizmo.btn.scale')], ['all', t('form.gizmo.btn.all')]].map(([m, l]) => btn(l, () => { S.mode = m; placeGizmo(host); host.renderPanel(); }, S.mode === m ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { gizmo: m }))));
  box.append(el('div', { className: 'pc-props' },
    ...num(t('form.soft'), S.soft, (v) => { S.soft = v; }, { min: 0, max: 1e5, data: { soft: '' } }),
    ...num(t('form.dist'), S.dist, (v) => { S.dist = v; }, { min: -1e5, max: 1e5, data: { dist: '' } }),
    ...num(t('form.crease_weight'), S.crease, (v) => { S.crease = v; }, { min: 0.1, max: FM.SHARP, data: { weight: '' } }),
    el('span', { className: 'span pc-muted' }, t('form.crease_note', { max: FM.SHARP })),
    ...weightField(host, cage)));
  const T = (label, fn, data) => btn(label, fn, 'pc-btn btn-line btn-xs-cc', { formAct: data });
  const run = (label, fn, o) => () => edit(host, label, fn, o);
  const one = (kind, n, what, fn) => () => { if (S.sel[kind].length < n) { host.status(n > 1 ? t('form.pick_n.' + kind, { what, n }) : t('form.pick_one.' + kind, { what })); return; } fn(); };
  box.append(el('h3', { className: 'pc-h3' }, t('form.modify')), el('div', { className: 'pc-actions pc-wrap' },
    T(t('form.act.extrude'), () => extrude(host), 'extrude'),
    T(t('form.act.loop'), one('edges', 1, t('form.act.loop'), () => loopStart(host)), 'loop'),
    T(t('form.act.point'), one('edges', 1, t('form.act.point'), run(t('form.act.point'), (c) => FM.insertPoint(c, S.sel.edges[0], 0.5))), 'point'),
    T(t('form.act.subdivide'), one('faces', 1, t('form.act.subdivide'), run(t('form.act.subdivide'), (c) => FM.subdivideFaces(c, S.sel.faces))), 'subdivide'),
    T(t('form.act.bridge'), () => bridgeStart(host), 'bridge'),
    T(t('form.act.fill'), one('edges', 1, t('form.act.fill'), run(t('form.act.fill'), (c) => FM.fillHole(c, S.sel.edges[0]))), 'fill'),
    T(t('form.act.weld'), () => { const vs = S.sel.verts; if (vs.length < 2) { host.status(t('form.weld.pick')); return; } edit(host, t('form.act.weld'), (c) => FM.weld(c, vs)); }, 'weld'),
    T(t('form.act.flatten'), () => edit(host, t('form.act.flatten'), (c) => FM.flatten(c, S.sel), { keepSel: true }), 'flatten'),
    T(t('form.act.delete'), () => {
      if (S.sel.faces.length) return edit(host, t('form.undo.del_faces'), (c) => FM.deleteFaces(c, S.sel.faces));
      if (S.sel.edges.length) return edit(host, t('form.undo.del_edges'), (c) => FM.deleteEdges(c, S.sel.edges));
      if (S.sel.verts.length) return edit(host, t('form.undo.del_verts'), (c) => FM.deleteVerts(c, S.sel.verts));
      host.status(t('form.delete.pick'));
    }, 'delete'),
  ));
  box.append(el('h3', { className: 'pc-h3' }, t('form.sharpness')), el('div', { className: 'pc-actions pc-wrap' },
    T(t('form.act.crease'), one('edges', 1, t('form.act.crease'), run(t('form.act.crease'), (c) => FM.crease(c, S.sel.edges, S.crease), { keepSel: true })), 'crease'),
    T(t('form.act.uncrease'), one('edges', 1, t('form.act.uncrease'), run(t('form.act.uncrease'), (c) => FM.uncrease(c, S.sel.edges), { keepSel: true })), 'uncrease'),
    T(t('form.act.corner'), one('verts', 1, t('form.act.corner'), run(t('form.act.corner'), (c) => FM.setCorners(c, S.sel.verts, !S.sel.verts.every((v) => (c.corners || []).includes(v))), { keepSel: true })), 'corner'),
    T(t('form.act.select_loop'), one('edges', 1, t('form.act.select_loop'), () => { S.sel = { verts: [], faces: [], edges: FM.edgeLoop(cage, S.sel.edges[0]) }; draw(host); host.renderAll(); }), 'select-loop'),
    T(t('form.act.select_ring'), one('edges', 1, t('form.act.select_ring'), () => { S.sel = { verts: [], faces: [], edges: FM.edgeRing(cage, S.sel.edges[0]) }; draw(host); host.renderAll(); }), 'select-ring'),
  ));
  const far = el('input', { type: 'number', className: 'pc-input', value: S.far > 0 ? String(S.far) : '', placeholder: t('form.pull.no_limit'), step: 'any', min: 0, max: 1e5, dataset: { pullFar: '' } });
  far.addEventListener('change', () => { const v = Number(far.value); if (!Number.isFinite(v) || v < 0 || v > 1e5) { host.status(t('mfg.num.range', { min: 0, max: 1e5 })); far.value = S.far > 0 ? String(S.far) : ''; return; } S.far = v; });
  box.append(el('h3', { className: 'pc-h3' }, t('form.pull')),
    el('div', { className: 'pc-props' }, ...num(t('form.pull.gap'), S.gap, (v) => { S.gap = v; }, { min: -1e5, max: 1e5, data: { pullGap: '' } }), el('label', {}, t('form.pull.far')), far),
    el('p', { className: 'pc-note' }, t('form.pull.note')),
    el('p', { className: 'pc-note' }, t('form.interpolate.note')),
    el('div', { className: 'pc-actions' }, T(t('form.act.pull'), () => command('form-pull', host), 'pull'),
      btn(t('form.act.interpolate'), () => command('form-interpolate', host), 'pc-btn btn-line btn-xs-cc', { formAct: 'interpolate', cmd: 'form-interpolate' })),
    ...(S.interp && S.interp.at === JSON.stringify(cage.verts) ? [el('p', { className: 'pc-note', dataset: { interpSaid: '' } }, S.interp.said)] : []));
  const sym = cage.sym, refs = planeFeatures(host);
  const symValue = S.symPick ? 'face' : S.symTyped ? 'typed' : S.circ || sym?.kind === 'circular' ? 'circular' : !sym ? '' : sym.ref && refs.some((f) => f.id === sym.ref.feature) ? 'ref:' + sym.ref.feature : sym.origin ? 'current' : sym.axis;
  const symOptions = [['', t('form.sym.off_opt')], ...['x', 'y', 'z'].map((a) => [a, t('form.sym.mirror', { axis: a.toUpperCase() })]),
    ...refs.map((f) => ['ref:' + f.id, t('form.sym.about', { name: f.name })]), ...(symValue === 'current' ? [['current', t('form.sym.current')]] : []),
    ['face', t('form.sym.face')], ['points', t('form.sym.points')], ['typed', t('form.sym.typed')], ['circular', t('form.sym.circular')]];
  const other = el('input', { type: 'checkbox', checked: S.symOther, dataset: { symOther: '' } });
  other.addEventListener('change', () => { S.symOther = other.checked; host.status(t('form.sym.other_note')); });
  box.append(el('div', { className: 'pc-props' },
    ...sel(t('form.sym'), symOptions, symValue, (v) => chooseSym(host, v), { sym: '' }),
    ...(S.circ || sym?.kind === 'circular' ? [] : [el('label', { className: 'span', title: t('form.sym.other_note') }, other, ' ', t('form.sym.other'))]),
    ...sel(t('form.display'), [['smooth', t('form.display.smooth_opt')], ['box', t('form.display.box_opt')]], S.display, (v) => { S.display = v; draw(host, true); }, { display: '' }),
    ...sel(t('form.analysis'), [['none', t('form.analysis.none')], ['zebra', t('form.analysis.zebra')], ['curvature', t('form.analysis.curvature')]], S.analysis, (v) => { S.analysis = v; if (v !== 'none') S.display = 'smooth'; draw(host, true); host.renderPanel(); }, { analysis: '' })));
  if (S.symTyped) {
    const vec = (label, v, data) => [el('label', {}, label), el('div', { className: 'pc-actions', role: 'group', 'aria-label': label }, ...[0, 1, 2].map((i) => {
      const x = el('input', { type: 'number', step: 'any', className: 'pc-input', value: String(v[i]), 'aria-label': label + ' ' + 'XYZ'[i], dataset: { [data]: 'xyz'[i] } });
      x.style.width = '5.5em';
      x.addEventListener('change', () => { v[i] = x.value.trim() === '' ? NaN : Number(x.value); });
      return x;
    }))];
    box.append(el('div', { className: 'pc-props' }, ...vec(t('form.sym.point'), S.symAt, 'symAt'), ...vec(t('form.sym.dir'), S.symDir, 'symDir')),
      el('div', { className: 'pc-actions' }, btn(t('form.sym.apply'), () => mirrorAbout(host, [...S.symAt], [...S.symDir]), 'pc-btn btn-line btn-xs-cc', { symApply: '' })));
  }
  circularPanel(host, box, btn, sel, num, cage);
  if (sym?.kind === 'circular') {
    const f3 = (p) => p.map((x) => String(Math.round(x * 1000) / 1000 + 0)).join(', ');
    const note = sym.ref ? (axisFeatures(host).some((f) => f.id === sym.ref.feature) ? t('form.sym.note_circ_ref', { n: sym.count, name: nameOf(host, sym.ref.feature) }) : t('form.sym.note_circ_gone'))
      : t('form.sym.note_circ', { n: sym.count, p: f3(sym.origin), d: f3(sym.axis) });
    box.append(el('p', { className: 'pc-note', dataset: { symNote: '' } }, note));
  } else if (sym) {
    const f3 = (p) => p.map((x) => String(Math.round(x * 1000) / 1000 + 0)).join(', ');
    const note = sym.ref ? (refs.some((f) => f.id === sym.ref.feature) ? t('form.sym.note_ref', { name: nameOf(host, sym.ref.feature) }) : t('form.sym.note_ref_gone'))
      : sym.origin ? t('form.sym.note_plane', { p: f3(sym.origin), n: f3(sym.normal) }) : t('form.sym.note', { axis: sym.axis.toUpperCase(), at: sym.at });
    box.append(el('p', { className: 'pc-note', dataset: { symNote: '' } }, note));
    if (sym.ref && S.held) box.append(el('p', { className: 'pc-note', dataset: { symHeld: '' } }, t('form.sym.held', { name: S.held })));
  }
  if (S.analysis === 'curvature') box.append(el('p', { className: 'pc-note' }, t('form.analysis.curvature_note')));
  if (S.analysis === 'zebra') box.append(el('p', { className: 'pc-note' }, t('form.analysis.zebra_note')));
  // exact check + finish
  if (S.check) box.append(el('p', { className: 'pc-note', dataset: { formCheck: '' } }, S.check));
  box.append(el('div', { className: 'pc-actions' },
    btn(t('form.check'), () => {
      if (!host.useExact) { host.status(exactWhy(t('kernel.what.form_check'), t('form.check.no_kernel'))); return; }
      S.check = t('form.check.busy'); host.renderPanel();
      host.exact.call('formCheck', { cage }).then((r) => { S.check = r.closed ? t('form.check.closed', { report: describeReport(r.report), v: r.report.volume.toFixed(2) }) : t('form.check.open', { report: describeReport(r.report) }); host.renderPanel(); }, (e) => { S.check = t('form.check.fail', { msg: e.message }); host.renderPanel(); });
    }, 'pc-btn btn-line btn-xs-cc', { formAct: 'check' }),
    btn(ff('formfill.hide.' + S.hide), () => cycleHide(host), 'pc-btn btn-line btn-xs-cc', { formHide: S.hide }),
    btn(t('form.finish'), (e) => finish(host, !!e?.shiftKey), 'pc-btn btn-plot btn-xs-cc is-primary', { formAct: 'finish' }),
    s.editing
      ? btn(t('form.cancel'), () => cancelEdit(host), 'pc-btn btn-line btn-danger btn-xs-cc', { formAct: 'cancel' })
      : btn(t('form.discard'), () => discard(host), 'pc-btn btn-line btn-danger btn-xs-cc', { formAct: 'discard' })));
  draw(host);
  applyHide(host);
  return s.editing ? t('form.heading.editing', { name: host.P.featureById(host.part, s.editing)?.name || '' }) : t('form.ws.label');
}

/** Throw away a new form's cage, after asking (the panel's Discard, and Cancel on the toolbar). */
async function discard(host) {
  if (!st(host) || !(await host.confirm(t('form.discard.title'), t('form.discard.body'), t('form.discard'))) || !st(host)) return;
  loopStop(host, true); bridgeStop(host, true); outlineStop(host, true); clearSel(); showAll(host);
  host.setStudy('form', null, t('form.undo.discard'));
}

/** MW.1394: the bar over the view: New or Reopened, and the name of the form being edited (no study: hidden). */
function syncBar(host) {
  const bar = globalThis.document?.querySelector('[data-form-bar]');
  if (!bar) return;
  const s = st(host);
  bar.hidden = !s;
  if (!s) return;
  const chip = bar.querySelector('[data-form-state]');
  chip.textContent = t(s.editing ? 'form.bar.reopened' : 'form.bar.new');
  chip.dataset.formState = s.editing ? 'reopened' : 'new';
  bar.querySelector('[data-form-name]').textContent = s.editing ? (host.P.featureById(host.part, s.editing)?.name || t('form.row.a_feature')) : nextName(host.part, 'form');
}

/** Cancel while a form that was opened again is edited: asks only when the cage changed; the part goes back exactly as it was. */
async function cancelEdit(host) {
  const s = st(host);
  if (!s || !s.editing) return;
  const f = host.P.featureById(host.part, s.editing);
  const changed = !f || JSON.stringify((f.type === 'formfill' && host.regen?.results.get(f.id)?.formfill?.cage) || f.cage) !== JSON.stringify(s.cage) || (f.type === 'formfill' && f.mode !== s.fill?.mode);
  if (changed && !(await host.confirm(t('form.cancel.title'), t('form.cancel.body'), t('form.cancel')))) return;
  const m = S.openMark && S.openMark.id === s.editing ? S.openMark : null;
  loopStop(host, true); bridgeStop(host, true); clearSel(); showAll(host);
  if (!(m && host.rollback?.(m.at))) host.setStudy('form', null, t('form.undo.discard'));
  S.openMark = null;
  window.partcraft?.setWorkspace?.('design');
  host.status(t('form.cancel.done', { name: f?.name || '' }));
}

/** Open a form feature's cage for editing (from Design's panel or this panel). */
function editFeature(id, host) {
  const f = host.P.featureById(host.part, id);
  if (!f || (f.type !== 'form' && f.type !== 'formfill')) return;
  clearSel(); outlineStop(host, true); fillStop(host, true);
  if (st(host)?.editing !== id) S.openMark = { id, at: host.mark?.() };   // Cancel takes this step and every later one back
  if (f.type === 'formfill') {   // MW.1689: the cage as the part now has it, its border held
    const cage = host.regen?.results.get(id)?.formfill?.cage || f.cage;
    const fill = readFill(f, cage);
    const now = host.regen?.results.get(id)?.formfill;
    if (fill?.follow && now?.start) Object.assign(fill, { start: now.start, sig: now.sig });   // MW.1730: the face may have changed since the step was stored
    host.setStudy('form', { cage, editing: id, fill }, t('form.edit_feature', { name: f.name }));
  } else host.setStudy('form', { cage: f.cage, editing: id }, t('form.edit_feature', { name: f.name }));
  if (window.partcraft?.workspace !== 'form') window.partcraft?.setWorkspace?.('form');
  host.status(t('form.editing', { name: f.name }));
  if (f.cage.sym?.ref) followWhenBuilt(host);
}

// Labels, blurb and titles go in as language-file keys (they pass registerWorkspace's checks) and are then turned into
// getters on the stored definition, so t() runs when the toolbar or switcher is drawn, never at import.
function lazyLabels(ws) {
  const lazy = (o, f) => { const key = o[f]; Object.defineProperty(o, f, { get: () => t(key), enumerable: true, configurable: true }); };
  lazy(ws, 'label'); if (ws.blurb !== undefined) lazy(ws, 'blurb');
  for (const g of ws.groups) { lazy(g, 'label'); for (const it of g.items) { lazy(it, 'label'); lazy(it, 'title'); } }
  return ws;
}

lazyLabels(registerWorkspace({
  id: 'form',
  label: 'form.ws.label',
  icon: 'bezier',
  blurb: 'form.ws.blurb',
  groups: [
    { label: 'form.tb.create', items: [
      { cmd: 'form-box', icon: 'box', label: 'form.tb.box', title: 'form.tb.box.title' },
      { cmd: 'form-sphere', icon: 'circle', label: 'form.tb.sphere', title: 'form.tb.sphere.title' },
      { cmd: 'form-plane', icon: 'square', label: 'form.tb.plane', title: 'form.tb.plane.title' },
    ] },
    { label: 'form.tb.modify', items: [
      { cmd: 'form-edit', icon: 'arrows-move', label: 'form.tb.edit', title: 'form.tb.edit.title' },
      { cmd: 'form-extrude', icon: 'box-arrow-up', label: 'form.tb.extrude', title: 'form.tb.extrude.title' },
      { cmd: 'form-loop', icon: 'distribute-horizontal', label: 'form.tb.loop', title: 'form.tb.loop.title' },
      { cmd: 'form-crease', icon: 'slash-lg', label: 'form.tb.crease', title: 'form.tb.crease.title' },
    ] },
    { label: 'form.tb.finish', items: [
      { cmd: 'form-display', icon: 'eye', label: 'form.tb.display', title: 'form.tb.display.title' },
      { cmd: 'form-finish', icon: 'check2-circle', label: 'form.tb.finish', title: 'form.tb.finish.title' },
      { cmd: 'form-cancel', icon: 'x-lg', label: 'form.tb.cancel', title: 'form.tb.cancel.title' },
    ] },
  ],
  editFeature,
  enter(host) {
    S.host = host; S.drawn = ''; S.check = null;
    S.onCam = () => { if (S.analysis === 'zebra' && S.display === 'smooth' && !S.drag) { clearTimeout(S.camT); S.camT = setTimeout(() => draw(host, true), 60); } };
    host.view.controls.addEventListener('change', S.onCam);
    // MW.1730: what is in the way is found again when the view stops moving
    S.onView = () => { if (S.hide === 'way') { clearTimeout(S.hideT); S.hideT = setTimeout(() => { if (S.host === host) applyHide(host); }, 180); } };
    host.view.controls.addEventListener('change', S.onView);
    makeGizmo(host).catch((e) => host.status(t('form.gizmo.fail', { msg: e.message })));
    if (!cageOf(host)) host.status(t('form.enter'));
    followWhenBuilt(host);
  },
  exit(host) {
    const bar = globalThis.document?.querySelector('[data-form-bar]');
    if (bar) bar.hidden = true;
    if (S.onCam) host.view.controls.removeEventListener('change', S.onCam);
    if (S.onView) host.view.controls.removeEventListener('change', S.onView);
    S.host = null;   // a redraw from here on leaves the view as showAll puts it
    showAll(host);
    for (const c of gizmos()) { c.detach(); c.dispose(); }
    host.view.canvas.removeEventListener('pointermove', chooseGizmo, true); host.view.canvas.removeEventListener('pointerdown', chooseGizmo, true);
    S.more = null;
    loopStop(host, true); outlineStop(host, true); fillStop(host, true); S.br = null; S.tc = null; S.pivot = null; S.drag = null; S.faceDots = null; S.symPick = false; S.symTyped = false; S.held = ''; S.circ = null; S.host = null; S.drawn = '';
    host.view.controls.enabled = true;
  },
  command,
  toolState,
  renderPanel,
  rebuilt(host) { if (S.fill) fillUpdate(host); draw(host); applyHide(host); if (S.outline) drawOutlines(host); if (cageOf(host)?.sym?.ref) followWhenBuilt(host); },
  onPick(hit, host, ev) {
    if (gizmos().some((c) => c.enabled && (c.axis !== null || c.dragging))) return;
    if (!ev) return;
    if (S.loop && cageOf(host)) { const tt = loopAt(host, ev.clientX, ev.clientY); S.loop.t = tt; loopCut(host, tt); return; }
    if (bridgeNow(host)) { host.status(t('form.bridge.placing'), true); return; }   // the picks stay while the tube is set
    if (S.fill) { fillPick(host, hit, ev); return; }   // MW.1689
    if (S.outline) { outlinePick(host, hit, ev); return; }
    if (S.faceDots) { faceClick(host, ev.clientX, ev.clientY); return; }
    if (S.symPick) { pickSymFace(host, hit, ev); return; }
    const h = pickCage(host, ev.clientX, ev.clientY);
    const add = ev.shiftKey;
    if (!h) { if (!add) clearSel(); }
    else {
      const key = { vert: 'verts', edge: 'edges', face: 'faces' }[h.kind];
      const next = add ? { ...S.sel } : { verts: [], edges: [], faces: [] };
      next[key] = toggle(S.sel[key], h.id, add);
      S.sel = next;
    }
    draw(host); host.renderAll();
  },
  keydown(ev, host) {
    const busy = S.loop || S.br || S.outline || S.fill || S.faceDots || S.symPick;
    if (S.fill && ev.key === 'Escape') { fillStop(host); return true; }   // MW.1689
    if (S.fill && ev.key === 'Enter') { fillOk(host); return true; }
    if (ev.key === 'Enter' && ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !ev.repeat && !busy && cageOf(host) && !['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(ev.target?.tagName)) { finish(host, true); return true; }
    if (ev.key === 'Escape' && !busy && S.restarted && !selCount() && S.restarted.cage === JSON.stringify(cageOf(host))) {
      const at = S.restarted.at; S.restarted = null;
      if (!host.rollback?.(at)) host.setStudy('form', null, t('form.undo.discard'));
      host.renderAll(); host.status(t('again.dropped'), true);
      return true;
    }
    if (S.loop && ev.key === 'Escape') { loopStop(host); return true; }
    if (bridgeNow(host) && ev.key === 'Escape') { bridgeStop(host); return true; }
    if (S.br && ev.key === 'Enter' && !ev.target?.closest?.('button, a, summary, select, [role="button"]')) { bridgeApply(host); return true; }   // Enter on a button or menu works that
    if (S.loop && ev.key === 'Enter') { const tt = S.loop.input ? loopRead(host, S.loop.input.value) : S.loop.t; if (tt !== null) loopCut(host, tt); return true; }
    if (S.outline && ev.key === 'Escape') { outlineStop(host); return true; }
    if (S.outline && ev.key === 'Enter') { outlineOk(host); return true; }
    if (S.symPick && ev.key === 'Escape') { S.symPick = false; host.status(t('form.sym.stopped')); host.renderPanel(); return true; }
    if (S.faceDots) {
      if (ev.key === 'Escape') { S.faceDots = null; drawDots(host); host.status(t('form.face.stopped')); return true; }
      if (ev.key === 'Enter' && S.faceDots.length >= 3) { finishFace(host); return true; }
    }
    const k = ev.key.toLowerCase();
    if ((k === 'w' || k === 'e' || k === 'r' || k === 't') && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { S.mode = { w: 'translate', e: 'rotate', r: 'scale', t: 'all' }[k]; placeGizmo(host); host.renderPanel(); return true; }
    if (ev.key === 'Escape' && selCount()) { clearSel(); draw(host); host.renderAll(); return true; }
    if ((ev.key === t('form.act.delete') || ev.key === 'Backspace') && selCount()) {
      if (S.sel.faces.length) edit(host, t('form.undo.del_faces'), (c) => FM.deleteFaces(c, S.sel.faces));
      else if (S.sel.edges.length) edit(host, t('form.undo.del_edges'), (c) => FM.deleteEdges(c, S.sel.edges));
      else edit(host, t('form.undo.del_verts'), (c) => FM.deleteVerts(c, S.sel.verts));
      return true;
    }
    return false;
  },
}));
