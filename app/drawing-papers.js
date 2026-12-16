/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-papers.js (0.15 MW.654): the sheet sizes of a drawing. DOM-free, imports nothing, so part.js can read files with it.
 *
 * A sheet is stored as a KEY (part.drawing.sheet, sheets[i].size):
 *   'a4' … 'a0'            ISO 216, landscape
 *   'ansi-a' … 'ansi-e'    ASME Y14.1 (inches × 25.4)
 *   'a4x3' …               the elongated sizes of ISO 5457: the short side of the base sheet taken n times, by its long side
 *                          (A4×3 = 3 × 210 = 630 by 297; A3×3 = 3 × 297 = 891 by 420), with the standard's own millimeters
 *                          where they are rounded (A4×4 = 841, A4×5 = 1051, A3×4 = 1189)
 *   'custom:<w>x<h>'       a size of your own in millimeters, as typed: width by height (portrait does not turn it)
 */
export const PAPERS = {
  a4: [297, 210], a3: [420, 297], a2: [594, 420], a1: [841, 594], a0: [1189, 841],
  'ansi-a': [279.4, 215.9], 'ansi-b': [431.8, 279.4], 'ansi-c': [558.8, 431.8], 'ansi-d': [863.6, 558.8], 'ansi-e': [1117.6, 863.6],
  a4x3: [630, 297], a4x4: [841, 297], a4x5: [1051, 297], a3x3: [891, 420], a3x4: [1189, 420],
};
export const LONG_KEYS = ['a4x3', 'a4x4', 'a4x5', 'a3x3', 'a3x4'];
/** The smallest and largest side of a sheet of your own, mm (the title block needs room; a PDF page ends at 5080). */
export const CUSTOM_MIN = 150, CUSTOM_MAX = 5000;

const CUSTOM = /^custom:(\d{3,4}(?:\.\d{1,3})?)x(\d{3,4}(?:\.\d{1,3})?)$/;
const fits = (v) => Number.isFinite(v) && v >= CUSTOM_MIN && v <= CUSTOM_MAX;
/** [w, h] of a 'custom:…' key, or null. */
export function customDims(key) {
  const m = typeof key === 'string' ? CUSTOM.exec(key) : null;
  if (!m) return null;
  const w = Number(m[1]), h = Number(m[2]);
  return fits(w) && fits(h) ? [w, h] : null;
}
/** The key of a size of your own in millimeters (kept to a thousandth), or null when a side is out of range. */
export function customKey(w, h) {
  const r = (v) => Math.round(v * 1000) / 1000;
  return fits(r(w)) && fits(r(h)) ? 'custom:' + r(w) + 'x' + r(h) : null;
}
export const isPaperKey = (k) => typeof k === 'string' && (Object.hasOwn(PAPERS, k) || !!customDims(k));
/** [w, h] in millimeters as stored (landscape for the named sizes); A3 for a key that is not a size. */
export const paperDims = (k) => (Object.hasOwn(PAPERS, k) ? PAPERS[k] : customDims(k) || PAPERS.a3);
/** [w, h] of the sheet as it stands. A size of your own is what was typed, whichever way the orientation says. */
export const paperOf = (key, portrait = false) => { const [w, h] = paperDims(key); return portrait && !customDims(key) ? [h, w] : [w, h]; };
/** The short name for the title block: "A3", "ANSI B", "A4×3", "500 × 250". */
export function paperName(k) {
  const c = customDims(k);
  if (c) return c[0] + ' × ' + c[1];
  if (String(k).startsWith('ansi')) return 'ANSI ' + String(k).slice(5).toUpperCase();
  return String(k).toUpperCase().replace('X', '×');
}
/** A sheet key in words: "A3 (420 × 297 mm)", "ANSI B (17 × 11 in)", "500 × 250 mm". */
export function sheetLabel(k) {
  if (customDims(k)) return paperName(k) + ' mm';
  const [w, h] = paperDims(k);
  return String(k).startsWith('ansi') ? `${paperName(k)} (${+(w / 25.4).toFixed(1)} × ${+(h / 25.4).toFixed(1)} in)` : `${paperName(k)} (${w} × ${h} mm)`;
}
