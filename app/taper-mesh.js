/* SPDX-License-Identifier: Apache-2.0 */
/**
 * taper-mesh.js — a tapered extrude on the mesh kernel (0.14 MW.168; DOM-free). The exact kernels' rule: at a distance w from the
 * sketch, along the extrude, every outline is drawn w · tan(taper) into the material (holes grow, so a wall gets thinner); a
 * negative angle draws it out. The sides join the outline at the two ends point for point: flat for a straight piece, facets of a
 * cone for an arc. Where an arc meets another piece at a sharp corner the corner runs along a curve, so the side is made in slices.
 *
 *   taperLoops(sk, regions, fail)                  → groups [[outer, …holes]] (chains walked with the material on their left)
 *   taperSolid(M, T, groups, { tn, z0, h, segs, on })  → a Manifold in the sketch's frame (z = the sketch normal); tn = signed tangent
 *   on(id), optional: only these curves of the outline lean; the others stay where they are drawn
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

/**
 * A taper on only some edges: `on(id)` says whether a curve of the outline leans. Which way the group is built: null when every
 * curve leans (the plain all-edges rule), false when none does (it stays as drawn), else true (each curve its own distance).
 */
const mixOf = (group, on) => {
  if (!on) return null;
  const hit = group.flatMap((c) => c.segs.map((s) => !!on(s.id)));
  return hit.every(Boolean) ? null : hit.some(Boolean);
};

/** One group's loops drawn in by d; throws OffsetRefuse when an outline folds, vanishes or two of them meet. */
export function levelOf(group, d, segs, on = null) {
  const mix = mixOf(group, on);
  if (mix === false) d = 0;
  const loops = group.map((c) => {
    const counts = chordsOf(c, segs);
    const base = chainPoints(c, counts);
    if (d === 0) return base;
    const spline = c.segs.find((s) => s.type === 'spline');
    const off = offsetChain(c, d, { splinePoints: spline ? chordsOf({ segs: [spline] }, segs)[0] : 0, moves: mix ? on : null });
    const pts = chainPoints(off, counts);
    // with edges that stay put, a point of the far outline may lie on the drawn one: only the turned-over and crossing checks apply
    if (Math.sign(signedArea(pts)) !== Math.sign(signedArea(base)) || (!mix && !offsetHolds(c, pts, d, segs))) throw new OffsetRefuse('fold');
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
  catch (e) { if (!(e instanceof OffsetRefuse)) throw e; return e.why === 'spline_corner' ? fail(t('model.thin.spline_corner')) : e.why === 'join' ? fail(t('model.taper.edges_join')) : tooLarge(fail); }
};

export const taperPoints = (groups, w, tn, segs, fail, on = null) => guard(fail, () => groups.flatMap((g) => levelOf(g, w * tn, segs, on).flat()));

export function taperSolid(M, T, groups, { tn, z0, h, segs, fail, on = null }) {
  const solids = groups.map((g) => guard(fail, () => {
    // a corner between a moved and a still curve runs along a curve too when either of them is not a straight line
    const K = g.every(straightCorners) && !(mixOf(g, on) && g.some((c) => c.segs.some((s) => s.type !== 'line'))) ? 1 : SLICES;
    const zs = Array.from({ length: K + 1 }, (_, k) => (k === K ? z0 + h : z0 + h * k / K));
    const levels = zs.map((z) => levelOf(g, z * tn, segs, on));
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

export function taperSurfs(groups, frame, { id, tn: lean, z0, h, kind = 'side', on = null }, has) {
  const surfs = [];
  const at = (p, z) => V.add(V.toWorld(frame, p[0], p[1]), V.mul(frame.n, z));
  for (const g of groups) for (const c of g) for (const s of c.segs) {
    if (!has(s.id)) continue;
    const still = !!on && !on(s.id), tn = still ? 0 : lean;
    if (still && kind === 'side2') continue;   // a wall that stays square is one face through both halves, named once
    const nm = `${id}.${still ? 'side' : kind}:${s.id}`;   // i18n-ignore: a face name (identifier); MW.341: side2 for the second direction
    if (s.type === 'line') {
      const l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), left = [-(s.b[1] - s.a[1]) / l, (s.b[0] - s.a[0]) / l];
      const shift = (p, z) => at([p[0] + left[0] * z * tn, p[1] + left[1] * z * tn], z);
      const a = shift(s.a, z0), b = shift(s.b, z0);
      const normal = V.cross(V.sub(b, a), V.sub(shift(s.a, z0 + h), a));
      const wide = lean * (z0 + h / 2) < 0 || (on && mixOf(g, on)) ? 2 * Math.abs(lean) * (Math.abs(z0) + h) / l : 0;   // a face that widens runs past the line's ends
      const sa = at(s.a, 0), sb = at(s.b, 0), d = V.sub(sb, sa);
      surfs.push(MF.span(MF.plane(nm, normal, a), V.sub(sa, V.mul(d, wide)), V.add(sb, V.mul(d, wide))));
    } else if (s.type === 'arc' || s.type === 'circle') {
      const k = (s.ccw ? 1 : -1) * tn;   // the radius at height z is r − k·z
      if (!k) { surfs.push(MF.cylinder(nm, at(s.c, 0), frame.n, s.r)); continue; }
      surfs.push(MF.cone(nm, at(s.c, s.r / k), V.mul(frame.n, k > 0 ? -1 : 1), Math.abs(k)));
    } else surfs.push(MF.other(nm));
  }
  return surfs;
}
