/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: identifiers, thread designations and reason codes only. */
/**
 * thread-find.js — 0.16 MW.1427: threads modelled as real geometry in a body (an opened STEP or mesh file), found, measured and
 * named. DOM-free.
 *
 *   findThreads(mesh, faces?) → { threads: [row], out: [{ why, o, d }] }
 *   row = { kind: 'outside'|'inside', axis: { o, d }, major, minor, pitch, starts, hand: 'right'|'left', length, from, to,
 *           taper (radius change per mm along d), flank (half angle, degrees), form, size, fit, sure: 'high'|'middle'|'low',
 *           why: [code], tris: [triangle], perTurn }
 *
 * A helical surface slides along itself under one screw motion: at each of its points p with normal n,
 * n · (c × (p − o) + h c) = 0, c the axis and h the advance per radian. The axis and h are the solution of a small least
 * squares problem over the flank triangles (no starting guess, no cylinder needed; an exact cylinder or cone on the same axis
 * only snaps the axis). h > 0 is a right-hand thread, h = 0 rings of grooves.
 */
import * as V from './vec.js';
import { THREAD_TABLES, TAPER_FORMS, threadDims, taperOf } from './threads.js';
import { measureHand } from './hole-inspect.js';

/** Naming tolerances: the pitch, and the diameter both ways; the side a print clearance moves a thread to gets `clear` mm more. */
export const NAME_TOL = { dia: 0.02, pitch: 0.03, clear: 0.3 };
const MIN_PER_TURN = 6;          // fewer points a turn: the pitch is unsure and no size is named
const SMOOTH_LO = 0.3, SMOOTH_HI = 50;   // degrees between facets of one curved surface
const SMOOTH_WIDE = 75;                 // the second try: a tessellation whose facets zigzag about the surface (tapered threads)

// ------------------------------------------------------------------------------------------------ the mesh
function prepare(mesh) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3, nv = P.length / 3;
  // weld equal points (a mesh read from a file may keep one per corner)
  let size = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { const x = P[i * 3 + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
  size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const q = size * 1e-6, at = new Map(), id = new Uint32Array(nv);
  for (let i = 0; i < nv; i++) {
    const key = Math.round(P[i * 3] / q) + ',' + Math.round(P[i * 3 + 1] / q) + ',' + Math.round(P[i * 3 + 2] / q);
    let j = at.get(key);
    if (j === undefined) at.set(key, j = i);
    id[i] = j;
  }
  const n = new Float64Array(nt * 3), area = new Float64Array(nt), c = new Float64Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, d = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
    area[t] = l / 2;
    if (l > 0) { n[t * 3] = x / l; n[t * 3 + 1] = y / l; n[t * 3 + 2] = z / l; }
    for (let k = 0; k < 3; k++) c[t * 3 + k] = (P[a + k] + P[b + k] + P[d + k]) / 3;
  }
  return { P, I, nt, id, n, area, c, size };
}

/**
 * Each facet's normal taken from the facets round its corners. Where a tessellation zigzags about a surface (long thin facets
 * of a tapered helix) the vector areas of a patch still add up to the patch's own, so the sum points the right way. Facets far
 * larger than most (end faces) keep their own normal and add nothing to their corners.
 */
function smoothed(M) {
  const { I, nt, id, area } = M, big = 30 * median(Array.from(area)), sum = new Map();
  for (let t = 0; t < nt; t++) {
    if (area[t] > big) continue;
    for (let k = 0; k < 3; k++) {
      const i = id[I[t * 3 + k]];
      let v = sum.get(i);
      if (!v) sum.set(i, v = [0, 0, 0]);
      for (let j = 0; j < 3; j++) v[j] += area[t] * M.n[t * 3 + j];
    }
  }
  const n = Float64Array.from(M.n);
  for (let t = 0; t < nt; t++) {
    if (area[t] > big) continue;
    const s = [0, 0, 0];
    for (let k = 0; k < 3; k++) { const v = sum.get(id[I[t * 3 + k]]), l = Math.hypot(...v) || 1; for (let j = 0; j < 3; j++) s[j] += v[j] / l; }
    const l = Math.hypot(...s);
    if (l > 0) for (let j = 0; j < 3; j++) n[t * 3 + j] = s[j] / l;
  }
  return { ...M, n };
}

/** Connected groups of triangles of one curved surface: joined over sides that bend, but not sharply. */
function curvedGroups(M, hi = SMOOTH_HI) {
  const { I, nt, id, n } = M, sides = new Map(), nb = Array.from({ length: nt }, () => []);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = id[I[t * 3 + k]], b = id[I[t * 3 + (k + 1) % 3]], key = a < b ? a * 4294967296 + b : b * 4294967296 + a;
    const o = sides.get(key);
    if (o === undefined) sides.set(key, t); else { nb[t].push(o); nb[o].push(t); }
  }
  const dot = (a, b) => n[a * 3] * n[b * 3] + n[a * 3 + 1] * n[b * 3 + 1] + n[a * 3 + 2] * n[b * 3 + 2];
  const cLo = Math.cos(SMOOTH_LO * Math.PI / 180), cHi = Math.cos(hi * Math.PI / 180);
  const curved = new Uint8Array(nt);
  for (let t = 0; t < nt; t++) for (const q of nb[t]) { const x = dot(t, q); if (x < cLo && x > cHi) { curved[t] = 1; break; } }
  // the other half of a flat facet of a curved surface (a quad split in two) belongs to it
  const more = [];
  for (let t = 0; t < nt; t++) if (!curved[t] && nb[t].some((q) => curved[q] && dot(t, q) >= cLo)) more.push(t);
  for (const t of more) curved[t] = 1;
  const seen = new Uint8Array(nt), groups = [];
  for (let t = 0; t < nt; t++) {
    if (seen[t] || !curved[t]) continue;
    const g = [t];
    seen[t] = 1;
    for (let i = 0; i < g.length; i++) for (const q of nb[g[i]]) if (!seen[q] && curved[q] && dot(g[i], q) > cHi) { seen[q] = 1; g.push(q); }
    if (g.length >= 16) groups.push(g);
  }
  return groups;
}

// ------------------------------------------------------------------------------------------------ the screw fit
/** Eigenvalues and vectors of a symmetric 3×3 (Jacobi), smallest first. */
function eigen3(A) {
  const a = A.map((r) => [...r]), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let it = 0; it < 60; it++) {
    let p = 0, q = 1;
    for (const [i, j] of [[0, 2], [1, 2]]) if (Math.abs(a[i][j]) > Math.abs(a[p][q])) { p = i; q = j; }
    if (Math.abs(a[p][q]) < 1e-18) break;
    const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), tt = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), co = 1 / Math.sqrt(tt * tt + 1), s = tt * co;
    for (let k = 0; k < 3; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = co * x - s * y; a[k][q] = s * x + co * y; }
    for (let k = 0; k < 3; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = co * x - s * y; a[q][k] = s * x + co * y; }
    for (let k = 0; k < 3; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = co * x - s * y; v[k][q] = s * x + co * y; }
  }
  return [0, 1, 2].map((i) => ({ w: a[i][i], v: [v[0][i], v[1][i], v[2][i]] })).sort((x, y) => x.w - y.w);
}
function invert3(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  if (!(Math.abs(det) > 1e-9)) return null;
  return [[A / det, (c * h - b * i) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, (c * d - a * f) / det], [C / det, (b * g - a * h) / det, (a * e - b * d) / det]];
}

/** The screw motion a group of triangles slides along: { o, d, h, res (rms, unitless) } or null when there is none or more than one. */
export function fitScrew(M, tris) {
  // at the corners, with the normal of the facets round each: the two halves of a skew facet of a helix lean opposite ways
  const at = new Map();
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const i = M.id[M.I[t * 3 + k]];
    let v = at.get(i);
    if (!v) at.set(i, v = [0, 0, 0, 0]);
    for (let j = 0; j < 3; j++) v[j] += M.area[t] * M.n[t * 3 + j];
    v[3] += M.area[t] / 3;
  }
  const m = [0, 0, 0];
  let W = 0;
  for (const [i, v] of at) { W += v[3]; for (let k = 0; k < 3; k++) m[k] += v[3] * M.P[i * 3 + k]; }
  if (!(W > 0)) return null;
  for (let k = 0; k < 3; k++) m[k] /= W;
  let R = 0;
  for (const [i, v] of at) R += v[3] * ((M.P[i * 3] - m[0]) ** 2 + (M.P[i * 3 + 1] - m[1]) ** 2 + (M.P[i * 3 + 2] - m[2]) ** 2);
  R = Math.sqrt(R / W) || 1;
  const Z = () => [[0, 0, 0], [0, 0, 0], [0, 0, 0]], A = Z(), B = Z(), C = Z();
  for (const [vi, v] of at) {
    const w = v[3] / W, l = Math.hypot(v[0], v[1], v[2]);
    if (!(l > 0)) continue;
    const n = [v[0] / l, v[1] / l, v[2] / l], p = [0, 1, 2].map((k) => (M.P[vi * 3 + k] - m[k]) / R);
    const x = [p[1] * n[2] - p[2] * n[1], p[2] * n[0] - p[0] * n[2], p[0] * n[1] - p[1] * n[0]];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { A[i][j] += w * n[i] * n[j]; B[i][j] += w * n[i] * x[j]; C[i][j] += w * x[i] * x[j]; }
  }
  const Ai = invert3(A);
  if (!Ai) return null;
  const AiB = Z();
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) AiB[i][j] = Ai[i][0] * B[0][j] + Ai[i][1] * B[1][j] + Ai[i][2] * B[2][j];
  const S = Z();
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S[i][j] = C[i][j] - (B[0][i] * AiB[0][j] + B[1][i] * AiB[1][j] + B[2][i] * AiB[2][j]);
  const e = eigen3(S);
  const c = V.norm(e[0].v), bar = [0, 1, 2].map((i) => -(AiB[i][0] * c[0] + AiB[i][1] * c[1] + AiB[i][2] * c[2]));
  const res = Math.sqrt(Math.max(0, e[0].w));
  if (!(e[1].w > Math.max(4 * e[0].w, 2e-5))) return null;   // a second motion fits as well: a plane, a cylinder, a sphere
  const h = V.dot(c, bar) * R, o = V.add(m, V.mul(V.cross(c, bar), R));
  return { o, d: c, h, res };
}
// ------------------------------------------------------------------------------------------------ measuring one group about an axis
const canonAxis = (o, d, h) => {
  let u = V.norm(d);
  const k = [0, 1, 2].reduce((a, i) => (Math.abs(u[i]) > Math.abs(u[a]) + 1e-9 ? i : a), 0);
  if (u[k] < 0) u = V.mul(u, -1);
  return { o: V.sub(o, V.mul(u, V.dot(o, u))), d: u, h };
};
function frame(d) {
  const x = V.norm(Math.abs(d[0]) < 0.9 ? V.cross(d, [1, 0, 0]) : V.cross(d, [0, 1, 0]));
  return { x, y: V.cross(d, x) };
}
/** Points of the triangles in (radius, height, angle) about the axis. */
function polarOf(M, tris, ax, F) {
  const seen = new Set(), out = [];
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const i = M.id[M.I[t * 3 + k]];
    if (seen.has(i)) continue;
    seen.add(i);
    const v = V.sub([M.P[i * 3], M.P[i * 3 + 1], M.P[i * 3 + 2]], ax.o), z = V.dot(v, ax.d), q = V.sub(v, V.mul(ax.d, z));
    out.push([V.len(q), z, Math.atan2(V.dot(q, F.y), V.dot(q, F.x))]);
  }
  return out;
}
const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

/** The repeat of the flanks along lines parallel to the axis, at radius(z) half way between root and crest. */
function pitchAlong(M, tris, ax, F, rAt, lead) {
  const gaps = [], lists = [];
  const proj = tris.map((t) => [0, 1, 2].map((k) => {
    const i = M.I[t * 3 + k] * 3, v = [M.P[i] - ax.o[0], M.P[i + 1] - ax.o[1], M.P[i + 2] - ax.o[2]], z = V.dot(v, ax.d);
    return [V.dot(v, F.x), V.dot(v, F.y), z];
  }));
  for (let line = 0; line < 8; line++) {
    const th = (line + 0.317) * Math.PI / 4, cs = Math.cos(th), sn = Math.sin(th);
    const hits = [[], []];
    proj.forEach((q, j) => {
      const r = rAt((q[0][2] + q[1][2] + q[2][2]) / 3), x = r * cs, y = r * sn;
      const det = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
      if (Math.abs(det) < 1e-14) return;
      const a = ((x - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (y - q[0][1])) / det, b = ((q[1][0] - q[0][0]) * (y - q[0][1]) - (x - q[0][0]) * (q[1][1] - q[0][1])) / det;
      if (a < -1e-9 || b < -1e-9 || a + b > 1 + 1e-9) return;
      const z = q[0][2] + a * (q[1][2] - q[0][2]) + b * (q[2][2] - q[0][2]);
      hits[V.dot([M.n[tris[j] * 3], M.n[tris[j] * 3 + 1], M.n[tris[j] * 3 + 2]], ax.d) > 0 ? 1 : 0].push(z);
    });
    for (const list of hits) {
      list.sort((a, b) => a - b);
      for (let i = 1; i < list.length; i++) if (list[i] - list[i - 1] > lead / 16) gaps.push(list[i] - list[i - 1]);
      lists.push(list);
    }
  }
  const g = median(gaps);
  // over the whole run of each line: the distance from its first to its last crossing, divided by the pitches it spans
  let span = 0, count = 0;
  for (const list of lists) {
    if (list.length < 2 || !(g > 0)) continue;
    const d = list[list.length - 1] - list[0], n = Math.round(d / g);
    if (n >= 1 && Math.abs(d / n - g) < 0.05 * g) { span += d; count += n; }
  }
  return count ? span / count : g;
}

/** Straight line y = a + b·x by least squares. */
function line(pts) {
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxx = 0, sxy = 0;
  for (const [x, y] of pts) { sxx += (x - mx) ** 2; sxy += (x - mx) * (y - my); }
  const b = sxx > 0 ? sxy / sxx : 0;
  return { a: my - b * mx, b };
}

/** The nearest table size of the measured thread: { form, size, fit (worst of the two differences, as a share) } or null. */
export function nameThread(m) {
  const external = m.kind === 'outside', tapered = m.taper !== 0;
  // MW.1754: Rp is not offered: an Rp bore and a G bore of one size are the same shape, and G is named
  const forms = m.flank < 21 ? ['tr', 'acme'] : tapered ? (external ? ['r', 'npt'] : ['rc', 'npt']) : ['iso', 'unc', 'unf', 'bsw', 'g', 'photo'];
  let best = null;
  for (const form of forms) {
    if (!tapered && TAPER_FORMS.includes(form)) continue;
    const angle = form === 'tr' ? 15 : form === 'acme' ? 14.5 : ['bsw', 'g', 'r', 'rc'].includes(form) ? 27.5 : 30;
    for (const size of Object.keys(THREAD_TABLES[form])) {
      const g = threadDims(form, size, external);
      if (!g) continue;
      const ep = Math.abs(m.pitch - g.p) / g.p;
      if (ep > NAME_TOL.pitch) continue;
      // a tapered thread is measured where it starts: a shaft at its small end, a bore at its large end
      const d = tapered ? m.startMajor : m.major, diff = d - g.d, slack = NAME_TOL.dia * g.d, extra = NAME_TOL.clear;
      if (external ? diff > slack || diff < -slack - extra : diff < -slack || diff > slack + extra) continue;
      const ed = Math.abs(diff) / g.d, score = ed + ep + Math.abs(m.flank - angle) / 400;
      if (!best || score < best.score - 1e-9) best = { form, size, fit: Math.max(ed, ep), score };
    }
  }
  return best ? { form: best.form, size: best.size, fit: best.fit } : null;
}

/** The axis moved and tilted onto the circles the outermost points of the lower and upper halves lie on. */
function center(M, ax, tris) {
  for (let it = 0; it < 4; it++) {
    const F = frame(ax.d), pts = polarOf(M, tris, ax, F);
    let lo = Infinity, hi = -Infinity, rHi = 0, rLo = Infinity;
    for (const p of pts) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); rHi = Math.max(rHi, p[0]); rLo = Math.min(rLo, p[0]); }
    const centers = [];
    for (const [a, b] of [[lo, (lo + hi) / 2], [(lo + hi) / 2, hi]]) {
      const half = pts.filter((p) => p[1] >= a && p[1] <= b);
      // the farthest point of each 5 degrees of the turn: on the crest whatever the axis' small error
      const far = new Array(72).fill(null);
      for (const p of half) { const k = Math.min(71, Math.floor((p[2] + Math.PI) / (2 * Math.PI) * 72)); if (!far[k] || p[0] > far[k][0]) far[k] = p; }
      const q = far.filter(Boolean).map((p) => [p[0] * Math.cos(p[2]), p[0] * Math.sin(p[2])]);
      if (q.length < 8) return ax;
      // x² + y² = 2 cx x + 2 cy y + k
      const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], r = [0, 0, 0];
      for (const [x, y] of q) { const g = [2 * x, 2 * y, 1], z = x * x + y * y; for (let i = 0; i < 3; i++) { r[i] += g[i] * z; for (let j = 0; j < 3; j++) S[i][j] += g[i] * g[j]; } }
      const inv = invert3(S);
      if (!inv) return ax;
      const c = [0, 1].map((i) => inv[i][0] * r[0] + inv[i][1] * r[1] + inv[i][2] * r[2]);
      if (!(Math.hypot(...c) < 0.3 * (rHi - rLo) + 0.02 * rHi)) return ax;
      centers.push(V.add(ax.o, V.add(V.mul(ax.d, (a + b) / 2), V.add(V.mul(F.x, c[0]), V.mul(F.y, c[1])))));
    }
    const d = V.norm(V.sub(centers[1], centers[0]));
    if (!(Math.abs(V.dot(d, ax.d)) > 0.999)) return ax;
    const next = canonAxis(centers[0], d, ax.h);
    const moved = V.len(V.sub(next.o, ax.o));
    ax = next;
    if (moved < 1e-5) break;
  }
  return ax;
}

/** Measure one helical cluster: seeds (flank triangles) about the axis → a row, or { left: why }. */
function measure(M, mesh, ax, seeds) {
  const F = frame(ax.d), pts = polarOf(M, seeds, ax, F);
  let zLo = Infinity, zHi = -Infinity;
  for (const p of pts) { if (p[1] < zLo) zLo = p[1]; if (p[1] > zHi) zHi = p[1]; }
  const length = zHi - zLo;
  let lead = Math.abs(ax.h) * 2 * Math.PI;   // from the fit: near enough to tell the starts; the pitch is read along the axis
  // which way the flanks look, and their angle
  let outA = 0, inA = 0, W = 0;
  const angles = [], cover = new Uint8Array(36), spans = [];
  for (const t of seeds) {
    const v = [M.c[t * 3] - ax.o[0], M.c[t * 3 + 1] - ax.o[1], M.c[t * 3 + 2] - ax.o[2]], z = V.dot(v, ax.d), rad = V.norm(V.sub(v, V.mul(ax.d, z)));
    const n = [M.n[t * 3], M.n[t * 3 + 1], M.n[t * 3 + 2]], nr = V.dot(n, rad), nz = V.dot(n, ax.d), w = M.area[t];
    W += w;
    if (nr > 0.1) outA += w; else if (nr < -0.1) inA += w;
    if (Math.abs(nz) > 0.3) angles.push(Math.atan2(Math.abs(nr), Math.abs(nz)) * 180 / Math.PI);
    cover[Math.min(35, Math.floor((Math.atan2(V.dot(rad, F.y), V.dot(rad, F.x)) + Math.PI) / (2 * Math.PI) * 36))] = 1;
    const th = [0, 1, 2].map((k) => { const i = M.I[t * 3 + k] * 3, q = [M.P[i] - ax.o[0], M.P[i + 1] - ax.o[1], M.P[i + 2] - ax.o[2]]; return Math.atan2(V.dot(q, F.y), V.dot(q, F.x)); });
    let span = 0;
    for (let k = 0; k < 3; k++) { let d = Math.abs(th[k] - th[(k + 1) % 3]); if (d > Math.PI) d = 2 * Math.PI - d; if (d > span) span = d; }
    if (span > 1e-4) spans.push(span);
  }
  if (inA > 0.2 * W && outA > 0.2 * W) return { left: 'coil' };
  const kind = outA >= inA ? 'outside' : 'inside';
  const flank = median(angles) || 30;
  // crest and root in slices along the axis; the drift of the crest is the taper
  const nb = Math.max(3, Math.min(64, Math.floor(length / Math.max(lead, 1e-9)))), top = new Array(nb).fill(-Infinity), bot = new Array(nb).fill(Infinity);
  for (const [r, z] of pts) {
    const i = Math.min(nb - 1, Math.floor((z - zLo) / length * nb));
    if (r > top[i]) top[i] = r;
    if (r < bot[i]) bot[i] = r;
  }
  const inner = top.map((r, i) => [zLo + (i + 0.5) * length / nb, r, bot[i]]).filter((e, i) => Number.isFinite(e[1]) && (nb < 4 || (i > 0 && i < nb - 1)));
  const tl = line(inner.map((e) => [e[0], e[1]])), bl = line(inner.map((e) => [e[0], e[2]]));
  let taper = inner.length >= 2 ? (tl.b + bl.b) / 2 : 0;
  if (Math.abs(taper) < 0.01 || Math.abs(tl.b - bl.b) > 0.02) taper = 0;
  const rTop = median(inner.map((e) => e[1] - taper * e[0])), rBot = median(inner.map((e) => e[2] - taper * e[0]));
  const depth = rTop - rBot;
  if (!(depth > 1e-4 * rTop)) return { left: 'rings' };
  const pitchRead = pitchAlong(M, seeds, ax, F, (z) => (rTop + rBot) / 2 + taper * z, lead);
  const starts = Number.isFinite(pitchRead) && pitchRead > 0 ? Math.max(1, Math.round(lead / pitchRead)) : 1;
  const pitch = pitchRead > 0 ? pitchRead : lead;
  lead = pitch * starts;
  // a helix, not only something the fit leans on: points at the same place on the profile (height less the advance round the
  // axis) lie at the same radius
  const bins = Array.from({ length: 24 }, () => []), turn = (ax.h > 0 ? 1 : -1) * lead / (2 * Math.PI);
  for (const [r, z, th] of pts) { const u = (z - turn * th) / pitch; bins[Math.min(23, Math.floor((u - Math.floor(u)) * 24))].push(r - taper * z); }
  let dev = 0, count = 0;
  for (const b of bins) { const m = b.reduce((s, x) => s + x, 0) / (b.length || 1); for (const x of b) { dev += Math.abs(x - m); count++; } }
  if (!(dev / count < 0.2 * depth)) return { left: 'rings' };
  const perTurn = spans.length ? Math.round(2 * Math.PI / median(spans)) : 0;
  const turns = length / pitch;
  if (turns < 0.9) return { left: 'short' };
  // the triangles of the whole thread (crests and roots too)
  const tol = 0.02 * depth, tris = [];
  const [ox, oy, oz] = ax.o, [dx, dy, dz] = ax.d, P = M.P, I = M.I, N = M.n;   // plain numbers: this runs over every triangle for every thread
  for (let t = 0; t < M.nt; t++) {
    let inside = true;
    for (let k = 0; k < 3 && inside; k++) {
      const i = I[t * 3 + k] * 3, x = P[i] - ox, y = P[i + 1] - oy, w = P[i + 2] - oz, z = x * dx + y * dy + w * dz;
      if (z < zLo - tol || z > zHi + tol) { inside = false; break; }
      const r = Math.sqrt(Math.max(0, x * x + y * y + w * w - z * z));
      inside = r >= rBot + taper * z - tol && r <= rTop + taper * z + tol;
    }
    if (inside && Math.abs(N[t * 3] * dx + N[t * 3 + 1] * dy + N[t * 3 + 2] * dz) < 0.999) tris.push(t);
  }
  const zStart = taper === 0 || (kind === 'outside') === (taper > 0) ? zLo : zHi;
  const row = {
    kind, axis: { o: ax.o, d: ax.d }, major: 2 * (rTop + taper * (zLo + zHi) / 2), minor: 2 * (rBot + taper * (zLo + zHi) / 2), startMajor: 2 * (rTop + taper * zStart),
    pitch, starts, hand: ax.h > 0 ? 'right' : 'left', length, from: zLo, to: zHi, taper, flank, form: null, size: null, fit: null, sure: 'high', why: [], tris, perTurn,
  };
  const read = measureHand(mesh, tris, ax.o, ax.d, { pitch: row.pitch, starts, radius: rTop + Math.abs(taper) * (Math.abs(zLo) + Math.abs(zHi)) + tol });
  if (read && taper === 0 && read !== row.hand) row.why.push('hand_unsure');
  if (turns < 3) row.why.push('few_turns');
  if (cover.reduce((s, x) => s + x, 0) < 32) row.why.push('part_missing');
  const spread = Math.max(...inner.map((e) => e[1] - taper * e[0])) - Math.min(...inner.map((e) => e[1] - taper * e[0]));
  if (spread > 0.1 * depth) row.why.push('damaged_crest');
  if (perTurn < 12) row.why.push('coarse');
  if (perTurn < MIN_PER_TURN || turns < 1.5 || row.why.includes('hand_unsure')) row.sure = 'low';
  else if (row.why.length) row.sure = 'middle';
  if (perTurn >= MIN_PER_TURN) Object.assign(row, nameThread(row) || {});
  return row;
}

// ------------------------------------------------------------------------------------------------ the whole body
export function findThreads(mesh, faces = null) {
  if (!mesh?.indices?.length) return { threads: [], out: [] };
  const M = prepare(mesh);
  let best = search(M, mesh, faces, SMOOTH_HI);
  if (!best.threads.length || best.threads.some((t) => t.sure === 'low' || t.why.includes('part_missing'))) {
    const wide = search(smoothed(M), mesh, faces, SMOOTH_WIDE);
    const good = (r) => r.threads.filter((t) => !t.why.includes('part_missing')).length;
    if (good(wide) > good(best)) best = wide;
  }
  otherShapes(M, best);
  best.threads.forEach((r, i) => { r.n = i + 1; });
  return best;
}

/** Connected groups of the triangles `keep` allows (any angle between them). */
function joined(M, keep) {
  const { I, nt, id } = M, first = new Map(), up = new Int32Array(nt).map((v, i) => i);
  const root = (t) => { while (up[t] !== t) t = up[t] = up[up[t]]; return t; };
  for (let t = 0; t < nt; t++) {
    if (!keep(t)) continue;
    for (let k = 0; k < 3; k++) {
      const i = id[I[t * 3 + k]], o = first.get(i);
      if (o === undefined) first.set(i, t); else up[root(t)] = root(o);
    }
  }
  const groups = new Map();
  for (let t = 0; t < nt; t++) if (keep(t)) { const r = root(t); let g = groups.get(r); if (!g) groups.set(r, g = []); g.push(t); }
  return [...groups.values()];
}

/** What looks a little like a thread and is none, to be counted: a knurl (a rough band two ways), ring grooves. */
function otherShapes(M, found) {
  const { threads, out } = found;
  if (threads.length || out.length) return;   // counted already, or there is a thread: a rough band there is the thread itself
  const big = 30 * median(Array.from(M.area));
  // knurl: many small facets on a band about an axis, leaning both ways round it
  for (const g of joined(M, (t) => M.area[t] <= big)) {
    if (g.length < 100) continue;
    for (const d of [[0, 1, 0], [1, 0, 0], [0, 0, 1]]) {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const t of g) for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const x = M.P[M.I[t * 3 + k] * 3 + j]; if (x < lo[j]) lo[j] = x; if (x > hi[j]) hi[j] = x; }
      const o = V.mul(V.add(lo, hi), 0.5), pts = polarOf(M, g, { o, d }, frame(d));
      let rLo = Infinity, rHi = 0;
      for (const p of pts) { rLo = Math.min(rLo, p[0]); rHi = Math.max(rHi, p[0]); }
      if (!(rLo > 0.8 * rHi)) continue;
      let plus = 0, minus = 0, all = 0;
      for (const t of g) {
        const v = V.sub([M.c[t * 3], M.c[t * 3 + 1], M.c[t * 3 + 2]], o), rad = V.norm(V.sub(v, V.mul(d, V.dot(v, d))));
        const side = V.dot([M.n[t * 3], M.n[t * 3 + 1], M.n[t * 3 + 2]], V.cross(d, rad));
        all += M.area[t];
        if (side > 0.2) plus += M.area[t]; else if (side < -0.2) minus += M.area[t];
      }
      if (plus > 0.2 * all && minus > 0.2 * all) { out.push({ why: 'knurl', o, d }); break; }
    }
  }
  if (out.length) return;
  // ring grooves: one body of revolution whose round wall goes down and up again
  for (const g of joined(M, () => true)) {
    for (const d of [[0, 1, 0], [1, 0, 0], [0, 0, 1]]) {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const t of g) for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const x = M.P[M.I[t * 3 + k] * 3 + j]; if (x < lo[j]) lo[j] = x; if (x > hi[j]) hi[j] = x; }
      const o = V.mul(V.add(lo, hi), 0.5), walls = [];
      let twisted = 0, all = 0;
      for (const t of g) {
        const v = V.sub([M.c[t * 3], M.c[t * 3 + 1], M.c[t * 3 + 2]], o), z = V.dot(v, d), rad = V.norm(V.sub(v, V.mul(d, z))), n = [M.n[t * 3], M.n[t * 3 + 1], M.n[t * 3 + 2]];
        all += M.area[t];
        if (Math.abs(V.dot(n, V.cross(d, rad))) > 0.1) twisted += M.area[t];
        if (Math.abs(V.dot(n, d)) < 0.1 && V.dot(n, rad) > 0.9) walls.push([z, Math.max(...polarOf(M, [t], { o, d }, frame(d)).map((p) => p[0]))]);
      }
      if (twisted > 0.02 * all) continue;
      walls.sort((a, b) => a[0] - b[0]);
      const tol = 1e-3 * M.size, rs = [];
      for (const [, r] of walls) if (!rs.length || Math.abs(r - rs[rs.length - 1]) > tol) rs.push(r);
      let dips = 0;
      for (let i = 1; i < rs.length - 1; i++) if (rs[i] < rs[i - 1] && rs[i] < rs[i + 1]) dips++;
      if (dips >= 2) { out.push({ why: 'rings', o, d }); break; }
    }
  }
}

function search(M, mesh, faces, smooth) {
  const fits = [], straight = [], donors = [];
  for (const g of curvedGroups(M, smooth)) {
    const f = fitScrew(M, g);
    if (!f || f.res > 0.06) continue;
    const ax = canonAxis(f.o, f.d, f.h);
    let rLo = Infinity, rHi = 0, zLo = Infinity, zHi = -Infinity;
    for (const [r, z] of polarOf(M, g, ax, frame(ax.d))) { rLo = Math.min(rLo, r); rHi = Math.max(rHi, r); zLo = Math.min(zLo, z); zHi = Math.max(zHi, z); }
    if (!(rHi > 0) || rHi > M.size) continue;
    const s = { ax, tris: g, rLo, rHi, zLo, zHi };
    // advance per turn too small to be a thread: rings
    // far more advance than any thread: a narrow strip along a crest or root, which places the axis exactly and nothing more
    (Math.abs(ax.h) > 3 * rHi ? donors : Math.abs(ax.h) * 2 * Math.PI < Math.max(0.05, 0.02 * rHi) || Math.abs(ax.h) < 0.004 * rHi ? straight : fits).push(s);
  }
  const sameLine = (a, b) => Math.abs(V.dot(a.d, b.d)) > 0.999 && V.len(V.sub(a.o, b.o)) < 0.004 * M.size + 0.1;
  // one flank strip alone places its axis less well than the whole thread: the same within a share of the radius
  const sameAxis = (a, b) => Math.abs(V.dot(a.ax.d, b.ax.d)) > 0.998 && V.len(V.sub(a.ax.o, b.ax.o)) < 0.3 * Math.max(a.rHi, b.rHi) + 0.1;
  // flank strips of one thread: same axis, same screw, radii and heights that meet
  const clusters = [];
  for (const s of fits.sort((a, b) => b.tris.length - a.tris.length)) {
    const c = clusters.find((k) => sameAxis(k, s) && Math.sign(k.ax.h) === Math.sign(s.ax.h) && Math.abs(k.ax.h - s.ax.h) < 0.3 * Math.abs(k.ax.h)
      && s.rLo < k.rHi && k.rLo < s.rHi && s.zLo < k.zHi + 4 * Math.PI * Math.abs(k.ax.h) && k.zLo < s.zHi + 4 * Math.PI * Math.abs(k.ax.h));
    if (!c) clusters.push({ ...s, parts: [s] });
    else { c.parts.push(s); c.tris = c.tris.concat(s.tris); c.rLo = Math.min(c.rLo, s.rLo); c.rHi = Math.max(c.rHi, s.rHi); c.zLo = Math.min(c.zLo, s.zLo); c.zHi = Math.max(c.zHi, s.zHi); }
  }
  const out = [], threads = [];
  const overlap = (a, b) => a.rLo < b.rHi && b.rLo < a.rHi && a.zLo < b.zHi && b.zLo < a.zHi;
  const knurl = new Set();
  for (const a of clusters) for (const b of clusters) {
    if (a !== b && a.ax.h > 0 && b.ax.h < 0 && Math.min(a.tris.length, b.tris.length) > 0.4 * Math.max(a.tris.length, b.tris.length) && sameLine(a.ax, b.ax) && overlap(a, b)) { knurl.add(a); knurl.add(b); }
  }
  for (const c of clusters) if (knurl.has(c) && !out.some((x) => x.why === 'knurl' && sameLine(x, c.ax))) out.push({ why: 'knurl', o: c.ax.o, d: c.ax.d });
  const cyl = (faces || []).filter((f) => (f.type === 'cylinder' || f.type === 'cone') && f.axis);
  for (const c of clusters) {
    if (knurl.has(c) || c.tris.length < 40) continue;
    // the axis of all its strips together, snapped to an exact round face on the same line
    let ax = c.ax;
    const all = c.parts.length > 1 ? fitScrew(M, c.tris) : null;
    if (all && all.res < 0.06) { const a = canonAxis(all.o, all.d, all.h); if (sameLine(a, ax) && Math.sign(a.h) === Math.sign(ax.h)) ax = a; }
    const near = cyl.find((f) => { const a = canonAxis(f.axis.o, f.axis.d, 0); return sameLine(a, ax); });
    const donor = donors.find((k) => sameAxis({ ax, rHi: c.rHi }, k));
    if (near) ax = canonAxis(near.axis.o, near.axis.d, ax.h); else if (donor) ax = canonAxis(donor.ax.o, donor.ax.d, ax.h); else ax = center(M, ax, c.tris);
    const row = measure(M, mesh, ax, c.tris);
    if (row.left) { if (!out.some((x) => x.why === row.left && sameLine(x, ax))) out.push({ why: row.left, o: ax.o, d: ax.d }); } else threads.push(row);
  }
  // rings of grooves: straight surfaces of revolution (cones) on one axis, and round faces whose radius goes down and up again
  const taken = (ax) => threads.some((x) => sameLine(x.axis, ax)) || out.some((x) => sameLine(x, ax));
  for (const s of straight) if (!taken(s.ax)) out.push({ why: 'rings', o: s.ax.o, d: s.ax.d });
  const lines = [];
  for (const f of cyl) {
    if (f.type !== 'cylinder') continue;
    const ax = canonAxis(f.axis.o, f.axis.d, 0);
    let l = lines.find((x) => sameLine(x.ax, ax));
    if (!l) lines.push(l = { ax, list: [] });
    l.list.push({ r: f.r, z: V.dot(f.at || f.axis.o, ax.d) });
  }
  for (const l of lines) {
    const rs = l.list.sort((a, b) => a.z - b.z).map((x) => x.r);
    let dips = 0;
    for (let i = 1; i < rs.length - 1; i++) if (rs[i] < rs[i - 1] - 1e-3 && rs[i] < rs[i + 1] - 1e-3) dips++;
    if (dips >= 2 && !taken(l.ax)) out.push({ why: 'rings', o: l.ax.o, d: l.ax.d });
  }
  // what is left over on a thread's own line (end slivers) is not a thing left out
  for (let i = out.length - 1; i >= 0; i--) if (out[i].why === 'short' && threads.some((x) => sameLine(x.axis, out[i]))) out.splice(i, 1);
  threads.sort((a, b) => b.axis.o[1] - a.axis.o[1] || a.axis.o[0] - b.axis.o[0] || a.axis.o[2] - b.axis.o[2] || a.from - b.from);
  threads.forEach((r, i) => { r.n = i + 1; });
  return { threads, out };
}
