/* SPDX-License-Identifier: Apache-2.0 */
/**
 * script-feature-saved.js — "Save as a feature": script features kept in this browser, one toolbar button each (0.15 MW.605; DOM-free).
 * A saved feature = { id, name, letters (1-2 characters on the button), lang, text, op }. The list is kept as one JSON text under one
 * key of the storage handed in (localStorage in the page); a damaged or foreign list reads as empty and is never run. A file
 * (.pcfeatures.json) is untrusted data: it is read with parseDeclared() (nothing runs), every entry is checked, bad ones are counted.
 *
 *   const store = makeSavedStore({ storage: localStorage });
 *   store.add({ name, letters, lang, text, op })   → { ok, item } | { ok:false, error }   errors are codes the app words
 *   store.rename(id, name, letters) · store.update(id, { lang, text, op }) · store.remove(id) · store.list()
 *   store.exportText() → the file text   ·   store.importText(raw) → { ok, added, skipped } | { ok:false, error }
 */
import { parseDeclared, LANGS, MODES, MAX_TEXT } from './script-feature.js';

export const STORE_KEY = 'partcraft.scriptfeatures', FILE_KIND = 'pcfeatures', MAX_SAVED = 40;
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);
export const cleanLetters = (s) => [...String(s ?? '').replace(/[^A-Za-z0-9]/g, '')].slice(0, 2).join('').toUpperCase();
const newId = (have) => { let i = have.length + 1; while (have.some((x) => x.id === 's' + i)) i++; return 's' + i; };

/** One entry from untrusted data → a checked entry or a code. */
export function checkEntry(e) {
  if (!e || typeof e !== 'object') return { error: 'bad_file' };
  const name = clean(e.name, 60), letters = cleanLetters(e.letters);
  if (!name) return { error: 'bad_name' };
  if (!letters) return { error: 'bad_letters' };
  if (!LANGS.includes(e.lang) || typeof e.text !== 'string' || e.text.length > MAX_TEXT) return { error: 'bad_file' };
  const p = parseDeclared(e.lang, e.text);
  if (!p.ok) return { error: p.code, line: p.line };
  return { item: { name, letters, lang: e.lang, text: e.text, op: MODES.includes(e.op) ? e.op : 'add' } };
}

export function makeSavedStore({ storage = null, key = STORE_KEY } = {}) {
  let items = [];
  const load = () => {
    items = [];
    let raw = null;
    try { raw = storage ? storage.getItem(key) : null; } catch { raw = null; }
    if (!raw) return;
    let j; try { j = JSON.parse(raw); } catch { return; }
    if (!j || j.kind !== FILE_KIND || j.v !== 1 || !Array.isArray(j.items)) return;
    for (const e of j.items.slice(0, MAX_SAVED)) { const c = checkEntry(e); if (c.item) items.push({ id: /^s\d{1,6}$/.test(String(e.id)) && !items.some((x) => x.id === e.id) ? e.id : newId(items), ...c.item }); }
  };
  const save = () => { try { if (storage) storage.setItem(key, JSON.stringify({ kind: FILE_KIND, v: 1, items })); return true; } catch { return false; } };
  load();
  const copy = (x) => ({ ...x });
  return {
    list: () => items.map(copy),
    get: (id) => { const x = items.find((i) => i.id === id); return x ? copy(x) : null; },
    reload: load,
    add(e) {
      if (items.length >= MAX_SAVED) return { ok: false, error: 'too_many_saved' };
      const c = checkEntry(e);
      if (c.error) return { ok: false, error: c.error, line: c.line };
      const item = { id: newId(items), ...c.item };
      items.push(item); save();
      return { ok: true, item: copy(item) };
    },
    rename(id, name, letters) {
      const x = items.find((i) => i.id === id);
      if (!x) return { ok: false, error: 'not_found' };
      const n = clean(name, 60), l = cleanLetters(letters ?? x.letters);
      if (!n) return { ok: false, error: 'bad_name' };
      if (!l) return { ok: false, error: 'bad_letters' };
      x.name = n; x.letters = l; save();
      return { ok: true, item: copy(x) };
    },
    update(id, ch) {
      const x = items.find((i) => i.id === id);
      if (!x) return { ok: false, error: 'not_found' };
      const c = checkEntry({ ...x, ...ch });
      if (c.error) return { ok: false, error: c.error, line: c.line };
      Object.assign(x, c.item); save();
      return { ok: true, item: copy(x) };
    },
    remove(id) {
      const k = items.findIndex((i) => i.id === id);
      if (k < 0) return { ok: false, error: 'not_found' };
      items.splice(k, 1); save();
      return { ok: true };
    },
    exportText: () => JSON.stringify({ kind: FILE_KIND, v: 1, items: items.map(({ name, letters, lang, text, op }) => ({ name, letters, lang, text, op })) }, null, 1),
    importText(raw) {
      let j;
      if (typeof raw !== 'string' || raw.length > 20 * MAX_TEXT) return { ok: false, error: 'bad_file' };
      try { j = JSON.parse(raw); } catch { return { ok: false, error: 'bad_file' }; }
      if (!j || j.kind !== FILE_KIND || j.v !== 1 || !Array.isArray(j.items)) return { ok: false, error: 'bad_file' };
      let added = 0, skipped = 0;
      for (const e of j.items.slice(0, MAX_SAVED)) {
        const c = checkEntry(e);
        if (c.error || items.length >= MAX_SAVED) { skipped++; continue; }
        const same = items.find((i) => i.name === c.item.name && i.lang === c.item.lang && i.text === c.item.text);
        if (same) { skipped++; continue; }
        items.push({ id: newId(items), ...c.item }); added++;
      }
      if (added) save();
      return { ok: true, added, skipped };
    },
  };
}

/** The names the step's editor offers as values: what the text declares (a failed declaration keeps the last good list). */
export function declaredNames(lang, text, last = []) {
  const p = parseDeclared(lang, text);
  return p.ok ? p.inputs.map((d) => d.key) : last;
}
