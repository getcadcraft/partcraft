/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-border.js (0.15 MW.663): a drawing's own border and title block (part.drawing.border), as plain lines and words.
 * DOM-free, imports nothing, so part.js can read files with it. 64-bit floats; millimeters, y up, from the lower-left corner.
 *
 *   border { name, w, h,                          the sheet size it was read for
 *            lines: [[x1, y1, x2, y2, heavy 0|1]],
 *            texts: [{ x, y, size, text, anchor, bold?, rot? }] }     words may hold {title}, {date} … (FIELDS)
 *
 * It is drawn on any sheet of the same shape (sides in the same proportion within 2 %), stretched to fit.
 */
export const MAX_BORDER_SEGS = 6000, MAX_BORDER_TEXTS = 200, MAX_BORDER_WORDS = 200, ASPECT_TOL = 0.02;
/** The words in braces a border text may hold; each is filled from the drawing's title block. */
export const FIELDS = ['title', 'drawn_by', 'date', 'scale', 'sheet', 'material', 'number', 'revision', 'company', 'checked_by', 'approved_by', 'size', 'mass', 'tolerance', 'finish'];

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const at = (v) => num(v, -20000, 20000);

/** A clean copy of a border from a file or the browser's store, or null. */
export function readBorder(b) {
  if (!b || typeof b !== 'object' || !num(b.w, 50, 6000) || !num(b.h, 50, 6000) || !Array.isArray(b.lines) || !Array.isArray(b.texts)) return null;
  if (b.lines.length > MAX_BORDER_SEGS || b.texts.length > MAX_BORDER_TEXTS) return null;
  const lines = [];
  for (const g of b.lines) { if (!Array.isArray(g) || !at(g[0]) || !at(g[1]) || !at(g[2]) || !at(g[3])) return null; lines.push([g[0], g[1], g[2], g[3], g[4] ? 1 : 0]); }
  const texts = [];
  for (const q of b.texts) {
    if (!q || !at(q.x) || !at(q.y) || !num(q.size, 0.1, 500) || typeof q.text !== 'string') return null;
    const text = q.text.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').slice(0, MAX_BORDER_WORDS);
    if (!text.trim()) continue;
    texts.push({ x: q.x, y: q.y, size: q.size, text, anchor: q.anchor === 'middle' || q.anchor === 'end' ? q.anchor : 'start', ...(q.bold ? { bold: true } : {}), ...(num(q.rot, -360, 360) && q.rot ? { rot: q.rot } : {}) });
  }
  if (!lines.length && !texts.length) return null;
  return { name: String(b.name ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, 80), w: b.w, h: b.h, lines, texts };
}

/** Do a W × H sheet and a w × h one have the same shape (within 2 %)? */
export const sameShape = (w, h, W, H) => Math.abs((w / h) / (W / H) - 1) <= ASPECT_TOL;

/** The words with each {field} that is in `values` filled in, then {prop:Name} and {param:name} through `lookup` (MW.1021); other braces stay as written. */
export const fillFields = (text, values, lookup = null) => String(text).replace(/\{([a-z_]+|(?:prop|param):[^{}]*)\}/g, (m, k) => (Object.hasOwn(values, k) ? String(values[k] ?? '') : lookup?.(k) ?? m));

/** The border on a W × H sheet → { thin, heavy, texts }, or null when the sheet's shape is another. */
export function placeBorder(border, W, H, values, lookup = null) {
  if (!border || !sameShape(border.w, border.h, W, H)) return null;
  const kx = W / border.w, ky = H / border.h, k = Math.min(kx, ky);
  const thin = [], heavy = [];
  for (const g of border.lines) (g[4] ? heavy : thin).push([g[0] * kx, g[1] * ky, g[2] * kx, g[3] * ky]);
  const texts = [];
  for (const q of border.texts) {
    const text = fillFields(q.text, values, lookup);
    if (text.trim()) texts.push({ x: q.x * kx, y: q.y * ky, size: q.size * k, text, anchor: q.anchor, ...(q.bold ? { bold: true } : {}), ...(q.rot ? { rot: q.rot } : {}) });
  }
  return { thin, heavy, texts };
}
