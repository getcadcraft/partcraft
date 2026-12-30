/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-sheet-copy.js (0.15 MW.737): a second copy of a whole drawing sheet with what is on it: its views (with their
 * breaks and broken-out sections), dimensions, center marks, ordinates, symbols, notes, tables, pictures and free lines.
 * Every copy has a new id; a section, detail, auxiliary or projected view whose parent is on the sheet points at the copied
 * parent, and what hangs on a view or an alignment line points at the copied one. Sheet 1's own views (front, top, right,
 * isometric, section, detail) become added views of the same kind. One per drawing and so not copied: title block,
 * revision table, hole table, hole dimensions and an assembly's parts list. DOM-free; the caller makes it one undo step.
 */
import * as M from './drawing-model.js';
import { nextOf, MAX_DIMS, MAX_MARKS, MAX_ORDINATES } from './drawing-dim-store.js';
import { MAX_ITEMS, MAX_PICTURES_TOTAL, pictureBytes } from './drawing-items.js';
import { t } from './i18n.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
const r3 = (v) => Math.round(v * 1000) / 1000;
const MAIN = ['front', 'top', 'right'];
const MAX_SYMBOLS = 500;   // gdt.js readNotes

/** A view of the drawing as the definition of an added view (without id). */
function defOf(d, id) {
  const v = M.addedView(d, id);
  if (v) { const { id: _id, ...rest } = v; return clone(rest); }
  if (MAIN.includes(id)) return { type: 'standard', std: id, main: id };
  if (id === 'iso') return { type: 'standard', std: 'iso' };
  if (id === 'section') return { type: 'section', look: d.section.of, letter: 'A', ...(d.section.at !== undefined ? { at: d.section.at } : {}) };
  const q = d.detail;
  return { type: 'detail', of: q.of, at: [...q.at], r: q.r, scale: q.scale, letter: 'B', ...(q.shape ? { shape: q.shape, pts: clone(q.pts) } : {}), ...(q.border ? { border: q.border } : {}) };
}

/**
 * Copy sheet `id` → { id: the new sheet, views: { old view id: new }, count: the things copied }. `maps` are the composed
 * views of the sheet (drawing.js composeSheet) and `scale` its scale, so every copy stands where its original stands, at
 * the size it is drawn there (a view reduced to find room keeps that size). Throws when the drawing has no room for the
 * copy; try it on a clone first.
 */
export function duplicateSheet(d, id, { maps = {}, scale = null, copyName = (n) => n } = {}) {
  const all = M.sheetsOf(d), src = all.find((s) => s.id === id);
  if (!src) throw new Error(t('draw.err.no_view'));
  const own = (d.sheets || []).find((s) => s.id === id);
  const props = own ? clone(own) : { size: src.size, ...(src.portrait ? { portrait: true } : {}), ...(src.scale ? { scale: src.scale } : {}), ...(src.margins ? { margins: clone(src.margins) } : {}), ...(src.dimEnd ? { dimEnd: src.dimEnd } : {}), ...(src.leaderEnd ? { leaderEnd: src.leaderEnd } : {}) };
  delete props.id;
  if (src.name) props.name = String(copyName(src.name)).slice(0, 40).trim();
  const views = M.viewIds(d).filter((k) => M.viewSheet(d, k) === id);
  const sheet = M.addSheet(d, props);
  // next to its original in the list
  const added = d.sheets.pop();
  d.sheets.splice(d.sheets.findIndex((s) => s.id === id) + 1, 0, added);

  // parents before the views made from them
  const depth = (k) => { let n = 0; for (let p = M.parentOf(d, k); p && n < 100; p = M.parentOf(d, p)) n++; return n; };
  const order = views.map((k, i) => [k, depth(k), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map((x) => x[0]);
  const ids = new Map(), was = new Map(order.map((k) => [k, { layout: clone(M.layoutOf(d, k)), align: M.alignOf(d, k), breaks: clone(M.breaksFor(d, k)), outs: clone((d.breakouts || []).filter((b) => b.of === k)) }]));
  for (const k of order) {
    const def = defOf(d, k);
    if (def.of && ids.has(def.of)) def.of = ids.get(def.of);
    ids.set(k, M.addView(d, def, sheet));
  }
  for (const k of order) {
    const made = ids.get(k), w = was.get(k), m = maps[k];
    const { sheet: _s, hidden: _h, align, ...rest } = w.layout;
    // sheet 1's top and right line up with front by themselves; their copies are told to
    const lined = align || (MAIN.includes(k) && w.align?.axis === 'fold' ? { to: w.align.to, axis: k === 'top' ? 'v' : 'h' } : null);
    // a view that had no room in line with its parent stays free, so holding its place does not pull it into line
    const parent = M.defaultAlign(d, made) && maps[M.parentOf(d, k)];
    const loose = !!(m && parent && !m.lined && !lined && Math.min(Math.abs(m.x + m.w / 2 - parent.x - parent.w / 2), Math.abs(m.y + m.h / 2 - parent.y - parent.h / 2)) > 5);
    const smaller = !!(m && scale && !rest.scale && M.addedView(d, made)?.type !== 'detail' && Math.abs(m.s - scale) > 1e-12);
    M.setLayout(d, made, { ...rest, ...(smaller ? { scale: m.s } : {}), ...(loose ? { free: true } : {}), ...(lined && ids.has(lined.to) ? { align: { to: ids.get(lined.to), axis: lined.axis } } : {}), ...(m ? { at: [r3(m.x + m.w / 2), r3(m.y + m.h / 2)] } : {}) });
    for (const b of w.breaks) M.addBreak(d, { of: made, axis: b.axis, from: b.from, to: b.to });
    for (const b of w.outs) M.addBreakout(d, { ...b, of: made });
  }
  let count = ids.size;

  // dimensions, center marks and ordinates of those views
  const dimIds = new Map();
  for (const [key, prefix, max] of [['dims', 'm', MAX_DIMS], ['marks', 'c', MAX_MARKS], ['ordinates', 'o', MAX_ORDINATES]]) {
    const mine = (d[key] || []).filter((q) => ids.has(q.view));
    if ((d[key]?.length || 0) + mine.length > max) throw new Error(t('draw.dim.err.too_many', { n: max }));
    for (const q of mine) {
      const c = { ...clone(q), id: M.newId(d, prefix), view: ids.get(q.view) };
      if (key === 'dims') dimIds.set(q.id, c.id);   // MW.1755
      d[key] = [...d[key], c];
    }
    count += mine.length;
  }

  // notes, tables, hatch, pictures, free lines, leaders, balloons: on the sheet itself or on one of its views
  const items = (d.items || []).filter((q) => (q.view ? ids.has(q.view) : q.sheet === id));
  if ((d.items?.length || 0) + items.length > MAX_ITEMS) throw new Error(t('draw.item.err.too_many', { n: MAX_ITEMS }));
  if (pictureBytes(d) + pictureBytes({ items }) > MAX_PICTURES_TOTAL) throw new Error(t('draw.item.err.pictures_full'));
  const itemIds = new Map();
  for (const q of items) {
    const c = { ...clone(q), id: nextOf(d, 'a'), ...(q.view ? { view: ids.get(q.view) } : { sheet }) };
    itemIds.set(q.id, c.id);
    d.items = [...d.items, c];
  }
  const symbols = (d.notes || []).filter((q) => ids.has(q.view));
  if ((d.notes?.length || 0) + symbols.length > MAX_SYMBOLS) throw new Error(t('mw737.sheet.err.symbols', { n: MAX_SYMBOLS }));
  const used = new Set((d.notes || []).map((n) => n.id));
  let next = 1;
  const symbolCopies = symbols.map((q) => {
    while (used.has('g' + next)) next++;
    used.add('g' + next);
    const c = { ...clone(q), id: 'g' + next, view: ids.get(q.view) };
    if (c.dim !== undefined) { if (dimIds.has(c.dim)) c.dim = dimIds.get(c.dim); else delete c.dim; }   // MW.1755: the copy hangs on the copy's dimension
    return c;
  });
  if (symbolCopies.length) d.notes = [...d.notes, ...symbolCopies];
  // what sat on an alignment line sits on the copied line
  for (const c of [...symbolCopies, ...(d.items || []).filter((q) => [...itemIds.values()].includes(q.id))]) {
    if (c.on === undefined) continue;
    if (itemIds.has(c.on)) c.on = itemIds.get(c.on); else { delete c.on; delete c.t; }
  }
  count += items.length + symbols.length;
  return { id: sheet, views: Object.fromEntries(ids), count };
}
