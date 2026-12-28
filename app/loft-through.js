/* SPDX-License-Identifier: Apache-2.0 */
/**
 * loft-through.js — 0.16 MW.1775: "Straight through", a loft that crosses a chosen inner section square to it (DOM-free; our own
 * construction). The loft's spline gets one first-derivative row at that section: along the normal of the section's plane, turned to
 * the way the loft runs, at strength × the natural speed (the mean of chord ÷ parameter step to the two neighbors). The same vector
 * goes to every control point, so every side face and every corner leave alike. The finished faces are then measured: the angle at
 * the section, and whether they fold or cut through one another.
 *
 *   throughRows(through, mids, t, { closed, to }) → [{ i, v }]   through: per section null | { n, strength }
 *   checkThrough(N, faces, list, { guides })      → { angle }    list: [{ k, v (surface parameter), n, name }]
 * Both throw LoftRefuse(code, vars): through_two · through_flat · through_off · through_guide · through_fold.
 */
import * as V from './vec.js';
import { LoftRefuse } from './loft-refuse.js';

export const ANGLE_TOL = 0.5;                       // degrees
const FLAT = Math.sin((10 * Math.PI) / 180);        // a plane closer than this to the way the loft goes cannot be crossed square
const refuse = (code, vars) => { throw new LoftRefuse(code, vars); };

/** The sections that count as inner: all of a ring, else all but the first and the last (`to`: also the last drawn one, before a point). */
export const innerOf = (through, { closed = false, to = null } = {}) => {
  const n = through ? through.length : 0, last = to ?? n - 2;
  return through ? through.map((x, k) => (x && (closed || (k > 0 && k <= last)) ? k : -1)).filter((k) => k >= 0) : [];
};

/**
 * `mids`: the middle of every section (and of the point, when the loft ends in one); `t`: the loft parameters (one more than `mids`
 * round a ring, the parameter at which the first section comes round). `names`: the sections' names.
 */
export function throughRows(through, mids, t, { closed = false, to = null, names = [] } = {}) {
  const inner = innerOf(through, { closed, to }), m = mids.length;
  if (!inner.length) { if (!closed && m < 3 && through?.some(Boolean)) refuse('through_two'); return []; }
  return inner.map((i) => {
    const prev = closed ? (i + m - 1) % m : i - 1, next = closed ? (i + 1) % m : i + 1;
    const n = V.norm(through[i].n), chord = V.sub(mids[next], mids[prev]), c = V.len(chord) > 0 ? V.dot(n, V.norm(chord)) : 0;
    if (!(Math.abs(c) >= FLAT)) refuse('through_flat', { section: names[i] || String(i + 1) });
    const dtNext = closed && next === 0 ? t[t.length - 1] - t[i] : t[next] - t[i];
    const dtPrev = closed && i === 0 ? t[t.length - 1] - t[prev] : t[i] - t[prev];
    const speed = (V.len(V.sub(mids[next], mids[i])) / dtNext + V.len(V.sub(mids[i], mids[prev])) / dtPrev) / 2;
    return { i, v: V.mul(n, (c < 0 ? -1 : 1) * speed * (through[i].strength ?? 1)), n: c < 0 ? V.mul(n, -1) : n };
  });
}

/** The angle between the faces' run along the loft and the wanted direction, at the parameter v (degrees, the largest). */
function angleAt(N, faces, v, n) {
  let worst = 0;
  for (const s of faces) for (let q = 0; q <= 24; q++) {
    const u = 0.002 + (0.996 * q) / 24, f = N.surface.forms(s, u, v), l = V.len(f.Sv);
    if (!(l > 0)) continue;
    worst = Math.max(worst, (Math.acos(Math.max(-1, Math.min(1, V.dot(f.Sv, n) / l))) * 180) / Math.PI);
  }
  return worst;
}

export function checkThrough(N, faces, list, { guides = [] } = {}) {
  if (!list.length) return null;
  let angle = 0;
  for (const x of list) {
    const a = angleAt(N, faces, x.v, x.n);
    if (!(a <= ANGLE_TOL)) refuse(guides.length ? 'through_guide' : 'through_off', { section: x.name, angle: +a.toFixed(1), guide: guides.join(', ') });
    angle = Math.max(angle, a);
  }
  const at = foldAt(N, faces);
  if (at !== null) refuse('through_fold', { section: list.reduce((b, x) => (Math.abs(x.v - at) < Math.abs(b.v - at) ? x : b)).name });
  return { angle };
}

// ---------------------------------------------------------------------------------------------- folded or self-crossing faces
const NU = 16, NV = 64;

/** Where the faces fold back on themselves or cut through one another: the loft parameter there, or null. Sampled. */
export function foldAt(N, faces) {
  const tris = [];
  for (const s of faces) {
    const P = [], nrm = [];
    for (let i = 0; i <= NU; i++) {
      const u = i / NU;
      P.push([]); nrm.push([]);
      for (let j = 0; j <= NV; j++) {
        const v = j / NV;
        P[i].push(N.surface.point(s, u, v));
        const f = N.surface.forms(s, Math.min(0.999, Math.max(0.001, u)), Math.min(0.999, Math.max(0.001, v)));
        nrm[i].push(V.cross(f.Su, f.Sv));
      }
    }
    // the normal turning back between neighboring samples
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
      if (i < NU && V.dot(nrm[i][j], nrm[i + 1][j]) < 0 && sharp(s, 'u', i / NU, (i + 1) / NU) === false) return (j + 0) / NV;
      if (j < NV && V.dot(nrm[i][j], nrm[i][j + 1]) < 0 && sharp(s, 'v', j / NV, (j + 1) / NV) === false) return (j + 0.5) / NV;
    }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const v = (j + 0.5) / NV;
      tris.push({ p: [P[i][j], P[i + 1][j], P[i + 1][j + 1]], v }, { p: [P[i][j], P[i + 1][j + 1], P[i][j + 1]], v });
    }
  }
  for (const x of tris) {
    x.lo = [0, 1, 2].map((k) => Math.min(x.p[0][k], x.p[1][k], x.p[2][k]));
    x.hi = [0, 1, 2].map((k) => Math.max(x.p[0][k], x.p[1][k], x.p[2][k]));
  }
  tris.sort((a, b) => a.lo[0] - b.lo[0]);
  const size = Math.max(...[0, 1, 2].map((k) => Math.max(...tris.map((x) => x.hi[k])) - Math.min(...tris.map((x) => x.lo[k])))), eps = 1e-6 * size;
  const near = (a, b) => Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps && Math.abs(a[2] - b[2]) <= eps;
  for (let i = 0; i < tris.length; i++) {
    const a = tris[i];
    for (let j = i + 1; j < tris.length && tris[j].lo[0] <= a.hi[0]; j++) {
      const b = tris[j];
      if (a.lo[1] > b.hi[1] || b.lo[1] > a.hi[1] || a.lo[2] > b.hi[2] || b.lo[2] > a.hi[2]) continue;
      if (a.p.some((p) => b.p.some((q) => near(p, q)))) continue;   // neighbors share a corner
      if (pierces(a.p, b.p) || pierces(b.p, a.p)) return a.v;
    }
  }
  return null;
}

/** A crease of the surface between the two parameters (a knot as often as the degree): its normals may differ. */
function sharp(s, dir, a, b) {
  const U = dir === 'u' ? s.knotsU : s.knotsV, p = dir === 'u' ? s.degU : s.degV;
  for (const k of U) if (k > a - 1e-12 && k < b + 1e-12 && k > U[0] && k < U[U.length - 1] && U.filter((x) => x === k).length >= p) return true;
  return false;
}

/** Does an edge of triangle A go through the inside of triangle B (touching does not count)? */
function pierces(A, B) {
  const e1 = V.sub(B[1], B[0]), e2 = V.sub(B[2], B[0]), E = 1e-7;
  for (let k = 0; k < 3; k++) {
    const o = A[k], d = V.sub(A[(k + 1) % 3], o), p = V.cross(d, e2), det = V.dot(e1, p);
    if (Math.abs(det) <= 1e-12 * V.len(d) * V.len(e1) * V.len(e2)) continue;
    const s = V.sub(o, B[0]), u = V.dot(s, p) / det, q = V.cross(s, e1), w = V.dot(d, q) / det, x = V.dot(e2, q) / det;
    if (u > E && w > E && u + w < 1 - E && x > E && x < 1 - E) return true;
  }
  return false;
}
