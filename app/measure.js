/* SPDX-License-Identifier: Apache-2.0 */
/**
 * measure.js — measuring in 3D, the page side (DOM-free). Works on one built part or on placed assembly instances.
 *
 * A pick (all points in world coordinates; `matrix` places the part, identity in a part):
 *   { kind: 'vertex'|'midpoint'|'center'|'point'|'edge'|'face'|'body', inst?, pid?, matrix, index? (exact face/edge),
 *     group? (mesh-kernel planar face), p (the snapped or clicked point), local (the same in part coordinates) }
 *   snapCandidates(build) → [{ kind: vertex|midpoint|center, p (part), edge }]  edge ends, line/arc midpoints, circle
 *       centres of an exact build; the sharp-edge vertices of a mesh build.
 *   snapAt(cands, project, x, y, tolPx)  nearest candidate whose projection is within tolPx of (x, y) (screen space,
 *       so a hole's centre snaps from anywhere over the hole). nearestEdge(build, project, x, y, tolPx) → edge index;
 *       nearestEdgeAt(…) → { index, d } (a point snap wins only when it is no farther than the nearest edge, + 1 px).
 *   info(build, pick) → facts of one pick: point; edge length, line direction, circle centre/radius/diameter (from the
 *       exact kernel's edge ends and middle: a full circle's middle is opposite its start); face kind, exact area, plane
 *       normal, cylinder axis/radius/diameter; body volume/area. Mesh builds: planar face area/normal of the facets.
 *   pair(A, B, infoA, infoB, exactDistance?) → { distance, p1, p2, delta, method, angle?, centre?, planeGap? }
 *       point-like pairs: exact here. Anything else: `exactDistance` (OCCT BRepExtrema_DistShapeShape from the worker)
 *       when given, else the minimum over the tessellation (vertex–triangle and segment–segment; exact for the
 *       facets, `approximate` for curved faces). Angle: plane/plane between normals (0–180°), line/line and axis/axis
 *       0–90°, line/plane 0–90°.
 *   Two round things (MW.1252: a circle or arc edge, an arc of a section cut, or a cylinder face) with parallel axes: pair() also
 *       gives round: { nearest, centre, farthest, d, p: { nearest, centre, farthest: [p1, p2] } }, worked out from the centres
 *       (d apart) and radii r1, r2 in the plane square to the axes that goes through the first pick: apart (d ≥ r1 + r2)
 *       nearest = d − r1 − r2, 0 when touching; crossing (|r1 − r2| < d < r1 + r2) nearest = 0 (a crossing point);
 *       one inside the other (d ≤ |r1 − r2|) nearest = |r1 − r2| − d, the true gap, |r1 − r2| with one centre. farthest =
 *       d + r1 + r2, across the outer sides along the line of centres. Axes not parallel: skew: true, no round. Two curved
 *       faces with no known axis (an imported mesh): noAxis: true. mainOf(result, main) → the chosen one.
 *   meshMass(mesh) → { volume, area, centre, tensor (about the centre, density 1) }  divergence theorem over the
 *       closed triangle mesh (exact for the tessellation: Σ tetrahedra from the origin, ∫xxᵀ = V/20·(Σpᵢpᵢᵀ + (Σpᵢ)(Σpᵢ)ᵀ)).
 *   placeMass(props, matrix, density) → mass-weighted props in world axes (g, g·mm²); combineMass(list) (parallel axes);
 *   principal(tensor) → { moments, axes } (Jacobi).  rows(result) / asText(rows) for the panel and the clipboard.
 *
 * 0.15 MW.736: a `point` pick with `spot` (a free click on a face; `index` or `tris` says which) also carries that face's
 *   facts (info.face). A flat face's facts have loops { outer, inner: [], approximate } (boundaryOf). A pick of kind `arc`
 *   is a clicked arc of a section cut (measure-section.js; `sect` in part coordinates). pair() of two points adds `axes`
 *   (the line's angles to X, Y, Z, 0–90°). units.both writes each length in the other system too.
 */
import { closestOnSurface } from './surfaces.js';
import * as DU from './drawing-units.js';   // 0.14 MW.256
import { diameterText } from './diameter.js';   // MW.1697
import * as V from './vec.js';
import { massOf } from './bom.js';
import { t as tr } from './i18n.js';

const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const POINTS = new Set(['vertex', 'midpoint', 'center', 'point', 'arc']);
export const isPointPick = (p) => POINTS.has(p.kind);

/** Centre, radius and plane normal of a circle edge of an exact regen (edges[i]: a, b, at; mesh segs give the normal). */
export function circleOf(e, build = null, index = -1) {
  const full = V.len(V.sub(e.a, e.b)) < 1e-9 * Math.max(1, V.len(e.a));
  let c;
  if (full) c = V.mul(V.add(e.a, e.at), 0.5);
  else {
    // circumcentre of a, at, b
    const A = e.a, B = e.at, C = e.b;
    const ab = V.sub(B, A), ac = V.sub(C, A), n = V.cross(ab, ac), nn = V.dot(n, n);
    if (nn < 1e-24) return null;
    c = V.add(A, V.mul(V.add(V.mul(V.cross(n, ab), V.dot(ac, ac)), V.mul(V.cross(ac, n), V.dot(ab, ab))), 1 / (2 * nn)));
  }
  const r = full ? V.len(V.sub(e.a, e.at)) / 2 : V.len(V.sub(e.a, c));
  let n = full ? null : V.norm(V.cross(V.sub(e.a, c), V.sub(e.b, c)));
  if (full || V.len(n) < 0.5) {
    // a third point off the a–at diameter from OCCT's polyline of this edge
    n = null;
    const segs = build?.mesh?.edgeSegs, se = build?.mesh?.segEdge;
    if (segs && se) {
      let best = 0;
      for (let k = 0; k < se.length; k++) {
        if (se[k] !== index) continue;
        const q = [segs[k * 6], segs[k * 6 + 1], segs[k * 6 + 2]];
        const x = V.cross(V.sub(e.a, c), V.sub(q, c));
        if (V.len(x) > best) { best = V.len(x); n = V.norm(x); }
      }
    }
  }
  return { c, r, n };
}

// ---------------------------------------------------------------- snapping
export function snapCandidates(build) {
  const out = [];
  const seen = new Set();
  const add = (kind, p, edge) => { const k = kind + p.map((v) => v.toFixed(6)).join(','); if (seen.has(k)) return; seen.add(k); out.push({ kind, p, edge }); };
  if (build?.edges?.length) {
    build.edges.forEach((e, i) => {
      if (V.len(V.sub(e.a, e.b)) > 1e-9) { add('vertex', e.a, i); add('vertex', e.b, i); }
      if (e.type === 'line') add('midpoint', V.mul(V.add(e.a, e.b), 0.5), i);
      else if (e.type === 'circle') {
        const ci = circleOf(e, build, i);
        if (ci) add('center', ci.c, i);
        if (V.len(V.sub(e.a, e.b)) > 1e-9) add('midpoint', e.at, i);
      } else add('midpoint', e.at, i);
    });
    return out;
  }
  // mesh kernel: vertices where at least two sharp (> 20°) edges meet
  const m = build?.mesh;
  if (!m) return out;
  const P = m.positions, I = m.indices, nt = I.length / 3;
  const tn = [];
  for (let t = 0; t < nt; t++) { const p = (k) => [P[I[t * 3 + k] * 3], P[I[t * 3 + k] * 3 + 1], P[I[t * 3 + k] * 3 + 2]]; tn.push(V.norm(V.cross(V.sub(p(1), p(0)), V.sub(p(2), p(0))))); }
  const edgeT = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const a = I[t * 3 + k], b = I[t * 3 + (k + 1) % 3]; const key = a < b ? a + ',' + b : b + ',' + a; (edgeT.get(key) || edgeT.set(key, []).get(key)).push(t); }
  const deg = new Map();
  for (const [key, ts] of edgeT) {
    if (ts.length === 2 && V.dot(tn[ts[0]], tn[ts[1]]) > Math.cos(20 * Math.PI / 180)) continue;
    for (const v of key.split(',')) deg.set(+v, (deg.get(+v) || 0) + 1);
  }
  for (const [v, d] of deg) if (d >= 3 && out.length < 20000) add('vertex', [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], -1);
  return out;
}

/** project(p part coords) → [x, y] screen pixels. */
export function snapAt(cands, project, x, y, tolPx = 10) {
  let best = null, bd = tolPx;
  const rank = { vertex: 0, center: 1, midpoint: 2 };
  for (const c of cands) {
    const s = project(c.p);
    if (!s) continue;
    const d = Math.hypot(s[0] - x, s[1] - y) - (2 - rank[c.kind]) * 0.01;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

export const nearestEdge = (build, project, x, y, tolPx = 6) => nearestEdgeAt(build, project, x, y, tolPx).index;
/** → { index (−1 when none within tolPx), d (pixels) } */
export function nearestEdgeAt(build, project, x, y, tolPx = 6) {
  const segs = build?.mesh?.edgeSegs, se = build?.mesh?.segEdge;
  if (!segs || !se) return { index: -1, d: Infinity };
  let best = -1, bd = tolPx;
  for (let k = 0; k < se.length; k++) {
    if (se[k] < 0) continue;
    const a = project([segs[k * 6], segs[k * 6 + 1], segs[k * 6 + 2]]), b = project([segs[k * 6 + 3], segs[k * 6 + 4], segs[k * 6 + 5]]);
    if (!a || !b) continue;
    const d = segPoint2(a, b, [x, y]);
    if (d < bd) { bd = d; best = se[k]; }
  }
  return { index: best, d: best < 0 ? Infinity : bd };
}
function segPoint2(a, b, p) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]);
}

// ---------------------------------------------------------------- facts of one pick
const W = (m, p) => V.applyMat(m || IDENT, p);
const Wd = (m, d) => V.norm(V.applyDir(m || IDENT, d));

/** Mesh triangles (part coordinates) of a picked face: exact face index or mesh planar group. */
function faceTris(build, pick) {
  const m = build.mesh, out = [];
  if (!m) return out;
  if (pick.index !== undefined && pick.index >= 0 && m.triFace) { for (let t = 0; t < m.triFace.length; t++) if (m.triFace[t] === pick.index) out.push(t); }
  else if (pick.tris) out.push(...pick.tris);
  return out;
}
const triPts = (m, t) => [0, 1, 2].map((k) => [m.positions[m.indices[t * 3 + k] * 3], m.positions[m.indices[t * 3 + k] * 3 + 1], m.positions[m.indices[t * 3 + k] * 3 + 2]]);

/** The facts of a picked face (also what stands under a free spot on it). */
function faceInfo(build, pick) {
  const M = pick.matrix || IDENT;
  const out = { kind: 'face', exact: !!build?.exact };
  if ((build.exact || build.named) && pick.index !== undefined && build.faces?.[pick.index]) {
    const f = build.faces[pick.index];
    Object.assign(out, { type: f.type, area: f.area, p: W(M, f.at), name: f.name });
    if (f.type === 'plane') { out.n = Wd(M, f.n); out.o = W(M, f.o); }
    if (f.type === 'cylinder') { out.r = f.r; out.axisLine = { o: W(M, f.axis.o), d: Wd(M, f.axis.d) }; }
    // 0.16 MW.1508: a turned free-form face reads its radius where it was clicked, from its exact record
    if (f.surf?.type === 'revolution' && pick.local) {
      const q = closestOnSurface(f.surf, pick.local).p, v = V.sub(q, f.surf.o), foot = V.add(f.surf.o, V.mul(f.surf.d, V.dot(v, f.surf.d)));
      out.p = W(M, q); out.r = V.len(V.sub(q, foot)); out.axisLine = { o: W(M, f.surf.o), d: Wd(M, f.surf.d) };
    }
  } else {
    // mesh kernel: the planar group's facets
    const tris = faceTris(build, pick);
    let area = 0, nsum = [0, 0, 0];
    for (const t of tris) { const [a, b, c] = triPts(build.mesh, t); const x = V.cross(V.sub(b, a), V.sub(c, a)); area += V.len(x) / 2; nsum = V.add(nsum, x); }
    Object.assign(out, { type: 'facets', area, exact: false, p: W(M, pick.local) });
    if (V.len(nsum) > 0.999 * 2 * area) { out.type = 'plane'; out.n = Wd(M, nsum); out.o = W(M, pick.local); }
  }
  if (out.type === 'plane') { const loops = boundaryOf(build, faceTris(build, pick)); if (loops) out.loops = loops; }
  if (out.type !== 'cylinder' && facetStrip(build, faceTris(build, pick))) out.curved = true;   // MW.1252
  return out;
}

/** 0.16 MW.1252: is this face one strip of a curved wall read as facets (an imported mesh)? At least two neighbours that
 * turn a little (0.5 to 31 degrees) and are about as large as the face itself. */
function facetStrip(build, tris) {
  const m = build?.mesh;
  if (!m?.triFace || !tris.length || tris.length > 8 || m.triFace.length > 100000) return false;
  const P = m.positions, I = m.indices, nt = I.length / 3;
  const key = (v) => Math.round(P[v * 3] * 1e4) + ',' + Math.round(P[v * 3 + 1] * 1e4) + ',' + Math.round(P[v * 3 + 2] * 1e4);
  const vec = (t) => { const [a, b, c] = triPts(m, t); return V.cross(V.sub(b, a), V.sub(c, a)); };
  const mine = new Set(tris), sides = new Map();
  for (const t of tris) for (let k = 0; k < 3; k++) sides.set([key(I[t * 3 + k]), key(I[t * 3 + (k + 1) % 3])].sort().join('|'), vec(t));
  const area = (list) => list.reduce((s, t) => s + V.len(vec(t)) / 2, 0), own = area(tris);
  const seen = new Set();
  for (let t = 0; t < nt; t++) {
    if (mine.has(t)) continue;
    for (let k = 0; k < 3; k++) {
      const n = sides.get([key(I[t * 3 + k]), key(I[t * 3 + (k + 1) % 3])].sort().join('|'));
      if (!n) continue;
      const bend = deg(acosC(V.dot(V.norm(n), V.norm(vec(t)))));
      if (bend < 0.5 || bend > 31 || seen.has(m.triFace[t])) continue;
      const all = []; for (let q = 0; q < nt; q++) if (m.triFace[q] === m.triFace[t]) all.push(q);
      const r = area(all) / own;
      if (r > 0.5 && r < 2) seen.add(m.triFace[t]);
    }
    if (seen.size >= 2) return true;
  }
  return false;
}

// ---------------------------------------------------------------- 0.15 MW.736: the outline of a flat face
/**
 * The lengths round a flat face's facets → { outer, inner: [lengths, shortest first], approximate, outerApprox, innerApprox } or null. The boundary
 * edges of the triangles (those with no partner the other way) are walked into loops; the loop enclosing the most area is
 * the outer one. On Exact Solids a loop's length is the sum of the exact lengths of the edges it runs along; on the mesh
 * kernel it is the length of the walk, approximate where it follows a curve in facets.
 */
export function boundaryOf(build, tris) {
  const m = build?.mesh;
  if (!m || !tris.length || tris.length > 200000) return null;
  let size = 1e-9;
  for (const t of tris) for (const p of triPts(m, t)) size = Math.max(size, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
  const q = 1e-5 * size, ids = new Map(), at = [];
  const idOf = (p) => {   // corners within q are one corner (a mesh may hold the same corner once per face)
    const k = p.map((v) => Math.round(v / q));
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const i = ids.get((k[0] + a) + ',' + (k[1] + b) + ',' + (k[2] + c));
      if (i !== undefined && V.len(V.sub(at[i], p)) <= q) return i;
    }
    ids.set(k.join(','), at.length); at.push(p); return at.length - 1;
  };
  const open = new Map();   // 'a>b' → how many times it is still without a partner
  const put = (a, b) => {
    if (a === b) return;
    const back = b + '>' + a, n = open.get(back);
    if (n) { if (n === 1) open.delete(back); else open.set(back, n - 1); return; }
    const k = a + '>' + b; open.set(k, (open.get(k) || 0) + 1);
  };
  for (const t of tris) { const v = triPts(m, t).map(idOf); put(v[0], v[1]); put(v[1], v[2]); put(v[2], v[0]); }
  // a corner of one facet in the middle of a neighbour's side leaves both sides open: cut the long side there
  let edges = [...open].flatMap(([k, n]) => Array(n).fill(k.split('>').map(Number)));
  const verts = [...new Set(edges.flat())];
  if (edges.length * verts.length <= 4e6) {
    open.clear();
    for (const [a, b] of edges) {
      const d = V.sub(at[b], at[a]), L2 = V.dot(d, d);
      const mid = [];
      for (const v of verts) {
        if (v === a || v === b) continue;
        const s = V.dot(V.sub(at[v], at[a]), d) / L2;
        if (s > 1e-9 && s < 1 - 1e-9 && V.len(V.sub(at[v], V.add(at[a], V.mul(d, s)))) <= q) mid.push([s, v]);
      }
      const way = [a, ...mid.sort((x, y) => x[0] - y[0]).map((x) => x[1]), b];
      for (let i = 1; i < way.length; i++) put(way[i - 1], way[i]);
    }
    edges = [...open].flatMap(([k, n]) => Array(n).fill(k.split('>').map(Number)));
  }
  const from = new Map();
  for (const [a, b] of edges) (from.get(a) || from.set(a, []).get(a)).push(b);
  const loops = [];
  for (const [start] of from) {
    while (from.get(start)?.length) {
      const way = [start];
      let v = from.get(start).pop();
      while (v !== start && from.get(v)?.length && way.length <= edges.length) { way.push(v); v = from.get(v).pop(); }
      if (v === start && way.length > 2) loops.push(way.map((i) => at[i]));
    }
  }
  if (!loops.length) return null;
  const areaOf = (pts) => V.len(pts.reduce((s, p, i) => V.add(s, V.cross(V.sub(p, pts[0]), V.sub(pts[(i + 1) % pts.length], pts[0]))), [0, 0, 0])) / 2;
  const out = loops.map((pts) => ({ area: areaOf(pts), ...loopLength(build, pts, size) })).sort((a, b) => b.area - a.area);
  const holes = out.slice(1).sort((a, b) => a.len - b.len);
  return { outer: out[0].len, inner: holes.map((l) => l.len), approximate: out.some((l) => l.approximate), outerApprox: out[0].approximate, innerApprox: holes.map((l) => l.approximate) };
}

/** OpenCascade, or Exact Solids whose measure is exact: the edge table holds true lengths. */
export const exactEdges = (build) => !!(build?.exact || (build?.krn && build.krn.method === 'exact'));

/** One loop's length: the exact edges under it where the build has them, else the walk round the facets. */
function loopLength(build, pts, size) {
  const n = pts.length;
  let walk = 0, curved = false;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], c = pts[(i + 2) % n];
    const u = V.sub(b, a), v = V.sub(c, b);
    walk += V.len(u);
    const bend = Math.atan2(V.len(V.cross(u, v)), V.dot(u, v)) * 180 / Math.PI;
    if (bend > 0.05 && bend < 31) curved = true;   // facets of a curve turn a little at each corner
  }
  const segs = build.mesh.edgeSegs, se = build.mesh.segEdge;
  if (exactEdges(build) && segs && se && build.edges?.length) {
    const used = new Set(), tol = 1e-3 * size;
    let all = true;
    for (let i = 0; i < n && all; i++) {
      const mid = V.mul(V.add(pts[i], pts[(i + 1) % n]), 0.5);
      let best = -1, bd = tol;
      for (let k = 0; k < se.length; k++) {
        if (se[k] < 0) continue;
        const s = [segs[k * 6], segs[k * 6 + 1], segs[k * 6 + 2]], e = [segs[k * 6 + 3], segs[k * 6 + 4], segs[k * 6 + 5]];
        const d = V.len(V.sub(mid, segSeg([mid, mid], [s, e])[1]));
        if (d < bd) { bd = d; best = se[k]; if (d < 1e-6 * size) break; }
      }
      if (best < 0) all = false; else used.add(best);
    }
    if (all && ![...used].some((i) => build.edges[i].facets && build.edges[i].type !== 'line')) return { len: [...used].reduce((s, i) => s + build.edges[i].len, 0), approximate: false };
  }
  return { len: walk, approximate: curved };
}

/** 0.15 MW.736: the angles of a line to the X, Y and Z axes, 0 to 90 degrees each (atan2: good near 0 and 90 too). */
export function axisAngles(d) {
  return [0, 1, 2].map((k) => Math.atan2(Math.hypot(d[(k + 1) % 3], d[(k + 2) % 3]), Math.abs(d[k])) * 180 / Math.PI);
}

// ---------------------------------------------------------------- 0.15: how far a selection is over the plate (the world XZ plane, Y up)
/**
 * The box round some of a mesh, in world coordinates → { min, max } or null. `what`: { edge } that edge's drawn segments,
 * { tris } those triangles, neither = every triangle; { points } more points (part coordinates, an edge's ends and middle).
 * min[1] is the height of the lowest point; a curve is as low as its lowest sampled point.
 */
export function boundsOf(mesh, what = {}, matrix = null) {
  const M = matrix || IDENT, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const add = (x, y, z) => {
    for (let k = 0; k < 3; k++) { const v = M[k] * x + M[4 + k] * y + M[8 + k] * z + M[12 + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  };
  const P = mesh?.positions, I = mesh?.indices;
  const tri = (t) => { for (let k = 0; k < 3; k++) { const v = I[t * 3 + k] * 3; add(P[v], P[v + 1], P[v + 2]); } };
  if (what.edge !== undefined || what.points) {
    const S = mesh?.edgeSegs, E = mesh?.segEdge;
    if (what.edge !== undefined && S && E) for (let k = 0; k < E.length; k++) if (E[k] === what.edge) { add(S[k * 6], S[k * 6 + 1], S[k * 6 + 2]); add(S[k * 6 + 3], S[k * 6 + 4], S[k * 6 + 5]); }
    for (const p of what.points || []) add(p[0], p[1], p[2]);
  } else if (what.tris) { for (const t of what.tris) tri(t); }
  else for (let t = 0; t < (I?.length || 0) / 3; t++) tri(t);
  return min[1] === Infinity ? null : { min, max };
}
/** A height that counts as lying on the plate: neither above nor below. */
export const ON_PLATE = 5e-5;

export function info(build, pick) {
  const M = pick.matrix || IDENT;
  const out = { kind: pick.kind, exact: !!build?.exact };
  if (pick.kind === 'curve') { out.length = pick.length ?? pick.pts.reduce((n, p, i) => (i ? n + V.len(V.sub(p, pick.pts[i - 1])) : 0), 0); out.p = pick.local; return out; }   // 0.14 MW.262: a kept motion path (world points)
  if (pick.kind === 'arc') {   // 0.15 MW.736: an arc of a section cut
    const a = pick.sect;
    return Object.assign(out, { exact: !!a.exact, p: W(M, pick.local), centre: W(M, a.c), r: a.r, axis: Wd(M, a.n), across: W(M, a.across), full: !!a.full });
  }
  if (isPointPick(pick)) {
    out.p = W(M, pick.local);
    if (pick.spot) out.face = faceInfo(build, pick);
    return out;
  }
  if (pick.kind === 'body') {
    const st = build.stats;
    Object.assign(out, { volume: st?.volume ?? null, area: st?.area ?? null });
    out.low = boundsOf(build.mesh, {}, M)?.min[1];
    return out;
  }
  if (pick.kind === 'edge') {
    const e = build.edges?.[pick.index];
    if (!e) throw new Error(tr('model.measure.edge_gone'));
    Object.assign(out, { type: e.type, length: e.len, a: W(M, e.a), b: W(M, e.b), p: W(M, e.at), name: e.key });
    out.low = boundsOf(build.mesh, { edge: pick.index, points: [e.a, e.b, e.at] }, M)?.min[1];
    if (e.type === 'line') out.dir = Wd(M, V.sub(e.b, e.a));
    if (e.type === 'circle') {
      const ci = circleOf(e, build, pick.index);
      if (ci) { out.centre = W(M, ci.c); out.r = ci.r; if (ci.n) out.axis = Wd(M, ci.n); out.full = V.len(V.sub(e.a, e.b)) < 1e-9 * Math.max(1, V.len(e.a)); }
      if (e.circ && ci) out.length = trueArc(e, out.full);   // MW.1574: the mesh kernel's len adds up chords
    }
    return out;
  }
  if (pick.kind === 'face') return faceInfo(build, pick);
  throw new Error('Unknown kind of pick.');   // i18n-ignore: picks are made by the app's own code
}

/** The length of a circle edge that carries its circle (mesh kernel: circ { c, n, r }): the sweep from a to b through at. */
function trueArc(e, full) {
  const { c, n, r } = e.circ;
  if (full) return 2 * Math.PI * r;
  const u = V.sub(e.a, c), v = V.cross(V.norm(n), u);
  const turn = (p) => { const d = V.sub(p, c), a = Math.atan2(V.dot(v, d), V.dot(u, d)); return a < 0 ? a + 2 * Math.PI : a; };
  const end = turn(e.b);
  return r * (turn(e.at) <= end ? end : 2 * Math.PI - end);
}

/** The sub-shape request the worker's exact distance takes. */
export function exactSub(pick) {
  if (isPointPick(pick)) return { kind: 'point', p: pick.local };
  if (pick.kind === 'body') return { kind: 'body' };
  return { kind: pick.kind, index: pick.index, ...(pick.at ? { at: pick.at } : {}) };
}

// ---------------------------------------------------------------- tessellated geometry for the fallback distance
/** { pts, segs, tris } in world coordinates for a pick. */
export function geometryOf(build, pick) {
  const M = pick.matrix || IDENT;
  if (isPointPick(pick)) return { pts: [W(M, pick.local)], segs: [], tris: [] };
  if (pick.kind === 'curve') return { pts: pick.pts, segs: pick.pts.slice(1).map((p, i) => [pick.pts[i], p]), tris: [] };   // 0.14 MW.262
  const m = build.mesh;
  if (pick.kind === 'edge') {
    const segs = [];
    for (let k = 0; k < m.segEdge.length; k++) if (m.segEdge[k] === pick.index) { const s = m.edgeSegs; segs.push([W(M, [s[k * 6], s[k * 6 + 1], s[k * 6 + 2]]), W(M, [s[k * 6 + 3], s[k * 6 + 4], s[k * 6 + 5]])]); }
    return { pts: segs.flatMap((s) => s), segs, tris: [] };
  }
  const tris = (pick.kind === 'body' ? Array.from({ length: m.indices.length / 3 }, (_, t) => t) : faceTris(build, pick)).map((t) => triPts(m, t).map((p) => W(M, p)));
  const segs = [], pts = [];
  for (const [a, b, c] of tris) { segs.push([a, b], [b, c], [c, a]); pts.push(a, b, c); }
  return { pts, segs, tris };
}

export function pointTri(p, [a, b, c]) {
  // closest point on a triangle (Ericson, Real-Time Collision Detection 5.1.5)
  const ab = V.sub(b, a), ac = V.sub(c, a), ap = V.sub(p, a);
  const d1 = V.dot(ab, ap), d2 = V.dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = V.sub(p, b), d3 = V.dot(ab, bp), d4 = V.dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return V.add(a, V.mul(ab, d1 / (d1 - d3)));
  const cp = V.sub(p, c), d5 = V.dot(ab, cp), d6 = V.dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return V.add(a, V.mul(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return V.add(b, V.mul(V.sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6))));
  const den = 1 / (va + vb + vc);
  return V.add(a, V.add(V.mul(ab, vb * den), V.mul(ac, vc * den)));
}

export function segSeg([p1, q1], [p2, q2]) {
  // closest points of two segments (Ericson 5.1.9)
  const d1 = V.sub(q1, p1), d2 = V.sub(q2, p2), r = V.sub(p1, p2);
  const a = V.dot(d1, d1), e = V.dot(d2, d2), f = V.dot(d2, r);
  let s, t;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  if (a <= 1e-18 && e <= 1e-18) return [p1, p2];
  if (a <= 1e-18) { s = 0; t = clamp(f / e); }
  else {
    const c = V.dot(d1, r);
    if (e <= 1e-18) { t = 0; s = clamp(-c / a); }
    else {
      const b = V.dot(d1, d2), den = a * e - b * b;
      s = den > 1e-18 ? clamp((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
    }
  }
  return [V.add(p1, V.mul(d1, s)), V.add(p2, V.mul(d2, t))];
}

/** Minimum distance between two tessellated pick geometries (exact for the facets, when they do not cross). */
export function meshDistance(A, B) {
  let best = { distance: Infinity, p1: null, p2: null };
  const take = (p, q) => { const d = V.len(V.sub(p, q)); if (d < best.distance) best = { distance: d, p1: p, p2: q }; };
  for (const p of A.pts) for (const q of B.pts) take(p, q);
  for (const p of A.pts) for (const t of B.tris) take(p, pointTri(p, t));
  for (const q of B.pts) for (const t of A.tris) take(pointTri(q, t), q);
  for (const p of A.pts) for (const s of B.segs) take(p, segSeg([p, p], s)[1]);
  for (const q of B.pts) for (const s of A.segs) take(segSeg(s, [q, q])[0], q);
  if (A.segs.length * B.segs.length <= 4e6) for (const s of A.segs) for (const u of B.segs) { const [p, q] = segSeg(s, u); take(p, q); }
  return best;
}

// ---------------------------------------------------------------- two picks
const deg = (r) => r * 180 / Math.PI;
const acosC = (x) => Math.acos(Math.max(-1, Math.min(1, x)));

/** A direction a pick stands for, for angles: { kind: 'plane'|'line', d }. */
function dirOf(inf) {
  if (inf.n) return { kind: 'plane', d: inf.n };
  if (inf.dir) return { kind: 'line', d: inf.dir };
  if (inf.axisLine) return { kind: 'line', d: inf.axisLine.d };
  if (inf.axis && inf.centre) return { kind: 'line', d: inf.axis };   // circle: its axis
  return null;
}
function centreLine(inf) {
  if (inf.axisLine) return inf.axisLine;
  if (inf.centre && inf.axis) return { o: inf.centre, d: inf.axis };
  return null;
}

/** 0.16 MW.1252: what of a pick is round → { c (on the axis), d (axis), r, at (the height the lines are drawn at) } or null. */
export function roundOf(inf) {
  const f = inf.face || inf;
  if (f.axisLine && f.r > 0) return { c: f.axisLine.o, d: f.axisLine.d, r: f.r, at: inf.face ? inf.p : f.p };
  if (f.centre && f.axis && f.r > 0) return { c: f.centre, d: f.axis, r: f.r, at: f.centre };
  return null;
}

/** 0.16 MW.1252: nearest, centre and farthest of two round things (see the header) → null | { skew: true } | { round }. */
export function roundPair(ia, ib) {
  const A = roundOf(ia), B = roundOf(ib);
  if (!A || !B) return null;
  if (Math.abs(Math.abs(V.dot(A.d, B.d)) - 1) >= 1e-9) return { skew: true };
  const n = A.d, flat = (p, o) => V.sub(p, V.mul(n, V.dot(V.sub(p, o), n)));
  const c1 = V.add(A.c, V.mul(n, V.dot(V.sub(A.at, A.c), n))), c2 = flat(B.c, c1);
  const r1 = A.r, r2 = B.r, tol = 1e-7 * Math.max(1, r1, r2);
  const w = V.sub(c2, c1);
  let d = V.len(w);
  let u;
  if (d > tol) u = V.mul(w, 1 / d);
  else {   // one centre: any direction square to the axis, the clicked spot's where there is one
    d = 0;
    u = flat(V.sub(A.at, c1), [0, 0, 0]);
    if (V.len(u) <= tol) u = V.cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
    u = V.norm(u);
  }
  const on = (c, k) => V.add(c, V.mul(u, k));
  let nearest, near;
  if (d >= r1 + r2 - tol) { nearest = d - r1 - r2; near = [on(c1, r1), on(c2, -r2)]; }
  else if (d <= Math.abs(r1 - r2) + tol) { nearest = Math.abs(r1 - r2) - d; const s = r1 >= r2 ? 1 : -1; near = [on(c1, s * r1), on(c2, s * r2)]; }
  else {
    const a = (d * d + r1 * r1 - r2 * r2) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
    const q = V.add(on(c1, a), V.mul(V.norm(V.cross(n, u)), h));
    nearest = 0; near = [q, q];
  }
  if (nearest < tol) nearest = 0;
  return { round: { nearest, centre: d, farthest: d + r1 + r2, d, p: { nearest: near, centre: [c1, c2], farthest: [on(c1, -r1), on(c2, r2)] } } };
}

export const MAINS = ['nearest', 'centre', 'farthest'];
/** The chosen main distance of a pair → { distance, p1, p2 } or null (not two round things). */
export function mainOf(res, main = 'nearest') {
  const r = res?.round;
  if (!r) return null;
  const k = MAINS.includes(main) ? main : 'nearest';
  return { distance: r[k], p1: r.p[k][0], p2: r.p[k][1] };
}

export function pair(A, B, ia, ib, exactDistance = null) {
  const out = {};
  if (isPointPick(A) && isPointPick(B)) Object.assign(out, { distance: V.len(V.sub(ib.p, ia.p)), p1: ia.p, p2: ib.p, method: 'exact' });
  else if (exactDistance) Object.assign(out, { distance: exactDistance.distance, p1: exactDistance.p1, p2: exactDistance.p2, method: 'exact', inside: exactDistance.inside });
  else if (A.geometry && B.geometry) {
    const d = meshDistance(A.geometry, B.geometry);
    Object.assign(out, d, { method: 'facets' });
  }
  if (out.p1) out.delta = V.sub(out.p2, out.p1);
  if (isPointPick(A) && isPointPick(B) && out.distance > 1e-9) out.axes = axisAngles(out.delta);
  const rp = roundPair(ia, ib);   // 0.16 MW.1252: before the spots give way to their faces, for the clicked heights
  if (rp) Object.assign(out, rp);
  if (rp?.round && isPointPick(A) && isPointPick(B)) out.spots = true;   // two clicked spots on round walls: their row is not the minimum
  else {
    const bare = (i) => (i.face || i).curved || (i.face || i).type === 'facets';
    if ((bare(ia) && (bare(ib) || roundOf(ib))) || (bare(ib) && roundOf(ia))) out.noAxis = true;
  }
  if (ia.face) ia = ia.face;   // a spot: angles and gaps are those of the faces under it
  if (ib.face) ib = ib.face;
  const da = dirOf(ia), db = dirOf(ib);
  if (da && db) {
    const c = V.dot(da.d, db.d);
    if (da.kind === 'plane' && db.kind === 'plane') out.angle = deg(acosC(c));
    else if (da.kind === 'line' && db.kind === 'line') out.angle = deg(acosC(Math.abs(c)));
    else out.angle = 90 - deg(acosC(Math.abs(c)));
  }
  // parallel planes: their gap; circles/holes: centre to centre (and axis to axis when parallel)
  if (da?.kind === 'plane' && db?.kind === 'plane' && Math.abs(Math.abs(V.dot(da.d, db.d)) - 1) < 1e-9) out.planeGap = Math.abs(V.dot(V.sub(ib.o, ia.o), da.d));
  if (ia.centre && ib.centre) out.centre = V.len(V.sub(ib.centre, ia.centre));
  const la = centreLine(ia), lb = centreLine(ib);
  if (la && lb && Math.abs(Math.abs(V.dot(la.d, lb.d)) - 1) < 1e-9) {
    const w = V.sub(lb.o, la.o);
    out.axisGap = V.len(V.sub(w, V.mul(la.d, V.dot(w, la.d))));
  } else if (la && lb && ia.type === 'cylinder' && ib.type === 'cylinder') {   // 0.16 MW.1516: two bores or shafts that cross: the shortest distance between their axes
    const n = V.cross(la.d, lb.d);
    out.axisGap = Math.abs(V.dot(V.sub(lb.o, la.o), n)) / V.len(n);
  }
  return out;
}

// ---------------------------------------------------------------- mass properties
/** Divergence theorem over a closed triangle mesh (part coordinates). */
export function meshMass(mesh) {
  const P = mesh.positions, I = mesh.indices;
  let vol = 0, area = 0;
  const s1 = [0, 0, 0];
  const C = [0, 0, 0, 0, 0, 0];   // ∫ xx yy zz xy yz xz
  for (let t = 0; t < I.length; t += 3) {
    const a = [P[I[t] * 3], P[I[t] * 3 + 1], P[I[t] * 3 + 2]], b = [P[I[t + 1] * 3], P[I[t + 1] * 3 + 1], P[I[t + 1] * 3 + 2]], c = [P[I[t + 2] * 3], P[I[t + 2] * 3 + 1], P[I[t + 2] * 3 + 2]];
    const v = V.dot(a, V.cross(b, c)) / 6;
    area += V.len(V.cross(V.sub(b, a), V.sub(c, a))) / 2;
    vol += v;
    const s = V.add(V.add(a, b), c);
    for (let k = 0; k < 3; k++) s1[k] += v * s[k] / 4;
    const q = (i, j) => v / 20 * (a[i] * a[j] + b[i] * b[j] + c[i] * c[j] + s[i] * s[j]);
    C[0] += q(0, 0); C[1] += q(1, 1); C[2] += q(2, 2); C[3] += q(0, 1); C[4] += q(1, 2); C[5] += q(0, 2);
  }
  const g = V.mul(s1, 1 / vol);
  // second moments about the centre, then the inertia tensor (density 1)
  const cxx = C[0] - vol * g[0] * g[0], cyy = C[1] - vol * g[1] * g[1], czz = C[2] - vol * g[2] * g[2];
  const cxy = C[3] - vol * g[0] * g[1], cyz = C[4] - vol * g[1] * g[2], cxz = C[5] - vol * g[0] * g[2];
  const tensor = [[cyy + czz, -cxy, -cxz], [-cxy, cxx + czz, -cyz], [-cxz, -cyz, cxx + cyy]];
  return { volume: vol, area, centre: g, tensor, exact: false };
}

/** Mass-weighted properties in world axes: { mass (g), volume, area, centre, tensor (g·mm²) }. */
export function placeMass(props, matrix, density) {
  const M = matrix || IDENT;
  const R = [[M[0], M[4], M[8]], [M[1], M[5], M[9]], [M[2], M[6], M[10]]];
  const k = density / 1000;
  const T = props.tensor;
  const RT = [0, 1, 2].map((i) => [0, 1, 2].map((j) => R[i][0] * T[0][j] + R[i][1] * T[1][j] + R[i][2] * T[2][j]));
  const tensor = [0, 1, 2].map((i) => [0, 1, 2].map((j) => k * (RT[i][0] * R[j][0] + RT[i][1] * R[j][1] + RT[i][2] * R[j][2])));
  return { mass: massOf(props.volume, density), volume: props.volume, area: props.area, centre: V.applyMat(M, props.centre), tensor, exact: !!props.exact };
}

export function combineMass(list) {
  const mass = list.reduce((s, x) => s + x.mass, 0);
  const centre = [0, 1, 2].map((k) => list.reduce((s, x) => s + x.mass * x.centre[k], 0) / (mass || 1));
  const tensor = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const x of list) {
    const d = V.sub(x.centre, centre), dd = V.dot(d, d);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) tensor[i][j] += x.tensor[i][j] + x.mass * ((i === j ? dd : 0) - d[i] * d[j]);
  }
  return { mass, volume: list.reduce((s, x) => s + x.volume, 0), area: list.reduce((s, x) => s + x.area, 0), centre, tensor, exact: list.every((x) => x.exact) };
}

/** Eigenvalues (ascending) and unit eigenvectors of a symmetric 3×3 (cyclic Jacobi). */
export function principal(T) {
  const a = T.map((r) => [...r]);
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    const off = Math.abs(a[0][1]) + Math.abs(a[0][2]) + Math.abs(a[1][2]);
    if (off < 1e-15 * (Math.abs(a[0][0]) + Math.abs(a[1][1]) + Math.abs(a[2][2]) + 1e-300)) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[p][q]) < 1e-300) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
      for (let k = 0; k < 3; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq; }
    }
  }
  const order = [0, 1, 2].sort((i, j) => a[i][i] - a[j][j]);
  return { moments: order.map((i) => a[i][i]), axes: order.map((i) => [v[0][i], v[1][i], v[2][i]]) };
}

// ---------------------------------------------------------------- presentation
const f = (v, dp = 4) => (v === null || v === undefined || !Number.isFinite(v) ? '' : String(Number(v.toFixed(dp))));
const P3 = (p) => `${f(p[0])}, ${f(p[1])}, ${f(p[2])}`;
/* MW.256: with units (drawing-units.js) that are inches, lengths, areas and volumes are written in inches; else as before. */
const words = (units) => {
  const w = wordsOf(units);
  if (!units?.both) return w;
  // 0.15 MW.736: inches and feet are followed by millimeters, everything else by inches. Coordinates in millimeters say
  // so here, or the figures in brackets would leave the first ones bare
  const bare = !units.unit || units.unit === 'mm' ? ' mm' : '';
  const o = wordsOf(DU.isInch(units) || units.unit === 'ft' ? null : { unit: 'in' });
  const len = (v) => { const a = w.len(v); return a && `${a} (${o.len(v)})`; };
  return { ...w, len, point: (p) => `${w.point(p)}${bare} (${o.point(p)})`, row: (label, v, text = len(v)) => w.row(label, v, text) };
};
const wordsOf = (units) => {
  const pl = Number.isInteger(units?.places) ? units.places : null;   // 0.15 MW.620: decimal places kept with the part's unit; set = padded (2.540)
  const g = (v, dp) => (pl === null ? f(v, dp) : Number.isFinite(v) ? v.toFixed(pl) : '');
  if (DU.isMetricPick(units)) {   // 0.15 MW.620: cm, m, ft or one's own; exact divisions (area and volume by their squares and cubes)
    const k = DU.perOf(units), dp = pl ?? (units.unit === 'm' ? 6 : 4), mark = ' ' + DU.markFor(units);
    const h = pl === null ? f : (v, d) => g(v, d);
    const len = (v) => (Number.isFinite(v) ? h(v / k, dp) + mark : '');
    return {
      u: units, len,
      point: (p) => p.map((c) => h(c / k, dp)).join(', ') + mark,
      area: (v) => h(v / (k * k), dp) + mark + '²',
      volume: (v) => h(v / (k * k * k), dp) + mark + '³',
      row: (label, v, text = len(v)) => [label, text],
    };
  }
  const u = DU.isInch(units) ? units : null;
  const frac = u?.style === 'fraction';
  const num = (v) => (frac ? DU.figure(v, u) : pl !== null ? (u.unit === 'ftin' ? DU.figure(v, u, { dec: pl }) : (v / 25.4).toFixed(pl)) : DU.figure(v, u, { dec: 4 }));
  const len = (v) => (!u ? g(v, 4) + ' mm' : !Number.isFinite(v) ? '' : frac ? num(v) : num(v) + (u.unit === 'ftin' ? '' : ' in'));
  return {
    u, len,
    point: (p) => (!u ? (pl === null ? P3(p) : p.map((c) => g(c, 4)).join(', ')) : p.map(num).join(', ') + (frac || u.unit === 'ftin' ? '' : ' in')),
    area: (v, dp) => (!u ? g(v, dp) + ' mm²' : g(v / (25.4 * 25.4), 4) + ' in²'),
    volume: (v, dp) => (!u ? g(v, dp) + ' mm³' : g(v / (25.4 * 25.4 * 25.4), 4) + ' in³'),
    /** a row, with what a fraction rounded away as a third entry */
    row: (label, v, text = len(v)) => { const r = u && DU.roundedFrom(v, u); return r ? [label, text, tr('draw.units.exact', r)] : [label, text]; },
  };
};
export const lengthWords = (mm, units = null) => words(units).len(mm);   // 0.14 MW.262
export const areaWords = (mm2, units = null) => words(units).area(mm2, 3);   // 0.14 MW.279
export const volumeWords = (mm3, units = null) => words(units).volume(mm3, 3);   // 0.16 MW.1021
const KIND = { spacecurve: 'model.measure.kind.spacecurve', arc: 'model.measure.kind.arc', spot: 'model.measure.kind.spot', curve: 'model.measure.kind.curve', vertex: 'model.measure.kind.vertex', midpoint: 'model.measure.kind.midpoint', center: 'model.measure.kind.center', point: 'model.measure.kind.point', edge: 'model.measure.kind.edge', face: 'model.measure.kind.face', body: 'model.measure.kind.body' };
export const kindLabel = (k) => (KIND[k] ? tr(KIND[k]) : k);

/** MW.653: the length of several picked edges together, as rows. */
export function totalRows(lengths, units = null) {
  return [words(units).row(tr('model.measure.row.total_length', { n: lengths.length }), lengths.reduce((s, v) => s + v, 0))];
}

/**
 * 0.16 MW.1574: Quick measure, the words of the labels beside selected edges. `edges`: info() of each edge (length, r, full).
 * One edge → { length, round?: { diameter } (a full circle) | { radius } (an arc) }; several → { each, total, count }, `each`
 * empty above QUICK_MAX (the total alone is shown). Millimeters are written to two places unless the part keeps its own.
 */
export const QUICK_MAX = 20;
export function quickWords(edges, units = null) {
  const mm = !units?.unit || units.unit === 'mm';
  const len = (v) => words(units).len(mm && !Number.isInteger(units?.places) ? Math.round(v * 100) / 100 : v);
  const one = (e) => {
    const out = { length: len(e.length) };
    if (e.r !== undefined) out.round = e.full ? { diameter: diameterText(len(2 * e.r)) } : { radius: tr('model.quick.radius', { v: len(e.r) }) };
    return out;
  };
  if (edges.length === 1) return one(edges[0]);
  const total = len(edges.reduce((s, e) => s + e.length, 0));
  return { each: edges.length > QUICK_MAX ? [] : edges.map(one), total: tr('model.quick.total', { count: edges.length, total }), count: edges.length };
}

/** Rows [label, value] for one pick's facts. */
export function infoRows(inf, units = null) {
  const r = [], w = words(units);
  // MW.1697: the Diameter row's label is the word; its value wears the sign
  const across = (d) => { const [label, text] = w.row(tr('model.measure.row.diameter'), d); return [label, diameterText(text, ' ')]; };
  if (inf.kind === 'arc') {   // 0.15 MW.736
    r.push([tr('model.measure.row.cut'), tr(inf.full ? 'model.measure.edge.circle' : 'model.measure.edge.arc')], w.row(tr('model.measure.row.radius'), inf.r), across(2 * inf.r),
      [tr('model.measure.row.centre'), w.point(inf.centre)], [tr('model.measure.row.across'), w.point(inf.across)]);
    if (!inf.exact) r.push([tr('model.measure.row.note'), tr('model.measure.cut_fitted')]);
  }
  if (inf.p && (POINTS.has(inf.kind))) {
    r.push(['X, Y, Z', w.point(inf.p)]);
    plateRow(r, w, inf.p[1]);
  }
  if (inf.face) r.push(...infoRows(inf.face, units));
  if (inf.kind === 'edge') {
    r.push([tr('model.measure.row.edge'), tr(inf.type === 'line' ? 'model.measure.edge.straight' : inf.type === 'circle' ? (inf.full ? 'model.measure.edge.circle' : 'model.measure.edge.arc') : 'model.measure.edge.curve')], w.row(tr('model.measure.row.length'), inf.length));
    if (inf.r !== undefined) r.push(w.row(tr('model.measure.row.radius'), inf.r), across(2 * inf.r), [tr('model.measure.row.centre'), w.point(inf.centre)]);
    if (inf.type === 'line' && inf.dir) r.push(...axisRows(axisAngles(inf.dir)));
  }
  if (inf.kind === 'face') {
    const fk = { plane: 'model.measure.face.plane', cylinder: 'model.measure.face.cylinder', cone: 'model.measure.face.cone', sphere: 'model.measure.face.sphere', torus: 'model.measure.face.torus', spline: 'model.measure.face.spline', facets: 'model.measure.face.facets', other: 'model.measure.face.other' }[inf.type];
    const ft = fk ? tr(fk) : inf.type;
    r.push([tr('model.measure.row.face'), ft], [tr('model.measure.row.area'), inf.exact ? w.area(inf.area) : w.u ? tr('draw.units.area_facets', { v: w.area(inf.area) }) : tr('model.measure.area_facets', { v: f(inf.area) })]);
    if (inf.n) r.push([tr('model.measure.row.normal'), P3(inf.n)]);
    if (inf.r !== undefined) r.push(w.row(tr('model.measure.row.radius'), inf.r), across(2 * inf.r));
    if (inf.loops) {   // 0.15 MW.736: round the outside and round each hole
      const say = (label, v, approx) => w.row(label, v, approx ? tr('draw.units.distance_facets', { v: w.len(v) }) : w.len(v));
      r.push(say(tr('model.measure.row.outer_boundary'), inf.loops.outer, inf.loops.outerApprox));
      inf.loops.inner.slice(0, 40).forEach((v, i) => r.push(say(tr('model.measure.row.inner_boundary', { n: i + 1 }), v, inf.loops.innerApprox[i])));
    }
  }
  if (inf.kind === 'curve') r.push(w.row(tr('model.measure.row.length'), inf.length));   // 0.14 MW.262
  if (inf.kind === 'body') r.push([tr('model.measure.row.volume'), w.volume(inf.volume, 3)], [tr('model.measure.row.area'), w.area(inf.area, 3)]);
  if (inf.low !== undefined) plateRow(r, w, inf.low);   // 0.15: a picked edge or body: its lowest point
  return r;
}

/** 0.15 MW.736: the plate is the floor the part stands on: the world's XZ plane (Y is up). No row for what lies on it. */
function plateRow(r, w, y) {
  if (Math.abs(y) >= ON_PLATE) r.push(w.row(tr(y > 0 ? 'model.measure.row.above_plate' : 'model.measure.row.below_plate'), Math.abs(y)));
}

/** 0.15: the words of the label that follows a selected edge or body; '' when it lies on the plate. */
export function plateWords(y, units = null) {
  if (y === undefined || !Number.isFinite(y) || Math.abs(y) < ON_PLATE) return '';
  return tr(y > 0 ? 'model.plate.above' : 'model.plate.below', { v: words(units).len(Math.abs(y)) });
}

/** 0.15 MW.736: the three rows of a line's angles to the axes. */
const axisRows = (a) => ['X', 'Y', 'Z'].map((axis, k) => [tr('model.measure.row.angle_to', { axis }), f(a[k], 4) + '°']);

export function pairRows(res, units = null) {
  const r = [], w = words(units);
  if (res.distance !== undefined) r.push(w.row(tr(res.spots ? 'model.measure.row.between_spots' : 'model.measure.row.min_distance'), res.distance, res.method !== 'facets' ? w.len(res.distance) : w.u || units?.both ? tr('draw.units.distance_facets', { v: w.len(res.distance) }) : tr('model.measure.distance_facets', { v: f(res.distance) })));
  if (res.delta) r.push(w.row('ΔX', res.delta[0]), w.row('ΔY', res.delta[1]), w.row('ΔZ', res.delta[2]));
  if (res.p1) r.push([tr('model.measure.row.closest'), tr('model.measure.closest_points', { a: w.point(res.p1), b: w.point(res.p2) })]);
  if (res.inside) r.push([tr('model.measure.row.note'), tr('model.measure.inside')]);
  if (res.faces !== undefined) r.push(w.row(tr('model.measure.row.between_faces'), res.faces.distance, res.faces.method === 'facets' ? tr('draw.units.distance_facets', { v: w.len(res.faces.distance) }) : w.len(res.faces.distance)));
  if (res.axes) r.push(...axisRows(res.axes));
  if (res.angle !== undefined) r.push([tr('model.measure.row.angle'), f(res.angle, 6) + '°']);
  if (res.planeGap !== undefined) r.push(w.row(tr('model.measure.row.plane_gap'), res.planeGap));
  if (res.round) r.push(w.row(tr('model.measure.row.nearest'), res.round.nearest));   // 0.16 MW.1252
  const centre = res.centre ?? res.round?.centre;   // two walls have no circle centres: between their axes
  if (centre !== undefined) r.push(w.row(tr('model.measure.row.centre_to_centre'), centre));
  if (res.axisGap !== undefined) r.push(w.row(tr('model.measure.row.axis_to_axis'), res.axisGap));
  if (res.round) r.push(w.row(tr('model.measure.row.farthest'), res.round.farthest));
  if (res.skew) r.push([tr('model.measure.row.note'), tr('model.measure.skew')]);
  if (res.noAxis) r.push([tr('model.measure.row.note'), tr('model.measure.no_axis')]);
  return r;
}

export function massRows(m, units = null) {   // mass and inertia stay in metric units, which are written beside them
  const w = words(units);
  const pr = principal(m.tensor);
  const kg = (v) => f(v / 1000, 3);   // g·mm² → kg·mm²
  const r = [];
  if (m.mass !== undefined) r.push([tr('model.measure.row.mass'), m.mass >= 1000 ? f(m.mass / 1000, 4) + ' kg' : f(m.mass, 3) + ' g']);
  r.push([tr('model.measure.row.volume'), w.volume(m.volume, 3)], [tr('model.measure.row.area'), w.area(m.area, 3)], [tr('model.measure.row.centre_of_mass'), w.point(m.centre)]);
  const unit = m.mass !== undefined ? ' kg·mm²' : ' mm⁵';
  const s = m.mass !== undefined ? kg : (v) => f(v, 3);
  // i18n-ignore: tensor component symbols
  r.push(['Ixx, Iyy, Izz', `${s(m.tensor[0][0])}, ${s(m.tensor[1][1])}, ${s(m.tensor[2][2])}${unit}`], ['Ixy, Iyz, Ixz', `${s(m.tensor[0][1])}, ${s(m.tensor[1][2])}, ${s(m.tensor[0][2])}${unit}`]);
  r.push([tr('model.measure.row.principal'), pr.moments.map(s).join(', ') + unit]);
  r.push([tr('model.measure.row.method'), tr(m.exact ? 'model.measure.method.exact' : 'model.measure.method.mesh')]);
  return r;
}

/** 0.14 MW.204: rows for a stability() result (stability.js): support area, height of the center of mass, tipping angle. */
export function stabilityRows(s, units = null) {
  const r = [], w = words(units);
  if (!s) return r;
  if (!s.unstable) r.push([tr('stab.row.area'), w.area(s.area, 3)]);
  r.push(w.row(tr('stab.row.height'), s.height));
  if (s.unstable) r.push([tr('stab.row.result'), tr('stab.rests_' + s.unstable)]);   // i18n-keys: stab.rests_line stab.rests_point
  else if (!s.inside) r.push([tr('stab.row.result'), tr('stab.falls')]);
  else r.push([tr('stab.row.angle'), s.tipAngle.toFixed(1) + '°'], [tr('stab.row.result'), tr('stab.tips')]);
  return r;
}

export const asText = (rows) => rows.map(([k, v]) => k + '\t' + v).join('\n');
