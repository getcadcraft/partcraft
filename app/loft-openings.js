/* SPDX-License-Identifier: Apache-2.0 */
/**
 * loft-openings.js — 0.16 MW.1771: loft sections with openings (DOM-free). Which loop of a section is the outer one, which loop of
 * each section belongs to which opening, and whether a saved choice still fits. Loops are polylines in sketch coordinates.
 *
 *   nestLoops(polys)             → { outer, holes: [i] } | { code: 'apart' | 'island' | 'cross' }
 *   loopCentre(poly)             → [x, y] area centroid
 *   autoPairing(secs)            → [[i0, i1, …], …]  secs: [{ centre: [x, y], holes: [[x, y]] }], the first one leads
 *   pairingFor(saved, secs)      → the saved choice where it still fits these sections, else the automatic one
 */
import { insideLoops, loopArea } from './sketch.js';

export function loopCentre(poly) {
  let a = 0, x = 0, y = 0;
  const [ox, oy] = poly[0];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const px = poly[j][0] - ox, py = poly[j][1] - oy, qx = poly[i][0] - ox, qy = poly[i][1] - oy, c = px * qy - qx * py;
    a += c; x += (px + qx) * c; y += (py + qy) * c;
  }
  return Math.abs(a) > 1e-12 ? [ox + x / (3 * a), oy + y / (3 * a)] : [ox, oy];
}

/** Does a point of `a` lie on an edge of `b`, to within `tol`? */
const touches = (a, b, tol) => a.some((p) => b.some((q, i) => {
  const r = b[(i + 1) % b.length], dx = r[0] - q[0], dy = r[1] - q[1], l = dx * dx + dy * dy;
  const u = l ? Math.min(1, Math.max(0, ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - q[0] - u * dx, p[1] - q[1] - u * dy) <= tol;
}));

/** One loop holds all the others, and none of those holds another or touches any loop. */
export function nestLoops(polys) {
  if (polys.length === 1) return { outer: 0, holes: [] };
  let outer = 0;
  polys.forEach((p, i) => { if (Math.abs(loopArea(p)) > Math.abs(loopArea(polys[outer]))) outer = i; });
  const holes = polys.map((_, i) => i).filter((i) => i !== outer);
  const within = (i, j) => polys[i].filter((q) => insideLoops([polys[j]], q)).length;   // points of i inside j
  for (const i of holes) {
    const n = within(i, outer);
    if (!n) return { code: 'apart' };
    if (n < polys[i].length) return { code: 'cross' };
  }
  for (const i of holes) for (const j of holes) {
    if (i === j) continue;
    const n = within(i, j);
    if (n === polys[i].length) return { code: 'island' };
    if (n) return { code: 'cross' };
  }
  const tol = 1e-7 * Math.max(1, Math.sqrt(Math.abs(loopArea(polys[outer]))));
  for (const i of holes) for (const j of [outer, ...holes]) if (i !== j && touches(polys[i], polys[j], tol)) return { code: 'cross' };
  return { outer, holes };
}

const rel = (s, k) => [s.holes[k][0] - s.centre[0], s.holes[k][1] - s.centre[1]];

/** Hole k of the leading section goes with the nearest unused hole of the next one, and so on along the loft. */
export function autoPairing(secs) {
  const n = secs[0].holes.length, out = Array.from({ length: n }, (_, k) => [k]);
  for (let s = 1; s < secs.length; s++) {
    const used = new Set();
    for (let k = 0; k < n; k++) {
      const from = rel(secs[s - 1], out[k][s - 1]);
      let best = -1, bd = Infinity;
      for (let j = 0; j < n; j++) {
        if (used.has(j)) continue;
        const q = rel(secs[s], j), d = Math.hypot(q[0] - from[0], q[1] - from[1]);
        if (d < bd - 1e-9) { bd = d; best = j; }
      }
      used.add(best); out[k].push(best);
    }
  }
  return out;
}

export function pairingFor(saved, secs) {
  const n = secs[0].holes.length;
  const fits = Array.isArray(saved) && saved.length === n && saved.every((o) => Array.isArray(o) && o.length === secs.length)
    && secs.every((_, s) => new Set(saved.map((o) => o[s])).size === n && saved.every((o) => Number.isInteger(o[s]) && o[s] >= 0 && o[s] < n));
  return fits ? saved.map((o) => o.slice()) : autoPairing(secs);
}
