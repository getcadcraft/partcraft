/* SPDX-License-Identifier: Apache-2.0 */
// shared helpers for the cc-field tests (0.8 CE.1)
export const F = await import('../../lib/field/index.js');
let fails = 0, passes = 0;
export function check(name, ok, detail = '') { if (ok) { passes++; } else { fails++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); } }
export function near(name, got, want, relTol, absTol = 0) { const e = Math.abs(got - want); check(name, e <= Math.max(Math.abs(want) * relTol, absTol), 'got ' + got + ', want ' + want + ' (off by ' + (want ? (100 * e / Math.abs(want)).toFixed(3) + ' %' : e) + ')'); }
export function done(label) { console.log((fails ? 'FAIL ' : 'ok   ') + label + ': ' + passes + ' passed, ' + fails + ' failed'); if (fails) process.exit(1); }
/** An indexed icosphere (subdivided octahedron projected to the sphere) for the mesh → field tests. */
export function icosphere(r, level = 3, c = [0, 0, 0]) {
  let P = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], T = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]];
  for (let l = 0; l < level; l++) {
    const mid = new Map(), nT = [];
    const m = (a, b) => { const k = a < b ? a + ',' + b : b + ',' + a; if (!mid.has(k)) { const p = P[a].map((v, i) => (v + P[b][i]) / 2), n = Math.hypot(...p); mid.set(k, P.push(p.map((v) => v / n)) - 1); } return mid.get(k); };
    for (const [a, b, c2] of T) { const ab = m(a, b), bc = m(b, c2), ca = m(c2, a); nT.push([a, ab, ca], [b, bc, ab], [c2, ca, bc], [ab, bc, ca]); }
    T = nT;
  }
  return { positions: Float32Array.from(P.flatMap((p) => p.map((v, i) => v * r + c[i]))), indices: Uint32Array.from(T.flat()) };
}
export function cubeMesh(c, half) {
  const P = [], I = [];
  for (let i = 0; i < 8; i++) P.push(c[0] + (i & 1 ? half : -half), c[1] + (i & 2 ? half : -half), c[2] + (i & 4 ? half : -half));
  const f = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  for (const [a, b, c2, d] of f) I.push(a, b, c2, a, c2, d);
  return { positions: Float32Array.from(P), indices: Uint32Array.from(I) };
}
