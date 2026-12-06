/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-from.js — 0.13 ORS4.24 (session part-13): sketch curves made from numbers. Pure functions (no DOM); the canvas steps
 * are in sketch-draw-shapes.js.
 *
 *   naca4(code, chord, n)            the published NACA four-digit section (mean line + thickness, closed trailing edge) as
 *                                    points from the trailing edge over the top to the leading edge and back under it
 *   readAirfoil(text)                points from a coordinate file a person supplies: Selig order (TE, upper, LE, lower, TE) or
 *                                    Lednicer (upper block then lower block, both from the LE), scaled to a chord of 1
 *   addAirfoil(sk, pts, at, chord, angle)   one open fit spline through them, its two trailing-edge ends tied (Coincident)
 *   formulaPoints(f) / addFormulaCurve(sk, f, at)   a curve x(t), y(t) (expr.js: never eval; trigonometry in degrees) as a fit
 *                                    spline that remembers its formula (`formula` on the spline: the Formula tool edits it again)
 * Fit splines pass through every point exactly; between them the curve is the spline's, and the tests measure how far that is.
 */
import * as S from './sketch.js';
import { parse, evaluate } from './expr.js';
import { t as tr } from './i18n.js';

const err = (key, vars) => new Error(tr('model.sketch_from.' + key, vars));

// ---------------------------------------------------------------- NACA four-digit sections

/** Thickness of a NACA 00xx section at x (chord 1), closed trailing edge (last coefficient −0.1036). */
export const nacaThickness = (t, x) => 5 * t * (0.2969 * Math.sqrt(x) - 0.1260 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);

/** '2412' → { m: 0.02, p: 0.4, t: 0.12 }; null when it is not four digits with a thickness. */
export function nacaParams(code) {
  const s = String(code).trim().replace(/^naca\s*/i, '');
  if (!/^\d{4}$/.test(s)) return null;
  const m = +s[0] / 100, p = +s[1] / 10, t = +s.slice(2) / 100;
  if (!(t > 0) || (m > 0 && !(p > 0))) return null;
  return { m, p, t };
}

/** Points (chord 1, leading edge at the origin) from the trailing edge over the upper side to the leading edge and back under it. */
export function naca4(code, n = 40) {
  const q = nacaParams(code);
  if (!q) throw err('naca_code');
  const { m, p, t } = q;
  const side = (sign) => {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const x = (1 - Math.cos(Math.PI * i / n)) / 2;   // cosine spacing: close together at both edges
      const yt = nacaThickness(t, x);
      let yc = 0, dy = 0;
      if (m > 0) {
        if (x < p) { yc = m / (p * p) * (2 * p * x - x * x); dy = 2 * m / (p * p) * (p - x); }
        else { yc = m / ((1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x); dy = 2 * m / ((1 - p) ** 2) * (p - x); }
      }
      const th = Math.atan(dy);
      out.push([x - sign * yt * Math.sin(th), yc + sign * yt * Math.cos(th)]);
    }
    return out;
  };
  const upper = side(1).reverse(), lower = side(-1);
  return [...upper, ...lower.slice(1)];   // TE … LE … TE (the LE point once)
}

// ---------------------------------------------------------------- coordinate files

/** A Selig or Lednicer .dat text → points TE, upper, LE, lower, TE, scaled to a chord of 1 with the LE at the origin. */
export function readAirfoil(text) {
  const rows = [];
  for (const line of String(text).split(/\r?\n/)) {
    const nums = line.trim().split(/[\s,;]+/).filter(Boolean).map(Number);
    if (nums.length === 2 && nums.every(Number.isFinite)) rows.push(nums);
  }
  if (rows.length < 5) throw err('file_few');
  let pts = rows;
  // Lednicer: the first pair holds the two blocks' point counts (both > 1)
  if (rows[0][0] > 1.5 && rows[0][1] > 1.5 && Number.isInteger(rows[0][0]) && Number.isInteger(rows[0][1])) {
    const nu = rows[0][0], nl = rows[0][1], body = rows.slice(1);
    if (body.length < nu + nl) throw err('file_counts');
    const up = body.slice(0, nu), lo = body.slice(nu, nu + nl);
    pts = [...up.reverse(), ...lo.slice(1)];
  }
  const xs = pts.map((q) => q[0]);
  const lo = Math.min(...xs), hi = Math.max(...xs), c = hi - lo;
  if (!(c > 0)) throw err('file_chord');
  const le = pts.reduce((b, q) => (q[0] < b[0] ? q : b), pts[0]);
  const out = pts.map((q) => [(q[0] - le[0]) / c, (q[1] - le[1]) / c]);
  // drop points that repeat the one before (some files list the LE twice)
  return out.filter((q, i) => !i || Math.hypot(q[0] - out[i - 1][0], q[1] - out[i - 1][1]) > 1e-12);
}

/** One open fit spline through the points (chord 1) scaled to `chord`, turned by `angle` degrees, its LE at `at`. */
export function addAirfoil(sk, pts, at = [0, 0], chord = 100, angle = 0) {
  if (!(chord > 0)) throw err('chord');
  if (pts.length < 5) throw err('file_few');
  const a = angle * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
  const P = pts.map(([x, y]) => [at[0] + chord * (x * co - y * si), at[1] + chord * (x * si + y * co)]);
  const first = P[0], last = P[P.length - 1];
  const closedTE = Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-9 * chord;
  const sp = S.addSpline(sk, P, { kind: 'fit' });
  const made = [sp.id];
  if (closedTE) S.addConstraint(sk, 'coincident', [sp.pts[0], sp.pts[sp.pts.length - 1]]);
  else made.push(S.addLine(sk, sp.pts[sp.pts.length - 1], sp.pts[0]).id);   // an open trailing edge is closed by a straight line
  return { spline: sp.id, made, points: sp.pts.length };
}

// ---------------------------------------------------------------- formula curves

export const FORMULA_MAX = 400;

/** Points of x(t), y(t) for t from t0 to t1 in n steps. f = { x, y, t0, t1, n }. */
export function formulaPoints(f) {
  const n = Math.round(f.n ?? 64);
  if (!(n >= 2 && n <= FORMULA_MAX)) throw err('formula_steps', { max: FORMULA_MAX });
  if (!Number.isFinite(f.t0) || !Number.isFinite(f.t1) || f.t0 === f.t1) throw err('formula_range');
  const px = parse(String(f.x), ['t']), py = parse(String(f.y), ['t']);
  for (const q of [px, py]) if (!q.ok) throw err('formula_bad', { why: q.error });
  const ax = px.ast, ay = py.ast;
  const out = [];
  for (let i = 0; i <= n; i++) {
    const tv = f.t0 + (f.t1 - f.t0) * i / n;
    let x, y;
    try { x = evaluate(ax, { t: tv }); y = evaluate(ay, { t: tv }); } catch (e) { throw err('formula_at', { t: +tv.toPrecision(6), why: e.message }); }
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw err('formula_at', { t: +tv.toPrecision(6), why: '' });
    out.push([x, y]);
  }
  return out;
}

/** A fit spline through x(t), y(t), moved by `at`; closed when it ends where it starts. It remembers the formula. */
export function addFormulaCurve(sk, f, at = [0, 0]) {
  const pts = formulaPoints(f).map(([x, y]) => [x + at[0], y + at[1]]);
  const span = Math.max(1, ...pts.map((q) => Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1])));
  const closed = Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) <= 1e-9 * span;
  const use = closed ? pts.slice(0, -1) : pts;
  // drop repeats (a formula that stands still for a step)
  const clean = use.filter((q, i) => !i || Math.hypot(q[0] - use[i - 1][0], q[1] - use[i - 1][1]) > 1e-12 * span);
  const sp = S.addSpline(sk, clean, { kind: 'fit', closed });
  S.byId(sk, sp.id).formula = { x: String(f.x), y: String(f.y), t0: f.t0, t1: f.t1, n: Math.round(f.n ?? 64), at: [at[0], at[1]] };
  return { spline: sp.id, made: [sp.id], closed, points: clean.length };
}

/** Change a formula curve: the old spline and its points go, a new one with the new formula takes its place. */
export function replaceFormulaCurve(sk, id, f) {
  const e = S.byId(sk, id);
  if (!e?.formula) throw err('formula_not');
  const at = f.at || e.formula.at || [0, 0];
  S.removeEntities(sk, [id]);
  return addFormulaCurve(sk, f, at);
}
