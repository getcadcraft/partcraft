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
import * as PU from './part-units.js';
import { bornNow } from './file-info.js';
import { partChanged as surfacesChanged } from './surfaces-pc.js';
import { partChanged as nodesChanged } from './nodes-pc.js';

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

  // MW.1406: an Ask question the engine is working on keeps its part in front. Read from the box itself, so an answer, a failure, Stop or
  // a new box can never leave a stale mark behind. A question that waits for a connected assistant does not count: its calls use expect_part.
  const asking = () => !!window.ccAsk?.box?.questions().some((q) => q.route === 'engine' && q.state === 'working');
  let toolsRunning = 0;   // change tools an assistant has in flight (also the one still running just after Stop)
  const assistantWhy = () => (asking() || toolsRunning || ST.tabBusy ? t('ptabs.assistant') : '');
  /** A rebuild or a write in flight: never park a half-built part. Returns the words, or ''. */
  const busyWhy = () => assistantWhy() || (ST.inflight || ST.again ? t('ptabs.busy') : '');
  /** Says why and returns true when the assistant holds the front part (Open checks this before it leaves any mode). */
  ctl.refuse = () => { const why = embedded ? '' : assistantWhy(); if (why) status(why, true); return !!why; };
  /** A change tool starts; returns what to call when it has ended. */
  ctl.toolStart = () => { toolsRunning++; let done = false; return () => { if (!done) { done = true; toolsRunning--; } }; };
  /** The id of the file in front; with no tab yet, the id its tab will get. */
  ctl.frontId = () => tabs.active || 't' + (tabs.seq + 1);
  /** The open files, for the assistants' parts_open: the one file when no second one is open. */
  ctl.parts = () => {
    const row = (id, name, front, unsaved, kind) => ({ id, name, front, unsaved, kind });
    const frontRow = () => row(ctl.frontId(), ST.dfile ? ST.dfile.doc.name : frontName(), true, !!(ST.dirty || ST.asmDirty), ST.dfile ? 'drawing' : frontKind());
    if (!tabs.count) return [frontRow()];
    return tabs.list.map((e) => (e.id === tabs.active ? frontRow() : row(e.id, info(e).name, false, info(e).dirty, e.parked?.dfile ? 'drawing' : e.kind)));
  };

  const live = () => {
    const asm = frontKind() === 'assembly';
    return { kind: asm ? 'assembly' : 'part', obj: asm ? ST.asm : ST.part, history: asm ? asmHist.h : hist.h, cam: ST.view.camState(), dirty: asm ? ST.asmDirty : ST.dirty,
      saveTarget: ST.saveTarget, docFile: ST.docFile, asmFile: ST.asmFile, vaultRef: ST.vaultRef, name: frontName(), ...(ST.dfile ? { dfile: ST.dfile, name: ST.dfile.doc.name } : {}) };   // MW.1433
  };
  let freshName = null;   // the name of a part File > New just made: the shell marks it changed (it starts the part's details), which is not work of the person's
  ctl.markFresh = () => { freshName = ST.part?.name || null; };
  const state = () => ({ kind: frontKind(), fresh: freshName !== null && ST.mode !== 'assembly' && ST.part?.name === freshName, dirty: ST.dirty || ST.asmDirty, saveTarget: ST.saveTarget, docFile: ST.docFile, vaultRef: ST.vaultRef, features: ST.part?.features?.length || 0, undoSteps: hist.undoStack.length });
  const isPristine = () => !tabs.front()?.kept && pristine(state());

  // 0.16 MW.1556: several files opened at once. A tab remembers the file it came from (`source`), so the same file is not opened twice.
  let loneSource = null;   // the source of the one file when there is no tab yet
  ctl.isPristine = isPristine;
  ctl.setSource = (hf) => { const s = hf && (hf.handle || hf.path) ? hf : null, e = tabs.front(); if (e) e.source = s; else loneSource = s; };
  /** The front file came from a list: it is never taken for the untouched new part, even when it holds nothing. */
  ctl.keep = () => { const e = tabs.front(); if (e) e.kept = true; };
  /** "New part" for a STEP or mesh file (drawing-export-ui.js): File › New first, so the file in front waits in its own tab with its
   *  changes (confirmDiscard does not ask when there are tabs). An untouched new part is used as it is. false = refused, in the status line.
   *  Without tabs an assembly in front is closed first (File › New asks about its changes), or the file would go into the part behind it. */
  ctl.newPartForFile = async () => (!ctl.on() && frontKind() !== 'assembly') || isPristine() || newPart();
  const same = async (a, b) => {
    if (a.path && b.path) return a.path === b.path;
    if (a.handle?.isSameEntry && b.handle) { try { return await a.handle.isSameEntry(b.handle); } catch { return false; } }
    return false;
  };
  /** The id of the open tab that holds this file (by handle or path only), or null. */
  ctl.find = async (hf) => {
    if (!hf || !(hf.handle || hf.path)) return null;
    const rows = tabs.count ? tabs.list.map((e) => {
      const front = e.id === tabs.active, p = e.parked;
      return { id: e.id, at: (front ? frontFile() : (p?.kind === 'assembly' ? p.asmFile : p?.docFile) || p?.saveTarget) || e.source };
    }) : [{ id: ctl.frontId(), at: frontFile() || loneSource }];
    for (const r of rows) if (r.at && await same(r.at, hf)) return r.id;
    return null;
  };
  /** Whether one more file fits (an untouched new part is reused, so it does not take a place). */
  ctl.room = () => Math.max(tabs.count, 1) - (isPristine() ? 1 : 0) < MAX_TABS;
  /** A tab made for a file that then could not be read: taken away without a question, and the tab `back` returns. */
  ctl.drop = (back) => serial(async () => {
    const e = tabs.front(), to = tabs.get(back);
    if (!e || !to || !to.parked || e === to) return false;
    tabs.remove(e.id);
    ST.dirty = false; ST.asmDirty = false; ST.saveTarget = null; ST.docFile = null; ST.asmFile = null;
    await bring(to, false);
    return true;
  });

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
      if (p.dfile) return { data: { kind: 'drawing', text: ST.drawfile.parkedText(p) }, meta: { docKind: 'drawing', name: p.name + '.partcraft-drawing.json' } };   // MW.1433
      return { data: { kind: p.kind, text: p.kind === 'assembly' ? A.toJSON(p.obj) : P.toJSON(p.obj) }, meta: { docKind: p.kind, name: p.name + (p.kind === 'assembly' ? '.partcraft-asm.json' : '.partcraft.json') } };
    } });
  }
  /** The part behind the assembly in front (Close assembly goes back to it): the one this tab had, else an empty new one. Never the part
   *  of the tab shown before, with its undo steps: what was then added behind the assembly went into that other tab. */
  function partBehind(had) {
    ST.part = had?.part || bornNow(ST.newDesign.start(PU.startIn(P.newPart())));
    if (had) hist.h = had.history; else hist.undoStack = [];   // an empty list = a history of its own
    ST.dirty = !!had?.dirty; ST.sel = null; ST.pick = null; ST.multi = [];
    ST.regen = null;   // what is built is of that other part; Close assembly builds this one
    // as when any other part comes in (openText, File › New). What Revert goes back to, the part's details, calc sheets and reasons, its
    // surfaces and its nodes would else still be the other tab's, and the next save or Revert would put them into this part
    ST.restore?.leave(); if (had) ST.restore?.noteSaved(); else ST.restore?.noteNew();
    ST.shellKit?.opened(); surfacesChanged(mc.host); nodesChanged(mc.host);
  }
  function parkFront() {
    ST.talk?.flush();   // 0.16 MW.1447: waiting steps stay with their part
    let e = tabs.front();
    if (!e) { e = tabs.add(frontKind(), frontName()); e.source = loneSource; }
    loneSource = null;
    e.kind = frontKind();
    const now = live();
    e.parked = park(now);
    if (now.kind === 'assembly') e.parked.behind = { part: ST.part, history: hist.h, dirty: ST.dirty && (ST.part.features.length > 0 || hist.undoStack.length > 0) };   // the shell marks a new part changed before anything is done in it
    if (now.dfile) { e.parked.dfile = now.dfile; e.parked.text = ST.drawfile.snapshotText(); ST.drawfile.leave(); }   // MW.1433
    e.name = e.parked.name;
    if (e.parked.dirty) { snapshotDoc(e); e.rec.rename(e.parked.name); e.rec.changed(); autosave?.flush().catch(() => {}); }
    ST.dirty = false; ST.asmDirty = false;   // what the next file shows is its own; the old one's mark is in its tab
    ST.saveTarget = null; ST.docFile = null; ST.asmFile = null; ST.vaultRef = null;   // the Documents panel's mark is in the tab too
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
    if (isPristine()) { freshName = null; const f = tabs.front(); if (f) tabs.remove(f.id); else tabs.seq++; /* MW.1406: the next file gets a new id */ refresh(); return true; }   // an untouched new part is reused, not given a neighbor
    if (tabs.full && !tabs.front()) { status(t('ptabs.full', { n: MAX_TABS }), true); return false; }
    if (tabs.count >= MAX_TABS) { status(t('ptabs.full', { n: MAX_TABS }), true); return false; }
    freshName = null;
    parkFront();
    refresh();
    return true;
  };
  /** The new file is on screen: it gets its tab (in front). */
  ctl.enter = (kind, name) => {
    loneSource = null;
    if (!ctl.on() || ctl.working) return;
    const e = tabs.add(kind, name || '');
    if (!e) return;
    if (kind === 'assembly') partBehind(null);
    refresh();
  };
  /** A parked file is back on screen: its camera, unsaved mark and file are put back (called by openText / openAssemblyText). */
  ctl.back = (p) => {
    if (p.kind === 'assembly') { partBehind(p.behind); ST.asmDirty = p.dirty; } else ST.dirty = p.dirty;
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
    if ((!id || id === tabs.active) && ctl.refuse()) return false;   // MW.1406: the front file is not closed under the assistant
    const e = tabs.get(id || tabs.active);
    if (!e) {   // one file only, no strip: File > Close as it always was
      if (tabs.count) return false;
      ctl.closing = true;
      try { const r = (await newPart(true)) !== false; if (r) tabs.seq++; return r; } finally { ctl.closing = false; }   // a new empty part: a new id
    }
    if (e.id !== tabs.active) {   // a parked tab is brought to the front first: its question and its Save are the ones of the file in front
      const why = busyWhy();
      if (why) { status(why, true); return false; }
      await bring(e, true);
    }
    let left = true;
    ctl.closing = true;
    try {
      if (tabs.count <= 1) { const r = await newPart(true); if (r !== false) { const f = tabs.front(); if (f) { f.kind = 'part'; f.parked = null; f.source = null; f.kept = false; f.id = 't' + (++tabs.seq); tabs.active = f.id; } refresh(); } return r !== false; }
      if (frontKind() === 'assembly') { if (!(await closeAssembly())) return false; }
      else if (!(left = await mc.confirmDiscard())) return false;
    } finally { ctl.closing = false; }
    const next = tabs.remove(e.id);
    ST.dirty = false; ST.asmDirty = false;
    if (left === 'discard') ST.dropCopy?.();   // before the next tab comes to the front: its name would be put on this part's copy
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
