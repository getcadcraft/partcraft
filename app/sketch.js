/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch.js — the constrained 2D sketch (DOM-free). A sketch is plain JSON data so it saves as-is:
 *
 *   { seq, entities: [...], constraints: [...] }
 *   point  { id, type:'point', x, y, construction? }
 *   line   { id, type:'line', p1, p2, construction?, endless? }   p1/p2 = point ids; endless (0.13 ORS4.22, construction only): drawn edge to edge
 *   circle { id, type:'circle', c, r, construction? }          c = point id, r = radius (a solver variable)
 *   arc    { id, type:'arc', c, s, e, construction? }          counter-clockwise from s to e about c
 *   spline { id, type:'spline', kind:'fit'|'control', pts:[ids], closed?, a0?, a1?, knots?, construction? }
 *          fit: through its points (sketch-spline.js interpFit; a0/a1 = end tangent angles, solver variables,
 *          set by a tangent relation at that end, else natural ends); control: pts are the control polygon
 *          (clamped uniform cubic, or `knots` — a clamped knot vector left by trim / offset; closed = periodic)
 *          control may carry deg (1..7, default 3) and w, one weight above zero per point (NURBS; ORS4.20)
 *   ellipse { id, type:'ellipse', c, m, r, s?, e?, construction? }   c centre, m the major axis's end (point ids), r = minor
 *          radius (a solver variable); with s and e an elliptical arc, counter-clockwise from s to e (ORS4.20)
 *   conic  { id, type:'conic', p0, a, p1, rho, construction? }       from p0 to p1, a = where the end tangents meet (ORS4.20)
 *   constraint { id, type, refs:[ids], value?, sign?, kind?, off?:[dx,dy] (dimension label, from the middle of what it measures),
 *          side? (0.15 MW.719, a dimension to a circle or arc: per ref 'near' | 'far' | 'center' = which part of that circle is
 *          measured to; absent = centres), over? (-1: made where the two edges had passed each other, so it is held that way round),
 *          driven? (a reference dimension: no equation; `value` is what it measures now, refreshed by every solve; ORS4.20),
 *          u? (a point on a spline or conic: where along the curve, a solver variable; ORS4.20),
 *          end? (1 or 2: Perpendicular to a curve, which end of the line meets it; MW.233, file version 31),
 *          tol?, dec? (MW.1169, a dimension: { plus?, minus? } or { upper?, lower? } and 0-4 decimals of the figure; the solver
 *          never reads them and a file without them is unchanged) }
 *   A driven Offset dimension (MW.233, file version 31) still holds its pieces parallel / concentric at one common distance: that
 *   distance is then a solver variable instead of the dimension's value.
 *   texts? [text records] (sketch-text.js; 0.13 MW.7): the words, font, size, place; their letters' outlines are closed profiles
 *   patterns? [linked pattern records] (sketch-link.js; ORS4.20): their copies are entities with no variables of their own
 *
 * The sketch origin is the virtual point 'O' at (0, 0): always fixed, never stored.
 * Points can be shared (a fillet arc uses the trimmed lines' end points); drawing tools make
 * separate end points joined by coincident relations, as part modelers do.
 *
 * Every constraint becomes one or more scalar residual equations (`equations`), solved by
 * solver.js. Signed quantities (point-to-line distance, tangent side, angle sense, horizontal
 * distance) remember the side they were made on in `sign`, so solving never flips geometry over.
 */

import * as SP from './sketch-spline.js';
import * as CV from './sketch-curves.js';   // ORS4.20
import * as LK from './sketch-link.js';     // ORS4.20 (linked patterns)
import * as TX from './sketch-text.js';     // 0.13 MW.7 (text as outlines)
import * as BL from './sketch-block.js';    // 0.14 MW.334 (sketch blocks)
import { t as tr } from './i18n.js';
import { fmtNum, sketchTol, tolWords } from './dim-figures.js';   // MW.1169

export const ORIGIN = 'O';

/** Constraint catalogue: label, argument signatures (P point, L line, R circle or arc, E ellipse or elliptical arc, S spline
 *  or conic), whether it carries a value. */
export const CONSTRAINTS = {
  coincident: { get label() { return tr('model.sketch.rel.coincident'); }, sigs: ['PP', 'PL', 'PR', 'PE', 'PS'], glyph: '•' },
  collinear: { get label() { return tr('model.sketch.rel.collinear'); }, sigs: ['LL'], glyph: '≡' },   // ORS4.20
  horizontal: { get label() { return tr('model.sketch.rel.horizontal'); }, sigs: ['L', 'PP'], glyph: 'H' },
  vertical: { get label() { return tr('model.sketch.rel.vertical'); }, sigs: ['L', 'PP'], glyph: 'V' },
  parallel: { get label() { return tr('model.sketch.rel.parallel'); }, sigs: ['LL'], glyph: '∥' },
  perpendicular: { get label() { return tr('model.sketch.rel.perpendicular'); }, sigs: ['LL', 'LR', 'LE', 'LS'], glyph: '⊥' },   // MW.233: a line square to a curve
  tangent: { get label() { return tr('model.sketch.rel.tangent'); }, sigs: ['LR', 'RR', 'LE', 'RE', 'EE', 'LS', 'RS', 'ES', 'SS'], glyph: 'T' },
  curvature: { get label() { return tr('model.sketch.rel.curvature'); }, sigs: ['LE', 'RE', 'EE', 'LS', 'RS', 'ES', 'SS'], glyph: 'G2' },   // ORS4.20
  equal: { get label() { return tr('model.sketch.rel.equal'); }, sigs: ['LL', 'RR'], glyph: '=' },
  concentric: { get label() { return tr('model.sketch.rel.concentric'); }, sigs: ['RR', 'PR', 'RE', 'EE'], glyph: '◎' },
  midpoint: { get label() { return tr('model.sketch.rel.midpoint'); }, sigs: ['PL', 'PR', 'LL', 'LR', 'RR'], glyph: 'M' },   // MW.1017: R here is an arc only (matchSig)
  fix: { get label() { return tr('model.sketch.rel.fix'); }, sigs: ['P', 'L', 'R', 'E', 'S'], glyph: '⚓' },
  symmetric: { get label() { return tr('model.sketch.rel.symmetric'); }, sigs: ['PPL'], glyph: '↔' },
  offsetlink: { get label() { return tr('model.sketch.rel.offsetlink'); }, sigs: ['LL', 'RR'], glyph: 'O', auto: true },
  distance: { get label() { return tr('model.sketch.rel.distance'); }, sigs: ['PP', 'PL', 'L', 'LL', 'PR', 'LR', 'RR'], dim: true },
  hdistance: { get label() { return tr('model.sketch.rel.hdistance'); }, sigs: ['PP', 'L', 'PR', 'RR'], dim: true },
  vdistance: { get label() { return tr('model.sketch.rel.vdistance'); }, sigs: ['PP', 'L', 'PR', 'RR'], dim: true },
  radius: { get label() { return tr('model.sketch.rel.radius'); }, sigs: ['R'], dim: true },
  diameter: { get label() { return tr('model.sketch.rel.diameter'); }, sigs: ['R'], dim: true },
  arclength: { get label() { return tr('model.sketch.rel.arclength'); }, sigs: ['R'], dim: true },   // MW.718: length along one arc (matchSig refuses a circle)
  angle: { get label() { return tr('model.sketch.rel.angle'); }, sigs: ['LL'], dim: true },
  offset: { get label() { return tr('model.sketch.rel.offset'); }, sigs: ['LL', 'RR'], dim: true, auto: true },
  eminor: { get label() { return tr('model.sketch.rel.eminor'); }, sigs: ['EE'], glyph: '=', auto: true },   // ORS4.20: mirror and trim: the same minor radius
  major: { get label() { return tr('model.sketch.rel.major'); }, sigs: ['E'], dim: true },   // ORS4.20: an ellipse's semi-axes
  minor: { get label() { return tr('model.sketch.rel.minor'); }, sigs: ['E'], dim: true },
};
// `auto` ones are made by tools (Offset), never offered for a selection
export const RELATIONS = ['coincident', 'horizontal', 'vertical', 'parallel', 'perpendicular', 'collinear', 'tangent', 'curvature', 'equal', 'concentric', 'midpoint', 'symmetric', 'fix'];
export const DIMENSIONS = ['distance', 'hdistance', 'vdistance', 'radius', 'diameter', 'arclength', 'angle', 'major', 'minor'];
/** The entity keys that hold one point id each (ORS4.20; a spline's are in `pts`). */
export const POINT_KEYS = ['p1', 'p2', 'c', 'm', 's', 'e', 'p0', 'a', 'p1'].filter((k, i, all) => all.indexOf(k) === i);
const PREFIXES = { point: 'p', line: 'l', circle: 'c', arc: 'a', spline: 's', ellipse: 'e', conic: 'q', text: 't' };
export const newId = (sk, type) => PREFIXES[type] + (sk.seq++);

export function newSketch() { return { seq: 1, entities: [], constraints: [] }; }

export function clone(sk) { return JSON.parse(JSON.stringify(sk)); }

// ---------------------------------------------------------------- lookup

export function byId(sk, id) {
  if (id === ORIGIN) return { id: ORIGIN, type: 'point', x: 0, y: 0, origin: true };
  return sk.entities.find((e) => e.id === id) || (sk.blocks ? BL.derivedById(sk, id) : null);   // 0.15 MW.713: a part of a block copy
}
const kindOf = (e) => (!e ? null : e.type === 'point' ? 'P' : e.type === 'line' ? 'L' : e.type === 'spline' || e.type === 'conic' ? 'S' : e.type === 'ellipse' ? 'E' : 'R');

export function pointXY(sk, id) { const p = byId(sk, id); return p ? [p.x, p.y] : null; }

/** Radius of a circle (stored) or an arc (|s − c|). */
export function radiusOf(sk, e) {
  if (e.type === 'circle') return e.r;
  const c = pointXY(sk, e.c), s = pointXY(sk, e.s);
  return Math.hypot(s[0] - c[0], s[1] - c[1]);
}

/** Points an entity is made of (ids). */
export function pointsOf(e) {
  if (!e) return [];
  if (e.type === 'point') return [e.id];
  if (e.type === 'line') return [e.p1, e.p2];
  if (e.type === 'circle') return [e.c];
  if (e.type === 'spline') return e.pts.slice();
  if (e.type === 'ellipse') return e.s ? [e.c, e.m, e.s, e.e] : [e.c, e.m];
  if (e.type === 'conic') return [e.p0, e.a, e.p1];
  return [e.c, e.s, e.e];
}

// ---------------------------------------------------------------- ellipses and conics (ORS4.20)

/** { c, a, b, phi } of an ellipse at the point positions Pget (and the minor radius Rget, a solver variable). */
export function ellipseOf(sk, e, Pget = (id) => pointXY(sk, id), Rget = (x) => x.r) { return CV.ellipseForm(Pget(e.c), Pget(e.m), Rget(e)); }

/** { el, t0, sweep, full }: the part of an ellipse an entity draws (eccentric angles, counter-clockwise). */
export function ellipseRange(sk, e, Pget = (id) => pointXY(sk, id), Rget = (x) => x.r) {
  const el = ellipseOf(sk, e, Pget, Rget);
  if (!e.s) return { el, t0: 0, sweep: CV.TAU, full: true };
  const t0 = CV.ellipseAngle(el, Pget(e.s));
  return { el, t0, sweep: CV.sweepOf(t0, CV.ellipseAngle(el, Pget(e.e))), full: false };
}

/** The B-spline form (sketch-spline.js) of a spline, a conic or an ellipse. G: { R(e), A(e, 'a0' | 'a1') } solver getters. */
export function curveBS(sk, e, Pget = (id) => pointXY(sk, id), G = undefined) {
  if (e.type === 'spline') return splineCurve(sk, e, Pget, G?.A);
  if (e.type === 'conic') {
    const a = Pget(e.p0), b = Pget(e.p1);
    if (!(Math.hypot(b[0] - a[0], b[1] - a[1]) > 0)) throw new Error(tr('model.sketch.conic_ends'));
    return CV.conicCurve(a, Pget(e.a), b, e.rho);
  }
  const { el, t0, sweep } = ellipseRange(sk, e, Pget, G?.R);
  if (!(el.a > 0) || !(el.b > 0)) throw new Error(tr('model.sketch.ellipse_no_size'));
  return CV.ellipseCurve(el, t0, sweep);
}
/** A spline, conic or ellipse: a curve evaluated through its B-spline form. */
export const isBSCurve = (e) => !!e && (e.type === 'spline' || e.type === 'conic' || e.type === 'ellipse');

// ---------------------------------------------------------------- splines

/** Fewest points a spline keeps (fit 2, control 2; closed 3). */
export const splineMin = (e) => (e.closed ? 3 : 2);

/** The spline's curve (sketch-spline.js flat B-spline) at the current point positions. */
export function splineCurve(sk, e, Pget = (id) => pointXY(sk, id), Aget = (x, key) => x[key]) {
  if (e.type !== 'spline') return curveBS(sk, e, Pget);   // ORS4.20: a conic's or ellipse's B-spline form
  const Q = e.pts.map(Pget);
  if (e.kind === 'control') return SP.controlCurve(Q, { closed: !!e.closed, knots: e.knots || null, deg: e.deg || SP.DEG, w: e.w || null });
  const a0 = Aget(e, 'a0'), a1 = Aget(e, 'a1');
  return SP.interpFit(Q, { closed: !!e.closed, a0: Number.isFinite(a0) ? a0 : null, a1: Number.isFinite(a1) ? a1 : null });
}

/** Unit tangent of an open spline at its start ('s') or end ('e'), along the curve's direction. */
export function splineEndTangent(sk, e, end, Pget, Aget) {
  const ang = Aget ? Aget(e, end === 's' ? 'a0' : 'a1') : e[end === 's' ? 'a0' : 'a1'];
  if (e.kind === 'fit' && Number.isFinite(ang)) return [Math.cos(ang), Math.sin(ang)];
  if (e.kind === 'control') {
    const P = e.pts.map(Pget || ((id) => pointXY(sk, id)));
    const d = end === 's' ? [P[1][0] - P[0][0], P[1][1] - P[0][1]] : [P[P.length - 1][0] - P[P.length - 2][0], P[P.length - 1][1] - P[P.length - 2][1]];
    const l = Math.hypot(...d) || 1e-300; return [d[0] / l, d[1] / l];
  }
  const c = splineCurve(sk, e, Pget, Aget);
  const t = SP.derivsAt(c, SP.domain(c)[end === 's' ? 0 : 1], 1)[1], l = Math.hypot(...t) || 1e-300;
  return [t[0] / l, t[1] / l];
}

/** Points along a spline (`perSpan` per knot span; a closed one repeats its start at the end). */
export function tessSpline(sk, e, perSpan = 16) { return SP.tessellate(splineCurve(sk, e), perSpan); }

/**
 * Add a spline through (fit) or controlled by (control) the given points: [x, y] makes a new point, an id
 * reuses a point (so a spline can start on a line's end). → { id, pts }.
 */
export function addSpline(sk, pts, opts = {}) {
  const kind = opts.kind === 'control' ? 'control' : 'fit';
  const ids = pts.map((v) => (typeof v === 'string' ? v : addPoint(sk, v[0], v[1])));
  if (ids.length < (opts.closed ? 3 : 2)) throw new Error(opts.closed ? tr('model.sketch_spline.closed_three') : tr('model.sketch_spline.open_two'));
  const e = { id: nextId(sk, 's'), type: 'spline', kind, pts: ids };
  if (opts.closed) e.closed = true;
  if (opts.construction) e.construction = true;
  if (kind === 'fit' && !opts.closed) { if (Number.isFinite(opts.a0)) e.a0 = opts.a0; if (Number.isFinite(opts.a1)) e.a1 = opts.a1; }
  if (kind === 'control') setSplineShape(e, opts.deg, opts.w);   // ORS4.20
  if (kind === 'control' && !opts.closed && opts.knots) e.knots = opts.knots.slice();
  splineCurve(sk, e);   // throws on points on top of each other
  sk.entities.push(e);
  return { id: e.id, pts: ids };
}

/** A control spline's degree and weights (ORS4.20): the defaults (3, all 1) are not stored. A new degree drops stored knots. */
export function setSplineShape(e, deg, w) {
  if (e.type !== 'spline' || e.kind !== 'control') throw new Error(tr('model.sketch.spline_shape_control'));
  if (deg !== undefined && deg !== null) {
    if (!Number.isInteger(deg) || deg < 1 || deg > SP.MAX_DEG) throw new Error(tr('model.sketch.spline_degree', { max: SP.MAX_DEG }));
    const eff = Math.min(deg, e.pts.length - 1);
    if (e.knots && eff !== Math.min(e.deg || SP.DEG, e.pts.length - 1)) delete e.knots;
    if (deg === SP.DEG) delete e.deg; else e.deg = deg;
  }
  if (w !== undefined && w !== null) {
    if (!Array.isArray(w) || w.length !== e.pts.length || !w.every((v) => Number.isFinite(v) && v >= 1e-4 && v <= 1e4)) throw new Error(tr('model.sketch.spline_weights'));
    if (w.every((v) => v === 1)) delete e.w; else e.w = w.slice();
  }
}

/** An ellipse: centre, the end of its major axis, the minor radius; opts.s / opts.e make it an elliptical arc (points are put
 *  on the ellipse). [x, y] makes a new point, an id joins a new point to that one. → { id, c, m, s?, e?, constraints }. */
export function addEllipse(sk, c, m, r, opts = {}) {
  const cxy = typeof c === 'string' ? pointXY(sk, c) : c, mxy = typeof m === 'string' ? pointXY(sk, m) : m;
  if (!(Math.hypot(mxy[0] - cxy[0], mxy[1] - cxy[1]) > 0) || !(Math.abs(r) > 0)) throw new Error(tr('model.sketch.ellipse_no_size'));
  const made = [];
  const cid = endPoint(sk, c, made), mid = endPoint(sk, m, made);
  const out = { id: null, type: 'ellipse', c: cid, m: mid, r: Math.abs(r) };
  if (opts.s !== undefined && opts.e !== undefined) {
    const el = CV.ellipseForm(cxy, mxy, Math.abs(r));
    for (const [key, v] of [['s', opts.s], ['e', opts.e]]) {
      const q = typeof v === 'string' ? pointXY(sk, v) : v;
      out[key] = typeof v === 'string' ? endPoint(sk, v, made) : addPoint(sk, ...CV.ellipsePoint(el, CV.ellipseAngle(el, q)));
    }
  }
  out.id = newId(sk, 'ellipse');
  if (opts.construction) out.construction = true;
  sk.entities.push(out);
  return { id: out.id, c: cid, m: mid, s: out.s, e: out.e, constraints: made };
}

/** A conic from p0 to p1 whose end tangents meet at apex; rho between 0 and 1. → { id, p0, a, p1, constraints }. */
export function addConic(sk, p0, apex, p1, rho = 0.5, opts = {}) {
  if (!(rho >= CV.RHO_MIN && rho <= CV.RHO_MAX)) throw new Error(tr('model.sketch.conic_rho'));
  const xy = (v) => (typeof v === 'string' ? pointXY(sk, v) : v);
  const A = xy(p0), B = xy(apex), C = xy(p1);
  const span = Math.hypot(C[0] - A[0], C[1] - A[1]);
  if (!(span > 0)) throw new Error(tr('model.sketch.conic_ends'));
  if (!(Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) > 1e-9 * span * Math.max(span, Math.hypot(B[0] - A[0], B[1] - A[1])))) throw new Error(tr('model.sketch.conic_flat'));
  const made = [];
  const a0 = endPoint(sk, p0, made), ap = endPoint(sk, apex, made), a1 = endPoint(sk, p1, made);
  const e = { id: newId(sk, 'conic'), type: 'conic', p0: a0, a: ap, p1: a1, rho };
  if (opts.construction) e.construction = true;
  sk.entities.push(e);
  return { id: e.id, p0: a0, a: ap, p1: a1, constraints: made };
}

/** Points that no curve uses: the sketch points (hole centers). */
export function loosePoints(sk) {
  const used = new Set();
  for (const e of sk.entities) if (e.type !== 'point') for (const p of pointsOf(e)) used.add(p);
  return sk.entities.filter((e) => e.type === 'point' && !used.has(e.id));
}

export function arcAngles(sk, a) {
  const c = pointXY(sk, a.c), s = pointXY(sk, a.s), e = pointXY(sk, a.e);
  const a0 = Math.atan2(s[1] - c[1], s[0] - c[0]);
  const a1 = Math.atan2(e[1] - c[1], e[0] - c[0]);
  return { c, r: Math.hypot(s[0] - c[0], s[1] - c[1]), a0, sweep: arcSweep(a0, a1) };
}

/** The counter-clockwise angle from a0 to a1, in (0, 2π]. */
export function arcSweep(a0, a1) {
  let sweep = a1 - a0;
  while (sweep <= 1e-12) sweep += 2 * Math.PI;
  while (sweep > 2 * Math.PI) sweep -= 2 * Math.PI;
  return sweep;
}

// ---------------------------------------------------------------- building

const nextId = (sk, prefix) => prefix + (sk.seq++);

export function addPoint(sk, x, y, opts = {}) {
  const p = { id: nextId(sk, 'p'), type: 'point', x, y };
  if (opts.construction) p.construction = true;
  sk.entities.push(p);
  return p.id;
}

/** a, b: [x, y] (a new point) or an existing point id (a new point + coincident relation). */
function endPoint(sk, v, made) {
  if (typeof v === 'string') {
    const q = pointXY(sk, v);
    const id = addPoint(sk, q[0], q[1]);
    made.push(addConstraint(sk, 'coincident', [id, v]).id);
    return id;
  }
  return addPoint(sk, v[0], v[1]);
}

export function addLine(sk, a, b, opts = {}) {
  const made = [];
  const p1 = endPoint(sk, a, made), p2 = endPoint(sk, b, made);
  const l = { id: nextId(sk, 'l'), type: 'line', p1, p2 };
  if (opts.construction) l.construction = true;
  sk.entities.push(l);
  return { id: l.id, p1, p2, constraints: made };
}

export function addCircle(sk, c, r, opts = {}) {
  const made = [];
  const cid = endPoint(sk, c, made);
  const e = { id: nextId(sk, 'c'), type: 'circle', c: cid, r: Math.abs(r) };
  if (opts.construction) e.construction = true;
  sk.entities.push(e);
  return { id: e.id, c: cid, constraints: made };
}

/** Counter-clockwise arc about c from s; e is put on the radius through it. */
export function addArc(sk, c, s, e, opts = {}) {
  const made = [];
  const cxy = typeof c === 'string' ? pointXY(sk, c) : c;
  const sxy = typeof s === 'string' ? pointXY(sk, s) : s;
  const r = Math.hypot(sxy[0] - cxy[0], sxy[1] - cxy[1]);
  const exy0 = typeof e === 'string' ? pointXY(sk, e) : e;
  const ang = Math.atan2(exy0[1] - cxy[1], exy0[0] - cxy[0]);
  const exy = [cxy[0] + r * Math.cos(ang), cxy[1] + r * Math.sin(ang)];
  const cid = endPoint(sk, c, made), sid = endPoint(sk, s, made);
  const eid = typeof e === 'string' ? endPoint(sk, e, made) : addPoint(sk, exy[0], exy[1]);
  const a = { id: nextId(sk, 'a'), type: 'arc', c: cid, s: sid, e: eid };
  if (opts.construction) a.construction = true;
  sk.entities.push(a);
  return { id: a.id, c: cid, s: sid, e: eid, constraints: made };
}

/** The opposite corner of a square from corner a toward p: the side is the larger of |dx| and |dy|, into p's quadrant (MW.225). */
export function squareCorner(a, p) {
  const side = Math.max(Math.abs(p[0] - a[0]), Math.abs(p[1] - a[1]));
  return [a[0] + (p[0] < a[0] ? -side : side), a[1] + (p[1] < a[1] ? -side : side)];
}

/** Corner-to-corner rectangle: four lines joined at the corners, two horizontal and two vertical; opts.square also makes two
 *  neighbouring sides equal. */
export function addRect(sk, a, b, opts = {}) {
  const [x0, y0] = a, [x1, y1] = b;
  const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const lines = [];
  for (let i = 0; i < 4; i++) lines.push(addLine(sk, pts[i], pts[(i + 1) % 4], opts));
  const made = [];
  for (let i = 0; i < 4; i++) made.push(addConstraint(sk, 'coincident', [lines[i].p2, lines[(i + 1) % 4].p1]).id);
  made.push(addConstraint(sk, 'horizontal', [lines[0].id]).id, addConstraint(sk, 'horizontal', [lines[2].id]).id);
  made.push(addConstraint(sk, 'vertical', [lines[1].id]).id, addConstraint(sk, 'vertical', [lines[3].id]).id);
  if (opts.square) made.push(addConstraint(sk, 'equal', [lines[0].id, lines[1].id]).id);
  return { lines: lines.map((l) => l.id), constraints: made };
}

/** Which signature of `type` these refs match (refs reordered P < L < R), or null. */
export function matchSig(sk, type, refs) {
  const def = CONSTRAINTS[type];
  if (!def) return null;
  const ents = refs.map((r) => byId(sk, r));
  if (ents.some((e) => !e)) return null;
  const order = { P: 0, L: 1, R: 2, E: 3, S: 4 };
  const pairs = refs.map((r, i) => ({ r, k: kindOf(ents[i]) })).sort((p, q) => order[p.k] - order[q.k]);
  const sig = pairs.map((p) => p.k).join('');
  if (!def.sigs.includes(sig)) return null;
  if (new Set(refs).size !== refs.length) return null;
  if (type === 'arclength' && ents[0].type !== 'arc') return null;   // MW.718: a full circle has no ends
  if (type === 'midpoint' && ents.some((e) => e.type === 'circle')) return null;   // MW.1017: a full circle has no middle
  if (type === 'distance' || type === 'hdistance' || type === 'vdistance') {   // MW.719: a circle against its own centre measures nothing
    const [a, b] = pairs.map((p) => byId(sk, p.r));
    if (sig === 'PR' && b.c === a.id) return null;
    if (sig === 'RR' && a.c === b.c) return null;
  }
  return { sig, refs: pairs.map((p) => p.r) };
}

// ---------------------------------------------------------------- dimensions to a circle's edge (0.15 MW.719)

/** Does a dimension of this type and signature run to a circle or arc (so each round end has a near and a far edge)? */
export const isEdgeDim = (type, sig) => (type === 'distance' && (sig === 'PR' || sig === 'LR' || sig === 'RR'))
  || ((type === 'hdistance' || type === 'vdistance') && (sig === 'PR' || sig === 'RR'));
export const SIDES = ['center', 'near', 'far'];
/** Near takes the radius off the centre-to-centre length, far adds it. */
const SIDE_SIGN = { center: 0, near: -1, far: 1 };

/** `side` as stored: one word per ref, 'center' on a ref that is not round; undefined when every end is a centre. */
function cleanSide(sig, side) {
  const out = [...sig].map((k, i) => {
    const s = side?.[i] ?? 'center';
    if (!SIDES.includes(s)) throw new Error(tr('model.sketch.edge_side'));
    return k === 'R' ? s : 'center';
  });
  return out.some((s) => s !== 'center') ? out : undefined;
}

/**
 * The signed length an edge dimension holds: D + s0 r0 + s1 r1, where D is the length between the centres (or point and centre;
 * from a line, the centre's distance on the side `sign`; level or upright, the x or y difference in the direction `sign`).
 * Used by measure() and by the solver's equation, so both say the same. P and R read a point and a radius; E an entity.
 */
function edgeExpr(type, sig, refs, E, P, R, side, sign) {
  const e1 = E(refs[1]), c1 = P(e1.c);
  let D, a = null;
  if (sig === 'LR') {
    const l = E(refs[0]), d = signedDist(c1, [P(l.p1), P(l.p2)]);
    sign ??= d < 0 ? -1 : 1;
    D = sign * d;
  } else {
    a = sig === 'RR' ? P(E(refs[0]).c) : P(refs[0]);
    if (type === 'distance') D = Math.hypot(c1[0] - a[0], c1[1] - a[1]);
    else {
      const k = type === 'hdistance' ? 0 : 1, d = c1[k] - a[k];
      sign ??= d < 0 ? -1 : 1;
      D = sign * d;
    }
  }
  const s0 = sig === 'RR' ? SIDE_SIGN[side?.[0]] || 0 : 0, s1 = SIDE_SIGN[side?.[1]] || 0;
  return { v: D + (s0 ? s0 * R(E(refs[0])) : 0) + (s1 ? s1 * R(e1) : 0), sign: type === 'distance' && sig !== 'LR' ? undefined : sign };
}

/** The two places an edge dimension is measured between, [on refs[0], on refs[1]] (for drawing it). */
export function edgeEnds(sk, c) {
  const m = matchSig(sk, c.type, c.refs);
  if (!m || !isEdgeDim(c.type, m.sig)) return null;
  const { sig, refs } = m;
  const e1 = byId(sk, refs[1]), c1 = pointXY(sk, e1.c), r1 = radiusOf(sk, e1);
  const e0 = byId(sk, refs[0]);
  const s0 = sig === 'RR' ? SIDE_SIGN[c.side?.[0]] || 0 : 0, s1 = SIDE_SIGN[c.side?.[1]] || 0;
  const r0 = sig === 'RR' ? radiusOf(sk, e0) : 0;
  const unit = (v, other) => { const l = Math.hypot(...v); return l > 1e-12 ? [v[0] / l, v[1] / l] : other; };
  if (sig === 'LR') {
    const a = pointXY(sk, e0.p1), b = pointXY(sk, e0.p2), d = unit([b[0] - a[0], b[1] - a[1]], [1, 0]);
    const t = (c1[0] - a[0]) * d[0] + (c1[1] - a[1]) * d[1], foot = [a[0] + t * d[0], a[1] + t * d[1]];
    const side = c.sign || (signedDist(c1, [a, b]) < 0 ? -1 : 1);
    const u = unit([foot[0] - c1[0], foot[1] - c1[1]], [side * d[1], -side * d[0]]);   // from the centre to the line
    const on = [c1[0] - s1 * r1 * u[0], c1[1] - s1 * r1 * u[1]];
    const t2 = (on[0] - a[0]) * d[0] + (on[1] - a[1]) * d[1];
    return [[a[0] + t2 * d[0], a[1] + t2 * d[1]], on];
  }
  const c0 = sig === 'RR' ? pointXY(sk, e0.c) : pointXY(sk, refs[0]);
  let u;   // the way from the first end to the second
  if (c.type === 'distance') u = unit([c1[0] - c0[0], c1[1] - c0[1]], [1, 0]);
  else {
    const k = c.type === 'hdistance' ? 0 : 1, sign = c.sign || (c1[k] < c0[k] ? -1 : 1);
    u = k === 0 ? [sign, 0] : [0, sign];
  }
  return [[c0[0] - s0 * r0 * u[0], c0[1] - s0 * r0 * u[1]], [c1[0] + s1 * r1 * u[0], c1[1] + s1 * r1 * u[1]]];
}

/** Which edge of the circle at `refs[i]` a click at `at` means: the half toward the other end is near, the other half far. */
export function edgeSideAt(sk, type, refs, i, at) {
  const e = byId(sk, refs[i]), other = byId(sk, refs[1 - i]);
  if (!e || !other || (e.type !== 'circle' && e.type !== 'arc')) return 'center';
  const c = pointXY(sk, e.c);
  let o;
  if (other.type === 'line') {
    const a = pointXY(sk, other.p1), b = pointXY(sk, other.p2), dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-300;
    const t = ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / l2;
    o = [a[0] + t * dx, a[1] + t * dy];
  } else o = pointXY(sk, other.type === 'point' ? other.id : other.c);
  const to = [o[0] - c[0], o[1] - c[1]], v = [at[0] - c[0], at[1] - c[1]];
  if (type === 'hdistance') to[1] = 0; else if (type === 'vdistance') to[0] = 0;
  return to[0] * v[0] + to[1] * v[1] < 0 ? 'far' : 'near';
}

/** Measure a dimension to a circle's centre, near edge or far edge from now on: the geometry stays, the number follows. */
export function setSides(sk, c, side) {
  const m = matchSig(sk, c.type, c.refs);
  if (!m || !isEdgeDim(c.type, m.sig)) throw new Error(tr('model.sketch.not_apply', { relation: CONSTRAINTS[c.type]?.label || c.type }));
  const next = cleanSide(m.sig, side);
  if (next) c.side = next; else delete c.side;
  const now = measure(sk, c.type, m.refs, m.sig, c);
  c.value = now.value;
  if (now.over) c.over = now.over; else delete c.over;
}

/** MW.1017: do these picks hold a curve that has no middle for Midpoint (a full circle, an ellipse, a spline or a conic)? */
export const midpointRefused = (sk, refs) => refs.some((r) => { const t = byId(sk, r)?.type; return !!t && !['point', 'line', 'arc'].includes(t); });

/** MW.1017: the middle of a line (mean of its ends) or of an arc (the point half its counter-clockwise sweep from the start). */
export function middleOf(sk, e) {
  if (e.type === 'line') { const a = pointXY(sk, e.p1), b = pointXY(sk, e.p2); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
  return arcMiddle(pointXY(sk, e.c), pointXY(sk, e.s), pointXY(sk, e.e));
}
function arcMiddle(c, s, q) {
  const a0 = Math.atan2(s[1] - c[1], s[0] - c[0]), m = a0 + arcSweep(a0, Math.atan2(q[1] - c[1], q[0] - c[0])) / 2;
  const r = Math.hypot(s[0] - c[0], s[1] - c[1]);
  return [c[0] + r * Math.cos(m), c[1] + r * Math.sin(m)];
}

/** Relations and dimensions that apply to a selection of entity ids. */
export function applicable(sk, refs) {
  const out = [];
  for (const t of Object.keys(CONSTRAINTS)) {
    if (CONSTRAINTS[t].auto) continue;
    const m = matchSig(sk, t, refs);
    if (!m) continue;
    if (needsMeet(sk, t, m) && !endMeet(sk, byId(sk, m.refs[0]), byId(sk, m.refs[1])) && !(t === 'tangent' && midTie(sk, byId(sk, m.refs[0]), byId(sk, m.refs[1])))) continue;
    if (t === 'coincident' && m.sig !== 'PP' && pointsOf(byId(sk, m.refs[1])).includes(m.refs[0])) continue;
    if (t === 'symmetric' && m.refs[0] === ORIGIN && m.refs[1] === ORIGIN) continue;
    if (t === 'midpoint' && m.sig === 'PR' && pointsOf(byId(sk, m.refs[1])).includes(m.refs[0])) continue;   // MW.1017: not an arc's own centre or end
    if (t === 'distance' && m.sig === 'LL' && !nearlyParallel(sk, m.refs)) continue;
    if (t === 'angle' && nearlyParallel(sk, m.refs)) continue;
    if (t === 'coincident' && m.sig === 'PP' && refs.includes(ORIGIN) && false) continue;
    out.push(t);
  }
  return out;
}

/** Tangent and curvature relations that only hold where two curves end together (a line and a whole ellipse may touch anywhere). */
function needsMeet(sk, type, m) {
  if (type === 'curvature') return true;
  if (type !== 'tangent' || !/[ES]/.test(m.sig)) return false;
  if (m.sig === 'LE') return !!byId(sk, m.refs[1]).s && !!endMeet(sk, byId(sk, m.refs[0]), byId(sk, m.refs[1]));
  return true;
}
/** Does a tangent relation of this signature work at a shared end (rather than anywhere along the curves)? */
function atEnds(sk, type, m, a, b) { return /S/.test(m.sig) || type === 'curvature' || (/E/.test(m.sig) && !!endMeet(sk, a, b)) || (m.sig === 'RE' || m.sig === 'EE'); }

/**
 * MW.1764: an arc end held on an ellipse, spline or conic somewhere along it (not at the curve's own end):
 * { arc, curve, pid (the arc's end), rel (the point-on-curve relation) }, or null. Tangent between the two holds there.
 */
export function midTie(sk, a, b) {
  const [arc, curve] = a?.type === 'arc' ? [a, b] : [b, a];
  if (arc?.type !== 'arc' || !isBSCurve(curve) || endMeet(sk, arc, curve)) return null;
  for (const pid of [arc.s, arc.e]) {
    const set = joinedTo(sk, pid);
    const rel = sk.constraints.find((k) => k.type === 'coincident' && k.refs[1] === curve.id && set.has(k.refs[0]));
    if (rel) return { arc, curve, pid, rel };
    // a fit spline runs through its own points: an arc end on one of them (not an end) is on the curve already
    if (curve.type === 'spline' && curve.kind === 'fit' && curve.pts.slice(1, curve.closed ? curve.pts.length : -1).some((q) => set.has(q))) return { arc, curve, pid, rel: null };
  }
  return null;
}

function lineVec(sk, id) {
  const l = byId(sk, id);
  const a = pointXY(sk, l.p1), b = pointXY(sk, l.p2);
  return [b[0] - a[0], b[1] - a[1]];
}
function nearlyParallel(sk, [l1, l2]) {
  const u = lineVec(sk, l1), v = lineVec(sk, l2);
  const c = (u[0] * v[1] - u[1] * v[0]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1);
  return Math.abs(c) < 1e-6;
}

/**
 * Add a relation or dimension. Values default to the current measurement; signed quantities
 * take the current side. Returns the constraint, or throws Error with a plain message.
 */
export function addConstraint(sk, type, refs, value, extra = {}) {
  const m = matchSig(sk, type, refs);
  if (!m && type === 'arclength') throw new Error(tr('model.sketch.arclength_arc'));
  if (!m && type === 'midpoint' && midpointRefused(sk, refs)) throw new Error(tr('model.sketch.midpoint_needs'));
  if (!m) throw new Error(tr('model.sketch.not_apply', { relation: CONSTRAINTS[type]?.label || type }));
  const mid = type === 'tangent' && !!midTie(sk, byId(sk, m.refs[0]), byId(sk, m.refs[1]));   // MW.1764
  if (!mid && (type === 'tangent' || type === 'curvature') && atEnds(sk, type, m, byId(sk, m.refs[0]), byId(sk, m.refs[1]))) {
    const a = byId(sk, m.refs[0]), b = byId(sk, m.refs[1]);
    const meet = endMeet(sk, a, b);
    if (!meet) throw new Error(tr(type === 'tangent' && !m.sig.includes('E') ? 'model.sketch.tangent_spline_end' : 'model.sketch.ends_must_meet'));
    // curvature (G2) holds tangency too: a plain Tangent between the same two goes, or it would say the same thing twice
    if (type === 'curvature') sk.constraints = sk.constraints.filter((k) => !(k.type === 'tangent' && k.refs.length === 2 && m.refs.every((r) => k.refs.includes(r))));
    // a fit spline takes its end direction as a variable from now on (starting where it is)
    for (const [e, pid] of [[a, meet[0]], [b, meet[1]]]) {
      if (e.type !== 'spline' || e.kind !== 'fit') continue;
      const end = pid === e.pts[0] ? 's' : 'e', key = end === 's' ? 'a0' : 'a1';
      if (!Number.isFinite(e[key])) { const t = splineEndTangent(sk, e, end); e[key] = Math.atan2(t[1], t[0]); }
    }
  }
  const perpEnd = type === 'perpendicular' && (m.sig === 'LE' || m.sig === 'LS') ? putOnCurve(sk, byId(sk, m.refs[0]), byId(sk, m.refs[1])) : 0;   // MW.233
  if (type === 'symmetric' && m.refs[0] === m.refs[1]) throw new Error(tr('model.sketch.symmetric_two_points'));
  if (type === 'offsetlink' && !sk.constraints.some((k) => k.id === extra.of && k.type === 'offset')) throw new Error(tr('model.sketch.offsetlink_needs_dim'));
  const c = { id: nextId(sk, 'k'), type, refs: m.refs };
  if (type === 'offsetlink') c.of = extra.of;
  if (perpEnd) c.end = perpEnd;
  if (mid) c.mid = 1;
  const edge = isEdgeDim(type, m.sig);
  if (edge && extra.side) { const side = cleanSide(m.sig, m.refs.map((r) => extra.side[refs.indexOf(r)])); if (side) c.side = side; }   // MW.719: given in the caller's order
  const meas = measure(sk, type, m.refs, m.sig, { side: c.side });
  if (meas.sign !== undefined) c.sign = meas.sign;
  if (meas.kind !== undefined) c.kind = meas.kind;
  if (meas.over !== undefined) c.over = meas.over;
  if (type === 'coincident' && m.sig === 'PS') { const bs = curveBS(sk, byId(sk, m.refs[1])); c.u = SP.closestParam(bs, pointXY(sk, m.refs[0])); }   // ORS4.20: point on a curve
  if (type === 'fix') c.value = meas.value;
  else if (CONSTRAINTS[type].dim && extra.driven) { c.driven = true; c.value = meas.value; }
  else if (CONSTRAINTS[type].dim) {
    const v = value === undefined ? meas.value : Number(value);
    if (!Number.isFinite(v)) throw new Error(tr('model.sketch.not_number'));
    if (type === 'arclength' && v <= 0) throw new Error(tr('model.sketch.arclength_zero'));
    if (c.side && value !== undefined && !(v > 0)) throw new Error(tr('model.sketch.edge_zero'));
    if (type === 'angle' ? (v < 0 || v > 180) : v < 0) throw new Error(type === 'angle' ? tr('model.sketch.angle_range') : tr('model.sketch.dimension_negative'));
    if ((type === 'radius' || type === 'diameter' || type === 'major' || type === 'minor') && v <= 0) throw new Error(tr('model.sketch.radius_zero'));
    c.value = v;
  }
  sk.constraints.push(c);
  return c;
}

// ---------------------------------------------------------------- a line square to a curve (MW.233)

/** How near an end must be to a curve for Perpendicular to put it on the curve, as a share of the sketch's size. */
export const PERP_NEAR = 0.03;

/** The points joined to `pid` by point-to-point Coincident relations (itself included). */
function joinedTo(sk, pid) {
  const set = new Set([pid]), pairs = sk.constraints.filter((k) => k.type === 'coincident' && k.refs.length === 2);
  for (let grew = true; grew;) {
    grew = false;
    for (const [u, v] of pairs.map((k) => k.refs)) if (set.has(u) !== set.has(v) && byId(sk, u)?.type === 'point' && byId(sk, v)?.type === 'point') { set.add(u); set.add(v); grew = true; }
  }
  return set;
}

/** Which end of `line` the sketch already holds on `curve`: { pid, rel? (the point-on-curve relation), at? (the curve's own
 *  point it is joined to) } or null. `prefer` (1 | 2) is tried first. */
export function perpTie(sk, line, curve, prefer = 1) {
  for (const pid of prefer === 2 ? [line.p2, line.p1] : [line.p1, line.p2]) {
    const set = joinedTo(sk, pid);
    const rel = sk.constraints.find((k) => k.type === 'coincident' && k.refs[1] === curve.id && set.has(k.refs[0]));
    if (rel) return { pid, rel };
    const own = pointsOf(curve).filter((q) => (curve.type === 'spline' ? true : endsOf(curve).includes(q)));
    const at = own.find((q) => set.has(q));
    if (at) return { pid, at };
  }
  return null;
}

/** Perpendicular to an ellipse or spline needs an end of the line on the curve: use the tie there is, else add point-on-curve for
 *  the end that is on (or near) the curve. → 1 | 2. */
function putOnCurve(sk, line, curve) {
  const tie = perpTie(sk, line, curve);
  if (tie) return tie.pid === line.p2 ? 2 : 1;
  const bs = curveBS(sk, curve);
  const gap = (pid) => { const p = pointXY(sk, pid), q = SP.pointAt(bs, SP.closestParam(bs, p)); return Math.hypot(q[0] - p[0], q[1] - p[1]); };
  const g1 = gap(line.p1), g2 = gap(line.p2), end = g2 < g1 ? 2 : 1;
  if (!(Math.min(g1, g2) <= PERP_NEAR * Math.max(1, extent(sk)))) throw new Error(tr('model.sketch.perp_put_end'));
  addConstraint(sk, 'coincident', [end === 2 ? line.p2 : line.p1, curve.id]);
  return end;
}

/** Where a Perpendicular-to-a-curve relation meets the curve (for its symbol): the tied end, else (circle, arc) the crossing of
 *  the line and the curve nearest an end of the line. */
export function perpMeet(sk, c) {
  const line = byId(sk, c.refs[0]), curve = byId(sk, c.refs[1]);
  if (!line || !curve) return null;
  const tie = perpTie(sk, line, curve, c.end);
  if (tie) return pointXY(sk, tie.pid);
  if (curve.type !== 'circle' && curve.type !== 'arc') return pointXY(sk, c.end === 2 ? line.p2 : line.p1);
  const a = pointXY(sk, line.p1), b = pointXY(sk, line.p2), o = pointXY(sk, curve.c), r = radiusOf(sk, curve);
  const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1e-300, u = [d[0] / l, d[1] / l];
  const t = (o[0] - a[0]) * u[0] + (o[1] - a[1]) * u[1], f = [a[0] + t * u[0], a[1] + t * u[1]];
  const near = (p) => Math.min(Math.hypot(p[0] - a[0], p[1] - a[1]), Math.hypot(p[0] - b[0], p[1] - b[1]));
  return [[f[0] + r * u[0], f[1] + r * u[1]], [f[0] - r * u[0], f[1] - r * u[1]]].sort((p, q) => near(p) - near(q))[0];
}

/** Current geometric value (and side) for a constraint type on refs (already normalised). */
export function measure(sk, type, refs, sig = matchSig(sk, type, refs)?.sig, held = {}) {
  const P = (id) => pointXY(sk, id);
  const E = (id) => byId(sk, id);
  const L = (id) => { const l = E(id); return [P(l.p1), P(l.p2)]; };
  const sgn = (v) => (v < 0 ? -1 : 1);
  if (isEdgeDim(type, sig)) {   // MW.719: `held` = the dimension's own side and sign, when it has them
    const got = edgeExpr(type, sig, refs, E, P, (e) => radiusOf(sk, e), held.side, held.sign);
    return { value: Math.abs(got.v), ...(got.sign !== undefined ? { sign: got.sign } : {}), over: got.v < -1e-9 * Math.max(1, extent(sk)) ? -1 : undefined };
  }
  switch (type) {
    case 'fix': {
      const e = E(refs[0]);
      if (e.type === 'point') return { value: [e.x, e.y] };
      if (e.type === 'line') return { value: [...P(e.p1), ...P(e.p2)] };
      if (e.type === 'circle') return { value: [...P(e.c), e.r] };
      if (e.type === 'spline' || e.type === 'conic') return { value: pointsOf(e).flatMap((id) => P(id)) };
      if (e.type === 'ellipse') return { value: [...pointsOf(e).flatMap((id) => P(id)), e.r] };
      return { value: [...P(e.c), ...P(e.s), ...P(e.e)] };
    }
    case 'distance': {
      if (sig === 'PP') { const a = P(refs[0]), b = P(refs[1]); return { value: Math.hypot(b[0] - a[0], b[1] - a[1]) }; }
      if (sig === 'L') { const [a, b] = L(refs[0]); return { value: Math.hypot(b[0] - a[0], b[1] - a[1]) }; }
      const p = sig === 'PL' ? P(refs[0]) : L(refs[1])[0];
      const s = signedDist(p, L(sig === 'PL' ? refs[1] : refs[0]));
      return { value: Math.abs(s), sign: sgn(s) };
    }
    case 'hdistance': case 'vdistance': {
      const [a, b] = sig === 'L' ? L(refs[0]) : [P(refs[0]), P(refs[1])];
      const d = type === 'hdistance' ? b[0] - a[0] : b[1] - a[1];
      return { value: Math.abs(d), sign: sgn(d) };
    }
    case 'offset': case 'offsetlink': {
      const s = sig === 'LL' ? signedDist(L(refs[1])[0], L(refs[0])) : radiusOf(sk, E(refs[1])) - radiusOf(sk, E(refs[0]));
      return { value: Math.abs(s), sign: sgn(s) };
    }
    case 'radius': return { value: radiusOf(sk, E(refs[0])) };
    case 'major': { const e = E(refs[0]); return { value: ellipseOf(sk, e).a }; }
    case 'minor': return { value: E(refs[0]).r };
    case 'diameter': return { value: 2 * radiusOf(sk, E(refs[0])) };
    case 'arclength': { const a = arcAngles(sk, E(refs[0])); return { value: a.r * a.sweep }; }
    case 'angle': {
      const [a1, b1] = L(refs[0]), [a2, b2] = L(refs[1]);
      const u = [b1[0] - a1[0], b1[1] - a1[1]], v = [b2[0] - a2[0], b2[1] - a2[1]];
      const ang = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]);
      return { value: Math.abs(ang) * 180 / Math.PI, sign: sgn(ang) };
    }
    case 'tangent': {
      if (sig === 'LE') { const el = E(refs[1]); return { sign: sgn(signedDist(P(el.c), L(refs[0]))) }; }
      if (/[ES]/.test(sig)) return {};
      if (sig === 'LR') {
        const r = E(refs[1]);
        return { sign: sgn(signedDist(P(r.c), L(refs[0]))) };
      }
      const a = E(refs[0]), b = E(refs[1]);
      const ca = P(a.c), cb = P(b.c), ra = radiusOf(sk, a), rb = radiusOf(sk, b);
      const d = Math.hypot(cb[0] - ca[0], cb[1] - ca[1]);
      return Math.abs(d - (ra + rb)) <= Math.abs(d - Math.abs(ra - rb)) ? { kind: 'ext' } : { kind: 'int', sign: sgn(ra - rb) };
    }
    default: return {};
  }
}

function signedDist(p, [a, b]) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1e-300;
  return (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / l;
}

/** Every reference (driven) dimension takes the value it measures now (ORS4.20; what the drawing and the panel show). */
export function refreshDriven(sk) {
  for (const c of sk.constraints) {
    if (!c.driven) continue;
    const m = matchSig(sk, c.type, c.refs);
    if (!m) continue;
    const edge = isEdgeDim(c.type, m.sig);
    const v = measure(sk, c.type, m.refs, m.sig, edge ? c : {});
    if (edge) { if (v.over) c.over = v.over; else delete c.over; }   // MW.719
    // MW.233: a driven Offset that went through zero keeps its linked pieces on their own sides of the new sign
    if (c.type === 'offset' && v.sign !== undefined && v.value > 1e-9 && v.sign !== (c.sign || 1)) for (const k of sk.constraints) if (k.type === 'offsetlink' && k.of === c.id) k.sign = -(k.sign || 1);
    if (Number.isFinite(v.value)) c.value = v.value;
    if (v.sign !== undefined) c.sign = v.sign;
  }
}

/** The sketch panel's list (0.6 PU.6): relations of one kind that appear more than once become one group
 *  `{type, items}` in the place of the first of them; dimensions (they carry values) and single relations stay `{c}`. */
export function groupConstraints(list) {
  const count = new Map();
  for (const c of list) if (CONSTRAINTS[c.type] && !CONSTRAINTS[c.type].dim) count.set(c.type, (count.get(c.type) || 0) + 1);
  const out = [], groups = new Map();
  for (const c of list) {
    if ((count.get(c.type) || 0) < 2) { out.push({ c }); continue; }
    let g = groups.get(c.type);
    if (!g) { g = { type: c.type, items: [] }; groups.set(c.type, g); out.push(g); }
    g.items.push(c);
  }
  return out;
}

/** Human description of a constraint, e.g. "Distance 50" or "Parallel". */
export function describe(c, fmt = (v) => String(+v.toFixed(4))) {
  const def = CONSTRAINTS[c.type];
  if (!def) return c.type;
  if (!def.dim) return def.label;
  if (c.tol || c.dec !== undefined) {   // MW.1169: the figure with its decimals, the tolerance after the words
    const bare = { ...c, tol: undefined, dec: undefined };
    const text = describe(bare, c.dec === undefined ? fmt : (v) => fmtNum(v, c.dec)), words = c.tol ? tolWords(c.tol, tr) : '';
    return words ? text + ' ' + words : text;
  }
  if (c.driven) return tr('model.sketch.describe.driven', { text: describe({ ...c, driven: false }, fmt) });
  if (c.type === 'angle') return tr('model.sketch.describe.angle', { value: fmt(c.value) });
  if (c.type === 'diameter') return tr('model.sketch.describe.diameter', { value: fmt(c.value) });
  if (c.type === 'radius') return tr('model.sketch.describe.radius', { value: fmt(c.value) });
  if (c.type === 'offset') return tr('model.sketch.describe.offset', { value: fmt(c.value) });
  const ends = (c.side || []).filter((s) => s !== 'center');   // MW.719
  if (ends.length === 1) return tr(ends[0] === 'far' ? 'model.sketch.describe.far' : 'model.sketch.describe.near', { label: def.label, value: fmt(c.value) });
  if (ends.length === 2) return tr('model.sketch.describe.edges', { label: def.label, value: fmt(c.value), first: tr('model.sketch.edge.' + ends[0]), second: tr('model.sketch.edge.' + ends[1]) });
  return tr('model.sketch.describe.dim', { label: def.label, value: fmt(c.value) });
}

/** Remove entities (and points only they used, and every constraint that mentions any of them). */
export function removeEntities(sk, ids) {
  const gone = new Set(ids);
  gone.delete(ORIGIN);
  for (const e of sk.entities) if (e.type === 'spline' && e.blend && (gone.has(e.blend.a.id) || gone.has(e.blend.b.id))) delete e.blend;   // 0.14 MW.421: a blend whose curve goes stays as a plain spline
  for (const id of ids) {
    const e = byId(sk, id);
    if (e && e.type !== 'point') for (const p of pointsOf(e)) gone.add(p);
  }
  // keep points still used by curves that stay (shared fillet points)
  for (const e of sk.entities) {
    if (gone.has(e.id) || e.type === 'point') continue;
    for (const p of pointsOf(e)) if (gone.has(p) && !ids.includes(p)) gone.delete(p);
  }
  // removing a point removes curves built on it — a spline just loses that point while it keeps enough
  for (const e of sk.entities) {
    if (e.type === 'point' || gone.has(e.id) || !pointsOf(e).some((p) => gone.has(p))) continue;
    if (e.type === 'ellipse' && e.s && !gone.has(e.c) && !gone.has(e.m)) { delete e.s; delete e.e; continue; }   // losing an end leaves the whole ellipse
    if (e.type === 'spline' && e.pts.filter((p) => !gone.has(p)).length >= splineMin(e)) {
      const keep = e.pts.filter((p) => !gone.has(p));
      if (e.blend) delete e.blend;
      if (e.w) { e.w = e.w.filter((_, i) => !gone.has(e.pts[i])); if (e.w.every((v) => v === 1)) delete e.w; }
      if (keep[0] !== e.pts[0]) delete e.a0;
      if (keep[keep.length - 1] !== e.pts[e.pts.length - 1]) delete e.a1;
      e.pts = keep; delete e.knots;
      continue;
    }
    gone.add(e.id);
  }
  sk.entities = sk.entities.filter((e) => !gone.has(e.id));
  const before = sk.constraints.length;
  sk.constraints = sk.constraints.filter((c) => !c.refs.some((r) => gone.has(r)));
  dropOrphanLinks(sk);
  LK.prunePatterns(sk);   // ORS4.20
  TX.removeTexts(sk, ids);   // MW.7
  return { entities: gone.size, constraints: before - sk.constraints.length };
}

export function removeConstraints(sk, ids) {
  const set = new Set(ids);
  sk.constraints = sk.constraints.filter((c) => !set.has(c.id));
  dropOrphanLinks(sk);
}

/** Offset links go with their offset dimension. */
function dropOrphanLinks(sk) {
  const masters = new Set(sk.constraints.filter((c) => c.type === 'offset').map((c) => c.id));
  sk.constraints = sk.constraints.filter((c) => c.type !== 'offsetlink' || masters.has(c.of));
  // MW.1764: a tangent along a curve goes with the point-on-curve relation that says where
  sk.constraints = sk.constraints.filter((c) => !c.mid || !!midTie(sk, byId(sk, c.refs[0]), byId(sk, c.refs[1])) || !!endMeet(sk, byId(sk, c.refs[0]), byId(sk, c.refs[1])));
}

/**
 * Sketch fillet at the corner where two lines meet (pointId = one of the corner's end points):
 * trims both lines, adds a tangent arc of radius r sharing their new end points, and a driving
 * radius. Constraints on the corner points themselves (they no longer exist) are removed.
 */
export function filletCorner(sk, pointId, r) {
  if (!(r > 0)) throw new Error(tr('model.sketch.fillet_radius_zero'));
  const at = pointXY(sk, pointId);
  if (!at) throw new Error(tr('model.sketch.fillet_pick_corner'));
  const tol = 1e-6 * Math.max(1, extent(sk));
  const ends = [];
  for (const e of sk.entities) {
    if (e.type !== 'line' || e.construction) continue;
    for (const [mine, other] of [[e.p1, e.p2], [e.p2, e.p1]]) {
      const q = pointXY(sk, mine);
      if (Math.hypot(q[0] - at[0], q[1] - at[1]) <= tol) ends.push({ line: e, mine, other });
    }
  }
  if (ends.length !== 2 || ends[0].line === ends[1].line) throw new Error(tr('model.sketch.fillet_two_lines'));
  const P = at;
  const [A, B] = ends;
  const fa = pointXY(sk, A.other), fb = pointXY(sk, B.other);
  const la = Math.hypot(fa[0] - P[0], fa[1] - P[1]), lb = Math.hypot(fb[0] - P[0], fb[1] - P[1]);
  const u1 = [(fa[0] - P[0]) / la, (fa[1] - P[1]) / la], u2 = [(fb[0] - P[0]) / lb, (fb[1] - P[1]) / lb];
  const cosT = Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]));
  const th = Math.acos(cosT);
  if (th < 1e-6 || Math.PI - th < 1e-6) throw new Error(tr('model.sketch.fillet_in_line'));
  const d = r / Math.tan(th / 2);
  if (d >= la - tol || d >= lb - tol) throw new Error(tr('model.sketch.fillet_too_big'));
  const t1 = [P[0] + u1[0] * d, P[1] + u1[1] * d], t2 = [P[0] + u2[0] * d, P[1] + u2[1] * d];
  const bis = [u1[0] + u2[0], u1[1] + u2[1]], bl = Math.hypot(...bis);
  const h = r / Math.sin(th / 2);
  const c = [P[0] + bis[0] / bl * h, P[1] + bis[1] / bl * h];
  let ida = A.mine, idb = B.mine;
  if (ida === idb) { idb = addPoint(sk, P[0], P[1]); const l = B.line; if (l.p1 === ida) l.p1 = idb; else l.p2 = idb; }
  // constraints on the corner points go with the corner
  const removed = sk.constraints.filter((k) => k.refs.includes(ida) || k.refs.includes(idb));
  sk.constraints = sk.constraints.filter((k) => !removed.includes(k));
  setPt(sk, ida, t1); setPt(sk, idb, t2);
  const cid = addPoint(sk, c[0], c[1]);
  const ccw = (t1[0] - c[0]) * (t2[1] - c[1]) - (t1[1] - c[1]) * (t2[0] - c[0]) > 0;
  const arc = { id: nextId(sk, 'a'), type: 'arc', c: cid, s: ccw ? ida : idb, e: ccw ? idb : ida };
  sk.entities.push(arc);
  addConstraint(sk, 'tangent', [A.line.id, arc.id]);
  addConstraint(sk, 'tangent', [B.line.id, arc.id]);
  addConstraint(sk, 'radius', [arc.id], r);
  return { arc: arc.id, removed: removed.length };
}

function setPt(sk, id, [x, y]) { const p = byId(sk, id); p.x = x; p.y = y; }

export function extent(sk) {
  let m = 0;
  for (const e of sk.entities) {
    if (e.type === 'point') m = Math.max(m, Math.abs(e.x), Math.abs(e.y));
    if (e.type === 'circle') { const c = pointXY(sk, e.c); m = Math.max(m, Math.abs(c[0]) + e.r, Math.abs(c[1]) + e.r); }
    if (e.type === 'ellipse') { const el = ellipseOf(sk, e), R = Math.max(el.a, el.b); m = Math.max(m, Math.abs(el.c[0]) + R, Math.abs(el.c[1]) + R); }
  }
  for (const r of sk.texts || []) { const b = TX.textBox(r); if (b) m = Math.max(m, Math.abs(b.x0), Math.abs(b.x1), Math.abs(b.y0), Math.abs(b.y1)); }   // MW.7
  return m;
}

/** Bounding box of the sketch geometry {x0,y0,x1,y1} or null. */
export function bounds(sk) {
  sk = BL.withDerived(sk);   // 0.15 MW.713
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const inc = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const e of sk.entities) {
    if (e.type === 'point') inc(e.x, e.y);
    else if (e.type === 'circle') { const c = pointXY(sk, e.c); inc(c[0] - e.r, c[1] - e.r); inc(c[0] + e.r, c[1] + e.r); }
    else if (e.type === 'arc') for (const p of tessArc(sk, e, 32)) inc(p[0], p[1]);
    else if (isBSCurve(e)) { try { for (const p of tessCurve(sk, e, 32)) inc(p[0], p[1]); } catch { /* points on top of each other */ } }
  }
  for (const r of sk.texts || []) { const b = TX.textBox(r); if (b) { inc(b.x0, b.y0); inc(b.x1, b.y1); } }   // MW.7
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}

// ---------------------------------------------------------------- equations (for solver.js)

/**
 * Residual equations for the whole sketch over a variable vector. `vars` maps
 * point id → [ix, iy], circle id → ir and '<spline id>:a0' / ':a1' → the fit spline's end angle into x;
 * anything missing from `vars` reads its stored value. Returns [{ cid, f: () => number, deps: [param indices] }].
 */
export function equations(sk, x, vars) {
  const ents = new Map(sk.entities.map((e) => [e.id, e]));
  // 0.15 MW.713: the parts of block copies. A copy's point is its base point plus a fixed offset (angle and scale are typed, not solved).
  const ofCopy = new Map();   // derived point id → [base point id, dx, dy]
  if (BL.hasBlocks(sk)) for (const inst of sk.blocks) {
    const at = ents.get(inst.at);
    for (const e of BL.instanceEntities(sk, inst)) { ents.set(e.id, e); if (e.type === 'point') ofCopy.set(e.id, [inst.at, e.x - at.x, e.y - at.y]); }
  }
  const linked = LK.copies(sk);   // ORS4.20: a pattern copy reads its original through the pattern's transform
  const moved = (l) => LK.transformOf(sk, l.pat, l.i, P, G);
  const P = (id) => {
    if (id === ORIGIN) return [0, 0];
    const v = vars.get(id);
    if (v) return [x[v[0]], x[v[1]]];
    const l = linked.get(id);
    if (l) return moved(l).f(P(l.src));
    const o = ofCopy.get(id);
    if (o) { const b = P(o[0]); return [b[0] + o[1], b[1] + o[2]]; }
    const e = ents.get(id); return [e.x, e.y];
  };
  const patternDeps = (pat) => {
    if (pat.kind === 'circular') return typeof pat.center === 'string' ? depsP(pat.center) : [];
    if (pat.kind !== 'curve') return [];
    return [...depsE(pat.path), ...pat.items.flatMap((id) => (ents.get(id)?.type === 'point' ? depsP(id) : []))];
  };
  const depsP = (id) => {
    const v = vars.get(id);
    if (v) return v;
    const o = ofCopy.get(id);
    if (o) return depsP(o[0]);
    const l = linked.get(id);
    return l && ents.get(id)?.type === 'point' ? [...depsP(l.src), ...patternDeps(l.pat)] : [];
  };
  const radVar = (e) => { const l = linked.get(e.id); return vars.get(l ? l.src : e.id); };
  const R = (e) => {
    if (e.type === 'circle' || e.type === 'ellipse') { const v = radVar(e); return v !== undefined ? x[v] : (ents.get(linked.get(e.id)?.src) || e).r; }
    const c = P(e.c), s = P(e.s); return Math.hypot(s[0] - c[0], s[1] - c[1]);
  };
  const depsE = (id) => {
    const e = ents.get(id);
    if (!e || id === ORIGIN) return depsP(id);
    if (e.type === 'point') return depsP(id);
    const d = pointsOf(e).flatMap(depsP);
    const l = linked.get(e.id), srcId = l ? l.src : e.id;
    if ((e.type === 'circle' || e.type === 'ellipse') && vars.has(srcId)) d.push(vars.get(srcId));
    if (e.type === 'spline') for (const k of [':a0', ':a1']) if (vars.has(srcId + k)) d.push(vars.get(srcId + k));
    if (l) d.push(...patternDeps(l.pat));
    return d;
  };
  const Aget = (e, key) => {
    const l = linked.get(e.id);
    if (l) { const src = ents.get(l.src), a = Aget(src, key); return Number.isFinite(a) ? a + moved(l).rot : a; }
    const v = vars.get(e.id + ':' + key); return v !== undefined ? x[v] : e[key];
  };
  const G = { R, A: Aget };
  const Tan = (e, end) => splineEndTangent(sk, e, end, P, Aget);
  /** The curve's unit tangent at its end `pid` (along the curve's own direction) and its curvature vector there (ORS4.20). */
  const endAt = (e, pid) => {
    if (e.type === 'line') { const [a, b] = L(e.id), d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1e-300; return { t: [d[0] / l, d[1] / l], k: [0, 0] }; }
    if (e.type === 'arc') { const c = P(e.c), p = P(pid), v = [p[0] - c[0], p[1] - c[1]], r = Math.hypot(...v) || 1e-300; return { t: [-v[1] / r, v[0] / r], k: [-v[0] / (r * r), -v[1] / (r * r)] }; }
    const bs = curveBS(sk, e, P, G), start = pid === (e.type === 'spline' ? e.pts[0] : e.type === 'conic' ? e.p0 : e.s);
    const [, d1, d2] = SP.derivsAt(bs, SP.domain(bs)[start ? 0 : 1], 2), l = Math.hypot(...d1) || 1e-300, t = [d1[0] / l, d1[1] / l];
    const kap = (d1[0] * d2[1] - d1[1] * d2[0]) / (l * l * l);
    return { t, k: [-t[1] * kap, t[0] * kap] };
  };
  const L = (id) => { const l = ents.get(id); return [P(l.p1), P(l.p2)]; };
  const out = [];
  const push = (cid, deps, ...fs) => { for (const f of fs) out.push({ cid, f, deps }); };

  // elliptical arcs: both ends on the ellipse (a copy's are, because the original's are) (ORS4.20)
  for (const e of sk.entities) {
    if (e.type !== 'ellipse' || !e.s || linked.has(e.id)) continue;
    push('arc:' + e.id + ':s', depsE(e.id), () => CV.ellipseResidual(ellipseOf(sk, e, P, R), P(e.s)));
    push('arc:' + e.id + ':e', depsE(e.id), () => CV.ellipseResidual(ellipseOf(sk, e, P, R), P(e.e)));
  }
  // arcs: end point on the same radius as the start point
  for (const e of sk.entities) {
    if (e.type !== 'arc' || linked.has(e.id)) continue;
    push('arc:' + e.id, depsE(e.id), () => { const c = P(e.c), s = P(e.s), q = P(e.e); return Math.hypot(q[0] - c[0], q[1] - c[1]) - Math.hypot(s[0] - c[0], s[1] - c[1]); });
  }
  const dir = (id) => { const [a, b] = L(id); return [b[0] - a[0], b[1] - a[1]]; };
  const sd = (p, id) => signedDist(p, L(id));
  // the direction of an ellipse, spline or conic where point `pid` lies on it (`iu`: the point-on-curve relation's own variable)
  const curveTangent = (curve, pid, iu, rel) => () => {
    if (curve.type === 'ellipse') {
      const el = ellipseOf(sk, curve, P, R), th = CV.ellipseAngle(el, P(pid)), co = Math.cos(el.phi), si = Math.sin(el.phi);
      const tx = -el.a * Math.sin(th), ty = el.b * Math.cos(th);
      return [tx * co - ty * si, tx * si + ty * co];
    }
    const bs = curveBS(sk, curve, P, G), [lo, hi] = SP.domain(bs);
    let u = iu !== undefined ? x[iu] : rel ? rel.u : SP.closestParam(bs, P(pid));
    if (bs.periodic || bs.closed) u = lo + ((((u - lo) % (hi - lo)) + (hi - lo)) % (hi - lo)); else u = Math.max(lo, Math.min(hi, u));
    return SP.derivsAt(bs, u, 1)[1];
  };

  for (const c of sk.constraints) {
    if (c.driven && c.type !== 'offset') continue;   // ORS4.20: a reference dimension holds nothing (MW.233: an Offset's pieces stay together)
    const m = matchSig(sk, c.type, c.refs);
    if (!m) continue;
    const r = c.refs, sig = m.sig;
    const deps = [...new Set(r.flatMap(depsE))];
    const E = (id) => ents.get(id);
    // MW.1764: an arc tangent to an ellipse, spline or conic where its end lies along the curve: the arc's radius there is square to the curve
    if (c.type === 'tangent' && c.mid) {
      const tie = midTie(sk, E(r[0]), E(r[1]));
      if (tie) {
        const { arc, curve, pid, rel } = tie, iu = vars.get(rel.id + ':u');
        const along = curveTangent(curve, pid, iu, rel);
        push(c.id, iu === undefined ? deps : [...deps, iu], () => { const v = along(), p = P(pid), o = P(arc.c); return (v[0] * (p[0] - o[0]) + v[1] * (p[1] - o[1])) / ((Math.hypot(...v) * R(arc)) || 1e-300); });
        continue;
      }
    }
    // tangent / curvature where two curves end together, when one of them is a spline, conic or elliptical arc (ORS4.20)
    if ((c.type === 'tangent' || c.type === 'curvature') && atEnds(sk, c.type, m, E(r[0]), E(r[1]))) {
      const a = E(r[0]), b = E(r[1]), meet = endMeet(sk, a, b);
      if (!meet) continue;
      const cross = (u, v) => u[0] * v[1] - u[1] * v[0];
      push(c.id, deps, () => cross(endAt(a, meet[0]).t, endAt(b, meet[1]).t));
      if (c.type === 'curvature') {
        const scale = Math.max(1, extent(sk));   // 1/mm made a length like the other residuals
        push(c.id, deps, () => { const A = endAt(a, meet[0]), B = endAt(b, meet[1]); return ((A.k[0] - B.k[0]) * -A.t[1] + (A.k[1] - B.k[1]) * A.t[0]) * scale; });
      }
      continue;
    }
    switch (c.type) {
      case 'coincident':
        if (sig === 'PS') {
          const iu = vars.get(c.id + ':u'), curve = E(r[1]);
          const at = () => {
            const bs = curveBS(sk, curve, P, G), [lo, hi] = SP.domain(bs);
            let u = iu === undefined ? c.u : x[iu];
            if (bs.periodic || bs.closed) { u = lo + ((((u - lo) % (hi - lo)) + (hi - lo)) % (hi - lo)); return SP.pointAt(bs, u); }
            if (u >= lo && u <= hi) return SP.pointAt(bs, u);
            const end = u < lo ? lo : hi, [q, d] = SP.derivsAt(bs, end, 1);   // straight on past an end, so the slope stays
            return [q[0] + d[0] * (u - end), q[1] + d[1] * (u - end)];
          };
          const d2 = iu === undefined ? deps : [...deps, iu];
          push(c.id, d2, () => at()[0] - P(r[0])[0], () => at()[1] - P(r[0])[1]);
        } else if (sig === 'PE') push(c.id, deps, () => CV.ellipseResidual(ellipseOf(sk, E(r[1]), P, R), P(r[0])));
        else if (sig === 'PP') push(c.id, deps, () => P(r[0])[0] - P(r[1])[0], () => P(r[0])[1] - P(r[1])[1]);
        else if (sig === 'PL') push(c.id, deps, () => sd(P(r[0]), r[1]));
        else push(c.id, deps, () => { const p = P(r[0]), ce = P(E(r[1]).c); return Math.hypot(p[0] - ce[0], p[1] - ce[1]) - R(E(r[1])); });
        break;
      case 'horizontal': case 'vertical': {
        const k = c.type === 'horizontal' ? 1 : 0;
        if (sig === 'L') push(c.id, deps, () => { const [a, b] = L(r[0]); return b[k] - a[k]; });
        else push(c.id, deps, () => P(r[1])[k] - P(r[0])[k]);
        break;
      }
      case 'parallel': push(c.id, deps, () => { const u = dir(r[0]), v = dir(r[1]); return (u[0] * v[1] - u[1] * v[0]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1e-300); }); break;
      case 'perpendicular': {
        if (sig === 'LL') { push(c.id, deps, () => { const u = dir(r[0]), v = dir(r[1]); return (u[0] * v[0] + u[1] * v[1]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1e-300); }); break; }
        // MW.233: square to a circle or arc = the line (extended) passes through the centre
        if (sig === 'LR') { push(c.id, deps, () => sd(P(E(r[1]).c), r[0])); break; }
        // to an ellipse, spline or conic: square to the curve's tangent where the tied end lies on it
        const line = E(r[0]), curve = E(r[1]), tie = perpTie(sk, line, curve, c.end);
        const pid = tie ? tie.pid : c.end === 2 ? line.p2 : line.p1;
        const iu = tie?.rel ? vars.get(tie.rel.id + ':u') : undefined;
        const tangent = curveTangent(curve, pid, iu, tie?.rel);
        push(c.id, iu === undefined ? deps : [...deps, iu], () => { const u = dir(r[0]), v = tangent(); return (u[0] * v[0] + u[1] * v[1]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1e-300); });
        break;
      }
      case 'collinear': {   // ORS4.20: both ends of the second line on the first
        const [u, v] = [E(r[1]).p1, E(r[1]).p2];
        push(c.id, deps, () => sd(P(u), r[0]), () => sd(P(v), r[0]));
        break;
      }
      case 'eminor': push(c.id, deps, () => R(E(r[0])) - R(E(r[1]))); break;
      case 'major': push(c.id, deps, () => { const e = E(r[0]), a = P(e.c), b = P(e.m); return Math.hypot(b[0] - a[0], b[1] - a[1]) - c.value; }); break;
      case 'minor': push(c.id, deps, () => R(E(r[0])) - c.value); break;
      case 'tangent': {
        if (sig === 'LE') {   // a line touching a whole ellipse: its distance from the centre is the ellipse's support there
          push(c.id, deps, () => {
            const el = ellipseOf(sk, E(r[1]), P, R), u = dir(r[0]), l = Math.hypot(...u) || 1e-300, n = [-u[1] / l, u[0] / l];
            const co = Math.cos(el.phi), si = Math.sin(el.phi);
            return (c.sign || 1) * sd(el.c, r[0]) - Math.hypot(el.a * (n[0] * co + n[1] * si), el.b * (n[1] * co - n[0] * si));
          });
          break;
        }
        // Where the two curves share an end point, the distance form has a zero gradient at the
        // solution (it is a maximum there), so use "radius at the joint is square to the line" /
        // "the joint and both centres are in line" instead.
        // MW.197: an arc end held on the other circle (a fillet against a whole circle) is the joint too
        const j = sharedEnd(sk, E(r[0]), E(r[1])) || (sig === 'RR' || sig === 'LR' ? endOnRound(sk, E(r[0]), E(r[1])) : null);   // MW.1764: an arc end lying along a line, too
        if (j && sig === 'LR') {
          push(c.id, deps, () => { const u = dir(r[0]), ce = P(E(r[1]).c), p = P(j); return (u[0] * (p[0] - ce[0]) + u[1] * (p[1] - ce[1])) / ((Math.hypot(...u) * R(E(r[1]))) || 1e-300); });
          break;
        }
        if (j) {
          push(c.id, deps, () => { const p = P(j), a = P(E(r[0]).c), b = P(E(r[1]).c); return ((p[0] - a[0]) * (p[1] - b[1]) - (p[1] - a[1]) * (p[0] - b[0])) / ((R(E(r[0])) * R(E(r[1]))) || 1e-300); });
          break;
        }
        if (sig === 'LR') push(c.id, deps, () => (c.sign || 1) * sd(P(E(r[1]).c), r[0]) - R(E(r[1])));
        else push(c.id, deps, () => {
          const a = E(r[0]), b = E(r[1]), ca = P(a.c), cb = P(b.c);
          const d = Math.hypot(cb[0] - ca[0], cb[1] - ca[1]);
          return c.kind === 'int' ? d - (c.sign || 1) * (R(a) - R(b)) : d - (R(a) + R(b));
        });
        break;
      }
      case 'equal':
        if (sig === 'LL') push(c.id, deps, () => Math.hypot(...dir(r[0])) - Math.hypot(...dir(r[1])));
        else push(c.id, deps, () => R(E(r[0])) - R(E(r[1])));
        break;
      case 'concentric': {
        const ca = sig === 'PR' ? r[0] : E(r[0]).c, cb = E(r[1]).c;
        push(c.id, deps, () => P(ca)[0] - P(cb)[0], () => P(ca)[1] - P(cb)[1]);
        break;
      }
      case 'midpoint': {   // MW.1017: first item's middle (or the point) on the second's
        const middle = (id) => {
          const e = E(id);
          if (e.type === 'arc') return arcMiddle(P(e.c), P(e.s), P(e.e));
          const [a, b] = L(id); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        };
        const first = sig[0] === 'P' ? () => P(r[0]) : () => middle(r[0]);
        push(c.id, deps, () => first()[0] - middle(r[1])[0], () => first()[1] - middle(r[1])[1]);
        break;
      }
      case 'fix': {
        const e = E(r[0]) || byId(sk, r[0]);
        const v = c.value || [];
        const pts = e.type === 'point' ? [e.id] : pointsOf(e);
        pts.forEach((pid, i) => push(c.id, deps, () => P(pid)[0] - v[2 * i], () => P(pid)[1] - v[2 * i + 1]));
        if (e.type === 'circle' || e.type === 'ellipse') push(c.id, deps, () => R(e) - v[2 * pts.length]);
        break;
      }
      case 'distance':
        if (isEdgeDim(c.type, sig)) { push(c.id, deps, () => (c.over || 1) * edgeExpr(c.type, sig, r, E, P, R, c.side, c.sign || 1).v - c.value); break; }   // MW.719
        if (sig === 'PP') push(c.id, deps, () => { const a = P(r[0]), b = P(r[1]); return Math.hypot(b[0] - a[0], b[1] - a[1]) - c.value; });
        else if (sig === 'L') push(c.id, deps, () => Math.hypot(...dir(r[0])) - c.value);
        else if (sig === 'PL') push(c.id, deps, () => (c.sign || 1) * sd(P(r[0]), r[1]) - c.value);
        else push(c.id, deps, () => (c.sign || 1) * sd(L(r[1])[0], r[0]) - c.value);
        break;
      case 'hdistance': case 'vdistance': {
        if (isEdgeDim(c.type, sig)) { push(c.id, deps, () => (c.over || 1) * edgeExpr(c.type, sig, r, E, P, R, c.side, c.sign || 1).v - c.value); break; }   // MW.719
        const k = c.type === 'hdistance' ? 0 : 1;
        push(c.id, deps, () => { const [a, b] = sig === 'L' ? L(r[0]) : [P(r[0]), P(r[1])]; return (c.sign || 1) * (b[k] - a[k]) - c.value; });
        break;
      }
      case 'symmetric':
        // the middle of the two points on the line, and the pair square to it
        push(c.id, deps, () => { const a = P(r[0]), b = P(r[1]); return sd([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], r[2]); },
          () => { const a = P(r[0]), b = P(r[1]), u = dir(r[2]); return ((b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1]) / (Math.hypot(...u) || 1e-300); });
        break;
      case 'offset': case 'offsetlink': {
        const master = c.type === 'offset' ? c : sk.constraints.find((k) => k.id === c.of && k.type === 'offset');
        if (!master) break;
        const id = vars.get(master.id + ':d');   // MW.233: a driven Offset's common distance is free
        const D = () => (id === undefined ? master.value : x[id]), dd = id === undefined ? deps : [...deps, id];
        if (sig === 'LL') {
          push(c.id, dd, () => { const u = dir(r[0]), v = dir(r[1]); return (u[0] * v[1] - u[1] * v[0]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1e-300); },
            () => (c.sign || 1) * sd(L(r[1])[0], r[0]) - D());
        } else {
          const a = E(r[0]), b = E(r[1]);
          push(c.id, dd, () => P(a.c)[0] - P(b.c)[0], () => P(a.c)[1] - P(b.c)[1], () => (c.sign || 1) * (R(b) - R(a)) - D());
        }
        break;
      }
      case 'radius': push(c.id, deps, () => R(E(r[0])) - c.value); break;
      case 'diameter': push(c.id, deps, () => 2 * R(E(r[0])) - c.value); break;
      // MW.718: radius × the counter-clockwise sweep from s to e (arcAngles' convention, (0, 2π]). Not wrapped: the arc grows
      // and shrinks without flipping; a trial step across the start makes a large error, which the solver's line search refuses.
      case 'arclength': push(c.id, deps, () => { const e = E(r[0]), ce = P(e.c), s = P(e.s), q = P(e.e); return Math.hypot(s[0] - ce[0], s[1] - ce[1]) * arcSweep(Math.atan2(s[1] - ce[1], s[0] - ce[0]), Math.atan2(q[1] - ce[1], q[0] - ce[0])) - c.value; }); break;
      case 'angle':
        push(c.id, deps, () => {
          const u = dir(r[0]), v = dir(r[1]);
          let d = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) - (c.sign || 1) * c.value * Math.PI / 180;
          while (d > Math.PI) d -= 2 * Math.PI;
          while (d <= -Math.PI) d += 2 * Math.PI;
          return d;
        });
        break;
    }
  }
  return out;
}

/** End points of a curve (an open spline's first and last point; circles and closed splines have none). */
export function endsOf(e) {
  if (!e) return [];
  if (e.type === 'line') return [e.p1, e.p2];
  if (e.type === 'arc') return [e.s, e.e];
  if (e.type === 'spline' && !e.closed) return [e.pts[0], e.pts[e.pts.length - 1]];
  if (e.type === 'conic') return [e.p0, e.p1];
  if (e.type === 'ellipse' && e.s) return [e.s, e.e];
  return [];
}

/** The end of a and the end of b where they meet (shared id, or joined by a point-to-point coincident): [pa, pb] or null. */
export function endMeet(sk, a, b) {
  const ea = endsOf(a), eb = endsOf(b);
  for (const p of ea) if (eb.includes(p)) return [p, p];
  for (const k of sk.constraints) {
    if (k.type !== 'coincident' || k.refs.length !== 2) continue;
    const [u, v] = k.refs;
    if (ea.includes(u) && eb.includes(v)) return [u, v];
    if (ea.includes(v) && eb.includes(u)) return [v, u];
  }
  // ORS4.20: also through a third point, as when both ends were snapped onto the origin
  const pairs = sk.constraints.filter((k) => k.type === 'coincident' && k.refs.length === 2);
  for (const p of ea) {
    const joined = new Set([p]);
    for (let grew = true; grew;) {
      grew = false;
      for (const k of pairs) {
        const [u, v] = k.refs;
        if (joined.has(u) !== joined.has(v) && (byId(sk, u)?.type === 'point') && (byId(sk, v)?.type === 'point')) { joined.add(u); joined.add(v); grew = true; }
      }
    }
    const other = eb.find((q) => joined.has(q));
    if (other !== undefined) return [p, other];
  }
  return null;
}

/** An end of arc a or b that a coincident relation holds on the other one (a circle or arc), or null. */
function endOnRound(sk, a, b) {
  for (const [arc, other] of [[a, b], [b, a]]) {
    if (arc.type !== 'arc') continue;
    // MW.1764: also through a point the end is joined to (a point already on the curve), or a line's midpoint
    for (const pid of [arc.s, arc.e]) {
      const set = joinedTo(sk, pid);
      if (sk.constraints.some((c) => (c.type === 'coincident' || (c.type === 'midpoint' && other.type === 'line')) && c.refs[1] === other.id && set.has(c.refs[0]))) return pid;
    }
  }
  return null;
}

/** The end point two curves meet at (shared id, or joined by a point-to-point coincident), or null. Only arcs have ends among round curves. */
export function sharedEnd(sk, a, b) {
  if (isBSCurve(a) || isBSCurve(b)) return null;
  const m = endMeet(sk, a, b);
  return m ? m[0] : null;
}

// ---------------------------------------------------------------- profiles

/** Points along an arc, start to end inclusive, `segFull` segments per full turn (at least 1). */
export function tessArc(sk, a, segFull = 64) {
  const { c, r, a0, sweep } = arcAngles(sk, a);
  const n = Math.max(1, Math.ceil(sweep / (2 * Math.PI) * segFull - 1e-9));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + sweep * i / n;
    pts.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]);
  }
  return pts;
}

/** Points along a spline, conic or ellipse for drawing and the mesh kernel: about `segFull` segments per full turn
 *  (an ellipse is stepped by its eccentric angle; a closed curve repeats its start at the end). */
export function tessCurve(sk, e, segFull = 64) {
  if (e.type === 'spline') return tessSpline(sk, e, Math.max(4, Math.ceil(segFull / 8)));
  if (e.type === 'conic') return SP.tessellate(curveBS(sk, e), Math.max(8, Math.ceil(segFull / 2)));
  const { el, t0, sweep } = ellipseRange(sk, e);
  const n = Math.max(1, Math.ceil(sweep / CV.TAU * segFull - 1e-9));
  return Array.from({ length: n + 1 }, (_, i) => CV.ellipsePoint(el, t0 + sweep * i / n));
}

export function tessCircle(c, r, segFull = 64) {
  const pts = [];
  for (let i = 0; i < segFull; i++) { const t = 2 * Math.PI * i / segFull; pts.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); }
  return pts;
}

/**
 * Closed loops from the sketch's (non-construction) lines, arcs and circles.
 * → { loops: [[[x,y]…]…], curves: [{id, loop}] } or { error } when an end is left open or branches.
 */
export function profile(sk, segFull = 64) {
  sk = BL.withDerived(sk);   // 0.14 MW.334: the instances' own lines, arcs and circles take part
  const tol = 1e-6 * Math.max(1, extent(sk));
  const loops = [];
  const curves = [];
  const segs = [];
  for (const e of sk.entities) {
    if (e.construction) continue;
    if (e.type === 'circle') {
      if (!(e.r > tol)) return { error: tr('model.sketch.circle_no_size') };
      loops.push(tessCircle(pointXY(sk, e.c), e.r, segFull));
      curves.push({ id: e.id, loop: loops.length - 1 });
    } else if (e.type === 'line') {
      const a = pointXY(sk, e.p1), b = pointXY(sk, e.p2);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) <= tol) return { error: tr('model.sketch.line_no_length') };
      segs.push({ id: e.id, pts: [a, b] });
    } else if (e.type === 'arc') {
      segs.push({ id: e.id, pts: tessArc(sk, e, segFull) });
    } else if (e.type === 'ellipse' || e.type === 'conic') {   // ORS4.20
      let pts;
      try { pts = tessCurve(sk, e, segFull); } catch (err) { return { error: err.message }; }
      if (e.type === 'ellipse' && !e.s) { pts.pop(); loops.push(pts); curves.push({ id: e.id, loop: loops.length - 1 }); }
      else segs.push({ id: e.id, pts });
    } else if (e.type === 'spline') {
      let pts;
      try { pts = tessSpline(sk, e, Math.max(4, Math.ceil(segFull / 8))); } catch (err) { return { error: err.message }; }
      if (e.closed) { pts.pop(); loops.push(pts); curves.push({ id: e.id, loop: loops.length - 1 }); }
      else segs.push({ id: e.id, pts });
    }
  }
  // MW.7: the letters of every text are closed loops of their own (holes in a, e, o … are loops inside loops)
  for (const tl of TX.allTextLoops(sk)) { loops.push(tl.loop); curves.push({ id: tl.id, loop: loops.length - 1 }); }
  if (onlySingleLine(sk, loops.length, segs.map((x) => [x.pts[0], x.pts[x.pts.length - 1]]), tol)) return { error: tr('model.sketch.text.no_area') };   // 0.16 MW.1777
  // join ends by position
  const nodes = [];
  const nodeOf = (p) => {
    for (let i = 0; i < nodes.length; i++) if (Math.hypot(nodes[i].p[0] - p[0], nodes[i].p[1] - p[1]) <= tol * 10) return i;
    nodes.push({ p, ends: [] });
    return nodes.length - 1;
  };
  for (const s of segs) {
    s.n0 = nodeOf(s.pts[0]); s.n1 = nodeOf(s.pts[s.pts.length - 1]);
    nodes[s.n0].ends.push(s); nodes[s.n1].ends.push(s);
  }
  for (const n of nodes) {
    if (n.ends.length === 1) return { error: tr('model.sketch.profile_open', { x: fx(n.p[0]), y: fx(n.p[1]) }), at: n.p };
    if (n.ends.length > 2) return { error: tr('model.sketch.profile_branches', { x: fx(n.p[0]), y: fx(n.p[1]) }), at: n.p };
  }
  const used = new Set();
  for (const s0 of segs) {
    if (used.has(s0)) continue;
    const loop = [];
    const start = s0.n0;
    let s = s0, from = start;
    const li = loops.length;
    for (let guard = 0; guard <= segs.length; guard++) {
      used.add(s);
      curves.push({ id: s.id, loop: li });
      const fwd = s.n0 === from;
      const pts = fwd ? s.pts : [...s.pts].reverse();
      for (let i = 0; i < pts.length - 1; i++) loop.push(pts[i]);
      const to = fwd ? s.n1 : s.n0;
      if (to === start) break;
      const nx = nodes[to].ends.find((q) => q !== s);
      if (!nx || used.has(nx)) break;
      from = to; s = nx;
    }
    if (loop.length < 3) return { error: tr('model.sketch.loop_three_sides') };
    loops.push(loop);
  }
  return { loops, curves };
}

const fx = (v) => String(+v.toFixed(3));

/** 0.16 MW.1777: a sketch whose only words are single-line text and that has nothing closed to build from: no closed shape and no two
 *  curves joined end to end (a broken outline of joined curves still says where it is open). `ends` = [[p, q] …] of the open curves. */
export function onlySingleLine(sk, closedCount, ends, tol) {
  if (closedCount || !(sk.texts || []).some(TX.isStrokeText)) return false;
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol * 10;
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) if (ends[i].some((p) => ends[j].some((q) => near(p, q)))) return false;
  return true;
}

/** Even-odd point-in-region test against a set of loops. */
export function insideLoops(loops, p) {
  let inside = false;
  for (const loop of loops) {
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
      const a = loop[i], b = loop[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
  }
  return inside;
}

export function loopArea(loop) {
  let s = 0;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) s += (loop[j][0] * loop[i][1] - loop[i][0] * loop[j][1]);
  return s / 2;
}

// ---------------------------------------------------------------- validation of file data

const ID = /^[A-Za-z][A-Za-z0-9_:-]{0,40}$/;
const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;

/** One untrusted spline entity → a clean copy, or throws. */
function readSpline(e, isPt, take) {
  const bad = (key) => new Error(tr(key));
  if (e.kind !== 'fit' && e.kind !== 'control') throw bad('model.sketch.spline_bad.kind');
  if (!Array.isArray(e.pts) || e.pts.length > 500) throw bad('model.sketch.spline_bad.points');
  const closed = e.closed === true;
  if (e.pts.length < (closed ? 3 : 2)) throw bad('model.sketch.spline_bad.too_few');
  if (!e.pts.every((p) => typeof p === 'string' && isPt(p) && p !== ORIGIN) || new Set(e.pts).size !== e.pts.length) throw bad('model.sketch.spline_bad.point_twice');
  const out = { id: take(e.id), type: 'spline', kind: e.kind, pts: e.pts.slice() };
  if (closed) out.closed = true;
  for (const key of ['a0', 'a1']) {
    if (e[key] === undefined) continue;
    if (e.kind !== 'fit' || closed || !num(e[key])) throw bad('model.sketch.spline_bad.end_angle');
    out[key] = e[key];
  }
  if (e.deg !== undefined || e.w !== undefined) {   // ORS4.20
    if (e.kind !== 'control') throw bad('model.sketch.spline_shape_control');
    if (e.deg !== undefined && (!Number.isInteger(e.deg) || e.deg < 1 || e.deg > SP.MAX_DEG)) throw new Error(tr('model.sketch.spline_degree', { max: SP.MAX_DEG }));
    if (e.deg !== undefined) out.deg = e.deg;
    if (e.w !== undefined) { if (!Array.isArray(e.w) || e.w.length !== e.pts.length || !e.w.every((v) => num(v) && v >= 1e-4 && v <= 1e4)) throw bad('model.sketch.spline_weights'); out.w = e.w.slice(); }
  }
  if (e.knots !== undefined) {
    if (e.kind !== 'control' || closed) throw bad('model.sketch.spline_bad.knots_kind');
    const why = SP.knotProblem(e.knots, e.pts.length, out.deg || SP.DEG);
    if (why) throw new Error(why);
    out.knots = e.knots.slice();
  }
  // 0.13 ORS4.24: a formula curve's x(t), y(t) (sketch-from.js), kept only when whole; the curve itself is its points
  const f = e.formula;
  if (e.kind === 'fit' && f && typeof f === 'object' && typeof f.x === 'string' && typeof f.y === 'string' && f.x.length <= 1000 && f.y.length <= 1000 && num(f.t0) && num(f.t1)
    && Number.isInteger(f.n) && f.n >= 2 && f.n <= 400 && Array.isArray(f.at) && f.at.length === 2 && f.at.every(num)) out.formula = { x: f.x, y: f.y, t0: f.t0, t1: f.t1, n: f.n, at: [f.at[0], f.at[1]] };
  return out;
}

/** Which model edge a projected curve follows (sketch-follow.js), from untrusted data: the two faces and the edge's middle. */
export function readEdgeKey(raw) {
  if (!raw || !Array.isArray(raw.faces) || raw.faces.length !== 2 || !raw.faces.every((f) => typeof f === 'string' && f.length < 200) || !Array.isArray(raw.at) || raw.at.length !== 3 || !raw.at.every(num)) return null;
  return { faces: raw.faces.slice(), at: raw.at.slice(), ...(raw.end === 'a' || raw.end === 'b' ? { end: raw.end } : {}) };
}

/** MW.360: the other things a curve of the sketch follows: reference geometry `src`, a cut or outline group `cut`, and `broken`. */
export function readReach(raw) {
  const out = {};
  const s = raw && raw.src;
  if (s && ['plane', 'axis', 'point'].includes(s.kind) && typeof s.feature === 'string' && ID.test(s.feature)) out.src = { kind: s.kind, feature: s.feature };
  if (s && typeof s.sketch === 'string' && ID.test(s.sketch) && typeof s.entity === 'string' && ID.test(s.entity)) out.src = { sketch: s.sketch, entity: s.entity };   // MW.1250
  const c = raw && raw.cut;
  if (c && (c.kind === 'cut' || c.kind === 'outline') && typeof c.g === 'string' && ID.test(c.g) && Number.isInteger(c.i) && c.i >= 0 && c.i < 5000) out.cut = { g: c.g, kind: c.kind, i: c.i };
  // 0.15 ORS4.24: a swept outline carries the axis it was turned about (an older PartCraft reads the curve as a plain fixed one)
  if (c && c.kind === 'sweep' && typeof c.g === 'string' && ID.test(c.g) && Number.isInteger(c.i) && c.i >= 0 && c.i < 5000 && Array.isArray(c.axis) && c.axis.length === 4 && c.axis.every((v) => Number.isFinite(v) && Math.abs(v) <= 1e7) && Math.hypot(c.axis[2], c.axis[3]) > 0) out.cut = { g: c.g, kind: 'sweep', i: c.i, axis: c.axis.slice() };
  if (raw && raw.broken === true) out.broken = true;
  return out;
}

/** Check untrusted sketch JSON; returns a clean copy or throws Error. */
export function readSketch(raw, { copies = false } = {}) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.entities) || !Array.isArray(raw.constraints)) throw new Error(tr('model.sketch.file.no_entities'));
  const sk = { seq: Number.isInteger(raw.seq) && raw.seq > 0 ? raw.seq : 1, entities: [], constraints: [] };
  const ids = new Set([ORIGIN]);
  const take = (id) => { if (typeof id !== 'string' || !ID.test(id) || ids.has(id)) throw new Error(tr('model.sketch.file.bad_id')); ids.add(id); return id; };
  for (const e of raw.entities.slice(0, 5000)) {
    const cons = e.construction === true ? { construction: true } : {};
    if (e.type === 'point') { if (!num(e.x) || !num(e.y)) throw new Error(tr('model.sketch.file.bad_point')); sk.entities.push({ id: take(e.id), type: 'point', x: e.x, y: e.y, ...cons, ...(typeof e.spot === 'string' && /^f\d+$/.test(e.spot) ? { spot: e.spot } : {}) }); }   // 0.14 MW.270: a point that follows a named spot
  }
  const isPt = (id) => id === ORIGIN || sk.entities.some((e) => e.id === id && e.type === 'point');
  for (const e of raw.entities.slice(0, 5000)) {
    const cons = e.construction === true ? { construction: true } : {};
    if (e.type === 'line') { if (!isPt(e.p1) || !isPt(e.p2) || e.p1 === ORIGIN || e.p2 === ORIGIN) throw new Error(tr('model.sketch.file.bad_line')); sk.entities.push({ id: take(e.id), type: 'line', p1: e.p1, p2: e.p2, ...cons, ...(e.endless === true && cons.construction ? { endless: true } : {}) }); }   // 0.13 ORS4.22: endless construction lines
    else if (e.type === 'circle') { if (!isPt(e.c) || e.c === ORIGIN || !num(e.r) || e.r <= 0) throw new Error(tr('model.sketch.file.bad_circle')); sk.entities.push({ id: take(e.id), type: 'circle', c: e.c, r: e.r, ...cons }); }
    else if (e.type === 'arc') { if (![e.c, e.s, e.e].every((p) => isPt(p) && p !== ORIGIN)) throw new Error(tr('model.sketch.file.bad_arc')); sk.entities.push({ id: take(e.id), type: 'arc', c: e.c, s: e.s, e: e.e, ...cons }); }
    else if (e.type === 'spline') sk.entities.push({ ...readSpline(e, isPt, take), ...cons });   // a blend record is read below, once every curve is there
    else if (e.type === 'ellipse') {   // ORS4.20
      const pts = [e.c, e.m, ...(e.s !== undefined || e.e !== undefined ? [e.s, e.e] : [])];
      if (!pts.every((p) => isPt(p) && p !== ORIGIN || (p === ORIGIN && p === e.c)) || new Set(pts).size !== pts.length || !num(e.r) || e.r <= 0) throw new Error(tr('model.sketch.file.bad_ellipse'));
      sk.entities.push({ id: take(e.id), type: 'ellipse', c: e.c, m: e.m, r: e.r, ...(pts.length === 4 ? { s: e.s, e: e.e } : {}), ...cons });
    } else if (e.type === 'conic') {
      if (![e.p0, e.a, e.p1].every((p) => isPt(p) && p !== ORIGIN) || new Set([e.p0, e.a, e.p1]).size !== 3 || !num(e.rho) || e.rho < CV.RHO_MIN || e.rho > CV.RHO_MAX) throw new Error(tr('model.sketch.file.bad_conic'));
      sk.entities.push({ id: take(e.id), type: 'conic', p0: e.p0, a: e.a, p1: e.p1, rho: e.rho, ...cons });
    }
    else if (e.type !== 'point') throw new Error(tr('model.sketch.file.unknown_geometry'));
  }
  for (const e of sk.entities) if (e.type === 'spline') { try { splineCurve(sk, e); } catch { throw new Error(tr('model.sketch.file.spline_coincident')); } }
  for (const raw1 of raw.entities.slice(0, 5000)) {   // 0.14 MW.421: a blend spline stays tied to its two curves (an older file has none; a record that no longer fits is dropped, the spline stays plain)
    const got = raw1 && raw1.type === 'spline' && raw1.blend && sk.entities.find((q) => q.id === raw1.id);
    if (got && got.kind === 'control') {
      const b = raw1.blend, side = (s) => { const c = s && byId(sk, s.id); return c && c.type !== 'point' && endsOf(c).length === 2 && (s.end === 's' || s.end === 'e') ? { id: s.id, end: s.end } : null; };
      const a1 = side(b.a), b1 = side(b.b), ok = ['G1', 'G2', 'G3', 'G4'];
      if (a1 && b1 && a1.id !== b1.id && ok.includes(b.ca) && ok.includes(b.cb)) {
        got.blend = { a: a1, b: b1, ca: b.ca, cb: b.cb, bulge: Array.isArray(b.bulge) && b.bulge.length === 2 && b.bulge.every(num) ? b.bulge.slice() : [1, 1] };
      }
    }
  }
  // 0.15 MW.713: the block copies come before the relations, which may name their parts (part.js reads them again against the part's list)
  // Only the part's own loader asks for them: a pasted sketch may land in a part without those blocks, so it drops copies and their relations.
  if (copies && Array.isArray(raw.blocks) && raw.blocks.length && Array.isArray(raw.blockDefs)) BL.readInstances(sk, raw.blocks, BL.readBlocks(raw.blockDefs));
  for (const c of raw.constraints.slice(0, 10000)) {
    if (!c || !CONSTRAINTS[c.type] || !Array.isArray(c.refs)) throw new Error(tr('model.sketch.file.unknown_relation'));
    if (!copies && c.refs.some(BL.isCopyId)) continue;
    const k = { id: take(c.id), type: c.type, refs: c.refs.map(String) };
    if (!matchSig(sk, k.type, k.refs)) throw new Error(tr('model.sketch.file.relation_wrong', { relation: CONSTRAINTS[c.type].label.toLowerCase() }));
    if (c.type === 'fix') { if (!Array.isArray(c.value) || !c.value.every(num)) throw new Error(tr('model.sketch.file.bad_fix')); k.value = [...c.value]; }
    else if (CONSTRAINTS[c.type].dim) { if (!num(c.value) || c.value < 0) throw new Error(tr('model.sketch.file.bad_dimension')); k.value = c.value; }
    if (c.driven === true && CONSTRAINTS[c.type].dim) k.driven = true;
    if (CONSTRAINTS[c.type].dim) Object.assign(k, sketchTol(c));   // MW.1169
    if (c.sign === 1 || c.sign === -1) k.sign = c.sign;
    if (c.kind === 'ext' || c.kind === 'int') k.kind = c.kind;
    if (c.side !== undefined) {   // MW.719: which part of each circle the dimension runs to, one word per ref
      const m = matchSig(sk, k.type, k.refs);
      if (!isEdgeDim(k.type, m.sig) || !Array.isArray(c.side) || c.side.length !== k.refs.length || !c.side.every((s) => SIDES.includes(s))) throw new Error(tr('model.sketch.file.bad_dimension'));
      const side = cleanSide(m.sig, m.refs.map((r) => c.side[k.refs.indexOf(r)]));
      k.refs = m.refs;
      if (side) k.side = side;
      if (c.over === -1) k.over = -1;
    } else if (c.over === -1 && isEdgeDim(k.type, matchSig(sk, k.type, k.refs).sig)) k.over = -1;
    if (c.type === 'perpendicular' && (c.end === 1 || c.end === 2)) k.end = c.end;   // MW.233
    if (Array.isArray(c.at) && c.at.length === 2 && c.at.every(num)) k.at = [...c.at];
    if (Array.isArray(c.off) && c.off.length === 2 && c.off.every(num)) k.off = [...c.off];
    if (c.type === 'offsetlink') k.of = String(c.of);
    if (c.type === 'tangent' && c.mid === 1) k.mid = 1;   // MW.1764: checked once every relation is read
    else if ((c.type === 'tangent' && /S/.test(matchSig(sk, k.type, k.refs).sig) || c.type === 'curvature') && !endMeet(sk, byId(sk, k.refs[0]), byId(sk, k.refs[1]))) throw new Error(tr(c.type === 'tangent' && !/E/.test(matchSig(sk, k.type, k.refs).sig) ? 'model.sketch.file.tangent_spline_end' : 'model.sketch.file.ends_must_meet'));
    if (c.type === 'coincident' && matchSig(sk, k.type, k.refs).sig === 'PS') k.u = num(c.u) ? c.u : SP.closestParam(curveBS(sk, byId(sk, k.refs[1])), pointXY(sk, k.refs[0]));
    if (c.type === 'symmetric' && k.refs[0] === k.refs[1]) throw new Error(tr('model.sketch.file.symmetric_wrong'));
    sk.constraints.push(k);
  }
  for (const k of sk.constraints) if (k.mid && !midTie(sk, byId(sk, k.refs[0]), byId(sk, k.refs[1]))) delete k.mid;
  for (const k of sk.constraints) if (k.type === 'tangent' && !k.mid && /S/.test(matchSig(sk, k.type, k.refs).sig) && !endMeet(sk, byId(sk, k.refs[0]), byId(sk, k.refs[1]))) throw new Error(tr('model.sketch.file.tangent_spline_end'));
  TX.readTexts(sk, raw.texts, take);   // 0.13 MW.7
  if (raw.comb && typeof raw.comb === 'object' && (raw.comb.on === true || num(raw.comb.limit))) sk.comb = { on: raw.comb.on === true, ...(num(raw.comb.limit) && raw.comb.limit > 0 && raw.comb.limit < 1e7 ? { limit: raw.comb.limit } : {}) };   // 0.14 MW.535: the curvature comb switch and radius limit (no file version: an older reader ignores the key)
  for (const k of sk.constraints) if (k.type === 'offsetlink' && !sk.constraints.some((m) => m.id === k.of && m.type === 'offset')) throw new Error(tr('model.sketch.file.offset_lost'));
  for (const id of ids) { const m = /^[a-z](\d+)$/.exec(id); if (m) sk.seq = Math.max(sk.seq, +m[1] + 1); }
  for (const e of raw.entities.slice(0, 5000)) {   // ORS4.20: which model edge a projected curve follows
    const ref = e && e.proj ? readEdgeKey(e.proj) : null, got = ref && sk.entities.find((q) => q.id === e.id && (q.type !== 'point' || ref.end));
    if (got) got.proj = ref;
    const reach = e && typeof e === 'object' ? readReach(e) : null, own = reach && Object.keys(reach).length && sk.entities.find((q) => q.id === e.id);
    if (own) Object.assign(own, reach);   // MW.360
  }
  LK.readPatterns(sk, raw.patterns);   // ORS4.20
  if (raw.names && typeof raw.names === 'object' && !Array.isArray(raw.names)) {   // FX.1029: the names the assistant gave (name -> entity id); no file version (an older reader ignores the key)
    const names = {};
    for (const [n, id] of Object.entries(raw.names).slice(0, 2000)) if (n.length <= 80 && n !== 'origin' && typeof id === 'string' && ids.has(id) && id !== ORIGIN) names[n] = id;
    if (Object.keys(names).length) sk.names = names;
  }
  return sk;
}

// ORS4.20: sketch-link.js gets the lookups it needs from here (it cannot import this file: no import cycles)
LK.bindSketch({ ORIGIN, POINT_KEYS, byId, pointXY, pointsOf, curveBS, newId, removeEntities });
BL.bindReader(readSketch);   // 0.15 MW.713
