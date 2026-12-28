/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-props.js — a person's own properties on a part (0.14 MW.146; DOM-free).
 *
 *   part.props = { fields: [{ id: 'u1', name, kind: 'text' | 'number' | 'yesno' | 'date' | 'pick', choices?: [string], value, stale? }] }
 *
 * Written only when there is a field. No geometry depends on it (but a QR code naming one, 0.15 MW.648, which has its own file version), so an older PartCraft builds the same part and ignores the key (no
 * file version change). Values: text a string ('' empty); number a finite 64-bit number or '' (no unit, no expression); yesno true /
 * false; date 'YYYY-MM-DD' or ''; pick one of `choices` or ''. A pick value whose choice was taken away is kept with `stale: true`
 * until it is changed; without that mark a value that is not a choice is refused. Names are unique without regard to case.
 * formula (0.16 MW.1021): the value is a line of words with {codes} (prop-codes.js); a part with one has its own file version.
 * Limits: 100 fields, name 40 characters, text 200, 60 choices of 60 characters.
 */
import { t } from './i18n.js';
import { valueTextOf } from './prop-codes.js';   // 0.16 MW.1021

export { valueTextOf };

export const KINDS = ['text', 'number', 'yesno', 'date', 'pick', 'formula'];   // formula: shown as Worked out (MW.1021)
export const MAX_FIELDS = 100, MAX_NAME = 40, MAX_TEXT = 200, MAX_CHOICES = 60, MAX_CHOICE = 60;
export const TEMPLATE_KIND = 'part-property-fields';
/** The three names the editor offers ready-made; they are ordinary text fields. */
export const READY = ['number', 'description', 'revision'];
export const readyName = (key) => t('pprops.ready.' + key);
const ENGLISH = { number: 'Part number', description: 'Description', revision: 'Revision' };   // i18n-ignore: stored field names

const strip = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim();
const low = (s) => s.toLowerCase();
const bad = (key, vars) => { throw new Error(t('pprops.err.' + key, vars)); };

export const fieldsOf = (part) => part?.props?.fields || [];
export const fieldById = (part, id) => fieldsOf(part).find((f) => f.id === id) || null;

const emptyValue = (kind) => (kind === 'yesno' ? false : '');
const NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;
export function isDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(2000, 0, 1));
  d.setUTCFullYear(+m[1], +m[2] - 1, +m[3]);
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** A typed value as the field stores it, or an Error in words. A pick value must be a choice or ''. */
function cleanValue(field, value) {
  const { kind, name } = field;
  if (kind === 'yesno') { if (typeof value !== 'boolean') bad('yesno', { name }); return value; }
  if (kind === 'number') {
    if (value === '' || value === null) return '';
    const n = typeof value === 'string' ? (NUMBER.test(value.trim()) ? Number(value.trim()) : NaN) : value;
    if (typeof n !== 'number' || !Number.isFinite(n)) bad('number', { name });
    return n;
  }
  if (typeof value !== 'string') bad('text', { name });
  const s = strip(value);
  if (kind === 'text' || kind === 'formula') { if (s.length > MAX_TEXT) bad('text_long', { name, max: MAX_TEXT }); return s; }
  if (kind === 'date') { if (s !== '' && !isDate(s)) bad('date', { name }); return s; }
  if (s !== '' && !field.choices.includes(s)) bad('pick', { name, value: s.slice(0, MAX_CHOICE) });
  return s;
}

function cleanName(name, others) {
  const n = strip(name);
  if (!n) bad('name_empty');
  if (n.length > MAX_NAME) bad('name_long', { max: MAX_NAME });
  if (others.some((f) => low(f.name) === low(n))) bad('name_twice', { name: n });
  return n;
}

/** Choices from a list (blank ones dropped), or an Error. */
export function cleanChoices(list, name = '') {
  if (!Array.isArray(list)) bad('choices', { name });
  const out = [], seen = new Set();
  for (const c of list) {
    if (typeof c !== 'string') bad('choices', { name });
    const s = strip(c);
    if (!s) continue;
    if (s.length > MAX_CHOICE) bad('choice_long', { name, max: MAX_CHOICE });
    if (seen.has(low(s))) bad('choice_twice', { name, value: s });
    seen.add(low(s)); out.push(s);
  }
  if (out.length > MAX_CHOICES) bad('choices_many', { name, max: MAX_CHOICES });
  return out;
}

/** part.props of an untrusted file or script → a clean copy, null when there is no field, or an Error in words. */
export function readProps(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object' || !Array.isArray(raw.fields)) bad('shape');
  if (raw.fields.length > MAX_FIELDS) bad('many', { max: MAX_FIELDS });
  const fields = [], ids = new Set();
  const given = new Set(raw.fields.map((f) => f?.id).filter((id) => typeof id === 'string' && /^u[1-9]\d{0,5}$/.test(id)));
  let next = 1;
  for (const r of raw.fields) {
    if (!r || typeof r !== 'object') bad('shape');
    const name = cleanName(r.name, fields);
    if (!KINDS.includes(r.kind)) bad('kind', { name });
    let id = given.has(r.id) && !ids.has(r.id) ? r.id : null;
    if (!id) { while (given.has('u' + next) || ids.has('u' + next)) next++; id = 'u' + next; }
    ids.add(id);
    const f = { id, name, kind: r.kind };
    if (f.kind === 'pick') f.choices = cleanChoices(r.choices ?? [], name);
    const v = r.value === undefined ? emptyValue(f.kind) : r.value;
    if (f.kind === 'pick' && r.stale === true && typeof v === 'string') {
      f.value = strip(v).slice(0, MAX_CHOICE);
      if (f.value && !f.choices.includes(f.value)) f.stale = true;
    } else f.value = cleanValue(f, v);
    fields.push(f);
  }
  return fields.length ? { fields } : null;
}

// ------------------------------------------------------------------------------------------------ changes (each throws an Error in words and changes nothing)

const need = (part, id) => fieldById(part, id) || bad('gone');

export function addField(part, { name, kind = 'text', choices = [] } = {}) {
  const list = fieldsOf(part);
  if (list.length >= MAX_FIELDS) bad('many', { max: MAX_FIELDS });
  const n = cleanName(name, list);
  if (!KINDS.includes(kind)) bad('kind', { name: n });
  let i = 1; while (list.some((f) => f.id === 'u' + i)) i++;
  const f = { id: 'u' + i, name: n, kind, ...(kind === 'pick' ? { choices: cleanChoices(choices, n) } : {}), value: emptyValue(kind) };
  part.props = { fields: [...list, f] };
  return f;
}

export function setValue(part, id, value) {
  const f = need(part, id);
  if (f.stale && value === f.value) return f;
  f.value = cleanValue(f, value);
  delete f.stale;
  return f;
}

export function renameField(part, id, name) {
  const f = need(part, id);
  f.name = cleanName(name, fieldsOf(part).filter((x) => x !== f));
  return f;
}

/** A new kind keeps a value that fits it; otherwise the value is cleared. A value turned into a pick list is kept as "no longer offered". */
export function setKind(part, id, kind) {
  const f = need(part, id);
  if (!KINDS.includes(kind)) bad('kind', { name: f.name });
  if (kind === f.kind) return f;
  const was = f.kind === 'yesno' ? '' : String(f.value);
  delete f.stale; delete f.choices;
  f.kind = kind;
  if (kind === 'pick') {
    f.choices = [];
    f.value = was.slice(0, MAX_CHOICE);
    if (f.value) f.stale = true;
  } else {
    try { f.value = kind === 'yesno' ? false : cleanValue(f, was); } catch { f.value = emptyValue(kind); }
  }
  return f;
}

export function setChoices(part, id, list) {
  const f = need(part, id);
  if (f.kind !== 'pick') bad('kind', { name: f.name });
  f.choices = cleanChoices(list, f.name);
  if (f.value && !f.choices.includes(f.value)) f.stale = true; else delete f.stale;
  return f;
}

export function moveField(part, id, delta) {
  const list = [...fieldsOf(part)], i = list.findIndex((f) => f.id === id), j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return false;
  [list[i], list[j]] = [list[j], list[i]];
  part.props = { fields: list };
  return true;
}

export function removeField(part, id) {
  const list = fieldsOf(part), rest = list.filter((f) => f.id !== id);
  if (rest.length === list.length) return false;
  if (rest.length) part.props = { fields: rest }; else delete part.props;
  return true;
}

// ------------------------------------------------------------------------------------------------ a field set as a file (names, kinds, choices; never values)

export const propsTemplate = (props) => JSON.stringify({ cadcraft: TEMPLATE_KIND, v: 1, fields: (props?.fields || []).map((f) => ({ name: f.name, kind: f.kind, ...(f.kind === 'pick' ? { choices: [...f.choices] } : {}) })) }, null, 1) + '\n';

export function readTemplate(text) {
  let j;
  try { j = JSON.parse(String(text).replace(/^﻿/, '')); } catch { bad('template'); }
  if (!j || j.cadcraft !== TEMPLATE_KIND || !Array.isArray(j.fields)) bad('template');
  if (j.v !== 1) bad('template_newer');
  // values and ids in the file are never read
  return readProps({ fields: j.fields.map((f) => (f && typeof f === 'object' ? { name: f.name, kind: f.kind, choices: f.choices } : f)) })?.fields || [];
}

/**
 * Put a field set into a part. Missing fields are added; a field with the same name and kind keeps its value (a pick list takes the
 * file's choices); a field with the same name and another kind is left as it is. Nothing is removed.
 * → { added: [name], kept: [name], mismatched: [name], full: [name] (no room), changed }
 */
export function loadTemplate(part, fields) {
  const before = JSON.stringify(part.props || null);
  const out = { added: [], kept: [], mismatched: [], full: [] };
  for (const w of fields) {
    const have = fieldsOf(part).find((f) => low(f.name) === low(w.name));
    if (!have) {
      if (fieldsOf(part).length >= MAX_FIELDS) { out.full.push(w.name); continue; }
      addField(part, w); out.added.push(w.name);
    } else if (have.kind !== w.kind) out.mismatched.push(have.name);
    else { if (w.kind === 'pick') setChoices(part, have.id, w.choices); out.kept.push(have.name); }
  }
  out.changed = JSON.stringify(part.props || null) !== before;
  return out;
}

// ------------------------------------------------------------------------------------------------ reading for lists

/** A field's value as words in a list or a CSV. A worked-out one needs its part: valueTextOf(part, f). */
export const valueText = (f) => (f.kind === 'yesno' ? t(f.value ? 'pprops.yes' : 'pprops.no') : String(f.value));

/** The part's own "Part number", "Description" or "Revision" ('number' | 'description' | 'revision', MW.1549), by the English name or the name in the app's language. */
export function standardText(part, key) {
  const names = [low(ENGLISH[key]), low(readyName(key))];
  const f = fieldsOf(part).find((x) => x.kind !== 'yesno' && names.includes(low(x.name)));
  return f ? valueTextOf(part, f) : '';
}
