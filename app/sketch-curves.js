/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here. */
/**
 * sketch-curves.js — ellipses and conics for sketches (ORS4.20; DOM-free, plain [x, y] arrays).
 *
 * Both are exact rational B-splines in sketch-spline.js's flat form, so evaluation, trim, offset, intersections, snapping and
 * export use the same code as splines do:
 *   ellipse  centre c, major axis end m (semi-major a = |m − c|, its direction the ellipse's turn), minor radius b. Points are
 *            named by the eccentric angle t: c + a cos t · X + b sin t · Y. The rational form is lib/nurbs's circular arc
 *            (nurbs/curve.js, NURBS Book A7.1) of radius 1, its control points mapped by the ellipse's affine map.
 *   conic    from p0 to p1 with the apex (where the two end tangents meet) and rho in (0, 1): the rational quadratic Bézier
 *            with weights 1, rho / (1 − rho), 1. rho < 0.5 is a piece of an ellipse, 0.5 a parabola, > 0.5 a hyperbola.
 *            (The same rho as CadCraft's CONIC, conic.js.)
 */
import { arc as nurbsArc } from './nurbs/curve.js';

export const TAU = 2 * Math.PI;
export const RHO_MIN = 0.001, RHO_MAX = 0.999;

/** { c, a, b, phi } from the three things a sketch stores. */
export function ellipseForm(c, m, b) {
  return { c, a: Math.hypot(m[0] - c[0], m[1] - c[1]), b, phi: Math.atan2(m[1] - c[1], m[0] - c[0]) };
}

export function ellipsePoint(el, t) {
  const co = Math.cos(el.phi), si = Math.sin(el.phi), u = el.a * Math.cos(t), v = el.b * Math.sin(t);
  return [el.c[0] + co * u - si * v, el.c[1] + si * u + co * v];
}

/** [u, v]: q in the ellipse's own axes. */
export function ellipseLocal(el, q) {
  const co = Math.cos(el.phi), si = Math.sin(el.phi), x = q[0] - el.c[0], y = q[1] - el.c[1];
  return [co * x + si * y, co * y - si * x];
}

/** The eccentric angle of the point of the ellipse on the same "ray" as q (exact for a point on the ellipse). */
export function ellipseAngle(el, q) { const [u, v] = ellipseLocal(el, q); return Math.atan2(v / (el.b || 1e-300), u / (el.a || 1e-300)); }

/** Zero on the ellipse, in length units near it (not the true distance away from it). */
export function ellipseResidual(el, q) { const [u, v] = ellipseLocal(el, q); return (Math.hypot(u / (el.a || 1e-300), v / (el.b || 1e-300)) - 1) * Math.min(el.a, el.b); }

/** Counter-clockwise sweep from eccentric angle t0 to t1, in (0, 2π]. */
export function sweepOf(t0, t1) { let s = (t1 - t0) % TAU; if (s <= 1e-12) s += TAU; return s; }

/** The flat rational B-spline of the ellipse from eccentric angle t0 over `sweep` (default: all of it, marked closed). */
export function ellipseCurve(el, t0 = 0, sweep = TAU) {
  const unit = nurbsArc([0, 0, 0], [1, 0, 0], [0, 1, 0], 1, t0, t0 + sweep);
  const co = Math.cos(el.phi), si = Math.sin(el.phi);
  const poles = unit.cvs.map(([x, y]) => [el.c[0] + co * el.a * x - si * el.b * y, el.c[1] + si * el.a * x + co * el.b * y]);
  const c = { deg: 2, knots: unit.knots.slice(), poles, w: unit.w.slice() };
  if (sweep >= TAU - 1e-12) c.closed = true;
  return c;
}

export const rhoToW = (rho) => rho / (1 - rho);
export const conicKind = (rho) => (Math.abs(rho - 0.5) < 1e-9 ? 'parabola' : rho < 0.5 ? 'ellipse' : 'hyperbola');

export function conicCurve(p0, apex, p1, rho) {
  return { deg: 2, knots: [0, 0, 0, 1, 1, 1], poles: [p0.slice(), apex.slice(), p1.slice()], w: [1, rhoToW(rho), 1] };
}
