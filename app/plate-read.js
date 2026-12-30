/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plate-read.js — a flat plate in an opened file read back as an outline sketch, an Extrude, Holes and patterns (0.16 MW.1524;
 * DOM-free, no imports from the UI). Our own design.
 *
 *   readPlate(mesh, { surfs, triSurf }) → read   mesh = { positions, indices } in mm, part space; surfs/triSurf = the exact faces
 *                                                 a STEP file gave (meshimport.js), used to take true radii and centers
 *   buildPlate(P, part, read)                    → adds sketch, Extrude, hole sketches, Holes and patterns to `part`
 *   checkPlate(read, built)                      → { max, mean, volumeDiff, ok } of the file's points against the built mesh
 *
 *   1. the plate's direction: the direction most of the area faces; the two faces are the largest level each way.
 *   2. the outline and windows: the rim of the better covered face, traced into lines, arcs and circles.
 *   3. holes: the round walls square to the plate (plain, counterbored, countersunk; through or blind).
 *   4. equal holes grouped: grid, row, bolt circle, single.
 * A body that is no plate is refused with `why` (a word the caller turns into a sentence) and `vars`.
 */
import { frameFor } from './vec.js';
import { newSketch, addPoint, addConstraint } from './sketch.js';
import { solveSketch } from './solver.js';
import { decodeMesh, UNITS } from './meshimport.js';
import { stepMaps } from './import-place.js';   // 0.16 MW.1648

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const hyp = Math.hypot;
const tidy = (v, d = 6) => Number(v.toFixed(d)) + 0;
const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const DEG = Math.PI / 180;

export class NotPlate extends Error { constructor(why, vars = {}) { super(why); this.why = why; this.vars = vars; } }
const no = (why, vars) => { throw new NotPlate(why, vars); };

// ------------------------------------------------------------------------------------------------ the mesh

function weld(mesh) {
  const P0 = mesh.positions, I0 = mesh.indices, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P0.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P0[i + k]); hi[k] = Math.max(hi[k], P0[i + k]); }
  const size = len(sub(hi, lo)) || 1, q = size * 1e-6, map = new Map(), P = [], remap = new Int32Array(P0.length / 3);
  for (let i = 0; i < P0.length / 3; i++) {
    const key = Math.round((P0[i * 3] - lo[0]) / q) + ',' + Math.round((P0[i * 3 + 1] - lo[1]) / q) + ',' + Math.round((P0[i * 3 + 2] - lo[2]) / q);
    let id = map.get(key);
    if (id === undefined) { id = P.length; map.set(key, id); P.push([P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]]); }
    remap[i] = id;
  }
  const tris = [], mid = mul(add(lo, hi), 0.5); let volume = 0;
  for (let i = 0; i < I0.length; i += 3) {
    const v = [remap[I0[i]], remap[I0[i + 1]], remap[I0[i + 2]]];
    if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
    const [a, b, c] = v.map((k) => P[k]), n = cross(sub(b, a), sub(c, a)), l = len(n);
    volume += dot(sub(a, mid), cross(sub(b, mid), sub(c, mid))) / 6;
    if (l > 0) tris.push({ v, n: mul(n, 1 / l), area: l / 2, src: i / 3 });
  }
  const edges = new Map();
  for (const t of tris) for (let k = 0; k < 3; k++) { const a = t.v[k], b = t.v[(k + 1) % 3], key = a < b ? a + ':' + b : b + ':' + a; edges.set(key, (edges.get(key) || 0) + (a < b ? 1 : -1)); }
  let closed = tris.length > 3;
  for (const s of edges.values()) if (s !== 0) { closed = false; break; }
  return { P, tris, volume, closed, size, lo, hi };
}

/** The direction most of the area is square to (both ways counted together). */
function mainDirection(tris) {
  const buckets = new Map();
  for (const t of tris) {
    let n = t.n; const k = [0, 1, 2].reduce((b, i) => (Math.abs(n[i]) > Math.abs(n[b]) ? i : b), 0);
    if (n[k] < 0) n = mul(n, -1);
    const key = n.map((x) => Math.round(x * 6)).join();
    const b = buckets.get(key) || { a: 0, n: [0, 0, 0] };
    b.a += t.area; b.n = add(b.n, mul(n, t.area)); buckets.set(key, b);
  }
  let best = null, bestA = -1;
  for (const b of [...buckets.values()].sort((x, y) => y.a - x.a).slice(0, 8)) {
    let n = norm(b.n), a = 0;
    for (let it = 0; it < 4; it++) {
      let s = [0, 0, 0]; a = 0;
      for (const t of tris) { const d = dot(t.n, n); if (Math.abs(d) > Math.cos((it < 2 ? 20 : 12) * DEG)) { s = add(s, mul(t.n, Math.sign(d) * t.area)); a += t.area; } }
      n = norm(s);
    }
    if (a > bestA) { bestA = a; best = n; }
  }
  return best;
}

/** Levels along n of the triangles facing way `s` (+1 / -1): [{ w, area, tris }] by level. */
function levels(M, n, s, gap) {
  const list = M.tris.filter((t) => s * dot(t.n, n) > 0.8).map((t) => ({ t, w: (dot(M.P[t.v[0]], n) + dot(M.P[t.v[1]], n) + dot(M.P[t.v[2]], n)) / 3 })).sort((a, b) => a.w - b.w);
  const out = [];
  for (const x of list) {
    const g = out[out.length - 1];
    if (g && x.w - g.last <= gap) { g.area += x.t.area; g.sum += x.w * x.t.area; g.last = x.w; g.tris.push(x.t); } else out.push({ area: x.t.area, sum: x.w * x.t.area, last: x.w, tris: [x.t] });
  }
  return out.map((g) => ({ w: g.sum / g.area, area: g.area, tris: g.tris }));
}

/** Least squares of points to two parallel planes (one shared normal): the normal near n. */
function refineNormal(M, n, faces) {
  const u = norm(Math.abs(n[0]) < 0.9 ? cross(n, [1, 0, 0]) : cross(n, [0, 1, 0])), v = cross(n, u);
  let Suu = 0, Suv = 0, Svv = 0, Suw = 0, Svw = 0;
  for (const f of faces) {
    const pts = [...new Set(f.flatMap((t) => t.v))].map((i) => M.P[i]);
    if (pts.length < 3) continue;
    const c = mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length);
    const ws = pts.map((p) => dot(sub(p, c), n)), mw = median(ws), spread = Math.max(1e-6, 1.4826 * median(ws.map((w) => Math.abs(w - mw))));
    pts.forEach((p, i) => {
      if (Math.abs(ws[i] - mw) > 3 * spread + 1e-6) return;
      const d = sub(p, c), a = dot(d, u), b = dot(d, v), w = ws[i];
      Suu += a * a; Suv += a * b; Svv += b * b; Suw += a * w; Svw += b * w;
    });
  }
  const det = Suu * Svv - Suv * Suv;
  if (!(Math.abs(det) > 1e-9)) return n;
  const a = (Suw * Svv - Svw * Suv) / det, b = (Svw * Suu - Suw * Suv) / det;
  return norm(sub(n, add(mul(u, a), mul(v, b))));
}

// ------------------------------------------------------------------------------------------------ 2D fitting

/** Least-squares circle through [[x, y]] (algebraic start, then geometric steps). → { x, y, r, max, rms } or null. */
export function fitCircle(pts) {
  const n = pts.length;
  if (n < 3) return null;
  let mx = 0, my = 0; for (const [x, y] of pts) { mx += x / n; my += y / n; }
  let Suu = 0, Suv = 0, Svv = 0, Su = 0, Sv = 0;
  for (const [x, y] of pts) { const u = x - mx, v = y - my, z = u * u + v * v; Suu += u * u; Suv += u * v; Svv += v * v; Su += u * z; Sv += v * z; }
  const det = Suu * Svv - Suv * Suv;
  if (!(det > 1e-12 * (Suu + Svv) * (Suu + Svv))) return null;
  const uc = (Su * Svv - Sv * Suv) / (2 * det), vc = (Sv * Suu - Su * Suv) / (2 * det);
  let cx = mx + uc, cy = my + vc, r = Math.sqrt(uc * uc + vc * vc + (Suu + Svv) / n);
  for (let it = 0; it < 8; it++) {
    const J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], g = [0, 0, 0];
    for (const [x, y] of pts) {
      const dx = x - cx, dy = y - cy, d = hyp(dx, dy) || 1e-12, e = d - r, j = [-dx / d, -dy / d, -1];
      for (let a = 0; a < 3; a++) { g[a] += j[a] * e; for (let b = 0; b < 3; b++) J[a][b] += j[a] * j[b]; }
    }
    const s = solve3(J, g);
    if (!s) break;
    cx -= s[0]; cy -= s[1]; r -= s[2];
    if (hyp(...s) < 1e-10) break;
  }
  let max = 0, ss = 0;
  for (const [x, y] of pts) { const e = Math.abs(hyp(x - cx, y - cy) - r); max = Math.max(max, e); ss += e * e; }
  return { x: cx, y: cy, r, max, rms: Math.sqrt(ss / n) };
}
function solve3(A, b) {
  const m = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (!(Math.abs(m[p][c]) > 1e-12)) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 3; r++) if (r !== c) { const f = m[r][c] / m[c][c]; for (let k = c; k < 4; k++) m[r][k] -= f * m[c][k]; }
  }
  return [m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2]];
}

/** Total least squares line: { x, y (a point), dx, dy (unit, from first to last), max, rms }. */
function fitLine(pts) {
  const n = pts.length;
  let mx = 0, my = 0; for (const [x, y] of pts) { mx += x / n; my += y / n; }
  let Sxx = 0, Sxy = 0, Syy = 0;
  for (const [x, y] of pts) { Sxx += (x - mx) ** 2; Sxy += (x - mx) * (y - my); Syy += (y - my) ** 2; }
  const a = 0.5 * Math.atan2(2 * Sxy, Sxx - Syy);
  let dx = Math.cos(a), dy = Math.sin(a);
  if (dx * (pts[n - 1][0] - pts[0][0]) + dy * (pts[n - 1][1] - pts[0][1]) < 0) { dx = -dx; dy = -dy; }
  let max = 0, ss = 0;
  for (const [x, y] of pts) { const e = Math.abs((x - mx) * dy - (y - my) * dx); max = Math.max(max, e); ss += e * e; }
  return { x: mx, y: my, dx, dy, max, rms: Math.sqrt(ss / n) };
}

/** Degrees the points go round (cx, cy), signed, step by step; null when a step is too wide or turns back. */
function sweep(pts, c, back) {
  let total = 0, widest = 0, way = 0;
  for (let i = 1; i < pts.length; i++) {
    let d = Math.atan2(pts[i][1] - c.y, pts[i][0] - c.x) - Math.atan2(pts[i - 1][1] - c.y, pts[i - 1][0] - c.x);
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    if (Math.abs(d) * c.r > back) { if (way && Math.sign(d) !== way) return null; way = way || Math.sign(d); }
    total += d; widest = Math.max(widest, Math.abs(d));
  }
  return widest > 50 * DEG ? null : total;
}

/**
 * A closed loop of points → pieces in order [{ type: 'line' | 'arc', i, j (first and last point, j may pass the end), ...fit }].
 * Greedy: of all runs that fit a line or an arc within `tol`, the longest is taken, then the longest in what is left, and so on.
 */
export function segmentLoop(loop, tol) {
  const n = loop.length, at = (i) => loop[((i % n) + n) % n];
  const run = (i, j) => { const out = []; for (let k = i; k <= j; k++) out.push(at(k)); return out; };
  const lengthOf = (i, j) => { let s = 0; for (let k = i; k < j; k++) s += hyp(at(k + 1)[0] - at(k)[0], at(k + 1)[1] - at(k)[1]); return s; };
  const lineOk = (i, j) => { const f = fitLine(run(i, j)); return f.max <= tol ? f : null; };
  const arcOk = (i, j) => {
    if (j - i < 3) return null;
    const pts = run(i, j), f = fitCircle(pts);
    if (!f || f.max > tol || f.r > 1e4) return null;
    const s = sweep(pts, f, 2 * tol);
    if (s === null) return null;
    return { ...f, sweep: s };
  };
  const used = new Uint8Array(n), pieces = [];   // used[k]: the edge k → k + 1 belongs to a piece
  const reach = (i, limit, ok) => {   // the furthest j with ok(i, j), by doubling then halving
    let good = 0, goodJ = 0, step = 2, j = i + 1;
    while (j <= limit) { const f = ok(i, j); if (f) { good = f; goodJ = j; } else if (j - i > 6) break; if (j === limit) break; j = Math.min(limit, j + step); step *= 2; }
    let lo = goodJ || i, hi = Math.min(limit, j);
    while (hi - lo > 1) { const m = (lo + hi) >> 1, f = ok(i, m); if (f) { lo = m; good = f; goodJ = m; } else hi = m; }
    return good ? { j: goodJ, f: good } : null;
  };
  const best = () => {
    let top = null;
    const free = used.indexOf(1) < 0;
    const stride = Math.max(1, Math.floor(n / 240));
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      if (i % stride && !(i === 0 || used[i - 1])) continue;
      let limit = i; while (limit < i + n - (free ? 1 : 0) && !used[limit % n]) limit++;
      for (const [type, ok] of [['line', lineOk], ['arc', arcOk]]) {
        const r = reach(i, limit, ok);
        if (!r || (type === 'arc' && Math.abs(r.f.sweep) < 12 * DEG)) continue;
        const L = lengthOf(i, r.j), score = type === 'line' ? L * 1.02 : L;
        if (!top || score > top.score) top = { type, i, j: r.j, f: r.f, L, score };
      }
    }
    return top;
  };
  const size = Math.max(...loop.map((p) => hyp(p[0] - loop[0][0], p[1] - loop[0][1])));
  const least = tol > 0.01 ? Math.max(8 * tol, 0.01 * size) : 0;   // a scan: shorter runs are corner noise
  for (let guard = 0; guard < 400; guard++) {
    const b = best();
    if (!b || b.L < least) break;
    // a run that could start a little earlier (the stride) is grown backwards
    const ok = b.type === 'line' ? lineOk : arcOk;
    while (b.j - b.i < n - 1 && !used[(b.i - 1 + n) % n]) { const f = ok(b.i - 1, b.j); if (!f) break; b.i--; b.f = f; }
    for (let k = b.i; k < b.j; k++) used[((k % n) + n) % n] = 1;
    const s = ((b.i % n) + n) % n;
    pieces.push({ type: b.type, i: s, j: s + (b.j - b.i), f: b.f });
  }
  pieces.sort((a, b) => a.i - b.i);
  if (!pieces.length) no('outline');
  // each piece measured again away from its ends (a scan: the ends carry the neighbor's points)
  for (const p of pieces) {
    const m = p.j - p.i, cut = tol > 0.01 ? Math.floor(m * 0.15) : 0;
    const pts = run(p.i + cut, p.j - cut);
    if (p.type === 'line') { p.f = fitLine(pts); p.pts = run(p.i, p.j); }
    else { const f = fitCircle(pts) || p.f; p.f = { ...f, sweep: p.f.sweep }; p.pts = run(p.i, p.j); }
    p.from = at(p.i); p.to = at(p.j);
  }
  return pieces;
}

// ------------------------------------------------------------------------------------------------ the rim of a face

/** The closed rims of a set of triangles, as lists of point numbers. */
function rims(tris) {
  const dir = new Set();
  for (const t of tris) for (let k = 0; k < 3; k++) dir.add(t.v[k] + ':' + t.v[(k + 1) % 3]);
  const next = new Map();
  for (const t of tris) for (let k = 0; k < 3; k++) { const a = t.v[k], b = t.v[(k + 1) % 3]; if (!dir.has(b + ':' + a)) { if (!next.has(a)) next.set(a, []); next.get(a).push(b); } }
  const out = [];
  for (const [start, list] of next) {
    while (list.length) {
      const loop = [start]; let v = list.pop(), guard = 0;
      while (v !== start && guard++ < 1e6) { loop.push(v); const l = next.get(v); if (!l || !l.length) break; v = l.pop(); }
      if (v === start && loop.length > 2) out.push(loop);
    }
  }
  return out;
}
const areaOf = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const distToLoop = (p, loop) => {
  let best = Infinity;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    const u = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
    best = Math.min(best, hyp(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy));
  }
  return best;
};

/** The loop as a full circle within tol, or null. */
function asCircle(pts, tol) {
  if (pts.length < 8) return null;
  const f = fitCircle(pts);
  if (!f || (tol > 0.01 ? f.rms > 0.6 * tol || f.max > 2.2 * tol : f.max > 0.004)) return null;
  const s = sweep([...pts, pts[0]], f, 2 * tol);
  return s !== null && Math.abs(Math.abs(s) - 2 * Math.PI) < 0.1 ? f : null;
}

// ------------------------------------------------------------------------------------------------ holes

/** The round walls about (x, y): cylinder radii with their spans along n, and a countersink cone. */
function wallsAbout(W, c, reach, tol) {
  const cyl = [], cone = [];
  for (const t of W.walls) {
    const [a, b, d] = t.v.map((i) => W.uvw[i]);
    const x = (a[0] + b[0] + d[0]) / 3 - c.x, y = (a[1] + b[1] + d[1]) / 3 - c.y, rho = hyp(x, y);
    if (rho > reach || rho < 1e-9) continue;
    const h = hyp(t.nu, t.nv);
    if (h < 0.3 || (t.nu * x + t.nv * y) / (h * rho) > -(tol > 0.01 ? 0.8 : 0.9)) continue;
    (Math.abs(t.nw) < 0.35 ? cyl : cone).push({ t, x, y, rho, ang: Math.atan2(y, x) });
  }
  return { cyl, cone };
}
const round = (items) => new Set(items.map((q) => Math.floor((q.ang + Math.PI) / (Math.PI / 6)) % 12)).size >= 9;

function holeAt(W, seed, reach, tol) {
  let c = { x: seed.x, y: seed.y };
  const gap = Math.max(1.5 * tol, 0.06);
  const clusters = () => {
    const { cyl, cone } = wallsAbout(W, c, reach, tol);
    const verts = new Map();
    for (const q of cyl) for (const i of q.t.v) verts.set(i, hyp(W.uvw[i][0] - c.x, W.uvw[i][1] - c.y));
    const sorted = [...verts].sort((a, b) => a[1] - b[1]), groups = [];
    for (const [i, r] of sorted) { const g = groups[groups.length - 1]; if (g && r - g.last <= gap) { g.ids.push(i); g.last = r; } else groups.push({ ids: [i], last: r }); }
    const out = [];
    for (const g of groups) {
      if (g.ids.length < 6) continue;
      const set = new Set(g.ids), tris = cyl.filter((q) => q.t.v.every((i) => set.has(i)));
      if (!round(tris)) continue;
      out.push({ ids: g.ids, r: median(g.ids.map((i) => verts.get(i))), lo: Math.min(...g.ids.map((i) => W.uvw[i][2])), hi: Math.max(...g.ids.map((i) => W.uvw[i][2])) });
    }
    return { out, cone };
  };
  let { out, cone } = clusters();
  if (out.length) {   // the common center from every round wall
    const pts = out[0].ids.map((i) => [W.uvw[i][0], W.uvw[i][1]]), f = fitCircle(pts);
    if (f && hyp(f.x - c.x, f.y - c.y) < Math.max(0.5, 5 * tol)) c = { x: f.x, y: f.y };
    ({ out, cone } = clusters());
    for (const g of out) {
      const d = g.ids.map((i) => hyp(W.uvw[i][0] - c.x, W.uvw[i][1] - c.y)), m = median(d), s = Math.max(1e-7, 1.4826 * median(d.map((x) => Math.abs(x - m))));
      const keep = d.filter((x) => Math.abs(x - m) <= 3 * s);
      g.r = tol > 0.01 ? keep.reduce((a, b) => a + b, 0) / keep.length : m;
      g.spread = s / Math.sqrt(keep.length);
    }
  }
  // the countersink: radius against height on the sloping walls
  let sink = null;
  if (cone.length >= 8 && round(cone)) {
    const pts = [...new Set(cone.flatMap((q) => q.t.v))].map((i) => [W.uvw[i][2], hyp(W.uvw[i][0] - c.x, W.uvw[i][1] - c.y)]);
    const n = pts.length, mw = pts.reduce((a, p) => a + p[0], 0) / n, mr = pts.reduce((a, p) => a + p[1], 0) / n;
    let sww = 0, swr = 0; for (const [w, r] of pts) { sww += (w - mw) ** 2; swr += (w - mw) * (r - mr); }
    if (sww > 1e-8) {
      const b = swr / sww, res = Math.max(...pts.map(([w, r]) => Math.abs(r - mr - b * (w - mw))));
      if (Math.abs(b) > Math.tan(15 * DEG) && res <= Math.max(5 * tol, 0.08)) {
        const lo = Math.min(...pts.map((p) => p[0])), hi = Math.max(...pts.map((p) => p[0]));
        sink = { lo, hi, at: (w) => mr + b * (w - mw), angle: 2 * Math.atan(Math.abs(b)) / DEG, side: b > 0 ? 1 : -1 };
      }
    }
  }
  return { x: c.x, y: c.y, walls: out, sink };
}

/** The level of a flat floor inside radius R about the hole, between the faces (null when none). */
function floorAt(W, x, y, r0, R, near, tol) {
  const ws = [];
  for (const t of W.M.tris) {
    if (Math.abs(dot(t.n, W.n)) < 0.7) continue;
    if (!t.v.every((i) => { const q = W.uvw[i], d = hyp(q[0] - x, q[1] - y); return d <= R + 3 * tol + 0.02 && d >= r0 - 3 * tol - 0.02 && Math.abs(q[2] - near) <= Math.max(6 * tol, 0.15); })) continue;
    for (const i of t.v) ws.push(W.uvw[i][2]);
  }
  return ws.length ? median(ws) : null;
}

/** One hole from its walls → { kind, x, y, d, depth, through, side (+1 opens on the top face), ... } or null. */
function classify(W, h, T, tol) {
  const near = (a, b) => Math.abs(a - b) <= Math.max(4 * tol, 0.03);
  const walls = h.walls.slice().sort((a, b) => a.r - b.r);
  if (!walls.length) return null;
  const bore = walls[0];
  let out = { x: h.x, y: h.y, d: 2 * bore.r, spread: bore.spread || 0, kind: 'simple' };
  let side, floor = null;
  if (h.sink) {
    side = h.sink.side > 0 ? 1 : -1;
    const face = side > 0 ? T : 0;
    if (!near(side > 0 ? h.sink.hi : h.sink.lo, face)) no('hole_odd');
    Object.assign(out, { kind: 'csink', csinkD: 2 * h.sink.at(face), csinkAngle: h.sink.angle });
  } else if (walls.length > 1) {
    const big = walls[1];
    if (walls.length > 2) no('hole_odd');
    side = near(big.hi, T) ? 1 : near(big.lo, 0) ? -1 : no('hole_inside');
    const f = floorAt(W, h.x, h.y, bore.r, big.r, side > 0 ? big.lo : big.hi, tol) ?? (side > 0 ? big.lo : big.hi);
    Object.assign(out, { kind: 'cbore', cboreD: 2 * big.r, cboreDepth: side > 0 ? T - f : f });
  }
  const top = near(bore.hi, T) || (side === 1 && (out.kind !== 'simple')), bot = near(bore.lo, 0) || (side === -1 && (out.kind !== 'simple'));
  const reachesTop = near(bore.hi, T), reachesBot = near(bore.lo, 0);
  if (side === undefined) {
    if (reachesTop && reachesBot) { side = 1; }
    else if (reachesTop) side = 1;
    else if (reachesBot) side = -1;
    else no('hole_inside');
  }
  const far = side > 0 ? reachesBot : reachesTop;
  if (far) { out.through = true; out.depth = T; }
  else {
    out.through = false;
    floor = floorAt(W, h.x, h.y, 0, bore.r, side > 0 ? bore.lo : bore.hi, tol) ?? (side > 0 ? bore.lo : bore.hi);
    out.depth = side > 0 ? T - floor : floor;
    if (!(out.depth > 0 && out.depth < T)) no('hole_inside');
  }
  void top; void bot;
  out.side = side;
  return out;
}

// ------------------------------------------------------------------------------------------------ grouping

/** Equal holes: the same kind and sizes, opening the same side. */
const sameHole = (a, b, t) => a.kind === b.kind && a.side === b.side && a.through === b.through && ['d', 'cboreD', 'cboreDepth', 'csinkD', 'csinkAngle'].every((k) => Math.abs((a[k] || 0) - (b[k] || 0)) < t) && (a.through || Math.abs(a.depth - b.depth) < t);

/** The best grid, row or bolt circle among points [[x, y]] (plate axes) → { type, ids, ... } or null. */
function bestGroup(pts, tol) {
  const n = pts.length, near = (a, b) => hyp(a[0] - b[0], a[1] - b[1]) <= tol;
  const find = (q) => { for (let i = 0; i < n; i++) if (near(pts[i], q)) return i; return -1; };
  let best = null;
  const offer = (g, rank) => { if (!best || g.ids.length > best.ids.length || (g.ids.length === best.ids.length && rank > best.rank)) best = { ...g, rank }; };
  // grids along the plate's axes: the steps are differences between points that share a row or a column
  const steps = (k) => { const s = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const d = pts[j][k] - pts[i][k]; if (d > tol && Math.abs(pts[j][1 - k] - pts[i][1 - k]) <= tol && !s.some((x) => Math.abs(x - d) <= tol)) s.push(d); } return s.sort((a, b) => a - b); };
  const sx = steps(0), sy = steps(1);
  for (const dx of sx) for (const dy of sy) for (let o = 0; o < n; o++) {
    const cells = new Map();
    for (let p = 0; p < n; p++) {
      const i = Math.round((pts[p][0] - pts[o][0]) / dx), j = Math.round((pts[p][1] - pts[o][1]) / dy);
      if (near(pts[p], [pts[o][0] + i * dx, pts[o][1] + j * dy])) cells.set(i + ',' + j, p);
    }
    if (cells.size < 4) continue;
    // the connected block round the origin, then its bounding rectangle
    const seen = new Set(['0,0']), queue = [[0, 0]];
    while (queue.length) { const [i, j] = queue.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const key = (i + a) + ',' + (j + b); if (cells.has(key) && !seen.has(key)) { seen.add(key); queue.push([i + a, j + b]); } } }
    const at = [...seen].map((k) => k.split(',').map(Number));
    const i0 = Math.min(...at.map((c) => c[0])), i1 = Math.max(...at.map((c) => c[0])), j0 = Math.min(...at.map((c) => c[1])), j1 = Math.max(...at.map((c) => c[1]));
    const nx = i1 - i0 + 1, ny = j1 - j0 + 1;
    if (nx < 2 || ny < 2 || seen.size < 4 || nx * ny - seen.size > 0.1 * nx * ny + 1e-9) continue;
    const ids = [...seen].map((k) => cells.get(k));
    offer({ type: 'grid', ids, nx, ny, dx, dy, origin: [pts[o][0] + i0 * dx, pts[o][1] + j0 * dy], cells: at.map(([i, j]) => [i - i0, j - j0]) }, 3 + (nx * ny === seen.size ? 0.5 : 0));
  }
  // rows: three or more at equal steps, any direction
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    if (a === b) continue;
    const d = [pts[b][0] - pts[a][0], pts[b][1] - pts[a][1]];
    if (find([pts[a][0] - d[0], pts[a][1] - d[1]]) >= 0) continue;
    const ids = [a, b];
    for (let k = 2; ; k++) { const i = find([pts[a][0] + k * d[0], pts[a][1] + k * d[1]]); if (i < 0) break; ids.push(i); }
    if (ids.length >= 3) offer({ type: 'row', ids, step: hyp(...d), dir: [d[0] / hyp(...d), d[1] / hyp(...d)], origin: pts[a] }, 2 + (Math.abs(d[0]) <= tol || Math.abs(d[1]) <= tol ? 0.5 : 0));
  }
  // bolt circles: three or more at equal angles all round, four or more on a part of the circle
  const tried = [];
  for (let a = 0; a < n && n <= 80; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) {
    const f = fitCircle([pts[a], pts[b], pts[c]]);
    if (!f || f.r > 1e4 || tried.some((q) => hyp(q.x - f.x, q.y - f.y) <= tol && Math.abs(q.r - f.r) <= tol)) continue;
    tried.push(f);
    const on = [];
    for (let i = 0; i < n; i++) if (Math.abs(hyp(pts[i][0] - f.x, pts[i][1] - f.y) - f.r) <= tol) on.push({ i, a: Math.atan2(pts[i][1] - f.y, pts[i][0] - f.x) });
    if (on.length < 3) continue;
    on.sort((p, q) => p.a - q.a);
    const m = on.length, gap = (k) => { let d = on[(k + 1) % m].a - on[k % m].a; if (d <= 0) d += 2 * Math.PI; return d; };
    const slack = Math.max(0.3 * DEG, tol / f.r * 1.5);
    const full = on.every((_, k) => Math.abs(gap(k) - 2 * Math.PI / m) <= slack);
    if (full) { offer({ type: 'circle', ids: on.map((q) => q.i), cx: f.x, cy: f.y, r: f.r, start: on[0].a, count: m, angle: 360 }, 1.5); continue; }
    for (let s = 0; s < m; s++) {
      const g = gap(s); if (g > Math.PI / 2 + slack) continue;
      if (Math.abs(gap(s + m - 1) - g) <= slack) continue;
      let k = 1; while (k < m - 1 && Math.abs(gap(s + k) - g) <= slack) k++;
      if (k + 1 >= 4) offer({ type: 'circle', ids: Array.from({ length: k + 1 }, (_, i) => on[(s + i) % m].i), cx: f.x, cy: f.y, r: f.r, start: on[s].a, count: k + 1, angle: k * g / DEG }, 1);
    }
  }
  return best;
}

export function groupHoles(holes, tol = 0.06, size = 0.051) {
  const groups = [], kinds = [];
  for (const h of holes) { const k = kinds.find((l) => sameHole(l[0], h, size)); if (k) k.push(h); else kinds.push([h]); }
  // one group, one size: the mean of its members, on the grid they were rounded to
  for (const l of kinds) for (const key of ['d', 'cboreD', 'cboreDepth', 'csinkD', 'depth']) { if (l.length < 2 || l[0][key] === undefined) continue; const vals = l.map((h) => h[key]), m = vals.reduce((a, b) => a + b, 0) / vals.length, v = vals.reduce((b, x) => (Math.abs(x - m) < Math.abs(b - m) ? x : b)); for (const h of l) h[key] = v; }
  for (const list of kinds) {
    let rest = list.slice();
    while (rest.length >= 3 && rest.length <= 400) {
      const g = bestGroup(rest.map((h) => [h.x, h.y]), tol);
      if (!g) break;
      const members = g.ids.map((i) => rest[i]);
      groups.push({ ...g, holes: members });
      rest = rest.filter((h) => !members.includes(h));
    }
    for (const h of rest) groups.push({ type: 'single', holes: [h] });
  }
  return groups.sort((a, b) => b.holes.length - a.holes.length);
}

// ------------------------------------------------------------------------------------------------ reading

export function readPlate(mesh, opts = {}) {
  try { return read(mesh, opts); }
  catch (e) { if (!(e instanceof NotPlate)) throw e; return { ok: false, why: e.why, vars: e.vars }; }
}

function read(mesh, { surfs = null, triSurf = null } = {}) {
  const M = weld(mesh);
  if (M.tris.length < 8) no('empty');
  let n = mainDirection(M.tris);
  const exact = !!(surfs && triSurf);
  if (exact) { const p = surfs.find((q) => q.type === 'plane' && Math.abs(dot(q.n, n)) > Math.cos(1 * DEG)); if (p) n = mul(p.n, Math.sign(dot(p.n, n))); }
  const gap0 = Math.max(0.3, M.size * 1e-3);
  const pick = (dir, gap) => { const l = levels(M, n, dir, gap).sort((a, b) => b.area - a.area); if (!l.length) no('one_face'); return l; };
  let ups = pick(1, gap0), downs = pick(-1, gap0);
  if (!exact) {   // the normal from the two faces themselves
    for (let i = 0; i < 2; i++) { n = refineNormal(M, n, [ups[0].tris, downs[0].tris]); ups = pick(1, gap0); downs = pick(-1, gap0); }
  }
  // Up: along the world axis the direction sits on, when it nearly does; a plate's normal is pointed up (+Y first)
  const k = n.findIndex((c) => Math.abs(c) > Math.cos(0.3 * DEG));
  let flip = (k >= 0 ? n[k] : Math.abs(n[1]) > 0.1 ? n[1] : Math.abs(n[2]) > 0.1 ? n[2] : n[0]) < 0;
  if (flip) { n = mul(n, -1); [ups, downs] = [downs, ups]; }
  const residual = [];
  for (const f of [ups[0], downs[0]]) { const ws = f.tris.flatMap((t) => t.v.map((i) => dot(M.P[i], n))), m = median(ws); for (const w of ws) residual.push(Math.abs(w - m)); }
  let noise = 1.4826 * median(residual);
  if (noise > 0.002) { const clip = residual.filter((r) => r <= 3 * noise); noise = 1.4826 * median(clip); }
  if (noise < 0.002) noise = 0;
  const scan = noise > 0;
  if (k >= 0 && (!scan ? true : Math.abs(n[k]) > Math.cos(0.1 * DEG))) n = [0, 1, 2].map((i) => (i === k ? Math.sign(n[k]) : 0));
  const tol = scan ? Math.max(0.01, 3 * noise) : 0.004;
  const tw = scan ? Math.max(0.02, 4.8 * noise) : 0.004;
  const w = M.P.map((p) => dot(p, n));
  const faceLevel = (g) => {   // the middle of the face's points, then the mean of those within three spreads of it
    const m = median(g.tris.map((t) => (w[t.v[0]] + w[t.v[1]] + w[t.v[2]]) / 3));
    if (!scan) return m;
    let sum = 0, n2 = 0; for (const x of w) if (Math.abs(x - m) <= 3 * noise) { sum += x; n2++; }
    return n2 ? sum / n2 : m;
  };
  const wTop = faceLevel(ups[0]), wBot = faceLevel(downs[0]);
  const T = wTop - wBot;
  if (!(T > 0)) no('not_flat');
  // material above or below the two faces: a step, or a bent or raised part
  let above = 0; for (const x of w) above = Math.max(above, x - wTop, wBot - x);
  if (above > Math.max(tw * 1.5, 0.02)) {
    const big = (list) => list.filter((g) => g.area > 0.15 * list[0].area).length > 1;
    no(big(ups) || big(downs) ? 'steps' : 'not_flat', { height: tidy(above, 2) });
  }

  // the frame of the plate, then every point as (u, v, height above the bottom face)
  const F = frameFor(n, mul(n, wBot));
  const u0 = M.P.map((p) => [dot(sub(p, F.o), F.x), dot(sub(p, F.o), F.y), dot(p, n) - wBot]);
  const onFace = (level) => M.tris.filter((t) => t.v.every((i) => Math.abs(u0[i][2] - level) <= tw));
  const faces = [onFace(T), onFace(0)], areas = faces.map((f) => f.reduce((a, t) => a + t.area, 0));
  const loopsOf = (tris) => rims(tris).map((l) => { const pts = l.map((i) => u0[i]); return { pts, area: areaOf(pts) }; }).filter((l) => Math.abs(l.area) > 1e-6).sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
  const both = faces.map(loopsOf);
  if (!both[0].length && !both[1].length) no('one_face');
  const better = areas[0] >= areas[1] * 0.999 ? 0 : 1;
  const outer = both[better][0];
  if (!outer) no('outline');
  const inner = both[better].slice(1).filter((l) => !scan || Math.abs(l.area) > Math.max(1, 30 * tol * tol));

  // coverage: both faces at least half there
  const circles = inner.map((l) => asCircle(l.pts, tol));
  const outlineArea = Math.abs(outer.area), openArea = inner.reduce((a, l) => a + Math.abs(l.area), 0);
  for (const a of areas) if (a < 0.5 * (outlineArea - openArea)) no('half', { pct: Math.round(100 * a / Math.max(1e-9, outlineArea - openArea)) });

  // the walls: everything that is on neither face and not parallel to them
  const walls = [];
  for (const t of M.tris) {
    const nw = dot(t.n, n);
    if (Math.abs(nw) > 0.97 || t.v.every((i) => Math.abs(u0[i][2] - T) <= 1.2 * tw) || t.v.every((i) => Math.abs(u0[i][2]) <= 1.2 * tw)) continue;
    const mid = (u0[t.v[0]][2] + u0[t.v[1]][2] + u0[t.v[2]][2]) / 3, band = Math.min(2 * tw, 0.15 * T);
    if (mid < band || mid > T - band) continue;
    walls.push({ v: t.v, nu: dot(t.n, F.x), nv: dot(t.n, F.y), nw, src: t.src });
  }
  const W = { M, n, uvw: u0, walls };

  // hole candidates: circle rims of both faces
  const seeds = [];
  const offer = (c, fromBetter) => { if (c && !seeds.some((s) => hyp(s.x - c.x, s.y - c.y) < Math.max(0.3 * Math.min(s.r, c.r), 4 * tol))) seeds.push({ x: c.x, y: c.y, r: c.r, rmax: c.r, fromBetter }); else if (c) { const s = seeds.find((q) => hyp(q.x - c.x, q.y - c.y) < Math.max(0.3 * Math.min(q.r, c.r), 4 * tol)); s.r = Math.min(s.r, c.r); s.rmax = Math.max(s.rmax, c.r); } };
  circles.forEach((c) => offer(c, true));
  for (const l of both[1 - better].slice(1)) offer(asCircle(l.pts, tol), false);
  const holes = [];
  for (const s of seeds) {
    const others = seeds.filter((q) => q !== s).map((q) => hyp(q.x - s.x, q.y - s.y) - q.rmax);
    const reach = Math.max(s.rmax * 1.15 + 4 * tol + 0.05, Math.min(s.rmax * 3 + 1, ...others.map((d) => d - 2 * tol), distToLoop([s.x, s.y], outer.pts) - 2 * tol));
    const h = holeAt(W, s, reach, tol);
    let hole = classify(W, h, T, tol);
    if (!hole) {   // seen from one face only (an open scan): a through hole of the rim's size
      if (!s.fromBetter || (M.closed && !scan)) continue;
      hole = { x: s.x, y: s.y, d: 2 * s.r, kind: 'simple', through: true, depth: T, side: 1, spread: 0, oneFace: true };
    }
    holes.push(hole);
  }
  // the windows: rims of the better face that are no hole (matched to a hole by center)
  const windows = [];
  inner.forEach((l, i) => {
    const c = circles[i];
    if (c && holes.some((h) => hyp(h.x - c.x, h.y - c.y) < Math.max(0.3 * c.r, 4 * tol))) return;
    if (c) no('hole_odd');
    windows.push(l);
  });

  // the walls of the body must stand square: every wall point lies on a rim of the better face or in a hole
  const slack = Math.max(4 * tol, 0.03);
  const rimsAll = [outer, ...windows].map((l) => l.pts);
  let lean = 0;
  const wallPts = [...new Set(walls.flatMap((t) => t.v))].map((i) => u0[i]);
  for (const t of walls) wallPts.push([0, 1, 2].map((k) => (u0[t.v[0]][k] + u0[t.v[1]][k] + u0[t.v[2]][k]) / 3));
  for (const p of wallPts) {
    if (holes.some((h) => hyp(p[0] - h.x, p[1] - h.y) <= Math.max(h.d, h.cboreD || 0, h.csinkD || 0) / 2 + slack)) continue;
    let d = Infinity; for (const l of rimsAll) { d = Math.min(d, distToLoop(p, l)); if (d <= slack) break; }
    if (d > slack) lean = Math.max(lean, d);
  }
  if (lean > Math.max(slack, T * Math.tan((scan ? 5 : 2) * DEG) * 0.5)) no('leaning', { off: tidy(lean, 2) });

  // the outline and windows as pieces
  const loops = [outer, ...windows].map((l, i) => {
    const c = asCircle(l.pts, tol);
    if (c) return { outer: i === 0, circle: c };
    const pts = l.pts.length > 2400 ? l.pts.filter((_, j) => j % Math.ceil(l.pts.length / 2400) === 0) : l.pts;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), narrow = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    return { outer: i === 0, pieces: segmentLoop(pts.map((p) => [p[0], p[1]]), scan ? Math.min(1.5 * tol, Math.max(0.7 * tol, 0.04 * narrow)) : tol) };
  });
  if (exact) snapToSurfaces(surfs, F, n, loops, holes);

  // the plate's own axes: along the longest straight edge of the outline (snapped to the frame's axes when near)
  let theta = 0, longest = 0;
  for (const p of loops[0].pieces || []) { if (p.type !== 'line') continue; const l = hyp(p.to[0] - p.from[0], p.to[1] - p.from[1]); if (l > longest) { longest = l; theta = Math.atan2(p.f.dy, p.f.dx); } }
  theta = ((theta % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
  if (theta > Math.PI / 4) theta -= Math.PI / 2;
  { const snapped = Math.round(theta / (0.5 * DEG)) * 0.5 * DEG; if (Math.abs(theta - snapped) < 0.05 * DEG) theta = snapped; }

  const rounding = { step: exact || !scan ? (exact ? 0.01 : 0.05) : 0.05, hole: 0.1, angle: 0.5, noise };
  const shape = regularize(loops, holes, theta, T, rounding, tol, exact);
  const L = Math.max(shape.size[0], shape.size[1]), S = Math.min(shape.size[0], shape.size[1]);
  if (shape.T < Math.max(0.3, 0.02 * L) - 1e-6) no('too_thin', { t: shape.T });
  if (shape.T > S / 3 + 1e-6) no('too_thick', { t: shape.T, side: tidy(S, 2) });
  const groups = groupHoles(shape.holes, Math.max(0.06, 2 * tol), Math.max(0.051, 2.5 * noise));
  const volume = shapeVolume(shape);
  return {
    ok: true, exact, scan, noise, tol, closed: M.closed, coverage: areas.map((a) => tidy(a / Math.max(1e-9, outlineArea - openArea), 3)),
    n, frame: F, base: wBot, theta, thickness: shape.T, raw: { thickness: T, holes: holes.map((h) => ({ d: h.d, depth: h.depth })) },
    size: shape.size, mid: shape.mid, loops: shape.loops, holes: shape.holes, groups, rounding, volume, meshVolume: M.volume, mesh: { triangles: M.tris.length, size: M.size }, points: M.P,
  };
}

/** A STEP file's cylinders give the true radius and center of every arc and hole that lies on one. */
function snapToSurfaces(surfs, F, n, loops, holes) {
  const cyl = surfs.filter((q) => q.type === 'cylinder' && Math.abs(dot(q.d, n)) > Math.cos(0.1 * DEG)).map((q) => ({ x: dot(sub(q.o, F.o), F.x), y: dot(sub(q.o, F.o), F.y), r: q.r }));
  const match = (x, y, r) => cyl.find((c) => Math.abs(c.r - r) <= Math.max(0.02, 0.01 * r) && hyp(c.x - x, c.y - y) <= Math.max(0.05, 0.01 * r));
  for (const h of holes) {
    const c = match(h.x, h.y, h.d / 2); if (c) { h.x = c.x; h.y = c.y; h.d = 2 * c.r; }
    if (h.cboreD) { const b = match(h.x, h.y, h.cboreD / 2); if (b) h.cboreD = 2 * b.r; }
  }
  for (const l of loops) for (const p of l.pieces || []) if (p.type === 'arc') { const c = match(p.f.x, p.f.y, p.f.r); if (c) p.f = { ...p.f, x: c.x, y: c.y, r: c.r }; }
}

/**
 * The measured pieces made exact and rounded, in the plate's own axes (turned by theta about the frame's origin, then moved to the
 * middle of the outline): lines at half degrees, offsets and radii rounded, arcs tangent where they were measured tangent.
 */
function regularize(loops, holes, theta, T, R, tol, exact) {
  const c = Math.cos(theta), s = Math.sin(theta), turn = (x, y) => [c * x + s * y, -s * x + c * y];
  const to = (v, step) => tidy(Math.round(v / step) * step);
  // the middle of the outline
  const all = [];
  const outer = loops[0];
  if (outer.circle) { const [x, y] = turn(outer.circle.x, outer.circle.y); all.push([x - outer.circle.r, y - outer.circle.r], [x + outer.circle.r, y + outer.circle.r]); }
  else for (const p of outer.pieces) for (const q of p.pts) all.push(turn(q[0], q[1]));
  let lo = [Math.min(...all.map((q) => q[0])), Math.min(...all.map((q) => q[1]))], hi = [Math.max(...all.map((q) => q[0])), Math.max(...all.map((q) => q[1]))];
  if (outer.pieces) {   // the straight outer edges give the sizes better than the farthest point does
    for (const p of outer.pieces) {
      if (p.type !== 'line') continue;
      const [dx, dy] = turn(p.f.dx, p.f.dy), [x, y] = turn(p.f.x, p.f.y), k = Math.abs(dx) > 0.9999 ? 1 : Math.abs(dy) > 0.9999 ? 0 : -1;
      if (k < 0) continue;
      const v = k ? y : x;
      if (Math.abs(v - lo[k]) <= Math.max(3 * tol, 0.01)) lo[k] = v;
      if (Math.abs(v - hi[k]) <= Math.max(3 * tol, 0.01)) hi[k] = v;
    }
  }
  const size = [to(hi[0] - lo[0], R.step), to(hi[1] - lo[1], R.step)];
  let mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
  // the origin itself is kept on the rounding grid, so a plate placed on round numbers stays there
  if (exact || !R.noise) mid = mid.map((v) => { const r = to(v, 0.01); return Math.abs(r - v) < 0.003 ? r : v; });
  const local = (x, y) => { const [a, b] = turn(x, y); return [a - mid[0], b - mid[1]]; };
  // lengths are rounded from the lowest edge, so both sides of a symmetric plate agree
  const off = (v, k) => tidy(to(v + size[k] / 2, R.step) - size[k] / 2);
  const out = loops.map((l) => {
    if (l.circle) { const [x, y] = local(l.circle.x, l.circle.y); return { outer: l.outer, circle: { x: off(x, 0), y: off(y, 1), r: to(2 * l.circle.r, R.step) / 2 } }; }
    const pieces = l.pieces.map((p) => {
      const from = local(...p.from), end = local(...p.to);
      if (p.type === 'line') {
        let [dx, dy] = turn(p.f.dx, p.f.dy);
        const a = to(Math.atan2(dy, dx) / DEG, R.angle) * DEG; dx = tidy(Math.cos(a), 12); dy = tidy(Math.sin(a), 12);
        let [x, y] = local(p.f.x, p.f.y);
        if (dy === 0) y = off(y, 1); else if (dx === 0) x = off(x, 0);
        else { const h = x * -dy + y * dx, r = to(h, R.step); x += (r - h) * -dy; y += (r - h) * dx; }
        return { type: 'line', x, y, dx, dy, from, to: end };
      }
      const [x, y] = local(p.f.x, p.f.y);
      return { type: 'arc', x, y, r: p.f.r, ccw: p.f.sweep > 0, from, to: end, pts: p.pts.map((q) => local(...q)) };
    });
    // a round between two edges has one unknown, its radius: that is measured again with the edges as they are
    if (R.noise) pieces.forEach((a, i) => {
      if (a.type !== 'arc') return;
      const l = pieces[(i + pieces.length - 1) % pieces.length], m = pieces[(i + 1) % pieces.length];
      if (l.type !== 'line' || m.type !== 'line' || Math.abs(l.dx * m.dy - l.dy * m.dx) < 0.2) return;
      const centerFor = (r) => {
        const off1 = (L) => { const h = (a.x - L.x) * -L.dy + (a.y - L.y) * L.dx, s = Math.sign(h) || 1; return { nx: -L.dy * s, ny: L.dx * s, c: (L.x * -L.dy + L.y * L.dx) * s + r }; };
        const p = off1(l), q = off1(m), det = p.nx * q.ny - p.ny * q.nx;
        return [(p.c * q.ny - p.ny * q.c) / det, (p.nx * q.c - p.c * q.nx) / det];
      };
      const miss = (r) => { const [cx, cy] = centerFor(r); return a.pts.reduce((t, q) => t + (hyp(q[0] - cx, q[1] - cy) - r) ** 2, 0); };
      let lo = a.r * 0.6, hi = a.r * 1.6;
      for (let it = 0; it < 50; it++) { const u = lo + (hi - lo) / 3, v = hi - (hi - lo) / 3; if (miss(u) < miss(v)) hi = v; else lo = u; }
      const r = (lo + hi) / 2;
      if (Math.sqrt(miss(r) / a.pts.length) <= 2 * tol) { a.r = r; [a.x, a.y] = centerFor(r); }
    });
    for (const a of pieces) if (a.type === 'arc') { a.r = to(a.r, R.step); delete a.pts; }
    // equal radii are one radius
    const arcs = pieces.filter((p) => p.type === 'arc');
    for (const a of arcs) { const g = arcs.filter((b) => Math.abs(b.r - a.r) <= Math.max(0.051, 2 * tol, R.noise ? 0.04 * a.r : 0)); const r = to(g.reduce((t, b) => t + b.r, 0) / g.length, R.step); for (const b of g) b.r = r; }
    return { outer: l.outer, pieces: join(pieces, tol, off) };
  });
  const hs = holes.map((h) => {
    const [x, y] = local(h.x, h.y);
    const o = { ...h, x: off(x, 0), y: off(y, 1), d: to(h.d, R.hole), dRaw: h.d };
    if (h.cboreD) { o.cboreD = to(h.cboreD, R.hole); o.cboreDepth = to(h.cboreDepth, R.step); }
    if (h.csinkD) { o.csinkD = to(h.csinkD, R.hole); const a = [90, 82].find((v) => Math.abs(v - h.csinkAngle) <= 3); if (!a) no('sink_angle', { angle: to(h.csinkAngle, R.angle) }); o.csinkAngle = a; }
    return o;
  });
  const Tr = to(T, R.step);
  for (const h of hs) h.depth = h.through ? Tr : to(h.depth, R.step);
  return { loops: out, holes: hs, T: Tr, size, mid };
}

/** Neighbouring pieces meet: the corner is where the fitted shapes cross, or where they touch when they are tangent. */
function join(pieces, tol, off) {
  const n = pieces.length;
  if (n < 2) no('outline');
  const slack = (r) => Math.max(6 * tol, 0.03, 0.02 * r);
  // an arc between two straight edges, tangent to both: its center follows from the edges and its radius
  pieces.forEach((a, i) => {
    if (a.type !== 'arc') return;
    const P = pieces[(i + n - 1) % n], Q = pieces[(i + 1) % n], ls = [P, Q].filter((l) => l.type === 'line');
    const tan = ls.filter((l) => Math.abs(Math.abs((a.x - l.x) * -l.dy + (a.y - l.y) * l.dx) - a.r) <= slack(a.r));
    for (const l of tan) {
      const h = (a.x - l.x) * -l.dy + (a.y - l.y) * l.dx, want = Math.sign(h) * a.r;
      a.x += (want - h) * -l.dy; a.y += (want - h) * l.dx;
    }
    if (tan.length === 2 && Math.abs(tan[0].dx * tan[1].dy - tan[0].dy * tan[1].dx) > 0.05) {
      const [l, m] = tan, hl = (a.x - l.x) * -l.dy + (a.y - l.y) * l.dx, hm = (a.x - m.x) * -m.dy + (a.y - m.y) * m.dx;
      void hl; void hm;
    }
    a.tan = tan;
  });
  // a slot's end: an arc between two parallel lines has half their distance as radius
  pieces.forEach((a, i) => {
    if (a.type !== 'arc') return;
    const l = pieces[(i + n - 1) % n], m = pieces[(i + 1) % n];
    if (l.type !== 'line' || m.type !== 'line' || Math.abs(l.dx * m.dy - l.dy * m.dx) > 1e-6) return;
    const h = (m.x - l.x) * -l.dy + (m.y - l.y) * l.dx;
    if (Math.abs(Math.abs(h) / 2 - a.r) > slack(a.r)) return;
    a.r = tidy(Math.abs(h) / 2);
    const cur = (a.x - l.x) * -l.dy + (a.y - l.y) * l.dx;
    a.x += (h / 2 - cur) * -l.dy; a.y += (h / 2 - cur) * l.dx;
    a.tan = [l, m];
  });
  const nearest = (list, p) => list.reduce((b, q) => (hyp(q[0] - p[0], q[1] - p[1]) < hyp(b[0] - p[0], b[1] - p[1]) ? q : b));
  pieces.forEach((a, i) => {
    const b = pieces[(i + 1) % n], mid = [(a.to[0] + b.from[0]) / 2, (a.to[1] + b.from[1]) / 2];
    let p = null, tangent = false;
    if (a.type === 'line' && b.type === 'line') {
      const d = a.dx * b.dy - a.dy * b.dx;
      if (Math.abs(d) < 1e-3) no('outline');
      const t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / d; p = [a.x + t * a.dx, a.y + t * a.dy];
    } else if (a.type === 'line' || b.type === 'line') {
      const l = a.type === 'line' ? a : b, c = a.type === 'line' ? b : a;
      const t0 = (c.x - l.x) * l.dx + (c.y - l.y) * l.dy, foot = [l.x + t0 * l.dx, l.y + t0 * l.dy], h = hyp(c.x - foot[0], c.y - foot[1]);
      const near = hyp(foot[0] - mid[0], foot[1] - mid[1]) <= Math.max(12 * tol, 0.35 * c.r);
      if (near && Math.abs(h - c.r) <= slack(c.r)) { p = foot; tangent = true; }
      else if (h < c.r) { const d = Math.sqrt(c.r * c.r - h * h); p = nearest([[foot[0] + d * l.dx, foot[1] + d * l.dy], [foot[0] - d * l.dx, foot[1] - d * l.dy]], mid); }
      else p = mid;
    } else {
      const dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy);
      if (d < 1e-9) no('outline');
      const x = (a.r * a.r - b.r * b.r + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a.r * a.r - x * x)), f = [a.x + x * dx / d, a.y + x * dy / d];
      p = nearest([[f[0] - h * dy / d, f[1] + h * dx / d], [f[0] + h * dy / d, f[1] - h * dx / d]], mid);
      tangent = h < Math.sqrt(2 * a.r * Math.max(tol, 0.01));
    }
    const q = [tidy(p[0]), tidy(p[1])];
    a.end = q; b.start = q; a.tangentEnd = tangent;
  });
  return pieces.map(({ from, to: _to, tan, ...p }) => p);
}

/** The volume the features will have. */
function shapeVolume(S) {
  const loopArea = (l) => {
    if (l.circle) return Math.PI * l.circle.r ** 2;
    let a = 0;
    for (const p of l.pieces) {
      a += (p.start[0] * p.end[1] - p.end[0] * p.start[1]) / 2;
      if (p.type === 'arc') {
        let th = Math.atan2(p.end[1] - p.y, p.end[0] - p.x) - Math.atan2(p.start[1] - p.y, p.start[0] - p.x);
        while (p.ccw && th <= 0) th += 2 * Math.PI;
        while (!p.ccw && th >= 0) th -= 2 * Math.PI;
        a += p.r * p.r / 2 * (th - Math.sin(th));
      }
    }
    return Math.abs(a);
  };
  let V = loopArea(S.loops[0]) * S.T;
  for (const l of S.loops.slice(1)) V -= loopArea(l) * S.T;
  for (const h of S.holes) {
    const r = h.d / 2;
    V -= Math.PI * r * r * h.depth;
    if (h.kind === 'cbore') V -= Math.PI * ((h.cboreD / 2) ** 2 - r * r) * h.cboreDepth;
    if (h.kind === 'csink') { const R = h.csinkD / 2, hc = (R - r) / Math.tan(h.csinkAngle * DEG / 2); V -= Math.PI * hc / 3 * (R * R + R * r + r * r) - Math.PI * r * r * hc; }
  }
  return V;
}

// ------------------------------------------------------------------------------------------------ building

/**
 * The read plate as features of `part` (P = part.js): the outline sketch with its relations and dimensions, Extrude, a sketch with
 * one dimensioned point and a Hole for each group, and its pattern. → { sketch, extrude, holes: [...], patterns: [...], dof, conflicts }
 */
export function buildPlate(P, part, read) {
  const { n, frame: F, theta } = read;
  const c = Math.cos(theta), s = Math.sin(theta);
  // plate axes → the sketch plane's own coordinates (the plate's middle was taken off in `mid`)
  const mid = read.mid;
  const uv = (x, y) => { const a = x + mid[0], b = y + mid[1]; return [tidy(c * a - s * b, 9), tidy(s * a + c * b, 9)]; };
  // shared points are the sketch's own coincidence; ids are numbered as sketch.js numbers them
  const sk = newSketch(), used = [];
  const center = addPoint(sk, ...uv(0, 0), { construction: true });
  const entity = (prefix, props) => { const e = { id: prefix + (sk.seq++), ...props }; sk.entities.push(e); return e; };
  const rel = (type, refs, value) => {
    const before = sk.constraints.length, save = sk.entities.map((e) => ({ ...e }));
    try { addConstraint(sk, type, refs, value); const r = solveSketch(sk); if (r.ok && !r.conflicts?.length && !r.redundant?.length) return true; } catch { /* does not apply */ }
    sk.constraints.length = before; save.forEach((e, i) => Object.assign(sk.entities[i], e));
    return false;
  };
  const radii = [], straight = [];
  read.loops.forEach((l) => {
    if (l.circle) {
      const p = addPoint(sk, ...uv(l.circle.x, l.circle.y)), e = entity('c', { type: 'circle', c: p, r: l.circle.r });
      used.push({ type: 'circle', e, p, l: l.circle });
      return;
    }
    const m = l.pieces.length, pts = l.pieces.map((q) => addPoint(sk, ...uv(...q.start)));
    const ents = l.pieces.map((q, i) => {
      const a = pts[i], b = pts[(i + 1) % m];
      if (q.type === 'line') { const e = entity('l', { type: 'line', p1: a, p2: b }); straight.push({ q, a, b, outer: l.outer, e }); return e; }
      const cp = addPoint(sk, ...uv(q.x, q.y));
      const e = entity('a', { type: 'arc', c: cp, s: q.ccw ? a : b, e: q.ccw ? b : a });
      radii.push({ q, e, cp });
      return e;
    });
    l.pieces.forEach((q, i) => { if (q.tangentEnd) used.push({ type: 'tangent', refs: [ents[i].id, ents[(i + 1) % m].id] }); });
  });
  rel('fix', [center]);
  const axisAligned = Math.abs(theta) < 1e-9;
  if (axisAligned) for (const x of straight) {
    if (x.q.dy === 0) rel('horizontal', [x.e.id]);
    else if (x.q.dx === 0) rel('vertical', [x.e.id]);
  }
  for (const u of used) if (u.type === 'tangent') rel('tangent', u.refs);
  // one radius dimension for each size of arc, the others equal to it
  const first = [];
  for (const a of radii) {
    const f = first.find((q) => Math.abs(q.q.r - a.q.r) < 1e-6);
    if (f) rel('equal', [f.e.id, a.e.id]); else { first.push(a); rel('radius', [a.e.id], a.q.r); }
  }
  for (const u of used) if (u.type === 'circle') { rel('radius', [u.e.id], u.l.r); rel('hdistance', [center, u.p]); rel('vdistance', [center, u.p]); }
  // overall sizes, then each straight edge and arc center from the middle of the plate
  if (axisAligned) {
    for (const vertical of [true, false]) {
      const k = vertical ? 'x' : 'y', type = vertical ? 'hdistance' : 'vdistance';
      const list = straight.filter((x) => x.outer && (vertical ? x.q.dx === 0 : x.q.dy === 0)).sort((p, q) => p.q[k] - q.q[k]);
      if (list.length >= 2) rel(type, [list[0].a, list[list.length - 1].a]);
      for (const x of list) rel(type, [center, x.a]);
    }
    for (const x of straight.filter((q) => !q.outer)) if (x.q.dx === 0 || x.q.dy === 0) rel(x.q.dx === 0 ? 'hdistance' : 'vdistance', [center, x.a]);
  }
  for (const a of radii) { rel('hdistance', [center, a.cp]); rel('vdistance', [center, a.cp]); }
  // what is still free: ends and edges from the middle
  for (const x of straight) { for (const p of [x.a, x.b]) { rel('hdistance', [center, p]); rel('vdistance', [center, p]); } }
  const solved = solveSketch(sk);

  const at = mul(n, read.base), planeRef = { kind: 'fixed', o: at.map((v) => tidy(v, 9)), n: n.map((v) => tidy(v, 12)) };
  const sketch = P.addFeature(part, 'sketch', { plane: planeRef, sketch: sk });
  const extrude = P.addFeature(part, 'extrude', { sketch: sketch.id, depth: read.thickness });

  // the plate's points in the world, and the world direction of a plate axis
  const world = (x, y, h) => { const [u, v] = uv(x, y); return add(add(add(F.o, mul(F.x, u)), mul(F.y, v)), mul(n, h)); };
  const dirOf = (x, y) => norm(add(mul(F.x, c * x - s * y), mul(F.y, s * x + c * y)));
  const axisRef = (d) => {
    const k = d.findIndex((v) => Math.abs(v) > 1 - 1e-9);
    return k >= 0 ? { dir: { kind: 'world', axis: 'xyz'[k] }, sign: Math.sign(d[k]) } : { dir: { kind: 'fixed', o: [0, 0, 0], d: d.map((v) => tidy(v, 12)) }, sign: 1 };
  };
  const made = { sketch, extrude, holes: [], patterns: [], dof: solved.dof, conflicts: solved.conflicts?.length || 0 };
  for (const g of read.groups) {
    // the hole that is drawn: a grid's lowest present corner, a row's and an arc's first, a circle's first
    let seed, skip = [], pattern = null;
    if (g.type === 'grid') {
      const has = new Set(g.cells.map(([i, j]) => i + ',' + j));
      const corner = [[0, 0], [g.nx - 1, 0], [0, g.ny - 1], [g.nx - 1, g.ny - 1]].find(([i, j]) => has.has(i + ',' + j)) || [0, 0];
      const sx = corner[0] ? -1 : 1, sy = corner[1] ? -1 : 1;
      seed = [g.origin[0] + corner[0] * g.dx, g.origin[1] + corner[1] * g.dy];
      for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const ci = corner[0] + sx * i, cj = corner[1] + sy * j; if (!has.has(ci + ',' + cj)) skip.push(i + j * g.nx); }
      const a = axisRef(dirOf(sx, 0)), b = axisRef(dirOf(0, sy));
      pattern = { type: 'lpattern', props: { dir: a.dir, spacing: tidy(g.dx * a.sign, 6), count: g.nx, dir2: b.dir, spacing2: tidy(g.dy * b.sign, 6), count2: g.ny, ...(skip.length ? { skip } : {}) } };
    } else if (g.type === 'row') {
      seed = g.origin;
      const a = axisRef(dirOf(...g.dir));
      pattern = { type: 'lpattern', props: { dir: a.dir, spacing: tidy(g.step * a.sign, 6), count: g.holes.length } };
    } else if (g.type === 'circle') {
      seed = [g.cx + g.r * Math.cos(g.start), g.cy + g.r * Math.sin(g.start)];
      const near = g.holes.reduce((b, h) => (hyp(h.x - seed[0], h.y - seed[1]) < hyp(b.x - seed[0], b.y - seed[1]) ? h : b));
      seed = [near.x, near.y];
      const o = world(g.cx, g.cy, 0).map((v) => tidy(v, 9));
      pattern = { type: 'cpattern', props: { axis: { kind: 'fixed', o, d: n.map((v) => tidy(v, 12)) }, count: g.holes.length, angle: tidy(Math.round(g.angle / 0.5) * 0.5) } };
    } else seed = [g.holes[0].x, g.holes[0].y];
    const h = g.holes[0], top = h.side > 0;
    const out = top ? n : mul(n, -1), p = world(seed[0], seed[1], top ? read.thickness : 0), hf = frameFor(out, p);
    const at2 = [tidy(dot(sub(p, hf.o), hf.x), 9), tidy(dot(sub(p, hf.o), hf.y), 9)];
    const hs = newSketch();
    const mp = world(0, 0, top ? read.thickness : 0);
    const c2 = addPoint(hs, tidy(dot(sub(mp, hf.o), hf.x), 9), tidy(dot(sub(mp, hf.o), hf.y), 9), { construction: true });
    const pt = addPoint(hs, ...at2);
    addConstraint(hs, 'fix', [c2]);
    for (const type of ['hdistance', 'vdistance']) { try { addConstraint(hs, type, [c2, pt]); } catch { /* on the axis */ } }
    const hsk = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: extrude.id, face: top ? 'end' : 'start' }, sketch: hs });
    const props = { sketch: hsk.id, kind: h.kind, d: h.d, through: h.through, depth: h.through ? read.thickness : h.depth };
    if (h.kind === 'cbore') Object.assign(props, { cboreD: h.cboreD, cboreDepth: h.cboreDepth });
    if (h.kind === 'csink') Object.assign(props, { csinkD: h.csinkD, csinkAngle: h.csinkAngle });
    const hole = P.addFeature(part, 'hole', props);
    made.holes.push(hole);
    if (pattern) made.patterns.push(P.addFeature(part, pattern.type, { seeds: [hole.id], ...pattern.props }));
  }
  return made;
}

// ------------------------------------------------------------------------------------------------ the check

/** The distance of the file's points (at most `max` of them) to the built triangles, and the volume difference. */
export function checkPlate(read, built, volume = null, max = 3000) {
  const P = built.positions, I = built.indices, cell = Math.max(1, read.mesh.size / 40), grid = new Map(), T = [], big = [];
  const at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let t = 0; t < I.length; t += 3) {
    const a = at(I[t]), b = at(I[t + 1]), c = at(I[t + 2]), k = T.push({ a, b, c }) - 1;
    const lo = [0, 1, 2].map((j) => Math.floor(Math.min(a[j], b[j], c[j]) / cell)), hi = [0, 1, 2].map((j) => Math.floor(Math.max(a[j], b[j], c[j]) / cell));
    if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 64) { big.push(k); continue; }
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const key = x + ',' + y + ',' + z; let l = grid.get(key); if (!l) grid.set(key, l = []); l.push(k); }
  }
  const step = Math.max(1, Math.ceil(read.points.length / max));
  let worst = 0, sum = 0, count = 0;
  for (let i = 0; i < read.points.length; i += step) {
    const p = read.points[i], c = p.map((v) => Math.floor(v / cell));
    let best = Infinity;
    const look = (k) => { const d = len(sub(p, closest(p, T[k]))); if (d < best) best = d; };
    big.forEach(look);
    for (let r = 0; r < 60; r++) {
      for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) {
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== r) continue;
        const l = grid.get((c[0] + x) + ',' + (c[1] + y) + ',' + (c[2] + z)); if (l) l.forEach(look);
      }
      if (best <= r * cell) break;
    }
    worst = Math.max(worst, best); sum += best; count++;
  }
  const mean = count ? sum / count : 0;
  const volumeDiff = volume !== null && read.closed && read.meshVolume > 0 ? Math.abs(volume - read.meshVolume) / read.meshVolume : null;
  const ok = read.scan ? worst <= 5 * read.noise + 0.02 && mean <= read.noise + 0.01 : worst <= Math.max(0.1, 0.002 * read.mesh.size) && (volumeDiff === null || volumeDiff <= 0.003);
  return { max: worst, mean, volumeDiff, points: count, ok };
}
function closest(p, t) {   // Ericson, closest point on a triangle
  const ab = sub(t.b, t.a), ac = sub(t.c, t.a), ap = sub(p, t.a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return t.a;
  const bp = sub(p, t.b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return t.b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(t.a, mul(ab, d1 / (d1 - d3)));
  const cp = sub(p, t.c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return t.c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(t.a, mul(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(t.b, mul(sub(t.c, t.b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
  const k = 1 / (va + vb + vc);
  return add(t.a, add(mul(ab, vb * k), mul(ac, vc * k)));
}

// ------------------------------------------------------------------------------------------------ from the part, and in words

const PASSIVE = new Set(['sketch', 'sketch3d', 'plane', 'axis', 'point']);
/**
 * What a part offers to read: its one opened body, in the part's own space (with a STEP file's exact faces), else why not.
 * → { ok, mesh, surfs, triSurf, feature } | { ok: false, why: 'no_import' | 'other_steps' }
 */
export function plateSource(part) {
  const imports = part.features.filter((f) => f.type === 'import' && f.mesh && !f.suppressed);   // a reference body too: an open scan comes in as one
  if (imports.length !== 1) return { ok: false, why: imports.length ? 'other_steps' : 'no_import' };
  const f = imports[0];
  if (part.features.some((g) => g !== f && !g.suppressed && !PASSIVE.has(g.type))) return { ok: false, why: 'other_steps' };
  const src = decodeMesh(f.mesh), s = UNITS[f.units] ?? 1;
  const maps = stepMaps(f, s), at = (p) => maps.at(p[0], p[1], p[2]), dir = (d) => maps.dir(d[0], d[1], d[2]);   // MW.1648
  const P = src.positions, positions = new Float64Array(P.length);
  for (let i = 0; i < P.length; i += 3) positions.set(at([P[i], P[i + 1], P[i + 2]]), i);
  const surfs = src.round ? src.round.surfs.map((q) => (q.type === 'plane' ? { type: 'plane', n: dir(q.n), o: at(q.o) } : q.type === 'cylinder' ? { type: 'cylinder', d: dir(q.d), o: at(q.o), r: q.r * s } : { type: 'other' })) : null;
  return { ok: true, mesh: { positions, indices: src.indices }, surfs, triSurf: src.round?.triSurf || null, feature: f };
}

/** Read the source, build it into a scratch part and measure it. env = { P, K, M }. → { read, made?, check? } */
export function tryPlate(env, source) {
  if (!source.ok) return { read: { ok: false, why: source.why, vars: {} } };
  const read = readPlate(source.mesh, { surfs: source.surfs, triSurf: source.triSurf });
  if (!read.ok) return { read };
  const scratch = env.P.newPart('Plate');
  scratch.resolution = 256;
  const made = buildPlate(env.P, scratch, read);
  const r = env.K.regenerate(scratch, env.M);
  const bad = [...r.results.values()].find((v) => v.status === 'error' || v.status === 'skipped');
  if (bad || !r.mesh || r.stats.bodies !== 1) return { read: { ok: false, why: 'rebuild', vars: { why: bad?.message || '' } } };
  const check = checkPlate(read, r.mesh, r.stats.volume);
  if (!check.ok) return { read: { ok: false, why: 'apart', vars: { max: tidy(check.max, 3), mean: tidy(check.mean, 3), noise: tidy(read.noise, 3) } }, check };
  return { read, made, check };
}

/** Build the plate into the part: its steps after the opened body, which becomes a hidden reference body. → what was made. */
export function makeEditable(P, part, source, read, check) {
  const made = buildPlate(P, part, read);
  source.feature.reference = true;
  part.bodyInfo = { ...(part.bodyInfo || {}), [source.feature.id]: { ...(part.bodyInfo?.[source.feature.id] || {}), hidden: true } };
  part.resolution = Math.max(part.resolution || 0, 256);
  part.rollback = null;
  if (check) made.extrude.plateCheck = { max: tidy(check.max, 4), mean: tidy(check.mean, 4), volumeDiff: check.volumeDiff === null ? null : tidy(check.volumeDiff, 6), noise: tidy(read.noise, 4) };
  return made;
}

/** The read plate as plain facts (the assistant's answer). */
export function plateFacts({ read, made, check }) {
  if (!read.ok) return { plate: false, why: read.why, vars: read.vars };
  const loop = (l) => (l.circle ? { circle: 2 * l.circle.r } : { lines: l.pieces.filter((p) => p.type === 'line').length, arcs: l.pieces.filter((p) => p.type === 'arc').length, radii: [...new Set(l.pieces.filter((p) => p.type === 'arc').map((p) => p.r))] });
  return {
    plate: true, units: 'mm', thickness: read.thickness, size: read.size, outline: loop(read.loops[0]), windows: read.loops.slice(1).map(loop),
    holes: read.holes.map((h) => ({ kind: h.kind, d: h.d, through: h.through, ...(h.through ? {} : { depth: h.depth }), ...(h.kind === 'cbore' ? { cboreD: h.cboreD, cboreDepth: h.cboreDepth } : {}), ...(h.kind === 'csink' ? { csinkD: h.csinkD, csinkAngle: h.csinkAngle } : {}) })),
    patterns: read.groups.filter((g) => g.type !== 'single').map((g) => ({ type: g.type, count: g.holes.length, ...(g.type === 'grid' ? { rows: g.ny, columns: g.nx, step: [tidy(g.dx, 3), tidy(g.dy, 3)] } : g.type === 'row' ? { step: tidy(g.step, 3) } : { diameter: tidy(2 * g.r, 3), angle: tidy(g.angle, 1) }) })),
    rounding: { lengths: read.rounding.step, holeDiameters: read.rounding.hole, angles: read.rounding.angle },
    measured: { thickness: tidy(read.raw.thickness, 5), holes: read.raw.holes.map((h) => ({ d: tidy(h.d, 5), depth: tidy(h.depth, 5) })) },
    scan: read.scan, noise: tidy(read.noise, 4), closed: read.closed, sketchFreedom: made?.dof ?? null,
    distance: check ? { max: tidy(check.max, 4), mean: tidy(check.mean, 4), volumeDiffPercent: check.volumeDiff === null ? null : tidy(check.volumeDiff * 100, 4) } : null,
  };
}

/** Why it is no plate, as a sentence. */
export const plateWhy = (read, t) => t('plate.why.' + read.why, read.vars);

/** The preview as sentences, in the order they are read. */
export function plateText({ read, made, check }, t, num = (v, d = 3) => String(Number(v.toFixed(d)))) {
  if (!read.ok) return [t('plate.refused', { why: plateWhy(read, t) })];
  const out = [t('plate.size', { w: num(read.size[0]), h: num(read.size[1]), t: num(read.thickness) })];
  const o = read.loops[0];
  if (o.circle) out.push(t('plate.outline_circle', { d: num(2 * o.circle.r) }));
  else out.push(t('plate.outline', { lines: o.pieces.filter((p) => p.type === 'line').length, arcs: o.pieces.filter((p) => p.type === 'arc').length }));
  const radii = [...new Set((o.pieces || []).filter((p) => p.type === 'arc').map((p) => p.r))];
  if (radii.length) out.push(t('plate.radii', { list: radii.map((r) => num(r)).join(', ') }));
  if (read.loops.length > 1) out.push(t('plate.windows', { n: read.loops.length - 1 }));
  const kinds = new Map();
  for (const h of read.holes) {
    const key = t(h.kind === 'cbore' ? 'plate.hole.cbore' : h.kind === 'csink' ? 'plate.hole.csink' : 'plate.hole.simple', { d: num(h.d), D: num(h.cboreD || h.csinkD || 0), deep: num(h.cboreDepth || 0), angle: num(h.csinkAngle || 0) })
      + (h.through ? '' : t('plate.hole.blind', { depth: num(h.depth) }));
    kinds.set(key, (kinds.get(key) || 0) + 1);
  }
  if (!kinds.size) out.push(t('plate.no_holes'));
  for (const [kind, n] of kinds) out.push(t('plate.holes', { n, kind }));
  for (const g of read.groups) {
    if (g.type === 'grid') out.push(t('plate.pattern.grid', { n: g.holes.length, cols: g.nx, rows: g.ny, dx: num(g.dx), dy: num(g.dy) }));
    else if (g.type === 'row') out.push(t('plate.pattern.row', { n: g.holes.length, step: num(g.step) }));
    else if (g.type === 'circle') out.push(t('plate.pattern.circle', { n: g.holes.length, d: num(2 * g.r, 2), angle: num(g.angle, 1) }));
  }
  out.push(t(read.exact ? 'plate.rounding_exact' : 'plate.rounding', { step: num(read.rounding.step), hole: num(read.rounding.hole), angle: num(read.rounding.angle) }));
  if (read.scan) out.push(t('plate.scan', { noise: num(read.noise, 3) }));
  if (!read.closed) out.push(t('plate.open', { a: Math.min(100, Math.round(100 * read.coverage[0])), b: Math.min(100, Math.round(100 * read.coverage[1])) }));
  if (check) {
    out.push(t('plate.distance', { max: num(check.max, 4), mean: num(check.mean, 4) }));
    if (check.volumeDiff !== null) out.push(t('plate.volume', { diff: num(check.volumeDiff * 100, 3) }));
  }
  if (made) out.push(made.dof ? t('plate.freedom', { n: made.dof }) : t('plate.defined'));
  return out;
}
