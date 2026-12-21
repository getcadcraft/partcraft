/* SPDX-License-Identifier: Apache-2.0 */
/**
 * thread-sizes.js — 0.14 MW.508: thread sizes of your own. DOM-free.
 *
 * A size: { name, form, d (major diameter, mm), pitch, unit ('mm' | 'tpi'), starts, note }. Forms are the table forms of
 * threads.js (iso, tr, unc, unf, bsw, acme); a size of your own is put into THREAD_TABLES[form] under its name, so everything
 * that reads a table size (Fit to the face, the profile, the modelled thread, the callout, the drawing) takes it as it is.
 *
 * Three places hold sizes:
 *   LIST   your list, kept in the browser's store (localStorage 'partcraft.threadSizes'); never on an account or a server.
 *   PART   sizes carried by an opened part file (written by toJSON for the sizes its threads use), so a part rebuilds on a
 *          computer without the list. Where a part's size and a list size share a name, the part's numbers are used.
 *   the file  `.pcthreads.json`: { format, version, sizes }.
 * Inch sizes are stored as threads per inch (unit 'tpi'); pitchMm is the one place that turns that into mm.
 */
import { THREAD_TABLES, USER_SIZES, MAX_STARTS, tableDims, leadOk, maxLead } from './threads.js';
import { t } from './i18n.js';

export const SIZE_FORMS = ['iso', 'tr', 'unc', 'unf', 'bsw', 'acme'];
export const SIZE_UNITS = ['mm', 'tpi'];
export const STORE_KEY = 'partcraft.threadSizes';
export const FILE_FORMAT = 'partcraft-thread-sizes';
export const FILE_VERSION = 1;
export const FILE_EXT = '.pcthreads.json';
export const MAX_SIZES = 200;
export const MAX_NAME = 40;
export const MAX_NOTE = 120;
export const MAX_CLASS = 12;
/** 0.16: clsExt / clsInt are optional strings; absent = the form's usual class; NO_CLASS ('-') = called out with no class (typed as the word none). */
export const NO_CLASS = '-';
const CLASS_RE = /^[A-Za-z0-9][A-Za-z0-9 \/.\-]*$/;
const CLASS_KEYS = ['clsExt', 'clsInt'];
/** The class fields an entry has, as an object to spread: only those set. */
const clsOf = (e) => Object.fromEntries(CLASS_KEYS.filter((k) => typeof e[k] === 'string' && e[k]).map((k) => [k, e[k]]));

const fmt = (v) => String(+Number(v).toFixed(4));
/** The one place threads per inch become millimetres. */
export const pitchMm = (e) => (e.unit === 'tpi' ? 25.4 / e.pitch : e.pitch);

/** Names the built-in tables use (any form): a size of your own cannot take one. */
const BUILT_IN = new Set();
for (const form of SIZE_FORMS) for (const k of Object.keys(THREAD_TABLES[form])) BUILT_IN.add(k);

let LIST = [];
const PART = new Map();   // name → entry carried by an opened part

/**
 * Check one size as typed (or read from a file) → { entry } (cleaned) or { error } (words). `others`: the names already taken
 * (the list less this size), checked for uniqueness.
 */
export function checkSize(raw, others = []) {
  const no = (key, vars) => ({ error: t(key, vars) });
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return no('thread.sizes.err.not_size');
  const name = typeof raw.name === 'string' ? raw.name.trim().replace(/\s+/g, ' ') : '';
  if (!name) return no('thread.sizes.err.name_empty');
  if (name.length > MAX_NAME || /[\u0000-\u001f<>"]/.test(name)) return no('thread.sizes.err.name_bad', { max: MAX_NAME });
  if (BUILT_IN.has(name)) return no('thread.sizes.err.name_builtin', { name });
  if (others.includes(name)) return no('thread.sizes.err.name_taken', { name });
  if (!SIZE_FORMS.includes(raw.form)) return no('thread.sizes.err.form');
  const unit = raw.unit ?? 'mm';
  if (!SIZE_UNITS.includes(unit)) return no('thread.sizes.err.unit');
  const d = raw.d, pitch = raw.pitch, starts = raw.starts ?? 1;
  if (!(typeof d === 'number' && Number.isFinite(d) && d >= 0.5 && d <= 1000)) return no('thread.sizes.err.diameter', { min: 0.5, max: 1000 });
  if (!(typeof pitch === 'number' && Number.isFinite(pitch) && pitch > 0 && (unit === 'tpi' ? pitch <= 500 : pitch <= 1000))) return no('thread.sizes.err.pitch_range', { unit: unit === 'tpi' ? t('thread.sizes.unit.tpi') : t('thread.sizes.unit.mm') });
  if (!(Number.isInteger(starts) && starts >= 1 && starts <= MAX_STARTS)) return no('thread.sizes.err.starts', { max: MAX_STARTS });
  const note = raw.note === undefined || raw.note === null ? '' : raw.note;
  if (typeof note !== 'string' || note.length > MAX_NOTE) return no('thread.sizes.err.note', { max: MAX_NOTE });
  const entry = { name, form: raw.form, d, pitch, unit, starts, note: note.trim() };
  for (const k of CLASS_KEYS) {
    const v = raw[k];
    if (v === undefined || v === null) continue;
    const label = t(k === 'clsExt' ? 'thread.sizes.cls_ext' : 'thread.sizes.cls_int');
    if (typeof v !== 'string') return no('thread.sizes.err.class_bad', { label, max: MAX_CLASS });
    const c = v.trim();
    if (!c) continue;
    if (c.toLowerCase() === 'none' || c === NO_CLASS) { entry[k] = NO_CLASS; continue; }
    if (c.length > MAX_CLASS || !CLASS_RE.test(c)) return no('thread.sizes.err.class_bad', { label, max: MAX_CLASS });
    entry[k] = c;
  }
  const p = pitchMm(entry);
  if (!(p < d)) return no('thread.sizes.err.pitch_large', { pitch: fmt(p), d: fmt(d) });
  if (!leadOk(d, p * starts)) return no('thread.sizes.err.lead_steep', { lead: fmt(p * starts), d: fmt(d), max: fmt(maxLead(d)) });   // 0.16 MW.1105: 45° at the outside diameter (was: lead below d)
  const g = tableDims(entry.form, d, p);
  if (!(g.depth < d / 4)) return no('thread.sizes.err.core', { depth: fmt(g.depth), max: fmt(d / 4), d: fmt(d) });
  return { entry };
}

/** Put the list, then the part's sizes (they win a shared name), into THREAD_TABLES; take out what was there before. */
export function applyTables() {
  for (const [name, e] of USER_SIZES) { if (THREAD_TABLES[e.form]?.[name]) delete THREAD_TABLES[e.form][name]; }
  USER_SIZES.clear();
  const put = (e, where) => {
    const old = USER_SIZES.get(e.name);
    if (old) delete THREAD_TABLES[old.form][e.name];
    THREAD_TABLES[e.form][e.name] = [e.d, pitchMm(e)];
    USER_SIZES.set(e.name, { ...e, where });
  };
  for (const e of LIST) put(e, 'list');
  for (const e of PART.values()) put(e, USER_SIZES.has(e.name) ? 'both' : 'part');
}

export const getList = () => LIST.map((e) => ({ ...e }));
/** The sizes shown for a form, built-in names left out: [entry with where ('list' | 'part' | 'both')]. */
export const sizesOfForm = (form) => [...USER_SIZES.values()].filter((e) => e.form === form);

/** Replace the whole list (already checked) and keep it in the browser's store. */
export function setList(list, { store = true } = {}) {
  LIST = list.map((e) => ({ ...e }));
  const names = new Set(LIST.map((e) => e.name));
  for (const n of [...PART.keys()]) if (names.has(n)) PART.delete(n);   // an edit of your list is the newer word
  applyTables();
  if (store) writeStore();
}

function writeStore() {
  try { globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify({ version: FILE_VERSION, sizes: LIST })); } catch { /* a full or blocked store: the list lasts this session */ }
}

/** Read the list from the browser's store at start. Entries that no longer check are left out. */
export function loadList() {
  let raw = null;
  try { raw = globalThis.localStorage?.getItem(STORE_KEY); } catch { raw = null; }
  if (!raw) { setList([], { store: false }); return getList(); }
  const r = readListText(raw);
  setList(r.sizes || [], { store: false });
  return getList();
}

/** Add (index -1 / undefined) or change (index) one size of the list → { ok } or { error }. */
export function saveSize(raw, index = -1) {
  const others = LIST.filter((_, i) => i !== index).map((e) => e.name);
  const r = checkSize(raw, others);
  if (r.error) return r;
  const next = LIST.map((e) => ({ ...e }));
  if (index >= 0 && index < next.length) next[index] = r.entry; else next.push(r.entry);
  if (next.length > MAX_SIZES) return { error: t('thread.sizes.err.too_many', { max: MAX_SIZES }) };
  setList(next);
  return { ok: true, entry: r.entry };
}

export function removeSize(index) {
  if (!(index >= 0 && index < LIST.length)) return;
  setList(LIST.filter((_, i) => i !== index));
}

// ---------------------------------------------------------------- the file

export const listText = (list = LIST) => JSON.stringify({ format: FILE_FORMAT, version: FILE_VERSION, sizes: list.map((e) => ({ name: e.name, form: e.form, d: e.d, pitch: e.pitch, unit: e.unit, starts: e.starts, note: e.note, ...clsOf(e) })) }, null, 1);

/** Read file text → { sizes } (checked) or { error } (words). A file that is not a list is refused. */
export function readListText(text) {
  let j;
  try { j = JSON.parse(text); } catch { return { error: t('thread.sizes.file.not_json') }; }
  if (!j || typeof j !== 'object' || Array.isArray(j) || j.format !== FILE_FORMAT) return { error: t('thread.sizes.file.not_list') };
  if (!Number.isInteger(j.version) || j.version < 1) return { error: t('thread.sizes.file.no_version') };
  if (j.version > FILE_VERSION) return { error: t('thread.sizes.file.newer', { v: j.version, max: FILE_VERSION }) };
  if (!Array.isArray(j.sizes)) return { error: t('thread.sizes.file.no_sizes') };
  if (j.sizes.length > MAX_SIZES) return { error: t('thread.sizes.err.too_many', { max: MAX_SIZES }) };
  const sizes = [];
  for (const raw of j.sizes) {
    const r = checkSize(raw, sizes.map((e) => e.name));
    if (r.error) return { error: t('thread.sizes.file.bad_size', { name: typeof raw?.name === 'string' ? raw.name : '?', problem: r.error.replace(/\.$/, '') }) };
    sizes.push(r.entry);
  }
  return { sizes };
}

/** Names in `incoming` that the list has already, with different numbers or the same: [name]. */
export const clashes = (incoming) => incoming.filter((e) => LIST.some((x) => x.name === e.name)).map((e) => e.name);

/**
 * Merge a file's sizes into the list: new names are added; names the list has already are replaced (`replace`) or kept.
 * → { added, replaced, kept }. The list is stored.
 */
export function mergeSizes(incoming, replace) {
  const next = LIST.map((e) => ({ ...e }));
  let added = 0, replaced = 0, kept = 0;
  for (const e of incoming) {
    const i = next.findIndex((x) => x.name === e.name);
    if (i < 0) { next.push(e); added++; } else if (replace) { next[i] = e; replaced++; } else kept++;
  }
  if (next.length > MAX_SIZES) return { error: t('thread.sizes.err.too_many', { max: MAX_SIZES }) };
  setList(next);
  return { added, replaced, kept };
}

// ---------------------------------------------------------------- with the part

/**
 * The sizes of your own the part's threads use, for the part file: [entry]. A thread set to Fit to the face may pick any size of
 * its form, so it carries all of them (the same pick is made on a computer without your list).
 */
export function usedSizes(part) {
  const out = [], seen = new Set();
  for (const f of part.features || []) {
    if (f.type !== 'thread') continue;
    for (const e of f.size === 'auto' ? [...USER_SIZES.values()].filter((x) => x.form === f.form) : [USER_SIZES.get(f.size)]) {
      if (!e || e.form !== f.form || seen.has(e.name)) continue;
      seen.add(e.name);
      out.push({ name: e.name, form: e.form, d: e.d, pitch: e.pitch, unit: e.unit, starts: e.starts, note: e.note, ...clsOf(e) });
    }
  }
  return out;
}

/** A part file's threadSizes (untrusted) → adopted for this session. Throws words when the carried list is damaged. */
export function adoptPartSizes(raw) {
  if (raw === undefined || raw === null) return;
  if (!Array.isArray(raw) || raw.length > MAX_SIZES) throw new Error(t('thread.sizes.file.bad_part'));
  const got = [];
  for (const r of raw) {
    const c = checkSize(r, got.map((e) => e.name));
    if (c.error) throw new Error(t('thread.sizes.file.bad_part_size', { name: typeof r?.name === 'string' ? r.name : '?', problem: c.error.replace(/\.$/, '') }));
    got.push(c.entry);
  }
  for (const e of got) PART.set(e.name, e);
  applyTables();
}

/** For tests: forget the part's sizes and the list (without touching the store). */
export function resetSizes() { PART.clear(); LIST = []; applyTables(); }

/** Every size now in use (list and part), as plain data, for a worker that builds the part away from the page. */
export const allSizes = () => [...USER_SIZES.values()].map((e) => ({ name: e.name, form: e.form, d: e.d, pitch: e.pitch, unit: e.unit, starts: e.starts, note: e.note, ...clsOf(e) }));
/** In a worker: take the page's sizes (already checked there) as this worker's own tables. */
export function setWorkerSizes(entries) { LIST = []; PART.clear(); for (const e of entries || []) PART.set(e.name, e); applyTables(); }
