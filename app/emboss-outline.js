/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: identifiers and maths only; messages go through t() in the emboss mesh files. */
/**
 * emboss-outline.js — MW.1510: the real outline of a turned face in the pattern's coordinates, and the map of a wall with a curved outline
 * (DOM-free, 64-bit maths; Node tests read it).
 *
 * A face's boundary loops (3D, the outer one counter-clockwise seen from outside, holes clockwise) are read in the face's own parameters (a, s):
 * a the angle round the axis (counted the way the pattern's x runs), s the distance along the surface line. a is unwrapped point to point, so a
 * seam does not break a loop. A loop that goes all the way round (a rim) is not a closed polygon there: it bounds a half band, on the side the
 * face lies (to the left of the direction of travel). A loop that closes keeps the pattern inside when it runs counter-clockwise and outside when
 * it runs clockwise (a hole). The result is a list of polygons to intersect with (`and`) and to take away (`sub`), in pattern coordinates.
 */
import { refAxes } from './emboss.js';

const TAU = 2 * Math.PI;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const signedArea = (l) => { let s = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) s += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return s / 2; };

/** The value nearest `near` that differs from x by whole periods. */
const nearest = (x, near, per) => (per ? x - per * Math.round((x - near) / per) : x);

/**
 * o: { loops: [[[x, y, z]]], param(p) → [a, s], aPer (2π, or null when a does not repeat), sPer (null, or the period of s on a torus),
 *      aScale (mm per unit of a, to cut long edges), toXY(a, s) → [x, y], box: { a0, a1, s0, s1 } (the parameters the pattern covers),
 *      clampA: [lo, hi] | null, sFloor (s never goes below it) | undefined }
 * → { and: [polygon], sub: [polygon], rims (loops that go all round), holes (closed loops that cut away) }, or null when a loop cannot be read.
 */
export function outlineRegion(o) {
  const { loops, param, aPer = TAU, sPer = null, aScale = 1, toXY, box, clampA = null } = o;
  const aPad = 1 + (box.a1 - box.a0), sPad = 10 + (box.s1 - box.s0);
  const read = [];
  let aLo = box.a0, aHi = box.a1, sLo = box.s0, sHi = box.s1;
  for (const loop of loops) {
    if (loop.length < 3) continue;
    const pts = [];
    let prev = null;
    for (const p of loop) {
      const q = param(p);
      if (!q || !Number.isFinite(q[0]) || !Number.isFinite(q[1])) return null;
      const r = prev ? [nearest(q[0], prev[0], aPer), nearest(q[1], prev[1], sPer)] : [q[0], q[1]];
      pts.push(r); prev = r;
    }
    const end = [nearest(pts[0][0], prev[0], aPer), nearest(pts[0][1], prev[1], sPer)];
    const wa = aPer ? Math.round((end[0] - pts[0][0]) / aPer) : 0, ws = sPer ? Math.round((end[1] - pts[0][1]) / sPer) : 0;
    if (Math.abs(wa) > 1 || Math.abs(ws) > 1 || (wa && ws)) return null;
    for (const [a, s] of pts) { sLo = Math.min(sLo, s); sHi = Math.max(sHi, s); aLo = Math.min(aLo, a); aHi = Math.max(aHi, a); }
    read.push({ pts, end, wa, ws });
  }
  const and = [], cut = [];
  let rims = 0, holes = 0;
  const farS = [o.sFloor !== undefined ? o.sFloor : sLo - sPad, sHi + sPad], farA = [aLo - aPad, aHi + aPad];
  // long edges cut up: what is a straight line in (a, s) is a curve on a cone's flat pattern
  const dense = (poly) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      // (where toXY is a straight map an edge stays one edge: points along it would only leave slivers in the solid)
      const n = o.curved ? Math.max(1, Math.min(2000, Math.ceil(Math.max(Math.abs(q[0] - p[0]) * aScale, Math.abs(q[1] - p[1])) / 0.5))) : 1;
      for (let k = 0; k < n; k++) {
        let a = p[0] + (q[0] - p[0]) * k / n;
        if (clampA) a = Math.max(clampA[0], Math.min(clampA[1], a));
        out.push(toXY(a, p[1] + (q[1] - p[1]) * k / n));
      }
    }
    return out;
  };
  const shifts = (lo, hi, from, to, per) => {
    if (!per) return [0];
    const out = [];
    for (let k = Math.ceil((from - hi) / per); k <= Math.floor((to - lo) / per); k++) out.push(k * per);
    return out;
  };
  // a rim's polyline, repeated along the way it runs (coordinate c) to cover the pattern, as a rising line
  const run = (l) => {
    const c = l.wa ? 0 : 1, per = l.wa ? aPer : sPer, dir = l.wa || l.ws;
    const lo = Math.min(...l.pts.map((p) => p[c])), hi = Math.max(...l.pts.map((p) => p[c]));
    const from = (c === 0 ? box.a0 : box.s0) - per, to = (c === 0 ? box.a1 : box.s1) + per;
    const ks = [];
    for (let k = Math.floor((from - hi) / per); k <= Math.ceil((to - lo) / per); k++) ks.push(k);
    if (dir < 0) ks.reverse();
    const line = [];
    for (const k of ks) for (const p of l.pts) line.push(c === 0 ? [p[0] + k * per, p[1]] : [p[0], p[1] + k * per]);
    if (dir < 0) line.reverse();
    // the face lies to the left of the way the loop runs: `lower` = the face is at larger values of the other coordinate
    return { c, line, lower: c === 0 ? dir > 0 : dir < 0, mean: l.pts.reduce((x, p) => x + p[1 - c], 0) / l.pts.length };
  };
  const wound = read.filter((l) => l.wa || l.ws).map(run);
  rims = wound.length;
  if (wound.length && (wound[0].c === 1 ? aPer : sPer)) {
    // a torus: the other coordinate repeats too, so a half band means nothing: the two rims bound one strip, repeated round
    const c = wound[0].c, per = c === 1 ? aPer : sPer, L = wound.find((r) => r.lower), U = wound.find((r) => !r.lower);
    if (wound.length !== 2 || !L || !U || U.c !== c) return null;
    const gap = (((U.mean - L.mean) % per) + per) % per, k = gap - (U.mean - L.mean);
    const shift = (p, d) => (c === 0 ? [p[0], p[1] + d] : [p[0] + d, p[1]]);
    and.push([-1, 0, 1].map((n) => dense([...L.line.map((p) => shift(p, n * per)), ...[...U.line].reverse().map((p) => shift(p, k + n * per))])));
  } else {
    for (const r of wound) {
      const { c, line } = r, a = line[0], z = line[line.length - 1];
      const far = c === 0 ? farS[r.lower ? 1 : 0] : farA[r.lower ? 1 : 0];
      and.push([dense(c === 0 ? [...line, [z[0], far], [a[0], far]] : [...line, [far, z[1]], [far, a[1]]])]);
    }
  }
  for (const l of read) {
    if (!(l.wa || l.ws)) {
      const xy = dense(l.pts), area = signedArea(xy);
      if (Math.abs(area) < 1e-4) continue;   // a needle left by a boolean
      const as = l.pts.map((p) => p[0]), ss = l.pts.map((p) => p[1]);
      const copies = [];
      for (const da of shifts(Math.min(...as), Math.max(...as), box.a0 - 0.1, box.a1 + 0.1, aPer)) {
        for (const ds of shifts(Math.min(...ss), Math.max(...ss), box.s0 - 1, box.s1 + 1, sPer)) copies.push(da || ds ? dense(l.pts.map(([a, s]) => [a + da, s + ds])) : xy);
      }
      if (area > 0) and.push(copies.length ? copies : [xy]);
      else { holes++; cut.push(...copies); }
    }
  }
  return { and, sub: cut, rims, holes };
}

/** The region as a CrossSection, the pattern's loops cut to it. `delta` grows (+) or shrinks (−) the face first. */
export function cutToOutline(M, T, pattern, region, delta = 0) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of pattern) for (const [x, y] of l) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const g = 5;
  let face = T(new M.CrossSection([[[x0 - g, y0 - g], [x1 + g, y0 - g], [x1 + g, y1 + g], [x0 - g, y1 + g]]], 'NonZero'));
  for (const set of region.and) face = T(face.intersect(T(new M.CrossSection(set.map((p) => (signedArea(p) < 0 ? [...p].reverse() : p)), 'NonZero'))));
  if (region.sub.length) face = T(face.subtract(T(new M.CrossSection(region.sub.map((p) => (signedArea(p) < 0 ? [...p].reverse() : p)), 'NonZero'))));
  if (delta) face = T(face.offset(delta, 'Miter', 2));
  return T(T(T(new M.CrossSection(pattern, 'EvenOdd')).intersect(face)).simplify(0.002));   // no points a rounding step apart
}

/**
 * The meridian of a turned face. pts: [[radius, height]] corners along the axis (o, d). Returns it running towards +d, with
 *   length, at(s) → { r, h, nr, nh } (the point s mm along it and the unit normal away from the axis; past an end it runs on straight),
 *   sOf(r, h) → the s of the nearest point.
 */
export function meridian(pts) {
  let q = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-9).map((p) => [p[0], p[1]]);
  if (q.length < 2) return null;
  if (q[q.length - 1][1] < q[0][1]) q = q.reverse();
  const S = [0], N = [];
  for (let i = 1; i < q.length; i++) {
    const tr = q[i][0] - q[i - 1][0], th = q[i][1] - q[i - 1][1], l = Math.hypot(tr, th);
    S.push(S[i - 1] + l); N.push([th / l, -tr / l]);
  }
  const n = q.length, length = S[n - 1];
  const vn = q.map((_, i) => { const a = N[Math.max(0, i - 1)], b = N[Math.min(N.length - 1, i)], x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
  return {
    pts: q, length,
    at(s) {
      let lo = 0, hi = n - 2;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m] <= s) lo = m; else hi = m - 1; }
      const i = lo, l = S[i + 1] - S[i], u = (s - S[i]) / l;
      const r = q[i][0] + (q[i + 1][0] - q[i][0]) * u, h = q[i][1] + (q[i + 1][1] - q[i][1]) * u;
      if (s < 0 || s > length) return { r, h, nr: N[i][0], nh: N[i][1] };
      const x = vn[i][0] + (vn[i + 1][0] - vn[i][0]) * u, y = vn[i][1] + (vn[i + 1][1] - vn[i][1]) * u, m = Math.hypot(x, y) || 1;
      return { r, h, nr: x / m, nh: y / m };
    },
    sOf(r, h) {
      let best = Infinity, at = 0;
      for (let i = 0; i + 1 < n; i++) {
        const dr = q[i + 1][0] - q[i][0], dh = q[i + 1][1] - q[i][1], l2 = dr * dr + dh * dh;
        let u = ((r - q[i][0]) * dr + (h - q[i][1]) * dh) / l2;
        if (i > 0) u = Math.max(0, u);
        if (i < n - 2) u = Math.min(1, u);
        const d = Math.hypot(r - q[i][0] - u * dr, h - q[i][1] - u * dh);
        if (d < best) { best = d; at = S[i] + u * Math.sqrt(l2); }
      }
      return at;
    },
  };
}

/**
 * The wrap of any turned wall. o, d: the axis; m: meridian(); sigma +1 when the material is inside the face; th0 (radians) and s0 the placement
 * point; rRef the radius the pattern's x keeps its length at. at(u, v, t) → [x, y, z]; param(p) → [a (angle from th0, the way u runs), s − s0].
 */
export function turnedMap(axis, m, sigma, th0, s0, rRef) {
  const o = axis.o, d = unit(axis.d), { X0, Y0 } = refAxes(d);
  const radial = (th) => add(mul(X0, Math.cos(th)), mul(Y0, Math.sin(th)));
  const rh = (p) => { const v = sub(p, o), h = dot(v, d), rad = sub(v, mul(d, h)); return { r: Math.hypot(...rad), h, th: Math.atan2(dot(rad, Y0), dot(rad, X0)) }; };
  return {
    rh,
    at(u, v, t = 0) {
      const k = m.at(s0 + v), th = th0 + sigma * u / rRef, rad = radial(th);
      return add(add(o, mul(d, k.h + sigma * t * k.nh)), mul(rad, k.r + sigma * t * k.nr));
    },
    param(p) {
      const q = rh(p), x = sigma * (q.th - th0);
      return [x - TAU * Math.round(x / TAU), m.sOf(q.r, q.h) - s0];
    },
  };
}
