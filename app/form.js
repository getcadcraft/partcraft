/* SPDX-License-Identifier: Apache-2.0 */
/**
 * form.js — freeform "Form" bodies (DOM-free): a control cage refined by Catmull–Clark subdivision.
 * The cage is plain JSON and every edit is a pure function form → new form (so the undo history is
 * whole-form snapshots like the part's).
 *
 *   form = { format:'partcraft-form', version:1, verts:[[x,y,z]], faces:[[v…]] (3–64 verts, CCW seen
 *            from outside), creases:[[a, b, w]] (w in (0, 10]; 10 = SHARP = infinitely sharp; smaller
 *            = semi-sharp, DeRose: sharp rules for w levels, fractional part blended), corners:[v]
 *            (sharp vertices, stay put), sym: null | { axis:'x'|'y'|'z', at, side: 1|-1 }
 *            | { origin:[x,y,z], normal:[x,y,z], side, ref?: { kind:'ref', feature } } }
 *            (mirror symmetry about any plane; an axis plane without a reference is written the short way; the
 *            long way is version 2 of the cage; side: +1 keeps what the normal points to)
 *            | { kind:'circular', origin, axis, start, count (2–64), mirror?, ref?: { kind:'ref', feature } }
 *            (MW.1428, version 3: the cage repeats in `count` sectors round the axis, the first sector starting at
 *            the unit direction `start`; `mirror` also mirrors each sector about its middle). The whole cage is
 *            stored; every edit is made on all the images of what is picked, so the sectors stay alike.
 *
 *   weights: [[v, w]] (MW.1632, version 4; only the points whose weight is not 1, the key left out when there are
 *            none; w in [0.1, 10]): a point with a larger weight pulls the smooth sheet toward itself harder than
 *            its neighbours do. The rules below then run on (w x, w y, w z, w) and divide at the end, so the sheet
 *            is rational (each patch a rational Bézier). All weights alike give the same shape as none.
 *
 * Subdivision (`subdivide`): Catmull–Clark with the usual boundary/crease rules — boundary edges are
 * infinitely sharp, a vertex on 2 sharp edges takes the crease rule (a + 6v + b)/8, on 3+ (or marked,
 * or a boundary vertex with one face) the corner rule (stays); semi-sharp edges lose 1 per level.
 * `limitPoint` = the exact limit position masks (smooth: (n²v + 4Σe + Σf)/(n(n+5)), crease (a+4v+b)/6,
 * corner v); `tangentNormal` = Halstead's tangent masks.
 *
 * Conversion (`patches`): the cage is refined `level` times (≥ 1 when it has non-quads or semi-sharp
 * creases, so every face is a quad and every remaining crease infinitely sharp), then every quad
 * becomes one bicubic Bézier patch:
 *   - its 4×4 uniform B-spline grid (the face, the vertices across its four edges; across a sharp edge
 *     the phantom row 2·edge − inner, which reproduces the crease/boundary curve rule exactly) →
 *     Bézier points; corners = limit positions. Corners never need the diagonal grid points, so the
 *     same formula works for every quad.
 *   - a quad whose four corners are regular in their sector (interior valence 4; crease vertex with 2
 *     faces on this side; corner with 1) is EXACTLY the limit surface (Stam / B-spline equivalence);
 *     the test checks 1e-9 against the subdivision limit.
 *   - at an irregular corner (extraordinary vertex, dart, crease/corner vertex with an odd sector) the
 *     patch is an approximation: corner = the exact limit point, the two edge-adjacent Bézier points
 *     projected into the exact limit tangent plane (smooth/dart corners), the rest from the grid.
 *     Shared edge curves come from symmetric stencils, so neighbours meet exactly (watertight, C0);
 *     faces away from irregular corners join C2; tangent continuity across the edges that meet an
 *     irregular corner is approximate (measured by `patchReport`).
 */
import * as V from './vec.js';
import { t } from './i18n.js';
import { fw } from './form-weight-words.js';   // MW.1632
import { lerp3 as lerp, mid2 as mid } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)

export const FORMAT = 'partcraft-form';
export const VERSION = 4;   // 4: weights on cage points; 3: circular symmetry (sym.kind 'circular'); 2: symmetry about any plane (sym.origin / sym.normal); other cages are still written as 1
const isCirc = (sym) => !!sym && sym.kind === 'circular';
const versionOf = (form) => (form.weights?.length ? 4 : isCirc(form.sym) ? 3 : form.sym && form.sym.origin ? 2 : 1);
export const MIN_WEIGHT = 0.1;
export const MAX_WEIGHT = 10;
const okWeight = (w) => typeof w === 'number' && w >= MIN_WEIGHT && w <= MAX_WEIGHT;
const weightMap = (f) => new Map(f.weights || []);
/** The weight of cage point v (1 when it has none). */
export const weightOf = (form, v) => (form.weights || []).find((x) => x[0] === v)?.[1] ?? 1;
/** A new point v of f gets weight w (1 is not listed). */
function giveWeight(f, v, w) { if (w !== 1) (f.weights ||= []).push([v, w]); }
const meanWeight = (map, ids) => ids.reduce((s, v) => s + (map.get(v) ?? 1), 0) / ids.length;
/** The list in order with no 1s (the key left out when empty) and the version the cage now needs; returns f. */
function stamp(f) {
  if (f.weights) {
    const list = [...weightMap(f)].filter(([, w]) => w !== 1).sort((a, b) => a[0] - b[0]);
    if (list.length) f.weights = list; else delete f.weights;
  }
  f.version = versionOf(f);
  return f;
}
export const MAX_SECTORS = 64;
export const SHARP = 10;
export const MAX_VERTS = 20000;
export const MAX_FACES = 20000;
const AXES = { x: 0, y: 1, z: 2 };

export const ek = (a, b) => (a < b ? a + ',' + b : b + ',' + a);
const keyPair = (k) => k.split(',').map(Number);
const clone = (form) => ({ format: FORMAT, version: versionOf(form), verts: form.verts.map((p) => [...p]), faces: form.faces.map((f) => [...f]), creases: (form.creases || []).map((c) => [...c]), corners: [...(form.corners || [])], sym: form.sym ? { ...form.sym } : null, ...(form.weights?.length ? { weights: form.weights.map((c) => [...c]) } : {}) });
const avg = (pts) => { const s = [0, 0, 0]; for (const p of pts) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } const n = pts.length || 1; return [s[0] / n, s[1] / n, s[2] / n]; };
const comb = (terms) => { const s = [0, 0, 0]; for (const [w, p] of terms) { s[0] += w * p[0]; s[1] += w * p[1]; s[2] += w * p[2]; } return s; };
// the same for weighted points (w x, w y, w z, w), MW.1632
const avg4 = (pts) => { const s = [0, 0, 0, 0]; for (const p of pts) for (let k = 0; k < 4; k++) s[k] += p[k]; const n = pts.length || 1; return [s[0] / n, s[1] / n, s[2] / n, s[3] / n]; };
const comb4 = (terms) => { const s = [0, 0, 0, 0]; for (const [w, p] of terms) for (let k = 0; k < 4; k++) s[k] += w * p[k]; return s; };
const lerp4 = (a, b, u) => [0, 1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * u);
const deh = (h) => [h[0] / h[3], h[1] / h[3], h[2] / h[3]];
// fail(key, fills): the message comes from the language file (t is looked up here, at module scope: many functions
// below have a local `t` (the topology), which must never meet a t() call)
const fail = (key, fills) => { throw new Error(fw(key, fills)); };

export function emptyForm() { return { format: FORMAT, version: 1, verts: [], faces: [], creases: [], corners: [], sym: null }; }

// ---------------------------------------------------------------- internal mesh + topology

/**
 * The subdivision mesh of a form: P points, F faces, W crease weights (Infinity = sharp), C corners. With point
 * weights (H true) every point is (w x, w y, w z, w).
 */
export function meshOf(form) {
  const W = new Map();
  for (const [a, b, w] of form.creases || []) W.set(ek(a, b), w >= SHARP ? Infinity : w);
  const wm = form.weights?.length ? weightMap(form) : null;
  const P = wm ? form.verts.map((p, v) => { const w = wm.get(v) ?? 1; return [w * p[0], w * p[1], w * p[2], w]; }) : form.verts.map((p) => [...p]);
  return { P, F: form.faces.map((f) => [...f]), W, C: new Set(form.corners || []), ...(wm ? { H: true } : {}) };
}

/** Edges (key → { a, b, key, f:[faces], w }), faces per vertex, edge keys per vertex. Boundary edges are sharp. */
export function topo(m) {
  const E = new Map();
  const vf = m.P.map(() => []), ve = m.P.map(() => []);
  m.F.forEach((f, fi) => {
    for (let k = 0; k < f.length; k++) {
      const v = f[k], w = f[(k + 1) % f.length];
      vf[v].push(fi);
      const key = ek(v, w);
      let e = E.get(key);
      if (!e) { e = { a: Math.min(v, w), b: Math.max(v, w), key, f: [] }; E.set(key, e); ve[v].push(key); ve[w].push(key); }
      e.f.push(fi);
    }
  });
  for (const e of E.values()) e.w = e.f.length < 2 ? Infinity : (m.W.get(e.key) || 0);
  return { E, vf, ve };
}

const other = (e, v) => (e.a === v ? e.b : e.a);
function sharpAt(t, v, finite = true) { return t.ve[v].map((k) => t.E.get(k)).filter((e) => (finite ? e.w > 0 : e.w === Infinity)); }
function isCorner(m, t, v, s) { return m.C.has(v) || s.length > 2 || (s.length === 2 && t.vf[v].length === 1); }

/** One Catmull–Clark step. `track` (optional): per face { root, uv:[[u,v]…] }, refined alongside (quads). */
export function subdivide(m, track = null) {
  const t = topo(m);
  const nV = m.P.length;
  const mean = m.H ? avg4 : avg, sum = m.H ? comb4 : comb, along = m.H ? lerp4 : lerp;
  const fp = m.F.map((f) => mean(f.map((v) => m.P[v])));
  const eIdx = new Map();
  const P = m.P.map(() => null);
  const edges = [...t.E.values()];
  edges.forEach((e, i) => {
    eIdx.set(e.key, nV + i);
    const mid = along(m.P[e.a], m.P[e.b], 0.5);
    let p;
    if (e.w >= 1) p = mid;
    else {
      const sm = mean([m.P[e.a], m.P[e.b], fp[e.f[0]], fp[e.f[1]]]);
      p = e.w > 0 ? along(sm, mid, e.w) : sm;
    }
    P.push(p);
  });
  for (const p of fp) P.push(p);
  for (let v = 0; v < nV; v++) {
    const pv = m.P[v];
    const n = t.ve[v].length;
    if (!n) { P[v] = [...pv]; continue; }
    const Q = mean(t.vf[v].map((fi) => fp[fi]));
    const R = mean(t.ve[v].map((k) => { const e = t.E.get(k); return along(m.P[e.a], m.P[e.b], 0.5); }));
    const smooth = sum([[1 / n, Q], [2 / n, R], [(n - 3) / n, pv]]);
    const s = sharpAt(t, v);
    const corner = isCorner(m, t, v, s);
    if (s.length < 2 && !corner) { P[v] = smooth; continue; }
    const sharpP = corner ? [...pv] : sum([[1 / 8, m.P[other(s[0], v)]], [6 / 8, pv], [1 / 8, m.P[other(s[1], v)]]]);
    const sh = m.C.has(v) ? Infinity : s.reduce((a, e) => a + e.w, 0) / s.length;
    P[v] = sh >= 1 ? sharpP : along(smooth, sharpP, sh);
  }
  const F = [], nt = track ? [] : null;
  m.F.forEach((f, fi) => {
    const fv = nV + edges.length + fi;
    const L = f.length;
    for (let k = 0; k < L; k++) {
      const c = f[k];
      F.push([c, eIdx.get(ek(c, f[(k + 1) % L])), fv, eIdx.get(ek(f[(k + L - 1) % L], c))]);
      if (track) {
        const U = track[fi].uv;
        nt.push({ root: track[fi].root, uv: [U[k], mid(U[k], U[(k + 1) % L]), [U.reduce((s, q) => s + q[0], 0) / L, U.reduce((s, q) => s + q[1], 0) / L], mid(U[(k + L - 1) % L], U[k])] });
      }
    }
  });
  const W = new Map();
  for (const e of edges) {
    if (e.f.length < 2) continue;
    const w = m.W.get(e.key);
    if (!(w > 0)) continue;
    const w2 = w === Infinity ? Infinity : w - 1;
    if (w2 > 0) { const mi = eIdx.get(e.key); W.set(ek(e.a, mi), w2); W.set(ek(mi, e.b), w2); }
  }
  return { P, F, W, C: new Set(m.C), track: nt, ...(m.H ? { H: true } : {}) };
}

/** Exact limit position of vertex v of an all-quad mesh (remaining creases treated as sharp). */
export function limitPoint(m, t, v) { return m.H ? deh(limitMask(m, t, v)) : limitMask(m, t, v); }
/** The limit mask applied to the mesh's own points (weighted ones stay (w x, w y, w z, w)). */
function limitMask(m, t, v) {
  const sum = m.H ? comb4 : comb;
  const s = sharpAt(t, v);
  const pv = m.P[v];
  if (isCorner(m, t, v, s)) return [...pv];
  if (s.length === 2) return sum([[1 / 6, m.P[other(s[0], v)]], [4 / 6, pv], [1 / 6, m.P[other(s[1], v)]]]);
  const n = t.ve[v].length;
  const terms = [[n * n, pv]];
  for (const k of t.ve[v]) terms.push([4, m.P[other(t.E.get(k), v)]]);
  for (const fi of t.vf[v]) { const f = m.F[fi]; const p = f.indexOf(v); terms.push([1, m.P[f[(p + 2) % 4]]]); }
  return sum(terms.map(([w, p]) => [w / (n * (n + 5)), p]));
}

/** Ordered one-ring of an interior vertex of a quad mesh: [{ e, f }] (edge neighbour, face diagonal), or null. */
function ring(m, t, v) {
  const out = [];
  let fi = t.vf[v][0];
  for (let guard = 0; guard < 64; guard++) {
    const f = m.F[fi];
    const p = f.indexOf(v);
    out.push({ e: f[(p + 1) % 4], f: f[(p + 2) % 4] });
    const prev = f[(p + 3) % 4];
    const e = t.E.get(ek(v, prev));
    if (e.f.length < 2) return null;
    fi = e.f[0] === fi ? e.f[1] : e.f[0];
    if (fi === t.vf[v][0]) return out.length === t.ve[v].length ? out : null;
  }
  return null;
}

/** Unit normal of the limit surface at an interior vertex (Halstead's tangent masks), or null. */
export function tangentNormal(m, t, v) {
  const r = ring(m, t, v);
  if (!r) return null;
  const n = r.length;
  const c = Math.cos(2 * Math.PI / n);
  const A = 1 + c + Math.cos(Math.PI / n) * Math.sqrt(2 * (9 + c));
  let t1 = [0, 0, 0], t2 = [0, 0, 0];
  // weighted: the quotient rule, dS ∝ d(wS) − S dw, taken point by point (the masks are linear)
  const S = m.H ? deh(limitMask(m, t, v)) : null;
  const P = S ? (i) => { const h = m.P[i]; return [h[0] - S[0] * h[3], h[1] - S[1] * h[3], h[2] - S[2] * h[3]]; } : (i) => m.P[i];
  r.forEach(({ e, f }, j) => {
    const a = 2 * Math.PI * j / n, b = 2 * Math.PI * (j + 1) / n;
    t1 = V.add(t1, V.add(V.mul(P(e), A * Math.cos(a)), V.mul(P(f), Math.cos(a) + Math.cos(b))));
    t2 = V.add(t2, V.add(V.mul(P(e), A * Math.sin(a)), V.mul(P(f), Math.sin(a) + Math.sin(b))));
  });
  const nn = V.cross(t1, t2);
  const l = V.len(nn);
  return l > 1e-300 ? V.mul(nn, 1 / l) : null;
}

/** Faces in the sector of face fi around v (bounded by sharp edges). */
function sectorSize(m, t, fi, v) {
  const seen = new Set([fi]);
  for (const dir of [1, -1]) {
    let cur = fi;
    for (let guard = 0; guard < 64; guard++) {
      const f = m.F[cur];
      const p = f.indexOf(v);
      const nb = dir > 0 ? f[(p + 1) % f.length] : f[(p + f.length - 1) % f.length];
      const e = t.E.get(ek(v, nb));
      if (e.w > 0 || e.f.length < 2) break;
      const nx = e.f[0] === cur ? e.f[1] : e.f[0];
      if (seen.has(nx)) return seen.size;   // closed ring, no cut
      seen.add(nx); cur = nx;
    }
  }
  return seen.size;
}

/** Is v a regular corner of face fi (the patch there is exactly the limit surface)? */
export function regularCorner(m, t, fi, v) {
  const s = sharpAt(t, v);
  if (isCorner(m, t, v, s)) return sectorSize(m, t, fi, v) === 1;
  if (s.length === 2) return sectorSize(m, t, fi, v) === 2;
  if (s.length === 1) return false;          // dart
  return t.ve[v].length === 4 && t.vf[v].length === 4;
}

// ---------------------------------------------------------------- Bézier patches

const MB = [[1 / 6, 4 / 6, 1 / 6, 0], [0, 4 / 6, 2 / 6, 0], [0, 2 / 6, 4 / 6, 0], [0, 1 / 6, 4 / 6, 1 / 6]];
export const bern = (u) => [(1 - u) ** 3, 3 * u * (1 - u) ** 2, 3 * u * u * (1 - u), u ** 3];
export const bernD = (u) => [-3 * (1 - u) ** 2, 3 * (1 - u) ** 2 - 6 * u * (1 - u), 6 * u * (1 - u) - 3 * u * u, 3 * u * u];

/** Point of a bicubic Bézier patch (b[i][j], i along u); control points (w x, w y, w z, w) make it rational. */
export function evalPatch(b, u, v) {
  const bu = bern(u), bv = bern(v);
  if (b[0][0].length === 4) {
    const h = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) h[k] += bu[i] * bv[j] * b[i][j][k];
    return deh(h);
  }
  const s = [0, 0, 0];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const w = bu[i] * bv[j], p = b[i][j]; s[0] += w * p[0]; s[1] += w * p[1]; s[2] += w * p[2]; }
  return s;
}
/** Unit normal (∂u × ∂v) of a patch. */
export function patchNormal(b, u, v) {
  const bu = bern(u), bv = bern(v), du = bernD(u), dv = bernD(v);
  const su = [0, 0, 0], sv = [0, 0, 0];
  const S = b[0][0].length === 4 ? evalPatch(b, u, v) : null;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const p = b[i][j];
    for (let k = 0; k < 3; k++) { const q = S ? p[k] - S[k] * p[3] : p[k]; su[k] += du[i] * bv[j] * q; sv[k] += bu[i] * dv[j] * q; }
  }
  return V.norm(V.cross(su, sv));
}

/** The four grid points across the edge (c_k, c_k+1) of quad fi: [adjacent to c_k, adjacent to c_k+1], reflected across a sharp edge. */
function across(m, t, fi, k) {
  const f = m.F[fi];
  const a = f[k], b = f[(k + 1) % 4];
  const e = t.E.get(ek(a, b));
  if (e.w > 0 || e.f.length < 2) {
    // phantom row: 2·edge − inner (inner = the face's own vertices on the far side)
    const ia = f[(k + 3) % 4], ib = f[(k + 2) % 4];
    if (m.H) { const out = (p, q) => p.map((x, i) => 2 * x - q[i]); return [out(m.P[a], m.P[ia]), out(m.P[b], m.P[ib])]; }
    return [V.sub(V.mul(m.P[a], 2), m.P[ia]), V.sub(V.mul(m.P[b], 2), m.P[ib])];
  }
  const g = m.F[e.f[0] === fi ? e.f[1] : e.f[0]];
  if (g.length !== 4) fail('form.err.quads');
  const pa = g.indexOf(a), pb = g.indexOf(b);
  const na = g[(pa + 1) % 4] === b ? g[(pa + 3) % 4] : g[(pa + 1) % 4];
  const nb = g[(pb + 1) % 4] === a ? g[(pb + 3) % 4] : g[(pb + 1) % 4];
  return [m.P[na], m.P[nb]];
}

/**
 * Bézier net (4×4, [i][j]) of quad fi, and whether it is exact (all corners regular). On a weighted mesh the
 * net points are (w x, w y, w z, w).
 */
export function quadPatch(m, t, fi, limits = null) {
  const f = m.F[fi];
  if (f.length !== 4) fail('form.err.quad_patch');
  const G = [0, 1, 2, 3].map(() => [null, null, null, null]);
  G[1][1] = m.P[f[0]]; G[2][1] = m.P[f[1]]; G[2][2] = m.P[f[2]]; G[1][2] = m.P[f[3]];
  [G[1][0], G[2][0]] = across(m, t, fi, 0);
  [G[3][1], G[3][2]] = across(m, t, fi, 1);
  [G[2][3], G[1][3]] = across(m, t, fi, 2);
  [G[0][2], G[0][1]] = across(m, t, fi, 3);
  const b = [0, 1, 2, 3].map(() => [null, null, null, null]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    if ((i === 0 || i === 3) && (j === 0 || j === 3)) continue;
    const s = m.H ? [0, 0, 0, 0] : [0, 0, 0];
    for (let a = 0; a < 4; a++) {
      if (!MB[i][a]) continue;
      for (let c = 0; c < 4; c++) {
        const w = MB[i][a] * MB[j][c];
        if (!w) continue;
        const p = G[a][c];
        s[0] += w * p[0]; s[1] += w * p[1]; s[2] += w * p[2];
        if (m.H) s[3] += w * p[3];
      }
    }
    b[i][j] = s;
  }
  // `limits`: the limit masks' results (homogeneous on a weighted mesh)
  const lim = (v) => (limits ? limits[v] : limitMask(m, t, v));
  const CORN = [[0, 0, 1, 0, 0, 1], [3, 0, 2, 0, 3, 1], [3, 3, 3, 2, 2, 3], [0, 3, 0, 2, 1, 3]];   // corner, its two edge neighbours
  let exact = true;
  f.forEach((v, k) => {
    const [ci, cj, ai, aj, bi, bj] = CORN[k];
    b[ci][cj] = lim(v);
    if (regularCorner(m, t, fi, v)) return;
    exact = false;
    const s = sharpAt(t, v);
    if (s.length >= 2 || isCorner(m, t, v, s)) return;   // crease/corner: the curves along sharp edges are already exact
    const n = tangentNormal(m, t, v);
    if (!n) return;
    const flat = (p, c) => V.sub(p, V.mul(n, V.dot(V.sub(p, c), n)));
    for (const [i, j] of [[ai, aj], [bi, bj]]) {
      if (!m.H) { b[i][j] = flat(b[i][j], b[ci][cj]); continue; }
      const w = b[i][j][3];
      b[i][j] = [...flat(deh(b[i][j]), deh(b[ci][cj])).map((x) => x * w), w];
    }
  });
  return { b, exact };
}

/** The refinement level a conversion needs: all quads and no semi-sharp creases left; `level` may ask for more (≤ 3). */
export function conversionLevel(form, level = null) {
  const wmax = Math.max(0, ...(form.creases || []).map((c) => (c[2] >= SHARP ? 0 : c[2])));
  const nonQuad = form.faces.some((f) => f.length !== 4);
  let need = Math.max(nonQuad ? 1 : 0, Math.ceil(wmax - 1e-12));
  if (level === null) {
    const m = meshOf(form), t = topo(m);
    if (!need && m.F.some((f, fi) => f.some((v) => !regularCorner(m, t, fi, v)))) need = 1;   // isolate extraordinary points
    return Math.min(4, need);
  }
  return Math.min(4, Math.max(need, Math.round(level)));
}

/** Refine k times; `track` refines each root face's parameter square alongside (roots = cage faces). */
export function refine(form, k, { track = false } = {}) {
  let m = meshOf(form);
  if (track) m.track = m.F.map((f, i) => ({ root: i, uv: f.length === 4 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : f.map(() => [NaN, NaN]) }));
  for (let i = 0; i < k; i++) m = subdivide(m, m.track || null);
  return m;
}

/**
 * Every patch of the form's limit surface: { level, patches: [{ b, exact, root (cage face) }], exact,
 * approx, irregular (corners), mesh (the refined mesh, for tests) }.
 */
export function patches(form, { level = null } = {}) {
  if (!form.faces.length) fail('form.err.no_faces');
  const k = conversionLevel(form, level);
  const m = refine(form, k, { track: true });
  const t = topo(m);
  const limits = m.P.map((_, v) => (t.ve[v].length ? limitMask(m, t, v) : null));
  const out = [];
  let exact = 0;
  const irregular = new Set();
  m.F.forEach((f, fi) => {
    const p = quadPatch(m, t, fi, limits);
    if (p.exact) exact++;
    else for (const v of f) if (!regularCorner(m, t, fi, v)) irregular.add(v);
    out.push({ b: p.b, exact: p.exact, root: m.track[fi].root, uv: m.track[fi].uv });
  });
  return { level: k, patches: out, exact, approx: out.length - exact, irregular: irregular.size, mesh: m, topo: t };
}

/**
 * How well the patches meet: largest gap and normal angle (degrees) across shared edges — overall and
 * between exact patches only — sampled at `n` points per edge.
 */
export function patchReport(pr, n = 5) {
  const { mesh: m, topo: t, patches: ps } = pr;
  const SIDE = [(s) => [s, 0], (s) => [1, s], (s) => [1 - s, 1], (s) => [0, 1 - s]];
  let gap = 0, deg = 0, degExact = 0;
  for (const e of t.E.values()) {
    if (e.f.length !== 2) continue;
    const [f0, f1] = e.f;
    const k0 = m.F[f0].findIndex((v, i) => ek(v, m.F[f0][(i + 1) % 4]) === e.key);
    const k1 = m.F[f1].findIndex((v, i) => ek(v, m.F[f1][(i + 1) % 4]) === e.key);
    const sharp = e.w > 0;
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const [u0, v0] = SIDE[k0](s), [u1, v1] = SIDE[k1](1 - s);
      const p0 = evalPatch(ps[f0].b, u0, v0), p1 = evalPatch(ps[f1].b, u1, v1);
      gap = Math.max(gap, V.len(V.sub(p0, p1)));
      if (sharp) continue;
      const n0 = patchNormal(ps[f0].b, u0, v0), n1 = patchNormal(ps[f1].b, u1, v1);
      const a = Math.acos(Math.min(1, Math.max(-1, V.dot(n0, n1)))) * 180 / Math.PI;
      if (!Number.isFinite(a)) continue;
      deg = Math.max(deg, a);
      if (ps[f0].exact && ps[f1].exact) degExact = Math.max(degExact, a);
    }
  }
  return { gap, deg, degExact };
}

/**
 * Limit-surface samples on each face of the mesh refined `k` times, `extra` levels deeper:
 * [{ face, uv, p }] (exact limit positions at dyadic parameters) — the independent reference.
 */
export function limitSamples(form, k, extra = 3) {
  const m0 = refine(form, k);
  let m = { ...m0, track: m0.F.map((f, i) => ({ root: i, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] })) };
  for (let i = 0; i < extra; i++) m = subdivide(m, m.track);
  const t = topo(m);
  const out = [];
  const seen = new Set();
  m.F.forEach((f, fi) => f.forEach((v, c) => {
    const { root, uv } = m.track[fi];
    const key = root + ':' + v;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ face: root, uv: uv[c], p: limitPoint(m, t, v) });
  }));
  return out;
}

/** The smooth surface for display: limit positions of the cage refined `level` (≥ 1) times, as triangles. */
export function limitMesh(form, level = 2) {
  if (!form.faces.length) return { positions: new Float32Array(0), indices: new Uint32Array(0), triFace: [] };
  const m = refine(form, Math.max(1, level), { track: true });
  const t = topo(m);
  const positions = new Float32Array(m.P.length * 3);
  m.P.forEach((_, v) => { if (!t.ve[v].length) return; const p = limitPoint(m, t, v); positions.set(p, v * 3); });
  const idx = [], triFace = [];
  m.F.forEach((f, fi) => { idx.push(f[0], f[1], f[2], f[0], f[2], f[3]); triFace.push(m.track[fi].root, m.track[fi].root); });
  return { positions, indices: Uint32Array.from(idx), triFace };
}

/** The cage's edges for drawing: [{ a, b, w (0 = smooth, crease weight, SHARP), boundary }]. */
export function cageEdges(form) {
  const t = topo(meshOf(form));
  return [...t.E.values()].map((e) => ({ a: e.a, b: e.b, key: e.key, w: e.f.length < 2 ? 0 : (e.w === Infinity ? SHARP : e.w), boundary: e.f.length < 2 }));
}

/** Counts: verts, faces, edges, boundary edges, non-quads, extraordinary vertices, closed. */
export function formStats(form) {
  const m = meshOf(form), t = topo(m);
  let boundary = 0;
  for (const e of t.E.values()) if (e.f.length < 2) boundary++;
  let ev = 0;
  t.ve.forEach((ks, v) => { if (!ks.length) return; const s = sharpAt(t, v); if (!s.length && ks.length !== 4) ev++; });
  return { verts: form.verts.length, faces: form.faces.length, edges: t.E.size, boundary, nonQuads: form.faces.filter((f) => f.length !== 4).length, extraordinary: ev, closed: boundary === 0 && form.faces.length > 0 };
}

// ---------------------------------------------------------------- primitives (Y up, outward CCW faces)

function fromQuads(verts, faces) { return { ...emptyForm(), verts, faces }; }

/** A box of nx × ny × nz faces per side, size sx × sy × sz, centred on the origin. */
export function box(nx = 1, ny = 1, nz = 1, sx = 100, sy = 100, sz = 100) {
  const n = [nx, ny, nz].map((x) => Math.max(1, Math.min(32, Math.round(x))));
  const verts = [], index = new Map(), faces = [];
  const vid = (l) => { const k = l.join(','); if (!index.has(k)) { index.set(k, verts.length); verts.push([(l[0] / n[0] - 0.5) * sx, (l[1] / n[1] - 0.5) * sy, (l[2] / n[2] - 0.5) * sz]); } return index.get(k); };
  // [fixed axis, side, s axis, t axis] with ∂s × ∂t outward
  const SIDES = [[0, 1, 1, 2], [0, 0, 2, 1], [1, 1, 2, 0], [1, 0, 0, 2], [2, 1, 0, 1], [2, 0, 1, 0]];
  for (const [ax, side, sa, ta] of SIDES) {
    for (let i = 0; i < n[sa]; i++) for (let j = 0; j < n[ta]; j++) {
      const at = (s, t) => { const l = [0, 0, 0]; l[ax] = side ? n[ax] : 0; l[sa] = s; l[ta] = t; return vid(l); };
      faces.push([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
    }
  }
  return fromQuads(verts, faces);
}

/** An open plane of n × m faces, w (X) × d (Z), facing +Y. */
export function plane(n = 2, m = 2, w = 100, d = 100) {
  n = Math.max(1, Math.min(64, Math.round(n))); m = Math.max(1, Math.min(64, Math.round(m)));
  const verts = [], faces = [];
  // s along Z, t along X: Z × X = +Y
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) verts.push([(j / m - 0.5) * w, 0, (i / n - 0.5) * d]);
  const id = (i, j) => i * (m + 1) + j;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) faces.push([id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]);
  return fromQuads(verts, faces);
}

/** A cylinder about Y: n around, m up, radius r, height h, centred; caps as one n-sided face each (or open). */
export function cylinder(n = 8, m = 1, r = 50, h = 100, caps = true) {
  n = Math.max(3, Math.min(64, Math.round(n))); m = Math.max(1, Math.min(64, Math.round(m)));
  const verts = [], faces = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n; verts.push([r * Math.cos(a), (j / m - 0.5) * h, r * Math.sin(a)]); }
  const id = (i, j) => j * n + (i % n);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) faces.push([id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i + 1, j)]);
  if (caps) {
    faces.push([...Array(n).keys()].map((i) => id(i, 0)));
    faces.push([...Array(n).keys()].map((i) => id(n - 1 - i, m)));
  }
  return fromQuads(verts, faces);
}

/** A torus about Y: n around the axis, m around the tube; R major, r minor. Every vertex is regular. */
export function torus(n = 8, m = 6, R = 50, r = 20) {
  n = Math.max(3, Math.min(64, Math.round(n))); m = Math.max(3, Math.min(64, Math.round(m)));
  const verts = [], faces = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const a = 2 * Math.PI * i / n, b = 2 * Math.PI * j / m;
    verts.push([(R + r * Math.cos(b)) * Math.cos(a), r * Math.sin(b), (R + r * Math.cos(b)) * Math.sin(a)]);
  }
  const id = (i, j) => (i % n) * m + (j % m);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) faces.push([id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i + 1, j)]);
  return fromQuads(verts, faces);
}

/** A quadball: a box of n per side pushed onto a sphere, its cage fitted so the limit points lie on radius r. */
export function sphere(n = 2, r = 50, fit = true) {
  const f = box(n, n, n, 2, 2, 2);
  f.verts = f.verts.map((p) => V.mul(V.norm(p), r));
  return fit ? fitTo(f, (p) => V.mul(V.norm(p), r)) : f;
}

/** Torus with its cage fitted so the limit points lie on the true torus. */
export function torusFitted(n = 8, m = 6, R = 50, r = 20) {
  const proj = (p) => { const q = [p[0], 0, p[2]]; const c = V.mul(V.norm(q), R); return V.add(c, V.mul(V.norm(V.sub(p, c)), r)); };
  return fitTo(torus(n, m, R, r), proj);
}

/**
 * Move cage vertices so their limit points land on a target surface (`proj` = closest point on it):
 * p ← p + (proj(L) − L), a few rounds. The limit points then lie on it; between them the surface is
 * the subdivision surface, not the analytic one.
 */
export function fitTo(form, proj, rounds = 400) {
  let f = clone(form);
  for (let r = 0; r < rounds; r++) {
    const m = subdivide(meshOf(f));
    const t = topo(m);
    let worst = 0;
    f.verts = f.verts.map((p, v) => { const L = limitPoint(m, t, v); const d = V.sub(proj(L), L); worst = Math.max(worst, V.len(d)); return V.add(p, d); });
    if (worst < 1e-12 * sizeOf(f)) break;
  }
  return f;
}

/**
 * As fitTo, for the listed cage vertices only (null = all): their limit points are moved onto proj(point) while every other
 * vertex stays where it is. proj returns { p, n } (the closest point of the target and its outward normal) or a bare point.
 * `gap` moves the target off along n; a vertex whose limit point is farther than `maxDist` from its target on the first round is
 * left alone for good. A symmetric cage pulls the kept half (a picked vertex of the other half stands for its partner), the
 * mirrored half follows every round and seam vertices stay on the plane. Only `verts` change.
 * → { form (the one given when nothing moved), moved (vertices that changed), worst (largest distance left), skipped }
 */
export function pullTo(form, proj, { verts = null, gap = 0, maxDist = Infinity, rounds = 60, tol = null, at = null, stall = 0 } = {}) {
  // tol: stop under this distance; at(verts) → (v) → limit point, instead of subdividing each round; stall: give up when
  // that many rounds take less than a tenth off the worst distance. proj is also told the vertex (interpolate).
  const f = clone(form);
  const size = sizeOf(f);
  const circ = isCirc(f.sym) ? circular(form) : null;
  const sym = f.sym, pl = sym && !circ ? symPlane(sym) : null, pt = sym && !circ ? partners(form) : null;
  let ids = (verts || f.verts.map((p, v) => v)).filter((v) => f.verts[v]);
  if (pt) ids = ids.map((v) => (pt[v] >= 0 && pt[v] !== v && planeDist(pl, form.verts[v]) * sym.side < 0 ? pt[v] : v));
  if (circ) { const src = circ.sources(ids); ids = ids.map((v) => src[v]); }
  let active = [...new Set(ids)];
  const side = new Map();
  const last = new Map();   // vertex → the triangle proj answered with (form-pull.js takes it as a starting bound)
  const target = (L, v) => {
    const r = proj(L, last.get(v), v), p = r.p || r;
    if (r.tri !== undefined) last.set(v, r.tri);
    if (!gap) return p;
    let n = r.n;
    if (!n) {   // a bare point has no outward side: the side the vertex was on at first is kept for every round
      const d = V.sub(L, p), was = side.get(v);
      n = V.len(d) > 1e-9 * size ? V.norm(d) : was || [0, 0, 0];
      if (was && V.dot(n, was) < 0) n = V.mul(n, -1);
      if (!was && V.len(n)) side.set(v, n);
    }
    return V.add(p, V.mul(n, gap));
  };
  const seam = (v) => !!pt && pt[v] === v;
  let worst = 0, skipped = 0, before = Infinity, over = 1.5;   // over-relaxation: the slowest (finest) wave of the cage settles twice as fast
  let r = 0, mark = Infinity;
  for (; ; r++) {
    let limit;
    if (at) limit = at(f.verts);
    else { const m = subdivide(meshOf(f)); const t = topo(m); limit = (v) => limitPoint(m, t, v); }
    let goal = active.map((v) => { const L = limit(v); const T = target(L, v); return { v, L, T, d: V.len(V.sub(T, L)) }; });
    if (r === 0) {
      const far = goal.filter((g) => g.d > maxDist);
      if (far.length) { skipped = far.length; goal = goal.filter((g) => g.d <= maxDist); active = goal.map((g) => g.v); }
    }
    worst = goal.reduce((a, g) => Math.max(a, g.d), 0);
    if (r >= rounds || worst <= (r ? tol ?? 1e-7 * size : 1e-6 * size)) break;   // 1e-6 before the first step: it already lies on the target
    if (stall && r % stall === 0) { if (worst > 0.9 * mark) break; mark = worst; }
    if (worst > before) over = 1;
    before = worst;
    let step = 0;
    for (const { v, L, T } of goal) {
      let p = V.add(f.verts[v], V.mul(V.sub(T, L), over));
      if (seam(v)) p = ontoPlane(pl, p);
      if (circ) p = circ.settle(v, p);
      step = Math.max(step, V.len(V.sub(p, f.verts[v])));
      f.verts[v] = p;
      if (pt && pt[v] >= 0 && pt[v] !== v) f.verts[pt[v]] = mirrorP(sym, p);
      if (circ) circ.moves.forEach((g, i) => { const w = circ.perm[i][v]; if (w >= 0 && w !== v) f.verts[w] = g.point(p); });
    }
    if (step <= 1e-12 * size) break;   // as near as it can come (a seam vertex cannot leave the mirror plane)
  }
  let moved = 0;
  f.verts = f.verts.map((p, v) => { if (V.len(V.sub(p, form.verts[v])) <= 1e-9 * size) return [...form.verts[v]]; moved++; return p; });
  return { form: moved ? f : form, moved, worst, skipped, rounds: r };
}

// ---------------------------------------------------------------- interpolate (MW.1791)

/**
 * The limit point of every cage vertex as a weighted sum of cage points: rows[v] = [[u, coefficient]…] (null for a point
 * on no face). A limit point depends only on the points of the faces round it, so points that never share a row are probed
 * together. Half-sharp creases are exact once refined past their weight (ceil of it); after each level only the faces
 * round the cage points are kept, so a level costs the same however deep.
 */
export function limitRows(form) {
  const n = form.verts.length;
  const around = form.verts.map(() => new Set());
  for (const f of form.faces) for (const v of f) for (const u of f) around[v].add(u);
  const colour = new Int32Array(n).fill(-1);
  let colours = 0;
  for (let u = 0; u < n; u++) {
    const used = new Set();
    for (const v of around[u]) for (const w of around[v]) if (colour[w] >= 0) used.add(colour[w]);
    let c = 0;
    while (used.has(c)) c++;
    colour[u] = c; colours = Math.max(colours, c + 1);
  }
  let levels = 1;
  for (const [, , w] of form.creases || []) if (w < SHARP) levels = Math.max(levels, Math.ceil(w));
  const base = meshOf({ ...form, weights: null });
  const rows = around.map((a) => (a.size ? [...a].map((u) => [u, 0]) : null));
  for (let c0 = 0; c0 < colours; c0 += 3) {
    let m = { P: form.verts.map((p, u) => [0, 1, 2].map((j) => (colour[u] === c0 + j ? 1 : 0))), F: base.F, W: base.W, C: base.C };
    for (let k = 1; k <= levels; k++) { m = subdivide(m); if (k < levels) m = roundOf(m, n); }
    const t = topo(m);
    rows.forEach((row, v) => {
      if (!row) return;
      const L = limitPoint(m, t, v);
      for (const e of row) { const j = colour[e[0]] - c0; if (j >= 0 && j < 3) e[1] = L[j]; }
    });
  }
  const wm = form.weights?.length ? weightMap(form) : null;
  return rows.map((row) => {
    if (!row) return null;
    const r = row.filter((e) => e[1] !== 0);
    if (wm) {   // rational: each point counts by its weight
      for (const e of r) e[1] *= wm.get(e[0]) ?? 1;
      const d = r.reduce((a, e) => a + e[1], 0);
      for (const e of r) e[1] /= d;
    }
    return r;
  });
}
/** The faces of a subdivided mesh that touch the first n (cage) vertices, which keep their numbers. */
function roundOf(m, n) {
  const F = m.F.filter((f) => f.some((v) => v < n));
  const map = new Map();
  for (let v = 0; v < n; v++) map.set(v, v);
  for (const f of F) for (const v of f) if (!map.has(v)) map.set(v, map.size);
  const P = new Array(map.size);
  for (const [v, i] of map) P[i] = m.P[v];
  const W = new Map();
  for (const [key, w] of m.W) { const [a, b] = keyPair(key); if (map.has(a) && map.has(b)) W.set(ek(map.get(a), map.get(b)), w); }
  return { P, F: F.map((f) => f.map((v) => map.get(v))), W, C: m.C };
}
const rowPoint = (row, verts) => { const s = [0, 0, 0]; for (const [u, c] of row) { const p = verts[u]; s[0] += c * p[0]; s[1] += c * p[1]; s[2] += c * p[2]; } return s; };

/**
 * Move cage points (the listed ones; null = all) so that the smooth surface passes through where those points are now.
 * The other points stay. It first iterates as pullTo does; a cage that has no such answer, or settles too slowly, gets
 * one least-error answer by conjugate gradients on the normal equations (the smallest change that comes nearest).
 * Sharp vertices already lie on the surface and do not move. → { form (the one given when nothing moved), moved,
 * error (largest distance left), exact (error within tol), rounds }.
 */
export function interpolate(form, { verts = null, tol = null, rounds = 300 } = {}) {
  const size = sizeOf(form);
  const eps = tol ?? 1e-4 * size;
  const rows = limitRows(form);
  const fixed = (v) => !rows[v] || (rows[v].length === 1 && rows[v][0][0] === v);   // a corner, or a point on no face
  const ids = (verts || form.verts.map((p, v) => v)).filter((v) => form.verts[v] && !fixed(v));
  if (!ids.length) return { form, moved: 0, error: 0, exact: true, rounds: 0 };
  const goal = form.verts;
  const at = (now) => (v) => rowPoint(rows[v], now);
  const r = pullTo(form, (L, hint, v) => goal[v], { verts: ids, rounds, tol: eps, at, stall: 25 });
  if (r.worst <= eps) return { form: r.form, moved: r.moved, error: r.worst, exact: true, rounds: r.rounds };
  const best = leastError(form, rows, ids);
  if (!best || (!(best.error < r.worst) && !best.moved)) return { form, moved: 0, error: r.worst, exact: false, rounds: r.rounds };
  return { ...best, exact: best.error <= eps, rounds: r.rounds };
}

/** The smallest change of the listed points (their mirror and circular images with them) that brings their limit points nearest home. */
function leastError(form, rows, ids) {
  const size = sizeOf(form);
  const circ = isCirc(form.sym) ? circular(form) : null;
  const sym = form.sym, pl = sym && !circ ? symPlane(sym) : null, pt = sym && !circ ? partners(form) : null;
  if (pt) ids = ids.map((v) => (pt[v] >= 0 && pt[v] !== v && planeDist(pl, form.verts[v]) * sym.side < 0 ? pt[v] : v));
  if (circ) { const src = circ.sources(ids); ids = ids.map((v) => src[v]); }
  ids = [...new Set(ids)];
  // a linear map is held as the images of the three axes
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const linear = (fn) => { const o = fn([0, 0, 0]); return axes.map((e) => V.sub(fn(e), o)); };
  const by = (M, x) => [0, 1, 2].map((i) => M[0][i] * x[0] + M[1][i] * x[1] + M[2][i] * x[2]);
  const tby = (M, x) => [0, 1, 2].map((i) => V.dot(M[i], x));
  const moves = [];   // [rep index, vertex, map]: what one unit of the unknown does to the cage
  ids.forEach((v, k) => {
    const own = linear((p) => (pt && pt[v] === v ? ontoPlane(pl, p) : circ ? circ.settle(v, p) : p));
    moves.push([k, v, own]);
    if (pt && pt[v] >= 0 && pt[v] !== v) { const m = linear((p) => mirrorP(sym, p)); moves.push([k, pt[v], own.map((c) => by(m, c))]); }
    if (circ) {
      const done = new Set([v]);
      circ.moves.forEach((g, i) => { const w = circ.perm[i][v]; if (w >= 0 && !done.has(w)) { done.add(w); const m = linear((p) => g.point(p)); moves.push([k, w, own.map((c) => by(m, c))]); } });
    }
  });
  const n = form.verts.length;
  const shift = (x) => { const d = Array.from({ length: n }, () => [0, 0, 0]); for (const [k, v, M] of moves) d[v] = V.add(d[v], by(M, x[k])); return d; };
  const J = (x) => { const d = shift(x); return ids.map((v) => rowPoint(rows[v], d)); };
  const Jt = (y) => {
    const g = Array.from({ length: n }, () => [0, 0, 0]);
    ids.forEach((v, i) => { for (const [u, c] of rows[v]) g[u] = V.add(g[u], V.mul(y[i], c)); });
    const x = ids.map(() => [0, 0, 0]);
    for (const [k, v, M] of moves) x[k] = V.add(x[k], tby(M, g[v]));
    return x;
  };
  const dot = (a, b) => a.reduce((s, p, i) => s + V.dot(p, b[i]), 0);
  const step = (a, b, k) => a.map((p, i) => V.add(p, V.mul(b[i], k)));
  let res = ids.map((v) => V.sub(form.verts[v], rowPoint(rows[v], form.verts)));
  let x = ids.map(() => [0, 0, 0]), s = Jt(res), p = s, g = dot(s, s);
  const stop = g * 1e-24, most = Math.min(3000, 6 * ids.length + 100);
  for (let it = 0; it < most && g > stop && g > 0; it++) {
    const q = J(p), qq = dot(q, q);
    if (!(qq > 0)) break;
    const a = g / qq;
    x = step(x, p, a); res = step(res, q, -a);
    s = Jt(res);
    const g1 = dot(s, s);
    p = step(s, p, g1 / g); g = g1;
  }
  const d = shift(x);
  const f = clone(form);
  let moved = 0;
  f.verts = f.verts.map((q, v) => {
    if (V.len(d[v]) <= 1e-9 * size) return q;
    moved++;
    const out = V.add(q, d[v]);
    return pt && pt[v] === v ? ontoPlane(pl, out) : out;
  });
  if (!f.verts.every((q) => q.every(Number.isFinite))) return null;
  const error = ids.reduce((a, v) => Math.max(a, V.len(V.sub(form.verts[v], rowPoint(rows[v], f.verts)))), 0);
  return { form: moved ? checked(f) : form, moved, error };
}

/** Add one face through points (3+), reusing existing vertices within `tol` (builds a surface click by click). */
export function addFace(form, pts, { tol = 1e-6 } = {}) {
  if (!Array.isArray(pts) || pts.length < 3 || pts.length > 64) fail('form.err.face_points');
  if (isCirc(form.sym)) return addFaceCircular(form, pts, tol);
  const f = clone(form);
  const ids = pts.map((p) => {
    if (typeof p === 'number') { if (!f.verts[p]) fail('form.err.face_point_gone'); return p; }
    const i = f.verts.findIndex((q) => V.len(V.sub(q, p)) <= tol);
    if (i >= 0) return i;
    f.verts.push([...p]);
    return f.verts.length - 1;
  });
  if (new Set(ids).size !== ids.length) fail('form.err.face_dup');
  f.faces.push(ids);
  // match the neighbours' orientation: reverse when it shares an edge in the same direction
  const used = new Set();
  form.faces.forEach((g) => g.forEach((v, k) => used.add(v + '>' + g[(k + 1) % g.length])));
  if (ids.some((v, k) => used.has(v + '>' + ids[(k + 1) % ids.length]))) f.faces[f.faces.length - 1] = ids.reverse();
  return checked(f);
}

// ---------------------------------------------------------------- selection

/** The vertices of a selection { verts?, edges? (keys 'a,b'), faces? }. */
export function selVerts(form, sel = {}) {
  const s = new Set();
  for (const v of sel.verts || []) if (form.verts[v]) s.add(v);
  for (const k of sel.edges || []) for (const v of keyPair(k)) if (form.verts[v]) s.add(v);
  for (const fi of sel.faces || []) for (const v of form.faces[fi] || []) s.add(v);
  return [...s];
}

/** The edge loop through an edge (continues straight through valence-4 vertices; along boundaries). */
export function edgeLoop(form, key) {
  const m = meshOf(form), t = topo(m);
  const e0 = t.E.get(key);
  if (!e0) return [];
  const out = [key];
  const walk = (from, v) => {
    let ek0 = from;
    for (let guard = 0; guard < 10000; guard++) {
      const e = t.E.get(ek0);
      const ks = t.ve[v];
      let next = null;
      if (e.f.length < 2) {
        const b = ks.filter((k) => k !== ek0 && t.E.get(k).f.length < 2);
        if (b.length === 1 && ks.length <= 3) next = b[0];
      } else if (ks.length === 4) {
        const faces = new Set(e.f);
        const c = ks.filter((k) => k !== ek0 && !t.E.get(k).f.some((fi) => faces.has(fi)));
        if (c.length === 1) next = c[0];
      }
      if (!next || next === key) return next === key;
      out.push(next);
      v = other(t.E.get(next), v);
      ek0 = next;
    }
    return false;
  };
  if (!walk(key, e0.b)) walk(key, e0.a);
  return [...new Set(out)];
}

/** Quads across an edge, both ways: [{ face, a (side-A vertex of the entry edge), entry, exit }] and the ring's edges. */
function ringWalk(form, key) {
  const m = meshOf(form), t = topo(m);
  const e0 = t.E.get(key);
  if (!e0) fail('form.err.edge_gone');
  const steps = [];
  const edges = [{ key, A: e0.a }];
  const sides = [];   // the edges met walking each way from the picked one, in walking order
  let closed = false;
  for (let side = 0; side < e0.f.length && !closed; side++) {
    let fi = e0.f[side], ekey = key, A = e0.a;
    const seen = new Set();
    const mine = []; sides.push(mine);
    for (let guard = 0; guard < 10000; guard++) {
      const f = form.faces[fi];
      if (f.length !== 4 || seen.has(fi)) break;
      seen.add(fi);
      const k = f.findIndex((v, i) => ek(v, f[(i + 1) % 4]) === ekey);
      const Aout = f[k] === A ? f[(k + 3) % 4] : f[(k + 2) % 4];
      const okey = ek(f[(k + 2) % 4], f[(k + 3) % 4]);
      steps.push({ face: fi, entry: ekey, exit: okey, A, Aout });
      if (okey === key) { closed = true; break; }
      edges.push({ key: okey, A: Aout }); mine.push({ key: okey, A: Aout });
      const oe = t.E.get(okey);
      if (oe.f.length < 2) break;
      fi = oe.f[0] === fi ? oe.f[1] : oe.f[0];
      ekey = okey; A = Aout;
    }
  }
  return { steps, edges, closed, sides };
}

/** The edge ring through an edge (the edges an inserted loop would cross). */
export function edgeRing(form, key) { return [...new Set(ringWalk(form, key).edges.map((e) => e.key))]; }

// ---------------------------------------------------------------- symmetry

/** The mirror plane of a sym: point o, unit normal n, and the axis index (0–2) of the short form, else −1. */
export function symPlane(sym) {
  if (sym.origin) return { o: sym.origin, n: sym.normal, axis: -1 };
  const a = AXES[sym.axis];
  const o = [0, 0, 0], n = [0, 0, 0];
  o[a] = sym.at; n[a] = 1;
  return { o, n, axis: a };
}
/** Signed distance of a point from the plane (along the normal). */
const planeDist = (pl, p) => (pl.axis >= 0 ? p[pl.axis] - pl.o[pl.axis] : V.dot(V.sub(p, pl.o), pl.n));
/** The point moved square onto the plane (the axis planes land exactly). */
function ontoPlane(pl, p) {
  if (pl.axis >= 0) { const q = [...p]; q[pl.axis] = pl.o[pl.axis]; return q; }
  return V.sub(p, V.mul(pl.n, planeDist(pl, p)));
}
function mirrorP(sym, p) {
  const pl = symPlane(sym);
  if (pl.axis >= 0) { const q = [...p]; q[pl.axis] = 2 * sym.at - q[pl.axis]; return q; }
  return V.sub(p, V.mul(pl.n, 2 * planeDist(pl, p)));
}
function sizeOf(form) { let s = 0; for (const p of form.verts) s = Math.max(s, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2])); return Math.max(1, s); }
const inRange = (p) => Array.isArray(p) && p.length === 3 && p.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e6);

/** The sym of the plane through o with normal n: the short axis form when it can say it, else origin + normal. */
function makeSym(o, n, side, ref) {
  if (!inRange(o) || !inRange(n) || !(V.len(n) > 1e-9)) fail('form.err.sym_plane');
  let u = V.norm(n);
  const a = u.findIndex((x) => Math.abs(x) > 1 - 1e-12);
  const s = side < 0 ? -1 : 1;
  if (a >= 0 && !ref) return { axis: 'xyz'[a], at: o[a] + 0, side: s * Math.sign(u[a]) };
  if (a >= 0) u = [0, 1, 2].map((i) => (i === a ? Math.sign(u[i]) : 0));
  return { origin: [...o], normal: u, side: s, ...(ref ? { ref: { kind: 'ref', feature: String(ref.feature) } } : {}) };
}
/** The plane through three points (the cage points picked for symmetry). */
export function planeThrough(a, b, c) {
  const n = V.cross(V.sub(b, a), V.sub(c, a));
  if (!(V.len(n) > 1e-9 * Math.max(1, V.len(V.sub(b, a)) * V.len(V.sub(c, a))))) fail('form.err.sym_line');
  return { o: [...a], n: V.norm(n) };
}

/** Mirror partner of every vertex (itself on the plane, −1 when none). */
export function partners(form) {
  if (!form.sym || isCirc(form.sym)) return form.verts.map(() => -1);   // circular: see circular().perm
  const tol = 1e-6 * sizeOf(form);
  const cell = (p) => p.map((x) => Math.round(x / (tol * 10))).join(',');
  const grid = new Map();
  form.verts.forEach((p, i) => { const k = cell(p); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  return form.verts.map((p) => {
    const q = mirrorP(form.sym, p);
    const c = q.map((x) => Math.round(x / (tol * 10)));
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const j of grid.get([c[0] + dx, c[1] + dy, c[2] + dz].join(',')) || []) if (V.len(V.sub(form.verts[j], q)) <= tol) return j;
    }
    return -1;
  });
}

/**
 * Cut the cage on the plane and keep the `side` half: faces that cross the plane are split (new corners on the
 * plane), faces past it or lying in it are dropped. A corner closer to the plane than 5 % of its shortest edge
 * is moved onto the plane instead, so the cut leaves no slivers.
 */
function cutAtPlane(form, pl, side, wedge = false) {
  const tol = 1e-6 * sizeOf(form);
  const near = form.verts.map(() => Infinity);
  for (const f of form.faces) f.forEach((v, k) => { const w = f[(k + 1) % f.length]; const l = V.len(V.sub(form.verts[v], form.verts[w])); near[v] = Math.min(near[v], l); near[w] = Math.min(near[w], l); });
  const verts = form.verts.map((p) => [...p]);
  const d = verts.map((p, v) => {
    const x = planeDist(pl, p) * side;
    if (Math.abs(x) <= Math.max(tol, Number.isFinite(near[v]) ? 0.05 * near[v] : 0)) { verts[v] = ontoPlane(pl, p); return 0; }
    return x;
  });
  if (!form.faces.some((f) => f.some((v) => d[v] > 0))) fail('form.err.sym_empty');
  if (!wedge && !form.faces.some((f) => f.some((v) => d[v] <= 0))) fail('form.err.sym_miss');
  const cuts = new Map();   // edge key → the new vertex where it crosses the plane
  const wm = weightMap(form), out4 = { weights: (form.weights || []).map((c) => [...c]) };
  const cutAt = (a, b) => {
    const key = ek(a, b);
    if (!cuts.has(key)) {
      const [i, j] = a < b ? [a, b] : [b, a];
      cuts.set(key, verts.length);
      giveWeight(out4, verts.length, meanWeight(wm, [i, j]));
      verts.push(ontoPlane(pl, lerp(verts[i], verts[j], d[i] / (d[i] - d[j]))));
    }
    return cuts.get(key);
  };
  const faces = [];
  for (const f of form.faces) {
    if (!f.some((v) => d[v] > 0)) continue;
    if (!f.some((v) => d[v] < 0)) { faces.push([...f]); continue; }
    const out = [];
    let crossings = 0, last = 0;
    for (const v of f) if (d[v] !== 0) last = Math.sign(d[v]);
    for (const v of f) if (d[v] !== 0) { if (Math.sign(d[v]) !== last) crossings++; last = Math.sign(d[v]); }
    if (crossings > 2) fail('form.err.sym_cut');   // a face the plane crosses more than once
    f.forEach((v, k) => {
      const w = f[(k + 1) % f.length];
      if (d[v] >= 0) out.push(v);
      if (d[v] * d[w] < 0) out.push(cutAt(v, w));
    });
    if (out.length >= 3 && out.length <= 64) faces.push(out);
    else if (out.length > 64) fail('form.err.sym_cut');
  }
  const piece = (a, b) => (cuts.has(ek(a, b)) ? (d[a] > 0 ? [a, cuts.get(ek(a, b))] : [cuts.get(ek(a, b)), b]) : [a, b]);
  const creases = (form.creases || []).map(([a, b, w]) => [...piece(a, b), w]);
  return { verts, faces, creases, corners: [...(form.corners || [])], ...(out4.weights.length ? { weights: out4.weights } : {}) };
}

/** The kept faces and their mirror image, welded on the plane. */
function mirrorJoin(form, sym, keepF) {
  const pl = symPlane(sym);
  const tol = 1e-6 * sizeOf(form);
  const sd = (p) => planeDist(pl, p) * sym.side;
  const used = [...new Set(keepF.flat())].sort((x, y) => x - y);
  const map = new Map(used.map((v, i) => [v, i]));
  const verts = used.map((v) => { const p = [...form.verts[v]]; return sd(p) < tol ? ontoPlane(pl, p) : p; });
  const mirrorOf = new Map();
  const n0 = verts.length;
  for (let i = 0; i < n0; i++) {
    if (Math.abs(planeDist(pl, verts[i])) <= tol) { mirrorOf.set(i, i); continue; }
    mirrorOf.set(i, verts.length); verts.push(mirrorP(sym, verts[i]));
  }
  const faces = keepF.map((f) => f.map((v) => map.get(v)));
  for (const f of keepF.map((g) => g.map((v) => map.get(v)))) faces.push(f.map((v) => mirrorOf.get(v)).reverse());
  const creases = [];
  for (const [x, y, w] of form.creases || []) {
    if (!map.has(x) || !map.has(y)) continue;
    const X = map.get(x), Y = map.get(y);
    creases.push([X, Y, w]);
    const MX = mirrorOf.get(X), MY = mirrorOf.get(Y);
    if (MX !== X || MY !== Y) creases.push([MX, MY, w]);
  }
  const corners = [];
  for (const v of form.corners || []) if (map.has(v)) { const X = map.get(v); corners.push(X); if (mirrorOf.get(X) !== X) corners.push(mirrorOf.get(X)); }
  const weights = [];
  for (const [v, w] of form.weights || []) if (map.has(v)) { const X = map.get(v); weights.push([X, w]); if (mirrorOf.get(X) !== X) weights.push([mirrorOf.get(X), w]); }
  const edges = new Set();
  faces.forEach((g) => g.forEach((v, k) => edges.add(ek(v, g[(k + 1) % g.length]))));
  return checked(stamp({ ...emptyForm(), verts, faces, creases: dedupeCreases(creases).filter(([a, b]) => edges.has(ek(a, b))), corners: [...new Set(corners)], sym: { ...sym }, weights }));
}

/**
 * Turn on symmetry about the plane through `o` with normal `n`: keeps the `side` (+1: where the normal points),
 * cuts the cage on the plane and mirrors the kept part (welded on the plane). Later edits of either side apply to
 * both. `ref` = the reference plane feature the mirror follows (followPlane).
 */
export function setSymmetryPlane(form, { o, n, side = 1, ref = null }) {
  const sym = makeSym(o, n, side, ref);
  const cut = cutAtPlane(form, symPlane(sym), sym.side);
  try { return mirrorJoin(cut, sym, cut.faces); } catch (e) { if (e.message === t('form.err.nonmanifold') || e.message === t('form.err.flip') || e.message === t('form.err.degenerate')) fail('form.err.sym_cut'); throw e; }
}
/** The same for a plane axis = at. */
export function setSymmetry(form, axis, at = 0, side = 1) {
  if (!(axis in AXES) || !Number.isFinite(at) || Math.abs(at) > 1e6) fail('form.err.sym_need');
  const o = [0, 0, 0], n = [0, 0, 0];
  o[AXES[axis]] = at; n[AXES[axis]] = 1;
  return setSymmetryPlane(form, { o, n, side });
}
export function clearSymmetry(form) { const f = clone(form); f.sym = null; f.version = versionOf(f); return f; }

/** Rebuild the mirrored half from the kept half (stable order: kept faces first). */
export function resym(form) {
  if (!form.sym || isCirc(form.sym)) return form;
  const { sym } = form;
  const pl = symPlane(sym);
  const tol = 1e-6 * sizeOf(form);
  const keepF = form.faces.filter((f) => planeDist(pl, avg(f.map((v) => form.verts[v]))) * sym.side > tol);
  if (!keepF.length) fail('form.err.sym_empty');
  return mirrorJoin(form, sym, keepF);
}

/**
 * The reference plane of a symmetric cage moved to the plane {o, n}: the kept half stays where it is, the
 * corners on the old mirror plane turn and slide with it, and the mirrored half is made again. Returns the same
 * form when nothing moved, and null when the plane now reaches into the kept half (the mirror is then left alone).
 */
export function followPlane(form, plane) {
  const sym = form.sym;
  if (!sym || !sym.origin || !sym.ref || isCirc(sym)) return form;
  const old = symPlane(sym);
  let n1 = V.norm(plane.n);
  if (V.dot(n1, old.n) < 0) n1 = V.mul(n1, -1);
  const tol = 1e-6 * sizeOf(form);
  if (V.len(V.sub(n1, old.n)) < 1e-9 && Math.abs(V.dot(V.sub(plane.o, old.o), n1)) < tol) return form;
  const next = { origin: [...plane.o], normal: n1, side: sym.side, ref: { ...sym.ref } };
  if (!inRange(next.origin)) return null;
  const pl = symPlane(next);
  const keepF = form.faces.filter((f) => planeDist(old, avg(f.map((v) => form.verts[v]))) * sym.side > tol);
  if (!keepF.length) return null;
  const axis = V.cross(old.n, n1);
  const sin = V.len(axis);
  let turn = null;
  if (sin > 1e-9) {
    const u = V.mul(axis, 1 / sin);
    const c = V.solveDense([[...old.n], [...n1], [...u]], [V.dot(old.n, old.o), V.dot(n1, pl.o), V.dot(u, old.o)]);
    if (c) turn = { M: V.rotationAbout(c, u, Math.atan2(sin, V.dot(old.n, n1)) * 180 / Math.PI) };
  }
  const verts = form.verts.map((p) => [...p]);
  for (const v of new Set(keepF.flat())) {
    if (Math.abs(planeDist(old, form.verts[v])) <= tol) verts[v] = ontoPlane(pl, turn ? V.applyMat(turn.M, form.verts[v]) : form.verts[v]);
    else if (planeDist(pl, form.verts[v]) * sym.side <= tol) return null;
    if (!inRange(verts[v])) return null;
  }
  try { return mirrorJoin({ ...form, verts }, next, keepF); } catch { return null; }
}

// ---------------------------------------------------------------- circular symmetry (MW.1428)
//
// Plane symmetry has one move (the mirror); circular symmetry has `count` turns, twice as many with `mirror`. The
// cage is stored whole. An edit is made on every image of what is picked, then the result is checked to be the same
// in every sector (keepCircular); a face that is its own image (it spans the axis or a sector border) is refused.

const TAU = 2 * Math.PI;
const wrapAngle = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);   // (−π, π]
const sectorAngle = (sym) => TAU / sym.count;
/** The kept part's angle: one sector, half a sector when each is mirrored. */
export const keptAngle = (sym) => sectorAngle(sym) / (sym.mirror ? 2 : 1);

/** Frame of the axis: origin o, unit axis a, u = where the first sector starts, w = a × u. */
export function axisFrame(sym) {
  const a = V.norm(sym.axis), u = V.norm(V.sub(sym.start, V.mul(a, V.dot(sym.start, a))));
  return { o: sym.origin, a, u, w: V.cross(a, u) };
}
/** A point's { angle from the start direction, distance from the axis, height along it }. */
function polar(fr, p) {
  const d = V.sub(p, fr.o), x = V.dot(d, fr.u), y = V.dot(d, fr.w);
  return { angle: Math.atan2(y, x), r: Math.hypot(x, y), z: V.dot(d, fr.a) };
}
const fromPolar = (fr, angle, r, z) => V.add(fr.o, V.add(V.mul(fr.a, z), V.add(V.mul(fr.u, r * Math.cos(angle)), V.mul(fr.w, r * Math.sin(angle)))));

/** The moves of a circular symmetry, the identity first: { flip (a mirror: faces turn over), point(p), dir(v) }. */
export function sectorMoves(sym) {
  const fr = axisFrame(sym), al = sectorAngle(sym), out = [];
  for (const flip of sym.mirror ? [false, true] : [false]) for (let k = 0; k < sym.count; k++) {
    const turn = k * al + (flip ? al : 0), c = Math.cos(turn), s = Math.sin(turn);   // angle θ → turn + θ, or turn − θ
    const dir = (v) => {
      const h = V.dot(v, fr.a), x = V.dot(v, fr.u), y = V.dot(v, fr.w);
      const X = flip ? c * x + s * y : c * x - s * y, Y = flip ? s * x - c * y : s * x + c * y;
      return [0, 1, 2].map((i) => h * fr.a[i] + X * fr.u[i] + Y * fr.w[i]);
    };
    const identity = !flip && k === 0;
    out.push({ flip, identity, dir: identity ? (v) => [...v] : dir, point: identity ? (p) => [...p] : (p) => V.add(fr.o, dir(V.sub(p, fr.o))) });
  }
  return out;
}

/** A finder of the vertex lying at a point (−1 none). */
function vertexAt(verts, tol) {
  const size = tol * 10, grid = new Map();
  const add = (i) => { const k = verts[i].map((x) => Math.round(x / size)).join(','); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); };
  verts.forEach((p, i) => add(i));
  const find = (q) => {
    const c = q.map((x) => Math.round(x / size));
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const j of grid.get([c[0] + dx, c[1] + dy, c[2] + dz].join(',')) || []) if (V.len(V.sub(verts[j], q)) <= tol) return j;
    }
    return -1;
  };
  find.add = add;
  return find;
}
const faceSetKey = (f) => [...f].sort((x, y) => x - y).join(',');

/** The image table of a circular cage and what the edits need from it. */
function circular(form) {
  const sym = form.sym, moves = sectorMoves(sym), fr = axisFrame(sym), al = keptAngle(sym);
  const find = vertexAt(form.verts, 1e-6 * sizeOf(form));
  const perm = moves.map((g) => form.verts.map((p, v) => (g.identity ? v : find(g.point(p)))));
  const pol = form.verts.map((p) => polar(fr, p));
  const offAxis = (v) => pol[v].r > 1e-6 * sizeOf(form);
  const faceAt = new Map(form.faces.map((f, i) => [faceSetKey(f), i]));
  const orbit = (v) => [...new Set(perm.map((q) => q[v]).filter((w) => w >= 0))];
  const images = (list, of) => [...new Set(list.flatMap((x) => perm.map((q) => of(x, q)).filter((y) => y !== undefined)))];
  return {
    sym, moves, perm, pol, fr, orbit,
    verts: (ids) => images(ids, (v, q) => (q[v] >= 0 ? q[v] : undefined)),
    edges: (keys) => images(keys, (k, q) => { const [a, b] = keyPair(k); return q[a] >= 0 && q[b] >= 0 ? ek(q[a], q[b]) : undefined; }),
    faces: (ids) => images(ids, (fi, q) => (form.faces[fi] ? faceAt.get(faceSetKey(form.faces[fi].map((v) => q[v]))) : undefined)),
    expand(sel) { return { verts: this.verts(sel.verts || []), edges: this.edges(sel.edges || []), faces: this.faces(sel.faces || []) }; },
    /**
     * For every vertex the image of it that stands for them all: a picked one before the rest, then the one nearest
     * the sector of the first pick (so a drag in any sector moves what is under the pointer).
     */
    sources(ids) {
      const picked = new Set(ids);
      const lead = ids.find(offAxis);
      const at = lead === undefined ? al / 2 : pol[lead].angle;
      const src = form.verts.map((p, v) => v), seen = new Set();
      const rank = (v) => (picked.has(v) ? 0 : 10) + Math.abs(wrapAngle(pol[v].angle - at));
      for (let v = 0; v < form.verts.length; v++) {
        if (seen.has(v)) continue;
        const all = orbit(v);
        let best = v;
        for (const w of all) if (rank(w) < rank(best) - 1e-9) best = w;
        for (const w of all) { seen.add(w); src[w] = best; }
      }
      return src;
    },
    /** Where vertex v may be: p laid onto what the moves that keep v in place keep (the axis, a mirror plane). */
    settle(v, p) {
      const stay = moves.filter((g, i) => perm[i][v] === v);
      return stay.length < 2 ? p : avg(stay.map((g) => g.point(p)));
    },
    /** A direction for each end of the picked edges and their images (extruding open edges). */
    vectors(keys, vec) {
      const sum = new Map(), done = new Set();
      for (const k of keys) {
        const [a, b] = keyPair(k);
        perm.forEach((q, i) => {
          const key = ek(q[a], q[b]);
          if (done.has(key)) return;
          done.add(key);
          const d = moves[i].dir(vec);
          for (const v of [q[a], q[b]]) { const s = sum.get(v) || []; s.push(d); sum.set(v, s); }
        });
      }
      return new Map([...sum].map(([v, list]) => [v, avg(list)]));
    },
  };
}

/** The cage an edit gave, if it is still the same in every sector (with the images in the winding they need); else refused. */
function keepCircular(f) {
  if (!f.faces.length) return f;
  const c = circular(f);
  if (c.perm.some((q) => q.some((w) => w < 0))) fail('form.err.circ_edit');
  const faceAt = new Map(f.faces.map((g, i) => [faceSetKey(g), i]));
  const cyc = (g) => { const k = g.indexOf(Math.min(...g)); return [...g.slice(k), ...g.slice(0, k)].join(','); };
  const W = new Map(f.creases.map(([a, b, w]) => [ek(a, b), w])), C = new Set(f.corners), H = weightMap(f);
  c.moves.forEach((mv, i) => {
    if (mv.identity) return;
    const q = c.perm[i];
    f.faces.forEach((g, fi) => {
      const img = g.map((v) => q[v]);
      const j = faceAt.get(faceSetKey(img));
      if (j === fi) fail('form.err.circ_span');
      if (j === undefined || cyc(f.faces[j]) !== cyc(mv.flip ? img.reverse() : img)) fail('form.err.circ_edit');
    });
    for (const [a, b, w] of f.creases) if (W.get(ek(q[a], q[b])) !== w) fail('form.err.circ_edit');
    for (const v of f.corners) if (!C.has(q[v])) fail('form.err.circ_edit');
    for (const [v, w] of f.weights || []) if (Math.abs((H.get(q[v]) ?? 1) - w) > 1e-9 * w) fail('form.err.circ_edit');
  });
  return f;
}

function transformCircular(form, ids, M4, soft) {
  const f = clone(form), c = circular(form), src = c.sources(ids);
  const wt = new Map(ids.map((v) => [src[v], 1]));
  if (soft > 0) {
    const S = c.verts(ids).map((v) => form.verts[v]);
    form.verts.forEach((p, v) => {
      if (wt.has(src[v])) return;
      let d = Infinity; for (const q of S) d = Math.min(d, V.len(V.sub(p, q)));
      const x = falloff(d, soft); if (x > 0) wt.set(src[v], x);
    });
  }
  for (const [v, x] of wt) {
    const p = form.verts[v];
    const r = c.settle(v, lerp(p, V.applyMat(M4, p), x));
    c.moves.forEach((g, i) => { const w = c.perm[i][v]; if (w >= 0) f.verts[w] = g.point(r); });
  }
  return f;
}

/** An edge operation (loop, point) done on the picked edge and on every image of it that the earlier ones did not reach. */
function onEveryImage(form, key, t, op) {
  const c = circular(form);
  const [a, b] = keyPair(key);
  if (!form.verts[a] || !form.verts[b]) fail('form.err.edge_gone');
  let out = stamp({ ...clone(form), sym: null });
  const done = new Set();
  for (const q of c.perm) {
    const A = q[Math.min(a, b)], B = q[Math.max(a, b)], k = ek(A, B);
    if (done.has(k)) continue;
    done.add(k);
    if (topo(meshOf(out)).E.has(k)) out = op(out, k, A < B ? t : 1 - t);
  }
  return keepCircular(stamp({ ...out, sym: { ...form.sym } }));
}

function fillCircular(form, key) {
  const c = circular(form);
  return keepCircular(checked(c.edges([key]).reduce((f, k) => {
    if (topo(meshOf(f)).E.get(k)?.f.length !== 1) return f;   // an earlier fill closed this one
    const loop = boundaryLoop(f, k);
    if (loop.length > 64) fail('form.err.hole_big');
    f.faces.push(loop);
    return f;
  }, clone(form))));
}

/**
 * Bridge in a circular cage. The tube is made once, where it was picked, and its images are copied from it. Paired again in
 * every sector, two equally short ways could be settled differently from sector to sector, and a Twist between openings with
 * different numbers of edges put the triangles elsewhere in a mirrored one: both were refused.
 */
function bridgeCircular(form, A, B, segments, twist = 0, blend = 0) {
  const c = circular(form), n = form.verts.length, tol = 1e-6 * sizeOf(form);
  const one = bridge({ ...form, sym: null }, A, B, { segments, twist, blend });
  if (one.verts.length < n || form.verts.some((p, v) => V.len(V.sub(p, one.verts[v])) > tol)) fail('form.err.circ_edit');
  const picked = [...new Set([A.face, B.face].filter((x) => x !== undefined))];
  const tube = one.faces.slice(form.faces.length - picked.length), wm = weightMap(one);
  const f = clone(form), gone = new Set(c.faces(picked)), seen = new Set();
  f.faces = f.faces.filter((_, i) => !gone.has(i));
  const added = [], find = vertexAt(added, tol);   // the points of the rows; an image of the tube that is the tube itself finds its own again
  c.moves.forEach((g, i) => {
    const at = one.verts.slice(n).map((p) => g.point(p));
    let own = at.map(find);
    if (own.every((j) => j < 0)) own = at.map((q, r) => { const j = added.push(q) - 1; find.add(j); giveWeight(f, n + j, wm.get(n + r) ?? 1); return j; });
    else if (own.includes(-1)) fail('form.err.circ_edit');   // tubes of two sectors that touch at some of their points
    for (const face of tube) {
      const img = face.map((v) => (v < n ? c.perm[i][v] : n + own[v - n])), key = faceSetKey(img);
      if (seen.has(key)) continue;
      seen.add(key); f.faces.push(g.flip ? img.reverse() : img);
    }
  });
  f.verts.push(...added);
  if (f.verts.length > MAX_VERTS) fail('form.file.max_verts', { n: MAX_VERTS });   // a file with more could not be opened again
  if (f.faces.length > MAX_FACES) fail('form.file.max_faces', { n: MAX_FACES });
  try { checked(f); } catch { fail('form.err.circ_edit'); }   // tubes of two sectors that meet, or more than one at an opening
  return keepCircular(stamp(f));
}

function weldCircular(form, ids) {
  const c = circular(form);
  const picked = [...new Set(ids)].filter((v) => form.verts[v]);
  if (picked.length < 2) fail('form.err.pick_weld');
  // every image of the picked group is welded too; groups that share a vertex become one
  const up = form.verts.map((p, v) => v);
  const root = (v) => (up[v] === v ? v : (up[v] = root(up[v])));
  for (const q of c.perm) for (const v of picked.slice(1)) up[root(q[v])] = root(q[picked[0]]);
  const groups = new Map();
  for (let v = 0; v < form.verts.length; v++) { const r = root(v); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(v); }
  const f = clone(form);
  const to = form.verts.map((p, v) => v);
  const wm = weightMap(form), welded = weightMap(form);
  for (const g of groups.values()) if (g.length > 1) { const mid = avg(g.map((v) => form.verts[v])); for (const v of g) to[v] = g[0]; f.verts[g[0]] = mid; welded.set(g[0], meanWeight(wm, g)); }
  if (welded.size) f.weights = [...welded];
  f.faces = f.faces.map((g) => { const h = g.map((v) => to[v]); return h.filter((v, k) => v !== h[(k + 1) % h.length]); }).filter((g) => g.length >= 3);
  f.creases = f.creases.map(([a, b, w]) => [to[a], to[b], w]).filter(([a, b]) => a !== b);
  f.corners = f.corners.map((v) => to[v]);
  return keepCircular(checked(compact(f)));
}

function addFaceCircular(form, pts, tol) {
  const moves = sectorMoves(form.sym);
  const p0 = pts.map((p) => (typeof p === 'number' ? form.verts[p] || fail('form.err.face_point_gone') : p));
  let out = stamp({ ...clone(form), sym: null });
  const done = new Set();
  for (const g of moves) {
    const img = p0.map(g.point);
    if (g.flip) img.reverse();
    const key = img.map((p) => p.map((x) => Math.round(x / (10 * tol) )).join(' ')).sort().join('|');
    if (done.has(key)) continue;
    done.add(key);
    out = addFace(out, img, { tol: Math.max(tol, 1e-9 * sizeOf(out)) });
  }
  return keepCircular(stamp({ ...out, sym: { ...form.sym } }));
}

/** The kept faces and all their images, welded where they meet. */
function copyRound(kept, sym) {
  const moves = sectorMoves(sym);
  const tol = 1e-6 * sizeOf(kept);
  const verts = [], faces = [], creases = [], corners = new Set(), weights = new Map();
  const find = vertexAt(verts, tol);
  const seen = new Set();
  for (const g of moves) {
    const map = new Map();
    const at = (v) => {
      if (!map.has(v)) {
        const p = g.point(kept.verts[v]);
        let i = find(p);
        if (i < 0) { i = verts.length; verts.push(p); find.add(i); if (verts.length > MAX_VERTS) fail('form.file.max_verts', { n: MAX_VERTS }); }
        map.set(v, i);
      }
      return map.get(v);
    };
    for (const f of kept.faces) {
      const img = f.map(at);
      if (g.flip) img.reverse();
      const key = faceSetKey(img);
      if (seen.has(key)) continue;
      seen.add(key); faces.push(img);
      if (faces.length > MAX_FACES) fail('form.file.max_faces', { n: MAX_FACES });
    }
    for (const [a, b, w] of kept.creases || []) if (map.has(a) && map.has(b)) creases.push([map.get(a), map.get(b), w]);
    for (const v of kept.corners || []) if (map.has(v)) corners.add(map.get(v));
    for (const [v, w] of kept.weights || []) if (map.has(v)) weights.set(map.get(v), w);
  }
  const edges = new Set();
  faces.forEach((g) => g.forEach((v, k) => edges.add(ek(v, g[(k + 1) % g.length]))));
  return stamp({ ...emptyForm(), verts, faces, creases: dedupeCreases(creases).filter(([a, b]) => edges.has(ek(a, b))), corners: [...corners], sym: { ...sym }, weights: [...weights] });
}

const openFaces = (form) => { const t = topo(meshOf(form)); return new Set([...t.E.values()].filter((e) => e.f.length === 1).map((e) => e.f[0])); };

/** Where the first sector starts when nothing is said: the direction of the off-axis vertex nearest a fixed one. */
function startFor(form, origin, a) {
  const fr = { o: origin, a, u: V.frameFor(a, origin).x, w: null };
  fr.w = V.cross(a, fr.u);
  let best = null;
  for (const p of form.verts) {
    const q = polar(fr, p);
    if (q.r <= 1e-6 * sizeOf(form)) continue;
    const t = q.angle < -1e-9 ? q.angle + TAU : q.angle;
    if (best === null || t < best) best = t;
  }
  const t = best || 0;
  return V.norm(V.add(V.mul(fr.u, Math.cos(t)), V.mul(fr.w, Math.sin(t))));
}

function circularSym(form, { origin, axis, count, mirror = false, start = null, ref = null }) {
  if (!inRange(origin) || !inRange(axis) || !(V.len(axis) > 1e-9)) fail('form.err.circ_axis');
  if (!Number.isInteger(count) || count < 2 || count > MAX_SECTORS) fail('form.err.circ_count', { max: MAX_SECTORS });
  const a = V.norm(axis);
  let u = start && V.sub(start, V.mul(a, V.dot(start, a)));
  if (!u || !(V.len(u) > 1e-9)) u = startFor(form, origin, a);
  return { kind: 'circular', origin: [...origin], axis: a, start: V.norm(u), count, ...(mirror ? { mirror: true } : {}), ...(ref ? { ref: { kind: 'ref', feature: String(ref.feature) } } : {}) };
}

/**
 * Make a cage the same in `count` sectors round the axis through `origin`: the part of it in the first sector (from
 * `start`; half a sector with `mirror`) is cut out along the sector borders, copied round and welded. Without
 * `mirror` the far border takes the points of the near one. Refused, saying how many faces, when nothing is in the
 * sector or the copies do not meet.
 */
export function setSymmetryCircular(form, opts) {
  const sym = circularSym(form, opts);
  const fr = axisFrame(sym), beta = keptAngle(sym);
  const size = sizeOf(form), tol = 1e-6 * size;
  let cut;
  try {
    cut = cutAtPlane(form, { o: sym.origin, n: fr.w, axis: -1 }, 1, true);
    if (beta < Math.PI - 1e-9) cut = cutAtPlane(cut, { o: sym.origin, n: V.sub(V.mul(fr.w, Math.cos(beta)), V.mul(fr.u, Math.sin(beta))), axis: -1 }, -1, true);
  } catch (e) {
    if (e.message === t('form.err.sym_empty')) fail('form.err.circ_empty', { n: form.faces.length });
    throw e;
  }
  if (!cut.faces.length) fail('form.err.circ_empty', { n: form.faces.length });
  const kept = compact(cut);
  // an edge that runs across the axis gets a corner there
  const splits = new Map();
  for (const f of kept.faces) f.forEach((v, k) => {
    const w = f[(k + 1) % f.length];
    const p = polar(fr, kept.verts[v]), q = polar(fr, kept.verts[w]);
    if (p.r <= tol || q.r <= tol || splits.has(ek(v, w))) return;
    if (Math.abs(Math.abs(wrapAngle(p.angle - q.angle)) - Math.PI) > 1e-7) return;
    splits.set(ek(v, w), { A: v, t: p.r / (p.r + q.r) });
  });
  if (splits.size) { splitEdges(kept, splits); insertSplitPoints(kept, splits); }
  // points by the axis go onto it, points by a border onto the border
  const border = kept.verts.map((p, v) => {
    const q = polar(fr, p);
    if (q.r <= tol) { kept.verts[v] = fromPolar(fr, 0, 0, q.z); return 'axis'; }
    if (Math.abs(wrapAngle(q.angle)) * q.r <= tol) { kept.verts[v] = fromPolar(fr, 0, q.r, q.z); return 'near'; }
    if (Math.abs(wrapAngle(q.angle - beta)) * q.r <= tol) { kept.verts[v] = fromPolar(fr, beta, q.r, q.z); return 'far'; }
    return '';
  });
  if (!sym.mirror) {   // the two sides of a sector must be the same line: the far one takes the near one's points
    const near = [], far = [];
    border.forEach((b, v) => { if (b === 'near') near.push(v); if (b === 'far') far.push(v); });
    const onSide = (name) => kept.faces.filter((f) => f.some((v) => border[v] === name)).length;
    const mismatch = () => fail('form.err.circ_open', { n: onSide('near') + onSide('far') });
    if (near.length !== far.length) mismatch();
    const pairs = [];
    for (const a of near) for (const b of far) { const p = polar(fr, kept.verts[a]), q = polar(fr, kept.verts[b]); pairs.push([Math.hypot(p.r - q.r, p.z - q.z), a, b]); }
    pairs.sort((x, y) => x[0] - y[0]);
    const twin = new Map(), used = new Set();
    for (const [, a, b] of pairs) if (!twin.has(b) && !used.has(a)) { twin.set(b, a); used.add(a); }
    const E = new Set();
    for (const f of kept.faces) f.forEach((v, k) => E.add(ek(v, f[(k + 1) % f.length])));
    const onNear = (v) => border[v] === 'near' || border[v] === 'axis';
    const onFar = (v) => border[v] === 'far' || border[v] === 'axis';
    const back = new Map([...twin].map(([b, a]) => [a, b]));
    for (const key of E) {
      const [x, y] = keyPair(key);
      if (onFar(x) && onFar(y) && !(border[x] === 'axis' && border[y] === 'axis') && !E.has(ek(twin.get(x) ?? x, twin.get(y) ?? y))) mismatch();
      if (onNear(x) && onNear(y) && !(border[x] === 'axis' && border[y] === 'axis') && !E.has(ek(back.get(x) ?? x, back.get(y) ?? y))) mismatch();
    }
    for (const [b, a] of twin) { const p = polar(fr, kept.verts[a]); kept.verts[b] = fromPolar(fr, beta, p.r, p.z); }
  }
  let out;
  try { out = keepCircular(checked(copyRound(kept, sym))); } catch (e) {
    if (e.message === t('form.err.nonmanifold') || e.message === t('form.err.flip') || e.message === t('form.err.degenerate') || e.message === t('form.err.circ_edit') || e.message === t('form.err.circ_span')) fail('form.err.circ_open', { n: kept.faces.length });
    throw e;
  }
  if (!openFaces(form).size) { const open = openFaces(out).size; if (open) fail('form.err.circ_open', { n: open }); }
  return out;
}

/**
 * A circular cage with another number of sectors: the faces of the first sector are kept, their angles scaled to the
 * new sector angle (the shape changes), and copied round again.
 */
export function setSectors(form, count) {
  if (!isCirc(form.sym)) fail('form.err.circ_axis');
  const sym = circularSym(form, { ...form.sym, count });
  if (count === form.sym.count) return form;
  const c = circular(form), fr = c.fr, was = keptAngle(form.sym), now = keptAngle(sym);
  const faceAt = new Map(form.faces.map((g, i) => [faceSetKey(g), i]));
  const off = (f) => Math.abs(wrapAngle(polar(fr, avg(f.map((v) => form.verts[v]))).angle - was / 2));
  const taken = new Set(), reps = [];
  form.faces.map((f, i) => i).sort((i, j) => off(form.faces[i]) - off(form.faces[j]) || i - j).forEach((i) => {
    if (taken.has(i)) return;
    for (const q of c.perm) taken.add(faceAt.get(faceSetKey(form.faces[i].map((v) => q[v]))));
    reps.push(form.faces[i]);
  });
  const verts = form.verts.map((p) => {
    const q = polar(fr, p);
    return q.r <= 1e-6 * sizeOf(form) ? [...p] : fromPolar(fr, (wrapAngle(q.angle - was / 2) + was / 2) * now / was, q.r, q.z);
  });
  return keepCircular(checked(copyRound(compact({ ...clone(form), verts, faces: reps, sym: null }), sym)));
}

/**
 * The reference axis of a circular cage moved to {o, d}: the whole cage turns and shifts with it. Returns the same
 * form when the line did not move.
 */
export function followAxis(form, line) {
  const sym = form.sym;
  if (!isCirc(sym) || !sym.ref) return form;
  const a0 = V.norm(sym.axis), o0 = sym.origin;
  let a1 = V.norm(line.d);
  if (V.dot(a1, a0) < 0) a1 = V.mul(a1, -1);
  const off = V.sub(line.o, o0), across = V.sub(off, V.mul(a1, V.dot(off, a1)));
  const cross = V.cross(a0, a1), sin = V.len(cross);
  if (sin < 1e-9 && V.len(across) < 1e-6 * sizeOf(form)) return form;
  const R = sin > 1e-9 ? V.rotationAbout([0, 0, 0], V.mul(cross, 1 / sin), Math.atan2(sin, V.dot(a0, a1)) * 180 / Math.PI) : null;
  const turn = (v) => (R ? V.applyMat(R, v) : [...v]);
  const o1 = V.add(o0, across);
  const f = clone(form);
  f.verts = form.verts.map((p) => V.add(o1, turn(V.sub(p, o0))));
  if (!f.verts.every(inRange) || !inRange(o1)) return null;
  f.sym = { ...sym, origin: o1, axis: a1, start: turn(sym.start) };
  return f;
}

/** Are two polylines the same line (either way round)? */
function sameLine(a, b, tol) {
  if (a.length !== b.length) return false;
  const has = (p) => a.some((q) => V.len(V.sub(p, q)) <= tol);
  return b.every(has);
}

/** The circular sym of a file, checked. */
function readCircular(s) {
  const vec = (p) => Array.isArray(p) && p.length === 3 && p.every((x) => num(x));
  const unit = (p) => vec(p) && Math.abs(Math.hypot(...p) - 1) <= 1e-9;
  if (s.kind !== 'circular' || !vec(s.origin) || !unit(s.axis) || !unit(s.start) || Math.abs(V.dot(s.axis, s.start)) > 1e-9) fail('form.file.symmetry');
  if (!Number.isInteger(s.count) || s.count < 2 || s.count > MAX_SECTORS || (s.mirror !== undefined && typeof s.mirror !== 'boolean')) fail('form.file.symmetry');
  const out = { kind: 'circular', origin: [...s.origin], axis: [...s.axis], start: [...s.start], count: s.count, ...(s.mirror ? { mirror: true } : {}) };
  if (s.ref !== undefined) {
    if (!s.ref || s.ref.kind !== 'ref' || typeof s.ref.feature !== 'string' || !s.ref.feature || s.ref.feature.length > 80) fail('form.file.symmetry');
    out.ref = { kind: 'ref', feature: s.ref.feature };
  }
  return out;
}

function dedupeCreases(cs) { const m = new Map(); for (const [a, b, w] of cs) m.set(ek(a, b), [Math.min(a, b), Math.max(a, b), w]); return [...m.values()]; }

/** Selection items on the mirrored side → their kept-side partners (topology edits run on the kept side, then resym). */
function toKept(form, sel) {
  if (!form.sym || isCirc(form.sym)) return sel;
  const pt = partners(form);
  const pl = symPlane(form.sym);
  const kept = (v) => planeDist(pl, form.verts[v]) * form.sym.side >= -1e-9 * sizeOf(form);
  const mv = (v) => (kept(v) ? v : pt[v] >= 0 ? pt[v] : v);
  const faceKey = (f) => [...f].sort((x, y) => x - y).join(',');
  const fmap = new Map(form.faces.map((f, i) => [faceKey(f), i]));
  return {
    verts: (sel.verts || []).map(mv),
    edges: (sel.edges || []).map((k) => { const [x, y] = keyPair(k); return ek(mv(x), mv(y)); }),
    faces: (sel.faces || []).map((fi) => { const f = form.faces[fi]; if (!f || f.every(kept)) return fi; const j = fmap.get(faceKey(f.map(mv))); return j === undefined ? fi : j; }),
  };
}

// ---------------------------------------------------------------- edits (pure: form → new form)

/** Soft falloff weight at distance d for radius R: (1 − (d/R)²)². */
export const falloff = (d, R) => (d >= R ? 0 : (1 - (d / R) ** 2) ** 2);

/**
 * Transform the selection by a 4×4 column-major matrix. `soft` > 0 pulls the vertices within that
 * distance along with a smooth falloff. With symmetry on, the mirror side follows (mirrored
 * transform) and seam vertices stay on the plane.
 */
export function transform(form, sel, M4, { soft = 0 } = {}) {
  const f = clone(form);
  const ids = selVerts(form, sel);
  if (!ids.length) return f;
  if (isCirc(form.sym)) return transformCircular(form, ids, M4, soft);
  const w = new Map(ids.map((v) => [v, 1]));
  const pt = form.sym ? partners(form) : null;
  const src = new Set(ids);
  if (pt) for (const v of ids) if (pt[v] >= 0) src.add(pt[v]);
  if (soft > 0) {
    const S = [...src].map((v) => form.verts[v]);
    form.verts.forEach((p, v) => { if (w.has(v)) return; let d = Infinity; for (const q of S) d = Math.min(d, V.len(V.sub(p, q))); const x = falloff(d, soft); if (x > 0) w.set(v, x); });
  }
  let MR = null, sideSel = 1, pl = null;
  if (form.sym) {
    pl = symPlane(form.sym);
    const R = V.reflection(pl.o, pl.n);
    MR = V.matMul(R, V.matMul(M4, R));
    const s = ids.reduce((acc, v) => acc + planeDist(pl, form.verts[v]), 0);
    sideSel = s < 0 ? -1 : 1;
    for (const v of ids) if (pt[v] >= 0 && pt[v] !== v && !w.has(pt[v])) w.set(pt[v], 1);
  }
  const tol = 1e-6 * sizeOf(form);
  for (const [v, wt] of w) {
    const p = form.verts[v];
    let M = M4;
    if (MR) { const d = planeDist(pl, p); if (Math.abs(d) > tol && Math.sign(d) !== sideSel) M = MR; }
    const q = V.applyMat(M, p);
    let r = lerp(p, q, wt);
    if (pt && pt[v] === v) r = ontoPlane(pl, r);
    f.verts[v] = r;
  }
  return f;
}
export const move = (form, sel, d, opts) => transform(form, sel, V.translation(d), opts);
export const rotate = (form, sel, center, axis, deg, opts) => transform(form, sel, V.rotationAbout(center, V.norm(axis), deg), opts);
export function scale(form, sel, center, s, opts) {
  const k = Array.isArray(s) ? s : [s, s, s];
  const M = [k[0], 0, 0, 0, 0, k[1], 0, 0, 0, 0, k[2], 0, center[0] * (1 - k[0]), center[1] * (1 - k[1]), center[2] * (1 - k[2]), 1];
  return transform(form, sel, M, opts);
}
/** The centre of a selection (for the gizmo). */
export const selCenter = (form, sel) => avg(selVerts(form, sel).map((v) => form.verts[v]));

/** Run a topology edit on the kept side, then rebuild the mirror. */
function symEdit(form, sel, fn) {
  if (!form.sym) return checked(stamp(fn(clone(form), sel)));
  if (isCirc(form.sym)) return keepCircular(checked(stamp(fn(clone(form), circular(form).expand(sel)))));
  return resym(checked(stamp(fn(clone(form), toKept(form, sel)))));
}

/** Remove unused vertices and creases on gone edges (renumbering). */
function compact(f) {
  const used = new Set(f.faces.flat());
  const map = new Map();
  const verts = [];
  f.verts.forEach((p, v) => { if (used.has(v)) { map.set(v, verts.length); verts.push(p); } });
  const faces = f.faces.map((g) => g.map((v) => map.get(v)));
  const edges = new Set();
  faces.forEach((g) => g.forEach((v, k) => edges.add(ek(v, g[(k + 1) % g.length]))));
  const creases = dedupeCreases(f.creases.filter(([a, b]) => map.has(a) && map.has(b)).map(([a, b, w]) => [map.get(a), map.get(b), w])).filter(([a, b]) => edges.has(ek(a, b)));
  const corners = [...new Set(f.corners.filter((v) => map.has(v)).map((v) => map.get(v)))];
  const out = { ...f, verts, faces, creases, corners };
  if (f.weights) { out.weights = f.weights.filter(([v]) => map.has(v)).map(([v, w]) => [map.get(v), w]); stamp(out); }
  return out;
}

/** Throws when the cage is not a valid oriented 2-manifold-with-boundary; returns it. */
function checked(f) {
  const dir = new Set();
  const cnt = new Map();
  f.faces.forEach((g) => {
    if (g.length < 3 || new Set(g).size !== g.length) fail('form.err.degenerate');
    g.forEach((v, k) => {
      const w = g[(k + 1) % g.length];
      const d = v + '>' + w;
      if (dir.has(d)) fail('form.err.flip');
      dir.add(d);
      const key = ek(v, w);
      cnt.set(key, (cnt.get(key) || 0) + 1);
    });
  });
  for (const c of cnt.values()) if (c > 2) fail('form.err.nonmanifold');
  return f;
}

/** Extrude faces as one region: the region moves `dist` along its averaged normals and side walls join it. */
export function extrudeFaces(form, faceIds, dist = 0) {
  return symEdit(form, { faces: faceIds }, (f, sel) => {
    const set = new Set(sel.faces.filter((i) => f.faces[i]));
    if (!set.size) fail('form.err.pick_extrude');
    const nrm = new Map();
    for (const fi of set) {
      const g = f.faces[fi];
      const n = newell(g.map((v) => f.verts[v]));
      for (const v of g) nrm.set(v, V.add(nrm.get(v) || [0, 0, 0], n));
    }
    const dup = new Map(), wm = weightMap(f);
    for (const [v, n] of nrm) {
      let d = V.mul(V.norm(n), dist);
      if (f.sym && !isCirc(f.sym)) { const pl = symPlane(f.sym); if (Math.abs(planeDist(pl, f.verts[v])) <= 1e-6 * sizeOf(f)) d = V.sub(d, V.mul(pl.n, V.dot(d, pl.n))); }
      giveWeight(f, f.verts.length, wm.get(v) ?? 1);
      dup.set(v, f.verts.length); f.verts.push(V.add(f.verts[v], d));
    }
    const dirUse = new Map();
    for (const fi of set) { const g = f.faces[fi]; g.forEach((v, k) => dirUse.set(ek(v, g[(k + 1) % g.length]), (dirUse.get(ek(v, g[(k + 1) % g.length])) || 0) + 1)); }
    const sides = [];
    for (const fi of set) {
      const g = f.faces[fi];
      g.forEach((v, k) => {
        const w = g[(k + 1) % g.length];
        if (dirUse.get(ek(v, w)) === 1) sides.push([v, w, dup.get(w), dup.get(v)]);
      });
      f.faces[fi] = g.map((v) => dup.get(v));
    }
    // with symmetry, a wall standing on the seam is inside the body: leave it out
    const seam = (v) => f.sym && !isCirc(f.sym) && Math.abs(planeDist(symPlane(f.sym), f.verts[v])) <= 1e-6 * sizeOf(f);
    for (const s of sides) if (!(seam(s[0]) && seam(s[1]))) f.faces.push(s);
    // creases on the region's edges move up with it
    f.creases = f.creases.map(([a, b, w]) => (dirUse.has(ek(a, b)) ? [dup.get(a), dup.get(b), w] : [a, b, w]));
    return compact(f);
  });
}
function newell(pts) {
  const n = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; n[0] += (p[1] - q[1]) * (p[2] + q[2]); n[1] += (p[2] - q[2]) * (p[0] + q[0]); n[2] += (p[0] - q[0]) * (p[1] + q[1]); }
  return n;
}

/** Extrude open-boundary edges by a vector (each makes a new quad). */
export function extrudeEdges(form, keys, vec) {
  const around = isCirc(form.sym) ? circular(form).vectors(keys, vec) : null;   // each image is pulled its own way
  return symEdit(form, { edges: keys }, (f, sel) => {
    const t = topo(meshOf(f));
    const es = sel.edges.map((k) => t.E.get(k)).filter(Boolean);
    if (!es.length || es.some((e) => e.f.length !== 1)) fail('form.err.extrude_edges');
    const dup = new Map(), wm = weightMap(f);
    const nv = (v) => { if (!dup.has(v)) { giveWeight(f, f.verts.length, wm.get(v) ?? 1); dup.set(v, f.verts.length); f.verts.push(V.add(f.verts[v], around?.get(v) || vec)); } return dup.get(v); };
    for (const e of es) {
      const g = f.faces[e.f[0]];
      const k = g.findIndex((v, i) => ek(v, g[(i + 1) % g.length]) === e.key);
      const a = g[k], b = g[(k + 1) % g.length];
      f.faces.push([b, a, nv(a), nv(b)]);
    }
    return f;
  });
}

/** Split edges (key → new vertex at A + t(B − A)), inserting the vertex into every face that uses the edge. */
function splitEdges(f, splits) {
  // splits: Map key → { A, t, id? }
  const wm = weightMap(f);
  for (const [key, s] of splits) {
    const [a, b] = keyPair(key);
    const B = s.A === a ? b : a;
    giveWeight(f, f.verts.length, meanWeight(wm, [a, b]));
    s.id = f.verts.length; f.verts.push(lerp(f.verts[s.A], f.verts[B], s.t));
    const w = f.creases.find(([x, y]) => ek(x, y) === key);
    if (w) f.creases.push([a, s.id, w[2]], [s.id, b, w[2]]);
  }
  f.creases = f.creases.filter(([x, y]) => !splits.has(ek(x, y)));
  return splits;
}
function insertSplitPoints(f, splits, skip = new Set()) {
  f.faces = f.faces.map((g, fi) => {
    if (skip.has(fi)) return g;
    const out = [];
    g.forEach((v, k) => { out.push(v); const s = splits.get(ek(v, g[(k + 1) % g.length])); if (s) out.push(s.id); });
    return out;
  });
}

/** The picked edge's two ends and length: `first` is the end the view marks (the lower corner number). */
export function loopEnds(form, key) {
  const [a, b] = keyPair(key);
  const pa = form.verts[a], pb = form.verts[b];
  if (!pa || !pb) fail('form.err.edge_gone');
  return { first: [...pa], last: [...pb], length: V.len(V.sub(pb, pa)) };
}

/** The share t (0–1) along the picked edge, from its first end, for a typed { distance } (cage units) or { percent }. */
export function loopShare(form, key, { distance, percent } = {}) {
  const { length } = loopEnds(form, key);
  let t;
  if (percent !== undefined) t = Number(percent) / 100;
  else if (distance !== undefined) {
    const d = Number(distance);
    if (!Number.isFinite(d)) fail('form.err.loop_t');
    if (d >= length - 1e-9 * Math.max(1, length) || d <= 0) fail('form.err.loop_dist', { len: length });
    t = d / length;
  } else t = 0.5;
  if (!(t > 0 && t < 1)) fail('form.err.loop_t');
  return t;
}

/**
 * Where an edge loop at share t would run, with no change to the form: { lines: [[point, …]], closed } — the point at
 * share t (from the picked edge's first end) on every edge of the ring, in order; with symmetry on, the mirrored line too.
 */
export function loopPreview(form, key, t = 0.5) {
  if (!(t > 0 && t < 1)) fail('form.err.loop_t');
  const { k, flip } = loopKept(form, key);
  const tt = flip ? 1 - t : t;
  const { steps, edges, closed, sides } = ringWalk(form, k);
  if (!steps.length) fail('form.err.loop_none');
  const at = (e) => { const [a, b] = keyPair(e.key); const B = e.A === a ? b : a; return lerp(form.verts[e.A], form.verts[B], tt); };
  const seq = [...sides[1] ? [...sides[1]].reverse() : [], edges[0], ...sides[0]];
  const line = seq.map(at);
  const lines = [line];
  if (isCirc(form.sym)) for (const g of sectorMoves(form.sym).slice(1)) { const img = line.map(g.point); if (!lines.some((l) => sameLine(l, img, 1e-6 * sizeOf(form)))) lines.push(img); }
  else if (form.sym) lines.push(line.map((p) => mirrorP(form.sym, p)));
  return { lines, closed, t };
}

/** With symmetry on, the loop is cut on the kept side: the edge it uses, and whether its first end is the picked edge's last. */
function loopKept(form, key) {
  if (!form.sym || isCirc(form.sym)) return { k: key, flip: false };
  const k = toKept(form, { edges: [key] }).edges[0];
  if (k === key) return { k, flip: false };
  const [pa] = keyPair(key), [ka] = keyPair(k);
  return { k, flip: partners(form)[pa] !== ka };
}

/** Insert an edge loop across the ring of quads through an edge, at fraction t (0–1) along it from its first end. */
export function insertEdgeLoop(form, key, t = 0.5) {
  if (!(t > 0 && t < 1)) fail('form.err.loop_t');
  if (isCirc(form.sym)) return onEveryImage(form, key, t, insertEdgeLoop);
  if (form.sym && loopKept(form, key).flip) t = 1 - t;
  return symEdit(form, { edges: [key] }, (f, sel) => {
    const { steps, edges } = ringWalk(f, sel.edges[0]);
    if (!steps.length) fail('form.err.loop_none');
    const splits = new Map(edges.map((e) => [e.key, { A: e.A, t }]));
    splitEdges(f, splits);
    const done = new Set();
    const add = [];
    for (const st of steps) {
      if (done.has(st.face)) continue;
      done.add(st.face);
      const g = f.faces[st.face];
      const k = g.findIndex((v, i) => ek(v, g[(i + 1) % 4]) === st.entry);
      const mi = splits.get(st.entry).id, mo = splits.get(st.exit).id;
      add.push([st.face, [g[k], mi, mo, g[(k + 3) % 4]], [mi, g[(k + 1) % 4], g[(k + 2) % 4], mo]]);
    }
    for (const [fi, q1, q2] of add) { f.faces[fi] = q1; f.faces.push(q2); }
    insertSplitPoints(f, splits, new Set([...done, ...add.map((_, i) => f.faces.length - add.length + i)]));
    return f;
  });
}

/** Insert a point on an edge (both faces gain a corner). */
export function insertPoint(form, key, t = 0.5) {
  if (!(t > 0 && t < 1)) fail('form.err.point_t');
  if (isCirc(form.sym)) return onEveryImage(form, key, t, insertPoint);
  return symEdit(form, { edges: [key] }, (f, sel) => {
    const [a] = keyPair(sel.edges[0]);
    if (!topo(meshOf(f)).E.has(sel.edges[0])) fail('form.err.edge_gone');
    const splits = splitEdges(f, new Map([[sel.edges[0], { A: a, t }]]));
    insertSplitPoints(f, splits);
    return f;
  });
}

/** Split faces into quads around their centres (neighbours gain the edge midpoints). */
export function subdivideFaces(form, faceIds) {
  return symEdit(form, { faces: faceIds }, (f, sel) => {
    const set = [...new Set(sel.faces.filter((i) => f.faces[i]))];
    if (!set.length) fail('form.err.pick_subdivide');
    const splits = new Map();
    for (const fi of set) { const g = f.faces[fi]; g.forEach((v, k) => { const key = ek(v, g[(k + 1) % g.length]); if (!splits.has(key)) splits.set(key, { A: Math.min(v, g[(k + 1) % g.length]), t: 0.5 }); }); }
    splitEdges(f, splits);
    const orig = set.map((fi) => [fi, f.faces[fi]]);
    const skip = new Set(set);
    insertSplitPoints(f, splits, skip);
    const wm = weightMap(f);
    for (const [fi, g] of orig) {
      giveWeight(f, f.verts.length, meanWeight(wm, g));
      const c = f.verts.length; f.verts.push(avg(g.map((v) => f.verts[v])));
      const L = g.length;
      const mid = (k) => splits.get(ek(g[k], g[(k + 1) % L])).id;
      const quads = g.map((v, k) => [v, mid(k), c, mid((k + L - 1) % L)]);
      f.faces[fi] = quads[0];
      for (let k = 1; k < L; k++) f.faces.push(quads[k]);
    }
    return f;
  });
}

/** Delete faces (vertices left unused go too). */
export function deleteFaces(form, faceIds) {
  return symEdit(form, { faces: faceIds }, (f, sel) => {
    const gone = new Set(sel.faces);
    f.faces = f.faces.filter((_, i) => !gone.has(i));
    return compact(f);
  });
}
/** Delete vertices and every face using them. */
export function deleteVerts(form, ids) {
  return symEdit(form, { verts: ids }, (f, sel) => {
    const gone = new Set(sel.verts);
    f.faces = f.faces.filter((g) => !g.some((v) => gone.has(v)));
    return compact(f);
  });
}
/** Delete edges: an edge between two faces merges them; an open edge takes its face. */
export function deleteEdges(form, keys) {
  return symEdit(form, { edges: keys }, (f, sel) => {
    for (const key of sel.edges) {
      const t = topo(meshOf(f));
      const e = t.E.get(key);
      if (!e) continue;
      if (e.f.length < 2) { f.faces.splice(e.f[0], 1); continue; }
      const [fi, gi] = e.f;
      if (fi === gi) fail('form.err.edge_inside');
      const F0 = f.faces[fi], G0 = f.faces[gi];
      const k = F0.findIndex((v, i) => ek(v, F0[(i + 1) % F0.length]) === key);
      const a = F0[k], b = F0[(k + 1) % F0.length];
      const rf = [...F0.slice(k + 1), ...F0.slice(0, k + 1)];     // b … a
      const j = G0.indexOf(a);
      const rg = [...G0.slice(j), ...G0.slice(0, j)];              // a … b
      const merged = [...rf, ...rg.slice(1, -1)];
      if (rg[rg.length - 1] !== b || new Set(merged).size !== merged.length) fail('form.err.merge');
      f.faces[fi] = merged;
      f.faces.splice(gi, 1);
      f.creases = f.creases.filter(([x, y]) => ek(x, y) !== key);
    }
    return compact(f);
  });
}

/** An open boundary loop through a boundary edge, ordered the way a face filling it must run. */
export function boundaryLoop(form, key) {
  const t = topo(meshOf(form));
  const e0 = t.E.get(key);
  if (!e0 || e0.f.length !== 1) fail('form.err.pick_boundary');
  const next = new Map();   // virtual (fill) direction: reverse of the face's
  for (const e of t.E.values()) {
    if (e.f.length !== 1) continue;
    const g = form.faces[e.f[0]];
    const k = g.findIndex((v, i) => ek(v, g[(i + 1) % g.length]) === e.key);
    const x = g[k], y = g[(k + 1) % g.length];
    if (!next.has(y)) next.set(y, x);
  }
  const g = form.faces[e0.f[0]];
  const k = g.findIndex((v, i) => ek(v, g[(i + 1) % g.length]) === key);
  const start = g[(k + 1) % g.length];
  const loop = [start];
  let v = next.get(start);
  for (let guard = 0; guard < 100000 && v !== start; guard++) { if (v === undefined || loop.includes(v)) fail('form.err.boundary_open'); loop.push(v); v = next.get(v); }
  return loop;
}

/** Fill the open boundary loop through an edge with one face. */
export function fillHole(form, key) {
  if (isCirc(form.sym)) return fillCircular(form, key);
  return symEdit(form, { edges: [key] }, (f, sel) => {
    const loop = boundaryLoop(f, sel.edges[0]);
    if (loop.length > 64) fail('form.err.hole_big');
    f.faces.push(loop);
    return f;
  });
}

/**
 * A point at share t of the way from p to q; `bend` (0–1) draws it towards a curve that leaves p along np and arrives at
 * q against nq. `handle(end, normal, length, otherEnd)` places that curve's control point by an end.
 */
function tubePoint(p, q, np, nq, t, bend, handle) {
  const straight = lerp(p, q, t);
  if (!bend) return straight;
  const h = V.len(V.sub(q, p)) / 3;
  const ctrl = [p, handle(p, np, h, q), handle(q, nq, h, p), q];
  return lerp(straight, comb(bern(t).map((w, k) => [w, ctrl[k]])), bend);
}

/**
 * With symmetry, an opening on the mirror: the stretch of its edges on the kept side, from the mirror back to it
 * (vertex ids in loop order). null when none of its edges lies in or beyond the mirror (it keeps off, or touches at a point).
 */
function mirrorRun(f, loop) {
  const pl = symPlane(f.sym), tol = 1e-6 * sizeOf(f), n = loop.length;
  const d = loop.map((v) => planeDist(pl, f.verts[v]) * f.sym.side);
  const on = d.map((a, i) => Math.min(a, d[(i + 1) % n]) >= -tol && Math.max(a, d[(i + 1) % n]) > tol);
  const starts = on.flatMap((x, i) => (x && !on[(i + n - 1) % n] ? [i] : []));
  if (!starts.length) return null;
  const run = [loop[starts[0]]];
  for (let i = starts[0]; on[i % n]; i++) run.push(loop[(i + 1) % n]);
  // one stretch, which reaches the mirror at its two ends and nowhere between
  if (starts.length > 1 || run.slice(1, -1).some((v) => planeDist(pl, f.verts[v]) * f.sym.side <= tol)) fail('form.err.bridge_mirror_shape');
  return run;
}

/**
 * Bridge two faces or two open loops (A, B: { face } | { edge }) with a tube of `segments` rows of faces.
 * The points of one loop meet the points of the other the shortest way, and `twist` turns that pairing by so many
 * points. With different numbers of edges the rows have the larger number of points, and the row at the smaller loop
 * has a triangle for each edge of difference, spread evenly round the tube. `blend` (0–1) bends the rows so that the
 * tube leaves each opening straight on, along that opening's normal, before it curves across (from 2 rows up): outwards,
 * or inwards from both where each has the other behind it and they face 60° apart or more (a tube through the body).
 * With symmetry it keeps to its side of the mirror. Two openings on the mirror (a hole across it, a face with an edge
 * on it) are joined half to half, from the mirror back to it, and the mirror makes the other half: Twist is refused
 * there, and so are a hole across the mirror with a partner that is not on it and a tube that would need a face in
 * the mirror itself. Elsewhere the pairing passes over joins that would run in the mirror.
 * A circular cage does the same in every sector (bridgeCircular), and is refused where that cannot be kept.
 */
export function bridge(form, A, B, { segments = 1, twist = 0, blend = 0 } = {}) {
  if (isCirc(form.sym)) return bridgeCircular(form, A, B, segments, twist, blend);
  const sel = { faces: [A.face, B.face].filter((x) => x !== undefined), edges: [A.edge, B.edge].filter((x) => x !== undefined) };
  return symEdit(form, sel, (f, s) => {
    let fi = 0, ei = 0;
    const take = (X) => (X.face !== undefined ? { face: s.faces[fi++] } : { edge: s.edges[ei++] });
    const a = take(A), b = take(B);
    const loopOf = (X) => (X.face !== undefined ? (f.faces[X.face] || fail('form.err.bridge_gone')) : boundaryLoop(f, X.edge));
    const la = [...loopOf(a)], lb = [...loopOf(b)];
    if (la.some((v) => lb.includes(v))) fail('form.err.bridge_share');
    const mirror = f.sym ? symPlane(f.sym) : null, seam = mirror ? 1e-6 * sizeOf(f) : 0;
    // both on the mirror: join their kept halves, chains from the mirror back to it (resym makes the other half)
    const ha = mirror && mirrorRun(f, la), hb = mirror && mirrorRun(f, lb);
    const half = !!(ha && hb);
    if (!half && mirror && [...la, ...lb].some((v) => planeDist(mirror, f.verts[v]) * f.sym.side < -seam)) fail('form.err.bridge_mirror');
    if (half && Math.round(twist)) fail('form.err.bridge_mirror_twist');
    // the one with more edges leads; both run the way a face filling them would, so the other is met backwards
    const pa = half ? ha : la, pb = half ? hb : lb;
    const [lead, met] = pb.length > pa.length ? [pb, pa] : [pa, pb];
    const n = lead.length - (half ? 1 : 0), m = met.length - (half ? 1 : 0);   // edges
    const back = half ? [...met].reverse() : null;   // a chain is met from the other end: the two ends on the mirror pair up
    let turn = 0;   // the point the other loop is counted from
    const at = (k) => (half ? back[k] : met[(k + turn) % m]);
    const along = (o, i) => (half ? (i * m) / n : ((((o - i) * m) / n) % m + m) % m);   // where the lead's point i lands, counted in the other's edges
    const onMet = (o, i) => { const u = along(o, i), k = Math.min(Math.floor(u), m - 1); return lerp(f.verts[at(k)], f.verts[at(k + 1)], u - k); };
    const meets = (o, i) => at(Math.floor(along(o, i) + 0.5));   // the point of the other loop it is joined to
    const segs = Math.max(1, Math.min(32, Math.round(segments)));
    let o = 0;
    if (!half) {
      // the shortest way: each turn of the leading loop and, with unequal counts, each point the other is counted from
      // (else where the triangles fall on it would hang on which of its edges was picked). A join that would run in the
      // mirror is passed over: its own mirror image lies on it, so that tube can't be built
      const onMirror = (p) => Math.abs(planeDist(mirror, p)) <= seam;
      const joinsInMirror = (k) => !!mirror && lead.some((v, i) => onMirror(f.verts[v]) && onMirror(f.verts[meets(k, i)]));
      let bd = Infinity, bt = 0;
      for (let t = 0; t < (n === m ? 1 : m); t++) {
        turn = t;
        let td = Infinity, tk = 0;
        for (let k = 0; k < n; k++) {
          if (joinsInMirror(k)) continue;
          let d = 0;
          for (let i = 0; i < n; i++) d += V.len(V.sub(f.verts[lead[i]], f.verts[meets(k, i)])) ** 2;
          if (d < td) { td = d; tk = k; }
        }
        if (td < bd * (1 - 1e-9)) { bd = td; bt = t; o = tk; }
      }
      turn = bt;
      o += Math.round(twist) || 0;
    }
    const bend = Math.max(0, Math.min(1, blend || 0));
    // an opening on the mirror is the whole of it, for its normal and centre: its chain and the chain's mirror image
    const ring = (x) => { const p = x.map((v) => f.verts[v]); return half ? [...p, ...p.slice(1, -1).reverse().map((q) => mirrorP(f.sym, q))] : p; };
    const rl = ring(lead), rm = ring(met);
    const across = V.norm(V.sub(avg(rm), avg(rl)));
    let nl = V.norm(newell(rl)), nm = V.norm(newell(rm));
    // through the body: each has the other behind it and they face well apart (much the same way arches over, tilted or not)
    const inward = V.dot(nl, across) < -1e-6 && -V.dot(nm, across) < -1e-6 && V.dot(nl, nm) < 0.5 + 1e-6;   // 60° counts
    if (inward) { nl = V.mul(nl, -1); nm = V.mul(nm, -1); }
    // only the kept side outlives resym: with symmetry a handle stops short of the mirror, and one that starts on it stays in it
    const handle = (p, dir, h, other) => {
      if (inward) h = Math.min(h, Math.max(0, V.dot(dir, V.sub(other, p))));   // no deeper than the other end lies
      if (!mirror) return comb([[1, p], [h, dir]]);
      const d = planeDist(mirror, p) * f.sym.side, toward = -V.dot(dir, mirror.n) * f.sym.side;
      if (Math.abs(d) <= seam) return comb([[1, p], [h, V.norm(V.sub(dir, V.mul(mirror.n, V.dot(dir, mirror.n))))]]);
      return comb([[1, p], [toward > 1e-9 ? Math.min(h, (0.9 * Math.max(0, d)) / toward) : h, dir]]);
    };
    const gone = new Set([a.face, b.face].filter((x) => x !== undefined));
    f.faces = f.faces.filter((_, i) => !gone.has(i));
    const rows = [lead];
    const wm = weightMap(f);
    // a new point weighs what the two points it lies between weigh, on average
    for (let r = 1; r < segs; r++) rows.push(lead.map((v, i) => { giveWeight(f, f.verts.length, meanWeight(wm, [v, meets(o, i)])); f.verts.push(tubePoint(f.verts[v], onMet(o, i), nl, nm, r / segs, bend, handle)); return f.verts.length - 1; }));
    for (let r = 0; r + 1 < segs; r++) for (let i = 0; i < n; i++) {
      const i1 = (i + 1) % lead.length;   // a closed loop wraps round; a chain has one point more than edges
      f.faces.push([rows[r][i], rows[r][i1], rows[r + 1][i1], rows[r + 1][i]]);
    }
    // the last row reaches the other loop's own points: a triangle where two neighbours meet the same one
    const last = rows[segs - 1];
    for (let i = 0; i < n; i++) {
      const i1 = (i + 1) % lead.length, p = meets(o, i), q = meets(o, i1);
      f.faces.push(p === q ? [last[i], last[i1], p] : [last[i], last[i1], q, p]);
    }
    // resym drops a face that lies in the mirror, and its image with it: a tube that needs one would pinch the cage there
    if (mirror && f.faces.slice(-segs * n).some((g) => planeDist(mirror, avg(g.map((v) => f.verts[v]))) * f.sym.side <= seam)) fail('form.err.bridge_mirror_face');
    return compact(f);
  });
}

/** Weld vertices into one at their centre (faces that collapse are dropped). */
export function weld(form, ids) {
  if (isCirc(form.sym)) return weldCircular(form, ids);
  return symEdit(form, { verts: ids }, (f, sel) => {
    const vs = [...new Set(sel.verts)].filter((v) => f.verts[v]);
    if (vs.length < 2) fail('form.err.pick_weld');
    const keep = vs[0];
    const wm = weightMap(f), mw = meanWeight(wm, vs);
    if (f.weights || mw !== 1) f.weights = [...wm.set(keep, mw)];
    f.verts[keep] = avg(vs.map((v) => f.verts[v]));
    const to = (v) => (vs.includes(v) ? keep : v);
    f.faces = f.faces.map((g) => { const h = g.map(to); return h.filter((v, k) => v !== h[(k + 1) % h.length]); }).filter((g) => g.length >= 3);
    f.creases = f.creases.map(([a, b, w]) => [to(a), to(b), w]).filter(([a, b]) => a !== b);
    f.corners = f.corners.map(to);
    return compact(f);
  });
}

/** Set crease weight on edges (w = SHARP: fully sharp; 0 removes). */
export function crease(form, keys, w = SHARP) {
  if (!(w >= 0 && w <= SHARP)) fail('form.err.crease_weight', { max: SHARP });
  return symEdit(form, { edges: keys }, (f, sel) => {
    const t = topo(meshOf(f));
    const set = new Set(sel.edges.filter((k) => t.E.has(k)));
    if (!set.size) fail('form.err.pick_crease');
    f.creases = f.creases.filter(([a, b]) => !set.has(ek(a, b)));
    if (w > 0) for (const k of set) { const [a, b] = keyPair(k); f.creases.push([a, b, w]); }
    return f;
  });
}
export const uncrease = (form, keys) => crease(form, keys, 0);
/**
 * Set the weight of cage points (MW.1632): how hard each pulls the smooth sheet, next to its neighbours (1 = as
 * before, which removes it from the list). Symmetric and circular cages set the images too.
 */
export function setWeights(form, ids, w) {
  if (!okWeight(w)) fail('form.err.point_weight', { min: MIN_WEIGHT, max: MAX_WEIGHT });
  return symEdit(form, { verts: ids }, (f, sel) => {
    const set = sel.verts.filter((v) => f.verts[v]);
    if (!set.length) fail('form.err.pick_weight');
    const map = weightMap(f);
    for (const v of set) map.set(v, w);
    f.weights = [...map];
    return f;
  });
}
/** Mark or clear sharp (corner) vertices. */
export function setCorners(form, ids, on = true) {
  return symEdit(form, { verts: ids }, (f, sel) => {
    const s = new Set(f.corners);
    for (const v of sel.verts) if (f.verts[v]) { if (on) s.add(v); else s.delete(v); }
    f.corners = [...s];
    return f;
  });
}

/** Flatten vertices onto a plane (default: the least-squares plane through them). */
export function flatten(form, sel, pl = null) {
  const ids = selVerts(form, sel);
  if (ids.length < 3 && !pl) fail('form.err.pick_flatten');
  let o, n;
  if (pl) { o = pl.o; n = V.norm(pl.n); } else { o = avg(ids.map((v) => form.verts[v])); n = bestNormal(ids.map((v) => V.sub(form.verts[v], o))); }
  const f = clone(form);
  if (isCirc(form.sym)) {
    const c = circular(form), src = c.sources(ids), done = new Set();
    for (const v of ids) {
      const s = src[v];
      if (done.has(s)) continue;
      done.add(s);
      const p = form.verts[s];
      const q = c.settle(s, V.sub(p, V.mul(n, V.dot(V.sub(p, o), n))));
      c.moves.forEach((g, i) => { const w = c.perm[i][s]; if (w >= 0) f.verts[w] = g.point(q); });
    }
    return f;
  }
  const pt = form.sym ? partners(form) : null;
  const todo = new Set(ids);
  if (pt) for (const v of ids) if (pt[v] >= 0) todo.add(pt[v]);
  for (const v of todo) {
    const isMirror = pt && !ids.includes(v);
    const oo = isMirror ? mirrorP(form.sym, o) : o;
    const nn = isMirror ? mirrorP({ ...form.sym, at: 0 }, n) : n;
    const p = form.verts[v];
    f.verts[v] = V.sub(p, V.mul(nn, V.dot(V.sub(p, oo), nn)));
  }
  return f;
}
/** Smallest-variance direction of centred points (Jacobi eigen-solve of the 3×3 covariance). */
export function bestNormal(pts) {
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of pts) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[i][j] += p[i] * p[j];
  const Vm = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) off += A[p][q] ** 2;
    if (off < 1e-30) break;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
      if (Math.abs(A[p][q]) < 1e-300) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const tt = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(tt * tt + 1), s = tt * c;
      for (let k = 0; k < 3; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
      for (let k = 0; k < 3; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = Vm[k][p], vkq = Vm[k][q]; Vm[k][p] = c * vkp - s * vkq; Vm[k][q] = s * vkp + c * vkq; }
    }
  }
  let mi = 0;
  for (let i = 1; i < 3; i++) if (A[i][i] < A[mi][mi]) mi = i;
  return V.norm([Vm[0][mi], Vm[1][mi], Vm[2][mi]]);
}

// ---------------------------------------------------------------- a cage from a closed outline (MW.1257)

const cross2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const angleAt = (a, b, c) => Math.atan2(Math.abs(cross2(b, a, c)), (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1]));   // at b
const sizeOfPts = (pts) => pts.reduce((m, p) => Math.max(m, Math.hypot(...V.sub(p, pts[0]))), 0);

export const OUTLINE_MAX = 128;   // most points around a rim made from an outline

/** The corners of a closed polyline: the points where it turns by more than `deg` degrees (indices). */
export function outlineCorners(pts3, deg = 10) {
  const n = pts3.length, out = [], min = 1e-9 * Math.max(1, sizeOfPts(pts3));
  const step = (i, d) => { for (let k = 1; k < n; k++) { const q = pts3[((i + d * k) % n + n) % n]; if (V.len(V.sub(q, pts3[i])) > min) return q; } return pts3[i]; };
  pts3.forEach((p, i) => {
    if (V.len(V.sub(p, pts3[(i + n - 1) % n])) <= min) return;   // a doubled point counts once
    const u = V.sub(p, step(i, -1)), v = V.sub(step(i, 1), p);
    if (Math.atan2(V.len(V.cross(u, v)), V.dot(u, v)) > deg * Math.PI / 180) out.push(i);
  });
  return out;
}

/** Join polylines (edges of a body) end to end → { loops: [pts…] (closed, last point not repeated), open: true when a piece does not close }. */
export function chainLoops(lines, tol = null) {
  const all = lines.flat();
  const eps = tol ?? 1e-6 * Math.max(1, all.length ? sizeOfPts(all) : 1);
  const same = (p, q) => V.len(V.sub(p, q)) <= eps;
  const left = lines.filter((l) => l.length >= 2).map((l) => [...l]);
  const loops = [];
  let open = false;
  while (left.length) {
    const loop = left.shift();
    while (!same(loop[0], loop[loop.length - 1])) {
      const end = loop[loop.length - 1];
      const i = left.findIndex((l) => same(l[0], end) || same(l[l.length - 1], end));
      if (i < 0) break;
      const l = left.splice(i, 1)[0];
      if (!same(l[0], end)) l.reverse();
      loop.push(...l.slice(1));
    }
    if (same(loop[0], loop[loop.length - 1]) && loop.length > 3) loops.push(loop.slice(0, -1));
    else open = true;
  }
  return { loops, open };
}

/** Does the closed 2D polygon cross or touch itself? */
function selfCrosses(P, eps) {
  const n = P.length;
  const on = (a, b, p) => Math.min(a[0], b[0]) - eps <= p[0] && p[0] <= Math.max(a[0], b[0]) + eps && Math.min(a[1], b[1]) - eps <= p[1] && p[1] <= Math.max(a[1], b[1]) + eps;
  const side = (a, b, p) => { const c = cross2(a, b, p), l = Math.hypot(b[0] - a[0], b[1] - a[1]); return Math.abs(c) <= eps * l ? 0 : Math.sign(c); };
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], c = P[(i + 2) % n];
    if (side(a, b, c) === 0 && (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1]) > 0) return true;   // doubles back
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const d = P[j], e = P[(j + 1) % n];
      if (Math.max(a[0], b[0]) < Math.min(d[0], e[0]) - eps || Math.max(d[0], e[0]) < Math.min(a[0], b[0]) - eps || Math.max(a[1], b[1]) < Math.min(d[1], e[1]) - eps || Math.max(d[1], e[1]) < Math.min(a[1], b[1]) - eps) continue;
      const s1 = side(a, b, d), s2 = side(a, b, e), s3 = side(d, e, a), s4 = side(d, e, b);
      if (s1 * s2 < 0 && s3 * s4 < 0) return true;
      if ((!s1 && on(a, b, d)) || (!s2 && on(a, b, e)) || (!s3 && on(d, e, a)) || (!s4 && on(d, e, b))) return true;
    }
  }
  return false;
}

/** `count` points along the closed 2D polyline by arc length, the corner points kept exactly. → { pts, sharp: [bool] } */
function resample(P, corners, count) {
  const n = P.length;
  const stops = corners.length ? corners : [0];
  const spans = stops.map((from, k) => {
    const to = stops[(k + 1) % stops.length];
    const line = [P[from]];
    let i = from;
    do { i = (i + 1) % n; line.push(P[i]); } while (i !== to);
    let len = 0;
    const at = line.map((p, q) => (len += q ? Math.hypot(p[0] - line[q - 1][0], p[1] - line[q - 1][1]) : 0));
    return { line, at, len, parts: 1 };
  });
  for (let left = count - spans.length; left > 0; left--) spans.reduce((a, b) => (b.len / b.parts > a.len / a.parts * (1 + 1e-9) ? b : a)).parts++;
  const pts = [], sharp = [];
  for (const s of spans) {
    for (let k = 0, q = 0; k < s.parts; k++) {
      const d = s.len * k / s.parts;
      while (q + 2 < s.at.length && s.at[q + 1] < d) q++;
      const u = s.at[q + 1] > s.at[q] ? (d - s.at[q]) / (s.at[q + 1] - s.at[q]) : 0;
      pts.push(k ? [s.line[q][0] + (s.line[q + 1][0] - s.line[q][0]) * u, s.line[q][1] + (s.line[q + 1][1] - s.line[q][1]) * u] : [...s.line[0]]);
      sharp.push(!k && corners.length > 0);
    }
  }
  return { pts, sharp };
}

/** Is the counter-clockwise ring of indices a convex face with no angle flatter than `flat` degrees? → its worst angle from a right angle, else null. */
function faceShape(P, ids, flat) {
  let worst = 0;
  for (let k = 0; k < ids.length; k++) {
    const a = P[ids[(k + ids.length - 1) % ids.length]], b = P[ids[k]], c = P[ids[(k + 1) % ids.length]];
    if (cross2(a, b, c) <= 0) return null;
    const ang = angleAt(a, b, c);
    if (ang > flat * Math.PI / 180) return null;
    worst = Math.max(worst, Math.abs(ang - Math.PI / 2));
  }
  return worst;
}

/**
 * Fill a simple counter-clockwise polygon (at most OUTLINE_MAX points) with faces on its own points only: of all the ways
 * to cut it into convex quads and triangles, the one with the fewest triangles, then the squarest faces (found by
 * working up from short diagonals). A small convex polygon whose every point is a turn stays one face.
 */
function fillPolygon(P, size) {
  const n = P.length, eps = 1e-10 * size * size;
  if (n <= 8 && faceShape(P, [...P.keys()], 165) !== null) return [[...P.keys()]];
  // may two points be joined: a side of the polygon, or a diagonal that runs inside it
  const join = Array.from({ length: n }, () => new Array(n).fill(false));
  const inside = (p) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < (P[j][0] - P[i][0]) * (p[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i + 1 || (i === 0 && j === n - 1)) { join[i][j] = true; continue; }
    const a = P[i], b = P[j];
    let ok = inside([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    for (let k = 0; ok && k < n; k++) {
      const c = P[k], d = P[(k + 1) % n];
      if (k !== i && k !== j && Math.abs(cross2(a, b, c)) <= eps && (c[0] - a[0]) * (c[0] - b[0]) + (c[1] - a[1]) * (c[1] - b[1]) <= 0) ok = false;   // passes through a point
      else if (cross2(a, b, c) * cross2(a, b, d) < 0 && cross2(c, d, a) * cross2(c, d, b) < 0) ok = false;
    }
    join[i][j] = ok;
  }
  const best = Array.from({ length: n }, () => new Array(n).fill(0)), how = Array.from({ length: n }, () => new Array(n).fill(null));
  for (let span = 2; span < n; span++) {
    for (let i = 0, j = span; j < n; i++, j++) {
      best[i][j] = Infinity;
      if (!join[i][j]) continue;
      for (let k = i + 1; k < j; k++) {
        if (!join[i][k] || !(best[i][k] < best[i][j])) continue;
        const a = P[i], b = P[k];
        if (join[k][j] && cross2(a, b, P[j]) > eps) {   // a triangle on this diagonal
          const s = best[i][k] + best[k][j] + 100 + 1 - Math.min(angleAt(P[j], a, b), angleAt(a, b, P[j]), angleAt(b, P[j], a)) / (Math.PI / 3);
          if (s < best[i][j]) { best[i][j] = s; how[i][j] = [i, k, j]; }
        }
        for (let l = k + 1; l < j; l++) {   // a quad
          if (!join[k][l] || !join[l][j] || !(best[i][k] + best[k][l] + best[l][j] + 1 < best[i][j])) continue;
          const worst = faceShape(P, [i, k, l, j], 170);
          if (worst === null) continue;
          const s = best[i][k] + best[k][l] + best[l][j] + 1 + (worst / (Math.PI / 2)) ** 2;
          if (s < best[i][j]) { best[i][j] = s; how[i][j] = [i, k, l, j]; }
        }
      }
    }
  }
  const faces = [], todo = [[0, n - 1]];
  while (todo.length) {
    const [i, j] = todo.pop();
    if (j - i < 2) continue;
    const f = how[i][j];
    if (!f) fail('form.err.outline_cross');
    faces.push(f);
    for (let k = 0; k + 1 < f.length; k++) todo.push([f[k], f[k + 1]]);
  }
  return faces;
}

/**
 * A cage standing on a closed outline. pts3 = the outline as a closed polyline on its plane (the last point not
 * repeated), normal = that plane's normal (else taken from the points); the rim gets `around` points (even, at least 4
 * and at least the number of corners, every corner kept) and is swept `height` along the normal in `layers` steps.
 * corners = indices into pts3 (null: found by the turn of the line). closed: both ends filled. sharp: the upright edges
 * at the corners and both rims creased. The faces point outward whichever way the outline runs.
 */
export function fromOutline(pts3, { height, layers = 1, around = null, closed = true, sharp = false, corners = null, normal = null } = {}) {
  if (!Array.isArray(pts3) || pts3.length < 3 || pts3.length > MAX_VERTS || !pts3.every((p) => Array.isArray(p) && p.length === 3 && p.every((x) => Number.isFinite(x)))) fail('form.err.outline_few');
  const size = Math.max(1e-9, sizeOfPts(pts3));
  const isCorner = new Set(corners ?? outlineCorners(pts3));
  const pts = [], keep = new Set();
  pts3.forEach((p, i) => {
    if (!pts.length || V.len(V.sub(p, pts[pts.length - 1])) > 1e-9 * size) pts.push(p);
    if (isCorner.has(i)) keep.add(pts.length - 1);
  });
  while (pts.length > 1 && V.len(V.sub(pts[0], pts[pts.length - 1])) <= 1e-9 * size) { if (keep.delete(pts.length - 1)) keep.add(0); pts.pop(); }
  if (pts.length < 3) fail('form.err.outline_few');
  if (!Number.isFinite(height) || Math.abs(height) < 1e-6 * Math.max(1, size) || Math.abs(height) > 1e5) fail('form.err.outline_height');
  const mid = avg(pts);
  const nrm = V.norm(normal ?? bestNormal(pts.map((p) => V.sub(p, mid))));
  if (pts.some((p) => Math.abs(V.dot(V.sub(p, mid), nrm)) > 1e-5 * Math.max(1, size))) fail('form.err.outline_flat');
  const frame = V.frameFor(nrm, mid);
  let flat = pts.map((p) => V.toPlane(frame, p));
  if (selfCrosses(flat, 1e-9 * size)) fail('form.err.outline_cross');
  let kept = [...keep].sort((a, b) => a - b);
  let area = 0;
  flat.forEach((a, i) => { const b = flat[(i + 1) % flat.length]; area += a[0] * b[1] - a[1] * b[0]; });
  if (Math.abs(area) <= 1e-9 * size * size) fail('form.err.outline_cross');
  if (area < 0) {   // run counter-clockwise about the normal, starting at the same point
    const n = flat.length;
    flat = [flat[0], ...flat.slice(1).reverse()];
    kept = kept.map((i) => (n - i) % n).sort((a, b) => a - b);
  }
  if (kept.length > OUTLINE_MAX) fail('form.err.outline_corners', { n: OUTLINE_MAX });
  let count = Math.round(Number.isFinite(around) && around > 0 ? around : Math.max(12, kept.length));
  count = Math.max(4, kept.length, Math.min(OUTLINE_MAX, count));
  count += count % 2;
  const m = Math.max(1, Math.min(64, Math.round(layers) || 1));
  if (count * (m + 1) > MAX_VERTS) fail('form.file.max_verts', { n: MAX_VERTS });
  const rim = resample(flat, kept, count);
  if (selfCrosses(rim.pts, 1e-9 * size)) fail('form.err.outline_coarse');
  const start = height < 0 ? height : 0;
  const verts = [], faces = [], creases = [];
  for (let j = 0; j <= m; j++) {
    const up = V.mul(nrm, start + Math.abs(height) * j / m);
    for (const p of rim.pts) verts.push(V.add(V.toWorld(frame, p[0], p[1]), up));
  }
  const id = (i, j) => j * count + (i % count);
  for (let j = 0; j < m; j++) for (let i = 0; i < count; i++) faces.push([id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]);
  if (closed) {
    for (const f of fillPolygon(rim.pts, size)) {
      faces.push([...f].reverse().map((i) => id(i, 0)));
      faces.push(f.map((i) => id(i, m)));
    }
  }
  if (sharp) {
    for (let i = 0; i < count; i++) {
      creases.push([id(i, 0), id(i + 1, 0), SHARP], [id(i, m), id(i + 1, m), SHARP]);
      if (rim.sharp[i]) for (let j = 0; j < m; j++) creases.push([id(i, j), id(i, j + 1), SHARP]);
    }
  }
  return checked({ ...emptyForm(), verts, faces, creases: creases.map(([a, b, w]) => [Math.min(a, b), Math.max(a, b), w]) });
}

// ---------------------------------------------------------------- reading untrusted data

const num = (v, lim = 1e6) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= lim;

/** Check a form from a file, the clipboard or a part feature; returns a clean copy or throws Error with a plain message. */
export function readForm(raw) {
  let j = raw;
  if (typeof raw === 'string') { try { j = JSON.parse(raw); } catch { fail('form.file.not_json'); } }
  if (!j || typeof j !== 'object' || j.format !== FORMAT) fail('form.file.not_form');
  if (!Number.isInteger(j.version) || j.version < 1) fail('form.file.no_version');
  if (j.version > VERSION) fail('form.file.newer', { v: j.version, mine: VERSION });
  if (!Array.isArray(j.verts) || j.verts.length > MAX_VERTS) fail('form.file.max_verts', { n: MAX_VERTS });
  if (!Array.isArray(j.faces) || j.faces.length > MAX_FACES) fail('form.file.max_faces', { n: MAX_FACES });
  const verts = j.verts.map((p) => { if (!Array.isArray(p) || p.length !== 3 || !p.every((x) => num(x))) fail('form.file.vertex'); return [...p]; });
  const nv = verts.length;
  const vid = (v) => Number.isInteger(v) && v >= 0 && v < nv;
  const faces = j.faces.map((f) => { if (!Array.isArray(f) || f.length < 3 || f.length > 64 || !f.every(vid) || new Set(f).size !== f.length) fail('form.file.face'); return [...f]; });
  const f = { ...emptyForm(), verts, faces };
  checked(f);
  const edges = new Set();
  faces.forEach((g) => g.forEach((v, k) => edges.add(ek(v, g[(k + 1) % g.length]))));
  if (j.creases !== undefined) {
    if (!Array.isArray(j.creases) || j.creases.length > 4 * MAX_FACES) fail('form.file.creases');
    f.creases = dedupeCreases(j.creases.map((c) => {
      if (!Array.isArray(c) || c.length !== 3 || !vid(c[0]) || !vid(c[1]) || !edges.has(ek(c[0], c[1])) || !(typeof c[2] === 'number' && c[2] > 0 && c[2] <= SHARP)) fail('form.file.crease');
      return [c[0], c[1], c[2]];
    }));
  }
  if (j.corners !== undefined) {
    if (!Array.isArray(j.corners) || j.corners.length > nv || !j.corners.every(vid)) fail('form.file.corners');
    f.corners = [...new Set(j.corners)];
  }
  if (j.weights !== undefined) {
    if (!Array.isArray(j.weights) || j.weights.length > nv) fail('form.file.weights');
    const seen = new Set();
    f.weights = j.weights.map((c) => {
      if (!Array.isArray(c) || c.length !== 2 || !vid(c[0]) || seen.has(c[0]) || !okWeight(c[1])) fail('form.file.weights');
      seen.add(c[0]);
      return [c[0], c[1]];
    });
  }
  if (j.sym !== undefined && j.sym !== null) {
    const s = j.sym;
    if (!s || ![1, -1].includes(s.side ?? 1)) fail('form.file.symmetry');
    if (s.kind !== undefined) {
      f.sym = readCircular(s);
      f.version = 3;
    } else if (s.origin === undefined && s.normal === undefined) {
      if (!(s.axis in AXES) || !num(s.at)) fail('form.file.symmetry');
      f.sym = { axis: s.axis, at: s.at, side: s.side ?? 1 };
    } else {
      const vec = (p) => Array.isArray(p) && p.length === 3 && p.every((x) => num(x));
      if (!vec(s.origin) || !vec(s.normal) || Math.abs(Math.hypot(...s.normal) - 1) > 1e-9) fail('form.file.symmetry');
      f.sym = { origin: [...s.origin], normal: [...s.normal], side: s.side ?? 1 };
      if (s.ref !== undefined) {
        if (!s.ref || s.ref.kind !== 'ref' || typeof s.ref.feature !== 'string' || !s.ref.feature || s.ref.feature.length > 80) fail('form.file.symmetry');
        f.sym.ref = { kind: 'ref', feature: s.ref.feature };
      }
      f.version = 2;
    }
  }
  return stamp(f);
}

export const toJSON = (form) => JSON.stringify(form);
/** A part file with a form mirrored about a plane that is not a plain axis plane: it says a newer file version. */
export const usesPlaneSym = (part) => part.features.some((f) => f.type === 'form' && !!f.cage?.sym?.origin) || !!part.studies?.form?.cage?.sym?.origin;
/** A part file with weighted cage points (MW.1632): an older PartCraft would draw them unweighted, so it says the file is newer. */
export const usesFormWeights = (part) => part.features.some((f) => f.type === 'form' && !!f.cage?.weights?.length) || !!part.studies?.form?.cage?.weights?.length;
