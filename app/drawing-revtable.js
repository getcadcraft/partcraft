/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-revtable.js (0.16 MW.1016): the revision table's columns: which are drawn, in what order, under what headings and
 * how wide. DOM-free; the sheet (drawing.js), the panel, the file readers and the templates all ask here.
 *
 *   drawing.revTable = { cols: [{ k: 'rev' | 'desc' | 'date' | 'by', head?: 1 to 24 characters, w?: 4 to 120 mm }] }
 * The list's order is the order drawn, a column left out is not drawn, 'rev' is always there. No key: today's table.
 */
export const REV_KEYS = Object.freeze(['rev', 'desc', 'date', 'by']);
export const REV_WIDTHS = Object.freeze({ rev: 12, date: 22, by: 18 });   // desc takes what is left of the block
export const REV_HEAD_MAX = 24, REV_W_MIN = 4, REV_W_MAX = 120;
const DESC_MIN = 20, BLOCK = 150, ROOM = 40;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/** A clean copy of a file's `revTable`, or null when it is not a good one. */
export function readRevTable(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.cols) || !raw.cols.length || raw.cols.length > REV_KEYS.length) return null;
  const seen = new Set(), cols = [];
  for (const c of raw.cols) {
    if (!c || typeof c !== 'object' || !REV_KEYS.includes(c.k) || seen.has(c.k)) return null;
    seen.add(c.k);
    const out = { k: c.k };
    if (c.head !== undefined) { if (typeof c.head !== 'string' || !c.head.length || c.head.length > REV_HEAD_MAX || CONTROL.test(c.head)) return null; out.head = c.head; }
    if (c.w !== undefined) { if (!Number.isFinite(c.w) || c.w < REV_W_MIN || c.w > REV_W_MAX) return null; out.w = c.w; }
    cols.push(out);
  }
  return seen.has('rev') ? { cols } : null;
}

/**
 * The columns drawn on a sheet `sheetW` wide whose border stands `margin` in from the edge:
 * { cols: [{ k, head (null = the default word), w }], width, cramped (the typed widths do not fit) }.
 * With typed widths that do not fit, the description gives way first, then every column shrinks alike.
 */
export function revColumns(revTable, sheetW, margin) {
  const cap = sheetW - 2 * margin - ROOM, base = Math.min(BLOCK, cap);
  const list = revTable?.cols || REV_KEYS.map((k) => ({ k }));
  const cols = list.map((c) => ({ k: c.k, head: c.head || null, w: c.w ?? REV_WIDTHS[c.k] ?? 0 }));
  const fixed = cols.reduce((n, c) => n + (c.k === 'desc' ? 0 : c.w), 0);
  const desc = cols.find((c) => c.k === 'desc');
  if (desc) desc.w = list.find((c) => c.k === 'desc').w ?? (revTable ? Math.max(DESC_MIN, base - fixed) : base - fixed);
  let width = fixed + (desc ? desc.w : 0), cramped = false;
  if (revTable && width > cap + 1e-9) {
    cramped = true;
    if (desc) { desc.w = Math.max(Math.min(DESC_MIN, desc.w), desc.w - (width - cap)); width = fixed + desc.w; }
    if (width > cap) { for (const c of cols) c.w *= cap / width; width = cap; }
  }
  return { cols, width: revTable ? width : base, cramped };
}
