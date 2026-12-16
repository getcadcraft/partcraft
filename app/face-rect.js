/* SPDX-License-Identifier: Apache-2.0 */
/**
 * face-rect.js — 0.15 MW.741: the outline of a flat face, read from the body's facets (DOM-free; both kernels hand in a mesh).
 *
 *   flatRegion(mesh, frame, at)          → the connected flat area of the body lying in the frame's plane that holds `at` (in the plane's u, v),
 *                                          as { tris, loops } in u, v; null when there is none (or `at` is not given and there are several)
 *   rectangleOf(region)                  → { a, b, lo: [a, b], w, h, inner } when the face's outline is a rectangle, else { corners: n }
 *   fourCorners(mesh, frame, f, r, at)   → { points: [{ id, x, y }] } or { err: [message key, values] }: the four positions `f.cornerU`
 *                                          and `f.cornerV` in from the edges, refused when a mouth of radius r would break an edge,
 *                                          another opening or its neighbour
 *   covers(region, pts)                  → every point lies on the face
 *   boltCircle(mesh, frame, points, res) → 0.15 MW.844: { d, c } when the face in the frame's plane has a round outline and the points
 *                                          (u, v) all lie inside it at one distance from its middle, else null
 *
 * Positions are kept in 64-bit; the facets are 32-bit, so "in the plane" allows 0.001 mm.
 */
const EPS = 1e-3;
const R = (v) => String(+Number(v).toFixed(3));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function inTri(p, a, b, c, tol) {
  const side = (q, s) => ((s[0] - q[0]) * (p[1] - q[1]) - (s[1] - q[1]) * (p[0] - q[0])) / (Math.hypot(s[0] - q[0], s[1] - q[1]) || 1);
  const x = side(a, b), y = side(b, c), z = side(c, a);
  return (x >= -tol && y >= -tol && z >= -tol) || (x <= tol && y <= tol && z <= tol);
}
export const covers = (region, pts) => pts.every((p) => region.tris.some(([a, b, c]) => inTri(p, a, b, c, EPS)));

/** The flat areas in the plane: each a connected set of triangles with its boundary loops. */
function areas(mesh, frame) {
  const { positions: P, indices: I } = mesh;
  const uv = new Map(), ids = new Map(), keyOf = [];   // vertex index → welded id; id → [u, v]
  const vert = (i) => {
    if (keyOf[i] !== undefined) return keyOf[i];
    const q = [P[3 * i] - frame.o[0], P[3 * i + 1] - frame.o[1], P[3 * i + 2] - frame.o[2]];
    if (Math.abs(dot(q, frame.n)) > EPS) return (keyOf[i] = -1);
    const u = dot(q, frame.x), v = dot(q, frame.y), k = Math.round(u * 1e3) + ',' + Math.round(v * 1e3);
    let id = ids.get(k);
    if (id === undefined) { id = ids.size; ids.set(k, id); uv.set(id, [u, v]); }
    return (keyOf[i] = id);
  };
  const tris = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = vert(I[t]), b = vert(I[t + 1]), c = vert(I[t + 2]);
    if (a < 0 || b < 0 || c < 0 || a === b || b === c || a === c) continue;
    const A = uv.get(a), B = uv.get(b), C = uv.get(c);
    const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if (Math.abs(area) < 1e-12) continue;
    tris.push(area > 0 ? [a, b, c] : [a, c, b]);
  }
  const par = [...uv.keys()];
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (const [a, b, c] of tris) { par[find(a)] = find(b); par[find(b)] = find(c); }
  const groups = new Map();
  for (const tr of tris) { const g = find(tr[0]); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(tr); }
  return [...groups.values()].map((list) => {
    const edges = new Set();
    for (const [a, b, c] of list) for (const [x, y] of [[a, b], [b, c], [c, a]]) edges.add(x + '>' + y);
    const next = new Map();   // boundary edges: those whose reverse is not there (counter-clockwise triangles)
    for (const e of edges) { const [x, y] = e.split('>').map(Number); if (!edges.has(y + '>' + x)) { if (!next.has(x)) next.set(x, []); next.get(x).push(y); } }
    const loops = [];
    for (const [start, outs] of next) {
      while (outs.length) {
        const loop = [start];
        let at = outs.pop();
        while (at !== start && loop.length <= edges.size) { loop.push(at); const n = next.get(at); if (!n?.length) break; at = n.pop(); }
        loops.push(loop.map((i) => uv.get(i)));
      }
    }
    return { tris: list.map((tr) => tr.map((i) => uv.get(i))), loops };
  });
}

export function flatRegion(mesh, frame, at = null) {
  if (!mesh) return null;
  const all = areas(mesh, frame);
  if (at) { const hit = all.find((r) => covers(r, [at])); if (hit) return hit; }
  return all.length === 1 ? all[0] : null;
}

const signedArea = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/** A loop without the points that lie on a straight run. */
function corners(loop) {
  let l = loop;
  for (let again = true; again && l.length > 3;) {
    again = false;
    for (let i = 0; i < l.length; i++) {
      const a = l[(i + l.length - 1) % l.length], b = l[i], c = l[(i + 1) % l.length];
      const off = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1);
      if (off <= EPS) { l = [...l.slice(0, i), ...l.slice(i + 1)]; again = true; break; }
    }
  }
  return l;
}

export function rectangleOf(region) {
  const loops = region.loops.map((l) => ({ l, a: signedArea(l) })).sort((p, q) => Math.abs(q.a) - Math.abs(p.a));
  if (!loops.length) return { corners: 0 };
  const out = corners(loops[0].l);
  if (out.length !== 4) return { corners: out.length };
  const edge = (i) => { const d = [out[(i + 1) % 4][0] - out[i][0], out[(i + 1) % 4][1] - out[i][1]], n = Math.hypot(...d); return [d[0] / n, d[1] / n]; };
  for (let i = 0; i < 4; i++) { const p = edge(i), q = edge((i + 1) % 4); if (Math.abs(p[0] * q[0] + p[1] * q[1]) > 2e-4) return { corners: 4 }; }
  let a = edge(0);
  if (Math.abs(a[0]) < Math.abs(edge(1)[0])) a = edge(1);   // the edge nearest the face's own across direction
  if (a[0] < 0) a = [-a[0], -a[1]];
  const b = [-a[1], a[0]];
  const A = out.map((p) => p[0] * a[0] + p[1] * a[1]), B = out.map((p) => p[0] * b[0] + p[1] * b[1]);
  const lo = [Math.min(...A), Math.min(...B)];
  return { a, b, lo, w: Math.max(...A) - lo[0], h: Math.max(...B) - lo[1], inner: loops.slice(1).map((x) => x.l) };
}

function segDist(p, a, b) {
  const d = [b[0] - a[0], b[1] - a[1]], l2 = d[0] * d[0] + d[1] * d[1];
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1]);
}

/** The circle a loop's corners lie on, or null. `res` = the part's circle resolution: a coarser polygon is not a round outline. */
function roundOf(loop, res) {
  const l = corners(loop), n = l.length, sides = Math.min(res || 64, 16);
  if (n < sides) return null;
  const mx = l.reduce((s, p) => s + p[0], 0) / n, my = l.reduce((s, p) => s + p[1], 0) / n;
  let uu = 0, vv = 0, uv = 0, a = 0, b = 0;   // least squares circle, about the points' mean
  for (const p of l) {
    const u = p[0] - mx, v = p[1] - my, q = u * u + v * v;
    uu += u * u; vv += v * v; uv += u * v; a += u * q; b += v * q;
  }
  const det = uu * vv - uv * uv;
  if (!(det > 0)) return null;
  const c = [mx + (a * vv - b * uv) / (2 * det), my + (b * uu - a * uv) / (2 * det)];
  const dist = l.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])), r = dist.reduce((s, x) => s + x, 0) / n;
  if (dist.some((x) => Math.abs(x - r) > Math.max(2 * EPS, r * 1e-6))) return null;
  const maxStep = 1.05 * 2 * Math.PI / sides;   // no flat or notch: the corners go all the way round
  for (let i = 0; i < n; i++) {
    const p = l[i], q = l[(i + 1) % n];
    if (2 * Math.asin(Math.min(1, Math.hypot(q[0] - p[0], q[1] - p[1]) / (2 * r))) > maxStep) return null;
  }
  return { c, r };
}

export function boltCircle(mesh, frame, points, res) {
  if (!mesh || !frame || !(points?.length >= 2)) return null;
  let best = null;
  for (const region of areas(mesh, frame)) {
    const outer = region.loops.map((l) => ({ l, a: Math.abs(signedArea(l)) })).sort((p, q) => q.a - p.a)[0];
    const round = outer && roundOf(outer.l, res);
    if (!round || (best && round.r >= best.r)) continue;
    if (points.every((p) => Math.hypot(p[0] - round.c[0], p[1] - round.c[1]) < round.r)) best = round;
  }
  if (!best) return null;
  const dist = points.map((p) => Math.hypot(p[0] - best.c[0], p[1] - best.c[1])), mean = dist.reduce((s, x) => s + x, 0) / dist.length;
  if (!(mean > 0.01) || dist.some((x) => Math.abs(x - mean) > 2 * EPS)) return null;
  return { d: 2 * mean, c: best.c };
}

export function fourCorners(mesh, frame, f, r, at = null) {
  const du = f.cornerU, dv = f.cornerV;
  if (!(du > 0 && dv > 0)) return { err: ['corners.err.positive'] };
  const region = flatRegion(mesh, frame, at);
  if (!region) return { err: ['corners.err.face'] };
  const q = rectangleOf(region);
  if (!q.a) return { err: ['corners.err.not_rect', { n: q.corners }] };
  if (!(du > r + 1e-6 && dv > r + 1e-6)) return { err: ['corners.err.edge', { r: R(r) }] };
  if (!(q.w - 2 * du > 2 * r + 1e-6 && q.h - 2 * dv > 2 * r + 1e-6)) return { err: ['corners.err.overlap', { w: R(q.w), h: R(q.h) }] };
  const points = [[du, dv], [q.w - du, dv], [q.w - du, q.h - dv], [du, q.h - dv]].map(([s, t], i) => ({
    id: 'c' + (i + 1), x: q.a[0] * (q.lo[0] + s) + q.b[0] * (q.lo[1] + t), y: q.a[1] * (q.lo[0] + s) + q.b[1] * (q.lo[1] + t),
  }));
  for (const p of points) {
    const c = [p.x, p.y];
    if (!covers(region, [c]) || q.inner.some((l) => l.some((a, i) => segDist(c, a, l[(i + 1) % l.length]) < r - EPS))) return { err: ['corners.err.cut'] };
  }
  return { points };
}
