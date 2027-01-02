/* SPDX-License-Identifier: Apache-2.0 */
/**
 * files-ui.js: partcraft.js's 19 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountFiles(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { bornNow } from './file-info.js';   // 0.16 MW.1490
import * as PU from './part-units.js';
import { keepOriginal } from './convert/original.js';
import { getHost, saveAsking } from "./host.js";
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as A from './assembly.js';
import * as P from './part.js';
import { DEFAULT_CLEARANCE } from './threads.js';
import { partChanged as surfacesChanged } from './surfaces-pc.js';
import { partChanged as nodesChanged } from './nodes-pc.js';
import { Autosave } from "./app-autosave.js";
import { followJournal, recoverState } from "./history/index.js";
import { SHEET_TYPES } from './sheet-ui.js';
import { stripPoints, sizeText } from './restore-pc.js';   // 0.15 MW.731: Open without restore points
import { newReport, addItem } from './open-report.js';
import { regenerate } from './kernel.js';   // ORS4.3: laser flats from the mesh kernel
import { flatFromRegen } from './sheet-unfold.js';
import { mountOpenLink } from './open-link-ui.js';   // 0.14 MW.292
import { busy } from './app-busy.js';
import { painted, orStopped, throwIfStopped } from './open-stop.js';
import { mountProjectPolicy } from './project-policy-ui.js';   // 0.16 MW.1080
import { mountProjectFile } from './project-file-ui.js';   // 0.16 MW.1435
import { runOpenList, openListLines } from './open-list.js';   // 0.16 MW.1556
import { MAX_TABS } from './part-tabs.js';
import { engineKind } from './engine-map.js';   // 0.13 CVT.1: DOM-free; the engine itself (engine-import.js, convert/) loads on the first file that needs it
import { stampJson } from './checksum/checksum.js';
import { changedNotice } from './checksum/notice.js';

export function mountFiles(mc) {
  const { commit, commitView, ST, $, ui, hist, asmHist, status, exact, exactOff, ready, rebuild, built, endPick, exitSketch, btn, renderAll, closeAssembly, saveAssembly, leaveDrawing, importStep, importMesh, importKicadBoard, download, fileBase, openText, confirmDiscard, ask } = mc;

  // Files through the shell's host adapter (0.4 W.2 / 1.4): the browser's picker or the desktop's dialogs, the recent list
  // on the start hint, files handed over at launch. Saving a part writes in place on the desktop (a download in the browser).
  const fileHost = getHost({ app: 'partcraft' });
  ST.saveTarget = null;   // the HostFile the open part came from, when it can be written in place
  const PART_TYPES = [{ description: 'PartCraft', extensions: ['.json'] }];   // i18n-ignore: a file type label the OS shows
  // MW.670: the file the open part (or assembly) came from, for its picture on the start screen (a browser save is a download).
  // Every new document clears its history, so that is where the file is forgotten.
  ST.docFile = null; ST.asmFile = null;
  let docs = 0, asms = 0;
  for (const [h, drop] of [[hist, () => { ST.docFile = null; docs++; }], [asmHist, () => { ST.asmFile = null; asms++; }]]) {
    const clear = h.clear.bind(h); h.clear = (...a) => { drop(); return clear(...a); };
  }
  const startPicture = (what) => {
    if (!what || !ST.view) return;
    ST.view.renderNow();
    fileHost.recentPicture(what, ST.view.renderer.domElement);
  };
  ST.startPicture = startPicture;
  const swExports = new WeakSet();   // the cadcraft-sw-export files opened: only read, never a file Save writes to
  async function openFromHost(hf) {
    if (!hf) return;
    const was = docs, wasAsm = asms, wasPart = ST.part, wasBare = !ST.part?.features?.length;
    await openFile(hf);
    if (docs !== was || asms !== wasAsm || (wasBare && (ST.part !== wasPart || ST.part.features.length))) ST.tabs?.setSource(hf);   // MW.1556
    if (hf.handle || hf.path) { if (ST.mode === 'assembly') { if (asms !== wasAsm) ST.asmFile = hf; } else if (docs !== was) ST.docFile = hf; }
    const json = /\.json$/i.test(hf.name);
    if (json && (swExports.has(hf) || (docs === was && asms === wasAsm))) return;   // an export (openSwExport has seen to it), or a file that was refused: the part in front keeps the file Save writes to
    ST.saveTarget = json && hf.writable ? hf : null;
  }
  // 0.15 MW.731: File > Open without restore points. The file on disk is only read; the first Save asks before it can lose the points.
  async function openWithoutPoints() {
    if (!(await confirmDiscard())) return;
    const [hf] = await fileHost.openFile({ types: PART_TYPES });
    if (!hf) return;
    if (!/\.json$/i.test(hf.name) || /\.partcraft-asm\.json$/i.test(hf.name)) { status(t('restore.open.only', { name: hf.name }), true); return; }
    if (hf.size > 50 * 1024 * 1024) { status(t('app.file.too_big'), true); return; }
    const cut = stripPoints(await hf.text());
    if (!cut) { status(t('restore.open.only', { name: hf.name }), true); return; }
    const was = ST.part;
    ST.opening = hf;
    try { await openText(cut.text, hf.name); } finally { ST.opening = null; }
    if (ST.part === was) return;   // refused, or the open assembly was kept
    if (hf.handle || hf.path) ST.docFile = hf;
    ST.saveTarget = hf.writable ? hf : null;
    ST.leftOut = cut.n ? { doc: docs, n: cut.n } : null;
    if (!cut.n) { status(t('restore.open.none', { name: hf.name }), true); return; }
    const said = { n: cut.n, size: sizeText(cut.size) };
    const rep = ST.part.openReport || newReport({ format: 'PartCraft', name: hf.name, size: hf.size });
    rep.items = rep.items.filter((i) => i.code !== 'restore.left_out');
    addItem(rep, 'note', 'restore.left_out', t('restore.open.report', said));
    ST.part.openReport = rep;
    status(t('restore.open.left', { name: hf.name, ...said }), true);
  }
  // 0.16 MW.1556: several files at once (the Open picker, a drop, files handed over): one after another, each through the path one Open takes
  const AS_ITSELF = /\.(step|stp|p21|brep|brp|stl|obj|ply|3mf|nas|bdf|dat|3dm|dxf|dwg)$/i;   // kinds that read into the part on screen: each gets a new part first
  const intoPart = (name) => AS_ITSELF.test(name) || engineKind(name) === 'primary' || (!/\.(json|sc|solidcraft|fcstd|sldprt|sldasm|kicad_pcb|kicad_pro|zip)$/i.test(name) && !!ST.addons?.importerFor?.(name));
  async function openInTab(hf) {
    const tabbed = !!ST.tabs?.on(), prev = tabbed ? ST.tabs.frontId() : null;
    let made = false, added = false;
    if (tabbed && intoPart(hf.name)) {
      added = !ST.tabs.isPristine();
      if (!(await newPart())) return { ok: false, why: ui.status.textContent };
      made = true;
      await built();
    }
    const seen = () => ({ part: ST.part, asm: ST.asm, dfile: ST.dfile, n: ST.part?.features?.length || 0, steps: hist.undoStack.length, docs, asms });
    const a = seen();
    const cap = { why: '', said: '' };
    ST.openCapture = cap;   // status() and ask() note what a refusal says, for the report
    try {
      await openFile(hf);
      await built();
    } catch (err) { cap.why = String(err?.message || err); } finally { ST.openCapture = null; }
    const b = seen();
    const ok = b.docs !== a.docs || b.asms !== a.asms || b.part !== a.part || b.asm !== a.asm || (!!b.dfile && b.dfile !== a.dfile) || b.n !== a.n || b.steps > a.steps;
    if (!ok) {
      if (added) await ST.tabs.drop(prev);
      return { ok: false, why: cap.why || cap.said };
    }
    if (made && ST.part === a.part && ST.mode !== 'assembly') { ST.part.name = hf.name.replace(/\.[^.]+$/, '').replace(/[\u0000-\u001f]/g, '').slice(0, 120) || ST.part.name; renderAll(); }
    if (hf.handle || hf.path) {
      if (ST.mode === 'assembly') { if (b.asms !== a.asms) ST.asmFile = hf; } else if (b.docs !== a.docs && !made) ST.docFile = hf;
    }
    if (!made && !swExports.has(hf)) ST.saveTarget = /\.json$/i.test(hf.name) && hf.writable ? hf : null;
    ST.tabs?.setSource(hf);
    ST.tabs?.keep();
    return { ok: true, id: tabbed ? ST.tabs.frontId() : 'front' };
  }
  let listing = Promise.resolve();
  function openList(files) {
    const run = listing.then(async () => {
      if (ST.tabs?.refuse()) return null;
      const r = await runOpenList(files, {
        tabs: () => !!ST.tabs?.on(), find: (f) => ST.tabs.find(f), room: () => ST.tabs.room(), show: (id) => ST.tabs.switchTo(id),
        open: async (f) => ((ST.tabs?.on() || await confirmDiscard()) ? openInTab(f) : { ok: false }),
      });
      const { lines, plain } = openListLines(r, t, MAX_TABS);
      if (!lines.length) return r;
      if (plain) { status(lines[0], true); return r; }
      status(lines.join(' '), true);
      await ask({ title: t('openlist.title'), body: el('ul', { className: 'pc-mesh-report', dataset: { openList: '' } }, ...lines.map((s) => el('li', {}, s))), buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      return r;
    });
    listing = run.catch(() => {});
    return run;
  }
  fileHost.onOpenFiles(async (files) => {
    if (files.length > 1) await openList(files);
    else if (files[0] && await confirmDiscard()) await openFromHost(files[0]);
  });
  ready.then(async () => { const given = await fileHost.launchFiles(); if (given.length > 1) await openList(given); else if (given[0]) await openFromHost(given[0]); });   // desktop: the files it was started with
  // 0.14 MW.292: ?open=<address> and File > Open from a web address (open-link-ui.js): the question comes first, then the fetch; the parameter leaves the address
  ST.openLink = mountOpenLink({ ST, ask, status, el, confirmDiscard, openFile, busy });
  ready.then(() => ST.openLink.receive()).catch((err) => console.warn('open link:', err));   // i18n-ignore: a developer message
  // Studio Live from a link (#live=<code> on a host's LAN page, ?live=<ROOM>#<secret> from an invite): join; the part comes from the host
  if (/[#&]live=|[?&]live=/.test(location.hash + location.search)) ready.then(() => import('./live.js')).then((m) => m.joinFromPage(window.partcraft, fileHost), (err) => status(err.message));
  // ---- the Documents panel (0.8 SU.1058, session vault-08; mounted by engineer): vault/vault-app.js, loaded on first use. A file opened from a
  // project folder is saved over only while it is checked out to you (the panel's saveBlocked), and check-in writes the open part's bytes.
  ST.vaultUi = null; ST.vaultRef = null;
  // 0.16 MW.1080: the design policy kept in the chosen project folder (project-policy-ui.js)
  ST.policy = mountProjectPolicy({ ST, el, t, ask, status, settings: mc.settings, getGrid: mc.getGrid, unitName: (u) => t('pc.units.' + PU.choiceOf(u)) });
  ST.projectFile = mountProjectFile({ ST, el, t, status });   // 0.16 MW.1435: partcraft-project.json, under the policy block
  async function openVault() {
    if (!ST.vaultUi) {
      const { installVaultPanel } = await import('./vault/vault-app.js');
      const { vaultFacts } = await import('./vault-facts.js');   // 0.16 MW.1076: what a file holds, for the file list
      ST.vaultUi = installVaultPanel({
        stage: ui.gl.parentElement, el, t, print: (m) => status(m), focusCommandLine: () => {}, fileHost, kinds: ['part', 'assembly'],
        kindIcon: (path) => ST.designKind?.fileIcon(path),   // 0.15 MW.392
        openFile,
        currentFile: (rec) => {
          if (ST.mode === 'sketch') exitSketch();
          const asmOpen = ST.mode === 'assembly';
          if ((rec.kind === 'assembly') !== asmOpen) return { wrong: true };
          const doc = asmOpen ? ST.asm : ST.part, snap = ST.work?.take(doc), out = ST.work ? ST.work.stamped(doc, snap) : doc;   // MW.1760
          vaultWorked = snap ? { doc, snap } : null;
          return { bytes: new TextEncoder().encode(stampJson(asmOpen ? A.toJSON(out) : P.toJSON(out))) };   // MW.1726: the vault keeps the stamped bytes
        },
        beforeCheckin: () => ST.policy.beforeCheckin(),   // 0.16 MW.1080
        getRef: () => ST.vaultRef, setRef: (r) => { ST.vaultRef = r; ST.policy.opened(); }, afterCheckin: () => { ST.dirty = false; if (vaultWorked) { ST.work.commit(vaultWorked.doc, vaultWorked.snap); vaultWorked = null; } },
        saveBlob: (name, text, mime) => download(text, name, mime),
        facts: (path, bytes) => vaultFacts(path, bytes, { sheet: (n) => t('draw.sheet.n', { n }), plate: (n) => t('mw62.plate', { n }) }),
      });
    }
    await ST.vaultUi.open();
  }

  let vaultWorked = null;   // MW.1760: the time written into the bytes of a check-in, taken when it succeeded
  async function savePart() {
    ST.skPlace?.cancel();   // MW.1584: an unfinished Move sketch is not saved
    if (ST.vaultUi && ST.vaultRef) { const ro = await ST.vaultUi.saveBlocked(); if (ro) { status(ro); return; } }   // a vault file: only while checked out to you
    if (ST.mode === 'assembly') { saveAssembly(); return; }
    // 0.15 MW.731: the part was opened without its restore points; the first Save asks before the points can be lost
    const lo = ST.leftOut && ST.leftOut.doc === docs ? ST.leftOut : null;
    let asNew = false;
    if (lo) {
      if (lo.asking) return false;
      lo.asking = true;
      const ch = await ask({ title: t('restore.open.save_h'), text: t('restore.open.save_ask', { n: lo.n }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['new', t('restore.open.save_new'), 'pc-btn btn-line btn-xs-cc'], ['without', t('restore.open.save_without'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      lo.asking = false;
      if (ch !== 'without' && ch !== 'new') return false;
      asNew = ch === 'new';
    }
    if (ST.mode === 'sketch') exitSketch();
    const name = fileBase() + (asNew ? ' (copy)' : '') + '.partcraft.json';   // i18n-ignore: a file name
    ST.shellKit?.stampSave?.();   // 0.9 DI.1
    ST.talk?.flush();   // 0.16 MW.1447: steps still waiting for their turn go into the file too
    await ST.restore?.beforeSave();   // 0.14 MW.357: with "A point at every save" on, the file carries a new automatic point
    await ST.assistSteps?.sync(ST.part); await ST.syncPieces?.(ST.part);   // 0.16 MW.1512: the pieces the part no longer has
    const first = !ST.saveTarget && !asNew;   // no file was opened or saved yet: the dialog is the person's first word on the file's name
    // MW.1760: the time worked goes into the file here, counted once however often this save writes
    const doc = ST.part, snap = ST.work?.take(doc) || null, asWritten = () => P.toJSON(snap ? ST.work.stamped(doc, snap) : doc);
    // MW.1347: the part's file changed on disk since it was opened or saved → ask before anything is written
    const r = await saveAsking(fileHost, { target: asNew ? null : ST.saveTarget, data: stampJson(asWritten()), name, types: PART_TYPES }, (w) => ask({ title: w.title, text: w.text, buttons: [['cancel', w.cancel, 'pc-btn btn-line btn-xs-cc'], ['asnew', w.asNew, 'pc-btn btn-line btn-xs-cc'], ['over', w.over, 'pc-btn btn-plot btn-xs-cc is-primary']] }));
    if (!r.ok) { if (!r.cancelled) status(t('app.file.save_failed', { error: String(r.error?.message || r.error || '') })); return; }
    if (r.target?.writable) ST.saveTarget = r.target; else if (asNew) ST.saveTarget = null;
    ST.leftOut = null;   // asked once
    // The header and the tab show the part's name (kept in the file). A part that still has the default name takes the name of the file its first
    // save wrote (the file then opens with that name, as an imported file names its part); a name the person gave it is never replaced by a file name.
    if (first && r.how === 'written' && r.target?.writable) {
      const stem = String(r.name || '').replace(/\.partcraft\.json$/i, '').replace(/\.json$/i, '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120);
      if (stem && stem !== ST.part.name && ST.part.name === P.newPart().name) {
        hist.push(ST.part, t('app.undo.rename_part'));
        ST.part.name = stem;
        renderAll();
        const r2 = await fileHost.save({ target: r.target, data: stampJson(asWritten()), name: r.name, types: PART_TYPES });   // the file carries the name too
        if (!r2.ok) { if (!r2.cancelled) status(t('app.file.save_failed', { error: String(r2.error?.message || r2.error || '') })); return; }
      }
    }
    ST.dirty = false;
    if (snap) ST.work.commit(doc, snap);   // MW.1760
    ST.usage?.saved();   // MW.1593
    ST.designKind?.note(r.name || name, ST.designKind.current());   // 0.15 MW.392: the icon in the file lists
    ST.restore?.noteSaved();   // 0.14 MW.357: Revert goes back to this
    if (r.target?.handle || r.path) ST.docFile = r.target;
    startPicture(r.target || ST.docFile);
    window.ccWorkspaceEngine?.refresh?.();   // the bar draws the part's name and the unsaved mark now
    status(r.how === 'written' ? t('app.file.written', { file: r.path || r.name || name }) : t('app.file.saved', { file: name }));
    ST.exportOnSave?.afterSave(r);   // 0.14 MW.590: Export on every save: the line under Save says what else was written (never fails the save)
    return true;
  }

  /** 0.11 DC.27: Save for 0.10: a copy of the part whose new feature ids are numbered again into the range 0.10 and older read
   *  (part.js olderCopy). Only when someone picks it; Save (Ctrl+S) always writes the part as it is. The copy is not this part's file. */
  async function saveOlder() {
    if (ST.mode === 'assembly') return;   // a part's copy; an assembly keeps its own numbering (not DC.27's file counter)
    if (ST.mode === 'sketch') exitSketch();
    ST.shellKit?.stampSave?.();
    let data;
    const snap = ST.work?.take(ST.part) || null;   // MW.1760: the copy carries the time; this part's own total is not moved on
    try { data = stampJson(P.olderCopy(P.toJSON(snap ? ST.work.stamped(ST.part, snap) : ST.part))); } catch { status(t('app.file.older_full')); return; }
    const name = fileBase() + ' (0.10).partcraft.json';   // i18n-ignore: a file name
    const r = await fileHost.save({ target: null, data, name, types: PART_TYPES });
    if (!r.ok) { if (!r.cancelled) status(t('app.file.save_failed', { error: String(r.error?.message || r.error || '') })); return; }
    status(t('app.file.older_saved', { file: r.path || r.name || name }));
  }

  async function newPart(closing = false) {   // closing: File › Close (0.12 FX.666, m-1711): the same reset, its own words
    const inTab = ST.tabs?.on() && closing !== true;   // MW.1209: New makes a tab of its own (an untouched new part is reused)
    let left = true;
    if (inTab) {
      if (!(await ST.tabs.parkForOpen())) return false;
      if (ST.mode === 'assembly' || ST.editPartOf) await closeAssembly();   // its changes are in its tab now: nothing to ask
    } else {
      if (ST.mode === 'assembly' || ST.editPartOf) { if (!(await closeAssembly())) return false; }
      if (!(left = await confirmDiscard())) return false;
    }
    if (ST.mode === 'sketch') exitSketch();
    if (ST.mode === 'pick') endPick();
    if (ST.mode === 'drawing') leaveDrawing();
    await ST.policy.refresh();   // 0.16 MW.1080: a project folder's policy is the start of the design
    ST.isolate?.off(true);   // MW.1274
    ST.part = bornNow(ST.newDesign.start(PU.startIn(P.newPart())));   // 0.14 MW.358: the unit picked last; 0.15 MW.675: or the saved design settings
    ST.newDesign.toggles();
    hist.clear(); ST.dirty = false; ST.sel = null; ST.pick = null; ST.pendingSketch = false;
    if (left === 'discard') ST.dropCopy();
    ST.restore?.leave(); ST.restore?.noteNew();   // 0.14 MW.357
    ST.view.setHighlight(null);
    rebuild(); renderAll(); ST.view.view('iso');
    ST.shellKit?.opened(); surfacesChanged(mc.host); nodesChanged(mc.host);
    if (inTab) { ST.saveTarget = null; ST.docFile = null; ST.asmFile = null; ST.tabs.enter('part', ST.part.name); ST.tabs.markFresh?.(); }
    window.dispatchEvent(new CustomEvent('cc-doc-new'));   // DI.1: the shell starts the part's details today (created = today, author = the signed-in name)
    status(t(closing === true ? 'app.file.closed' : 'app.file.new_part'));
    return true;
  }

  /** File › Part from a code (0.14 MW.454): the ordering code typed in one line, its fields shown, the part made and the code kept with it. */
  async function openPartFromCodeCmd() {
    if (!ST.tabs?.on() && (ST.mode === 'assembly' || ST.editPartOf)) { if (!(await closeAssembly())) return; }
    if (!(await confirmDiscard())) return;
    const U = await import('./code-part-ui.js');
    const kept = () => (ST.part?.codeTemplates || []).slice();   // the templates saved in the open file ride on to the part made
    const carry = async (part) => {
      const k = kept(); if (k.length) part.codeTemplates = k;
      await openText(P.toJSON(part), part.name); ST.dirty = true;
      // a generated part (its script and inputs come from the template) is run at once, as a new Generated body is; opening a file never runs a script
      const gen = ST.part.features.find((f) => f.type === 'generated' && !f.mesh);
      if (gen && mc.GU) { await built(); mc.GU.run(gen); }
    };
    const base = { el, ask, status, saved: kept, open: carry, host: fileHost };
    const edit = async () => {
      const E = await import('./code-template-ui.js');
      return E.openTemplateEditor({ ...base, save: (list) => { ST.part.codeTemplates = list; ST.dirty = true; noteChange(); } });
    };
    return U.openPartFromCode({ ...base, editTemplates: edit, start: ST.part?.codePart?.code || '' });
  }

  const stdKept = {};   // 0.14 MW.217: File › Standard part's thread choices
  /**
   * File › Standard part (0.5 MQ.4): a bolt, nut, washer, pin, bearing or key from the standard's table (stdparts.js), opened
   * as a new part with one configuration per size (Parameters › Configurations switches it).
   */
  async function openStandardPart() {
    if (!ST.tabs?.on() && (ST.mode === 'assembly' || ST.editPartOf)) { if (!(await closeAssembly())) return; }
    if (!(await confirmDiscard())) return;
    const SP = await import('./stdparts.js');
    const fam = el('select', { className: 'pc-select', id: 'pc-std-fam' }, ...SP.ALL_TEMPLATES.map((x) => el('option', { value: x.id }, x.name + ' (' + x.standard + ')')));
    const size = el('select', { className: 'pc-select', id: 'pc-std-size' });
    // 0.16 MW.1171: the threaded rod, printed screw and printed nut add their own rows; their size list follows the thread family and head
    const { threadedRowsUI } = await import('./stdparts-threaded-ui.js');
    stdKept.threaded = stdKept.threaded || {};
    const th = threadedRowsUI({ el, t, kept: stdKept.threaded, onChange: () => { fill(); show(); ownHints(); }, play: () => ST.part?.printClearance || 0 });
    // 0.16 MW.1577: with a printed screw open, the window starts on that screw
    const screw = ST.part?.stdPart?.family === 'print-screw' && ST.part.stdPart.head ? ST.part.stdPart : null;
    if (screw) { fam.value = 'print-screw'; th.load(screw); }
    const fill = () => {
      const was = size.value, { family, head, nutShape } = th.options(fam.value), list = SP.templateSizes(fam.value, { family, head, nutShape });
      size.replaceChildren(...list.map((z) => el('option', { value: z.size }, z.name)));
      const usual = family ? list.find((z) => /^M8(×1\.25)?$/.test(z.size)) : null;
      if (list.some((z) => z.size === was)) size.value = was; else if (usual) size.value = usual.size;
    };
    // 0.14 MW.217: a modeled thread for hex bolts, screws and nuts; the choices are kept for the next time (this visit only)
    const thread = el('input', { type: 'checkbox', checked: !!stdKept.thread, dataset: { stdThread: '' } });
    const clearance = el('input', { type: 'number', className: 'pc-input', id: 'pc-std-clear', min: '0', max: String(SP.MAX_CLEARANCE), step: '0.05', value: String(stdKept.clearance ?? DEFAULT_CLEARANCE), dataset: { stdClearance: '' } });
    const length = el('select', { className: 'pc-select', id: 'pc-std-length', dataset: { stdLength: '' } });
    const threadRow = el('label', { className: 'pc-check pc-std-wide' }, thread, el('span', {}, t('app.std.thread')));
    const lengthLabel = el('label', { htmlFor: 'pc-std-length' }, t('app.std.length')), clearLabel = el('label', { htmlFor: 'pc-std-clear' }, t('app.std.clearance'));
    const threadNote = el('p', { className: 'pc-muted', dataset: { stdThreadNote: '' } }, t('app.std.thread_note'));
    // 0.16 MW.1105: the round nut's outside diameter and the hammer-head bolt's head sizes (empty: the starting values of the size)
    const ownField = (key, name) => el('input', { type: 'number', className: 'pc-input', id: 'pc-std-' + key, min: '0', step: '0.1', dataset: { stdOwn: key } });
    const ownBox = { D: ownField('D'), hl: ownField('hl'), hw: ownField('hw'), hk: ownField('hk') };
    const ownLabel = (key, text) => el('label', { htmlFor: 'pc-std-' + key, dataset: { stdOwnLabel: key } }, t(text));
    const ownLabels = { D: ownLabel('D', 'std.roundnut.od'), hl: ownLabel('hl', 'std.hammer.hl'), hw: ownLabel('hw', 'std.hammer.hw'), hk: ownLabel('hk', 'std.hammer.hk') };
    const ownNote = el('p', { className: 'pc-muted', dataset: { stdOwnNote: '' } });
    const ownKeys = () => fam.value === 'round-nut' ? ['D'] : fam.value === 'hammer-bolt' ? ['hl', 'hw', 'hk'] : [];
    const ownSet = () => { const k = ownKeys(); for (const key of Object.keys(ownBox)) { ownBox[key].hidden = ownLabels[key].hidden = !k.includes(key); } ownNote.hidden = !k.length; ownNote.textContent = fam.value === 'round-nut' ? t('std.roundnut.note') : fam.value === 'hammer-bolt' ? t('std.hammer.note') : ''; };
    const ownHints = () => {   // the field shows the size's starting value as its hint
      const row = SP.templateValues(fam.value, size.value) || {};
      for (const key of ownKeys()) { ownBox[key].placeholder = String(row[key] ?? ''); ownBox[key].value = ''; }
    };
    const ownTyped = () => Object.fromEntries(ownKeys().filter((k) => ownBox[k].value.trim() !== '').map((k) => [k, Number(ownBox[k].value)]));
    const note = el('p', { className: 'pc-muted', dataset: { stdNote: '' } });
    const lengths = () => {
      const list = SP.templateLengths(fam.value, size.value), was = Number(length.value);
      const usual = SP.makeTemplate(fam.value, size.value).params?.vars.find((v) => v.name === 'l');
      length.replaceChildren(...list.map((x) => el('option', { value: String(x.length) }, x.name)));
      const pick = list.find((x) => Math.abs(x.length - was) < 1e-6) || list.find((x) => usual && Math.abs(x.length - Number(usual.expr)) < 1e-3) || list[0];
      if (pick) length.value = String(pick.length);
    };
    const show = () => {
      const kind = SP.THREADABLE[fam.value], on = !!kind && thread.checked;
      const threaded = th.options(fam.value).family !== undefined;   // 0.16 MW.1171
      note.textContent = t(threaded ? 'std.threaded.own' : fam.value === 'rivet-nut' ? 'app.std.note_rivet' : 'app.std.note');   // 0.15 MW.734: whose sizes these are
      th.show(fam.value, size.value, thread.checked);
      threadRow.hidden = !kind;
      lengthLabel.hidden = length.hidden = !(on && kind === 'screw' && !threaded);
      clearLabel.hidden = clearance.hidden = threadNote.hidden = !on;
      // with the length chosen below, the size list names the thread alone
      const names = threaded ? [] : SP.templateSizes(fam.value);
      if (!threaded) [...size.options].forEach((o, i) => { o.textContent = on && kind === 'screw' ? names[i].name.split(' × ')[0] : names[i].name; });
      if (kind === 'screw' && !threaded) lengths();
      ownSet();
    };
    // 0.16 MW.1117: the gallery of cards drives the family list (the two mirror each other); its pictures are built one at a time off the open part
    const GAL = await import('./stdparts-gallery.js');
    const gallery = GAL.galleryOf({ el, t, SP, value: fam.value, picture: mc.buildPart ? (id) => GAL.pictureOf(SP, id, mc.buildPart, P) : null,
      onPick: (id) => { if (fam.value !== id) { fam.value = id; fam.dispatchEvent(new Event('change')); } } });
    fam.addEventListener('change', () => { gallery.set(fam.value); fill(); show(); ownHints(); });
    size.addEventListener('change', () => { show(); ownHints(); });
    thread.addEventListener('change', show);
    if (screw) { thread.checked = screw.thread === 'modelled'; if (screw.thread === 'modelled') clearance.value = String(screw.clearance); }
    fill();
    if (screw && [...size.options].some((o) => o.value === screw.size)) size.value = screw.size;
    show();
    ownHints();
    const body = el('div', { className: 'pc-std' },
      gallery.root,
      el('label', { htmlFor: 'pc-std-fam', className: 'pc-std-famlabel' }, t('std.gallery.family')), fam,
      th.nodes.slice(0, 2), el('label', { htmlFor: 'pc-std-size' }, t('app.std.size')), size, th.nodes.slice(2),
      threadRow, lengthLabel, length, clearLabel, clearance, threadNote,
      ...Object.keys(ownBox).flatMap((k) => [ownLabels[k], ownBox[k]]), ownNote,
      note);
    const ch = await ask({ title: t('app.std.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['open', t('app.std.open'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    gallery.stop();
    if (ch !== 'open') return;
    const modelled = !!SP.THREADABLE[fam.value] && thread.checked;
    const gap = clearance.value.trim() === '' ? NaN : Number(clearance.value);
    if (modelled && !SP.goodClearance(gap)) { status(t('asm.fasten.block.clearance', { max: SP.MAX_CLEARANCE })); return; }
    if (SP.THREADABLE[fam.value]) stdKept.thread = thread.checked;
    if (modelled) stdKept.clearance = gap;
    const typed = { ...ownTyped(), ...th.options(fam.value) }, problem = SP.ownProblem(fam.value, size.value, modelled ? { ...typed, thread: 'modelled' } : typed);   // 0.16 MW.1171
    if (problem) { status(problem.error, true); await ask({ title: t('app.std.title'), text: problem.error, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] }); return; }   // 0.16 MW.1105: refused in words
    const made = SP.makeTemplate(fam.value, size.value, { ...typed, ...(modelled ? { thread: 'modelled', clearance: gap, length: typed.length || Number(length.value) || null } : {}) });
    await openText(P.toJSON(made), made.name);
    ST.dirty = true;   // a new part, not a file on disk yet
    status(made.configs ? t('app.std.opened', { name: made.name, size: made.configs.active }) : t('app.std.opened_thread', { name: made.name, size: SP.templateSizes(fam.value, typed).find((z) => z.size === size.value)?.name.split(' × ')[0] ?? size.value }));
  }

  /** A cadcraft-sw-export file (CadCraftExport.swb run in SolidWorks): rebuilt by swimport.js in the exact kernel's worker, then opened
   *  the way any part file is (openText), so the file in front waits in its own tab. */
  async function openSwExport(text, name) {
    if (ST.opening) swExports.add(ST.opening);
    if (exactOff()) { status(t('kernel.not_built', { what: t('kernel.what.sw_open') }), true); return; }
    if (exact.state !== 'ready') {
      ui.busy.hidden = false; ui.busyText.textContent = t('app.sw.loading_exact');
      try { await exact.start(); } catch (err) { status(t('app.sw.open_needs_exact', { error: err.message })); return; } finally { ui.busy.hidden = true; }
    }
    status(t('app.sw.rebuilding', { name }), true);
    let r;
    try { r = await exact.call('swImport', { json: text }); } catch (err) { status(err.message); await refuseFile(ST.opening); await ask({ log: 'error', title: t('app.file.cannot_open', { name }), text: err.message, buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] }); return; }
    await built();   // the kernel may have just started and be building the part in front, which cannot go to its tab until then
    const was = docs;
    await openText(JSON.stringify(r.part), name);
    if (docs === was) return;   // refused, in words: the part in front is as it was
    ST.saveTarget = null; ST.dirty = true;   // a new part, not yet a file of its own
    noteChange(); renderAll();
    status(t('app.sw.opened_status', { report: r.report.lines[0] }), true);
    await ask({ title: t('app.sw.opened_title', { name }), text: r.report.lines.join(' '), buttons: [['cancel', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  }

  ui.file.addEventListener('change', async () => { const all = [...ui.file.files]; ui.file.value = ''; if (all.length > 1) openList(all); else if (all[0]) openFile(all[0]); });
  // 2026-11-12: the start card's "Try a sample file" button (and the same entry in the command palette): opens a small bracket through the normal open path
  async function openSample() {
    try {
      if (!(await confirmDiscard())) return;
      const r = await fetch(new URL('./samples/sample-bracket.partcraft.json', import.meta.url));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      await openText(await r.text(), 'sample-bracket.partcraft.json');
    } catch (err) { status(t('app.sample.noload', { why: err && err.message ? err.message : String(err) })); }
  }
  document.querySelector('[data-hint-sample]')?.addEventListener('click', openSample);
  // i18n-ignore: CSS, selector, class name or search keywords: no words a person reads (words-11)
  { const regSample = () => window.ccPalette?.register?.([{ id: 'partcraft-sample', label: t('ui.hint.trysample'), group: 'file', keywords: 'sample example demo try', run: openSample }]); if (window.ccPalette) regSample(); else window.addEventListener('load', regSample); }
  async function openFile(f) {
    ST.opening = f;   // the file being opened, for the refusals below (openText, the assembly reader)
    keepOriginal(f);   // 0.14 CVT.1: Export > Original file, unchanged
    const logged = globalThis.ccAboutLog?.openStep?.(f?.name, f?.size);   // MW.1481: Help > Activity log
    try { await openFileKind(f); } finally { ST.opening = null; logged?.end(); }
  }
  const refuseFile = async (f) => { try { await fileHost.recent.refused(f); } catch { /* the list stays */ } };   // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused)
  ST.engineOpen = async (f, o) => (await import('./engine-import.js')).openWithEngine({ ui, importMesh }, f, o);   // 0.13 CVT.1: the conversion engine (IGES, USD, Fusion, Inventor, ...; fallback for STEP and .3dm)
  ST.refuseOpen = refuseFile;   // for openText / the assembly reader (partcraft.js, assembly-ui.js) and the format readers
  async function openFileKind(f) {
    if (/\.(step|stp)$/i.test(f.name) || (/\.p21$/i.test(f.name) && ST.addons?.importerFor?.(f.name))) { await importStep(f); return; }   // 0.12: STEP is asked of an add-on importer first, inside importStep (a .p21 file only when an add-on reads it)
    if (/\.(brep|brp)$/i.test(f.name)) { await importMesh(f, { brep: true }); return; }   // 0.13 MW.3: OpenCASCADE's text B-rep, read by brep-file/read.js (no add-on is asked: the format is read in the app)
    if (/\.(zip|kicad_pro)$/i.test(f.name) && await (await import('./kicad-project-ui.js')).openProjectFile({ ...mc, fileHost }, f)) return;   // MW.1423: a board project in a zip, or its project file
    try { if (await ST.addons?.openFromAddon(f)) return; } catch (e) { status(t('app.file.addon_failed', { name: f.name, error: e && e.message ? e.message : String(e) })); return; }   // an add-on's importer
    if (/\.dwg$/i.test(f.name) || /\.dxf$/i.test(f.name)) {   // MW.587: a DWG, or a DXF that holds 3D content: solids as bodies, blocks as parts (dwg3d-ui.js)
      if (await (await import('./dwg3d-ui.js')).openDrawing3d({ ST, ui, status, ask, openText, download, importDxf: (x, r) => mc.importDxf(x, r) }, f)) return;
    }
    if (/\.dxf$/i.test(f.name)) { await mc.importDxf(f); return; }   // DC.125: a DXF opens as a sketch in the open part
    if (/\.(sc|solidcraft)$/i.test(f.name)) {   // ORS4.46: a .sc or .solidcraft design, from its saved solids (sc-ui.js, loaded on first use)
      await (await import('./sc-ui.js')).openScFile({ ST, ui, status, ask, ready, openText, download, rebuild, renderAll, closeAssembly, exitSketch }, f);
      return;
    }
    if (/\.fcstd$/i.test(f.name)) {   // ORS4.5: an .FCStd opens as a new part (fcstd-ui.js, loaded on first use)
      if (f.size > 300 * 1024 * 1024) { status(t('ccfc.err.too_big', { mb: 300 })); await refuseFile(f); return; }
      await (await import('./fcstd-ui.js')).openFcstdFile({ ST, ui, status, ask, ready, openText, download }, f);
      return;
    }
    if (/\.(sldprt|sldasm)$/i.test(f.name)) {   // ORS4.17: a part or assembly file read natively (sldprt-ui.js, loaded on first use)
      if (f.size > 400 * 1024 * 1024) { status(t('ccsw.err.too_big')); await refuseFile(f); return; }
      await (await import('./sldprt-ui.js')).openSwFile({ ST, ui, status, ask, ready, openText, download, fileHost }, f);
      return;
    }
    if (/\.(stl|obj|ply|3mf)$/i.test(f.name)) { await importMesh(f); return; }
    if (/\.(nas|bdf|dat)$/i.test(f.name)) { await importMesh(f, { nas: true }); return; }   // NASTRAN bulk data (nas-part.js)
    if (/\.kicad_pcb$/i.test(f.name)) { await importKicadBoard(f); return; }   // 0.8 SU.897: a KiCad board, parts as boxes (kicad.js)
    if (/\.3dm$/i.test(f.name)) { await importMesh(f, { threedm: true }); return; }   // 0.7 SU.810: a .3dm's meshes and surfaces as one body (mesh3dm.js)
    if (engineKind(f.name) === 'primary') { await ST.engineOpen(f); return; }   // 0.13 CVT.1: IGES, USD, Fusion, Inventor, CATIA, NX, Creo, ACIS and more: the conversion engine (engine-import.js)
    // 0.11 PERF.20: a part never needs more than a megabyte or two; an assembly lists up to 50,000 placed parts (about 400 MB), more than that is the model's own cap, said by readAssembly
    const asmFile = /\.partcraft-asm\.json$/i.test(f.name);
    if (f.size > (asmFile ? 400 : 50) * 1024 * 1024) { status(t(asmFile ? 'app.file.too_big_asm' : 'app.file.too_big')); await refuseFile(f); return; }
    if (!/\.json$/i.test(f.name)) { status(t('app.file.unknown_kind', { name: f.name })); await refuseFile(f); return; }   // Owner 2026-11-28: a file this app could not open leaves Recent files (host.recent.refused)
    await openOwn(f);
  }
  /** 0.16: our own part or assembly file under the shared card: Stop works while the file is read; replacing the part cannot be stopped. */
  async function openOwn(f) {
    const large = (f.size || 0) > 4 * 1048576;   // a large file's parse holds the page: the card goes up first
    try {
      await busy({ title: t('app.open.h', { name: f.name }), detail: f.size ? (f.size / 1048576).toFixed(1) + ' MB' : '', delayMs: large ? 0 : (f.size || 0) < 1048576 ? 1500 : 300 }, async (job) => {
        job.stage(t('app.open.reading'));
        if (large) await painted();
        const raw = await orStopped(job, f.bytes ? f.bytes() : f.arrayBuffer().then((b) => new Uint8Array(b)));
        const changed = await changedNotice(raw, f.name), text = new TextDecoder().decode(raw);   // MW.1726
        await painted();   // a Stop pressed in this last moment still counts
        throwIfStopped(job);
        job.canStop(false);
        job.stage(t('app.open.replacing'));
        if (large) await painted();
        await openText(text, f.name);
        if (changed) built().then(() => status(changed, true));   // MW.1726: said once the rebuild's own lines are done; the file is open as it is
      });
    } catch (err) {
      if (!err || !err.openStopped) throw err;
      status(t('app.open.stopped', { name: f.name }), true);
    }
  }

  const stage = $('[data-stage]');
  ST.dragDepth = 0;
  stage.addEventListener('dragenter', (e) => { if (e.dataTransfer?.types.includes('Files')) { ST.dragDepth++; ui.drop.hidden = false; e.preventDefault(); } });
  stage.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  stage.addEventListener('dragleave', () => { ST.dragDepth = Math.max(0, ST.dragDepth - 1); if (!ST.dragDepth) ui.drop.hidden = true; });
  stage.addEventListener('drop', async (e) => {
    e.preventDefault(); ST.dragDepth = 0; ui.drop.hidden = true;
    const all = [...(e.dataTransfer?.files || [])];
    // MW.1423: a dropped folder, or several files with a board among them, is a board project (the entries must be taken now, before any wait)
    const entries = [...(e.dataTransfer?.items || [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
    if (entries.some((x) => x.isDirectory) || (all.length > 1 && all.some((x) => /\.kicad_p(cb|ro)$/i.test(x.name)))) {
      if (await (await import('./kicad-project-ui.js')).openDropped(mc, entries, all)) return;
    }
    if (ST.stepBatch?.accepts(all)) { ST.stepBatch.dropped(all); return; }   // SU.615: two or more STEP files (or zips) dropped: the batch dialog
    if (all.length > 1) { openList(all); return; }   // MW.1556: each in its own tab
    const f = all[0];
    if (f && ST.mode === 'assembly' && await ST.fasten?.dropFile(f, { clientX: e.clientX, clientY: e.clientY })) return;   // ORS4.16: a part that remembers how it mates snaps where it is dropped
    if (f && (await confirmDiscard())) openFile(f);
  });

  // Leaving by a link on the page asks in the page; the browser's own "Leave site?" is left for what no page can
  // catch (closing the tab, reloading, typing an address). After "save first", wait for the download to start.
  ST.leaving = false;

  // Autosave and crash recovery (0.4 item 1.2; the shell's app-autosave.js): the open part, or the open assembly, is one
  // document. Every undoable edit goes through hist / asmHist.push (and undo/redo), so those mark it changed; a copy is written a
  // moment later. Saving, New, Open and closing clear `dirty` / `asmDirty`, and the watcher below then drops the copy.
  const autosave = new Autosave({ app: 'partcraft', onSaved: () => ST.usage?.saved() });   // MW.1593: the storage figure is asked again
  // MW.1212 (lab): the open part or assembly for About > Report a problem's "Attach a copy of the open file": the text Save writes now, built only at Send
  window.ccAboutFile = {
    name: () => (ST.mode === 'assembly' && ST.asm ? (ST.asm.name || 'assembly') + '.partcraft-asm.json' : fileBase() + '.partcraft.json'),   // i18n-ignore: a file name
    size: () => null,
    bytes: () => new Blob([ST.dfile ? ST.drawfile.snapshotText() : ST.mode === 'assembly' && ST.asm ? A.toJSON(ST.asm) : P.toJSON(ST.part)], { type: 'application/json' }),   // MW.1433
  };
  ST.autosave = autosave;   // MW.1209: a parked tab keeps a recovery copy of its own (part-tabs-ctl.js)
  const asmShown = () => !!ST.asm && !ST.editPartOf && !ST.dfile;
  // MW.1433: an open drawing file has a recovery copy of its own (never the assembly behind it)
  const ddoc = autosave.doc({ id: 'dfile', name: 'drawing', snapshot: async () => (ST.dfile ? { data: { kind: 'drawing', text: ST.drawfile.snapshotText() }, meta: { docKind: 'drawing', name: ST.dfile.doc.name + '.partcraft-drawing.json' } } : null) });
  // 0.10 PERF.24: the first copy is the whole document, then only the chunks each edit changed (lib/history); the history that is followed is the shown document's
  const adoc = autosave.doc({ id: 'open', name: fileBase(), journal: followJournal(() => (asmShown()
    ? asmHist.journal(() => ST.asm, () => ({ docKind: 'assembly', name: (ST.asm.name || 'assembly') + '.partcraft-asm.json' }))
    : hist.journal(() => ST.part, () => ({ docKind: 'part', name: fileBase() + '.partcraft.json' })))) });
  ST.copyPending = false;
  const noteChange = () => {
    if (!(ST.dirty || ST.asmDirty)) return;
    if (ST.dfile) { ddoc.rename(ST.dfile.doc.name); ddoc.changed(); ST.copyPending = true; return; }   // MW.1433
    adoc.rename(asmShown() ? ST.asm.name || 'assembly' : fileBase());
    adoc.changed(); ST.copyPending = true;
  };
  for (const h of [hist, asmHist]) { const push = h.push.bind(h); h.push = (...a) => { const r = push(...a); queueMicrotask(noteChange); return r; }; }
  /** The recovery copy of a file that was closed goes now. Called where "Discard changes" is carried out: the watcher below looks only now
   *  and then (far less often in a page behind another window), and a page reloaded before that offered the discarded part again.
   *  An unsaved part that was behind a closed assembly is still open: its copy takes the place of the assembly's. */
  ST.dropCopy = () => {
    ddoc.clean();
    if (ST.dirty || ST.asmDirty) { noteChange(); autosave.flush().catch(() => {}); return; }
    adoc.clean(); ST.copyPending = false;
  };
  setInterval(() => { if (ST.copyPending && !ST.dirty && !ST.asmDirty) ST.dropCopy(); }, 1500);
  ready.then(() => autosave.offer({
    onRecover: async (rec) => {
      const d = rec.data;
      const chunks = d && d.kind === 'chunks';   // 0.10: a base and its changes
      const docKind = chunks ? rec.meta?.docKind : d?.kind;
      let text = d?.text;
      if (chunks) { const doc = recoverState(rec, P.HISTORY_SPEC); text = docKind === 'assembly' ? A.toJSON(doc) : P.toJSON(doc); }
      if (typeof text !== 'string') throw new Error('This copy is empty.');   // i18n-ignore: shown by the shell's dialog for a damaged copy
      await openText(text, rec.meta?.name || rec.name || t('app.file.recovered'));
      if (docKind === 'assembly' || docKind === 'drawing') ST.asmDirty = true; else ST.dirty = true;   // recovered work is not saved to a file yet
      noteChange(); renderAll();
    },
  }));

  window.addEventListener('beforeunload', (e) => { if ((ST.dirty || ST.asmDirty || ST.tabs?.anyParkedDirty()) && !ST.leaving) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('click', async (e) => {
    const a = e.target.closest?.('a[href]');
    if (!a || !(ST.dirty || ST.asmDirty || ST.tabs?.anyParkedDirty()) || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || a.hasAttribute('download') || (a.target && a.target !== '_self')) return;
    const url = new URL(a.href, location.href);
    if (!/^https?:$/.test(url.protocol) || (url.hash && url.href.split('#')[0] === location.href.split('#')[0])) return;
    e.preventDefault();
    if (ST.tabs) ST.tabs.closing = true;
    try { if (!(await confirmDiscard())) return; if (ST.tabs && !(await ST.tabs.confirmLeave())) return; } finally { if (ST.tabs) ST.tabs.closing = false; }
    if (ST.asmDirty) {
      const ch = await ask({ title: t('app.asm.unsaved_title'), text: t('app.asm.unsaved_text', { name: ST.asm.name }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['discard', t('app.asm.discard'), 'pc-btn btn-line btn-danger btn-xs-cc'], ['save', t('app.btn.save_first'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (ch === 'cancel') return;
      if (ch === 'save') saveAssembly();
    }
    ST.leaving = true;
    setTimeout(() => location.assign(url.href), ST.dirty || ST.asmDirty ? 0 : 800);
  });

  /** Nested sheets to G-code (0.8 SU.1035 step 4b, fab-08's cam-sheets-ui.js): a program per sheet of a nested DXF through the posts of
   *  this part's Manufacture study (its own posts and the post last chosen), else the built-in ones. */
  async function openSheets() {
    const SU = await import('./cam-sheets-ui.js');
    const mfg = () => ST.part?.studies?.manufacture || null;
    await SU.openSheets({ ask, el, btn, status, download, fileBase,
      posts: () => (mfg()?.posts || []), post: () => mfg()?.setup?.machine?.post });
  }

  /** SU.934 / SU.929 step 5 (print-export.js): the part's mesh scaled for printing, or cut into pieces for the bed (a zip). Actions on the export,
   *  not features: the mesh kernel holds one body (engineer.md § Inbox). */
  async function printExport(cmd) {
    if (ST.mode === 'assembly') { status(t('pexp.part_only'), true); return; }
    await built();
    const PX = await import('./print-export.js');
    const B = await import('./bodies.js'), refs = ST.regen?.mesh ? B.exportBodies(ST.part, ST.regen, { hidden: false }) : null;   // 0.14 MW.248: reference bodies are not printed
    if (refs?.none) { status(t('refbody.nothing'), true); return null; }
    const note = refs?.reference ? ' ' + t('refbody.left_out', { n: refs.reference }) : refs?.unsplit ? ' ' + t('refbody.unsplit') : '';
    const ctx = { ask, el, status: (words, keep) => status(note && words ? words + note : words, keep), download, mesh: () => refs?.mesh, name: fileBase, manifold: ST.M, clearance: () => ST.part?.printClearance, see: ST.splitSee,
      // cosmetic threads cut in the file only: the choice as a dialog row, and the mesh to write for it (null = canceled or not possible, said)
      threads: { row: () => ST.threadExport.row(), mesh: async (choice) => {
        const src = await ST.threadExport.source(choice);
        return src && { mesh: src.cut ? B.exportBodies(src.part, src.regen, { hidden: false }).mesh : refs?.mesh, note: src.note };
      } } };
    // 0.16 MW.1426: Split by color (color-split-pc.js): one solid per face color, as files or as bodies of the part
    if (cmd === 'export-colorsplit') return (await import('./color-split-pc.js')).openColorSplit({ ...ctx, threads: ctx.threads, t, part: () => ST.part, regen: () => ST.regen, commit, commitView, settings: mc.settings });
    return cmd === 'export-scaled' ? PX.openScaleDialog(ctx) : PX.openSplitDialog(ctx);
  }

  /** Laser program (0.7 SU.772, laser-ui.js on make-07's panel): the flat patterns of this part's or the assembly's sheet metal
   *  parts (sheet-unfold.js) and/or outlines from a DXF; the settings are saved in the file (`laser`). */
  async function openLaser() {
    const LU = await import('./laser-ui.js');
    const flats = [], why = [];
    const isSheet = (pt) => (pt?.features || []).some((f) => SHEET_TYPES.has(f.type));
    const unfold = async (pt, name) => {
      try {
        if (ST.useExact) flats.push(await exact.call('sheetFlat', { part: pt }));
        else { const own = structuredClone(pt); flats.push(flatFromRegen(own, regenerate(own, ST.M, { checkpoints: false }))); }   // ORS4.3
      } catch (e) { why.push(name + ': ' + e.message); }
    };
    if (ST.mode === 'assembly' && ST.asm) { for (const [pid, entry] of Object.entries(ST.asm.parts)) if (ST.asm.instances.some((i) => i.part === pid) && isSheet(entry.part)) await unfold(entry.part, entry.name || pid); }
    else if (isSheet(ST.part)) await unfold(ST.part, ST.part.name || fileBase());
    if (why.length) status(why.join(' '), true);
    const holder = () => (ST.mode === 'assembly' && ST.asm ? ST.asm : ST.part);
    await LU.openLaser({ ask, el, btn, status, download, fileBase,
      getJob: () => holder()?.laser || null,
      parts: () => (ST.mode === 'assembly' && ST.asm ? Object.entries(ST.asm.parts).map(([id, e]) => ({ id: id + ':', name: e.name || id, part: e.part })) : [{ id: '', name: '', part: ST.part }]),   // MW.383: sketches with text
      listKey: () => holder(),
      setJob: (label, next) => { const h = holder(); if (!h) return; (h === ST.asm ? asmHist : hist).push(h, label); h.laser = next; if (h === ST.asm) ST.asmDirty = true; else ST.dirty = true; },
      confirm: async (text) => (await ask({ title: t('pclaser.title'), text, buttons: [['ok', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary'], ['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']] })) === 'ok' }, flats);
  }

  ui.gl.tabIndex = 0; ui.sk.tabIndex = 0;

  return { fileHost, openList, openFromHost, openWithoutPoints, openVault, savePart, saveOlder, newPart, openStandardPart, openPartFromCode: openPartFromCodeCmd, openSwExport, noteChange, openSheets, printExport, openLaser };
}
