/* SPDX-License-Identifier: Apache-2.0 */
/**
 * twist-mesh.js — a twisted extrude on the mesh kernel (0.14 MW.226; DOM-free). The outline (holes with it) is copied in steps up
 * the depth; each copy is turned about the centroid of its OUTER outline by twist · w / depth, w being the distance from the sketch
 * along the extrude (so a blind extrude runs 0 → twist and a mid-plane one −twist/2 → +twist/2, the sketch itself unturned), and
 * drawn in by w · tan(taper) as a tapered extrude is. Positive turns counter-clockwise about the way the extrude goes.
 *
 * The sides are flat triangles: four to a quad, meeting at the surface's own point half a step up, so the volume does not gain or
 * lose by which diagonal is picked. Long pieces of an outline are split first, so a side reads as a smooth surface.
 *
 *   twistSteps(twist, segs)                                     → how many steps up the depth
 *   twistSolid(M, T, groups, { twist, tn, z0, h, segs, fail })  → a Manifold in the sketch's frame (z = the sketch normal)
 *     groups: from polyGroups (the outlines' points) with tn = 0, or from taperLoops (chains) when a taper goes with it
 *   polyGroups(loops)                                           → [{ polys: [outer, …holes] }], the material on the walk's left
 */
import { levelOf, guard } from './taper-mesh.js';
import { signedArea, pointIn, OffsetRefuse } from './thin-region.js';

export const MAX_STEPS = 720;

/** max(8, ceil(|twist| / 5°)), finer when the part's own circles are finer than 5° a piece; never above 720. */
export const twistSteps = (twist, segs = 64) => Math.min(MAX_STEPS, Math.max(8, Math.ceil(Math.abs(twist) / Math.min(5, 360 / Math.max(3, segs)) - 1e-9)));

/** The profile's polygons grouped outer-with-holes by nesting (even depth = material), outer counter-clockwise, holes clockwise. */
export function polyGroups(loops) {
  const holders = loops.map((l, i) => loops.map((m, j) => j).filter((j) => j !== i && pointIn(loops[j], l[0])));
  const turn = (i, ccw) => ((signedArea(loops[i]) > 0) === ccw ? loops[i] : [...loops[i]].reverse());
  return loops.map((l, i) => i).filter((i) => holders[i].length % 2 === 0).map((i) => ({
    polys: [turn(i, true), ...loops.map((m, j) => j).filter((j) => holders[j].length === holders[i].length + 1 && holders[j].includes(i)).map((j) => turn(j, false))],
  }));
}

/** The centre of area of a closed polygon (summed about its first point, so a sketch far from the origin keeps its digits). */
export function centroid(poly) {
  const [ox, oy] = poly[0];
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const x0 = poly[i][0] - ox, y0 = poly[i][1] - oy, q = poly[(i + 1) % poly.length], x1 = q[0] - ox, y1 = q[1] - oy, c = x0 * y1 - x1 * y0;
    a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c;
  }
  return [ox + cx / (3 * a), oy + cy / (3 * a)];
}

/** How many pieces each edge of each loop is split into (taken from the sketch's own outline, the same at every level). */
function splits(loops) {
  const lens = loops.map((p) => p.map((a, i) => Math.hypot(p[(i + 1) % p.length][0] - a[0], p[(i + 1) % p.length][1] - a[1])));
  const piece = Math.max(...lens.map((l) => l.reduce((x, y) => x + y, 0))) / 96;
  return lens.map((l) => l.map((d) => Math.min(48, Math.max(1, Math.ceil(d / piece - 1e-9)))));
}
const split = (poly, n) => poly.flatMap((a, i) => {
  const b = poly[(i + 1) % poly.length];
  return Array.from({ length: n[i] }, (_, k) => (k ? [a[0] + (b[0] - a[0]) * k / n[i], a[1] + (b[1] - a[1]) * k / n[i]] : a));
});

export function twistSolid(M, T, groups, { twist, tn = 0, z0, h, segs, fail, fold = false }) {   // fold (0.14 MW.341): a taper drawn in by |z|, both halves of a mid-plane extrude lean in
  const K = twistSteps(twist, segs);
  const solids = groups.map((g) => guard(fail, () => {
    const flat = g.polys || levelOf(g, 0, segs);
    const n = splits(flat), c = centroid(flat[0]);
    // level j of 2K: the even ones carry the outline's corners, the odd ones the points the quads' middles are taken from
    const zAt = (j) => (j === 2 * K ? z0 + h : z0 + h * j / (2 * K));
    const level = (j) => {
      const z = zAt(j), d = (fold ? Math.abs(z) : z) * tn;
      const polys = g.polys || levelOf(g, d, segs);
      if (polys.some((p, i) => p.length !== flat[i].length)) throw new OffsetRefuse('fold');
      const a = (twist * Math.PI / 180) * (z / h), ca = Math.cos(a), sa = Math.sin(a);
      return polys.map((p, i) => split(p, n[i]).map(([x, y]) => [c[0] + (x - c[0]) * ca - (y - c[1]) * sa, c[1] + (x - c[0]) * sa + (y - c[1]) * ca]));
    };
    const first = level(0), sizes = first.map((p) => p.length);
    const verts = [], tris = [];
    const push = (p, z) => verts.push([p[0], p[1], z]) - 1;
    let below = verts.length, lower = first;
    for (const loop of first) for (const p of loop) push(p, zAt(0));
    for (let k = 0; k < K; k++) {
      const half = level(2 * k + 1), upper = level(2 * k + 2), above = verts.length;
      for (const loop of upper) for (const p of loop) push(p, zAt(2 * k + 2));
      let at = 0;
      half.forEach((loop, l) => {
        const m = sizes[l];
        for (let i = 0; i < m; i++) {
          const a = below + at + i, b = below + at + (i + 1) % m, d = above + at + i, e = above + at + (i + 1) % m;
          const p = loop[i], q = loop[(i + 1) % m], mid = push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], zAt(2 * k + 1));
          tris.push(a, b, mid, b, e, mid, e, d, mid, d, a, mid);   // material on the left of the walk: this winding faces out
        }
        at += m;
      });
      below = above; lower = upper;
    }
    for (const [a, b, cc] of M.triangulate(first)) tris.push(a, cc, b);
    for (const [a, b, cc] of M.triangulate(lower)) tris.push(below + a, below + b, below + cc);
    // the mesh goes in as 32-bit floats; each corner is then put back on its 64-bit place (as taper-mesh.js does)
    const f32 = Float32Array.from(verts.flat()), exact = new Map();
    verts.forEach((p, i) => exact.set(`${f32[3 * i]},${f32[3 * i + 1]},${f32[3 * i + 2]}`, p));
    const rough = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: f32, triVerts: Uint32Array.from(tris) })));
    if (rough.status() !== 'NoError' || rough.isEmpty()) throw new OffsetRefuse('fold');
    return T(rough.warp((p) => { const q = exact.get(`${p[0]},${p[1]},${p[2]}`); if (q) { p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; } }));
  }));
  return solids.reduce((a, b) => T(a.add(b)));
}
