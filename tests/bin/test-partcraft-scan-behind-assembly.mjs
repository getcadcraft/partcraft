#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-scan-behind-assembly.mjs — with an assembly in front, nothing of a scan in a part's tab is on screen. A mesh kept "as a
 * scan to model from" gets a tab of its own; when that tab was closed (or left) and an assembly came to the front, the scan was still drawn
 * over the assembly, Fit still framed it, and the card "Place a scan" (or its open panel) was still there, for a file that was closed.
 * A move that was typed there and not kept with OK stays in no file: not in the part left behind, not in an assembly's copy of it.
 * The drop (files-ui.js), the import (drawing-export-ui.js), the tabs (part-tabs-ctl.js), Place a scan (import-place-ui.js) are the app's own,
 * and so are opening, closing and drawing the panels, read from partcraft.js and assembly-ui.js; the page, the view, the kernel and the
 * person's answers are stand-ins.
 *   node bin/test-partcraft-scan-behind-assembly.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(REPO, 'public_html/assets/apps/partcraft/dev');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, what, detail = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok    ' + what); } else { fail++; console.log('  FAIL  ' + what + (detail ? ' — ' + detail : '')); } };
const done = () => { console.log(`partcraft scan behind an assembly: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };   // the app's timers would keep Node waiting
process.on('uncaughtException', (e) => { ok(false, 'uncaught error', String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); done(); });
process.on('unhandledRejection', (e) => { ok(false, 'unhandled rejection', String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); done(); });

// ---- a stand-in for the page: just enough of an element for these modules to mount ----
class El {
  constructor(tag = 'div') { Object.assign(this, { nodeType: 1, tagName: tag, children: [], dataset: {}, style: {}, attrs: {}, listeners: {}, hidden: false, parentElement: null }); this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false }; }
  set textContent(x) { this.text = String(x); this.children = []; }
  get textContent() { return this.text || ''; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(k, f) { (this.listeners[k] ||= []).push(f); }
  removeEventListener() {}
  append(...c) { for (const x of c) if (x instanceof El) x.parentElement = this; this.children.push(...c); }
  appendChild(c) { this.append(c); return c; }
  prepend(...c) { this.children.unshift(...c); }
  replaceChildren(...c) { this.children = []; this.append(...c); }
  remove() { const l = this.parentElement?.children, i = l ? l.indexOf(this) : -1; if (i >= 0) l.splice(i, 1); this.parentElement = null; }
  find(p) { if (p(this)) return this; for (const c of this.children) { const h = c instanceof El && c.find(p); if (h) return h; } return null; }
  focus() {}
  blur() {}
  querySelector() { return null; }
  querySelectorAll() { return []; }
  closest() { return null; }
  contains() { return false; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
const page = new El('html');
const store = new Map();
Object.assign(globalThis, {
  window: globalThis,
  document: Object.assign(page, { body: new El('body'), documentElement: new El('html'), createElement: (t) => new El(t), createElementNS: (n, t) => new El(t), createTextNode: (t) => ({ nodeType: 3, textContent: String(t) }), getElementById: () => null, activeElement: null }),
  location: { href: 'http://localhost/', search: '', hash: '', pathname: '/' },
  localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true,
});
globalThis.self = globalThis.top = globalThis;   // the page is not inside another program's window: tabs are on

// 'three' is an import map entry on the page
const VENDOR = pathToFileURL(path.join(REPO, 'public_html/assets/vendor/three/current/')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { return next(s === 'three' ? '${VENDOR}three.module.js' : s.startsWith('three/addons/') ? '${VENDOR}addons/' + s.slice(13) : s, c); }`));
const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
const THREE = await import(VENDOR + 'three.module.js');
const P = await load('part.js');
const A = await load('assembly.js');
const { el } = await load('ui-util.js');
const { referenceImports } = await load('refimport.js');
const { mountDrawingSheet } = await load('drawing-sheet-ui.js');
const { mountFiles } = await load('files-ui.js');
const { mountPartTabsCtl } = await load('part-tabs-ctl.js');
const { mountImportPlace } = await load('import-place-ui.js');

/** Whatever the test does not care about: called, read or set, it does nothing. */
const nothing = new Proxy(function () {}, { get: (f, k) => (k === 'then' ? undefined : k === Symbol.iterator ? () => [][Symbol.iterator]() : k === Symbol.toPrimitive ? () => '' : nothing), set: () => true, apply: () => nothing });
/** A function inside a module's own mount function, by its text. It finds its names in `names`; one that is not there is `nothing`. */
function inner(file, name, names) {
  const m = new RegExp('\\n  ((?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\})\\r?\\n').exec(fs.readFileSync(path.join(APP, file), 'utf8'));
  if (!m) throw new Error(name + ' is not in ' + file);
  const scope = new Proxy(names, { has: (o, k) => k in o || !(k in globalThis), get: (o, k) => (k === Symbol.unscopables ? undefined : k in o ? o[k] : nothing) });
  return new Function('names', `with (names) { return ${m[1]} }`)(scope);
}

// ---- the app, wired as partcraft.js wires it ----
function app() {
  const stage = new El(), gl = new El('canvas'), nav = new El('nav');
  gl.parentElement = stage;
  const ui = { gl, sk: new El('canvas'), sheet: new El(), file: new El('input'), drop: new El(), busy: new El(), busyText: new El(), status: new El(), hint: new El() };
  const hist = new P.History(), asmHist = new P.History(), answers = [], t = (k) => k, status = () => {};
  const view = { canvas: gl, controls: {}, prefs: {}, size: 100, overlays: new Map(), extraBox: null, camState: () => null, view() {}, setHighlight() {}, setPlanesVisible() {}, renderNow() {}, token: (name, plain) => plain,
    setOverlay(k, o) { if (o) this.overlays.set(k, o); else this.overlays.delete(k); }, setExtraBounds(b) { this.extraBox = b ? new THREE.Box3(new THREE.Vector3(...b.min), new THREE.Vector3(...b.max)) : null; } };
  const ST = { M: {}, part: P.newPart(), asm: null, asmBuilds: new Map(), mode: 'model', dirty: false, asmDirty: false, sel: null, view, regen: null, newDesign: { start: (p) => p, toggles() {} }, policy: { refresh: async () => {} }, asmTools: nothing, measure: nothing };
  const ask = async () => answers.shift() ?? 'cancel';
  const names = { ST, ui, t, status, ask, hist, asmHist, P, A, THREE, referenceImports, refImportOverlays: new Set(), bornNow: (x) => x, notInDesign: () => false, built: async () => {}, CFG: { canPick: () => false, followEdit: () => ({}) }, wantsTakeOut: () => false, sameSolid: () => false, onAddon: () => false, instById: (id) => ST.asm.instances.find((i) => i.id === id), UL: { offerOpen: () => false }, DF: { isDrawingText: () => false } };
  names.rebuild = () => { if (ST.mode === 'assembly') return; ST.regen = { results: new Map(), stats: { volume: 0 }, mesh: {} }; view.setExtraBounds(null); names.showReferenceImports(); };   // what a finished build of a part leaves (applyRegen)
  for (const f of ['showReferenceImports', 'renderAll', 'openText', 'confirmDiscard']) names[f] = inner('partcraft.js', f, names);
  for (const f of ['enterAssembly', 'openAssemblyText', 'asmEditPart', 'backToAssembly', 'closeAssembly']) names[f] = inner('assembly-ui.js', f, names);
  names.rebuild();
  const { rebuild, renderAll, openText, confirmDiscard, closeAssembly, built } = names, idle = () => {};
  const commit = (label, fn) => { ST.scanPlace.cancel(); hist.push(ST.part, label); const r = fn(); ST.dirty = true; rebuild(); renderAll(); return r; };
  ST.scanPlace = mountImportPlace({ ST, el, stage, status, commit, rebuild, renderAll, showReferenceImports: names.showReferenceImports, selectFeature: (id) => { ST.sel = { kind: 'feature', id }; renderAll(); }, editable: () => ST.mode === 'model' });
  const exact = { state: 'off', call: async () => ({}), start: async () => {}, stop() {} };
  const ctx = { ST, ui, hist, asmHist, editor: {}, settings: {}, status, exact, exactOff: () => true, built, commit, endPick: idle, exitSketch: idle, renderAll, renderProps: idle, updateTools: idle, confirmDiscard, ask, f3: String, commitAsm: idle, scanOffer: (id) => ST.scanPlace.offer(id) };
  const drawing = mountDrawingSheet(ctx);
  const files = mountFiles({ ...ctx, $: () => stage, ready: new Promise(() => {}), rebuild, btn: () => new El('button'), syncPlanes: idle, closeAssembly, saveAssembly: idle, leaveDrawing: drawing.leaveDrawing, importStep: drawing.importStep, importMesh: drawing.importMesh, importKicadBoard: drawing.importKicadBoard, download: idle, fileBase: () => ST.part.name, openText });
  mountPartTabsCtl({ ST, ui, root: { querySelector: (q) => (q === '[data-ptabs]' ? nav : null) }, hist, asmHist, t, status, ask, closeAssembly, backToAssembly: idle, exitSketch: idle, endPick: idle, leaveDrawing: idle, openText, newPart: files.newPart, fileBase: () => ST.part.name, renderAll, confirmDiscard, asmBuilt: async () => {} });
  const card = () => stage.find((n) => n.dataset.scanOffer), panel = () => stage.find((n) => n.dataset.scanPanel);
  /** What is on screen: the file in front, the scans drawn in the view, whether Fit frames them, the card, the panel. */
  const seen = () => [ST.mode === 'assembly' ? ST.asm.name : ST.part.name, [...view.overlays.keys()].filter((k) => k.startsWith('refimport:')).length + ' drawn', view.extraBox && 'framed', card() && 'card', panel() && 'panel'].filter(Boolean).join(', ');
  /** A scan (an open, hilly sheet) dropped on the view and kept "as a scan to model from". Gives the id of its tab. */
  const dropScan = async () => {
    answers.push('scan');
    await stage.listeners.drop[0]({ preventDefault() {}, clientX: 0, clientY: 0, dataTransfer: { files: [new File([scan], 'hill.stl')], items: [], types: ['Files'] } });
    for (let i = 0; i < 1000 && !card(); i++) await new Promise((r) => setTimeout(r, 10));
    await new Promise((r) => setTimeout(r, 50));
    return ST.tabs.tabs.active;
  };
  const openAsm = async () => { await openText(A.toJSON(A.newAssembly('Rig')), 'Rig.partcraft-asm.json'); return ST.tabs.tabs.active; };
  const openOther = () => openText(P.toJSON(Object.assign(P.newPart(), { name: 'Other' })), 'Other.partcraft.json');
  /** The scan of the part in front, with Place a scan open on it and 30 typed for its move along X. */
  const typeMove = () => {
    const step = ST.part.features.find((f) => f.type === 'import');
    ST.scanPlace.start(step.id);
    const box = panel()?.find((n) => n.dataset.scanField === 'pc-scan-move-x');
    if (box) { box.value = '30'; for (const f of box.listeners.change) f(); }
    return step;
  };
  return { ST, hist, asmHist, answers, seen, dropScan, openAsm, openOther, typeMove, panel, renderAll, enterAssembly: names.enterAssembly, editPart: names.asmEditPart, backToAssembly: names.backToAssembly, closeAssembly, close: (id) => ST.tabs.close(id), to: (id) => ST.tabs.switchTo(id) };
}

const at = (i, j) => [i * 5, j * 5, 15 * Math.sin(i / 2) * Math.cos(j / 3) + 0.2 * i * i];
const tri = (...p) => ' facet normal 0 0 0\n  outer loop\n' + p.map((q) => '   vertex ' + q.join(' ') + '\n').join('') + '  endloop\n endfacet\n';
let scan = 'solid hill\n';
for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) scan += tri(at(i, j), at(i + 1, j), at(i + 1, j + 1)) + tri(at(i, j), at(i + 1, j + 1), at(i, j + 1));
scan += 'endsolid hill\n';

{ // the report: the scan's tab is discarded and the assembly comes to the front
  const a = app();
  await a.openAsm();
  const id = await a.dropScan();
  ok(a.ST.tabs.tabs.count === 2 && a.seen() === 'hill, 1 drawn, framed, card', 'a scan opened beside an assembly: a tab of its own, drawn, with the card', a.ST.tabs.tabs.count + ' ' + a.seen());
  a.renderAll();
  ok(a.seen() === 'hill, 1 drawn, framed, card', 'the card stays while its part is in front', a.seen());
  a.answers.push('discard');
  ok(await a.close(id) === true && a.seen() === 'Rig, 0 drawn', 'the scan\'s tab discarded: the assembly alone is on screen', a.seen());
}

{ // the tab is only left: the scan is there again when the person comes back
  const a = app(), rig = await a.openAsm(), id = await a.dropScan();
  await a.to(rig);
  ok(a.seen() === 'Rig, 0 drawn', 'the assembly\'s tab chosen: the assembly alone is on screen', a.seen());
  await a.to(id);
  ok(a.seen() === 'hill, 1 drawn, framed', 'back to the scan\'s tab: the scan is drawn and framed again', a.seen());
}

{ // Place a scan open with a move that is not kept yet
  const a = app(), rig = await a.openAsm(), id = await a.dropScan();
  const part = a.ST.part, steps = a.hist.undoStack.length, step = a.typeMove();
  ok(step.place?.t[0] === 30 && a.seen() === 'hill, 1 drawn, framed, panel', 'Place a scan open, moved by 30', JSON.stringify(step.place) + ' ' + a.seen());
  await a.to(rig);
  ok(a.seen() === 'Rig, 0 drawn' && !a.ST.scanPlace.active, 'the assembly\'s tab chosen: the panel is closed', a.seen());
  ok(!step.place, 'the assembly\'s tab chosen: the scan is put back', JSON.stringify(step.place));
  await a.to(id);
  ok(a.ST.part === part && a.hist.undoStack.length === steps && a.seen() === 'hill, 1 drawn, framed', 'back to the scan\'s tab: the part as it was, no step added', a.hist.undoStack.length + ' ' + a.seen());
}

{ // one file: an assembly started from the part that holds the scan, then closed
  const a = app();
  await a.dropScan();
  await a.enterAssembly();
  ok(a.ST.mode === 'assembly' && a.seen() === a.ST.asm.name + ', 0 drawn', 'an assembly started from the part: the scan and its card are not over it', a.seen());
  a.answers.push('discard');
  await a.closeAssembly();
  ok(a.seen() === 'hill, 1 drawn, framed', 'the assembly closed: the part shows its scan again', a.seen());
}

const scanIn = (asm) => Object.values(asm.parts)[0].part.features.find((f) => f.type === 'import');

{ // the same, with a move that is not kept yet: it is in neither file
  const a = app();
  await a.dropScan();
  const step = a.typeMove();
  await a.enterAssembly();
  ok(a.ST.mode === 'assembly' && !a.ST.scanPlace.active && !step.place && !scanIn(a.ST.asm).place, 'an assembly started with a move not kept: neither the part nor its copy has it', JSON.stringify([step.place, scanIn(a.ST.asm).place]));
}

{ // a part of an assembly, opened with Edit part
  const a = app();
  await a.dropScan();
  await a.enterAssembly();
  a.ST.asmSel = { kind: 'inst', id: a.ST.asm.instances[0].id };
  a.editPart();
  const step = a.typeMove(), steps = a.asmHist.undoStack.length;
  ok(a.ST.mode === 'model' && step.place?.t[0] === 30, 'Edit part: the scan moved by 30 in the panel', JSON.stringify(step.place));
  a.backToAssembly();
  ok(a.ST.mode === 'assembly' && !a.ST.scanPlace.active && !scanIn(a.ST.asm).place && a.asmHist.undoStack.length === steps, 'back to the assembly: its part is as it was, no step added', JSON.stringify(scanIn(a.ST.asm).place) + ' ' + a.asmHist.undoStack.length);
  a.editPart();
  a.typeMove();
  a.ST.scanPlace.ok();
  a.backToAssembly();
  ok(scanIn(a.ST.asm).place?.t[0] === 30 && a.asmHist.undoStack.length === steps + 1, 'the move kept with OK goes back with the part', JSON.stringify(scanIn(a.ST.asm).place) + ' ' + a.asmHist.undoStack.length);
}

{ // another part comes to the front
  const a = app(), id = await a.dropScan();
  a.typeMove();
  a.ST.scanPlace.ok();   // kept: 30
  const step = a.typeMove(), kept = JSON.stringify(step.place), box = a.panel().find((n) => n.dataset.scanField === 'pc-scan-move-y');
  box.value = '7'; for (const f of box.listeners.change) f();
  ok(step.place.t[0] === 30 && step.place.t[1] === 7, 'a kept move of 30, and 7 more typed', JSON.stringify(step.place));
  await a.openOther();
  ok(a.ST.part.name === 'Other' && !a.panel() && JSON.stringify(step.place) === kept, 'another part opened: the scan left behind is back at the kept move', JSON.stringify(step.place));
  await a.to(id || a.ST.tabs.tabs.list[0].id);
  ok(a.seen() === 'hill, 1 drawn, framed' && JSON.stringify(a.ST.part.features.find((f) => f.type === 'import').place) === kept, 'back to the scan: where it was kept', a.seen());
}

done();
