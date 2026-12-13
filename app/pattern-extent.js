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
 */
import { t } from './i18n.js';

export const EXTENTS = ['spacing', 'length', 'face', 'point'];
export const BACK_MAX = 999;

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
/** How many places a linear pattern has, the original included. */
export const places = (f) => (countOf(f, '') + backOf(f, '')) * (countOf(f, '2') + backOf(f, '2'));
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
  const total = places(f), offsets = [], d = r.dir, d2 = r.dir2;
  for (let k = 0; k < total; k++) {
    const [i, j] = cellOf(f, k), v = [d[0] * a.spacing * i, d[1] * a.spacing * i, d[2] * a.spacing * i];
    offsets.push(d2 ? [v[0] + d2[0] * b.spacing * j, v[1] + d2[1] * b.spacing * j, v[2] + d2[2] * b.spacing * j] : v);
  }
  return { total, offsets, spacing: a.spacing, dir: d, ...(b ? { spacing2: b.spacing } : {}) };
}

/**
 * What a kernel calls: it resolves the references this pattern needs with the kernel's own helpers, then lists the offsets.
 * h = { dir, dir2 (null when there is no second direction), plane(ref) → { o, n }, point(ref) → [x, y, z], boxes() → [{ min, max }] }.
 */
export function patternPlaces(f, h) {
  const r = { dir: h.dir, dir2: h.dir2 };
  for (const s of h.dir2 ? ['', '2'] : ['']) {
    const ext = extentOf(f, s);
    if (ext !== 'face' && ext !== 'point') continue;
    r.center ||= boxCenter(h.boxes());
    if (ext === 'face' && f['upto' + s]) r['face' + s] = h.plane(f['upto' + s]);
    if (ext === 'point' && f['vertex' + s]) r['point' + s] = h.point(f['vertex' + s]);
  }
  return lpatternOffsets(f, r);
}
