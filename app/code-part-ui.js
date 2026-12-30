/* SPDX-License-Identifier: Apache-2.0 */
/**
 * code-part-ui.js — File › Part from a code… (0.14 MW.454): the window of the ordering code. The reading, the checks and the part are
 * code-template.js and code-part.js; this file is the fields on the screen.
 *
 *   openPartFromCode(ctx) → Promise<{ part, code } | null>
 * With templates from add-ons (0.16 MW.1332) the list is always there: the shipped ones, the file's, then a group per add-on; picking one
 * with no code it reads writes a starting code. A typed code that several read goes to the shipped or the file's own unless one was picked.
 *
 *       ctx = { el, ask, status, saved?(): [template] (the templates saved in the open file, listed after the shipped ones), editTemplates?(): Promise (the template editor), start?: code, open(part) → Promise (opens the part as a new part) }
 *
 * The code is typed in one line; every field it holds is shown with its meaning and its value, and can be changed there: the code line is
 * written again from the fields. A field that is wrong says which values it allows. Several templates that read the same code are offered as a list.
 */
import { t } from './i18n.js';
import { SHIPPED, partFromCode, standardValues, starterCode } from './code-part.js';
import { addonTemplates } from './addon-code-templates.js';   // 0.16 MW.1332
import { readCode, writeCode, flatFields, matchCode } from './code-template.js';

const list = (a) => (Array.isArray(a) ? a.slice(0, 24).join(', ') + (a.length > 24 ? ' …' : '') : '');
/** The words for an error of the reader or the table check. */
export function errorText(e, tpl) {
  if (!e) return '';
  const set = e.sets ? t('mw454.set.' + e.sets) : '';
  const what = set.startsWith('mw454.set.') ? e.sets : set;
  switch (e.code) {
    case 'empty': return t('mw454.err.empty');
    case 'extra_text': return t('mw454.err.extra_text');
    case 'expect_text': return t('mw454.err.expect_text', { text: e.expected || '' });
    case 'bad_number': return t('mw454.err.bad_number', { what });
    case 'out_of_range': return t('mw454.err.out_of_range', { what, min: e.min ?? '', max: e.max ?? '' });
    case 'bad_step': return t('mw454.err.bad_step', { what, step: e.step ?? '' });
    case 'bad_choice': return t('mw454.err.bad_choice', { what, allowed: list(e.allowed) });
    case 'not_in_table': return t('mw454.err.not_in_table', { what, allowed: list(e.allowed) });
    case 'missing_value': return t('mw454.err.missing_value', { what });
    case 'no_part': return t('mw454.err.no_part');
    case 'bad_part': return t('mw454.err.bad_part');
    case 'no_parameter': return t('mw454.err.no_parameter', { what });
    case 'unsolved': return t('mw454.err.unsolved');
    case 'no_script': return t('mw454.err.no_script');
    default: return t('mw454.err.other', { code: e.code || 'error' });
  }
  void tpl;
}

export async function openPartFromCode(ctx) {
  const { el } = ctx, own = [...SHIPPED, ...(ctx.saved ? ctx.saved() : [])], added = addonTemplates();
  const templates = [...own, ...added.map((x) => x.template)];   // order = tie order: shipped, the file's, add-ons
  // a template's key in the list: its place among the app's and the file's, or add-on id + name
  const keys = new Map(own.map((x, i) => [x, 'o:' + i]));
  for (const x of added) keys.set(x.template, 'a:' + x.addon + ':' + x.template.name);
  let chosen = '';   // the template picked in the list by the person
  const input = el('input', { type: 'text', className: 'pc-input', value: ctx.start || '', maxLength: 200, spellcheck: false, autocomplete: 'off', placeholder: t('mw454.placeholder'), dataset: { codeInput: '' } });
  const which = el('select', { className: 'pc-select', dataset: { codeTemplate: '' } });
  const whichRow = el('label', { className: 'pc-field' }, el('span', {}, t('mw454.template')), which);
  const fieldsEl = el('table', { className: 'pc-table', dataset: { codeFields: '' } });
  const errEl = el('p', { className: 'pc-note', role: 'status', dataset: { codeError: '' } });
  const sumEl = el('p', { className: 'pc-note', dataset: { codeSummary: '' } });
  let hits = [], cur = null, busy = false;

  const refresh = (rows = true) => {
    const code = input.value;
    hits = code.trim() ? matchCode(templates, code) : [];
    const option = (tpl) => el('option', { value: keys.get(tpl) }, tpl.name);
    if (added.length) {
      const groups = new Map();
      for (const x of added) { if (!groups.has(x.addon)) groups.set(x.addon, el('optgroup', { label: x.title, dataset: { codeAddon: x.addon } })); groups.get(x.addon).append(option(x.template)); }
      which.replaceChildren(el('option', { value: '' }, t('mw1332.pick')), ...own.map(option), ...groups.values());
    } else which.replaceChildren(...hits.map((h) => option(h.template)));
    const hit = hits.find((h) => keys.get(h.template) === chosen) || hits[0];
    which.value = hit ? keys.get(hit.template) : (added.length ? chosen : '');
    whichRow.hidden = !added.length && hits.length < 2;
    if (rows) fieldsEl.replaceChildren();
    cur = null; sumEl.textContent = '';
    if (!code.trim()) { errEl.textContent = t('mw454.hint'); errEl.dataset.codeError = 'hint'; return; }
    if (!hits.length) {
      // the code the open part was made with and no template here reads it (its add-on is off, or the file's template was deleted)
      if (ctx.start && code === ctx.start) { errEl.textContent = t('mw454.err.none'); errEl.dataset.codeError = 'none'; return; }
      // the template whose text reads furthest tells what is wrong
      let best = null;
      for (const tpl of templates) { const r = readCode(tpl, code); if (!r.ok && (!best || (r.error.at ?? -1) > (best.error.at ?? -1))) best = { ...r, tpl }; }
      errEl.textContent = best ? errorText(best.error, best.tpl) : t('mw454.err.none');
      errEl.dataset.codeError = best ? best.error.code : 'none';
      return;
    }
    const h = hit;
    const check = h.template.target.kind === 'standard' ? standardValues(h.template.target.family, h.values) : { ok: true };
    const defs = flatFields(h.template).filter((f) => f.sets);
    for (const f of rows ? defs : []) {
      const v = h.values[f.sets];
      let ctrl;
      if (f.kind === 'choice') {
        ctrl = el('select', { className: 'pc-select', dataset: { codeField: f.sets } }, ...f.options.map((o) => el('option', { value: String(o.value), selected: o.value === v }, o.code)));
      } else ctrl = el('input', { type: 'number', className: 'pc-input', value: v === undefined ? '' : String(v), step: f.step === undefined ? 'any' : String(f.step), min: f.min === undefined ? '' : String(f.min), max: f.max === undefined ? '' : String(f.max), dataset: { codeField: f.sets } });
      ctrl.addEventListener('change', () => {
        const base = readCode(h.template, input.value), vals = { ...(base.ok ? base.values : h.values), [f.sets]: f.kind === 'choice' ? (f.options.find((o) => String(o.value) === ctrl.value)?.value) : (ctrl.value === '' ? undefined : Number(ctrl.value)) };
        const w = writeCode(h.template, vals);
        if (!w.ok) { errEl.textContent = errorText(w.error, h.template); errEl.dataset.codeError = w.error.code; return; }
        input.value = w.code; refresh(false);   // the fields stay as they are (a focused box is not taken from under the person)
      });
      const meaning = t('mw454.set.' + f.sets);
      fieldsEl.append(el('tr', { dataset: { codeRow: f.sets } }, el('th', { scope: 'row' }, meaning.startsWith('mw454.set.') ? f.sets : meaning), el('td', {}, ctrl), el('td', { className: 'pc-muted' }, f.unit || '')));
    }
    if (!check.ok) { errEl.textContent = errorText(check.error, h.template); errEl.dataset.codeError = check.error.code; return; }
    errEl.textContent = ''; errEl.dataset.codeError = '';
    cur = h;
    sumEl.textContent = t('mw454.reads', { name: h.template.name, code: code.trim() });
  };
  input.addEventListener('input', () => refresh());
  which.addEventListener('change', () => {
    chosen = which.value;
    const tpl = templates.find((x) => keys.get(x) === chosen);
    if (tpl && !readCode(tpl, input.value).ok) input.value = starterCode(tpl);
    refresh();
  });
  const body = el('div', { className: 'pc-form', dataset: { codeWindow: '1' } }, el('p', { className: 'pc-note' }, t('mw454.intro')),
    el('label', { className: 'pc-field' }, el('span', {}, t('mw454.code')), input), whichRow, fieldsEl, errEl, sumEl, el('p', { className: 'pc-muted' }, t('mw454.note')));
  refresh();
  const key = await ctx.ask({ title: t('mw454.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ...(ctx.editTemplates ? [['templates', t('mw454.templates'), 'pc-btn btn-line btn-xs-cc']] : []), ['make', t('mw454.make'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key === 'templates') { const r = await ctx.editTemplates(); return r || openPartFromCode({ ...ctx, start: input.value }); }
  if (key !== 'make') return null;
  if (!cur) { ctx.status(errEl.textContent || t('mw454.err.none'), true); return null; }
  if (busy) return null;
  busy = true;
  const r = partFromCode(cur.template, input.value);
  if (!r.ok) { ctx.status(errorText(r.error, cur.template), true); busy = false; return null; }
  await ctx.open(r.part);
  ctx.status(t('mw454.made', { name: r.part.name, code: r.code }));
  return { part: r.part, code: r.code };
}
