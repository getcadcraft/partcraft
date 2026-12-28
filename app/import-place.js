/* SPDX-License-Identifier: Apache-2.0 */
/**
 * import-place.js — 0.16 MW.1648: an imported mesh put where it belongs (DOM-free).
 *
 * An import step may carry `place: { r: [9], t: [3] }`: a rigid move applied AFTER the step's units and up axis, in the part's
 * own millimetres (Y up): point q = r·p + t (r row by row), a direction takes r only. Every reader of the step's mesh turns its
 * numbers through here (kernel.js, krn-build.js, refimport.js, plate-read.js, 3dm-text.js, step-face-names.js), so what is
 * shown, built, read and written is the same.
 * Also the sums behind "Place a scan": typed move and turn, three point pairs, a flat area of a scan onto a plane.
 */
import { fitPlane } from './refgeom.js';

export const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const LIMIT = 1e7;   // mm
const TOL = 1e-6;

export const noPlace = () => ({ r: IDENTITY.slice(), t: [0, 0, 0] });
export const isZero = (p) => !p || (p.r.every((v, i) => Math.abs(v - IDENTITY[i]) < 1e-12) && p.t.every((v) => Math.abs(v) < 1e-12));

const numbers = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => typeof v === 'number' && Number.isFinite(v));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mulS = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a); return l > 0 ? mulS(a, 1 / l) : [0, 0, 0]; };
const tidy = (v) => (Math.abs(v) < 1e-12 ? 0 : Math.abs(v - 1) < 1e-12 ? 1 : Math.abs(v + 1) < 1e-12 ? -1 : v);

/** r·p (p a point or a direction). */
export const turn = (r, p) => [r[0] * p[0] + r[1] * p[1] + r[2] * p[2], r[3] * p[0] + r[4] * p[1] + r[5] * p[2], r[6] * p[0] + r[7] * p[1] + r[8] * p[2]];
const matMul = (a, b) => {
  const o = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return o;
};
export const transpose = (r) => [r[0], r[3], r[6], r[1], r[4], r[7], r[2], r[5], r[8]];
const det = (r) => r[0] * (r[4] * r[8] - r[5] * r[7]) - r[1] * (r[3] * r[8] - r[5] * r[6]) + r[2] * (r[3] * r[7] - r[4] * r[6]);

/** A placement from a file or a script: null when it is damaged or not a rigid move (the 9 numbers are not a rotation). */
export function cleanPlace(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p) || !numbers(p.r, 9) || !numbers(p.t, 3)) return null;
  if (p.t.some((v) => Math.abs(v) > LIMIT)) return null;
  const rr = matMul(p.r, transpose(p.r));
  if (rr.some((v, i) => Math.abs(v - IDENTITY[i]) > TOL) || Math.abs(det(p.r) - 1) > TOL) return null;
  return { r: p.r.map(tidy), t: p.t.map((v) => (Math.abs(v) < 1e-12 ? 0 : v)) };
}

export const point = (place, p) => (isZero(place) ? [p[0], p[1], p[2]] : add(turn(place.r, p), place.t));
export const direction = (place, d) => (isZero(place) ? [d[0], d[1], d[2]] : turn(place.r, d));

/** Positions (mm, Y up) moved in place. No placement: the very same array, untouched. */
export function movePositions(P, place) {
  if (isZero(place)) return P;
  const { r, t } = place;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    P[i] = r[0] * x + r[1] * y + r[2] * z + t[0]; P[i + 1] = r[3] * x + r[4] * y + r[5] * z + t[1]; P[i + 2] = r[6] * x + r[7] * y + r[8] * z + t[2];
  }
  return P;
}

/** File coordinates → the part's, for an import step: its units, its up axis, then its placement. */
export function stepMaps(f, scale) {
  const zup = f.up !== 'y', p = isZero(f.place) ? null : f.place;
  const at = (x, y, z) => {
    const q = zup ? [x * scale, z * scale, -y * scale] : [x * scale, y * scale, z * scale];
    return p ? add(turn(p.r, q), p.t) : q;
  };
  const dir = (x, y, z) => {
    const q = zup ? [x, z, -y] : [x, y, z];
    return p ? turn(p.r, q) : q;
  };
  return { at, dir };
}

/** b first, then a. */
export const compose = (a, b) => ({ r: matMul(a.r, b.r).map(tidy), t: add(turn(a.r, b.t), a.t) });
export const inverse = (p) => { const r = transpose(p.r); return { r, t: mulS(turn(r, p.t), -1) }; };

/** A 4×4 matrix (column by column, as vec.js) for the exact kernel's topology. */
export const matrix4 = (p) => [p.r[0], p.r[3], p.r[6], 0, p.r[1], p.r[4], p.r[7], 0, p.r[2], p.r[5], p.r[8], 0, p.t[0], p.t[1], p.t[2], 1];

export const usesImportPlace = (part) => (part?.features || []).some((f) => f && f.type === 'import' && f.place && !isZero(f.place));

// ------------------------------------------------------------- typed move and turn

const DEG = Math.PI / 180;
/** Turns about X, then Y, then Z (degrees) → rotation. Quarter turns are exact. */
export function fromAngles([ax, ay, az]) {
  const cs = (d) => { const m = ((d % 360) + 360) % 360; return m === 0 ? [1, 0] : m === 90 ? [0, 1] : m === 180 ? [-1, 0] : m === 270 ? [0, -1] : [Math.cos(d * DEG), Math.sin(d * DEG)]; };
  const [cx, sx] = cs(ax), [cy, sy] = cs(ay), [cz, sz] = cs(az);
  return matMul([cz, -sz, 0, sz, cz, 0, 0, 0, 1], matMul([cy, 0, sy, 0, 1, 0, -sy, 0, cy], [1, 0, 0, 0, cx, -sx, 0, sx, cx])).map(tidy);
}
export function anglesOf(r) {
  const sy = Math.max(-1, Math.min(1, -r[6]));
  const out = Math.abs(sy) > 1 - 1e-12
    ? [Math.atan2(sy * r[1], sy * r[2]), Math.asin(sy), 0]
    : [Math.atan2(r[7], r[8]), Math.asin(sy), Math.atan2(r[3], r[0])];
  return out.map((a) => { const d = a / DEG; return Math.abs(d) < 1e-9 ? 0 : d; });
}

/** The placement as typed numbers about a pivot (the scan's own middle before any placement, or the origin): how far the pivot
 *  has moved, and the turns about X, Y, Z. */
export function typedOf(place, pivot = [0, 0, 0]) {
  const p = place || noPlace();
  return { move: sub(point(p, pivot), pivot).map((v) => (Math.abs(v) < 1e-9 ? 0 : v)), angles: anglesOf(p.r) };
}
export function fromTyped({ move, angles }, pivot = [0, 0, 0]) {
  const r = fromAngles(angles);
  return { r, t: sub(add(pivot, move), turn(r, pivot)).map((v) => (Math.abs(v) < 1e-12 ? 0 : v)) };
}

/** The turn (degrees, 0 to 180) of a placement. */
export const turnAngle = (r) => Math.acos(Math.max(-1, Math.min(1, (r[0] + r[4] + r[8] - 1) / 2))) / DEG;

// ------------------------------------------------------------- three point pairs

/** True when the points lie on one line (or on each other). */
export function inLine(pts) {
  const [a, b, c] = pts, u = sub(b, a), v = sub(c, a), big = Math.max(len(u), len(v), len(sub(c, b)));
  return !(big > 1e-9) || len(cross(u, v)) <= 1e-3 * big * big;
}

/** Eigenvector of the largest eigenvalue of a symmetric 4×4 matrix (cyclic Jacobi). */
function largest4(A) {
  const M = A.map((row) => row.slice()), V = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => +(i === j)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) off += Math.abs(M[p][q]);
    if (off < 1e-30) break;
    for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) {
      if (Math.abs(M[p][q]) < 1e-300) continue;
      const th = (M[q][q] - M[p][p]) / (2 * M[p][q]), tn = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(tn * tn + 1), s = tn * c;
      for (let k = 0; k < 4; k++) { const a = M[k][p], b = M[k][q]; M[k][p] = c * a - s * b; M[k][q] = s * a + c * b; }
      for (let k = 0; k < 4; k++) { const a = M[p][k], b = M[q][k]; M[p][k] = c * a - s * b; M[q][k] = s * a + c * b; }
      for (let k = 0; k < 4; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = c * a - s * b; V[k][q] = s * a + c * b; }
    }
  }
  let best = 0;
  for (let i = 1; i < 4; i++) if (M[i][i] > M[best][best]) best = i;
  return V.map((row) => row[best]);
}

/**
 * The rigid move that brings the three `from` points as near as it can to the three `to` points (least squares over all three).
 * → { ok: true, place, left: [3 distances] } | { ok: false, why: 'from_line' | 'to_line' }
 */
export function threePoint(from, to) {
  if (inLine(from)) return { ok: false, why: 'from_line' };
  if (inLine(to)) return { ok: false, why: 'to_line' };
  const mid = (l) => mulS(add(add(l[0], l[1]), l[2]), 1 / 3), a = mid(from), b = mid(to);
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let n = 0; n < 3; n++) {
    const p = sub(from[n], a), q = sub(to[n], b);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S[i][j] += p[i] * q[j];
  }
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S;
  const [w, x, y, z] = largest4([
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
  ]);
  const l = Math.hypot(w, x, y, z), [qw, qx, qy, qz] = [w / l, x / l, y / l, z / l];
  const r = [
    1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw),
    2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw),
    2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy),
  ].map(tidy);
  const place = { r, t: sub(b, turn(r, a)) };
  return { ok: true, place, left: from.map((p, n) => len(sub(point(place, p), to[n]))) };
}

// ------------------------------------------------------------- a flat area of a scan onto a plane

/** Corners at the same place are one corner (an STL holds each triangle's own). → Int32Array corner → joined number. */
function welded(P, size) {
  const step = Math.max(size * 1e-6, 1e-6), seen = new Map(), out = new Int32Array(P.length / 3);
  for (let i = 0; i < P.length / 3; i++) {
    const key = `${Math.round(P[i * 3] / step)},${Math.round(P[i * 3 + 1] / step)},${Math.round(P[i * 3 + 2] / step)}`;
    let n = seen.get(key);
    if (n === undefined) { n = seen.size; seen.set(key, n); }
    out[i] = n;
  }
  return out;
}

const PLANE_SAMPLES = 3000;

/**
 * The flat area of a mesh around triangle `seed`: neighbours whose face points within `angle` degrees of the area's own mean
 * direction, grown edge by edge. A plane is fitted to its corners. → { tris: [..], o, n (unit, the side the triangles face),
 * area (mm²), rms, max (mm from the plane) } | null.
 */
export function flatRegion(P, I, seed, angle = 3) {
  const nt = I.length / 3;
  if (!Number.isInteger(seed) || seed < 0 || seed >= nt) return null;
  let size = 0;
  for (let i = 0; i < P.length; i++) size = Math.max(size, Math.abs(P[i]));
  const id = welded(P, size || 1);
  const corner = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  const vec = (t) => { const a = corner(I[t * 3]); return cross(sub(corner(I[t * 3 + 1]), a), sub(corner(I[t * 3 + 2]), a)); };   // twice the area, along the normal
  const edges = new Map(), key = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const e = key(id[I[t * 3 + k]], id[I[t * 3 + (k + 1) % 3]]), l = edges.get(e);
    if (l) l.push(t); else edges.set(e, [t]);
  }
  const limit = Math.cos(Math.max(0.01, Math.min(60, angle)) * DEG);
  let sum = vec(seed), first = unit(sum);
  if (!len(sum)) return null;
  const taken = new Uint8Array(nt), list = [seed], queue = [seed];
  taken[seed] = 1;
  while (queue.length) {
    const t = queue.pop();
    for (let k = 0; k < 3; k++) for (const o of edges.get(key(id[I[t * 3 + k]], id[I[t * 3 + (k + 1) % 3]])) || []) {
      if (taken[o]) continue;
      const v = vec(o), l = len(v);
      if (!(l > 0) || dot(v, first) < limit * l) continue;
      taken[o] = 1; list.push(o); queue.push(o);
      sum = add(sum, v); first = unit(sum);
    }
  }
  const corners = new Set();
  for (const t of list) for (let k = 0; k < 3; k++) corners.add(I[t * 3 + k]);
  const all = [...corners], every = Math.max(1, Math.ceil(all.length / PLANE_SAMPLES)), pts = [];
  for (let i = 0; i < all.length; i += every) pts.push(corner(all[i]));
  const fit = fitPlane(pts);
  if (!fit) return null;
  const n = dot(fit.n, first) < 0 ? mulS(fit.n, -1) : unit(fit.n);
  let rms = 0, max = 0;
  for (const v of all) { const d = dot(sub(corner(v), fit.o), n); rms += d * d; max = Math.max(max, Math.abs(d)); }
  return { tris: list, o: fit.o, n, area: list.reduce((s, t) => s + len(vec(t)) / 2, 0), rms: Math.sqrt(rms / all.length), max };
}

/** The smallest turn that takes unit vector a onto unit vector b. */
export function turnOnto(a, b) {
  const c = Math.max(-1, Math.min(1, dot(a, b))), v = cross(a, b), s = len(v);
  let axis;
  if (s > 1e-12) axis = mulS(v, 1 / s);
  else if (c > 0) return IDENTITY.slice();
  else axis = unit(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));   // opposite: any axis square to a
  const [x, y, z] = axis, k = 1 - c;
  return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k].map(tidy);
}

/**
 * The move that lays a flat area {o, n} on a plane {o, n}: turned about the area's own middle by the least it takes, then
 * shifted square to the plane only, so it stays where it was within the plane. `toward` 'face' keeps the area facing as the
 * face does; 'plane' (a plane has no outside) takes whichever side needs the smaller turn; flip takes the other side.
 */
export function ontoPlane(area, plane, { toward = 'face', flip = false } = {}) {
  let m = unit(plane.n);
  if (toward === 'plane' && dot(area.n, m) < 0) m = mulS(m, -1);
  if (flip) m = mulS(m, -1);
  const r = turnOnto(area.n, m), o = area.o;
  const about = { r, t: sub(o, turn(r, o)) };
  const n = unit(plane.n), lift = mulS(n, dot(sub(plane.o, o), n));
  return { r, t: add(about.t, lift) };
}
