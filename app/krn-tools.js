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
import { prism, revolved, mergeTopo, moveTopo as moveRows, ShapeRefuse, boxOf } from './kernel/shapes.js';
import { useShapes } from './weld-joints.js';
useShapes(prism);

export { prism, revolved, mergeTopo, boxOf };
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
/** Is loop `q` inside loop `poly`? Loops of one profile do not cross, so any point of q answers — except a point where the two
 *  TOUCH (two circles that touch: the first point of one lies on the other, and was read as inside: one circle became the other's
 *  hole; s-3329). Three points spread round q are asked and two must agree. */
function within(poly, q) {
  const n = q.length;
  if (n < 3) return inside(poly, q[0]);
  let yes = 0;
  for (const k of [0, Math.floor(n / 3), Math.floor(2 * n / 3)]) if (inside(poly, q[k])) yes++;
  return yes >= 2;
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
      if (i === j || !within(m.l.poly, x.l.poly)) return;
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

// ------------------------------------------------------------------------------------------------ 0.13 bodies (Exact Solids)

/**
 * A copy of plain topology scaled about a point (0.13 ORS4.45, Scale body on the exact kernel). s = [sx, sy, sz], all > 0.
 * Equal factors are a similarity: every record is kept (planes, cylinders, cones, spheres, tori; lines, circles, ellipses), so the
 * copy is as exact as the original. Different factors keep only what an affine map keeps exact: planes bounded by lines (a box,
 * a prism, a wedge); a curved face or edge is refused (`scale_nonuniform`), never fitted.
 */
export function scaleTopo(topo, s, c) {
  const same = Math.abs(s[0] - s[1]) < 1e-15 && Math.abs(s[1] - s[2]) < 1e-15;
  const P = (p) => [c[0] + s[0] * (p[0] - c[0]), c[1] + s[1] * (p[1] - c[1]), c[2] + s[2] * (p[2] - c[2])];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const S = (d) => [d[0] * s[0], d[1] * s[1], d[2] * s[2]];
  if (!same && (topo.faces.some((f) => f.s.kind !== 'plane') || topo.edges.some((e) => e.c.kind !== 'line'))) refuse('scale_nonuniform');
  const k = s[0];
  const curve = (cv, t) => {
    if (cv.kind === 'line') { if (same) return { c: { kind: 'line', p: P(cv.p), d: cv.d }, t: [t[0] * k, t[1] * k] }; const d = S(cv.d), l = Math.hypot(d[0], d[1], d[2]); return { c: { kind: 'line', p: P(cv.p), d: [d[0] / l, d[1] / l, d[2] / l] }, t: [t[0] * l, t[1] * l] }; }
    if (cv.kind === 'circle' || cv.kind === 'ellipse') return { c: { ...cv, c: P(cv.c), a: cv.a * k, ...(cv.b !== undefined ? { b: cv.b * k } : {}) }, t: t.slice() };
    return refuse('scale_nonuniform', { curve: cv.kind });
  };
  const surf = (sf) => {
    if (sf.kind === 'plane') {
      if (same) return { ...sf, o: P(sf.o) };
      const n = norm([sf.n[0] / s[0], sf.n[1] / s[1], sf.n[2] / s[2]]), x = norm(S(sf.x));
      return { kind: 'plane', o: P(sf.o), x, y: cross(n, x), n };
    }
    const o = { ...sf, o: P(sf.o) };
    if (sf.r !== undefined) o.r = sf.r * k;
    if (sf.R !== undefined) o.R = sf.R * k;
    return o;
  };
  const edges = topo.edges.map((e) => { const q = curve(e.c, e.t); return { c: q.c, t: q.t, v: e.v.slice() }; });
  const vertices = topo.vertices.map(P);
  const faces = topo.faces.map((f) => ({ ...f, s: surf(f.s), loops: f.loops.map((L) => L.slice()) }));
  return { vertices, edges, faces, box: boxOf(vertices, edges, faces) };
}
/** A copy of plain topology with every face name (and aka) run through fn(name) (the pieces of a split, the tool faces of a combine). */
export const renameTopo = (topo, fn) => ({ ...topo, faces: topo.faces.map((f) => ({ ...f, name: fn(f.name), ...(f.aka && f.aka.length ? { aka: f.aka.map(fn) } : {}) })) });
/** The number of separate shells of plain topology (faces joined by shared edges). */
export function topoShells(topo) {
  const par = topo.faces.map((_, i) => i), find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; }, owner = new Map();
  topo.faces.forEach((f, i) => { for (const L of f.loops) for (const ce of L) { const e = Math.abs(ce); const o = owner.get(e); if (o === undefined) owner.set(e, i); else par[find(o)] = find(i); } });
  return new Set(topo.faces.map((_, i) => find(i))).size;
}
