/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-free.js — the exact record of a free-form face of a linked body (0.16 MW.1508; DOM-free). Records are surfaces.js's
 * (bspline, revolution, extrusion). The exact builder writes them on a face itself (face.surf); the default builder keeps the
 * corners of the curve a side was turned or swept from (face.free), and the record is made from those.
 *
 *   recordOfFace(face, corners) → record | null      corners: the face's triangle corners [[x, y, z]]
 *   fits(record, corners, size, resolution) → boolean
 *   readRecord(x) → a checked copy | null            untrusted input
 *   middle(record) → { c, size }                     where a record sits, for matching faces across an Update
 */
import { readSurface, closestOnSurface } from './surfaces.js';

export const FREE_TYPES = ['bspline', 'revolution', 'extrusion'];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => mul(a, 1 / (len(a) || 1));

/** A smooth curve through points, as cubic pieces (one knot interval per pair of points). */
export function curveThrough(pts) {
  const n = pts.length - 1;
  if (n < 1) return null;
  if (n === 1) return { kind: 'nurbs', deg: 1, k: [0, 0, 1, 1], P: [...pts[0], ...pts[1]], W: null };
  const closed = len(sub(pts[0], pts[n])) < 1e-9;
  const tan = (i) => {
    if (closed && (i === 0 || i === n)) return mul(sub(pts[1], pts[n - 1]), 0.5);
    if (i === 0) return mul(add(add(mul(pts[0], -3), mul(pts[1], 4)), mul(pts[2], -1)), 0.5);
    if (i === n) return mul(add(add(mul(pts[n], 3), mul(pts[n - 1], -4)), pts[n - 2]), 0.5);
    return mul(sub(pts[i + 1], pts[i - 1]), 0.5);
  };
  const P = [...pts[0]], k = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    P.push(...add(pts[i], mul(tan(i), 1 / 3)), ...sub(pts[i + 1], mul(tan(i + 1), 1 / 3)), ...pts[i + 1]);
    k.push(i + 1, i + 1, i + 1);
  }
  k.push(n);
  return { kind: 'nurbs', deg: 3, k, P, W: null };
}

/** Every `step`th point, so that a finely sampled curve stays a small record. */
const thin = (pts, max = 400) => (pts.length <= max ? pts : Array.from({ length: max }, (_, i) => pts[Math.round(i * (pts.length - 1) / (max - 1))]));

export function recordOfFace(face, corners) {
  if (face?.surf && FREE_TYPES.includes(face.surf.type)) return readRecord(face.surf);
  const f = face?.free;
  if (!f || !(f.pts?.length >= 2) || !corners.length) return null;
  if (f.kind === 'revolved') {
    const o = [...f.axis.o], d = unit(f.axis.d), x = unit(cross(d, Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const curve = curveThrough(thin(f.pts).map(([rho, h]) => add(o, add(mul(d, h), mul(x, rho)))));
    return curve && readRecord({ type: 'revolution', o, d, curve, range: [0, 2 * Math.PI, curve.k[0], curve.k[curve.k.length - 1]] });
  }
  const o = [...f.o], ex = unit(f.x), ey = unit(f.y), d = unit(cross(ex, ey));
  const curve = curveThrough(thin(f.pts).map(([u, v]) => add(o, add(mul(ex, u), mul(ey, v)))));
  if (!curve) return null;
  let lo = Infinity, hi = -Infinity;
  for (const p of corners) { const v = dot(sub(p, o), d); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return readRecord({ type: 'extrusion', d, curve, range: [curve.k[0], curve.k[curve.k.length - 1], lo, hi] });
}

/** The corners lie on the record's surface, to within the sag of the part's own facets. */
export function fits(rec, corners, size, resolution = 64) {
  const tol = 0.01 + size * (1 - Math.cos(Math.PI / Math.max(8, resolution))) * 2;
  const step = Math.max(1, Math.floor(corners.length / 60));
  for (let i = 0; i < corners.length; i += step) if (!(closestOnSurface(rec, corners[i]).d <= tol)) return false;
  return true;
}

const plain = (a) => (a == null ? a : Array.from(a, Number));
export function readRecord(x) {
  if (!x || typeof x !== 'object' || !FREE_TYPES.includes(x.type) || !readSurface(x)) return null;
  const small = (a) => !a || Array.prototype.every.call(a, (v) => Math.abs(v) < 1e12);
  const c = x.curve;
  if (c && ![c.P, c.k, c.W, c.o, c.d, c.c, c.x, c.y].every(small)) return null;
  if (![x.P, x.W, x.uk, x.vk, x.o, x.d, x.range].every(small)) return null;
  if (x.type === 'bspline') return { type: 'bspline', ud: x.ud, vd: x.vd, nu: x.nu, nv: x.nv, uk: plain(x.uk), vk: plain(x.vk), P: plain(x.P), W: x.W ? plain(x.W) : null, range: plain(x.range) };
  const curve = c.kind === 'nurbs' ? { kind: 'nurbs', deg: c.deg, k: plain(c.k), P: plain(c.P), W: c.W ? plain(c.W) : null }
    : c.kind === 'line' ? { kind: 'line', o: plain(c.o), d: plain(c.d) }
      : { kind: c.kind, c: plain(c.c), x: plain(c.x), y: plain(c.y), ...(c.kind === 'circle' ? { r: c.r } : { a: c.a, b: c.b }) };
  return x.type === 'revolution' ? { type: 'revolution', o: plain(x.o), d: plain(x.d), curve, range: plain(x.range) } : { type: 'extrusion', d: plain(x.d), curve, range: plain(x.range) };
}

export function middle(r) {
  const P = r.type === 'bspline' ? r.P : r.curve.kind === 'nurbs' ? r.curve.P : r.curve.kind === 'line' ? r.curve.o : r.curve.c;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
  const c = lo.map((v, i) => (v + hi[i]) / 2), size = len(sub(hi, lo));
  if (r.type === 'revolution') { const q = sub(c, r.o), h = dot(q, r.d); return { c: add(r.o, mul(r.d, h)), size: size + len(sub(q, mul(r.d, h))) }; }
  if (r.type === 'extrusion') return { c: add(c, mul(r.d, (r.range[2] + r.range[3]) / 2)), size: size + Math.abs(r.range[3] - r.range[2]) };
  return { c, size };
}
