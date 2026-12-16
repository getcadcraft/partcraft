/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-cross.js (0.15 MW.752): removed and revolved cross-sections. A section view with `cross: 'removed' | 'revolved'`
 * shows only the shape on the cutting plane. It is cut by the ordinary section (drawing-views.js recipeOf, carried out by
 * drawing.js or brep-draw.js); this file picks the outlines the drawn line reaches and says where a revolved one lies on
 * its parent view. DOM-free.
 *
 * MW.803: stepped and aligned lines too. Removed: the cut faces as the whole section places them. Revolved: each leg's
 * shape lies on its own leg; refused where the line bends or steps in solid material, or the two shapes would overlap.
 *
 * A section's view coordinates are its parent's, moved along the sight by the depth (the parent unfolded about the line),
 * so a revolved section is the same picture slid along the sight until its middle lies on the cutting line.
 */
import { loopsOfSegs } from './drawing-cut.js';
import { insidePoly } from './drawing-shapes2d.js';

const pairs = (flat) => { const out = []; for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; };
const sides = (poly) => poly.map((p, i) => { const q = poly[(i + 1) % poly.length]; return [p[0], p[1], q[0], q[1]]; });
const range = (pts, axis) => pts.reduce(([lo, hi], p) => { const k = p[0] * axis[0] + p[1] * axis[1]; return [Math.min(lo, k), Math.max(hi, k)]; }, [Infinity, -Infinity]);

/** The closed outlines of the cut segments: [{ pts, outer }] (a hole, or an outline inside a hole, knows how deep it lies). */
export function crossLoops(segs) {
  const loops = loopsOfSegs(segs).map((l) => ({ pts: pairs(l) }));
  for (const a of loops) {
    // tried from the middle of a side, so two outlines that touch in a corner do not count each other
    const [p, q] = a.pts, m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    a.in = loops.filter((b) => b !== a && insidePoly(b.pts, m[0], m[1], 0));
    a.outer = a.in.length % 2 === 0;
  }
  return loops;
}

/**
 * Of a cut through the whole part, what the drawn cutting line reaches: every outline whose extent along the line overlaps
 * the line's own, with its holes. span = { axis: [2D unit along the line, view coords], from, to }.
 */
export function crossSegs(segs, span) {
  const loops = crossLoops(segs);
  const hit = new Set(loops.filter((l) => {
    if (!l.outer) return false;
    const [lo, hi] = range(l.pts, span.axis), tol = 1e-6 * Math.max(1, hi - lo);
    return hi > span.from + tol && lo < span.to - tol;
  }));
  return loops.filter((l) => hit.has(l) || l.in.some((o) => hit.has(o))).flatMap((l) => sides(l.pts));
}

const unit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

/**
 * A revolved section on its parent view: line = the cutting line (parent coords), sight = the way the section looks
 * (2D in the parent), segs = its outline in its own view coords.
 *   → { shift: [du, dv] (add to the section's coords to get the parent's), along, across, t: [lo, hi] (the shape along the
 *       line), w: the line's place across it,
 *       boxes: [{ t: [lo, hi], w: [lo, hi] }] one per separate outline, in parent coords along and across the line }
 */
export function revolvePlace(line, sight, segs) {
  const along = unit(line[1][0] - line[0][0], line[1][1] - line[0][1]), across = unit(sight[0], sight[1]);
  const pts = segs.flatMap((s) => [[s[0], s[1]], [s[2], s[3]]]);
  const [lo, hi] = range(pts, across);
  const w = line[0][0] * across[0] + line[0][1] * across[1];
  const d = w - (lo + hi) / 2;
  const boxes = crossLoops(segs).filter((l) => l.outer).map((l) => {
    const a = range(l.pts, across);
    return { t: range(l.pts, along), w: [a[0] + d, a[1] + d] };
  });
  return { shift: [across[0] * d, across[1] * d], along, across, t: range(pts, along), w, boxes };
}

/** MW.803: the stretch of the line that leg k of a stepped or aligned section covers, in section view coordinates. */
export const legSpan = ({ axis, from, to, ats }, k) => ({ axis, from: k ? ats[k - 1] : from, to: k < ats.length ? ats[k] : to });

/** Do two convex polygons share more than an edge? (no side of either separates them) */
function overlaps(a, b, tol) {
  return ![a, b].some((poly) => poly.some((p, i) => {
    const q = poly[(i + 1) % poly.length], n = unit(p[1] - q[1], q[0] - p[0]);
    const [a0, a1] = range(a, n), [b0, b1] = range(b, n);
    return a1 <= b0 + tol || b1 <= a0 + tol;
  }));
}

/**
 * MW.803: a revolved section of a stepped or aligned line. line = as drawn (parent coords), flip = looked at the other way,
 * legs = one cut outline per leg, in the section's view coords, as the whole section places them (crossSegs of each).
 *   → { problem: 'corner' } the line bends or steps in solid material, { problem: 'overlap' } two legs' shapes would lie on
 *       each other, or { move(k, segs): section coords of leg k → parent coords, parts: as revolvePlace gives, one per leg }
 */
export function revolveLegs(line, flip, span, legs, tol = 1e-6) {
  const aligned = line.length === 3;
  const at = (s, k) => s * span.axis[0] + k * span.axis[1];
  for (let k = 0; k < legs.length; k++) {
    const { from, to } = legSpan(span, k);
    for (const g of legs[k]) for (const c of [at(g[0], g[1]), at(g[2], g[3])]) {
      if ((k > 0 && c <= from + tol) || (k < legs.length - 1 && c >= to - tol)) return { problem: 'corner' };
    }
  }
  const dir = (i) => unit(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]);
  const e0 = dir(0), sign = flip ? -1 : 1, across0 = [-e0[1] * sign, e0[0] * sign];
  const all = legs.flat().flatMap((s) => [[s[0], s[1]], [s[2], s[3]]]);
  const [lo, hi] = range(all, across0), mid = (lo + hi) / 2;
  // each leg: slid along the sight until its middle lies on its own line; an aligned one's second leg is then turned back
  const legOf = (k) => {
    const start = line[aligned ? 0 : 2 * k], d = start[0] * across0[0] + start[1] * across0[1] - mid;
    const eK = aligned && k ? dir(1) : e0, cos = e0[0] * eK[0] + e0[1] * eK[1], sin = e0[0] * eK[1] - e0[1] * eK[0];
    const M = line[1], point = (x, y) => {
      const u = x + across0[0] * d, v = y + across0[1] * d;
      if (!(aligned && k)) return [u, v];
      return [M[0] + (u - M[0]) * cos - (v - M[1]) * sin, M[1] + (u - M[0]) * sin + (v - M[1]) * cos];
    };
    const on = aligned ? line[k] : line[2 * k];
    return { point, along: eK, across: [-eK[1] * sign, eK[0] * sign], on };
  };
  const made = legs.map((_, k) => legOf(k));
  const move = (k, segs) => segs.map((s) => [...made[k].point(s[0], s[1]), ...made[k].point(s[2], s[3])]);
  const parts = legs.map((segs, k) => {
    if (!segs.length) return null;
    const { along, across, on } = made[k], moved = move(k, segs);
    const pts = moved.flatMap((s) => [[s[0], s[1]], [s[2], s[3]]]);
    return { along, across, t: range(pts, along), w: on[0] * across[0] + on[1] * across[1],
      boxes: crossLoops(moved).filter((l) => l.outer).map((l) => ({ t: range(l.pts, along), w: range(l.pts, across) })) };
  });
  const rects = parts.map((p) => (p ? p.boxes.map((b) => crossRect(p, b.t[0], b.t[1], b.w[0], b.w[1])) : []));
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    if (rects[i].some((a) => rects[j].some((b) => overlaps(a, b, tol)))) return { problem: 'overlap' };
  }
  return { move, parts: parts.filter(Boolean) };
}

/** A rectangle along and across the line, as a polygon in parent coords. */
export function crossRect(p, t0, t1, w0, w1) {
  const at = (t, w) => [p.along[0] * t + p.across[0] * w, p.along[1] * t + p.across[1] * w];
  return [at(t0, w0), at(t1, w0), at(t1, w1), at(t0, w1)];
}
