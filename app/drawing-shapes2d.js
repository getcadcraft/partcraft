/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-shapes2d.js (0.14 MW.193): the flat geometry of a stepped cutting line and of a broken-out window drawn as a
 * rectangle or an outline. DOM-free, no imports, 64-bit floats. Points are view coordinates (mm) as [u, v].
 *
 * A stepped line has 2k points (k >= 2): legs (0,1), (2,3) … all running the same way, joined by steps (1,2), (3,4) …
 * square to them. A window is shape 'rect' (pts = two opposite corners) or 'outline' (pts = the corners, smooth? = a
 * closed curve through them); the circle of before has no shape.
 */

export const MAX_STEP_POINTS = 20;      // ten legs
export const MAX_OUTLINE_POINTS = 60;
export const SMOOTH_STEPS = 12;         // straight pieces for each span of a smooth outline
const SQUARE_TOL = 0.01;                // mm: the points are stored to three decimals

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const unit = (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];

export const isStepped = (line) => Array.isArray(line) && line.length >= 4;

/** True when the points make a stepped line: legs parallel and running on, steps square and not of no length. */
export function steppedOk(line) {
  if (!Array.isArray(line) || line.length < 4 || line.length > MAX_STEP_POINTS || line.length % 2) return false;
  const e = unit(sub(line[1], line[0]));
  for (let i = 0; i + 1 < line.length; i++) {
    const d = sub(line[i + 1], line[i]);
    if (i % 2) { if (!(Math.abs(dot(d, e)) <= SQUARE_TOL && Math.abs(cross(e, d)) > SQUARE_TOL)) return false; }
    else if (!(dot(d, e) > SQUARE_TOL && Math.abs(cross(e, d)) <= SQUARE_TOL)) return false;
  }
  return true;
}

/**
 * Where the next click of a stepped line goes: the leg ends are moved onto the line through the leg's start that runs like
 * the first leg, the step ends onto the line square to it. pts = the points so far (2 or more). → { p, moved: distance }
 */
export function snapStep(pts, p) {
  const e = unit(sub(pts[1], pts[0])), n = [-e[1], e[0]];
  const from = pts[pts.length - 1];
  const along = pts.length % 2 ? e : n;   // an odd number placed: the next ends a leg
  const k = dot(sub(p, from), along);
  const q = [from[0] + along[0] * k, from[1] + along[1] * k];
  return { p: q, moved: Math.hypot(q[0] - p[0], q[1] - p[1]), back: pts.length % 2 === 1 && k <= SQUARE_TOL };
}

/** A closed centripetal Catmull-Rom curve through the points, as a polygon. */
function smoothClosed(pts, steps = SMOOTH_STEPS) {
  const n = pts.length, out = [];
  const lerp = (a, b, ta, tb, t) => { const k = (t - ta) / (tb - ta); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  for (let i = 0; i < n; i++) {
    const P = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
    const T = [0];
    for (let k = 1; k < 4; k++) T.push(T[k - 1] + Math.max(1e-9, Math.sqrt(Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]))));
    for (let s = 0; s < steps; s++) {
      const t = T[1] + (T[2] - T[1]) * s / steps;
      const A = [0, 1, 2].map((k) => lerp(P[k], P[k + 1], T[k], T[k + 1], t));
      const B = [lerp(A[0], A[1], T[0], T[2], t), lerp(A[1], A[2], T[1], T[3], t)];
      out.push(s ? lerp(B[0], B[1], T[1], T[2], t) : [...P[1]]);
    }
  }
  return out;
}

export const polyArea = (poly) => poly.reduce((s, p, i) => s + cross(p, poly[(i + 1) % poly.length]), 0) / 2;

/** The window of a broken-out section b as a counter-clockwise polygon, or null for the round one. */
export function outlinePoly(b) {
  if (!b?.shape || b.shape === 'circle') return null;
  if (b.shape === 'rect') {
    const [a, c] = b.pts;
    const u0 = Math.min(a[0], c[0]), u1 = Math.max(a[0], c[0]), v0 = Math.min(a[1], c[1]), v1 = Math.max(a[1], c[1]);
    return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  }
  const poly = b.smooth ? smoothClosed(b.pts) : b.pts.map((p) => [...p]);
  return polyArea(poly) < 0 ? poly.reverse() : poly;
}

const onSeg = (a, b, p) => Math.abs(cross(sub(b, a), sub(p, a))) <= 1e-9 * Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]))
  && dot(sub(p, a), sub(p, b)) <= 1e-9;
const meet = (a, b, c, d) => {
  const s = (p, q, r) => Math.sign(cross(sub(q, p), sub(r, p)));
  const s1 = s(a, b, c), s2 = s(a, b, d), s3 = s(c, d, a), s4 = s(c, d, b);
  if (s1 * s2 < 0 && s3 * s4 < 0) return true;
  return onSeg(a, b, c) || onSeg(a, b, d) || onSeg(c, d, a) || onSeg(c, d, b);
};

/** True when a closed polygon crosses or touches itself, or encloses nothing. */
export function selfCrossing(poly) {
  const n = poly.length;
  if (n < 3 || !(Math.abs(polyArea(poly)) > 1e-6)) return true;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (meet(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n])) return true;
    }
  }
  return false;
}

/** A window's middle and the radius round it (kept with it, so an older reader opens a round window over the same place). */
export function windowRound(b) {
  const poly = outlinePoly(b);
  const us = poly.map((p) => p[0]), vs = poly.map((p) => p[1]);
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
  const r3 = (x) => Math.round(x * 1000) / 1000;
  return { at: [r3((u0 + u1) / 2), r3((v0 + v1) / 2)], r: r3(Math.hypot(u1 - u0, v1 - v0) / 2), size: [r3(u1 - u0), r3(v1 - v0)] };
}

/** Well inside the polygon: inside, and further than tol from its boundary. */
export function insidePoly(poly, x, y, tol) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    const k = L > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0;
    if (Math.hypot(x - a[0] - dx * k, y - a[1] - dy * k) <= tol) return false;
    if ((a[1] > y) !== (b[1] > y) && x < a[0] + dx * (y - a[1]) / dy) inside = !inside;
  }
  return inside;
}

/** Segments [u1,v1,u2,v2] cut where they cross the polygon; kept: the pieces inside it (inside = true) or the rest. */
export function clipToPoly(segs, poly, inside = true) {
  const size = Math.max(...poly.map((p) => Math.abs(p[0] - poly[0][0]) + Math.abs(p[1] - poly[0][1])), 1e-6);
  const tol = 2e-4 * size;
  const out = [];
  for (const s of segs) {
    const dx = s[2] - s[0], dy = s[3] - s[1];
    if (!(dx * dx + dy * dy > 1e-24)) continue;
    const ts = [0, 1];
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[j], ex = poly[i][0] - a[0], ey = poly[i][1] - a[1], den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((a[0] - s[0]) * ey - (a[1] - s[1]) * ex) / den, k = ((a[0] - s[0]) * dy - (a[1] - s[1]) * dx) / den;
      if (t > 1e-9 && t < 1 - 1e-9 && k >= -1e-9 && k <= 1 + 1e-9) ts.push(t);
    }
    ts.sort((a, b) => a - b);
    let from = null, to = null;
    const flush = () => { if (from !== null && to - from > 1e-9) out.push([s[0] + dx * from, s[1] + dy * from, s[0] + dx * to, s[1] + dy * to]); from = null; };
    for (let i = 0; i + 1 < ts.length; i++) {
      const m = (ts[i] + ts[i + 1]) / 2;
      if (insidePoly(poly, s[0] + dx * m, s[1] + dy * m, tol) === inside) { if (from === null) from = ts[i]; to = ts[i + 1]; } else flush();
    }
    flush();
  }
  return out;
}

/**
 * The outline of a stepped section's cut faces with the two edges where pieces touch taken out: along each step the
 * outline runs one way for one piece and the other way for the next, so what both cover cancels and only the edge of
 * material on one side stays. (The solid union of the pieces does not always join two faces that only touch.)
 */
export function joinAtSteps(segs, { axis, at }, tol) {
  const across = [-axis[1], axis[0]];
  const along = (u, v) => u * across[0] + v * across[1];
  let rest = segs;
  for (const c of at) {
    const on = [], off = [];
    for (const s of rest) (Math.abs(s[0] * axis[0] + s[1] * axis[1] - c) <= tol && Math.abs(s[2] * axis[0] + s[3] * axis[1] - c) <= tol ? on : off).push(s);
    if (!on.length) continue;
    const ends = on.flatMap((s) => [along(s[0], s[1]), along(s[2], s[3])]).sort((a, b) => a - b);
    const marks = ends.filter((t, i) => !i || t - ends[i - 1] > tol);
    let run = null;
    const flush = () => {
      if (run) {
        const [a, b] = run.way > 0 ? [run.from, run.to] : [run.to, run.from];
        off.push([axis[0] * c + across[0] * a, axis[1] * c + across[1] * a, axis[0] * c + across[0] * b, axis[1] * c + across[1] * b]);
      }
      run = null;
    };
    for (let i = 0; i + 1 < marks.length; i++) {
      const mid = (marks[i] + marks[i + 1]) / 2;
      let way = 0;
      for (const s of on) {
        const p = along(s[0], s[1]), q = along(s[2], s[3]);
        if (mid > Math.min(p, q) && mid < Math.max(p, q)) way += Math.sign(q - p);
      }
      if (!way) { flush(); continue; }
      if (run && Math.sign(way) === run.way) run.to = marks[i + 1]; else { flush(); run = { way: Math.sign(way), from: marks[i], to: marks[i + 1] }; }
    }
    flush();
    rest = off;
  }
  return rest;
}

/** Segments without those lying along a step of a stepped section: dot([u,v], axis) equal to one of `at`. */
export function dropStepLines(segs, { axis, at }, tol) {
  return segs.filter((s) => !at.some((c) => Math.abs(s[0] * axis[0] + s[1] * axis[1] - c) <= tol && Math.abs(s[2] * axis[0] + s[3] * axis[1] - c) <= tol));
}
