/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: identifiers and maths only; messages go through t() in emboss-free-mesh.js. */
/**
 * emboss-free.js — MW.944: the Emboss map for a free-form face (DOM-free, 64-bit maths; Node tests read it).
 * A geodesic polar map from a point of the face: a pattern point at (u, v) mm goes to the end of the straightest path on the face that leaves the
 * point in the direction (u, v) and is hypot(u, v) long, walked triangle by triangle (at an edge the path keeps its angle with the edge, as if the
 * two triangles were unfolded flat). Distances and directions from the point are kept; other lengths stretch where the face curves both ways.
 * Heights go along the face's smooth normal (the angle-weighted vertex normals, interpolated), so the raised top stays one piece across the facets.
 */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** The triangles of one face as a walkable surface. verts: [[x, y, z]]; tris: [[i, j, k]] counter-clockwise seen from outside. */
export function faceSurface(verts, tris) {
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of verts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  const size = Math.max(1e-9, len(sub(hi, lo)));
  // points closer than a millionth of the face are one point, so no triangle of no size stands in a path's way
  const weld = 1e-6 * size, grid = new Map(), id = new Int32Array(verts.length), V = [];
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i], c = p.map((x) => Math.floor(x / weld));
    let found = -1;
    for (let a = -1; a <= 1 && found < 0; a++) for (let b = -1; b <= 1 && found < 0; b++) for (let d = -1; d <= 1 && found < 0; d++) {
      for (const j of grid.get((c[0] + a) + ',' + (c[1] + b) + ',' + (c[2] + d)) || []) if (len(sub(V[j], p)) <= weld) { found = j; break; }
    }
    if (found < 0) { found = V.length; V.push(p); const key = c.join(','); (grid.get(key) || grid.set(key, []).get(key)).push(found); }
    id[i] = found;
  }
  const T = [], N = [], nv = V.map(() => [0, 0, 0]);
  for (const tri of tris) {
    const q = tri.map((i) => id[i]);
    if (q[0] === q[1] || q[1] === q[2] || q[0] === q[2]) continue;
    const c = cross(sub(V[q[1]], V[q[0]]), sub(V[q[2]], V[q[0]]));
    if (!(len(c) > 1e-14 * size * size)) continue;
    const n = unit(c);
    T.push(q); N.push(n);
    for (let k = 0; k < 3; k++) {
      const a = unit(sub(V[q[(k + 1) % 3]], V[q[k]])), b = unit(sub(V[q[(k + 2) % 3]], V[q[k]])), w = Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
      for (let j = 0; j < 3; j++) nv[q[k]][j] += w * n[j];
    }
  }
  const edges = new Map(), key = (a, b) => (a < b ? a + ',' + b : b + ',' + a);
  const adj = T.map(() => [-1, -1, -1]);   // adj[t][k]: the triangle across the edge from corner k to corner k+1
  T.forEach((q, t) => { for (let k = 0; k < 3; k++) { const e = key(q[k], q[(k + 1) % 3]), o = edges.get(e); if (o) { adj[t][k] = o[0]; adj[o[0]][o[1]] = t; } else edges.set(e, [t, k]); } });
  const spans = [...edges.keys()].map((e) => { const [a, b] = e.split(',').map(Number); return len(sub(V[a], V[b])); }).sort((a, b) => a - b);
  return { V, T, N, vn: nv.map(unit), adj, size, edge: spans[spans.length >> 1] || size };
}

/** Barycentric coordinates of a point in triangle t's plane. */
function bary(S, t, p) {
  const [a, b, c] = S.T[t].map((i) => S.V[i]), n = S.N[t];
  const area = dot(cross(sub(b, a), sub(c, a)), n);
  const wa = dot(cross(sub(b, p), sub(c, p)), n) / area, wb = dot(cross(sub(c, p), sub(a, p)), n) / area;
  return [wa, wb, 1 - wa - wb];
}
/** The smooth normal at a point of triangle t. */
export function normalAt(S, t, p) {
  const w = bary(S, t, p).map((x) => Math.max(0, x)), q = S.T[t];
  return unit(add(add(mul(S.vn[q[0]], w[0]), mul(S.vn[q[1]], w[1])), mul(S.vn[q[2]], w[2])));
}

/** The point of triangle (a, b, c) nearest p (by the regions of its corners, edges and inside). */
function nearestOnTri(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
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
  const s = 1 / (va + vb + vc);
  return add(add(a, mul(ab, vb * s)), mul(ac, vc * s));
}
/** The point of the face nearest p: { t, p, dist }. */
export function nearestSpot(S, p) {
  let best = null;
  for (let t = 0; t < S.T.length; t++) {
    const q = nearestOnTri(p, ...S.T[t].map((i) => S.V[i])), d = len(sub(p, q));
    if (!best || d < best.dist) best = { t, p: q, dist: d };
  }
  return best;
}
/** Where the line p + lambda n meets the face (the meeting nearest p); when it misses, the point of the face nearest the line's closest vertex. */
export function lineSpot(S, p, n) {
  n = unit(n);
  let best = null;
  for (let t = 0; t < S.T.length; t++) {
    const fn = S.N[t], den = dot(fn, n);
    if (Math.abs(den) < 1e-9) continue;
    const lam = dot(fn, sub(S.V[S.T[t][0]], p)) / den, q = add(p, mul(n, lam));
    if (bary(S, t, q).every((w) => w >= -1e-9) && (!best || Math.abs(lam) < best.lam)) best = { t, p: q, lam: Math.abs(lam) };
  }
  if (best) return best;
  let v = S.V[0], vd = Infinity;
  for (const q of S.V) { const d = len(cross(sub(q, p), n)); if (d < vd) { vd = d; v = q; } }
  return nearestSpot(S, v);
}

/** The pattern's axes at a spot, seen from outside: ey is "up" (world +Y laid into the face; on a level face, the top view's up), ex = ey x n. */
export function spotAxes(S, spot) {
  const n = normalAt(S, spot.t, spot.p), lay = (a) => sub(a, mul(n, dot(a, n)));
  let ey = lay([0, 1, 0]);
  if (len(ey) < 0.3) ey = lay([0, 0, n[1] > 0 ? -1 : 1]);
  ey = unit(ey);
  return { n, ex: unit(cross(ey, n)), ey };
}

/** d turned by the smallest rotation that takes the unit vector a to the unit vector b. */
function carry(d, a, b) {
  const k = cross(a, b), c = dot(a, b);
  if (c < -0.999999) return d;
  return add(add(mul(d, c), cross(k, d)), mul(k, dot(k, d) / (1 + c)));
}

/** Walk `length` mm straight along the face from a spot in the direction `dir` (unit, in the start triangle's plane). Returns { t, p }, or null when
 *  the path leaves the face. */
export function walk(S, spot, dir, length) {
  let t = spot.t, p = spot.p, d = dir, left = length, came = -1;
  for (let step = 0; step < 100000; step++) {
    const q = S.T[t], n = S.N[t];
    let best = Infinity, edge = -1;
    for (let k = 0; k < 3; k++) {
      if (k === came) continue;
      const a = S.V[q[k]], out = unit(cross(sub(S.V[q[(k + 1) % 3]], a), n)), speed = dot(d, out);
      if (speed <= 1e-12) continue;
      const s = Math.max(0, dot(sub(a, p), out) / speed);
      if (s < best) { best = s; edge = k; }
    }
    if (edge < 0) {   // heading back out through the edge it came in by (a corner): leave by that edge
      if (came < 0) return null;
      came = -1; continue;
    }
    if (best >= left) return { t, p: add(p, mul(d, left)) };
    p = add(p, mul(d, best)); left -= best;
    const next = S.adj[t][edge];
    if (next < 0) return left <= 1e-7 * S.size ? { t, p } : null;
    // unfold: the part of d along the edge stays, the part across it goes on into the next triangle
    const a = S.V[q[edge]], e = unit(sub(S.V[q[(edge + 1) % 3]], a)), m = unit(cross(e, n)), m2 = unit(cross(e, S.N[next]));
    d = unit(add(mul(e, dot(d, e)), mul(m2, dot(d, m))));
    came = S.adj[next].indexOf(t);
    t = next;
  }
  return null;
}

/** The map of a face from a spot: at(u, v, h) → [x, y, z] (h along the smooth normal), or null off the face; `lost` counts points off the face. */
export function geodesicMap(S, spot) {
  const axes = spotAxes(S, spot), n0 = S.N[spot.t];
  const ex = unit(carry(axes.ex, axes.n, n0)), ey = unit(cross(n0, ex));
  const memo = new Map(), map = { axes, lost: 0 };
  map.on = (u, v) => {
    const key = u + ',' + v;
    let r = memo.get(key);
    if (r === undefined) {
      const l = Math.hypot(u, v), end = l > 0 ? walk(S, spot, add(mul(ex, u / l), mul(ey, v / l)), l) : spot;
      r = end ? { p: end.p, n: normalAt(S, end.t, end.p) } : null;
      memo.set(key, r);
    }
    return r;
  };
  map.at = (u, v, h) => { const r = map.on(u, v); if (!r) { map.lost++; return null; } return add(r.p, mul(r.n, h)); };
  return map;
}

/** How much the map stretches at the given plane points: { pct (the largest change of a length in any direction, %), folded, lost }.
 *  d is the step of the differences (mm). */
export function mapStretch(map, points, d) {
  let worst = 0, folded = false, lost = false;
  for (const [u, v] of points) {
    const a = map.on(u + d, v), b = map.on(u - d, v), c = map.on(u, v + d), e = map.on(u, v - d), o = map.on(u, v);
    if (!a || !b || !c || !e || !o) { lost = lost || !o; continue; }
    const xu = mul(sub(a.p, b.p), 1 / (2 * d)), xv = mul(sub(c.p, e.p), 1 / (2 * d));
    if (dot(cross(xu, xv), o.n) <= 0.05) folded = true;
    const g11 = dot(xu, xu), g22 = dot(xv, xv), g12 = dot(xu, xv), mean = (g11 + g22) / 2, dev = Math.hypot((g11 - g22) / 2, g12);
    for (const s of [Math.sqrt(mean + dev), Math.sqrt(Math.max(0, mean - dev))]) worst = Math.max(worst, Math.abs(s - 1));
  }
  return { pct: worst * 100, folded, lost };
}

/** True when two pattern points that are apart in the plane land on (nearly) one place on the face: the pattern overlaps itself. */
export function mapOverlaps(map, points, apart) {
  const cells = new Map();
  for (const [u, v] of points) {
    const r = map.on(u, v);
    if (!r) continue;
    const c = r.p.map((x) => Math.floor(x / apart));
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) {
      for (const q of cells.get((c[0] + a) + ',' + (c[1] + b) + ',' + (c[2] + e)) || []) {
        const flat = Math.hypot(q.u - u, q.v - v), real = len(sub(q.p, r.p));
        if (flat > 3 * apart && real < 0.5 * apart) return true;
      }
    }
    const k = c.join(',');
    (cells.get(k) || cells.set(k, []).get(k)).push({ u, v, p: r.p });
  }
  return false;
}
