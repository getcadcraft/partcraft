/* SPDX-License-Identifier: Apache-2.0 */
/**
 * form-pull.js — the target of the Form workspace's Pull (form.js pullTo): the closest point of a set of triangle meshes and the
 * outward normal there (DOM-free, 64-bit). One box tree (bvh.js) over all triangles is built once per Pull; each question then
 * opens only the boxes that can still hold a nearer point, the nearer child first.
 *
 *   meshTarget(meshes) → (point, hint) → { p, n, d, tri } | null when the meshes hold no triangle
 *       meshes = [{ positions, indices }] wound counter-clockwise seen from outside. Where the closest point is on an edge or a
 *       corner, n points from it towards (or, for a point inside, away from) the asked point, so a gap goes round the edge.
 */
import { BoxTree } from './bvh.js';
import { closestOnTriangle } from './analysis-point.js';

export function meshTarget(meshes) {
  const tris = [];   // 9 numbers per triangle
  for (const m of meshes) {
    if (!m) continue;
    const P = m.positions, I = m.indices;
    for (let i = 0; i < I.length; i++) { const v = I[i] * 3; tris.push(P[v], P[v + 1], P[v + 2]); }
  }
  const nt = tris.length / 9;
  if (!nt) return null;
  const C = Float64Array.from(tris);
  const boxes = new Float64Array(nt * 6);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = C[t * 9 + k], b = C[t * 9 + 3 + k], c = C[t * 9 + 6 + k];
    boxes[t * 6 + k] = Math.min(a, b, c); boxes[t * 6 + 3 + k] = Math.max(a, b, c);
  }
  const tree = new BoxTree(boxes);
  const { nb, kid, idx } = tree;
  const boxD2 = (arr, o, x, y, z) => {
    const dx = x < arr[o] ? arr[o] - x : x > arr[o + 3] ? x - arr[o + 3] : 0;
    const dy = y < arr[o + 1] ? arr[o + 1] - y : y > arr[o + 4] ? y - arr[o + 4] : 0;
    const dz = z < arr[o + 2] ? arr[o + 2] - z : z > arr[o + 5] ? z - arr[o + 5] : 0;
    return dx * dx + dy * dy + dz * dz;
  };
  const corner = (t, k) => [C[t * 9 + k * 3], C[t * 9 + k * 3 + 1], C[t * 9 + k * 3 + 2]];
  // hint: the triangle this answered for the same point a step ago; its distance bounds the search from the start
  return (point, hint = -1) => {
    const [x, y, z] = point;
    let best = Infinity, q = null, tri = -1;
    if (hint >= 0 && hint < nt) {
      q = closestOnTriangle(point, corner(hint, 0), corner(hint, 1), corner(hint, 2));
      best = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2; tri = hint;
    }
    const stack = [0], far = [boxD2(nb, 0, x, y, z)];
    while (stack.length) {
      const id = stack.pop();
      if (far.pop() >= best) continue;
      const a = kid[id * 2], c = kid[id * 2 + 1];
      if (a < 0) {
        for (let k = -1 - a, end = k + c; k < end; k++) {
          const t = idx[k];
          if (boxD2(boxes, t * 6, x, y, z) >= best) continue;
          const on = closestOnTriangle(point, corner(t, 0), corner(t, 1), corner(t, 2));
          const d2 = (on[0] - x) ** 2 + (on[1] - y) ** 2 + (on[2] - z) ** 2;
          if (d2 < best) { best = d2; q = on; tri = t; }
        }
        continue;
      }
      const da = boxD2(nb, a * 6, x, y, z), dc = boxD2(nb, c * 6, x, y, z);
      if (da < dc) { stack.push(c, a); far.push(dc, da); } else { stack.push(a, c); far.push(da, dc); }
    }
    if (tri < 0) return null;
    const A = corner(tri, 0), B = corner(tri, 1), D = corner(tri, 2);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const ln = Math.hypot(...n) || 1;
    n = n.map((w) => w / ln);
    const d = Math.sqrt(best), away = [x - q[0], y - q[1], z - q[2]];
    if (d > 1e-7 * (1 + Math.hypot(...q))) {
      const side = (away[0] * n[0] + away[1] * n[1] + away[2] * n[2]) / d;
      if (Math.abs(side) > 0.05) n = away.map((w) => (side > 0 ? w / d : -w / d));
    }
    return { p: [q[0], q[1], q[2]], n, d, tri };
  };
}
