/* SPDX-License-Identifier: Apache-2.0 */
/**
 * analysis-symmetry.js — Symmetry check of the faces of a part (DOM-free; 0.15 MW.729). Each face of the built mesh is mirrored
 * across a plane and compared, surface to surface (never corner to corner: the two sides are meshed separately):
 *   self  the face's mirror image lies on itself (it crosses the plane, or lies in it)
 *   twin  another face of the same area covers the mirror image, both ways round
 *   none  neither
 * A face is read by its outline (the edges only one of its triangles uses) and by points inside it: the mirrored outline must
 * lie on the other face's outline, the mirrored inner points on its triangles, within tol plus the chord error of both meshes.
 *
 *   symmetryAnalysis(mesh, { o, n }, tol, { maxFaces, maxMs }) → { over: null | 'faces' | 'time', faces: n, classes: Map face →
 *       'self' | 'twin' | 'none', twinOf: Map face → face, tris: Map face → [triangle], count, area (mm²), chord (mm) }
 *   A face id is mesh.triFace's; triangles without one (and meshes without triFace) are grouped into flat faces, numbered above.
 *   symmetryColors(mesh, result, { self, twin, none }) → Float32Array, 9 per triangle
 *   flatPlaneOfFace(mesh, face) → { o, n } | null    (null: not a face of this mesh, or not flat)
 *   cleanSymmetry(value) → { plane, tol } | null     (the optional part.symmetryCheck kept in the file)
 */
import { planarGroupsMesh } from './faces.js';

export const SYM_TOL = { def: 0.01, min: 0.001, max: 1 };
export const SYM_LIMIT = { faces: 20000, ms: 8000 };
export const SYM_BASE = { yz: 'right', xy: 'front', zx: 'top' };   // the card's origin planes → BASE_PLANES names

const vec3 = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
export function cleanSymmetry(v) {
  if (!v || typeof v !== 'object') return null;
  const p = v.plane, tol = Number.isFinite(v.tol) && v.tol >= SYM_TOL.min && v.tol <= SYM_TOL.max ? v.tol : SYM_TOL.def;
  if (typeof p === 'string') return Object.hasOwn(SYM_BASE, p) ? { plane: p, tol } : null;
  if (!p || typeof p !== 'object') return null;
  if (typeof p.ref === 'string') return { plane: { ref: p.ref }, tol };
  if (typeof p.face === 'string') return { plane: { face: p.face }, tol };
  if (vec3(p.o) && vec3(p.n) && Math.hypot(...p.n) > 0.5) return { plane: { o: [...p.o], n: [...p.n] }, tol };
  return null;
}

const SMOOTH = Math.cos(30 * Math.PI / 180);   // a turn sharper than this is a corner of the shape, not the mesh's approximation

/** How far a chord of length w, turning by the angle with cosine c against its neighbor, stands off its arc. */
const sagOf = (w, c) => (w / 2) * Math.tan(Math.acos(Math.max(-1, Math.min(1, c))) / 4);

function groupFaces(mesh) {
  const nt = mesh.indices.length / 3, tris = new Map(), loose = [];
  let top = -1;
  for (let t = 0; t < nt; t++) {
    const f = mesh.triFace ? mesh.triFace[t] : -1;
    if (f >= 0) { let l = tris.get(f); if (!l) tris.set(f, l = []); l.push(t); if (f > top) top = f; } else loose.push(t);
  }
  if (loose.length) {
    const I = new Uint32Array(loose.length * 3);
    loose.forEach((t, i) => { for (let k = 0; k < 3; k++) I[i * 3 + k] = mesh.indices[t * 3 + k]; });
    planarGroupsMesh({ positions: mesh.positions, indices: I }).groups.forEach((g, i) => tris.set(top + 1 + i, g.tris.map((j) => loose[j])));
  }
  return tris;
}

/** The shape of one face: area, centroid, outline segments, chord error and the points to mirror. */
function faceShape(mesh, weld, id, list) {
  const P = mesh.positions, I = mesh.indices;
  const pt = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  const edges = new Map(), cen = [0, 0, 0], inner = [], tri = [];
  let area = 0, chord = 0;
  const step = Math.max(1, Math.ceil(list.length / 300));
  list.forEach((t, i) => {
    const v = [weld[I[t * 3]], weld[I[t * 3 + 1]], weld[I[t * 3 + 2]]], a = pt(v[0]), b = pt(v[1]), c = pt(v[2]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], len = Math.hypot(...cr), A = len / 2;
    const n = len > 0 ? [cr[0] / len, cr[1] / len, cr[2] / len] : null;
    tri.push([a, b, c]);
    area += A;
    const m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    for (let k = 0; k < 3; k++) cen[k] += m[k] * A;
    if (i % step === 0) inner.push(m);
    for (let k = 0; k < 3; k++) {
      const p = v[k], q = v[(k + 1) % 3];
      if (p === q) continue;
      const key = p < q ? p * 4294967296 + q : q * 4294967296 + p;
      let e = edges.get(key);
      if (!e) edges.set(key, e = { p, q, uses: 0, n: null, h: 0 });
      e.uses++;
      const l = Math.hypot(P[q * 3] - P[p * 3], P[q * 3 + 1] - P[p * 3 + 1], P[q * 3 + 2] - P[p * 3 + 2]), h = l > 0 ? (2 * A) / l : 0;
      // two triangles meeting at a small angle: the facets of a curved face
      if (e.uses === 2 && e.n && n) {
        const cos = e.n[0] * n[0] + e.n[1] * n[1] + e.n[2] * n[2];
        if (cos > SMOOTH && cos < 1 - 1e-9) chord = Math.max(chord, sagOf(Math.min(h, e.h), cos));
      }
      if (e.uses === 1) { e.n = n; e.h = h; }
    }
  });
  if (area > 0) for (let k = 0; k < 3; k++) cen[k] /= area;
  const rim = [...edges.values()].filter((e) => e.uses === 1);
  const segs = rim.map((e) => [pt(e.p), pt(e.q)]);
  const at = new Map();
  let perim = 0;
  rim.forEach((e, i) => {
    for (const v of [e.p, e.q]) { let l = at.get(v); if (!l) at.set(v, l = []); l.push(i); }
    perim += Math.hypot(...sub(segs[i][1], segs[i][0]));
  });
  // a curved outline (a hole's rim on a flat face) drawn as straight pieces
  for (const [v, l] of at) {
    if (l.length !== 2) continue;
    const [d1, d2] = l.map((i) => sub(pt(rim[i].p === v ? rim[i].q : rim[i].p), pt(v))), l1 = Math.hypot(...d1), l2 = Math.hypot(...d2);
    if (!(l1 > 0 && l2 > 0)) continue;
    const cos = -(d1[0] * d2[0] + d1[1] * d2[1] + d1[2] * d2[2]) / (l1 * l2);
    if (cos > SMOOTH && cos < 1 - 1e-9) chord = Math.max(chord, sagOf(Math.min(l1, l2), cos));
  }
  // outline points: every corner and middle, more along long pieces, about 400 at the most
  const edgePts = [], rimStep = Math.max(1, Math.ceil(segs.length / 200)), gap = perim / 200;
  for (let i = 0; i < segs.length; i += rimStep) {
    const [a, b] = segs[i], m = Math.max(2, Math.min(32, gap > 0 ? Math.ceil(Math.hypot(...sub(b, a)) / gap) : 2));
    for (let j = 0; j < m; j++) edgePts.push([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * (j / m)));
  }
  const seen = new Set(), corners = [];
  for (const t of list) for (let k = 0; k < 3; k++) { const v = weld[I[t * 3 + k]]; if (!at.has(v) && !seen.has(v)) { seen.add(v); corners.push(v); } }
  const cs = Math.max(1, Math.ceil(corners.length / 150));
  for (let i = 0; i < corners.length; i += cs) inner.push(pt(corners[i]));
  return { id, area, perim, cen, segs, tri, chord, inner, edgePts, triIndex: null, segIndex: null };
}

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function segDist2(p, s) {
  const d = sub(s[1], s[0]), w = sub(p, s[0]), l = dot(d, d), t = l > 0 ? Math.max(0, Math.min(1, dot(w, d) / l)) : 0;
  const x = w[0] - d[0] * t, y = w[1] - d[1] * t, z = w[2] - d[2] * t;
  return x * x + y * y + z * z;
}

/** Squared distance from a point to a triangle (the closest corner, edge or inner point). */
function triDist2(p, [a, b, c]) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]], nn = dot(n, n);
  if (nn > 0) {
    const d00 = dot(ab, ab), d01 = dot(ab, ac), d11 = dot(ac, ac), d20 = dot(ap, ab), d21 = dot(ap, ac), den = d00 * d11 - d01 * d01;
    const v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den;
    if (v >= 0 && w >= 0 && v + w <= 1) { const h = dot(ap, n); return (h * h) / nn; }
  }
  return Math.min(segDist2(p, [a, b]), segDist2(p, [b, c]), segDist2(p, [c, a]));
}

/** A grid over many items (triangles or segments), so a point is compared with the ones near it only. */
function indexOf(items, reach) {
  if (items.length <= 48) return () => items;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const boxes = items.map((it) => {
    const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
    for (const p of it) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[k]); b[k] = Math.max(b[k], p[k]); }
    for (let k = 0; k < 3; k++) { a[k] -= reach; b[k] += reach; lo[k] = Math.min(lo[k], a[k]); hi[k] = Math.max(hi[k], b[k]); }
    return [a, b];
  });
  const cell = Math.max(Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 16, 2 * reach, 1e-9);
  const at = (p) => [0, 1, 2].map((k) => Math.floor((p[k] - lo[k]) / cell));
  const map = new Map();
  boxes.forEach(([a, b], i) => {
    const u = at(a), v = at(b);
    for (let x = u[0]; x <= v[0]; x++) for (let y = u[1]; y <= v[1]; y++) for (let z = u[2]; z <= v[2]; z++) {
      const key = x + ',' + y + ',' + z; let l = map.get(key); if (!l) map.set(key, l = []); l.push(items[i]);
    }
  });
  return (p) => map.get(at(p).join()) || [];
}

export function symmetryAnalysis(mesh, plane, tol, { maxFaces = SYM_LIMIT.faces, maxMs = SYM_LIMIT.ms } = {}) {
  const t0 = Date.now();
  const tris = groupFaces(mesh), out = { over: null, faces: tris.size, classes: new Map(), twinOf: new Map(), tris, count: { twin: 0, self: 0, none: 0 }, area: { twin: 0, self: 0, none: 0, total: 0 }, chord: 0 };
  if (tris.size > maxFaces) { out.over = 'faces'; return out; }
  const P = mesh.positions, nv = P.length / 3, weld = new Int32Array(nv), keys = new Map();
  for (let i = 0; i < nv; i++) {
    const k = Math.round(P[i * 3] * 1e6) + ',' + Math.round(P[i * 3 + 1] * 1e6) + ',' + Math.round(P[i * 3 + 2] * 1e6);
    let w = keys.get(k); if (w === undefined) keys.set(k, w = i); weld[i] = w;
  }
  const len = Math.hypot(...plane.n), n = plane.n.map((v) => v / len), o = plane.o;
  const mirror = (p) => { const d = 2 * ((p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1] + (p[2] - o[2]) * n[2]); return [p[0] - d * n[0], p[1] - d * n[1], p[2] - d * n[2]]; };
  const shapes = [];
  for (const [id, list] of tris) {
    const s = faceShape(mesh, weld, id, list);
    shapes.push(s); out.chord = Math.max(out.chord, s.chord);
    if (Date.now() - t0 > maxMs) { out.over = 'time'; return out; }
  }
  // the mirror image of every sampled point of A lies on B: outline on outline, inside on surface
  const covers = (A, B, eps) => {
    const e2 = eps * eps;
    B.triIndex ||= indexOf(B.tri, tol + 2 * out.chord);
    B.segIndex ||= indexOf(B.segs, tol + 2 * out.chord);
    for (const p of A.edgePts) { const q = mirror(p); if (!B.segIndex(q).some((s) => segDist2(q, s) <= e2)) return false; }
    for (const p of A.inner) { const q = mirror(p); if (!B.triIndex(q).some((t) => triDist2(q, t) <= e2)) return false; }
    return true;
  };
  const effOf = (A, B) => tol + A.chord + B.chord + 1e-6;   // 1e-6: float32 mesh positions
  const areaFits = (A, B, eps) => Math.abs(A.area - B.area) <= eps * Math.max(A.perim, B.perim, 4 * Math.sqrt(Math.max(A.area, B.area))) + 1e-6 * A.area;
  const pending = [];
  for (const s of shapes) {
    const m = mirror(s.cen), eps = effOf(s, s);
    s.mc = m;
    // a mirrored face keeps its centroid only when it is its own image
    if (Math.hypot(...sub(m, s.cen)) <= 4 * eps + 1e-4 * Math.sqrt(s.area) && covers(s, s, eps)) out.classes.set(s.id, 'self'); else pending.push(s);
    if (Date.now() - t0 > maxMs) { out.over = 'time'; return out; }
  }
  // twins: candidates by the mirrored centroid along the widest direction, then area, then the surfaces both ways
  const spread = [0, 1, 2].map((k) => pending.reduce((r, s) => [Math.min(r[0], s.cen[k]), Math.max(r[1], s.cen[k])], [Infinity, -Infinity])).map((r) => r[1] - r[0]);
  const ax = spread.indexOf(Math.max(...spread));
  const sorted = [...pending].sort((a, b) => a.cen[ax] - b.cen[ax]);
  for (const A of pending) {
    if (out.classes.has(A.id)) continue;
    const slack = 4 * (tol + A.chord + out.chord) + 1e-4 * Math.sqrt(A.area) + 1e-5;
    let lo = 0, hi = sorted.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid].cen[ax] < A.mc[ax] - slack) lo = mid + 1; else hi = mid; }
    for (let i = lo; i < sorted.length && sorted[i].cen[ax] <= A.mc[ax] + slack; i++) {
      const B = sorted[i];
      if (B === A || out.classes.has(B.id) || Math.hypot(...sub(A.mc, B.cen)) > slack) continue;
      const eps = effOf(A, B);
      if (areaFits(A, B, eps) && covers(A, B, eps) && covers(B, A, eps)) {
        out.classes.set(A.id, 'twin'); out.classes.set(B.id, 'twin');
        out.twinOf.set(A.id, B.id); out.twinOf.set(B.id, A.id);
        break;
      }
    }
    if (!out.classes.has(A.id)) out.classes.set(A.id, 'none');
    if (Date.now() - t0 > maxMs) { out.over = 'time'; return out; }
  }
  for (const s of shapes) { const c = out.classes.get(s.id); out.count[c]++; out.area[c] += s.area; out.area.total += s.area; }
  return out;
}

export function symmetryColors(mesh, result, colors) {
  const out = new Float32Array(mesh.indices.length * 3);
  for (const [id, list] of result.tris) {
    const c = colors[result.classes.get(id) || 'none'];
    for (const t of list) for (let k = 0; k < 3; k++) { out[t * 9 + k * 3] = c[0]; out[t * 9 + k * 3 + 1] = c[1]; out[t * 9 + k * 3 + 2] = c[2]; }
  }
  return out;
}

export function flatPlaneOfFace(mesh, face) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3, list = [];
  for (let t = 0; t < nt; t++) if (mesh.triFace && mesh.triFace[t] === face) list.push(t);
  let best = null, area = 0;
  const normals = [];
  for (const t of list) {
    const a = [0, 1, 2].map((k) => P[I[t * 3] * 3 + k]), b = [0, 1, 2].map((k) => P[I[t * 3 + 1] * 3 + k]), c = [0, 1, 2].map((k) => P[I[t * 3 + 2] * 3 + k]);
    const u = sub(b, a), w = sub(c, a), cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], len = Math.hypot(...cr);
    if (!(len > 0)) continue;
    const n = cr.map((v) => v / len);
    normals.push([n, len]);
    if (len > area) { area = len; best = { o: a, n }; }
  }
  // slivers carry rounding noise: only triangles of some size say whether the face is flat
  return best && normals.every(([n, len]) => len < 1e-3 * area || dot(n, best.n) > 1 - 1e-6) ? best : null;
}
