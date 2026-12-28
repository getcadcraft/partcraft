/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-forms-own.js — 0.16: forms of your own for sheet metal shapes. DOM-free.
 *
 * A form: { name, loops: [[x, y] …] (one closed loop, mm, its origin the middle of its box), depth, lean (degrees from the upright), open (top cut away), note }.
 * Three places hold forms, as thread-sizes.js holds sizes:
 *   LIST   your list, kept in the browser's store (localStorage 'partcraft.sheetForms'); never on an account or a server.
 *   PART   forms carried by an opened part file (written by toJSON for the forms its shapes use; the shape feature itself also carries the points).
 *   the file  `.pcforms.json`: { format, version, forms }.
 */
import { t } from './i18n.js';
import { simpleLoop, OWN_POINTS } from './sheet-form.js';
import { punchNumbersOk, punchLocal, punchOutline, copyPunch } from './sheet-punch.js';   // 0.16 MW.1676: a form from a body

export const STORE_KEY = 'partcraft.sheetForms';
export const FILE_FORMAT = 'partcraft-sheet-forms';
export const FILE_VERSION = 2;   // 2: a list may hold a form from a body (MW.1676); a list without one is still written as 1
export const FILE_EXT = '.pcforms.json';
export const MAX_FORMS = 100;
export const MAX_NAME = 40;
export const MAX_NOTE = 120;

let LIST = [];
const PART = new Map();   // name → entry carried by an opened part

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** The loop moved so the middle of its box is the origin. */
export function centred(loop) {
  const xs = loop.map((p) => p[0]), ys = loop.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return loop.map((p) => [+(p[0] - cx).toFixed(6), +(p[1] - cy).toFixed(6)]);
}

/** Check one form as typed or read from a file → { entry } (cleaned) or { error } (words). `others`: names already taken. */
export function checkForm(raw, others = []) {
  const no = (key, vars) => ({ error: t(key, vars) });
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return no('sheet.forms.err.not_form');
  const name = typeof raw.name === 'string' ? raw.name.replace(/[\u0000-\u001f\u007f<>"]/g, '').trim().replace(/\s+/g, ' ') : '';
  if (!name) return no('sheet.forms.err.name_empty');
  if (name.length > MAX_NAME) return no('sheet.forms.err.name_bad', { max: MAX_NAME });
  if (others.includes(name)) return no('sheet.forms.err.name_taken', { name });
  if (raw.punch !== undefined) {   // MW.1676: a form from a body
    if (!raw.punch || !punchNumbersOk(raw.punch) || punchLocal(raw.punch).error) return no('sheet.forms.err.numbers');
    const about = typeof raw.note === 'string' ? raw.note.slice(0, MAX_NOTE).replace(/[\u0000-\u001f\u007f]/g, '').trim() : '';
    return { entry: { name, punch: copyPunch({ ...raw.punch, from: null }), note: about } };
  }
  const loops = raw.loops;
  if (!Array.isArray(loops) || loops.length !== 1) return no('sheet.forms.err.loops');
  const l = loops[0];
  if (!Array.isArray(l) || l.length < 3 || l.length > OWN_POINTS) return no('sheet.forms.err.points', { max: OWN_POINTS });
  if (!l.every((p) => Array.isArray(p) && p.length === 2 && num(p[0], -1e5, 1e5) && num(p[1], -1e5, 1e5))) return no('sheet.forms.err.numbers');
  if (!simpleLoop(l)) return no('sheet.forms.err.cross');
  if (!num(raw.depth, 0.01, 1000)) return no('sheet.forms.err.depth');
  if (!num(raw.lean, 5, 60)) return no('sheet.forms.err.lean');
  if (raw.open !== undefined && typeof raw.open !== 'boolean') return no('sheet.forms.err.open');
  const note = raw.note === undefined || raw.note === null ? '' : raw.note;
  if (typeof note !== 'string' || note.length > MAX_NOTE) return no('sheet.forms.err.note', { max: MAX_NOTE });
  return { entry: { name, loops: [centred(simpleLoop(l))], depth: raw.depth, lean: raw.lean, open: raw.open === true, note: note.replace(/[\u0000-\u001f\u007f]/g, '').trim() } };
}

export const getList = () => LIST.map((e) => ({ ...e }));
/** Every form a shape can use: the part's, then the list's (the part's numbers win a shared name). */
export const allForms = () => { const m = new Map(LIST.map((e) => [e.name, { ...e, where: 'list' }])); for (const e of PART.values()) m.set(e.name, { ...e, where: m.has(e.name) ? 'both' : 'part' }); return [...m.values()]; };
export const getForm = (name) => allForms().find((e) => e.name === name) || null;

export function setList(list, { store = true } = {}) {
  LIST = list.map((e) => ({ ...e }));
  if (store) { try { globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify({ version: FILE_VERSION, forms: LIST })); } catch { /* a full or blocked store: the list lasts this session */ } }
}
export function loadList() {
  let raw = null;
  try { raw = globalThis.localStorage?.getItem(STORE_KEY); } catch { raw = null; }
  const r = raw ? readListText(raw) : {};
  setList(r.forms || [], { store: false });
  return getList();
}
/** Add (index -1) or change (index) one form → { ok, entry } or { error }. */
export function saveForm(raw, index = -1) {
  const r = checkForm(raw, LIST.filter((_, i) => i !== index).map((e) => e.name));
  if (r.error) return r;
  const next = LIST.map((e) => ({ ...e }));
  if (index >= 0 && index < next.length) next[index] = r.entry; else next.push(r.entry);
  if (next.length > MAX_FORMS) return { error: t('sheet.forms.err.too_many', { max: MAX_FORMS }) };
  setList(next);
  return { ok: true, entry: r.entry };
}
export function removeForm(index) { if (index >= 0 && index < LIST.length) setList(LIST.filter((_, i) => i !== index)); }

export const listText = (list = LIST) => JSON.stringify({ format: FILE_FORMAT, version: list.some((e) => e.punch) ? FILE_VERSION : 1, forms: list.map((e) => (e.punch ? { name: e.name, punch: e.punch, note: e.note } : { name: e.name, loops: e.loops, depth: e.depth, lean: e.lean, open: e.open, note: e.note })) }, null, 1);

/** Read file text → { forms } (checked) or { error } (words). Nothing in a file is run. */
export function readListText(text) {
  let j;
  try { j = JSON.parse(text); } catch { return { error: t('sheet.forms.file.not_json') }; }
  if (!j || typeof j !== 'object' || Array.isArray(j) || j.format !== FILE_FORMAT) return { error: t('sheet.forms.file.not_list') };
  if (!Number.isInteger(j.version) || j.version < 1) return { error: t('sheet.forms.file.no_version') };
  if (j.version > FILE_VERSION) return { error: t('sheet.forms.file.newer', { v: j.version, max: FILE_VERSION }) };
  if (!Array.isArray(j.forms)) return { error: t('sheet.forms.file.no_forms') };
  if (j.forms.length > MAX_FORMS) return { error: t('sheet.forms.err.too_many', { max: MAX_FORMS }) };
  const forms = [];
  for (const raw of j.forms) {
    const r = checkForm(raw, forms.map((e) => e.name));
    if (r.error) return { error: t('sheet.forms.file.bad_form', { name: typeof raw?.name === 'string' ? raw.name.slice(0, MAX_NAME) : '?', problem: r.error.replace(/\.$/, '') }) };
    forms.push(r.entry);
  }
  return { forms };
}
export const clashes = (incoming) => incoming.filter((e) => LIST.some((x) => x.name === e.name)).map((e) => e.name);
/** Merge a file's forms into the list: new names added; a name the list has is replaced (`replace`) or kept → { added, replaced, kept }. */
export function mergeForms(incoming, replace) {
  const next = LIST.map((e) => ({ ...e }));
  let added = 0, replaced = 0, kept = 0;
  for (const e of incoming) {
    const i = next.findIndex((x) => x.name === e.name);
    if (i < 0) { next.push(e); added++; } else if (replace) { next[i] = e; replaced++; } else kept++;
  }
  if (next.length > MAX_FORMS) return { error: t('sheet.forms.err.too_many', { max: MAX_FORMS }) };
  setList(next);
  return { added, replaced, kept };
}

// ---------------------------------------------------------------- with the part
/** The forms the part's shapes use, for the part file: [entry]. */
export function usedForms(part) {
  const out = [], seen = new Set();
  for (const f of part.features || []) {
    if (f.type !== 'sheetform' || (f.shape !== 'own' && f.shape !== 'body') || !f.form || seen.has(f.form)) continue;
    if (f.shape === 'body' ? !f.punch : !f.loops?.[0]) continue;
    seen.add(f.form);
    if (f.shape === 'body') { out.push({ name: f.form, punch: copyPunch({ ...f.punch, from: null }), note: getForm(f.form)?.note || '' }); continue; }
    out.push({ name: f.form, loops: f.loops, depth: f.depth, lean: f.lean, open: f.open === true, note: getForm(f.form)?.note || '' });
  }
  return out;
}
/** A part file's ownForms (untrusted) → adopted for this session. Throws words when damaged. */
export function adoptPartForms(raw) {
  if (raw === undefined || raw === null) return;
  if (!Array.isArray(raw) || raw.length > MAX_FORMS) throw new Error(t('sheet.forms.file.bad_part'));
  const got = [];
  for (const r of raw) {
    const c = checkForm(r, got.map((e) => e.name));
    if (c.error) throw new Error(t('sheet.forms.file.bad_part_form', { name: typeof r?.name === 'string' ? r.name.slice(0, MAX_NAME) : '?', problem: c.error.replace(/\.$/, '') }));
    got.push(c.entry);
  }
  for (const e of got) PART.set(e.name, e);
}
export function resetForms() { PART.clear(); LIST = []; }
/** The outline of a form as it stands on the wall, for its small picture. */
export function formPicture(e) {
  if (!e.punch) return e.loops[0];
  const L = punchLocal(e.punch);
  return L.error ? [] : punchOutline(L);
}
/** A body form's sizes: { w, l, h }. */
export function punchSize(e) { const L = punchLocal(e.punch); return L.error ? { w: 0, l: 0, h: 0 } : { w: L.size[0], l: L.size[1], h: L.height }; }
