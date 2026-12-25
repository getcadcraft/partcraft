/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-bolt-circle.js (0.14 MW.165): which round edges of a view are a ring of holes. DOM-free, pure, 64-bit floats.
 *
 * A ring is three or more holes of one diameter (within 0.01 mm) in one plane whose centers lie on one circle (every
 * center within 0.01 mm of it). They need not be evenly spaced. A hole belongs to one ring at most; where holes fit more
 * than one way the ring with the most holes is taken (then the smaller circle). Two holes are never a ring.
 *
 * Any three holes, and any four at the corners of a rectangle, have a circle through them. plainRing tells the rings that
 * are more than that: the ones center marks are given by themselves. A click on a hole still takes any ring.
 */
export const RING_TOL = 0.01;   // mm
export const MAX_RING = 200;    // holes one bolt circle can hold (also the file's limit)
const MAX_GROUP = 100;          // more equal holes than this in one plane is a field of holes: no rings are looked for
const MAX_SWELL = 5;            // a circle more than this times the holes' spread is a straight row, not a ring

/** The circle through three points → { c, r }, or null when they are in a line. */
function through(a, b, c) {
  const bx = b[0] - a[0], by = b[1] - a[1], cx = c[0] - a[0], cy = c[1] - a[1];
  const d = 2 * (bx * cy - by * cx), bb = bx * bx + by * by, cc = cx * cx + cy * cy;
  if (!(Math.abs(d) > 1e-9 * (bb + cc))) return null;
  const ux = (cy * bb - by * cc) / d, uy = (bx * cc - cx * bb) / d;
  return { c: [a[0] + ux, a[1] + uy], r: Math.hypot(ux, uy) };
}

/** The best circle through three or more points (least squares about their middle) → { c, r }, or null for a line. */
export function fitCircle(pts) {
  const n = pts.length;
  if (n < 3) return null;
  const mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  let uu = 0, uv = 0, vv = 0, uz = 0, vz = 0, z = 0;
  for (const p of pts) {
    const u = p[0] - mx, v = p[1] - my, w = u * u + v * v;
    uu += u * u; uv += u * v; vv += v * v; uz += u * w; vz += v * w; z += w;
  }
  const det = uu * vv - uv * uv;
  if (!(det > 1e-12 * (uu + vv) * (uu + vv))) return null;
  const a = (uz * vv - vz * uv) / (2 * det), b = (vz * uu - uz * uv) / (2 * det);
  return { c: [mx + a, my + b], r: Math.sqrt(a * a + b * b + z / n) };
}

const off = (circle, p) => Math.abs(Math.hypot(p[0] - circle.c[0], p[1] - circle.c[1]) - circle.r);

/** Do all the points lie on the circle fitted to them? → the circle, or null. */
export function onOneCircle(pts, tol = RING_TOL) {
  const c = fitCircle(pts);
  return c && pts.every((p) => off(c, p) <= tol) ? c : null;
}

/** Every circle three of these points name, with the points on it → [{ members:[index], r }]. */
function circlesOf(pts) {
  const out = new Map();
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) for (let k = j + 1; k < pts.length; k++) {
    const q = through(pts[i], pts[j], pts[k]);
    if (!q) continue;
    const members = [];
    for (let m = 0; m < pts.length; m++) if (off(q, pts[m]) <= RING_TOL) members.push(m);
    if (members.length < 3) continue;
    const key = members.join(',');
    if (out.has(key)) continue;
    let spread = 0;
    for (const a of members) for (const b of members) spread = Math.max(spread, Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]));
    if (q.r <= MAX_SWELL * spread) out.set(key, { members, r: q.r });
  }
  return [...out.values()];
}

/** Is a ring of findRings one without asking? Three holes, or four at the corners of a rectangle, only when evenly spaced. */
export function plainRing({ holes, c }) {
  const n = holes.length, at = (i) => holes[i % n].uv, dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const middle = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  if (n > 4 || (n === 4 && ![0, 1].every((i) => dist(middle(at(i), at(i + 2)), c) <= RING_TOL))) return true;
  const gaps = holes.map((h, i) => dist(h.uv, at(i + 1)));
  return Math.max(...gaps) - Math.min(...gaps) <= 2 * RING_TOL;
}

/**
 * The rings among a view's round edges. holes = [{ uv:[u,v] (view mm), r (radius mm), w (depth toward the viewer), … }].
 * → [{ holes:[the entries, in order round the ring], c:[u,v], r }], the most holes first.
 */
export function findRings(holes) {
  const groups = [];
  for (const h of [...holes].sort((a, b) => b.r - a.r || b.w - a.w)) {
    let g = groups.find((q) => Math.abs(q.r - h.r) <= RING_TOL / 2 && Math.abs(q.w - h.w) <= RING_TOL);
    if (!g) groups.push(g = { r: h.r, w: h.w, list: [] });
    if (!g.list.some((o) => Math.hypot(o.uv[0] - h.uv[0], o.uv[1] - h.uv[1]) <= RING_TOL)) g.list.push(h);
  }
  const cands = [];
  for (const g of groups) {
    if (g.list.length < 3 || g.list.length > MAX_GROUP) continue;
    for (const c of circlesOf(g.list.map((h) => h.uv))) cands.push({ holes: c.members.map((i) => g.list[i]), r: c.r, hole: g.r, w: g.w });
  }
  const out = [], used = [];
  const free = (h) => !used.some((p) => Math.hypot(p[0] - h.uv[0], p[1] - h.uv[1]) <= 0.05);
  for (;;) {
    let best = null;
    for (const c of cands) {
      const left = c.holes.filter(free);
      if (left.length < 3) continue;
      // the most holes; then the wider holes (a counterbore before its drill), the nearer face, the smaller circle
      const better = !best || left.length - best.left.length || c.hole - best.c.hole || c.w - best.c.w || best.c.r - c.r;
      if (!best || better > 0) best = { c, left };
    }
    if (!best) break;
    const fit = onOneCircle(best.left.map((h) => h.uv));
    if (fit) {
      const ang = (h) => Math.atan2(h.uv[1] - fit.c[1], h.uv[0] - fit.c[0]);
      out.push({ holes: [...best.left].sort((a, b) => ang(a) - ang(b)).slice(0, MAX_RING), c: fit.c, r: fit.r });
      used.push(...best.left.map((h) => h.uv));
    } else cands.splice(cands.indexOf(best.c), 1);
  }
  return out;
}
