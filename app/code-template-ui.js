/* SPDX-License-Identifier: Apache-2.0 */
/**
 * code-template-ui.js — the template editor of Part from a code (0.14 MW.454): a text editor for one template (the JSON text the help describes),
 * a test line with the fields it reads shown under it, Save into the open file, Export and Import as a file, and Make part from the test line.
 * The reading is code-template.js, the part is code-part.js; this file is the window.
 *
 *   openTemplateEditor(ctx) → Promise<{ part } | null>
 *       ctx = { el, ask, status, saved(): [template] (the ones in the open file), save([template]) (writes them into the file),
 *               host: { save({ target, data, name, types }) } (the file host: a download in the browser), open(part) → Promise }
 */
import { t } from './i18n.js';
import { checkTemplate, readCode, flatFields, MAX_TEMPLATE, MAX_TEMPLATES } from './code-template.js';
import { partFromCode, standardValues } from './code-part.js';
import { errorText } from './code-part-ui.js';

/** The example a new template starts from: a spacer made by a generator script (outside diameter, bore, length, material letter). */
export const SPACER_EXAMPLE = {
  cadcraft: 'part-code-template', v: 1, name: 'Spacer', spaces: 'flex', caseSensitive: false,
  target: { kind: 'generator', script: { lang: 'craft', text: [
    '% A round spacer: a tube of the outside diameter, bore and length you give.',   // i18n-ignore: the example generator script's own text (code written into the template file)
    '% @generator Spacer',   // i18n-ignore: the example generator script's own text (code written into the template file)
    '% @input od: mm = 12 [4 .. 100] "Outside diameter"',
    '% @input bore: mm = 6 [1 .. 90] "Bore"',
    '% @input len: mm = 20 [1 .. 200] "Length"',
    '% @input mat: = steel {steel, alu} "Material"',
    'if bore >= od - 1',
    "  error('the bore must leave a wall of at least 0.5 mm');",
    'end',
    'h = max(min(0.5, (od - bore) / 8), od / 80);',
    'f = field_subtract(field_cylinder([0 0 0], [0 0 len], od / 2), field_cylinder([0 0 -1], [0 0 len + 1], bore / 2));',
    'fb = field_bake(f, h);',
    '[body, info] = to_body(fb, h);',
    'sheet = struct();',
    "sheet.volume = struct('value', info.volume, 'unit', 'mm3', 'ref', 'of the mesh');",
    ''].join('\n') } },
  fields: [
    { kind: 'text', text: 'SP-' }, { kind: 'number', sets: 'od', min: 4, max: 100, unit: 'mm' }, { kind: 'text', text: '-' },
    { kind: 'number', sets: 'bore', min: 1, max: 90, unit: 'mm' }, { kind: 'text', text: '-' }, { kind: 'number', sets: 'len', min: 1, max: 200, step: 1, unit: 'mm' },
    { kind: 'group', fields: [{ kind: 'text', text: '-' }, { kind: 'choice', sets: 'mat', options: [{ code: 'S', value: 'steel' }, { code: 'A', value: 'alu' }] }] }],
};
const pretty = (o) => JSON.stringify(o, null, 2);
const fileName = (n) => String(n || 'template').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) + '.code-template.json';   // i18n-ignore: a file name

/** The words for an error of the template check. */
export function templateErrorText(e) {
  if (!e) return '';
  const key = 'mw454.ed.err.' + e.code;
  const s = t(key, { field: (e.field ?? 0) + 1, option: e.option || '', max: e.max ?? '' });
  return s === key ? t('mw454.ed.err.other', { code: e.code || 'error' }) : s;
}

export async function openTemplateEditor(ctx) {
  const { el } = ctx;
  const text = el('textarea', { className: 'pc-input pc-mono', rows: 14, spellcheck: false, wrap: 'off', maxLength: MAX_TEMPLATE, dataset: { tplText: '' }, 'aria-label': t('mw454.ed.text') });
  const test = el('input', { type: 'text', className: 'pc-input', maxLength: 200, spellcheck: false, autocomplete: 'off', placeholder: 'SP-12-6-20-A', dataset: { tplTest: '' }, 'aria-label': t('mw454.ed.test') });
  const msg = el('p', { className: 'pc-note', role: 'status', dataset: { tplMessage: '' } });
  const fieldsEl = el('table', { className: 'pc-table', dataset: { tplFields: '' } });
  const pick = el('select', { className: 'pc-select', dataset: { tplPick: '' }, 'aria-label': t('mw454.ed.saved') });
  let cur = null, made = null;   // cur = { template } when the text checks

  const savedList = () => ctx.saved();
  const fillPick = (keep) => {
    pick.replaceChildren(el('option', { value: '' }, t('mw454.ed.new')), ...savedList().map((x, i) => el('option', { value: String(i) }, x.name)));
    if (keep !== undefined) pick.value = keep;
  };
  const refresh = () => {
    fieldsEl.replaceChildren(); cur = null;
    let raw;
    try { raw = JSON.parse(text.value); } catch { msg.textContent = text.value.trim() ? t('mw454.ed.err.json') : t('mw454.ed.hint'); msg.dataset.tplMessage = text.value.trim() ? 'json' : 'hint'; return; }
    const c = checkTemplate(raw);
    if (!c.ok) { msg.textContent = templateErrorText(c.error); msg.dataset.tplMessage = c.error.code; return; }
    cur = c; msg.dataset.tplMessage = 'ok';
    const code = test.value;
    if (!code.trim()) { msg.textContent = t('mw454.ed.ok', { name: c.template.name }); return; }
    const r = readCode(c.template, code);
    if (!r.ok) { msg.textContent = errorText(r.error, c.template); msg.dataset.tplMessage = 'read:' + r.error.code; return; }
    const check = c.template.target.kind === 'standard' ? standardValues(c.template.target.family, r.values) : { ok: true };
    for (const f of flatFields(c.template).filter((x) => x.sets)) {
      const v = r.values[f.sets], shown = v === undefined ? t('mw454.ed.left_out') : (f.kind === 'choice' ? (f.options.find((o) => o.value === v)?.code ?? v) + ' = ' + v : String(v)) + (f.unit && v !== undefined ? ' ' + f.unit : '');
      fieldsEl.append(el('tr', { dataset: { tplRow: f.sets } }, el('th', { scope: 'row' }, f.sets), el('td', {}, shown)));
    }
    if (!check.ok) { msg.textContent = errorText(check.error, c.template); msg.dataset.tplMessage = 'read:' + check.error.code; return; }
    msg.textContent = t('mw454.ed.reads', { name: c.template.name }); msg.dataset.tplMessage = 'reads';
  };
  const load = (tpl) => { text.value = pretty(tpl); refresh(); };
  text.addEventListener('input', refresh); test.addEventListener('input', refresh);
  pick.addEventListener('change', () => { if (pick.value === '') load(SPACER_EXAMPLE); else { const x = savedList()[Number(pick.value)]; if (x) load(x); } });

  const small = 'pc-btn btn-line btn-xs-cc';
  const save = el('button', { type: 'button', className: small, dataset: { tplSave: '' } }, t('mw454.ed.save'));
  const exp = el('button', { type: 'button', className: small, dataset: { tplExport: '' } }, t('mw454.ed.export'));
  const imp = el('button', { type: 'button', className: small, dataset: { tplImport: '' } }, t('mw454.ed.import'));
  const del = el('button', { type: 'button', className: small + ' btn-danger', dataset: { tplDelete: '' } }, t('mw454.ed.delete'));
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, dataset: { tplFile: '' } });
  save.addEventListener('click', () => {
    if (!cur) { ctx.status(msg.textContent, true); return; }
    const list = savedList().filter((x) => x.name !== cur.template.name);
    if (list.length >= MAX_TEMPLATES) { ctx.status(t('mw454.ed.too_many', { max: MAX_TEMPLATES }), true); return; }
    ctx.save([...list, cur.template]); fillPick(String(list.length));
    ctx.status(t('mw454.ed.saved_ok', { name: cur.template.name }));
  });
  del.addEventListener('click', () => {
    const x = savedList()[Number(pick.value)];
    if (pick.value === '' || !x) { ctx.status(t('mw454.ed.nothing_to_delete'), true); return; }
    ctx.save(savedList().filter((y) => y !== x)); fillPick(''); load(SPACER_EXAMPLE);
    ctx.status(t('mw454.ed.deleted', { name: x.name }));
  });
  exp.addEventListener('click', async () => {
    if (!cur) { ctx.status(msg.textContent, true); return; }
    const r = await ctx.host.save({ target: null, data: pretty(cur.template), name: fileName(cur.template.name), types: [{ description: 'Part code template', extensions: ['.json'] }] });   // i18n-ignore: a file type label the OS shows
    if (r && r.ok === false) { if (!r.cancelled) ctx.status(t('mw454.ed.export_failed'), true); return; }
    ctx.status(t('mw454.ed.exported', { name: cur.template.name }));
  });
  imp.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files?.[0]; file.value = '';
    if (!f) return;
    if (f.size > MAX_TEMPLATE) { ctx.status(t('mw454.ed.err.too_big'), true); return; }
    const s = await f.text();
    let raw; try { raw = JSON.parse(s); } catch { ctx.status(t('mw454.ed.err.json'), true); return; }
    const c = checkTemplate(raw);
    if (!c.ok) { ctx.status(templateErrorText(c.error), true); return; }
    load(c.template); ctx.status(t('mw454.ed.imported', { name: c.template.name }));
  });

  fillPick(''); load(SPACER_EXAMPLE); test.value = 'SP-12-6-20-A'; refresh();
  const body = el('div', { className: 'pc-form', dataset: { tplWindow: '1' } }, el('p', { className: 'pc-note' }, t('mw454.ed.intro')),
    el('label', { className: 'pc-field' }, el('span', {}, t('mw454.ed.saved')), pick),
    el('label', { className: 'pc-field' }, el('span', {}, t('mw454.ed.text')), text),
    el('div', { className: 'pc-row-inline' }, save, del, exp, imp, file),
    el('label', { className: 'pc-field' }, el('span', {}, t('mw454.ed.test')), test), msg, fieldsEl,
    el('p', { className: 'pc-muted' }, t('mw454.ed.note')));
  const key = await ctx.ask({ title: t('mw454.ed.title'), body, buttons: [['close', t('app.btn.close'), 'pc-btn btn-line btn-xs-cc'], ['make', t('mw454.make'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key !== 'make') return null;
  if (!cur) { ctx.status(msg.textContent || t('mw454.err.none'), true); return null; }
  const r = partFromCode(cur.template, test.value);
  if (!r.ok) { ctx.status(errorText(r.error, cur.template), true); return null; }
  made = r;
  await ctx.open(r.part);
  ctx.status(t('mw454.made', { name: r.part.name, code: r.code }));
  return { part: r.part, code: r.code };
}
