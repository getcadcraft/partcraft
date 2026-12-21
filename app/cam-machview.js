/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-machview.js — the machine's table and travel box as a picture (DOM-free; 0.16 MW.1036).
 *   machineShapes(def, place, {stock, fixtures}) → {table: {positions, indices}, outline: [[x, y, z] …] (line pairs), over: [{what, side, by}]} or null
 * All in the WORK frame. `place` is machinePlace() of cam-machcheck.js (the machine point of the work origin, per axis): the table runs from
 * machine 0 to the travel on X and Y, so in the work frame from −place to travel − place. Its top is the lowest point of the stock and
 * the fixtures; the outline is the travel box standing on it. `stock` is {min, max}; `fixtures` is [{name, min, max}] (cam-fixtures obstacles).
 * A lathe, or no machine: null. A picture and one warning: nothing here is checked against a path.
 */
const isVec = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
export function machineShapes(def, place, { stock = null, fixtures = [] } = {}) {
  if (!def || def.kind === 'lathe' || !isVec(def.travel) || !isVec(place)) return null;
  const T = def.travel, x0 = -place[0], x1 = T[0] - place[0], y0 = -place[1], y1 = T[1] - place[1];
  const boxes = [];
  if (stock && isVec(stock.min) && isVec(stock.max)) boxes.push({ what: 'stock', min: stock.min, max: stock.max });
  for (const f of fixtures || []) if (f && isVec(f.min) && isVec(f.max)) boxes.push({ what: f.name || 'fixture', min: f.min, max: f.max });
  const top = boxes.length ? Math.min(...boxes.map((b) => b.min[2])) : 0;
  const thick = Math.max(20, 0.04 * Math.max(T[0], T[1])), z0 = top - thick;
  const positions = Float64Array.from([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, top, x1, y0, top, x1, y1, top, x0, y1, top]);
  const indices = Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
  const zt = top + T[2], c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], outline = [];
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4];
    outline.push([a[0], a[1], top], [b[0], b[1], top], [a[0], a[1], zt], [b[0], b[1], zt], [a[0], a[1], top], [a[0], a[1], zt]);
  }
  const over = [], e = 1e-6;
  for (const b of boxes) {
    for (const [side, by] of [['X-', x0 - b.min[0]], ['X+', b.max[0] - x1], ['Y-', y0 - b.min[1]], ['Y+', b.max[1] - y1]]) if (by > e) over.push({ what: b.what, side, by });
  }
  return { table: { positions, indices }, outline, over };
}
