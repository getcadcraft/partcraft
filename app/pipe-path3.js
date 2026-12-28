/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pipe-path3.js — the center line of a Pipe along any path in space (0.15 MW.616). DOM-free, no kernel. pipe-path.js rounds the
 * corners of a path that lies in ONE plane; this one takes lines, arcs and spline pieces anywhere in space, open or closed: each
 * corner between two straight legs is rounded with the bend radius in the plane of those two legs, and arcs and splines have to run
 * smoothly into their neighbors. All lengths in mm, all maths 64-bit.
 *
 *   piece  { kind:'line', a, b }
 *        | { kind:'arc',  a, b, c, r, n, sweep }              turns about the unit axis n through c by `sweep` (rad, 0 < sweep <= 2π)
 *        | { kind:'curve', a, b, bs, frame }                  a flat B-spline bs in the plane frame { o, x, y } (sketch-spline.js form)
 *        | { kind:'curve3', a, b, curve }                     a spline in space (nurbs/curve.js form), MW.1492
 *   pipeLine3(pieces, { d, bend, closed }) → { segs, length, bends, closed } | { error, vars }   (the caller words model.pipe.<error>)
 *   trimEnds3(segs, cut)                   → the same line with `cut` taken off both ends, or null when nothing is left
 *
 * Bend radius 0 (a mitered corner) is only done by pipe-path.js (one plane, open): here it is refused (error miter_3d).
 * crossCheck(segs, d, closed)           → null, or { at: [mm, mm] } where two parts of the path that are not neighbors cross or run
 *                                          closer than the diameter (the path measured from its start)
 */
import * as V from './vec.js';
import * as SP from './sketch-spline.js';
import * as CRV from './nurbs/curve.js';

const TAU = 2 * Math.PI, DEG = 180 / Math.PI;
const ANGLE_TOL = 1e-7;   // rad: two straight pieces that turn less than this run straight on
const SMOOTH_TOL = 1e-5;  // rad: an arc or a spline has to meet its neighbor within this
const floor3 = (x) => Math.floor(x * 1000 + 1e-6) / 1000;
const W = (fr, p) => V.toWorld(fr, p[0], p[1]);
const rot = (v, n, ang) => V.add(V.add(V.mul(v, Math.cos(ang)), V.mul(V.cross(n, v), Math.sin(ang))), V.mul(n, V.dot(n, v) * (1 - Math.cos(ang))));
const turnBetween = (u, v) => Math.atan2(V.len(V.cross(u, v)), V.dot(u, v));

/** Unit tangent of a piece at its start (end = false) or end. */
export function tangent3(s, end) {
  if (s.kind === 'line') return V.norm(V.sub(s.b, s.a));
  if (s.kind === 'arc') return V.norm(V.cross(s.n, V.sub(end ? s.b : s.a, s.c)));
  if (s.kind === 'curve3') return CRV.tangent(s.curve, CRV.domain(s.curve)[end ? 1 : 0]);
  const [lo, hi] = SP.domain(s.bs), d = SP.derivsAt(s.bs, end ? hi : lo, 1)[1];
  return V.norm(V.add(V.mul(s.frame.x, d[0]), V.mul(s.frame.y, d[1])));
}
export function pieceLength3(s) {
  if (s.kind === 'line') return V.len(V.sub(s.b, s.a));
  if (s.kind === 'arc') return s.r * s.sweep;
  if (s.kind === 'curve3') return CRV.arcLength(s.curve);
  return SP.arcLength(s.bs);
}
/** The smallest radius of curvature of a spline piece (sampled). */
export function minRadius(s) {
  if (s.kind === 'curve3') {
    const [a, b] = CRV.domain(s.curve), ks = [...new Set(s.curve.knots.filter((v) => v >= a && v <= b))];
    let c = 0;
    for (let q = 0; q + 1 < ks.length; q++) for (let i = 0; i <= 24; i++) c = Math.max(c, CRV.curvature(s.curve, ks[q] + (ks[q + 1] - ks[q]) * i / 24));
    return c > 0 ? 1 / c : Infinity;
  }
  const [lo, hi] = SP.domain(s.bs);
  let k = 0;
  for (const [u0, u1] of SP.spans(s.bs)) for (let i = 0; i <= 24; i++) k = Math.max(k, Math.abs(SP.curvatureAt(s.bs, u0 + (u1 - u0) * i / 24)));
  return k > 0 ? 1 / k : Infinity;
}
/** The piece's point at length `at` from its start (a spline by bisection on its parameter). */
function pointAlong(s, at) {
  if (s.kind === 'line') return V.add(s.a, V.mul(V.norm(V.sub(s.b, s.a)), at));
  if (s.kind === 'arc') return V.add(s.c, rot(V.sub(s.a, s.c), s.n, at / s.r));
  return null;
}
const curve3Piece = (curve) => { const e = CRV.endsOf(curve); return { kind: 'curve3', curve, a: e.start, b: e.end }; };
const curveTo = (s, at) => {   // the spline's parameter at arc length `at`
  const [lo, hi] = SP.domain(s.bs);
  let a = lo, b = hi;
  for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (SP.arcLength(SP.segment(s.bs, lo, m)) < at) a = m; else b = m; }
  return (a + b) / 2;
};
const curvePiece = (bs, fr) => {
  const [lo, hi] = SP.domain(bs), p = { kind: 'curve', bs, frame: fr };
  p.a = W(fr, SP.pointAt(bs, lo)); p.b = W(fr, SP.pointAt(bs, hi));
  return p;
};

export function pipeLine3(pieces, { d, bend, closed = false }) {
  const R = d / 2, sc = Math.max(1, d, ...pieces.map((s) => V.len(V.sub(s.b, s.a)))), tol = 1e-9 * sc;
  if (bend > 0 && bend <= R + tol) return { error: 'bend_small', vars: { r: bend, min: R } };
  // two straight pieces that run straight on are one leg (a closed path also joins its last piece to its first)
  const legs = [];
  const joins = (p, s) => p && p.kind === 'line' && s.kind === 'line' && turnBetween(tangent3(p, true), tangent3(s, false)) <= ANGLE_TOL;
  pieces.forEach((s, i) => { const last = legs[legs.length - 1]; if (joins(last, s)) { last.b = s.b; return; } legs.push({ ...s, no: i + 1 }); });
  if (closed && legs.length > 1 && joins(legs[legs.length - 1], legs[0])) { const l = legs.pop(); legs[0] = { ...legs[0], a: l.a, no: l.no }; }
  for (const s of legs) {
    if (s.kind === 'arc' && s.r <= R + tol) return { error: 'arc_small', vars: { n: s.no, r: s.r, min: R } };
    if (s.kind === 'curve' || s.kind === 'curve3') { const r = minRadius(s); if (r <= R + tol) return { error: 'curve_tight', vars: { n: s.no, r, min: R } }; }
  }
  const m = legs.length, nc = closed ? m : m - 1;   // corner i: between leg i and leg (i + 1) % m
  const turn = [];
  for (let i = 0; i < nc; i++) {
    const A = legs[i], B = legs[(i + 1) % m], a = turnBetween(tangent3(A, true), tangent3(B, false));
    const smooth = A.kind !== 'line' || B.kind !== 'line';
    if (a <= (smooth ? SMOOTH_TOL : ANGLE_TOL)) { turn.push(0); continue; }
    if (Math.PI - a <= 1e-6) return { error: 'folds_back', vars: { n: B.no } };
    if (smooth) return { error: 'arc_corner', vars: { n: A.no, m: B.no } };
    if (!(bend > 0)) return { error: 'miter_3d', vars: { n: B.no } };
    turn.push(a);
  }
  // each straight leg holds the tangent lengths of the rounded corners at its ends: bend·tan(turn/2) each
  let worst = null;
  legs.forEach((s, i) => {
    if (s.kind !== 'line') return;
    const k = Math.tan((i > 0 || closed ? turn[(i - 1 + m) % m] || 0 : 0) / 2) + Math.tan((i < nc ? turn[i] || 0 : 0) / 2);
    if (!(k > 0)) return;
    const len = pieceLength3(s), max = len / k;
    if (bend > max + tol && (!worst || max < worst.max)) worst = { n: s.no, len, max };
  });
  if (worst) {
    const vars = { n: worst.n, len: floor3(worst.len), max: floor3(worst.max), r: bend, d, min: R };
    return { error: worst.max <= R + tol ? 'no_radius' : 'leg_short', vars };
  }
  const segs = [], bends = [];
  const T = (i) => (turn[i] > 0 ? bend * Math.tan(turn[i] / 2) : 0);   // tangent length of corner i
  for (let i = 0; i < m; i++) {
    const s = legs[i];
    if (s.kind === 'arc') { segs.push({ kind: 'arc', a: s.a, b: s.b, c: s.c, r: s.r, n: s.n, sweep: s.sweep }); bends.push(s.sweep * DEG); }
    else if (s.kind === 'curve3') segs.push({ kind: 'curve3', a: s.a, b: s.b, curve: s.curve });
    else if (s.kind === 'curve') segs.push({ kind: 'curve', a: s.a, b: s.b, bs: s.bs, frame: s.frame });
    else {
      const u = tangent3(s, true), pre = i > 0 || closed ? T((i - 1 + m) % m) : 0, post = i < nc ? T(i) : 0;
      const from = V.add(s.a, V.mul(u, pre)), to = V.sub(s.b, V.mul(u, post));
      if (V.dot(V.sub(to, from), u) > tol) segs.push({ kind: 'line', a: from, b: to });
    }
    if (i < nc && turn[i] > 0) {
      const A = legs[i], B = legs[(i + 1) % m], u = tangent3(A, true), v = tangent3(B, false), t = T(i), a = turn[i];
      const to = V.sub(A.b, V.mul(u, t)), end = V.add(A.b, V.mul(v, t)), nrm = V.norm(V.cross(u, v));
      const c = V.add(to, V.mul(V.norm(V.sub(v, V.mul(u, V.dot(u, v)))), bend));
      segs.push({ kind: 'arc', a: to, b: end, c, r: bend, n: nrm, sweep: a });
      bends.push(a * DEG);
    }
  }
  return { segs, length: segs.reduce((x, s) => x + pieceLength3(s), 0), bends, closed };
}

/** The line with `cut` taken off both ends, or null when nothing is left. */
export function trimEnds3(segs, cut) {
  const total = segs.reduce((x, s) => x + pieceLength3(s), 0), eps = 1e-9 * Math.max(1, total);
  if (!(total > 2 * cut + eps)) return null;
  const out = [];
  let at = 0;
  for (const s of segs) {
    const len = pieceLength3(s), lo = Math.max(0, cut - at), hi = Math.min(len, total - cut - at);
    at += len;
    if (!(hi - lo > eps)) continue;
    if (s.kind === 'line') out.push({ kind: 'line', a: lo > 0 ? pointAlong(s, lo) : s.a, b: hi < len ? pointAlong(s, hi) : s.b });
    else if (s.kind === 'arc') out.push({ ...s, a: lo > 0 ? pointAlong(s, lo) : s.a, b: hi < len ? pointAlong(s, hi) : s.b, sweep: (hi - lo) / s.r });
    else if (s.kind === 'curve3') {
      const [d0, d1] = CRV.domain(s.curve);
      out.push(curve3Piece(CRV.segment(s.curve, lo > 0 ? CRV.paramAtLength(s.curve, lo) : d0, hi < len ? CRV.paramAtLength(s.curve, hi) : d1)));
    } else {
      const [d0] = SP.domain(s.bs), ua = lo > 0 ? curveTo(s, lo) : d0, ub = hi < len ? curveTo(s, hi) : SP.domain(s.bs)[1];
      out.push(curvePiece(SP.segment(s.bs, ua, ub), s.frame));
    }
  }
  // an arc that was cut at its start now begins further round
  return out;
}
export { curvePiece };

const curvePoints = (c) => {
  const [a, b] = CRV.domain(c), ks = [...new Set(c.knots.filter((v) => v >= a && v <= b))], out = [];
  for (let q = 0; q + 1 < ks.length; q++) for (let i = q ? 1 : 0; i <= 24; i++) out.push(CRV.point(c, ks[q] + (ks[q + 1] - ks[q]) * i / 24));
  return out;
};
/** Points along a piece (arcs every 4°, splines 24 per span): [point, length from the piece's start]. */
function samples(s) {
  if (s.kind === 'curve3') {
    let run = 0, prev = null;
    return curvePoints(s.curve).map((p) => { if (prev) run += V.len(V.sub(p, prev)); prev = p; return [p, run]; });
  }
  if (s.kind === 'line') return [[s.a, 0], [s.b, V.len(V.sub(s.b, s.a))]];
  if (s.kind === 'arc') { const n = Math.max(2, Math.ceil(s.sweep / (4 * Math.PI / 180))); return Array.from({ length: n + 1 }, (_, i) => [V.add(s.c, rot(V.sub(s.a, s.c), s.n, s.sweep * i / n)), s.r * s.sweep * i / n]); }
  const out = [];
  let run = 0, prev = null;
  for (const [u0, u1] of SP.spans(s.bs)) for (let i = prev ? 1 : 0; i <= 24; i++) {
    const p = W(s.frame, SP.pointAt(s.bs, u0 + (u1 - u0) * i / 24));
    if (prev) run += V.len(V.sub(p, prev));
    out.push([p, run]); prev = p;
  }
  return out;
}
/** Distance between two segments (a0 a1) and (b0 b1) in space, with the length fractions of their closest points. */
function segDist(a0, a1, b0, b1) {
  const u = V.sub(a1, a0), v = V.sub(b1, b0), w = V.sub(a0, b0), A = V.dot(u, u), B = V.dot(u, v), C = V.dot(v, v), D = V.dot(u, w), E = V.dot(v, w), den = A * C - B * B;
  const cl = (x) => Math.max(0, Math.min(1, x));
  let s = den > 1e-12 * A * C ? cl((B * E - C * D) / den) : 0, t = C > 0 ? (B * s + E) / C : 0;
  if (t < 0 || t > 1) { t = cl(t); s = A > 0 ? cl((B * t - D) / A) : 0; }
  return { d: V.len(V.add(w, V.sub(V.mul(u, s), V.mul(v, t)))), s, t };
}
/** Two parts of the path that are not neighbors and cross, or run closer than the diameter d (neighbors: up to two pieces apart). */
export function crossCheck(segs, d, closed = false) {
  const pts = [];   // [a, b, from start of path at a, at b, piece]
  let at = 0;
  segs.forEach((s, k) => { const q = samples(s); for (let i = 0; i + 1 < q.length; i++) pts.push([q[i][0], q[i + 1][0], at + q[i][1], at + q[i + 1][1], k]); at += pieceLength3(s); });
  const m = segs.length, lim = d * (1 - 1e-3);
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const gap = Math.abs(pts[i][4] - pts[j][4]), near = closed ? Math.min(gap, m - gap) : gap;
    if (near < 3) continue;
    const r = segDist(pts[i][0], pts[i][1], pts[j][0], pts[j][1]);
    if (r.d < lim) return { at: [pts[i][2] + (pts[i][3] - pts[i][2]) * r.s, pts[j][2] + (pts[j][3] - pts[j][2]) * r.t] };
  }
  return null;
}
