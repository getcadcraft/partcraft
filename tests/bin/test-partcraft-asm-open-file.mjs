#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-asm-open-file.mjs — a mesh or STEP file opened with an assembly in front never goes into a part that is not on screen.
 * The part behind an assembly's tab was still the part of the tab shown before it, with its undo steps: "Add to this part" in the box of
 * a dropped file put the body into that other tab's part, and Close assembly showed that part to be worked on. No word, no mark.
 * The drop handler and File > New (files-ui.js), the import (drawing-export-ui.js) and the tabs (part-tabs-ctl.js) are the app's own;
 * the page, the view, the kernel, the person's answers and the few lines that put an assembly on screen are stand-ins.
 *   node bin/test-partcraft-asm-open-file.mjs [--verbose]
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
const done = () => { console.log(`partcraft file opened with an assembly in front: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };   // the app's timers would keep Node waiting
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
  append(...c) { this.children.push(...c); }
  appendChild(c) { this.children.push(c); return c; }
  prepend(...c) { this.children.unshift(...c); }
  replaceChildren(...c) { this.children = c; }
  remove() {}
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
  document: Object.assign(page, { body: new El('body'), documentElement: new El('html'), createElement: (t) => new El(t), createElementNS: (n, t) => new El(t), createTextNode: (t) => ({ nodeType: 3, textContent: String(t) }), getElementById: () => null, activeElement: null, defaultView: globalThis }),
  location: { href: 'http://localhost/', search: '', hash: '', pathname: '/' },
  localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true,
});
globalThis.self = globalThis.top = globalThis;   // the page is not inside another program's window: tabs are on

// 'three' is an import map entry on the page
const THREE = pathToFileURL(path.join(REPO, 'public_html/assets/vendor/three/current/')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { return next(s === 'three' ? '${THREE}three.module.js' : s.startsWith('three/addons/') ? '${THREE}addons/' + s.slice(13) : s, c); }`));
const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
const P = await load('part.js');
const A = await load('assembly.js');
const { stepTree } = await load('step-tree.js');
const { mountDrawingSheet } = await load('drawing-sheet-ui.js');
const { mountFiles } = await load('files-ui.js');
const { mountPartTabsCtl } = await load('part-tabs-ctl.js');

// ---- the app, wired as partcraft.js wires it ----
function app({ embed = false } = {}) {
  location.search = embed ? '?embed=1' : '';   // inside another program's window there are no tabs
  const stage = new El(), gl = new El('canvas'), nav = new El('nav');
  gl.parentElement = stage;
  const ui = { gl, sk: new El('canvas'), sheet: new El(), file: new El('input'), drop: new El(), busy: new El(), busyText: new El(), status: new El() };
  const hist = new P.History(), asmHist = new P.History();
  const said = [], asked = [], answers = [];
  const view = { controls: {}, prefs: {}, camState: () => null, view() {}, setHighlight() {}, setPlanesVisible() {}, renderNow() {} };
  const ST = { part: P.newPart(), mode: 'model', dirty: false, asm: null, asmDirty: false, view, regen: { results: new Map(), stats: { volume: 0 } }, newDesign: { start: (p) => p, toggles() {} } };
  // shell-mount.js opened() and stampSave(): the part's details are held outside the part, and a save writes what is held into the part on
  // screen; restore-pc-ui.js: so is the text Revert goes back to
  let details = null, saved = null;
  ST.shellKit = { opened() { details = ST.part.studies?.docinfo || null; }, stampSave() { if (details) (ST.part.studies ||= {}).docinfo = details; } };
  ST.restore = { leave() {}, noteSaved() { saved = P.toJSON(ST.part); }, noteNew() { saved = null; } };
  const describe = (title) => { (ST.part.studies ||= {}).docinfo = { title }; ST.shellKit.opened(); };
  /** Save: the details the part's file gets, and the part Revert would go back to. */
  const save = () => { ST.shellKit.stampSave(); return { title: ST.part.studies?.docinfo?.title || '', revert: saved && shape(JSON.parse(saved)) }; };
  const status = (m) => { said.push(String(m)); };
  /** What the person presses: the next of `answers`, else the highlighted button, as Enter does. */
  const ask = async ({ title, buttons, body }) => {
    const keys = buttons.map((b) => b[0]), got = answers.shift() ?? buttons.find((b) => /is-primary/.test(b[2]))?.[0];
    asked.push({ title, keys, got, words: words(body) });
    return got;
  };
  const commit = (label, fn) => { hist.push(ST.part, label); const r = fn(); ST.dirty = true; return r; };
  const MAIN = 'is-primary';
  // partcraft.js confirmDiscard(): with tabs it does not ask, since a file is to open in a tab of its own
  const confirmDiscard = async () => (ST.tabs?.on() && !ST.tabs.closing) || !ST.dirty || (await ask({ title: 'part not saved', buttons: [['cancel'], ['discard', '', MAIN]] })) === 'discard';
  const exact = { state: 'off', call: async () => ({ solids: 1, faces: 6, volume: 1 }), start: async () => {}, stop() {} };
  const nothing = () => {};
  // assembly-ui.js closeAssembly(), enterAssembly() and openAssemblyText(), the lines that matter here
  const closeAssembly = async () => {
    if (ST.asm && ST.asmDirty && (await ask({ title: 'assembly not saved', buttons: [['cancel'], ['discard', '', MAIN]] })) === 'cancel') return false;
    ST.asm = null; ST.asmDirty = false; asmHist.clear(); ST.mode = 'model';
    return true;
  };
  const assemblyOf = () => { ST.asm = A.newAssembly(ST.part.name + ' assembly'); A.insertPart(ST.asm, ST.part); asmHist.clear(); ST.asmDirty = true; ST.mode = 'assembly'; };
  const openAssembly = async (a, tab = null) => {
    if (!tab && !(await ST.tabs.parkForOpen())) return;
    ST.asm = a; if (tab) asmHist.h = tab.history; else asmHist.clear();
    ST.asmDirty = false; ST.mode = 'assembly';
    if (tab) ST.tabs.back(tab); else ST.tabs.enter('assembly', a.name);
  };
  // partcraft.js openText(), the same: a tab coming back brings its own object and undo steps
  const openText = async (text, name, tab) => {
    if (tab.kind === 'assembly') { await openAssembly(tab.obj, tab); return; }
    if (ST.mode === 'assembly') await closeAssembly();
    ST.part = tab.obj; hist.h = tab.history; ST.dirty = false;
    ST.restore.leave(); ST.restore.noteSaved(); ST.shellKit.opened();
    ST.tabs.back(tab);
  };
  const ctx = { ST, ui, hist, asmHist, editor: {}, settings: {}, status, exact, exactOff: () => exact.state === 'off', built: async () => {}, commit, endPick: nothing, exitSketch: nothing, renderAll: nothing, renderProps: nothing, updateTools: nothing, confirmDiscard, ask, f3: (x) => String(x), commitAsm: nothing };
  const drawing = mountDrawingSheet(ctx);
  const files = mountFiles({ ...ctx, $: () => stage, ready: new Promise(() => {}), rebuild: () => { ST.regen = { results: new Map(), stats: { volume: 0 } }; }, btn: () => new El('button'), syncPlanes: nothing, closeAssembly, saveAssembly: nothing, leaveDrawing: drawing.leaveDrawing, importStep: drawing.importStep, importMesh: drawing.importMesh, importKicadBoard: drawing.importKicadBoard, download: nothing, fileBase: () => ST.part.name, openText });
  mountPartTabsCtl({ ST, ui, root: { querySelector: (q) => (q === '[data-ptabs]' ? nav : null) }, hist, asmHist, t: (k) => k, status, ask, closeAssembly, backToAssembly: nothing, exitSketch: nothing, endPick: nothing, leaveDrawing: nothing, openText, newPart: files.newPart, fileBase: () => ST.part.name, renderAll: nothing, confirmDiscard, asmBuilt: async () => {} });
  const addBox = () => commit('Add box', () => P.addFeature(ST.part, 'shape', { kind: 'box' }));
  /** File > New, then "Assembly" on the card (design-kind-ui.js: the new part stays behind the empty assembly). */
  const newAssembly = async () => { await files.newPart(); ST.dirty = true; /* the shell started the part's details */ ST.asm = A.newAssembly(); asmHist.clear(); ST.asmDirty = false; ST.mode = 'assembly'; };
  const show = (i) => ST.tabs.switchTo(ST.tabs.tabs.list[i].id);
  /** A file dropped on the view: the handler does not wait for the read, so wait for the last word on the status line (or for Cancel). */
  const drop = async (file) => {
    const had = said.length, q = asked.length;
    await stage.listeners.drop[0]({ preventDefault() {}, clientX: 0, clientY: 0, dataTransfer: { files: [file], items: [], types: ['Files'] } });
    const end = () => asked.slice(q).some((x) => x.got === 'cancel') || said.slice(had).some((m) => /app\.(mesh\.done|step\.imported|feature\.error)|step\.tree\.done|ptabs\.full/.test(m));
    for (let i = 0; i < 2000 && !end(); i++) await new Promise((r) => setTimeout(r, 10));
    await new Promise((r) => setTimeout(r, 50));
  };
  /** Every tab in the strip's order: what it holds, ! = marked unsaved, its undo steps; * = in front. */
  const tabs = () => ST.tabs.tabs.list.map((e) => {
    const front = e.id === ST.tabs.tabs.active, p = e.parked, asm = front ? ST.mode === 'assembly' : p.kind === 'assembly';
    const part = front ? ST.part : p.obj, h = front ? (asm ? asmHist : hist) : p.history;
    const dirty = front ? (asm ? ST.asmDirty : ST.dirty) : p.dirty;
    return (front ? '*' : '') + (asm ? 'assembly' : shape(part)) + (dirty ? '!' : '') + ' ' + h.undoStack.length;
  }).join(' | ');
  return { ST, hist, exact, files, said, asked, answers, addBox, newAssembly, assemblyOf, openAssembly, closeAssembly, show, drop, tabs, describe, save };
}
const shape = (part) => part.name + '[' + part.features.map((f) => f.type).join(',') + ']';
const words = (x) => (!x ? '' : typeof x === 'string' ? x : [x.textContent || '', ...(x.children || []).map(words)].join(' '));

const stepFile = () => new File([fs.readFileSync(path.join(REPO, 'fixtures/step/box.step'))], 'box.step');
/** A STEP file of a tree of shapes: it comes in as steps, without a question (MW.1189). */
const shapesFile = () => { const p = P.newPart(); P.addFeature(p, 'shape', { kind: 'box' }); return new File([stepTree(p, 'shapes').text], 'shapes.step'); };
const P3 = [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10]];
const stlFile = () => new File(['solid t\n' + [[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]].map((f) => ' facet normal 0 0 0\n  outer loop\n' + f.map((i) => '   vertex ' + P3[i].join(' ') + '\n').join('') + '  endloop\n endfacet\n').join('') + 'endsolid t\n'], 'tet.stl');

/** Part1 with a Box, not saved; then New > Assembly; then the part's tab and back. */
async function partAndAssembly() {
  const a = app();
  a.addBox();
  await a.newAssembly();
  await a.show(0);
  await a.show(1);
  return a;
}
const PART1 = 'Part1[shape]! 1';

for (const [what, make, name, kernel, steps = 'import'] of [['STL', stlFile, 'tet', 'off'], ['STEP', stepFile, 'box', 'off'], ['STEP of shapes', shapesFile, 'shapes', 'off', 'shape'], ['STEP with the exact kernel', stepFile, 'box', 'ready']]) {   // the exact path has questions of its own
  const a = await partAndAssembly();
  a.exact.state = kernel;
  ok(a.tabs() === PART1 + ' | *assembly 0' && !a.ST.dirty, what + ': Part1 and, in front, an assembly with nothing to save', a.tabs());
  await a.drop(make());
  ok(!a.asked.some((q) => q.keys.includes('add')), what + ': no "Add to this part" with an assembly in front', JSON.stringify(a.asked));
  ok(a.tabs() === PART1 + ' | assembly 0 | *' + name + '[' + steps + ']! 1', what + ': Part1 is as it was, the file has a part of its own in a new tab', a.tabs());
}

{ // an assembly made from the part in front: that part is kept behind it, in the same tab, not on screen
  for (const [what, make, name, kernel] of [['STL', stlFile, 'tet', 'off'], ['STEP with the exact kernel', stepFile, 'box', 'ready']]) {
    const a = app(), from = a.ST.part;
    a.exact.state = kernel;
    a.addBox(); a.assemblyOf();
    await a.drop(make());
    ok(!a.asked.some((q) => q.keys.includes('add')), 'an assembly of Part1, ' + what + ': no "Add to this part"', JSON.stringify(a.asked));
    ok(a.tabs() === 'assembly! 0 | *' + name + '[import]! 1' && shape(from) === 'Part1[shape]', 'an assembly of Part1, ' + what + ': the file has a tab of its own', a.tabs() + ' behind: ' + shape(from));
    if (a.ST.tabs.tabs.count) await a.show(0);
    ok(a.ST.part === from && a.hist.undoStack.length === 1 && a.ST.dirty, 'an assembly of Part1, ' + what + ': back in its tab, Part1 is behind it, with its undo step and its mark', shape(a.ST.part) + ' ' + a.hist.undoStack.length);
  }
}

{ // an assembly file opened over a part: the part behind it was that part, with no change of tab at all
  const a = app(), what = 'an assembly file opened over Part1';
  a.addBox();
  await a.openAssembly(A.newAssembly('Rig'));
  await a.drop(stlFile());
  ok(a.tabs() === PART1 + ' | assembly 0 | *tet[import]! 1', what + ': Part1 is as it was, the file has a tab of its own', a.tabs());
}

{ // the box says where the file goes, and Cancel leaves everything as it was
  const a = await partAndAssembly(), asm = a.ST.asm;
  a.answers.push('cancel');
  await a.drop(stlFile());
  ok(a.asked.length === 1 && /not_in_asm|not in the open assembly/.test(a.asked[0].words), 'the box says that the file does not go into the assembly', JSON.stringify(a.asked));
  ok(a.tabs() === PART1 + ' | *assembly 0' && a.ST.asm === asm, 'Cancel: the same two tabs, the assembly in front', a.tabs());
}

{ // Close assembly after a change of tab: an empty part, never the other tab's
  const a = await partAndAssembly(), part1 = a.ST.tabs.tabs.list[0].parked.obj;
  await a.closeAssembly();
  a.addBox(); a.addBox();
  ok(a.ST.part !== part1 && a.tabs() === PART1 + ' | *Part1[shape,shape]! 2', 'Close assembly after a change of tab: what is added next does not reach the part of the other tab', a.tabs());
}

{ // the part's details (title, author, calc sheets) and what Revert goes back to are held outside the part: they come and go with it
  const a = app(), what = 'Close assembly after a change of tab, ';
  a.addBox(); a.describe('Bracket'); a.assemblyOf();
  await a.files.newPart(); a.describe('Lid'); a.addBox(); a.addBox();
  await a.show(0); await a.closeAssembly();
  let s = a.save();
  ok(shape(a.ST.part) === 'Part1[shape]' && s.title === 'Bracket', what + 'an assembly of Part1: a save keeps the details of Part1', JSON.stringify(s));
  ok(s.revert === 'Part1[shape]', what + 'an assembly of Part1: Revert goes back to Part1, not to the part of the other tab', JSON.stringify(s));
  const b = app();
  b.addBox(); b.describe('Bracket');
  await b.newAssembly(); await b.show(0); await b.show(1); await b.closeAssembly();
  s = b.save();
  ok(s.title === '' && s.revert === 'Part1[]', what + 'an empty part: a save gives it no details of the other tab, and Revert goes back to an empty part', JSON.stringify(s));
  const c = app();
  c.addBox(); c.describe('Bracket');
  await c.openAssembly(A.newAssembly('Rig')); await c.closeAssembly();
  s = c.save();
  ok(s.title === '' && s.revert === null, 'an assembly file opened over Part1 and closed: the empty part behind it has no details of Part1', JSON.stringify(s));
}

{ // inside another program's window there are no tabs: the assembly is closed first, asking about its changes
  const a = app({ embed: true });
  a.addBox(); a.ST.dirty = false; a.assemblyOf();
  const asm = a.ST.asm, part1 = a.ST.part;
  a.answers.push('new', 'cancel');
  await a.drop(stlFile());
  ok(a.asked.map((q) => q.got).join() === 'new,cancel' && a.ST.asm === asm && a.ST.mode === 'assembly' && a.ST.part === part1 && shape(part1) === 'Part1[shape]', 'no tabs, Cancel at the assembly\'s question: nothing changed', JSON.stringify(a.asked));
  a.answers.push('new', 'discard');
  await a.drop(stlFile());
  ok(!a.ST.asm && a.ST.mode === 'model' && shape(a.ST.part) === 'tet[import]' && shape(part1) === 'Part1[shape]', 'no tabs, the assembly given up: the file is a part of its own, on screen', a.ST.mode + ' ' + shape(a.ST.part));
}

{ // a part in front is as it was: Add to this part goes into it
  const a = app();
  a.addBox();
  await a.drop(stlFile());
  ok(a.asked[0]?.got === 'add' && !/not_in_asm|not in the open assembly/.test(a.asked[0].words) && a.ST.tabs.tabs.count === 0 && shape(a.ST.part) === 'Part1[shape,import]', 'a part in front: Add to this part goes into it, no tab', JSON.stringify(a.asked));
}

done();
