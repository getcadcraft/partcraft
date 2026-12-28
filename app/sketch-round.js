/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-round.js — 0.16 MW.1526: a sketch on a cylinder or a cone, drawn on the face laid flat and shown wrapped (DOM-free).
 *
 *   plane { kind: 'round', feature, face: FaceRef, angle (° round the axis: where the flat view's origin sits), shift (mm along the axis or
 *           the slant from the middle of the face), flip (half a turn in the surface) }
 *
 * The flat view's x runs round the face and y along it (cylinder: arc length and axis; cone: the developed pattern round the apex), lengths
 * kept: the same map an Emboss wraps with (emboss.js wrapMap), so what is drawn is where it is cut.
 *   measureRound(face, triangles, vert) → the face's shape and extent
 *   roundFrame(geom, place, name)       → the tangent frame at the origin { o, x, y, n, round }
 *   roundMap(round)                     → { at(u, v, t), normal(u, v), angleOf(u, v), toFlat(p) }
 *   roundOutline(round)                 → the unrolled outline and seam of the face, flat
 *   wrapPolyline(map, points)           → a flat polyline on the face, subdivided (chord error under 0.01 mm)
 */
import * as V from './vec.js';
import { wrapMap, refAxes, angleGap, upFlip } from './emboss.js';

const TAU = 2 * Math.PI;
export const CHORD = 0.01;   // mm: how far a shown curve may stand off the true wrapped one
const wrapPi = (a) => a - TAU * Math.round(a / TAU);

/** The extent of a cylinder or cone face (face record: type, axis, r or k; tris: its triangle numbers; vert(ti, k) → point), or null. */
export function measureRound(fc, tris, vert) {
  if (!fc || (fc.type !== 'cylinder' && fc.type !== 'cone') || !tris.length) return null;
  const o = fc.axis.o, d = V.norm(fc.axis.d), cone = fc.type === 'cone';
  const k = cone ? (fc.surf?.k ?? fc.k) : 0, sn = cone ? k / Math.sqrt(1 + k * k) : 1, cs = cone ? 1 / Math.sqrt(1 + k * k) : 1;
  const { X0, Y0 } = refAxes(d);
  let h0 = Infinity, h1 = -Infinity, out = 0;
  const angs = [];
  for (const ti of tris) {
    const q = [0, 1, 2].map((kk) => vert(ti, kk));
    for (const p of q) {
      const v = V.sub(p, o), h = V.dot(v, d);
      h0 = Math.min(h0, h); h1 = Math.max(h1, h);
      angs.push(Math.atan2(V.dot(v, Y0), V.dot(v, X0)));
    }
    const c = V.mul(V.add(V.add(q[0], q[1]), q[2]), 1 / 3), nr = V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0]));
    const v = V.sub(c, o), rad = V.sub(v, V.mul(d, V.dot(v, d)));
    out += V.dot(nr, rad) / Math.max(1e-30, V.len(rad));
  }
  if (!(h1 > h0)) return null;
  const gp = angleGap(angs), arc = gp.gap > 3 * gp.median + 1e-6 && gp.gap > 0.2 ? { start: gp.start, span: TAU - gp.gap } : null;
  return { type: fc.type, o: [...o], d, r: cone ? null : fc.r, k: cone ? k : null, sn, sigma: out > 0 ? 1 : -1,
    h0, h1, sA: cone ? h0 / cs : h0, sB: cone ? h1 / cs : h1, arc };   // the surface line's range: axial, or from the apex
}

const shapeOf = (g) => (g.type === 'cone' ? { type: 'cone', axis: { o: g.o, d: g.d }, k: g.k } : { type: 'cylinder', axis: { o: g.o, d: g.d }, r: g.r });

/**
 * A cylinder's axis has no sense of its own, and two kernels may give it either way: the place's angle is measured about the one whose first
 * component that counts is positive. (A cone's axis runs from the apex and needs no such rule.)
 */
export function steady(geom) {
  if (!geom || geom.type !== 'cylinder' || !(geom.d.find((x) => Math.abs(x) > 1e-6) < 0)) return geom;
  return { ...geom, d: geom.d.map((x) => 0 - x), h0: -geom.h1, h1: -geom.h0, sA: -geom.sB, sB: -geom.sA, arc: geom.arc ? { start: -(geom.arc.start + geom.arc.span), span: geom.arc.span } : null };
}

/** A face record for measureRound from the triangles alone and the axis line: an exact kernel's cone names no apex, so radius and apex are fitted. */
export function fitRound(type, axis, tris, vert) {
  if ((type !== 'cylinder' && type !== 'cone') || !axis || !tris.length) return null;
  let d = V.norm(axis.d), n = 0, sz = 0, sr = 0, szz = 0, szr = 0;
  for (const ti of tris) for (let k = 0; k < 3; k++) {
    const v = V.sub(vert(ti, k), axis.o), z = V.dot(v, d), r = V.len(V.sub(v, V.mul(d, z)));
    n++; sz += z; sr += r; szz += z * z; szr += z * r;
  }
  if (type === 'cylinder') return { type, axis: { o: [...axis.o], d }, r: sr / n };
  const det = n * szz - sz * sz;
  if (!(Math.abs(det) > 1e-18)) return null;
  let slope = (n * szr - sz * sr) / det;
  const r0 = (sr - slope * sz) / n, apex = V.add(axis.o, V.mul(d, -r0 / slope));
  if (!(Math.abs(slope) > 1e-9)) return null;
  if (slope < 0) { d = d.map((x) => 0 - x); slope = -slope; }
  return { type, axis: { o: apex, d }, k: slope };
}

/** The frame of a round sketch place: the tangent frame at the flat view's origin, with the map in `round` (plain data). */
export function roundFrame(measured, place, faceName = '') {
  const geom = steady(measured);
  const flip = upFlip(geom.d) !== (place.flip === true);
  const s0 = (geom.sA + geom.sB) / 2 + (place.shift || 0), th0 = (place.angle || 0) * Math.PI / 180;
  const round = { type: geom.type, o: geom.o, d: geom.d, r: geom.r, k: geom.k, sn: geom.sn, sigma: geom.sigma, th0, s0, flip, sA: geom.sA, sB: geom.sB, arc: geom.arc, face: faceName };
  const map = roundMap(round), o = map.at(0, 0, 0), n = V.norm(map.normal(0, 0)), h = 1e-4;
  let y = V.sub(map.at(0, h, 0), map.at(0, -h, 0));
  y = V.norm(V.sub(y, V.mul(n, V.dot(y, n))));
  return { o, x: V.cross(y, n), y, n, round };
}

/** The map of a round frame, both ways: flat (u, v) → point and normal on the face, and a point of the face → (u, v). */
export function roundMap(round) {
  const w = wrapMap(shapeOf(round), round.sigma, round.th0, round.s0, round.flip);
  const M = round.mirrored ? (p) => [-p[0], p[1], p[2]] : (p) => p;   // the opposite hand of a part (mirror-build.js)
  const f = round.flip ? -1 : 1, d = V.norm(round.d), { X0, Y0 } = refAxes(d);
  return {
    at: (u, v, t = 0) => M(w.at(u, v, t)),
    normal: (u, v) => M(w.normal(u, v)),
    angleOf: (u, v) => w.angleOf(u, v),
    toFlat(p) {
      const q = V.sub(M(p), round.o), h = V.dot(q, d), th = wrapPi(Math.atan2(V.dot(q, Y0), V.dot(q, X0)) - round.th0) * round.sigma;
      if (round.type === 'cylinder') return [f * th * round.r, f * (h - round.s0)];
      const rho = h * Math.sqrt(1 + round.k * round.k), phi = th * round.sn;
      return [f * rho * Math.sin(phi), f * (rho * Math.cos(phi) - round.s0)];
    },
  };
}

/**
 * The face laid flat: { loops: [closed polylines], seams: [[a, b]], info }.
 * Cylinder: a rectangle, info { width, height }. Cone: a ring sector round the apex, info { inner, outer (radii), angle (°), apex: [x, y] }.
 * A face that is all of a turn has a seam where it was cut open (opposite the origin); a part turn has only its own edges.
 */
export function roundOutline(round) {
  const f = round.flip ? -1 : 1, F = (x, y) => [f * x, f * y], seams = [];
  const mid = round.arc ? round.sigma * wrapPi(round.arc.start + round.arc.span / 2 - round.th0) : 0;
  const span = round.arc ? round.arc.span : TAU;
  if (round.type === 'cylinder') {
    const x0 = (mid - span / 2) * round.r, x1 = (mid + span / 2) * round.r, y0 = round.sA - round.s0, y1 = round.sB - round.s0;
    const loop = [F(x0, y0), F(x1, y0), F(x1, y1), F(x0, y1)];
    if (!round.arc) seams.push([F(x0, y0), F(x0, y1)], [F(x1, y0), F(x1, y1)]);
    return { loops: [[...loop, loop[0]]], seams, info: { width: x1 - x0, height: y1 - y0 } };
  }
  const a0 = (mid - span / 2) * round.sn, a1 = (mid + span / 2) * round.sn, inner = Math.max(0, round.sA), outer = round.sB;
  const at = (rho, a) => F(rho * Math.sin(a), rho * Math.cos(a) - round.s0);
  const steps = (rho) => Math.max(8, Math.ceil((a1 - a0) / (2 * Math.acos(1 - Math.min(1, CHORD / Math.max(rho, CHORD))))));
  const arc = (rho, from, to) => { const n = steps(rho); return Array.from({ length: n + 1 }, (_, i) => at(rho, from + (to - from) * i / n)); };
  const loop = [...arc(outer, a0, a1), ...(inner > 1e-9 ? arc(inner, a1, a0) : [at(0, 0)])];
  if (!round.arc) seams.push([at(inner, a0), at(outer, a0)], [at(inner, a1), at(outer, a1)]);
  return { loops: [[...loop, loop[0]]], seams, info: { inner, outer, angle: (a1 - a0) * 180 / Math.PI, apex: F(0, -round.s0) } };
}

/** Points of a flat circle or arc close enough that the flat chords stay within half of CHORD. */
export function arcSteps(r, sweep = TAU) {
  return Math.max(8, Math.ceil(sweep / (2 * Math.acos(1 - Math.min(1, CHORD / 2 / Math.max(r, CHORD))))));
}

/** A flat polyline laid on the face: each segment halved until the straight chord stands within CHORD (half of it) of the wrapped curve. */
export function wrapPolyline(map, pts, tol = CHORD / 2) {
  if (!pts.length) return [];
  const out = [map.at(pts[0][0], pts[0][1], 0)];
  const off = (p, a, b) => {
    const ab = V.sub(b, a), l2 = V.dot(ab, ab), s = l2 > 0 ? Math.max(0, Math.min(1, V.dot(V.sub(p, a), ab) / l2)) : 0;
    return V.len(V.sub(p, V.add(a, V.mul(ab, s))));
  };
  const seg = (a, b, A, B, depth) => {
    const at = (s) => { const u = a[0] + (b[0] - a[0]) * s, v = a[1] + (b[1] - a[1]) * s; return { uv: [u, v], p: map.at(u, v, 0) }; };
    const m = at(0.5), turn = Math.abs(wrapPi(map.angleOf(...b) - map.angleOf(...m.uv))) + Math.abs(wrapPi(map.angleOf(...m.uv) - map.angleOf(...a)));
    if (depth < 18 && (turn > 0.5 || off(m.p, A, B) > tol || off(at(0.25).p, A, B) > tol || off(at(0.75).p, A, B) > tol)) {
      seg(a, m.uv, A, m.p, depth + 1); seg(m.uv, b, m.p, B, depth + 1);
    } else out.push(B);
  };
  for (let i = 1; i < pts.length; i++) seg(pts[i - 1], pts[i], out[out.length - 1], map.at(pts[i][0], pts[i][1], 0), 0);
  return out;
}

export const isRoundSketch = (f) => f?.type === 'sketch' && f.plane?.kind === 'round';
export const usesRoundSketch = (part) => part.features.some(isRoundSketch);
