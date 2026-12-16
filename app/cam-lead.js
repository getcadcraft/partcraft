/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-lead.js — 0.15 MW.742: the lead-in and lead-out of a Contour, one kind for each end, and the check that keeps a lead on
 * the air side. DOM-free, no words.
 *
 *   kind 'arc'      a quarter circle that ends (in) or starts (out) along the direction of travel; size = its radius
 *        'square'   a straight line square to the direction of travel; size = its length
 *        'tangent'  a straight line along the direction of travel; size = its length
 *        'none'     no lead: the tool goes down on the path itself
 *
 * Old jobs name no kind: their arcs are still made by cam-paths.js leadArcs, unchanged.
 */
import * as O from './cam-offset.js';

export const LEAD_KINDS = ['arc', 'none', 'square', 'tangent'];
export const LEAD_LENGTH = 5;   // mm, a line lead with no length typed
/** True when an operation asks for anything but the two arcs it always had. */
export const newLead = (p) => !!(p.leadIn || p.leadOut || (Array.isArray(p.startAt) && p.startAt.length));

/** One lead prim at point P where the path travels in the direction t; side +1 = left of travel, −1 = right. end 'in' | 'out'. */
function build(end, kind, P, t, side, size) {
  const n = [-t[1] * side, t[0] * side];
  if (kind === 'square') { const q = [P[0] + n[0] * size, P[1] + n[1] * size]; return end === 'in' ? O.line(q, P) : O.line(P, q); }
  if (kind === 'tangent') { const k = end === 'in' ? -size : size, q = [P[0] + t[0] * k, P[1] + t[1] * k]; return end === 'in' ? O.line(q, P) : O.line(P, q); }
  const c = [P[0] + n[0] * size, P[1] + n[1] * size], a = Math.atan2(P[1] - c[1], P[0] - c[0]), sw = (side * Math.PI) / 2;
  return end === 'in' ? O.arc(c, size, a - sw, sw, null, P) : O.arc(c, size, a, sw, P, null);
}

/**
 * The lead for one end: the first of the sizes size, size/2, size/4, size/8 on one of `sides` that `clear(prim)` passes.
 * → { prim, size, short } · null when there is none to make (kind 'none', size 0) · { prim: null, size: 0, short: true } when
 * nothing clears.
 */
export function leadPrim(end, kind, P, t, size, sides, clear) {
  if (kind === 'none' || !(size > 0.01)) return null;
  for (let k = 0, s = size; k < 4 && s > 0.01; k++, s /= 2) {
    for (const side of kind === 'tangent' ? sides.slice(0, 1) : sides) {
      const prim = build(end, kind, P, t, side, s);
      if (clear(prim)) return { prim, size: s, short: k > 0 };
    }
  }
  return { prim: null, size: 0, short: true };
}

/**
 * Does a lead clear the part? `wall(q)` = distance from q to the outline on the permitted side (negative on the other side),
 * which must stay at least `min` along the whole prim; `height(x, y)` = top of the part (−Infinity where there is none), which
 * under the tool (radius R) must not stand above `floor`. Distance changes no faster than the point moves, so halving the
 * pieces that are not surely clear checks every point to within `tol`.
 */
export function leadClear(prim, { wall, min, height, R, floor, tol = 0.002 }) {
  const L = O.lengthOf(prim);
  const at = (u) => O.pointAt(prim, u);
  const stack = [[0, 1, wall(at(0)), wall(at(1))]];
  while (stack.length) {
    const [a, b, fa, fb] = stack.pop();
    if (fa < min - tol || fb < min - tol) return false;
    const len = (b - a) * L;
    if (Math.min(fa, fb) - len / 2 >= min - tol || len <= tol) continue;
    const m = (a + b) / 2, fm = wall(at(m));
    stack.push([a, m, fa, fm], [m, b, fm, fb]);
  }
  // the part under the tool: the middle, half way out and the rim (a hair inside it), at points no more than R/2 apart
  const n = Math.max(1, Math.ceil(L / Math.max(0.1, Math.min(1, R / 2))));
  const r1 = Math.max(0, R - 0.05);
  for (let i = 0; i <= n; i++) {
    const q = at(i / n);
    if (height(q[0], q[1]) > floor) return false;
    for (let j = 0; j < 16; j++) {
      const an = (j * Math.PI) / 8, c = Math.cos(an), s = Math.sin(an);
      if (height(q[0] + r1 * c, q[1] + r1 * s) > floor || height(q[0] + (r1 / 2) * c, q[1] + (r1 / 2) * s) > floor) return false;
    }
  }
  return true;
}
/** The highest part under a tool of radius R standing at q (the same points leadClear looks at). */
export function heightUnder(height, q, R) {
  const r1 = Math.max(0, R - 0.05);
  let m = height(q[0], q[1]);
  for (let j = 0; j < 16; j++) { const an = (j * Math.PI) / 8, c = Math.cos(an), s = Math.sin(an); m = Math.max(m, height(q[0] + r1 * c, q[1] + r1 * s), height(q[0] + (r1 / 2) * c, q[1] + (r1 / 2) * s)); }
  return m;
}
