/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dxf-space-fit.js — a curve of a DXF (an ellipse, a spline) as splines of the 3D sketch (MW.1509), DOM-free. The sketch's spline
 * is a cubic on a clamped uniform knot vector with 4 to 50 control points (a parabola with three), so a curve that is one already
 * is taken exactly; any other is fitted by least squares, keeping its end points and end directions, and cut in two until the
 * largest distance is within `tol`.
 *
 *   sketchSplines(curve, tol) → { parts: [{ cvs: [[x,y,z]] }], dev (largest distance measured, mm), exact } | null
 */
import * as CRV from './nurbs/curve.js';
import { clampedUniform } from './sketch-spline.js';

const MAX_CVS = 50, COUNTS = [4, 5, 6, 8, 11, 15, 20, 28, 38, MAX_CVS], DEPTH = 8, SAMPLES = 240;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The curve already is a sketch spline: nothing is fitted. */
function already(curve) {
  const n = curve.cvs.length, deg = curve.deg;
  if (curve.w && curve.w.some((w) => Math.abs(w - curve.w[0]) > 1e-12)) return false;
  if (!((deg === 3 && n >= 4 && n <= MAX_CVS) || (deg === 2 && n === 3))) return false;
  const want = clampedUniform(n, deg), k = curve.knots, lo = k[0], span = k[k.length - 1] - lo, wspan = want[want.length - 1] - want[0];
  return k.length === want.length && span > 0 && k.every((v, i) => Math.abs((v - lo) / span - (want[i] - want[0]) / wspan) < 1e-9);
}

/** Values of the n cubic (deg) basis functions at u. */
function basis(knots, deg, n, u) {
  const N = new Array(n).fill(0);
  let s = deg;
  while (s < n - 1 && u >= knots[s + 1]) s++;
  const v = [1], left = [], right = [];
  for (let j = 1; j <= deg; j++) {
    left[j] = u - knots[s + 1 - j]; right[j] = knots[s + j] - u;
    let saved = 0;
    for (let r = 0; r < j; r++) { const t = v[r] / (right[r + 1] + left[j - r]); v[r] = saved + right[r + 1] * t; saved = left[j - r] * t; }
    v[j] = saved;
  }
  for (let j = 0; j <= deg; j++) N[s - deg + j] = v[j];
  return N;
}

function solveDense(A, b) {
  const m = b.length;
  for (let c = 0; c < m; c++) {
    let p = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (!(Math.abs(A[p][c]) > 1e-14)) return null;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < m; r++) {
      const f = A[r][c] / A[c][c];
      if (!f) continue;
      for (let k = c; k < m; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const x = new Array(m);
  for (let r = m - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < m; k++) s -= A[r][k] * x[k]; x[r] = s / A[r][r]; }
  return x;
}

/** n control points through the ends of `pts`, leaving along t0 and arriving along t1, nearest the points at parameters `us`. */
function solveCvs(pts, us, n, t0, t1) {
  const knots = clampedUniform(n, 3), top = knots[knots.length - 1], P0 = pts[0], Pn = pts[pts.length - 1];
  // control points 1 and n-2 slide along the end directions; the others are free
  const size = 2 + 3 * (n - 4), A = Array.from({ length: size }, () => new Array(size).fill(0)), b = new Array(size).fill(0);
  for (let i = 1; i < pts.length - 1; i++) {
    const N = basis(knots, 3, n, us[i] * top);
    for (let k = 0; k < 3; k++) {
      const row = [], rhs = pts[i][k] - (N[0] + N[1]) * P0[k] - (N[n - 1] + N[n - 2]) * Pn[k];
      if (N[1] * t0[k]) row.push([0, N[1] * t0[k]]);
      if (N[n - 2] * t1[k]) row.push([1, -N[n - 2] * t1[k]]);
      for (let j = 2; j < n - 2; j++) if (N[j]) row.push([2 + 3 * (j - 2) + k, N[j]]);
      for (const [p, v] of row) { b[p] += v * rhs; for (const [q, w] of row) A[p][q] += v * w; }
    }
  }
  for (let i = 0; i < size; i++) A[i][i] += 1e-10;
  const x = solveDense(A, b);
  if (!x) return null;
  const cvs = [P0, P0.map((v, k) => v + x[0] * t0[k])];
  for (let j = 2; j < n - 2; j++) cvs.push([0, 1, 2].map((k) => x[2 + 3 * (j - 2) + k]));
  cvs.push(Pn.map((v, k) => v - x[1] * t1[k]), Pn);
  return { deg: 3, knots, cvs, w: null };
}

/** The parameter of the point of `c` nearest p, starting from u (Newton on the squared distance). */
function nearest(c, p, u) {
  const [lo, hi] = CRV.domain(c);
  for (let i = 0; i < 6; i++) {
    const [q, d1, d2] = CRV.derivs(c, u, 2), r = sub(q, p), g = dot(r, d1), h = dot(d1, d1) + dot(r, d2);
    if (!(h > 0)) break;
    u = Math.max(lo, Math.min(hi, u - g / h));
  }
  return u;
}

function fitRange(curve, u0, u1, tol) {
  const pts = [];
  for (let i = 0; i <= SAMPLES; i++) pts.push(CRV.point(curve, u0 + (u1 - u0) * i / SAMPLES).slice(0, 3));
  const run = [0];
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + dist(pts[i - 1], pts[i]));
  const total = run[run.length - 1];
  if (!(total > 1e-9)) return null;
  const dirAt = (u, fallback) => { const d = CRV.derivs(curve, u, 1)[1], l = Math.hypot(d[0], d[1], d[2]); return l > 1e-9 ? [d[0] / l, d[1] / l, d[2] / l] : fallback; };
  const chord = (a, b) => { const d = sub(b, a), l = Math.hypot(...d) || 1; return d.map((v) => v / l); };
  const t0 = dirAt(u0, chord(pts[0], pts[1])), t1 = dirAt(u1, chord(pts[SAMPLES - 1], pts[SAMPLES]));
  for (const n of COUNTS) {
    let us = run.map((s) => s / total), c = null, dev = Infinity;
    for (let pass = 0; pass < 5; pass++) {
      c = solveCvs(pts, us, n, t0, t1);
      if (!c) break;
      const [lo, hi] = CRV.domain(c);
      dev = 0;
      us = pts.map((p, i) => {
        if (!i || i === SAMPLES) return i ? 1 : 0;
        const u = nearest(c, p, lo + (hi - lo) * us[i]);
        dev = Math.max(dev, dist(CRV.point(c, u), p));
        return (u - lo) / (hi - lo);
      });
      if (dev <= tol * 0.9) break;
    }
    if (!c || dev > tol * 0.9) continue;
    // and the fit must not wander off between the samples
    const [lo, hi] = CRV.domain(c);
    let k = 0, far = 0;
    for (let i = 1; i < 120; i++) {
      const q = CRV.point(c, lo + (hi - lo) * i / 120);
      let best = Infinity;
      for (let j = 0; j < SAMPLES; j++) {
        const a = pts[j], ab = sub(pts[j + 1], a), l2 = dot(ab, ab), s = l2 ? Math.max(0, Math.min(1, dot(sub(q, a), ab) / l2)) : 0;
        const d = Math.hypot(q[0] - a[0] - ab[0] * s, q[1] - a[1] - ab[1] * s, q[2] - a[2] - ab[2] * s);
        if (d < best) { best = d; k = j; }
      }
      const exact = dist(CRV.point(curve, nearest(curve, q, u0 + (u1 - u0) * (k + 0.5) / SAMPLES)), q);
      far = Math.max(far, Math.min(best, exact));
    }
    if (far <= tol) return { cvs: c.cvs, dev: Math.max(dev, far) };
  }
  return null;
}

export function sketchSplines(curve, tol = 0.01) {
  const [lo, hi] = CRV.domain(curve), a = CRV.point(curve, lo), b = CRV.point(curve, hi);
  const closed = dist(a, b) <= tol;
  if (!closed && already(curve)) return { parts: [{ cvs: curve.cvs.map((p) => p.slice(0, 3)) }], dev: 0, exact: true };
  const parts = [];
  let dev = 0;
  const walk = (u0, u1, depth) => {
    const got = fitRange(curve, u0, u1, tol);
    if (got) { parts.push({ cvs: got.cvs }); dev = Math.max(dev, got.dev); return true; }
    if (depth >= DEPTH || parts.length > 200) return false;
    const m = (u0 + u1) / 2;
    return walk(u0, m, depth + 1) && walk(m, u1, depth + 1);
  };
  // a closed curve needs two splines at least: a spline does not end on the point it starts from
  const ok = closed ? walk(lo, (lo + hi) / 2, 0) && walk((lo + hi) / 2, hi, 0) : walk(lo, hi, 0);
  return ok ? { parts, dev, exact: false } : null;
}
