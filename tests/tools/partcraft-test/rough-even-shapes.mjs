/* SPDX-License-Identifier: Apache-2.0 */
/** Small closed height-field solids for the 3D even-load roughing tests (MW.1804). */
export function solidOf(h, x1, y1, n = 100, m = n) {
  const pos = [], idx = [], id = (i, j) => j * (n + 1) + i;
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) pos.push((x1 * i) / n, (y1 * j) / m, h((x1 * i) / n, (y1 * j) / m));
  const top = pos.length / 3;
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) pos.push((x1 * i) / n, (y1 * j) / m, 0);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    idx.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1));
    const a = top + id(i, j), b = top + id(i + 1, j), c = top + id(i + 1, j + 1), d = top + id(i, j + 1);
    idx.push(a, c, b, a, d, c);
  }
  const wall = (a, b) => idx.push(a, top + a, top + b, a, top + b, b);
  for (let i = 0; i < n; i++) { wall(id(i, 0), id(i + 1, 0)); wall(id(i + 1, m), id(i, m)); }
  for (let j = 0; j < m; j++) { wall(id(n, j), id(n, j + 1)); wall(id(0, j + 1), id(0, j)); }
  let zTop = 0;
  for (let k = 2; k < pos.length; k += 3) zTop = Math.max(zTop, pos[k]);
  return { mesh: { positions: new Float32Array(pos), indices: new Uint32Array(idx), triFace: new Int32Array(idx.length / 3) }, stats: { bbox: { min: [0, 0, 0], max: [x1, y1, zTop] } }, faces: [], edges: [] };
}
/** A dome (part of a sphere, radius 16, 10 high) on a 40 × 40 × 6 block. */
export const domeBlock = () => solidOf((x, y) => { const r2 = (x - 20) ** 2 + (y - 20) ** 2; return 6 + Math.max(0, Math.sqrt(Math.max(0, 16 * 16 - r2)) - 6); }, 40, 40);
/** A 40 × 30 × 12 block with a 20 × 16 pocket 8 deep, and a slot 4 wide beside it. */
export const pocketBlock = () => solidOf((x, y) => (x > 6 && x < 26 && y > 7 && y < 23 ? 4 : x > 31 && x < 35 && y > 7 && y < 23 ? 4 : 12), 40, 30, 80, 60);
