/* SPDX-License-Identifier: Apache-2.0 */
/**
 * param-form.js — the parameter form kept with a part (0.16 MW.1419; no DOM). The card that draws it is param-form-ui.js.
 *
 *   part.paramForm (optional; no file version: an older PartCraft opens the part without it, and a part it saves again has no form):
 *     { title?, rows: [{ kind: 'var', name, label?, hint?, min?, max?, step?, sizes?: number[] } | { kind: 'heading', text }],
 *       lost?: [<name>] }        lost: variables deleted while they had a row; one Problems line says so until the form is set up again
 *
 *   0.16 MW.1504 (layout; an older PartCraft drops these keys and keeps the rows): form.columns: 2, form.picture; a heading row's
 *       fold: 'open' | 'closed' (absent: it does not fold; it holds the rows up to the next heading); a value row's pic, tick: true
 *       (a number variable shown as a tick box, 1 on and 0 off) and, for a choice, pics: { <option>: picture }. Pictures are small
 *       JPEG data addresses (part-notes.js cleanPic), at most 24 in a form and 1,500,000 characters together.
 *   picturesOf(form) → [string]        pictureRefusal(form) → words, or null when within both caps
 *
 *   cleanParamForm(raw, params) → { form: <form> | null, dropped }   untrusted data: at most 60 rows, a row for a variable that
 *                                   does not exist is dropped and counted, min below max, sizes sorted (50 at most), a word or
 *                                   choice variable takes no range
 *   followRename(form, from, to) → form
 *   followParams(form, before, after) → form | null   the form after an edit of the parameters (renamed rows follow, deleted go)
 *   fromWebPage(webPage) → rows     the picks of Save as a web page as ranged rows
 *   checkValue(row, value, { label, unit, show }) → { ok: true } | { ok: false, error }
 */
import { t } from './i18n.js';
import { cleanPic } from './part-notes.js';

export const FORM_LIMITS = { rows: 60, sizes: 50, text: 80, hint: 200, lost: 20, pics: 24, picChars: 1500000 };

const num = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e12;
const text = (s, max) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : '');
const varNames = (params) => new Map([...(params?.shared?.vars || []), ...(params?.vars || [])].map((v) => [v.name, v]));

export function cleanRow(raw, v) {
  const row = { kind: 'var', name: v.name };
  const label = text(raw.label, FORM_LIMITS.text), hint = text(raw.hint, FORM_LIMITS.hint);
  if (label) row.label = label;
  if (hint) row.hint = hint;
  const pic = cleanPic(raw.pic);
  if (pic) row.pic = pic;
  if (v.kind === 'choice' && raw.pics && typeof raw.pics === 'object') {
    const pics = Object.fromEntries((v.choices || []).filter((c) => Object.hasOwn(raw.pics, c) && c !== '__proto__' && cleanPic(raw.pics[c])).map((c) => [c, raw.pics[c]]));
    if (Object.keys(pics).length) row.pics = pics;
  }
  if (v.kind) return row;   // a word or a choice: no range, no sizes
  if (raw.tick === true) { row.tick = true; return row; }   // on or off: no range, no sizes
  if (Array.isArray(raw.sizes)) {
    const sizes = [...new Set(raw.sizes.filter(num))].slice(0, FORM_LIMITS.sizes).sort((a, b) => a - b);
    if (sizes.length) { row.sizes = sizes; return row; }
  }
  let { min, max } = raw;
  if (num(min) && num(max) && !(min < max)) { min = undefined; max = undefined; }
  if (num(min)) row.min = min;
  if (num(max)) row.max = max;
  if (num(raw.step) && raw.step > 0 && row.min !== undefined && row.max !== undefined && (row.max - row.min) / raw.step <= 1e5) row.step = raw.step;
  return row;
}

export function cleanParamForm(raw, params) {
  let dropped = 0;
  if (!raw || typeof raw !== 'object') return { form: null, dropped };
  const vars = varNames(params), rows = [], used = new Set();
  for (const r of Array.isArray(raw.rows) ? raw.rows : []) {
    if (rows.length >= FORM_LIMITS.rows) break;
    if (!r || typeof r !== 'object') continue;
    if (r.kind === 'heading') { const s = text(r.text, FORM_LIMITS.text); if (s) rows.push({ kind: 'heading', text: s, ...(r.fold === 'open' || r.fold === 'closed' ? { fold: r.fold } : {}) }); continue; }
    if (r.kind !== 'var' || typeof r.name !== 'string') continue;
    const v = vars.get(r.name);
    if (!v) { dropped++; continue; }
    if (used.has(r.name)) continue;
    used.add(r.name);
    rows.push(cleanRow(r, v));
  }
  const title = text(raw.title, FORM_LIMITS.text);
  const lost = [...new Set((Array.isArray(raw.lost) ? raw.lost : []).map((n) => text(n, FORM_LIMITS.text)).filter(Boolean))].slice(-FORM_LIMITS.lost);
  const picture = cleanPic(raw.picture);
  if (!rows.length && !title && !lost.length && !picture) return { form: null, dropped };
  const form = { ...(title ? { title } : {}), ...(raw.columns === 2 ? { columns: 2 } : {}), ...(picture ? { picture } : {}), rows, ...(lost.length ? { lost } : {}) };
  trimPictures(form);
  return { form, dropped };
}

export function picturesOf(form) {
  if (!form) return [];
  return [form.picture, ...(form.rows || []).flatMap((r) => [r.pic, ...Object.values(r.pics || {})])].filter(Boolean);
}

export function pictureRefusal(form) {
  const all = picturesOf(form), total = all.reduce((n, p) => n + p.length, 0);
  if (all.length > FORM_LIMITS.pics) return t('pform.err.many_pics', { max: FORM_LIMITS.pics });
  if (total > FORM_LIMITS.picChars) return t('pform.err.pics_big', { max: FORM_LIMITS.picChars });
  return null;
}

/** A file over a cap (made by hand or damaged): the pictures past the cap are left out, in order. */
function trimPictures(form) {
  let n = 0, chars = 0;
  const fits = (p) => (n + 1 > FORM_LIMITS.pics || chars + p.length > FORM_LIMITS.picChars ? false : (n++, chars += p.length, true));
  if (form.picture && !fits(form.picture)) delete form.picture;
  for (const r of form.rows) {
    if (r.pic && !fits(r.pic)) delete r.pic;
    if (r.pics) { r.pics = Object.fromEntries(Object.entries(r.pics).filter(([, p]) => fits(p))); if (!Object.keys(r.pics).length) delete r.pics; }
  }
}

export function followRename(form, from, to) {
  if (!form) return form;
  return { ...form, rows: form.rows.map((r) => (r.kind === 'var' && r.name === from ? { ...r, name: to } : r)) };
}

/** `before` and `after` are the part's params around one edit: a rename keeps the list's length and order. */
export function followParams(form, before, after) {
  if (!form) return null;
  const had = before?.vars || [], has = after?.vars || [], now = varNames(after), old = varNames(before);
  let out = form;
  const renamed = had.length === has.length
    ? had.map((v, i) => [v.name, has[i].name]).filter(([a, b]) => a !== b && !now.has(a) && !old.has(b)) : [];
  if (renamed.length) {
    const to = new Map(renamed);
    out = { ...out, rows: out.rows.map((r) => (r.kind === 'var' && to.has(r.name) ? { ...r, name: to.get(r.name) } : r)) };
  }
  const gone = out.rows.filter((r) => r.kind === 'var' && !now.has(r.name) && old.has(r.name)).map((r) => r.name);
  if (gone.length) out = { ...out, rows: out.rows.filter((r) => !(r.kind === 'var' && gone.includes(r.name))), lost: [...new Set([...(out.lost || []), ...gone])].slice(-FORM_LIMITS.lost) };
  return out;
}

export function fromWebPage(webPage) {
  return (webPage?.picks || []).filter((p) => p && p.name && num(p.min) && num(p.max) && p.min < p.max).map((p) => ({
    kind: 'var', name: p.name, min: p.min, max: p.max,
    ...(p.steps >= 2 ? { step: Number(((p.max - p.min) / (p.steps - 1)).toPrecision(12)) } : {}),
  }));
}

/** May the form set this number? The reason comes in words. `show` writes a number the way the part shows it. */
export function checkValue(row, value, { label, unit = '', show = String } = {}) {
  const name = label || row.label || row.name, mark = unit ? (unit === '°' ? unit : ' ' + unit) : '';
  if (!num(value)) return { ok: false, error: t('pform.err.number', { name }) };
  if (row.tick) return value === 0 || value === 1 ? { ok: true } : { ok: false, error: t('pform.err.tick', { name, value: show(value) }) };
  if (row.sizes) {
    return row.sizes.some((s) => Math.abs(s - value) <= 1e-9) ? { ok: true }
      : { ok: false, error: t('pform.err.sizes', { name, value: show(value), list: row.sizes.map(show).join(', ') + mark }) };
  }
  const { min, max } = row;
  if (min !== undefined && max !== undefined && (value < min || value > max)) return { ok: false, error: t('pform.err.range', { name, value: show(value), min: show(min), max: show(max) + mark }) };
  if (min !== undefined && value < min) return { ok: false, error: t('pform.err.min', { name, value: show(value), min: show(min) + mark }) };
  if (max !== undefined && value > max) return { ok: false, error: t('pform.err.max', { name, value: show(value), max: show(max) + mark }) };
  return { ok: true };
}
