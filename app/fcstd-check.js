/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fcstd-check.js — do two triangle meshes show the same solid, within the facets' own error? (0.12 ORS4.5; DOM-free.)
 * Used to decide whether a feature history rebuilt by the mesh kernel may stand in for the shape an .FCStd file stored.
 * Both sides are faceted meshes: this is a comparison within a stated tolerance, never a proof that two solids are equal.
 *
 *   facts(positions, indices) → { volume, area, min, max, diag, shells, euler, P, I }  (corners welded)
 *   compare(ref, got) → { same: true, off } | { same: false, why: 'empty'|'box'|'volume'|'area'|'pieces'|'holes'|'surface', off }
 *     off = the largest distance found between the two surfaces (mm); tol(ref) = the largest accepted.
 */
import { BoxTree, boxesOf } from './bvh.js';

export const VOLUME_REL = 0.006;
export const AREA_REL = 0.012;
export const tol = (ref) => Math.max(0.0016 * ref.diag, 0.005);
const MAX_SAMPLES = 2500;

/** Welds corners closer than `eps` (on a grid, looking into the neighbouring cells) and drops collapsed triangles. */
function weld(positions, indices, eps) {
  const cells = new Map(), P = [], map = new Uint32Array(positions.length / 3);
  for (let v = 0; v < map.length; v++) {
    const p = [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
    const c = p.map((x) => Math.floor(x / (eps * 4)));
    let found = -1;
    for (let dx = -1; dx <= 1 && found < 0; dx++) for (let dy = -1; dy <= 1 && found < 0; dy++) for (let dz = -1; dz <= 1 && found < 0; dz++) {
      for (const w of cells.get((c[0] + dx) + ',' + (c[1] + dy) + ',' + (c[2] + dz)) || []) {
        if (Math.abs(P[w * 3] - p[0]) <= eps && Math.abs(P[w * 3 + 1] - p[1]) <= eps && Math.abs(P[w * 3 + 2] - p[2]) <= eps) { found = w; break; }
      }
    }
    if (found < 0) { found = P.length / 3; P.push(...p); const k = c.join(','); const l = cells.get(k); if (l) l.push(found); else cells.set(k, [found]); }
    map[v] = found;
  }
  const I = [];
  for (let t = 0; t < indices.length; t += 3) {
    const a = map[indices[t]], b = map[indices[t + 1]], c = map[indices[t + 2]];
    if (a !== b && b !== c && a !== c) I.push(a, b, c);
  }
  return { P, I };
}

export function facts(positions, indices) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < indices.length; i++) for (let k = 0; k < 3; k++) { const v = positions[indices[i] * 3 + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  const diag = indices.length ? Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) : 0;
  const { P, I } = weld(positions, indices, Math.max(diag * 2e-6, 1e-6));
  let volume = 0, area = 0;
  const parent = new Int32Array(P.length / 3).map((_, i) => i);
  const root = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const edges = new Set(), used = new Set();
  const c = min.map((v, k) => (v + max[k]) / 2);
  for (let t = 0; t < I.length; t += 3) {
    const q = [0, 1, 2].map((k) => [0, 1, 2].map((d) => P[I[t + k] * 3 + d] - c[d]));
    const u = [0, 1, 2].map((d) => q[1][d] - q[0][d]), w = [0, 1, 2].map((d) => q[2][d] - q[0][d]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    area += Math.hypot(...n) / 2;
    volume += (q[0][0] * n[0] + q[0][1] * n[1] + q[0][2] * n[2]) / 6;
    for (let k = 0; k < 3; k++) {
      const a = I[t + k], b = I[t + (k + 1) % 3];
      edges.add(a < b ? a * 4294967296 + b : b * 4294967296 + a);
      used.add(a);
      const ra = root(a), rb = root(b); if (ra !== rb) parent[ra] = rb;
    }
  }
  const shells = new Set([...used].map(root)).size;
  return { volume, area, min, max, diag, shells, euler: used.size - edges.size + I.length / 3, P, I };
}

/** The squared distance from p to the triangle a b c (Ericson, Real-Time Collision Detection 5.1.5). */
function dist2(p, a, b, c) {
  const sub = (x, y) => [x[0] - y[0], x[1] - y[1], x[2] - y[2]], dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  const at = (q) => { const d = sub(p, q); return dot(d, d); };
  if (d1 <= 0 && d2 <= 0) return at(a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return at(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return at([a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v]); }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return at(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return at([a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w]); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return at([b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]); }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return at([a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]);
}

function samples(f) {
  const out = [];
  const nv = f.P.length / 3, sv = Math.max(1, Math.floor(nv / MAX_SAMPLES));
  for (let v = 0; v < nv; v += sv) out.push([f.P[v * 3], f.P[v * 3 + 1], f.P[v * 3 + 2]]);
  const nt = f.I.length / 3, st = Math.max(1, Math.floor(nt / MAX_SAMPLES));
  for (let t = 0; t < nt; t += st) out.push([0, 1, 2].map((d) => (f.P[f.I[3 * t] * 3 + d] + f.P[f.I[3 * t + 1] * 3 + d] + f.P[f.I[3 * t + 2] * 3 + d]) / 3));
  return out;
}

/** The largest distance from the samples of `a` to the surface of `b`, stopping at the first past `limit`. */
function farthest(a, b, limit) {
  const tri = (t) => [0, 1, 2].map((k) => { const v = b.I[3 * t + k]; return [b.P[v * 3], b.P[v * 3 + 1], b.P[v * 3 + 2]]; });
  const tree = new BoxTree(boxesOf(b.I.length / 3, tri));
  let worst = 0;
  for (const p of samples(a)) {
    let best = limit * limit, hit = false;
    tree.walk((lo, hi) => {
      let d = 0;
      for (let k = 0; k < 3; k++) { const e = p[k] < lo[k] ? lo[k] - p[k] : p[k] > hi[k] ? p[k] - hi[k] : 0; d += e * e; }
      return d <= best;
    }, (t) => { const d = dist2(p, ...tri(t)); if (d <= best) { best = d; hit = true; } return false; });
    if (!hit) return limit * 1.0001;
    if (best > worst) worst = best;
  }
  return Math.sqrt(worst);
}

export function compare(ref, got) {
  if (!got || !got.I.length || !ref.I.length) return { same: false, why: 'empty', off: Infinity };
  const t = tol(ref);
  let boxOff = 0;
  for (let k = 0; k < 3; k++) boxOff = Math.max(boxOff, Math.abs(ref.min[k] - got.min[k]), Math.abs(ref.max[k] - got.max[k]));
  if (boxOff > t) return { same: false, why: 'box', off: boxOff };
  if (Math.abs(ref.volume - got.volume) > VOLUME_REL * Math.abs(ref.volume) + 1e-9) return { same: false, why: 'volume', off: boxOff };
  if (Math.abs(ref.area - got.area) > AREA_REL * ref.area + 1e-9) return { same: false, why: 'area', off: boxOff };
  if (ref.shells !== got.shells) return { same: false, why: 'pieces', off: boxOff };
  if (ref.euler !== got.euler) return { same: false, why: 'holes', off: boxOff };
  const d = Math.max(farthest(ref, got, t), farthest(got, ref, t));
  return d <= t ? { same: true, off: d } : { same: false, why: 'surface', off: d };
}
