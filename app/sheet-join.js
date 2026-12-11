/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-join.js — "Join by bend" geometry (0.14 MW.484, lane 1; DOM-free, no kernel).
 *
 * Two separate sheet metal walls whose thickness-side edges are parallel are joined by one bend of the part's inside
 * radius. Seen along the edges (the section) each wall is a line (its face A) with the thickness on the nB side:
 *
 *   wall = { p: [x,y,z] a point of the edge, on face A, dir: [..] unit, along the wall past the edge (the way the wall would grow),
 *            nB: [..] unit, from face A toward face B, edge: [..] the edge's direction, t: thickness (mm), len?: the wall's
 *            flat length from its far end to the edge (mm; what a trim may take away) }
 *
 * The path through the part goes along wall 1 (direction w1 = dir1), turns, and runs on into wall 2 (w2 = −dir2). The two face-A
 * lines meet at X. The bend's turn is φ = angle(w1, w2); the bend is tangent to both lines, so each flat ends T = tan(φ/2)·R_A
 * before X (R_A = the radius on face A: r when A is the inside face, r + t when it is the outside face).
 *
 *   joinByBend(w1, w2, { r, k?, table? }) → { ok: true, angle (°, the bend), theta, up (A is the inside), r, rA, rB, setback,
 *        corner: [x,y,z] (X in the section of wall 1's edge point), tangents: [[x,y,z], [x,y,z]] (where the flats end on face A),
 *        walls: [{ change (mm along dir: > 0 extends the wall past its edge, < 0 trims it), from, to }, same], bend: bendOf()'s
 *        { ba, from, missing, deduction }, flat: bend allowance (mm) }
 *   or { ok: false, code, params } — code: 'parallel_edges' | 'thickness' | 'section' | 'parallel_walls' | 'sides' |
 *        'touching' | 'too_short' | 'bad_radius' (the words come with the feature, lane 2).
 */
import { bendOf } from './sheetmetal.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => mul(a, 1 / len(a));
const finite = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

const ANG_TOL = 1e-6;   // radians: parallel / in line
export const JOIN_TOUCH = 1e-6;   // mm

export function joinByBend(w1, w2, sheet) {
  const no = (code, params = {}) => ({ ok: false, code, params });
  const r = sheet?.r;
  if (!Number.isFinite(r) || r < 0 || !Number.isFinite(w1?.t) || !Number.isFinite(w2?.t)) return no('bad_radius');
  for (const w of [w1, w2]) if (!(finite(w.p) && finite(w.dir) && finite(w.nB) && finite(w.edge)) || len(w.dir) < 1e-12 || len(w.nB) < 1e-12 || len(w.edge) < 1e-12) return no('section');
  const e1 = unit(w1.edge), e2 = unit(w2.edge);
  if (len(cross(e1, e2)) > ANG_TOL) return no('parallel_edges');
  if (Math.abs(w1.t - w2.t) > 1e-9 * Math.max(1, w1.t)) return no('thickness', { a: w1.t, b: w2.t });
  const th = w1.t;
  // both walls must lie in the section (their direction and thickness side are square to the edges)
  const d1 = unit(w1.dir), d2 = unit(w2.dir), n1 = unit(w1.nB), n2 = unit(w2.nB);
  if ([d1, n1].some((v) => Math.abs(dot(v, e1)) > 1e-6) || [d2, n2].some((v) => Math.abs(dot(v, e1)) > 1e-6)) return no('section');
  // the section: points projected square to the edges
  const flat = (p) => sub(p, mul(e1, dot(p, e1)));
  const p1 = flat(w1.p), p2 = flat(w2.p);
  const c = cross(d1, d2), cn = dot(c, e1);   // sine of the angle between the wall lines (signed about the edge)
  if (Math.abs(cn) < ANG_TOL) return no('parallel_walls');
  // X = p1 + s1·d1 = p2 + s2·d2  →  s1 = ((p2 − p1) × d2)·e / (d1 × d2)·e
  const q = sub(p2, p1);
  const s1 = dot(cross(q, d2), e1) / cn, s2 = dot(cross(q, d1), e1) / cn;
  const X = add(p1, mul(d1, s1));
  const w1v = d1, w2v = mul(d2, -1);
  const cosPhi = Math.max(-1, Math.min(1, dot(w1v, w2v)));
  const phi = Math.acos(cosPhi);
  // touching: the edges' faces already meet (same place in the section, or the two edge lines cross each other)
  if (len(sub(p1, p2)) <= JOIN_TOUCH) return no('touching');
  // the turn: left (+) or right (−) of the path; the thickness must turn with the path, never flip
  const turn = Math.sign(dot(cross(w1v, w2v), e1));
  const left = (w, ) => cross(e1, w);   // 90° to the left of w about the edge direction
  const toward1 = dot(n1, left(w1v)) * turn, toward2 = dot(n2, left(w2v)) * turn;   // + : the thickness lies toward the bend's centre
  if (Math.abs(toward1) < 1e-6 || Math.abs(toward2) < 1e-6 || Math.sign(toward1) !== Math.sign(toward2)) return no('sides');
  const up = toward1 < 0;   // face A is the inside of the bend when the thickness (toward B) points away from the centre
  const rA = up ? r : r + th, rB = up ? r + th : r;
  const T = Math.tan(phi / 2) * rA;
  // each flat ends T before X, along its own face-A line
  const end1 = s1 - T, end2 = s2 - T;   // along dir1 / dir2 from the edge points: > 0 extends, < 0 trims
  if (w1.len !== undefined && end1 <= -w1.len + 1e-9) return no('too_short', { wall: 1, need: -end1, have: w1.len });
  if (w2.len !== undefined && end2 <= -w2.len + 1e-9) return no('too_short', { wall: 2, need: -end2, have: w2.len });
  const lift = (p, e) => add(p, mul(e1, dot(e, e1)));   // back to the edge's own place along the edge axis
  const tan1 = lift(add(p1, mul(d1, end1)), w1.p), tan2 = lift(add(p2, mul(d2, end2)), w2.p);
  const theta = phi;
  const bend = bendOf(sheet, theta, r);
  return { ok: true, angle: phi * 180 / Math.PI, theta, up, r, rA, rB, setback: T, corner: lift(X, w1.p), tangents: [tan1, tan2],
    walls: [{ change: end1, from: 0, to: end1 }, { change: end2, from: 0, to: end2 }], bend, flat: bend.ba };
}
