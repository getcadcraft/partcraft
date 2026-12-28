/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: no user-facing strings; the caller words the refusals. */
/**
 * deform-bodies.js — 0.16 MW.1625: wrap several bodies round one axis in one step, each staying a body of its own (DOM-free).
 *
 * The bodies are taken as their built triangles and face rows (krn-build.js). Where the wrap starts, how long it is and how finely it
 * is cut are worked out ONCE from all the chosen bodies together, so they keep their places beside each other. Every body is cut at
 * the same planes across the axis ("stations"); between two stations a face that lay flat on another body's face is mapped to the
 * same flat strip, so bodies that touched still touch, with no gap and nothing sunk in.
 *
 *   sharedFrame(f, ax, meshes) → { origin, axis, length, lo, hi, o, maxEdge }  (ax = { o, d }; meshes = [{ positions }]; null: no length)
 *   stations(frame, meshes) → the places along the axis (from origin) every body is cut at
 *   sliceAt(mesh, origin, axis, at, maxTris) → { positions, indices, parent }
 *   bendTables(tb, frame, at) → { tb, info }  (tb = { mesh, faces, edges, stats } as krn-build.js tables them)
 */
import * as V from './vec.js';
import { deformPoints, autoFineness, DEFORM_MAX_TRIS } from './deform-body.js';

/** One start, length and fineness for all the bodies. */
export function sharedFrame(f, ax, meshes) {
  const axis = V.norm(ax.d);
  let s0 = Infinity, s1 = -Infinity;
  for (const m of meshes) for (let i = 0; i < m.positions.length; i += 3) {
    const s = (m.positions[i] - ax.o[0]) * axis[0] + (m.positions[i + 1] - ax.o[1]) * axis[1] + (m.positions[i + 2] - ax.o[2]) * axis[2];
    if (s < s0) s0 = s;
    if (s > s1) s1 = s;
  }
  const length = s1 - s0;
  if (!(length > 1e-9)) return null;
  const origin = V.add(ax.o, V.mul(axis, s0));
  const o = { kind: f.kind, origin, axis, lo: f.lo, hi: f.hi, amount: f.amount, symmetric: !!f.symmetric, turn: f.turn || 0 };
  const lo = Math.max(0, Math.min(f.lo, length)), hi = Math.max(0, Math.min(f.hi, length));
  const span = Math.max(hi - lo, length * 1e-6);
  return { origin, axis, length, lo, hi, o, maxEdge: f.fineness > 0 ? f.fineness : autoFineness(f, span) };
}

/** How near two places along the axis are taken as one. */
const near = (length) => 1e-5 + 2e-7 * length;
const MAX_CORNER_STATIONS = 6000;

/**
 * Where every body is cut: the limits, equal steps between them no longer than maxEdge (the middle too for a symmetric bend), and the
 * places of every body's own corners. A corner of one body that stands on another body's flat face is then a cut in that face too,
 * so the two stay together after the wrap. (A part with more corners than MAX_CORNER_STATIONS keeps the equal steps only.)
 */
export function stations({ o, maxEdge, length, origin, axis }, meshes = []) {
  const W = o.hi - o.lo, out = [];
  // only where there is body: the limits may lie far outside it
  const n = Math.max(1, Math.ceil(W / maxEdge - 1e-9)), step = W / (o.symmetric ? 2 * Math.ceil(n / 2) : n);
  const count = Math.round(W / step), eps = 1e-7 * (length + 1);
  const from = Math.max(0, Math.ceil((-eps - o.lo) / step)), to = Math.min(count, Math.floor((length + eps - o.lo) / step));
  for (let k = from; k <= to; k++) out.push(k === count ? o.hi : o.lo + k * step);
  const own = [];
  for (const m of meshes) for (let i = 0; i < m.positions.length; i += 3) {
    const s = (m.positions[i] - origin[0]) * axis[0] + (m.positions[i + 1] - origin[1]) * axis[1] + (m.positions[i + 2] - origin[2]) * axis[2];
    if (s > o.lo && s < o.hi) own.push(s);
  }
  own.sort((a, b) => a - b);
  const gap = near(length), extra = [];
  for (const s of own) if (!extra.length || s - extra[extra.length - 1] > gap) extra.push(s);
  if (extra.length > MAX_CORNER_STATIONS) return out;
  const all = out.map((s) => [s, 0]).concat(extra.map((s) => [s, 1])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const kept = [];
  for (const [s] of all) if (!kept.length || s - kept[kept.length - 1] > gap) kept.push(s);
  return kept;
}

/**
 * Cut the triangles at the planes s = at[k] (s along the axis from origin; at in rising order). Each triangle is cut only by the planes
 * that cross it; the points where an edge crosses a plane are shared with the triangle beside it, so a closed mesh stays closed.
 */
export function sliceAt(mesh, origin, axis, at, maxTris = DEFORM_MAX_TRIS) {
  const P = Array.from(mesh.positions, Number), s = [];
  for (let i = 0; i < P.length; i += 3) s.push((P[i] - origin[0]) * axis[0] + (P[i + 1] - origin[1]) * axis[1] + (P[i + 2] - origin[2]) * axis[2]);
  const I = mesh.indices, J = [], par = [], cut = new Map(), eps = near(at.length ? Math.abs(at[at.length - 1] - at[0]) : 0) / 2;
  const nv = s.length;   // edges of the given mesh only are ever crossed, so their keys are built from these
  const mid = (u, v, k) => {
    const a = Math.min(u, v), b = Math.max(u, v), key = (a * nv + b) * at.length + k;
    let m = cut.get(key);
    if (m === undefined) {
      const q = (at[k] - s[a]) / (s[b] - s[a]);
      m = s.length;
      for (let c = 0; c < 3; c++) P.push(P[a * 3 + c] + (P[b * 3 + c] - P[a * 3 + c]) * q);
      s.push(at[k]);
      cut.set(key, m);
    }
    return m;
  };
  const first = (x) => { let lo = 0, hi = at.length; while (lo < hi) { const m = (lo + hi) >> 1; if (at[m] > x) hi = m; else lo = m + 1; } return lo; };
  for (let t = 0; t < I.length; t += 3) {
    const v = [I[t], I[t + 1], I[t + 2]], p = t / 3;
    const min = Math.min(s[v[0]], s[v[1]], s[v[2]]), max = Math.max(s[v[0]], s[v[1]], s[v[2]]);
    const from = first(min + eps);
    let to = from;
    while (to < at.length && at[to] < max - eps) to++;
    if (to === from) { J.push(v[0], v[1], v[2]); par.push(p); continue; }
    if (J.length / 3 + 2 * (to - from) > maxTris) { const e = new Error('deform: too many triangles'); e.tooMany = true; e.tris = J.length / 3 + 2 * (to - from); throw e; }   // i18n-ignore: developer error, the caller words it
    // one convex piece for each strip between two planes: the corners inside it and the crossings of its two planes, in order round the triangle
    for (let k = from; k <= to; k++) {
      const below = k > from ? at[k - 1] : -Infinity, above = k < to ? at[k] : Infinity, poly = [];
      for (let q = 0; q < 3; q++) {
        const x = v[q], y = v[(q + 1) % 3];
        if (s[x] >= below - eps && s[x] <= above + eps) poly.push(x);
        const crosses = (c) => Math.min(s[x], s[y]) < c - eps && Math.max(s[x], s[y]) > c + eps;
        const planes = s[y] > s[x] ? [k - 1, k] : [k, k - 1];
        for (const j of planes) if (j >= from && j < to && crosses(at[j])) poly.push(mid(x, y, j));
      }
      for (let q = 1; q + 1 < poly.length; q++) { J.push(poly[0], poly[q], poly[q + 1]); par.push(p); }
    }
  }
  return { positions: Float64Array.from(P), indices: Uint32Array.from(J), parent: Uint32Array.from(par) };
}

const tri = (P, I, t) => [0, 1, 2].map((q) => { const i = I[t * 3 + q] * 3; return [P[i], P[i + 1], P[i + 2]]; });
function volumeArea(P, I) {
  let v = 0, a = 0;
  const o = I.length ? [P[I[0] * 3], P[I[0] * 3 + 1], P[I[0] * 3 + 2]] : [0, 0, 0];
  for (let t = 0; t < I.length / 3; t++) {
    const [p, q, r] = tri(P, I, t);
    v += V.dot(V.sub(p, o), V.cross(V.sub(q, o), V.sub(r, o))) / 6;
    a += V.len(V.cross(V.sub(q, p), V.sub(r, p))) / 2;
  }
  return { volume: v, area: a };
}
const segDist = (p, a, b) => { const ab = V.sub(b, a), L = V.dot(ab, ab) || 1, q = Math.max(0, Math.min(1, V.dot(V.sub(p, a), ab) / L)); return V.len(V.sub(p, V.add(a, V.mul(ab, q)))); };

/** One body through the wrap: its triangles, face rows, edge rows and figures. Face and edge names are kept. */
export function bendTables(tb, frame, at) {
  const m = tb.mesh, R = sliceAt(m, frame.origin, frame.axis, at), Q = deformPoints(R.positions, frame.o), I = R.indices, RP = R.positions;
  const nv = m.positions.length / 3, nt2 = I.length / 3;
  let size = 0;
  for (let k = 0; k < 3; k++) size = Math.max(size, tb.stats.bbox.max[k] - tb.stats.bbox.min[k]);
  const tol = 1e-5 * size + 1e-7;
  const shift = new Float64Array(RP.length / 3);
  for (let i = 0; i < shift.length; i++) shift[i] = Math.hypot(Q[i * 3] - RP[i * 3], Q[i * 3 + 1] - RP[i * 3 + 1], Q[i * 3 + 2] - RP[i * 3 + 2]);
  const triFace = Int32Array.from({ length: nt2 }, (_, t) => m.triFace[R.parent[t]]);
  const triFeature = Int32Array.from({ length: nt2 }, (_, t) => (m.triFeature ? m.triFeature[R.parent[t]] : -1));
  const faceTris = tb.faces.map(() => []);
  triFace.forEach((j, t) => { if (j >= 0) faceTris[j].push(t); });
  let kept = 0, flat = 0, curved = 0;
  const faces = tb.faces.map((old, j) => {
    const tris = faceTris[j], vs = new Set();
    for (const t of tris) for (let k = 0; k < 3; k++) vs.add(I[t * 3 + k]);
    let far = 0;
    for (const i of vs) far = Math.max(far, shift[i]);
    if (!tris.length || far <= tol) { kept++; return old; }
    let nn = [0, 0, 0], cen = [0, 0, 0], area = 0;
    for (const t of tris) {
      const p = tri(Q, I, t), cr = V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0])), A = V.len(cr) / 2;
      nn = V.add(nn, cr); area += A; cen = V.add(cen, V.mul(V.add(V.add(p[0], p[1]), p[2]), A / 3));
    }
    cen = area > 1e-12 ? V.mul(cen, 1 / area) : old.at.slice();
    // was_at: where the face was, so that a color picked on it before the wrap still finds it (face-colors.js)
    const row = { name: old.name, type: 'other', area, at: cen, was_at: old.was_at || old.at.slice() };
    for (const k of ['aka', 'line']) if (old[k] !== undefined) row[k] = old[k];
    if (old.type === 'plane' && old.n && area > 1e-12) {
      let n = V.norm(nn);
      if (V.dot(n, old.n) < 0) n = V.mul(n, -1);
      let dev = 0;
      for (const i of vs) dev = Math.max(dev, Math.abs(V.dot(V.sub([Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]], cen), n)));
      if (dev <= tol * 4) Object.assign(row, { type: 'plane', n, o: cen.slice() });
    }
    if (row.type === 'plane') flat++; else curved++;
    return row;
  });

  // the edges: the cut mesh's edges between two faces, on the edge row of that pair they lie along
  const byPair = new Map();
  tb.edges.forEach((e, j) => (byPair.get(e.key) || byPair.set(e.key, []).get(e.key)).push(j));
  const segs = [], segEdge = [], of = tb.edges.map(() => ({ len: 0, far: 0, pts: [] })), half = new Map();
  if (m.edgeSegs) for (let t = 0; t < nt2; t++) for (let k = 0; k < 3; k++) {
    const a = I[t * 3 + k], b = I[t * 3 + (k + 1) % 3], key = a < b ? a * 4294967296 + b : b * 4294967296 + a, o = half.get(key);
    if (o === undefined) { half.set(key, t); continue; }
    const fa = triFace[o], fb = triFace[t];
    if (fa === fb || fa < 0 || fb < 0) continue;
    const list = byPair.get([tb.faces[fa].name, tb.faces[fb].name].sort().join('|'));
    if (!list) continue;
    let best = list[0];
    if (list.length > 1) {
      const mid = [0, 1, 2].map((c) => (RP[a * 3 + c] + RP[b * 3 + c]) / 2);
      let bd = Infinity;
      for (const j of list) { const e = tb.edges[j], d = e.type === 'line' && e.a && e.b ? segDist(mid, e.a, e.b) : V.len(V.sub(mid, e.at)); if (d < bd) { bd = d; best = j; } }
    }
    const pa = [Q[a * 3], Q[a * 3 + 1], Q[a * 3 + 2]], pb = [Q[b * 3], Q[b * 3 + 1], Q[b * 3 + 2]], e = of[best];
    segs.push(...pa, ...pb); segEdge.push(best);
    e.len += V.len(V.sub(pb, pa)); e.far = Math.max(e.far, shift[a], shift[b]); e.pts.push(pa, pb);
  }
  const map = (p) => (p ? Array.from(deformPoints(p, frame.o)) : p);
  const edges = tb.edges.map((old, j) => {
    const e = of[j];
    if (!e.pts.length || e.far <= tol) return old;
    const row = { ...old, at: map([old.at]), a: map(old.a && [old.a]), b: map(old.b && [old.b]), len: e.len };
    delete row.circ;
    // still straight?
    const a = row.a, b = row.b;
    row.type = old.type === 'line' && a && b && e.pts.every((p) => segDist(p, a, b) <= tol * 4) ? 'line' : 'curve';
    return row;
  });

  const { volume, area } = volumeArea(Q, I);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < Q.length; i++) { const k = i % 3; if (Q[i] < min[k]) min[k] = Q[i]; if (Q[i] > max[k]) max[k] = Q[i]; }
  const mesh = { positions: Float32Array.from(Q), indices: I, triFeature, featIds: m.featIds, triFace };
  if (m.edgeSegs) Object.assign(mesh, { edgeSegs: Float32Array.from(segs), segEdge: Int32Array.from(segEdge) });
  const stats = { volume, area, genus: tb.stats.genus, tris: nt2, bodies: tb.stats.bodies, bbox: { min, max }, faces: faces.length, edges: edges.length };
  let moved = 0;
  for (let i = 0; i < nv; i++) if (shift[i] > tol) moved++;
  return { tb: { mesh, faces, edges, stats }, info: { volume0: tb.stats.volume, volume, tris0: m.indices.length / 3, tris: nt2, moved, kept, flat, curved } };
}
