/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: identifiers and maths only; messages go through t() in emboss-mesh.js. */
/**
 * emboss-round.js — 0.14 MW.364: the Emboss maps for spheres, tori and a chain of smooth faces (DOM-free, 64-bit maths; Node tests read it).
 *   sphere: the pattern is laid from a point P0 with distances from P0 kept and directions kept (an equal-distance map): a pattern point at
 *           (u, v) mm goes to the point on the great circle from P0 in the direction (u, v), a distance hypot(u, v) away.
 *   torus:  'tube' keeps lengths round the tube (x) and along the ring at the middle line (y); 'ring' keeps lengths along the ring at the middle
 *           line (x) and round the tube (y). The middle line is the tube angle of the placement point.
 *   strip:  a chain of flat and cylinder faces whose lines all run along one direction d: unrolled into one flat strip (arc length across the
 *           lines is x, the position along d is y), so the pattern is placed once and a letter across a join stays whole.
 * Vectors are [x, y, z]; the section of a strip is in the plane through the origin point o with basis e1, e2 (e1 x e2 = d).
 */
import { refAxes } from './emboss.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export const SPHERE_LIMIT = 120 * Math.PI / 180;   // the pattern may reach this far (as an angle at the centre) from the point

/** Rotate a plane vector (u, v) by `deg` degrees counter-clockwise. */
export const turn = (u, v, deg) => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return [c * u - s * v, s * u + c * v]; };

/** The point of a sphere (c, r) a ray (p + lambda n) meets first coming from p; when it misses, the point of the sphere nearest the ray. */
export function sphereSpot(c, r, p, n) {
  n = unit(n);
  const lam = dot(sub(c, p), n), q = add(p, mul(n, lam)), off = sub(q, c), dist = Math.hypot(...off);
  if (dist < r) { const h = Math.sqrt(r * r - dist * dist); const a = add(p, mul(n, lam - h)), b = add(p, mul(n, lam + h)); return Math.hypot(...sub(a, p)) <= Math.hypot(...sub(b, p)) ? a : b; }
  return add(c, mul(dist > 1e-12 ? unit(off) : unit(sub(p, c)), r));
}

/** A tangent frame at a point of a sphere: ex is `xHint` taken into the tangent plane (a fallback when it is square to it), ey = N x ex, so ex x ey = N (readable from outside). */
export function sphereFrame(c, p, xHint) {
  const N = unit(sub(p, c));
  let ex = sub(xHint, mul(N, dot(xHint, N)));
  if (Math.hypot(...ex) < 1e-9) { const w = Math.abs(N[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; ex = sub(w, mul(N, dot(w, N))); }
  ex = unit(ex);
  return { N, ex, ey: cross(N, ex) };
}

/** The sphere's map: (u, v, t) mm from the point → a world point; t along the outward normal. */
export function sphereMap(c, r, fr) {
  return {
    at(u, v, t = 0) {
      const rho = Math.hypot(u, v), a = rho / r;
      const dir = rho > 1e-12 ? add(mul(fr.ex, u / rho), mul(fr.ey, v / rho)) : fr.ex;
      return add(c, mul(add(mul(fr.N, Math.cos(a)), mul(dir, Math.sin(a))), r + t));
    },
  };
}
/** The largest stretch across a pattern (loops of [u, v]): the angle at the centre of the farthest point and the circle-ways shrink in percent (0 at the point). */
export function sphereStretch(loops, r) {
  let rho = 0;
  for (const l of loops) for (const [u, v] of l) rho = Math.max(rho, Math.hypot(u, v));
  const a = rho / r;
  return { reach: a, pct: a > 1e-12 ? (1 - Math.sin(a) / a) * 100 : 0 };
}

/** Where a point sits on a torus: { theta, psi, rho0 (the ring radius at that tube angle), q (unit, from the axis to the tube centre) }. */
export function torusSpot(T, p) {
  const d = unit(T.d), { X0, Y0 } = refAxes(d), v = sub(p, T.c), h = dot(v, d), rad = sub(v, mul(d, h)), rr = Math.hypot(...rad);
  const theta = Math.atan2(dot(rad, Y0), dot(rad, X0)), psi = Math.atan2(h, rr - T.R);
  return { theta, psi, rho0: T.R + T.r * Math.cos(psi) };
}
/** The torus map. way 'tube' | 'ring'; sx +1 or -1 (which way the pattern's x runs); at (theta0, psi0). Returns { at(u, v, t), ratio(u, v), reach(loops) }. */
export function torusMap(T, way, theta0, psi0, sx = 1) {
  const d = unit(T.d), { X0, Y0 } = refAxes(d), rho0 = T.R + T.r * Math.cos(psi0);
  const ang = (u, v) => way === 'ring' ? [theta0 + sx * u / rho0, psi0 + sx * v / T.r] : [theta0 - sx * v / rho0, psi0 + sx * u / T.r];
  return {
    rho0,
    angles: ang,
    at(u, v, t = 0) {
      const [th, ps] = ang(u, v), rr = T.r + t;
      const q = add(mul(X0, Math.cos(th)), mul(Y0, Math.sin(th)));
      return add(add(T.c, mul(q, T.R + rr * Math.cos(ps))), mul(d, rr * Math.sin(ps)));
    },
    /** length scale of the direction that is not the kept one, against its value at the middle line (1 = kept). */
    ratio(u, v) { const [, ps] = ang(u, v); return (T.R + T.r * Math.cos(ps)) / rho0; },
  };
}
/** The torus pattern's largest stretch in percent, and how far it runs in each direction (radians) round the ring and round the tube. */
export function torusStretch(T, map, loops) {
  let pct = 0, tha = Infinity, thb = -Infinity, psa = Infinity, psb = -Infinity;
  for (const l of loops) for (const [u, v] of l) {
    pct = Math.max(pct, Math.abs(map.ratio(u, v) - 1) * 100);
    const [th, ps] = map.angles(u, v);
    tha = Math.min(tha, th); thb = Math.max(thb, th); psa = Math.min(psa, ps); psb = Math.max(psb, ps);
  }
  return { pct, ring: thb - tha, tube: psb - psa };
}
/** The tangent of the kept direction at a torus point (to say which way the pattern's x runs). */
export function torusTangent(T, way, theta, psi) {
  const d = unit(T.d), { X0, Y0 } = refAxes(d), q = add(mul(X0, Math.cos(theta)), mul(Y0, Math.sin(theta)));
  return way === 'ring' ? add(mul(X0, -Math.sin(theta)), mul(Y0, Math.cos(theta))) : add(mul(q, -Math.sin(psi)), mul(d, Math.cos(psi)));
}

// ---------------------------------------------------------------- the strip
/** A section segment: { kind: 'line', a: [x, y], b: [x, y], n: [nx, ny] } (travelling a → b, outward normal n, the same all along)
 *  or { kind: 'arc', c: [x, y], r, phi0, dphi (signed, the angle swept in the travelling direction), sigma (+1 convex: normal outward from c) }.
 *  Travelling direction = the normal turned a quarter turn counter-clockwise (about d, e1 x e2 = d): reads left to right when seen from outside with d up. */
export const segLen = (s) => s.kind === 'line' ? Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) : s.r * Math.abs(s.dphi);
export function segPoint(s, x) {   // x: distance along the segment, 0..len (extended past either end along the same line or circle)
  if (s.kind === 'line') { const L = segLen(s) || 1; return { p: [s.a[0] + (s.b[0] - s.a[0]) * x / L, s.a[1] + (s.b[1] - s.a[1]) * x / L], n: s.n }; }
  const ph = s.phi0 + s.sigma * x / s.r;
  return { p: [s.c[0] + s.r * Math.cos(ph), s.c[1] + s.r * Math.sin(ph)], n: [s.sigma * Math.cos(ph), s.sigma * Math.sin(ph)] };
}
export const segStart = (s) => segPoint(s, 0);
export const segEnd = (s) => segPoint(s, segLen(s));

/**
 * The strip map. segs: the chain in travelling order; s0: the strip coordinate of the first segment's start; `sec`: { o, e1, e2, d }.
 * at(s, h, t): strip coordinate s (mm along the chain), h (position along d), t (along the normal). Past the first or last segment the end
 * segment is carried on (a line straight on, an arc round); `inside(s)` says whether s lies on the chain.
 */
export function stripMap(segs, sec) {
  const starts = []; let acc = 0;
  for (const s of segs) { starts.push(acc); acc += segLen(s); }
  const total = acc;
  const pick = (s) => { let i = segs.length - 1; for (let k = 0; k < segs.length; k++) if (s < starts[k] + segLen(segs[k])) { i = k; break; } if (s < 0) i = 0; return i; };
  return {
    total,
    inside: (s) => s >= -1e-9 && s <= total + 1e-9,
    at(s, h, t = 0) {
      const i = pick(s), { p, n } = segPoint(segs[i], s - starts[i]);
      const x = p[0] + n[0] * t, y = p[1] + n[1] * t;
      return add(add(add(sec.o, mul(sec.e1, x)), mul(sec.e2, y)), mul(sec.d, h));
    },
  };
}

/** The section basis for a direction d: e1, e2 with e1 x e2 = d. */
export function sectionBasis(d) { const { X0, Y0 } = refAxes(unit(d)); return { e1: X0, e2: Y0 }; }
