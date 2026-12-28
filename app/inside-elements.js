/* SPDX-License-Identifier: Apache-2.0 */
/** inside-elements.js — 0.16 MW.1800: what a solve knows inside the part, per element of a tet or hex mesh. DOM-free. */

/** → { centre (xyz per element: the middle of its corners), size (its longest extent along an axis, mm), vm (von Mises, MPa) } */
export function meshElements(X, conn, nodes, corners, vmElem) {
  const n = conn.length / nodes, centre = new Float32Array(3 * n), size = new Float32Array(n);
  for (let e = 0; e < n; e++) {
    let s = 0;
    for (let a = 0; a < 3; a++) {
      let sum = 0, lo = Infinity, hi = -Infinity;
      for (let k = 0; k < corners; k++) { const x = X[3 * conn[nodes * e + k] + a]; sum += x; if (x < lo) lo = x; if (x > hi) hi = x; }
      centre[3 * e + a] = sum / corners; if (hi - lo > s) s = hi - lo;
    }
    size[e] = s;
  }
  return { centre, size, vm: Float32Array.from(vmElem) };
}
