/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pattern-bounds.js — copies kept inside a sketched outline, and a size step from copy to copy, 0.16 MW.1242 (DOM-free).
 * (The spacing step is part of where the copies stand: pattern-extent.js.)
 *
 *   lpattern / cpattern gain, written only when used:
 *     bounds    { sketch: <feature id>, margin: mm >= 0 }  only copies whose middle lies inside the sketch's closed outline(s)
 *               (even-odd: an outline inside an outline is a hole) and at least `margin` from every outline are made.
 *               The middle of a copy is the middle of the box round the original, moved as the copy is, dropped onto the
 *               sketch plane along its normal. The original is never left out. The result is a worked-out list of left-out
 *               copies; it is never stored in `skip`, and copies keep their numbers.
 *     sizeStep  percent, -50 .. 100: copy k is the original scaled by (1 + sizeStep / 100)^k, uniform. lpattern with a second
 *               direction also sizeStep2; the two factors multiply. k counts steps along its direction (copies behind: the
 *               same as ahead); a circular pattern: the place in its own ring. The point that stays put is the middle of the
 *               original, dropped onto the plane of its first sketch, so a hole stays on its face and a boss stays seated.
 *     angleStep percent, -50 .. 100, cpattern only (0.16 MW.1306): the angle from each copy to the next grows by this much
 *               (where the copies stand: pattern-extent.js ringAngles).
 *   A pattern of bodies takes the size step too (0.16 MW.1306): copy k of the bodies is scaled about the middle of the box
 *   round the originals, moved as the copy is (there is no sketch to drop it on).
 *   A file that uses any of these (or a spacing step) says a newer version (part.js fileVersion).
 */
import { t } from './i18n.js';
import * as V from './vec.js';
import { profile, insideLoops } from './sketch.js';
import { boxCenter, cellOf, layerCell, ringsOf } from './pattern-extent.js';

export const STEP_MIN = -50;
export const STEP_MAX = 100;
export const MARGIN_MAX = 1000;
export const SIZE_MIN = 0.01;   // the smallest copy, as a part of the original
export const SIZE_MAX = 100;    // the largest copy, times the original

const isPattern = (f) => f.type === 'lpattern' || f.type === 'cpattern';
const isSecond = (f) => f.type === 'lpattern' && Number.isInteger(f.count2) && f.count2 > 1;
/** The size steps that act: [first, second]. */
export const sizeStepsOf = (f) => [isPattern(f) && f.sizeStep ? f.sizeStep : 0, isSecond(f) && f.sizeStep2 ? f.sizeStep2 : 0];
export const hasSizeStep = (f) => sizeStepsOf(f).some((s) => s !== 0);
export const usesPatternBounds = (part) => part.features.some((f) => isPattern(f) && !!(f.bounds || f.sizeStep !== undefined || f.sizeStep2 !== undefined || f.spacingStep !== undefined || f.spacingStep2 !== undefined));

/** 0.16 MW.1306: what a PartCraft from before the angle step and the size step on bodies would get wrong. */
export const usesAngleOrBodyStep = (part) => part.features.some((f) => isPattern(f) && (f.angleStep !== undefined || (!!f.bodies?.length && f.sizeStep !== undefined)));

/** part.js readPart: the fields of this file's own (and the spacing steps). Damaged values are refused in words. */
export function readPatternBounds(f, g, ids) {
  const need = (ok) => { if (!ok) throw new Error(t('pattern.bounds.err.file', { name: g.name })); };
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  if (f.bounds !== undefined && f.bounds !== null) {
    need(typeof f.bounds === 'object' && typeof f.bounds.sketch === 'string' && ids.has(f.bounds.sketch));
    need(f.bounds.margin === undefined || num(f.bounds.margin, 0, MARGIN_MAX));
    g.bounds = { sketch: f.bounds.sketch, margin: f.bounds.margin || 0 };
  }
  for (const k of g.type === 'lpattern' ? ['spacingStep', 'spacingStep2', 'sizeStep', 'sizeStep2'] : ['sizeStep', 'angleStep']) {
    if (f[k] === undefined) continue;
    need(num(f[k], STEP_MIN, STEP_MAX));
    if (f[k] !== 0 && (!k.endsWith('2') || isSecond(g))) g[k] = f[k];
  }
}

/** The closed outlines of a sketch as loops in its own plane: { loops } or { error }. */
export function outlineOf(sk) {
  const pr = profile(sk, 128);
  if (pr.error) return { error: pr.error };
  if (!pr.loops.length) return { error: t('pattern.bounds.err.no_outline') };
  return { loops: pr.loops };
}

/** The distance from a point to the nearest side of any loop. */
function edgeDistance(loops, p) {
  let best = Infinity;
  for (const loop of loops) {
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
      const a = loop[j], b = loop[i], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
      const u = l > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
      best = Math.min(best, Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy));
    }
  }
  return best;
}

/**
 * The copy numbers to leave out. places[k] = [x, y], the middle of copy k in the sketch plane (k = 0, the original, is never
 * listed). A middle on the outline counts as inside with margin 0.
 */
export function insideList(places, loops, margin = 0) {
  const out = [];
  for (let k = 1; k < places.length; k++) {
    const p = places[k], d = edgeDistance(loops, p), tol = 1e-7;
    const inside = d <= tol ? margin <= tol : insideLoops(loops, p) && d >= margin - tol;
    if (!inside) out.push(k);
  }
  return out;
}

/** The middle of the box round the original's boxes [{ min, max }]. */
export const seedMiddle = (boxes) => boxCenter(boxes);

/** A world point as [x, y] in a sketch frame (dropped along its normal). */
export const onPlane = (frame, p) => { const d = V.sub(p, frame.o); return [V.dot(d, frame.x), V.dot(d, frame.y)]; };

/** How much copy k is scaled. `ring` (circular pattern with rings): the copies of each ring, as ringCopies gives them. */
export function sizeFactor(f, k, ring = null) {
  const [a, b] = sizeStepsOf(f);
  if (!a && !b) return 1;
  let i = 0, j = 0;
  if (f.type === 'lpattern') [i, j] = cellOf(f, layerCell(f, k)[0]);
  else if (ring && ringsOf(f) > 1) {
    const per = ring.reduce((s, c) => s + c, 0);
    i = k % per;
    for (const c of ring) { if (i < c) break; i -= c; }
  } else i = layerCell(f, k)[0];
  return (1 + a / 100) ** Math.abs(i) * (1 + b / 100) ** Math.abs(j);
}

/** The smallest and largest copy: { min: { k, s }, max: { k, s } } over places 0 .. total - 1. */
export function sizeRange(f, total, ring = null) {
  let min = { k: 0, s: 1 }, max = { k: 0, s: 1 };
  for (let k = 1; k < total; k++) {
    const s = sizeFactor(f, k, ring);
    if (s < min.s - 1e-12) min = { k, s };
    if (s > max.s + 1e-12) max = { k, s };
  }
  return { min, max };
}

/** Column-major: scale by s about the point c. */
export const scaleAbout = (c, s) => [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, c[0] * (1 - s), c[1] * (1 - s), c[2] * (1 - s), 1];

/**
 * What every kernel calls before it places the copies of a linear or circular pattern.
 * h = { part, frames (Map sketch id → frame), total, at(k) → 4×4, boxes() → [{ min, max }] of the original, ring (ringCopies().rings) }
 * → { error } or { f (the pattern with the copies outside the outline left out: activeSkips(f) sees them), at(k) (the size step
 *     applied), scaleOf(k), info: { bounds?: { inside, copies }, sizes?: { min, max } }, warning? }
 */
export function patternPlan(f, h) {
  const out = { f, at: h.at, scaleOf: () => 1, info: {} };
  if (!f.bounds && !hasSizeStep(f)) return out;
  const mid = seedMiddle(h.boxes());
  if (hasSizeStep(f)) {
    const sizes = sizeRange(f, h.total, h.ring);
    if (sizes.min.s < SIZE_MIN) return { error: t('pattern.bounds.err.small', { n: sizes.min.k }) };
    if (sizes.max.s > SIZE_MAX) return { error: t('pattern.bounds.err.large', { n: sizes.max.k }) };
    out.info.sizes = sizes;
    // the point that stays put: the original's middle, on the plane of its first sketch
    let c = mid;
    for (const id of f.bodies?.length ? [] : f.seeds || []) {   // copies of bodies (MW.1306): the box middle itself
      const fr = h.frames.get(h.part.features.find((x) => x.id === id)?.sketch);
      if (fr) { const n = V.norm(V.cross(fr.x, fr.y)), d = V.dot(V.sub(mid, fr.o), n); c = V.sub(mid, V.mul(n, d)); break; }
    }
    out.scaleOf = (k) => sizeFactor(f, k, h.ring);
    out.at = (k) => { const s = out.scaleOf(k); return s === 1 ? h.at(k) : V.matMul(h.at(k), scaleAbout(c, s)); };
  }
  if (f.bounds) {
    const at = h.part.features.findIndex((x) => x.id === f.id), i = h.part.features.findIndex((x) => x.id === f.bounds.sketch);
    const sk = h.part.features[i], frame = h.frames.get(f.bounds.sketch);
    if (!sk || sk.type !== 'sketch' || !frame || (at >= 0 && i > at)) return { error: t('pattern.bounds.err.sketch') };
    const o = outlineOf(sk.sketch);
    if (o.error) return { error: t('pattern.bounds.err.outline', { name: sk.name, why: o.error }) };
    const places = [];
    for (let k = 0; k < h.total; k++) places.push(onPlane(frame, k ? V.applyMat(h.at(k), mid) : mid));
    const outside = new Set(insideList(places, o.loops, f.bounds.margin || 0));
    out.f = { ...f, outside };
    const inside = h.total - 1 - outside.size;
    out.info.bounds = { inside, copies: h.total - 1 };
    if (!inside && h.total > 1) out.warning = t('pattern.bounds.warn.none');
  }
  return out;
}
