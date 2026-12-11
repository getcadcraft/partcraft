/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stability.js — does a solid stand on a flat floor, and how far can it be tilted before it falls (0.14 MW.204).
 * No DOM, Node-tested (tools/partcraft-test/test-stability.mjs). 64-bit arithmetic; mm and degrees.
 *
 *   stability({ points, com, normal, tol = 0.05 }) → result, or null when there are no points
 *     points  the model's vertices in world placement, as [[x,y,z] …] or as meshes
 *             [{ positions, indices?, matrix? }] (matrix: column-major 4×4, as three.js)
 *     com     the center of mass [x,y,z]
 *     normal  the up direction of the floor (any length)
 *     tol     a vertex this near the lowest height counts as touching
 *   result  { support: [3D points of the outline, counter-clockwise seen from above], area, height (center of mass above the
 *             floor), comOnPlane, inside, tipAngle (degrees), tipEdge: [a, b], margin (shortest distance from the point
 *             under the center of mass to the outline) }
 *           or { support, area: 0, height, comOnPlane, unstable: 'line' | 'point' } when it cannot stand.
 *
 * The solid is one rigid body on a rigid floor. In a mesh, touching vertices that are joined by triangles are one patch of
 * surface, and a patch touches only where it is lowest: so the rows of facets beside the lowest line of a rounded side do
 * not widen it into a foot, while separate feet within `tol` of each other all carry the part.
 */

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };

/** points → [{ positions, indices, matrix }] */
function meshesOf(points) {
  if (!points?.length) return [];
  if (points[0]?.positions) return points.filter((m) => m?.positions?.length);
  const flat = new Float64Array(points.length * 3);
  points.forEach((p, i) => flat.set(p, i * 3));
  return [{ positions: flat, indices: null, matrix: null }];
}

/** Calls fn(vertexNumber, x, y, z) for every vertex of one mesh, placed by its matrix. */
function eachVertex({ positions: P, matrix: M }, fn) {
  for (let i = 0, n = P.length / 3; i < n; i++) {
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    if (M) fn(i, M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]);
    else fn(i, x, y, z);
  }
}

/** The vertices that carry the part: [[x,y,z] …] and the floor's height along n. */
function contact(meshes, n, tol) {
  let low = Infinity;
  for (const m of meshes) eachVertex(m, (i, x, y, z) => { const h = x * n[0] + y * n[1] + z * n[2]; if (h < low) low = h; });
  if (!Number.isFinite(low)) return { low, pts: [] };
  const top = low + tol, pts = [], height = [], parent = [], byPlace = new Map();
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (const m of meshes) {
    const node = new Map();   // vertex number → touching point (corners at one place are one point)
    eachVertex(m, (i, x, y, z) => {
      const h = x * n[0] + y * n[1] + z * n[2];
      if (!(h <= top)) return;
      const key = Math.round(x * 1e6) + ',' + Math.round(y * 1e6) + ',' + Math.round(z * 1e6);
      let k = byPlace.get(key);
      if (k === undefined) { k = pts.length; byPlace.set(key, k); pts.push([x, y, z]); height.push(h); parent.push(k); }
      node.set(i, k);
    });
    const I = m.indices;
    if (!I) continue;
    for (let t = 0; t + 2 < I.length; t += 3) {
      const a = node.get(I[t]), b = node.get(I[t + 1]), c = node.get(I[t + 2]);
      if (a === undefined || b === undefined || c === undefined) continue;
      const r = find(a);
      parent[find(b)] = r; parent[find(c)] = r;
    }
  }
  const patchLow = new Map();
  for (let k = 0; k < pts.length; k++) { const r = find(k), h = height[k], at = patchLow.get(r); if (at === undefined || h < at) patchLow.set(r, h); }
  const flat = tol / 50;   // how level a patch's lowest part has to be (0.001 mm at the usual tolerance)
  return { low, pts: pts.filter((p, k) => height[k] <= patchLow.get(find(k)) + flat) };
}

const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function segDistance(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const s = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - s * dx, p[1] - a[1] - s * dy);
}

/** Convex outline (monotone chain), counter-clockwise; corners lying within `eps` of their neighbours' line are left out. */
export function hull2d(points, eps = 1e-6) {
  const P = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return P;
  const half = (list) => {
    const h = [];
    for (const p of list) {
      while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  const h = [...half(P), ...half(P.reverse())];
  for (let i = 0; h.length > 2 && i < h.length;) {
    const a = h[(i + h.length - 1) % h.length], b = h[(i + 1) % h.length];
    if (segDistance(h[i], a, b) <= eps) h.splice(i, 1); else i++;
  }
  return h;
}

/** The two points of a small set that are farthest apart. */
function ends(h) {
  let best = [h[0], h[0], 0];
  for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) {
    const d = Math.hypot(h[j][0] - h[i][0], h[j][1] - h[i][1]);
    if (d > best[2]) best = [h[i], h[j], d];
  }
  return best;
}
/** The narrowest width of a convex outline. */
function widthOf(h) {
  let w = Infinity;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let far = 0;
    for (const p of h) far = Math.max(far, turn(a, b, p) / l);
    w = Math.min(w, far);
  }
  return w;
}

export function stability({ points, com, normal, tol = 0.05 }) {
  const meshes = meshesOf(points);
  if (!meshes.length || !com || !normal) return null;
  const n = unit(normal);
  const { low, pts } = contact(meshes, n, tol);
  if (!pts.length) return null;
  // axes of the floor, right-handed with n
  const u = unit(cross(Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], n)), v = cross(n, u);
  const to2 = (p) => [dot(p, u), dot(p, v)];
  const to3 = (q) => [0, 1, 2].map((k) => u[k] * q[0] + v[k] * q[1] + n[k] * low);
  const c = to2(com), height = dot(com, n) - low;
  const base = { height, comOnPlane: to3(c) };
  const h = hull2d(pts.map(to2), tol / 50);
  const [a, b, length] = ends(h.length > 2000 ? h.filter((p, i) => i % Math.ceil(h.length / 2000) === 0) : h);
  if (length <= tol) return { ...base, support: [to3(a)], area: 0, unstable: 'point' };
  if (h.length < 3 || widthOf(h) <= tol) return { ...base, support: [to3(a), to3(b)], area: 0, unstable: 'line' };
  let area = 0, inside = true, margin = Infinity, edge = 0;
  for (let i = 0; i < h.length; i++) {
    const p = h[i], q = h[(i + 1) % h.length];
    area += p[0] * q[1] - q[0] * p[1];
    if (turn(p, q, c) < 0) inside = false;
    const d = segDistance(c, p, q);
    if (d < margin) { margin = d; edge = i; }
  }
  const tipAngle = inside ? Math.atan2(margin, Math.max(height, 0)) * 180 / Math.PI : 0;
  return { ...base, support: h.map(to3), area: area / 2, inside, tipAngle, tipEdge: [to3(h[edge]), to3(h[(edge + 1) % h.length])], margin };
}
