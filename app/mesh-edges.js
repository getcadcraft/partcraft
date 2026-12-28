/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mesh-edges.js — MW.1534: the outline of a large mesh (the edges where two triangles meet at more than an angle, and open
 * edges), found in typed arrays (DOM-free). The kernel's worker does it so the page never walks millions of triangles for it.
 *   featureSegs(positions, indices, deg = 25) → Float32Array, 6 numbers per segment
 */
import { halfEdges } from './meshimport.js';

export const OUTLINE_TRIS = 50000;   // below this the view finds its own outline, as before

export function featureSegs(P, I, deg = 25) {
  const nt = I.length / 3, N = new Float32Array(nt * 3), cos = Math.cos(deg * Math.PI / 180);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1;
    N[t * 3] = x / l; N[t * 3 + 1] = y / l; N[t * 3 + 2] = z / l;
  }
  const { first, count, other } = halfEdges(I);
  const keep = [];
  for (let h = 0; h < nt * 3; h++) {
    if (first[h] !== h) continue;
    if (count[h] === 2) { const s = ((h / 3) | 0) * 3, o = other[h] * 3; if (N[s] * N[o] + N[s + 1] * N[o + 1] + N[s + 2] * N[o + 2] > cos) continue; }
    keep.push(h);
  }
  const out = new Float32Array(keep.length * 6);
  keep.forEach((h, j) => {
    const a = I[h] * 3, b = I[h % 3 === 2 ? h - 2 : h + 1] * 3;
    for (let k = 0; k < 3; k++) { out[j * 6 + k] = P[a + k]; out[j * 6 + 3 + k] = P[b + k]; }
  });
  return out;
}
