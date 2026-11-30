/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: no user-facing text; refusals are codes (krn-build.js words them). */
/**
 * krn-tools.js — PartCraft's side of the exact tool solids for its feature history on the kernel contract (0.12 KRN.1, the Exact
 * Solids add-on; DOM-free). The solids themselves are written by the kernel library (kernel/shapes.js, lib/kernel: prisms — also
 * tapered —, solids of revolution — also a partial turn —, a copy moved or mirrored, several shells as one): since phase 3c no
 * topology is written here. This file keeps what is PartCraft's own: a sketch's loops (brep.js profileCurves) sorted into the
 * groups a prism is made from, and vec.js's matrices (column by column) handed on as the library takes them (row by row).
 *
 *   orientLoops(loops)                profileCurves' loops → [{ outer, holes }] (even-odd nesting: a loop inside a hole is a new outer loop)
 *   groupsOf(loops, picked)           the same for regions picked in the sketch (brep-design.js regionsAt: [{ outer, holes }] of loop numbers)
 *   prism · revolved · mergeTopo      kernel/shapes.js
 *   moveTopo(topo, M4, suffix)        a copy moved by a vec.js matrix (a rigid motion, or a reflection), names + suffix
 *   rowMajor(M4)                      a vec.js matrix as the kernel contract's transform() takes it
 * Refuse(why): a shape the library does not write (a spline side, a tapered corner between a line and an arc that are not
 * tangent): krn-build.js falls back to the mesh kernel and says so.
 */
import { prism, revolved, mergeTopo, moveTopo as moveRows, ShapeRefuse } from './kernel/shapes.js';

export { prism, revolved, mergeTopo };
export const Refuse = ShapeRefuse;
const refuse = (why, vars) => { throw new ShapeRefuse(why, vars); };

const area2 = (poly) => { let a = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
function inside(poly, p) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
/** A loop's segments the other way round. */
export function reverseSegs(segs) {
  return segs.slice().reverse().map((s) => (s.type === 'circle' ? { ...s } : { ...s, a: s.b, b: s.a }));
}
const turned = (l, ccw) => { if (l.segs.some((s) => s.type === 'spline')) refuse('spline_side'); return (area2(l.poly) > 0) === ccw ? l.segs : reverseSegs(l.segs); };

/** profileCurves' loops as oriented groups: every outer loop counter-clockwise with the holes directly inside it clockwise.
 *  Nesting is even-odd, as the mesh kernel's cross-section: a loop inside a hole is a new outer loop (its own tool). */
export function orientLoops(loops) {
  const L = loops.map((l) => {
    if (l.segs.some((s) => s.type === 'spline')) refuse('spline_side');
    return { l, area: area2(l.poly), depth: 0, parent: -1 };
  });
  L.forEach((x, i) => {
    let best = -1;
    L.forEach((m, j) => {
      if (i === j || !inside(m.l.poly, x.l.poly[0])) return;
      x.depth++;
      if (best < 0 || Math.abs(m.area) < Math.abs(L[best].area)) best = j;
    });
    x.parent = best;
  });
  const groups = [];
  L.forEach((x, i) => {
    if (x.depth % 2) return;
    groups.push({ outer: { segs: turned(x.l, true), circleCcw: true }, holes: L.filter((m) => m.parent === i && m.depth === x.depth + 1).map((m) => ({ segs: turned(m.l, false), circleCcw: false })) });
  });
  return groups;
}
/** Picked regions ([{ outer, holes }] of loop numbers) as the same groups. */
export const groupsOf = (loops, picked) => picked.map((g) => ({ outer: { segs: turned(loops[g.outer], true), circleCcw: true }, holes: g.holes.map((h) => ({ segs: turned(loops[h], false), circleCcw: false })) }));

/** vec.js writes a matrix column by column; the kernel contract takes it row by row. */
export const rowMajor = (m) => [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14], 0, 0, 0, 1];
export const moveTopo = (topo, M4, suffix = '') => moveRows(topo, rowMajor(M4), suffix);
