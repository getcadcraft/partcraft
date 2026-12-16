/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: geometry only; no words a person reads. */
/**
 * select-chain.js (0.15 ORS4.34; DOM-free): picking by how faces and edges run into each other.
 *
 *   turnAngles(body)                     → [degrees | null] for every edge of the build: the angle between the outward normals of its two faces,
 *                                          measured in the middle of the edge. 0 = the faces run on smoothly (tangent), 90 = a square corner.
 *                                          null = not known (a seam, or a curved face with no built mesh to read the normal from).
 *   tangentEdges(body, index, opts)      → [edge index] the picked edge and every edge that carries on from it without a corner: it starts where
 *                                          the other ends, leaves in the same direction (within tolDeg, default 2) and shares a face with it.
 *   tangentFaces(body, index)            → [face index] the picked face and every face joined to it across an edge the faces run smoothly over
 *                                          (turn at most 1 degree between flat faces, 5 where a curved face's normal comes from the mesh).
 *   loopEdges(body, index, { face? })    → [edge index] the edges of the loop the picked edge is on, on one of its faces (`face`, a name; else the
 *                                          first flat one, else the first): its outer border or one hole.
 *   sharpEdges(body, minDeg, only?)      → [edge index] every edge whose turn is more than minDeg.
 *
 * body = { faces: [{ name, type, n? (planes, outward) }], edges: [{ faces: [A, B], a, b, at, type: line|circle|curve, circ?, pts? }],
 *          mesh?: { positions, indices }, triFace?: face index of each triangle } as the rebuilds write it. Curved faces take their normal from the mesh
 *          (outward); without one only flat-to-flat edges have a turn.
 */
const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const add = (p, q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
const mul = (p, k) => [p[0] * k, p[1] * k, p[2] * k];
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const unit = (v) => { const l = len(v); return l > 0 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
const angleOf = (u, v) => Math.atan2(len(cross(u, v)), dot(u, v)) * 180 / Math.PI;

const isFlat = (f) => f?.type === 'plane' && Array.isArray(f.n);

/** The nearest point of triangle (a, b, c) to p (Ericson, Real-Time Collision Detection). */
function closest(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, mul(ab, d1 / (d1 - d3)));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, mul(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, mul(sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6))));
  const den = 1 / (va + vb + vc);
  return add(a, add(mul(ab, vb * den), mul(ac, vc * den)));
}

/** The outward normal of face `fi` at the point p, from the triangles of the mesh that belong to it; null when there are none. */
function meshNormal(body, byFace, fi, p) {
  const list = byFace.get(fi);
  if (!list?.length) return null;
  const P = body.mesh.positions, I = body.mesh.indices;
  let best = null, bd = Infinity;
  for (const t of list) {
    const v = [0, 1, 2].map((k) => { const i = I[t * 3 + k] * 3; return [P[i], P[i + 1], P[i + 2]]; });
    const q = closest(p, v[0], v[1], v[2]), d = len(sub(p, q));
    if (d < bd) { bd = d; best = v; }
  }
  return best ? unit(cross(sub(best[1], best[0]), sub(best[2], best[0]))) : null;
}

export function turnAngles(body) {
  const faces = body.faces || [], edges = body.edges || [];
  const idx = new Map(faces.map((f, i) => [f.name, i]));
  let byFace = null;
  const tris = () => {
    if (byFace) return byFace;
    byFace = new Map();
    if (body.mesh?.indices && body.triFace) for (let t = 0; t < body.triFace.length; t++) { let l = byFace.get(body.triFace[t]); if (!l) byFace.set(body.triFace[t], (l = [])); l.push(t); }
    return byFace;
  };
  const exact = [];
  const out = edges.map((e, i) => {
    const [A, B] = e.faces || [];
    if (A === undefined || A === B) return null;
    const fa = faces[idx.get(A)], fb = faces[idx.get(B)];
    if (!fa || !fb) return null;
    if (isFlat(fa) && isFlat(fb)) { exact[i] = true; return angleOf(fa.n, fb.n); }
    if (!body.mesh || !body.triFace) return null;
    const p = e.at || (e.a && e.b ? mul(add(e.a, e.b), 0.5) : null);
    if (!p) return null;
    const na = isFlat(fa) ? unit(fa.n) : meshNormal(body, tris(), idx.get(A), p), nb = isFlat(fb) ? unit(fb.n) : meshNormal(body, tris(), idx.get(B), p);
    return na && nb ? angleOf(na, nb) : null;
  });
  out.exact = exact;
  return out;
}

/** A turn this small counts as running on smoothly: 1 degree between two flat faces; 5 where a curved face's normal was read from the mesh (its facets lean up to a few degrees). */
export const SMOOTH_FLAT = 1, SMOOTH_MESH = 5;
export const isSmooth = (turns, i) => turns[i] !== null && turns[i] !== undefined && turns[i] <= (turns.exact?.[i] ? SMOOTH_FLAT : SMOOTH_MESH);

export function sharpEdges(body, minDeg, only = null) {
  const turns = turnAngles(body), out = [];
  turns.forEach((a, i) => { if (a !== null && a > minDeg && (!only || only.has(i))) out.push(i); });
  return out;
}

// ---------------------------------------------------------------- chains of edges
const sizeOf = (body) => {
  let m = 0;
  for (const e of body.edges || []) for (const p of [e.a, e.b]) if (p) m = Math.max(m, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
  return Math.max(m, 1);
};
const near = (p, q, tol) => len(sub(p, q)) <= tol;

/** The unit direction leading from the end p of edge e into the edge; null when it cannot be said. */
function leaving(e, p, tol) {
  if (!e.a || !e.b) return null;
  const atA = near(p, e.a, tol), atB = near(p, e.b, tol);
  if (!atA && !atB) return null;
  if (e.type === 'line') return unit(sub(atA ? e.b : e.a, p));
  if (Array.isArray(e.pts) && e.pts.length >= 2) {
    const pts = atA ? e.pts : [...e.pts].reverse();
    const q = pts.find((x) => len(sub(x, p)) > tol * 10);
    return q ? unit(sub(q, p)) : null;
  }
  if (e.type === 'circle' && e.circ) {
    const t = unit(cross(e.circ.n, sub(p, e.circ.c)));
    if (!t) return null;
    const mid = e.at || e.circ.c;   // the middle of the edge is on the side the edge goes
    return dot(sub(mid, p), t) < 0 ? mul(t, -1) : t;
  }
  return null;
}

export function tangentEdges(body, index, { tolDeg = 2 } = {}) {
  const edges = body.edges || [], tol = sizeOf(body) * 1e-5;
  if (!edges[index]) return [];
  const cosTol = Math.cos(tolDeg * Math.PI / 180);
  const seen = new Set([index]), queue = [index];
  while (queue.length) {
    const e = edges[queue.pop()];
    for (const p of [e.a, e.b]) {
      if (!p) continue;
      const d0 = leaving(e, p, tol);
      if (!d0) continue;
      edges.forEach((o, j) => {
        if (seen.has(j) || !o.faces?.some((n) => e.faces.includes(n))) return;
        if (!o.a || !(near(p, o.a, tol) || near(p, o.b, tol))) return;
        const d1 = leaving(o, p, tol);
        if (d1 && -dot(d0, d1) >= cosTol) { seen.add(j); queue.push(j); }
      });
    }
  }
  return [...seen].sort((a, b) => a - b);
}

export function tangentFaces(body, index) {
  const faces = body.faces || [], edges = body.edges || [];
  if (!faces[index]) return [];
  const turns = turnAngles(body), idx = new Map(faces.map((f, i) => [f.name, i]));
  const next = new Map();
  edges.forEach((e, i) => {
    const [A, B] = (e.faces || []).map((n) => idx.get(n));
    if (A === undefined || B === undefined || A === B || !isSmooth(turns, i)) return;
    for (const [x, y] of [[A, B], [B, A]]) { if (!next.has(x)) next.set(x, []); next.get(x).push(y); }
  });
  const seen = new Set([index]), queue = [index];
  while (queue.length) for (const j of next.get(queue.pop()) || []) if (!seen.has(j)) { seen.add(j); queue.push(j); }
  return [...seen].sort((a, b) => a - b);
}

export function loopEdges(body, index, { face = null } = {}) {
  const edges = body.edges || [], faces = body.faces || [], seed = edges[index];
  if (!seed) return [];
  const tol = sizeOf(body) * 1e-5;
  const flat = new Set(faces.filter(isFlat).map((f) => f.name));
  const name = face && seed.faces.includes(face) ? face : seed.faces.find((n) => flat.has(n)) || seed.faces[0];
  const mine = edges.map((e, i) => (e.faces?.includes(name) ? i : -1)).filter((i) => i >= 0);
  const seen = new Set([index]), queue = [index];
  while (queue.length) {
    const e = edges[queue.pop()];
    for (const j of mine) {
      if (seen.has(j)) continue;
      const o = edges[j];
      if ([e.a, e.b].some((p) => p && [o.a, o.b].some((q) => q && near(p, q, tol)))) { seen.add(j); queue.push(j); }
    }
  }
  return [...seen].sort((a, b) => a - b);
}
