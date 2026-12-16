/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-color.js (0.14 MW.178): a color of its own for the notes, dimensions, balloons and symbols of a drawing sheet.
 * DOM-free; the panels are drawing-color-ui.js.
 *
 *   item.color / symbol.color / dimension.color = '#rrggbb'   absent = black (so an older drawing is written as before)
 *   drawing.colors = { notes?, dims?, balloons?, symbols? }   what a newly placed thing of that kind starts with
 *
 * Notes: notes, leader notes, tables. Symbols: datums, tolerance frames, finish, edge and welding symbols, revision tags, free lines.
 * In a composed sheet a stroke set, fill or text carries .color only when it is not black.
 */
export const PALETTE = [['black', null], ['red', '#c0161c'], ['blue', '#1447b8'], ['green', '#17803d'], ['orange', '#d06000'], ['gray', '#6b6b6b']];
export const COLOR_KINDS = ['notes', 'dims', 'balloons', 'symbols'];
const KIND_OF = { note: 'notes', leader: 'notes', table: 'notes', balloon: 'balloons', revtag: 'symbols', sketch: 'symbols', datum: 'symbols', fcf: 'symbols', finish: 'symbols', weld: 'symbols', edge: 'symbols' };

/** '#rrggbb' in lower case, or null for black and for anything that is not a color. */
export function readColor(v) {
  if (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v)) return null;
  const c = v.toLowerCase();
  return c === '#000000' ? null : c;
}
export function readColors(raw) {
  const out = {};
  for (const k of COLOR_KINDS) { const c = readColor(raw?.[k]); if (c) out[k] = c; }
  return Object.keys(out).length ? out : null;
}

/** MW.654: the kinds of model line a drawing can give a color of their own (drawing.lineColors; absent = black). */
export const LINE_KINDS = ['visible', 'hidden', 'center', 'section', 'tangent'];
export function readLineColors(raw) {
  const out = {};
  for (const k of LINE_KINDS) { const c = readColor(raw?.[k]); if (c) out[k] = c; }
  return Object.keys(out).length ? out : null;
}
export function setLineColor(d, kind, color) {
  if (!LINE_KINDS.includes(kind)) return;
  const all = { ...(d.lineColors || {}) }, c = readColor(color);
  if (c) all[kind] = c; else delete all[kind];
  if (Object.keys(all).length) d.lineColors = all; else delete d.lineColors;
}

/** Every thing of a drawing that can have a color → [[object, kind]]. */
const colorables = (d) => [
  ...(d?.items || []).filter((q) => KIND_OF[q.kind]).map((q) => [q, KIND_OF[q.kind]]),
  ...(d?.notes || []).filter((q) => KIND_OF[q.kind]).map((q) => [q, 'symbols']),
  ...(d?.dims || []).map((q) => [q, 'dims']),
  ...(d?.ordinates || []).map((q) => [q, 'dims']),   // MW.188
];
export const colorableIds = (d, ids) => colorables(d).filter(([q]) => ids.includes(q.id)).map(([q]) => q.id);
export const colorOf = (d, id) => colorables(d).find(([q]) => q.id === id)?.[0].color || null;
export function setColor(d, ids, color) {
  const c = readColor(color);
  for (const [q] of colorables(d)) if (ids.includes(q.id)) { if (c) q.color = c; else delete q.color; }
}
export function setDefaultColor(d, kind, color) {
  const all = { ...(d.colors || {}) }, c = readColor(color);
  if (c) all[kind] = c; else delete all[kind];
  if (Object.keys(all).length) d.colors = all; else delete d.colors;
}
/** The ids there are now; after a change, startColors gives what is new its kind's color. */
export const idsNow = (d) => new Set(colorables(d).map(([q]) => q.id));
export function startColors(d, had) {
  if (!d?.colors) return;
  for (const [q, kind] of colorables(d)) if (!had.has(q.id) && !q.color && d.colors[kind]) q.color = d.colors[kind];
}

/** '#rrggbb' → [r, g, b] from 0 to 1 (PDF). */
export const rgbUnit = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** A composed sheet with every line, fill and word black (Print in black). Pictures stay as they are. */
export function blackSheet(sheet) {
  const plain = (q) => { if (!q.color) return q; const { color: _c, ...rest } = q; return rest; };
  const { lineColors: _lc, ...all } = sheet;   // MW.654: black layers too
  return {
    ...all, strokes: sheet.strokes.map(plain), fills: sheet.fills.map(plain), texts: sheet.texts.map(plain),
    ...(sheet.statusStamp ? { statusStamp: { ...sheet.statusStamp, color: { rgb: [0, 0, 0], aci: 7, hex: '#000000' } } } : {}),
  };
}
