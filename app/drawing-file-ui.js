/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-file-ui.js (0.16 MW.1433): the drawing file of an assembly, on the page. The rules are drawing-file.js (DOM-free).
 *
 * An open drawing file is ST.dfile, and the linked assembly is read into ST.asm so the assembly drawing (asm-drawing-ui.js) draws
 * it: same views, parts list and balloons. Nothing ever writes the assembly from here. Without the assembly (or while "Ask" waits
 * for a yes) ST.asm is an empty stand-in and ST.dfile.frozen holds the snapshot the sheets are composed from.
 *
 *   createDrawingFiles(ctx) → { open, newFromAssembly, newFromFile, moveOut, bringIn, save, announce, renderTree, leave, restore,
 *                               park, snapshotText, check, frozenFor, mark }
 */
import { t } from './i18n.js';
import * as A from './assembly.js';
import * as P from './part.js';
import * as DF from './drawing-file.js';
import * as SET from './drawing-set.js';
import * as AS from './asm-sheet.js';
import * as DM from './drawing-model.js';
import { composeSheet } from './drawing.js';
import { addItem as addSheetItem } from './drawing-items.js';
import { createLinkHost, linkStore } from './asm-links-host.js';
import { saveAsking } from "./host.js";   // MW.1347

export const CHANNEL = 'cadcraft-partcraft-asm-saved';
const TPL_KEY = 'cadcraft.partcraft.drawingfile.templates';
const POLL_MS = 5000;
const EMPTY = () => ({ views: Object.fromEntries(['front', 'top', 'right', 'iso'].map((k) => [k, { visible: [], hidden: [], box: { u0: 0, v0: 0, u1: 1, v1: 1 } }])), exact: false, threads: [] });
const ASM_TYPES = () => [{ description: t('mw1433.type_asm'), extensions: ['.json'] }];
const DRAW_TYPES = () => [{ description: t('mw1433.type_drawing'), extensions: ['.json'] }];
const safe = (s) => String(s || '').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80);
export const asmFileName = (asm) => (safe(asm.name) || 'assembly') + '.partcraft-asm.json';

export function createDrawingFiles(ctx) {
  const { ST, el, btn, ask, status, commitAsm, rebuildAsm, asmBuilt, renderAll, exitSketch, endPick, leaveDrawing, closeAssembly, saveAssembly, openAsmDrawing, drawingRefresh, composeShow, confirmDiscard, asmHist, stage, tree } = ctx;
  const saved = new Map();   // assembly file name → its text, as last saved in this browser (this tab or another)
  const names = new Map();   // assembly name → the file it was opened from or saved to in this window
  let host = null, channel = null, bar = null, timer = 0, looking = false, applying = false;
  const linkHost = () => (host ||= createLinkHost({ fileHost: ST.fileHost, store: linkStore(), desktop: ST.fileHost?.desktop || null }));
  const session = () => ST.asmDraw;

  try { channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null; } catch { channel = null; }
  if (channel) channel.onmessage = (e) => { const m = e.data; if (m && typeof m.name === 'string' && typeof m.text === 'string') { saved.set(m.name, m.text); if (matches(m.name)) incoming(m.text); } };
  const matches = (name) => !!ST.dfile && DF.baseName(ST.dfile.doc.link.path) === name;
  /** The assembly was saved (assembly-ui.js): tell the drawings of it, here and in other windows of this app. */
  function announce(name, text) {
    names.set(ST.asm?.name || '', name);
    saved.set(name, text);
    try { channel?.postMessage({ name, text }); } catch { /* too large to send: the drawing reads the file */ }
  }
  const opened = (asm, fileName) => names.set(asm.name, DF.baseName(fileName));

  // ---------------------------------------------------------------- what is drawn
  const at = () => ST.asm?.drawingSet?.at ?? 0;
  const frozenFor = () => (ST.dfile?.frozen ? ST.dfile.doc.snapshot[at()] : null);
  const mark = (sheets) => { if (ST.dfile?.frozen) for (const s of [sheets].flat()) DF.outOfDateMark(s, t('mw1433.mark.' + ST.dfile.state)); return sheets; };

  /** The stand-in for an assembly that is not read: the sheets and nothing else. */
  function standIn(doc) {
    const a = A.newAssembly(doc.snapshot[doc.at]?.name || DF.baseName(doc.link.path).replace(/\.partcraft-asm\.json$/i, ''));
    Object.assign(a, DF.asmDrawings(doc.sheets, doc.at));
    if (doc.weldStandard) a.weldStandard = doc.weldStandard;   // MW.1605
    return a;
  }
  const readAsm = (text) => A.readAssembly(text);
  const keepDrawings = (from, to) => { for (const k of ['drawing', 'drawingSet']) if (from[k]) to[k] = from[k]; else delete to[k]; return to; };

  function resetTools() {
    ST.asmFrames?.clear();
    ST.asmTools.reset(); ST.measure.stop(); ST.stackup?.stop(); ST.motion?.stop(); ST.traces?.clear(); ST.asmClear?.stop(); ST.asmNear?.stop(); ST.placer?.stop(); ST.clashView?.drop();
  }
  /** Put `asm` behind the sheets (the drawings in it are the ones shown) and draw. */
  async function show(asm, { keepSheet = null } = {}) {
    ST.asmDoc = (ST.asmDoc || 0) + 1;
    ST.asm = asm; ST.asmBuilds = new Map(); ST.asmSel = null; ST.jointPick = null; ST.clashes = null;
    ST.asmTreeLimit = 300; ST.asmFlipsFor = null; ST.asmFit = true;
    ST.mode = 'assembly';
    ST.view.setPlanesVisible(false);
    await rebuildAsm(); await asmBuilt();
    session().sceneKey = ''; session().scene = null;
    if (!session().active) await openAsmDrawing();
    else { if (ST.drawingState) ST.drawingState.key = null; await drawingRefresh(); }
    if (keepSheet && ST.drawingState) { ST.drawingState.sheetId = keepSheet; composeShow(); }
    renderAll();
  }

  /** The assembly file's text without asking the person, or null: what was last saved in this browser, else the file itself. */
  async function readLinked(link, { askAccess = false } = {}) {
    const r = await linkHost().read(link.path, { ask: askAccess });
    if (r.text !== undefined) return { text: r.text, size: r.size, at: r.at };
    const s = saved.get(DF.baseName(link.path));
    if (s) return { text: s, size: s.length, at: '' };
    return { missing: !!r.missing, denied: !!r.denied, unavailable: !!r.unavailable };
  }

  // ---------------------------------------------------------------- opening
  /** Make room for a drawing file: the file in front waits in its tab, else it is closed (asking about changes). */
  async function makeRoom() {
    if (ST.mode === 'sketch') exitSketch();
    if (ST.mode === 'pick') endPick();
    if (ST.mode === 'drawing') leaveDrawing();
    if (ST.tabs?.on()) {
      if (!(await ST.tabs.parkForOpen())) return false;
    } else if (ST.mode === 'assembly') { if (!(await closeAssembly())) return false; } else if (!(await confirmDiscard())) return false;
    leave();
    return true;
  }
  /** Open a drawing file from its text. `asmText` when the assembly is already in hand. */
  async function open(text, name, { asmText = null, target = null, prepare = null } = {}) {
    let doc;
    try { doc = typeof text === 'string' ? DF.readDoc(text) : text; } catch (err) {
      status(err.message);
      await ST.refuseOpen?.(ST.opening);
      await ask({ log: 'error', title: t('app.file.cannot_open', { name }), text: err.message, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      return false;
    }
    const hf = target || (ST.opening && (ST.opening.handle || ST.opening.path) && ST.opening.writable ? ST.opening : null);
    const got = asmText !== null ? { text: asmText } : await readLinked(doc.link, { askAccess: true });
    let asm = null, hash = null, state = 'current';
    if (got.text !== undefined) {
      try { asm = readAsm(got.text); hash = DF.stampOf(asm); state = hash === doc.link.stamp.hash || prepare ? 'current' : 'changed'; } catch { asm = null; state = 'bad'; }
    } else state = got.missing ? 'missing' : 'unread';
    if (!(await makeRoom())) return false;
    ST.vaultRef = null;   // the Documents panel's mark of the file that was in front is in its tab
    asmHist.clear(); ST.asmDirty = false;
    const d = ST.dfile = { doc, name, target: hf, state, frozen: false, shown: doc.link.stamp.hash, seen: hash, pending: null };
    const wait = state === 'changed' && doc.settings.redraw === 'ask' && doc.snapshot[doc.at];
    if (asm && !wait) {
      if (state === 'changed') { d.shown = hash; doc.link.stamp = { hash, ...(got.at ? { at: got.at } : {}), size: got.size }; }
      if (prepare) { d.shown = hash; }
      keepDrawings(DF.asmDrawings(doc.sheets, doc.at), asm);
      await show(asm);
      if (prepare) { await prepare(); session().sceneKey = ''; if (ST.drawingState) ST.drawingState.key = null; await drawingRefresh(); }
      if (state === 'changed') { d.state = 'current'; ST.asmDirty = true; saidLost(); }
    } else {
      d.frozen = true;
      if (wait) d.pending = { asm, hash };
      await show(standIn(doc));
    }
    ST.tabs?.enter('assembly', name);
    start();
    renderAll(); paintBar();
    status(t('mw1433.opened.' + (d.frozen ? d.state : 'current'), { name, file: DF.baseName(doc.link.path) }), true);
    return true;
  }

  function saidLost() {
    const lost = ST.asm ? DF.lostBalloons(DF.sheetsOfAsm(ST.asm, t('mw1433.first')).sheets, ST.asm) : [];
    if (lost.length) status(t('mw1433.lost', { n: lost.length, list: lost.slice(0, 8).map((x) => x.inst).join(', ') }), true);
    return lost.length;
  }

  // ---------------------------------------------------------------- redraw
  let typing = null;   // a field holding a value typed but not yet entered
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('input', (e) => { const x = e.target; if (x?.tagName === 'TEXTAREA' || (x?.tagName === 'INPUT' && !['checkbox', 'radio', 'range'].includes(x.type))) typing = x; }, true);
    for (const n of ['change', 'focusout']) document.addEventListener(n, (e) => { if (e.target === typing) typing = null; }, true);
  }
  const busy = () => {
    const st = ST.drawingState;
    return applying || !!ST.inflight || !!(st && (st.drag || st.viewDrag || st.tool)) || !!document.querySelector('dialog[open]') || !!(typing && typing === document.activeElement);
  };
  /** A text of the linked assembly came in (a save, a look at the file). */
  function incoming(text, { force = false } = {}) {
    const d = ST.dfile;
    if (!d) return;
    let asm, hash;
    try { asm = readAsm(text); hash = DF.stampOf(asm); } catch { return; }
    if (!force && hash === d.seen && !(d.frozen && (d.state === 'missing' || d.state === 'unread'))) return;
    d.seen = hash;
    if (hash === d.shown && !d.frozen) { d.pending = null; d.state = 'current'; paintBar(); renderAll(); return; }
    d.pending = { asm, hash };
    d.state = hash === d.doc.link.stamp.hash ? 'current' : 'changed';
    if (force || d.doc.settings.redraw === 'auto' || hash === d.shown) apply();
    else { paintBar(); renderAll(); status(t('mw1433.changed_ask'), true); }
  }
  /** Draw from the waiting assembly: the sheet, the zoom and the selection stay, one Undo step. Waits while a drag or typing is on. */
  async function apply() {
    const d = ST.dfile;
    if (!d?.pending) return;
    if (busy()) { setTimeout(() => { if (ST.dfile === d) apply(); }, 600); return; }
    applying = true;
    const { asm, hash } = d.pending;
    d.pending = null;
    try {
      const sheetId = ST.drawingState?.sheetId, sel = ST.drawingState?.sel;
      keepDrawings(ST.asm, asm);
      if (d.frozen) { d.frozen = false; asmHist.clear(); } else asmHist.push(ST.asm, t('mw1433.undo.redraw'));
      // the same object stays open: the history, the autosave and the tab hold on to it
      for (const k of Object.keys(ST.asm)) delete ST.asm[k];
      Object.assign(ST.asm, asm);
      d.shown = hash;
      d.doc.link.stamp = { hash };
      d.state = 'current';
      await rebuildAsm(); await asmBuilt();
      session().sceneKey = ''; session().scene = null;
      if (ST.drawingState) { ST.drawingState.key = null; ST.drawingState.sheetId = sheetId; }
      await drawingRefresh();
      if (ST.drawingState) ST.drawingState.sel = sel;
      composeShow();
      ST.asmDirty = true;
      paintBar(); renderAll();
      if (!saidLost()) status(t('mw1433.redrawn'), true);
    } finally { applying = false; }
  }
  /** Look at the linked file. Without `askAccess` nothing is asked of the person. */
  async function check({ askAccess = false, force = false } = {}) {
    const d = ST.dfile;
    if (!d || looking) return;
    looking = true;
    try {
      const r = await linkHost().read(d.doc.link.path, { ask: askAccess });
      if (ST.dfile !== d) return;
      if (r.text !== undefined) {
        const key = r.at + '|' + r.size;
        if (!force && r.at && key === d.fileKey) return;
        d.fileKey = key;
        incoming(r.text, { force });
      } else if (saved.has(DF.baseName(d.doc.link.path)) && (d.frozen || askAccess)) incoming(saved.get(DF.baseName(d.doc.link.path)), { force });
      else if (r.missing && !d.frozen && d.state !== 'missing') { d.state = 'missing'; paintBar(); renderAll(); status(t('mw1433.gone', { file: DF.baseName(d.doc.link.path) }), true); }
      else if (askAccess) await point();
    } finally { looking = false; }
  }
  /** "Point to the file…": the same assembly again, or (after a yes) another one. */
  async function point() {
    const d = ST.dfile;
    if (!d) return;
    const c = await linkHost().choose({ types: ASM_TYPES() });
    if (!c || ST.dfile !== d) return;
    let asm;
    try { asm = readAsm(c.text); } catch { status(t('mw1433.not_asm', { file: DF.baseName(c.file) }), true); return; }
    const other = DF.baseName(c.file) !== DF.baseName(d.doc.link.path) && DF.stampOf(asm) !== d.doc.link.stamp.hash;
    if (other) {
      const lost = DF.lostBalloons(DF.sheetsOfAsm(ST.asm, t('mw1433.first')).sheets, asm);
      const ch = await ask({ title: t('mw1433.relink.title'), text: t('mw1433.relink.text', { file: DF.baseName(c.file), n: lost.length }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['yes', t('mw1433.relink.yes'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (ch !== 'yes') return;
    }
    d.doc.link = { path: c.file, name: asm.name, stamp: d.doc.link.stamp };
    d.fileKey = '';
    incoming(c.text, { force: true });
  }

  function start() {
    if (timer || typeof window === 'undefined') return;
    timer = setInterval(() => { if (ST.dfile && ST.mode === 'assembly' && !document.hidden) check(); }, POLL_MS);
  }
  if (typeof window !== 'undefined') window.addEventListener('focus', () => { if (ST.dfile && ST.mode === 'assembly') check(); });

  // ---------------------------------------------------------------- saving
  /** What is drawn now, kept in the file: one snapshot for each drawing of the list. */
  function snapshots(asm, sheets, atNow) {
    const s = session(), out = sheets.map((q, i) => {
      const drawing = i === atNow ? asm.drawing : q.drawing;
      s.refreshScene(drawing);
      return DF.freeze(asm, s.views(drawing), s.info(drawing), s.scene);
    });
    s.refreshScene(asm.drawing);
    return out;
  }
  /** The open drawing file as it would be written. */
  function document_() {
    const d = ST.dfile;
    const { sheets, at: now } = DF.sheetsOfAsm(ST.asm, d.doc.sheets[0].name);
    if (!d.frozen) d.doc.snapshot = snapshots(ST.asm, sheets, now);
    else d.doc.snapshot = sheets.map((_, i) => d.doc.snapshot[i] || null);
    d.doc.sheets = sheets; d.doc.at = now;
    if (!d.frozen) { if (ST.asm.weldStandard) d.doc.weldStandard = ST.asm.weldStandard; else delete d.doc.weldStandard; }   // MW.1605
    return d.doc;
  }
  const snapshotText = () => DF.toJSON(document_());
  const parkedText = (p) => p.text;   // written when the tab was parked
  async function save() {
    const d = ST.dfile;
    if (!d) return false;
    const name = d.name || (safe(d.doc.name) || 'drawing') + DF.SUFFIX;
    const r = await saveAsking(ST.fileHost, { target: d.target, data: snapshotText(), name, types: DRAW_TYPES() }, (w) => ask({ title: w.title, text: w.text, buttons: [['cancel', w.cancel, 'pc-btn btn-line btn-xs-cc'], ['asnew', w.asNew, 'pc-btn btn-line btn-xs-cc'], ['over', w.over, 'pc-btn btn-plot btn-xs-cc is-primary']] }));   // MW.1347
    if (!r.ok) { if (!r.cancelled) status(t('app.file.save_failed', { error: String(r.error?.message || r.error || '') })); return false; }
    if (r.target?.writable) d.target = r.target;
    if (r.name) d.name = r.name;
    ST.asmDirty = false;
    status(t('mw1433.saved', { file: r.path || r.name || name }));
    renderAll();
    return true;
  }

  function leave() {
    if (ST.dfile) asidePanels(true);
    if (ST.dfile && session()) { session().active = false; ST.drawingState = null; if (ctx.sheetHost) ctx.sheetHost.hidden = true; }
    ST.dfile = null;
    paintBar();
  }
  /** Part tabs: a parked drawing file comes back. */
  async function restore(tab) {
    leave();
    const d = tab.dfile;
    ST.dfile = d;
    if (tab.history) asmHist.h = tab.history;
    await show(tab.obj);
    start(); paintBar();
    ST.tabs.back(tab);
    d.fileKey = ''; d.seen = d.shown;
    if (saved.has(DF.baseName(d.doc.link.path))) incoming(saved.get(DF.baseName(d.doc.link.path))); else check();
  }

  // ---------------------------------------------------------------- templates
  const templates = () => { try { return (JSON.parse(localStorage.getItem(TPL_KEY) || '[]') || []).map(DF.readTemplate).filter(Boolean); } catch { return []; } };
  async function saveTemplate() {
    if (!ST.dfile) return;
    const input = el('input', { type: 'text', className: 'form-control form-control-sm', maxLength: 60, value: ST.dfile.doc.name, dataset: { tplName: '1' }, 'aria-label': t('mw1433.tpl.name') });
    const ch = await ask({ title: t('mw1433.tpl.save'), body: el('div', {}, el('p', {}, t('mw1433.tpl.save_text')), input), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('mw1433.tpl.keep'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    const name = input.value.trim();
    if (ch !== 'ok' || !name) return;
    const doc = document_();
    const list = templates().filter((x) => x.name !== name);
    list.push(DF.templateOf(doc, name));
    try { localStorage.setItem(TPL_KEY, JSON.stringify(list.slice(-20))); status(t('mw1433.tpl.kept', { name }), true); } catch { status(t('mw1433.tpl.full'), true); }
  }
  /** → { template | null } or null when the person canceled. Asked only when templates are kept. */
  async function pickTemplate() {
    const list = templates();
    if (!list.length) return { template: null };
    const sel = el('select', { className: 'form-select form-select-sm', dataset: { tplPick: '1' }, 'aria-label': t('mw1433.tpl.start') }, el('option', { value: '' }, t('mw1433.tpl.none')), ...list.map((x, i) => el('option', { value: String(i) }, x.name)));
    const ch = await ask({ title: t('mw1433.new'), body: el('div', {}, el('p', {}, t('mw1433.tpl.start')), sel), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (ch !== 'ok') return null;
    return { template: sel.value === '' ? null : list[+sel.value] };
  }
  /** After a template is filled from an assembly: its balloons are put on the parts of this one. */
  function balloonsFor(tpl) {
    const { sheets, at: now } = DF.sheetsOfAsm(ST.asm, t('mw1433.first'));
    const s = session();
    sheets.forEach((q, i) => {
      const views = tpl.sheets[i]?.balloonViews || [];
      if (!views.length) return;
      const drawing = i === now ? ST.asm.drawing : ST.asm.drawingSet.list[i].drawing;
      const data = s.views(drawing), info = s.info(drawing);
      for (const v of views) {
        const sheet = composeSheet(data, { name: ST.asm.name, drawing, sheetId: DM.viewSheet(drawing, v) || 's1', asm: info });
        for (const b of AS.autoBalloons(s.scene, info, drawing, sheet, v).made) addSheetItem(drawing, b);
      }
    });
  }

  // ---------------------------------------------------------------- new
  /** Where there is a save dialog the new file's place is asked first (a browser only asks while the click is fresh), then the views are
   *  made and written there; where saving is a download, the one download comes after the views are made. */
  async function make({ asm, asmText, path, handle }) {
    const pick = await pickTemplate();
    if (!pick) return false;
    const tpl = pick.template;
    if (handle) await linkHost().remember(path, handle);
    const placeholder = { section: null, detail: null, notes: [], noOverall: true };
    const doc = {
      name: asm.name + ' ' + t('mw1433.name').toLowerCase(), link: { path, name: asm.name, stamp: { hash: DF.stampOf(asm), size: asmText.length } },
      sheets: tpl ? tpl.sheets.map((s) => ({ name: s.name, drawing: JSON.parse(JSON.stringify(s.drawing)) })) : [{ name: t('mw1433.first'), drawing: placeholder }],
      at: 0, settings: { redraw: 'auto' }, snapshot: [], ...(asm.weldStandard ? { weldStandard: asm.weldStandard } : {}),
    };
    const name = (safe(asm.name) || 'drawing') + DF.SUFFIX;
    const asks = !!ST.fileHost.caps?.saveDialog;
    const r = asks ? await ST.fileHost.save({ target: null, data: DF.toJSON(doc), name, types: DRAW_TYPES() }) : { ok: true, name };
    if (!r.ok) { if (!r.cancelled) status(t('app.file.save_failed', { error: String(r.error?.message || r.error || '') })); return false; }
    const target = r.target?.writable ? r.target : null;
    const done = await open(doc, r.name || name, {
      asmText, target,
      prepare: async () => {
        if (!tpl) {   // one sheet, one view (the isometric one) and the parts list
          const made = session().fresh();
          for (const k of ['front', 'top', 'right']) made.layout[k] = { ...made.layout[k], hidden: true };
          delete made.layout.iso.at;
          ST.asm.drawing = made;
        } else {
          for (const s of [ST.asm.drawing, ...(ST.asm.drawingSet?.list || []).map((e) => e.drawing)]) if (s) s.partsList ||= session().fresh().partsList;
          session().sceneKey = '';
          balloonsFor(tpl);
        }
      },
    });
    if (!done) return false;
    await save();
    status(t('mw1433.made', { file: r.name || name }), true);
    return true;
  }
  /** New drawing file… on an open assembly. */
  async function newFromAssembly() {
    if (ST.dfile) { status(t('mw1433.already'), true); return false; }
    if (ST.mode !== 'assembly' || !ST.asm || !ST.asm.instances.length) { status(t('mw1433.need_asm'), true); return false; }
    if (ST.editPartOf) { status(t('mw1433.need_asm'), true); return false; }
    await asmBuilt();
    const path = ST.asmFile?.path || (names.get(ST.asm.name) ?? null);
    if (!path || ST.asmDirty) {
      const ch = await ask({ title: t('mw1433.new'), text: t('mw1433.save_asm_first', { file: path ? DF.baseName(path) : asmFileName(ST.asm) }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('app.btn.save_first'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (ch !== 'ok') return false;
      saveAssembly();
    }
    return make({ asm: ST.asm, asmText: A.toJSON(ST.asm), path: path || asmFileName(ST.asm), handle: ST.asmFile?.handle || null });
  }
  /** File > Drawing of an assembly…: the assembly file is picked. */
  async function newFromFile() {
    const c = await linkHost().choose({ types: ASM_TYPES() });
    if (!c) return false;
    let asm;
    try { asm = readAsm(c.text); } catch (err) { status(t('mw1433.not_asm', { file: DF.baseName(c.file) }), true); return false; }
    if (!asm.instances.length) { status(t('mw1433.need_asm'), true); return false; }
    return make({ asm, asmText: c.text, path: c.file, handle: null });
  }

  // ---------------------------------------------------------------- moving sheets
  async function moveOut() {
    if (ST.dfile || ST.mode !== 'assembly' || !ST.asm || ST.editPartOf) { status(t('mw1433.need_asm'), true); return false; }
    if (!ST.asm.drawing) { status(t('mw1433.no_sheets'), true); return false; }
    await asmBuilt();
    if (!session().ready()) { status(t('draw.asm.not_ready')); return false; }
    leaveDrawing();
    const path = ST.asmFile?.path || names.get(ST.asm.name) || asmFileName(ST.asm);
    if (ST.asmFile?.handle) await linkHost().remember(path, ST.asmFile.handle);
    const { sheets, at: now } = DF.sheetsOfAsm(ST.asm, t('mw1433.first'));
    const doc = { name: ST.asm.name + ' ' + t('mw1433.name').toLowerCase(), link: { path, name: ST.asm.name, stamp: { hash: DF.stampOf(ST.asm) } }, sheets, at: now, settings: { redraw: 'auto' }, snapshot: snapshots(ST.asm, sheets, now), ...(ST.asm.weldStandard ? { weldStandard: ST.asm.weldStandard } : {}) };
    const name = (safe(ST.asm.name) || 'drawing') + DF.SUFFIX;
    const r = await ST.fileHost.save({ target: null, data: DF.toJSON(doc), name, types: DRAW_TYPES() });
    if (!r.ok) { if (!r.cancelled) status(t('app.file.save_failed', { error: String(r.error?.message || r.error || '') })); return false; }
    commitAsm(t('mw1433.undo.out'), () => { delete ST.asm.drawing; delete ST.asm.drawingSet; });
    renderAll();
    status(t('mw1433.moved_out', { file: r.name || name }), true);
    return true;
  }
  /** Bring sheets in… (the text of a drawing file of the open assembly; without one the person picks the file). */
  async function bringIn(text = null) {
    if (ST.dfile || ST.mode !== 'assembly' || !ST.asm || ST.editPartOf) { status(t('mw1433.need_asm'), true); return false; }
    if (text === null) {
      const [f] = await ST.fileHost.openFile({ types: DRAW_TYPES() });
      if (!f) return false;
      text = await f.text();
    }
    let doc;
    try { doc = DF.readDoc(text); } catch (err) { status(err.message, true); return false; }
    const mine = ST.asmFile?.path || names.get(ST.asm.name) || asmFileName(ST.asm);
    if (DF.baseName(doc.link.path) !== DF.baseName(mine) && doc.link.stamp.hash !== DF.stampOf(ST.asm)) { status(t('mw1433.other_asm', { file: DF.baseName(doc.link.path) }), true); return false; }
    const have = ST.asm.drawing ? (ST.asm.drawingSet?.list.length || 1) : 0;
    if (have + doc.sheets.length > SET.MAX_DRAWINGS) { status(t('mw1433.too_many', { n: SET.MAX_DRAWINGS }), true); return false; }
    leaveDrawing();
    commitAsm(t('mw1433.undo.in'), () => {
      if (!ST.asm.drawing) { const made = DF.asmDrawings(doc.sheets, doc.at); ST.asm.drawing = made.drawing; if (made.drawingSet) ST.asm.drawingSet = made.drawingSet; return; }
      const first = ST.asm.drawingSet?.list[0]?.name || t('mw1433.first');
      for (const s of doc.sheets) SET.addDrawing(ST.asm, first, SET.freeName(ST.asm, s.name || first), JSON.parse(JSON.stringify(s.drawing)));
    });
    renderAll();
    status(t('mw1433.brought_in', { n: doc.sheets.length }), true);
    return true;
  }

  // ---------------------------------------------------------------- tree and bar
  function setRedraw(v) {
    const d = ST.dfile;
    d.doc.settings.redraw = v; ST.asmDirty = true;
    if (v === 'auto' && d.pending) apply(); else paintBar();
  }
  const stateWord = () => { const d = ST.dfile; return t('mw1433.state.' + (d.state === 'current' ? 'current' : d.state)); };
  /** The assembly's own facts, selections and hint are not of a drawing file. */
  const asidePanels = (show) => { for (const s of ['[data-asm-note]', '[data-selsets-sec]', '[data-facts-h]', '[data-facts]']) { const e = typeof document !== 'undefined' && document.querySelector(s); if (e) e.style.display = show ? '' : 'none'; } };
  function renderTree(ul) {
    const d = ST.dfile;
    asidePanels(false);
    const li = (...kids) => el('li', { role: 'none' }, ...kids);
    const button = (key, fn, id) => btn(t(key), fn, 'pc-btn btn-line btn-xs-cc', { dataset: { dfile: id } });
    const sel = el('select', { className: 'form-select form-select-sm', dataset: { dfile: 'redraw' }, 'aria-label': t('mw1433.redraw.label'), onchange: (e) => setRedraw(e.target.value) }, el('option', { value: 'auto' }, t('mw1433.redraw.auto')), el('option', { value: 'ask' }, t('mw1433.redraw.ask')));
    sel.value = d.doc.settings.redraw;
    const sheets = ST.drawingState?.sheet && ST.asm.drawing ? DM.sheetsOf(ST.asm.drawing) : [];
    ul.replaceChildren(
      el('li', { role: 'none', className: 'pc-props-sub' }, t('mw1433.tree.sheets')),
      ...sheets.map((s, i) => li(btn(s.name || t('mw1433.tree.sheet', { n: i + 1 }), () => { ST.drawingState.sheetId = s.id; composeShow(); renderAll(); }, 'pc-linkbtn', { dataset: { dfileSheet: s.id }, 'aria-current': String(ST.drawingState.sheetId === s.id) }))),
      el('li', { role: 'none', className: 'pc-props-sub' }, t('mw1433.tree.asm')),
      li(el('span', { dataset: { dfile: 'file' } }, DF.baseName(d.doc.link.path)), ' ', el('span', { className: 'pc-muted', dataset: { dfile: 'state', state: d.state } }, stateWord())),
      li(button('mw1433.update', () => check({ askAccess: true, force: true }), 'update'), ' ', button('mw1433.point', point, 'point')),
      li(el('label', {}, t('mw1433.redraw.label') + ' ', sel)),
      li(button('mw1433.save', save, 'save'), ' ', button('mw1433.tpl.save', saveTemplate, 'template')),
    );
  }
  function paintBar() {
    const d = ST.dfile;
    const want = d && (d.frozen || d.state !== 'current');
    if (!want) { bar?.remove(); bar = null; return; }
    if (!bar) { bar = el('div', { className: 'pc-dfile-bar', role: 'status', dataset: { dfileBar: '1' }, style: 'position:absolute;bottom:.4rem;left:.4rem;z-index:30;display:flex;gap:.5rem;align-items:center;background:var(--sheet-2,#fff);color:var(--ink,#222);border:1px solid var(--line,#888);border-radius:4px;padding:.25rem .5rem;max-width:92%' }); stage.append(bar); }   // i18n-ignore: CSS text
    const button = (key, fn, id) => btn(t(key), fn, 'pc-btn btn-plot btn-xs-cc', { dataset: { dfileBarAct: id } });
    bar.replaceChildren(el('span', {}, t('mw1433.bar.' + d.state, { file: DF.baseName(d.doc.link.path) })),
      ...(d.pending ? [button('mw1433.redraw.now', () => apply(), 'redraw')] : d.state === 'unread' || d.state === 'denied' ? [button('mw1433.update', () => check({ askAccess: true, force: true }), 'update')] : [button('mw1433.point', point, 'point')]));
  }

  return { open, opened, newFromAssembly, newFromFile, moveOut, bringIn, save, announce, renderTree, leave, restore, snapshotText, parkedText, check, point, apply, incoming, frozenFor, mark, saveTemplate, templates, asmName: (a) => names.get(a.name), isFrozen: () => !!ST.dfile?.frozen };
}
