/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-items.js (0.12 ORS4.13): the things a person adds to a drawing sheet that are not views or dimensions, as saved in
 * part.drawing.items (and, for an assembly, in asm.drawing.items). The store: reading from an untrusted file and every edit,
 * including copy and paste and aligning. DOM-free; the geometry is drawing-items-draw.js, the tools drawing-items-ui.js.
 *
 * Every item is { id:'a<n>', kind, … } and lives either on a sheet (sheet:'s1'…, in sheet millimetres, so it stays put) or on
 * a view (view: id, in view millimetres, so it follows the view as it is moved, scaled or taken to another sheet).
 *   note     { sheet, at:[x,y] (top left), s (MTEXT text, CadCraft's codes; "\P" starts a line), h, w? (wrap width), bold?, frame? }
 *   leader   { view, at:[u,v], off:[mm] (to where the text starts), s, h, bold?, frame?, head:'arrow'|'dot'|'none', ref? }
 *   table    { sheet, at:[x,y] (top left), table: a table record of CadCraft's tables.js (draftkit/tables.js) }
 *   hatch    { view|sheet, loops:[[x,y,x,y,…]…] (even-odd), pattern, scale, angle (degrees), outline? }
 *   picture  { sheet, at:[x,y] (lower left), w, h, data:'data:image/jpeg;base64,…' }
 *   sketch   { view|sheet, shape:'line'|'poly'|'rect'|'circle', pts:[[x,y]…], closed?, pen, ends:'none'|'end'|'both' }
 *   revtag   { view|sheet, at, rid: the id of a revision table row, or null = the next revision to be issued }
 *   balloon  { view, inst (assembly part id), p:[x,y,z] (on that part, in its own axes), at:[u,v] (where it was last), off:[mm] }
 */
import { cleanTable } from './draftkit/tables.js';
import { nextOf } from './drawing-dim-store.js';
import { readAnchor } from './drawing-anchors.js';
import { t } from './i18n.js';

export const ITEM_KINDS = ['note', 'leader', 'table', 'hatch', 'picture', 'sketch', 'revtag', 'balloon'];
export const HEADS = ['arrow', 'dot', 'none'];
export const PENS = ['visible', 'thin', 'hidden', 'chain'];
export const ENDS = ['none', 'end', 'both'];
export const SHAPES = ['line', 'poly', 'rect', 'circle'];
export const MAX_ITEMS = 1000, MAX_TEXT = 4000, MAX_PICTURE = 2 * 1024 * 1024, MAX_PICTURES_TOTAL = 6 * 1024 * 1024, MAX_POINTS = 4000;
export const MAX_TABLE_CELLS = 1500;
const VIEW_REF = /^(front|top|right|iso|section|detail|v[1-9]\d{0,4})$/;
const SHEET_REF = /^s[1-9]\d{0,4}$/;
const PICTURE = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const copy = (x) => JSON.parse(JSON.stringify(x));

export const itemById = (d, id) => (d?.items || []).find((q) => q.id === id) || null;

export function addItem(d, def) {
  if ((d.items || []).length >= MAX_ITEMS) throw new Error(t('draw.item.err.too_many', { n: MAX_ITEMS }));
  if (def.kind === 'picture' && pictureBytes(d) + def.data.length > MAX_PICTURES_TOTAL) throw new Error(t('draw.item.err.pictures_full'));
  const q = { ...copy(def), id: nextOf(d, 'a') };
  d.items = [...(d.items || []), q];
  return q.id;
}
export const pictureBytes = (d) => (d?.items || []).reduce((s, q) => s + (q.kind === 'picture' ? q.data.length : 0), 0);
export function removeItem(d, id) {
  if (!d.items) return;
  d.items = d.items.filter((q) => q.id !== id);
  if (!d.items.length) delete d.items;
}

/** Move one item by (dx, dy) sheet millimetres; `map` is the view it is on (when it is on a view). */
export function moveItem(q, dx, dy, map = null) {
  const s = map?.s || 1;
  if (q.kind === 'leader' || q.kind === 'balloon') q.off = [r4(q.off[0] + dx), r4(q.off[1] + dy)];
  else if (q.kind === 'hatch') q.loops = q.loops.map((l) => l.map((v, i) => r4(v + (i % 2 ? dy : dx) / (q.view ? s : 1))));
  else if (q.kind === 'sketch') q.pts = q.pts.map((p) => [r4(p[0] + dx / (q.view ? s : 1)), r4(p[1] + dy / (q.view ? s : 1))]);
  else q.at = [r4(q.at[0] + dx / (q.view ? s : 1)), r4(q.at[1] + dy / (q.view ? s : 1))];
}

// ---------------------------------------------------------------- align and space
export const ALIGN_HOW = ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom', 'hspace', 'vspace'];
/** boxes [{ id, box:[x0,y0,x1,y1] }] → [{ id, dx, dy }] that lines them up, or spaces them with equal gaps. */
export function alignMoves(boxes, how) {
  const list = boxes.filter((b) => b.box);
  if (list.length < (how.endsWith('space') ? 3 : 2)) return [];
  const edge = { left: [0, Math.min], right: [2, Math.max], bottom: [1, Math.min], top: [3, Math.max] }[how];
  if (edge) {
    const [i, pick] = edge, to = pick(...list.map((b) => b.box[i]));
    return list.map((b) => ({ id: b.id, dx: i % 2 ? 0 : to - b.box[i], dy: i % 2 ? to - b.box[i] : 0 }));
  }
  if (how === 'hcenter' || how === 'vcenter') {
    const k = how === 'hcenter' ? 0 : 1;   // hcenter: middles on one upright line
    const to = (Math.min(...list.map((b) => b.box[k])) + Math.max(...list.map((b) => b.box[k + 2]))) / 2;
    return list.map((b) => { const d = to - (b.box[k] + b.box[k + 2]) / 2; return { id: b.id, dx: k ? 0 : d, dy: k ? d : 0 }; });
  }
  const k = how === 'hspace' ? 0 : 1;
  const sorted = [...list].sort((a, b) => (a.box[k] + a.box[k + 2]) - (b.box[k] + b.box[k + 2]));
  const first = sorted[0], last = sorted[sorted.length - 1];
  const inner = sorted.slice(1, -1).reduce((s, b) => s + b.box[k + 2] - b.box[k], 0);
  const gap = (last.box[k] - first.box[k + 2] - inner) / (sorted.length - 1);
  let at = first.box[k + 2] + gap;
  return sorted.map((b, i) => {
    if (!i || i === sorted.length - 1) return { id: b.id, dx: 0, dy: 0 };
    const d = at - b.box[k];
    at += b.box[k + 2] - b.box[k] + gap;
    return { id: b.id, dx: k ? 0 : d, dy: k ? d : 0 };
  });
}

// ---------------------------------------------------------------- copy and paste (symbols of gdt.js and every item)
/** The symbols and items with these ids, ready to paste (also into another drawing). */
export function copyObjects(d, ids) {
  const want = new Set(ids);
  return { notes: copy((d.notes || []).filter((q) => want.has(q.id))), items: copy((d.items || []).filter((q) => want.has(q.id))) };
}
/**
 * Paste onto sheet `sheetId`. `maps` are that sheet's views, `shift` the offset in paper millimetres that keeps a copy from
 * hiding its original. A symbol keeps the point it points at when its view is on this sheet (its box is shifted); when it is
 * not, it goes to the first view that is (without the hold on the old edge). `hasInst(id)` says which assembly parts exist
 * (a balloon is only pasted where its part is). → the new ids.
 */
export function pasteObjects(d, clip, { sheetId = 's1', maps = {}, shift = [6, -6], hasInst = null } = {}) {
  const made = [];
  const home = (q) => (maps[q.view] ? q.view : Object.keys(maps)[0] || null);
  const rehome = (q) => {
    const v = home(q);
    if (!v) return false;
    if (v !== q.view) { q.view = v; delete q.ref; }
    return true;
  };
  for (const src of clip?.notes || []) {
    const q = copy(src);
    if (!rehome(q)) continue;
    let k = 1; const used = new Set((d.notes || []).map((n) => n.id));
    while (used.has('g' + k)) k++;
    q.id = 'g' + k;
    q.off = [r4(q.off[0] + shift[0]), r4(q.off[1] + shift[1])];
    d.notes = [...(d.notes || []), q];
    made.push(q.id);
  }
  for (const src of clip?.items || []) {
    const q = copy(src);
    if (q.kind === 'balloon' && !(hasInst && hasInst(q.inst))) continue;
    if (q.view) {
      const was = q.view;
      if (!rehome(q)) continue;
      if (q.kind === 'balloon' && was !== q.view) q.off = [10, 10];
    } else q.sheet = sheetId;
    moveItem(q, shift[0], shift[1], q.view ? maps[q.view] : null);
    delete q.id;
    made.push(addItem(d, q));
  }
  return made;
}

// ---------------------------------------------------------------- reading an untrusted file
const num = (v, lim = 1e7) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= lim;
const pt = (p, lim) => Array.isArray(p) && p.length === 2 && num(p[0], lim) && num(p[1], lim);
export const cleanText = (s) => String(s ?? '').replace(/\r\n?|\n/g, '\\P').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, MAX_TEXT);

export function readItem(m) {
  if (!m || typeof m !== 'object' || !ITEM_KINDS.includes(m.kind) || typeof m.id !== 'string' || !/^a[1-9]\d{0,5}$/.test(m.id)) return null;
  const q = { id: m.id, kind: m.kind };
  const onView = () => { if (typeof m.view !== 'string' || !VIEW_REF.test(m.view)) return false; q.view = m.view; return true; };
  const onSheet = () => { if (typeof m.sheet !== 'string' || !SHEET_REF.test(m.sheet)) return false; q.sheet = m.sheet; return true; };
  const host = () => (m.view !== undefined ? onView() : onSheet());
  const text = () => {
    if (typeof m.s !== 'string' || !num(m.h, 100) || m.h < 1) return false;
    q.s = cleanText(m.s); q.h = m.h;
    if (m.bold) q.bold = true;
    if (m.frame) q.frame = true;
    return true;
  };
  if (m.kind === 'note') {
    if (!onSheet() || !pt(m.at, 5000) || !text()) return null;
    q.at = [...m.at];
    if (m.w !== undefined) { if (!num(m.w, 2000) || m.w < 5) return null; q.w = m.w; }
  } else if (m.kind === 'leader') {
    if (!onView() || !pt(m.at, 1e6) || !pt(m.off, 3000) || !text() || !HEADS.includes(m.head)) return null;
    q.at = [...m.at]; q.off = [...m.off]; q.head = m.head;
    if (m.ref !== undefined && m.ref !== null) { const r = readAnchor(m.ref); if (!r || r.k === 'uv') return null; q.ref = r; }
  } else if (m.kind === 'table') {
    if (!onSheet() || !pt(m.at, 5000)) return null;
    const tb = cleanTable(m.table);
    if (!tb || tb.rows.length * tb.cols.length > MAX_TABLE_CELLS) return null;
    q.at = [...m.at]; q.table = tb;
  } else if (m.kind === 'hatch') {
    if (!host() || !Array.isArray(m.loops) || !m.loops.length || m.loops.length > 200 || !num(m.scale, 1000) || !(m.scale >= 0.01) || !num(m.angle, 360)) return null;
    if (!m.loops.every((l) => Array.isArray(l) && l.length >= 6 && l.length % 2 === 0 && l.every((v) => num(v))) || m.loops.reduce((s, l) => s + l.length / 2, 0) > MAX_POINTS) return null;
    if (typeof m.pattern !== 'string' || !/^[A-Z0-9_-]{1,31}$/.test(m.pattern)) return null;
    Object.assign(q, { loops: m.loops.map((l) => [...l]), pattern: m.pattern, scale: m.scale, angle: m.angle });
    if (m.outline) q.outline = true;
  } else if (m.kind === 'picture') {
    if (!onSheet() || !pt(m.at, 5000) || !num(m.w, 2000) || !num(m.h, 2000) || !(m.w >= 1 && m.h >= 1)) return null;
    if (typeof m.data !== 'string' || m.data.length > MAX_PICTURE || !PICTURE.test(m.data)) return null;
    Object.assign(q, { at: [...m.at], w: m.w, h: m.h, data: m.data });
  } else if (m.kind === 'sketch') {
    if (!host() || !SHAPES.includes(m.shape) || !PENS.includes(m.pen) || !ENDS.includes(m.ends) || !Array.isArray(m.pts) || m.pts.length < 2 || m.pts.length > MAX_POINTS || !m.pts.every((p) => pt(p))) return null;
    if (m.shape !== 'poly' && m.pts.length !== 2) return null;
    Object.assign(q, { shape: m.shape, pts: m.pts.map((p) => [...p]), pen: m.pen, ends: m.ends });
    if (m.closed) q.closed = true;
  } else if (m.kind === 'revtag') {
    if (!host() || !pt(m.at) || !(m.rid === null || (typeof m.rid === 'string' && /^r[1-9]\d{0,5}$/.test(m.rid)))) return null;
    q.at = [...m.at]; q.rid = m.rid;
  } else {
    if (!onView() || typeof m.inst !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(m.inst) || !Array.isArray(m.p) || m.p.length !== 3 || !m.p.every((v) => num(v)) || !pt(m.at, 1e7) || !pt(m.off, 3000)) return null;
    Object.assign(q, { inst: m.inst, p: [...m.p], at: [...m.at], off: [...m.off] });
  }
  return q;
}

/** part.drawing.items of a file → clean copies in out.items, or throw. */
export function readItems(d, out) {
  if (d.items === undefined || d.items === null) return;
  const bad = () => new Error(t('draw.err.file_bad'));
  if (!Array.isArray(d.items) || d.items.length > MAX_ITEMS) throw bad();
  const ids = new Set();
  const list = d.items.map((m) => { const q = readItem(m); if (!q || ids.has(q.id)) throw bad(); ids.add(q.id); return q; });
  if (pictureBytes({ items: list }) > MAX_PICTURES_TOTAL) throw bad();
  if (list.length) out.items = list;
}
