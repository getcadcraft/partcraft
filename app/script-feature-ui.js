/* SPDX-License-Identifier: Apache-2.0 */
/**
 * script-feature-ui.js — the Properties panel of a script step and the ways to add one (0.14 MW.434).
 * The dialog is made from the values the script declares (script-feature.js parseDeclared): a number box (it takes =expressions
 * through the part's parameters; a slider beside it when a range is declared), a tick, a list, a text box. Editing the text is
 * checked as you type (the declared values parse without running anything) and applied with Apply. Nothing here runs a script:
 * the page's runner does, when the step's stamp changed (script-feature-run.js).
 */
import { el } from './ui-util.js';
import * as P from './part.js';
import { createEditor, DEFAULT_GRAMMARS } from './cs-editor.js';
import { t } from './i18n.js';
import { parseDeclared, declaredOf, makeStep, toFile, fromFile, failWords, LANGS, MODES, MAX_TEXT } from './script-feature.js';

/** Starter scripts: the first line of each declares its values. */
export const STARTER = {
  python: [
    'def part(count=5, hole=4.0, pitch=(12, 6, 30)):',
    '    rows = []',
    '    for i in range(count):',
    '        cyl = cs.meshCylinder(hole / 2, 10, 24)',
    '        rows.append(cs.meshMove(cyl, 20 + i * pitch, 30, -2))',
    '    return rows',
    '',
  ].join('\n'),
  craft: [
    '% input count = 5 in 1..12 step 1',
    '% input pitch = 12 in 6..30',
    'for i = 1:count',
    '  c = meshCylinder(2, 10, 24);',
    '  show(meshMove(c, 20 + (i - 1) * pitch, 30, -2));',
    'end',
    '',
  ].join('\n'),
  lua: [
    '-- input count = 5 in 1..12 step 1',
    '-- input pitch = 12 in 6..30',
    'for i = 1, count do',
    '  local c = meshCylinder(2, 10, 24)',
    '  show(meshMove(c, 20 + (i - 1) * pitch, 30, -2))',
    'end',
    '',
  ].join('\n'),
};

let hooks = { download: null, select: null, rebuild: null, openScript: null };
export const setScriptFeatureHooks = (h) => { hooks = { ...hooks, ...h }; };

/** Add a script step to the part (one undo step). ctx = { ST, commit, renderAll, status, built }. */
export function addScriptStep(ctx, { lang = 'python', text, op = 'cut', name = '', values = {} } = {}) {
  const src = text ?? STARTER[lang];
  const step = makeStep({ id: 'x', lang, text: src, op, values, name: name || t('scriptfeat.name') });
  const { id: _id, type: _type, ...props } = step;
  const f = ctx.commit(t('scriptfeat.undo.add'), () => P.addFeature(ctx.ST.part, 'addonfeature', props));
  ctx.ST.sel = { kind: 'feature', id: f.id }; ctx.ST.pick = null; ctx.ST.multi = [];
  ctx.renderAll();
  ctx.built().then(() => { const r = ctx.ST.regen?.results?.get(f.id); ctx.status(r && r.status === 'error' ? t('app.feature.error', { name: f.name, error: r.message }) : t('app.feature.added', { name: f.name })); });
  return f;
}

/** Add a script step from the text of a .pcfeature.json file. → true or false (said in the status line). */
export function addFromFileText(ctx, raw) {
  const r = fromFile(raw);
  if (r.error) { ctx.status(t('scriptfeat.file.bad', { reason: t('scriptfeat.fail.' + (r.error === 'bad_json' || r.error === 'bad_file' ? 'bad_file' : r.error), { where: r.line ? t('scriptfeat.where', { line: r.line }) : '', message: '', name: '' }) }), true); return false; }
  addScriptStep(ctx, { lang: r.lang, text: r.text, op: r.op, name: r.name });
  return true;
}

/** Save the step as a .pcfeature.json file. */
export function saveStepFile(f, status) {
  const json = toFile(f, { name: f.name });
  const file = (String(f.name).replace(/[^A-Za-z0-9._ -]/g, '_').trim() || 'feature') + '.pcfeature.json';   // i18n-ignore: a file name
  if (hooks.download) hooks.download(new TextEncoder().encode(json), file, 'application/json');
  status(t('scriptfeat.file.saved', { file }));
  return json;
}

const optLabel = (o) => o;

export function scriptFeaturePanel(f, out, { part, setFeature, field, selectInput, numInput, check, textInput, status }) {
  const parsed = parseDeclared(f.script.lang, f.script.text);
  const declared = parsed.ok ? parsed.inputs : [];
  const set = (changes) => setFeature(f.id, f.name, (g) => { g.inputs = { ...g.inputs, ...changes }; });
  const grid = [];
  const modeSel = selectInput(MODES.map((m) => [m, t('scriptfeat.op.' + m)]), f.script.op, (v) => setFeature(f.id, t('scriptfeat.mode'), (g) => { g.script = { ...g.script, op: v }; }));
  modeSel.dataset.scriptOp = '1';
  grid.push(...field(t('scriptfeat.mode'), modeSel));
  grid.push(el('span', { className: 'k' }, t('scriptfeat.language')), el('span', { className: 'v', dataset: { scriptLang: f.script.lang } }, t('scriptfeat.lang.' + f.script.lang)));
  for (const d of declared) {
    const v = f.inputs[d.key] ?? d.value;
    let node;
    if (d.type === 'boolean') {
      const c = check(d.key, v, (x) => set({ [d.key]: x }));
      (c.querySelector?.('input') || c).dataset.scriptInput = d.key;
      grid.push(c);
      continue;
    }
    if (d.type === 'select') node = selectInput(d.options.map((o) => [o, optLabel(o)]), v, (x) => set({ [d.key]: x }));
    else if (d.type === 'text') node = textInput(v, (x) => set({ [d.key]: x }), { max: 2000 });
    else {
      node = numInput(v, (x) => set({ [d.key]: d.type === 'integer' ? Math.round(x) : x }), { min: d.min ?? null, max: d.max ?? null, step: d.type === 'integer' ? 1 : 'any', kind: d.type === 'integer' ? 'count' : 'number', key: f.id + '.' + d.key });
      if (d.min !== undefined && d.max !== undefined) {
        const range = el('input', { type: 'range', className: 'pc-slider', min: String(d.min), max: String(d.max), step: String(d.step || (d.type === 'integer' ? 1 : (d.max - d.min) / 100)), value: String(Math.min(d.max, Math.max(d.min, typeof v === 'number' ? v : d.value))), 'aria-label': d.key, dataset: { scriptSlider: d.key } });
        range.addEventListener('input', () => { node.value = String(Number(Number(range.value).toFixed(6))); });
        range.addEventListener('change', () => set({ [d.key]: d.type === 'integer' ? Math.round(Number(range.value)) : Number(range.value) }));   // the part is rebuilt when the slider is let go
        node.dataset.scriptInput = d.key;
        grid.push(...field(d.key, node));
        grid.push(el('span', {}), range);
        continue;
      }
    }
    node.dataset.scriptInput = d.key;
    grid.push(...field(d.key, node));
  }
  out.push(el('div', { className: 'pc-props', dataset: { scriptStep: f.id } }, ...grid));

  // what the last run said
  if (f.fail) out.push(el('div', { className: 'pc-msg is-error', role: 'alert', dataset: { scriptFail: f.fail.code, scriptFailLine: String(f.fail.line || 0) } }, el('p', {}, failWords(f.fail) + (f.out ? ' ' + t('scriptfeat.kept') : ''))));
  else if (f.out) out.push(el('p', { className: 'pc-note', dataset: { scriptOk: '1' } }, t('scriptfeat.built', { n: f.out.tools.length })));

  // the script: edited here, applied with Apply
  const note = el('p', { className: 'pc-note', dataset: { scriptEditNote: '' }, role: 'status' });
  let apply;
  const ed = createEditor({ el, label: t('scriptfeat.editor'), onRun: () => apply(), onChange: () => check2() });
  const check2 = () => {
    const text = ed.getText(), p = parseDeclared(f.script.lang, text);
    note.textContent = p.ok ? '' : failWords({ code: p.code, line: p.line, message: p.name });
    note.className = 'pc-note' + (p.ok ? '' : ' is-bad');
    if (p.ok) ed.markError(0); else ed.markError(p.line || 0);
    applyBtn.disabled = !p.ok || text === f.script.text;
  };
  const applyBtn = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { scriptApply: '' }, onclick: () => apply() }, t('scriptfeat.apply'));
  apply = () => {
    const text = ed.getText();
    if (text.length > MAX_TEXT) { status(t('scriptfeat.fail.too_long'), true); return; }
    const p = parseDeclared(f.script.lang, text);
    if (!p.ok) { status(failWords({ code: p.code, line: p.line, message: p.name }), true); return; }
    if (text === f.script.text) return;
    setFeature(f.id, t('scriptfeat.undo.edit'), (g) => { g.script = { ...g.script, text }; });
  };
  ed.setGrammar(DEFAULT_GRAMMARS[f.script.lang] || DEFAULT_GRAMMARS.craft);
  ed.setText(f.script.text);
  ed.textarea.dataset.scriptText = '1';
  out.push(el('div', { className: 'pc-block', dataset: { scriptEditor: f.id } },
    el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('scriptfeat.editor')), ed.root, note,
    el('div', { className: 'pc-actions' }, applyBtn,
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { scriptSaveFile: '' }, onclick: () => saveStepFile(f, status) }, t('scriptfeat.save_file')),
      hooks.openScript ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { scriptOpenWs: '' }, onclick: () => hooks.openScript(f) }, t('scriptfeat.open_ws')) : null)));
  queueMicrotask(check2);
}
