/* SPDX-License-Identifier: Apache-2.0 */
/** sheet-limits.js — 0.14 MW.294: the Check sheet metal limits table (part.sheetCheck) and its reader. DOM-free, no imports: part.js reads it. */
/** The starting rows: factors of ours (× thickness), shown with "check with your shop". */
export const DEFAULT_ROWS = [
  { name: 'Mild steel', r: 1.0, f: 4, h: 2 },   // i18n-ignore: starting material names of the user's own editable table, stored in the part file
  { name: 'Stainless steel', r: 1.5, f: 4, h: 2.5 },   // i18n-ignore: starting material names of the user's own editable table, stored in the part file
  { name: 'Aluminium', r: 1.0, f: 4, h: 2 },
];
export const defaultLimits = () => ({ rows: DEFAULT_ROWS.map((r) => ({ ...r })), use: 0, stock: null });
const factor = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** A clean table from untrusted data, or null (the part then uses the starting values). A bad row is dropped. */
export function cleanSheetCheck(j) {
  if (!j || typeof j !== 'object') return null;
  const rows = [];
  if (Array.isArray(j.rows)) for (const r of j.rows.slice(0, 40)) {
    if (!r || typeof r !== 'object' || !factor(r.r, 0, 100) || !factor(r.f, 0, 1000) || !factor(r.h, 0, 1000)) continue;
    rows.push({ name: String(r.name ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 60), r: r.r, f: r.f, h: r.h });
  }
  if (!rows.length) return null;
  const s = j.stock;
  const stock = s && factor(s.w, 0.01, 1e6) && factor(s.h, 0.01, 1e6) ? { w: s.w, h: s.h } : null;
  const use = Number.isInteger(j.use) && j.use >= 0 && j.use < rows.length ? j.use : 0;
  return { rows, use, stock, ...(factor(j.stretch, 0, 1000) ? { stretch: j.stretch } : {}) };
}
/** 0.16 MW.1430: the most an unrolled contour roll may stretch or shrink before Check lists it, percent. */
export const STRETCH_LIMIT = 5;
export const stretchLimit = (limits) => limits.stretch ?? STRETCH_LIMIT;
export const limitsOf = (part) => part?.sheetCheck || defaultLimits();
export const rowOf = (limits) => limits.rows[limits.use] || limits.rows[0];
