/* SPDX-License-Identifier: Apache-2.0 */
/**
 * formfill.js — MW.1689: a form sheet on a loop of 3 to 8 sides of a body (default mesh kernel). DOM-free.
 *
 * Loop: the picked edges, the outline of a face, or the rim of a surface body, as one closed polyline on the mesh,
 * turning counterclockwise about the outward side. A corner is where the line turns sharply; a side is what runs
 * between two corners (a smooth closed line is split into four).
 * Cage: border points on the loop at kept shares of each side (`hold`), the inside four-sided faces round a middle point
 * or middle face, flat (harmonic) to start. A rebuild lays the border on the new loop and keeps every inside point's
 * offset from the flat fill, measured in the loop's own frame.
 * Join: the faces inside the loop are taken out, the sheet's rim is brought onto the body's edges, and the two rims are
 * split at each other's points so that they share every vertex. The body's rim does not move.
 */
import * as V from './vec.js';
import * as FM from './form.js';
import { formSurface, crossingPoint } from './form-mesh.js';
import { ff } from './formfill-words.js';
import { isCurved, planFace, bindFill } from './formface.js';   // MW.1730: a curved face starts the form in its own shape

export const MIN_SIDES = 3, MAX_SIDES = 8, MAX_PER = 6, MAX_PER_FACE = 12;
const CORNER_COS = Math.cos(25 * Math.PI / 180);

export class FillRefused extends Error {
  constructor(key, vars = {}, spot = null) { super(ff(key, vars)); this.key = key; this.vars = vars; if (spot) this.info = { spot }; }
}
const refuse = (key, vars, spot) => { throw new FillRefused(key, vars, spot); };

const at = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
const dkey = (a, b) => a * 4194304 + b;
const ukey = (a, b) => (a < b ? dkey(a, b) : dkey(b, a));

/** The mesh with equal positions made one point: { P (number[][]), tris ([a,b,c][]), tri (kept triangle → source triangle), id (xyz → point) }. */
export function weldMesh(mesh) {
  const src = mesh.positions, I = mesh.indices, P = [], map = new Map(), of = new Int32Array(src.length / 3);
  for (let i = 0; i < src.length / 3; i++) {
    const k = src[i * 3] + ' ' + src[i * 3 + 1] + ' ' + src[i * 3 + 2];
    let v = map.get(k);
    if (v === undefined) { v = P.length; P.push(at(src, i)); map.set(k, v); }
    of[i] = v;
  }
  const tris = [], tri = [];
  for (let t = 0; t < I.length / 3; t++) {
    const a = of[I[t * 3]], b = of[I[t * 3 + 1]], c = of[I[t * 3 + 2]];
    if (a !== b && b !== c && a !== c) { tris.push([a, b, c]); tri.push(t); }
  }
  return { P, tris, tri, id: (p) => map.get(p[0] + ' ' + p[1] + ' ' + p[2]) };
}

/** Undirected segments [a, b] → closed loops (arrays of point ids) when every point has two of them, else { bad }. */
export function chainSegments(segs) {
  const adj = new Map();
  const seen = new Set();
  const link = (a, b) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b); };
  for (const [a, b] of segs) { const k = ukey(a, b); if (seen.has(k)) continue; seen.add(k); link(a, b); link(b, a); }
  let ends = 0, forks = 0;
  for (const l of adj.values()) { if (l.length === 1) ends++; else if (l.length > 2) forks++; }
  if (ends || forks) return { bad: forks ? 'branch' : 'open', loops: [] };
  const loops = [], used = new Set();
  for (const start of adj.keys()) {
    if (used.has(start)) continue;
    const loop = [start];
    used.add(start);
    for (let prev = -1, cur = start; ;) {
      const next = adj.get(cur).find((x) => x !== prev && !used.has(x));
      if (next === undefined) break;
      used.add(next); loop.push(next); prev = cur; cur = next;
    }
    loops.push(loop);
  }
  return { bad: null, loops };
}

/** Indices (into pts, closed) where the line turns sharply. */
export function cornersOf(pts) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = V.sub(pts[i], pts[(i + n - 1) % n]), b = V.sub(pts[(i + 1) % n], pts[i]);
    const l = V.len(a) * V.len(b);
    if (l > 0 && V.dot(a, b) / l < CORNER_COS) out.push(i);
  }
  return out;
}

/** Sides seen in a set of open chains, for the count shown while picking: corners inside the chains plus joints. */
export function sidesSoFar(segs) {
  const adj = new Map();
  for (const [a, b] of segs) { for (const [x, y] of [[a, b], [b, a]]) { if (!adj.has(x)) adj.set(x, []); adj.get(x).push(y); } }
  let chains = 0;
  for (const l of adj.values()) if (l.length === 1) chains++;
  return chains / 2;
}

export function newell(pts) {
  const c = pts.reduce((s, p) => V.add(s, p), [0, 0, 0]).map((x) => x / pts.length);
  let n = [0, 0, 0];
  pts.forEach((p, i) => { n = V.add(n, V.cross(V.sub(p, c), V.sub(pts[(i + 1) % pts.length], c))); });
  return { c, n };
}

/**
 * The loop record of a closed polyline given in its own direction: { pts, cum, len, sides (count),
 * starts (share of each side's start, from corner 0 = 0, increasing), corner (is side start i a real corner), edgeKeys }.
 * `want`: { dir, key } picks which corner is corner 0 (the rebuilt loop starts where the old one did).
 */
export function loopRecord(pts, { want = null, keys = null } = {}) {
  let corners = cornersOf(pts);
  const n = pts.length;
  const seg = pts.map((p, i) => V.len(V.sub(pts[(i + 1) % n], p)));
  const len = seg.reduce((a, b) => a + b, 0);
  const smooth = corners.length === 0;
  if (!smooth && (corners.length < MIN_SIDES || corners.length > MAX_SIDES)) refuse('formfill.err.sides', { n: corners.length });
  const { c } = newell(pts);
  const dirOf = (p) => V.norm(V.sub(p, c));
  // corner 0: the corner (of a smooth line: any point of it) that lies the way the old corner 0 did
  let first = smooth ? 0 : corners[0];
  if (want?.dir) {
    let best = -Infinity;
    for (const i of smooth ? pts.map((_, k) => k) : corners) {
      const score = V.dot(dirOf(pts[i]), want.dir) + (want.key && keys && keys[i] === want.key ? 4 : 0);
      if (score > best) { best = score; first = i; }
    }
  } else if (smooth) {
    let best = -Infinity;
    for (let i = 0; i < n; i++) { const d = dirOf(pts[i]); const s = d[0] + d[1] * 0.01 + d[2] * 0.0001; if (s > best) { best = s; first = i; } }
  }
  const P = [], K = [];
  for (let k = 0; k < n; k++) { P.push(pts[(first + k) % n]); if (keys) K.push(keys[(first + k) % n]); }
  const cum = [0];
  for (let k = 0; k < n; k++) cum.push(cum[k] + V.len(V.sub(P[(k + 1) % n], P[k])));
  corners = cornersOf(P);
  const starts = smooth ? [0, 0.25, 0.5, 0.75] : corners.map((i) => cum[i] / cum[n]);
  return { pts: P, cum, len: cum[n] || len, sides: starts.length, starts, smooth, dir: dirOf(P[0]), key: keys ? K[0] : null };
}

/** The point of the loop at share s (0..1, wrapping). */
export function pointAt(loop, s) {
  const n = loop.pts.length;
  const d = (((s % 1) + 1) % 1) * loop.len;
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (loop.cum[m] <= d) lo = m; else hi = m - 1; }
  const l = loop.cum[lo + 1] - loop.cum[lo];
  const u = l > 0 ? (d - loop.cum[lo]) / l : 0;
  const a = loop.pts[lo], b = loop.pts[(lo + 1) % n];
  return [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u);
}

/** Distance of p from the loop's polyline. */
export function loopDistance(loop, p) {
  let best = Infinity;
  const n = loop.pts.length;
  for (let i = 0; i < n; i++) {
    const a = loop.pts[i], d = V.sub(loop.pts[(i + 1) % n], a), l2 = V.dot(d, d);
    const u = l2 > 0 ? Math.max(0, Math.min(1, V.dot(V.sub(p, a), d) / l2)) : 0;
    best = Math.min(best, V.len(V.sub(p, V.add(a, V.mul(d, u)))));
  }
  return best;
}

// ---------------------------------------------------------------- the cage

/** Inside points at the average of their neighbors, the held ones where they are. */
export function flatFill(verts, faces, held) {
  const adj = verts.map(() => new Set());
  for (const f of faces) f.forEach((a, i) => { const b = f[(i + 1) % f.length]; adj[a].add(b); adj[b].add(a); });
  const out = verts.map((p) => [...p]);
  const mid = [0, 0, 0];
  let n = 0;
  for (const v of held) { n++; for (let k = 0; k < 3; k++) mid[k] += verts[v][k]; }
  const free = [];
  for (let v = 0; v < verts.length; v++) if (!held.has(v) && adj[v].size) { free.push(v); out[v] = mid.map((x) => x / n); }
  let size = 1;
  for (const v of held) size = Math.max(size, V.len(V.sub(verts[v], out[free[0] ?? v])));
  for (let it = 0; it < 4000; it++) {
    let worst = 0;
    for (const v of free) {
      const s = [0, 0, 0];
      for (const w of adj[v]) { s[0] += out[w][0]; s[1] += out[w][1]; s[2] += out[w][2]; }
      for (let k = 0; k < 3; k++) {
        const x = s[k] / adj[v].size, nx = out[v][k] + 1.5 * (x - out[v][k]);
        worst = Math.max(worst, Math.abs(nx - out[v][k]));
        out[v][k] = nx;
      }
    }
    if (worst < size * 1e-12) break;
  }
  return out;
}

/** The number of points between corners that each side gets: per = [a, b] (b for sides 2 and 4 of a four-sided loop). */
export const perSide = (sides, per, most = MAX_PER) => Array.from({ length: sides }, (_, i) => Math.max(1, Math.min(most, Math.round((sides === 4 && i % 2 ? per[1] ?? per[0] : per[0]) || 1))));

/** The control cage on a loop: { cage, hold: [[cage point, share]] }, border in the loop's direction. */
export function buildCage(loop, per = [2, 2], most = MAX_PER) {
  const n = loop.sides, counts = perSide(n, per, most);
  const verts = [], faces = [], hold = [], corner = [];
  const shares = loop.starts;
  const span = (i) => (((i + 1 < n ? shares[i + 1] : 1 + shares[0]) - shares[i]) + 1) % 1 || 1;
  const add = (p, share = null) => { verts.push(p); if (share !== null) hold.push([verts.length - 1, share]); return verts.length - 1; };
  // border points: side i from corner i to just before corner i + 1
  const seg = counts.map((k) => k + 1);
  const side = [];
  for (let i = 0; i < n; i++) {
    side.push([]);
    for (let j = 0; j < seg[i]; j++) {
      const share = (shares[i] + span(i) * j / seg[i]) % 1;
      const v = add(pointAt(loop, share), share);
      side[i].push(v);
      if (j === 0 && !loop.smooth) corner.push(v);
    }
  }
  const sideAt = (i, j) => (j === seg[i] ? side[(i + 1) % n][0] : side[i][j]);
  const inner = () => add([0, 0, 0]);
  if (n === 4) {
    const s0 = seg[0], s1 = seg[1];
    const g = Array.from({ length: s0 + 1 }, () => new Array(s1 + 1));
    for (let u = 0; u <= s0; u++) for (let w = 0; w <= s1; w++) {
      g[u][w] = w === 0 ? sideAt(0, u) : u === s0 ? sideAt(1, w) : w === s1 ? sideAt(2, s0 - u) : u === 0 ? sideAt(3, s1 - w) : inner();
    }
    for (let u = 0; u < s0; u++) for (let w = 0; w < s1; w++) faces.push([g[u][w], g[u + 1][w], g[u + 1][w + 1], g[u][w + 1]]);
  } else {
    // one a × a block at each corner; an odd count of segments leaves a strip along each side and a middle face
    const s = seg[0], a = Math.floor(s / 2), odd = s % 2 === 1;
    const G = Array.from({ length: n }, () => Array.from({ length: a + 1 }, () => new Array(a + 1)));
    for (let i = 0; i < n; i++) for (let u = 0; u <= a; u++) G[i][u][0] = sideAt(i, u);
    for (let i = 0; i < n; i++) for (let w = 0; w <= a; w++) G[i][0][w] = sideAt((i + n - 1) % n, s - w);
    const centre = odd ? null : inner();
    for (let i = 0; i < n; i++) for (let u = 1; u < a; u++) for (let w = 1; w < a; w++) G[i][u][w] = inner();
    for (let i = 0; i < n; i++) if (odd) G[i][a][a] = inner(); else G[i][a][a] = centre;
    // the spoke of block i (from its side's point at a to its inner corner); without strips, block i + 1 shares it
    for (let i = 0; i < n; i++) for (let w = 1; w < a; w++) G[i][a][w] = inner();
    for (let i = 0; i < n; i++) {
      const nx = (i + 1) % n;
      for (let v = 1; v < a; v++) if (odd) G[nx][v][a] = inner(); else G[nx][v][a] = G[i][a][v];
    }
    for (let i = 0; i < n; i++) for (let u = 0; u < a; u++) for (let w = 0; w < a; w++) faces.push([G[i][u][w], G[i][u + 1][w], G[i][u + 1][w + 1], G[i][u][w + 1]]);
    if (odd) {
      for (let i = 0; i < n; i++) {
        const nx = (i + 1) % n;
        for (let v = 0; v < a; v++) faces.push([G[i][a][v], G[nx][v][a], G[nx][v + 1][a], G[i][a][v + 1]]);
      }
      faces.push(Array.from({ length: n }, (_, i) => G[i][a][a]));
    }
  }
  const held = new Set(hold.map((h) => h[0]));
  const flat = flatFill(verts, faces, held);
  const border = [...held];
  const creases = border.map((v, i) => [v, border[(i + 1) % border.length], FM.SHARP]);
  const cage = FM.readForm({ format: FM.FORMAT, version: 1, verts: flat, faces, creases, corners: corner });
  return { cage, hold };
}

/** The loop's own frame from the held points of a cage: z toward the outward side, x toward the point at share 0. */
function holdFrame(verts, hold) {
  const ring = [...hold].sort((a, b) => a[1] - b[1]).map(([v]) => verts[v]);
  const { c, n } = newell(ring);
  const z = V.norm(n);
  let x = V.sub(ring[0], c);
  x = V.norm(V.sub(x, V.mul(z, V.dot(x, z))));
  return { x, y: V.cross(z, x), z };
}

/** The cage carried to a new loop: border at the same shares, inside points keeping their offsets in the loop's frame. */
export function refit(cage, hold, loop) {
  const held = new Set(hold.map((h) => h[0]));
  if (hold.every(([v, s]) => V.len(V.sub(cage.verts[v], pointAt(loop, s))) < 1e-7)) return cage;
  const before = flatFill(cage.verts, cage.faces, held), from = holdFrame(cage.verts, hold);
  const moved = cage.verts.map((p) => [...p]);
  for (const [v, s] of hold) moved[v] = pointAt(loop, s);
  const after = flatFill(moved, cage.faces, held), to = holdFrame(moved, hold);
  const verts = cage.verts.map((p, v) => {
    if (held.has(v)) return moved[v];
    const d = V.sub(p, before[v]), c = [V.dot(d, from.x), V.dot(d, from.y), V.dot(d, from.z)];
    return V.add(after[v], V.add(V.mul(to.x, c[0]), V.add(V.mul(to.y, c[1]), V.mul(to.z, c[2]))));
  });
  return { ...cage, verts };
}

/** The boundary points of a cage (ids), for the held border check. */
export function borderOf(cage) {
  const n = new Map();
  for (const f of cage.faces) f.forEach((a, i) => { const k = FM.ek(a, f[(i + 1) % f.length]); n.set(k, (n.get(k) || 0) + 1); });
  const out = new Set();
  for (const [k, c] of n) if (c === 1) for (const v of k.split(',')) out.add(Number(v));
  return out;
}

/**
 * After a cage edit: the held points renumbered onto the new cage, or null when the edit moved, added or removed
 * a border point. `keep` (a set of the old cage's points that were not meant to move, e.g. under a soft drag) puts
 * them back where they were.
 */
export function carryHold(oldCage, hold, next) {
  const key = (p) => p.map((x) => x.toFixed(7)).join(' ');
  const border = borderOf(next);
  if (border.size !== hold.length) return null;
  const at2 = new Map([...border].map((v) => [key(next.verts[v]), v]));
  const out = [];
  for (const [v, s] of hold) {
    const w = at2.get(key(oldCage.verts[v]));
    if (w === undefined) return null;
    out.push([w, s]);
  }
  return out;
}

// ---------------------------------------------------------------- the sheet

/** Harmonic spread of the rim's moves over the sheet's own points. */
function spread(P, I, moves) {
  const n = P.length / 3, adj = Array.from({ length: n }, () => new Set());
  for (let k = 0; k < I.length; k += 3) for (let j = 0; j < 3; j++) { const a = I[k + j], b = I[k + (j + 1) % 3]; adj[a].add(b); adj[b].add(a); }
  let size = 0;
  for (const d of moves.values()) size = Math.max(size, V.len(d));
  if (size < 1e-9) { for (const [v, d] of moves) for (let k = 0; k < 3; k++) P[v * 3 + k] += d[k]; return; }
  const D = new Float64Array(n * 3);
  for (const [v, d] of moves) D.set(d, v * 3);
  const free = [];
  for (let v = 0; v < n; v++) if (!moves.has(v)) free.push(v);
  for (let it = 0; it < 3000; it++) {
    let worst = 0;
    for (const v of free) for (let k = 0; k < 3; k++) {
      let s = 0;
      for (const w of adj[v]) s += D[w * 3 + k];
      const nx = D[v * 3 + k] + 1.7 * (s / adj[v].size - D[v * 3 + k]);
      worst = Math.max(worst, Math.abs(nx - D[v * 3 + k]));
      D[v * 3 + k] = nx;
    }
    if (worst < Math.max(1e-7, size * 1e-5)) break;
  }
  for (let i = 0; i < P.length; i++) P[i] += D[i];
}

/**
 * The smooth surface of a cage on a loop, its rim brought onto the loop: formSurface's record plus
 * { rim: [{ v, share }] in the loop's direction, smoothRim: how far the smooth rim lay from the edges }.
 */
export function fillSurface(cage, hold, loop, level = null) {
  let rim = null, smoothRim = 0;
  const lv = level ?? (cage.faces.length <= 60 ? 3 : cage.faces.length <= 500 ? 2 : 1);
  const S = formSurface(cage, lv, (P, I) => {
    // the rim as one cycle, in the direction the triangles run along it
    const dir = new Set();
    for (let k = 0; k < I.length; k += 3) for (let j = 0; j < 3; j++) dir.add(dkey(I[k + j], I[k + (j + 1) % 3]));
    const next = new Map();
    for (let k = 0; k < I.length; k += 3) for (let j = 0; j < 3; j++) { const a = I[k + j], b = I[k + (j + 1) % 3]; if (!dir.has(dkey(b, a))) next.set(a, b); }
    const cycle = [];
    for (let v = next.keys().next().value; v !== undefined && cycle.length < next.size; v = next.get(v)) cycle.push(v);
    // cage border points in rim order: the refined surface keeps them as its own points, evenly spaced along the rim
    const m = 2 ** lv, order = [...hold].sort((a, b) => a[1] - b[1]);
    if (cycle.length !== order.length * m) refuse('formfill.err.join');
    let start = 0, best = Infinity;
    const p0 = cage.verts[order[0][0]];
    cycle.forEach((v, i) => { const d = V.len(V.sub(at(P, v), p0)); if (d < best) { best = d; start = i; } });
    rim = [];
    const moves = new Map();
    order.forEach(([, s], j) => {
      const s2 = j + 1 < order.length ? order[j + 1][1] : 1 + order[0][1];
      for (let f = 0; f < m; f++) {
        const v = cycle[(start + j * m + f) % cycle.length], share = s + (s2 - s) * f / m;
        const to = pointAt(loop, share);
        smoothRim = Math.max(smoothRim, loopDistance(loop, at(P, v)));
        moves.set(v, V.sub(to, at(P, v)));
        rim.push({ v, share: ((share % 1) + 1) % 1 });
      }
    });
    spread(P, I, moves);
  });
  if (S.closed || !rim) refuse('formfill.err.join');
  S.rim = rim;
  S.smoothRim = smoothRim;
  return S;
}

// ---------------------------------------------------------------- the join

/** Triangles on one side of the loop, or a refusal when the loop does not cut the skin in two. → [Set, Set] of triangles. */
export function splitSkin(body, loopIds) {
  const edge = new Set(loopIds.map((v, i) => ukey(v, loopIds[(i + 1) % loopIds.length])));
  const use = new Map();
  body.tris.forEach((t, i) => { for (let k = 0; k < 3; k++) { const key = ukey(t[k], t[(k + 1) % 3]); let l = use.get(key); if (!l) use.set(key, l = []); l.push(i); } });
  const flood = (seed, seen) => {
    const stack = [seed], comp = new Set([seed]);
    seen.add(seed);
    while (stack.length) {
      const i = stack.pop(), t = body.tris[i];
      for (let k = 0; k < 3; k++) {
        const key = ukey(t[k], t[(k + 1) % 3]);
        if (edge.has(key)) continue;
        for (const q of use.get(key)) if (!seen.has(q)) { seen.add(q); comp.add(q); stack.push(q); }
      }
    }
    return comp;
  };
  const beside = use.get(ukey(loopIds[0], loopIds[1]));
  if (!beside || beside.length !== 2) refuse('formfill.err.no_split');
  const seen = new Set();
  const A = flood(beside[0], seen);
  if (A.has(beside[1])) refuse('formfill.err.no_split');
  const B = flood(beside[1], seen);
  // every loop edge has one side in each
  for (let i = 0; i < loopIds.length; i++) {
    const l = use.get(ukey(loopIds[i], loopIds[(i + 1) % loopIds.length]));
    if (!l || l.length !== 2 || A.has(l[0]) === A.has(l[1])) refuse('formfill.err.no_split');
  }
  return [A, B];
}

/** The loop's points in the direction the triangles of `side` run along it (so it turns about their outward side). */
export function runWith(body, loopIds, side) {
  const a = loopIds[0], b = loopIds[1];
  for (const i of side) { const t = body.tris[i]; for (let k = 0; k < 3; k++) { if (t[k] === a && t[(k + 1) % 3] === b) return loopIds; if (t[k] === b && t[(k + 1) % 3] === a) return [...loopIds].reverse(); } }
  return loopIds;
}

/**
 * The kept triangles of a body and the sheet made one mesh. `keep`: { P, tris, ids (a face number per triangle) } — its
 * open edges are exactly the loop's; `loopIds`: the loop's points in loop order starting at share 0; `sheet`: fillSurface's
 * record. → { P (Float64Array), I, faceID, fromSheet (count of sheet triangles) }.
 */
export function joinSheet(keep, loopIds, loop, sheet, sheetIds, baseID) {
  const P = keep.P.map((p) => [...p]);
  const eps = Math.max(1e-4, loop.len * 1e-6);
  const shareOf = loop.cum;   // the loop record's points are the body's, in this order
  // every point of the common rim by its distance along the loop
  const ring = loopIds.map((v, i) => ({ d: shareOf[i], v, body: true }));
  const map = new Map();
  for (const r of sheet.rim) {
    const d = r.share * loop.len;
    let found = ring.find((q) => Math.abs(q.d - d) < eps || Math.abs(Math.abs(q.d - d) - loop.len) < eps);
    if (!found) { found = { d, v: P.length, body: false }; P.push(pointAt(loop, r.share)); ring.push(found); }
    map.set(r.v, found.v);
  }
  ring.sort((a, b) => a.d - b.d);
  const n = sheet.P.length / 3;
  for (let v = 0; v < n; v++) if (!map.has(v)) { map.set(v, P.length); P.push(at(sheet.P, v)); }

  const tris = [], faceID = [];
  keep.tris.forEach((t, i) => { tris.push([...t]); faceID.push(keep.ids[i]); });
  const nBody = tris.length;
  const sheetTris = [];
  for (let t = 0; t < sheet.I.length / 3; t++) sheetTris.push({ t: [0, 1, 2].map((k) => map.get(sheet.I[t * 3 + k])), id: baseID + sheet.triFace[t] });

  // split the edge (a → b) of a triangle list at the points `mid` (in order from a to b)
  const splitter = (list) => {
    const where = new Map();
    list.forEach((e, i) => { for (let k = 0; k < 3; k++) where.set(dkey(e.t[k], e.t[(k + 1) % 3]), i); });
    return (a, b, mid) => {
      let i = where.get(dkey(a, b)), rev = false;
      if (i === undefined) { i = where.get(dkey(b, a)); rev = true; }
      if (i === undefined) refuse('formfill.err.join');
      if (rev) { [a, b] = [b, a]; mid = [...mid].reverse(); }
      for (const p of mid) {
        const t = list[i].t, k = t.findIndex((x, j) => x === a && t[(j + 1) % 3] === b), c = t[(k + 2) % 3];
        list[i].t = [a, p, c];
        list.push({ t: [p, b, c], id: list[i].id });
        where.set(dkey(a, p), i); where.set(dkey(p, c), i); where.set(dkey(c, a), i);
        const j = list.length - 1;
        where.set(dkey(p, b), j); where.set(dkey(b, c), j); where.set(dkey(c, p), j);
        where.delete(dkey(a, b));
        a = p; i = j;
      }
    };
  };
  const bodyList = tris.map((t, i) => ({ t, id: faceID[i] }));
  const bodySplit = splitter(bodyList), sheetSplit = splitter(sheetTris);
  const m = ring.length;
  const run = (isEnd, split) => {
    const ends = ring.map((q, i) => (isEnd(q) ? i : -1)).filter((i) => i >= 0);
    ends.forEach((i, j) => {
      const k = ends[(j + 1) % ends.length];
      const mid = [];
      for (let x = (i + 1) % m; x !== k; x = (x + 1) % m) mid.push(ring[x].v);
      if (mid.length) split(ring[i].v, ring[k].v, mid);
    });
  };
  const sheetRim = new Set([...map].filter(([v]) => sheet.rim.some((r) => r.v === v)).map(([, w]) => w));
  run((q) => q.body, bodySplit);
  run((q) => sheetRim.has(q.v), sheetSplit);

  const all = [...bodyList, ...sheetTris];
  // closed: every edge once each way
  const dir = new Map();
  for (const e of all) for (let k = 0; k < 3; k++) { const key = dkey(e.t[k], e.t[(k + 1) % 3]); dir.set(key, (dir.get(key) || 0) + 1); }
  let open = 0;
  for (const [key, c] of dir) {
    if (c > 1) refuse('formfill.err.join');
    if (!dir.has(dkey(key % 4194304, Math.floor(key / 4194304)))) open++;
  }
  // points no triangle uses (those of the taken faces) are dropped
  const used = new Int32Array(P.length).fill(-1), out = [];
  const I = new Uint32Array(all.length * 3);
  all.forEach((e, i) => e.t.forEach((v, k) => { if (used[v] < 0) { used[v] = out.length / 3; out.push(...P[v]); } I[i * 3 + k] = used[v]; }));
  const Pf = Float64Array.from(out);
  const cross = crossingPoint(Pf, I);
  if (cross) refuse('formfill.err.crosses', { x: +cross[0].toFixed(2), y: +cross[1].toFixed(2), z: +cross[2].toFixed(2) }, cross);
  return { P: Pf, I, faceID: Uint32Array.from(all, (e) => e.id), closed: open === 0, bodyTris: nBody };
}

export const meshVolume = (P, I) => {
  let v = 0;
  for (let k = 0; k < I.length; k += 3) v += V.dot(at(P, I[k]), V.cross(at(P, I[k + 1]), at(P, I[k + 2])));
  return v / 6;
};

// ---------------------------------------------------------------- loops on a body

/**
 * The segments of the picked edges (or of a face's outline) as point pairs of the welded mesh.
 * B: { mesh, faces, edges, triFace, edgeSegs, segEdge } as the kernel and the page have them.
 * spec: { edges: [edge numbers] } | { face: face number }. → { body, segs, keys: Map(point pair → edge key) }.
 */
export function segmentsOf(B, spec, body = weldMesh(B.mesh)) {
  const segs = [], keys = new Map();
  const triFace = B.triFace || B.mesh.triFace;
  if (spec.face !== undefined) {
    const use = new Map();
    body.tris.forEach((t, i) => { if (triFace[body.tri[i]] === spec.face) for (let k = 0; k < 3; k++) use.set(dkey(t[k], t[(k + 1) % 3]), [t[k], t[(k + 1) % 3]]); });
    for (const [a, b] of use.values()) if (!use.has(dkey(b, a))) segs.push([a, b]);
  } else {
    const want = new Set(spec.edges);
    const E = B.edgeSegs || B.mesh.edgeSegs, of = B.segEdge || B.mesh.segEdge;
    if (!E || !of) refuse('formfill.err.no_edges');
    for (let s = 0; s < of.length; s++) {
      if (!want.has(of[s])) continue;
      const a = body.id(at(E, 2 * s)), b = body.id(at(E, 2 * s + 1));
      if (a === undefined || b === undefined || a === b) continue;
      segs.push([a, b]);
      keys.set(ukey(a, b), B.edges[of[s]]?.key ?? null);
    }
  }
  return { body, segs, keys };
}

/**
 * The loop of a spec on a body, with the two sides of the skin. side: the face (number) on the side to take, or null
 * (the smaller area; other: true takes the other one). → { body, loop, ids, taken (Set of triangles), kept, faces (taken) }.
 */
export function findLoop(B, spec, { side = null, other = false, want = null } = {}) {
  const { body, segs, keys } = segmentsOf(B, spec);
  if (!segs.length) refuse('formfill.err.no_edges');
  const ch = chainSegments(segs);
  if (spec.face !== undefined && ch.loops.length > 1) refuse('formfill.err.inner');
  if (ch.bad === 'open') refuse('formfill.err.open');
  if (ch.bad) refuse('formfill.err.loops', { n: 2 });
  if (ch.loops.length !== 1) refuse('formfill.err.loops', { n: ch.loops.length });
  let ids = ch.loops[0];
  const triFace = B.triFace || B.mesh.triFace;
  const [A, C] = splitSkin(body, ids);
  const area = (set) => { let s = 0; for (const i of set) { const [a, b, c] = body.tris[i].map((v) => body.P[v]); s += V.len(V.cross(V.sub(b, a), V.sub(c, a))); } return s; };
  const holds = (set, f) => { for (const i of set) if (triFace[body.tri[i]] === f) return true; return false; };
  let taken;
  if (spec.face !== undefined) taken = holds(A, spec.face) ? A : C;
  else if (side !== null && holds(A, side) !== holds(C, side)) taken = holds(A, side) ? A : C;
  else taken = area(A) <= area(C) ? A : C;
  if (other) taken = taken === A ? C : A;
  const kept = new Set();
  body.tris.forEach((_, i) => { if (!taken.has(i)) kept.add(i); });
  ids = runWith(body, ids, taken);
  const pts = ids.map((v) => body.P[v]);
  const segKeys = ids.map((v, i) => keys.get(ukey(v, ids[(i + 1) % ids.length])) ?? null);
  const loop = loopRecord(pts, { want, keys: segKeys });
  const first = pts.indexOf(loop.pts[0]);
  ids = ids.map((_, i) => ids[(first + i) % ids.length]);
  const faces = [...new Set([...taken].map((i) => triFace[body.tri[i]]).filter((f) => f >= 0))];
  return { body, loop, ids, taken, kept, faces };
}

/** The rim of a surface body as a loop: { body, loop, ids }. The sheet joined to it runs opposite to its triangles. */
export function rimLoop(sheetP, sheetI, { want = null } = {}) {
  const body = weldMesh({ positions: sheetP, indices: sheetI });
  const dir = new Set();
  for (const t of body.tris) for (let k = 0; k < 3; k++) dir.add(dkey(t[k], t[(k + 1) % 3]));
  const segs = [];
  for (const t of body.tris) for (let k = 0; k < 3; k++) if (!dir.has(dkey(t[(k + 1) % 3], t[k]))) segs.push([t[(k + 1) % 3], t[k]]);
  const ch = chainSegments(segs);
  if (ch.bad || ch.loops.length !== 1) refuse('formfill.err.rims', { n: ch.loops.length || 0 });
  let ids = ch.loops[0];
  if (!segs.some(([a, b]) => a === ids[0] && b === ids[1])) ids = [...ids].reverse();
  const loop = loopRecord(ids.map((v) => body.P[v]), { want });
  const first = ids.map((v) => body.P[v]).indexOf(loop.pts[0]);
  ids = ids.map((_, i) => ids[(first + i) % ids.length]);
  return { body, loop, ids };
}

// ---------------------------------------------------------------- what the step stores

const round6 = (p) => p.map((x) => +x.toFixed(6));

/**
 * The properties of a Form fill step for a pick: { edges: [edge numbers] } | { face: face number } | { sheet: { feature,
 * positions, indices } }. B as in segmentsOf. → { props, found } (found: findLoop's or rimLoop's record).
 */
export function planFill(B, spec, { per = [2, 2], mode = 'replace', side = null, other = false, auto = false } = {}) {
  if (spec.face !== undefined && isCurved(B, spec.face)) return planFace(B, spec.face, { per: auto ? null : per, mode });   // MW.1730
  let found, ref;
  if (spec.sheet) {
    found = rimLoop(spec.sheet.positions, spec.sheet.indices);
    ref = { sheet: spec.sheet.feature };
  } else {
    found = findLoop(B, spec, { side, other });
    if (spec.face !== undefined) ref = { on: { name: B.faces[spec.face].name, at: round6(B.faces[spec.face].at) } };
    else {
      const inner = found.faces.filter((i) => B.faces[i].name).sort((a, b) => B.faces[b].area - B.faces[a].area)[0];
      ref = { rim: spec.edges.map((i) => ({ faces: [...B.edges[i].faces], at: round6(B.edges[i].at) })), ...(inner !== undefined ? { inner: { name: B.faces[inner].name, at: round6(B.faces[inner].at) } } : {}) };
    }
  }
  const { loop } = found, built = buildCage(loop, per);
  return { found, props: { ...ref, cage: built.cage, hold: built.hold, sides: loop.sides, mode, want: { dir: loop.dir.map((x) => +x.toFixed(9)), key: loop.key }, level: null } };
}

/** How many sides the picked edges make so far (shown while picking). → { sides, closed }. */
export function sideCount(B, edges) {
  const { body, segs } = segmentsOf(B, { edges });
  const adj = new Map();
  for (const [a, b] of segs) for (const [x, y] of [[a, b], [b, a]]) { if (!adj.has(x)) adj.set(x, new Set()); adj.get(x).add(y); }
  const sharp = (a, v, b) => { const u = V.sub(body.P[v], body.P[a]), w = V.sub(body.P[b], body.P[v]), l = V.len(u) * V.len(w); return l > 0 && V.dot(u, w) / l < CORNER_COS; };
  let corners = 0, ends = 0;
  for (const [v, l] of adj) { if (l.size === 1) ends++; else if (l.size === 2) { const [a, b] = l; if (sharp(a, v, b)) corners++; } else corners++; }
  return ends ? { sides: corners + ends / 2, closed: false } : { sides: corners || (segs.length ? MAX_SIDES / 2 : 0), closed: segs.length > 0 };
}

bindFill({ FillRefused, MAX_PER_FACE, buildCage, chainSegments, fillSurface, findLoop, flatFill, newell, pointAt, segmentsOf });
