/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — numbers and geometry only; the words are in sketchview.js and the panels. */
/**
 * sketch-comb.js — 0.14 MW.535: a curvature comb on sketch curves (DOM-free; plain [x, y] arrays in sketch units, mm).
 *
 * Splines, ellipses and conics are B-splines (sketch-spline.js: signed curvature from the first two derivatives, so rational forms
 * are exact); arcs and circles are closed form, 1/r exactly. Lines have no comb. Nothing here changes how a curve is stored.
 *
 *   clean(raw) → { on, limit, len, dens }            what a sketch keeps (sk.comb); limit null = off
 *   cleanView(raw) → { len, dens }                    what the part keeps for every comb (sketch and Surfaces panel)
 *   build(sk, opts) → { curves: [{ id, pts: [{ p, k, n }], kMax, at, broke }], kMax, rMin, broken, scale }
 *        pts: the sampled points, k the signed curvature (left turn positive), n the unit left normal; at: the point of the
 *        largest |k| ({ p, k, r, n, c }: the fitting circle's centre c), broke: the stretches (index pairs) tighter than the limit.
 *   teeth(curveResult, scale) → [{ p, q }]            q = p − scale·k·n (away from the centre), the line along the tips joins the q's
 */
import * as S from './sketch.js';
import * as SP from './sketch-spline.js';

export const DEF = { len: 0.1, dens: 64 };
export const LIM = { len: [0.02, 0.5], dens: [8, 256] };
const fin = (x) => typeof x === 'number' && Number.isFinite(x);
const clamp = (v, [a, b]) => Math.max(a, Math.min(b, v));

export function cleanView(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return { len: fin(r.len) ? clamp(r.len, LIM.len) : DEF.len, dens: fin(r.dens) ? Math.round(clamp(r.dens, LIM.dens)) : DEF.dens };
}

export function clean(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return { on: r.on === true, limit: fin(r.limit) && r.limit > 0 && r.limit < 1e7 ? r.limit : null };
}

/** One entity as sampled points with curvature, or null (lines, points, anything with no curvature to show). */
function sample(sk, e, n) {
  if (e.type === 'circle') {
    const c = S.pointXY(sk, e.c), r = e.r, k = 1 / r;
    return { closed: true, pts: Array.from({ length: n + 1 }, (_, i) => { const a = 2 * Math.PI * i / n; return { p: [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)], k, n: [-Math.cos(a), -Math.sin(a)] }; }) };
  }
  if (e.type === 'arc') {
    const { c, r, a0, sweep } = S.arcAngles(sk, e), k = 1 / r;
    return { pts: Array.from({ length: n + 1 }, (_, i) => { const a = a0 + sweep * i / n; return { p: [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)], k, n: [-Math.cos(a), -Math.sin(a)] }; }) };
  }
  if (!S.isBSCurve(e)) return null;
  const c = S.splineCurve(sk, e), [lo, hi] = SP.domain(c);
  const pts = [];
  const at = (u) => {
    const [p, d1] = SP.derivsAt(c, u, 1), l = Math.hypot(d1[0], d1[1]) || 1e-300;
    return { p, k: SP.curvatureAt(c, u), n: [-d1[1] / l, d1[0] / l], u };
  };
  // a point at every knot (corners of a fit spline's pieces) and n steps between: even in parameter, which follows the curve's own pace
  const knots = [...new Set(c.knots.filter((u) => u >= lo && u <= hi))].sort((a, b) => a - b);
  const per = Math.max(1, Math.round(n / Math.max(1, knots.length - 1)));
  for (let s = 0; s + 1 < knots.length; s++) for (let i = 0; i < per; i++) pts.push(at(knots[s] + (knots[s + 1] - knots[s]) * i / per));
  pts.push(at(hi));
  return { pts, c, lo, hi, closed: !!c.closed || !!c.periodic };
}

/** The largest |k| of a sampled curve, refined by golden-section on the curve itself (splines) so the mark is not a sample point. */
function tightest(s) {
  let bi = 0;
  s.pts.forEach((q, i) => { if (Math.abs(q.k) > Math.abs(s.pts[bi].k)) bi = i; });
  let best = s.pts[bi];
  if (s.c && s.pts[bi].u !== undefined) {
    const a0 = s.pts[Math.max(0, bi - 1)].u, b0 = s.pts[Math.min(s.pts.length - 1, bi + 1)].u;
    const f = (u) => Math.abs(SP.curvatureAt(s.c, u));
    let a = a0, b = b0; const g = (Math.sqrt(5) - 1) / 2;
    for (let it = 0; it < 60 && b - a > 1e-12; it++) {
      const x1 = b - g * (b - a), x2 = a + g * (b - a);
      if (f(x1) > f(x2)) b = x2; else a = x1;
    }
    const u = (a + b) / 2;
    if (f(u) >= Math.abs(best.k)) { const [p, d1] = SP.derivsAt(s.c, u, 1), l = Math.hypot(d1[0], d1[1]) || 1e-300; best = { p, k: SP.curvatureAt(s.c, u), n: [-d1[1] / l, d1[0] / l], u }; }
  }
  const r = best.k !== 0 ? 1 / Math.abs(best.k) : Infinity;
  const sgn = Math.sign(best.k) || 1;
  return { p: best.p, k: best.k, r, n: best.n, c: Number.isFinite(r) ? [best.p[0] + best.n[0] * r * sgn, best.p[1] + best.n[1] * r * sgn] : null };
}

export function build(sk, { limit = null, len = DEF.len, dens = DEF.dens } = {}) {
  const curves = [];
  let kMax = 0, size = 0;
  for (const e of sk.entities) {
    if (e.type === 'point' || e.type === 'line') continue;
    let s; try { s = sample(sk, e, Math.max(8, dens)); } catch { continue; }
    if (!s || s.pts.length < 2) continue;
    let length = 0;
    for (let i = 0; i + 1 < s.pts.length; i++) length += Math.hypot(s.pts[i + 1].p[0] - s.pts[i].p[0], s.pts[i + 1].p[1] - s.pts[i].p[1]);
    const at = tightest(s), m = Math.abs(at.k);
    const broke = [];
    if (limit && limit > 0) for (let i = 0; i + 1 < s.pts.length; i++) if (Math.max(Math.abs(s.pts[i].k), Math.abs(s.pts[i + 1].k)) > 1 / limit * (1 + 1e-12)) broke.push(i);
    kMax = Math.max(kMax, m); size = Math.max(size, length);
    curves.push({ id: e.id, pts: s.pts, kMax: m, at, broke, length });
  }
  const scale = kMax > 0 ? (len * size) / kMax : 0;
  return { curves, kMax, rMin: kMax > 0 ? 1 / kMax : Infinity, broken: curves.filter((c) => c.broke.length).length, scale };
}

export function teeth(c, scale) {
  return c.pts.map((q) => ({ p: q.p, q: [q.p[0] - scale * q.k * q.n[0], q.p[1] - scale * q.k * q.n[1]] }));
}

/** A radius for people: five significant figures. */
export const radiusText = (r) => (Number.isFinite(r) ? String(Number(r.toPrecision(5))) : '∞');
