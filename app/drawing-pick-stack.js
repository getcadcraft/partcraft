/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-pick-stack.js (0.16 MW.1579): where edges lie over each other in a drawing view. DOM-free.
 * The candidates themselves come from drawing-anchors.js pickAnchors; this file says which of them are covered, how deep each
 * one lies, what to call it, and which one a later click takes.
 */
import * as V from './vec.js';

/**
 * Is a model point covered in a view? → covered(p) → boolean. The viewer looks along -basis.dir; a point is covered when a facet
 * turned toward the viewer lies over it and nearer, its rim included (so the back edge of a block is behind, although its
 * front edge is drawn over the same line). The depth tolerance is the hidden-line pass's. cutAt: what a section cut away
 * covers nothing. The mesh is { positions, indices }; only asked for the few candidates under the pointer.
 */
export function occluder(mesh, basis, { cutAt = null } = {}) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  const nv = P.length / 3, Q = new Float64Array(nv * 3);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < nv; i++) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    Q[i * 3] = V.dot(p, basis.right); Q[i * 3 + 1] = V.dot(p, basis.up); Q[i * 3 + 2] = V.dot(p, basis.dir);
    lo = Math.min(lo, Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]); hi = Math.max(hi, Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]);
  }
  const size = Math.max(hi - lo, 1e-9), eps = 1e-5 * size, m = 1e-7;
  return (p) => {
    const u = V.dot(p, basis.right), v = V.dot(p, basis.up), w = V.dot(p, basis.dir);
    for (let t = 0; t < nt; t++) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const x1 = Q[a], y1 = Q[a + 1], x2 = Q[b], y2 = Q[b + 1], x3 = Q[c], y3 = Q[c + 1];
      if (u < Math.min(x1, x2, x3) - eps || u > Math.max(x1, x2, x3) + eps || v < Math.min(y1, y2, y3) - eps || v > Math.max(y1, y2, y3) + eps) continue;
      const den = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
      if (!(den > 1e-12 * size * size)) continue;   // seen edge-on or from behind
      const l1 = ((y2 - y3) * (u - x3) + (x3 - x2) * (v - y3)) / den;
      const l2 = ((y3 - y1) * (u - x3) + (x1 - x3) * (v - y3)) / den;
      const l3 = 1 - l1 - l2;
      if (l1 < -m || l2 < -m || l3 < -m) continue;
      const depth = l1 * Q[a + 2] + l2 * Q[b + 2] + l3 * Q[c + 2];
      if (depth > w + eps && (cutAt === null || depth <= cutAt + 1e-4)) return true;
    }
    return false;
  };
}

/** Depth places of a stack, front first → for each hit { place (1 = front), of (how many different depths) }, in the hits' order. */
export function depthPlaces(hits) {
  const depths = [];
  for (const w of hits.map((h) => h.depthAt).sort((a, b) => b - a)) if (!depths.length || depths[depths.length - 1] - w > 1e-5) depths.push(w);
  return hits.map((h) => {
    let place = depths.findIndex((w) => Math.abs(w - h.depthAt) <= 1e-5) + 1;
    if (!place) place = depths.filter((w) => w > h.depthAt).length + 1;
    return { place, of: depths.length };
  });
}

/** How long the edge of a hit is, in mm (a circle or arc: along it); null for a point or an axis. */
export function hitLength(h) {
  if (h.type === 'axis' || h.type === 'point') return null;
  const p = h.p3;
  if (!p) return null;
  if (h.edgeOn) return null;
  let s = 0;
  for (let i = 0; i + 1 < p.length; i++) s += V.len(V.sub(p[i + 1], p[i]));
  return s;
}

/**
 * The anchor of hit `h` of the stack `hits`, with the depth tiebreak when the stack holds other edges between the same two
 * faces: among ALL the part's edges of that pair, which one from the viewer (see resolveAnchor `zi`).
 */
export function withDepth(anchor, ix, h, dir) {
  if (!anchor.faces || anchor.faces.length !== 2) return anchor;
  const key = [...anchor.faces].sort().join('|');
  const list = (ix.byKey.get(key) || []);
  const type = h.type === 'line' ? 'line' : h.type === 'circle' ? 'circle' : null;
  const same = list.filter((e) => !type || e.type === type);
  if (same.length < 2) return anchor;
  const near = (e) => V.len(V.sub(e.at, anchor.p));
  const mine = same.reduce((a, e) => (near(e) < near(a) ? e : a), same[0]);
  const w = V.dot(mine.at, dir);
  if (same.some((e) => e !== mine && Math.abs(V.dot(e.at, dir) - w) <= 1e-6)) return anchor;
  return { ...anchor, zi: [same.filter((e) => V.dot(e.at, dir) > w).length, same.length] };
}
