/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-code-view-ui.js — 0.16 MW.1425: the Code view of an assembly: its placed parts and joints (0.16 MW.1505: also its
 * patterns, mirrored copies, hole sets and sub-assemblies) as lines (asm-text.js), in step both ways. A change made with the mouse rewrites the text (changed lines marked, comments kept); a change typed in the
 * text is applied after a pause as one undo step of the assembly; a mistake is underlined and nothing is applied. The line the
 * caret is on selects the part or joint, and the selected one is marked. The panel looks and behaves as the part's own
 * (code-view-ui.js) and shares its dock and pause settings.
 *
 *   mountCodeViews(ST, partView, asmView) → one { toggle, sync, apply, open, editor } that shows the right one for what is open
 *   mountAsmCodeView({ ST, root, settings, persistSettings, commitAsm, undoRedo, renderAll, highlightAsm, history })
 */
import { gw } from './asm-gen-words.js';   // 0.16 MW.1669
import { createEditor } from './cs-editor.js';
import { el } from './ui-util.js';
import { asmCompose, textToAsm, writtenParts } from './asm-text.js';
import { mapOffset, changedLines } from './code-view-text.js';
import { t } from './i18n.js';

const DOCKS = ['bottom', 'right', 'left'];
const PAUSES = [300, 600, 1000, 2000, 0];
const GRAMMAR = { keywords: ['part', 'joint', 'of', 'at', 'turn', 'matrix', 'joined', 'fixed', 'hidden', 'from', 'on', 'to', 'limit', 'pattern', 'mirror', 'holes', 'sub', 'end', 'linear', 'circular', 'path', 'count', 'step', 'along', 'about', 'through', 'angle', 'across', 'offset', 'mode', 'repeat', 'head', 'with', 'skip'], comment: { line: '#' }, string: ['"'], number: true };

/** One Code button: the part's view or the assembly's, following what is open. */
export function mountCodeViews(ST, partView, asmView) {
  const isAsm = () => !!ST.asm && (ST.mode === 'assembly' || ST.mode === 'drawing');
  const current = () => (asmView.open ? asmView : partView);
  function show() {
    const want = isAsm() ? asmView : partView, other = want === asmView ? partView : asmView;
    if (other.open) other.toggle(false);
    if (!want.open) want.toggle(true); else want.sync();
  }
  return {
    toggle(on = !current().open) { if (on) show(); else { partView.toggle(false); asmView.toggle(false); } },
    sync() { if (current().open) show(); },
    apply: () => current().apply(),
    get open() { return current().open; },
    get editor() { return current().editor; },
  };
}

export function mountAsmCodeView(ctx) {
  const { ST, root, settings, persistSettings, commitAsm, undoRedo, renderAll, highlightAsm, history } = ctx;
  const stage = root.querySelector('[data-stage]');
  let panel = null, ed = null, open = false, queued = false;
  let shown = null;      // the composed text of the assembly as last seen
  let applied = '';      // the editor's text as last written or applied
  let lines = new Map(); // line → { kind, id } of the editor's text
  let timer = 0, stale = false, newLines = [], lastSel = null, note, pauseSel, dockSel, reloadBtn, applyBtn;
  let markTop, markBase = '', ownTop = null;

  const pause = () => (PAUSES.includes(settings.codePause) ? settings.codePause : 1000);
  const dirty = () => !!ed && ed.getText() !== applied;
  const world = () => ST.asmPlace?.world || null;
  const top = () => history.undoStack.at(-1) || null;
  const locked = () => ST.mode !== 'assembly' || ST.ws.id !== 'design' || !!ST.jointPick;
  const words = (x) => x.message || t(x.key, x.params);
  const builds = () => ST.asmBuilds;
  const compose = (w) => asmCompose(ST.asm, { world: w, builds: builds(), warn: (set) => t('asmtext.warn.hole_gone', { name: set.name }) });
  let waits = 0;       // how often the text has waited for parts still being built
  let problem = '';    // a note PartCraft wrote in the text (a hole set whose hole is gone)

  const genNote = () => (ST.asm?.subs?.some((g) => g.gen) ? gw('mw1669.code_note') : '');   // MW.1669
  function say(text, bad = false) { note.textContent = text || ''; note.classList.toggle('is-bad', bad); }

  function build() {
    ed = createEditor({ el, label: t('asmtext.label'), onChange: typed, onRun: () => apply(), onRunSelection: () => apply(), onFlush: () => flush() });
    ed.setGrammar(GRAMMAR, [], { lang: 'craft' });
    const btn = (label, title, fn, data) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title, onclick: fn, dataset: data }, label);
    dockSel = el('select', { className: 'pc-select pc-code-sel', 'aria-label': t('codeview.dock'), title: t('codeview.dock'), dataset: { codeDock: '' } }, DOCKS.map((d) => el('option', { value: d }, t('codeview.dock.' + d))));
    dockSel.addEventListener('change', () => { settings.codeDock = dockSel.value; persistSettings(); panel.dataset.dock = dockSel.value; ed.refresh(); });
    pauseSel = el('select', { className: 'pc-select pc-code-sel', dataset: { codePause: '' } }, PAUSES.map((ms) => el('option', { value: String(ms) }, ms ? t('codeview.pause.s', { s: ms / 1000 }) : t('codeview.pause.manual'))));
    pauseSel.addEventListener('change', () => { settings.codePause = Number(pauseSel.value); persistSettings(); applyBtn.hidden = !!pause(); if (dirty() && pause()) schedule(); });
    applyBtn = btn(t('codeview.apply'), t('asmtext.apply.title'), () => apply(), { codeApply: '' });
    reloadBtn = btn(t('codeview.reload'), t('asmtext.reload.title'), () => reload(), { codeReload: '' });
    reloadBtn.hidden = true;
    note = el('span', { className: 'pc-code-note', role: 'status', 'aria-live': 'polite', dataset: { codeNote: '' } });
    panel = el('section', { className: 'pc-code', 'aria-label': t('codeview.title'), dataset: { asmCodePanel: '', dock: 'bottom' } },
      el('div', { className: 'pc-code-head' }, el('strong', {}, t('codeview.title')),
        el('label', { className: 'pc-code-lab' }, t('codeview.pause') + ' ', pauseSel), applyBtn, reloadBtn, dockSel,
        btn('×', t('codeview.close'), () => toggle(false), { codeClose: '' })),
      note, ed.root);
    for (const type of ['keydown', 'keyup', 'keypress', 'pointerdown', 'pointerup', 'pointermove', 'wheel', 'dblclick', 'contextmenu', 'click', 'paste', 'copy', 'cut']) panel.addEventListener(type, (e) => e.stopPropagation());
    const ta = ed.textarea;
    ta.addEventListener('keydown', (e) => {
      const z = (e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z' || e.key === 'y');
      if (z && !dirty()) { e.preventDefault(); undoRedo(!(e.shiftKey || e.key === 'y')); }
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
    say(dirty() && !pause() ? t('codeview.waiting') : '');
    schedule();
  }
  function schedule() {
    clearTimeout(timer);
    if (pause()) timer = setTimeout(apply, pause());
  }
  function flush() { if (timer) apply(); }

  /** The text into the assembly: one undo step, or nothing when it cannot be read. */
  function apply() {
    clearTimeout(timer); timer = 0;
    if (!open || !dirty() || stale || locked() || !ST.asm) return false;
    const text = ed.getText(), live = ST.asm;
    let r;
    try { r = textToAsm(text, live, { world: world(), builds: builds() }); } catch (e) { r = { errors: [{ line: 1, message: e.message }] }; }
    if (r.errors.some((x) => x.key === 'asmtext.err.building') && waits < 60) {   // parts are still being built: wait, then apply
      waits++;
      say(t('asmtext.waiting_build'));
      timer = setTimeout(apply, 500);
      return false;
    }
    waits = 0;
    if (r.errors.length) {
      const all = text.split('\n');
      ed.setDiagnostics(r.errors.map((x) => ({ line: x.line, col: 1, length: Math.max(1, (all[x.line - 1] || '').length), message: words(x) })));
      say(t('codeview.errors') + ' ' + words(r.errors[0]), true);
      return false;
    }
    ed.setDiagnostics([]);
    applied = text;
    lines = r.lines;
    if (!r.changed && !r.notesChanged) { say(''); return true; }
    const merged = r.asm;
    commitAsm(t('codeview.undo'), () => {   // the same object: everything that holds the assembly keeps holding it
      for (const k of Object.keys(live)) if (!(k in merged)) delete live[k];
      Object.assign(live, merged);
      const sel = ST.asmSel;
      if ((sel?.kind === 'inst' && !live.instances.some((i) => i.id === sel.id)) || (sel?.kind === 'joint' && !live.joints.some((j) => j.id === sel.id))) ST.asmSel = null;
      ownTop = top();
    });
    shown = text;
    say(t('asmtext.applied'));
    return true;
  }

  function reload() {
    stale = false; reloadBtn.hidden = true;
    clearTimeout(timer); timer = 0;
    shown = null;
    refresh();
  }

  function refresh() {
    if (!open || !ST.asm) return;
    const w = world();
    if (!writtenParts(ST.asm).every((i) => w?.has(i.id))) return;   // still being placed: the rebuild calls again
    let made;
    try { made = compose(w); } catch (e) { say(e.message, true); return; }
    const next = made.text;
    if (stale && ctx.newDocument()) { stale = false; reloadBtn.hidden = true; shown = null; }
    const fresh = shown === null;
    if (!fresh && stale && next !== shown) return;
    const changed = fresh || next !== shown;
    if (changed && !fresh && dirty()) {   // typed text that is not applied yet is never thrown away
      if (top() === ownTop) return;       // …and the parts moving after our own change is no conflict
      clearTimeout(timer); timer = 0;
      stale = true; reloadBtn.hidden = false;
      say(t('codeview.stale'), true);
      return;
    }
    const ta = ed.textarea;
    if (fresh) {
      stale = false; reloadBtn.hidden = true; clearTimeout(timer); timer = 0; newLines = []; markTop = top(); markBase = next;
      ed.setDiagnostics([]); ed.setText(next); applied = ed.getText(); lines = made.lines;
    } else if (changed || (!dirty() && ed.getText() !== next && ta.ownerDocument.activeElement !== ta)) {
      const was = ed.getText(), v = ed.view();
      ed.setDiagnostics([]);
      ed.replaceText(next, { start: mapOffset(was, next, v.start), end: mapOffset(was, next, v.end) });
      // the lines one history step changed stay marked while its parts are placed
      if (top() !== markTop) { markTop = top(); markBase = was; }
      if (changed) newLines = changedLines(markBase, next);
      applied = ed.getText(); lines = made.lines;
    }
    if (changed) shown = next;
    problem = /^#! (.*)$/m.exec(next)?.[1] || '';
    ta.readOnly = locked();
    if (ta.readOnly) say(t('codeview.locked'));
    else if (problem) say(problem, true);
    else if (changed) say(newLines.length && !fresh ? t('codeview.changed', { n: newLines.length }) : genNote());
    else if (note.textContent === t('codeview.locked') || !note.textContent) say(genNote());
    markSelection(changed || lastSel !== selId());
  }

  const selId = () => (ST.asmSel?.kind === 'inst' || ST.asmSel?.kind === 'joint' ? ST.asmSel.id : null);

  function markSelection(scroll) {
    const id = selId(), marks = new Map(newLines.map((n) => [n, 'is-new']));
    const hit = id ? [...lines].find(([, v]) => v.id === id)?.[0] : null;
    if (hit) marks.set(hit, marks.has(hit) ? 'is-new is-sel' : 'is-sel');
    ed.markLines(marks);
    lastSel = id;
    const ta = ed.textarea, target = hit || newLines[0];
    if (scroll && target && ta.ownerDocument.activeElement !== ta) {
      const lh = parseFloat(ta.ownerDocument.defaultView.getComputedStyle(ta).lineHeight) || 18;
      const y = (target - 1) * lh;
      if (y < ta.scrollTop || y > ta.scrollTop + ta.clientHeight - 2 * lh) ta.scrollTop = Math.max(0, y - lh);
      ed.refresh();
    }
  }

  function caretMoved() {
    if (!open || dirty() || stale || locked()) return;
    const line = ed.textarea.value.slice(0, ed.textarea.selectionStart).split('\n').length;
    const hit = lines.get(line);
    const id = hit && (hit.sel || hit.id);
    if (!hit || hit.kind === 'sub' || hit.kind === 'sub-end' || id === selId()) return;
    const ta = ed.textarea, view = ed.view();
    ST.asmSel = { kind: hit.sel ? 'inst' : hit.kind, id };
    renderAll(); highlightAsm();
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
    open = true; panel.hidden = false; shown = null; stale = false; reloadBtn.hidden = true; say('');
    dockSel.value = DOCKS.includes(settings.codeDock) ? settings.codeDock : 'bottom';
    panel.dataset.dock = dockSel.value;
    pauseSel.value = String(pause()); applyBtn.hidden = !!pause();
    refresh();
    ed.refresh();
  }

  return { toggle, sync, apply, get open() { return open; }, get editor() { return ed; } };
}
