/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-bodies.js: each body of a part lying on the bed its own way (part.print.bodies[<body id>] = { down, auto }). No DOM.
 * `down` is a unit vector in part axes; `auto` says Lay all down chose it (not a person). Older builds ignore the key.
 *
 *   cleanBodyWays(raw) → the same, from a file, or null
 *   bodyWays(part) → { <body id>: down } or null when no body has a way of its own
 *   arrangeBodies(mesh, faceBody, { ways, partDown, bed, gap, extra }) → { mesh, extra, groups: [{ id, tris, motion }] } or null
 *       each body of the mesh turned by its own way (else the part's, else as drawn), set on the bed beside the others;
 *       the result is in the file writers' axes (Y up), lowest point of every body at Y 0, triangles in the order given.
 *       `extra` meshes (inlays) go with the body whose box holds them. null: no body in the mesh has a way of its own.
 */
import { downRot, orientMesh, boxOf, layPlates } from './asm-print-plate.js';

const DRAWN = [0, -1, 0];
const ID = /^f\d{1,9}(:\d{1,9})?(@f\d{1,9}#\d{1,9})*$/;

export function cleanBodyWays(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const [id, v] of Object.entries(raw).slice(0, 500)) {
    const d = v?.down;
    if (!ID.test(id) || id.length > 80 || !Array.isArray(d) || d.length !== 3 || !d.every((x) => Number.isFinite(x) && Math.abs(x) <= 1.000001) || !(Math.hypot(...d) > 0.5)) continue;
    out[id] = { down: d.map(Number), ...(v.auto === true ? { auto: true } : {}) };
  }
  return Object.keys(out).length ? out : null;
}

export const bodyWays = (part) => {
  const b = part?.print?.bodies;
  return b && Object.keys(b).length ? Object.fromEntries(Object.entries(b).map(([id, v]) => [id, v.down])) : null;
};

function boxAll(P) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
  return { lo, hi };
}

export function arrangeBodies(mesh, faceBody, { ways, partDown = null, bed = [220, 220], gap = 5, extra = [] } = {}) {
  const I = mesh?.indices, P = mesh?.positions;
  if (!ways || !I?.length || !mesh.triFace || !faceBody) return null;
  const byId = new Map();
  for (let t = 0; t < I.length / 3; t++) {
    const id = faceBody[mesh.triFace[t]] ?? '';
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(t);
  }
  if (![...byId.keys()].some((id) => ways[id])) return null;
  const groups = [...byId].map(([id, tris]) => {
    const map = new Map(), pos = [], idx = new Uint32Array(tris.length * 3);
    tris.forEach((t, k) => { for (let c = 0; c < 3; c++) { const v = I[t * 3 + c]; let n = map.get(v); if (n === undefined) { n = map.size; map.set(v, n); pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } idx[k * 3 + c] = n; } });
    const local = { positions: Float64Array.from(pos), indices: idx }, down = ways[id] || partDown || DRAWN;
    const box = boxOf(orientMesh(local, downRot(down)));
    return { id, tris, local, down, w: box.w, d: box.d, from: boxAll(local.positions) };
  });
  // side by side on the bed; what does not fit goes on further beds to the right
  const [bw, bd] = bed, lay = layPlates(groups.map((g, k) => ({ id: k, w: g.w, d: g.d, count: 1 })), { bedW: bw, bedD: bd, gap, edge: 0 });
  lay.plates.forEach((items, p) => { for (const it of items) Object.assign(groups[it.id], { x: it.x + p * (bw + gap), y: it.y, turned: it.turned }); });
  let right = lay.plates.length * (bw + gap);
  for (const k of lay.tooBig) { Object.assign(groups[k], { x: right, y: 0, turned: false }); right += groups[k].w + gap; }
  // the turn and the shift of each body, the same for whatever lies inside it
  const place = (g, points) => {
    const R = downRot(g.down, g.turned ? 1 : 0), turn = (Q) => {
      const o = new Float64Array(Q.length);
      for (let i = 0; i < Q.length; i += 3) for (let k = 0; k < 3; k++) o[i + k] = R[k * 3] * Q[i] + R[k * 3 + 1] * Q[i + 1] + R[k * 3 + 2] * Q[i + 2];
      return o;
    };
    const lo = boxAll(turn(g.local.positions)).lo, o = turn(points), out = new Float64Array(points.length);
    for (let i = 0; i < o.length; i += 3) { out[i] = o[i] - lo[0] + g.x; out[i + 1] = o[i + 2] - lo[2]; out[i + 2] = -(o[i + 1] - lo[1] + g.y); }
    g.motion = [R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, g.x - lo[0], g.y - lo[1], -lo[2], 1];   // MW.1603: the same move for the exact solid (column-major, part axes → file axes)
    return out;
  };
  let total = 0;
  for (const g of groups) { g.at = total; g.placed = place(g, g.local.positions); total += g.placed.length / 3; }
  const positions = new Float64Array(total * 3), indices = new Uint32Array(I.length);
  for (const g of groups) {
    positions.set(g.placed, g.at * 3);
    g.tris.forEach((t, k) => { for (let c = 0; c < 3; c++) indices[t * 3 + c] = g.local.indices[k * 3 + c] + g.at; });
  }
  const volume = (b) => (b.hi[0] - b.lo[0]) * (b.hi[1] - b.lo[1]) * (b.hi[2] - b.lo[2]);
  const holds = (b, q) => [0, 1, 2].every((k) => q.lo[k] >= b.lo[k] - 1e-3 && q.hi[k] <= b.hi[k] + 1e-3);
  const moved = extra.map((q) => {
    const box = boxAll(q.positions), inside = groups.filter((g) => holds(g.from, box)).sort((a, b) => volume(a.from) - volume(b.from));
    return { ...q, positions: place(inside[0] || groups[0], q.positions) };
  });
  const { normals: _n, ...rest } = mesh;
  return { mesh: { ...rest, positions, indices }, extra: moved, groups: groups.map((g) => ({ id: g.id, tris: g.tris, motion: g.motion })) };
}
