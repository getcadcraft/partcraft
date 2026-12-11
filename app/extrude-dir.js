/* SPDX-License-Identifier: Apache-2.0 */
/**
 * extrude-dir.js — 0.14 MW.549: Extrude and Cut along a line (Direction: Along a line).
 *
 * The outline travels along a direction d that leans out of the sketch plane instead of running square to it. The solid is a
 * sheared prism: every level z above the start plane (measured along the sketch normal n) is the same outline moved sideways
 * by z · (d / (d·n) − n). The caps stay parallel to the sketch plane, so the solid is the straight prism of the same height
 * sheared; its volume is area · height, where height = depth · (d·n) when the depth is measured along d (the cosine of the
 * angle between d and n), or the depth itself when "Depth square to the sketch" is ticked.
 *
 * The direction's sign: d is turned to the side of n (the boss grows to the same side as a square extrude); Reverse flips it.
 * A direction within 1° of the sketch plane (|d·n| < sin 1°) is refused: the outline would never leave the plane.
 * Pure maths on 64-bit numbers; no tolerance but that angle is used.
 */
import * as V from './vec.js';

/** sin of the smallest angle between the direction and the sketch plane that is built (1°). */
export const MIN_LEAN = Math.sin(Math.PI / 180);

/**
 * The lean of direction `d` (any length) against the sketch normal `n` (unit):
 * { d: unit direction turned to n's side, cos: d·n (> 0), s: world vector moved per unit of height, kx/ky not needed }.
 * Returns { why } with the lang key when the direction cannot be used.
 */
export function leanOf(d, n) {
  const len = V.len(d);
  if (!(len > 1e-12)) return { why: 'model.extrude_dir.in_plane' };
  let u = V.mul(d, 1 / len);
  let c = V.dot(u, n);
  if (Math.abs(c) < MIN_LEAN) return { why: 'model.extrude_dir.in_plane' };
  if (c < 0) { u = V.mul(u, -1); c = -c; }
  return { d: u, cos: c, s: V.sub(V.mul(u, 1 / c), n) };
}

/** The 4x4 matrix (column by column, as manifold takes it) of p → p + s · (n · (p − o)): the shear about the start plane. */
export function shearMatrix(frame, s) {
  const n = frame.n, o = frame.o, k = V.dot(n, o);
  // columns of (I + s nᵀ): column j = e_j + s · n_j; translation = −s · (n·o)
  const col = (j) => { const e = [0, 0, 0]; e[j] = 1; return [e[0] + s[0] * n[j], e[1] + s[1] * n[j], e[2] + s[2] * n[j], 0]; };
  return [...col(0), ...col(1), ...col(2), -s[0] * k, -s[1] * k, -s[2] * k, 1];
}

/** The point of the solid's level z (along n above the start plane) that the sketch point `p` (on the plane) moves to. */
export const leanedPoint = (frame, s, p, z) => V.add(V.add(p, V.mul(frame.n, z)), V.mul(s, z));
