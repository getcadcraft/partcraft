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

// ---------------------------------------------------------------- 0.16 MW.1191: a direction normal to a face, or through two points
import * as TR from './topo-refs.js';

/** The two kinds beside a line / axis / world reference: { kind: 'normal', face: FaceRef } and { kind: 'points', a: PointRef, b: PointRef }. */
export const isTakenKind = (dir) => !!dir && (dir.kind === 'normal' || dir.kind === 'points');

/** The names of the faces a picked reference stands on (a face, or the two faces of the edge a corner was found on). */
export function namesOfDirRef(dir) {
  const out = [];
  const edgeOf = (p) => { if (p && p.kind === 'vertex' && p.edge && Array.isArray(p.edge.faces)) out.push(...p.edge.faces); };
  if (dir.kind === 'normal' && dir.face) out.push(dir.face.name);
  if (dir.kind === 'points') { edgeOf(dir.a); edgeOf(dir.b); }
  return out.filter((n) => typeof n === 'string');
}

/** The face names a measured reference (topo-refs.js) stands on: a face's own name, an edge's two faces, a corner's faces. */
export function namesOfMeasureRef(ref) {
  if (!ref) return [];
  if (ref.kind === 'edge' && Array.isArray(ref.faces)) return [...ref.faces];
  if (ref.kind === 'vertex' && typeof ref.name === 'string') return ref.name.split('|');
  return typeof ref.name === 'string' ? [ref.name] : [];
}

/** The first of `names` that this feature or a later one makes (or that no earlier feature makes), or null. */
export function chasingNames(names, ownId, order) {
  const own = order.indexOf(ownId);
  for (const n of names) for (const id of TR.featuresOf(n)) { const i = order.indexOf(id); if (i < 0 || i >= own) return n; }
  return null;
}

/** A picked face or corner that this extrude makes, or a later step makes, would chase itself: → the first such name, or null. */
export function chasing(dir, ownId, order) { return chasingNames(namesOfDirRef(dir), ownId, order); }

/**
 * The world direction of a normal / points direction. `io` gives the build's own lookups:
 *   io.faceNormal(faceRef) → unit normal | null (gone) | 'curved'      io.pointOf(pointRef) → [x, y, z]
 * Returns { d } or { why, vars } (a language key and its words).
 */
export function takenDir(dir, ownId, order, io, words = (r) => r) {
  const c = chasing(dir, ownId, order);
  if (c) return { why: 'model.extrude_dir.chases', vars: { name: words(c) } };
  if (dir.kind === 'normal' && !dir.face) return { why: 'model.extrude_dir.face_pick' };
  if (dir.kind === 'points' && (!dir.a || !dir.b)) return { why: 'model.extrude_dir.points_pick' };
  if (dir.kind === 'normal') {
    const n = io.faceNormal(dir.face);
    if (n === 'curved') return { why: 'model.extrude_dir.face_curved', vars: { name: words(dir.face.name) } };
    if (!n) return { why: 'model.extrude_dir.face_gone', vars: { name: words(dir.face.name) } };
    return { d: V.norm(n) };
  }
  const a = io.pointOf(dir.a), b = io.pointOf(dir.b), d = V.sub(b, a), sc = Math.max(1, V.len(a), V.len(b));
  if (!(V.len(d) > 1e-9 * sc)) return { why: 'model.extrude_dir.points_same' };
  return { d };
}
