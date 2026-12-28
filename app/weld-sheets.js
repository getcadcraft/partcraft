/* SPDX-License-Identifier: Apache-2.0 */
/**
 * weld-sheets.js — projection welds on sheets of any shape (MW.1521, DOM-free). weld-joints.js and krn-build.js use it; spot
 * and seam welds do not.
 *
 * A body as in weld-joints.js: { id, tris, faces: [{ name, tris, flat, n, o, ball: { c, r } | null, round, surf (the face's
 * exact NURBS surface) }] }. Triangles only say where to look: every point and normal is then taken from the exact face.
 *
 *   sheetOverlaps  the pairs of faces of two bodies that lie on one another somewhere (opposed normals within 10 degrees, at
 *                  most `gap` apart)
 *   sheetContact   one sketch point dropped along the sketch normal onto such a pair
 *   shapedTopo     a weld whose two ends follow the sheets: each end is the sheet's contact face moved `depth` into the sheet,
 *                  as flat triangles; the side stays square to the axis
 */
import { closestPoint, normal as surfNormal } from './nurbs/surface.js';

export const SHEET_ANGLE = 10;   // degrees: how far from opposed the two faces' normals may be
const COS = Math.cos(SHEET_ANGLE * Math.PI / 180);
const INTO = 0.05;   // mm: how far two faces may reach into each other and still count as touching
const TOL = 1e-3;

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => mul(a, 1 / (len(a) || 1));

/** The triangles of a face with their boxes, unit normals and areas (worked out once). */
function info(F) {
  if (F.info) return F.info;
  const tris = [], mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const t of F.tris) {
    const c = cross(sub(t[1], t[0]), sub(t[2], t[0])), l = len(c);
    if (!(l > 1e-12)) continue;
    tris.push({ t, n: mul(c, 1 / l), area: l / 2 });
    for (const p of t) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); }
  }
  return (F.info = { tris, mn, mx, area: tris.reduce((s, x) => s + x.area, 0), size: tris.length ? len(sub(mx, mn)) : 0 });
}
/** How far a mesh triangle may lie from its exact face (generous: it only says where to look; near a pole the mesh sags most). */
const slack = (F) => Math.max(1, 1e-2 * info(F).size);

/** Where the line p + t·d (both ways) meets the triangle: t, or null. */
function lineHit(p, d, [a, b, c]) {
  const e1 = sub(b, a), e2 = sub(c, a), pv = cross(d, e2), det = dot(e1, pv);
  if (Math.abs(det) < 1e-12) return null;
  const tv = sub(p, a), u = dot(tv, pv) / det;
  if (u < -1e-7 || u > 1 + 1e-7) return null;
  const qv = cross(tv, e1), v = dot(d, qv) / det;
  if (v < -1e-7 || u + v > 1 + 1e-7) return null;
  return dot(e2, qv) / det;
}
/** Every place the line meets the face's triangles: [{ t, n }]. */
function faceHits(F, p, d) {
  const I = info(F), out = [];
  // the box first: a face the line passes by costs nothing
  let lo = -Infinity, hi = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-12) { if (p[k] < I.mn[k] - 1e-6 || p[k] > I.mx[k] + 1e-6) return out; continue; }
    const x = (I.mn[k] - 1e-6 - p[k]) / d[k], y = (I.mx[k] + 1e-6 - p[k]) / d[k];
    lo = Math.max(lo, Math.min(x, y)); hi = Math.min(hi, Math.max(x, y));
  }
  if (lo > hi) return out;
  for (const x of I.tris) { const t = lineHit(p, d, x.t); if (t !== null) out.push({ t, n: x.n }); }
  return out;
}

/** The exact point of the face nearest p and the normal out of the solid there: { p, n }. `memo`: keeps the last place on a free surface. */
export function footOn(F, p, memo) {
  if (F.flat) return { p: sub(p, mul(F.n, dot(F.n, sub(p, F.o)))), n: F.n };
  const I = info(F);
  if (F.ball || F.round) {
    const R = F.ball || F.round, from = F.ball ? F.ball.c : add(F.round.o, mul(F.round.d, dot(sub(p, F.round.o), F.round.d)));
    const way = norm(sub(p, from));
    if (R.out === undefined) { const t = I.tris[0]; R.out = dot(t.n, sub(t.t[0], F.ball ? from : add(F.round.o, mul(F.round.d, dot(sub(t.t[0], F.round.o), F.round.d))))) > 0; }
    return { p: add(from, mul(way, R.r)), n: R.out ? way : mul(way, -1) };
  }
  if (F.surf) {
    if (F.flip === undefined) {
      const t = I.tris.reduce((m, x) => (x.area > m.area ? x : m)), mid = mul(add(add(t.t[0], t.t[1]), t.t[2]), 1 / 3), c = closestPoint(F.surf, mid);
      F.flip = dot(surfNormal(F.surf, c.u, c.v), t.n) < 0 ? -1 : 1;
    }
    const uv0 = memo?.get(F);
    let c = closestPoint(F.surf, p, uv0 ? { uv0 } : {});
    if (uv0 && c.d > 2 * len(sub(p, memo.at)) + 1) c = closestPoint(F.surf, p);
    if (memo) { memo.set(F, [c.u, c.v]); memo.at = p; }
    return { p: c.point, n: mul(surfNormal(F.surf, c.u, c.v), F.flip) };
  }
  // no exact surface: the nearest triangle's plane, its normal smoothed over the triangles around
  let best = null, bd = Infinity;
  for (const x of I.tris) { const d = len(sub(p, mul(add(add(x.t[0], x.t[1]), x.t[2]), 1 / 3))); if (d < bd) { bd = d; best = x; } }
  let n = [0, 0, 0];
  for (const x of I.tris) if (dot(x.n, best.n) > 0.9 && len(sub(p, mul(add(add(x.t[0], x.t[1]), x.t[2]), 1 / 3))) <= bd + 5) n = add(n, mul(x.n, x.area));
  n = norm(n);
  return { p: sub(p, mul(best.n, dot(best.n, sub(p, best.t[0])))), n };
}

/** Where the line p + t·d meets the exact face, starting from the mesh's t: { t, p, n } or null. */
function meet(F, p, d, t, memo) {
  let q = add(p, mul(d, t));
  for (let i = 0; i < 20; i++) {
    const f = footOn(F, q, memo), k = dot(f.n, d);
    if (Math.abs(k) < 0.05) return null;
    const step = dot(f.n, sub(f.p, q)) / k;
    t += step; q = add(p, mul(d, t));
    if (Math.abs(step) < 1e-9) return { t, p: q, n: f.n };
  }
  const f = footOn(F, q, memo);
  return len(sub(f.p, q)) < 1e-3 ? { t, p: q, n: f.n } : null;
}

/** From the exact point q of one face (normal n, out of its solid): the other face straight ahead, or null. → { t, p, n } */
function across(G, q, n, gap, memo) {
  const pad = slack(G);
  let best = null;
  for (const h of faceHits(G, q, n)) if (h.t > -pad && h.t < gap + pad && dot(h.n, n) < -0.7 && (best === null || Math.abs(h.t) < Math.abs(best))) best = h.t;
  if (best === null) return null;
  const m = meet(G, q, n, best, memo);
  return m && m.t >= -INTO && m.t <= gap + TOL ? m : null;
}

/** Points spread over a face, on its triangles, about `step` apart (a fine mesh: every few triangles): { p, n (the triangle's) }. */
function* samples(F, step) {
  const { tris } = info(F), stride = Math.max(1, Math.floor(tris.length / 150));
  for (let at = 0; at < tris.length; at += stride) {
    const { t: [a, b, c], n } = tris[at], k = Math.min(8, Math.max(1, Math.ceil(Math.max(len(sub(b, a)), len(sub(c, b)), len(sub(a, c))) / step)));
    for (let i = 0; i < k; i++) for (let j = 0; j < k - i; j++) {
      const u = (i + 1 / 3) / k, v = (j + 1 / 3) / k;
      yield { p: add(a, add(mul(sub(b, a), u), mul(sub(c, a), v))), n };
    }
  }
}

function liesOn(Fa, Fb, gap) {
  const [S, T] = info(Fa).area <= info(Fb).area ? [Fa, Fb] : [Fb, Fa];
  const s = info(S), t = info(T), pad = slack(S) + slack(T) + gap;
  if (!s.tris.length || !t.tris.length) return false;
  for (let k = 0; k < 3; k++) if (s.mn[k] > t.mx[k] + pad || t.mn[k] > s.mx[k] + pad) return false;
  const memo = new Map();
  let tried = 0;
  for (const x of samples(S, Math.max(0.5, Math.sqrt(s.area / 100)))) {
    // the mesh first (cheap); the exact faces only where it says the other face may be there
    if (!faceHits(T, x.p, x.n).some((h) => Math.abs(h.t) <= pad && dot(h.n, x.n) < -0.7)) continue;
    const tri = footOn(S, x.p, memo), m = across(T, tri.p, tri.n, gap, memo);
    if (m && dot(m.n, tri.n) <= -COS) return true;
    if (++tried >= 60) break;   // the meshes lie close but the faces never touch
  }
  return false;
}

/**
 * The overlaps of the bodies that no lap edge is needed for → [{ key, bodies: [a, b], faces, sheet: { A, B } }], keys as
 * weld-joints.overlapKey builds them. `skip`: the keys found already. `most`: how many to list at most.
 */
export function sheetOverlaps(bodies, { gap = 0.5, skip = new Set(), most = 200 } = {}) {
  const out = [];
  // bodies whose boxes are apart are not looked at face by face
  const boxes = bodies.map((b) => ({ mn: [0, 1, 2].map((k) => Math.min(...b.faces.map((F) => info(F).mn[k]))), mx: [0, 1, 2].map((k) => Math.max(...b.faces.map((F) => info(F).mx[k]))), pad: gap + 2 * Math.max(...b.faces.map(slack)) }));
  const apart = (a, b) => [0, 1, 2].some((k) => a.mn[k] > b.mx[k] + a.pad || b.mn[k] > a.mx[k] + a.pad);
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      if (apart(boxes[i], boxes[j])) continue;
      for (const Fa of bodies[i].faces) {
        for (const Fb of bodies[j].faces) {
          const key = `overlap|${bodies[i].id}|${Fa.name}|${bodies[j].id}|${Fb.name}`;
          if (skip.has(key) || out.length >= most || !liesOn(Fa, Fb, gap)) continue;
          out.push({ key, bodies: [bodies[i].id, bodies[j].id], faces: [Fa.name, Fb.name], sheet: { A: Fa, B: Fb } });
        }
      }
    }
  }
  return out;
}

/** How thick the body is behind the exact point p, going `into` (from the contact face to the sheet's other face), or null. */
export function sheetDepth(body, p, into) {
  const found = [];
  for (const F of body.faces) for (const h of faceHits(F, p, into)) if (dot(h.n, into) > 0.3 && h.t > -slack(F)) found.push({ F, t: h.t });
  found.sort((a, b) => a.t - b.t);
  for (const { F, t } of found) { const m = meet(F, p, into, t); if (m && m.t > 1e-3) return m.t; }
  return null;
}

/**
 * The point p dropped along `way` (the sketch normal) onto the nearer face of one overlap from sheetOverlaps.
 * → { at (on the first sheet), n (towards the second), far, gap, ta, tb, A, B (the faces) } | { bent: true } | null.
 */
export function sheetContact(o, p, way, gap, byId) {
  const { A, B } = o.sheet, d = norm(way), memo = new Map(), hits = [];
  for (const F of [A, B]) for (const h of faceHits(F, p, d)) hits.push({ F, t: h.t });
  hits.sort((x, y) => Math.abs(x.t) - Math.abs(y.t));
  let X = null, q = null;
  for (const h of hits) { const m = meet(h.F, p, d, h.t, memo); if (m) { X = h.F; q = m; break; } }
  if (!q) return null;
  const Y = X === A ? B : A, other = across(Y, q.p, q.n, gap, memo);
  if (!other) {
    // is the other sheet there at all, only turned away or too far?
    const wide = across(Y, q.p, q.n, gap + slack(Y), memo);
    return wide && dot(wide.n, q.n) > -COS ? { bent: true } : null;
  }
  if (dot(other.n, q.n) > -COS) return { bent: true };
  const at = X === A ? q.p : other.p, n = X === A ? q.n : mul(q.n, -1), far = Math.abs(q.t);
  const to = X === A ? other.p : q.p;
  const ta = sheetDepth(byId.get(o.bodies[0]), at, mul(n, -1)), tb = sheetDepth(byId.get(o.bodies[1]), to, n);
  if (ta === null || tb === null) return null;
  return { at, n, far, gap: dot(sub(to, at), n), ta, tb, A, B };
}

// ---------------------------------------------------------------- the weld with shaped ends
const AROUND = 32, RINGS = 8;

/** The outline of a weld in its own plane, counter-clockwise, the same number of points for the hole of a ring. */
function outlines({ shape, diameter, ringWidth, length, width }) {
  const circle = (r) => Array.from({ length: AROUND }, (_, i) => [r * Math.cos(2 * Math.PI * i / AROUND), r * Math.sin(2 * Math.PI * i / AROUND)]);
  if (shape === 'oval' && length - width > 1e-6) {
    const h = (length - width) / 2, r = width / 2, k = AROUND / 2, line = Math.max(2, Math.ceil((length - width) / (Math.PI * r / k))), out = [];
    for (let i = 0; i < line; i++) out.push([-h + 2 * h * i / line, -r]);
    for (let i = 0; i < k; i++) { const a = -Math.PI / 2 + Math.PI * i / k; out.push([h + r * Math.cos(a), r * Math.sin(a)]); }
    for (let i = 0; i < line; i++) out.push([h - 2 * h * i / line, r]);
    for (let i = 0; i < k; i++) { const a = Math.PI / 2 + Math.PI * i / k; out.push([-h + r * Math.cos(a), r * Math.sin(a)]); }
    return { outer: out, hole: null };
  }
  const R = (shape === 'oval' ? width : diameter) / 2;
  return { outer: circle(R), hole: shape === 'ring' ? circle(diameter / 2 - ringWidth) : null };
}

/**
 * The height t along the weld's axis where the line (q + t·n) is `depth` inside the sheet of `end` = { body, face, depth }.
 * The face met may be a neighbor of the contact face (a sheet in several faces): the one the line meets is used.
 */
function endAt(end, q, n, side, start, memo) {
  let F = end.face, best = null;
  const out = mul(n, side);   // the normal of the contact face points this way
  for (const G of end.body.faces) for (const h of faceHits(G, q, n)) {
    const off = Math.abs(h.t - start);
    if (dot(h.n, out) > 0.7 && off < (best === null ? slack(G) + 1 : best)) { best = off; F = G; }
  }
  let t = start;
  for (let i = 0; i < 40; i++) {
    const p = add(q, mul(n, t)), f = footOn(F, p, memo), k = dot(f.n, n);
    if (Math.abs(k) < 0.2) return null;
    const step = (dot(f.n, sub(p, f.p)) + end.depth) / k;
    t -= step;
    if (Math.abs(step) < 1e-8) return t;
  }
  return t;
}

/**
 * One projection weld with ends that follow the sheets, as a closed solid of flat faces (krn.topo). `w`: a weld from
 * placeProjections with `ends: { lo, hi }`. `size` as there. → { vertices, edges, faces, box } or null (a sheet turns away
 * inside the outline).
 */
export function shapedTopo(w, size, name) {
  const { outer, hole } = outlines(size), N = outer.length, rings = hole ? Math.max(2, Math.ceil(RINGS * size.ringWidth / (size.diameter / 2))) : RINGS, y = cross(w.n, w.x), vertices = [], edges = [], faces = [], seen = new Map();
  const origin = w.at, memoLo = new Map(), memoHi = new Map();
  let failed = false;
  const point = (a, b) => {
    const q = add(origin, add(mul(w.x, a), mul(y, b)));
    // lo: the first sheet, its contact face's normal along the axis; hi: the second sheet, its normal against it
    const lo = endAt(w.ends.lo, q, w.n, 1, 0, memoLo), hi = endAt(w.ends.hi, q, w.n, -1, w.gap, memoHi);
    if (lo === null || hi === null || !(hi - lo > 1e-4)) { failed = true; return [0, 0]; }
    vertices.push(add(q, mul(w.n, lo)), add(q, mul(w.n, hi)));
    return [vertices.length - 2, vertices.length - 1];
  };
  // grid[k][i] = [low vertex, high vertex]; k = 0 the middle (or the hole), `rings` the outline (a ring weld: as far apart as a round one's)
  const grid = [];
  const middle = hole ? null : point(0, 0);
  for (let k = hole ? 0 : 1; k <= rings; k++) {
    const s = k / rings;
    grid.push(outer.map(([a, b], i) => (hole ? point(hole[i][0] + s * (a - hole[i][0]), hole[i][1] + s * (b - hole[i][1])) : point(s * a, s * b))));
    if (failed) return null;
  }
  const edge = (a, b) => {
    const key = a < b ? a + ':' + b : b + ':' + a;
    let e = seen.get(key);
    if (!e) {
      const d = sub(vertices[b], vertices[a]), L = len(d);
      edges.push({ c: { kind: 'line', p: vertices[a], d: mul(d, 1 / L) }, t: [0, L], v: [a, b] });
      seen.set(key, e = { id: edges.length, a });
    }
    return e.a === a ? e.id : -e.id;
  };
  const flat = (ids, tag) => {
    const p = ids.map((i) => vertices[i]), o = p[0], x = norm(sub(p[1], o));
    let m = [0, 0, 0];
    for (let i = 1; i + 1 < p.length; i++) m = add(m, cross(sub(p[i], o), sub(p[i + 1], o)));
    const n = norm(m);
    faces.push({ name: name(tag, faces.length), s: { kind: 'plane', o, x, y: cross(n, x), n }, out: 1, loops: [ids.map((v, i) => edge(v, ids[(i + 1) % ids.length]))] });
  };
  for (const [z, tag] of [[1, 'end'], [0, 'start']]) {
    const tri = (a, b, c) => flat(z ? [a, b, c] : [a, c, b], tag);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      if (middle) tri(middle[z], grid[0][i][z], grid[0][j][z]);
      for (let k = 0; k + 1 < grid.length; k++) {
        tri(grid[k][i][z], grid[k + 1][i][z], grid[k + 1][j][z]);
        tri(grid[k][i][z], grid[k + 1][j][z], grid[k][j][z]);
      }
    }
  }
  const rim = grid[grid.length - 1];
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    flat([rim[i][0], rim[j][0], rim[j][1], rim[i][1]], 'side');
    if (hole) flat([grid[0][i][0], grid[0][i][1], grid[0][j][1], grid[0][j][0]], 'hole');
  }
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of vertices) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
  return { vertices, edges, faces, box: { min, max } };
}
