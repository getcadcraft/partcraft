/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch3d.js — a sketch drawn in space: points (x, y, z) and lines, with relations between them (DOM-free).
 *
 *   data  { points: [{ id, x, y, z, bind? }], lines: [{ id, a, b, construction? }], constraints: [{ id, type, refs, value?, at?, plane?, frame? }] }
 *   bind  { kind: 'origin' } | { kind: 'ref', feature } (a reference point) | { kind: 'corner', faces, at, p } (an end of a model edge)
 *         | { kind: 'mid', faces, at } (the middle of a model edge). A bound point is a constant, found again at every rebuild.
 *   plane (On plane) { kind: 'base', name } | { kind: 'ref', feature } | { kind: 'face', … }; frame { o, n } is where it was last.
 *
 * Mirror and patterns (MW.1485): `patterns` [{ id, kind: 'mirror'|'linear'|'circular', of: [ids], copies: [{ at: [k, k2], ids }],
 *   plane | dir, n, step, dir2?, n2?, step2? | axis, n, angle }] records what was copied; `of` holds points first, then lines, and
 *   copies[i].ids[j] is the copy of of[j] (null: deleted or freed; the original itself: a point on the mirror plane or the axis).
 *   Every copied point is held by one relation `mirror` | `offset` | `turned` { refs: [original, copy], pattern, k, k2 }.
 *   n counts the original. Both fields are written only when used.
 *
 * Splines (MW.1492): `splines` [{ id, pts: [point ids] (3 to 50), degree (3; 2 with three points), closed?, construction?,
 * nopoly? }] is a clamped uniform B-spline on the control polygon (closed: periodic). Its control points are ordinary points.
 * A side of the polygon is referred to as "S1:2" (spline S1, side 2 from 0; { spline, side } is taken too) and is accepted
 * wherever a line is. Written only when used.
 *
 * Arcs and circles (MW.1509): `arcs` [{ id, c, a, b (point ids), n: [x, y, z] unit, construction? }] turn counter-clockwise about n
 * from a to b; `circles` [{ id, c, r, n, construction? }]. An arc's ends are kept in the plane through c square to n and at one
 * distance from c. n (and a circle's r) are unknowns. Written only when used.
 *
 * Blends (MW.1734): `blends` [{ id, from: { curve, end: 'a'|'b' }, to: { curve, end }, g: [0..4, 0..4], bulge: [n, n],
 * construction? }] join an end of a line, an arc or an open spline to an end of another. `curve` is the id of that line, arc or
 * spline; end 'a' of a spline is its first control point. `g` is the order of continuity at each end (position, direction,
 * curvature, then the first and second rate of change of curvature) and `bulge` how far the blend reaches along each end's
 * direction: the same blend as the flat sketch and Surfaces make (nurbs/match.js blendCurve). A blend has no unknowns and no
 * stored shape: it is made from its two curves as they are whenever it is asked for, and it goes when either of them goes.
 * Written only when used.
 *
 * Intersection curves (ORS4.25): `meets` [{ id, of: [side, side], at, n?, curve, construction? }], one for every piece in which two
 * faces of the model, or a face and a plane, meet. A side is a face reference { name, at, line? } or a plane { kind: 'base', name } |
 * { kind: 'ref', feature }. They have no unknowns: every rebuild makes them again from the two sides (face-meet.js; each piece is
 * known by its middle `at`) and `curve` keeps the last shape found, which stays when a side is gone. `n` is how many pieces the two
 * sides gave when the curves were picked, so that a change of it is told. Written only when used.
 *
 * Unknowns: three for every point that is not bound. The solve is the damped Newton core of the 2D sketch solver
 * (solver.js, least-norm steps: a drag or a changed value moves the sketch as little as possible). Analysis as in 2D: rows in
 * the order the relations were made give the rank, the redundant relations and the count of free movements; a set that
 * cannot be met leaves the geometry as it was and names the relations in conflict.
 *
 * The entity kinds are the table KINDS, so that a later curve kind is one more entry.
 */
import { newton, jacobian } from './solver.js';
import * as CRV from './nurbs/curve.js';
import { clampedUniform, periodicCurve } from './sketch-spline.js';
import { arcCurve, circleCurve, sweepOf, turn } from './sketch3d-arc.js';
import { blendCurve, BLEND_HI_BULGE } from './nurbs/match.js';

export const KINDS = { point: { list: 'points', prefix: 'P' }, line: { list: 'lines', prefix: 'L' }, spline: { list: 'splines', prefix: 'S' }, arc: { list: 'arcs', prefix: 'A' }, circle: { list: 'circles', prefix: 'O' }, blend: { list: 'blends', prefix: 'B' }, meet: { list: 'meets', prefix: 'X' } };
/** type → the reference kinds it takes (several choices), and whether it has a value. */
export const TYPES = {
  coincident: { refs: [['point', 'point']] },
  fixed: { refs: [['point']] },
  alongx: { refs: [['line'], ['point', 'point']] },
  alongy: { refs: [['line'], ['point', 'point']] },
  alongz: { refs: [['line'], ['point', 'point']] },
  parallel: { refs: [['line', 'line']] },
  perpendicular: { refs: [['line', 'line']] },
  equal: { refs: [['line', 'line']] },
  distance: { refs: [['point', 'point'], ['line']], value: true },
  angle: { refs: [['line', 'line']], value: true },
  onplane: { refs: [['point'], ['curve']], plane: true },
  // MW.1509: arcs and circles ('curve' is either)
  radius: { refs: [['curve']], value: true },
  // MW.1697: the other two sizes of a round thing: its diameter, and (an arc only) its length along the curve
  diameter: { refs: [['curve']], value: true },
  arclength: { refs: [['arc']], value: true },
  equalradius: { refs: [['curve', 'curve']] },
  concentric: { refs: [['curve', 'curve']] },
  oncurve: { refs: [['point', 'curve']] },
  tangent: { refs: [['line', 'curve'], ['curve', 'curve']] },
  normalx: { refs: [['curve']] },
  normaly: { refs: [['curve']] },
  normalz: { refs: [['curve']] },
  online: { refs: [['point', 'line']] },
  midpoint: { refs: [['point', 'line']] },
  // MW.1492: a line and the end side of a spline that starts or ends at one of the line's points
  tangentend: { refs: [['line', 'line']], end: true },
  // copies (made by Mirror and the patterns, never from the relation buttons): refs [original, copy]
  mirror: { refs: [['point', 'point']], plane: true, tie: true },
  offset: { refs: [['point', 'point']], tie: true },
  turned: { refs: [['point', 'point']], tie: true },
};
/** The relation that holds a copied point, by the kind of its record. */
export const TIE_OF = { mirror: 'mirror', linear: 'offset', circular: 'turned' };
export const COPY_MAX = 200;
export const LIMITS = { points: 2000, lines: 2000, constraints: 4000, splines: 200, arcs: 2000, circles: 2000, blends: 200, meets: 200 };
export const SPLINE_MIN = 3, SPLINE_MAX = 50;
/** MW.1734: the highest order of continuity at a blend's end, and the range of a bulge (narrower from G3: BLEND_HI_BULGE). */
export const BLEND_G_MAX = 4, BULGE_MIN = 0.05, BULGE_MAX = 4;

export const newSketch3d = () => ({ points: [], lines: [], constraints: [] });
const splines = (sk) => sk.splines || [];
const arcs = (sk) => sk.arcs || [];
const circles = (sk) => sk.circles || [];
export const curvesOf = (sk) => [...arcs(sk), ...circles(sk)];
export const curveById = (sk, id) => arcs(sk).find((c) => c.id === id) || circles(sk).find((c) => c.id === id) || null;
export const curvePointIds = (e) => (e.a ? [e.c, e.a, e.b] : [e.c]);
const blends = (sk) => sk.blends || [];
const meets = (sk) => sk.meets || [];
export const byId = (sk, id) => sk.points.find((p) => p.id === id) || sk.lines.find((l) => l.id === id) || splines(sk).find((c) => c.id === id) || curveById(sk, id) || blends(sk).find((b) => b.id === id) || meets(sk).find((m) => m.id === id);
export const splineDegree = (c) => (c.pts.length === 3 ? 2 : 3);
export const sideCount = (c) => (c.closed ? c.pts.length : c.pts.length - 1);
export const sideId = (spline, k) => spline + ':' + k;
/** "S1:2" or { spline, side } → { spline (the record), side, a, b (point ids) }, or null when there is no such side. */
export function sideOf(sk, ref) {
  const m = typeof ref === 'string' ? /^(S\d+):(\d+)$/.exec(ref) : ref && typeof ref.spline === 'string' && Number.isInteger(ref.side) ? [0, ref.spline, ref.side] : null;
  const c = m && splines(sk).find((x) => x.id === m[1]), k = m && Number(m[2]);
  return c && k >= 0 && k < sideCount(c) ? { spline: c, side: k, a: c.pts[k], b: c.pts[(k + 1) % c.pts.length] } : null;
}
/** A line or a polygon side as its two point ids: the one thing every relation on a line reads. */
export const lineOf = (sk, id) => sk.lines.find((l) => l.id === id) || sideOf(sk, id);
export const kindOf = (sk, id) => (sk.points.some((p) => p.id === id) ? 'point' : sk.lines.some((l) => l.id === id) ? 'line' : splines(sk).some((c) => c.id === id) ? 'spline' : arcs(sk).some((c) => c.id === id) ? 'arc' : circles(sk).some((c) => c.id === id) ? 'circle' : blends(sk).some((b) => b.id === id) ? 'blend' : meets(sk).some((m) => m.id === id) ? 'meet' : sideOf(sk, id) ? 'side' : null);
const refOf = (r) => (r && typeof r === 'object' && typeof r.spline === 'string' ? sideId(r.spline, r.side) : r);
export const xyz = (p) => [p.x, p.y, p.z];

function nextId(list, prefix) {
  let n = 0;
  for (const e of list) n = Math.max(n, Number(String(e.id).slice(prefix.length)) || 0);
  return prefix + (n + 1);
}
export function addPoint(sk, p, bind) {
  const e = { id: nextId(sk.points, 'P'), x: p[0], y: p[1], z: p[2], ...(bind ? { bind } : {}) };
  sk.points.push(e);
  return e.id;
}
/** An arc from point `a` to point `b` about the center point `c`, counter-clockwise about `n`. → id, or null. */
export function addArc(sk, c, a, b, n, { construction = false } = {}) {
  if (new Set([c, a, b]).size !== 3 || arcs(sk).length >= LIMITS.arcs || ![c, a, b].every((id) => kindOf(sk, id) === 'point') || !(len(n) > 1e-12)) return null;
  const e = { id: nextId(arcs(sk), 'A'), c, a, b, n: unit(n), ...(construction ? { construction: true } : {}) };
  (sk.arcs ||= []).push(e);
  return e.id;
}
export function addCircle(sk, c, r, n, { construction = false } = {}) {
  if (circles(sk).length >= LIMITS.circles || kindOf(sk, c) !== 'point' || !(r > 1e-9) || !(len(n) > 1e-12)) return null;
  const e = { id: nextId(circles(sk), 'O'), c, r, n: unit(n), ...(construction ? { construction: true } : {}) };
  (sk.circles ||= []).push(e);
  return e.id;
}
/** An arc or a circle as numbers: { c, n, r, a?, b?, sweep } (places, not ids). */
export function curveGeometry(sk, id) {
  const e = curveById(sk, id);
  if (!e) return null;
  const c = xyz(byId(sk, e.c));
  if (!e.a) return { c, n: [...e.n], r: e.r, sweep: 2 * Math.PI };
  const a = xyz(byId(sk, e.a)), b = xyz(byId(sk, e.b));
  return { c, n: [...e.n], r: len(sub(a, c)), a, b, sweep: sweepOf(c, e.n, a, b) };
}
/** The arc or circle as a rational curve (nurbs/curve.js form). */
export function curveNurbs(sk, id) {
  const g = curveGeometry(sk, id);
  return g.a ? arcCurve(g.c, g.n, g.a, g.b) : circleCurve(g.c, g.n, g.r);
}
export const curveLength = (sk, id) => { const g = curveGeometry(sk, id); return g.r * g.sweep; };

export function addLine(sk, a, b, construction = false) {
  if (a === b) return null;
  const e = { id: nextId(sk.lines, 'L'), a, b, ...(construction ? { construction: true } : {}) };
  sk.lines.push(e);
  return e.id;
}

/** The references of a relation of this type in the order it wants them, or null when the picked things do not fit it. */
export function matchRefs(sk, type, refs) {
  const t = TYPES[type];
  if (!t) return null;
  refs = refs.map(refOf);
  if (t.end) {
    const line = refs.find((id) => kindOf(sk, id) === 'line'), side = refs.find((id) => kindOf(sk, id) === 'side');
    if (refs.length !== 2 || !line || !side) return null;
    const l = byId(sk, line), e = sideOf(sk, side), c = e.spline;
    const end = c.closed ? null : [e.side === 0 ? c.pts[0] : null, e.side === sideCount(c) - 1 ? c.pts.at(-1) : null].find((p) => p && (p === l.a || p === l.b));
    return end ? [line, side] : null;
  }
  for (const want of t.refs) {
    if (want.length !== refs.length || new Set(refs).size !== refs.length) continue;
    const left = [...refs], out = [];
    for (const k of want) {
      const i = left.findIndex((id) => { const is = kindOf(sk, id); return is === k || (k === 'line' && is === 'side') || (k === 'curve' && (is === 'arc' || is === 'circle')); });
      if (i < 0) break;
      out.push(...left.splice(i, 1));
    }
    // two curves are tangent where they share an end: two arcs only
    if (out.length === want.length && type === 'tangent' && want[0] === 'curve' && !sharedEnd(sk, out[0], out[1])) continue;
    if (out.length === want.length) return out;
  }
  return null;
}

/** The point two arcs both end at, or null. */
export function sharedEnd(sk, a, b) {
  const p = curveById(sk, a), q = curveById(sk, b);
  return (p?.a && q?.a && [p.a, p.b].find((id) => id === q.a || id === q.b)) || null;
}

/** MW.1697: the dimensions that size an arc or circle. */
export const ROUND_DIMS = ['radius', 'diameter', 'arclength'];
/** The kinds a Dimension on this arc or circle may be (a full circle has no length along it that could be set). */
export const roundKinds = (sk, id) => (kindOf(sk, id) === 'arc' ? ROUND_DIMS : ['radius', 'diameter']);
/** What Dimension starts at: Radius on an arc, Diameter on a full circle. */
export const defaultRoundKind = (sk, id) => (kindOf(sk, id) === 'circle' ? 'diameter' : 'radius');
/** Whether a radius or diameter dimension (other than `but`) holds this curve's size. */
export const holdsRadius = (sk, id, but = null) => sk.constraints.some((c) => c.id !== but && (c.type === 'radius' || c.type === 'diameter') && c.refs[0] === id);
/** The one check of a dimension's value. A length along an arc whose radius is held stays below a full turn of it. */
export function valueOk(sk, type, refs, value, id = null) {
  if (!Number.isFinite(value)) return false;
  if (type === 'radius') return value > 1e-6;
  if (type === 'diameter') return value > 2e-6;
  if (type === 'arclength') return value > 1e-6 && (!holdsRadius(sk, refs[0], id) || value < 2 * Math.PI * curveGeometry(sk, refs[0]).r * (1 - 1e-9));
  return value >= 0 && (type !== 'angle' || value <= 180);
}
/**
 * Change the kind of an arc or circle dimension, keeping the geometry: the value becomes the present size of the new kind (radius
 * 5 is diameter 10). → the constraint, or null when the kind does not fit (Length on a circle).
 */
export function setRoundKind(sk, cid, type) {
  const c = sk.constraints.find((x) => x.id === cid);
  if (!c || !ROUND_DIMS.includes(c.type) || !roundKinds(sk, c.refs[0]).includes(type)) return null;
  if (c.type === type) return c;
  const value = c.type === 'radius' && type === 'diameter' ? 2 * c.value : c.type === 'diameter' && type === 'radius' ? c.value / 2 : measure(sk, type, c.refs);
  c.type = type; c.value = value;
  return c;
}

/** Add a relation; a value or a held place left out is taken from the geometry as it is. → id, or null when it does not fit. */
export function addConstraint(sk, type, refs, extra = {}) {
  const r = matchRefs(sk, type, refs);
  if (!r) return null;
  const c = { id: nextId(sk.constraints, 'C'), type, refs: r, ...extra };
  if (TYPES[type].value && !Number.isFinite(c.value)) c.value = measure(sk, type, r);
  if (ROUND_DIMS.includes(type) && !valueOk(sk, type, r, c.value, c.id)) return null;   // a curve of no size is no curve
  if (type === 'fixed' && !c.at) c.at = xyz(byId(sk, r[0]));
  if (TYPES[type].plane && !c.plane) return null;
  if (TYPES[type].tie && !c.pattern) return null;
  sk.constraints.push(c);
  return c.id;
}

/** The points a record's direction or axis rests on: its line's ends, or the point the axis goes through. */
function guidePoints(sk, rec) {
  const out = [];
  for (const g of [rec.dir, rec.dir2, rec.axis]) {
    if (g?.kind === 'line') { const l = sk.lines.find((x) => x.id === g.id); if (l) out.push(l.a, l.b); }
    if (g?.through) out.push(g.through);
  }
  return out;
}
const guideGone = (rec, gone) => [rec.dir, rec.dir2, rec.axis].some((g) => g && (gone.has(g.id) || gone.has(g.through)));

/** The points no line or spline uses any more, among these. */
const unused = (sk, ids, gone) => [...ids].filter((id) => !sk.lines.some((l) => !gone.has(l.id) && (l.a === id || l.b === id)) && !splines(sk).some((c) => !gone.has(c.id) && c.pts.includes(id))
  && !curvesOf(sk).some((c) => !gone.has(c.id) && curvePointIds(c).includes(id)));

/** Give a spline a new list of control points; relations follow their sides, and those of a side that is gone are dropped. */
function reshape(sk, c, pts) {
  const was = c.pts, to = new Map();
  for (let k = 0; k < sideCount(c); k++) {
    const a = was[k], b = was[(k + 1) % was.length], i = pts.indexOf(a), j = pts.indexOf(b);
    if (i >= 0 && j >= 0 && (j === i + 1 || (c.closed && i === pts.length - 1 && j === 0))) to.set(sideId(c.id, k), sideId(c.id, i));
  }
  sk.constraints = sk.constraints.filter((x) => x.refs.every((r) => !r.startsWith(c.id + ':') || to.has(r)));
  for (const x of sk.constraints) x.refs = x.refs.map((r) => to.get(r) || r);
  c.pts = pts; c.degree = splineDegree(c);
}

/**
 * Take away points, lines, splines and relations; lines and splines lose their points' company, and a point nothing needs goes
 * too. A control point taken from a spline leaves the spline, which goes when fewer than three would be left. A side stands for
 * its spline. An original takes its copies with it; a copy deleted alone is remembered as left out. A record whose direction or
 * axis is gone ends, and its copies stay as ordinary geometry.
 */
export function remove(sk, ids) {
  const gone = new Set(ids.map((id) => sideOf(sk, id)?.spline.id || id));
  for (let size = -1; size !== gone.size;) {
    size = gone.size;
    const ends = new Set();
    for (const l of sk.lines) if (gone.has(l.a) || gone.has(l.b)) gone.add(l.id);
    for (const c of splines(sk)) if (c.pts.filter((p) => !gone.has(p)).length < SPLINE_MIN) gone.add(c.id);
    for (const c of curvesOf(sk)) if (curvePointIds(c).some((p) => gone.has(p))) gone.add(c.id);
    for (const b of blends(sk)) if (gone.has(b.from.curve) || gone.has(b.to.curve)) gone.add(b.id);   // MW.1734: it goes with a parent
    for (const l of sk.lines) if (gone.has(l.id)) { ends.add(l.a); ends.add(l.b); }
    for (const c of splines(sk)) if (gone.has(c.id)) c.pts.forEach((p) => ends.add(p));
    for (const c of curvesOf(sk)) if (gone.has(c.id)) curvePointIds(c).forEach((p) => ends.add(p));
    for (const id of unused(sk, ends, gone)) gone.add(id);
    for (const rec of sk.patterns || []) rec.of.forEach((o, j) => {
      if (!gone.has(o)) return;
      for (const e of rec.copies) if (e.ids[j] && e.ids[j] !== o) gone.add(e.ids[j]);
    });
  }
  for (const c of splines(sk)) if (!gone.has(c.id) && c.pts.some((p) => gone.has(p))) reshape(sk, c, c.pts.filter((p) => !gone.has(p)));
  const dead = new Set();
  if (sk.patterns) {
    sk.patterns = sk.patterns.filter((rec) => {
      const lostGuide = guideGone(rec, gone);
      const keep = rec.of.map((o) => !gone.has(o));
      rec.of = rec.of.filter((_, j) => keep[j]);
      rec.copies = rec.copies.map((e) => ({ at: e.at, ids: e.ids.filter((_, j) => keep[j]).map((id) => (id && !gone.has(id) ? id : null)) }));
      const live = !lostGuide && rec.copies.some((e) => e.ids.some((id, j) => id && id !== rec.of[j]));
      if (!live) dead.add(rec.id);
      return live;
    });
    if (!sk.patterns.length) delete sk.patterns;
  }
  sk.lines = sk.lines.filter((l) => !gone.has(l.id));
  for (const k of ['arcs', 'circles']) if (sk[k]) { sk[k] = sk[k].filter((c) => !gone.has(c.id)); if (!sk[k].length) delete sk[k]; }
  if (sk.splines) { sk.splines = sk.splines.filter((c) => !gone.has(c.id)); if (!sk.splines.length) delete sk.splines; }
  for (const k of ['blends', 'meets']) if (sk[k]) { sk[k] = sk[k].filter((b) => !gone.has(b.id)); if (!sk[k].length) delete sk[k]; }
  sk.points = sk.points.filter((p) => !gone.has(p.id));
  sk.constraints = sk.constraints.filter((c) => !gone.has(c.id) && !dead.has(c.pattern) && c.refs.every((id) => !gone.has(id) && !gone.has(id.split(':')[0])));
}

// ---------------------------------------------------------------- splines (MW.1492)

/** → the spline's id, or null when the points do not make one (3 to 50 different points). */
export function addSpline(sk, pts, { closed = false, construction = false } = {}) {
  if (pts.length < SPLINE_MIN || pts.length > SPLINE_MAX || new Set(pts).size !== pts.length || splines(sk).length >= LIMITS.splines || !pts.every((id) => kindOf(sk, id) === 'point')) return null;
  const c = { id: nextId(splines(sk), 'S'), pts: [...pts], degree: pts.length === 3 ? 2 : 3, ...(closed ? { closed: true } : {}), ...(construction ? { construction: true } : {}) };
  (sk.splines ||= []).push(c);
  return c.id;
}

/** Relations that only say which way a side runs: they stay true for the half they are left on. */
const KEEPS_DIRECTION = new Set(['alongx', 'alongy', 'alongz', 'parallel', 'perpendicular', 'angle', 'tangentend']);

/**
 * A new control point in the middle of a side. Direction relations stay with the half at the nearer end of the spline (so a
 * tangent end stays tangent); relations about the side's length or middle are dropped. → { id, dropped } | null (full).
 * A spline that is a mirror or pattern original takes the point into its copies too; a copy itself is refused (throws).
 */
export function insertControl(sk, ref) {
  const e = sideOf(sk, ref);
  if (!e) return null;
  const c = e.spline, k = e.side;
  if (c.pts.length >= SPLINE_MAX || sk.points.length >= LIMITS.points) return null;
  if (copyIds(sk).has(c.id)) fail('copy_spline');
  const A = xyz(byId(sk, e.a)), B = xyz(byId(sk, e.b));
  const id = addPoint(sk, mul(add(A, B), 0.5));
  const atEnd = !c.closed && k === sideCount(c) - 1 && k > 0;
  const before = sk.constraints.length;
  sk.constraints = sk.constraints.filter((x) => !x.refs.includes(sideId(c.id, k)) || KEEPS_DIRECTION.has(x.type));
  const dropped = before - sk.constraints.length;
  for (const x of sk.constraints) x.refs = x.refs.map((r) => {
    const m = r.startsWith(c.id + ':') ? Number(r.slice(c.id.length + 1)) : -1;
    return m > k || (m === k && atEnd) ? sideId(c.id, m + 1) : r;
  });
  c.pts.splice(k + 1, 0, id); c.degree = splineDegree(c);
  for (const rec of sk.patterns || []) {
    const j = rec.of.indexOf(c.id);
    if (j < 0) continue;
    const at = rec.of.filter((o) => kindOf(sk, o) === 'point').length;
    rec.of.splice(at, 0, id);
    for (const copy of rec.copies) {
      let made = null;
      const spline = copy.ids[j] && byId(sk, copy.ids[j]);
      if (spline) {
        made = addPoint(sk, placer(sk, rec, copy.at[0], copy.at[1], frameOf(sk, rec))(xyz(byId(sk, id)), (i) => xyz(byId(sk, i))));
        addConstraint(sk, TIE_OF[rec.kind], [id, made], { pattern: rec.id, k: copy.at[0], k2: copy.at[1], ...(rec.kind === 'mirror' ? { plane: rec.plane, frame: frameOf(sk, rec) } : {}) });
        spline.pts.splice(k + 1, 0, made); spline.degree = splineDegree(spline);
      }
      copy.ids.splice(at, 0, made);
    }
  }
  return { id, dropped };
}
const frameOf = (sk, rec) => (rec.kind === 'mirror' ? sk.constraints.find((c) => c.pattern === rec.id && c.frame)?.frame : undefined);

/** The curve of a spline (nurbs/curve.js form, clamped): P(id) → a control point's place. */
export function splineCurve(sk, c, P = (id) => xyz(byId(sk, id))) {
  const pts = c.pts.map(P), deg = splineDegree(c);
  if (!c.closed) return { deg, knots: clampedUniform(pts.length, deg), cvs: pts, w: null };
  const per = periodicCurve(pts, pts.map((_, i) => i).concat(pts.length), 1, deg), flat = { deg, knots: per.knots, cvs: per.poles, w: null };
  return CRV.segment(flat, per.knots[deg], per.knots[per.poles.length]);
}
/** Points along the curve, `per` pieces to a span. */
export function curvePoints(curve, per = 24) {
  const [lo, hi] = CRV.domain(curve), ks = [...new Set(curve.knots.filter((k) => k >= lo && k <= hi))], out = [];
  for (let i = 0; i + 1 < ks.length; i++) for (let j = i ? 1 : 0; j <= per; j++) out.push(CRV.point(curve, ks[i] + (ks[i + 1] - ks[i]) * j / per));
  return out;
}
export const splineLength = (sk, id) => CRV.arcLength(splineCurve(sk, byId(sk, id)));

// ---------------------------------------------------------------- blends (MW.1734)

export const blendById = (sk, id) => blends(sk).find((b) => b.id === id) || null;
/** Whether a curve has ends a blend can leave from: a line, an arc, or a spline that is not closed. */
export const hasEnds = (sk, id) => sk.lines.some((l) => l.id === id) || arcs(sk).some((c) => c.id === id) || splines(sk).some((c) => c.id === id && !c.closed);

/** A parent curve from its end 'a' to its end 'b', in nurbs/curve.js form. */
function parentCurve(sk, id) {
  const line = sk.lines.find((l) => l.id === id);
  if (line) return CRV.line(xyz(byId(sk, line.a)), xyz(byId(sk, line.b)));
  if (arcs(sk).some((c) => c.id === id)) return curveNurbs(sk, id);
  return splineCurve(sk, splines(sk).find((c) => c.id === id));
}

/** The curve of a blend (nurbs/curve.js form), or null when its ends are at one place or an end has no direction to match. */
export function blendCurveOf(sk, blend) {
  const b = typeof blend === 'string' ? blendById(sk, blend) : blend;
  if (!b || [b.from, b.to].some((e) => !hasEnds(sk, e.curve))) return null;
  const ends = [b.from, b.to].map((e) => ({ curve: parentCurve(sk, e.curve), end: e.end === 'a' ? 'start' : 'end' }));
  // two control points on one spot leave a spline with no direction there
  if (ends.some((e, i) => b.g[i] && !(len(CRV.derivs(e.curve, CRV.domain(e.curve)[e.end === 'start' ? 0 : 1], 1)[1]) > 1e-9))) return null;
  try {
    const [from, to] = ends, { curve } = blendCurve(from.curve, from.end, to.curve, to.end, { continuity: b.g.map((k) => 'G' + k), bulge: b.bulge });
    // ends a relation has joined are a hair apart after solving: that is one place, as the builders that join a path see it
    const tol = 1e-6 * Math.max(1, ...sk.points.map((p) => Math.hypot(p.x, p.y, p.z)));
    return curve.cvs.every((p) => p.every(Number.isFinite)) && len(sub(curve.cvs.at(-1), curve.cvs[0])) > tol ? curve : null;
  } catch (e) { if (!e.code) throw e; return null; }   // the two ends have met
}

const goodG = (g) => Array.isArray(g) && g.length === 2 && g.every((k) => Number.isInteger(k) && k >= 0 && k <= BLEND_G_MAX);
/** From G3 at either end the bulge is held closer to 1: a curve of so high a degree wiggles when it reaches far. */
const held = (bulge, g) => (Math.max(...g) < 3 ? [...bulge] : bulge.map((v) => Math.min(BLEND_HI_BULGE.max, Math.max(BLEND_HI_BULGE.min, v))));
const goodBulge = (v) => Array.isArray(v) && v.length === 2 && v.every((x) => Number.isFinite(x) && x >= BULGE_MIN && x <= BULGE_MAX);
const sameEnd = (x, y) => x.curve === y.curve && x.end === y.end;

/**
 * A blend from an end of one curve to an end of another. → the new id, or null when it cannot be: the same curve twice, a curve
 * with no ends, two ends that already have a blend, ends at one place, or a full list.
 */
export function addBlend(sk, from, to, { g = [2, 2], bulge = [1, 1], construction = false } = {}) {
  if (!from || !to || from.curve === to.curve || !goodG(g) || !goodBulge(bulge) || blends(sk).length >= LIMITS.blends) return null;
  if (blends(sk).some((b) => (sameEnd(b.from, from) && sameEnd(b.to, to)) || (sameEnd(b.from, to) && sameEnd(b.to, from)))) return null;
  if ([from, to].some((e) => e.end !== 'a' && e.end !== 'b')) return null;
  const e = { id: nextId(blends(sk), 'B'), from: { curve: from.curve, end: from.end }, to: { curve: to.curve, end: to.end }, g: [...g], bulge: held(bulge, g), ...(construction ? { construction: true } : {}) };
  if (!blendCurveOf(sk, e)) return null;
  (sk.blends ||= []).push(e);
  return e.id;
}

/** Change the continuity or the bulge of a blend. → the blend, or null (nothing changed) when the numbers are out of range. */
export function setBlend(sk, id, { g, bulge } = {}) {
  const b = blendById(sk, id);
  if (!b || (g && !goodG(g)) || (bulge && !goodBulge(bulge))) return null;
  if (g) b.g = [...g];
  b.bulge = held(bulge || b.bulge, b.g);
  return b;
}

// ---------------------------------------------------------------- intersection curves (ORS4.25)

export const meetById = (sk, id) => meets(sk).find((m) => m.id === id) || null;
/** An intersection curve's piece in nurbs/curve.js form. */
export function meetNurbs(m) {
  const c = m.curve;
  if (c.kind === 'line') return CRV.line(c.a, c.b);
  if (c.kind === 'arc') return arcCurve(c.c, c.n, c.a, c.b);
  if (c.kind === 'circle') return circleCurve(c.c, c.n, c.r);
  return { deg: c.deg, knots: c.knots, cvs: c.cvs, w: c.w };
}
export const meetLength = (m) => CRV.arcLength(meetNurbs(m));
export const meetClosed = (m) => m.curve.kind === 'circle' || m.curve.closed === true;
const copyOf = (x) => JSON.parse(JSON.stringify(x));
const samePiece = (p, q) => len(sub(p.at, q.at)) <= 1e-5 && p.curve.kind === q.curve.kind && (p.curve.kind === 'circle' ? Math.abs(p.curve.r - q.curve.r) <= 1e-5 : meetClosed(p) || Math.min(...[['a', 'b'], ['b', 'a']].map(([a, b]) => { const [e, f] = [p, q].map(endsOf); return len(sub(e.a, f[a])) + len(sub(e.b, f[b])); })) <= 1e-5);
function endsOf(m) { const c = meetNurbs(m), [lo, hi] = CRV.domain(c); return { a: CRV.point(c, lo), b: CRV.point(c, hi) }; }

/**
 * Add the pieces in which two sides meet: `found` [{ curve, at }] as face-meet.js meet() gives them. A piece that is in the sketch
 * already is not added again. → the ids added; [] when all were there; null when the list is full.
 */
export function addMeets(sk, of, found, { construction = false } = {}) {
  const fresh = found.filter((p) => !meets(sk).some((m) => samePiece(m, p)));
  if (meets(sk).length + fresh.length > LIMITS.meets) return null;
  // picked again after a change: the pieces that were there go on with the same two sides, and with the new count
  const held = meets(sk).filter((m) => found.some((p) => samePiece(m, p))), sides = held[0]?.of || of;
  for (const m of held) m.n = found.length;
  return fresh.map((p) => {
    const e = { id: nextId(meets(sk), 'X'), of: copyOf(sides), at: [...p.at], n: found.length, curve: copyOf(p.curve), ...(construction ? { construction: true } : {}) };
    (sk.meets ||= []).push(e);
    return e.id;
  });
}

/**
 * Make every intersection curve again. meet(of) → [{ curve, at }], or it throws (a face is gone, or the two no longer meet); each
 * curve takes the nearest piece, no piece twice. → { lost: the curves that stay as they were, changed: the curves whose two sides
 * now meet in another number of pieces than when they were picked }.
 */
export function followMeets(sk, meet) {
  let lost = 0, changed = 0;
  const groups = new Map();
  for (const m of meets(sk)) { const k = JSON.stringify(m.of); if (groups.has(k)) groups.get(k).push(m); else groups.set(k, [m]); }
  for (const list of groups.values()) {
    let found = null;
    try { found = meet(list[0].of); } catch { /* kept as it was */ }
    const pairs = list.flatMap((m) => (found || []).map((p) => ({ m, p, d: len(sub(m.at, p.at)) }))).sort((x, y) => x.d - y.d), done = new Set();
    for (const { m, p } of pairs) { if (done.has(m) || done.has(p)) continue; done.add(m); done.add(p); m.at = [...p.at]; m.curve = copyOf(p.curve); }
    lost += list.filter((m) => !done.has(m)).length;
    if (!found) continue;
    for (const m of list) if (m.n === undefined) m.n = found.length; else if (m.n !== found.length) changed++;
  }
  return { lost, changed };
}

/** What followMeets found, in words (t: i18n.js), or ''. */
export const meetWarning = (m, t) => [m.lost ? t('s3d.meet.lost', { n: m.lost }) : '', m.changed ? t('s3d.meet.changed', { n: m.changed }) : ''].filter(Boolean).join(' ');

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const angleBetween = (u, v) => Math.atan2(len(cross(u, v)), dot(u, v));

/** The value a Dimension would have now: a length in mm, or an angle in degrees (0 to 180). */
export function measure(sk, type, refs) {
  const P = (id) => xyz(byId(sk, id));
  const dir = (id) => { const l = lineOf(sk, id); return sub(P(l.b), P(l.a)); };
  if (type === 'distance') return refs.length === 1 ? len(dir(refs[0])) : len(sub(P(refs[1]), P(refs[0])));
  if (type === 'angle') return angleBetween(dir(refs[0]), dir(refs[1])) * 180 / Math.PI;
  if (type === 'radius') return curveGeometry(sk, refs[0]).r;
  if (type === 'diameter') return 2 * curveGeometry(sk, refs[0]).r;
  if (type === 'arclength') return curveLength(sk, refs[0]);
  return 0;
}

// ---------------------------------------------------------------- mirror and patterns (MW.1485)

const AXIS = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

export const patternById = (sk, id) => (sk.patterns || []).find((r) => r.id === id) || null;
/** The angle between neighboring copies of a circular pattern, degrees: a full turn is shared out, less than that ends on the angle. */
export const angleStep = (rec) => (rec.total ? (Math.abs(rec.angle) >= 360 - 1e-9 ? rec.angle / rec.n : rec.angle / (rec.n - 1)) : rec.angle);

/**
 * Where a record's copy k (k2 in the second direction) of a point lands. P(id) → the place of a sketch point; `frame` is the
 * mirror plane as it was last found.
 */
function placer(sk, rec, k, k2, frame) {
  const along = (g, P) => {
    if (g.kind === 'axis') return AXIS[g.axis];
    if (g.kind === 'edge') return g.d;
    const l = sk.lines.find((x) => x.id === g.id);
    return unit(sub(P(l.b), P(l.a)));
  };
  if (rec.kind === 'mirror') {
    const o = frame.o, n = unit(frame.n);
    return (p) => sub(p, mul(n, 2 * dot(n, sub(p, o))));
  }
  if (rec.kind === 'linear') {
    return (p, P) => {
      let q = add(p, mul(along(rec.dir, P), k * rec.step));
      if (k2) q = add(q, mul(along(rec.dir2, P), k2 * rec.step2));
      return q;
    };
  }
  const turn = k * angleStep(rec) * Math.PI / 180, c = Math.cos(turn), s = Math.sin(turn);
  return (p, P) => {
    const g = rec.axis, u = along(g, P);
    const o = g.kind === 'edge' ? g.o : g.kind === 'line' ? P(sk.lines.find((x) => x.id === g.id).a) : g.through ? P(g.through) : [0, 0, 0];
    const v = sub(p, o);
    return add(o, add(add(mul(v, c), mul(cross(u, v), s)), mul(u, dot(u, v) * (1 - c))));
  };
}

/** A point of the originals that is its own copy: on the mirror plane, or on the axis of a circular pattern. */
function selfCopy(sk, rec, id, frame) {
  const P = (i) => xyz(byId(sk, i)), p = P(id);
  if (rec.kind === 'mirror') return Math.abs(dot(unit(frame.n), sub(p, frame.o))) < 1e-7;
  if (rec.kind !== 'circular') return false;
  const g = rec.axis, l = g.kind === 'line' ? byId(sk, g.id) : null;
  const u = g.kind === 'edge' ? g.d : l ? unit(sub(P(l.b), P(l.a))) : AXIS[g.axis];
  const o = g.kind === 'edge' ? g.o : l ? P(l.a) : g.through ? P(g.through) : [0, 0, 0];
  return len(cross(sub(p, o), u)) < 1e-7;
}

/** The ids that are copies of something. */
export function copyIds(sk) {
  const out = new Set();
  for (const rec of sk.patterns || []) for (const e of rec.copies) e.ids.forEach((id, j) => { if (id && id !== rec.of[j]) out.add(id); });
  return out;
}

/** The picked points, lines and splines with their points: points first, then lines, then splines. */
function originals(sk, ids) {
  const pts = new Set(), lines = new Set(), curves = new Set();
  for (const id of ids) {
    const k = kindOf(sk, id);
    if (k === 'point') pts.add(id);
    if (k === 'line') { const l = byId(sk, id); lines.add(id); pts.add(l.a); pts.add(l.b); }
    if (k === 'spline' || k === 'side') { const c = k === 'side' ? sideOf(sk, id).spline : byId(sk, id); curves.add(c.id); c.pts.forEach((p) => pts.add(p)); }
  }
  return [...sk.points.filter((p) => pts.has(p.id)), ...sk.lines.filter((l) => lines.has(l.id)), ...splines(sk).filter((c) => curves.has(c.id))].map((e) => e.id);
}

/** The places a record has: [k, k2] without the original's. */
function places(rec) {
  if (rec.kind === 'mirror') return [[1, 0]];
  const out = [];
  for (let k2 = 0; k2 < (rec.n2 || 1); k2++) for (let k = 0; k < rec.n; k++) if (k || k2) out.push([k, k2]);
  return out;
}

/** What one copy adds: { points, lines }. */
function weight(sk, rec, frame) {
  const self = new Set(rec.of.filter((id) => kindOf(sk, id) === 'point' && selfCopy(sk, rec, id, frame)));
  let points = 0, lines = 0, curves = 0;
  for (const id of rec.of) {
    const k = kindOf(sk, id);
    if (k === 'point') { if (!self.has(id)) points++; } else if (k === 'line') { const l = byId(sk, id); if (!self.has(l.a) || !self.has(l.b)) lines++; } else if (!byId(sk, id).pts.every((p) => self.has(p))) curves++;
  }
  return { points, lines, curves };
}

/** How many more copies of this weight the sketch can take. */
function room(sk, w) {
  const f = (limit, have, each) => (each ? Math.floor((limit - have) / each) : Infinity);
  return Math.max(0, Math.min(f(LIMITS.points, sk.points.length, w.points), f(LIMITS.lines, sk.lines.length, w.lines), f(LIMITS.constraints, sk.constraints.length, w.points), f(LIMITS.splines, splines(sk).length, w.curves)));
}

const fail = (code, data = {}) => { const e = new Error(code); e.code = code; e.data = data; throw e; };

function checkGuide(sk, g, rec) {
  if (g?.kind === 'axis' && [0, 1, 2].includes(g.axis)) {
    if (g.through && kindOf(sk, g.through) !== 'point') fail('guide');
    return;
  }
  if (g?.kind === 'edge') {   // MW.1812: a model edge or a reference axis step, about which a circular pattern turns
    if (rec.kind !== 'circular' || !g.ref || !vec(g.o) || !vec(g.d) || !(Math.abs(len(g.d) - 1) < 1e-6)) fail('guide');
    return;
  }
  if (g?.kind !== 'line' || kindOf(sk, g.id) !== 'line') fail('guide');
  const l = byId(sk, g.id);
  if (len(sub(xyz(byId(sk, l.b)), xyz(byId(sk, l.a)))) < 1e-7) fail('guide');
  if (rec.copies?.some((e) => e.ids.includes(g.id))) fail('guide');
}

function checkRecord(sk, rec) {
  if (rec.kind === 'linear') {
    if (!Number.isInteger(rec.n) || rec.n < 2 || rec.n > COPY_MAX) fail('count', { max: COPY_MAX });
    if (!Number.isFinite(rec.step) || Math.abs(rec.step) < 1e-6 || Math.abs(rec.step) > 1e6) fail('step');
    checkGuide(sk, rec.dir, rec);
    if (rec.n2 !== undefined) {
      if (!Number.isInteger(rec.n2) || rec.n2 < 2 || rec.n2 > COPY_MAX) fail('count', { max: COPY_MAX });
      if (!Number.isFinite(rec.step2) || Math.abs(rec.step2) < 1e-6 || Math.abs(rec.step2) > 1e6) fail('step');
      checkGuide(sk, rec.dir2, rec);
    }
  } else if (rec.kind === 'circular') {
    if (!Number.isInteger(rec.n) || rec.n < 2 || rec.n > COPY_MAX) fail('count', { max: COPY_MAX });
    if (!Number.isFinite(rec.angle) || Math.abs(rec.angle) < 1e-6 || Math.abs(rec.angle) > 360) fail('angle');
    checkGuide(sk, rec.axis, rec);
  }
}

function makeCopy(sk, rec, at, frame) {
  const [k, k2] = at, P = (id) => xyz(byId(sk, id)), put = placer(sk, rec, k, k2, frame), map = new Map();
  const ids = rec.of.map((id) => {
    if (kindOf(sk, id) === 'point') {
      if (selfCopy(sk, rec, id, frame)) { map.set(id, id); return id; }
      const made = addPoint(sk, put(P(id), P));
      addConstraint(sk, TIE_OF[rec.kind], [id, made], { pattern: rec.id, k, k2, ...(rec.kind === 'mirror' ? { plane: rec.plane, frame: { o: [...frame.o], n: [...frame.n] } } : {}) });
      map.set(id, made);
      return made;
    }
    if (kindOf(sk, id) === 'spline') {
      const c = byId(sk, id), pts = c.pts.map((p) => map.get(p));
      if (pts.every((p, i) => p === c.pts[i])) return null;
      const copy = addSpline(sk, pts, c);
      if (c.nopoly) byId(sk, copy).nopoly = true;
      return copy;
    }
    const l = byId(sk, id), a = map.get(l.a), b = map.get(l.b);
    if (a === l.a && b === l.b) return null;   // the line lies on the plane or the axis
    return addLine(sk, a, b, !!l.construction);
  });
  return { at: [k, k2], ids };
}

function addRecord(sk, ids, rec, frame) {
  const of = originals(sk, ids);
  if (!of.length) fail('select');
  const copied = copyIds(sk);
  if (of.some((id) => copied.has(id))) fail('copy_of_copy');
  rec.of = of; rec.copies = [];
  checkRecord(sk, rec);
  const w = weight(sk, rec, frame), all = places(rec);
  if (!w.points) fail('nothing');
  const fit = room(sk, w);
  if (all.length > fit) fail('too_many', { n: Math.floor((fit + 1) / (rec.n2 || 1)), max: LIMITS.lines, points: LIMITS.points });
  let top = 0;
  for (const r of sk.patterns || []) top = Math.max(top, Number(r.id.slice(1)) || 0);
  rec.id = 'N' + (top + 1);
  (sk.patterns ||= []).push(rec);
  for (const at of all) rec.copies.push(makeCopy(sk, rec, at, frame));
  return rec.id;
}

/** Mirror the picked points and lines about a plane. → the record's id; throws with .code. */
export function addMirror(sk, ids, plane, frame) {
  if (!plane || !frame) fail('plane');
  return addRecord(sk, ids, { id: '', kind: 'mirror', plane }, frame);
}

/** spec { kind: 'linear', dir, n, step, dir2?, n2?, step2? } | { kind: 'circular', axis, n, angle, total } → the record's id. */
export function addPattern(sk, ids, spec) {
  let rec;
  if (spec.kind === 'linear') {
    rec = { id: '', kind: 'linear', dir: spec.dir, n: spec.n, step: spec.step };
    if (spec.n2 !== undefined && spec.n2 !== 1) Object.assign(rec, { dir2: spec.dir2, n2: spec.n2, step2: spec.step2 });
  } else if (spec.kind === 'circular') rec = { id: '', kind: 'circular', axis: spec.axis, n: spec.n, angle: spec.angle ?? 360, total: spec.total !== false };
  else fail('select');
  return addRecord(sk, ids, rec);
}

/** Change a pattern's numbers. Copies that stay keep their ids; copies deleted or freed stay left out. */
export function setPattern(sk, id, changes) {
  const rec = patternById(sk, id);
  if (!rec || rec.kind === 'mirror') fail('gone');
  const next = { ...rec, ...changes, id: rec.id, kind: rec.kind, of: rec.of, copies: rec.copies };
  checkRecord(sk, next);
  const all = places(next), want = new Set(all.map(String)), have = new Set(rec.copies.map((e) => String(e.at)));
  const stale = rec.copies.filter((e) => !want.has(String(e.at)));
  const fresh = all.filter((a) => !have.has(String(a)));
  const w = weight(sk, next), freed = stale.reduce((n, e) => n + (e.ids.some(Boolean) ? 1 : 0), 0);
  const fit = room(sk, w) + freed;
  if (fresh.length > fit) fail('too_many', { n: Math.floor((all.length - fresh.length + fit + 1) / (next.n2 || 1)), max: LIMITS.lines, points: LIMITS.points });
  Object.assign(rec, next);
  const drop = stale.flatMap((e) => e.ids.filter((x, j) => x && x !== rec.of[j]));
  rec.copies = rec.copies.filter((e) => want.has(String(e.at)));
  for (const at of fresh) rec.copies.push(makeCopy(sk, rec, at));   // new places first, so the record is never without copies
  if (drop.length) remove(sk, drop);
  seat(sk);
  return rec;
}

/** Untie the copy that holds these (a pattern: that whole copy; a mirror: the picked points and lines). → how many were freed. */
export function freeCopy(sk, ids) {
  const picked = new Set(ids);
  let n = 0;
  for (const rec of sk.patterns || []) {
    for (const e of rec.copies) {
      const own = e.ids.map((id, j) => (id && id !== rec.of[j] ? id : null));
      if (!own.some((id) => id && picked.has(id))) continue;
      let free;
      if (rec.kind === 'mirror') {
        free = new Set(own.filter((id) => id && picked.has(id)));
        const ptsOf = (id) => { const e = byId(sk, id); return !e ? [] : e.pts || (e.a ? [e.a, e.b] : []); };
        for (const id of [...free]) ptsOf(id).forEach((p) => free.add(p));
        for (const id of own) if (id && ptsOf(id).some((p) => free.has(p))) free.add(id);
      } else free = new Set(own.filter(Boolean));
      sk.constraints = sk.constraints.filter((c) => !(c.pattern === rec.id && free.has(c.refs[1])));
      e.ids = e.ids.map((id, j) => (id && id !== rec.of[j] && free.has(id) ? null : id));
      n++;
    }
  }
  prune(sk);
  return n;
}

/** End a record: every copy stays as ordinary geometry. */
export function unlinkPattern(sk, id) {
  sk.constraints = sk.constraints.filter((c) => c.pattern !== id);
  if (sk.patterns) sk.patterns = sk.patterns.filter((r) => r.id !== id);
  prune(sk);
}
function prune(sk) {
  if (!sk.patterns) return;
  sk.patterns = sk.patterns.filter((rec) => rec.copies.some((e) => e.ids.some((id, j) => id && id !== rec.of[j])));
  if (!sk.patterns.length) delete sk.patterns;
}

/** Copy lines of construction lines are construction lines. */
export function syncCopies(sk) {
  for (const rec of sk.patterns || []) for (const e of rec.copies) rec.of.forEach((o, j) => {
    const a = sk.points.some((p) => p.id === o) ? null : byId(sk, o), b = e.ids[j] && byId(sk, e.ids[j]);
    if (!a || !b) return;
    for (const k of ['construction', 'nopoly']) if (a[k]) b[k] = true; else delete b[k];
  });
}

/** A Dimension between an original and its copy in a linear pattern is the spacing. → true when it was that. */
export function spacingFromDistance(sk, refs, value) {
  if (refs.length !== 2) return false;
  const c = sk.constraints.find((x) => x.type === 'offset' && refs.includes(x.refs[0]) && refs.includes(x.refs[1]));
  const rec = c && patternById(sk, c.pattern);
  if (!rec || (c.k && c.k2) || !(value > 0)) return false;
  setPattern(sk, rec.id, c.k ? { step: Math.sign(rec.step) * value / c.k } : { step2: Math.sign(rec.step2) * value / c.k2 });
  return true;
}

/** Put every copied point where its original now says, so that a moved plane or a changed spacing moves the copies only. */
export function seat(sk) {
  const pts = new Map(sk.points.map((p) => [p.id, p])), P = (id) => xyz(pts.get(id));
  for (const c of sk.constraints) {
    if (!TYPES[c.type].tie) continue;
    const rec = patternById(sk, c.pattern), q = pts.get(c.refs[1]);
    if (!rec || !q || q.bind || (c.type === 'mirror' && !c.frame)) continue;
    [q.x, q.y, q.z] = placer(sk, rec, c.k, c.k2, c.frame)(P(c.refs[0]), P);
  }
}

/**
 * The copied points nothing else speaks of: they follow from their originals and need no unknowns (the free count is the
 * same: three unknowns and three equations fewer). → Map(pointId → tie relation), in the order to place them.
 */
function followers(sk, pin) {
  const ties = new Map();
  if (!sk.patterns) return ties;
  const lines = new Map(sk.lines.map((l) => [l.id, l])), spoken = new Set();
  const speak = (id) => { const l = lines.get(id) || sideOf(sk, id); if (l) { spoken.add(l.a); spoken.add(l.b); } else spoken.add(id); };
  for (const e of curvesOf(sk)) curvePointIds(e).forEach((id) => spoken.add(id));
  for (const c of sk.constraints) {
    if (TYPES[c.type].tie) { speak(c.refs[0]); if (ties.has(c.refs[1]) || (c.type === 'mirror' && !c.frame)) speak(c.refs[1]); else ties.set(c.refs[1], c); } else c.refs.forEach(speak);
  }
  for (const rec of sk.patterns) guidePoints(sk, rec).forEach((id) => spoken.add(id));
  const bound = new Set(sk.points.filter((p) => p.bind).map((p) => p.id));
  for (const id of [...ties.keys()]) if (spoken.has(id) || bound.has(id) || pin?.has(id)) ties.delete(id);
  return ties;
}

export function extent(sk) {
  let m = 0;
  for (const p of sk.points) m = Math.max(m, Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
  for (const c of sk.constraints) if (c.type === 'distance' || ROUND_DIMS.includes(c.type)) m = Math.max(m, c.value);
  for (const c of circles(sk)) m = Math.max(m, c.r);
  return m;
}

/** → { vars: Map(pointId → first index), x, eqs: [{ cid, f, deps }] } */
function system(sk, pin = null) {
  const follow = followers(sk, pin);
  const vars = new Map(), x = [], pts = new Map(sk.points.map((p) => [p.id, p])), lines = new Map(sk.lines.map((l) => [l.id, l]));
  // MW.1509: in a large sketch (an imported drawing held in place) a fixed point is a constant, not three unknowns and three rows
  const held = new Map();
  if (sk.points.length > 200) {
    const times = new Map();
    for (const c of sk.constraints) if (c.type === 'fixed') times.set(c.refs[0], (times.get(c.refs[0]) || 0) + 1);
    for (const c of sk.constraints) if (c.type === 'fixed' && times.get(c.refs[0]) === 1 && !pin?.has(c.refs[0]) && !pts.get(c.refs[0]).bind && !follow.has(c.refs[0])) held.set(c.refs[0], c);
  }
  for (const p of sk.points) if (!p.bind && !follow.has(p.id) && !held.has(p.id)) { vars.set(p.id, x.length); x.push(p.x, p.y, p.z); }
  const P = (id) => { const i = vars.get(id); if (i !== undefined) return () => [x[i], x[i + 1], x[i + 2]]; const q = held.has(id) ? held.get(id).at : xyz(pts.get(id)); return () => q; };
  const deps = (ids) => ids.flatMap((id) => { const i = vars.get(id); return i === undefined ? [] : [i, i + 1, i + 2]; });
  const scale = Math.max(1, extent(sk));
  const eqs = [];
  // MW.1509: arcs and circles. The normal is solved as a vector of the sketch's size, so turning it weighs like moving a point.
  const curves = new Map();
  for (const e of curvesOf(sk)) {
    const m = x.length, n0 = unit(e.n);
    x.push(n0[0] * scale, n0[1] * scale, n0[2] * scale);
    const N = () => unit([x[m], x[m + 1], x[m + 2]]), c = P(e.c), own = [m, m + 1, m + 2];
    const rec = { id: e.id, e, m, c, n: N };
    eqs.push({ cid: e.id, deps: own, own: true, f: () => len([x[m], x[m + 1], x[m + 2]]) - scale });
    if (e.a) {
      const a = P(e.a), b = P(e.b), dn = [...own, ...deps([e.c, e.a, e.b])];
      Object.assign(rec, { a, b, r: () => len(sub(a(), c())), dep: dn, swept: () => sweepOf(c(), N(), a(), b()) });
      eqs.push({ cid: e.id, deps: dn, own: true, f: () => dot(N(), sub(a(), c())) });
      eqs.push({ cid: e.id, deps: dn, own: true, f: () => dot(N(), sub(b(), c())) });
      eqs.push({ cid: e.id, deps: dn, own: true, f: () => len(sub(a(), c())) - len(sub(b(), c())) });
    } else {
      const k = x.length;
      x.push(e.r);
      Object.assign(rec, { k, r: () => x[k], dep: [...own, k, ...deps([e.c])] });
    }
    curves.set(e.id, rec);
  }
  for (const c of sk.constraints) {
    if (TYPES[c.type].tie) {
      if (follow.has(c.refs[1])) continue;
      const rec = patternById(sk, c.pattern);
      if (!rec || (c.type === 'mirror' && !c.frame)) continue;
      const [a, b] = c.refs, p = P(a), q = P(b), guides = guidePoints(sk, rec), at = new Map(guides.map((id) => [id, P(id)])), put = placer(sk, rec, c.k, c.k2, c.frame);
      const d = deps([a, b, ...guides]);
      for (let k = 0; k < 3; k++) eqs.push({ cid: c.id, deps: d, f: () => q()[k] - put(p(), (id) => at.get(id)())[k] });
      continue;
    }
    if (c.type === 'fixed' && held.get(c.refs[0]) === c) continue;
    const ends = [], ptsOf = [], segs = [], arcsOf = [], more = [];
    for (const id of c.refs) {
      const l = lines.get(id) || sideOf(sk, id);
      if (curves.has(id)) { const q = curves.get(id); arcsOf.push(q); more.push(...q.dep); }
      else if (l) { const a = P(l.a), b = P(l.b); segs.push({ a, b, d: () => sub(b(), a()), la: l.a, lb: l.b }); ends.push(l.a, l.b); } else { ptsOf.push(P(id)); ends.push(id); }
    }
    const d = more.length ? [...new Set([...deps(ends), ...more])] : deps(ends), eq = (f) => eqs.push({ cid: c.id, f, deps: d });
    const [u, v] = arcsOf;
    const three = (v) => { for (let k = 0; k < 3; k++) eq(() => v()[k]); };
    const [p, q] = ptsOf, [s, t] = segs;
    switch (c.type) {
      case 'coincident': three(() => sub(q(), p())); break;
      case 'fixed': three(() => sub(p(), c.at)); break;
      case 'alongx': case 'alongy': case 'alongz': {
        const a = s ? s.a : p, b = s ? s.b : q, axis = 'xyz'.indexOf(c.type.slice(5));
        for (let k = 0; k < 3; k++) if (k !== axis) eq(() => b()[k] - a()[k]);
        break;
      }
      // unit directions, times the size of the sketch so these rows weigh like the lengths
      case 'parallel': case 'tangentend': three(() => cross(unit(s.d()), unit(t.d())).map((v) => v * scale)); break;
      case 'perpendicular': eq(() => dot(unit(s.d()), unit(t.d())) * scale); break;
      case 'equal': eq(() => len(s.d()) - len(t.d())); break;
      case 'distance': eq(s ? () => len(s.d()) - c.value : () => len(sub(q(), p())) - c.value); break;
      case 'angle': {
        const want = c.value * Math.PI / 180;
        if (c.value < 1e-9 || c.value > 180 - 1e-9) three(() => sub(unit(t.d()), unit(s.d()).map((v) => (c.value < 90 ? v : -v))).map((v) => v * scale));
        else eq(() => (angleBetween(s.d(), t.d()) - want) * scale);
        break;
      }
      case 'onplane': {
        const o = c.frame?.o, n = c.frame && unit(c.frame.n);
        if (!o) break;
        if (u) { eq(() => dot(n, sub(u.c(), o))); three(() => cross(n, u.n()).map((w) => w * scale)); } else eq(() => dot(n, sub(p(), o)));
        break;
      }
      case 'radius': eq(() => u.r() - c.value); break;
      case 'diameter': eq(() => 2 * u.r() - c.value); break;
      case 'arclength': {
        // the sweep is followed on from the shape as it is, past 0 or a full turn, so a step never flips the arc to its other side
        const from = u.swept();
        eq(() => {
          let s = u.swept();
          while (s - from > Math.PI) s -= 2 * Math.PI;
          while (from - s > Math.PI) s += 2 * Math.PI;
          return u.r() * s - c.value;
        });
        break;
      }
      case 'equalradius': eq(() => u.r() - v.r()); break;
      case 'concentric': three(() => sub(v.c(), u.c())); break;
      case 'oncurve': eq(() => dot(u.n(), sub(p(), u.c()))); eq(() => len(sub(p(), u.c())) - u.r()); break;
      case 'normalx': case 'normaly': case 'normalz': {
        const axis = 'xyz'.indexOf(c.type.slice(6));
        for (let k = 0; k < 3; k++) if (k !== axis) eq(() => u.n()[k] * scale);
        break;
      }
      case 'tangent': {
        if (s) {
          // where the line already meets the curve, it is tangent there: square to the radius and in the plane
          const on = [s.la, s.lb].find((id) => id === u.e.a || id === u.e.b || sk.constraints.some((o) => o.type === 'oncurve' && o.refs[0] === id && o.refs[1] === u.id));
          if (on) {
            const q = P(on);
            eq(() => dot(unit(s.d()), unit(sub(q(), u.c()))) * scale);
            eq(() => dot(unit(s.d()), u.n()) * scale);
          } else {
            eq(() => dot(u.n(), sub(s.a(), u.c())));
            eq(() => dot(u.n(), sub(s.b(), u.c())));
            eq(() => len(cross(sub(u.c(), s.a()), unit(s.d()))) - u.r());
          }
        } else {
          const id = sharedEnd(sk, u.id, v.id);
          if (!id) break;
          const q = P(id);
          three(() => cross(unit(cross(u.n(), sub(q(), u.c()))), unit(cross(v.n(), sub(q(), v.c())))).map((w) => w * scale));
        }
        break;
      }
      case 'online': three(() => cross(sub(p(), s.a()), unit(s.d()))); break;
      case 'midpoint': three(() => { const a = s.a(), b = s.b(), m = p(); return [0, 1, 2].map((k) => m[k] - (a[k] + b[k]) / 2); }); break;
      default: break;
    }
  }
  return { vars, x, eqs, follow, curves, held, scale };
}

/**
 * A normal that a relation pins to a direction is turned there before the solve (with its arc's ends): from square to that
 * direction the solver has no slope to follow.
 */
function seed(sk, { vars, x, curves, scale }) {
  for (const c of sk.constraints) {
    const q = curves.get(c.refs[0]);
    if (!q) continue;
    const want = c.type.startsWith('normal') ? [0, 1, 2].map((k) => (k === 'xyz'.indexOf(c.type.slice(6)) ? 1 : 0)) : c.type === 'onplane' && c.frame ? unit(c.frame.n) : null;
    if (!want) continue;
    const n = unit([x[q.m], x[q.m + 1], x[q.m + 2]]), to = dot(n, want) < 0 ? mul(want, -1) : want, axis = cross(n, to), l = len(axis);
    if (l < 1e-9) continue;
    const k = mul(axis, 1 / l), ang = Math.atan2(l, dot(n, to));
    [x[q.m], x[q.m + 1], x[q.m + 2]] = mul(to, scale);
    if (!q.e.a) continue;
    const centre = q.c();
    for (const id of [q.e.a, q.e.b]) {
      const i = vars.get(id);
      if (i !== undefined) [x[i], x[i + 1], x[i + 2]] = add(centre, turn(sub([x[i], x[i + 1], x[i + 2]], centre), k, ang));
    }
  }
}

/** Put the followers where their originals are now. */
function place(sk, follow) {
  if (!follow.size) return;
  const pts = new Map(sk.points.map((p) => [p.id, p])), P = (id) => xyz(pts.get(id));
  for (const [id, c] of follow) {
    const q = pts.get(id);
    [q.x, q.y, q.z] = placer(sk, patternById(sk, c.pattern), c.k, c.k2, c.frame)(P(c.refs[0]), P);
  }
}

function writeBack(sk, { vars, x, curves, held }) {
  for (const p of sk.points) {
    const i = vars.get(p.id);
    if (i !== undefined) { p.x = x[i]; p.y = x[i + 1]; p.z = x[i + 2]; } else if (held.has(p.id)) [p.x, p.y, p.z] = held.get(p.id).at;
  }
  for (const q of curves.values()) {
    const n = unit([x[q.m], x[q.m + 1], x[q.m + 2]]);
    if (len(sub(n, q.e.n)) > 1e-13) q.e.n = n;   // unchanged normals keep their exact digits
    if (q.k !== undefined) q.e.r = Math.max(Math.abs(x[q.k]), 1e-6);
  }
}
/** Everything a solve may move, and putting it back. */
function keep(sk) {
  const pts = sk.points.map(xyz), cur = curvesOf(sk).map((c) => ({ n: [...c.n], r: c.r }));
  return () => {
    sk.points.forEach((p, k) => { [p.x, p.y, p.z] = pts[k]; });
    curvesOf(sk).forEach((c, k) => { c.n = [...cur[k].n]; if (cur[k].r !== undefined) c.r = cur[k].r; });
  };
}

/** Rank of these rows by elimination on sparse rows; adds to `gave` the cids whose rows count. */
function sparseRank(rows, J, eqs, gave) {
  const pivots = [], at = new Map();   // column → index of its pivot row
  for (const i of rows) {
    let norm = 0;
    for (const d of J[i].values()) norm += d * d;
    norm = Math.sqrt(norm);
    if (norm < 1e-9) continue;
    const v = new Map();
    for (const [k, d] of J[i]) v.set(k, d / norm);
    for (;;) {
      let first = Infinity;
      for (const k of v.keys()) { const p = at.get(k); if (p !== undefined && p < first) first = p; }
      if (first === Infinity) break;
      const { col, row } = pivots[first], f = v.get(col);
      for (const [k, d] of row) { const x = (v.get(k) || 0) - f * d; if (Math.abs(x) > 1e-12) v.set(k, x); else v.delete(k); }
      v.delete(col);
    }
    let col = -1, big = 1e-6;
    for (const [k, d] of v) if (Math.abs(d) > big) { big = Math.abs(d); col = k; }
    if (col < 0) continue;
    const lead = v.get(col);
    for (const [k, d] of v) v.set(k, d / lead);
    at.set(col, pivots.length);
    pivots.push({ col, row: v });
    gave.add(eqs[i].cid);
  }
  return pivots.length;
}

/**
 * The rank of the rows, one connected group of unknowns at a time (MW.1509: a large imported sketch is many small groups).
 * → { rank, fixedVar (per unknown, how much of it the rows hold), gave (Set of cids that added rank) }
 */
function rankOf(eqs, J, n) {
  const top = new Int32Array(n).map((_, i) => i), find = (i) => { while (top[i] !== i) i = top[i] = top[top[i]]; return i; };
  for (const row of J) { let first = -1; for (const k of row.keys()) { if (first < 0) first = find(k); else top[find(k)] = first; } }
  const groups = new Map(), at = new Int32Array(n);
  for (let k = 0; k < n; k++) { const g = find(k); let e = groups.get(g); if (!e) groups.set(g, e = { vars: [], rows: [] }); at[k] = e.vars.length; e.vars.push(k); }
  J.forEach((row, i) => { if (row.size) groups.get(find(row.keys().next().value)).rows.push(i); });
  const fixedVar = new Float64Array(n), gave = new Set();
  let rank = 0;
  for (const g of groups.values()) {
    // a very large group (MW.1509, an imported drawing): the rank by sparse elimination; what is determined is not worked out
    if (g.rows.length > 600) { rank += sparseRank(g.rows, J, eqs, gave); continue; }
    const Q = [], m = g.vars.length;
    for (const i of g.rows) {
      if (Q.length === m) break;
      const v = new Float64Array(m);
      let vn = 0;
      for (const [k, d] of J[i]) { v[at[k]] = d; vn += d * d; }
      vn = Math.sqrt(vn);
      if (vn < 1e-9) continue;
      for (let k = 0; k < m; k++) v[k] /= vn;
      for (let pass = 0; pass < 2; pass++) for (const b of Q) {
        let d = 0;
        for (let k = 0; k < m; k++) d += b[k] * v[k];
        if (d !== 0) for (let k = 0; k < m; k++) v[k] -= d * b[k];
      }
      let wn = 0;
      for (let k = 0; k < m; k++) wn += v[k] * v[k];
      wn = Math.sqrt(wn);
      if (wn < 1e-6) continue;
      for (let k = 0; k < m; k++) v[k] /= wn;
      Q.push(v);
      gave.add(eqs[i].cid);
    }
    rank += Q.length;
    for (const b of Q) for (let k = 0; k < m; k++) fixedVar[g.vars[k]] += b[k] * b[k];
  }
  return { rank, fixedVar, gave };
}

/** Rank, redundant and unmet relations, and the free movements left, at the geometry as it is. */
export function analyze(sk) {
  const { vars, x, eqs, follow, curves } = system(sk);
  const tol = 1e-6 * Math.max(1, extent(sk));
  const J = jacobian(eqs, x), n = x.length, conflicts = new Set(), seen = new Set();
  for (const q of eqs) {
    if (!q.own) seen.add(q.cid);
    if (Math.abs(q.f()) > tol) conflicts.add(q.cid);
  }
  const { rank, fixedVar, gave } = rankOf(eqs, J, n);
  const determined = new Set();
  for (const p of sk.points) { const i = vars.get(p.id); if (!follow.has(p.id) && (i === undefined || [0, 1, 2].every((k) => fixedVar[i + k] > 1 - 1e-6))) determined.add(p.id); }
  for (const [id, c] of follow) if ([c.refs[0], ...guidePoints(sk, patternById(sk, c.pattern))].every((o) => determined.has(o))) determined.add(id);
  for (const l of sk.lines) if (determined.has(l.a) && determined.has(l.b)) determined.add(l.id);
  for (const c of splines(sk)) {
    if (c.pts.every((p) => determined.has(p))) determined.add(c.id);
    for (let k = 0; k < sideCount(c); k++) if (determined.has(c.pts[k]) && determined.has(c.pts[(k + 1) % c.pts.length])) determined.add(sideId(c.id, k));
  }
  for (const [id, q] of curves) if (curvePointIds(q.e).every((p) => determined.has(p)) && [q.m, q.m + 1, q.m + 2, ...(q.k === undefined ? [] : [q.k])].every((k) => fixedVar[k] > 1 - 1e-6)) determined.add(id);
  for (const b of blends(sk)) if (determined.has(b.from.curve) && determined.has(b.to.curve)) determined.add(b.id);   // MW.1734
  for (const m of meets(sk)) determined.add(m.id);   // ORS4.25: the model holds it
  return { dof: n - rank, redundant: [...seen].filter((c) => !gave.has(c)), conflicts: [...conflicts].filter((c) => seen.has(c)), determined };
}

/** Solve one copy of the sketch's geometry. → true when every relation is met (the sketch then holds the result). */
function attempt(sk, pin) {
  const tol = 1e-9 * Math.max(1, extent(sk));
  const sys = system(sk, pin), { vars, x, eqs, follow } = sys;
  seed(sk, sys);
  if (pin) for (const [id, to] of pin) {   // a drag holds the point where the pointer is
    const i = vars.get(id);
    if (i === undefined) return false;
    for (let k = 0; k < 3; k++) { x[i + k] = to[k]; eqs.push({ cid: 'pin', deps: [i + k], f: () => x[i + k] - to[k] }); }
  }
  // a line of no length has no direction: nothing to solve from
  const res = newton(eqs, x, tol, 100);
  // MW.1697: a length that could only be met by going past a full turn is not met
  if (res.ok) for (const c of sk.constraints) {
    const q = c.type === 'arclength' && sys.curves.get(c.refs[0]);
    if (q && Math.abs(q.r() * q.swept() - c.value) > 1e-6 * Math.max(1, c.value)) return false;
  }
  if (res.ok) { writeBack(sk, sys); place(sk, follow); }
  return res.ok;
}

/**
 * Solve in place. `pin` Map(pointId → [x, y, z]) holds dragged points; a drag the relations refuse moves them as far as
 * they allow. → { ok, status: 'empty'|'under'|'full'|'over', dof, conflicts: [cid], redundant: [cid], determined: Set }
 */
export function solveSketch3d(sk, { pin = null } = {}) {
  let ok = false;
  if (pin?.size) {
    ok = attempt(sk, pin);
    if (!ok) {   // as far as the relations allow: start there and bring back only what they must
      // go toward the pointer in steps: the others keep what they took, until the dragged point settles at the nearest place
      let part = 0.5;
      for (let i = 0; i < 60 && part > 1e-3; i++) {
        const was = sk.points.map(xyz), back = keep(sk);
        for (const [id, to] of pin) { const p = byId(sk, id); if (p && !p.bind) [p.x, p.y, p.z] = [p.x + (to[0] - p.x) * part, p.y + (to[1] - p.y) * part, p.z + (to[2] - p.z) * part]; }
        if (!attempt(sk)) { back(); part /= 2; continue; }
        ok = true;
        if (sk.points.every((p, k) => len(sub(xyz(p), was[k])) < 1e-7)) break;
      }
    }
  }
  if (!ok) {
    const back = keep(sk);
    if (sk.patterns) seat(sk);
    ok = attempt(sk);
    if (!ok) back();
  }
  const a = analyze(sk);
  let conflicts = a.conflicts;
  if (!ok) {
    // name the whole set at odds: every relation whose removal lets the others be met (and every one left unmet)
    const set = new Set(conflicts);
    if (sk.constraints.length <= 60) for (const c of sk.constraints) {
      const copy = { points: sk.points.map((p) => ({ ...p })), lines: sk.lines, splines: sk.splines, arcs: sk.arcs?.map((c) => ({ ...c })), circles: sk.circles?.map((c) => ({ ...c })), patterns: sk.patterns, constraints: sk.constraints.filter((x) => x !== c) };
      if (attempt(copy)) set.add(c.id);
    }
    conflicts = [...set];
  }
  const status = !sk.points.length ? 'empty' : !ok || conflicts.length || a.redundant.length ? 'over' : a.dof === 0 ? 'full' : 'under';
  return { ok, status, dof: a.dof, conflicts, redundant: a.redundant, determined: a.determined };
}

/**
 * Put the bound points and the planes of On plane where the model has them now.
 * resolve: { point(bind) → [x,y,z], plane(ref) → { o, n } }, each may throw. → the number of places that could not be found.
 */
export function refresh(sk, resolve) {
  let lost = 0;
  for (const p of sk.points) {
    if (!p.bind) continue;
    try {
      const q = resolve.point(p.bind);
      [p.x, p.y, p.z] = q;
      if (p.bind.kind === 'corner') p.bind.p = q.map((v) => +v.toFixed(6));
    } catch { lost++; }
  }
  for (const c of sk.constraints) {
    if (c.type !== 'onplane' && c.type !== 'mirror') continue;
    try { const f = resolve.plane(c.plane); c.frame = { o: [...f.o], n: [...f.n] }; } catch { lost++; }
  }
  return lost;
}

/**
 * MW.1812: put the axis of every circular pattern about a model edge or an axis step where the model has it now. An edge or a step
 * that is gone (or an edge no longer straight) ends the pattern and leaves its copies. → the number of patterns ended.
 */
export function followAxes(sk, env) {
  let ended = 0;
  for (const rec of [...(sk.patterns || [])]) {
    const g = rec.axis;
    if (g?.kind !== 'edge') continue;
    try {
      let o, d;
      if (g.ref.feature) ({ o, d } = env.axis(g.ref.feature));
      else {
        const e = env.edge(g.ref);
        if (e.type !== 'line') throw new Error('curved');
        o = e.a; d = sub(e.b, e.a);
      }
      if (!(len(d) > 1e-9)) throw new Error('short');
      d = unit(d);
      if (dot(d, g.d) < 0) d = mul(d, -1);   // the copies keep going the same way round, whichever end the edge now starts at
      rec.axis = { ...g, o: [...o], d: d.map((v) => v + 0) };   // no -0
    } catch { unlinkPattern(sk, rec.id); ended++; }
  }
  return ended;
}

/**
 * One rebuild of the step, the same on every engine: a copy of the data with bound points and planes found again, solved.
 * env: { point(ref) (a point reference: a reference point, or an edge's end), edge(ref) → { type, a, b, at }, plane(ref),
 * refPoint(id) → [x,y,z], axis(featureId) → { o, d }, meet([side, side]) → [{ curve, at }] (none: the curves stay as they were) }
 * → { sketch, lost, ended, solve, meets: { lost, changed } }.
 */
export function rebuild3d(data, env) {
  const sk = clone3d(data);
  const edge = (b) => ({ faces: b.faces, at: b.at });
  const lost = refresh(sk, {
    plane: env.plane,
    point: (b) => {
      if (b.kind === 'origin') return [0, 0, 0];
      if (b.kind === 'ref') return [...env.point({ kind: 'ref', feature: b.feature })];
      if (b.kind === 'corner') return [...env.point({ kind: 'vertex', edge: edge(b), p: b.p })];
      const e = env.edge(edge(b));
      return e.type === 'line' ? [0, 1, 2].map((k) => (e.a[k] + e.b[k]) / 2) : [...e.at];
    },
  });
  const ended = followAxes(sk, env);
  const met = followMeets(sk, env.meet || (() => null));
  const s = solveSketch3d(sk);
  return { sketch: sk, lost, ended, meets: met, solve: { status: s.status, dof: s.dof, conflicts: s.conflicts, redundant: s.redundant } };
}

/**
 * The lines and splines a sweep or a pipe follows: the picked ones, else every one that is not construction. A spline carries
 * its curve (splineCurve) and whether it is closed.
 */
export function pathSegments(sk, ids = null) {
  const want = ids ? new Set(ids) : null, takes = (e) => (want ? want.has(e.id) : !e.construction);
  const lines = sk.lines.filter(takes).map((l) => ({ id: l.id, a: xyz(byId(sk, l.a)), b: xyz(byId(sk, l.b)) })).filter((s) => len(sub(s.b, s.a)) > 1e-9);
  const curves = splines(sk).filter(takes).map((c) => {
    const curve = splineCurve(sk, c), [lo, hi] = CRV.domain(curve);
    return { id: c.id, a: CRV.point(curve, lo), b: CRV.point(curve, hi), curve, ...(c.closed ? { closed: true } : {}) };
  }).filter((s) => CRV.arcLength(s.curve) > 1e-9);
  // MW.1509: an arc or a circle carries its exact rational curve, and `arc` for the engines that build a true arc
  const round = curvesOf(sk).filter(takes).map((c) => {
    const g = curveGeometry(sk, c.id), curve = curveNurbs(sk, c.id), [lo, hi] = CRV.domain(curve);
    return { id: c.id, a: CRV.point(curve, lo), b: CRV.point(curve, hi), curve, arc: { c: g.c, n: g.n, r: g.r }, ...(g.a ? {} : { closed: true }) };
  }).filter((s) => s.arc.r > 1e-9);
  // MW.1734: a blend carries its own curve, like a spline; one that cannot be made (its ends met) is left out
  const blended = blends(sk).filter(takes).map((b) => {
    const curve = blendCurveOf(sk, b);
    return curve && { id: b.id, a: [...curve.cvs[0]], b: [...curve.cvs.at(-1)], curve };
  }).filter(Boolean);
  // ORS4.25: an intersection curve as it was last found
  const met = meets(sk).filter(takes).map((m) => {
    const c = m.curve, curve = meetNurbs(m);
    if (c.kind === 'line') return { id: m.id, a: [...c.a], b: [...c.b] };
    const [lo, hi] = CRV.domain(curve), arc = c.kind === 'nurbs' ? {} : { arc: { c: [...c.c], n: [...c.n], r: c.r ?? len(sub(c.a, c.c)) } };
    return { id: m.id, a: CRV.point(curve, lo), b: CRV.point(curve, hi), curve, ...arc, ...(meetClosed(m) ? { closed: true } : {}) };
  });
  return [...lines, ...curves, ...round, ...blended, ...met];
}

export const clone3d = (sk) => JSON.parse(JSON.stringify(sk));

/** The feature ids a 3D sketch needs: reference points, reference planes, and the features its model faces and edges name. */
export function deps3d(data, nameFeatures) {
  const out = new Set();
  for (const p of data?.points || []) {
    const b = p.bind;
    if (b?.kind === 'ref') out.add(b.feature);
    if (b?.faces) for (const n of b.faces) nameFeatures(n).forEach((x) => out.add(x));
  }
  for (const c of data?.constraints || []) {
    const r = c.plane;
    if (r?.kind === 'ref') out.add(r.feature);
    if (r?.kind === 'face') { if (r.feature) out.add(r.feature); if (r.name) nameFeatures(r.name).forEach((x) => out.add(x)); }
  }
  for (const s of (data?.meets || []).flatMap((m) => m.of)) if (s.kind === 'ref') out.add(s.feature); else if (!s.kind) nameFeatures(s.name).forEach((x) => out.add(x));   // ORS4.25
  return [...out];
}

const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e7;
const vec = (v) => Array.isArray(v) && v.length === 3 && v.every(num);

/** The stored shape of an intersection curve, checked. → a copy, or null. */
function readCurve(c) {
  const unitVec = (v) => vec(v) && Math.abs(len(v) - 1) < 1e-6;
  if (c?.kind === 'line') return vec(c.a) && vec(c.b) && len(sub(c.a, c.b)) > 1e-9 ? { kind: 'line', a: [...c.a], b: [...c.b] } : null;
  if (c?.kind === 'circle') return vec(c.c) && unitVec(c.n) && num(c.r) && c.r > 1e-9 ? { kind: 'circle', c: [...c.c], n: [...c.n], r: c.r } : null;
  if (c?.kind === 'arc') return [c.c, c.a, c.b].every(vec) && unitVec(c.n) && len(sub(c.a, c.c)) > 1e-9 ? { kind: 'arc', c: [...c.c], n: [...c.n], a: [...c.a], b: [...c.b] } : null;
  if (c?.kind !== 'nurbs' || !Number.isInteger(c.deg) || c.deg < 1 || c.deg > 9 || !Array.isArray(c.cvs) || c.cvs.length <= c.deg || c.cvs.length > 1000 || !c.cvs.every(vec)) return null;
  if (!Array.isArray(c.knots) || c.knots.length !== c.cvs.length + c.deg + 1 || !c.knots.every((k, i) => num(k) && (!i || k >= c.knots[i - 1])) || !(c.knots.at(-1 - c.deg) > c.knots[c.deg])) return null;
  if (c.w !== null && !(Array.isArray(c.w) && c.w.length === c.cvs.length && c.w.every((w) => num(w) && w > 0))) return null;
  return { kind: 'nurbs', deg: c.deg, knots: [...c.knots], cvs: c.cvs.map((p) => [...p]), w: c.w && [...c.w], ...(c.closed === true ? { closed: true } : {}) };
}

/** Untrusted data from a part file → a checked copy, or null when it is damaged. readPlane(ref) checks a plane reference (it throws). */
export function readSketch3d(j, { readPlane, goodName }) {
  if (!j || !Array.isArray(j.points) || !Array.isArray(j.lines) || !Array.isArray(j.constraints)) return null;
  if (j.points.length > LIMITS.points || j.lines.length > LIMITS.lines || j.constraints.length > LIMITS.constraints) return null;
  const sk = newSketch3d(), seen = new Set();
  const take = (id, prefix) => typeof id === 'string' && new RegExp(`^${prefix}[1-9]\\d{0,8}$`).test(id) && !seen.has(id) && !!seen.add(id);
  const faces = (b) => Array.isArray(b.faces) && b.faces.length === 2 && b.faces.every(goodName) && vec(b.at);
  for (const p of j.points) {
    if (!p || !take(p.id, 'P') || !num(p.x) || !num(p.y) || !num(p.z)) return null;
    let bind = null;
    const b = p.bind;
    if (b !== undefined) {
      if (b?.kind === 'origin') bind = { kind: 'origin' };
      else if (b?.kind === 'ref' && typeof b.feature === 'string') bind = { kind: 'ref', feature: b.feature };
      else if (b?.kind === 'corner' && faces(b) && vec(b.p)) bind = { kind: 'corner', faces: [...b.faces], at: [...b.at], p: [...b.p] };
      else if (b?.kind === 'mid' && faces(b)) bind = { kind: 'mid', faces: [...b.faces], at: [...b.at] };
      else return null;
    }
    sk.points.push({ id: p.id, x: p.x, y: p.y, z: p.z, ...(bind ? { bind } : {}) });
  }
  for (const l of j.lines) {
    if (!l || !take(l.id, 'L') || l.a === l.b || kindOf(sk, l.a) !== 'point' || kindOf(sk, l.b) !== 'point') return null;
    sk.lines.push({ id: l.id, a: l.a, b: l.b, ...(l.construction === true ? { construction: true } : {}) });
  }
  if (j.splines !== undefined) {
    if (!Array.isArray(j.splines) || j.splines.length > LIMITS.splines) return null;
    for (const c of j.splines) {
      if (!c || !take(c.id, 'S') || !Array.isArray(c.pts) || c.pts.length < SPLINE_MIN || c.pts.length > SPLINE_MAX || new Set(c.pts).size !== c.pts.length
        || !c.pts.every((id) => sk.points.some((p) => p.id === id)) || c.degree !== splineDegree(c)) return null;
      const out = { id: c.id, pts: [...c.pts], degree: c.degree };
      for (const k of ['closed', 'construction', 'nopoly']) if (c[k] === true) out[k] = true;
      (sk.splines ||= []).push(out);
    }
  }
  const isPoint = (id) => sk.points.some((p) => p.id === id);
  const normal = (v) => (vec(v) && Math.abs(len(v) - 1) < 1e-6 ? [...v] : null);
  for (const [key, prefix] of [['arcs', 'A'], ['circles', 'O']]) {
    if (j[key] === undefined) continue;
    if (!Array.isArray(j[key]) || j[key].length > LIMITS[key]) return null;
    for (const c of j[key]) {
      const n = normal(c?.n);
      if (!c || !n || !take(c.id, prefix) || !isPoint(c.c)) return null;
      if (key === 'arcs' && (!isPoint(c.a) || !isPoint(c.b) || new Set([c.c, c.a, c.b]).size !== 3)) return null;
      if (key === 'circles' && !(num(c.r) && c.r > 1e-9)) return null;
      (sk[key] ||= []).push({ id: c.id, c: c.c, ...(key === 'arcs' ? { a: c.a, b: c.b } : { r: c.r }), n, ...(c.construction === true ? { construction: true } : {}) });
    }
  }
  // MW.1734: blends, after the curves they join. Ends that have since met are kept: the blend is simply not made.
  if (j.blends !== undefined) {
    if (!Array.isArray(j.blends) || j.blends.length > LIMITS.blends) return null;
    const endOk = (e) => !!e && (e.end === 'a' || e.end === 'b') && hasEnds(sk, e.curve);
    for (const b of j.blends) {
      if (!b || !take(b.id, 'B') || !endOk(b.from) || !endOk(b.to) || b.from.curve === b.to.curve || !goodG(b.g) || !goodBulge(b.bulge)) return null;
      (sk.blends ||= []).push({ id: b.id, from: { curve: b.from.curve, end: b.from.end }, to: { curve: b.to.curve, end: b.to.end }, g: [...b.g], bulge: [...b.bulge], ...(b.construction === true ? { construction: true } : {}) });
    }
  }
  // ORS4.25
  if (j.meets !== undefined) {
    if (!Array.isArray(j.meets) || j.meets.length > LIMITS.meets) return null;
    const side = (s) => {
      if (!s?.kind) return goodName(s?.name) && vec(s.at) ? { name: s.name, at: [...s.at] } : null;   // (`line`: lineage.js puts it back)
      if (s.kind !== 'base' && s.kind !== 'ref') return null;
      try { return readPlane(s); } catch { return null; }
    };
    for (const m of j.meets) {
      const of = Array.isArray(m?.of) && m.of.length === 2 ? m.of.map(side) : [null], curve = readCurve(m?.curve);
      if (!m || !take(m.id, 'X') || of.includes(null) || of.every((s) => s.kind) || !vec(m.at) || !curve) return null;
      if (m.n !== undefined && !(Number.isInteger(m.n) && m.n > 0)) return null;
      (sk.meets ||= []).push({ id: m.id, of, at: [...m.at], ...(m.n ? { n: m.n } : {}), curve, ...(m.construction === true ? { construction: true } : {}) });
    }
  }
  for (const c of j.constraints) {
    if (!c || !take(c.id, 'C') || !Object.hasOwn(TYPES, c.type) || !Array.isArray(c.refs)) return null;
    const refs = matchRefs(sk, c.type, c.refs);
    if (!refs) return null;
    const out = { id: c.id, type: c.type, refs };
    if (TYPES[c.type].value) { if (!num(c.value) || c.value < 0 || (c.type === 'angle' && c.value > 180) || (c.type === 'radius' && !(c.value > 1e-6)) || (c.type === 'diameter' && !(c.value > 2e-6)) || (c.type === 'arclength' && !(c.value > 1e-6))) return null; out.value = c.value; }
    if (c.type === 'fixed') { if (!vec(c.at)) return null; out.at = [...c.at]; }
    if (TYPES[c.type].tie) {
      if (typeof c.pattern !== 'string' || !Number.isInteger(c.k) || !Number.isInteger(c.k2) || c.k < 0 || c.k2 < 0 || c.k > COPY_MAX || c.k2 > COPY_MAX) return null;
      Object.assign(out, { pattern: c.pattern, k: c.k, k2: c.k2 });
    }
    if (TYPES[c.type].plane) {
      try { out.plane = readPlane(c.plane); } catch { return null; }
      if (c.frame !== undefined) { if (!vec(c.frame?.o) || !vec(c.frame?.n)) return null; out.frame = { o: [...c.frame.o], n: [...c.frame.n] }; }
    }
    sk.constraints.push(out);
  }
  if (j.patterns !== undefined && !readPatterns(sk, j.patterns, { readPlane, take, goodName })) return null;
  if (sk.constraints.some((c) => TYPES[c.type].tie && TIE_OF[patternById(sk, c.pattern)?.kind] !== c.type)) return null;
  return sk;
}

/** MW.1812: a circular pattern's axis on a model edge (its reference) or on an axis step, with the line as it was last found. */
function edgeGuide(g, goodName) {
  if (!vec(g.o) || !vec(g.d)) return null;
  const r = g.ref;
  let ref;
  if (typeof r?.feature === 'string') ref = { feature: r.feature };
  else if (Array.isArray(r?.faces) && r.faces.length === 2 && r.faces.every(goodName) && vec(r.at)) {
    ref = { faces: [...r.faces], at: [...r.at] };
    if (r.lines !== undefined) {
      if (!Array.isArray(r.lines) || r.lines.length !== 2 || !r.lines.every((x) => x === null || (typeof x === 'string' && x.length < 2000))) return null;
      ref.lines = [...r.lines];
    }
  } else return null;
  return { kind: 'edge', ref, o: [...g.o], d: [...g.d] };
}

function readPatterns(sk, raw, { readPlane, take, goodName }) {
  if (!Array.isArray(raw) || raw.length > 500) return false;
  const guide = (g) => (g?.kind === 'edge' ? edgeGuide(g, goodName) : g?.kind === 'line' && typeof g.id === 'string' ? { kind: 'line', id: g.id } : g?.kind === 'axis' ? { kind: 'axis', axis: g.axis, ...(g.through !== undefined ? { through: g.through } : {}) } : null);
  for (const r of raw) {
    if (!r || !take(r.id, 'N') || !Object.hasOwn(TIE_OF, r.kind) || !Array.isArray(r.of) || !r.of.length || !Array.isArray(r.copies) || r.copies.length > LIMITS.points + LIMITS.lines) return false;
    if (new Set(r.of).size !== r.of.length || !r.of.every((id) => kindOf(sk, id))) return false;
    const rec = { id: r.id, kind: r.kind };
    if (r.kind === 'mirror') { try { rec.plane = readPlane(r.plane); } catch { return false; } }
    if (r.kind === 'linear') { Object.assign(rec, { dir: guide(r.dir), n: r.n, step: r.step }); if (r.n2 !== undefined) Object.assign(rec, { dir2: guide(r.dir2), n2: r.n2, step2: r.step2 }); }
    if (r.kind === 'circular') Object.assign(rec, { axis: guide(r.axis), n: r.n, angle: r.angle, total: r.total === true });
    rec.of = [...r.of]; rec.copies = [];
    try { checkRecord(sk, rec); } catch { return false; }
    for (const e of r.copies) {
      if (!e || !Array.isArray(e.at) || e.at.length !== 2 || !e.at.every((v) => Number.isInteger(v) && v >= 0 && v <= COPY_MAX)) return false;
      if (!Array.isArray(e.ids) || e.ids.length !== rec.of.length || !e.ids.every((id, k) => id === null || kindOf(sk, id) === kindOf(sk, rec.of[k]))) return false;
      rec.copies.push({ at: [...e.at], ids: [...e.ids] });
    }
    (sk.patterns ||= []).push(rec);
  }
  return true;
}

/** The base direction (0 = X, 1 = Y, 2 = Z) a plane facing the view is square to, for a view normal `n`: the one closest to the
 *  view. The direction in use (`had`) is kept until another is closer by more than `margin` degrees, so a view near 45 degrees
 *  does not flip between two planes while it turns (MW.1566). */
export function facingAxis(n, had = null, margin = 5) {
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  const off = [0, 1, 2].map((k) => Math.acos(Math.min(1, Math.abs(n[k]) / len)) * 180 / Math.PI);
  let best = 2;   // a tie takes Z (the Front plane), then Y, then X
  for (const k of [1, 0]) if (off[k] < off[best] - 1e-9) best = k;
  return had !== null && had !== undefined && off[best] >= off[had] - margin ? had : best;
}

// ---------------------------------------------------------------- typed Move and Turn (MW.1758)

const HELD_PLACE = new Set(['fixed', 'onplane', 'alongx', 'alongy', 'alongz', 'normalx', 'normaly', 'normalz']);   // not kept by a rigid change

/** Does a relation that states a place or a direction still hold? (the others are kept by any rigid motion) */
function stillHolds(sk, c, tol) {
  const P = (id) => xyz(byId(sk, id)), curve = curveById(sk, c.refs[0]);
  if (c.type === 'fixed') return len(sub(P(c.refs[0]), c.at)) <= tol;
  if (c.type === 'onplane') {
    if (!c.frame) return true;
    const o = c.frame.o, n = unit(c.frame.n);
    if (!curve) return Math.abs(dot(n, sub(P(c.refs[0]), o))) <= tol;
    return Math.abs(dot(n, sub(P(curve.c), o))) <= tol && len(cross(n, unit(curve.n))) <= 1e-9;
  }
  const axis = 'xyz'.indexOf(c.type.slice(-1));
  if (c.type.startsWith('normal')) return !curve || unit(curve.n).every((v, k) => k === axis || Math.abs(v) <= 1e-9);
  const l = c.refs.length === 1 ? lineOf(sk, c.refs[0]) : null;
  const d = l ? sub(P(l.b), P(l.a)) : sub(P(c.refs[1]), P(c.refs[0]));
  return d.every((v, k) => k === axis || Math.abs(v) <= tol);
}

/** The exact change of a point and of a direction: { move: [dx, dy, dz] } or { axis, through, angle (degrees) }. */
function rigid(sk, spec) {
  if (spec.move) {
    const d = spec.move.map(Number);
    if (!d.every(Number.isFinite)) fail('number');
    return { point: (p) => add(p, d), dir: null };
  }
  const deg = Number(spec.angle);
  if (!Number.isFinite(deg)) fail('number');
  let u, o;
  if (spec.axis.kind === 'axis') {
    u = [0, 0, 0].map((v, k) => (k === spec.axis.axis ? 1 : 0));
    o = spec.through && byId(sk, spec.through) ? xyz(byId(sk, spec.through)) : [0, 0, 0];
  } else if (spec.axis.kind === 'edge') {   // MW.1812: an axis picked in the view, as it is now; nothing of it is kept
    if (!vec(spec.axis.o) || !vec(spec.axis.d) || !(len(spec.axis.d) > 1e-9)) fail('guide');
    o = spec.axis.o; u = unit(spec.axis.d);
  } else {
    const l = sk.lines.find((x) => x.id === spec.axis.id);
    if (!l) fail('guide');
    o = xyz(byId(sk, l.a)); u = sub(xyz(byId(sk, l.b)), o);
    if (!(len(u) > 1e-9)) fail('guide');
    u = unit(u);
  }
  // a whole number of quarter turns is exact: no 6e-17 left behind in the coordinates
  const quarters = deg / 90, exact = Number.isInteger(quarters);
  const [c, s] = exact ? [[1, 0], [0, 1], [-1, 0], [0, -1]][((quarters % 4) + 4) % 4] : [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)];
  const dir = (v) => add(add(mul(v, c), mul(cross(u, v), s)), mul(u, dot(u, v) * (1 - c)));
  return { point: (p) => add(o, dir(sub(p, o))), dir };
}

/**
 * Move or turn the picked points, lines, splines (or their sides), arcs and circles; a curve brings its points. Relations the
 * change would break (to geometry that stays, or a held place or direction) are taken out. Refused: a point held by the model,
 * and pattern or mirror copies. → { points, removed }.
 */
export function transform3d(sk, ids, spec) {
  const pts = new Set(), curves = new Set();
  for (const id of ids) {
    const k = kindOf(sk, id);
    if (k === 'point') pts.add(id);
    else if (k === 'line') { const l = byId(sk, id); pts.add(l.a); pts.add(l.b); }
    else if (k === 'side') { const { spline, side } = sideOf(sk, id); pts.add(spline.pts[side]); pts.add(spline.pts[(side + 1) % spline.pts.length]); }
    else if (k === 'spline') byId(sk, id).pts.forEach((p) => pts.add(p));
    else if (k === 'arc' || k === 'circle') { curves.add(id); curvePointIds(curveById(sk, id)).forEach((p) => pts.add(p)); }
  }
  if (!pts.size) fail('select');
  if ([...pts].some((p) => byId(sk, p).bind)) fail('bound');
  const copies = copyIds(sk);
  if ([...pts, ...curves, ...ids].some((id) => copies.has(id))) fail('is_copy');
  for (const a of arcs(sk)) if (curvePointIds(a).every((p) => pts.has(p))) curves.add(a.id);   // all three points: the arc turns with them
  const by = rigid(sk, spec);
  // what each relation refers to: the points it rests on, and whether all of that moves as one
  const state = (ref) => {
    const curve = curveById(sk, ref);
    if (curve) { const own = curvePointIds(curve); return { touched: curves.has(ref) || own.some((p) => pts.has(p)), whole: curves.has(ref) || (!by.dir && own.every((p) => pts.has(p))) }; }
    const l = lineOf(sk, ref), spline = splines(sk).find((c) => c.id === ref);
    const own = l ? [l.a, l.b] : spline ? spline.pts : [ref];
    return { touched: own.some((p) => pts.has(p)), whole: own.every((p) => pts.has(p)) };
  };
  const crossing = [], inside = [];
  for (const c of sk.constraints) {
    if (TYPES[c.type].tie) continue;   // copies follow their originals
    const s = c.refs.map(state);
    if (!s.some((x) => x.touched)) continue;
    (s.every((x) => x.whole) || (c.refs.length === 1 && HELD_PLACE.has(c.type)) ? inside : crossing).push(c);
  }
  for (const p of sk.points) if (pts.has(p.id)) [p.x, p.y, p.z] = by.point(xyz(p));
  if (by.dir) for (const e of curvesOf(sk)) if (curves.has(e.id)) e.n = unit(by.dir(e.n));
  const tol = 1e-9 * Math.max(1, extent(sk));
  const gone = new Set([...crossing, ...inside.filter((c) => HELD_PLACE.has(c.type) && !stillHolds(sk, c, tol))].map((c) => c.id));
  sk.constraints = sk.constraints.filter((c) => !gone.has(c.id));
  seat(sk);
  return { points: pts.size, removed: gone.size };
}
