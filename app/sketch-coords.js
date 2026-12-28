/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-coords.js — typed sketch geometry (ORS4.20; DOM-free): coordinates the way drafting programs write them (CadCraft's
 * command line reads the same four), and the curves the "Add by coordinates" form and the canvas box make from them.
 *
 *   x, y     absolute            #x, y    absolute
 *   @dx, dy  from the last point
 *   d<a      d along a degrees from the origin (counter-clockwise from +X)      @d<a   the same from the last point
 *
 * Several points are separated by ";". Each @ counts from the point typed before it.
 */
import * as S from './sketch.js';
import * as Arcs from './arcs/arcs.js';
import { continueFrom, addSolvedArc } from './sketch-arcs.js';
import * as CV from './sketch-curves.js';
import * as SP from './sketch-spline.js';
import { t } from './i18n.js';

const NUM = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
const num = (s) => { const x = s.trim().replace(/(mm|°)$/i, ''); if (!NUM.test(x)) return null; const v = Number(x); return Number.isFinite(v) && Math.abs(v) < 1e9 ? v : null; };

/** Does the text name a place (rather than one number)? */
export const looksLikeCoord = (s) => /[,<@#]/.test(String(s));

/** → { xy, relative, polar } or null. `last` is where "@" counts from. A space also separates x and y ("10 20"). */
export function parseCoord(text, last = [0, 0]) {
  let s = String(text ?? '').trim();
  const mark = s[0] === '@' || s[0] === '#' ? s[0] : '';
  if (mark) s = s.slice(1).trim();
  const relative = mark === '@', base = relative ? last : [0, 0];
  let m = /^([^<,]+)<([^<,]+)$/.exec(s);
  if (m) {
    const d = num(m[1]), a = num(m[2]);
    if (d === null || a === null) return null;
    const r = a * Math.PI / 180;
    // whole quarter turns land exactly
    const q = ((a % 360) + 360) % 360, exact = q === 0 ? [1, 0] : q === 90 ? [0, 1] : q === 180 ? [-1, 0] : q === 270 ? [0, -1] : null;
    const u = exact || [Math.cos(r), Math.sin(r)];
    return { xy: [base[0] + d * u[0], base[1] + d * u[1]], relative, polar: true };
  }
  m = /^([^<,\s]+)\s*(?:,|\s)\s*([^<,\s]+)$/.exec(s);
  if (!m) return null;
  const x = num(m[1]), y = num(m[2]);
  return x === null || y === null ? null : { xy: [base[0] + x, base[1] + y], relative, polar: false };
}

/** Where "@" counts from when nothing has been typed yet: the end of the last line or arc drawn, else the origin. */
export function lastPointOf(sk) { const f = continueFrom(sk); return f ? [f.x, f.y] : [0, 0]; }

/** The form's kinds, in menu order, and what each asks for: [key, 'point' | 'points' | 'size' | 'angle' | 'rho']. */
export const KINDS = {
  line: [['from', 'point'], ['to', 'point']],
  centerline: [['from', 'point'], ['to', 'point']],
  rect: [['corner', 'point'], ['opposite', 'point']],
  circle: [['centre', 'point'], ['radius', 'size']],
  point: [['at', 'point']],
  arc3: [['start', 'point'], ['through', 'point'], ['end', 'point']],
  arccsa: [['centre', 'point'], ['start', 'point'], ['sweep', 'angle']],
  arcser: [['start', 'point'], ['end', 'point'], ['radius', 'size']],
  tarc: [['end', 'point']],
  ellipse: [['centre', 'point'], ['major', 'point'], ['minor', 'size']],
  conic: [['start', 'point'], ['apex', 'point'], ['end', 'point'], ['rho', 'rho']],
  spline: [['points', 'points']],
};

/** The typed texts of a form → its values and the last point, or { bad: field index }. */
export function readValues(kind, texts, last) {
  const values = [];
  let at = last;
  const fields = KINDS[kind];
  for (let i = 0; i < fields.length; i++) {
    const type = fields[i][1], s = String(texts[i] ?? '').trim();
    if (type === 'point') { const p = parseCoord(s, at); if (!p) return { bad: i }; at = p.xy; values.push(p.xy); }
    else if (type === 'points') {
      const list = [];
      for (const part of s.split(';').filter((x) => x.trim())) { const p = parseCoord(part, at); if (!p) return { bad: i }; at = p.xy; list.push(p.xy); }
      if (list.length < 2) return { bad: i };
      values.push(list);
    } else {
      const v = num(s || (type === 'rho' ? '0.5' : ''));
      if (v === null || (type === 'size' && !(v > 0)) || (type === 'angle' && (!v || Math.abs(v) >= 360)) || (type === 'rho' && !(v >= CV.RHO_MIN && v <= CV.RHO_MAX))) return { bad: i };
      values.push(v);
    }
  }
  return { values, last: at };
}

/** A point of the sketch exactly at xy (to join typed geometry to what it starts on). */
const pointAt = (sk, xy) => { const tol = 1e-9 * Math.max(1, S.extent(sk)); const p = sk.entities.find((e) => e.type === 'point' && Math.hypot(e.x - xy[0], e.y - xy[1]) <= tol); return p ? p.id : null; };

/**
 * Add typed geometry. `join` (the sketch's "relations as you draw" setting): an end typed exactly on an existing point is joined
 * to it. → { last: where the next "@" counts from }. Throws with a plain message.
 */
export function addTyped(sk, kind, values, { join = true } = {}) {
  const ref = (xy) => (join ? pointAt(sk, xy) || xy : xy);
  const [a, b, c, d] = values;
  if (kind === 'point') { S.addPoint(sk, ...a); return { last: a }; }
  if (kind === 'line' || kind === 'centerline') { const p = ref(a), q = ref(b); S.addLine(sk, p, q, { construction: kind === 'centerline' }); return { last: b }; }
  if (kind === 'rect') { if (a[0] === b[0] || a[1] === b[1]) throw new Error(t('model.sketch_coords.flat_rect')); S.addRect(sk, a, b); return { last: b }; }
  if (kind === 'circle') { S.addCircle(sk, ref(a), b); return { last: a }; }
  if (kind === 'ellipse') { S.addEllipse(sk, ref(a), b, c); return { last: a }; }
  if (kind === 'conic') { S.addConic(sk, ref(a), b, ref(c), d); return { last: c }; }
  if (kind === 'spline') {
    const ids = a.map((xy, i) => { const on = join && (i === 0 || i === a.length - 1) ? pointAt(sk, xy) : null; const id = S.addPoint(sk, ...xy); if (on) S.addConstraint(sk, 'coincident', [id, on]); return id; });
    S.addSpline(sk, ids);
    return { last: a[a.length - 1] };
  }
  const method = { arc3: '3P', arccsa: 'CSA', arcser: 'SER', tarc: 'CON' }[kind];
  if (!method) throw new Error(t('model.sketch_coords.unknown'));
  const P = (xy) => ({ x: xy[0], y: xy[1] });
  let from = null, input;
  if (method === 'CON') { from = continueFrom(sk); if (!from) throw new Error(t('ui.sketch.arc.nothing_to_continue')); input = [P(a)]; }
  else if (method === '3P') input = [P(a), P(b), P(c)];
  else if (method === 'CSA') input = [P(a), P(b), c * Math.PI / 180];
  else input = [P(a), P(b), c];
  const res = Arcs.solve(method, input, from ? { from } : {});
  if (!res.arc) throw new Error(t('ui.sketch.arc.err.' + res.error));
  const arc = res.arc, end = (ang) => [arc.cx + arc.r * Math.cos(ang), arc.cy + arc.r * Math.sin(ang)];
  const picks = [[arc.cx, arc.cy], end(arc.a0), end(arc.a1)].map((xy) => { const id = join ? pointAt(sk, xy) : null; return id ? { xy, ref: id } : null; }).filter(Boolean);
  if (from) picks.push({ xy: [from.x, from.y], ref: from.ref });
  const made = addSolvedArc(sk, arc, picks, { auto: join, tangentTo: from?.entity, radius: method === 'SER' ? c : undefined });
  // the next "@" counts from the end that was typed
  const s = end(arc.a0), e = end(arc.a1), typed = method === '3P' ? c : method === 'CSA' ? null : method === 'SER' ? b : a;
  return { last: typed || (Math.hypot(s[0] - b[0], s[1] - b[1]) < Math.hypot(e[0] - b[0], e[1] - b[1]) ? e : s), id: made.id };
}

// ---------------------------------------------------------------- a tangent arc from anywhere along a curve (MW.1764)

const CURVES = new Set(['line', 'circle', 'arc', 'ellipse', 'spline', 'conic']);

/** The place on curve `e` nearest `xy` and the curve's direction there: { x, y, dir }, or null. */
export function tangentAt(sk, e, xy) {
  if (!e || !CURVES.has(e.type)) return null;
  if (e.type === 'line') {
    const a = S.pointXY(sk, e.p1), b = S.pointXY(sk, e.p2), dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    if (!(l2 > 1e-24)) return null;
    const k = ((xy[0] - a[0]) * dx + (xy[1] - a[1]) * dy) / l2;
    return { x: a[0] + k * dx, y: a[1] + k * dy, dir: Math.atan2(dy, dx) };
  }
  if (e.type === 'circle' || e.type === 'arc') {
    const c = S.pointXY(sk, e.c), r = S.radiusOf(sk, e), ang = Math.atan2(xy[1] - c[1], xy[0] - c[0]);
    return r > 1e-12 ? { x: c[0] + r * Math.cos(ang), y: c[1] + r * Math.sin(ang), dir: ang + Math.PI / 2 } : null;
  }
  try {
    const bs = S.curveBS(sk, e), u = SP.closestParam(bs, xy), [q, d] = SP.derivsAt(bs, u, 1);
    return Math.hypot(d[0], d[1]) > 1e-12 ? { x: q[0], y: q[1], dir: Math.atan2(d[1], d[0]) } : null;
  } catch { return null; }
}

/** How the point `pid` is held on curve `e` already: 'relation' (point on curve, midpoint), 'own' (a fit spline runs through it),
 *  'there' (it only lies there) or null (it is not on the curve). */
function heldOn(sk, e, pid) {
  if (sk.constraints.some((k) => (k.type === 'coincident' || k.type === 'midpoint') && k.refs.length === 2 && k.refs[0] === pid && k.refs[1] === e.id)) return 'relation';
  if (e.type === 'spline' && e.kind === 'fit' && e.pts.includes(pid)) return 'own';
  if (e.construction && S.endsOf(e).includes(pid)) return 'own';   // a construction curve's end (a curve's own end is picked before this)
  if (S.pointsOf(e).includes(pid)) return null;
  const at = S.pointXY(sk, pid), on = at && tangentAt(sk, e, at), tol = 1e-6 * Math.max(1, S.extent(sk));
  if (!on || Math.hypot(on.x - at[0], on.y - at[1]) > tol) return null;
  return 'there';
}

/**
 * Where a tangent arc that starts along a curve leaves from. `sn` is the snap of the click: { xy, ref? (an existing point), on?
 * (the curve) }. → { x, y, dir (one of the two ways along the curve; see aim()), ref, on, tie, entity, interior: true } or null.
 */
export function startOnCurve(sk, sn) {
  if (!sn) return null;
  if (sn.ref) {
    const at = S.pointXY(sk, sn.ref);
    for (let k = sk.entities.length - 1; at && k >= 0; k--) {
      const e = sk.entities[k], how = CURVES.has(e.type) ? heldOn(sk, e, sn.ref) : null;
      const on = how && tangentAt(sk, e, at);
      if (on) return { x: at[0], y: at[1], dir: on.dir, ref: sn.ref, ...(how === 'there' ? { on: e.id, tie: true } : {}), entity: e.id, interior: true };
    }
    return null;
  }
  const e = sn.on ? S.byId(sk, sn.on) : null, on = e && tangentAt(sk, e, sn.xy);
  return on ? { x: on.x, y: on.y, dir: on.dir, ref: null, on: e.id, entity: e.id, interior: true } : null;
}

/** The start to solve with while the pointer is at `cur`: along a curve the arc leaves the way the pointer goes, so it never
 *  sweeps more than half a turn. A start at a curve's end is returned as it is. */
export function aim(from, cur) {
  if (!from?.interior || !cur) return from;
  const ahead = (cur[0] - from.x) * Math.cos(from.dir) + (cur[1] - from.y) * Math.sin(from.dir);
  return ahead < 0 ? { ...from, dir: from.dir + Math.PI } : from;
}

/** The snap a tangent arc's start was picked with, as addSolvedArc takes it. */
export const startPick = (from) => ({ xy: [from.x, from.y], ref: from.ref, ...(from.on ? { on: from.on, tie: from.tie } : {}) });

/**
 * Where a tangent arc picked at a curve's end leaves from: { x, y, dir (the way out of that end), ref, entity }, or null when
 * `pointId` is not the end of a line, arc, spline, conic or elliptical arc.
 */
export function tangentFrom(sk, pointId) {
  const at = S.pointXY(sk, pointId);
  if (!at) return null;
  const tol = 1e-6 * Math.max(1, S.extent(sk));
  for (let k = sk.entities.length - 1; k >= 0; k--) {
    const e = sk.entities[k];
    if (e.construction || e.type === 'point' || e.type === 'circle') continue;
    const ends = S.endsOf(e);
    if (ends.length !== 2) continue;
    const i = ends.findIndex((id) => { const q = S.pointXY(sk, id); return Math.hypot(q[0] - at[0], q[1] - at[1]) <= tol; });
    if (i < 0) continue;
    let dir;
    if (e.type === 'line') { const a = S.pointXY(sk, ends[1 - i]); dir = Math.atan2(at[1] - a[1], at[0] - a[0]); }
    else if (e.type === 'arc') { const c = S.pointXY(sk, e.c), ang = Math.atan2(at[1] - c[1], at[0] - c[0]); dir = ang + (i === 1 ? 1 : -1) * Math.PI / 2; }
    else {
      const bs = S.curveBS(sk, e), u = SP.domain(bs)[i], d = SP.derivsAt(bs, u, 1)[1], way = i === 1 ? 1 : -1;
      dir = Math.atan2(way * d[1], way * d[0]);
    }
    return { x: at[0], y: at[1], dir, ref: ends[i], entity: e.id };
  }
  return null;
}
