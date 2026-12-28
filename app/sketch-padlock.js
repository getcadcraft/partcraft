/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-padlock.js (MW.1544): which sizes of a picked item are shown with a padlock, and locking or freeing one. A locked size is
 * an ordinary driving dimension; a free one is only measured. No DOM.
 *
 *   padSizes(sk, sel)   → [{ type, refs, value, sign?, dim }]   dim = the dimension that already states the size, or null
 *   shownSizes(sk, sel) → [{ type, refs, value, sign? }]        the sizes with no dimension yet (the light labels)
 *   padDims(sk, sel)    → [constraint]                          the dimensions whose label carries a padlock
 *   lockSize(sk, size)  → the new driving dimension, or null when the sketch already fixes the size (sk is then as before)
 */
import * as S from './sketch.js';
import { analyze } from './solver.js';

const PARALLEL = 1e-6;   // |sine| of the angle between two lines: at or under it they are parallel

const entity = (sk, id) => (id === S.ORIGIN ? { id, type: 'point' } : S.byId(sk, id));

function parallel(sk, a, b) {
  const v = (l) => { const p = S.pointXY(sk, l.p1), q = S.pointXY(sk, l.p2); return [q[0] - p[0], q[1] - p[1]]; };
  const u = v(a), w = v(b);
  return Math.abs(u[0] * w[1] - u[1] * w[0]) <= PARALLEL * ((Math.hypot(...u) * Math.hypot(...w)) || 1);
}

/** The sizes that apply to what is picked: [[type, refs]]. Picked dimensions and relations do not count. */
function wanted(sk, sel) {
  const cons = new Set(sk.constraints.map((c) => c.id));
  const ids = [...sel].filter((id) => !cons.has(id));
  const ents = ids.map((id) => entity(sk, id));
  if (!ids.length || ids.length > 2 || ents.some((e) => !e)) return [];
  if (ids.length === 1) {
    const [e] = ents;
    if (e.type === 'line') return e.endless ? [] : [['distance', ids]];
    if (e.type === 'circle') return [['diameter', ids]];
    if (e.type === 'arc') return [['radius', ids]];
    if (e.type === 'ellipse') return [['major', ids], ['minor', ids]];
    return [];
  }
  const kinds = ents.map((e) => (e.type === 'point' ? 'P' : e.type === 'line' ? 'L' : '?')).sort().join('');
  if (kinds === 'LL') return [[parallel(sk, ents[0], ents[1]) ? 'distance' : 'angle', ids]];
  if (kinds === 'PP' || kinds === 'LP') return [['distance', ids]];
  return [];
}

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/** Does dimension c already state the size (type, refs)? A radius states a diameter; a line's length is also the distance of its ends. */
function states(sk, c, type, refs) {
  const round = type === 'radius' || type === 'diameter';
  if (round) return (c.type === 'radius' || c.type === 'diameter') && sameSet(c.refs, refs);
  if (type === 'distance' && c.type === 'offset') return sameSet(c.refs, refs);
  if (c.type !== type) return false;
  if (sameSet(c.refs, refs)) return true;
  if (type !== 'distance') return false;
  const ends = (list) => {
    if (list.length === 2) return list;
    const e = S.byId(sk, list[0]);
    return e?.type === 'line' ? [e.p1, e.p2] : null;
  };
  const a = ends(c.refs), b = ends(refs);
  return !!a && !!b && sameSet(a, b) && a.every((id) => entity(sk, id)?.type === 'point');
}

export function padSizes(sk, sel) {
  const out = [];
  for (const [type, ids] of wanted(sk, sel)) {
    const m = S.matchSig(sk, type, ids);
    if (!m) continue;
    let meas;
    try { meas = S.measure(sk, type, m.refs, m.sig); } catch { continue; }
    if (!Number.isFinite(meas.value) || meas.value <= 1e-9) continue;   // two points on each other: there is no size to keep
    const dim = sk.constraints.find((c) => S.CONSTRAINTS[c.type].dim && states(sk, c, type, m.refs)) || null;
    out.push({ type, refs: m.refs, value: meas.value, ...(meas.sign !== undefined ? { sign: meas.sign } : {}), dim: dim?.id ?? null });
  }
  return out;
}

export function shownSizes(sk, sel) {
  return padSizes(sk, sel).filter((s) => !s.dim).map(({ dim, ...s }) => s);
}

export function padDims(sk, sel) {
  const ids = new Set(padSizes(sk, sel).map((s) => s.dim).filter(Boolean));
  const picked = new Set(sel);
  return sk.constraints.filter((c) => S.CONSTRAINTS[c.type].dim && (ids.has(c.id) || picked.has(c.id)));   // a picked label keeps its padlock
}

export function lockSize(sk, size) {
  const before = analyze(sk).redundant.length;
  const kept = sk.constraints.length;
  const c = S.addConstraint(sk, size.type, size.refs);
  const after = analyze(sk).redundant;
  if (after.includes(c.id) || after.length > before) { sk.constraints.length = kept; return null; }
  return c;
}
