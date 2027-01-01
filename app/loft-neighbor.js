/* SPDX-License-Identifier: Apache-2.0 */
/**
 * loft-neighbor.js — which way a loft leaves a section when it is to run on tangent to the faces beside it (DOM-free).
 *
 * The section lies on edges of the part (the top of a neck). The faces that touch the point, other than a face lying in the
 * section's own plane, give the direction: one face, the direction in its tangent plane square to the section; two faces that meet
 * at a corner, the line their tangent planes share.
 *
 *   tangentAway([topology], point, sectionTangent, sectionNormal, sectionName) → unit vector (either sense)
 *   curvedAway(…, sectionName) → [{ n, bend(d) }] the faces beside the point (MW.1662): each face's unit normal and its normal
 *     curvature vector in the tangent direction d (0 for a plane, from the radii for cylinder, cone, sphere and torus, from the
 *     second derivatives for a free-form face)
 *     MW.1748: also rate(d): how that curvature changes per mm going along d, as a vector along n
 *   bendAway(faces, d1, sectionTangent, sectionName) → the second derivative a surface leaving with d1 needs to take up that
 *     curvature (square to d1's surface, no part along it)
 *   turnAway(faces, d1, d2) → the third derivative it needs to take up the change of curvature as well (MW.1748)
 *     topology = { vertices, edges: [{ c, t }], faces: [{ s, loops }] } as the exact engines write it
 */
import * as V from './vec.js';
import * as C from './nurbs/curve.js';
import * as SU from './nurbs/surface.js';
import { normalSection } from './nurbs/continuity.js';
import { ccCurve, ccSurface } from './kernel-smlib/convert.js';
import { LoftRefuse } from './loft-guided.js';

const TAU = 2 * Math.PI;

/** Distance of p from the piece of the curve the edge uses. */
function edgeDistance(e, p) {
  const c = e.c, [t0, t1] = e.t;
  if (c.kind === 'line') {
    const dd = V.dot(c.d, c.d), t = Math.min(t1, Math.max(t0, V.dot(V.sub(p, c.p), c.d) / dd));
    return V.len(V.sub(p, V.add(c.p, V.mul(c.d, t))));
  }
  if (c.kind === 'circle' || c.kind === 'ellipse') {
    const q = V.sub(p, c.c), at = (t) => V.add(c.c, V.add(V.mul(c.x, c.a * Math.cos(t)), V.mul(c.y, c.b * Math.sin(t))));
    let t = Math.atan2(V.dot(q, c.y) / c.b, V.dot(q, c.x) / c.a);
    t += TAU * Math.ceil((t0 - t) / TAU - 1e-9);
    return Math.min(...(t <= t1 + 1e-9 ? [t] : [t0, t1]).map((u) => V.len(V.sub(p, at(u)))));
  }
  if (c.kind === 'nurbs') return V.len(V.sub(p, C.closestParam(ccCurve(c), p).point));
  return Infinity;
}

/** (u, v) of the surface's point nearest p: a grid, then ever smaller steps round the best (p lies on the face here). Kept per face
 *  record: the normal, the bend and its change are asked for at the same point one after the other. */
const spots = new WeakMap();
function nearestOn(s, sf, p) {
  if (!spots.has(s)) spots.set(s, new Map());
  const at = spots.get(s), key = p.join();
  if (!at.has(key)) at.set(key, nearest(sf, p));
  return at.get(key);
}
function nearest(sf, p) {
  const [ua, ub] = SU.domainU(sf), [va, vb] = SU.domainV(sf), d = (u, v) => V.len(V.sub(SU.point(sf, u, v), p));
  let best = [ua, va, Infinity];
  const put = (u, v) => { const x = Math.min(ub, Math.max(ua, u)), y = Math.min(vb, Math.max(va, v)), l = d(x, y); if (l < best[2]) best = [x, y, l]; };
  for (let i = 0; i <= 32; i++) for (let j = 0; j <= 32; j++) put(ua + ((ub - ua) * i) / 32, va + ((vb - va) * j) / 32);
  const close = () => {
    let hu = (ub - ua) / 32, hv = (vb - va) / 32;
    for (let k = 0; k < 40; k++) {
      const [u, v] = best;
      for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) put(u + i * hu, v + j * hv);
      hu /= 2;
      hv /= 2;
    }
    return best;
  };
  // MW.1748: a face that closes on itself has its seam at both ends of u or v: just beside it the steps may have begun at the wrong one
  const [u0, v0] = best;
  let got = close();
  for (const [u, v] of [[u0 === ua ? ub : u0 === ub ? ua : u0, v0], [u0, v0 === va ? vb : v0 === vb ? va : v0]]) {
    if (got[2] < 1e-9 || (u === u0 && v === v0)) continue;
    best = [u, v, d(u, v)];
    const other = close();
    if (other[2] < got[2]) got = other;
  }
  return got;
}

/** The unit normal of a face's surface at p (either sense), or null when this surface is not read. */
function normalAt(s, p) {
  if (s.kind === 'plane') return V.norm(V.cross(s.x, s.y));
  if (s.kind === 'nurbs') { const sf = ccSurface(s), [u, v] = nearestOn(s, sf, p); return SU.normal(sf, u, v); }
  const q = V.sub(p, s.o);
  if (s.kind === 'sphere') return V.norm(q);
  const z = V.norm(s.z), radial = V.norm(V.sub(q, V.mul(z, V.dot(q, z))));
  if (s.kind === 'cylinder') return radial;
  if (s.kind === 'cone') return V.norm(V.sub(V.mul(radial, Math.cos(s.a)), V.mul(z, Math.sin(s.a))));
  if (s.kind === 'torus') return V.norm(V.sub(q, V.mul(radial, s.R)));
  return null;
}

/** The faces beside the point, other than the one the section itself lies on: [{ n, s }], one per different normal. */
function besideFaces(topologies, point, across, strict) {
  const size = Math.max(1, ...point.map(Math.abs)), tol = 1e-5 * size, found = [];
  for (const tp of topologies || []) {
    for (const face of tp.faces) {
      if (!face.loops.some((L) => L.some((ce) => edgeDistance(tp.edges[Math.abs(ce) - 1], point) <= tol))) continue;
      const n = normalAt(face.s, point);
      if (!n && strict) strict();
      if (!n || Math.abs(V.dot(n, V.norm(across))) > Math.cos(0.01)) continue;   // the face the section itself lies on
      if (!found.some((m) => Math.abs(V.dot(m.n, n)) > Math.cos(0.01))) found.push({ n, s: face.s });
    }
  }
  return found;
}

/** MW.1662: the normal curvature vector (towards the centre of bend, so it does not depend on which way the normal points). */
function bendVector(s, point, n, d) {
  if (s.kind === 'plane') return [0, 0, 0];
  if (s.kind === 'nurbs') { const sf = ccSurface(s), [u, v] = nearestOn(s, sf, point); return V.mul(SU.normal(sf, u, v), SU.normalCurvature(sf, u, v, d)); }
  const q = V.sub(point, s.o);
  if (s.kind === 'sphere') return V.mul(V.norm(q), -1 / V.len(q));
  const z = V.norm(s.z), across = V.sub(q, V.mul(z, V.dot(q, z))), rho = V.len(across), radial = V.norm(across), round = V.cross(z, radial);
  const t = V.dot(d, round) ** 2;
  if (s.kind === 'cylinder') return V.mul(radial, -t / rho);
  if (s.kind === 'cone') return V.mul(n, (-Math.cos(s.a) * t) / rho * Math.sign(V.dot(n, radial) || 1));
  // torus: the tube (radius r) along the meridian, and the turn about the axis
  const tube = V.sub(q, V.mul(radial, s.R)), r = V.len(tube), out = V.norm(tube), m = V.cross(round, out);
  return V.mul(out, -(V.dot(d, m) ** 2 / r + (t * V.dot(out, radial)) / rho));
}

/** MW.1748: how fast the normal curvature in the tangent direction d changes per mm going along d: h'''(0) of the surface's height
 *  h(x) over its tangent plane along d, as a vector along n (a surface F = 0 gives h'' = -F_dd / F_n, h''' = -(F_ddd + 3 F_dn h'') / F_n).
 *  Nothing on a plane, a sphere and a cylinder: half a turn about the normal puts each of them back on itself. null: cannot be read. */
function rateVector(s, point, n, d) {
  if (s.kind === 'nurbs') { const sf = ccSurface(s), [u, v] = nearestOn(s, sf, point), m = SU.normal(sf, u, v), r = normalSection(sf, u, v, m, d); return r && V.mul(m, r.dk); }
  if (s.kind !== 'cone' && s.kind !== 'torus') return [0, 0, 0];
  const q = V.sub(point, s.o), z = V.norm(s.z), flat = (x) => V.sub(x, V.mul(z, V.dot(x, z))), Q = flat(q), D = flat(d), M = flat(n), rho = V.len(Q);
  let Fn, Fdd, Fdn, Fddd = 0;
  if (s.kind === 'cone') {   // F = rho^2 - (R + T z)^2, and R + T z is rho at the point
    const T = Math.tan(s.a), dz = V.dot(d, z), nz = V.dot(n, z);
    Fn = 2 * (V.dot(Q, M) - rho * T * nz); Fdd = 2 * (V.dot(D, D) - T * T * dz * dz); Fdn = 2 * (V.dot(D, M) - T * T * dz * nz);
  } else {   // F = G^2 - 4 R^2 rho^2 with G = |q|^2 + R^2 - r^2, and G is 2 R rho at the point
    const G = 2 * s.R * rho, Gd = 2 * V.dot(q, d), Gn = 2 * V.dot(q, n), f = 4 * s.R * s.R;
    Fn = 2 * G * Gn - 2 * f * V.dot(Q, M); Fdd = 2 * Gd * Gd + 4 * G - 2 * f * V.dot(D, D); Fdn = 2 * Gd * Gn - 2 * f * V.dot(D, M); Fddd = 12 * Gd;
  }
  return V.mul(n, -(Fddd - (3 * Fdn * Fdd) / Fn) / Fn);
}

export function curvedAway(topologies, point, across, name) {
  const faces = besideFaces(topologies, point, across, () => { throw new LoftRefuse('no_curve', { section: name }); });
  if (!faces.length) throw new LoftRefuse('no_face', { section: name });
  const rate = (f, d) => { const r = rateVector(f.s, point, f.n, V.norm(d)); if (!r) throw new LoftRefuse('no_curve', { section: name }); return r; };
  return faces.map((f) => ({ n: f.n, bend: (d) => bendVector(f.s, point, f.n, V.norm(d)), rate: (d) => rate(f, d) }));
}

/** The vector in the plane of a and b (unit, not parallel) with the lengths ka along a and kb along b. */
function between(a, b, ka, kb) {
  const c = V.dot(a, b), det = 1 - c * c;
  return V.add(V.mul(a, (ka - c * kb) / det), V.mul(b, (kb - c * ka) / det));
}

export function bendAway(faces, d1, along, name) {
  const speed2 = V.dot(d1, d1), d = V.norm(d1), a = faces[0];
  if (faces.length === 1) {
    const k = a.bend(d);
    return V.mul(a.n, V.dot(k, a.n) * speed2);
  }
  // two faces meeting at a corner line that runs on into the loft: the second derivative has each face's curvature
  if (V.len(V.cross(V.norm(V.cross(a.n, faces[1].n)), V.norm(along))) < 0.02) throw new LoftRefuse('sharp', { section: name });
  const b = faces[1];
  return V.mul(between(a.n, b.n, V.dot(a.bend(d), a.n), V.dot(b.bend(d), b.n)), speed2);
}

/** MW.1748: the line that leaves with d1 and d2 stays on the face to the third order: its height over the tangent plane is k x² / 2 +
 *  II(d, m) x y + k' x³ / 6 there, with x = |d1| t + (d2 · d) t² / 2 along d and y = (d2 · m) t² / 2 along m = n × d. Where two
 *  faces meet, d2 goes sideways over each of them, and the line stays on both. */
export function turnAway(faces, d1, d2) {
  const speed = V.len(d1), d = V.norm(d1);
  const height = (f) => {
    const II = (x) => V.dot(f.bend(x), f.n), m = V.cross(f.n, d), twist = II(V.add(d, m)) - (II(d) + II(m)) / 2;
    return V.dot(f.rate(d), f.n) * speed ** 3 + 3 * speed * (II(d) * V.dot(d2, d) + twist * V.dot(d2, m));
  };
  return faces.length === 1 ? V.mul(faces[0].n, height(faces[0])) : between(faces[0].n, faces[1].n, height(faces[0]), height(faces[1]));
}

export function tangentAway(topologies, point, along, across, name) {
  const found = besideFaces(topologies, point, across).map((f) => f.n);
  if (!found.length) throw new LoftRefuse('no_face', { section: name });
  const d = found.length > 1 ? V.cross(found[0], found[1]) : V.cross(found[0], along);
  if (!(V.len(d) > 1e-9)) throw new LoftRefuse('no_face', { section: name });
  return V.norm(d);
}
