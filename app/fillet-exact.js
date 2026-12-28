/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here (the refusals are keys that krn-build.js and brep.js word). */
/**
 * fillet-exact.js (MW.1660; DOM-free): a Fillet with a shaped section and/or a second distance for the exact engines. The round is
 * built as the default solid builds it, with exact pieces: the cross section (two straight legs a hair past the faces and the
 * rational curve fillet-section.js sectionCurve returns) is pushed along a straight edge, or turned about the axis on a rim, and
 * the solid so made is cut from the body (or added, on an inside edge). The new face is one exact surface, not facets.
 *
 *   straightSection({ O, uA, uB, nA, nB, sA, sB, section, rho }) → { convex, profile: [curve], side: index of the section in it }
 *   rimProfile({ c, n, phase, R, ur, uz, ds, dw, section, rho })  → the same, in the radial half plane of a rim
 *   setbacks(r, uA, uB, nB) → the touch distances of a circular radius (used for a shaped section with one size)
 * curve: { kind: 'line', a, b } | { kind: 'nurbs', degree, knots, cps, w? }
 */
import * as V from './vec.js';
import { sectionCurve } from './fillet-section.js';

/** The distances from the corner to the touch lines of a round of radius r between two flat faces. */
export function setbacks(r, uA, uB, nA, nB) {
  const k = 1 - V.dot(nA, nB), s = V.dot(uA, nB) < 0 ? -1 : 1;
  return [(s * r * k) / V.dot(uA, nB), (s * r * k) / V.dot(uB, nA)];
}

const line = (a, b) => ({ kind: 'line', a, b });
function curveOf(tA, X, tB, section, rho) {
  const c = sectionCurve(tA, X, tB, section, rho), n = c.cvs.length - 1;
  return { kind: 'nurbs', degree: n, knots: [...Array(n + 1).fill(0), ...Array(n + 1).fill(1)], cps: c.cvs.map((p) => p.slice()), ...(c.w.every((w) => w === 1) ? {} : { w: c.w.slice() }) };
}
const loop = (pts, from, section) => {
  // pts in order; the side from pts[from] to pts[from + 1] is the section curve
  const profile = pts.map((p, i) => (i === from ? section : line(p, pts[(i + 1) % pts.length])));
  return { profile, side: from };
};

export function straightSection({ O, uA, uB, nA, nB, sA, sB, section, rho }) {
  const convex = V.dot(uA, nB) < 0, s = convex ? -1 : 1;
  const tA = V.add(O, V.mul(uA, sA)), tB = V.add(O, V.mul(uB, sB));
  const eps = 0.01 * Math.min(sA, sB), out = V.add(O, V.mul(V.add(nA, nB), -s * eps));
  const pts = [out, V.sub(tA, V.mul(nA, s * eps)), tA, tB, V.sub(tB, V.mul(nB, s * eps))];
  return { convex, ...loop(pts, 2, curveOf(tA, O, tB, section, rho)) };
}

export function rimProfile({ c, n, phase, R, ur, uz, ds, dw, section, rho }) {
  const P = (r, z) => V.add(c, V.add(V.mul(phase, r), V.mul(n, z)));
  const pad = 0.01 * Math.min(ds, dw), eps = pad;
  const pts = [P(Math.max(0, R - ur * pad), -uz * eps), P(R + ur * ds, -uz * eps), P(R + ur * ds, 0), P(R, uz * dw), P(Math.max(0, R - ur * pad), uz * dw)];
  return { convex: uz < 0, ...loop(pts, 2, curveOf(pts[2], P(R, 0), pts[3], section, rho)) };
}
