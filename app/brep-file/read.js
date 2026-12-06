/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: cc-brep is a standalone library; its errors and notes are codes (the app words them). */
/**
 * read.js — cc-brep: OpenCASCADE's text B-rep (.brep, "CASCADE Topology V1 / V2 / V3") to triangles (0.13 MW.3). Written from the
 * published "BRep Format" specification of the format (the overview document on dev.opencascade.org) and nothing else: no
 * OpenCASCADE source code read, OpenCASCADE only a black-box oracle in the tests (tools/partcraft-test/test-brep-file.mjs), the way
 * cc-step does it (../step/read.js). DOM-free; untrusted input (sizes capped, every number, index and count checked, a cut-off file
 * reads what it can or says why).
 *
 *   readBrep(bytes, { tol }) → the same shape readStep (../step/read.js) returns, so Open, the imported-solid feature and exact STEP
 *   export work unchanged: {
 *     schema: 'BREP', schemaName: 'CASCADE Topology V3', version (1 | 2 | 3), unitMm: 1, angle: 1, tol, size,
 *     solids: [{ name, kind: 'brep' | 'surface', positions: Float64Array, indices: Uint32Array, triFace: Uint32Array (each triangle's
 *               face, 0-based in the solid), surfs: per face its exact surface when it is an elementary one else null, faces,
 *               failedFaces, solid (a number per solid), T (identity: the locations are applied) }],
 *     notes: [{ key, vars }], counts: { entities, solids, instances, faces, failedFaces, triangles } }
 *   Errors: Error with `code` (brep.err.*) and `vars`.
 *
 * What is read: locations (matrix and composition records), 2D curves, 3D curves (line, circle, ellipse, parabola and hyperbola
 * (not drawn: said), Bezier, B-spline (rational, periodic), trimmed, offset (not drawn: said)), surfaces (plane, cylinder, cone,
 * sphere, torus, linear extrusion, revolution, Bezier, B-spline (rational, periodic), rectangular trim, offset (moved along the normal)),
 * the polygons and triangulations (parsed and skipped, except that a face with a triangulation and no surface takes its triangles), and
 * the TShapes (vertex, edge, wire, face, shell, solid, compsolid, compound) with orientation and locations. The faces are made from
 * each edge's 3D curve (the pcurve and the surface when an edge has none) by the tessellator cc-step already has (../step/tess.js:
 * each edge once, shared by its two faces, so a closed shell stays closed).
 */
import * as G from '../step/geom.js';
import { edgePoints, faceTriangles } from '../step/tess.js';

export const MAX_BYTES = 300 * 1024 * 1024;
export const MAX_RECORDS = 8000000;
export const MAX_TRIANGLES = 8000000;
export const MAX_FACES = 400000;
const MAX_DEPTH = 64;

class BrepReadError extends Error { constructor(code, vars = {}) { super(code); this.code = code; this.vars = vars; } }
/** Tests set `debug.log` to see what a face threw (a face that throws counts as failed). */
export const debug = { log: null, face: null };
const fail = (code, vars) => { throw new BrepReadError(code, vars); };
class Cut extends Error { constructor(why) { super('cut: ' + why); this.cut = true; } }

const { sub, add, mul, dot, cross, len, norm } = G.V3;

// ---- 4 x 3 matrices (row-major [r00 r01 r02 t0, r10 r11 r12 t1, r20 r21 r22 t2]) -------------------------------------------------
const I3x4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mmul = (a, b) => {
  const o = new Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
  return o;
};
const minv = (m) => {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (!(Math.abs(det) > 1e-300)) return null;
  const r = [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det, (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det, (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det];
  const t = [m[3], m[7], m[11]];
  return [r[0], r[1], r[2], -(r[0] * t[0] + r[1] * t[1] + r[2] * t[2]), r[3], r[4], r[5], -(r[3] * t[0] + r[4] * t[1] + r[5] * t[2]), r[6], r[7], r[8], -(r[6] * t[0] + r[7] * t[1] + r[8] * t[2])];
};
const detOf = (m) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]);
const mpt = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
const mdir = (m, d) => { const v = [m[0] * d[0] + m[1] * d[1] + m[2] * d[2], m[4] * d[0] + m[5] * d[1] + m[6] * d[2], m[8] * d[0] + m[9] * d[1] + m[10] * d[2]]; const l = len(v); return l > 0 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
const mvec = (m, d) => [m[0] * d[0] + m[1] * d[1] + m[2] * d[2], m[4] * d[0] + m[5] * d[1] + m[6] * d[2], m[8] * d[0] + m[9] * d[1] + m[10] * d[2]];

// ---- the text ---------------------------------------------------------------------------------------------------------------
class Scan {
  constructor(s) { this.s = s; this.i = 0; this.n = s.length; }
  skip() { const s = this.s; let i = this.i; while (i < this.n && s.charCodeAt(i) <= 32) i++; this.i = i; }
  eof() { this.skip(); return this.i >= this.n; }
  tok() {
    this.skip();
    const s = this.s, a = this.i;
    if (a >= this.n) throw new Cut('end of file');
    let i = a; while (i < this.n && s.charCodeAt(i) > 32) i++;
    this.i = i;
    return s.slice(a, i);
  }
  peek() { const j = this.i; try { return this.tok(); } catch { return null; } finally { this.i = j; } }
  real() { const t = this.tok(), v = Number(t); if (!Number.isFinite(v)) throw new BrepReadError('brep.err.bad_file', { why: 'number ' + t.slice(0, 20) }); return v; }
  int() { const t = this.tok(), v = Number(t); if (!Number.isInteger(v) || Math.abs(v) > 2147483647) throw new BrepReadError('brep.err.bad_file', { why: 'integer ' + t.slice(0, 20) }); return v; }
  flag() { return this.int() !== 0; }
  p3() { return [this.real(), this.real(), this.real()]; }
  p2() { return [this.real(), this.real()]; }
  /** The tokens of the next line (blank lines skipped), nothing consumed. */
  peekLine() {
    const j = this.i;
    this.skip();
    const a = this.i;
    if (a >= this.n) { this.i = j; return []; }
    let e = this.s.indexOf('\n', a); if (e < 0) e = this.n;
    this.i = j;
    return this.s.slice(a, e).split(/\s+/).filter(Boolean);
  }
}
const count = (sc, max = MAX_RECORDS) => { const n = sc.int(); if (n < 0 || n > max) fail('brep.err.bad_file', { why: 'count ' + n }); return n; };

// ---- records ------------------------------------------------------------------------------------------------------------------
function readLocations(sc, locs) {
  const n = count(sc);
  for (let k = 0; k < n; k++) {
    const t = sc.int();
    if (t === 1) { const m = []; for (let r = 0; r < 12; r++) m.push(sc.real()); locs.push(m); }   // 3 rows of 4: the file's order is the matrix's own
    else if (t === 2) {
      let m = I3x4;
      for (let guard = 0; ; guard++) {
        const ix = sc.int();
        if (ix === 0) break;
        const pw = sc.int();
        if (guard > 10000 || ix < 1 || ix > locs.length || Math.abs(pw) > 1000) fail('brep.err.bad_file', { why: 'location' });
        let base = locs[ix - 1];
        if (pw < 0) { base = minv(base); if (!base) fail('brep.err.bad_file', { why: 'location' }); }
        for (let q = 0; q < Math.abs(pw); q++) m = mmul(m, base);
      }
      locs.push(m);
    } else fail('brep.err.bad_file', { why: 'location type ' + t });
  }
}

/** A weighted pole list: [[x, y, z]…] and weights (or null). */
function poles(sc, n, rational, dim) {
  const P = [], W = rational ? [] : null;
  for (let i = 0; i < n; i++) { P.push(dim === 3 ? sc.p3() : sc.p2()); if (rational) W.push(sc.real()); }
  return { P, W };
}
function knotPairs(sc, n) { const K = [], Mu = []; for (let i = 0; i < n; i++) { K.push(sc.real()); Mu.push(sc.int()); } return { K, Mu }; }

/** A 3D curve record (or 2D with dim 2), as plain data. */
function curveRec(sc, dim, depth = 0) {
  if (depth > MAX_DEPTH) fail('brep.err.bad_file', { why: 'depth' });
  const pt = () => (dim === 3 ? sc.p3() : sc.p2());
  const k = sc.int();
  switch (k) {
    case 1: return { k: 'line', p: pt(), d: pt() };
    case 2: return dim === 3 ? { k: 'circle', o: sc.p3(), n: sc.p3(), x: sc.p3(), y: sc.p3(), r: sc.real() } : { k: 'circle', o: sc.p2(), x: sc.p2(), y: sc.p2(), r: sc.real() };
    case 3: return dim === 3 ? { k: 'ellipse', o: sc.p3(), n: sc.p3(), x: sc.p3(), y: sc.p3(), a: sc.real(), b: sc.real() } : { k: 'ellipse', o: sc.p2(), x: sc.p2(), y: sc.p2(), a: sc.real(), b: sc.real() };
    case 4: return dim === 3 ? { k: 'parabola', o: sc.p3(), n: sc.p3(), x: sc.p3(), y: sc.p3(), f: sc.real() } : { k: 'parabola', o: sc.p2(), x: sc.p2(), y: sc.p2(), f: sc.real() };
    case 5: return dim === 3 ? { k: 'hyperbola', o: sc.p3(), n: sc.p3(), x: sc.p3(), y: sc.p3(), a: sc.real(), b: sc.real() } : { k: 'hyperbola', o: sc.p2(), x: sc.p2(), y: sc.p2(), a: sc.real(), b: sc.real() };
    case 6: {
      const rat = sc.flag(), deg = sc.int();
      if (deg < 1 || deg > 1000) fail('brep.err.bad_file', { why: 'degree' });
      return { k: 'bezier', deg, ...poles(sc, deg + 1, rat, dim) };
    }
    case 7: {
      const rat = sc.flag(), per = sc.flag(), deg = sc.int(), np = count(sc, 5000000), nk = count(sc, 5000000);
      if (deg < 1 || deg > 1000) fail('brep.err.bad_file', { why: 'degree' });
      const pl = poles(sc, np, rat, dim);
      return { k: 'bspline', deg, per, ...pl, ...knotPairs(sc, nk) };
    }
    case 8: { const a = sc.real(), b = sc.real(); return { k: 'trim', a, b, base: curveRec(sc, dim, depth + 1) }; }
    case 9: { const d = sc.real(); const dir = dim === 3 ? sc.p3() : null; return { k: 'offset', d, dir, base: curveRec(sc, dim, depth + 1) }; }
    default: fail('brep.err.bad_file', { why: 'curve type ' + k });
  }
  return null;
}
function surfaceRec(sc, depth = 0) {
  if (depth > MAX_DEPTH) fail('brep.err.bad_file', { why: 'depth' });
  const k = sc.int();
  switch (k) {
    case 1: return { k: 'plane', o: sc.p3(), z: sc.p3(), x: sc.p3(), y: sc.p3() };
    case 2: return { k: 'cylinder', o: sc.p3(), z: sc.p3(), x: sc.p3(), y: sc.p3(), r: sc.real() };
    case 3: return { k: 'cone', o: sc.p3(), z: sc.p3(), x: sc.p3(), y: sc.p3(), r: sc.real(), semi: sc.real() };
    case 4: return { k: 'sphere', o: sc.p3(), z: sc.p3(), x: sc.p3(), y: sc.p3(), r: sc.real() };
    case 5: return { k: 'torus', o: sc.p3(), z: sc.p3(), x: sc.p3(), y: sc.p3(), R: sc.real(), r: sc.real() };
    case 6: { const d = sc.p3(); return { k: 'extrusion', d, curve: curveRec(sc, 3, depth + 1) }; }
    case 7: { const o = sc.p3(), d = sc.p3(); return { k: 'revolution', o, d, curve: curveRec(sc, 3, depth + 1) }; }
    case 8: {
      const ru = sc.flag(), rv = sc.flag(), du = sc.int(), dv = sc.int();
      if (du < 1 || dv < 1 || du > 1000 || dv > 1000 || (du + 1) * (dv + 1) > 4000000) fail('brep.err.bad_file', { why: 'degree' });
      const P = [], W = ru || rv ? [] : null;
      for (let i = 0; i <= du; i++) { const row = [], wr = []; for (let j = 0; j <= dv; j++) { row.push(sc.p3()); if (ru || rv) wr.push(sc.real()); } P.push(row); if (W) W.push(wr); }
      return { k: 'bezier', du, dv, P, W };
    }
    case 9: {
      const ru = sc.flag(), rv = sc.flag(), pu = sc.flag(), pv = sc.flag(), du = sc.int(), dv = sc.int(), nu = count(sc, 100000), nv = count(sc, 100000), nku = count(sc, 5000000), nkv = count(sc, 5000000);
      if (du < 1 || dv < 1 || du > 1000 || dv > 1000 || nu * nv > 8000000) fail('brep.err.bad_file', { why: 'degree' });
      const P = [], W = ru || rv ? [] : null;
      for (let i = 0; i < nu; i++) { const row = [], wr = []; for (let j = 0; j < nv; j++) { row.push(sc.p3()); if (ru || rv) wr.push(sc.real()); } P.push(row); if (W) W.push(wr); }
      const ku = knotPairs(sc, nku), kv = knotPairs(sc, nkv);
      return { k: 'bspline', du, dv, pu, pv, P, W, ku, kv };
    }
    case 10: { const u0 = sc.real(), u1 = sc.real(), v0 = sc.real(), v1 = sc.real(); return { k: 'trim', u0, u1, v0, v1, base: surfaceRec(sc, depth + 1) }; }
    case 11: { const d = sc.real(); return { k: 'offset', d, base: surfaceRec(sc, depth + 1) }; }
    default: fail('brep.err.bad_file', { why: 'surface type ' + k });
  }
  return null;
}
function skipPolygon3D(sc) {
  const n = count(sc);
  for (let r = 0; r < n; r++) {
    const m = count(sc, 50000000), p = sc.flag();
    sc.real();
    for (let i = 0; i < 3 * m; i++) sc.real();
    if (p) for (let i = 0; i < m; i++) sc.real();
  }
  return n;
}
function skipPolygonsOnTri(sc) {
  const n = count(sc);
  for (let r = 0; r < n; r++) {
    const m = count(sc, 50000000);
    for (let i = 0; i < m; i++) sc.int();
    if (sc.tok() !== 'p') fail('brep.err.bad_file', { why: 'polygon on triangulation' });
    sc.real();
    const p = sc.flag();
    if (p) for (let i = 0; i < m; i++) sc.real();
  }
}
/** Triangulations: nodes (3D) and triangles, kept (a face with no surface takes its triangles). */
function readTriangulations(sc, version) {
  const n = count(sc), out = [];
  for (let r = 0; r < n; r++) {
    const nn = count(sc, 50000000), nt = count(sc, 50000000), uv = sc.flag();
    const nf = version >= 3 ? sc.flag() : false;
    sc.real();   // the deflection
    const P = new Float64Array(nn * 3);
    for (let i = 0; i < nn * 3; i++) P[i] = sc.real();
    if (uv) for (let i = 0; i < nn * 2; i++) sc.real();
    const T = new Uint32Array(nt * 3);
    for (let i = 0; i < nt * 3; i++) { const v = sc.int(); if (v < 1 || v > nn) fail('brep.err.bad_file', { why: 'triangle node' }); T[i] = v - 1; }
    if (nf) for (let i = 0; i < nn * 3; i++) sc.real();
    out.push({ P, T });
  }
  return out;
}

const TYPES = { Ve: 'vertex', Ed: 'edge', Wi: 'wire', Fa: 'face', Sh: 'shell', So: 'solid', CS: 'compsolid', Co: 'compound' };
/** "+12" "-3" "i5" "e7" → { ori, n }. */
function subRef(tok) {
  const c = tok[0];
  if (c !== '+' && c !== '-' && c !== 'i' && c !== 'e') fail('brep.err.bad_file', { why: 'orientation ' + tok.slice(0, 10) });
  const n = Number(tok.slice(1));
  if (!Number.isInteger(n)) fail('brep.err.bad_file', { why: 'shape number' });
  return { ori: c, n };
}
/** "4CN" (a pcurve number with its continuity run on) → { n, rest }. */
function fused(tok) {
  const m = /^(-?\d+)([A-Za-z]\w*)?$/.exec(tok);
  if (!m) fail('brep.err.bad_file', { why: 'edge record' });
  return { n: Number(m[1]), rest: m[2] || '' };
}
const looksReal = (t) => /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t);

function readEdge(sc, version) {
  const tol = sc.real(), samePar = sc.flag(), sameRange = sc.flag(), degen = sc.flag();
  const reps = [];
  for (let guard = 0; guard < 100000; guard++) {
    const t = sc.int();
    if (t === 0) break;
    if (t === 1) reps.push({ k: 1, curve: sc.int(), loc: sc.int(), a: sc.real(), b: sc.real() });
    else if (t === 2) {
      const r = { k: 2, c2: sc.int(), surf: sc.int(), loc: sc.int(), a: sc.real(), b: sc.real() };
      if (version >= 2) { const l = sc.peekLine(); if (l.length === 4 && l.every(looksReal) && !(l[0] === '6' && l.every((x) => /^\d+$/.test(x)))) for (let i = 0; i < 4; i++) sc.real(); }
      reps.push(r);
    } else if (t === 3) {
      const c1 = sc.int(), f = fused(sc.tok());
      let cont = f.rest;
      if (!cont) { const q = sc.peek(); if (q && /^(C[0-3N]|G[12])$/.test(q)) cont = sc.tok(); }
      const r = { k: 3, c2: c1, c2b: f.n, surf: sc.int(), loc: sc.int(), a: sc.real(), b: sc.real() };
      if (version >= 2) { const l = sc.peekLine(); if (l.length === 8 && l.every(looksReal)) for (let i = 0; i < 8; i++) sc.real(); else if (l.length === 4 && l.every(looksReal) && !(l[0] === '6' && l.every((x) => /^\d+$/.test(x)))) for (let i = 0; i < 4; i++) sc.real(); }
      reps.push(r);
    } else if (t === 4) { const q = sc.tok(); if (!/^(C[0-3N]|G[12])$/.test(q)) fail('brep.err.bad_file', { why: 'continuity' }); sc.int(); sc.int(); sc.int(); sc.int(); }
    else if (t === 5) { sc.int(); sc.int(); }
    else if (t === 6) { sc.int(); sc.int(); sc.int(); }
    else if (t === 7) { sc.int(); sc.int(); sc.int(); sc.int(); }
    else fail('brep.err.bad_file', { why: 'edge representation ' + t });
  }
  return { tol, samePar, sameRange, degen, reps };
}

// ---- the file -------------------------------------------------------------------------------------------------------------------
function parseFile(text, notes, note) {
  const sc = new Scan(text);
  // header: an optional content-type line, then the version line
  const head = text.slice(0, 400);
  const vm = /CASCADE Topology V(\d+)/.exec(head);
  if (!vm) fail('brep.err.not_brep');
  const version = Math.max(1, Math.min(3, Number(vm[1]) || 3));
  if (Number(vm[1]) > 3) note('brep.note.version', { v: vm[1] });
  sc.i = head.indexOf('\n', vm.index) < 0 ? vm.index + vm[0].length : head.indexOf('\n', vm.index);
  const F = { version, locs: [], c2: [], c3: [], surfs: [], tris: [], shapes: [], declared: 0, cut: false, final: null };
  let sections = 0;
  try {
    for (;;) {
      if (sc.eof()) break;
      const w = sc.tok();
      if (w === 'Locations') readLocations(sc, F.locs);
      else if (w === 'Curve2ds') { const n = count(sc); for (let i = 0; i < n; i++) F.c2.push(curveRec(sc, 2)); }
      else if (w === 'Curves') { const n = count(sc); for (let i = 0; i < n; i++) F.c3.push(curveRec(sc, 3)); }
      else if (w === 'Polygon3D') skipPolygon3D(sc);
      else if (w === 'PolygonOnTriangulations') skipPolygonsOnTri(sc);
      else if (w === 'Surfaces') { const n = count(sc); for (let i = 0; i < n; i++) F.surfs.push(surfaceRec(sc)); }
      else if (w === 'Triangulations') F.tris = readTriangulations(sc, version);
      else if (w === 'TShapes') { readShapes(sc, F, version); sections++; break; }
      else fail('brep.err.bad_file', { why: 'section ' + w.slice(0, 24) });
      sections++;
    }
  } catch (e) {
    if (!(e && e.cut) || !F.declared) { if (e && e.cut) fail('brep.err.cut_off'); throw e; }
    F.cut = true;
  }
  if (!F.declared) fail('brep.err.bad_file', { why: 'no TShapes' });
  return F;
}
function readShapes(sc, F, version) {
  const N = count(sc);
  F.declared = N;
  try {
    for (let r = 0; r < N; r++) {
      const ty = TYPES[sc.tok()];
      if (!ty) fail('brep.err.bad_file', { why: 'shape type' });
      const s = { ty, children: [], i: r };
      if (ty === 'vertex') {
        s.tol = sc.real(); s.p = sc.p3();
        for (let guard = 0; ; guard++) {   // representations: u, then 1 c3 | 2 c2 surf | 3 v surf, then the location; "0 0" ends
          const u = sc.real(), k = sc.int();
          if (k === 0) { if (u === 0) break; fail('brep.err.bad_file', { why: 'vertex' }); }
          if (guard > 100000) fail('brep.err.bad_file', { why: 'vertex' });
          if (k === 1) sc.int(); else if (k === 2) { sc.int(); sc.int(); } else if (k === 3) { sc.real(); sc.int(); } else fail('brep.err.bad_file', { why: 'vertex' });
          sc.int();
        }
      } else if (ty === 'edge') Object.assign(s, readEdge(sc, version));
      else if (ty === 'face') {
        s.nat = sc.flag(); s.tol = sc.real(); s.surf = sc.int(); s.loc = sc.int(); s.tri = 0;
        const q = sc.peek();
        if (q === '2') { sc.tok(); s.tri = sc.int(); }
      }
      const fl = sc.tok();
      if (!/^[01]{7}$/.test(fl)) fail('brep.err.bad_file', { why: 'flags' });
      for (let guard = 0; ; guard++) {
        const t = sc.tok();
        if (t === '*') break;
        const ref = subRef(t);
        ref.loc = sc.int();
        s.children.push(ref);
        if (guard > 50000000) fail('brep.err.bad_file', { why: 'children' });
      }
      F.shapes.push(s);
    }
    const t = sc.tok();
    F.final = subRef(t); F.final.loc = sc.int();
  } catch (e) {
    if (e && e.cut) { F.cut = true; return; }
    throw e;
  }
}

// ---- geometry -------------------------------------------------------------------------------------------------------------------
/** Knots of a periodic B-spline made ordinary: the poles wrapped round, the knots carried on by the period. */
function unperiodize(deg, P, W, K, Mu) {
  // a periodic B-spline's knots (u0 … un, the last one the first again a period on) carry N = pole count values once each, the
  // last knot not counted
  const flat = [];
  for (let i = 0; i + 1 < K.length; i++) for (let m = 0; m < Mu[i]; m++) flat.push(K[i]);
  const N = P.length;
  if (flat.length !== N || N < 2 || K.length < 2) return null;
  const T = K[K.length - 1] - K[0];
  if (!(T > 0)) return null;
  const ext = [];
  // the first pole's window begins at the last copy of the first knot (a double first knot: one place on)
  const sh = Math.max(0, Mu[0] - 1);
  for (let j = -deg; j <= N + deg; j++) { const jj = j + sh, w = ((jj % N) + N) % N, q = Math.floor(jj / N); ext.push(flat[w] + q * T); }
  const P2 = [], W2 = W ? [] : null;
  for (let i = 0; i < N + deg; i++) { P2.push(P[i % N]); if (W) W2.push(W[i % N]); }
  return { P: P2, W: W2, U: ext };
}

function sclOf(m) { return Math.cbrt(Math.abs(detOf(m))) || 1; }

function buildGeometry(F, notes, note) {
  const curveCache = new Map(), surfCache = new Map();
  const finite = (...v) => v.every((x) => Number.isFinite(x));

  /** A curve record placed by m → geom.js curve or null. */
  const mkCurve = (r, m, depth = 0) => {
    if (!r || depth > MAX_DEPTH) return null;
    const s = sclOf(m);
    const fr = (o, z, x, y) => {
      const X = mdir(m, x), Y = mdir(m, y), Z = z ? mdir(m, z) : null;
      if (!X || !Y) return null;
      return { o: mpt(m, o), x: X, y: Y, z: Z || cross(X, Y) };
    };
    try {
      switch (r.k) {
        case 'line': { const d = mdir(m, r.d); return d ? G.line(mpt(m, r.p), d) : null; }
        case 'circle': { const f = fr(r.o, r.n, r.x, r.y); return f && r.r > 0 ? G.circle(f, r.r * s) : null; }
        case 'ellipse': { const f = fr(r.o, r.n, r.x, r.y); return f && r.a > 0 && r.b > 0 ? G.ellipse(f, r.a * s, r.b * s) : null; }
        case 'bezier': {
          const p = r.deg, n = r.P.length;
          const U = [...Array(p + 1).fill(0), ...Array(p + 1).fill(1)];
          if (n !== p + 1) return null;
          return G.bsplineCurve(p, r.P.map((q) => mpt(m, q)), U, r.W, false);
        }
        case 'bspline': {
          let P = r.P.map((q) => mpt(m, q)), W = r.W, U;
          if (r.per) { const u = unperiodize(r.deg, P, W, r.K, r.Mu); if (!u) return null; P = u.P; W = u.W; U = u.U; }
          else {
            U = G.expandKnots(r.K, r.Mu);
            if (U.length !== P.length + r.deg + 1) return null;
          }
          if (W && !W.every((w) => Number.isFinite(w) && w > 0)) return null;
          return G.bsplineCurve(r.deg, P, U, W, false);
        }
        case 'trim': return mkCurve(r.base, m, depth + 1);
        default: return null;
      }
    } catch { return null; }
  };

  const mkSurface = (r, m, depth = 0) => {
    if (!r || depth > MAX_DEPTH) return null;
    const s = sclOf(m);
    const fr = () => {
      const X = mdir(m, r.x), Y = mdir(m, r.y), Z = mdir(m, r.z);
      if (!X || !Y || !Z) return null;
      return { o: mpt(m, r.o), x: X, y: Y, z: Z };
    };
    try {
      switch (r.k) {
        case 'plane': { const f = fr(); if (!f) return null; f.z = cross(f.x, f.y); return G.plane(f); }
        case 'cylinder': { const f = fr(); return f && r.r > 0 ? G.cylinder(f, r.r * s) : null; }
        case 'cone': { const f = fr(); return f && finite(r.r, r.semi) && Math.abs(r.semi) > 1e-12 && Math.abs(r.semi) < Math.PI / 2 ? G.cone(f, r.r * s, r.semi) : null; }
        case 'sphere': { const f = fr(); return f && r.r > 0 ? G.sphere(f, r.r * s) : null; }
        case 'torus': { const f = fr(); return f && r.R > 0 && r.r > 0 ? G.torus(f, r.R * s, r.r * s) : null; }
        case 'extrusion': {
          const c = mkCurve(r.curve, m, depth + 1), d = mdir(m, r.d);
          return c && d ? G.extrusion(c, d) : null;
        }
        case 'revolution': {
          const c = mkCurve(r.curve, m, depth + 1), d = mdir(m, r.d);
          return c && d ? G.revolution(c, mpt(m, r.o), d) : null;
        }
        case 'bezier': {
          const pu = r.du, pv = r.dv;
          const U = [...Array(pu + 1).fill(0), ...Array(pu + 1).fill(1)], V = [...Array(pv + 1).fill(0), ...Array(pv + 1).fill(1)];
          return G.bsplineSurface(pu, pv, r.P.map((row) => row.map((q) => mpt(m, q))), U, V, r.W, false, false);
        }
        case 'bspline': {
          let P = r.P.map((row) => row.map((q) => mpt(m, q))), W = r.W, U, V;
          if (r.pu) {   // periodic in u: wrap the rows
            const u = unperiodize(r.du, P.map((_, i) => i), null, r.ku.K, r.ku.Mu);
            if (!u) return null;
            const rows = P; P = u.P.map((i) => rows[i]); if (W) { const w0 = W; W = u.P.map((i) => w0[i]); }
            U = u.U;
          } else U = G.expandKnots(r.ku.K, r.ku.Mu);
          if (r.pv) {
            const v = unperiodize(r.dv, P[0].map((_, i) => i), null, r.kv.K, r.kv.Mu);
            if (!v) return null;
            P = P.map((row) => v.P.map((i) => row[i])); if (W) W = W.map((row) => v.P.map((i) => row[i]));
            V = v.U;
          } else V = G.expandKnots(r.kv.K, r.kv.Mu);
          if (U.length !== P.length + r.du + 1 || V.length !== P[0].length + r.dv + 1) return null;
          if (W && !W.every((row) => row.every((w) => Number.isFinite(w) && w > 0))) return null;
          return G.bsplineSurface(r.du, r.dv, P, U, V, W, false, false);
        }
        case 'trim': return mkSurface(r.base, m, depth + 1);
        case 'offset': { const b = mkSurface(r.base, m, depth + 1); return b && Number.isFinite(r.d) ? G.offset(b, r.d * s) : null; }
        default: return null;
      }
    } catch { return null; }
  };
  return {
    curve: (num, m) => {
      const key = num + ':' + m.id;
      if (curveCache.has(key)) return curveCache.get(key);
      const r = F.c3[num - 1];
      const c = r ? mkCurve(r, m.m) : null;
      if (r && !c) note('brep.note.unknown_curve', { type: r.k });
      curveCache.set(key, c); return c;
    },
    surface: (num, m) => {
      const key = num + ':' + m.id;
      if (surfCache.has(key)) return surfCache.get(key);
      const r = F.surfs[num - 1];
      const c = r ? mkSurface(r, m.m) : null;
      if (r && !c) note('brep.note.unknown_surface', { type: r.k });
      surfCache.set(key, c); return c;
    },
    /** A pcurve as a function t → [u, v] (the ones that matter: lines, circles, B-splines), or null. */
    pcurve: (num) => {
      const r = F.c2[num - 1];
      if (!r) return null;
      return mkPcurve(r);
    },
  };
}
/** A 2D curve record as { at(t) → [u, v] } (reuses the 3D builders with z = 0). */
function mkPcurve(r, depth = 0) {
  if (depth > MAX_DEPTH) return null;
  const up = (p) => [p[0], p[1], 0];
  try {
    let c = null;
    switch (r.k) {
      case 'line': { const d = r.d, l = Math.hypot(d[0], d[1]) || 1; c = G.line(up(r.p), [d[0] / l, d[1] / l, 0]); break; }
      case 'circle': c = G.circle({ o: up(r.o), x: [r.x[0], r.x[1], 0], y: [r.y[0], r.y[1], 0], z: [0, 0, 1] }, r.r); break;
      case 'ellipse': c = G.ellipse({ o: up(r.o), x: [r.x[0], r.x[1], 0], y: [r.y[0], r.y[1], 0], z: [0, 0, 1] }, r.a, r.b); break;
      case 'bezier': c = G.bsplineCurve(r.deg, r.P.map(up), [...Array(r.deg + 1).fill(0), ...Array(r.deg + 1).fill(1)], r.W, false); break;
      case 'bspline': { if (r.per) return null; const U = G.expandKnots(r.K, r.Mu); if (U.length !== r.P.length + r.deg + 1) return null; c = G.bsplineCurve(r.deg, r.P.map(up), U, r.W, false); break; }
      case 'trim': return mkPcurve(r.base, depth + 1);
      default: return null;
    }
    return c ? { at: (t) => { const p = c.at(t); return [p[0], p[1]]; } } : null;
  } catch { return null; }
}

// ---- the reader -------------------------------------------------------------------------------------------------------------------
export function readBrep(input, { tol = null } = {}) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length > MAX_BYTES) fail('brep.err.too_big', { mb: Math.round(MAX_BYTES / 1048576) });
  const notes = [];
  const note = (key, vars = {}) => { const n = notes.find((x) => x.key === key && (!vars.type || x.vars.type === vars.type)); if (n) n.vars.n = (n.vars.n || 1) + 1; else notes.push({ key, vars: { n: 1, ...vars } }); };
  let text = new TextDecoder('latin1').decode(bytes);   // the format is ASCII
  const F = parseFile(text, notes, note);
  text = '';
  if (F.cut) note('brep.note.cut_off');
  const geo = buildGeometry(F, notes, note);
  const shapes = F.shapes, NS = F.declared;
  const at = (n) => { const i = NS - n; return i >= 0 && i < shapes.length ? shapes[i] : null; };

  // ---- interned placements
  const interned = new Map();
  const place = (m) => { const key = m.map((v) => Math.abs(v) < 1e-14 ? 0 : Number(v.toPrecision(14))).join(','); let o = interned.get(key); if (!o) { o = { m, id: interned.size }; interned.set(key, o); } return o; };
  const IDENT = place(I3x4);
  const composed = new Map();
  const comp = (A, B) => { if (B.id === IDENT.id) return A; if (A.id === IDENT.id) return B; const k = A.id + ',' + B.id; let o = composed.get(k); if (!o) { o = place(mmul(A.m, B.m)); composed.set(k, o); } return o; };
  const locOf = (n) => (n > 0 && n <= F.locs.length ? place(F.locs[n - 1]) : IDENT);

  // ---- what to build: the faces, each with its placement and orientation, grouped by solid
  const groups = [];   // { kind, faces: [{ s, M, rev }] }
  let nFaces = 0;
  const addFace = (g, s, M, rev) => { nFaces++; if (nFaces > MAX_FACES) fail('brep.err.too_many_faces', { max: MAX_FACES }); g.faces.push({ s, M, rev }); };
  const walkFaces = (s, M, rev, g, depth) => {
    if (depth > MAX_DEPTH) return;
    for (const c of s.children) {
      const ch = at(c.n);
      if (!ch) continue;
      const r = rev !== (c.ori === '-');
      const Mc = comp(M, locOf(c.loc));
      if (ch.ty === 'face') addFace(g, ch, Mc, r);
      else if (ch.ty === 'shell') walkFaces(ch, Mc, r, g, depth + 1);
    }
  };
  const walk = (s, M, rev, depth, loose) => {
    if (depth > MAX_DEPTH) { note('brep.note.deep'); return; }
    if (s.ty === 'face') { addFace(loose(), s, M, rev); return; }
    if (s.ty === 'shell') { const g = loose(); walkFaces(s, M, rev, g, depth + 1); return; }
    if (s.ty === 'solid') {
      const g = { kind: 'brep', faces: [], id: s.i };
      groups.push(g);
      for (const c of s.children) {
        const ch = at(c.n);
        if (!ch) continue;
        const r = rev !== (c.ori === '-'), Mc = comp(M, locOf(c.loc));
        if (ch.ty === 'shell') walkFaces(ch, Mc, r, g, depth + 1);
        else if (ch.ty === 'face') addFace(g, ch, Mc, r);
      }
      return;
    }
    if (s.ty === 'compound' || s.ty === 'compsolid') {
      for (const c of s.children) {
        const ch = at(c.n);
        if (!ch) continue;
        walk(ch, comp(M, locOf(c.loc)), rev !== (c.ori === '-'), depth + 1, loose);
      }
    }
  };
  let looseGroup = null;
  const loose = () => { if (!looseGroup) { looseGroup = { kind: 'surface', faces: [], id: -1 }; groups.push(looseGroup); } return looseGroup; };
  const top = F.final ? at(F.final.n) : null;
  if (top && !F.cut) walk(top, locOf(F.final.loc), F.final.ori === '-', 0, loose);
  else {
    // a cut-off file has no top record: every face read so far, as one surface body
    if (F.cut) note('brep.note.no_top');
    for (const s of shapes) if (s.ty === 'face') addFace(loose(), s, IDENT, false);
  }

  // ---- edges: a vertex pair and 3D points, once per edge and placement
  const edgeInfo = new Map();
  const vertexOf = (es, Me, ori) => {
    for (const c of es.children) if (c.ori === ori) { const v = at(c.n); if (v && v.ty === 'vertex') return { p: mpt(comp(Me, locOf(c.loc)).m, v.p), id: v.i }; }
    return null;
  };
  /** An edge's first and last vertex: [{ p, id }, { p, id }] (the first is the FORWARD one, the last the REVERSED one). */
  const endsV = (es, Me) => {
    let a = vertexOf(es, Me, '+'), b = vertexOf(es, Me, '-');
    if (!a && b) a = b; if (!b && a) b = a;
    if (!a) { for (const c of es.children) { const v = at(c.n); if (v && v.ty === 'vertex') { a = b = { p: mpt(comp(Me, locOf(c.loc)).m, v.p), id: v.i }; break; } } }
    return a && b ? [a, b] : null;
  };
  const ends = (es, Me) => { const e = endsV(es, Me); return e ? [e[0].p, e[1].p] : null; };
  // the size of the model, from its vertices (the chord tolerance)
  let size = 0;
  if (tol === null) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    let n = 0;
    for (const g of groups) for (const f of g.faces) for (const wc of f.s.children) {
      const w = at(wc.n); if (!w || w.ty !== 'wire') continue;
      const Mw = comp(f.M, locOf(wc.loc));
      for (const ec of w.children) {
        const e = at(ec.n); if (!e || e.ty !== 'edge') continue;
        const ev = ends(e, comp(Mw, locOf(ec.loc)));
        if (ev) for (const p of ev) { n++; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } }
      }
    }
    if (!n) for (const s of shapes) if (s.ty === 'vertex') { n++; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], s.p[k]); hi[k] = Math.max(hi[k], s.p[k]); } }
    size = n > 1 ? Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) : 0;
    // a model with few vertices (a whole torus has one) takes its size from its round surfaces: only when the vertices say less than a radius
    for (const g of groups) for (const f of g.faces) { const r = F.surfs[f.s.surf - 1]; if (!r) continue; const rad = r.k === 'torus' ? r.R + r.r : r.k === 'sphere' || r.k === 'cylinder' || r.k === 'cone' ? r.r : 0; if (rad && size < rad) size = 2 * rad; }
    if (!(size > 0)) size = 100;
    tol = Math.max(size * 4e-4, 1e-4);
  }

  /** The edge's points from its first to its last vertex (null when it has no use as a boundary: degenerate or unreadable). */
  const edgePts = (es, Me, face, Mface) => {
    const key = es.i + ':' + Me.id;
    if (edgeInfo.has(key)) return edgeInfo.get(key);
    let out = null;
    if (!es.degen) {
      const ev = ends(es, Me);
      if (ev) {
        const [a, b] = ev;
        const rep = es.reps.find((r) => r.k === 1);
        let c = null;
        if (rep && rep.curve > 0) c = geo.curve(rep.curve, comp(Me, locOf(rep.loc)));
        if (c) { try { out = edgePoints(c, a, b, true, tol); } catch { out = null; } }
        if (!out && !c) {
          // no 3D curve: the pcurve on the face's surface
          const pr = face ? es.reps.find((r) => (r.k === 2 || r.k === 3) && r.surf === face.surf && locOf(r.loc).id === locOf(face.loc).id) : null;
          const S = pr && face ? geo.surface(face.surf, Mface) : null;
          const pc = pr ? geo.pcurve(pr.c2) : null;
          if (S && pc && Number.isFinite(pr.a) && Number.isFinite(pr.b)) {
            const slant = S.kind === 'cone' ? Math.cos(Math.atan(S.k)) : 1;
            const n = Math.max(2, Math.min(256, S.flat ? 2 : 48));
            out = [];
            for (let i = 0; i <= n; i++) { const q = pc.at(pr.a + (pr.b - pr.a) * i / n); out.push(S.at(q[0], q[1] * slant)); }
            out[0] = a; out[out.length - 1] = b;
            note('brep.note.pcurve_only');
          } else { out = [a, b]; note('brep.note.chord'); }
        } else if (!out) out = [a, b];
        if (out && len(sub(a, b)) <= tol * 1e-3 && out.length < 3) out = null;   // a closed edge that came out as one point: nothing
      }
    }
    edgeInfo.set(key, out);
    return out;
  };

  const exactSurf = (S) => {
    if (!S || !S.F) return null;
    const Fr = S.F, fin = (...a) => a.every((x) => Number.isFinite(x));
    if (S.kind === 'plane') return { type: 'plane', n: [...Fr.z], o: [...Fr.o] };
    if (S.kind === 'cylinder' && S.r > 0) return { type: 'cylinder', o: [...Fr.o], d: [...Fr.z], r: S.r };
    if (S.kind === 'cone' && fin(S.R, S.k) && Math.abs(S.k) > 1e-12) {
      const va = -S.R / S.k, apex = [Fr.o[0] + Fr.z[0] * va, Fr.o[1] + Fr.z[1] * va, Fr.o[2] + Fr.z[2] * va];
      return S.k > 0 ? { type: 'cone', o: apex, d: [...Fr.z], k: S.k } : { type: 'cone', o: apex, d: [-Fr.z[0], -Fr.z[1], -Fr.z[2]], k: -S.k };
    }
    if (S.kind === 'sphere' && S.r > 0) return { type: 'sphere', c: [...Fr.o], r: S.r };
    if (S.kind === 'torus' && S.R > 0 && S.r > 0) return { type: 'torus', c: [...Fr.o], d: [...Fr.z], R: S.R, r: S.r };
    return null;
  };

  const counts = { entities: F.shapes.length, solids: 0, instances: 0, faces: 0, failedFaces: 0, triangles: 0 };
  let lastSurf = null;
  /** Triangles of one face → appended to (pos, idx); false when it could not be made. */
  const buildFace = (f, pos, idx) => {
    lastSurf = null;
    const fs = f.s, Mf = f.M, Ms = comp(Mf, locOf(fs.loc));
    counts.faces++;
    const S = fs.surf > 0 ? geo.surface(fs.surf, Ms) : null;
    if (!S) {
      // no surface (or one we cannot make): the face's own triangulation, when it has one
      const tr = fs.tri > 0 ? F.tris[fs.tri - 1] : null;
      if (!tr || !tr.T.length) { if (fs.surf > 0) note('brep.note.face_failed'); return false; }
      const base = pos.length / 3, m = Ms.m;
      for (let i = 0; i < tr.P.length; i += 3) { const p = mpt(m, [tr.P[i], tr.P[i + 1], tr.P[i + 2]]); pos.push(p[0], p[1], p[2]); }
      for (let i = 0; i < tr.T.length; i += 3) f.rev ? idx.push(base + tr.T[i], base + tr.T[i + 2], base + tr.T[i + 1]) : idx.push(base + tr.T[i], base + tr.T[i + 1], base + tr.T[i + 2]);
      counts.triangles += tr.T.length / 3;
      if (counts.triangles > MAX_TRIANGLES) fail('brep.err.too_many_triangles', { max: MAX_TRIANGLES });
      note('brep.note.triangulated');
      return true;
    }
    const loops = [];
    for (const wc of fs.children) {
      const w = at(wc.n);
      if (!w || w.ty !== 'wire') continue;
      const Mw = comp(Mf, locOf(wc.loc));
      const out = [], seen = new Set();
      let seam2 = -1, bad = false;
      // the wire's edges are in no order in the file: chained by their vertices (a closed edge at a vertex first, so a seam is
      // used after the circle it leaves from)
      const items = [];
      for (const ec of w.children) {
        const e = at(ec.n);
        if (!e || e.ty !== 'edge' || ec.ori === 'i' || ec.ori === 'e') continue;
        const Me = comp(Mw, locOf(ec.loc)), ev = endsV(e, Me);
        if (!ev) { bad = true; break; }
        const rv = ec.ori === '-';
        items.push({ e, Me, rev: rv, s: rv ? ev[1] : ev[0], t: rv ? ev[0] : ev[1], used: false });
      }
      if (bad) return false;
      const near = (p, q) => len(sub(p.p, q.p)) <= Math.max(tol * 5, 1e-7);
      const joins = (cur, it) => it.s.id === cur.id || near(it.s, cur);
      const ordered = [];
      for (let first = 0; first < items.length; first++) {
        if (items[first].used) continue;
        let cur = items[first];
        cur.used = true; ordered.push(cur);
        const start = cur.s;
        for (;;) {
          const here = cur.t;
          let next = items.find((x) => !x.used && joins(here, x) && x.t.id === x.s.id);
          if (!next) next = items.find((x) => !x.used && joins(here, x));
          if (!next) break;
          next.used = true; ordered.push(next); cur = next;
          if (items.every((x) => x.used)) break;
        }
        if (!(cur.t.id === start.id || near(cur.t, start))) note('brep.note.open_wire');
      }
      // a seam that runs to a pole (a degenerate edge) is no boundary: a whole sphere, or a cone to its apex, is bounded by what is
      // left (nothing: the tessellator takes the whole domain; or the one circle). A seam between two circles (a cylinder) stays.
      const dropSeams = S.kind === 'sphere' || S.kind === 'cone';
      const poleIds = new Set(ordered.filter((it) => it.e.degen).map((it) => it.s.id));
      const uses = new Map();
      for (const it of ordered) { const k = it.e.i + ':' + it.Me.id; uses.set(k, (uses.get(k) || 0) + 1); }
      for (const it of ordered) {
        const e = it.e, Me = it.Me;
        if (e.degen) continue;
        if (dropSeams && uses.get(e.i + ':' + Me.id) === 2 && (poleIds.has(it.s.id) || poleIds.has(it.t.id))) continue;
        let pts = edgePts(e, Me, fs, Ms);
        if (!pts) { if (len(sub(it.s.p, it.t.p)) <= tol * 1e-3) continue; bad = true; break; }
        if (it.rev) pts = pts.slice().reverse();
        const sk = e.i + ':' + Me.id;
        if (seen.has(sk) && seam2 < 0) seam2 = Math.max(0, out.length - 1);
        seen.add(sk);
        for (let k = out.length ? 1 : 0; k < pts.length; k++) out.push(pts[k]);
      }
      if (bad) return false;
      if (out.length > 1 && len(sub(out[0], out[out.length - 1])) <= tol * 1e-2) out.pop();
      if (out.length < 2) continue;
      if (poleIds.size && !dropSeams) seam2 = -1;   // a revolved profile from pole to pole and back: two passes along one meridian, not a seam round a period
      let pts = out;
      if (wc.ori === '-') { pts = out.slice().reverse(); if (seam2 >= 0) seam2 = pts.length - 1 - seam2; }
      loops.push({ pts, outer: false, dir: 1, seam2 });
    }
    // the face runs against the surface's normal when its orientation is reversed: its loops then run the other way round
    // (the file's wires go counter-clockwise about the surface's own normal)
    if (f.rev) for (const l of loops) { l.pts = l.pts.slice().reverse(); if (l.seam2 >= 0) l.seam2 = l.pts.length - 1 - l.seam2; }
    debug.face?.(S, loops, !f.rev, tol);
    const r = faceTriangles(S, loops, { sameSense: !f.rev, tol });
    lastSurf = S;
    for (const n of r.notes) note(n);
    if (!r || !r.tris.length) return false;
    const base = pos.length / 3;
    for (const p of r.pos) pos.push(p[0], p[1], p[2]);
    for (const t of r.tris) idx.push(base + t[0], base + t[1], base + t[2]);
    counts.triangles += r.tris.length;
    if (counts.triangles > MAX_TRIANGLES) fail('brep.err.too_many_triangles', { max: MAX_TRIANGLES });
    return true;
  };

  const solids = [];
  let nSolid = 0;
  for (const g of groups) {
    if (!g.faces.length) continue;
    const pos = [], idx = [], tf = [], fsurf = [];
    let failed = 0, k = 0;
    for (const f of g.faces) {
      let ok = false;
      const t0 = idx.length;
      try { ok = buildFace(f, pos, idx); } catch (err) { if (err instanceof BrepReadError) throw err; debug.log?.(err); ok = false; }
      if (!ok) failed++;
      fsurf.push(ok ? exactSurf(lastSurf) : null);
      for (let q = t0 / 3; q < idx.length / 3; q++) tf.push(k);
      k++;
    }
    counts.failedFaces += failed;
    if (failed) note('brep.note.faces_failed', { n: failed });
    if (!idx.length) continue;
    solids.push({ name: '', kind: g.kind, positions: Float64Array.from(pos), indices: Uint32Array.from(idx), triFace: Uint32Array.from(tf), surfs: fsurf, faces: g.faces.length, failedFaces: failed, solid: nSolid++, T: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] });
  }
  counts.solids = solids.length;
  counts.instances = solids.length;
  if (!solids.length) fail(counts.faces ? 'brep.err.no_faces_built' : 'brep.err.no_solids');
  return { schema: 'BREP', schemaName: 'CASCADE Topology V' + F.version, version: F.version, unitMm: 1, angle: 1, tol, size, solids, notes, counts };
}

export { BrepReadError };
