/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch3d-arc.js — the geometry of an arc or a circle in space (MW.1509), DOM-free. An arc runs counter-clockwise about its unit
 * normal n from a to b round the center c; a circle is a center, a radius and a normal. All lengths in mm, 64-bit.
 */
import * as CRV from './nurbs/curve.js';

const TAU = 2 * Math.PI;
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** `v` turned about the unit axis `k` by `ang` radians. */
export const turn = (v, k, ang) => add(add(mul(v, Math.cos(ang)), mul(cross(k, v), Math.sin(ang))), mul(k, dot(k, v) * (1 - Math.cos(ang))));

/** The frame of a normal: x, y square to it and to each other (the DXF arbitrary axis rule, so quarter points are steady). */
export function frameOfNormal(n) {
  const z = unit(n);
  const x = unit(Math.abs(z[0]) < 1 / 64 && Math.abs(z[1]) < 1 / 64 ? cross([0, 1, 0], z) : cross([0, 0, 1], z));
  return { x, y: cross(z, x), z };
}

/** How far an arc turns from a to b about n, radians in (0, 2π]. */
export function sweepOf(c, n, a, b) {
  const u = sub(a, c), v = sub(b, c), z = unit(n);
  let s = Math.atan2(dot(cross(u, v), z), dot(u, v));
  if (s <= 1e-12) s += TAU;
  return s;
}

/** The arc as a rational curve (nurbs/curve.js form). */
export function arcCurve(c, n, a, b) {
  const x = unit(sub(a, c)), y = unit(cross(unit(n), x));
  return CRV.arc(c, x, y, len(sub(a, c)), 0, sweepOf(c, n, a, b));
}
export function circleCurve(c, n, r) {
  const f = frameOfNormal(n);
  return CRV.arc(c, f.x, f.y, r, 0, TAU);
}

/** The circle through three points as { c, r, n } with a → b counter-clockwise about n passing `via`; null when they are in line. */
export function through3(a, b, via) {
  const u = sub(via, a), v = sub(b, a), w = cross(u, v), w2 = dot(w, w);
  if (!(w2 > 1e-18 * dot(u, u) * dot(v, v)) || !(w2 > 0)) return null;
  const c = add(a, mul(add(mul(cross(w, u), dot(v, v)), mul(cross(v, w), dot(u, u))), 1 / (2 * w2)));
  let n = unit(cross(sub(a, c), sub(via, c)));
  if (len(cross(sub(a, c), sub(via, c))) < 1e-12) n = unit(w);
  // counter-clockwise from a, the point `via` has to come before b
  if (sweepOf(c, n, a, via) > sweepOf(c, n, a, b)) n = mul(n, -1);
  return { c, r: len(sub(a, c)), n };
}

/** The quarter points of a circle, or those of an arc's circle that lie on the arc. */
export function quarters(c, n, r, a = null, b = null) {
  const f = frameOfNormal(n), out = [];
  for (let k = 0; k < 4; k++) {
    const p = add(c, add(mul(f.x, r * Math.cos(k * TAU / 4)), mul(f.y, r * Math.sin(k * TAU / 4))));
    if (!a || sweepOf(c, n, a, p) <= sweepOf(c, n, a, b) + 1e-9) out.push(p);
  }
  return out;
}
