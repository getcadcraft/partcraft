/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-others.js: the points and curves of the other sketches, seen from the open sketch's plane. DOM-free.
 * The drawing tools snap to the points as to a plain position (MW.1235): a snap ties nothing across sketches.
 * MW.1250: Project copies a curve (followSketches keeps it where the source is), and Trim and Extend cut against them.
 *
 *   otherSketchPoints(features, openId, frameOf, openFrame, opts) → [{ xy, kind: 'end' | 'mid' | 'center', sketch: id, name }]
 *
 * Left out: the open sketch, sketches after it in the history (so also after the rollback bar while it is edited), hidden and
 * suppressed ones, and any without a frame (frameOf → null: not built). Taken: both ends of lines and arcs, the middle of lines,
 * the center of circles and arcs, loose points; construction geometry too. Each is dropped straight onto the open plane (along its
 * normal). Points that fall on one another are listed once, under the earliest sketch in the history. At most `max` points: the
 * sketches nearest the open one in the history are kept, and the list's `cut` is true.
 */
import * as S from './sketch.js';
import * as V from './vec.js';
import * as CV from './sketch-curves.js';
import { applyShape, refix } from './sketch-follow.js';
import { curveOf, pointOn, rangeOf } from './sketch-intersect.js';
import { withDerived } from './sketch-block.js';

export const MAX_OTHER_POINTS = 2000;
const SAME = 1e-6;   // mm: closer than this is one point

/** The catchable points of one sketch, in its own coordinates. */
export function sketchSnapPoints(sketch) {
  const sk = withDerived(sketch), ends = [], mids = [], centers = [];
  for (const e of sk.entities) {
    if (e.type === 'line') {
      if (e.endless) continue;   // an endless line has no ends or middle of its own
      const a = S.pointXY(sk, e.p1), b = S.pointXY(sk, e.p2);
      ends.push(a, b);
      mids.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    } else if (e.type === 'arc') {
      ends.push(S.pointXY(sk, e.s), S.pointXY(sk, e.e));
      centers.push(S.pointXY(sk, e.c));
    } else if (e.type === 'circle') centers.push(S.pointXY(sk, e.c));
  }
  for (const p of S.loosePoints(sk)) ends.push([p.x, p.y]);
  return [['end', ends], ['mid', mids], ['center', centers]].flatMap(([kind, list]) => list.map((xy) => ({ xy, kind })));
}

/** The sketches that count, nearest the open one in the history first: [{ f, frame }]. */
function counted(features, openId, frameOf) {
  const at = features.findIndex((f) => f.id === openId);
  const before = at < 0 ? features : features.slice(0, at);
  const out = [];
  for (let k = before.length - 1; k >= 0; k--) {
    const f = before[k];
    if (f.type !== 'sketch' || !f.sketch || f.hidden === true || f.suppressed === true) continue;
    const frame = frameOf(f.id, f);
    if (frame) out.push({ f, frame });
  }
  return out;
}

export function otherSketchPoints(features, openId, frameOf, openFrame, { max = MAX_OTHER_POINTS } = {}) {
  const out = [], seen = new Map();
  const cell = (v) => Math.round(v / (SAME * 4));
  /** The listed point at `xy`, if there is one. */
  const found = (xy) => {
    const i = cell(xy[0]), j = cell(xy[1]);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        for (const q of seen.get((i + di) + ',' + (j + dj)) || []) if (Math.hypot(q.xy[0] - xy[0], q.xy[1] - xy[1]) <= SAME) return q;
      }
    }
    return null;
  };
  let cut = false;
  // nearest in the history first: those are the ones kept when there are too many
  for (const { f, frame } of counted(features, openId, frameOf)) {
    if (cut) break;
    const mine = new Set();
    for (const p of sketchSnapPoints(f.sketch)) {
      const xy = V.toPlane(openFrame, V.toWorld(frame, p.xy[0], p.xy[1]));
      if (!Number.isFinite(xy[0]) || !Number.isFinite(xy[1])) continue;
      const had = found(xy);
      if (had) {
        // an earlier sketch takes the name; within one sketch the first kind stays
        if (!mine.has(had)) { Object.assign(had, { kind: p.kind, sketch: f.id, name: f.name }); mine.add(had); }
        continue;
      }
      if (out.length >= max) { cut = true; break; }
      const q = { xy, kind: p.kind, sketch: f.id, name: f.name };
      out.push(q); mine.add(q);
      const key = cell(xy[0]) + ',' + cell(xy[1]);
      if (seen.has(key)) seen.get(key).push(q); else seen.set(key, [q]);
    }
  }
  out.cut = cut;
  return out;
}

/** The nearest listed point within `reach` screen pixels of (x, y), or null. `toScreen` is the view's. */
export function nearestOther(list, x, y, toScreen, reach) {
  let best = null, bd = Infinity;
  for (const q of list) {
    const [px, py] = toScreen(q.xy);
    const d = Math.hypot(px - x, py - y);
    if (d <= reach && d < bd) { best = q; bd = d; }
  }
  return best;
}

// ---------------------------------------------------------------- the curves (MW.1250)

export const MAX_OTHER_CURVES = 2000;
const CURVES = new Set(['line', 'arc', 'circle', 'ellipse', 'spline', 'conic']);
const FLAT = 1e-7;    // an axis or a height this small next to the size is nothing: the curve is seen edge on
const TINY = 1e-6;    // mm: a shorter line is a point

const len = (v) => Math.hypot(v[0], v[1]);

/** A line between the two ends of points that all lie on one line, or undefined when they do not. null: they are one point. */
function asLine(pts) {
  const o = pts[0];
  let far = o, d = 0;
  for (const p of pts) { const l = Math.hypot(p[0] - o[0], p[1] - o[1]); if (l > d) { d = l; far = p; } }
  if (d <= TINY) return null;
  const u = [(far[0] - o[0]) / d, (far[1] - o[1]) / d];
  let lo = 0, hi = 0;
  for (const p of pts) {
    const dx = p[0] - o[0], dy = p[1] - o[1], along = dx * u[0] + dy * u[1];
    if (Math.abs(dx * u[1] - dy * u[0]) > Math.max(TINY, FLAT * d)) return undefined;
    lo = Math.min(lo, along); hi = Math.max(hi, along);
  }
  return { kind: 'line', a: [o[0] + u[0] * lo, o[1] + u[1] * lo], b: [o[0] + u[0] * hi, o[1] + u[1] * hi] };
}

/**
 * A circle, arc, ellipse or elliptical arc through the affine map `at`. The curve is C + U cos t + V sin t over [t0, t0 + sweep];
 * the images of U and V are a pair of conjugate half diameters, from which the new axes follow exactly.
 */
function roundShape(at, C, U, V0, t0, sweep, full) {
  const c = at(C), u1 = at([C[0] + U[0], C[1] + U[1]]), v1 = at([C[0] + V0[0], C[1] + V0[1]]);
  const u = [u1[0] - c[0], u1[1] - c[1]], v = [v1[0] - c[0], v1[1] - c[1]];
  const ta = 0.5 * Math.atan2(2 * (u[0] * v[0] + u[1] * v[1]), u[0] * u[0] + u[1] * u[1] - v[0] * v[0] - v[1] * v[1]);
  const M = [u[0] * Math.cos(ta) + v[0] * Math.sin(ta), u[1] * Math.cos(ta) + v[1] * Math.sin(ta)];
  const N = [v[0] * Math.cos(ta) - u[0] * Math.sin(ta), v[1] * Math.cos(ta) - u[1] * Math.sin(ta)];
  const a = len(M), b = len(N);
  if (!(a > TINY)) return null;
  const P = (t) => [c[0] + u[0] * Math.cos(t) + v[0] * Math.sin(t), c[1] + u[1] * Math.cos(t) + v[1] * Math.sin(t)];
  if (b <= FLAT * a) {   // edge on: the line the curve covers
    let lo = 1, hi = -1;
    const ts = [t0, t0 + sweep];
    for (const k of [ta, ta + Math.PI]) if (full || CV.sweepOf(t0, k) <= sweep) ts.push(k);
    for (const t of ts) { const s = Math.cos(t - ta); lo = Math.min(lo, s); hi = Math.max(hi, s); }
    if (!(a * (hi - lo) > TINY)) return null;
    return { kind: 'line', a: [c[0] + M[0] * lo, c[1] + M[1] * lo], b: [c[0] + M[0] * hi, c[1] + M[1] * hi] };
  }
  const ccw = u[0] * v[1] - u[1] * v[0] > 0;
  const ends = full ? {} : { s: P(ccw ? t0 : t0 + sweep), e: P(ccw ? t0 + sweep : t0) };
  if (a - b <= FLAT * a) return full ? { kind: 'circle', c, r: a } : { kind: 'arc', c, ...ends };
  const m = [c[0] + M[0], c[1] + M[1]];
  return full ? { kind: 'ellipse', c, m, r: b } : { kind: 'ellipse_arc', c, m, r: b, ...ends };
}

/**
 * The shape of one curve of `sk` (frame `from`) dropped onto the plane `to`: what sketch-follow.js projects an edge to
 * ({ kind: 'line' | 'circle' | 'arc' | 'ellipse' | 'ellipse_arc', … }), or { kind: 'spline', stype, pts, closed, … } /
 * { kind: 'conic', p0, a, p1, rho }. null: not a curve, or nothing but a point is left of it.
 */
export function shapeOnPlane(sk, e, from, to) {
  if (!e || !CURVES.has(e.type) || e.endless) return null;
  const at = (p) => V.toPlane(to, V.toWorld(from, p[0], p[1]));
  const P = (id) => S.pointXY(sk, id);
  let g = null;
  if (e.type === 'line') {
    const a = at(P(e.p1)), b = at(P(e.p2));
    if (len([b[0] - a[0], b[1] - a[1]]) > TINY) g = { kind: 'line', a, b };
  } else if (e.type === 'circle') g = roundShape(at, P(e.c), [e.r, 0], [0, e.r], 0, CV.TAU, true);
  else if (e.type === 'arc') { const { c, r, a0, sweep } = S.arcAngles(sk, e); g = roundShape(at, c, [r, 0], [0, r], a0, sweep, false); }
  else if (e.type === 'ellipse') {
    const { el, t0, sweep, full } = S.ellipseRange(sk, e), co = Math.cos(el.phi), si = Math.sin(el.phi);
    g = roundShape(at, el.c, [el.a * co, el.a * si], [-el.b * si, el.b * co], t0, sweep, full);
  } else {
    let tess;
    try { tess = S.tessSpline(sk, e, 16).map(at); } catch { return null; }
    const line = asLine(tess);
    if (line !== undefined) g = line;
    else if (e.type === 'conic') g = { kind: 'conic', p0: at(P(e.p0)), a: at(P(e.a)), p1: at(P(e.p1)), rho: e.rho };
    else {
      g = { kind: 'spline', stype: e.kind === 'control' ? 'control' : 'fit', pts: e.pts.map((id) => at(P(id))), closed: !!e.closed };
      if (g.stype === 'control') { if (e.deg) g.deg = e.deg; if (e.w) g.w = e.w.slice(); if (e.knots && !e.closed) g.knots = e.knots.slice(); }
      else if (!e.closed) {
        for (const [key, pid] of [['a0', e.pts[0]], ['a1', e.pts[e.pts.length - 1]]]) {
          if (!Number.isFinite(e[key])) continue;
          const p = P(pid), q = at([p[0] + Math.cos(e[key]), p[1] + Math.sin(e[key])]), r = at(p);
          if (len([q[0] - r[0], q[1] - r[1]]) > FLAT) g[key] = Math.atan2(q[1] - r[1], q[0] - r[0]);
        }
      }
    }
  }
  if (g && e.construction) g.construction = true;
  return g;
}

/** Add the shape to the sketch `sk` as a new curve → its id. Throws when the shape is not a sound curve. */
export function addShape(sk, g) {
  let id;
  if (g.kind === 'line') id = S.addLine(sk, g.a, g.b).id;
  else if (g.kind === 'circle') id = S.addCircle(sk, g.c, g.r).id;
  else if (g.kind === 'arc') id = S.addArc(sk, g.c, g.s, g.e).id;
  else if (g.kind === 'ellipse') id = S.addEllipse(sk, g.c, g.m, g.r).id;
  else if (g.kind === 'ellipse_arc') id = S.addEllipse(sk, g.c, g.m, g.r, { s: g.s, e: g.e }).id;
  else if (g.kind === 'conic') id = S.addConic(sk, g.p0, g.a, g.p1, g.rho).id;
  else id = S.addSpline(sk, g.pts, { kind: g.stype, closed: g.closed, a0: g.a0, a1: g.a1, deg: g.deg, w: g.w, knots: g.knots }).id;
  if (g.construction) S.byId(sk, id).construction = true;
  return id;
}

/** The evaluable form of a shape (sketch-intersect.js curveOf), to draw, pick and cut with. */
export function shapeCurve(g) {
  const sk = S.newSketch(), id = addShape(sk, g);
  return curveOf(sk, S.byId(sk, id));
}

/** `n + 1` points along an evaluable curve. */
export function curvePoints(cv, n = 96) {
  const r = rangeOf(cv), out = [];
  for (let i = 0; i <= n; i++) out.push(pointOn(cv, r.lo + (r.hi - r.lo) * i / n));
  return out;
}

/**
 * The curves of the counted sketches in the open sketch's coordinates: [{ shape, cv, sketch: feature id, entity: id, name }].
 * The same sketches count as for the points. At most `max`: the sketches nearest the open one are kept, `cut` is true.
 */
export function otherSketchCurves(features, openId, frameOf, openFrame, { max = MAX_OTHER_CURVES } = {}) {
  const out = [];
  let cut = false;
  for (const { f, frame } of counted(features, openId, frameOf)) {
    if (cut) break;
    const sk = withDerived(f.sketch);
    for (const e of sk.entities) {
      if (e.type === 'point') continue;
      let shape = null, cv = null;
      try { shape = shapeOnPlane(sk, e, frame, openFrame); if (shape) cv = shapeCurve(shape); } catch { cv = null; }
      if (!cv) continue;
      if (out.length >= max) { cut = true; break; }
      out.push({ shape, cv, sketch: f.id, entity: e.id, name: f.name });
    }
  }
  out.cut = cut;
  return out;
}

/** The listed curve nearest (x, y) within `reach` screen pixels, or null. */
export function nearestCurve(list, x, y, toScreen, reach) {
  let best = null, bd = reach;
  for (const q of list) {
    const pts = (q.pts ||= curvePoints(q.cv, q.cv.kind === 'line' ? 1 : 128));
    let a = toScreen(pts[0]);
    for (let i = 1; i < pts.length; i++) {
      const b = toScreen(pts[i]), dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      const f = l2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
      const d = Math.hypot(x - a[0] - dx * f, y - a[1] - dy * f);
      if (d <= bd) { bd = d; best = q; }
      a = b;
    }
  }
  return best;
}

// ---------------------------------------------------------------- following (MW.1250)

/** A projected curve that follows one of another sketch carries `src: { sketch: feature id, entity: id }`. */
export const followsSketches = (sk) => sk.entities.some((e) => e.src?.sketch);
/** The sketches this one's projected curves come from: its parents. */
export const sourceSketches = (sk) => [...new Set((sk?.entities || []).filter((e) => e.src?.sketch).map((e) => e.src.sketch))];

const KIND_OF = (e) => (e.type === 'ellipse' ? (e.s ? 'ellipse_arc' : 'ellipse') : e.type);

/** Move `e` to the shape `g` (of the same kind) → true when something changed. */
function moveTo(sk, e, g, tol) {
  if (g.kind !== 'spline' && g.kind !== 'conic') return applyShape(sk, e, g, tol);
  let changed = false;
  const put = (id, q) => { const p = S.byId(sk, id); if (Math.hypot(p.x - q[0], p.y - q[1]) > tol) { p.x = q[0]; p.y = q[1]; changed = true; } };
  const set = (k, v) => {
    if (JSON.stringify(e[k]) === JSON.stringify(v)) return;
    if (v === undefined) delete e[k]; else e[k] = v;
    changed = true;
  };
  if (g.kind === 'conic') { put(e.p0, g.p0); put(e.a, g.a); put(e.p1, g.p1); set('rho', g.rho); return changed; }
  e.pts.forEach((id, i) => put(id, g.pts[i]));
  for (const k of ['a0', 'a1', 'deg', 'w', 'knots']) set(k, g[k]);
  return changed;
}

/**
 * Work every curve projected from another sketch out again. `sourceOf(featureId)` → { sketch, frame } of a built sketch earlier
 * in the history, or null. A source that is gone, or is now another kind of curve, leaves the curve where it was and marks it
 * `broken`. → { moved: n, lost: [entity ids] }. The caller solves the sketch afterwards.
 */
export function followSketches(sk, frame, sourceOf) {
  let moved = 0;
  const lost = [];
  const tol = 1e-9 * Math.max(1, S.extent(sk));
  const read = new Map();
  for (const e of sk.entities) {
    if (!e.src?.sketch) continue;
    if (!read.has(e.src.sketch)) { const s = sourceOf(e.src.sketch); read.set(e.src.sketch, s ? { sk: withDerived(s.sketch), frame: s.frame } : null); }
    const from = read.get(e.src.sketch);
    let g = null;
    try { g = from ? shapeOnPlane(from.sk, S.byId(from.sk, e.src.entity), from.frame, frame) : null; } catch { g = null; }
    if (!g || g.kind !== KIND_OF(e) || (g.kind === 'spline' && (g.pts.length !== e.pts.length || g.closed !== !!e.closed || g.stype !== (e.kind === 'control' ? 'control' : 'fit')))) { lost.push(e.id); e.broken = true; continue; }
    delete e.broken;
    if (moveTo(sk, e, g, tol)) { moved++; refix(sk, e); }
  }
  return { moved, lost };
}

/**
 * The lists for the open sketch, made again only when the part has changed: a new build, or a sketch hidden, suppressed, renamed,
 * moved in the history. Cheap enough to ask at every pointer move. `list` makes one of them; the result carries `openId`.
 */
export function othersCache(make = otherSketchPoints) {
  let key = null, built = null, list = [];
  return (features, openId, regen, openFrame) => {
    if (!openId || !regen || !openFrame) return [];
    const now = openId + '|' + features.map((f) => (f.type === 'sketch' ? [f.id, f.hidden === true, f.suppressed === true, f.name].join(':') : f.id)).join(',');
    if (now !== key || regen !== built) {
      key = now; built = regen;
      list = make(features, openId, (id) => (regen.results?.get(id)?.status === 'skipped' || regen.frames.get(id)?.round ? null : regen.frames.get(id) || null), openFrame);
      list.openId = openId;
    }
    return list;
  };
}
