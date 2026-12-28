/* SPDX-License-Identifier: Apache-2.0 */
/**
 * compare.js — two shapes as triangle meshes in millimetres, compared (0.14 MW.147; DOM-free).
 *
 *   compareMeshes(a, b, { tol, samples, view, progress }) → { a, b, diff, dist, same, perVertexA, facetTolA, facetTolB, view }
 *     a, b        { positions, indices }; a = the open part, b = the other shape, both in the same axes
 *     a / b       { triangles, closed, volume | null, area, box: { min, max }, size: [x, y, z], centre | null }
 *     diff        { volume | null (b − a), area (b − a), size: [dx, dy, dz] (b − a), centre: distance | null }
 *     dist        { maxAB, maxBA, mean, rms, over (share of both surfaces beyond tol), overA, overB,
 *                   onlyA: { max, share }   a's surface beyond tol and outside b,
 *                   onlyB: { max, share }   b's surface beyond tol and outside a,
 *                   signedA, signedB        false when the other mesh is open, so inside / outside cannot be said }
 *     same        maxAB ≤ tol and maxBA ≤ tol and, both closed, |volume difference| ≤ tol × the larger area
 *     perVertexA  signed distance of each vertex of a to b's surface (+ outside b, − inside; unsigned when b is open)
 *     view        { a, b } when view is true: each mesh cut into small triangles for colouring —
 *                 { positions: Float32Array (9 per triangle), d: Float32Array (per triangle, at its middle),
 *                   side: Int8Array (0 within tol, 1 outside the other, -1 inside it, 2 cannot say) }
 *   Distances are nearest-point distances from every vertex and from area-weighted points spread over every face.
 *
 *   alignBySizeAndCentre(a, b, { tol }) → { r: [9] row-major, t: [3], turned, shift: [3], distance } | null
 *     a rigid move of b onto a: its bounding box's centre onto a's, after one of the 24 axis-aligned turns when the box
 *     sizes match with the axes swapped. Never scales. null when the box sizes do not match in any turn.
 *   alignBestFit(a, b, { tol, progress, stop }) → { r, t, angle, axis, shift, distance, rms, kept, far, tries } | null   (0.16 MW.1493)
 *     a rigid move of b onto a from any angle: point-to-plane closest-point steps from b's samples to a's surface, the closest
 *     85 percent of the pairs kept, from several starting poses. Never mirrors (det r = +1), never scales. r, t as moveMesh takes
 *     them; angle in degrees about axis; shift = how b's box centre moved; rms of the kept pairs; far = share of all the pairs
 *     farther than 20 tolerances; tries = starting poses. progress(f, tried, of). null for an empty mesh or when stop() is true.
 *   facetTolerance(mesh) → mm            finerResolution(now, facet, tol) → segments per turn to rebuild with, or null
 *   moveMesh(mesh, move) → mesh          placeMesh(mesh, scale, up) → mesh   ('z' = the file is Z up, PartCraft is Y up)
 *   surfaceOf(mesh) → { nearest(p) → { d, point }, inside(p) → bool, closed }
 */
import { BoxTree } from './bvh.js';
import { pointTri, meshMass } from './measure.js';

export const DEFAULT_TOL = 0.05;
export const DEFAULT_SAMPLES = 40000;
export const WORKER_TRIS = 200000;
const VIEW_TRIS = 150000;

function boxOf(P) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const v = P[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  return { min, max };
}
const sizeOf = (box) => [0, 1, 2].map((k) => box.max[k] - box.min[k]);

/** Corner indices with points at the same place made one (the faces of a mesh may each carry their own points). */
function weldIndices(mesh, q) {
  const P = mesh.positions, I = mesh.indices, ids = new Map(), map = new Int32Array(P.length / 3);
  for (let i = 0; i < map.length; i++) {
    const key = Math.round(P[i * 3] / q) + ',' + Math.round(P[i * 3 + 1] / q) + ',' + Math.round(P[i * 3 + 2] / q);
    let id = ids.get(key);
    if (id === undefined) { id = ids.size; ids.set(key, id); }
    map[i] = id;
  }
  const out = new Int32Array(I.length);
  for (let k = 0; k < I.length; k++) out[k] = map[I[k]];
  return out;
}

/** Closed (every edge walked once each way) and the facet tolerance: how far flat facets stand off the curve they stand for,
 *  estimated where a flat facet bends gently (under 20°) to neighbours on two or more edges: width × bend / 8, the width of the
 *  wider triangle at the edge but at most four times the narrower's (a large flat face beside a round does not count). */
function topology(mesh, diag) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3, W = weldIndices(mesh, Math.max(diag * 1e-7, 1e-9));
  const N = new Float64Array(nt * 3), A = new Float64Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
    A[t] = l / 2;
    if (l > 0) { N[t * 3] = x / l; N[t * 3 + 1] = y / l; N[t * 3 + 2] = z / l; }
  }
  const nv = P.length / 3 + 1, edges = new Map();   // edge → { n: uses one way minus the other, uses, t, len }
  const pairs = [];
  for (let t = 0; t < nt; t++) {
    if (W[t * 3] === W[t * 3 + 1] || W[t * 3 + 1] === W[t * 3 + 2] || W[t * 3] === W[t * 3 + 2]) continue;
    for (let k = 0; k < 3; k++) {
      const u = W[t * 3 + k], v = W[t * 3 + (k + 1) % 3], key = u < v ? u * nv + v : v * nv + u, way = u < v ? 1 : -1;
      const e = edges.get(key);
      if (!e) { edges.set(key, { n: way, uses: 1, t, k }); continue; }
      e.n += way; e.uses++;
      if (e.uses === 2) pairs.push(e.t, e.k, t);
    }
  }
  let closed = nt > 0;
  for (const e of edges.values()) if (e.n !== 0) { closed = false; break; }
  const root = new Int32Array(nt).map((_, i) => i);
  const find = (i) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
  const bends = [];
  for (let p = 0; p < pairs.length; p += 3) {
    const t = pairs[p], k = pairs[p + 1], u = pairs[p + 2];
    if (!(A[t] > 0) || !(A[u] > 0)) continue;
    const cos = N[t * 3] * N[u * 3] + N[t * 3 + 1] * N[u * 3 + 1] + N[t * 3 + 2] * N[u * 3 + 2];
    const sin = Math.hypot(N[t * 3 + 1] * N[u * 3 + 2] - N[t * 3 + 2] * N[u * 3 + 1], N[t * 3 + 2] * N[u * 3] - N[t * 3] * N[u * 3 + 2], N[t * 3] * N[u * 3 + 1] - N[t * 3 + 1] * N[u * 3]);
    const bend = Math.atan2(sin, cos);
    if (bend < 1e-3) { root[find(t)] = find(u); continue; }
    if (bend > 0.35) continue;
    const a = I[t * 3 + k] * 3, b = I[t * 3 + (k + 1) % 3] * 3;
    const len = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]);
    if (len > 0) bends.push(t, u, Math.min(2 * Math.max(A[t], A[u]), 8 * Math.min(A[t], A[u])) / len * bend / 8);
  }
  const count = new Int32Array(nt);
  for (let p = 0; p < bends.length; p += 3) { count[find(bends[p])]++; count[find(bends[p + 1])]++; }
  let facetTol = 0;
  for (let p = 0; p < bends.length; p += 3) if (count[find(bends[p])] > 1 && count[find(bends[p + 1])] > 1 && bends[p + 2] > facetTol) facetTol = bends[p + 2];
  return { closed, facetTol };
}

/** How far the mesh's flat facets stand off the curves they stand for (mm; 0 for a mesh of flat faces). */
export const facetTolerance = (mesh) => topology(mesh, Math.hypot(...sizeOf(boxOf(mesh.positions)))).facetTol;

function statsOf(mesh) {
  const box = boxOf(mesh.positions), size = sizeOf(box), { closed, facetTol } = topology(mesh, Math.hypot(...size));
  const m = meshMass(mesh);
  const solid = closed && Math.abs(m.volume) > 0;
  return { stats: { triangles: mesh.indices.length / 3, closed, volume: solid ? Math.abs(m.volume) : null, area: m.area, box, size, centre: solid ? m.centre : null }, facetTol };
}

// ---------------------------------------------------------------- nearest point and inside / outside
const RAYS = [[0.5773, 0.5791, 0.5756], [-0.7071, 0.1234, 0.6962], [0.2672, -0.9345, -0.2351], [-0.3141, -0.5926, 0.7417], [0.8918, 0.0517, -0.4495]];

export function surfaceOf(mesh, closed = null) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  const boxes = new Float64Array(nt * 6);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = P[I[t * 3] * 3 + k], b = P[I[t * 3 + 1] * 3 + k], c = P[I[t * 3 + 2] * 3 + k];
    boxes[t * 6 + k] = Math.min(a, b, c); boxes[t * 6 + 3 + k] = Math.max(a, b, c);
  }
  const tree = new BoxTree(boxes);
  const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], tri = [A, B, C], stack = new Int32Array(256), sd = new Float64Array(256);
  const load = (t) => { for (let k = 0; k < 3; k++) { A[k] = P[I[t * 3] * 3 + k]; B[k] = P[I[t * 3 + 1] * 3 + k]; C[k] = P[I[t * 3 + 2] * 3 + k]; } };
  const best = { d2: Infinity, x: 0, y: 0, z: 0, tri: 0, hit: 0 };
  const take = (t, p) => {
    load(t);
    const q = pointTri(p, tri), dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < best.d2) { best.d2 = d2; best.x = q[0]; best.y = q[1]; best.z = q[2]; best.tri = t; best.hit = t; }
  };
  const boxD2 = (arr, o, p) => {
    let s = 0;
    for (let k = 0; k < 3; k++) { const v = p[k], d = v < arr[o + k] ? arr[o + k] - v : v > arr[o + 3 + k] ? v - arr[o + 3 + k] : 0; s += d * d; }
    return s;
  };
  /** The nearest point of the surface to p. The last answer's triangle is tried first: neighbouring points find nearly the same. */
  function distance2(p) {
    const seed = best.tri;
    best.d2 = Infinity;
    if (seed < nt) take(seed, p);
    const nb = tree.nb, kid = tree.kid, idx = tree.idx;
    let top = 0;
    stack[0] = 0; sd[0] = boxD2(nb, 0, p); top = 1;
    while (top) {
      top--;
      if (sd[top] >= best.d2) continue;
      const id = stack[top], a = kid[id * 2], c = kid[id * 2 + 1];
      if (a < 0) { const s = -1 - a; for (let k = s; k < s + c; k++) if (boxD2(boxes, idx[k] * 6, p) < best.d2) take(idx[k], p); continue; }
      const da = boxD2(nb, a * 6, p), dc = boxD2(nb, c * 6, p), near = da <= dc;
      stack[top] = near ? c : a; sd[top] = near ? dc : da; top++;
      stack[top] = near ? a : c; sd[top] = near ? da : dc; top++;
    }
    return best.d2;
  }
  /** Ray parity. A ray that grazes an edge or a corner is not trusted: the next direction is tried. */
  function inside(p) {
    let last = false;
    for (const d of RAYS) {
      let hits = 0, grazed = false;
      tree.ray(p, d, (t) => {
        load(t);
        const e1x = B[0] - A[0], e1y = B[1] - A[1], e1z = B[2] - A[2], e2x = C[0] - A[0], e2y = C[1] - A[1], e2z = C[2] - A[2];
        const hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x;
        const det = e1x * hx + e1y * hy + e1z * hz;
        if (det === 0) return false;
        const sx = p[0] - A[0], sy = p[1] - A[1], sz = p[2] - A[2], u = (sx * hx + sy * hy + sz * hz) / det;
        if (u < -1e-9 || u > 1 + 1e-9) return false;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
        if (v < -1e-9 || u + v > 1 + 1e-9) return false;
        if (!((e2x * qx + e2y * qy + e2z * qz) / det > 0)) return false;
        if (u < 1e-9 || v < 1e-9 || u + v > 1 - 1e-9) grazed = true;
        hits++;
        return false;
      });
      last = hits % 2 === 1;
      if (!grazed) break;
    }
    return last;
  }
  return {
    tree, closed,
    inside,
    d(p) { return Math.sqrt(distance2(p)); },
    nearest(p) { const d = Math.sqrt(distance2(p)); return { d, point: [best.x, best.y, best.z], tri: best.hit }; },
  };
}

// ---------------------------------------------------------------- the two ways
/** Calls fn(u, v) at the middles of the n² equal pieces of a triangle (u, v: weights of its second and third corner). */
function pieces(n, fn) {
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
    fn((i + 1 / 3) / n, (j + 1 / 3) / n);
    if (j < n - 1 - i) fn((i + 2 / 3) / n, (j + 2 / 3) / n);
  }
}

function oneWay(from, to, tol, samples, area, tick) {
  const P = from.positions, I = from.indices, nt = I.length / 3, nv = P.length / 3;
  const out = { max: 0, area: 0, sum: 0, sum2: 0, over: 0, onlyMax: 0, onlyArea: 0 };
  const per = new Float32Array(nv), used = new Uint8Array(nv);
  for (let k = 0; k < I.length; k++) used[I[k]] = 1;
  const p = [0, 0, 0];
  const at = (w) => {
    const d = to.d(p), outside = to.closed && d > tol ? !to.inside(p) : null;
    if (d > out.max) out.max = d;
    if (outside && d > out.onlyMax) out.onlyMax = d;
    if (w) { out.area += w; out.sum += w * d; out.sum2 += w * d * d; if (d > tol) { out.over += w; if (outside) out.onlyArea += w; } }
    return outside === false ? -d : d;
  };
  for (let i = 0; i < nv; i++) {
    if ((i & 4095) === 0) tick(0.4 * i / nv);
    if (!used[i]) continue;
    p[0] = P[i * 3]; p[1] = P[i * 3 + 1]; p[2] = P[i * 3 + 2];
    per[i] = at(0);
  }
  for (let t = 0; t < nt; t++) {
    if ((t & 4095) === 0) tick(0.4 + 0.6 * t / nt);
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const ar = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    if (!(ar > 0)) continue;
    const n = Math.max(1, Math.min(200, Math.round(Math.sqrt(ar / area * samples))));
    pieces(n, (u, v) => { p[0] = P[a] + u * ux + v * vx; p[1] = P[a + 1] + u * uy + v * vy; p[2] = P[a + 2] + u * uz + v * vz; at(ar / (n * n)); });
  }
  return { ...out, per };
}

/** The mesh cut into pieces no longer than about `edge`, each with its middle's distance to the other surface. */
function viewOf(mesh, to, tol, diag) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  const longest = new Float64Array(nt);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = I[t * 3 + k] * 3, b = I[t * 3 + (k + 1) % 3] * 3;
    longest[t] = Math.max(longest[t], Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]));
  }
  const budget = Math.max(VIEW_TRIS, nt * 1.5);
  let edge = Math.max(diag / 120, 1e-9), total;
  const cuts = (t) => Math.max(1, Math.min(96, Math.ceil(longest[t] / edge)));
  for (;;) { total = 0; for (let t = 0; t < nt; t++) total += cuts(t) ** 2; if (total <= budget) break; edge *= 1.3; }
  const positions = new Float32Array(total * 9), d = new Float32Array(total), side = new Int8Array(total);
  let o = 0;
  const q = [0, 0, 0];
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, n = cuts(t);
    const corner = (i, j, s) => { const u = i / n, v = j / n; for (let k = 0; k < 3; k++) positions[o * 9 + s * 3 + k] = P[a + k] + u * (P[b + k] - P[a + k]) + v * (P[c + k] - P[a + k]); };
    const done = () => {
      for (let k = 0; k < 3; k++) q[k] = (positions[o * 9 + k] + positions[o * 9 + 3 + k] + positions[o * 9 + 6 + k]) / 3;
      const dist = to.d(q);
      d[o] = dist;
      side[o] = dist <= tol ? 0 : !to.closed ? 2 : to.inside(q) ? -1 : 1;
      o++;
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      corner(i, j, 0); corner(i + 1, j, 1); corner(i, j + 1, 2); done();
      if (j < n - 1 - i) { corner(i + 1, j, 0); corner(i + 1, j + 1, 1); corner(i, j + 1, 2); done(); }
    }
  }
  return { positions, d, side };
}

export function compareMeshes(a, b, { tol = DEFAULT_TOL, samples = DEFAULT_SAMPLES, view = false, progress = () => {} } = {}) {
  if (!a?.indices?.length || !b?.indices?.length) throw new Error('compare: empty mesh');   // i18n-ignore: programmer guard, the compare dialog checks for meshes first
  const A = statsOf(a), B = statsOf(b);
  progress(0.1);
  const sa = surfaceOf(a, A.stats.closed), sb = surfaceOf(b, B.stats.closed);
  const ab = oneWay(a, sb, tol, samples, A.stats.area, (f) => progress(0.15 + 0.35 * f));
  const ba = oneWay(b, sa, tol, samples, B.stats.area, (f) => progress(0.5 + 0.35 * f));
  const sa_ = A.stats, sb_ = B.stats;
  const volume = sa_.volume !== null && sb_.volume !== null ? sb_.volume - sa_.volume : null;
  const diff = {
    volume, area: sb_.area - sa_.area, size: [0, 1, 2].map((k) => sb_.size[k] - sa_.size[k]),
    centre: sa_.centre && sb_.centre ? Math.hypot(...[0, 1, 2].map((k) => sb_.centre[k] - sa_.centre[k])) : null,
  };
  const total = ab.area + ba.area;
  const dist = {
    maxAB: ab.max, maxBA: ba.max, mean: (ab.sum + ba.sum) / total, rms: Math.sqrt((ab.sum2 + ba.sum2) / total),
    over: (ab.over + ba.over) / total, overA: ab.over / ab.area, overB: ba.over / ba.area,
    onlyA: { max: ab.onlyMax, share: ab.onlyArea / ab.area }, onlyB: { max: ba.onlyMax, share: ba.onlyArea / ba.area },
    signedA: sb_.closed, signedB: sa_.closed,
  };
  const same = ab.max <= tol && ba.max <= tol && (volume === null || Math.abs(volume) <= tol * Math.max(sa_.area, sb_.area));
  progress(0.86);
  const diag = Math.max(Math.hypot(...sa_.size), Math.hypot(...sb_.size));
  const views = view ? { a: viewOf(a, sb, tol, diag), b: viewOf(b, sa, tol, diag) } : null;
  progress(1);
  return { a: sa_, b: sb_, diff, dist, same, tol, perVertexA: ab.per, facetTolA: A.facetTol, facetTolB: B.facetTol, view: views };
}

// ---------------------------------------------------------------- units, axes and alignment
/** A part is rebuilt finer for a comparison when its facets are coarse beside the tolerance: segments per turn (at most 512,
 *  the most a part file takes) that bring the facets to about a fifth of it (the gap of a facet falls with the square). */
export function finerResolution(now, facet, tol) {
  if (!(facet > tol / 3)) return null;
  const n = Math.min(512, Math.ceil(now * Math.sqrt(facet / (tol / 5))));
  return n > now ? n : null;
}

/** A file's mesh in PartCraft's millimetres and axes (as an imported body is placed: kernel.js meshImport). */
export function placeMesh(mesh, scale = 1, up = 'z') {
  const P = mesh.positions, out = new Float64Array(P.length);
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i] * scale, y = P[i + 1] * scale, z = P[i + 2] * scale;
    out[i] = x; out[i + 1] = up === 'z' ? z : y; out[i + 2] = up === 'z' ? -y : z;
  }
  return { positions: out, indices: mesh.indices };
}

const turn = (r, p) => [r[0] * p[0] + r[1] * p[1] + r[2] * p[2], r[3] * p[0] + r[4] * p[1] + r[5] * p[2], r[6] * p[0] + r[7] * p[1] + r[8] * p[2]];

export function moveMesh(mesh, { r, t }) {
  const P = mesh.positions, out = new Float64Array(P.length);
  for (let i = 0; i < P.length; i += 3) { const q = turn(r, [P[i], P[i + 1], P[i + 2]]); out[i] = q[0] + t[0]; out[i + 1] = q[1] + t[1]; out[i + 2] = q[2] + t[2]; }
  return { positions: out, indices: mesh.indices };
}

/** The 24 turns that keep the axes on the axes (identity first). */
export const TURNS = (() => {
  const out = [];
  for (const perm of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const parity = (perm[0] > perm[1]) + (perm[0] > perm[2]) + (perm[1] > perm[2]);
    for (let s = 0; s < 8; s++) {
      const sign = [s & 1 ? -1 : 1, s & 2 ? -1 : 1, s & 4 ? -1 : 1];
      if (sign[0] * sign[1] * sign[2] !== (parity % 2 ? -1 : 1)) continue;
      const r = new Array(9).fill(0);
      for (let row = 0; row < 3; row++) r[row * 3 + perm[row]] = sign[row];
      out.push(r);
    }
  }
  return out;
})();

export function alignBySizeAndCentre(a, b, { tol = DEFAULT_TOL } = {}) {
  const ba = boxOf(a.positions), bb = boxOf(b.positions), sa = sizeOf(ba), sb = sizeOf(bb);
  const eps = Math.max(2 * tol, 5e-4 * Math.hypot(...sa));
  const ca = [0, 1, 2].map((k) => (ba.min[k] + ba.max[k]) / 2), cb = [0, 1, 2].map((k) => (bb.min[k] + bb.max[k]) / 2);
  const fits = TURNS.filter((r) => [0, 1, 2].every((k) => Math.abs(sa[k] - (Math.abs(r[k * 3]) * sb[0] + Math.abs(r[k * 3 + 1]) * sb[1] + Math.abs(r[k * 3 + 2]) * sb[2])) <= eps));
  if (!fits.length) return null;
  const surfA = surfaceOf(a), surfB = surfaceOf(b);
  const some = (m) => { const n = m.positions.length / 3, step = Math.max(1, Math.floor(n / 300)), out = []; for (let i = 0; i < n; i += step) out.push([m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]]); return out; };
  const pa = some(a), pb = some(b);
  let best = null;
  for (const r of fits) {
    const c = turn(r, cb), t = [ca[0] - c[0], ca[1] - c[1], ca[2] - c[2]];
    const inv = [r[0], r[3], r[6], r[1], r[4], r[7], r[2], r[5], r[8]];
    let e = 0;
    for (const p of pa) e += surfB.d(turn(inv, [p[0] - t[0], p[1] - t[1], p[2] - t[2]])) / pa.length;
    for (const p of pb) { const q = turn(r, p); e += surfA.d([q[0] + t[0], q[1] + t[1], q[2] + t[2]]) / pb.length; }
    // a turn has to be clearly better than the ones before it (identity is first): equal shapes are not turned for nothing
    if (!best || e < best.e - tol * 0.05) best = { r, t, e };
  }
  const shift = [ca[0] - cb[0], ca[1] - cb[1], ca[2] - cb[2]];
  const turned = best.r !== TURNS[0];
  return { r: best.r, t: best.t, turned, shift, distance: Math.hypot(...shift) };
}

// ---------------------------------------------------------------- 0.16 MW.1493: best fit at any angle
export const FIT_KEEP = 0.85;       // share of the closest pairs a step and the fit's rms keep
export const FIT_POOR = 10;         // the fit is poor when its rms is beyond this many tolerances
export const FIT_FAR = 0.005;       // … or more than this share of all pairs lies beyond 20 tolerances
export const poorFit = (fit, tol) => fit.rms > FIT_POOR * tol || fit.far > FIT_FAR;
const FIT_SAMPLES = 20000;
const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];

const mul = (a, b) => { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return o; };
const transpose = (r) => [r[0], r[3], r[6], r[1], r[4], r[7], r[2], r[5], r[8]];
export const det3 = (r) => r[0] * (r[4] * r[8] - r[5] * r[7]) - r[1] * (r[3] * r[8] - r[5] * r[6]) + r[2] * (r[3] * r[7] - r[4] * r[6]);

/** n points spread over the faces by area, the same points every time: { p: Float64Array(3n), n }. */
function samplesOf(mesh, count) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3, sum = new Float64Array(nt);
  let total = 0;
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const ar = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    if (ar > 0) total += ar;
    sum[t] = total;
  }
  if (!(total > 0)) return { p: new Float64Array(0), n: 0 };
  const p = new Float64Array(count * 3);
  for (let i = 0, t = 0; i < count; i++) {
    const at = (i + 0.5) / count * total;
    while (t < nt - 1 && sum[t] < at) t++;
    let u = (0.5 + i * 0.7548776662466927) % 1, v = (0.5 + i * 0.5698402909980532) % 1;
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    for (let k = 0; k < 3; k++) p[i * 3 + k] = P[a + k] + u * (P[b + k] - P[a + k]) + v * (P[c + k] - P[a + k]);
  }
  return { p, n: count };
}

/** Eigenvectors of a symmetric 3×3 (Jacobi), as the columns of a turn, largest spread first. */
function principal(s) {
  const n = s.n, p = s.p, c = [0, 0, 0];
  for (let i = 0; i < n * 3; i++) c[i % 3] += p[i] / n;
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) m[j][k] += (p[i * 3 + j] - c[j]) * (p[i * 3 + k] - c[k]) / n;
  for (let sweep = 0; sweep < 30; sweep++) {
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(m[i][j]) < 1e-12) continue;
      const th = (m[j][j] - m[i][i]) / (2 * m[i][j]), t = Math.sign(th || 1) / (Math.abs(th) + Math.hypot(th, 1)), cs = 1 / Math.hypot(t, 1), sn = t * cs;
      for (let k = 0; k < 3; k++) { const a = m[k][i], b = m[k][j]; m[k][i] = cs * a - sn * b; m[k][j] = sn * a + cs * b; }
      for (let k = 0; k < 3; k++) { const a = m[i][k], b = m[j][k]; m[i][k] = cs * a - sn * b; m[j][k] = sn * a + cs * b; }
      for (let k = 0; k < 3; k++) { const a = V[k][i], b = V[k][j]; V[k][i] = cs * a - sn * b; V[k][j] = sn * a + cs * b; }
    }
  }
  const order = [0, 1, 2].sort((a, b) => m[b][b] - m[a][a]);
  const R = [0, 1, 2].flatMap((row) => order.map((col) => V[row][col]));
  if (det3(R) < 0) { R[2] = -R[2]; R[5] = -R[5]; R[8] = -R[8]; }
  return { frame: R, centre: c };
}

/** Lowest and highest of the samples along the three columns of a frame. */
function extents(s, R) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < s.n; i++) for (let k = 0; k < 3; k++) {
    const v = R[k] * s.p[i * 3] + R[3 + k] * s.p[i * 3 + 1] + R[6 + k] * s.p[i * 3 + 2];
    if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v;
  }
  return { lo, hi };
}

/** Turns spread evenly over all turns (for a part of a shape, whose own axes say little). */
function spread(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = i + 0.5, u = s / n, a = 2 * Math.PI * ((s * 0.7071067811865476) % 1), b = 2 * Math.PI * ((s * 0.6529183026) % 1);
    const r1 = Math.sqrt(1 - u), r2 = Math.sqrt(u), x = r1 * Math.sin(a), y = r1 * Math.cos(a), z = r2 * Math.sin(b), w = r2 * Math.cos(b);
    out.push([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]);
  }
  return out;
}

/** Solves the 6×6 system in place (Gauss, pivoting); null when it cannot. */
function solve6(M, v) {
  for (let i = 0; i < 6; i++) {
    let p = i;
    for (let k = i + 1; k < 6; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    if (!(Math.abs(M[p][i]) > 1e-30)) return null;
    [M[i], M[p]] = [M[p], M[i]]; [v[i], v[p]] = [v[p], v[i]];
    for (let k = i + 1; k < 6; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j < 6; j++) M[k][j] -= f * M[i][j]; v[k] -= f * v[i]; }
  }
  for (let i = 5; i >= 0; i--) { for (let j = i + 1; j < 6; j++) v[i] -= M[i][j] * v[j]; v[i] /= M[i][i]; }
  return v;
}

/** The turn by |w| radians about w. */
function turnOf(w) {
  const a = Math.hypot(...w);
  if (!(a > 0)) return IDENTITY.slice();
  const [x, y, z] = w.map((q) => q / a), c = Math.cos(a), s = Math.sin(a), k = 1 - c;
  return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
}

export function alignBestFit(a, b, { tol = DEFAULT_TOL, progress = () => {}, stop = () => false } = {}) {
  if (!a?.indices?.length || !b?.indices?.length) return null;
  const surf = surfaceOf(a, false), P = a.positions, I = a.indices, nt = I.length / 3, N = new Float64Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const i = I[t * 3] * 3, j = I[t * 3 + 1] * 3, k = I[t * 3 + 2] * 3;
    const ux = P[j] - P[i], uy = P[j + 1] - P[i + 1], uz = P[j + 2] - P[i + 2], vx = P[k] - P[i], vy = P[k + 1] - P[i + 1], vz = P[k + 2] - P[i + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
    N[t * 3] = x / l; N[t * 3 + 1] = y / l; N[t * 3 + 2] = z / l;
  }
  const count = Math.min(DEFAULT_SAMPLES, FIT_SAMPLES);
  const full = samplesOf(b, count), mine = samplesOf(a, count);
  if (!full.n || !mine.n) return null;
  const small = samplesOf(b, 500), middle = samplesOf(b, 3000);
  const diag = Math.hypot(...sizeOf(boxOf(a.positions))) || 1, cap = Math.max(20 * tol, 0.02 * diag);

  /** Closest-point steps from a pose; → { r, t, rms, mean, far, score }. r, t: b's point x goes to r·x + t. */
  function refine(start, s, steps, share = FIT_KEEP, within = Infinity) {
    let r = start.r.slice(), t = start.t.slice();
    const n = s.n, q = new Float64Array(n * 3), near = new Float64Array(n * 3), nor = new Float64Array(n * 3), d = new Float64Array(n), x = [0, 0, 0];
    const keep = Math.max(6, Math.floor(n * share));
    let cut = Infinity;
    const pairs = () => {
      for (let i = 0; i < n; i++) {
        const px = s.p[i * 3], py = s.p[i * 3 + 1], pz = s.p[i * 3 + 2];
        for (let k = 0; k < 3; k++) x[k] = q[i * 3 + k] = r[k * 3] * px + r[k * 3 + 1] * py + r[k * 3 + 2] * pz + t[k];
        const hit = surf.nearest(x);
        for (let k = 0; k < 3; k++) { near[i * 3 + k] = hit.point[k]; nor[i * 3 + k] = N[hit.tri * 3 + k]; }
        d[i] = hit.d;
      }
      cut = Math.min(within, Float64Array.from(d).sort()[keep - 1]);
    };
    for (let step = 0; step < steps; step++) {
      if (stop()) return null;
      pairs();
      const c = [0, 0, 0];
      let used = 0;
      for (let i = 0; i < n; i++) if (d[i] <= cut) { used++; for (let k = 0; k < 3; k++) c[k] += q[i * 3 + k]; }
      if (used < 6) break;
      for (let k = 0; k < 3; k++) c[k] /= used;
      const M = [0, 1, 2, 3, 4, 5].map(() => [0, 0, 0, 0, 0, 0]), v = [0, 0, 0, 0, 0, 0], J = [0, 0, 0, 0, 0, 0];
      let reach = 0;
      for (let i = 0; i < n; i++) {
        if (d[i] > cut) continue;
        const ax = q[i * 3] - c[0], ay = q[i * 3 + 1] - c[1], az = q[i * 3 + 2] - c[2], nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2];
        J[0] = ay * nz - az * ny; J[1] = az * nx - ax * nz; J[2] = ax * ny - ay * nx; J[3] = nx; J[4] = ny; J[5] = nz;
        const e = (near[i * 3] - q[i * 3]) * nx + (near[i * 3 + 1] - q[i * 3 + 1]) * ny + (near[i * 3 + 2] - q[i * 3 + 2]) * nz;
        for (let j = 0; j < 6; j++) { v[j] += J[j] * e; for (let k = j; k < 6; k++) M[j][k] += J[j] * J[k]; }
        reach = Math.max(reach, ax * ax + ay * ay + az * az);
      }
      // a shape that can slide or spin on itself (a sphere, a rod) leaves a direction free: a little damping holds it still
      for (let j = 0; j < 6; j++) { for (let k = 0; k < j; k++) M[j][k] = M[k][j]; M[j][j] += 1e-6 * used * (j < 3 ? Math.max(reach, 1e-12) : 1); }
      const sol = solve6(M, v);
      if (!sol) break;
      const w = sol.slice(0, 3), R = turnOf(w), move = [sol[3], sol[4], sol[5]];
      const o = turn(R, [t[0] - c[0], t[1] - c[1], t[2] - c[2]]);
      t = [o[0] + c[0] + move[0], o[1] + c[1] + move[1], o[2] + c[2] + move[2]];
      r = mul(R, r);
      if (Math.hypot(...move) + Math.hypot(...w) * Math.sqrt(reach) < tol / 100) break;
    }
    pairs();
    cut = Float64Array.from(d).sort()[Math.max(6, Math.floor(n * FIT_KEEP)) - 1];
    let sum2 = 0, used = 0, all = 0, far = 0;
    for (let i = 0; i < n; i++) { if (d[i] <= cut) { sum2 += d[i] * d[i]; used++; } all += Math.min(d[i], cap); if (d[i] > 20 * tol) far++; }
    const rms = Math.sqrt(sum2 / used), mean = all / n;
    // the kept rms, with the whole mean beside it: a pose that is wrong only where the trimmed pairs are (a hole, a chamfer) loses
    return { r, t, rms, mean, far: far / n, kept: used / n, score: rms + mean };
  }

  // starting poses: as it lies, and b's principal axes turned onto a's in every one of the 24 ways, centroid on centroid
  const A = principal(mine), B = principal(full), ea = extents(mine, A.frame);
  const starts = [{ r: IDENTITY.slice(), t: [0, 0, 0] }];
  const pose = (r, extra = [0, 0, 0]) => { const c = turn(r, B.centre); return { r, t: [0, 1, 2].map((k) => A.centre[k] - c[k] + extra[k]) }; };
  for (const T of TURNS) {
    const r = mul(A.frame, mul(T, transpose(B.frame)));
    starts.push(pose(r));
    // a part of the shape (a scan seen from one side): also flush with the near and far end along each of a's axes
    const c = turn(r, B.centre), moved = { n: full.n, p: new Float64Array(full.n * 3) };
    for (let i = 0; i < small.n; i++) { const q = turn(r, [small.p[i * 3], small.p[i * 3 + 1], small.p[i * 3 + 2]]); for (let k = 0; k < 3; k++) moved.p[i * 3 + k] = q[k] + A.centre[k] - c[k]; }
    moved.n = small.n;
    const eb = extents(moved, A.frame), off = [0, 1, 2].map((k) => [ea.lo[k] - eb.lo[k], ea.hi[k] - eb.hi[k]]);
    const short = [0, 1, 2].filter((k) => (ea.hi[k] - ea.lo[k]) - (eb.hi[k] - eb.lo[k]) > 0.05 * diag);
    const along = (k, v) => [A.frame[k] * v, A.frame[3 + k] * v, A.frame[6 + k] * v];
    for (const k of short) for (const v of off[k]) starts.push(pose(r, along(k, v)));
    if (short.length > 1) for (let m = 0; m < 1 << short.length; m++) starts.push(pose(r, short.reduce((e, k, i) => { const x = along(k, off[k][m >> i & 1]); return e.map((y, j) => y + x[j]); }, [0, 0, 0])));
  }

  let tried = 0, total = starts.length;
  const tell = (f) => progress(Math.min(1, f), tried, total);
  const angleOf = (r) => Math.acos(Math.max(-1, Math.min(1, (r[0] + r[4] + r[8] - 1) / 2))) * 180 / Math.PI;
  // best first; among poses as good as each other (a cube has many) the one that turns least
  const rank = (list) => {
    const out = list.sort((x, y) => x.score - y.score), tie = out.filter((x) => x.score <= out[0].score + tol * 0.02).sort((x, y) => angleOf(x.r) - angleOf(y.r));
    return tie.concat(out.slice(tie.length));
  };
  /* A feature smaller than the share left out (a chamfer, a hole) cannot pull a trimmed fit into place, so with `polish` each
     pose is also run over every pair near enough, then trimmed again, and the better of the two is kept. */
  const stage = (list, s, steps, from, to, polish = false) => {
    const out = [];
    for (let i = 0; i < list.length; i++) {
      let x = refine(list[i], s, steps);
      if (x && polish) {
        const all = refine(x, s, steps, 1, 0.05 * diag), y = all && refine(all, s, steps);
        if (!y) return null;
        if (y.score < x.score) x = y;
      }
      if (!x) return null;
      out.push(x);
      if (s === small && steps < 6) tried++;
      tell(from + (to - from) * (i + 1) / list.length);
    }
    return rank(out);
  };
  let first = stage(starts, small, 4, 0, 0.45);
  if (!first) return null;
  let next = stage(first.slice(0, 32), small, 20, 0.45, 0.6, true);
  if (!next) return null;
  // nothing near yet: the principal axes of a part of a shape can point anywhere, so turns spread over all of them are tried too
  if (next[0].rms > 5 * tol) {
    const more = spread(160).map((r) => pose(r));
    total += more.length;
    const got = stage(more, small, 4, 0.6, 0.68), best = got && stage(got.slice(0, 16), small, 20, 0.68, 0.72, true);
    if (!best) return null;
    next = rank(next.concat(best));
  }
  const some = stage(next.slice(0, 8), middle, 40, 0.72, 0.85, true);
  if (!some) return null;
  const last = stage(some.slice(0, 3), full, 60, 0.85, 1, true);
  if (!last) return null;
  const best = last[0];
  if (!(det3(best.r) > 0.999 && det3(best.r) < 1.001)) throw new Error('compare: the fit is not a turn');   // i18n-ignore: programmer guard, a turn is built from turns only
  const angle = angleOf(best.r);
  let axis = [best.r[7] - best.r[5], best.r[2] - best.r[6], best.r[3] - best.r[1]], len = Math.hypot(...axis);
  if (len < 1e-6) {   // no turn, or a half turn: the axis is the column of r + 1 with the most in it
    const cols = [0, 1, 2].map((k) => [0, 1, 2].map((j) => best.r[j * 3 + k] + (j === k ? 1 : 0)));
    axis = cols.sort((x, y) => Math.hypot(...y) - Math.hypot(...x))[0]; len = Math.hypot(...axis);
  }
  const box = boxOf(b.positions), cb = [0, 1, 2].map((k) => (box.min[k] + box.max[k]) / 2), moved = turn(best.r, cb);
  const shift = [0, 1, 2].map((k) => moved[k] + best.t[k] - cb[k]);
  return { r: best.r, t: best.t, angle, axis: axis.map((v) => v / len), shift, distance: Math.hypot(...shift), rms: best.rms, kept: best.kept, far: best.far, tries: total };
}
