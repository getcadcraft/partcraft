#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-discard-copy.mjs — a file closed with "Discard changes" leaves no recovery copy: its changes are not offered again
 * under "Recover your work?". The copy used to go only when a timer next looked (every 1.5 s, far less often in a page behind another
 * window); with an unsaved file in the next tab it was even kept under that file's name. Here those timers never run, so only the
 * discard itself can remove the copy.
 * The tabs (part-tabs-ctl.js), New, Close and the copies (files-ui.js, app-autosave.js) are the app's own, and so are the two questions,
 * read from partcraft.js and assembly-ui.js; the page, the view, the kernel and the person's answers are stand-ins.
 *   node bin/test-partcraft-discard-copy.mjs [--verbose]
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
const done = () => { console.log(`partcraft discard copy: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };   // the app's timers would keep Node waiting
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
  document: Object.assign(page, { body: new El('body'), documentElement: new El('html'), createElement: (t) => new El(t), createElementNS: (n, t) => new El(t), createTextNode: (t) => ({ nodeType: 3, textContent: String(t) }), getElementById: () => null, activeElement: null }),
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
const { mountFiles } = await load('files-ui.js');
const { mountPartTabsCtl } = await load('part-tabs-ctl.js');

// the page is behind another window: its slow timers do not come round (the copies are then written by flush(), as when a tab is left)
const timeout = globalThis.setTimeout;
globalThis.setInterval = () => 0;
globalThis.setTimeout = (f, ms, ...a) => (ms >= 1000 ? 0 : timeout(f, ms, ...a));
const soon = () => new Promise((r) => timeout(r, 30));

/** A function inside a module's own mount function, by its text, with the names it uses handed in. */
function inner(file, name, uses) {
  const m = new RegExp('\\n  (async function ' + name + '\\(\\) \\{[\\s\\S]*?\\n  \\})\\r?\\n').exec(fs.readFileSync(path.join(APP, file), 'utf8'));
  if (!m) throw new Error(name + ' is not in ' + file);
  return new Function(...Object.keys(uses), 'return ' + m[1])(...Object.values(uses));
}

// ---- the app, wired as partcraft.js wires it ----
function app() {
  const stage = new El(), gl = new El('canvas'), nav = new El('nav');
  gl.parentElement = stage;
  const ui = { gl, sk: new El('canvas'), sheet: new El(), file: new El('input'), drop: new El(), busy: new El(), busyText: new El(), status: new El() };
  const hist = new P.History(), asmHist = new P.History();
  const asked = [], answers = [], nothing = () => {}, t = (k) => k;
  const view = { controls: {}, prefs: {}, camState: () => null, view() {}, setHighlight() {}, setPlanesVisible() {}, renderNow() {} };
  const ST = { part: P.newPart(), asm: null, mode: 'model', dirty: false, asmDirty: false, view, regen: { results: new Map(), stats: { volume: 0 } }, newDesign: { start: (p) => p, toggles() {} }, policy: { refresh: async () => {} }, asmTools: { reset() {} }, measure: { stop() {} } };
  const ask = async ({ title }) => { asked.push(title); return answers.shift() ?? 'cancel'; };
  const confirmDiscard = inner('partcraft.js', 'confirmDiscard', { ST, t, ask, savePart: nothing });
  const closeAssembly = inner('assembly-ui.js', 'closeAssembly', { ST, ui, t, ask, asmHist, conMarks: { sync() {} }, backToAssembly: nothing, saveAssembly: nothing, rebuild: nothing, renderAll: nothing, status: nothing });
  /** Opening a file, or a tab coming back: what partcraft.js openText and assembly-ui.js openAssemblyText do with the file, its history and its marks. */
  const openText = async (text, name, tab = null) => {
    const asm = tab ? tab.kind === 'assembly' : /"partcraft-assembly"/.test(text.slice(0, 400));
    const doc = tab ? tab.obj : asm ? A.readAssembly(text) : P.readPart(text);
    if (!tab && !(await ST.tabs.parkForOpen())) return;
    if (ST.mode === 'assembly') await closeAssembly();
    const h = asm ? asmHist : hist;
    if (asm) { ST.asm = doc; ST.mode = 'assembly'; } else ST.part = doc;
    if (tab) h.h = tab.history; else h.clear();
    ST.dirty = false; ST.asmDirty = false;
    await soon();   // the file is built
    if (tab) ST.tabs.back(tab); else ST.tabs.enter(asm ? 'assembly' : 'part', name);
  };
  const exact = { state: 'off', call: async () => ({}), start: async () => {}, stop() {} };
  const files = mountFiles({ ST, ui, hist, asmHist, status: nothing, exact, exactOff: () => true, built: async () => {}, commit: nothing, commitView: nothing, endPick: nothing, exitSketch: nothing, renderAll: nothing, confirmDiscard, ask, $: () => stage, ready: new Promise(() => {}), rebuild: nothing, btn: () => new El('button'), syncPlanes: nothing, closeAssembly, saveAssembly: nothing, leaveDrawing: nothing, importStep: nothing, importMesh: nothing, importKicadBoard: nothing, download: nothing, fileBase: () => ST.part.name, openText });
  mountPartTabsCtl({ ST, ui, root: { querySelector: (q) => (q === '[data-ptabs]' ? nav : null) }, hist, asmHist, t, status: nothing, ask, closeAssembly, backToAssembly: nothing, exitSketch: nothing, endPick: nothing, leaveDrawing: nothing, openText, newPart: files.newPart, fileBase: () => ST.part.name, renderAll: nothing, noteChange: files.noteChange, confirmDiscard, asmBuilt: async () => {} });
  /** Open a saved part with one step in it, or a saved assembly. Gives the id of its tab. */
  const open = async (name, asm = false) => {
    const doc = asm ? A.newAssembly(name) : P.newPart(name);
    if (!asm) P.addFeature(doc, 'shape', { kind: 'cylinder' });
    await openText(asm ? A.toJSON(doc) : P.toJSON(doc), name);
    return ST.tabs.tabs.active;
  };
  /** One edit of the file in front that is not saved: a Box in a part, a new name for an assembly. */
  const edit = async () => {
    if (ST.mode === 'assembly') { asmHist.push(ST.asm, 'Rename'); ST.asm.name += ' edited'; ST.asmDirty = true; }
    else { hist.push(ST.part, 'Add box'); P.addFeature(ST.part, 'shape', { kind: 'box' }); ST.dirty = true; }
    await soon();
    await ST.autosave.flush();   // its copy is written
  };
  /** What "Recover your work?" would list after a reload now: the name on each copy, and the names found in what it holds. */
  const offered = async () => {
    await soon();
    const out = [];
    for (const r of await ST.autosave.records()) out.push(r.name + ' = ' + [...new Set(JSON.stringify(await ST.autosave.load(r)).match(/AlphaGone|Beta/g))].filter((n) => n !== r.name.split(' ')[0]).join() || r.name);
    return out.map((s) => s.replace(/ = $/, '')).sort().join(' | ');
  };
  const front = () => (ST.mode === 'assembly' ? ST.asm.name : ST.part.name);
  /** Assembly, with a part in front: what enterAssembly (assembly-ui.js) does with the marks and the history. The part stays behind it. */
  const assemble = async (edited) => {
    const asm = A.newAssembly('Rig');
    A.insertPart(asm, ST.part);
    ST.asm = asm; ST.mode = 'assembly'; asmHist.clear(); ST.asmDirty = true;
    if (edited) await edit();
  };
  return { ST, files, asked, answers, confirmDiscard, closeAssembly, assemble, open, edit, offered, front, close: (id) => ST.tabs.close(id), to: (id) => ST.tabs.switchTo(id) };
}

for (const [what, away] of [['x on a tab that is behind', ['b']], ['switched away and back, then x', ['b', 'a']], ['x on a tab that was never behind', []]]) {
  const a = app(), id = { b: await a.open('Beta'), a: await a.open('AlphaGone') };
  await a.edit();
  ok(await a.offered() === 'AlphaGone', what + ': the edit has a copy', await a.offered());
  for (const k of away) await a.to(id[k]);
  await a.ST.autosave.flush();
  a.answers.push('discard');
  ok(await a.close(id.a) === true && a.asked.length === 1 && a.front() === 'Beta', what + ': asked once, closed, the other part in front', a.asked.join() + ' ' + a.front());
  ok(await a.offered() === '', what + ', Discard changes: nothing is offered again', await a.offered());
}

{ // the next tab holds unsaved work of its own
  const a = app(), b = await a.open('Beta');
  await a.edit();
  const id = await a.open('AlphaGone');
  await a.edit();
  ok(await a.offered() === 'AlphaGone | Beta', 'two unsaved parts: a copy each', await a.offered());
  a.answers.push('discard');
  await a.close(id);
  ok(!/AlphaGone/.test(await a.offered()), 'the next part is unsaved too: the discarded part is not kept under its name', await a.offered());
  await a.ST.autosave.flush();
  ok(await a.offered() === 'Beta' && a.ST.tabs.tabs.active === b, 'the next part is unsaved too: it has its own copy again', await a.offered());
}

{ // an assembly has a question of its own
  const a = app();
  await a.open('Beta');
  const id = await a.open('AlphaGone', true);
  await a.edit();
  ok(await a.offered() === 'AlphaGone edited', 'an assembly: the edit has a copy', await a.offered());
  a.answers.push('discard');
  ok(await a.close(id) === true && a.front() === 'Beta' && await a.offered() === '', 'an assembly, discarded: nothing is offered again', a.front() + ' ' + await a.offered());
}

for (const edited of [false, true]) { // an assembly started from an unsaved part: the part is still open behind it, and still unsaved
  const a = app(), what = 'an assembly over an unsaved part' + (edited ? ', edited' : '');
  await a.open('AlphaGone'); await a.edit();
  await a.assemble(edited);
  a.answers.push('discard');
  ok(await a.closeAssembly() === true && a.front() === 'AlphaGone' && a.ST.dirty, what + ', discarded: the part shows again, unsaved', a.front());
  ok(await a.offered() === 'AlphaGone', what + ', discarded: the part keeps a recovery copy of its own', await a.offered());
  a.answers.push('discard');
  ok(await a.close() === true && await a.offered() === '', what + ': the part discarded too: nothing is offered again', await a.offered());
}
{ // one file, no tabs: File > Close
  const a = app();
  await a.open('AlphaGone'); await a.edit();
  a.answers.push('discard');
  ok(await a.close() === true && a.asked.length === 1 && await a.offered() === '', 'the only file, Discard changes: nothing is offered again', await a.offered());
}

for (const answer of ['cancel', 'save']) { // the copy is dropped by a discard only: a cancelled close keeps the part, and a save can still fail
  const a = app();
  await a.open('Beta');
  const id = await a.open('AlphaGone');
  await a.edit();
  a.answers.push(answer);
  const closed = await a.close(id);
  ok(closed === (answer === 'save') && await a.offered() === 'AlphaGone', 'answered ' + answer + ': the copy is still there', closed + ' ' + await a.offered());
}

{ // the question alone drops nothing: leaving the page and choosing a file ask it too, and can still be cancelled after it
  const a = app();
  await a.open('AlphaGone'); await a.edit();
  a.ST.tabs.closing = true; a.answers.push('discard');
  ok(!!(await a.confirmDiscard()) && a.ST.dirty && await a.offered() === 'AlphaGone', 'the question alone: the part is still open and keeps its copy', await a.offered());
}

done();
