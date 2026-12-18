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
import { makeSavedStore, declaredNames, cleanLetters } from './script-feature-saved.js';   // 0.15 MW.605

/** Starter scripts: the first line of each declares its values. */
export const STARTER = {
  python: [
    'def part(count=(5, 1, 12, 1), hole=4.0, pitch=(12, 6, 30)):',
    '    rows = []',
    '    for i in range(count):',   // i18n-ignore: starter script code (sample content)
    '        cyl = cs.meshCylinder(hole / 2, 10, 24)',
    '        rows.append(cs.meshMove(cyl, 20 + i * pitch, 30, -2))',
    '    return rows',   // i18n-ignore: starter script code (sample content)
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
  ts: [
    '// input count = 5 in 1..12 step 1',
    '// input pitch = 12 in 6..30',
    'declare const count: number, pitch: number;',
    'for (let i = 0; i < count; i++) {',
    '  show(meshMove(meshCylinder(2, 10, 24), 20 + i * pitch, 30, -2));',
    '}',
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

let hooks = { download: null, select: null, rebuild: null, openScript: null, preview: null, previewEnd: null, builtins: null, savedChanged: null, pickFile: null, selectedStep: null };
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
  if (r.error) { ctx.status(t('scriptfeat.file.bad', { reason: t('scriptfeat.fail.' + (r.error === 'bad_json' || r.error === 'bad_file' ? 'bad_file' : r.error), { where: r.line ? t('scriptfeat.where', { line: r.line }) : '', message: '', name: r.value || '' }) }), true); return false; }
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

let store = null, builtinDocs = null;
/** The saved script features of this browser (script-feature-saved.js). */
export const savedFeatures = () => (store ||= makeSavedStore({ storage: (() => { try { return globalThis.localStorage || null; } catch { return null; } })() }));
const savedWords = (code) => t('scriptfeat.saved.err.' + code);
const initials = (name) => cleanLetters(String(name).split(/\s+/).map((w) => w[0] || '').join('')) || cleanLetters(name);
/** The part tools the sandbox allows, with their arguments (the engine's own list; asked once). */
const loadBuiltins = () => (builtinDocs ? Promise.resolve(builtinDocs) : hooks.builtins ? hooks.builtins().then((b) => (builtinDocs = Array.isArray(b) ? b : []), () => []) : Promise.resolve([]));

let pvState = { id: null, text: '', bad: false };   // the preview line of the step last dragged (0.15 MW.605)
export function scriptFeaturePanel(f, out, { part, setFeature, field, selectInput, numInput, check, textInput, status }) {
  const parsed = parseDeclared(f.script.lang, f.script.text);
  const declared = parsed.ok ? parsed.inputs : [];
  const set = (changes) => setFeature(f.id, f.name, (g) => { g.inputs = { ...g.inputs, ...changes }; });
  const grid = [];
  // 0.15 MW.605: while a value moves, the page runs the script with it (short limit) and shows the result without writing the history
  const pvNote = el('p', { className: 'pc-note' + (pvState.id === f.id && pvState.bad ? ' is-bad' : ''), dataset: { scriptPreviewNote: '' }, role: 'status' }, pvState.id === f.id ? pvState.text : '');
  // the line is written to whichever panel is in the page now: a rebuild may have drawn the panel again while a preview was running
  const pvPut = (text, bad) => { pvState = { id: f.id, text, bad }; for (const n of document.querySelectorAll('[data-script-preview-note]')) { n.textContent = text; n.className = 'pc-note' + (bad ? ' is-bad' : ''); } pvNote.textContent = text; pvNote.className = 'pc-note' + (bad ? ' is-bad' : ''); };
  const pvSay = (r) => { if (!r || r.stale) return; pvPut(r.ok ? '' : r.skipped ? t('scriptfeat.preview.skipped') : r.error ? t('scriptfeat.preview.error', { reason: failWords({ code: r.error.code || 'error', line: r.error.line, message: r.error.message }) }) : '', !r.ok); };
  const pv = (key, v) => { if (hooks.preview && Number.isFinite(v)) hooks.preview(f.id, { ...f.inputs, [key]: v }).then(pvSay, () => {}); };
  const pvEnd = (again) => { if (hooks.previewEnd) hooks.previewEnd(f.id, { again }); pvPut('', false); };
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
      const numIn = (e) => { const x = Number(e.target && e.target.value); if (e.target && e.target.value !== '' && Number.isFinite(x) && (d.min === undefined || x >= d.min) && (d.max === undefined || x <= d.max) && (d.type !== 'integer' || Number.isInteger(x))) pv(d.key, x); };   // arrow keys and typing in the number box
      node.addEventListener('input', numIn);
      node.addEventListener('change', () => pvEnd(false), true);   // before the box's own handler writes the value
      if (d.min !== undefined && d.max !== undefined) {
        const range = el('input', { type: 'range', className: 'pc-slider', min: String(d.min), max: String(d.max), step: String(d.step || (d.type === 'integer' ? 1 : (d.max - d.min) / 100)), value: String(Math.min(d.max, Math.max(d.min, typeof v === 'number' ? v : d.value))), 'aria-label': d.key, dataset: { scriptSlider: d.key } });
        range.addEventListener('input', () => { node.value = String(Number(Number(range.value).toFixed(6))); pv(d.key, d.type === 'integer' ? Math.round(Number(range.value)) : Number(range.value)); });
        range.addEventListener('pointerup', () => setTimeout(() => pvEnd(true), 80));   // let go on the same value: the step's own shape is back
        range.addEventListener('keyup', () => setTimeout(() => pvEnd(true), 80));
        range.addEventListener('change', () => { pvEnd(false); set({ [d.key]: d.type === 'integer' ? Math.round(Number(range.value)) : Number(range.value) }); });   // the part is rebuilt when the slider is let go
        node.dataset.scriptInput = d.key;
        grid.push(...field(d.key, node));
        grid.push(el('span', {}), range);
        continue;
      }
    }
    node.dataset.scriptInput = d.key;
    grid.push(...field(d.key, node));
  }
  out.push(el('div', { className: 'pc-props', dataset: { scriptStep: f.id } }, ...grid), pvNote);

  // what the last run said
  if (f.fail) out.push(el('div', { className: 'pc-msg is-error', role: 'alert', dataset: { scriptFail: f.fail.code, scriptFailLine: String(f.fail.line || 0) } }, el('p', {}, failWords(f.fail) + (f.out ? ' ' + t('scriptfeat.kept') : ''))));
  else if (f.out) out.push(el('p', { className: 'pc-note', dataset: { scriptOk: '1' } }, t('scriptfeat.built', { n: f.out.tools.length })));

  // the script: edited here, applied with Apply
  const note = el('p', { className: 'pc-note', dataset: { scriptEditNote: '' }, role: 'status' });
  let apply;
  let names = declaredNames(f.script.lang, f.script.text);   // completion: this script's declared values first
  const ed = createEditor({ el, label: t('scriptfeat.editor'), onRun: () => apply(), onChange: () => check2(), words: () => names });
  const check2 = () => {
    const text = ed.getText(), p = parseDeclared(f.script.lang, text);
    names = p.ok ? p.inputs.map((d) => d.key) : names;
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
  const grammar = DEFAULT_GRAMMARS[f.script.lang] || DEFAULT_GRAMMARS.craft;
  ed.setGrammar(grammar);
  loadBuiltins().then((docs) => { if (docs.length) ed.setGrammar(grammar, docs.map((b) => b.name), { lang: f.script.lang, docs }); });
  ed.setText(f.script.text);
  ed.textarea.dataset.scriptText = '1';
  // Save as a feature: a name and one or two letters for the toolbar button
  const nameIn = el('input', { type: 'text', className: 'pc-input', maxLength: 60, value: f.name || '', 'aria-label': t('scriptfeat.saved.name'), placeholder: t('scriptfeat.saved.name'), dataset: { scriptSaveName: '' } });
  const lettersIn = el('input', { type: 'text', className: 'pc-input', maxLength: 2, size: 3, value: initials(f.name || ''), 'aria-label': t('scriptfeat.saved.letters'), placeholder: t('scriptfeat.saved.letters'), style: 'width:4em', dataset: { scriptSaveLetters: '' } });
  const saveMsg = el('span', { className: 'pc-note', role: 'status', dataset: { scriptSaveMsg: '' } });
  const doSave = () => {
    const text = ed.getText();   // what is in the editor is what is kept
    const r = savedFeatures().add({ name: nameIn.value, letters: lettersIn.value, lang: f.script.lang, text, op: f.script.op });
    if (!r.ok) { saveMsg.textContent = savedWords(r.error); saveMsg.className = 'pc-note is-bad'; return; }
    saveMsg.textContent = ''; saveRow.hidden = true;
    if (hooks.savedChanged) hooks.savedChanged();
    status(t('scriptfeat.saved.done', { name: r.item.name, letters: r.item.letters }));
  };
  const saveRow = el('div', { className: 'pc-actions', hidden: true, dataset: { scriptSaveRow: '' } }, nameIn, lettersIn,
    el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { scriptSaveGo: '' }, onclick: doSave }, t('scriptfeat.saved.keep')), saveMsg);
  out.push(el('div', { className: 'pc-block', dataset: { scriptEditor: f.id } },
    el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('scriptfeat.editor')), ed.root, note,
    el('div', { className: 'pc-actions' }, applyBtn,
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { scriptSaveFile: '' }, onclick: () => saveStepFile(f, status) }, t('scriptfeat.save_file')),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', title: t('scriptfeat.saveas.title'), dataset: { scriptSaveAs: '' }, onclick: () => { saveRow.hidden = !saveRow.hidden; if (!saveRow.hidden) nameIn.focus(); } }, t('scriptfeat.saveas')),
      hooks.openScript ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { scriptOpenWs: '' }, onclick: () => hooks.openScript(f) }, t('scriptfeat.open_ws')) : null), saveRow));
  queueMicrotask(check2);
}

// ------------------------------------------------------------------------------------------------ handles (MW.764)

/**
 * The page's side of dragging a script's handle (handles.js calls it). While the drag runs nothing is written: the script is previewed
 * with the dragged value (one run at a time, the newest value next), the arrow and the dialog's boxes follow. Letting go writes the
 * value as one undo step and the step is built in full.
 * ctx = { ST, preview(id, values), previewEnd(id, o), commit, built, status, sync, fmt }
 */
export function makeScriptHandleDrag(ctx) {
  const { ST } = ctx;
  const step = (id) => ST.part.features.find((x) => x.id === id) || null;
  let running = false;
  const show = (key, v) => {
    for (const n of document.querySelectorAll('[data-script-input="' + key + '"]')) n.value = String(v);
    for (const n of document.querySelectorAll('[data-script-slider="' + key + '"]')) n.value = String(v);
  };
  const pump = () => {
    const d = ST.scriptDrag;
    if (!d || running) return;
    const f = step(d.id), v = d.v;
    if (!f) return;
    running = true;
    const next = (r) => {
      running = false;
      if (ST.scriptDrag !== d) return;
      if (r && (r.skipped || r.error)) ctx.status(r.skipped ? t('scriptfeat.preview.skipped') : t('scriptfeat.preview.error', { reason: failWords({ code: r.error.code || 'error', line: r.error.line, message: r.error.message }) }), true);
      if (d.v !== v) pump();
    };
    ctx.preview(d.id, { ...f.inputs, [d.key]: v }).then(next, () => next(null));
  };
  return {
    start(h) { ST.scriptDrag = { id: h.id, key: h.key, v: h.value }; ctx.status(t('scriptfeat.handle.dragging', { name: h.key }), true); },
    move(h, v) {
      const d = ST.scriptDrag;
      if (!d) return;
      d.v = v; show(h.key, v); ctx.sync(); pump();
    },
    end(h, v, v0) {
      ST.scriptDrag = null;
      ctx.previewEnd(h.id, { again: v === v0 });
      const f = step(h.id);
      if (!f) return;
      if (v === v0) { show(h.key, v0); ctx.sync(); ctx.status(t('app.handle.cancelled', { v: ctx.fmt(v0) })); return; }
      ctx.commit(t('scriptfeat.handle.undo', { name: h.key }), () => { f.inputs = { ...f.inputs, [h.key]: v }; });
      ctx.sync();
      ctx.built().then(() => ctx.status(t('scriptfeat.handle.done', { name: h.key, v: ctx.fmt(v) })));
    },
    cancel(h, v0) {
      ST.scriptDrag = null;
      ctx.previewEnd(h.id, { again: true });
      show(h.key, v0); ctx.sync();
      ctx.status(t('app.handle.cancelled', { v: ctx.fmt(v0) }));
    },
  };
}

// ------------------------------------------------------------------------------------------------ saved features (0.15 MW.605)

/** Press a saved feature's button: a step with its script is added and its dialog is open (the new step is selected). */
export function addSavedStep(ctx, id) {
  const x = savedFeatures().get(id);
  if (!x) { ctx.status(savedWords('not_found'), true); return null; }
  return addScriptStep(ctx, { lang: x.lang, text: x.text, op: x.op, name: x.name });
}

/** The toolbar group: one button per saved feature (the page puts it after the Features group and shows it in the Design workspace). */
export function renderSavedButtons(group, ctx) {
  const items = savedFeatures().list();
  const row = group.querySelector('.pc-tool-row');
  row.replaceChildren(...items.map((x) => el('button', { type: 'button', className: 'pc-tool', title: t('scriptfeat.saved.press', { name: x.name }), 'aria-label': x.name, dataset: { scriptFeatureId: x.id, scriptFeatureLetters: x.letters },
    onclick: () => addSavedStep(ctx, x.id) }, el('b', { 'aria-hidden': 'true' }, x.letters), el('span', {}, x.name))));
  group.dataset.count = String(items.length);
  return items.length;
}

/** The list in the Parameters panel: rename, change (take the selected step's script), remove, export, import. */
export function savedFeaturesBlock(ctx) {
  const list = savedFeatures().list();
  const changed = () => { if (hooks.savedChanged) hooks.savedChanged(); };
  const msg = el('p', { className: 'pc-note', role: 'status', dataset: { scriptSavedMsg: '' } });
  const rows = list.map((x) => {
    const nm = el('input', { type: 'text', className: 'pc-input', maxLength: 60, value: x.name, 'aria-label': t('scriptfeat.saved.name') });
    const lt = el('input', { type: 'text', className: 'pc-input', maxLength: 2, value: x.letters, 'aria-label': t('scriptfeat.saved.letters'), style: 'width:4em' });
    const say = (r, ok) => { msg.textContent = r.ok ? ok : savedWords(r.error); msg.className = 'pc-note' + (r.ok ? '' : ' is-bad'); if (r.ok) changed(); };
    return el('div', { className: 'pc-actions', dataset: { scriptSaved: x.id } }, lt, nm,
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { scriptSavedRename: x.id }, onclick: () => say(savedFeatures().rename(x.id, nm.value, lt.value), t('scriptfeat.saved.renamed')) }, t('scriptfeat.saved.rename')),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', title: t('scriptfeat.saved.change.title'), dataset: { scriptSavedChange: x.id }, onclick: () => {
        const f = hooks.selectedStep ? hooks.selectedStep() : null;
        if (!f) { say({ ok: false, error: 'no_step' }); return; }
        say(savedFeatures().update(x.id, { lang: f.script.lang, text: f.script.text, op: f.script.op }), t('scriptfeat.saved.changed')); } }, t('scriptfeat.saved.change')),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { scriptSavedRemove: x.id }, onclick: () => say(savedFeatures().remove(x.id), t('scriptfeat.saved.removed')) }, t('scriptfeat.saved.remove')));
  });
  const imp = el('input', { type: 'file', className: 'visually-hidden', accept: '.json,application/json', tabIndex: -1, 'aria-hidden': 'true', dataset: { scriptSavedImportInput: '' } });
  imp.addEventListener('change', () => { const file = imp.files[0]; imp.value = ''; if (file) file.text().then((raw) => importSavedText(raw, msg, changed)); });
  return el('div', { className: 'pc-block', dataset: { scriptSavedBlock: '' } },
    el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('scriptfeat.saved.title')),
    el('p', { className: 'pc-muted' }, list.length ? t('scriptfeat.saved.note') : t('scriptfeat.saved.none')),
    ...rows,
    el('div', { className: 'pc-actions' },
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', disabled: !list.length, dataset: { scriptSavedExport: '' }, onclick: () => exportSaved(msg) }, t('scriptfeat.saved.export')),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { scriptSavedImport: '' }, onclick: () => imp.click() }, t('scriptfeat.saved.import'))),
    msg, imp);
}
export function exportSaved(msg) {
  const text = savedFeatures().exportText(), file = 'script-features.pcfeatures.json';   // i18n-ignore: a file name
  if (hooks.download) hooks.download(new TextEncoder().encode(text), file, 'application/json');
  if (msg) { msg.textContent = t('scriptfeat.file.saved', { file }); msg.className = 'pc-note'; }
  return text;
}
/** An imported file is data: read, checked entry by entry, nothing runs. */
export function importSavedText(raw, msg, changed) {
  const r = savedFeatures().importText(raw);
  if (msg) { msg.textContent = r.ok ? t('scriptfeat.saved.imported', { added: r.added, skipped: r.skipped }) : t('scriptfeat.file.bad', { reason: savedWords(r.error) }); msg.className = 'pc-note' + (r.ok ? '' : ' is-bad'); }
  if (r.ok && r.added && changed) changed();
  return r;
}
