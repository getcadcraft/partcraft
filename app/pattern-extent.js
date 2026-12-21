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
 *   Places and copy numbers (pattern-skip.js): the forward grid keeps k = i + j * count as before; the copies behind follow it.
 *   First the ones behind in the first direction, row by row (nearest first), then the rows behind in the second direction,
 *   nearest row first, each row forward places first and then the ones behind. So a skip list in an older file means the same.
 *
 *   Layers (0.16 MW.1020): lpattern and cpattern gain, written only when used,
 *     layers        whole number, the pattern stacked this many times (absent or 1 = once)
 *     layerSpacing  mm between layers, not 0; a minus goes the other way
 *     layerDir      DirRef, linear pattern with ONE direction only (absent = the world axis most square to the direction)
 *   Layers go along the axis of a circular pattern, square to both directions of a two-direction linear pattern (first x second,
 *   the Reverse box not counted), else along layerDir. Place numbers run through layer 0 (the pattern as without layers), then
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

/**
 * 0.16 MW.1020: the copies of a circular pattern about the axis (o, d), layers included, the same for all three kernels.
 * → { total, step (degrees), at(k) → column-major 4×4 for place k } or { error }.
 */
export function ringCopies(f, o, d, boxes) {
  const error = layerProblem(f);
  if (error) return { error };
  const full = Math.abs(f.angle - 360) < 1e-9, sgn = f.reverse ? -1 : 1;
  const stepOf = (c) => (full ? 360 / c : c > 1 ? f.angle / (c - 1) : 0) * sgn;
  const up = V.norm(d);
  const layerShift = (M, n) => { if (n) for (let c = 0; c < 3; c++) M[12 + c] += up[c] * n * f.layerSpacing; return M; };
  if (ringsOf(f) === 1 || !boxes) {
    const step = stepOf(f.count);
    return { total: places(f), step, at(k) { const [i, n] = layerCell(f, k); return layerShift(V.rotationAbout(o, d, step * i), n); } };
  }
  // rings: where is the seed?
  const bs = boxes(), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const b of bs) for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], b.min[c]); max[c] = Math.max(max[c], b.max[c]); }
  const ref = [0, 1, 2].map((c) => (min[c] + max[c]) / 2), size = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const rel = V.sub(ref, o), ax = V.dot(rel, up), perp = [rel[0] - up[0] * ax, rel[1] - up[1] * ax, rel[2] - up[2] * ax], r0 = Math.hypot(...perp);
  const plan = ringPlan(f, { r0, size });
  if (plan.error) return { error: plan.error };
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
    total: per * layersOf(f), step: stepOf(f.count), rings: plan.counts, onAxis: plan.onAxis, ringOf,
    at(p) {
      const n = Math.floor(p / per), j = p % per, k = ringOf(j), c = plan.counts[k];
      const dist = k * plan.spacing;
      const T = V.translation([u[0] * dist, u[1] * dist, u[2] * dist]);
      return layerShift(V.matMul(V.rotationAbout(o, d, stepOf(c) * (j - starts[k])), T), n);
    },
  };
}
export const usesExtent = (f) => f.type === 'lpattern' && ['', '2'].some((s) => (live(f, s) && f['both' + s] === true) || extentOf(f, s) !== 'spacing');
export const usesPatternExtent = (part) => part.features.some(usesExtent);

/**
 * part.js readPart: check a linear pattern's fields of this file's own and put them on the clean feature g (g already has count,
 * count2). A damaged value is refused, not dropped: the pattern would silently build something else.
 * `c` = { plane(raw) → PlaneRef, point(raw) → PointRef }.
 */
export function readPatternExtent(f, g, c) {
  const need = (ok) => { if (!ok) throw new Error(t('pattern.err.file', { name: g.name })); };
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  for (const s of isSecond(g) ? ['', '2'] : ['']) {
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
  if (g.type === 'lpattern' && !isSecond(g) && f.layerDir !== undefined && f.layerDir !== null) g.layerDir = c.dir(f.layerDir);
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

/**
 * The offsets of a linear pattern. `r` = { dir (unit, already reversed), dir2?, center?, face?, point?, face2?, point2? }.
 * → { total, offsets: [[x, y, z]] by place number (0 = the original), spacing, spacing2? } or { error }.
 */
export function lpatternOffsets(f, r) {
  const a = spacingOf(f, '', r.dir, r);
  if (a.error) return a;
  const b = r.dir2 ? spacingOf(f, '2', r.dir2, r) : null;
  if (b?.error) return { error: t('pattern.err.second', { text: b.error }) };
  const d = r.dir, d2 = r.dir2;
  let up = null;   // the layer direction
  if (layersOf(f) > 1) {
    const bad = layerProblem(f);
    if (bad) return { error: bad };
    const plain = f.reverse ? [-d[0], -d[1], -d[2]] : d;   // Reverse turns the row round, never the layers
    if (d2) {
      up = V.cross(V.norm(plain), V.norm(d2));
      if (V.len(up) < 1e-6) return { error: t('pattern.err.layer_parallel') };
      up = V.norm(up);
    } else up = V.norm(r.layerDir || AXIS[squareAxis(plain)]);
  }
  const total = places(f), offsets = [];
  for (let k = 0; k < total; k++) {
    const [c, n] = layerCell(f, k), [i, j] = cellOf(f, c);
    let v = [d[0] * a.spacing * i, d[1] * a.spacing * i, d[2] * a.spacing * i];
    if (d2) v = [v[0] + d2[0] * b.spacing * j, v[1] + d2[1] * b.spacing * j, v[2] + d2[2] * b.spacing * j];
    if (n) v = [v[0] + up[0] * n * f.layerSpacing, v[1] + up[1] * n * f.layerSpacing, v[2] + up[2] * n * f.layerSpacing];
    offsets.push(v);
  }
  return { total, offsets, spacing: a.spacing, dir: d, ...(b ? { spacing2: b.spacing } : {}) };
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
  return lpatternOffsets(f, r);
}
