/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-tabs-ctl.js: several parts and assemblies open in one window (the glue; the list is part-tabs.js, the strip part-tabs-ui.js).
 *
 * The file in front lives in `ST` as it always did. When another file comes to the front, the one in front is parked: its part (or
 * assembly) object with its feature ids, its history (undo and redo), the camera, the unsaved mark and the file it is saved to are
 * kept in the tab. Bringing a tab back goes through the same door Open uses (openText / openAssemblyText, given the parked record),
 * which rebuilds the file; the camera, the mark and the file are then put back.
 *
 * What is not in the file and is not kept per tab: a study's results, a toolpath, a measurement, the restore point baseline of
 * Revert; the help (several-files-open) says so.
 */
import { TabList, park, pristine, MAX_TABS } from './part-tabs.js';
import { mountPartTabs } from './part-tabs-ui.js';
import { camFrame } from './named-views.js';
import * as P from './part.js';
import * as A from './assembly.js';

export function mountPartTabsCtl(mc) {
  const { ST, ui, root, hist, asmHist, t, status, ask, closeAssembly, backToAssembly, exitSketch, endPick, leaveDrawing, openText, newPart, fileBase, renderAll, noteChange } = mc;
  const autosave = ST.autosave;
  const tabs = new TabList(MAX_TABS);
  // inside another program's page (SuperCad, a part from a building or a board) one file is handed over: no strip, no second tab
  const embedded = (() => { try { return window.self !== window.top; } catch { return true; } })() || /[?&]embed\b/.test(location.search);
  const ctl = { tabs, closing: false, working: false, embedded };
  const stage = ui.gl.parentElement;

  const frontKind = () => (ST.mode === 'assembly' && ST.asm ? 'assembly' : 'part');
  const frontName = () => (frontKind() === 'assembly' ? ST.asm.name || t('ptabs.assembly') : ST.part.name || fileBase());
  const frontFile = () => (frontKind() === 'assembly' ? ST.asmFile : ST.docFile) || ST.saveTarget;
  const info = (e) => {
    const front = e.id === tabs.active, p = e.parked;
    const name = front ? frontName() : (p?.name || e.name || '');
    const file = front ? frontFile() : (p?.kind === 'assembly' ? p.asmFile : p?.docFile) || p?.saveTarget;
    return { name, dirty: front ? !!(ST.dirty || ST.asmDirty) : !!p?.dirty, title: file?.name ? `${name} (${file.name})` : `${name} (${t('ptabs.nofile')})` };
  };
  const strip = mountPartTabs({ nav: root.querySelector('[data-ptabs]'), stage, tabs, t, info, switchTo: (id) => ctl.switchTo(id), close: (id) => ctl.close(id) });
  let sig = '';
  const refresh = () => { sig = ''; strip.render(); };
  setInterval(() => {   // the name and the unsaved mark change all the time; the strip follows
    if (!tabs.shown) { if (sig) refresh(); return; }
    const s = tabs.list.map((e) => { const f = info(e); return e.id + (e.id === tabs.active ? '*' : '') + f.name + (f.dirty ? '!' : '') + f.title; }).join('|');
    if (s !== sig) { sig = s; strip.render(); }
  }, 300);

  ctl.on = () => !embedded;
  ctl.anyParkedDirty = () => tabs.anyParkedDirty();
  ctl.count = () => tabs.count;

  /** A rebuild or a write in flight: never park a half-built part. Returns the words, or ''. */
  const busyWhy = () => (ST.inflight || ST.again ? t('ptabs.busy') : ST.tabBusy ? t('ptabs.busy') : '');

  const live = () => {
    const asm = frontKind() === 'assembly';
    return { kind: asm ? 'assembly' : 'part', obj: asm ? ST.asm : ST.part, history: asm ? asmHist.h : hist.h, cam: ST.view.camState(), dirty: asm ? ST.asmDirty : ST.dirty,
      saveTarget: ST.saveTarget, docFile: ST.docFile, asmFile: ST.asmFile, vaultRef: ST.vaultRef, name: frontName() };
  };
  let freshName = null;   // the name of a part File > New just made: the shell marks it changed (it starts the part's details), which is not work of the person's
  ctl.markFresh = () => { freshName = ST.part?.name || null; };
  const state = () => ({ kind: frontKind(), fresh: freshName !== null && ST.mode !== 'assembly' && ST.part?.name === freshName, dirty: ST.dirty || ST.asmDirty, saveTarget: ST.saveTarget, docFile: ST.docFile, vaultRef: ST.vaultRef, features: ST.part?.features?.length || 0, undoSteps: hist.undoStack.length });
  const isPristine = () => pristine(state());

  /** Leave sketch, picking, a drawing sheet and a part opened inside an assembly the way opening a file does. */
  function leaveModes() {
    if (ST.mode === 'pick') endPick();
    if (ST.mode === 'drawing') leaveDrawing();
    if (ST.mode === 'sketch') exitSketch();
    if (ST.editPartOf) backToAssembly();
  }

  function snapshotDoc(e) {
    if (!autosave || e.rec) return;
    e.rec = autosave.doc({ id: 'tab-' + e.id, name: e.parked.name, snapshot: async () => {
      const p = e.parked;
      if (!p) return null;
      return { data: { kind: p.kind, text: p.kind === 'assembly' ? A.toJSON(p.obj) : P.toJSON(p.obj) }, meta: { docKind: p.kind, name: p.name + (p.kind === 'assembly' ? '.partcraft-asm.json' : '.partcraft.json') } };
    } });
  }
  function parkFront() {
    let e = tabs.front();
    if (!e) { e = tabs.add(frontKind(), frontName()); }
    e.kind = frontKind();
    e.parked = park(live());
    e.name = e.parked.name;
    if (e.parked.dirty) { snapshotDoc(e); e.rec.rename(e.parked.name); e.rec.changed(); autosave?.flush().catch(() => {}); }
    ST.dirty = false; ST.asmDirty = false;   // what the next file shows is its own; the old one's mark is in its tab
    ST.saveTarget = null; ST.docFile = null; ST.asmFile = null;
    return e;
  }

  /** Called by openText / openAssemblyText / newPart once the new file is known good, before the old one is taken off the screen.
   *  true = go on; false = refused (the words are in the status line). */
  ctl.parkForOpen = async () => {
    if (!ctl.on()) return true;
    if (ctl.working) { status(t('ptabs.busy'), true); return false; }
    const why = busyWhy();
    if (why) { status(why, true); return false; }
    leaveModes();
    if (isPristine()) { freshName = null; const f = tabs.front(); if (f) tabs.remove(f.id); refresh(); return true; }   // an untouched new part is reused, not given a neighbor
    if (tabs.full && !tabs.front()) { status(t('ptabs.full', { n: MAX_TABS }), true); return false; }
    if (tabs.count >= MAX_TABS) { status(t('ptabs.full', { n: MAX_TABS }), true); return false; }
    freshName = null;
    parkFront();
    refresh();
    return true;
  };
  /** The new file is on screen: it gets its tab (in front). */
  ctl.enter = (kind, name) => {
    if (!ctl.on() || ctl.working) return;
    const e = tabs.add(kind, name || '');
    if (!e) return;
    refresh();
  };
  /** A parked file is back on screen: its camera, unsaved mark and file are put back (called by openText / openAssemblyText). */
  ctl.back = (p) => {
    if (p.kind === 'assembly') ST.asmDirty = p.dirty; else ST.dirty = p.dirty;
    ST.saveTarget = p.saveTarget; ST.docFile = p.docFile; ST.asmFile = p.asmFile; ST.vaultRef = p.vaultRef;
    if (p.dirty) noteChange?.();
    renderAll();
  };

  /** Bring a tab to the front. `parkOld`: false when the file in front has gone (its tab was closed). */
  async function bring(e, parkOld) {
    ctl.working = true;
    try {
      if (parkOld) { leaveModes(); parkFront(); }
      const p = e.parked;
      tabs.active = e.id;
      e.parked = null;
      if (e.rec) { e.rec.close(); e.rec = null; }
      // the front file's own mark is cleared in parkFront, so opening a part over an assembly does not ask
      await openText('', p.name, p);
      if (p.kind === 'assembly') await mc.asmBuilt();   // its parts are placed and the view fitted; then the view it had comes back
      if (p.cam) { try { ST.view.putFrame(camFrame(p.cam), true); } catch { /* an old camera that no longer fits: the view stays as the open left it */ } }
      status(t('ptabs.showing', { name: p.name }));
    } finally { ctl.working = false; refresh(); }
  }
  let chain = Promise.resolve();
  const serial = (fn) => { const run = chain.then(fn, fn); chain = run.catch(() => {}); return run; };

  ctl.switchTo = (id) => serial(async () => {
    if (!ctl.on() || id === tabs.active) return true;
    const e = tabs.get(id);
    if (!e || !e.parked) return false;
    const why = busyWhy();
    if (why) { status(why, true); return false; }
    await bring(e, true);
    return true;
  });
  ctl.step = (by) => { const id = tabs.step(by); return id ? ctl.switchTo(id) : false; };

  /** Close a tab (the one in front when no id): asks about unsaved changes with the words Close uses. */
  ctl.close = (id) => serial(async () => {
    const e = tabs.get(id || tabs.active);
    if (!e) {   // one file only, no strip: File > Close as it always was
      if (tabs.count) return false;
      ctl.closing = true;
      try { return (await newPart(true)) !== false; } finally { ctl.closing = false; }
    }
    if (e.id !== tabs.active) {   // a parked tab is brought to the front first: its question and its Save are the ones of the file in front
      const why = busyWhy();
      if (why) { status(why, true); return false; }
      await bring(e, true);
    }
    ctl.closing = true;
    try {
      if (tabs.count <= 1) { const r = await newPart(true); if (r !== false) { const f = tabs.front(); if (f) { f.kind = 'part'; f.parked = null; } refresh(); } return r !== false; }
      if (frontKind() === 'assembly') { if (!(await closeAssembly())) return false; }
      else if (!(await mc.confirmDiscard())) return false;
    } finally { ctl.closing = false; }
    const next = tabs.remove(e.id);
    ST.dirty = false; ST.asmDirty = false;
    if (next) await bring(next, false);
    refresh();
    return true;
  });
  ctl.move = (id, to) => { if (tabs.move(id, to)) refresh(); };

  /** Leaving the page or the app: a question when any tab but the one in front holds changes (the one in front asks the way it did). */
  ctl.confirmLeave = async () => {
    if (!ctl.anyParkedDirty()) return true;
    const n = tabs.list.filter((e) => e.id !== tabs.active && e.parked?.dirty).length;
    const ch = await ask({ title: t('ptabs.leave_title'), text: t('ptabs.leave_text', { n }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['leave', t('ptabs.leave'), 'pc-btn btn-line btn-danger btn-xs-cc']] });
    return ch === 'leave';
  };
  ctl.render = refresh;
  ctl.list = () => tabs.list.map((e) => ({ id: e.id, active: e.id === tabs.active, ...info(e) }));

  // Ctrl+Tab and Ctrl+Shift+Tab are commands of the input system (input-partcraft.js: file.next-tab, file.prev-tab), so they can be rebound
  root.querySelector('[data-ptab-cmd="next"]')?.addEventListener('click', () => { ctl.step(1); });
  root.querySelector('[data-ptab-cmd="prev"]')?.addEventListener('click', () => { ctl.step(-1); });
  // The shell's key system does nothing in the app's own key style, so Ctrl+Tab is also read here (when no style took it: defaultPrevented)
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing || e.key !== 'Tab' || !(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (!ctl.on() || !tabs.shown || document.querySelector('dialog[open]')) return;
    e.preventDefault(); ctl.step(e.shiftKey ? -1 : 1);
  });
  ST.tabs = ctl;
  return ctl;
}
