/* SPDX-License-Identifier: Apache-2.0 */
/**
 * make-check.js — 0.14 MW.361: Check for machining and Check for molding. A part tested against limits you set; every
 * problem is a finding with a place, a measured value, the limit and one line on what to change. DOM-free: it reads the
 * built solid's facets ({positions, indices}, the part's own frame, Y up as in Draft analysis, millimetres), so it runs on
 * both kernels and on an imported mesh. Our own design (rays and edge angles on facets); nothing here is a process plan.
 *
 *   machiningCheck(mesh, limits, opts) → result   moldingCheck(mesh, limits, opts) → result
 *   result = { kind, limits, tolerance: {length (mm), angle (°)}, findings: [finding], setups?: {count, list, note},
 *              triangles, sampled (true when rays were thinned), estimates (count of findings read from facets), advice }
 *   finding = { id, rule, state: 'fail' | 'pass', place: [x, y, z] | null, lo, hi (box of the place), value, limit, unit,
 *               estimate (true: read from facets, not from a known face type), tris: [triangle], area (mm²), advice: {key, params},
 *               colour: 'corner' | 'wall' | 'reach' | … (what the view paints), setup? }
 *   opts: { maxRays (20 000 per direction), faces? }
 * Radii are always read from the facets and so marked estimate: true (a fit through the corner's points, good to a few
 * percent on a fine mesh, worse on a coarse one: the result's tolerance says so).
 * Rule sets: DEFAULT_SETS, cleanSets(list), limitsOf(set), findingsCsv(result, tr).
 */
import { triMesh, rayNearest } from './print-geom.js';
import { wallThickness } from './print-walls.js';
import { draftAngle } from './analysis.js';
import { DIRS, DIR_KEYS, MAX_SETS, DEFAULT_SETS, cleanLimits, cleanSets, allSets, setByName } from './make-rules.js';

export { DIRS, DIR_KEYS, MAX_SETS, DEFAULT_SETS, cleanLimits, cleanSets, allSets, setByName };

// ---------------------------------------------------------------------------------------------------------------- mesh

/** weld the vertices (same order of triangles), adjacency by edges. */
function prepare(mesh) {
  const S = mesh.positions, n = S.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const x = S[i * 3 + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, q = 1 / (diag * 1e-7), map = new Map(), remap = new Uint32Array(n), pos = [];
  for (let i = 0; i < n; i++) {
    const key = Math.round(S[i * 3] * q) + ',' + Math.round(S[i * 3 + 1] * q) + ',' + Math.round(S[i * 3 + 2] * q);
    let id = map.get(key);
    if (id === undefined) { id = pos.length / 3; map.set(key, id); pos.push(S[i * 3], S[i * 3 + 1], S[i * 3 + 2]); }
    remap[i] = id;
  }
  const src = mesh.indices, idx = new Uint32Array(src.length);
  for (let i = 0; i < src.length; i++) idx[i] = remap[src[i]];
  const T = triMesh({ positions: Float64Array.from(pos), indices: idx });
  return { T, diag, nv: pos.length / 3 };
}
const edgeKey = (nv, u, v) => (u < v ? u * nv + v : v * nv + u);
/** triangles by shared edge: Map key → [t…] */
function edgeMap(T, nv) {
  const m = new Map(), { I, nt } = T;
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const key = edgeKey(nv, I[t * 3 + k], I[t * 3 + (k + 1) % 3]), l = m.get(key);
    if (l) l.push(t); else m.set(key, [t]);
  }
  return m;
}
const centre = (T, t) => { const { P, I } = T, a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3; return [(P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3]; };

/** a set of triangles → { tris, area, at (area-weighted middle), lo, hi } */
function summary(T, tris) {
  const { P, I, A } = T, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], at = [0, 0, 0];
  let area = 0;
  for (const t of tris) {
    const c = centre(T, t);
    area += A[t];
    for (let k = 0; k < 3; k++) { at[k] += c[k] * A[t]; for (let j = 0; j < 3; j++) { const x = P[I[t * 3 + j] * 3 + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; } }
  }
  const w = area || 1;
  return { tris, area, at: area ? [at[0] / w, at[1] / w, at[2] / w] : centre(T, tris[0]), lo, hi };
}
/** triangles joined by shared edges → groups, biggest area first (at most `cap`). */
function groups(T, EM, nv, list, cap = 50) {
  const inSet = new Set(list), seen = new Set(), out = [], { I } = T;
  for (const s of list) {
    if (seen.has(s)) continue;
    seen.add(s);
    const tris = [s];
    for (let q = 0; q < tris.length; q++) {
      const t = tris[q];
      for (let k = 0; k < 3; k++) for (const o of EM.get(edgeKey(nv, I[t * 3 + k], I[t * 3 + (k + 1) % 3])) || []) if (inSet.has(o) && !seen.has(o)) { seen.add(o); tris.push(o); }
    }
    out.push(summary(T, tris));
  }
  out.sort((a, b) => b.area - a.area);
  return out.slice(0, cap);
}

// ------------------------------------------------------------------------------------------------- inside corners

const SHARP_DEG = 35, SMOOTH_MIN = 0.3;
/** concave edges of the solid: smooth ones (a fillet's facets) joined into patches with a fitted radius; sharp ones (radius 0). */
function insideCorners(T, EM, nv, diag) {
  const { P, I, N, A } = T, smooth = [], sharp = [];
  for (const [key, ts] of EM) {
    if (ts.length !== 2) continue;
    const [a, b] = ts;
    if (!A[a] || !A[b]) continue;
    const u = Math.floor(key / nv), v = key % nv;
    const dot = N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2], ang = Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
    if (ang < SMOOTH_MIN) continue;
    let w = -1;   // the corner of b that is not on the edge
    for (let k = 0; k < 3; k++) { const x = I[b * 3 + k]; if (x !== u && x !== v) w = x; }
    if (w < 0) continue;
    const s = N[a * 3] * (P[w * 3] - P[u * 3]) + N[a * 3 + 1] * (P[w * 3 + 1] - P[u * 3 + 1]) + N[a * 3 + 2] * (P[w * 3 + 2] - P[u * 3 + 2]);
    if (!(s > 1e-9 * diag)) continue;   // convex or flat
    const e = { u, v, ang, tris: [a, b], bis: [N[a * 3] + N[b * 3], N[a * 3 + 1] + N[b * 3 + 1], N[a * 3 + 2] + N[b * 3 + 2]] };
    (ang < SHARP_DEG ? smooth : sharp).push(e);
  }
  // a fillet's facets are small flat pieces: join flat triangles into pieces, then join pieces across a smooth concave edge when
  // they are about the same radius (a wide wall between two fillets reads as a huge radius and keeps them apart)
  const patches = [], nt = T.nt, piece = Array.from({ length: nt }, (_, i) => i);
  const pf = (x) => { while (piece[x] !== x) { piece[x] = piece[piece[x]]; x = piece[x]; } return x; };
  for (const [key, ts] of EM) {
    if (ts.length !== 2 || !A[ts[0]] || !A[ts[1]]) continue;
    const [a, b] = ts, dot = N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2];
    if (Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI < SMOOTH_MIN) piece[pf(a)] = pf(b);
    void key;
  }
  const edgesOf = new Map();
  for (const e of smooth) { e.fa = pf(e.tris[0]); e.fb = pf(e.tris[1]); for (const f of [e.fa, e.fb]) (edgesOf.get(f) || edgesOf.set(f, []).get(f)).push(e); }
  const radiusOf = new Map();
  for (const [f, es] of edgesOf) {
    if (es.length < 2) continue;
    let best = 0, ang = 0;
    const mid = (e) => [(P[e.u * 3] + P[e.v * 3]) / 2, (P[e.u * 3 + 1] + P[e.v * 3 + 1]) / 2, (P[e.u * 3 + 2] + P[e.v * 3 + 2]) / 2];
    for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
      const m1 = mid(es[i]), m2 = mid(es[j]), d = Math.hypot(m1[0] - m2[0], m1[1] - m2[1], m1[2] - m2[2]);
      if (d > best) { best = d; ang = (es[i].ang + es[j].ang) / 2; }
    }
    if (best > 0 && ang > 0) radiusOf.set(f, best / (2 * Math.sin(ang * Math.PI / 360)));
  }
  const grp = new Map(), gf = (x) => { while ((grp.get(x) ?? x) !== x) x = grp.get(x); return x; };
  const similar = (r1, r2) => r1 === undefined || r2 === undefined || (r1 / r2 < 1.8 && r2 / r1 < 1.8);
  for (const e of smooth) if (similar(radiusOf.get(e.fa), radiusOf.get(e.fb))) grp.set(gf(e.fa), gf(e.fb));
  const by = new Map();
  for (const e of smooth) {
    const ra = radiusOf.get(e.fa), rb = radiusOf.get(e.fb), f = ra === undefined ? e.fa : rb === undefined ? e.fb : ra <= rb ? e.fa : e.fb, r = gf(f);
    (by.get(r) || by.set(r, []).get(r)).push(e);
  }
  for (const es of by.values()) {
    const p = fitPatch(P, es);
    if (p) patches.push(p);
  }
  return { patches, sharp };
}
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l > 0 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 0]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** a smooth concave patch: axis from its edge directions, circle fitted through its edge corners (Kåsa, in the plane across the axis). */
function fitPatch(P, es) {
  let ax = [0, 0, 0];
  for (const e of es) {
    let d = [P[e.v * 3] - P[e.u * 3], P[e.v * 3 + 1] - P[e.u * 3 + 1], P[e.v * 3 + 2] - P[e.u * 3 + 2]];
    if (d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2] < 0) d = [-d[0], -d[1], -d[2]];
    ax = [ax[0] + d[0], ax[1] + d[1], ax[2] + d[2]];
  }
  const a = norm3(ax);
  if (!(Math.hypot(...a) > 0)) return null;
  const ids = [...new Set(es.flatMap((e) => [e.u, e.v]))];
  const ref = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], ex = norm3(cross(a, ref)), ey = cross(a, ex);
  const pts = ids.map((i) => { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; return [x * ex[0] + y * ex[1] + z * ex[2], x * ey[0] + y * ey[1] + z * ey[2], x * a[0] + y * a[1] + z * a[2]]; });
  if (pts.length < 3) return null;
  // Kåsa: minimise Σ (x²+y² + D x + E y + F)²
  let sx = 0, sy = 0, n = pts.length;
  for (const p of pts) { sx += p[0]; sy += p[1]; }
  const mx = sx / n, my = sy / n;
  let suu = 0, suv = 0, svv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (const p of pts) { const u = p[0] - mx, v = p[1] - my; suu += u * u; suv += u * v; svv += v * v; suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u; }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-18) return null;
  const uc = (svv * (suuu + suvv) / 2 - suv * (svvv + svuu) / 2) / det, vc = (suu * (svvv + svuu) / 2 - suv * (suuu + suvv) / 2) / det;
  const R = Math.sqrt(uc * uc + vc * vc + (suu + svv) / n);
  if (!(R > 0) || !Number.isFinite(R)) return null;
  const cx = mx + uc, cy = my + vc;
  let rms = 0, zlo = Infinity, zhi = -Infinity;
  const angs = [];
  for (const p of pts) { rms += (Math.hypot(p[0] - cx, p[1] - cy) - R) ** 2; angs.push(Math.atan2(p[1] - cy, p[0] - cx)); if (p[2] < zlo) zlo = p[2]; if (p[2] > zhi) zhi = p[2]; }
  rms = Math.sqrt(rms / n);
  angs.sort((x, y) => x - y);
  let gap = angs[0] + 2 * Math.PI - angs[angs.length - 1];
  for (let i = 1; i < angs.length; i++) gap = Math.max(gap, angs[i] - angs[i - 1]);
  const span = (2 * Math.PI - gap) * 180 / Math.PI, zm = (zlo + zhi) / 2;
  const centre3 = [cx * ex[0] + cy * ey[0] + zm * a[0], cx * ex[1] + cy * ey[1] + zm * a[1], cx * ex[2] + cy * ey[2] + zm * a[2]];
  return { radius: R, axis: a, centre: centre3, span, length: zhi - zlo, zlo, zhi, fit: rms / R, edges: es, hole: span >= 270 };
}

// -------------------------------------------------------------------------------------------------------- findings

const r3 = (v) => Math.round(v * 1000) / 1000;
let seq = 0;
const mk = (rule, state, S, extra) => ({ id: rule + '-' + (++seq), rule, state, place: S ? S.at.map(r3) : null, lo: S ? S.lo : null, hi: S ? S.hi : null, tris: S ? S.tris : [], area: S ? r3(S.area) : 0, unit: 'mm', estimate: false, ...extra });

const dirOf = (k) => DIRS[k];
const par = (a, d) => Math.abs(a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) >= 0.98;
function escapes(T, o, d, hit, skip = -1) {
  const far = 2 * Math.hypot(...T.size) + 1;
  return rayNearest(T, o[0], o[1], o[2], d[0], d[1], d[2], 0, far, skip, hit) < 0;
}

/** per direction, which triangles a tool coming from that way reaches: facing it (or square to it, cut with the side) and a free ray out. */
function reachSets(T, keys, maxRays) {
  const { P, I, N, A, nt } = T, step = Math.max(1, Math.ceil(nt / Math.max(1, maxRays))), eps = Math.max(1e-6, 1e-6 * Math.hypot(...T.size)), hit = { tri: -1, back: 0 };
  const far = 2 * Math.hypot(...T.size) + 1, out = {};
  for (const k of keys) out[k] = new Uint8Array(nt);
  const measured = new Uint8Array(nt), stock = stockFaces(T);
  for (let t = 0; t < nt; t += step) {
    if (!A[t] || stock[t]) continue;   // stock faces (flat on the part's box) are cut to size, not machined
    measured[t] = 1;
    const c = centre(T, t), n = [N[t * 3], N[t * 3 + 1], N[t * 3 + 2]];
    for (const k of keys) {
      const d = DIRS[k], facing = n[0] * d[0] + n[1] * d[1] + n[2] * d[2];
      if (facing < -0.01) continue;
      if (rayNearest(T, c[0] + n[0] * eps, c[1] + n[1] * eps, c[2] + n[2] * eps, d[0], d[1], d[2], 0, far, t, hit) < 0) out[k][t] = 1;
    }
  }
  return { sets: out, measured, step };
}

/** triangles lying flat on a face of the part's bounding box: the stock's own faces, left out of reach and setups. */
function stockFaces(T) {
  const { P, I, nt, lo, hi } = T, tol = 1e-6 * Math.max(...T.size, 1), out = new Uint8Array(nt);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3 && !out[t]; k++) for (const b of [lo[k], hi[k]]) {
    if (Math.abs(P[I[t * 3] * 3 + k] - b) < tol && Math.abs(P[I[t * 3 + 1] * 3 + k] - b) < tol && Math.abs(P[I[t * 3 + 2] * 3 + k] - b) < tol) { out[t] = 1; break; }
  }
  return out;
}

/** the fewest of `keys` that together reach every triangle any of them reaches (exact over at most six), then ordered by area. */
function setupsOf(T, keys, sets, measured) {
  const { A, nt } = T, cover = [];
  const mustHave = new Uint8Array(nt);
  for (const k of keys) for (let t = 0; t < nt; t++) if (sets[k][t]) mustHave[t] = 1;
  let best = null;
  for (let m = 1; m < 1 << keys.length; m++) {
    const pick = keys.filter((_, i) => m >> i & 1);
    if (best && pick.length > best.length) continue;
    let all = true;
    for (let t = 0; t < nt && all; t++) if (mustHave[t] && !pick.some((k) => sets[k][t])) all = false;
    if (all && (!best || pick.length < best.length)) best = pick;
  }
  best ||= [];
  const left = Uint8Array.from(mustHave), list = [], rest = best.slice();
  while (rest.length) {
    let bi = 0, ba = -1;
    rest.forEach((k, i) => { let s = 0; for (let t = 0; t < nt; t++) if (left[t] && sets[k][t]) s += A[t]; if (s > ba) { ba = s; bi = i; } });
    const k = rest.splice(bi, 1)[0], tris = [];
    for (let t = 0; t < nt; t++) if (left[t] && sets[k][t]) { tris.push(t); left[t] = 0; }
    list.push({ dir: k, tris, area: r3(tris.reduce((s, t) => s + A[t], 0)) });
  }
  void cover; void measured;
  return list;
}

/** the least wall and the places under the limit, from print-walls.js (rays along the inward normal, sampled). */
function walls(T, min, maxRays) {
  const r = wallThickness(null, { min, maxRays, T });
  return r;
}

// -------------------------------------------------------------------------------------------------------- machining

export function machiningCheck(mesh, limitsIn, opts = {}) {
  const limits = cleanLimits('machining', limitsIn), maxRays = opts.maxRays || 20000;
  const res = base('machining', limits, mesh);
  if (!res.ok) return res.result;
  const { T, nv, diag } = res.prep, EM = edgeMap(T, nv), hit = { tri: -1, back: 0 };
  const keys = limits.dirs === 'fewest' ? DIR_KEYS.slice() : limits.dirs, R = limits.cutter / 2, findings = res.result.findings;
  const adv = (key, params) => ({ key, params });
  // inside corners
  const { patches, sharp } = insideCorners(T, EM, nv, diag);
  const open = (o, a) => keys.some((k) => par(a, DIRS[k]) && (escapes(T, o, DIRS[k], hit) || escapes(T, o, [-DIRS[k][0], -DIRS[k][1], -DIRS[k][2]], hit)));
  const cornerList = [];
  for (const p of patches) {
    if (p.hole) continue;
    if (p.span < 5 || p.fit > 0.15) continue;
    const axisAlong = (() => { const o = p.centre; return keys.some((k) => par(p.axis, DIRS[k])) && open(o, p.axis); })();
    if (!axisAlong) continue;
    cornerList.push({ radius: p.radius, at: p.centre, tris: [...new Set(p.edges.flatMap((e) => e.tris))], estimate: true });
  }
  // sharp edges: joined along a line
  const sh = sharp.filter((e) => {
    const d = norm3([T.P[e.v * 3] - T.P[e.u * 3], T.P[e.v * 3 + 1] - T.P[e.u * 3 + 1], T.P[e.v * 3 + 2] - T.P[e.u * 3 + 2]]), b = norm3(e.bis);
    e.dir = d;
    const mid = [(T.P[e.u * 3] + T.P[e.v * 3]) / 2, (T.P[e.u * 3 + 1] + T.P[e.v * 3 + 1]) / 2, (T.P[e.u * 3 + 2] + T.P[e.v * 3 + 2]) / 2], dl = diag * 1e-4;
    e.mid = mid;
    return open([mid[0] + b[0] * dl, mid[1] + b[1] * dl, mid[2] + b[2] * dl], d);
  });
  for (const g of chains(sh)) cornerList.push({ radius: 0, at: g.mid, tris: [...new Set(g.edges.flatMap((e) => e.tris))], estimate: false });
  let leastR = Infinity;
  for (const c of cornerList) {
    if (c.radius < leastR) leastR = c.radius;
    if (c.radius < R - 1e-9) findings.push(mk('corner', 'fail', summary(T, c.tris), { value: r3(c.radius), limit: r3(R), estimate: c.estimate, colour: 'corner', advice: adv('mk.adv.corner', { r: r3(c.radius), cutter: limits.cutter, min: r3(R) }) }));
  }
  const cornersFailed = findings.filter((f) => f.rule === 'corner').length;
  if (!cornersFailed) findings.push(mk('corner', 'pass', null, { value: Number.isFinite(leastR) ? r3(leastR) : null, limit: r3(R), estimate: true, advice: { key: 'mk.pass.corner', params: { n: cornerList.length } } }));
  // pockets and holes: depth against the reach and the width
  depths(T, EM, nv, keys, limits, patches, findings, hit, diag);
  // walls
  const w = walls(T, limits.wall, maxRays);
  addWalls(T, EM, nv, w, limits.wall, findings, 'wall');
  // reach
  const { sets, measured, step } = reachSets(T, keys, maxRays);
  res.result.sampled = res.result.sampled || step > 1 || w.decimated;
  const all = limits.dirs === 'fewest' ? sets : null, any = new Uint8Array(T.nt);
  for (const k of keys) for (let t = 0; t < T.nt; t++) if (sets[k][t]) any[t] = 1;
  // faces no chosen direction reaches; say which of them some other direction would
  let others = null;
  if (limits.dirs !== 'fewest' && keys.length < 6) others = reachSets(T, DIR_KEYS.filter((k) => !keys.includes(k)), maxRays).sets;
  const miss = [], missNever = [];
  for (let t = 0; t < T.nt; t++) if (measured[t] && T.A[t] && !any[t]) { miss.push(t); if (!others || !Object.values(others).some((s) => s[t])) missNever.push(t); }
  const never = new Set(missNever);
  const missGroups = groups(T, EM, nv, miss);
  for (const g of missGroups) {
    const nvr = g.tris.every((t) => never.has(t));
    findings.push(mk('reach', 'fail', g, { value: r3(g.area), limit: 0, unit: 'mm²', colour: 'reach', advice: adv(nvr ? 'mk.adv.reach_never' : 'mk.adv.reach', { area: r3(g.area), dirs: keys.join(' ') }) }));
  }
  if (!missGroups.length) findings.push(mk('reach', 'pass', null, { value: 0, limit: 0, unit: 'mm²', advice: { key: 'mk.pass.reach', params: { n: keys.length } } }));
  void all;
  // setups
  const list = setupsOf(T, keys, sets, measured);
  res.result.setups = { count: list.length, list: list.map((s) => ({ dir: s.dir, area: s.area, tris: s.tris })), note: 'three-axis count, not a process plan' };   // i18n-ignore: assistant tool result field; the panel shows ui.mk.setups.note
  res.result.advice = { key: 'mk.setups.note', params: { n: list.length } };
  return finish(res.result);
}

/** sharp edges in a line (end to end, same direction) → one corner each */
function chains(edges) {
  const uf = new Map();
  const find = (x) => { let r = x; while (uf.get(r) !== r) r = uf.get(r); return r; };
  const byV = new Map();
  edges.forEach((e, i) => { uf.set(i, i); for (const v of [e.u, e.v]) (byV.get(v) || byV.set(v, []).get(v)).push(i); });
  for (const l of byV.values()) for (let i = 1; i < l.length; i++) { const a = edges[l[0]], b = edges[l[i]]; if (Math.abs(a.dir[0] * b.dir[0] + a.dir[1] * b.dir[1] + a.dir[2] * b.dir[2]) > 0.99) uf.set(find(l[i]), find(l[0])); }
  const by = new Map();
  edges.forEach((e, i) => { const r = find(i); (by.get(r) || by.set(r, []).get(r)).push(e); });
  return [...by.values()].map((es) => ({ edges: es, mid: es[Math.floor(es.length / 2)].mid }));
}

/** pockets (a floor facing the tool, walls all round) and holes (a full round concave patch) against the reach and the width. */
function depths(T, EM, nv, keys, limits, patches, findings, hit, diag) {
  const { P, I, N, A, nt } = T, far = 2 * Math.hypot(...T.size) + 1, found = [];
  const top = (d) => { let m = -Infinity; for (let i = 0; i < P.length / 3; i++) m = Math.max(m, P[i * 3] * d[0] + P[i * 3 + 1] * d[1] + P[i * 3 + 2] * d[2]); return m; };
  const eps = diag * 1e-6;
  for (const k of keys) {
    const d = DIRS[k], tp = top(d), floor = [];
    for (let t = 0; t < nt; t++) if (A[t] && N[t * 3] * d[0] + N[t * 3 + 1] * d[1] + N[t * 3 + 2] * d[2] > 0.99) {
      const c = centre(T, t), h = c[0] * d[0] + c[1] * d[1] + c[2] * d[2];
      if (tp - h > eps * 10) floor.push(t);
    }
    // floors on one level and joined by edges (through coplanar neighbours only: joined groups share a level)
    const byLevel = new Map();
    for (const t of floor) { const c = centre(T, t), h = Math.round((c[0] * d[0] + c[1] * d[1] + c[2] * d[2]) / (diag * 1e-5)); (byLevel.get(h) || byLevel.set(h, []).get(h)).push(t); }
    const u = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], e1 = norm3(cross(d, u)), e2 = cross(d, e1), dirs8 = [];
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; dirs8.push([e1[0] * Math.cos(a) + e2[0] * Math.sin(a), e1[1] * Math.cos(a) + e2[1] * Math.sin(a), e1[2] * Math.cos(a) + e2[2] * Math.sin(a)]); }
    for (const list of byLevel.values()) for (const g of groups(T, EM, nv, list, 30)) {
      let o = g.at, lift = [o[0] + d[0] * eps * 20, o[1] + d[1] * eps * 20, o[2] + d[2] * eps * 20];
      if (!escapes(T, lift, d, hit)) {   // the region's middle is not in the open (a rib stands there): start from the middle of its biggest triangle
        let big = g.tris[0];
        for (const t of g.tris) if (A[t] > A[big]) big = t;
        o = centre(T, big); lift = [o[0] + d[0] * eps * 20, o[1] + d[1] * eps * 20, o[2] + d[2] * eps * 20];
      }
      if (!escapes(T, lift, d, hit)) continue;   // covered: not open to this way
      let hits = 0, depth = 0, wmin = Infinity;
      const dd = [];
      for (const q of dirs8) {
        const dist = rayNearest(T, lift[0], lift[1], lift[2], q[0], q[1], q[2], 0, far, -1, hit);
        if (dist < 0) { dd.push(-1); continue; }
        hits++; dd.push(dist);
        const hp = [lift[0] + q[0] * (dist + eps * 5), lift[1] + q[1] * (dist + eps * 5), lift[2] + q[2] * (dist + eps * 5)];
        const up = rayNearest(T, hp[0], hp[1], hp[2], d[0], d[1], d[2], 0, far, -1, hit);
        const h0 = lift[0] * d[0] + lift[1] * d[1] + lift[2] * d[2];
        const wallTop = up >= 0 ? hp[0] * d[0] + hp[1] * d[1] + hp[2] * d[2] + up : tp;
        depth = Math.max(depth, wallTop - h0);
      }
      if (hits < 7) continue;   // a step or a slot open to a side: not a pocket
      for (let i = 0; i < 4; i++) if (dd[i] >= 0 && dd[i + 4] >= 0) wmin = Math.min(wmin, dd[i] + dd[i + 4]);
      found.push({ kind: 'pocket', dir: k, depth, width: wmin, g });
    }
  }
  // holes: a round concave patch with its axis along a chosen direction
  for (const p of patches) {
    if (!p.hole) continue;
    const k = keys.find((q) => par(p.axis, DIRS[q]));
    if (!k) continue;
    found.push({ kind: 'hole', dir: k, depth: p.length, width: 2 * p.radius, g: summary(T, [...new Set(p.edges.flatMap((e) => e.tris))]), estimate: true });
  }
  for (let i = found.length - 1; i >= 0; i--) {   // a round hole's floor is also a floor with walls all round: the hole's own reading stands
    const f = found[i];
    if (f.kind === 'pocket' && found.some((h) => h.kind === 'hole' && h.dir === f.dir && [0, 1, 2].every((k) => f.g.lo[k] >= h.g.lo[k] - 1e-6 * diag && f.g.hi[k] <= h.g.hi[k] + 1e-6 * diag))) found.splice(i, 1);
  }
  // the deepest reading of each place (the same pocket may be seen from two ways)
  let deepest = 0, nDone = 0;
  for (const f of found) {
    nDone++;
    deepest = Math.max(deepest, f.depth);
    const ratio = Number.isFinite(f.width) && f.width > 0 ? f.depth / f.width : 0;
    if (f.depth > limits.reach + 1e-9) findings.push(mk('depth', 'fail', f.g, { value: r3(f.depth), limit: r3(limits.reach), colour: 'depth', estimate: !!f.estimate, advice: { key: f.kind === 'hole' ? 'mk.adv.depth_hole' : 'mk.adv.depth', params: { d: r3(f.depth), reach: r3(limits.reach) } } }));
    if (ratio > limits.depthRatio + 1e-9) findings.push(mk('ratio', 'fail', f.g, { value: r3(ratio), limit: r3(limits.depthRatio), unit: '', colour: 'depth', estimate: !!f.estimate, advice: { key: 'mk.adv.ratio', params: { r: r3(ratio), max: r3(limits.depthRatio), w: r3(f.width) } } }));
  }
  if (!findings.some((f) => f.rule === 'depth')) findings.push(mk('depth', 'pass', null, { value: r3(deepest), limit: r3(limits.reach), advice: { key: 'mk.pass.depth', params: { n: nDone } } }));
  if (!findings.some((f) => f.rule === 'ratio')) findings.push(mk('ratio', 'pass', null, { value: 0, limit: r3(limits.depthRatio), unit: '', advice: { key: 'mk.pass.ratio', params: { n: nDone } } }));
}

/** wall findings: thin regions, and the least wall as a pass line. */
function addWalls(T, EM, nv, w, min, findings, rule) {
  if (w.regions.length) {
    for (const g of w.regions) findings.push(mk(rule, 'fail', summary(T, g.tris), { place: g.at.map(r3), value: r3(g.thinnest), limit: r3(min), colour: 'wall', advice: { key: 'mk.adv.wall', params: { w: r3(g.thinnest), min: r3(min) } } }));
  } else findings.push(mk(rule, 'pass', null, { value: Number.isFinite(w.thinnest) ? r3(w.thinnest) : null, limit: r3(min), advice: { key: 'mk.pass.wall', params: { w: Number.isFinite(w.thinnest) ? r3(w.thinnest) : 0 } } }));
}

// ---------------------------------------------------------------------------------------------------------- molding

export function moldingCheck(mesh, limitsIn, opts = {}) {
  const limits = cleanLimits('molding', limitsIn), maxRays = opts.maxRays || 20000;
  const res = base('molding', limits, mesh);
  if (!res.ok) return res.result;
  const { T, nv, diag } = res.prep, EM = edgeMap(T, nv), hit = { tri: -1, back: 0 }, findings = res.result.findings, { P, I, N, A, nt } = T;
  const pull = DIRS[limits.pull], back = [-pull[0], -pull[1], -pull[2]], far = 2 * Math.hypot(...T.size) + 1, eps = Math.max(1e-6, diag * 1e-6);
  const step = Math.max(1, Math.ceil(nt / Math.max(1, maxRays)));
  const under = [], draft = [];
  let least = Infinity;
  for (let t = 0; t < nt; t += step) {
    if (!A[t]) continue;
    const n = [N[t * 3], N[t * 3 + 1], N[t * 3 + 2]], ang = draftAngle(n, pull), c = centre(T, t);
    const free = (d) => rayNearest(T, c[0] + n[0] * eps, c[1] + n[1] * eps, c[2] + n[2] * eps, d[0], d[1], d[2], 0, far, t, hit) < 0;
    // a face leaves the mould by the half it faces; square to the pull it may leave either way
    const out = Math.abs(ang) < 1e-6 ? free(pull) || free(back) : ang > 0 ? free(pull) : free(back);
    if (!out) { under.push(t); continue; }
    if (Math.abs(ang) < limits.draft - 1e-9) { draft.push(t); if (Math.abs(ang) < least) least = Math.abs(ang); }
  }
  res.result.sampled = step > 1;
  if (Number.isFinite(least) === false) least = null;
  const adv = (key, params) => ({ key, params });
  for (const g of groups(T, EM, nv, draft)) {
    let m = Infinity;
    for (const t of g.tris) m = Math.min(m, Math.abs(draftAngle([N[t * 3], N[t * 3 + 1], N[t * 3 + 2]], pull)));
    findings.push(mk('draft', 'fail', g, { value: r3(m), limit: r3(limits.draft), unit: '°', colour: 'draft', advice: adv('mk.adv.draft', { a: r3(m), min: r3(limits.draft) }) }));
  }
  if (!draft.length) findings.push(mk('draft', 'pass', null, { value: null, limit: r3(limits.draft), unit: '°', advice: adv('mk.pass.draft', { min: r3(limits.draft) }) }));
  const ug = groups(T, EM, nv, under);
  for (const g of ug) findings.push(mk('undercut', 'fail', g, { value: r3(g.area), limit: 0, unit: 'mm²', colour: 'undercut', advice: adv('mk.adv.undercut', { area: r3(g.area) }) }));
  if (!ug.length) findings.push(mk('undercut', 'pass', null, { value: 0, limit: 0, unit: 'mm²', advice: adv('mk.pass.undercut', {}) }));
  // walls: too thin, too thick, and where the thickest is
  const w = wallThickness(null, { min: limits.wallMin, maxRays, T });
  res.result.sampled = res.result.sampled || w.decimated;
  addWalls(T, EM, nv, w, limits.wallMin, findings, 'wall');
  const thick = [];
  let mx = -1, mxT = -1;
  for (let t = 0; t < nt; t++) { const v = w.values[t]; if (Number.isFinite(v)) { if (v > limits.wallMax) thick.push(t); if (v > mx) { mx = v; mxT = t; } } }
  if (thick.length) {
    const gs = groups(T, EM, nv, thick, 20);
    for (const g of gs) { let m = 0; for (const t of g.tris) m = Math.max(m, w.values[t]); findings.push(mk('thick', 'fail', g, { value: r3(m), limit: r3(limits.wallMax), colour: 'thick', advice: adv('mk.adv.thick', { w: r3(m), max: r3(limits.wallMax) }) })); }
  } else findings.push(mk('thick', 'pass', null, { value: mx >= 0 ? r3(mx) : null, limit: r3(limits.wallMax), place: mxT >= 0 ? centre(T, mxT).map(r3) : null, advice: adv('mk.pass.thick', { w: mx >= 0 ? r3(mx) : 0 }) }));
  // sharp inside corners
  const { patches, sharp } = insideCorners(T, EM, nv, diag), small = [];
  for (const p of patches) if (!p.hole && p.span >= 5 && p.fit <= 0.15 && p.radius < limits.radius - 1e-9) small.push({ r: p.radius, tris: [...new Set(p.edges.flatMap((e) => e.tris))], est: true });
  for (const e of sharp) small.push({ r: 0, tris: e.tris, est: false });
  const sg = groups(T, EM, nv, [...new Set(small.flatMap((s) => s.tris))], 50);
  for (const g of sg) {
    const ts = new Set(g.tris), r = Math.min(...small.filter((s) => s.tris.some((t) => ts.has(t))).map((s) => s.r));
    findings.push(mk('radius', 'fail', g, { value: r3(r), limit: r3(limits.radius), colour: 'corner', estimate: r > 0, advice: adv('mk.adv.radius', { r: r3(r), min: r3(limits.radius) }) }));
  }
  if (!sg.length) findings.push(mk('radius', 'pass', null, { value: null, limit: r3(limits.radius), advice: adv('mk.pass.radius', { min: r3(limits.radius) }) }));
  return finish(res.result);
}

// --------------------------------------------------------------------------------------------------------- shared

function base(kind, limits, mesh) {
  const result = { kind, limits, tolerance: { length: 0, angle: 0.3 }, findings: [], triangles: 0, sampled: false, estimates: 0 };
  if (!mesh?.positions?.length || !mesh?.indices?.length) { result.empty = true; return { ok: false, result }; }
  const prep = prepare(mesh);
  result.triangles = prep.T.nt;
  result.tolerance.length = r3(Math.max(1e-6, prep.diag * 1e-4));   // a place is good to a ten-thousandth of the part's size
  return { ok: true, result, prep };
}
function finish(result) {
  result.estimates = result.findings.filter((f) => f.estimate && f.state === 'fail').length;
  result.failed = result.findings.filter((f) => f.state === 'fail').length;
  return result;
}

/** findings as CSV text: kind, state, place, value, limit, unit, estimate, advice (tr = the language system's t). */
export function findingsCsv(result, tr = (k) => k) {
  const q = (s) => { s = String(s ?? ''); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [['rule', 'state', 'x', 'y', 'z', 'value', 'limit', 'unit', 'estimate', 'advice']];
  for (const f of result.findings) rows.push([f.rule, f.state, ...(f.place || ['', '', '']), f.value ?? '', f.limit ?? '', f.unit || '', f.estimate ? 'yes' : '', tr(f.advice.key, f.advice.params)]);
  return rows.map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
}

/** colours per triangle (9 floats each) for the view: base where nothing is found. `palette` = {base, corner, wall, …: [r, g, b]}; setup colours by `setupColours`. */
export function paintOf(result, nt, palette, opts = {}) {
  const out = new Float32Array(nt * 9), put = (t, c) => { for (let k = 0; k < 3; k++) out.set(c, t * 9 + k * 3); };
  for (let t = 0; t < nt; t++) put(t, palette.base);
  if (opts.setups && result.setups) result.setups.list.forEach((s, i) => { const c = palette.setup[i % palette.setup.length]; for (const t of s.tris) put(t, c); });
  for (const f of result.findings) { if (f.state !== 'fail' || (opts.only && !opts.only.has(f.id))) continue; const c = palette[f.colour] || palette.corner; for (const t of f.tris) put(t, c); }
  return out;
}

/** for the unit test: the concave patches and sharp edges the corner findings come from. */
export function cornersOf(mesh) { const p = prepare(mesh); return insideCorners(p.T, edgeMap(p.T, p.nv), p.nv, p.diag); }
