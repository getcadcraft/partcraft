/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here. */
/**
 * fillet-section.js: the cross section of a history Fillet on the mesh kernel (DOM-free).
 *
 * In the plane square to the edge, the round runs from the touch point tA (on the first face) to tB (on the second), and the
 * two faces' lines meet at the corner X. The circular round is the arc. The other three keep the same ends and tangent lines, so
 * the width on each face does not change:
 *   conic      the rational quadratic tA, X, tB with the middle weight rho / (1 − rho): its shoulder lies rho of the way from
 *              the middle of the chord tA–tB to the corner X (0.5 a parabola, √2 − 1 the arc of a square corner; less is flatter).
 *   curvature  a degree 5 Bezier whose curvature is zero at both ends, as the flat faces' is (the same end construction as the
 *              surface blends use, lib/nurbs: end handles 1.65 of the distance to the corner).
 *   tangent    a cubic from tA to tB whose two inner control points lie the same share h of the way to X: h = weight × hc, hc the
 *              share that gives the circular arc at that corner, so weight 1 is the round, less turns early (near the chord), more
 *              keeps to the faces longer before it turns. h is held to TANGENT_H_MAX, so the two handles cannot cross the corner.
 * Works in any number of dimensions: points are arrays of the same length (3 for an edge, 2 for a rim's radial plane).
 */
export const FILLET_SECTIONS = ['circular', 'conic', 'curvature', 'tangent'];
export const RHO_MIN = 0.05, RHO_MAX = 0.95, RHO_DEFAULT = 0.5;
export const WEIGHT_MIN = 0.2, WEIGHT_MAX = 3, WEIGHT_DEFAULT = 1, TANGENT_H_MAX = 0.98;
export const weightOf = (f) => (Number.isFinite(f?.weight) ? Math.min(WEIGHT_MAX, Math.max(WEIGHT_MIN, f.weight)) : WEIGHT_DEFAULT);

/**
 * The handles of a tangent section at a corner where the round turns through `turn` radians: { h, m, maxWeight }. Up to 100° the
 * plain cubic is within 0.05 % of the arc at weight 1; a sharper edge turns further than one plain cubic can follow, so there the
 * two inner points carry the weight m that makes weight 1 the arc itself. maxWeight: the largest weight this corner takes.
 */
export function tangentHandle(turn, weight = WEIGHT_DEFAULT) {
  const sharp = turn > 100 * Math.PI / 180 + 1e-9, c = Math.cos(turn / 2);
  const hc = turn < 1e-6 ? 2 / 3 : sharp ? 2 * c / (1 + 2 * c) : (4 / 3) * Math.tan(turn / 4) / Math.tan(turn / 2);
  return { h: Math.min(TANGENT_H_MAX, weight * hc), m: sharp ? (1 + 2 * c) / 3 : 1, maxWeight: TANGENT_H_MAX / hc };
}

/** The angle the round turns through at a corner X with the touch points tA and tB (0 for faces in line). */
export function turnAt(tA, X, tB) {
  const a = tA.map((x, i) => x - X[i]), b = tB.map((x, i) => x - X[i]);
  const dot = a.reduce((s, x, i) => s + x * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b));
  return Math.PI - Math.acos(Math.max(-1, Math.min(1, dot)));
}

/** The section a feature asks for: anything unknown is circular. */
export const sectionOf = (f) => (FILLET_SECTIONS.includes(f?.section) ? f.section : 'circular');
export const rhoOf = (f) => (Number.isFinite(f?.rho) ? Math.min(RHO_MAX, Math.max(RHO_MIN, f.rho)) : RHO_DEFAULT);

const lin = (pts, w) => pts[0].map((_, k) => pts.reduce((s, p, i) => s + p[k] * w[i], 0));

/** The control points and weights of the section (conic, curvature or tangent). `rho` is the section's own number: rho for conic,
 *  the weight for tangent. */
export function sectionCurve(tA, X, tB, section, rho = RHO_DEFAULT) {
  if (section === 'conic') return { cvs: [tA, X, tB], w: [1, rho / (1 - rho), 1] };
  const at = (p, f) => lin([p, X], [1 - f, f]);
  if (section === 'tangent') {
    const { h, m } = tangentHandle(turnAt(tA, X, tB), rho);
    return { cvs: [tA, at(tA, h), at(tB, h), tB], w: [1, m, m, 1] };
  }
  return { cvs: [tA, at(tA, 1.65 / 5), at(tA, 3.3 / 5), at(tB, 3.3 / 5), at(tB, 1.65 / 5), tB], w: [1, 1, 1, 1, 1, 1] };
}

/** The point at u (0 at tA, 1 at tB). */
export function sectionPoint(curve, u) {
  const n = curve.cvs.length - 1;
  let c = 1;
  const b = curve.cvs.map((_, i) => { const v = c * u ** i * (1 - u) ** (n - i) * curve.w[i]; c = c * (n - i) / (i + 1); return v; });
  const sum = b.reduce((s, x) => s + x, 0);
  return lin(curve.cvs, b.map((x) => x / sum));
}

/** The points between the two ends (the ends left out), from tA to tB, for `count` chords. */
export function sectionPoints(tA, X, tB, section, rho, count) {
  const curve = sectionCurve(tA, X, tB, section, rho), out = [];
  for (let i = 1; i < count; i++) out.push(sectionPoint(curve, i / count));
  return out;
}
