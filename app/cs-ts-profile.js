/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cs-ts-profile.js — the drawing calls of TypeScript scripts (MW.932; DOM-free): draw().lineTo().arcTo().close(), rect(),
 * circle(), polygon(). A profile carries its state ('open' | 'closed') and shape ('planar' | 'free'), the same two things
 * the type file (cs-ts-types.js) tells the type check, so what the check refuses the run refuses too (with the check off).
 * The geometry is here; cs-lang-ts.js wraps it in the script's own values.
 */
import { CsError } from './cs-values.js';
import { t } from './i18n.js';

const MAX_POINTS = 4000;
export const profileError = (code, params) => new CsError(t('script.ts.profile.' + code, params));

/** A point given as [x, y], [x, y, z] or (x, y) → { p: [x, y, z], free: a third number was given }. */
function point(a, b) {
  const list = Array.isArray(a) ? a : [a, b];
  if ((list.length !== 2 && list.length !== 3) || !list.every((v) => typeof v === 'number' && Number.isFinite(v))) throw profileError('point');
  return { p: [list[0], list[1], list.length === 3 ? list[2] : 0], free: list.length === 3 };
}
const make = (pts, closed, free) => { if (pts.length > MAX_POINTS) throw profileError('too_long'); return { pts, closed, free }; };
const add = (d, q) => make([...d.pts, q.p], false, d.free || q.free);

export const draw = (a, b) => { const q = point(a, b); return make([q.p], false, q.free); };
export const lineTo = (d, a, b) => add(d, point(a, b));
/** A circular arc from the last point through `through` to `end`, as straight pieces of at most 7.5 degrees. */
export function arcTo(d, through, end) {
  const m = point(through), e = point(end), s = d.pts[d.pts.length - 1];
  const [ax, ay] = s, [bx, by] = m.p, [cx, cy] = e.p;
  const det = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  const size = Math.hypot(bx - ax, by - ay) * Math.hypot(cx - ax, cy - ay);
  if (!(Math.abs(det) > 1e-9 * size)) throw profileError('arc_line');
  const sq = (x, y) => x * x + y * y;
  const ox = (sq(ax, ay) * (by - cy) + sq(bx, by) * (cy - ay) + sq(cx, cy) * (ay - by)) / det;
  const oy = (sq(ax, ay) * (cx - bx) + sq(bx, by) * (ax - cx) + sq(cx, cy) * (bx - ax)) / det;
  const r = Math.hypot(ax - ox, ay - oy), turn = 2 * Math.PI;
  const at = (x, y) => Math.atan2(y - oy, x - ox), a0 = at(ax, ay), rel = (a) => (((a - a0) % turn) + turn) % turn;
  const toMid = rel(at(bx, by)), toEnd = rel(at(cx, cy));
  const sweep = toMid < toEnd ? toEnd : toEnd - turn;   // counter-clockwise when the middle point comes first that way
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 24)));
  const pts = [...d.pts];
  for (let i = 1; i < n; i++) { const a = a0 + (sweep * i) / n; pts.push([ox + r * Math.cos(a), oy + r * Math.sin(a), s[2] + ((e.p[2] - s[2]) * i) / n]); }
  pts.push(e.p);
  return make(pts, false, d.free || m.free || e.free);
}
export function close(d) {
  const pts = d.pts.slice(), a = pts[0], b = pts[pts.length - 1];
  if (pts.length > 1 && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= 1e-9) pts.pop();
  if (pts.length < 3) throw profileError('few');
  return make(pts, true, d.free);
}
/** Drop the third number: the profile laid flat on the drawing plane. */
export const flatten = (d) => make(d.pts.map((p) => [p[0], p[1], 0]), d.closed, false);
export function polygon(points) {
  if (!Array.isArray(points) || points.length < 3) throw profileError('few');
  const q = points.map((p) => point(p));
  return close(make(q.map((x) => x.p), false, q.some((x) => x.free)));
}
export function rect(width, height, corner = [0, 0]) {
  if (!(width > 0 && height > 0)) throw profileError('size');
  const { p: [x, y] } = point(corner);
  return make([[x, y, 0], [x + width, y, 0], [x + width, y + height, 0], [x, y + height, 0]], true, false);
}
export function circle(radius, center = [0, 0], sides = 64) {
  if (!(radius > 0) || !(Number.isInteger(sides) && sides >= 3 && sides <= 720)) throw profileError('size');
  const { p: [x, y] } = point(center);
  return make(Array.from({ length: sides }, (_, i) => [x + radius * Math.cos((2 * Math.PI * i) / sides), y + radius * Math.sin((2 * Math.PI * i) / sides), 0]), true, false);
}
/** The points a tool gets: [x, y] each when flat. */
export const pointsOf = (d) => d.pts.map((p) => (d.free ? p.slice() : [p[0], p[1]]));
