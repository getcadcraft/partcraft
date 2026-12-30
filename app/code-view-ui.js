/* SPDX-License-Identifier: Apache-2.0 */
/**
 * code-view-ui.js — 0.16 MW.936: the Code view, a panel over the 3D view that shows the open part as its script and stays in
 * step both ways. A change made with the mouse rewrites the text (new lines marked, comments kept); a change typed in the text
 * rebuilds the part after a pause as one undo step; a mistake is underlined and nothing is applied. The step the caret is on is
 * selected, and the selected step is marked in the text. The pure half is code-view-text.js.
 *
 *   const cv = mountCodeView(ctx)   ctx = { ST, root, settings, persistSettings, status, commit, commitView, undoRedo, selectFeature }
 *   cv.toggle(open?) · cv.sync() (after anything that may have changed the part or the selection) · cv.open
 */
import { createEditor } from './cs-editor.js';
import { el } from './ui-util.js';
import { partToScript, scriptToPart, ScriptError, statementKinds } from './script.js';
import * as P from './part.js';
import { t } from './i18n.js';
import { compose, takeNotes, idHints, mergeText, modelOf, mapOffset, changedLines, statements, withLoops } from './code-view-text.js';
import { staleTexts, bakeStale, textStamp } from './script-text.js';   // 0.16 MW.1098
import * as TF from './text-font.js';

const DOCKS = ['bottom', 'right', 'left'];
const PAUSES = [300, 600, 1000, 2000, 0];   // ms; 0 = only when asked

export function mountCodeView(ctx) {
  const { ST, root, settings, persistSettings, status, commit, commitView, undoRedo, selectFeature } = ctx;
  const stage = root.querySelector('[data-stage]');
  const kinds = statementKinds();
  const GRAMMAR = { keywords: [...kinds.top, ...kinds.features], comment: { line: '#' }, string: ['"'], number: true };
  let panel = null, ed = null, open = false, queued = false;
  let shown = null;      // the composed text of the part as last seen
  let applied = '';      // the editor's text as last written or applied
  let timer = 0, stale = false, newLines = [], lastSel = null, note, pauseSel, dockSel, reloadBtn, applyBtn;

  const pause = () => (PAUSES.includes(settings.codePause) ? settings.codePause : 1000);
  const dirty = () => !!ed && ed.getText() !== applied;

  /** The part as generated text, and the files its import steps name. */
  function generate(p) {
    const s = partToScript(p, { comment: false });
    const files = new Map(s.files.map((f) => [f.name, f.text]));
    return { canon: s.text, readFile: (name) => { const x = files.get(name); if (x === undefined) throw new Error(t('xch.script.comp.needs_file', { file: name })); return x; } };
  }

  function say(text, bad = false) { note.textContent = text || ''; note.classList.toggle('is-bad', bad); }

  function build() {
    ed = createEditor({ el, label: t('codeview.label'), onChange: typed, onRun: () => apply(), onRunSelection: () => apply(), onFlush: () => flush() });
    ed.setGrammar(GRAMMAR, [], { lang: 'craft' });
    const btn = (label, title, fn, data) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title, onclick: fn, dataset: data }, label);
    dockSel = el('select', { className: 'pc-select pc-code-sel', 'aria-label': t('codeview.dock'), title: t('codeview.dock'), dataset: { codeDock: '' } }, DOCKS.map((d) => el('option', { value: d }, t('codeview.dock.' + d))));
    dockSel.value = DOCKS.includes(settings.codeDock) ? settings.codeDock : 'bottom';
    dockSel.addEventListener('change', () => { settings.codeDock = dockSel.value; persistSettings(); panel.dataset.dock = dockSel.value; ed.refresh(); });
    pauseSel = el('select', { className: 'pc-select pc-code-sel', dataset: { codePause: '' } }, PAUSES.map((ms) => el('option', { value: String(ms) }, ms ? t('codeview.pause.s', { s: ms / 1000 }) : t('codeview.pause.manual'))));
    pauseSel.value = String(pause());
    pauseSel.addEventListener('change', () => { settings.codePause = Number(pauseSel.value); persistSettings(); applyBtn.hidden = !!pause(); if (dirty() && pause()) schedule(); });
    applyBtn = btn(t('codeview.apply'), t('codeview.apply.title'), () => apply(), { codeApply: '' });
    applyBtn.hidden = !!pause();
    reloadBtn = btn(t('codeview.reload'), t('codeview.reload.title'), () => reload(), { codeReload: '' });
    reloadBtn.hidden = true;
    note = el('span', { className: 'pc-code-note', role: 'status', 'aria-live': 'polite', dataset: { codeNote: '' } });
    panel = el('section', { className: 'pc-code', 'aria-label': t('codeview.title'), dataset: { codePanel: '', dock: dockSel.value } },
      el('div', { className: 'pc-code-head' }, el('strong', {}, t('codeview.title')),
        el('label', { className: 'pc-code-lab' }, t('codeview.pause') + ' ', pauseSel), applyBtn, reloadBtn, dockSel,
        btn('×', t('codeview.close'), () => toggle(false), { codeClose: '' })),
      note, ed.root);
    // the stage's and the page's keys and drags never see what happens in the panel
    for (const type of ['keydown', 'keyup', 'keypress', 'pointerdown', 'pointerup', 'pointermove', 'wheel', 'dblclick', 'contextmenu', 'click', 'paste', 'copy', 'cut']) panel.addEventListener(type, (e) => e.stopPropagation());
    const ta = ed.textarea;
    ta.addEventListener('keydown', (e) => {
      const z = (e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z' || e.key === 'y');
      if (z && !dirty()) { e.preventDefault(); undoRedo(!(e.shiftKey || e.key === 'y')); }   // nothing typed and waiting: Undo is the model's
    });
    ta.addEventListener('keyup', caretMoved);
    ta.addEventListener('click', caretMoved);
    ta.addEventListener('blur', () => { if (pause()) flush(); if (!dirty()) sync(); });
    stage.append(panel);
  }

  function typed() {
    newLines = [];
    ed.setDiagnostics([]);
    ed.markLines(new Map());
    if (stale) return;
    say(dirty() ? (pause() ? '' : t('codeview.waiting')) : '');
    schedule();
  }
  function schedule() {
    clearTimeout(timer);
    if (pause()) timer = setTimeout(apply, pause());
  }
  function flush() { if (timer) apply(); }

  const bakedLoops = new Map();   // text stamp → outlines made for it (so the second pass of apply finds them)

  /** The text into the part: one undo step, or nothing when it cannot be read. */
  function apply() {
    clearTimeout(timer); timer = 0;
    if (!open || !dirty() || ed.textarea.readOnly || stale || ST.mode === 'assembly') return false;
    const text = ed.getText(), live = ST.part;
    let merged, problem = null, back = (n) => n, baking = null;
    try {
      const gen = generate(live);
      const before = scriptToPart(gen.canon, { readFile: gen.readFile }).part;
      const full = withLoops(text, gen.canon);   // the letters' outline data is not shown: put back what still fits
      back = full.back;
      const after = scriptToPart(full.text, { readFile: gen.readFile, ids: idHints(text, live, P.FEATURE_LABELS) }).part;
      for (const { rec } of staleTexts(after)) { const hit = bakedLoops.get(textStamp(rec)); if (hit) { rec.loops = hit.loops; if (hit.glyphs && rec.path) rec.glyphs = hit.glyphs; } }   // words or font changed: the letters are made again
      if (staleTexts(after).length) baking = after;
      merged = mergeText(live, before, after);
      takeNotes(text, partToScript(after, { comment: false }).text, merged);
      merged = P.readPart(JSON.parse(JSON.stringify(merged)));
    } catch (e) { problem = e; }
    if (!problem && baking) {   // the font may have to be fetched: make the letters, then apply again
      say(t('codeview.waiting'));
      bakeStale(baking, TF).then(() => { for (const f of baking.features) for (const r of f.sketch?.texts || []) if (r.loops?.length) bakedLoops.set(textStamp(r), { loops: r.loops, glyphs: r.glyphs }); if (open && dirty()) apply(); }, (e) => {
        ed.setDiagnostics([{ line: 1, col: 1, length: 1, message: e.message }]); say(e.message, true);
      });
      return false;
    }
    if (problem) {
      const lines = text.split('\n');
      const list = (problem instanceof ScriptError ? problem.errors : [{ message: problem.message }]).map((x) => ({ line: back(x.line || 1), col: 1, length: Math.max(1, (lines[back(x.line || 1) - 1] || "").length), message: x.message }));
      ed.setDiagnostics(list);
      say(t('codeview.errors'), true);
      return false;
    }
    ed.setDiagnostics([]);
    applied = text;
    const now = P.readPart(JSON.parse(JSON.stringify(live)));
    const modelChanged = modelOf(now) !== modelOf(merged);
    const notesChanged = textOf(now) !== textOf(merged);
    if (!modelChanged && !notesChanged) { say(''); return true; }
    const put = () => {   // the same object: everything that holds the part keeps holding it
      for (const k of Object.keys(live)) if (!(k in merged)) delete live[k];
      Object.assign(live, merged);
    };
    ownEdit = true;
    try {
      if (modelChanged) commit(t('codeview.undo'), put); else commitView(t('codeview.undo'), put);
    } finally { ownEdit = false; }
    shown = textOf(ST.part);
    say(t('codeview.applied'));
    markSelection(false);
    return true;
  }
  let ownEdit = false;

  const textOf = (p) => compose(generate(p).canon, p);

  function reload() {
    stale = false; reloadBtn.hidden = true;
    clearTimeout(timer); timer = 0;
    shown = null;
    refresh();
  }

  function refresh() {
    if (!open || ownEdit) return;
    if (ST.mode === 'assembly') { ed.setText(''); shown = null; applied = ''; say(t('codeview.no_assembly')); ed.textarea.readOnly = true; return; }
    const locked = ST.mode !== 'model' || ST.ws.id !== 'design';
    let next;
    try { next = textOf(ST.part); } catch (e) { say(e.message, true); return; }
    if (stale && ctx.newDocument()) { stale = false; reloadBtn.hidden = true; shown = null; }   // another part was opened: its own text
    const fresh = shown === null;   // Undo may hand back another object for the same part: the text is still edited in place
    if (!fresh && stale && next !== shown) return;
    const changed = fresh || next !== shown;
    if (changed && !fresh && dirty()) {   // typed text that could not be applied yet is never thrown away
      clearTimeout(timer); timer = 0;
      stale = true; reloadBtn.hidden = false;
      say(t('codeview.stale'), true);
      return;
    }
    if (fresh) { stale = false; reloadBtn.hidden = true; clearTimeout(timer); timer = 0; newLines = []; ed.setDiagnostics([]); ed.setText(next); }
    else if (changed || (!dirty() && ed.getText() !== next && ed.textarea.ownerDocument.activeElement !== ed.textarea)) {
      const was = ed.getText(), v = ed.view();
      ed.setDiagnostics([]);
      ed.replaceText(next, { start: mapOffset(was, next, v.start), end: mapOffset(was, next, v.end) });
      if (changed) newLines = changedLines(was, next);
      if (newLines.length > 12 && newLines.length > next.split('\n').length / 2) newLines = [];   // another part altogether: nothing to point out
      applied = ed.getText();
    }
    if (changed) { shown = next; applied = ed.getText(); }
    ed.textarea.readOnly = locked;
    if (locked) say(t('codeview.locked'));
    else if (changed) say(newLines.length && !fresh ? t('codeview.changed', { n: newLines.length }) : '');
    else if (note.textContent === t('codeview.locked')) say('');
    markSelection(changed || lastSel !== selId());
  }

  const selId = () => (ST.sel?.kind === 'feature' ? ST.sel.id : ST.mode === 'sketch' ? ST.editing : null);

  /** The step of each feature statement of the editor's text, in order. */
  function steps() {
    const left = new Map();
    for (const f of ST.part.features) { const k = f.type + '\n' + f.name; if (!left.has(k)) left.set(k, []); left.get(k).push(f); }
    return statements(ed.getText()).list.map((s) => ({ ...s, f: left.get(s.kw + '\n' + s.name)?.shift() || null }));
  }

  function markSelection(scroll) {
    const id = selId(), marks = new Map(newLines.map((n) => [n, 'is-new']));
    const st = id ? steps().find((s) => s.f?.id === id) : null;
    if (st) for (let n = st.line; n <= st.end; n++) marks.set(n, marks.has(n) ? 'is-new is-sel' : 'is-sel');
    ed.markLines(marks);
    lastSel = id;
    const ta = ed.textarea;
    const target = st ? st.line : newLines[0];
    if (scroll && target && ta.ownerDocument.activeElement !== ta) {
      const lh = parseFloat(ta.ownerDocument.defaultView.getComputedStyle(ta).lineHeight) || 18;
      const y = (target - 1) * lh;
      if (y < ta.scrollTop || y > ta.scrollTop + ta.clientHeight - 2 * lh) ta.scrollTop = Math.max(0, y - lh);
      ed.refresh();
    }
  }

  function caretMoved() {
    if (!open || dirty() || stale || ST.mode !== 'model' || ST.ws.id !== 'design') return;
    const line = ed.textarea.value.slice(0, ed.textarea.selectionStart).split('\n').length;
    const st = steps().find((s) => line >= s.line && line <= s.end);
    if (!st?.f || st.f.id === selId()) return;
    const ta = ed.textarea, view = ed.view();
    selectFeature(st.f.id);
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(view.start, view.end);
    markSelection(false);
  }

  function sync() {
    if (!open || queued) return;
    queued = true;
    setTimeout(() => { queued = false; refresh(); }, 0);
  }

  function toggle(on = !open) {
    if (on === open) return;
    if (!on) { flush(); open = false; panel.hidden = true; return; }
    if (!panel) build();
    open = true; panel.hidden = false; shown = null; stale = false; reloadBtn.hidden = true;
    refresh();
    ed.refresh();
  }

  return { toggle, sync, apply, get open() { return open; }, get editor() { return ed; } };
}
