/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hex-elements.js — the 20-node serendipity hexahedron (hex20, CalculiX / Abaqus C3D20 node order) for PartCraft's curved hex mesh
 * (MW.15; DOM-free). Node order: corners 0-3 on the ζ = −1 face (−−, +−, ++, −+), corners 4-7 the same at ζ = +1; midsides 8-11 the
 * bottom edges (0-1, 1-2, 2-3, 3-0), 12-15 the top edges (4-5, 5-6, 6-7, 7-4), 16-19 the vertical edges (0-4, 1-5, 2-6, 3-7).
 *   HEX_XI    natural coordinates of the 20 nodes
 *   HEX_EDGES the corner pair of each midside node (8…19)
 *   HEX_FACES the 6 faces, corners counter-clockwise seen from outside, then their 4 midsides (Q8 order: c0 c1 c2 c3 m01 m12 m23 m30)
 *   shape20(xi, eta, zeta, N, dN)   N[20], dN[3·20] = (∂/∂ξ, ∂/∂η, ∂/∂ζ) per node
 *   GAUSS27 [{ x, y, z, w }], SH27 [{ N, dN }] at them
 *   hexJacobian(X, el, dN, out)     det J, and out[3a..3a+2] = ∂N_a/∂(x, y, z)
 */
const C = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
export const HEX_EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
export const HEX_XI = [...C, ...HEX_EDGES.map(([a, b]) => C[a].map((v, k) => (v + C[b][k]) / 2))];
export const HEX_FACES = [
  { c: [0, 3, 2, 1], m: [11, 10, 9, 8] },    // ζ−
  { c: [4, 5, 6, 7], m: [12, 13, 14, 15] },  // ζ+
  { c: [0, 1, 5, 4], m: [8, 17, 12, 16] },   // η−
  { c: [1, 2, 6, 5], m: [9, 18, 13, 17] },   // ξ+
  { c: [2, 3, 7, 6], m: [10, 19, 14, 18] },  // η+
  { c: [3, 0, 4, 7], m: [11, 16, 15, 19] },  // ξ−
];

export function shape20(x, y, z, N, dN) {
  for (let a = 0; a < 20; a++) {
    const [xi, yi, zi] = HEX_XI[a], A = 1 + x * xi, B = 1 + y * yi, Cc = 1 + z * zi;
    if (a < 8) {
      const s = x * xi + y * yi + z * zi - 2;
      N[a] = A * B * Cc * s / 8;
      dN[3 * a] = xi * B * Cc * (s + A) / 8; dN[3 * a + 1] = yi * A * Cc * (s + B) / 8; dN[3 * a + 2] = zi * A * B * (s + Cc) / 8;
    } else if (xi === 0) {
      N[a] = (1 - x * x) * B * Cc / 4;
      dN[3 * a] = -2 * x * B * Cc / 4; dN[3 * a + 1] = (1 - x * x) * yi * Cc / 4; dN[3 * a + 2] = (1 - x * x) * B * zi / 4;
    } else if (yi === 0) {
      N[a] = (1 - y * y) * A * Cc / 4;
      dN[3 * a] = (1 - y * y) * xi * Cc / 4; dN[3 * a + 1] = -2 * y * A * Cc / 4; dN[3 * a + 2] = (1 - y * y) * A * zi / 4;
    } else {
      N[a] = (1 - z * z) * A * B / 4;
      dN[3 * a] = (1 - z * z) * xi * B / 4; dN[3 * a + 1] = (1 - z * z) * A * yi / 4; dN[3 * a + 2] = -2 * z * A * B / 4;
    }
  }
}

const GP = [-Math.sqrt(0.6), 0, Math.sqrt(0.6)], GW = [5 / 9, 8 / 9, 5 / 9];
export const GAUSS27 = [];
for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) GAUSS27.push({ x: GP[i], y: GP[j], z: GP[k], w: GW[i] * GW[j] * GW[k] });
export const SH27 = GAUSS27.map((g) => { const N = new Float64Array(20), dN = new Float64Array(60); shape20(g.x, g.y, g.z, N, dN); return { N, dN }; });
/** The shape functions at the element's own 20 nodes (for nodal stresses). */
export const SHN = HEX_XI.map(([x, y, z]) => { const N = new Float64Array(20), dN = new Float64Array(60); shape20(x, y, z, N, dN); return { N, dN }; });

/** det J at a point whose shape-function derivatives are dN (3 per node), and the physical gradients in out (3 per node). Element nodes X[3·el[a]…]. */
export function hexJacobian(X, el, dN, out) {
  let j00 = 0, j01 = 0, j02 = 0, j10 = 0, j11 = 0, j12 = 0, j20 = 0, j21 = 0, j22 = 0;
  for (let a = 0; a < 20; a++) {
    const n = 3 * el[a], x = X[n], y = X[n + 1], z = X[n + 2], d0 = dN[3 * a], d1 = dN[3 * a + 1], d2 = dN[3 * a + 2];
    j00 += x * d0; j01 += x * d1; j02 += x * d2; j10 += y * d0; j11 += y * d1; j12 += y * d2; j20 += z * d0; j21 += z * d1; j22 += z * d2;
  }
  const det = j00 * (j11 * j22 - j12 * j21) - j01 * (j10 * j22 - j12 * j20) + j02 * (j10 * j21 - j11 * j20);
  if (!out) return det;
  const id = 1 / det;
  const i00 = (j11 * j22 - j12 * j21) * id, i01 = (j02 * j21 - j01 * j22) * id, i02 = (j01 * j12 - j02 * j11) * id;
  const i10 = (j12 * j20 - j10 * j22) * id, i11 = (j00 * j22 - j02 * j20) * id, i12 = (j02 * j10 - j00 * j12) * id;
  const i20 = (j10 * j21 - j11 * j20) * id, i21 = (j01 * j20 - j00 * j21) * id, i22 = (j00 * j11 - j01 * j10) * id;
  for (let a = 0; a < 20; a++) {
    const d0 = dN[3 * a], d1 = dN[3 * a + 1], d2 = dN[3 * a + 2];
    out[3 * a] = d0 * i00 + d1 * i10 + d2 * i20; out[3 * a + 1] = d0 * i01 + d1 * i11 + d2 * i21; out[3 * a + 2] = d0 * i02 + d1 * i12 + d2 * i22;
  }
  return det;
}

/** Element stiffness 60×60 (dofs node·3 + axis) for modulus E, D = fea.js elasticD(ν) (shear rows per engineering strain); returns the volume. Throws when J ≤ 0. */
export function hexStiffness(X, el, E, D, Ke = new Float64Array(3600), onBad = null) {
  Ke.fill(0);
  const g = new Float64Array(60), DB = new Float64Array(6 * 60);
  let vol = 0;
  for (let p = 0; p < 27; p++) {
    const det = hexJacobian(X, el, SH27[p].dN, g);
    if (!(det > 0)) { if (onBad) onBad(); throw new Error('inverted element');   // i18n-ignore: caught by hex-fea and re-worded
    }
    const w = GAUSS27[p].w * det * E; vol += GAUSS27[p].w * det;
    for (let a = 0; a < 20; a++) {
      const dx = g[3 * a], dy = g[3 * a + 1], dz = g[3 * a + 2];
      for (let r = 0; r < 6; r++) {
        DB[r * 60 + 3 * a] = D[r * 6] * dx + D[r * 6 + 3] * dy + D[r * 6 + 5] * dz;
        DB[r * 60 + 3 * a + 1] = D[r * 6 + 1] * dy + D[r * 6 + 3] * dx + D[r * 6 + 4] * dz;
        DB[r * 60 + 3 * a + 2] = D[r * 6 + 2] * dz + D[r * 6 + 4] * dy + D[r * 6 + 5] * dx;
      }
    }
    for (let a = 0; a < 20; a++) {
      const dx = g[3 * a], dy = g[3 * a + 1], dz = g[3 * a + 2];
      for (let j = 0; j < 60; j++) {
        const c0 = DB[j], c1 = DB[60 + j], c2 = DB[120 + j], c3 = DB[180 + j], c4 = DB[240 + j], c5 = DB[300 + j];
        Ke[(3 * a) * 60 + j] += w * (dx * c0 + dy * c3 + dz * c5);
        Ke[(3 * a + 1) * 60 + j] += w * (dy * c1 + dx * c3 + dz * c4);
        Ke[(3 * a + 2) * 60 + j] += w * (dz * c2 + dy * c4 + dx * c5);
      }
    }
  }
  return vol;
}
