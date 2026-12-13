/* SPDX-License-Identifier: Apache-2.0 */
/**
 * taper-mesh.js — a tapered extrude on the mesh kernel (0.14 MW.168; DOM-free). The exact kernels' rule: at a distance w from the
 * sketch, along the extrude, every outline is drawn w · tan(taper) into the material (holes grow, so a wall gets thinner); a
 * negative angle draws it out. The sides join the outline at the two ends point for point: flat for a straight piece, facets of a
 * cone for an arc. Where an arc meets another piece at a sharp corner the corner runs along a curve, so the side is made in slices.
 *
 *   taperLoops(sk, regions, fail)                  → groups [[outer, …holes]] (chains walked with the material on their left)
 *   taperSolid(M, T, groups, { tn, z0, h, segs })  → a Manifold in the sketch's frame (z = the sketch normal); tn = signed tangent
 *   taperPoints(groups, w, tn, segs)               → the outlines' points drawn in at height w (used to find a slanted end)
 *   taperSurfs(groups, frame, { id, tn, z0, h }, has)  → the named side surfaces (meshfaces.js)
 */
import { chainsOf, offsetChain, offsetHolds, chainPoints, chordsOf, straightCorners, reverseChain, signedArea, pointIn, polysTouch, OffsetRefuse } from './thin-region.js';
import { regionsAt } from './brep-design.js';
import * as MF from './meshfaces.js';
import * as V from './vec.js';
import { t } from './i18n.js';

const SLICES = 24;
const tooLarge = (fail) => fail(t('model.taper.too_large'));

export function taperLoops(sk, regions, fail) {
  const chains = chainsOf(sk);
  if (chains.error) fail(chains.error);
  const L = chains.map((c) => ({ c, poly: chainPoints(c, chordsOf(c, 64)) }));
  let picked;
  if (regions?.length) picked = regionsAt(L, regions, fail);
  else {
    const holders = L.map((x, i) => L.map((m, j) => j).filter((j) => j !== i && pointIn(L[j].poly, x.poly[0])));
    picked = L.map((x, i) => i).filter((i) => holders[i].length % 2 === 0)
      .map((i) => ({ outer: i, holes: L.map((m, j) => j).filter((j) => holders[j].length === holders[i].length + 1 && holders[j].includes(i)) }));
  }
  const turn = (i, ccw) => ((signedArea(L[i].poly) > 0) === ccw ? L[i].c : reverseChain(L[i].c));
  return picked.map((g) => [turn(g.outer, true), ...g.holes.map((i) => turn(i, false))]);
}

/** One group's loops drawn in by d; throws OffsetRefuse when an outline folds, vanishes or two of them meet. */
export function levelOf(group, d, segs) {
  const loops = group.map((c) => {
    const counts = chordsOf(c, segs);
    const base = chainPoints(c, counts);
    if (d === 0) return base;
    const spline = c.segs.find((s) => s.type === 'spline');
    const off = offsetChain(c, d, { splinePoints: spline ? chordsOf({ segs: [spline] }, segs)[0] : 0 });
    const pts = chainPoints(off, counts);
    if (Math.sign(signedArea(pts)) !== Math.sign(signedArea(base)) || !offsetHolds(c, pts, d, segs)) throw new OffsetRefuse('fold');
    return pts;
  });
  if (d !== 0) {
    if (polysTouch(loops)) throw new OffsetRefuse('fold');
    for (let i = 1; i < loops.length; i++) {
      if (!pointIn(loops[0], loops[i][0])) throw new OffsetRefuse('fold');
      for (let j = 1; j < loops.length; j++) if (i !== j && pointIn(loops[j], loops[i][0])) throw new OffsetRefuse('fold');
    }
  }
  return loops;
}
export const guard = (fail, fn) => {
  try { return fn(); }
  catch (e) { if (!(e instanceof OffsetRefuse)) throw e; return e.why === 'spline_corner' ? fail(t('model.thin.spline_corner')) : tooLarge(fail); }
};

export const taperPoints = (groups, w, tn, segs, fail) => guard(fail, () => groups.flatMap((g) => levelOf(g, w * tn, segs).flat()));

export function taperSolid(M, T, groups, { tn, z0, h, segs, fail }) {
  const solids = groups.map((g) => guard(fail, () => {
    const K = g.every(straightCorners) ? 1 : SLICES;
    const zs = Array.from({ length: K + 1 }, (_, k) => (k === K ? z0 + h : z0 + h * k / K));
    const levels = zs.map((z) => levelOf(g, z * tn, segs));
    const sizes = levels[0].map((p) => p.length), n = sizes.reduce((a, b) => a + b, 0);
    if (levels.some((l) => l.some((p, i) => p.length !== sizes[i]))) throw new OffsetRefuse('fold');
    const verts = [], tris = [];
    levels.forEach((l, k) => { for (const loop of l) for (const p of loop) verts.push([p[0], p[1], zs[k]]); });
    for (let k = 0; k < K; k++) {
      let at = 0;
      for (const m of sizes) {
        for (let i = 0; i < m; i++) {
          const a = k * n + at + i, b = k * n + at + (i + 1) % m;
          tris.push(a, b, b + n, a, b + n, a + n);   // material on the left of the walk: this winding faces out
        }
        at += m;
      }
    }
    for (const [a, b, c] of M.triangulate(levels[0])) tris.push(a, c, b);
    for (const [a, b, c] of M.triangulate(levels[K])) tris.push(K * n + a, K * n + b, K * n + c);
    // the mesh goes in as 32-bit floats; each corner is then put back on its 64-bit place
    const f32 = Float32Array.from(verts.flat()), exact = new Map();
    verts.forEach((p, i) => exact.set(`${f32[3 * i]},${f32[3 * i + 1]},${f32[3 * i + 2]}`, p));
    const rough = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: f32, triVerts: Uint32Array.from(tris) })));
    if (rough.status() !== 'NoError' || rough.isEmpty()) throw new OffsetRefuse('fold');
    return T(rough.warp((p) => { const q = exact.get(`${p[0]},${p[1]},${p[2]}`); if (q) { p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; } }));
  }));
  return solids.reduce((a, b) => T(a.add(b)));
}

export function taperSurfs(groups, frame, { id, tn, z0, h, kind = 'side' }, has) {
  const surfs = [];
  const at = (p, z) => V.add(V.toWorld(frame, p[0], p[1]), V.mul(frame.n, z));
  for (const g of groups) for (const c of g) for (const s of c.segs) {
    if (!has(s.id)) continue;
    const nm = `${id}.${kind}:${s.id}`;   // i18n-ignore: a face name (identifier); MW.341: side2 for the second direction
    if (s.type === 'line') {
      const l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), left = [-(s.b[1] - s.a[1]) / l, (s.b[0] - s.a[0]) / l];
      const shift = (p, z) => at([p[0] + left[0] * z * tn, p[1] + left[1] * z * tn], z);
      const a = shift(s.a, z0), b = shift(s.b, z0);
      const normal = V.cross(V.sub(b, a), V.sub(shift(s.a, z0 + h), a));
      const wide = tn * (z0 + h / 2) < 0 ? 2 * Math.abs(tn) * (Math.abs(z0) + h) / l : 0;   // a face that widens runs past the line's ends
      const sa = at(s.a, 0), sb = at(s.b, 0), d = V.sub(sb, sa);
      surfs.push(MF.span(MF.plane(nm, normal, a), V.sub(sa, V.mul(d, wide)), V.add(sb, V.mul(d, wide))));
    } else if (s.type === 'arc' || s.type === 'circle') {
      const k = (s.ccw ? 1 : -1) * tn;   // the radius at height z is r − k·z
      surfs.push(MF.cone(nm, at(s.c, s.r / k), V.mul(frame.n, k > 0 ? -1 : 1), Math.abs(k)));
    } else surfs.push(MF.other(nm));
  }
  return surfs;
}
