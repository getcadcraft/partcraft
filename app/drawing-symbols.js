/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-symbols.js (0.17 ORS4.42): the person's own drawn symbols. A symbol is what was selected on a drawing (lines, text, tags, symbols),
 * named and kept in this browser; placing one pastes an independent copy. Saving under a name that exists replaces it, which is how a symbol
 * is edited: place it, change it, save it again.
 */
import { readItem } from './drawing-items.js';

export const SYMBOL_KEY = 'partcraft.drawingSymbols';
export const MAX_SYMBOLS = 50;
export const MAX_SYMBOL_BYTES = 500000;
export const cleanSymbolName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);

/** What may be kept: the items that read back, and the drawing's own symbols (datum, finish and the like) as copied. */
export function cleanClip(clip) {
  const items = (Array.isArray(clip?.items) ? clip.items : []).filter((q) => q && q.kind !== 'balloon' && q.kind !== 'guide' && readItem({ ...q }));
  const notes = (Array.isArray(clip?.notes) ? clip.notes : []).filter((q) => q && typeof q === 'object' && typeof q.kind === 'string' && Array.isArray(q.off) && Array.isArray(q.at));
  return items.length + notes.length ? { notes, items } : null;
}
export function loadSymbols(store = globalThis.localStorage) {
  try {
    const list = JSON.parse(store.getItem(SYMBOL_KEY) || '[]');
    return (Array.isArray(list) ? list : []).map((e) => ({ name: cleanSymbolName(e?.name), clip: cleanClip(e?.clip) })).filter((e) => e.name && e.clip).slice(0, MAX_SYMBOLS);
  } catch { return []; }
}
const write = (list, store) => { try { store.setItem(SYMBOL_KEY, JSON.stringify(list)); return true; } catch { return false; } };
/** → null when kept, else 'name' | 'empty' | 'big' | 'full' | 'store'. */
export function saveSymbol(name, clip, store = globalThis.localStorage) {
  const n = cleanSymbolName(name), c = cleanClip(clip);
  if (!n) return 'name';
  if (!c) return 'empty';
  if (JSON.stringify(c).length > MAX_SYMBOL_BYTES) return 'big';
  const list = loadSymbols(store), i = list.findIndex((e) => e.name === n);
  if (i >= 0) list[i] = { name: n, clip: c };
  else if (list.length >= MAX_SYMBOLS) return 'full';
  else list.push({ name: n, clip: c });
  return write(list, store) ? null : 'store';
}
export const deleteSymbol = (name, store = globalThis.localStorage) => write(loadSymbols(store).filter((e) => e.name !== name), store);
