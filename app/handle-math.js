/* SPDX-License-Identifier: Apache-2.0 */
/**
 * handle-math.js — where a selected feature's drag handle sits and what a drag does to its value (0.6 PU.2), DOM-free.
 *
 *   extrudeHandle(f, frame, sk) → { kind: 'extrude', id, key: 'depth', base, dir, value, scale } | null
 *       An arrow from the middle of the sketch's profile along the way the Extrude goes (a Cut goes into the part, Reverse
 *       flips it), its tip on the end face: base + dir · value / scale (scale 2 for "both sides", whose end face is at half
 *       the depth). Only blind and both-sides ends have a depth to drag.
 *   revolveHandle(f, axis, frame, sk) → { kind: 'revolve', id, key: 'angle', axis {o, d}, start, value } | null
 *       An arc handle at the profile's middle turned by the angle about the axis (right hand), `start` = the profile's middle.
 *   draftHandle(f, face) → { kind: 'draft', id, key: 'angle', base, dir, value } | null   (0.14 MW.355) an arrow on the first drafted face; dragDraft(h, v0, t0, t, len, free) → the angle
 *   patternHandle(f, faces, info) → a Linear pattern's spacing arrow or a part-turn Circular pattern's angle arrow (0.14 MW.540)
 *   sizeHandles(f, env) → [{ kind: 'size', id, key, base, dir, value, gain, step, min, max, integer, unit, label }]   (0.15 MW.692) the arrows of a
 *       Fillet (radius or width), Chamfer (distance), Hole (diameter, depth), Shell (wall), an Offset surface's distance and a pattern's count.
 *       `env` = { faces, holeAxes, frame, pattern }. base = a point on the built model at the present value; dragging t model units along dir
 *       changes the value by gain · t.
 *   splitHandle(f, info, bodies) → { kind: 'offset', … } | null   (0.15 MW.703) the arrow on a Split's cut; dragOffset(h, v0, t0, t) → the signed offset
 *   dragSize(h, v0, t0, t) → value                 rounded to h.step and held between h.min and h.max
 *   handleTip(h) → [x, y, z]                       where the handle is drawn (and grabbed)
 *   axisParam(o, d, ro, rd) → t | null           the point o + t·d on the handle's axis nearest the pointer's ray ro + s·rd
 *   dragExtrude(h, v0, t0, t) → value            the depth after dragging from axis parameter t0 to t (rounded, > 0)
 *   dragRevolve(h, v0, ro, rd, prev) → value     the angle where the pointer's ray meets the plane the handle turns in
 *       (unwrapped from `prev`, so a drag past 360° stops there), rounded to whole degrees, 1–360
 *   niceStep(v) → the step a drag rounds to: a tenth of the value's order of magnitude (25 → 1, 3 → 0.1, 150 → 10)
 */
import * as S from './sketch.js';
import { extentOf } from './pattern-extent.js';
import { add3 as add, cross3 as cross, dot3 as dot, scale3 as mul, sub3 as sub } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)

const norm = (a) => { const l = Math.hypot(...a); return l > 1e-300 ? mul(a, 1 / l) : a; };
const world = (fr, u, v) => add(fr.o, add(mul(fr.x, u), mul(fr.y, v)));

/** The middle of a sketch's closed profile (its loops' bounding box), in sketch coordinates; null without a profile. */
export function profileMiddle(sk) {
  if (!sk) return null;
  const p = S.profile(sk);
  if (p.error || !p.loops?.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of p.loops) for (const [x, y] of l) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}

export function extrudeHandle(f, frame, sk) {
  if (!f || f.type !== 'extrude' || !frame || !(f.end === 'blind' || f.end === 'mid') || !(f.depth > 0)) return null;
  const m = profileMiddle(sk);
  if (!m) return null;
  const sign = (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1);
  return { kind: 'extrude', id: f.id, key: 'depth', base: world(frame, m[0], m[1]), dir: norm(mul(frame.n, sign)), value: f.depth, scale: f.end === 'mid' ? 2 : 1 };
}

/** 0.13 MW.17: a Box, Cylinder or Cone's height: an arrow from the middle of its footprint along the side it rises to (a Cut goes into the part,
 *  Reverse flips it); `frame` is the plane it stands on. Same shape as an Extrude's handle, so the view drags it the same way. */
export function shapeHandle(f, frame) {
  if (!f || f.type !== 'shape' || !frame || !['box', 'cylinder', 'cone', 'tube', 'pyramid', 'wedge', 'ellipsoid', 'dome'].includes(f.kind) || !(f.height > 0)) return null;
  const a = (f.angle || 0) * Math.PI / 180, ex = add(mul(frame.x, Math.cos(a)), mul(frame.y, Math.sin(a))), ey = add(mul(frame.x, -Math.sin(a)), mul(frame.y, Math.cos(a)));
  let base = world(frame, f.at[0], f.at[1]);
  if (f.kind === 'box' && f.centred === false) base = add(base, add(mul(ex, f.length / 2), mul(ey, f.width / 2)));
  const centred = f.kind === 'ellipsoid';   // 0.14 MW.166: centred on the point, so the arrow stands at half the height
  const sign = centred ? 1 : (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1);
  return { kind: 'extrude', id: f.id, key: 'height', base, dir: norm(mul(frame.n, sign)), value: f.height, scale: centred ? 2 : 1 };
}

/** 0.14 MW.355: a Draft's angle: an arrow on the first drafted face, along the way that face points out of the solid (`face` = { at, n? , axis? }
 *  of the built face): dragging it out leans the wall out (angle down), in leans it in. `at` is where it stands, `dir` the way it points. */
export function draftHandle(f, face) {
  if (!f || f.type !== 'draft' || f.kind || !face || !Number.isFinite(f.angle)) return null;   // Fill under round sides: a wider angle moves its walls the other way, so no arrow
  let dir = face.n;
  if (!dir && face.axis) {   // a cone: away from its axis at the face's centre
    const d = norm(face.axis.d), v = sub(face.at, face.axis.o);
    dir = norm(sub(v, mul(d, dot(v, d))));
  }
  if (!dir || !(Math.hypot(...dir) > 0.5)) return null;
  return { kind: 'draft', id: f.id, key: 'angle', base: [...face.at], dir: norm(dir), value: f.angle };
}

/** The mean of the `at` points of the built faces named `...@<id>#<n>` (copy n of a pattern), or null when it has none (skipped). */
function copyCentre(faces, id, n) {
  const re = new RegExp('@' + id.replace(/[^\w]/g, '\\$&') + '#' + n + '$'), ps = (faces || []).filter((q) => q.at && re.test(q.name || '')).map((q) => q.at);
  if (!ps.length) return null;
  return [0, 1, 2].map((k) => ps.reduce((s, p) => s + p[k], 0) / ps.length);
}

/** 0.14 MW.540: the spacing arrow of a Linear pattern (the first direction, typed spacing, one-way): stands on the second copy and drags the
 *  spacing in whole millimetres. A Circular pattern over part of a turn gets a curved arrow on its last copy that drags the angle. `info` = the
 *  pattern's build result (`dir`, or `axis` and `step`); null when the copy is skipped or the layout has no single arrow. */
export function patternHandle(f, faces, info) {
  if (!f || !info) return null;
  if (f.type === 'lpattern') {
    if (!info.dir || f.both === true || extentOf(f, '') !== 'spacing' || !(f.spacing > 0) || !(f.count > 1)) return null;
    const c = copyCentre(faces, f.id, 1);
    if (!c) return null;
    const d = norm(info.dir);
    return { kind: 'extrude', id: f.id, key: 'spacing', base: sub(c, mul(d, f.spacing)), dir: d, value: f.spacing, scale: 1, step: 1, label: 'app.handle.spacing_label' };
  }
  if (f.type === 'cpattern') {
    if (!info.axis || !(f.angle > 0) || !(f.angle < 360) || !(f.count > 1) || !(info.step)) return null;
    const c = copyCentre(faces, f.id, 1);
    if (!c) return null;
    return { kind: 'revolve', id: f.id, key: 'angle', axis: { o: info.axis.o, d: norm(info.axis.d) }, start: turn(c, { o: info.axis.o, d: norm(info.axis.d) }, -info.step), value: f.angle };
  }
  return null;
}

/** 0.15 MW.703: the arrow of a single Split cut, on the cut plane at the middle of what was cut; it drags the offset along the plane's normal.
 *  `info` = the build's unmoved plane { o, n }, `bodies` = the built bodies (their boxes; the split's pieces when it made some). None for equal
 *  pieces or a sketched cutter. */
export function splitHandle(f, info, bodies) {
  if (!f || f.type !== 'split' || (f.pieces ?? 1) > 1 || f.tool?.kind === 'sketch' || !info?.n || !info?.o) return null;
  const made = (bodies || []).filter((b) => String(b.id).includes('@' + f.id + '#'));
  const list = (made.length ? made : (bodies || []).filter((b) => !f.body || b.id === f.body)).filter((b) => b.bbox);
  if (!list.length) return null;
  const lo = [0, 1, 2].map((k) => Math.min(...list.map((b) => b.bbox.min[k]))), hi = [0, 1, 2].map((k) => Math.max(...list.map((b) => b.bbox.max[k])));
  const n = norm(info.n), c = mul(add(lo, hi), 0.5);
  return { kind: 'offset', id: f.id, key: 'offset', base: sub(c, mul(n, dot(sub(c, info.o), n))), dir: n, value: f.offset || 0, step: Math.min(1, niceStep(Math.hypot(...sub(hi, lo)))), label: 'app.handle.offset_label' };
}

/** 0.15 ORS4.27: the arrow of an Offset face, on the first moved face's middle along its normal (signed, as Move face's).
 *  `info` = the build's { dir, at }. */
export function offsetfaceHandle(f, info) {
  if (!f || f.type !== 'offsetface' || !info?.dir || !info?.at || !Number.isFinite(f.distance)) return null;
  return sized(f, 'distance', info.at, info.dir, f.distance, { step: niceStep(Math.abs(f.distance)), min: -1e5, max: 1e5, label: 'app.handle.offsetface_label' });
}

/** 0.15 MW.790: the arrow of a Move face, on the moved face's middle along the way it moves; the distance is signed, a drag through
 *  zero is refused by the feature and the old value comes back. `info` = the build's { dir, at }. */
export function movefaceHandle(f, info) {
  if (!f || f.type !== 'moveface' || !info?.dir || !info?.at || !Number.isFinite(f.distance)) return null;
  return sized(f, 'distance', info.at, info.dir, f.distance, { step: niceStep(Math.abs(f.distance)), min: -1e5, max: 1e5, label: 'app.handle.moveface_label' });
}

/** The offset after dragging a Split's arrow from axis parameter t0 to t: signed, rounded to h.step. */
export function dragOffset(h, v0, t0, t) {
  return Math.max(-1e6, Math.min(1e6, roundTo(v0 + (t - t0), h.step))) || 0;
}

/** Built faces of feature `id` whose name is `<id>.<tag>:<k>` (not a pattern's copies) → [{ face, k }]. */
function ownFaces(faces, id, tag) {
  const re = new RegExp('^' + id.replace(/[^\w]/g, '\\$&') + '\\.' + tag + ':(\\d+)$'), out = [];
  for (const q of faces || []) { const m = q.at && re.exec(q.name || ''); if (m) out.push({ face: q, k: Number(m[1]) }); }
  return out.sort((a, b) => a.k - b.k);
}

const sized = (f, key, base, dir, value, extra) => ({ kind: 'size', id: f.id, key, base, dir: norm(dir), value, gain: 1, step: niceStep(value), min: niceStep(value), max: 1e5, integer: false, unit: ' mm', ...extra });

/** Where the round or bevel of a picked edge meets a flat face beside it, and how far along that face the line lies from the old edge. The face
 *  looked at most from the default view is taken. `edge` = the old edge's middle, `toward` = the way from it to the round or bevel,
 *  `reach(u)` = the distance along the in-face direction u to the line. null when neither face is flat. */
function onFaceBeside(faces, ref, edge, toward, reach) {
  const flat = [];
  for (const name of ref.faces || []) {
    let best = null, off = Infinity;
    for (const q of faces) if (q.name === name && q.n && q.o) { const d = Math.abs(dot(sub(edge, q.o), q.n)); if (d < off) { off = d; best = q; } }
    if (best) flat.push(best);
  }
  flat.sort((a, b) => (b.n[0] + b.n[1] + b.n[2]) - (a.n[0] + a.n[1] + a.n[2]));
  for (const q of flat) {
    const u = sub(toward, mul(q.n, dot(toward, q.n)));
    if (!(Math.hypot(...u) > 1e-9)) continue;
    const d = norm(u), s = reach(d);
    if (s > 1e-9 && Number.isFinite(s)) return { base: add(edge, mul(d, s)), dir: d, s };
  }
  return null;
}

/** A fillet's first built edge. The arrow lies on a flat face beside it, on the line where the round meets that face, pointing away from the old
 *  edge (1 mm of drag = 1 mm of radius on a square corner). Without a flat face beside it: on the round, pointing into it. */
function filletHandle(f, faces) {
  if (Array.isArray(f.full)) return null;   // 0.15 MW.891: a Full round's radius is worked out, not dragged
  const key = f.by === 'width' ? 'w' : 'r';
  if (!(f[key] > 0)) return null;
  const label = key === 'w' ? 'app.handle.width_label' : 'app.handle.radius_label';
  for (const { face, k } of ownFaces(faces, f.id, 'blend')) {
    const ref = f.edges?.[k], edge = ref?.at || null;
    let axis = face.axis || null, centre = null, r = face.r;
    if (face.surf?.type === 'torus' && edge) {   // a round on a circular edge: the tube's centre under the edge point
      const { c, d, R, r: tube } = face.surf, w = sub(edge, c), radial = norm(sub(w, mul(d, dot(w, d))));
      centre = add(c, mul(radial, R)); r = tube; axis = null;
    }
    const from = edge || face.at;
    if (axis) centre = add(axis.o, mul(norm(axis.d), dot(sub(from, axis.o), norm(axis.d))));
    if (!centre || !(r > 0)) continue;
    const u = sub(from, centre);
    if (!(Math.hypot(...u) > 1e-9)) continue;
    const flat = edge && onFaceBeside(faces, ref, edge, sub(centre, edge), (d) => dot(sub(centre, edge), d));
    if (flat) return sized(f, key, flat.base, flat.dir, f[key], { gain: f[key] / flat.s, label });
    const n = norm(u);
    return sized(f, key, add(centre, mul(n, r)), mul(n, -1), f[key], { label });
  }
  return null;
}

/** A chamfer's first bevel. The arrow lies on a flat face beside it, on the line where the bevel meets that face, pointing away from the old edge;
 *  without one, on the bevel. */
function chamferHandle(f, faces) {
  if (!(f.d > 0)) return null;
  for (const { face, k } of ownFaces(faces, f.id, 'bevel')) {
    const ref = f.edges?.[k], edge = ref?.at;
    if (!edge) continue;
    const base = face.n && face.o ? sub(edge, mul(face.n, dot(sub(edge, face.o), face.n))) : face.at;
    const dir = sub(base, edge);
    if (!(Math.hypot(...dir) > 1e-9)) continue;
    const flat = face.n && face.o && onFaceBeside(faces, ref, edge, dir, (d) => dot(sub(face.o, edge), face.n) / dot(d, face.n));
    return sized(f, 'd', flat ? flat.base : base, flat ? flat.dir : dir, f.d, { gain: flat ? f.d / flat.s : 1, label: 'app.handle.distance_label' });
  }
  return null;
}

/** MW.769: a Corner chamfer's arrows, along the edges the corner had, at the points where the cut meets them. Three distances:
 *  one arrow per edge, marked 1, 2, 3 (the first four corners); one distance: one arrow on each of those corners. */
function cornerHandles(f, corners) {
  const out = [];
  for (const c of (corners || []).slice(0, 4)) {
    c.edges.forEach((e, i) => {
      if (!f.three && i) return;
      const key = ['d', 'd2', 'd3'][i];
      if (!(f[key] > 0)) return;
      out.push(sized(f, key, add(c.p, mul(e.u, e.d)), e.u, f[key], { label: f.three ? 'app.handle.corner_distance' : 'app.handle.distance_label', ...(f.three ? { labelVars: { n: i + 1 }, tag: String(i + 1) } : {}) }));
    });
  }
  return out;
}

/** A hole's first position: the diameter arrow on its rim (1 mm of drag = 2 mm of diameter, so the arrow stays on the rim) and, unless it goes
 *  through, the depth arrow on its floor. `axes` = the build's hole axes, `frame` = the plane of the hole's sketch. A tapped hole's diameter
 *  comes from its thread size, so it has no diameter arrow. */
function holeHandles(f, axes, frame) {
  const at = axes?.[0]?.o;
  if (!at || !frame) return [];
  const into = mul(frame.n, f.reverse ? 1 : -1), x = frame.x, out = [];
  if (f.kind !== 'tapped' && f.d > 0) out.push(sized(f, 'd', add(at, mul(x, f.d / 2)), x, f.d, { gain: 2, label: 'app.handle.diameter_label' }));
  if (!f.through && f.depth > 0) out.push(sized(f, 'depth', add(at, mul(into, f.depth)), into, f.depth, { label: 'app.handle.hole_depth_label' }));
  return out;
}

/** A shell's wall: an arrow on the moved face that looks most straight at the first opened face (a box's floor), pointing out of the wall. */
function shellHandle(f, faces) {
  if (!(f.t > 0)) return null;
  const tail = '~' + f.id, open = f.faces?.[0]?.at;
  let best = null, score = -Infinity;
  for (const q of faces || []) {
    if (!q.at || !q.n || !String(q.name || '').endsWith(tail)) continue;
    const towards = open ? sub(open, q.at) : [0, 0, 1];
    const s = dot(q.n, norm(towards)) + 1e-9 * (q.area || 0);
    if (s > score) { score = s; best = q; }
  }
  return best ? sized(f, 't', [...best.at], best.n, f.t, { label: 'app.handle.wall_label' }) : null;
}

/** A pattern's count: whole copies, at least 2. Linear: an arrow past the last copy, one spacing of drag = one copy. Circular: an arrow along the
 *  turn at the last copy of a part turn (the first copy of a full circle), one step of arc = one copy. `info` = the pattern's build result. */
export function countHandle(f, faces, info) {
  if (!f || !info || !(f.count >= 2)) return null;
  const extra = { step: 1, min: 2, max: 1000, integer: true, unit: '', label: 'app.handle.count_label' };
  if (f.type === 'lpattern') {
    if (!info.dir || f.both === true || extentOf(f, '') !== 'spacing' || !(f.spacing > 0)) return null;
    const c = copyCentre(faces, f.id, 1);
    if (!c) return null;
    const d = norm(info.dir);
    return sized(f, 'count', add(c, mul(d, f.spacing * (f.count - 1.5))), d, f.count, { ...extra, gain: 1 / f.spacing });
  }
  if (f.type !== 'cpattern' || !info.axis || !info.step) return null;
  const c = copyCentre(faces, f.id, 1);
  if (!c) return null;
  const axis = { o: info.axis.o, d: norm(info.axis.d) }, full = !(f.angle < 360);
  const base = full ? c : turn(c, axis, info.step * (f.count - 2));
  const q = sub(base, add(axis.o, mul(axis.d, dot(sub(base, axis.o), axis.d)))), radius = Math.hypot(...q);
  const arc = radius * Math.abs(info.step) * Math.PI / 180;
  if (!(arc > 1e-9)) return null;
  return sized(f, 'count', base, mul(cross(axis.d, norm(q)), Math.sign(info.step)), f.count, { ...extra, gain: 1 / arc });
}

/** Area-weighted centre of a surface body's display mesh { positions, indices }; null for an empty one. */
function sheetCentre(m) {
  if (!m?.indices?.length) return null;
  const p = m.positions, c = [0, 0, 0]; let a = 0;
  for (let i = 0; i < m.indices.length; i += 3) {
    const [x, y, z] = [0, 1, 2].map((k) => m.indices[i + k] * 3), u = [p[y] - p[x], p[y + 1] - p[x + 1], p[y + 2] - p[x + 2]], v = [p[z] - p[x], p[z + 1] - p[x + 1], p[z + 2] - p[x + 2]];
    const w = Math.hypot(...cross(u, v)) / 2;
    for (let k = 0; k < 3; k++) c[k] += w * (p[x + k] + p[y + k] + p[z + k]) / 3;
    a += w;
  }
  return a > 1e-12 ? mul(c, 1 / a) : null;
}

/** 0.15 MW.692: an Offset surface's distance: an arrow from the middle of the surface it copies, along the way a positive distance goes, to the
 *  middle of the new surface. `sheets` = the build's surface bodies [{ feature, positions, indices }]. */
function offsetSurfaceHandle(f, sheets) {
  if (f.type !== 'offsetsurf' || !f.sheet || !Number.isFinite(f.d) || f.d === 0) return null;
  const a = sheetCentre((sheets || []).find((s) => s.feature === f.sheet)), b = sheetCentre((sheets || []).find((s) => s.feature === f.id));
  if (!a || !b || !(Math.hypot(...sub(b, a)) > 1e-9)) return null;
  const up = f.d > 0, dir = mul(norm(sub(b, a)), up ? 1 : -1);
  return sized(f, 'd', b, dir, f.d, up ? { gain: 1, step: niceStep(f.d), min: 0.01, max: 1e5, label: 'app.handle.surface_offset_label' } : { gain: 1, step: niceStep(f.d), min: -1e5, max: -0.01, label: 'app.handle.surface_offset_label' });
}

/** The size arrows of one built feature (0.15 MW.692); the pattern's spacing / angle arrow is patternHandle's. */
export function sizeHandles(f, { faces, holeAxes, frame, pattern, sheets, corners } = {}) {
  if (!f) return [];
  if (f.type === 'chamfer' && f.mode === 'corner') return cornerHandles(f, corners);
  if (f.type === 'offsetsurf') { const h = offsetSurfaceHandle(f, sheets); return h ? [h] : []; }
  const one = f.type === 'fillet' ? filletHandle(f, faces) : f.type === 'chamfer' ? chamferHandle(f, faces) : f.type === 'shell' ? shellHandle(f, faces)
    : f.type === 'lpattern' || f.type === 'cpattern' ? countHandle(f, faces, pattern) : null;
  return f.type === 'hole' ? holeHandles(f, holeAxes, frame) : one ? [one] : [];
}

/** The value after dragging a size arrow from axis parameter t0 to t. */
export function dragSize(h, v0, t0, t) {
  const v = roundTo(v0 + h.gain * (t - t0), h.step);
  return Math.min(h.max, Math.max(h.min, v));
}

export function revolveHandle(f, axis, frame, sk) {
  if (!f || f.type !== 'revolve' || f.end || !axis || !frame || !(f.angle > 0)) return null;   // MW.652: with an End the angle is not typed, so there is nothing to drag
  const m = profileMiddle(sk);
  if (!m) return null;
  return { kind: 'revolve', id: f.id, key: 'angle', axis: { o: axis.o, d: norm(f.reverse ? mul(axis.d, -1) : axis.d) }, start: world(frame, m[0], m[1]), value: f.angle };   // MW.652: Reverse turns the handle the same way
}

/** p turned by `deg` degrees about the line {o, d} (right hand, d unit). */
export function turn(p, { o, d }, deg) {
  const a = deg * Math.PI / 180, v = sub(p, o), c = Math.cos(a), s = Math.sin(a);
  return add(o, add(add(mul(v, c), mul(cross(d, v), s)), mul(d, dot(d, v) * (1 - c))));
}

export function handleTip(h, value = h.value) {
  if (h.kind === 'offset' || h.kind === 'way') return add(h.base, mul(h.dir, value));   // way (0.15 MW.735): an arrow that only shows a direction
  if (h.kind === 'extrude') return add(h.base, mul(h.dir, value / h.scale));
  if (h.kind === 'draft' || h.kind === 'size' || h.kind === 'script') return h.base;   // script: MW.764
  return turn(h.start, h.axis, value);
}

export function axisParam(o, d, ro, rd) {
  const w0 = sub(o, ro), a = dot(d, d), b = dot(d, rd), c = dot(rd, rd), dd = dot(d, w0), e = dot(rd, w0);
  const den = a * c - b * b;
  if (Math.abs(den) < 1e-9 * a * c) return null;   // the ray runs along the axis: no way to read a drag
  return (b * e - c * dd) / den;
}

export function niceStep(v) {
  const m = Math.pow(10, Math.floor(Math.log10(Math.max(Math.abs(v), 1e-3))));
  return Math.max(0.01, m / 10);
}

const roundTo = (v, step) => Number((Math.round(v / step) * step).toFixed(6));

export function dragExtrude(h, v0, t0, t) {
  const step = h.step || niceStep(v0);   // 0.14 MW.540: a spacing arrow snaps to whole millimetres
  return Math.max(step, roundTo(v0 + h.scale * (t - t0), step));
}

/** The angle after dragging a Draft's arrow from axis parameter t0 to t: `len` model units (the arrow's length) = 5°; steps of 0.5° (free: 0.01° with a
 *  modifier key); out = a smaller (leaning out) angle; limits ±89, never 0 (a draft of 0° builds nothing). */
export function dragDraft(h, v0, t0, t, len, free = false) {
  const step = free ? 0.01 : 0.5, raw = v0 - (t - t0) / Math.max(len, 1e-9) * 5;
  let v = roundTo(Math.max(-89, Math.min(89, raw)), step);
  if (v === 0) v = raw < 0 ? -step : step;
  return v;
}

export function dragRevolve(h, v0, ro, rd, prev = v0) {
  const { o, d } = h.axis;
  const c = add(o, mul(d, dot(sub(h.start, o), d)));   // the circle's centre on the axis
  const den = dot(rd, d);
  if (Math.abs(den) < 1e-9) return prev;               // looking along the plane: keep what it was
  const hit = add(ro, mul(rd, dot(sub(c, ro), d) / den));
  const u = norm(sub(h.start, c)), w = cross(d, u), q = sub(hit, c);
  let ang = Math.atan2(dot(q, w), dot(q, u)) * 180 / Math.PI;
  ang = ((ang % 360) + 360) % 360;
  // unwrap toward the previous value, so 350° → 10° reads as 370° (then clamped) rather than a jump back to 10°
  const k = Math.round((prev - ang) / 360);
  ang += 360 * k;
  return Math.min(360, Math.max(1, Math.round(ang)));
}
