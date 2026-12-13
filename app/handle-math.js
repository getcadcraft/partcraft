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
  if (!f || f.type !== 'shape' || !frame || !['box', 'cylinder', 'cone', 'tube', 'pyramid', 'wedge', 'ellipsoid'].includes(f.kind) || !(f.height > 0)) return null;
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
  if (!f || f.type !== 'draft' || !face || !Number.isFinite(f.angle)) return null;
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

export function revolveHandle(f, axis, frame, sk) {
  if (!f || f.type !== 'revolve' || !axis || !frame || !(f.angle > 0)) return null;
  const m = profileMiddle(sk);
  if (!m) return null;
  return { kind: 'revolve', id: f.id, key: 'angle', axis: { o: axis.o, d: norm(axis.d) }, start: world(frame, m[0], m[1]), value: f.angle };
}

/** p turned by `deg` degrees about the line {o, d} (right hand, d unit). */
export function turn(p, { o, d }, deg) {
  const a = deg * Math.PI / 180, v = sub(p, o), c = Math.cos(a), s = Math.sin(a);
  return add(o, add(add(mul(v, c), mul(cross(d, v), s)), mul(d, dot(d, v) * (1 - c))));
}

export function handleTip(h, value = h.value) {
  if (h.kind === 'extrude') return add(h.base, mul(h.dir, value / h.scale));
  if (h.kind === 'draft') return h.base;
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
