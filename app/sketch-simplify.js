/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-simplify.js — Simplify spline on a sketch (MW.1262; DOM-free; the point removal is sketch-spline.js `simplify`).
 * A spline through points loses points while it stays within a tolerance of the curve it was. Points that a relation or
 * dimension names, and points another curve is built on, are never taken.
 */
import * as S from './sketch.js';
import * as SP from './sketch-spline.js';
import * as LK from './sketch-link.js';
import { t as tr } from './i18n.js';

/** Why the curve cannot be simplified (a sentence), or null. */
export function whyNot(sk, id) {
  const e = S.byId(sk, id);
  if (!e || e.type !== 'spline') return tr('ui.sketch.simplify.pick');
  if (e.kind !== 'fit') return tr('ui.sketch.simplify.control');
  if (e.blend) return tr('ui.sketch.simplify.blend');
  if (e.proj) return tr('ui.sketch.simplify.projected');
  if (sk.constraints.some((c) => c.type === 'fix' && c.refs.includes(id))) return tr('ui.sketch.simplify.fixed');
  const copies = LK.copies(sk);
  if ((sk.patterns || []).some((p) => (p.items || []).includes(id)) || copies.has(id) || e.pts.some((p) => copies.has(p))) return tr('ui.sketch.simplify.pattern');
  if (e.pts.length <= S.splineMin(e)) return tr('ui.sketch.simplify.few');
  if (e.pts.length > SP.SIMPLIFY_MAX) return tr('ui.sketch.simplify.many', { n: SP.SIMPLIFY_MAX });
  return null;
}

/** Indices of the spline's points that must stay. */
export function heldPoints(sk, e) {
  const used = new Set();
  for (const c of sk.constraints) for (const r of c.refs) used.add(r);
  for (const other of sk.entities) if (other !== e && other.type !== 'point') for (const p of S.pointsOf(other)) used.add(p);
  for (const p of sk.patterns || []) if (typeof p.center === 'string') used.add(p.center);
  return new Set(e.pts.map((p, i) => (used.has(p) || S.byId(sk, p)?.proj ? i : -1)).filter((i) => i >= 0));
}

/** What simplifying within `tol` (mm) would do: { id, ids (points that stay), taken (point ids), removed, worst, from, to, held, a0, a1 }. */
export function plan(sk, id, tol) {
  const why = whyNot(sk, id);
  if (why) throw new Error(why);
  const e = S.byId(sk, id), keep = heldPoints(sk, e);
  const Q = e.pts.map((p) => S.pointXY(sk, p));
  const r = SP.simplify(Q, { closed: !!e.closed, tol, a0: Number.isFinite(e.a0) ? e.a0 : null, a1: Number.isFinite(e.a1) ? e.a1 : null, keep });
  const stay = new Set(r.kept);
  const interior = [...keep].filter((i) => e.closed || (i !== 0 && i !== Q.length - 1));
  return { id, sig: signature(sk, id), ids: r.kept.map((i) => e.pts[i]), taken: e.pts.filter((_, i) => !stay.has(i)), removed: r.removed, worst: r.worst, from: Q.length, to: r.kept.length, held: interior.length, a0: r.a0, a1: r.a1 };
}

/** Changes when the curve's points (or which of them there are) change. */
export function signature(sk, id) {
  const e = S.byId(sk, id);
  return e && e.pts ? JSON.stringify([e.pts.map((p) => [p, S.pointXY(sk, p)]), e.a0 ?? null, e.a1 ?? null]) : '';
}

/** The spline with the plan's points (a plan made on this sketch). The taken points go; relations ON the curve find their place again. */
export function apply(sk, p) {
  const e = S.byId(sk, p.id);
  if (!e || signature(sk, p.id) !== p.sig) throw new Error(tr('ui.sketch.simplify.changed'));
  if (!p.removed) return p;
  e.pts = p.ids.slice();
  if (!e.closed) {   // the end directions stay what they were
    if (Number.isFinite(p.a0)) e.a0 = p.a0;
    if (Number.isFinite(p.a1)) e.a1 = p.a1;
  }
  const gone = new Set(p.taken);
  sk.entities = sk.entities.filter((x) => !gone.has(x.id));
  const bs = S.splineCurve(sk, e);
  for (const c of sk.constraints) if (c.u !== undefined && c.refs[1] === e.id) c.u = SP.closestParam(bs, S.pointXY(sk, c.refs[0]));
  return p;
}
