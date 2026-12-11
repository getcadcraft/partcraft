/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pipe-path.js — the center line of a Pipe (0.14 MW.243). DOM-free, no kernel: it takes the path's lines and arcs in one plane,
 * rounds every corner between two straight pieces with a tangent arc of the bend radius (a center-line radius), and says what
 * does not fit. All lengths in mm, all maths 64-bit.
 *
 *   piece   { kind:'line', a, b } | { kind:'arc', a, b, c, r, ccw }   (points [x,y,z]; ccw = counterclockwise about n)
 *   pipeLine(pieces, n, { d, bend }) → { segs, length, bends:[° per bend or mitered corner, in path order] }
 *                                    | { error, vars }   (the caller words it: model.pipe.<error>)
 *   trimEnds(segs, n, cut)           → the same line with `cut` taken off both ends, or null when nothing is left
 *
 * Not checked: two parts of the path that are not neighbors and cross, or run closer than the diameter.
 */
import * as V from './vec.js';

const TAU = 2 * Math.PI, wrap = (a) => a - TAU * Math.floor(a / TAU);
const ANGLE_TOL = 1e-7;                       // rad: pieces that turn less than this run straight on
const DEG = 180 / Math.PI;

/** The turn of an arc piece (rad, positive). */
export function arcAngle(s, n) {
  const va = V.sub(s.a, s.c), vb = V.sub(s.b, s.c), sg = s.ccw ? 1 : -1;
  return wrap(sg * Math.atan2(V.dot(V.cross(va, vb), n), V.dot(va, vb))) || TAU;
}
export const pieceLength = (s, n) => (s.kind === 'line' ? V.len(V.sub(s.b, s.a)) : s.r * arcAngle(s, n));
const tangent = (s, n, end) => (s.kind === 'line' ? V.norm(V.sub(s.b, s.a)) : V.norm(V.mul(V.cross(n, V.sub(end ? s.b : s.a, s.c)), s.ccw ? 1 : -1)));
const turnBetween = (u, v) => Math.atan2(V.len(V.cross(u, v)), V.dot(u, v));
/** Rounded down, so the number a message offers can be typed back and works. */
const floor3 = (x) => Math.floor(x * 1000 + 1e-6) / 1000;

export function pipeLine(pieces, n, { d, bend }) {
  const R = d / 2, tol = 1e-9 * Math.max(1, d, ...pieces.map((s) => V.len(V.sub(s.b, s.a))));
  // at exactly half the diameter the inside of a bend pinches to a point and the sweep cannot make the solid
  if (bend > 0 && bend <= R + tol) return { error: 'bend_small', vars: { r: bend, min: R } };
  // two straight pieces that run straight on are one leg
  const legs = [];
  pieces.forEach((s, i) => {
    const last = legs[legs.length - 1];
    if (last && last.kind === 'line' && s.kind === 'line' && turnBetween(tangent(last, n, true), tangent(s, n, false)) <= ANGLE_TOL) { last.b = s.b; return; }
    legs.push({ ...s, no: i + 1 });
  });
  for (const s of legs) if (s.kind === 'arc' && s.r <= R + tol) return { error: 'arc_small', vars: { n: s.no, r: s.r, min: R } };
  // the corners: turn[i] between leg i and leg i+1 (0 = tangent)
  const turn = [];
  for (let i = 0; i + 1 < legs.length; i++) {
    const a = turnBetween(tangent(legs[i], n, true), tangent(legs[i + 1], n, false));
    if (a <= ANGLE_TOL) { turn.push(0); continue; }
    if (Math.PI - a <= 1e-6) return { error: 'folds_back', vars: { n: legs[i + 1].no } };
    if (legs[i].kind !== 'line' || legs[i + 1].kind !== 'line') return { error: 'arc_corner', vars: { n: legs[i].no, m: legs[i + 1].no } };
    turn.push(a);
  }
  // each straight leg holds the tangent lengths of the corners at its ends: R·tan(turn/2) each for a miter, bend·tan(turn/2) for a round
  const size = bend > 0 ? bend : R;
  let worst = null;
  legs.forEach((s, i) => {
    if (s.kind !== 'line') return;
    const k = Math.tan((turn[i - 1] || 0) / 2) + Math.tan((turn[i] || 0) / 2);
    if (!(k > 0)) return;
    const len = pieceLength(s, n), max = len / k;
    if (size > max + tol && (!worst || max < worst.max)) worst = { n: s.no, len, max };
  });
  if (worst) {
    const vars = { n: worst.n, len: floor3(worst.len), max: floor3(worst.max), r: bend, d };
    if (!(bend > 0)) return { error: 'miter_leg', vars };
    return { error: worst.max <= R + tol ? 'no_radius' : 'leg_short', vars: { ...vars, min: R } };
  }

  const segs = [], bends = [];
  let from = legs[0].a;
  for (let i = 0; i < legs.length; i++) {
    const s = legs[i], a = turn[i] || 0;
    if (s.kind === 'arc') { segs.push({ kind: 'arc', a: s.a, b: s.b, c: s.c, r: s.r, ccw: s.ccw }); bends.push(arcAngle(s, n) * DEG); from = s.b; continue; }
    const u = tangent(s, n, true), round = bend > 0 && a > 0, T = round ? bend * Math.tan(a / 2) : 0;
    const to = round ? V.sub(s.b, V.mul(u, T)) : s.b;
    if (V.dot(V.sub(to, from), u) > tol) segs.push({ kind: 'line', a: from, b: to });
    from = to;
    if (!a) { from = legs[i + 1] ? legs[i + 1].a : s.b; continue; }
    bends.push(a * DEG);
    if (!round) { from = s.b; continue; }
    const v = tangent(legs[i + 1], n, false), c = V.add(to, V.mul(V.norm(V.sub(v, V.mul(u, V.dot(u, v)))), bend)), end = V.add(s.b, V.mul(v, T));
    segs.push({ kind: 'arc', a: to, b: end, c, r: bend, ccw: V.dot(V.cross(u, v), n) > 0 });
    from = end;
  }
  return { segs, length: segs.reduce((sum, s) => sum + pieceLength(s, n), 0), bends };
}

export function trimEnds(segs, n, cut) {
  const rot = (v, ang) => V.add(V.add(V.mul(v, Math.cos(ang)), V.mul(V.cross(n, v), Math.sin(ang))), V.mul(n, V.dot(n, v) * (1 - Math.cos(ang))));
  const along = (s, dist) => (s.kind === 'line' ? V.add(s.a, V.mul(V.norm(V.sub(s.b, s.a)), dist)) : V.add(s.c, rot(V.sub(s.a, s.c), (s.ccw ? 1 : -1) * dist / s.r)));
  const total = segs.reduce((sum, s) => sum + pieceLength(s, n), 0), eps = 1e-9 * Math.max(1, total);
  if (!(total > 2 * cut + eps)) return null;
  const out = [];
  let at = 0;
  for (const s of segs) {
    const len = pieceLength(s, n), lo = Math.max(0, cut - at), hi = Math.min(len, total - cut - at);
    at += len;
    if (!(hi - lo > eps)) continue;
    out.push({ ...s, a: lo > 0 ? along(s, lo) : s.a, b: hi < len ? along(s, hi) : s.b });
  }
  return out;
}
