/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-blend.js — the sketch Blend curve (0.14 MW.421; DOM-free). A blend is a control spline (sketch.js `spline`, kind 'control')
 * that joins an end of one sketch curve to an end of another with a chosen continuity at each end, G1 to G4, and a bulge:
 *
 *   spline { …, kind: 'control', deg: n, pts: [endA, c1 … c(n−1), endB],
 *             blend: { a: { id, end: 's' | 'e' }, b: { id, end }, ca: 'G1'..'G4', cb, bulge: [ba, bb] } }
 *
 * The first and last control points are the two curves' own end points (shared ids), so a profile through the blend is closed
 * by the same points. The points between them are dependent: rebuildBlends puts them where the two curves' end derivatives
 * (position, direction, curvature and the first two rates of change of curvature along the arc) ask for them, by the Surfaces
 * library's blendCurve (nurbs/match.js, the canonical source is lib/nurbs; this file only turns sketch curves into its curves and
 * back). solver.js calls rebuildBlends after every solve and keeps those points out of its unknowns, so a blend adds no degrees of
 * freedom and follows when either curve moves. Taking a parent away drops the `blend` record: a plain spline is left.
 * Errors are the app's own words (model.sketch_blend.*); the library's codes never reach the person.
 */
import * as S from './sketch.js';
import * as SP from './sketch-spline.js';
import * as C from './nurbs/curve.js';
import { blendCurve, BLEND_HI_BULGE } from './nurbs/match.js';
import { t as tr } from './i18n.js';

export const LEVELS = ['G1', 'G2', 'G3', 'G4'];
export { BLEND_HI_BULGE };
const RANK = { G1: 1, G2: 2, G3: 3, G4: 4 };
const err = (key, v) => new Error(tr('model.sketch_blend.' + key, v));

/** The control points a blend between these two levels has: one for each condition at each end, plus one (degree = ka + kb + 1). */
export const degreeOf = (ca, cb) => RANK[ca] + RANK[cb] + 1;

/** Can this curve take a blend at an end? (Open lines, arcs, splines, conics and elliptical arcs; not circles or closed curves.) */
export const blendable = (e) => !!e && !e.construction && S.endsOf(e).length === 2 && e.type !== 'point';

/** The sketch point at end 's' (start) or 'e' (end) of a curve. */
export function endPoint(e, end) {
  const [s, f] = S.endsOf(e);
  return end === 's' ? s : f;
}

const lift = (q) => [q[0], q[1], 0];
const liftBS = (bs) => {
  if (bs.periodic) throw err('closed');
  return { deg: bs.deg, knots: bs.knots.slice(), cvs: bs.poles.map(lift), w: bs.w ? bs.w.slice() : null };
};

/** A sketch curve as a Surfaces-library curve (z = 0), running from its start to its end. */
export function toCurve(sk, e) {
  if (e.type === 'line') return C.line(lift(S.pointXY(sk, e.p1)), lift(S.pointXY(sk, e.p2)));
  if (e.type === 'arc') { const a = S.arcAngles(sk, e); return C.arc(lift(a.c), [1, 0, 0], [0, 1, 0], a.r, a.a0, a.a0 + a.sweep); }
  if (S.isBSCurve(e)) return liftBS(S.curveBS(sk, e));
  throw err('kind');
}

const clampBulge = (v, hi) => {
  const x = Number.isFinite(v) ? v : 1;
  return hi ? Math.min(BLEND_HI_BULGE.max, Math.max(BLEND_HI_BULGE.min, x)) : Math.min(4, Math.max(0.05, x));
};

/** Does this blend record reach past G2 (its bulge is held between BLEND_HI_BULGE.min and .max)? */
export const isHigh = (b) => RANK[b.ca] >= 3 || RANK[b.cb] >= 3;

/** Check an untrusted blend record against the sketch's curves; returns a clean copy or throws. */
export function cleanBlend(sk, raw) {
  const side = (s) => {
    const e = s && S.byId(sk, s.id);
    if (!e || !blendable(e) || (s.end !== 's' && s.end !== 'e')) throw err('record');
    return { id: s.id, end: s.end };
  };
  if (!raw || typeof raw !== 'object' || !(raw.ca in RANK) || !(raw.cb in RANK)) throw err('record');
  const a = side(raw.a), b = side(raw.b);
  if (a.id === b.id) throw err('same_curve');
  const bulge = Array.isArray(raw.bulge) && raw.bulge.length === 2 && raw.bulge.every((v) => typeof v === 'number' && Number.isFinite(v)) ? raw.bulge : [1, 1];
  const out = { a, b, ca: raw.ca, cb: raw.cb, bulge: bulge.slice() };
  const hi = isHigh(out);
  out.bulge = out.bulge.map((v) => clampBulge(v, hi));
  return out;
}

/** The blend's control points and the library's report, from the curves as they are now. → { pts: [[x, y]], report } */
export function compute(sk, rec) {
  const A = S.byId(sk, rec.a.id), B = S.byId(sk, rec.b.id);
  if (!A || !B) throw err('record');
  const hi = isHigh(rec), bulge = rec.bulge.map((v) => clampBulge(v, hi));
  let r;
  try {
    r = blendCurve(toCurve(sk, A), rec.a.end === 's' ? 'start' : 'end', toCurve(sk, B), rec.b.end === 's' ? 'start' : 'end', { continuity: [rec.ca, rec.cb], bulge });
  } catch (e) {
    if (e && e.message && e.message.startsWith('model.')) throw e;
    throw err(e && e.code === 'nurbs.err.blend_ends' ? 'ends_meet' : 'failed');
  }
  const pts = r.curve.cvs.map((q) => [q[0], q[1]]);
  if (pts.length !== degreeOf(rec.ca, rec.cb) + 1 || !pts.every((q) => q.every(Number.isFinite))) throw err('failed');
  return { pts, report: r.report };
}

/**
 * Add a blend between an end of curve a and an end of curve b. a, b: { id, end: 's' | 'e' }. → { id, deg, report }.
 * Levels G1..G4 per end (`ca`, `cb`); `bulge` [ba, bb] scales how far the blend reaches along each end's direction.
 */
export function addBlend(sk, a, b, { ca = 'G2', cb = ca, bulge = [1, 1] } = {}) {
  const rec = cleanBlend(sk, { a, b, ca, cb, bulge });
  const A = S.byId(sk, rec.a.id), B = S.byId(sk, rec.b.id);
  const pa = endPoint(A, rec.a.end), pb = endPoint(B, rec.b.end);
  if (pa === pb) throw err('ends_meet');
  const { pts, report } = compute(sk, rec);
  const ids = [pa];
  for (let i = 1; i < pts.length - 1; i++) ids.push(S.addPoint(sk, pts[i][0], pts[i][1]));
  ids.push(pb);
  const { id } = S.addSpline(sk, ids, { kind: 'control', deg: pts.length - 1 });
  const e = S.byId(sk, id);
  e.blend = rec;
  return { id, deg: pts.length - 1, report };
}

/** Is this spline a blend still tied to both of its curves? */
export const isBlend = (e) => !!e && e.type === 'spline' && !!e.blend;

/** The control points of every blend that depend on the curves: ids of the points a solve must treat as constants. */
export function dependentPoints(sk) {
  const out = new Set();
  for (const e of sk.entities) if (isBlend(e)) for (const p of e.pts.slice(1, -1)) out.add(p);
  return out;
}

/** Put every blend's own control points where its two curves ask for them. → the ids of the blends that were rebuilt. */
export function rebuildBlends(sk) {
  const done = [];
  for (const e of sk.entities) {
    if (!isBlend(e)) continue;
    let res;
    try { res = compute(sk, e.blend); } catch { continue; }   // ends on top of each other for now: keep the points as they were
    e.pts.forEach((id, i) => {
      if (i === 0 || i === e.pts.length - 1) return;
      const p = S.byId(sk, id);
      if (p) { p.x = res.pts[i][0]; p.y = res.pts[i][1]; }
    });
    done.push(e.id);
  }
  return done;
}

/** What each end of a blend reached, measured on the sketch as it is: { start: 'G2', end: 'G2', wanted: ['G2', 'G2'] } or null. */
export function blendStatus(sk, e) {
  if (!isBlend(e)) return null;
  try {
    const { report } = compute(sk, e.blend);
    return { start: report.start.cls, end: report.end.cls, wanted: [e.blend.ca, e.blend.cb], gap: [report.start.gap, report.end.gap], report };
  } catch { return null; }
}

/** The result met what was asked at both ends (a class at or above the wish). */
export function metAsked(st) {
  const rank = { none: -1, G0: 0, G1: 1, G2: 2, G3: 3, G4: 4 };
  return !!st && rank[st.start] >= RANK[st.wanted[0]] && rank[st.end] >= RANK[st.wanted[1]];
}

void SP;
