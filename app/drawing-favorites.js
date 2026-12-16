/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-favorites.js (0.14 MW.330): a drawing symbol or note kept with its settings under a name, to place again or apply to
 * others. DOM-free: the records, making an item from one, applying one, the browser list, the file (.pcfav.json) and the block
 * kept in the drawing (part.drawing.favorites / asm.drawing.favorites).
 *
 *   favorite { id:'f<n>', name, kind, settings, text? }
 * `settings` is the item's own record without its place: no id, view, at, off, ref, on, t, sheet, leader points, inst or p.
 * Kinds: the symbols of gdt.js (finish, edge, weld, fcf, datum) and the notes and leaders of drawing-items.js (note, leader).
 */
import { newAnnotation, validate, edgeValues } from './gdt.js';
import { t } from './i18n.js';

export const FAV_KINDS = ['finish', 'edge', 'weld', 'fcf', 'datum', 'note', 'leader'];
export const SYMBOL_KINDS = ['finish', 'edge', 'weld', 'fcf', 'datum'];
export const STORE_KEY = 'partcraft.drawingFavorites';
export const FILE_EXT = '.pcfav.json';
export const FILE_APP = 'PartCraft';
export const FILE_VERSION = 1;
export const MAX_FAVORITES = 200, MAX_NAME = 60;
const PLACE = ['id', 'view', 'at', 'off', 'ref', 'on', 't', 'sheet', 'inst', 'p', 'src', 'box', 'lost', 'missing', 'rid'];
const ID = /^f[1-9]\d{0,5}$/;
const copy = (x) => JSON.parse(JSON.stringify(x));
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, MAX_NAME);

export const nextId = (list) => { const used = new Set(list.map((f) => f.id)); let k = 1; while (used.has('f' + k)) k++; return 'f' + k; };

/** A name suggested from what the item holds, e.g. "Ra 1.6 machined". */
export function suggestName(q) {
  if (q.kind === 'finish') return `${q.param || 'Ra'} ${Number(q.ra)}` + (q.process === 'removal' ? ' ' + t('drawing.fav.name_machined') : q.process === 'noRemoval' ? ' ' + t('drawing.fav.name_no_removal') : '');
  if (q.kind === 'weld') return t('drawing.fav.name_weld', { type: t('draw.weld.type.' + (q.arrow || q.other)?.type) });
  if (q.kind === 'edge') return t('drawing.fav.name_edge', { values: edgeValues(q).join(' / ') });
  if (q.kind === 'fcf') return `${q.char} ${Number(q.tol)}`;
  if (q.kind === 'datum') return t('drawing.fav.name_datum', { letter: q.letter });
  return cleanName(String(q.s || '').replace(/\\P/g, ' ')).slice(0, 30) || t('drawing.fav.name_note');
}

/** A favorite from an item (a gdt.js note or a drawing item): its settings without place, leader points or view link. */
export function fromItem(q, name, list = []) {
  if (!q || !FAV_KINDS.includes(q.kind)) throw new Error(t('drawing.fav.err.kind'));
  const settings = copy(q);
  for (const k of PLACE) delete settings[k];
  delete settings.kind;
  const f = { id: nextId(list), name: cleanName(name) || suggestName(q), kind: q.kind, settings };
  if (q.kind === 'note' || q.kind === 'leader') { f.text = String(q.s ?? ''); delete settings.s; }
  return f;
}

/** The item a favorite makes, put at `place` ({ id, view, at, off } for a symbol; { id, sheet|view, at, off } for a note). */
export function toItem(fav, place) {
  const s = copy(fav.settings || {});
  if (SYMBOL_KINDS.includes(fav.kind)) {
    const q = newAnnotation(fav.kind, { ...s, ...place });
    for (const [k, v] of Object.entries(s)) if (!(k in q)) q[k] = v;   // lay, param, allowance, colour …
    return q;
  }
  const q = { kind: fav.kind, ...s, ...place };
  q.s = fav.text ?? '';
  return q;
}

/** Give item `q` the settings of `fav` (same kind). Notes keep their own text unless `withText`. true = changed. */
export function applyTo(q, fav, { withText = false } = {}) {
  if (!q || q.kind !== fav.kind) return false;
  const s = copy(fav.settings);
  if (SYMBOL_KINDS.includes(q.kind)) {
    const keep = {}; for (const k of PLACE) if (q[k] !== undefined) keep[k] = q[k];
    for (const k of Object.keys(q)) if (!(k in keep) && k !== 'kind') delete q[k];
    Object.assign(q, newAnnotation(q.kind, { ...s, ...keep }));
    for (const [k, v] of Object.entries(s)) if (!(k in q)) q[k] = v;
    Object.assign(q, keep);
  } else {
    const keep = {}; for (const k of [...PLACE, 'w']) if (q[k] !== undefined) keep[k] = q[k];
    const own = q.s;
    for (const k of Object.keys(q)) if (!(k in keep) && k !== 'kind') delete q[k];
    Object.assign(q, s, keep);
    q.s = withText ? fav.text ?? '' : own;
  }
  return true;
}

export const valid = (fav) => (SYMBOL_KINDS.includes(fav.kind) ? validate(toItem(fav, { id: 'g1' })) === null : true);

// ---------------------------------------------------------------- reading untrusted lists
/** Clean favorites from storage, a file or a drawing; bad ones are dropped. */
export function readList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [], ids = new Set();
  for (const f of raw.slice(0, MAX_FAVORITES)) {
    if (!f || typeof f !== 'object' || typeof f.id !== 'string' || !ID.test(f.id) || ids.has(f.id) || !FAV_KINDS.includes(f.kind)) continue;
    if (!f.settings || typeof f.settings !== 'object' || Array.isArray(f.settings)) continue;
    const name = cleanName(f.name); if (!name) continue;
    const settings = copy(f.settings); for (const k of [...PLACE, 'kind']) delete settings[k];
    const r = { id: f.id, name, kind: f.kind, settings };
    if (f.kind === 'note' || f.kind === 'leader') r.text = String(f.text ?? '').slice(0, 4000);
    if (!valid(r)) continue;
    ids.add(r.id); out.push(r);
  }
  return out;
}

// ---------------------------------------------------------------- the browser list
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
export function loadUser(storage = store()) {
  try { return readList(JSON.parse(storage?.getItem(STORE_KEY) || '[]')); } catch { return []; }
}
export function saveUser(list, storage = store()) {
  try { storage?.setItem(STORE_KEY, JSON.stringify(list)); return true; } catch { return false; }   // a private window: this visit keeps it
}

// ---------------------------------------------------------------- the file
export const toFileText = (list) => JSON.stringify({ app: FILE_APP, kind: 'drawing-favorites', version: FILE_VERSION, favorites: copy(list) }, null, 1);
export function readFileText(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error(t('drawing.fav.err.file')); }
  if (!j || j.kind !== 'drawing-favorites' || j.app !== FILE_APP || !Array.isArray(j.favorites)) throw new Error(t('drawing.fav.err.file'));
  if (!(j.version >= 1 && j.version <= FILE_VERSION)) throw new Error(t('drawing.fav.err.version'));
  return readList(j.favorites);
}
/**
 * Merge `incoming` into `list` by id. Same id and same content: nothing. Same id, different content: a clash, `ask(old, new)`
 * returns true to replace (default: keep ours). A new id whose name is taken by another favorite is a clash too.
 * Returns { list, added, replaced, kept }.
 */
export function merge(list, incoming, ask = () => false) {
  const out = list.map((f) => f), r = { added: 0, replaced: 0, kept: 0 };
  for (const f of incoming) {
    const i = out.findIndex((x) => x.id === f.id);
    if (i >= 0) {
      if (JSON.stringify(out[i]) === JSON.stringify(f)) continue;
      if (ask(out[i], f)) { out[i] = f; r.replaced++; } else r.kept++;
      continue;
    }
    const same = out.find((x) => x.name === f.name && x.kind === f.kind);
    if (same) { if (JSON.stringify([same.settings, same.text]) === JSON.stringify([f.settings, f.text])) continue; if (ask(same, f)) { out[out.indexOf(same)] = { ...f, id: same.id }; r.replaced++; } else r.kept++; continue; }
    if (out.length >= MAX_FAVORITES) { r.kept++; continue; }
    out.push(f); r.added++;
  }
  return { list: out, ...r };
}

// ---------------------------------------------------------------- the drawing's own block
/** The ids of the favorites the drawing's symbols came from are kept in the file: the favorites those items were made from. */
export const writeBlock = (d, used) => { if (used.length) d.favorites = copy(used); else delete d.favorites; };
export const readBlock = (raw) => readList(raw);
/** What is in the drawing but not in the user's list (by id and content). */
export const fromThisFile = (blockList, user) => blockList.filter((f) => !user.some((u) => u.id === f.id && JSON.stringify(u) === JSON.stringify(f)));
/** Keep: copy one favorite of the file to the user's list (a free id when its id is taken by another). */
export function keep(user, fav) {
  const same = user.find((u) => u.name === fav.name && u.kind === fav.kind && JSON.stringify(u.settings) === JSON.stringify(fav.settings));
  if (same) return user;
  const f = copy(fav); if (user.some((u) => u.id === f.id)) f.id = nextId(user);
  return [...user, f];
}
