/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: geometry only; no words a person reads. */
/**
 * select-parallel.js: which straight edges of a rebuild run the same way as one of them (0.14 MW.120; DOM-free).
 *
 * An edge record is what both kernels write into regen.edges: { a, b, type: 'line' | 'circle' | 'curve', faces: [A, B], … }.
 * a and b are its two ends in mm; type 'line' is a straight edge. A record that carries its own points (`pts`) is judged by
 * them: straight when none leaves the chord a–b by more than BOW of the chord's length.
 */

const BOW = 1e-4;     // the largest sideways bow, as a share of the chord, still called straight (records with points)
const SHORT = 1e-6;   // mm: an edge whose ends are this close has no direction

const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];

/** The direction (a → b, not normalised) of a straight edge, or null when it is curved or has no length. */
export function straightDir(e) {
  if (!e || !e.a || !e.b || e.type === 'circle') return null;
  const d = sub(e.b, e.a), len = Math.hypot(...d);
  if (!(len > SHORT)) return null;
  if (Array.isArray(e.pts)) return e.pts.every((p) => Math.hypot(...cross(sub(p, e.a), d)) / len <= BOW * len) ? d : null;
  return e.type === 'line' ? d : null;
}

/**
 * The indices of every OTHER straight edge whose direction is within tolDeg of edge `index`, either way round.
 * `only` (a Set of indices) limits the search, e.g. to one body. A curved (or zero-length, or missing) seed → { error: 'curved' }.
 */
export function parallelEdges(edges, index, { tolDeg = 0.5, only = null } = {}) {
  const seed = straightDir(edges[index]);
  if (!seed) return { error: 'curved' };
  const tol = tolDeg * Math.PI / 180, out = [];
  edges.forEach((e, i) => {
    if (i === index || (only && !only.has(i))) return;
    const d = straightDir(e);
    // atan2 keeps its accuracy at small angles, where acos of the dot product does not
    if (d && Math.atan2(Math.hypot(...cross(seed, d)), Math.abs(dot(seed, d))) <= tol) out.push(i);
  });
  return out;
}

/** The separate solids of a mesh (pieces that share no corner) → pieceAt(point): the piece with a corner there, or -1. */
function meshPieces(mesh) {
  const P = mesh.positions, I = mesh.indices;
  let big = 0, size = 0;
  for (let k = 0; k < 3; k++) {
    let lo = Infinity, hi = -Infinity;
    for (let i = k; i < P.length; i += 3) { if (P[i] < lo) lo = P[i]; if (P[i] > hi) hi = P[i]; }
    size = Math.max(size, hi - lo); big = Math.max(big, Math.abs(lo), Math.abs(hi));
  }
  const q = Math.max(1e-9, size * 1e-6, big * 5e-7);   // (positions may be 32-bit: far from the origin their step grows)
  const ids = new Map(), parent = [];
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const cell = (x, y, z) => x + ',' + y + ',' + z;
  const at = (v) => {
    const k = cell(Math.round(P[v * 3] / q), Math.round(P[v * 3 + 1] / q), Math.round(P[v * 3 + 2] / q));
    let i = ids.get(k);
    if (i === undefined) { i = parent.length; parent.push(i); ids.set(k, i); }
    return i;
  };
  for (let t = 0; t < I.length; t += 3) { const a = at(I[t]), b = at(I[t + 1]), c = at(I[t + 2]); parent[find(b)] = find(a); parent[find(c)] = find(a); }
  return (p) => {
    const c = p.map((v) => Math.round(v / q));
    for (const dx of [0, -1, 1]) for (const dy of [0, -1, 1]) for (const dz of [0, -1, 1]) {
      const i = ids.get(cell(c[0] + dx, c[1] + dy, c[2] + dz));
      if (i !== undefined) return find(i);
    }
    return -1;
  };
}

/**
 * The indices of the edges on the same body as edge `index` (a Set), or null when the rebuild cannot say (then nothing is limited).
 * With the exact kernel's body table (regen.faceBody) a body is that table's; on the mesh kernel it is a separate solid of the mesh.
 */
export function bodyEdges(regen, index) {
  const edges = regen?.edges || [], seed = edges[index];
  if (!seed) return null;
  let bodyOf;
  if (regen.faceBody && regen.faces) {
    const byName = new Map();
    regen.faces.forEach((f, i) => { if (f?.name && regen.faceBody[i]) byName.set(f.name, regen.faceBody[i]); });
    bodyOf = (e) => byName.get(e.faces?.[0]) ?? byName.get(e.faces?.[1]) ?? null;
  } else if (regen.mesh?.positions && regen.mesh.indices) {
    const pieceAt = meshPieces(regen.mesh);
    bodyOf = (e) => { const k = pieceAt(e.a); return k < 0 ? null : k; };
  } else return null;
  const mine = bodyOf(seed);
  if (mine === null) return null;
  return new Set(edges.map((e, i) => (bodyOf(e) === mine ? i : -1)).filter((i) => i >= 0));
}
