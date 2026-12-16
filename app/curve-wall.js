/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curve-wall.js — the sketch curves a Rib or a Web is made from, as pieces in sketch coordinates (DOM-free; 0.15 MW.714).
 *
 *   piece  { k: 'l', a, b } · { k: 'a', a, b, c, r, ccw } · { k: 's', a, b, bs }   a, b: its two ends; bs: an open B-spline
 *          (sketch-spline.js form; a spline's own curve, an ellipse's rational form: the same curve, nothing flattened)
 *   ring   { ring: true, bs }   a whole ellipse or a closed spline
 *
 * The polylines made here only DECIDE (does a chain cross itself, does it run one way); the solids are built on the curves.
 */
import { pointXY, curveBS } from './sketch.js';
import * as SPL from './sketch-spline.js';

/** The curve kinds that go in as 's' pieces. A conic is not taken. */
export const WALL_CURVES = ['spline', 'ellipse'];

/** A spline or ellipse entity → a piece, or a ring when it closes on itself. */
export function curvePiece(sk, e) {
  const bs = curveBS(sk, e), [lo, hi] = SPL.domain(bs);
  const closed = (e.type === 'spline' && !!e.closed) || (e.type === 'ellipse' && !e.s) || !!bs.periodic;
  if (closed) return { ring: true, bs };
  const open = SPL.segment(bs, lo, hi);
  return { k: 's', a: SPL.pointAt(open, SPL.domain(open)[0]), b: SPL.pointAt(open, SPL.domain(open)[1]), bs: open };
}

/** The same piece run the other way. */
export function flipPiece(x) {
  return { ...x, a: x.b, b: x.a, ...(x.k === 's' ? { bs: SPL.reverse(x.bs) } : {}), ...(x.ccw === undefined ? {} : { ccw: !x.ccw }) };
}

/** A ring as two open halves, head to tail. */
export function ringHalves(bs) {
  const [lo, hi] = SPL.domain(bs), mid = (lo + hi) / 2;
  return [[lo, mid], [mid, hi]].map(([u, v]) => { const h = SPL.segment(bs, u, v), [p, q] = SPL.domain(h); return { k: 's', a: SPL.pointAt(h, p), b: SPL.pointAt(h, q), bs: h }; });
}

/** Unit direction of travel of an 's' piece at its start (false), end (true) or middle ('mid'). */
export function curveTangent(x, at) {
  const [lo, hi] = SPL.domain(x.bs), u = at === 'mid' ? (lo + hi) / 2 : at ? hi : lo;
  let d = SPL.derivsAt(x.bs, u, 1)[1];
  if (!(Math.hypot(d[0], d[1]) > 1e-12)) d = SPL.derivsAt(x.bs, u === hi ? hi - (hi - lo) * 1e-6 : u + (hi - lo) * 1e-6, 1)[1];
  const l = Math.hypot(d[0], d[1]);
  return [d[0] / l, d[1] / l];
}

/** Points of a piece from a to b (b included). */
export function piecePoints(x, per = 48) {
  if (x.k === 'l') return [x.a, x.b];
  if (x.k === 's') return SPL.tessellate(x.bs, per);
  const a0 = Math.atan2(x.a[1] - x.c[1], x.a[0] - x.c[0]), a1 = Math.atan2(x.b[1] - x.c[1], x.b[0] - x.c[0]), turn = (v) => ((v % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const sw = x.ccw ? turn(a1 - a0) || 2 * Math.PI : -(turn(a0 - a1) || 2 * Math.PI), n = 2 * per;
  return Array.from({ length: n + 1 }, (_, i) => (i === n ? x.b : [x.c[0] + x.r * Math.cos(a0 + sw * i / n), x.c[1] + x.r * Math.sin(a0 + sw * i / n)]));
}

/** The polyline of pieces head to tail (no point twice at a joint). */
export const chainPoints = (pieces, per = 48) => pieces.flatMap((x, i) => { const p = piecePoints(x, per); return i ? p.slice(1) : p; });

/**
 * The first place a polyline crosses or touches itself, or null. `closed`: the last point joins the first (a repeated end
 * point is dropped). Neighbouring segments share a point and are not tested.
 */
export function selfCrossing(points, closed = false) {
  let p = points;
  const sc = Math.max(1, ...p.flatMap((q) => [Math.abs(q[0]), Math.abs(q[1])])), eps = 1e-9 * sc;
  p = p.filter((q, i) => !i || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > eps);
  if (closed && p.length > 1 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) <= eps) p = p.slice(0, -1);
  const n = p.length, m = closed ? n : n - 1;
  const side = (a, b, c) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); const d = ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / l; return Math.abs(d) <= eps ? 0 : Math.sign(d); };
  const within = (a, b, c) => Math.min(a[0], b[0]) - eps <= c[0] && c[0] <= Math.max(a[0], b[0]) + eps && Math.min(a[1], b[1]) - eps <= c[1] && c[1] <= Math.max(a[1], b[1]) + eps;
  for (let i = 0; i < m; i++) {
    const a = p[i], b = p[(i + 1) % n];
    for (let j = i + 2; j < m; j++) {
      if (closed && i === 0 && j === m - 1) continue;
      const c = p[j], d = p[(j + 1) % n];
      if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) - eps || Math.max(c[0], d[0]) < Math.min(a[0], b[0]) - eps) continue;
      if (Math.max(a[1], b[1]) < Math.min(c[1], d[1]) - eps || Math.max(c[1], d[1]) < Math.min(a[1], b[1]) - eps) continue;
      const s1 = side(a, b, c), s2 = side(a, b, d), s3 = side(c, d, a), s4 = side(c, d, b);
      if (s1 * s2 < 0 && s3 * s4 < 0) return c;
      if (!s1 && within(a, b, c)) return c;
      if (!s2 && within(a, b, d)) return d;
      if (!s3 && within(c, d, a)) return a;
      if (!s4 && within(c, d, b)) return b;
    }
  }
  return null;
}

/** An open 's' piece, line or arc (in the sketch plane) as a curve of the exact engine at frame coordinates; W maps [u, v] → world. */
export function engineCurve(x, W) {
  if (x.k === 'l') return { kind: 'line', a: W(x.a), b: W(x.b) };
  return { kind: 'nurbs', degree: x.bs.deg, knots: x.bs.knots.slice(), cps: x.bs.poles.map(W), ...(x.bs.w ? { w: x.bs.w.slice() } : {}) };
}

/** The exact arc piece as an 's' piece (a rational quadratic), so one builder writes every side of a curved wall. */
export function arcAsCurve(x) {
  const a0 = Math.atan2(x.a[1] - x.c[1], x.a[0] - x.c[0]), a1 = Math.atan2(x.b[1] - x.c[1], x.b[0] - x.c[0]), turn = (v) => ((v % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const sweep = x.ccw ? turn(a1 - a0) || 2 * Math.PI : turn(a0 - a1) || 2 * Math.PI, n = Math.max(1, Math.ceil(sweep / (Math.PI / 2) - 1e-9)), h = sweep / n, wm = Math.cos(h / 2), sg = x.ccw ? 1 : -1;
  const at = (t, k = 1) => [x.c[0] + x.r * k * Math.cos(a0 + sg * t), x.c[1] + x.r * k * Math.sin(a0 + sg * t)];
  const poles = [x.a], w = [1], knots = [0, 0, 0];
  for (let i = 0; i < n; i++) { poles.push(at((i + 0.5) * h, 1 / wm), i === n - 1 ? x.b : at((i + 1) * h)); w.push(wm, 1); if (i < n - 1) knots.push(i + 1, i + 1); }
  knots.push(n, n, n);
  return { k: 's', a: x.a, b: x.b, bs: { deg: 2, knots, poles, w } };
}

