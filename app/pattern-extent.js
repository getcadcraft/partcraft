/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pattern-extent.js — where the copies of a linear pattern go: both sides, and spread up to a face or a point, 0.14 MW.171
 * (DOM-free). The three kernels (kernel.js, krn-build.js, brep.js) all take their offsets from lpatternOffsets here.
 *
 *   lpattern gains, per direction (first: no suffix; second: suffix "2"), all optional and written only when used:
 *     both        true: copies on the other side of the original too
 *     countBack   how many copies the other way (0 .. 999; absent = count - 1)
 *     extent      'length' | 'face' | 'point' (absent = 'spacing', the typed spacing)
 *     length      mm from the original to the last copy ('length')
 *     upto        PlaneRef: a flat face or a plane ('face')
 *     vertex      PointRef: a corner or a point ('point')
 *     gap         mm >= 0 kept short of that face or point
 *   With an extent, spacing = (distance - gap) / (count - 1); the typed spacing stays in the file and only its sign is used (a
 *   minus turns the pattern round, as ever). The distance runs along the pattern direction from the CENTER OF THE SEEDS'
 *   BOUNDING BOX to the face's plane or to the point (its part along the direction). The back side uses the same spacing.
 *   A file that uses any of this says version 20 (part.js fileVersion), so an older PartCraft refuses it.
 *
 *   Spacing step (0.16 MW.1242): spacingStep (and spacingStep2), percent -50 .. 100, written only when not 0: gap k is
 *   spacing x (1 + step / 100)^(k - 1), so copy i stands at spacing x (r^i - 1) / (r - 1) with r = 1 + step / 100. The copies
 *   behind (Both sides) mirror the gaps ahead. Only with How far = Spacing: with another choice the step is refused in words.
 *
 *   The gap form (0.16 MW.1575): lpattern gains spacingIs: 'gap' (absent = the typed spacing is the step from copy to copy,
 *   as ever). One switch for spacing, spacing2 and layerSpacing: each then means the free room between neighbours, its
 *   sign still turning the row. The step is worked out in every build from the size of what is repeated along that direction
 *   (sizeAlong: the built geometry's points projected on it, not the world box). Extent 'length' puts the OUTER faces of the
 *   first and last copy the length apart; 'face' and 'point' place as without the switch and report the gap. A spacing step
 *   grows the gap; with a size step each gap is worked out from the two neighbours' own sizes (scaled about the box middle,
 *   as pattern-bounds.js scales them). The result says what it made in `between`.
 *
 *   Places and copy numbers (pattern-skip.js): the forward grid keeps k = i + j * count as before; the copies behind follow it.
 *   First the ones behind in the first direction, row by row (nearest first), then the rows behind in the second direction,
 *   nearest row first, each row forward places first and then the ones behind. So a skip list in an older file means the same.
 *
 *   Layers (0.16 MW.1020): lpattern and cpattern gain, written only when used,
 *     layers        whole number, the pattern stacked this many times (absent or 1 = once)
 *     layerSpacing  mm between layers, not 0; a minus goes the other way
 *     layerDir      DirRef, linear pattern only (absent = worked out: with one direction the world axis most square to it, with
 *                   two the direction square to both)
 *     layerDirOwn   true (0.16 MW.1319): written with layerDir on a pattern with a second direction. Without it a layerDir
 *                   there is left over and ignored, as before, so an older part keeps its shape
 *   Layers go along the axis of a circular pattern. In a linear pattern they go along layerDir; worked out, square to both
 *   directions of a two-direction pattern (first x second, the Reverse box not counted). Place numbers run through layer 0 (the pattern as without layers), then
 *   layer 1, and so on, so skip lists and per-copy values keep their meaning. With layers, places x layers is at most 1000.
 *
 *   Rings (0.16 MW.1107): cpattern gains, written only when used,
 *     rings        whole number 1 .. 20 (absent or 1 = none)
 *     ringSpacing  mm > 0 each ring moves out from the axis
 *     ringCount    'same' (absent) | 'more'
 *   Ring k moves the seed out along the line from the axis through the MIDDLE OF THE SEEDS' BOUNDING BOX (square to the axis)
 *   by k x ringSpacing, then turns it about the axis as before. 'same': every ring has the pattern's count. 'more': ring k has
 *   max(count, round(count x r_k / r_0)) copies, r_k = r_0 + k x ringSpacing (a typed angle under 360: 1 + round((count - 1) x
 *   r_k / r_0), so the end copies stay on the end angles and the spacing along the ring stays near ring 0's). A seed ON the axis
 *   (r_0 under 1e-6 of its size) stays alone as ring 0; rings 1 .. n lie k x ringSpacing out along the world X direction made
 *   square to the axis (Y if the axis is X), with count x k copies when 'more'. Place numbers: ring 0 as without rings, then
 *   ring 1, ring 2 ...; layers repeat the whole set, layer 0 first. Because 'more' depends on where the seed stands, the
 *   total is known after the build (ringCopies leaves it in `ringKnown`); until then it is the count x rings estimate.
 */
import { t } from './i18n.js';
import * as V from './vec.js';
import { gt } from './pattern-gap-words.js';

export const EXTENTS = ['spacing', 'length', 'face', 'point'];
export const BACK_MAX = 999;
export const LAYER_PLACES_MAX = 1000;   // places x layers (the pattern's own limit: copy numbers in a skip list end there)

const isSecond = (f) => Number.isInteger(f.count2) && f.count2 > 1;
const live = (f, s) => f.type === 'lpattern' && (!s || isSecond(f));
const countOf = (f, s) => (s ? (isSecond(f) ? f.count2 : 1) : Number.isFinite(f.count) ? f.count : 1);
export const extentOf = (f, s = '') => (live(f, s) && EXTENTS.includes(f['extent' + s]) ? f['extent' + s] : 'spacing');
/** Copies the other way in direction s ('' or '2'): 0 unless Both sides is on. */
export const backOf = (f, s = '') => {
  if (!live(f, s) || f['both' + s] !== true) return 0;
  const b = f['countBack' + s];
  return Number.isInteger(b) && b >= 0 ? Math.min(b, BACK_MAX) : Math.max(0, countOf(f, s) - 1);
};
export const RINGS_MAX = 20;
/** 0.16 MW.1107: how many rings a circular pattern has (1 = none). */
export const ringsOf = (f) => (f.type === 'cpattern' && Number.isInteger(f.rings) && f.rings > 1 ? Math.min(f.rings, RINGS_MAX) : 1);
export const ringMore = (f) => ringsOf(f) > 1 && f.ringCount === 'more';
export const usesPatternRings = (part) => part.features.some((f) => f.type === 'cpattern' && f.rings !== undefined);
const ringSig = (f) => JSON.stringify([f.id, f.count, f.angle, f.rings, f.ringSpacing, f.ringCount]);
export const ringKnown = new Map();   // feature id -> { sig, counts, onAxis } of the last build
/** Places in one layer of a pattern with rings: from the last build, else the count x rings estimate. */
function ringPlaces(f) {
  const k = ringKnown.get(f.id);
  if (k && k.sig === ringSig(f)) return k.counts.reduce((a, b) => a + b, 0);
  return f.count * ringsOf(f);
}
/**
 * The places of a circular pattern's rings. geom = { r0, size } (seed's distance from the axis, its size) → { counts, onAxis, spacing } or { error }.
 * counts[k] = copies of ring k (on the axis: counts[0] = 1, the seed alone, then rings 1 .. rings).
 */
export function ringPlan(f, geom) {
  const n = ringsOf(f), s = f.ringSpacing;
  if (!(Number.isFinite(s) && s > 0)) return { error: t('pattern.err.ring_spacing') };
  const full = Math.abs(f.angle - 360) < 1e-9, onAxis = !(geom.r0 > 1e-6 * Math.max(1, geom.size || 0));
  const counts = [];
  let sum = 0;
  const more = f.ringCount === 'more';
  for (let k = 0; k < (onAxis ? n + 1 : n); k++) {
    let c;
    if (onAxis) c = k === 0 ? 1 : more ? f.count * k : f.count;
    else if (!more) c = f.count;
    else { const ratio = (geom.r0 + k * s) / geom.r0; c = Math.max(f.count, full ? Math.round(f.count * ratio) : 1 + Math.round((f.count - 1) * ratio)); }
    counts.push(c); sum += c;
    if (sum * layersOf(f) > LAYER_PLACES_MAX) return { error: t('pattern.err.ring_many', { n: sum * layersOf(f), max: LAYER_PLACES_MAX }) };
  }
  return { counts, onAxis, spacing: s };
}
/** 0.16 MW.1020: how many layers the pattern is stacked in (1 = none). */
export const layersOf = (f) => ((f.type === 'lpattern' || f.type === 'cpattern') && Number.isInteger(f.layers) && f.layers > 1 ? f.layers : 1);
/** 0.16 MW.1319: the chosen layer direction (DirRef) that acts, or null = worked out. */
export const layerDirOf = (f) => (f.type === 'lpattern' && layersOf(f) > 1 && f.layerDir && (!isSecond(f) || f.layerDirOwn === true) ? f.layerDir : null);
/** 0.16 MW.1319: a two-direction pattern with a layer direction of its own (a newer file version). */
export const usesOwnLayerDir = (part) => part.features.some((f) => isSecond(f) && !!layerDirOf(f));
/** The places of one layer, the original included (a circular pattern: its count). */
export const basePlaces = (f) => (ringsOf(f) > 1 ? ringPlaces(f) : (countOf(f, '') + backOf(f, '')) * (countOf(f, '2') + backOf(f, '2')));
/** How many places a pattern has in all, the original included. */
export const places = (f) => basePlaces(f) * layersOf(f);
/** Place k → [its number inside a layer, its layer]. Layer 0 is the pattern as it is without layers. */
export const layerCell = (f, k) => { const n = basePlaces(f); return [k % n, Math.floor(k / n)]; };
export const usesPatternLayers = (part) => part.features.some((f) => (f.type === 'lpattern' || f.type === 'cpattern') && f.layers !== undefined);
/** The world axis most square to the unit direction d (ties: Z, then Y, then X). */
export function squareAxis(d) {
  let best = 'z';
  for (const [a, i] of [['y', 1], ['x', 0]]) if (Math.abs(d[i]) < Math.abs(d[{ x: 0, y: 1, z: 2 }[best]]) - 1e-9) best = a;
  return best;
}
const AXIS = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
/** Why the layers cannot be built, or null. */
function layerProblem(f) {
  if (layersOf(f) === 1) return null;
  if (!(Number.isFinite(f.layerSpacing) && f.layerSpacing !== 0)) return t('pattern.err.layer_spacing');
  if (ringsOf(f) === 1 && places(f) > LAYER_PLACES_MAX) return t('pattern.err.layer_many', { n: places(f), max: LAYER_PLACES_MAX });
  return null;
}

/** 0.16 MW.1306: the angle step that acts (percent; 0 = none). */
export const angleStepOf = (f) => (f.type === 'cpattern' && f.angleStep ? f.angleStep : 0);
export const GAP_MIN_DEG = 0.001;   // two copies closer than this stand on each other
/**
 * 0.16 MW.1306: where the `c` copies of one ring of a circular pattern stand, degrees from the original, not yet turned by
 * Reverse → { at: [0, a1, ...], gaps: [the angle from each copy to the next; all round: the last one closes the ring] } or { error }.
 * Without a step the copies are evenly spaced (360: all round; else first and last on the ends of the angle). With a step
 * each gap is (1 + step / 100) times the one before. All round (360) the gaps are scaled so they still fill the full turn.
 * Under 360 the first gap stays angle / (count - 1), as without the step, and the copies reach further or less far.
 */
export function ringAngles(f, c) {
  const full = Math.abs(f.angle - 360) < 1e-9, p = angleStepOf(f);
  const base = full ? 360 / c : c > 1 ? f.angle / (c - 1) : 0;
  const at = [], n = full ? c : c - 1;
  if (!p || c < 2) {
    for (let i = 0; i < c; i++) at.push(base * i);
    return { at, gaps: Array.from({ length: Math.max(0, n) }, () => base) };
  }
  const unit = full ? 360 / stepped(c, p) : base;
  for (let i = 0; i < c; i++) at.push(unit * stepped(i, p));
  const gaps = Array.from({ length: n }, (_, i) => unit * (1 + p / 100) ** i);
  if (!full && !(at[c - 1] < 360 - 1e-9)) return { error: t('pattern.angle_step.err.turn') };
  if (!(Math.min(...gaps) >= GAP_MIN_DEG)) return { error: t('pattern.angle_step.err.tight') };
  return { at, gaps };
}

/**
 * 0.16 MW.1020: the copies of a circular pattern about the axis (o, d), layers included, the same for all three kernels.
 * → { total, step (degrees), at(k) → column-major 4×4 for place k } or { error }.
 */
export function ringCopies(f, o, d, boxes) {
  const error = layerProblem(f);
  if (error) return { error };
  const full = Math.abs(f.angle - 360) < 1e-9, sgn = f.reverse ? -1 : 1;
  // 0.16 MW.1306: the angle of copy i of a ring of c; with an angle step, from ringAngles (worked out once per ring size)
  const stepOf = (c) => (full ? 360 / c : c > 1 ? f.angle / (c - 1) : 0) * sgn;
  const stepOn = angleStepOf(f), ringCache = new Map();
  const anglesFor = (c) => { let a = ringCache.get(c); if (!a) ringCache.set(c, a = ringAngles(f, c)); return a; };
  const turnOf = (c, i) => (stepOn ? anglesFor(c).at[i] * sgn : stepOf(c) * i);
  const firstGap = (c) => (stepOn && c > 1 ? anglesFor(c).at[1] * sgn : stepOf(c));
  const up = V.norm(d);
  const layerShift = (M, n) => { if (n) for (let c = 0; c < 3; c++) M[12 + c] += up[c] * n * f.layerSpacing; return M; };
  if (ringsOf(f) === 1 || !boxes) {
    const bad = stepOn ? anglesFor(f.count).error : null;
    if (bad) return { error: bad };
    const step = firstGap(f.count);
    return { total: places(f), step, at(k) { const [i, n] = layerCell(f, k); return layerShift(V.rotationAbout(o, d, turnOf(f.count, i)), n); } };
  }
  // rings: where is the seed?
  const bs = boxes(), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const b of bs) for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], b.min[c]); max[c] = Math.max(max[c], b.max[c]); }
  const ref = [0, 1, 2].map((c) => (min[c] + max[c]) / 2), size = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const rel = V.sub(ref, o), ax = V.dot(rel, up), perp = [rel[0] - up[0] * ax, rel[1] - up[1] * ax, rel[2] - up[2] * ax], r0 = Math.hypot(...perp);
  const plan = ringPlan(f, { r0, size });
  if (plan.error) return { error: plan.error };
  const badRing = stepOn ? plan.counts.map((c) => anglesFor(c).error).find(Boolean) : null;
  if (badRing) return { error: badRing };
  ringKnown.set(f.id, { sig: ringSig(f), counts: plan.counts, onAxis: plan.onAxis });
  let u;
  if (plan.onAxis) {
    const w = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].reduce((a, b) => (Math.abs(V.dot(b, up)) < Math.abs(V.dot(a, up)) - 1e-9 ? b : a));
    const q = V.dot(w, up); u = V.norm([w[0] - up[0] * q, w[1] - up[1] * q, w[2] - up[2] * q]);
  } else u = [perp[0] / r0, perp[1] / r0, perp[2] / r0];
  const per = plan.counts.reduce((a, b) => a + b, 0), starts = [];
  plan.counts.reduce((a, c) => (starts.push(a), a + c), 0);
  const ringOf = (j) => { let k = plan.counts.length - 1; while (starts[k] > j) k--; return k; };
  return {
    total: per * layersOf(f), step: firstGap(f.count), rings: plan.counts, onAxis: plan.onAxis, ringOf,
    at(p) {
      const n = Math.floor(p / per), j = p % per, k = ringOf(j), c = plan.counts[k];
      const dist = k * plan.spacing;
      const T = V.translation([u[0] * dist, u[1] * dist, u[2] * dist]);
      return layerShift(V.matMul(V.rotationAbout(o, d, turnOf(c, j - starts[k])), T), n);
    },
  };
}
export const usesExtent = (f) => f.type === 'lpattern' && ['', '2'].some((s) => (live(f, s) && f['both' + s] === true) || extentOf(f, s) !== 'spacing');
export const usesPatternExtent = (part) => part.features.some(usesExtent);

/** 0.16 MW.1575: the typed spacings of this pattern are the free room between the copies. */
export const isGapSpacing = (f) => f.type === 'lpattern' && f.spacingIs === 'gap';
export const usesSpacingGap = (part) => part.features.some(isGapSpacing);

/**
 * 0.16 MW.1575: how far what is repeated reaches along the unit direction: { lo, hi } (mm, projected on it) or null.
 * h = { points() → [flat x y z array, ...] of the built geometry, boxes?() → [{ min, max }] }. Along a world axis the box is
 * taken when it agrees with the points to 0.02 mm (it is worked out in full precision; where a kernel's box only
 * over-estimates a curved face, the points are kept).
 */
export function extentAlong(h, dir) {
  const [x, y, z] = V.norm(dir);
  let lo = Infinity, hi = -Infinity;
  for (const p of h.points()) {
    for (let i = 0; i + 2 < p.length; i += 3) { const v = p[i] * x + p[i + 1] * y + p[i + 2] * z; if (v < lo) lo = v; if (v > hi) hi = v; }
  }
  if (!(hi >= lo)) return null;
  const axis = [x, y, z].findIndex((c) => Math.abs(c) > 1 - 1e-12);
  if (axis >= 0 && h.boxes) {
    const bs = h.boxes(), sign = Math.sign([x, y, z][axis]);
    const a = Math.min(...bs.map((b) => b.min[axis])), b = Math.max(...bs.map((q) => q.max[axis]));
    const blo = sign > 0 ? a : -b, bhi = sign > 0 ? b : -a;
    if (Math.abs(blo - lo) <= 0.02 && Math.abs(bhi - hi) <= 0.02) return { lo: blo, hi: bhi };
  }
  return { lo, hi };
}
export const sizeAlong = (h, dir) => { const e = extentAlong(h, dir); return e ? e.hi - e.lo : NaN; };

/**
 * part.js readPart: check a linear pattern's fields of this file's own and put them on the clean feature g (g already has count,
 * count2). A damaged value is refused, not dropped: the pattern would silently build something else.
 * `c` = { plane(raw) → PlaneRef, point(raw) → PointRef }.
 */
export function readPatternExtent(f, g, c) {
  const need = (ok) => { if (!ok) throw new Error(t('pattern.err.file', { name: g.name })); };
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  for (const s of isSecond(g) ? ['', '2'] : ['']) {
    if (!s && f.spacingIs === 'gap') g.spacingIs = 'gap';   // MW.1575: any other value is dropped
    const both = f['both' + s];
    need(both === undefined || typeof both === 'boolean');
    if (both) {
      g['both' + s] = true;
      const back = f['countBack' + s];
      if (back !== undefined) { need(Number.isInteger(back) && back >= 0 && back <= BACK_MAX); g['countBack' + s] = back; }
    }
    const ext = f['extent' + s];
    if (ext === undefined || ext === 'spacing') continue;
    need(EXTENTS.includes(ext));
    g['extent' + s] = ext;
    if (ext === 'length') { need(num(f['length' + s], 1e-6, 1e6)); g['length' + s] = f['length' + s]; continue; }
    const key = (ext === 'face' ? 'upto' : 'vertex') + s;
    if (f[key] !== undefined && f[key] !== null) g[key] = ext === 'face' ? c.plane(f[key]) : c.point(f[key]);
    if (f['gap' + s] !== undefined) { need(num(f['gap' + s], 0, 1e6)); g['gap' + s] = f['gap' + s]; }
  }
  need(places(g) <= 100000);
}

/** part.js readPart: the layer fields of a linear or circular pattern (`c.dir(raw)` → DirRef). Damaged values are refused in words. */
export function readPatternLayers(f, g, c) {
  if (f.layers === undefined) return;
  if (!(Number.isInteger(f.layers) && f.layers >= 1 && f.layers <= LAYER_PLACES_MAX)) throw new Error(t('pattern.err.file_layers', { name: g.name }));
  g.layers = f.layers;
  if (f.layers > 1 || f.layerSpacing !== undefined) {
    const s = f.layerSpacing;
    if (!(typeof s === 'number' && Number.isFinite(s) && s !== 0 && Math.abs(s) <= 1e6)) throw new Error(t('pattern.err.file_layer_spacing', { name: g.name }));
    g.layerSpacing = s;
  }
  if (g.type === 'lpattern' && (!isSecond(g) || f.layerDirOwn === true) && f.layerDir !== undefined && f.layerDir !== null) {
    g.layerDir = c.dir(f.layerDir);
    if (isSecond(g)) g.layerDirOwn = true;   // MW.1319
  }
  if (places(g) > 100000) throw new Error(t('pattern.err.file_layers', { name: g.name }));
}

/** part.js readPart: the ring fields of a circular pattern (0.16 MW.1107). Damaged values are refused in words. */
export function readPatternRings(f, g) {
  if (f.rings === undefined) return;
  if (!(Number.isInteger(f.rings) && f.rings >= 1 && f.rings <= RINGS_MAX)) throw new Error(t('pattern.err.file_rings', { name: g.name }));
  g.rings = f.rings;
  if (f.rings > 1 || f.ringSpacing !== undefined) {
    const s = f.ringSpacing;
    if (!(typeof s === 'number' && Number.isFinite(s) && s > 0 && s <= 1e6)) throw new Error(t('pattern.err.file_ring_spacing', { name: g.name }));
    g.ringSpacing = s;
  }
  if (f.ringCount !== undefined) {
    if (f.ringCount !== 'same' && f.ringCount !== 'more') throw new Error(t('pattern.err.file_rings', { name: g.name }));
    g.ringCount = f.ringCount;
  }
}

/** The grid cell [i, j] of place k (i steps along the first direction, j along the second; negative = behind). */
export function cellOf(f, k) {
  const n1 = countOf(f, ''), n2 = countOf(f, '2'), b1 = backOf(f, ''), b2 = backOf(f, '2');
  if (k < n1 * n2) return [k % n1, Math.floor(k / n1)];
  k -= n1 * n2;
  if (k < b1 * n2) return [-(k % b1) - 1, Math.floor(k / b1)];
  k -= b1 * n2;
  const w = n1 + b1, c = k % w;
  return [c < n1 ? c : n1 - c - 1, b2 ? -Math.floor(k / w) - 1 : 0];
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** The center of the box round the boxes [{ min, max }]. */
export function boxCenter(boxes) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const b of boxes) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], b.min[k]); max[k] = Math.max(max[k], b.max[k]); }
  return [0, 1, 2].map((k) => (min[k] + max[k]) / 2);
}

/** The spacing of direction s: { spacing } (signed along dir) or { error }. `dir` is the unit direction before the spacing's sign. */
function spacingOf(f, s, dir, r) {
  const typed = f['spacing' + s], ext = extentOf(f, s);
  if (ext === 'spacing') return { spacing: typed };
  const n = countOf(f, s), sign = typed < 0 ? -1 : 1;
  if (n < 2) return { error: t('pattern.err.count') };
  if (ext === 'length') return f['length' + s] > 0 ? { spacing: sign * f['length' + s] / (n - 1) } : { error: t('pattern.err.length') };
  const u = [dir[0] * sign, dir[1] * sign, dir[2] * sign], c = r.center, gap = f['gap' + s] || 0;
  let dist, scale;
  if (ext === 'face') {
    const fr = r['face' + s];
    if (!fr) return { error: t('pattern.err.pick_face') };
    const den = dot(u, fr.n) / Math.hypot(...fr.n);
    if (Math.abs(den) < 1e-9) return { error: t('pattern.err.parallel') };
    dist = dot(sub(fr.o, c), fr.n) / Math.hypot(...fr.n) / den;
    scale = Math.max(1, Math.hypot(...c), Math.hypot(...fr.o));
  } else {
    const p = r['point' + s];
    if (!p) return { error: t('pattern.err.pick_point') };
    dist = dot(sub(p, c), u);
    scale = Math.max(1, Math.hypot(...c), Math.hypot(...p));
  }
  if (!(dist > 1e-9 * scale)) return { error: t('pattern.err.behind') };
  if (!(dist - gap > 1e-9 * scale)) return { error: t('pattern.err.gap', { d: +dist.toFixed(4), gap: +gap.toFixed(4) }) };
  return { spacing: sign * (dist - gap) / (n - 1) };
}

export const STEP_REACH = 1e6;   // mm: a copy farther out than this is refused
/** The spacing step of direction s that acts (percent; 0 = none). */
export const stepOfDir = (f, s = '') => (live(f, s) && f['spacingStep' + s] ? f['spacingStep' + s] : 0);
/** How far i steps reach, in units of the first gap: i when there is no step; negative i mirrors. */
export function stepped(i, percent) {
  const a = Math.abs(i);
  if (!percent) return i;
  const r = 1 + percent / 100;
  return Math.sign(i) * ((r ** a - 1) / (r - 1));
}

/**
 * The offsets of a linear pattern. `r` = { dir (unit, already reversed), dir2?, center?, face?, point?, face2?, point2? }.
 * → { total, offsets: [[x, y, z]] by place number (0 = the original), spacing, spacing2? } or { error }.
 */
export function lpatternOffsets(f, r) {
  let a = spacingOf(f, '', r.dir, r);
  if (a.error) return a;
  let b = r.dir2 ? spacingOf(f, '2', r.dir2, r) : null;
  if (b?.error) return { error: t('pattern.err.second', { text: b.error }) };
  for (const s of r.dir2 ? ['', '2'] : ['']) {
    if (!stepOfDir(f, s)) continue;
    const fail = extentOf(f, s) !== 'spacing' ? t('pattern.step.err.extent') : null;
    if (fail) return { error: s ? t('pattern.err.second', { text: fail }) : fail };
  }
  const d = r.dir, d2 = r.dir2;
  let up = null;   // the layer direction
  if (layersOf(f) > 1) {
    const bad = layerProblem(f);
    if (bad) return { error: bad };
    const plain = f.reverse ? [-d[0], -d[1], -d[2]] : d;   // Reverse turns the row round, never the layers
    if (r.layerDir) up = V.norm(r.layerDir);   // MW.1319: a chosen direction, with one direction or two
    else if (d2) {
      up = V.cross(V.norm(plain), V.norm(d2));
      if (V.len(up) < 1e-6) return { error: t('pattern.err.layer_parallel') };
      up = V.norm(up);
    } else up = V.norm(AXIS[squareAxis(plain)]);
  }
  // 0.16 MW.1575: the gap form. measure(dir) = how far the seeds reach along dir, from the middle of their box
  const gap = isGapSpacing(f);
  const grow = [1 + (f.sizeStep || 0) / 100, d2 ? 1 + (f.sizeStep2 || 0) / 100 : 1];
  const rows = [], between = {};
  if (gap) {
    for (const [x, s, dd] of d2 ? [[a, '', d], [b, '2', d2]] : [[a, '', d]]) {
      const typed = f['spacing' + s], ext = extentOf(f, s), sign = (ext === 'spacing' ? typed : x.spacing) < 0 ? -1 : 1;
      const e = r.measure([dd[0] * sign, dd[1] * sign, dd[2] * sign]);
      if (!e) return { error: gt('pattern.gapform.err.size') };
      const piece = e.hi - e.lo, n = countOf(f, s), q = grow[s ? 1 : 0];
      let free = Math.abs(typed);
      if (ext === 'length') {
        let sizes = 0;
        for (let i = 0; i < n; i++) sizes += piece * q ** i;
        free = (f['length' + s] - sizes) / (n - 1);
        if (free < -1e-9 * Math.max(1, sizes)) { const why = gt('pattern.gapform.err.length', { len: +f['length' + s].toFixed(4), size: +sizes.toFixed(4) }); return { error: s ? t('pattern.err.second', { text: why }) : why }; }
      } else if (ext !== 'spacing') free = Math.abs(x.spacing) - piece;
      x.spacing = sign * (ext === 'face' || ext === 'point' ? Math.abs(x.spacing) : piece + free);
      between[s || '1'] = { piece, step: Math.abs(x.spacing), gap: free };
      rows[s ? 1 : 0] = { sign, lo: e.lo, hi: e.hi, free, q, pct: stepOfDir(f, s) };
    }
  }
  // the distance to copy i of one direction, its own size times `scale` (the other direction's size step)
  const along = (row, i, scale) => {
    let v = 0;
    for (let k = 1; k <= Math.abs(i); k++) {
      const near = row.q ** (k - 1), far = row.q ** k;
      v += row.free * (1 + row.pct / 100) ** (k - 1) + scale * (i > 0 ? row.hi * near - row.lo * far : row.hi * far - row.lo * near);
    }
    return row.sign * Math.sign(i) * v;
  };
  let layerE = null;
  if (gap && up) {
    const sign = f.layerSpacing < 0 ? -1 : 1, e = r.measure([up[0] * sign, up[1] * sign, up[2] * sign]);
    if (!e) return { error: gt('pattern.gapform.err.size') };
    layerE = { sign, piece: e.hi - e.lo };
    between.layer = { piece: layerE.piece, step: layerE.piece + Math.abs(f.layerSpacing), gap: Math.abs(f.layerSpacing) };
  }
  const total = places(f), offsets = [];
  for (let k = 0; k < total; k++) {
    const [c, n] = layerCell(f, k), [i, j] = cellOf(f, c);
    const si = grow[0] ** Math.abs(i), sj = grow[1] ** Math.abs(j);
    const u = gap ? along(rows[0], i, sj) : a.spacing * stepped(i, stepOfDir(f, '')), w = !d2 ? 0 : gap ? along(rows[1], j, si) : b.spacing * stepped(j, stepOfDir(f, '2'));
    const lay = !n ? 0 : layerE ? n * layerE.sign * (layerE.piece * si * sj + Math.abs(f.layerSpacing)) : n * f.layerSpacing;
    if (!(Math.abs(u) <= STEP_REACH && Math.abs(w) <= STEP_REACH) && (stepOfDir(f, '') || stepOfDir(f, '2'))) return { error: t('pattern.step.err.far', { n: k }) };
    let v = [d[0] * u, d[1] * u, d[2] * u];
    if (d2) v = [v[0] + d2[0] * w, v[1] + d2[1] * w, v[2] + d2[2] * w];
    if (n) v = [v[0] + up[0] * lay, v[1] + up[1] * lay, v[2] + up[2] * lay];
    offsets.push(v);
  }
  return { total, offsets, spacing: a.spacing, dir: d, ...(b ? { spacing2: b.spacing, dir2: d2 } : {}), ...(up ? { layer: up } : {}), ...(gap ? { between } : {}) };
}

/**
 * What a kernel calls: it resolves the references this pattern needs with the kernel's own helpers, then lists the offsets.
 * h = { dir, dir2 (null when there is no second direction), plane(ref) → { o, n }, point(ref) → [x, y, z], boxes() → [{ min, max }] }.
 */
export function patternPlaces(f, h) {
  const r = { dir: h.dir, dir2: h.dir2, layerDir: h.layerDir };
  for (const s of h.dir2 ? ['', '2'] : ['']) {
    const ext = extentOf(f, s);
    if (ext !== 'face' && ext !== 'point') continue;
    r.center ||= boxCenter(h.boxes());
    if (ext === 'face' && f['upto' + s]) r['face' + s] = h.plane(f['upto' + s]);
    if (ext === 'point' && f['vertex' + s]) r['point' + s] = h.point(f['vertex' + s]);
  }
  if (isGapSpacing(f)) {   // MW.1575: the seeds' size, taken from the seeds alone (the copies are not there yet)
    let pts = null, boxes = null;
    const own = { points: () => (pts ||= h.points()), boxes: () => (boxes ||= h.boxes()) };
    r.measure = (dir) => {
      const e = extentAlong(own, dir);
      if (!e) return null;
      const u = V.norm(dir), mid = dot(boxCenter(own.boxes()), u);
      return { lo: e.lo - mid, hi: e.hi - mid };
    };
  }
  return lpatternOffsets(f, r);
}
