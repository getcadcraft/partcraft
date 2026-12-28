/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys and identifiers only. */
/**
 * boardopenings.js — 0.16 MW.1271: openings cut through a Perforated board between its holes (or slots), DOM-free, millimetres, 64-bit.
 *
 *   openings { kind: 'diamond' | 'octagon' | 'random', rib (material between two openings), size (diamond: point to point; octagon: across the flats;
 *              random: about the width of a cell), ring (solid material kept round every hole, slot, screw boss, the board's edge and each bed cut),
 *              seed (random only) }      — written only when openings are cut.
 *
 * Every opening is a convex polygon. It starts as a whole cell of the lattice (or of a seeded Voronoi pattern, the cell makers of the Cell grid) and is
 * cut back by straight lines until it keeps `ring` from everything; a piece narrower than 2 mm is left out. Nothing is claimed about the load such a
 * board holds: openings make it less stiff.
 */
import { clipHalf, poissonPoints, rng, voronoiPolys } from './cellgrid.js';

export const OPENING_KINDS = ['diamond', 'octagon', 'random'];
export const OPENING_DEFAULTS = { rib: 2, size: 12, ring: 3, seed: 1 };
export const OPENING_MAX = 2000;
export const OPENING_LEAST = 2;       // an opening narrower than this is left out
export const OPENING_MIN_RIB = 0.8, OPENING_MIN_RING = 0.4, OPENING_MIN_SIZE = 3;
const E = 1e-9;
const R6 = (v) => +Number(v).toPrecision(6);

export const polyArea = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
/** The width of a convex polygon: the least, over its edges, of the farthest vertex from that edge's line. */
export function polyWidth(p) {
  let best = Infinity;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 1e-7) continue;
    let far = 0;
    for (const q of p) far = Math.max(far, Math.abs(dx * (q[1] - a[1]) - dy * (q[0] - a[0])) / L);
    best = Math.min(best, far);
  }
  return Number.isFinite(best) ? best : 0;
}
/** Corners closer than 0.05 mm become one (a convex polygon with a corner left out only shrinks, so every ring still holds). */
const tidy = (p) => {
  const q = [];
  for (const v of p) { const last = q[q.length - 1]; if (!last || Math.hypot(v[0] - last[0], v[1] - last[1]) > 0.05) q.push(v); }
  while (q.length > 1 && Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) <= 0.05) q.pop();
  return q;
};
const big = (p) => p.length >= 3 && polyArea(p) > E && polyWidth(p) >= OPENING_LEAST - 1e-7;
const centroid = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];

/** A convex counter-clockwise polygon with every side moved in by d. */
function inset(p, d) {
  let q = p;
  for (let i = 0; i < p.length && q.length >= 3; i++) {
    const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 1e-9) continue;
    const nx = dy / L, ny = -dx / L;   // outward
    q = clipHalf(q, nx, ny, nx * a[0] + ny * a[1] - d);
  }
  return tidy(q);
}
/** Nearest point to q on the segment a-b. */
const nearOn = (a, b, q) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 > 0 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2)) : 0;
  return [a[0] + t * dx, a[1] + t * dy];
};
/** Least distance from a convex polygon (counter-clockwise) to the segment a-b (0 when they meet). */
export function polySegDist(p, a, b) {
  const inside = (q) => p.every((u, i) => { const v = p[(i + 1) % p.length]; return (v[0] - u[0]) * (q[1] - u[1]) - (v[1] - u[1]) * (q[0] - u[0]) >= 0; });
  if (inside(a) || inside(b)) return 0;
  let best = Infinity;
  for (let i = 0; i < p.length; i++) {
    const u = p[i], v = p[(i + 1) % p.length];
    const cr = (o, s, r) => (s[0] - o[0]) * (r[1] - o[1]) - (s[1] - o[1]) * (r[0] - o[0]);
    if (cr(u, v, a) * cr(u, v, b) < 0 && cr(a, b, u) * cr(a, b, v) < 0) return 0;
    for (const [x, c] of [[u, nearOn(a, b, u)], [a, nearOn(u, v, a)], [b, nearOn(u, v, b)]]) best = Math.min(best, Math.hypot(x[0] - c[0], x[1] - c[1]));
  }
  return best;
}

/**
 * The polygon cut back until it keeps R from the segment a-b (a point when a = b): by one straight line, in the direction (of the polygon's own side and
 * eight fixed ones) that leaves the most of it. Every point n·x >= n·c + R (c either end) is at least R from the segment.
 */
function keepOff(p, a, b, R) {
  if (polySegDist(p, a, b) >= R - 1e-9) return p;
  const c = centroid(p), near = nearOn(a, b, c), dirs = [];
  const d = Math.hypot(c[0] - near[0], c[1] - near[1]);
  if (d > 1e-6) dirs.push([(c[0] - near[0]) / d, (c[1] - near[1]) / d]);
  for (let k = 0; k < 8; k++) dirs.push([Math.cos(Math.PI * k / 4), Math.sin(Math.PI * k / 4)]);
  let best = null, area = 0;
  for (const [nx, ny] of dirs) {
    const h = Math.max(nx * a[0] + ny * a[1], nx * b[0] + ny * b[1]) + R;
    const q = tidy(clipHalf(p, -nx, -ny, -h));
    const s = q.length >= 3 ? polyArea(q) : 0;
    if (s > area + 1e-9) { best = q; area = s; }
  }
  return best || [];
}

/** The whole cells before any cutting back. → [polygon] (counter-clockwise), or null when there are far too many to make. */
function cells(o, W, H) {
  const { kind, rib, size } = o, list = [];
  if (kind === 'random') {
    const D = size + rib;
    if (W * H / (D * D) > 3 * OPENING_MAX) return null;
    const pts = poissonPoints({ seed: o.seed, box: [-W / 2 - D, W / 2 + D, -H / 2 - D, H / 2 + D], D, accept: () => true, max: 5 * OPENING_MAX });
    for (const cell of voronoiPolys(pts, D)) {
      // every side taken in by half a rib
      let q = cell;
      for (let i = 0; i < cell.length && q.length >= 3; i++) {
        const a = cell[i], b = cell[(i + 1) % cell.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
        if (L < 1e-9) continue;
        const nx = dy / L, ny = -dx / L;   // outward for a counter-clockwise polygon
        q = clipHalf(q, nx, ny, nx * a[0] + ny * a[1] - rib / 2);
      }
      list.push(q);
    }
    return list;
  }
  if (kind === 'diamond') {
    // squares standing on a corner: in axes turned 45° they are a plain grid of side s with a rib between
    const s = size / Math.SQRT2, step = s + rib, r = Math.SQRT1_2, n = Math.ceil((W + H) * r / 2 / step) + 1;
    if ((2 * n + 1) ** 2 > 8 * OPENING_MAX) return null;
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = (i - j) * step * r, y = (i + j) * step * r, h = size / 2;
      if (Math.abs(x) < W / 2 + h && Math.abs(y) < H / 2 + h) list.push([[x + h, y], [x, y + h], [x - h, y], [x, y - h]]);
    }
    return list;
  }
  const step = size + rib, nx = Math.ceil(W / 2 / step) + 1, ny = Math.ceil(H / 2 / step) + 1;
  if ((2 * nx + 1) * (2 * ny + 1) > 4 * OPENING_MAX) return null;
  const R = size / 2 / Math.cos(Math.PI / 8);
  for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
    const x = i * step, y = j * step;
    if (Math.abs(x) < W / 2 + size / 2 && Math.abs(y) < H / 2 + size / 2) list.push(Array.from({ length: 8 }, (_, k) => [x + R * Math.cos(Math.PI / 8 + k * Math.PI / 4), y + R * Math.sin(Math.PI / 8 + k * Math.PI / 4)]));
  }
  return list;
}

/** The typed numbers → [message key, values] or null. */
export function openingsProblem(o) {
  if (!o || typeof o !== 'object' || !OPENING_KINDS.includes(o.kind)) return ['hardware.err.kind'];
  if (!(Number.isFinite(o.rib) && o.rib >= OPENING_MIN_RIB - E)) return ['hardware.err.open_rib', { min: OPENING_MIN_RIB }];
  if (!(Number.isFinite(o.size) && o.size >= OPENING_MIN_SIZE - E)) return ['hardware.err.open_size', { min: OPENING_MIN_SIZE }];
  if (!(Number.isFinite(o.ring) && o.ring >= OPENING_MIN_RING - E)) return ['hardware.err.open_ring', { min: OPENING_MIN_RING }];
  if (o.kind === 'random' && !(Number.isInteger(o.seed) && o.seed >= 0 && o.seed <= 1e9)) return ['hardware.err.open_seed'];
  return null;
}

/**
 * o (the openings), f (the board: width, height), at: { radius (corner round), sides (facets of a hole), holes: [[x, y]], half: [halfX, halfY] and rs (a
 * slot's straight half length and end radius; [0, 0] and holeD / 2 for a round hole), bosses: [{ x, y }], bossR, cutsX, cutsY }.
 * → { err } or { openings: [polygon], area }.
 */
export function boardOpenings(o, f, at) {
  const bad = openingsProblem(o);
  if (bad) return { err: bad };
  const tooMany = () => ({ err: ['hardware.err.open_many', { max: OPENING_MAX }] });
  const W = f.width, H = f.height, ring = o.ring, list = cells(o, W, H);
  if (!list) return tooMany();
  // the outline as the mesh draws it: corners of radius r in n chords
  const r = at.radius, n = Math.max(3, at.sides / 4), corner = r * Math.cos(Math.PI / (4 * n)) - ring;
  const obstacles = [];
  const [hx, hy] = at.half;
  for (const [x, y] of at.holes) obstacles.push({ a: [x - hx, y - hy], b: [x + hx, y + hy], R: at.rs + ring });
  for (const s of at.bosses) obstacles.push({ a: [s.x, s.y], b: [s.x, s.y], R: at.bossR + ring });
  const reach = obstacles.reduce((m, q) => Math.max(m, q.R + Math.max(hx, hy)), 1);
  const bin = Math.max(2 * reach, o.size), grid = new Map();
  for (const q of obstacles) { const k = Math.floor((q.a[0] + q.b[0]) / 2 / bin) + ',' + Math.floor((q.a[1] + q.b[1]) / 2 / bin); (grid.get(k) || grid.set(k, []).get(k)).push(q); }
  const out = [];
  let area = 0;
  for (let p of list) {
    if (p.length < 3) continue;
    // the edge
    for (const [a, b, c] of [[1, 0, W / 2 - ring], [-1, 0, W / 2 - ring], [0, 1, H / 2 - ring], [0, -1, H / 2 - ring]]) p = clipHalf(p, a, b, c);
    // the round corners: inside the chords of a circle of radius `corner` about each corner's centre
    if (r > 0 && p.length >= 3) {
      for (const sx of [1, -1]) for (const sy of [1, -1]) {
        const cx = sx * (W / 2 - r), cy = sy * (H / 2 - r);
        if (!p.some(([x, y]) => (x - cx) * sx > 0 && (y - cy) * sy > 0 && Math.hypot(x - cx, y - cy) > corner * Math.cos(Math.PI / 32))) continue;
        for (let k = 0; k < 8 && p.length >= 3; k++) {
          const t = Math.PI / 2 * (k + 0.5) / 8, ux = sx * Math.cos(t), uy = sy * Math.sin(t);
          p = clipHalf(p, ux, uy, ux * cx + uy * cy + Math.max(0, corner) * Math.cos(Math.PI / 32));
        }
      }
    }
    p = tidy(p);
    if (!big(p)) continue;
    // the cuts for the print bed: a cell across a cut gives a piece on each side
    let parts = [p];
    for (const [cuts, nx, ny] of [[at.cutsX, 1, 0], [at.cutsY, 0, 1]]) for (const c of cuts) {
      parts = parts.flatMap((q) => {
        const lo = Math.min(...q.map((v) => v[0] * nx + v[1] * ny)), hi = Math.max(...q.map((v) => v[0] * nx + v[1] * ny));
        if (hi <= c - ring + E || lo >= c + ring - E) return [q];
        return [tidy(clipHalf(q, nx, ny, c - ring)), tidy(clipHalf(q, -nx, -ny, -(c + ring)))].filter(big);
      });
    }
    // the holes, slots and bosses
    for (let q of parts) {
      const xs = q.map((v) => v[0]), ys = q.map((v) => v[1]);
      const i0 = Math.floor((Math.min(...xs) - reach) / bin), i1 = Math.floor((Math.max(...xs) + reach) / bin);
      const j0 = Math.floor((Math.min(...ys) - reach) / bin), j1 = Math.floor((Math.max(...ys) + reach) / bin);
      for (let i = i0; i <= i1 && q.length; i++) for (let j = j0; j <= j1 && q.length; j++) for (const s of grid.get(i + ',' + j) || []) {
        if (q.length < 3) break;
        q = tidy(keepOff(q, s.a, s.b, s.R));
      }
      if (!big(q)) continue;
      // each opening is drawn in by its own hair (0.002 to 0.032 mm): many end on one straight line, and three corners exactly in line would
      // give the board triangles of no area, which an STL reader takes for open edges. Drawn in, so every ring and rib only gets wider.
      const hair = 0.002 + 0.03 * rng(out.length)();   // scrambled: a regular step along a row would put them in line again
      q = inset(q, hair);
      if (!big(q)) continue;
      out.push(q);
      if (out.length > OPENING_MAX) return tooMany();
      area += polyArea(q);
    }
  }
  return { openings: out, area: R6(area) };
}
