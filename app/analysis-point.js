/* SPDX-License-Identifier: Apache-2.0 */
/**
 * analysis-point.js — the curvature at one point of the part, and the Gaussian / largest / smallest maps (DOM-free; 0.14 MW.261).
 * 64-bit throughout; the answers are 1/mm (Gaussian 1/mm²). Sign: convex positive (a ball +, the wall of a hole −), as the
 * mean map. k1 is the largest principal curvature (signed), k2 the smallest.
 *
 *   curvatureAt(src, point) → { k1, k2, mean, gauss, r1, r2, dir1, dir2, exact, point, normal } | null
 *       src = a mesh, or { mesh, face (that triangle's face record, brep.js / meshfaces.js), tri (the triangle hit) }.
 *       With a face whose surface is known (plane, cylinder, cone, sphere, torus: closed forms; revolution, extrusion,
 *       B-spline: first and second derivatives, surfaces.js) the point is moved onto that surface and read there (exact: true).
 *       Otherwise a quadric z = ax² + bxy + cy² + gz² + dx + ey + f (the z² term makes a ball and a tube come out true) is
 *       fitted by least squares to the mesh corners around the hit (the triangle's corners and their neighbours, more where those are few; never across a crease sharper than 40°) and its shape operator is taken (exact: false).
 *       r1, r2 = 1 / |k| (Infinity where straight); dir1, dir2 = unit directions of k1, k2, null where every direction is alike.
 *   nearestOnMesh(mesh, point, faces, name) → { tri, point, d } | null   the closest point of the triangles (of the faces
 *       with that name, when given): a kept point follows its face through a rebuild.
 *   curvatureMapColors(mesh, faces, kind 'gauss' | 'k1' | 'k2', { concave, flat, convex }) → { colors (9 per triangle), lim, min, max }
 *       each corner from its own face's exact surface where known, else from the mesh (surface.js curvature); full colour at
 *       ±lim, the 95th percentile of the non-zero sizes (0: nothing on the part is curved this way).
 */
import { curvature } from './surface.js';
import { closestOnSurface, curveD2, bsplineD2 } from './surfaces.js';
import { cross3 as cross, dot3 as dot, len3 as len, sub3 as sub } from './geom-vec.js';

const CREASE = Math.cos(40 * Math.PI / 180);
const add = (a, b, s = 1) => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const unit = (a) => { const l = len(a); return l > 0 ? mul(a, 1 / l) : [0, 0, 0]; };
const vert = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];

const KEPT = new WeakMap();   // mesh → sizes, welded corners, triangle normals
function info(mesh) {
  let c = KEPT.get(mesh);
  if (c) return c;
  const P = mesh.positions, I = mesh.indices, nv = P.length / 3, nt = I.length / 3;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { const a = i % 3; if (P[i] < lo[a]) lo[a] = P[i]; if (P[i] > hi[a]) hi[a] = P[i]; }
  const size = Math.max(1e-9, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
  const q = size * 1e-7, ids = new Map(), weld = new Int32Array(nv), first = [];
  for (let v = 0; v < nv; v++) {
    const k = Math.round(P[v * 3] / q) + ',' + Math.round(P[v * 3 + 1] / q) + ',' + Math.round(P[v * 3 + 2] / q);
    let i = ids.get(k);
    if (i === undefined) { i = first.length; first.push(v); ids.set(k, i); }
    weld[v] = i;
  }
  const area = new Float64Array(nt * 3), tn = new Float64Array(nt * 3), around = first.map(() => []);
  for (let t = 0; t < nt; t++) {
    const a = vert(P, I[t * 3]), cr = cross(sub(vert(P, I[t * 3 + 1]), a), sub(vert(P, I[t * 3 + 2]), a)), l = len(cr);
    for (let k = 0; k < 3; k++) { area[t * 3 + k] = cr[k]; tn[t * 3 + k] = l > 0 ? cr[k] / l : 0; around[weld[I[t * 3 + k]]].push(t); }
  }
  c = { size, weld, first, around, area, tn };
  KEPT.set(mesh, c);
  return c;
}

/** The point of triangle abc closest to p (Ericson, Real-Time Collision Detection 5.1.5). */
export function closestOnTriangle(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6));
  const den = 1 / (va + vb + vc);
  return add(add(a, ab, vb * den), ac, vc * den);
}

export function nearestOnMesh(mesh, point, faces = null, name = null) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3, byName = name !== null && faces && mesh.triFace;
  let best = null;
  for (let t = 0; t < nt; t++) {
    if (byName && faces[mesh.triFace[t]]?.name !== name) continue;
    const q = closestOnTriangle(point, vert(P, I[t * 3]), vert(P, I[t * 3 + 1]), vert(P, I[t * 3 + 2])), d = len(sub(q, point));
    if (!best || d < best.d) best = { tri: t, point: q, d };
  }
  return best;
}

/** Principal curvatures from two known ones and their directions. */
const pair = (ka, da, kb, db) => (ka >= kb ? { k1: ka, k2: kb, dir1: da, dir2: db } : { k1: kb, k2: ka, dir1: db, dir2: da });

/** The shape operator from a parametrisation's derivatives; s = +1 when Su × Sv points out of the material, −1 when in. */
function fromDerivs(Su, Sv, Suu, Suv, Svv, s) {
  const n = unit(cross(Su, Sv)), a = len(Su), e1 = mul(Su, 1 / a), b = dot(Sv, e1), w = sub(Sv, mul(e1, b)), c = len(w), e2 = mul(w, 1 / c);
  if (!(a > 0) || !(c > 1e-9 * len(Sv))) return null;   // a pole of the parametrisation
  const L = -s * dot(Suu, n), M = -s * dot(Suv, n), N = -s * dot(Svv, n);   // minus: a surface bending away from its outward normal is convex
  const h11 = L / (a * a), h12 = (M - h11 * a * b) / (a * c), h22 = (N - h11 * b * b - 2 * h12 * b * c) / (c * c);
  const H = (h11 + h22) / 2, D = Math.hypot((h11 - h22) / 2, h12), th = Math.atan2(2 * h12, h11 - h22) / 2;
  const d1 = add(mul(e1, Math.cos(th)), e2, Math.sin(th)), d2 = add(mul(e1, -Math.sin(th)), e2, Math.cos(th));
  return { k1: H + D, k2: H - D, dir1: d1, dir2: d2 };
}

/** The exact reading on a face record at (the surface point under) p, `out` the triangle's outward normal; null: not exact. */
function exactAt(rec, p, out, size) {
  if (!rec) return null;
  const side = (sn) => (dot(out, sn) >= 0 ? 1 : -1);
  const near = (d, r) => d <= Math.max(1e-4 * size, 0.02 * r);
  if (rec.type === 'plane' && rec.n && rec.o) {
    // a flat piece of a body read from a mesh file may be one facet of a round shape: those are fitted instead
    if (/\.flat:\d+/.test(rec.name || '')) return null;
    const n = unit(rec.n), h = dot(sub(p, rec.o), n);
    if (!near(Math.abs(h), 0)) return null;
    return { k1: 0, k2: 0, dir1: null, dir2: null, point: add(p, n, -h), normal: mul(n, side(n)) };
  }
  const radial = (o, d) => { const q = sub(p, o), t = dot(q, d), w = sub(q, mul(d, t)), rho = len(w); return { t, rho, e: rho > 0 ? mul(w, 1 / rho) : null }; };
  if (rec.type === 'cylinder' && rec.axis && rec.r > 0) {
    const d = unit(rec.axis.d), { t, rho, e } = radial(rec.axis.o, d);
    if (!e || !near(Math.abs(rho - rec.r), rec.r)) return null;
    const s = side(e);
    return { ...pair(s / rec.r, unit(cross(d, e)), 0, d), point: add(add(rec.axis.o, d, t), e, rec.r), normal: mul(e, s) };
  }
  const S = rec.surf;
  if (!S) return null;
  if (S.type === 'sphere') {
    const q = sub(p, S.c), l = len(q);
    if (!(l > 0) || !near(Math.abs(l - S.r), S.r)) return null;
    const e = mul(q, 1 / l), s = side(e);
    return { k1: s / S.r, k2: s / S.r, dir1: null, dir2: null, point: add(S.c, e, S.r), normal: mul(e, s) };
  }
  if (S.type === 'cone') {
    const d = unit(S.d), { t, rho, e } = radial(S.o, d), r0 = S.r0 || 0;
    if (!e) return null;
    const tau = ((rho - r0) * S.k + t) / (1 + S.k * S.k), rr = r0 + S.k * tau, cs = 1 / Math.hypot(1, S.k);
    const on = add(add(S.o, d, tau), e, rr);
    if (!(rr > 1e-9 * size) || !near(len(sub(p, on)), rr)) return null;   // the tip has no curvature to read
    const sn = mul(sub(e, mul(d, S.k)), cs), s = side(sn);
    return { ...pair(s * cs / rr, unit(cross(d, e)), 0, mul(add(d, e, S.k), cs)), point: on, normal: mul(sn, s) };
  }
  if (S.type === 'torus') {
    const d = unit(S.d), { e } = radial(S.c, d);
    if (!e) return null;
    const m = add(S.c, e, S.R), g = sub(p, m), gl = len(g);
    if (!(gl > 0) || !near(Math.abs(gl - S.r), S.r)) return null;
    const nn = mul(g, 1 / gl), s = side(nn), cphi = dot(nn, e), rho = S.R + S.r * cphi, ring = unit(cross(d, e));
    if (!(rho > 1e-9 * size)) return null;
    return { ...pair(s / S.r, unit(cross(ring, nn)), s * cphi / rho, ring), point: add(m, nn, S.r), normal: mul(nn, s) };
  }
  if (!S.range || (S.type !== 'revolution' && S.type !== 'extrusion' && S.type !== 'bspline')) return null;
  const c = closestOnSurface(S, p);
  if (!(c.d <= 0.01 * size) || !c.uv) return null;
  const s = side(c.n), done = (k) => (k && Number.isFinite(k.k1) && Number.isFinite(k.k2) ? { ...k, point: c.p, normal: mul(c.n, s) } : null);
  if (S.type === 'revolution') {
    const d = unit(S.d), [C, C1, C2] = curveD2(S.curve, c.uv[1]), q = sub(C, S.o), t1 = dot(C1, d), t2 = dot(C2, d);
    const w = sub(q, mul(d, dot(q, d))), w1 = sub(C1, mul(d, t1)), w2 = sub(C2, mul(d, t2)), rho = len(w);
    const onAxis = !(rho > 1e-9 * size);
    const r1 = onAxis ? len(w1) : dot(w, w1) / rho, r2 = onAxis ? 0 : (dot(w1, w1) + dot(w, w2)) / rho - dot(w, w1) ** 2 / rho ** 3;
    const nl = Math.hypot(r1, t1);
    const q2 = sub(c.p, S.o), e = unit(sub(q2, mul(d, dot(q2, d))));
    if (!(nl > 0)) return null;
    const meridian = s * (r1 * t2 - t1 * r2) / nl ** 3;
    if (onAxis) return done({ k1: meridian, k2: meridian, dir1: null, dir2: null });
    return done(pair(meridian, unit(add(mul(e, r1), d, t1)), s * t1 / (nl * rho), unit(cross(d, e))));
  }
  let [u, v] = c.uv;
  const derivs = () => {
    if (S.type === 'bspline') { const D = bsplineD2(S, u, v); return fromDerivs(D.Su, D.Sv, D.Suu, D.Suv, D.Svv, s); }
    const [, C1, C2] = curveD2(S.curve, u);
    return fromDerivs(C1, unit(S.d), C2, [0, 0, 0], [0, 0, 0], s);
  };
  let k = derivs();
  if (!k) { u += (((S.range[0] + S.range[1]) / 2) - u) * 1e-4; v += (((S.range[2] + S.range[3]) / 2) - v) * 1e-4; k = derivs(); }   // step off a pole
  return done(k);
}

/** The corners (welded ids) of the smooth patch around triangle t: two rings (the triangle's own and their neighbours), more while there are fewer than ten. */
function patch(mesh, c, t) {
  const I = mesh.indices, tris = new Set([t]), verts = new Set([0, 1, 2].map((k) => c.weld[I[t * 3 + k]]));
  const smooth = (a, b) => c.tn[a * 3] * c.tn[b * 3] + c.tn[a * 3 + 1] * c.tn[b * 3 + 1] + c.tn[a * 3 + 2] * c.tn[b * 3 + 2] > CREASE;
  for (let ring = 0; ring < 6 && (ring < 1 || verts.size < 10); ring++) {
    const take = [];
    for (const v of verts) {
      const here = c.around[v].filter((x) => tris.has(x));
      for (const x of c.around[v]) if (!tris.has(x) && here.some((y) => smooth(x, y))) take.push(x);
    }
    if (!take.length) break;
    for (const x of take) { tris.add(x); for (let k = 0; k < 3; k++) verts.add(c.weld[I[x * 3 + k]]); }
  }
  return { tris, verts };
}

/** Solve the symmetric positive system A x = b (Gaussian elimination with partial pivoting). */
function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    if (!(Math.abs(A[i][i]) > 0)) return null;
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let k = i; k < n; k++) A[r][k] -= f * A[i][k]; b[r] -= f * b[i]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[i][k] * x[k]; x[i] = s / A[i][i]; }
  return x;
}

function fitAt(mesh, c, tri, p) {
  const { tris, verts } = patch(mesh, c, tri);
  let sum = [0, 0, 0];
  for (const t of tris) sum = add(sum, [c.area[t * 3], c.area[t * 3 + 1], c.area[t * 3 + 2]]);
  const n = unit(sum), ex = unit(cross(Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], n)), ey = cross(n, ex);
  const pts = [...verts].map((v) => { const q = sub(vert(mesh.positions, c.first[v]), p); return [dot(q, ex), dot(q, ey), dot(q, n)]; });
  const h = pts.reduce((m, q) => Math.max(m, Math.hypot(q[0], q[1])), 0);
  if (!(h > 0) || pts.length < 3) return null;
  const A = Array.from({ length: 7 }, () => new Array(7).fill(0)), b = new Array(7).fill(0);
  for (const q of pts) {
    const X = q[0] / h, Y = q[1] / h, Z = q[2] / h, row = [X * X, X * Y, Y * Y, Z * Z, X, Y, 1];
    for (let i = 0; i < 7; i++) { b[i] += row[i] * Z; for (let k = 0; k < 7; k++) A[i][k] += row[i] * row[k]; }
  }
  // where the corners cannot tell a bend from a shift (two rows of corners on a long wall), the least bend is taken
  for (let i = 0; i < 7; i++) A[i][i] += (i < 4 ? 1e-9 : 1e-13) * pts.length;
  const x = solve(A, b);
  if (!x) return null;
  const [qa, qb, qc, qg, qd, qe, qf] = x;
  // the height z0 over the hit and the slopes and bends there, by implicit differentiation (all in units of h)
  const disc = 1 - 4 * qg * qf, z0 = disc > 0 ? 2 * qf / (1 + Math.sqrt(disc)) : qf, den = 1 - 2 * qg * z0;
  if (!(Math.abs(den) > 1e-6)) return null;
  const zx = qd / den, zy = qe / den;
  const k = fromDerivs([1, 0, zx], [0, 1, zy], [0, 0, 2 * (qa + qg * zx * zx) / (den * h)], [0, 0, (qb + 2 * qg * zx * zy) / (den * h)], [0, 0, 2 * (qc + qg * zy * zy) / (den * h)], 1);
  if (!k) return null;
  const world = (v) => unit(add(add(mul(ex, v[0]), ey, v[1]), n, v[2]));
  return { k1: k.k1, k2: k.k2, dir1: world(k.dir1), dir2: world(k.dir2), point: add(p, n, z0 * h), normal: world([-zx, -zy, 1]) };
}

export function curvatureAt(src, point) {
  const mesh = src.positions ? src : src.mesh, face = src.positions ? null : src.face || null;
  if (!mesh || !mesh.indices.length) return null;
  const c = info(mesh);
  let tri = src.positions ? null : src.tri ?? null;
  if (tri === null || tri < 0) tri = nearestOnMesh(mesh, point)?.tri;
  if (tri === undefined) return null;
  const out = [c.tn[tri * 3], c.tn[tri * 3 + 1], c.tn[tri * 3 + 2]];
  let r = exactAt(face, point, out, c.size);
  const exact = !!r;
  if (!r) r = fitAt(mesh, c, tri, point);
  if (!r) return null;
  // noise to zero: a bend radius a thousand million times the part (exact) or ten thousand times (fitted) is straight
  const flat = (exact ? 1e-9 : 1e-4) / c.size, z = (k) => (Math.abs(k) <= flat ? 0 : k);
  const k1 = z(r.k1), k2 = z(r.k2), alike = Math.abs(k1 - k2) <= (exact ? 1e-9 : 0.02) * Math.max(Math.abs(k1), Math.abs(k2));
  return { k1, k2, mean: (k1 + k2) / 2, gauss: k1 * k2, r1: k1 ? 1 / Math.abs(k1) : Infinity, r2: k2 ? 1 / Math.abs(k2) : Infinity,
    dir1: alike ? null : r.dir1, dir2: alike ? null : r.dir2, exact, point: r.point, normal: r.normal };
}

/**
 * The curvature at each triangle corner (nt × 3): from the face's exact surface where known, else the mesh estimate (surface.js
 * curvature). kind: 'gauss' | 'k1' | 'k2' | 'mean' | 'big' (the principal curvature of the larger size). With guard, a corner
 * read from the mesh next to a crease sharper than 40° is NaN (the estimate is huge there). → { val, exact (1 where exact), size }
 */
export function cornerCurvatures(mesh, faces, kind, guard = false) {
  const c = info(mesh), P = mesh.positions, I = mesh.indices, nt = I.length / 3, nv = P.length / 3;
  const pick = (k1, k2) => (kind === 'gauss' ? k1 * k2 : kind === 'k1' ? k1 : kind === 'mean' ? (k1 + k2) / 2 : kind === 'big' ? (Math.abs(k1) >= Math.abs(k2) ? k1 : k2) : k2);
  const zero = (kind === 'gauss' ? 1e-9 / c.size : 1e-9) / c.size;
  const val = new Float64Array(nt * 3), exact = new Uint8Array(nt * 3), seen = new Map();
  let disc = null;
  const discrete = (v) => {
    if (!disc) disc = curvature(mesh);
    const H = disc.mean[v], K = disc.gauss[v], D = Math.sqrt(Math.max(0, H * H - K));
    return kind === 'gauss' ? K : kind === 'k1' ? H + D : kind === 'mean' ? H : kind === 'big' ? H + (H < 0 ? -D : D) : H - D;
  };
  const sharp = (t, v) => { for (const u of c.around[c.weld[v]]) if (u !== t && c.tn[t * 3] * c.tn[u * 3] + c.tn[t * 3 + 1] * c.tn[u * 3 + 1] + c.tn[t * 3 + 2] * c.tn[u * 3 + 2] < CREASE) return true; return false; };
  for (let t = 0; t < nt; t++) {
    const fi = mesh.triFace && faces ? mesh.triFace[t] : -1, rec = fi >= 0 ? faces[fi] : null;
    for (let k = 0; k < 3; k++) {
      const v = I[t * 3 + k], key = fi * nv + v;
      let x = rec ? seen.get(key) : undefined;
      if (x === undefined && rec) {
        const r = exactAt(rec, vert(P, v), [c.tn[t * 3], c.tn[t * 3 + 1], c.tn[t * 3 + 2]], c.size);
        x = r ? pick(r.k1, r.k2) : null;
        seen.set(key, x);
      }
      if (x !== undefined && x !== null) exact[t * 3 + k] = 1;
      else x = guard && sharp(t, v) ? NaN : discrete(v);
      val[t * 3 + k] = Math.abs(x) <= zero ? 0 : x;
    }
  }
  return { val, exact, size: c.size };
}

export function curvatureMapColors(mesh, faces, kind, { concave, flat, convex }) {
  const nt = mesh.indices.length / 3;
  const { val } = cornerCurvatures(mesh, faces, kind);
  const sizes = Float64Array.from(val.filter((x) => x !== 0), Math.abs).sort();
  const lim = sizes.length ? sizes[Math.min(sizes.length - 1, Math.floor(sizes.length * 0.95))] : 0;
  let min = Infinity, max = -Infinity;
  const colors = new Float32Array(nt * 9);
  for (let i = 0; i < nt * 3; i++) {
    const x = val[i], t = lim ? Math.max(-1, Math.min(1, x / lim)) : 0, to = t < 0 ? concave : convex, w = Math.abs(t);
    if (x < min) min = x;
    if (x > max) max = x;
    for (let k = 0; k < 3; k++) colors[i * 3 + k] = flat[k] + (to[k] - flat[k]) * w;
  }
  return { colors, lim, min: nt ? min : 0, max: nt ? max : 0 };
}
