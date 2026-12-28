/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-steps-ui.js — 0.16 MW.1449: the steps made in the open sketch, as a strip above the history. A click goes back or forward
 * to a step (the app's own Undo / Redo, that many times); pointing at a step lights what it added or changed in the sketch.
 * Shown only while a sketch is edited and View › Sketch steps is ticked. The rules are sketch-steps.js.
 *
 *   mountSketchSteps({ ST, hist, editor, tree, settings, t, undo, redo }) → { sync() }
 *
 * sync() is called with the toolbar's refresh; pushes, undos and redos are heard from the undo hook's 'cc-undo-report' event.
 */
import { createSteps, touchedIds } from './sketch-steps.js';
import { el } from './ui-util.js';

export function mountSketchSteps({ ST, hist, editor, tree, settings, t, undo, redo }) {
  const steps = createSteps();
  let sketch = null, part = null, drawn = '', tab = 0;
  const bar = el('div', { className: 'pc-sksteps', hidden: true, role: 'toolbar' });
  tree.before(bar);

  const alive = (e) => hist.undoStack.includes(e) || hist.redoStack.includes(e);

  function sync() {
    const id = ST.mode === 'sketch' && ST.editing ? ST.editing : null;
    if (id === null) { if (sketch !== null) { sketch = part = null; steps.close(); light(null); } }
    else if (id !== sketch || ST.part !== part) { sketch = id; part = ST.part; steps.open(hist.undoStack.length); tab = 0; }
    else steps.prune(alive);
    draw();
  }

  window.addEventListener('cc-undo-report', (ev) => {
    if (sketch === null) return;
    const d = ev.detail?.data, depth = hist.undoStack.length;
    if (!d) return;
    if (d.kind === 'do') {
      steps.prune(alive);   // a failed edit before this one, or the oldest steps past the limit
      const top = hist.undoStack[depth - 1] ?? null;
      steps.pushed(top?.label ?? d.label, depth, top);
    } else if (d.kind === 'undo') steps.undone(depth);
    else if (d.kind === 'redo') steps.redone(depth);
    if (d.kind === 'do') tab = steps.here - 1;
    queueMicrotask(draw);   // the edit itself comes after the push
  });

  // what the step changed: read from the undo entry's own before / after text of the sketch feature
  function light(step) {
    let ids = null;
    if (step?.key && sketch !== null) {
      if (step.key.open) hist.settle(ST.part);   // the newest step is filled in when the history next looks
      const k = 'e:features:' + sketch, a = step.key.redo.get(k), b = step.key.undo.get(k);
      if (a) { try { ids = touchedIds(b ? JSON.parse(b).sketch : null, JSON.parse(a).sketch); } catch { ids = null; } }
    }
    if (!ids && !editor.lit) return;
    editor.lit = ids;
    if (editor.active) editor.draw();
  }

  function go(i) {
    const move = steps.jump(i);
    tab = i;
    if (!move) return;
    light(null);
    const n = move.undo ?? move.redo, one = move.undo ? undo : redo;
    for (let k = 0; k < n && sketch !== null; k++) one();
  }

  function draw() {
    const show = sketch !== null && !!settings.sketchSteps && !ST.blockEdit;
    if (!show) { if (!bar.hidden) { bar.hidden = true; drawn = ''; light(null); bar.replaceChildren(); } return; }
    const list = steps.list();
    const sig = steps.here + '|' + list.map((s) => s.label).join('\u0001') + '|' + t('sksteps.aria');
    if (!bar.hidden && sig === drawn) return;
    drawn = sig;
    const had = bar.contains(document.activeElement);
    const stop = Math.max(0, Math.min(had ? tab : steps.here - 1, list.length - 1));
    tab = stop;
    bar.setAttribute('aria-label', t('sksteps.aria'));
    bar.replaceChildren(...(list.length ? list.map((s, i) => {
      const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-sksteps-step' + (s.at === 'ahead' ? ' is-ahead' : ''), tabIndex: i === stop ? 0 : -1,
        title: t(s.at === 'ahead' ? 'sksteps.title_ahead' : 'sksteps.title', { n: s.n, step: s.label }) }, s.label);
      b.dataset.sketchStep = String(i);
      if (i === steps.here - 1) b.setAttribute('aria-current', 'step');
      b.addEventListener('click', () => go(i));
      b.addEventListener('pointerenter', () => light(s));
      b.addEventListener('pointerleave', () => light(null));
      b.addEventListener('focus', () => { tab = i; light(s); });
      b.addEventListener('blur', () => light(null));
      return b;
    }) : [el('span', { className: 'pc-sksteps-none' }, t('sksteps.none'))]));
    bar.hidden = false;
    const at = bar.children[stop];
    if (had && at?.focus) at.focus({ preventScroll: true });
    const cur = bar.querySelector('[aria-current]');
    const want = had ? at : cur || bar.lastElementChild;   // the newest is at the right
    if (want) bar.scrollLeft = Math.max(0, want.offsetLeft - bar.offsetLeft + want.offsetWidth - bar.clientWidth + 8);
  }

  // one tab stop: the arrows move along the strip, Enter or Space jumps (the button's own click)
  bar.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const all = [...bar.querySelectorAll('button')], at = all.indexOf(e.target);
    if (at < 0) return;
    if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); return; }
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); e.stopPropagation();
    const b = all[Math.max(0, Math.min(all.length - 1, to))];
    for (const x of all) x.tabIndex = x === b ? 0 : -1;
    b.focus();
  });

  return { sync };
}
