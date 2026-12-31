#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-new-part-tab.mjs — "New part" for an opened STEP or mesh file goes to a tab of its own, so the file in front
 * keeps its changes. With tabs on, confirmDiscard() does not ask (a file is to open in a new tab), and the import used to put
 * the new part in place of the one in front: unsaved work was gone, with no question, no Undo and no recovery copy.
 * "Open with fewer triangles" that is stopped, or fails, leaves the open files as they were: no empty tab, no part replaced.
 * The drop handler and File > Open's host file (files-ui.js, host.js), the import (drawing-export-ui.js) and the tabs
 * (part-tabs-ctl.js) are the app's own; the page, the view, the kernel and the person's answers are stand-ins.
 *   node bin/test-partcraft-new-part-tab.mjs [--verbose]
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
const done = () => { console.log(`partcraft new part tab: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };   // the app's timers would keep Node waiting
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

// 'three' and 'manifold-3d' are import map entries on the page
const THREE = pathToFileURL(path.join(REPO, 'public_html/assets/vendor/three/current/')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { return next(s === 'three' ? '${THREE}three.module.js' : s.startsWith('three/addons/') ? '${THREE}addons/' + s.slice(13) : s, c); }`));
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { return next(s === 'manifold-3d' ? '${pathToFileURL(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href}' : s, c); }`));
const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
const P = await load('part.js');
const { mountDrawingSheet } = await load('drawing-sheet-ui.js');
const { mountFiles } = await load('files-ui.js');
const { mountPartTabsCtl } = await load('part-tabs-ctl.js');

// ---- the app, wired as partcraft.js wires it ----
function app() {
  const stage = new El(), gl = new El('canvas'), nav = new El('nav');
  gl.parentElement = stage;
  const ui = { gl, sk: new El('canvas'), sheet: new El(), file: new El('input'), drop: new El(), busy: new El(), busyText: new El(), status: new El() };
  const hist = new P.History(), asmHist = new P.History();
  const said = [], asked = [], answers = [];
  const view = { controls: {}, prefs: {}, camState: () => null, view() {}, setHighlight() {}, setPlanesVisible() {}, renderNow() {} };
  const ST = { part: P.newPart(), mode: 'model', dirty: false, view, regen: { results: new Map(), stats: { volume: 0 } }, newDesign: { start: (p) => p, toggles() {} } };
  const status = (m) => { said.push(String(m)); };
  const ask = async ({ title, buttons, body }) => { asked.push({ title, keys: buttons.map((b) => b[0]) }); const a = answers.shift() ?? 'cancel'; return typeof a === 'function' ? a(body) : a; };
  const commit = (label, fn) => { hist.push(ST.part, label); const r = fn(); ST.dirty = true; return r; };
  // partcraft.js confirmDiscard(): with tabs it does not ask, since a file is to open in a tab of its own
  const confirmDiscard = async () => (ST.tabs?.on() && !ST.tabs.closing) || !ST.dirty || (await ask({ title: 'unsaved', buttons: [['cancel'], ['discard']] })) === 'discard';
  const exact = { state: 'off', call: async () => ({ solids: 1, faces: 6, volume: 1 }), start: async () => {}, stop() {} };
  const nothing = () => {};
  const ctx = { ST, ui, hist, asmHist, editor: {}, settings: {}, status, exact, exactOff: () => exact.state === 'off', built: async () => {}, commit, endPick: nothing, exitSketch: nothing, renderAll: nothing, renderProps: nothing, updateTools: nothing, confirmDiscard, ask, f3: (x) => String(x), commitAsm: nothing };
  const drawing = mountDrawingSheet(ctx);
  const files = mountFiles({ ...ctx, $: () => stage, ready: new Promise(() => {}), rebuild: nothing, btn: () => new El('button'), syncPlanes: nothing, closeAssembly: async () => true, saveAssembly: nothing, leaveDrawing: drawing.leaveDrawing, importStep: drawing.importStep, importMesh: drawing.importMesh, importKicadBoard: drawing.importKicadBoard, download: nothing, fileBase: () => ST.part.name, openText: async () => { throw new Error('not used here'); } });
  mountPartTabsCtl({ ST, ui, root: { querySelector: (q) => (q === '[data-ptabs]' ? nav : null) }, hist, asmHist, t: (k) => k, status, ask, closeAssembly: async () => true, exitSketch: nothing, endPick: nothing, leaveDrawing: nothing, openText: async () => {}, newPart: files.newPart, fileBase: () => ST.part.name, renderAll: nothing, confirmDiscard });
  /** A Box added to the new part and not saved. */
  const addBox = () => commit('Add box', () => P.addFeature(ST.part, 'shape', { kind: 'box' }));
  /** A file dropped on the view: the handler does not wait for the read, so wait for the import step (or for `until`). */
  const drop = async (file, until = () => ST.part.features.some((f) => f.type === 'import')) => {
    await stage.listeners.drop[0]({ preventDefault() {}, clientX: 0, clientY: 0, dataTransfer: { files: [file], items: [], types: ['Files'] } });
    for (let i = 0; i < 1000 && !until(); i++) await new Promise((r) => setTimeout(r, 10));
    await new Promise((r) => setTimeout(r, 50));
  };
  const kinds = (part) => part.features.map((f) => f.type).join(',');
  /** Every open file, the one in front first: its name, its steps, whether it is marked unsaved, its undo steps. */
  const open = () => {
    const front = { name: ST.part.name, steps: kinds(ST.part), dirty: ST.dirty, undo: hist.undoStack.length };
    const behind = ST.tabs.tabs.list.filter((e) => e.parked).map((e) => ({ name: e.parked.name, steps: kinds(e.parked.obj), dirty: e.parked.dirty, undo: e.parked.history.undoStack.length }));
    return [front, ...behind];
  };
  /** File > Open with one file: the browser's picker answers, the app's host makes its own file object of it (toolbar-ui.js 'open'). */
  const choose = async (file) => {
    globalThis.showOpenFilePicker = async () => [{ name: file.name, getFile: async () => file }];
    const got = await files.fileHost.openFile({ multiple: true, types: [] });
    delete globalThis.showOpenFilePicker;
    await files.openFromHost(got[0]);
  };
  return { ST, ui, hist, exact, files, said, asked, answers, addBox, drop, choose, open, tabs: () => ST.tabs.tabs.count };
}

const stepFile = () => new File([fs.readFileSync(path.join(REPO, 'fixtures/step/box.step'))], 'box.step');
const P3 = [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10]];
const stlFile = () => new File(['solid t\n' + [[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]].map((f) => ' facet normal 0 0 0\n  outer loop\n' + f.map((i) => '   vertex ' + P3[i].join(' ') + '\n').join('') + '  endloop\n endfacet\n').join('') + 'endsolid t\n'], 'tet.stl');

const BOX = { name: 'Part1', steps: 'shape', dirty: true, undo: 1 };
const boxKept = (a) => JSON.stringify(a.open().find((f) => f.name === 'Part1') || null) === JSON.stringify(BOX);
const inFront = (a, name) => { const f = a.open()[0]; return f.name === name && f.steps === 'import' && f.dirty && f.undo === 1; };

// the released build has no OpenCascade: a STEP file is read by importMesh, with "Use it to" in its box
for (const [what, make, name, how] of [['STEP dropped on the view', stepFile, 'box', 'drop'], ['STL dropped on the view', stlFile, 'tet', 'drop'], ['STL chosen with File > Open', stlFile, 'tet', 'choose']]) {
  const a = app();
  a.addBox(); a.answers.push('new');
  await a[how](make());
  ok(a.asked.length === 1 && a.asked[0].keys.includes('new') && a.asked[0].keys.includes('add'), what + ': the box offers New part and Add to this part', JSON.stringify(a.asked));
  ok(boxKept(a), what + ', New part: the unsaved part with its box is still open, changed, with its undo step', JSON.stringify(a.open()));
  ok(a.tabs() === 2 && inFront(a, name), what + ', New part: the file has a tab of its own, in front', a.tabs() + ' ' + JSON.stringify(a.open()));
}

{ // with the exact kernel (a developer's override) importStep asks by itself
  const a = app(), what = 'STEP with the exact kernel, New part';
  a.exact.state = 'ready';
  a.addBox(); a.answers.push('new');
  await a.drop(stepFile());
  ok(a.asked.length === 1 && a.asked[0].keys.join() === 'cancel,add,new', what + ': the exact path asked', JSON.stringify(a.asked));
  ok(boxKept(a) && a.tabs() === 2 && inFront(a, 'box'), what + ': two tabs, the box kept', JSON.stringify(a.open()));
}

{ // a part that was saved to a file, then changed: its tab keeps that file, and Save of the new part must not write over it
  const a = app(), file = { name: 'Part1.partcraft.json', writable: true };
  a.addBox(); a.ST.saveTarget = file; a.answers.push('new');
  await a.drop(stepFile());
  const behind = a.ST.tabs.tabs.list.find((e) => e.parked);
  ok(!a.ST.saveTarget && behind?.parked.saveTarget === file, 'a saved part, New part: the new part has no file to save over, the old one keeps its own', `front ${a.ST.saveTarget?.name ?? null}, behind ${behind?.parked.saveTarget?.name ?? null}`);
}

{ // the same for the Documents panel's mark: left on the new part, a check-in would write it over the vault file
  const a = app(), ref = { id: 'v1', path: 'Part1.partcraft.json' };
  a.addBox(); a.ST.vaultRef = ref; a.answers.push('new');
  await a.drop(stepFile());
  const behind = a.ST.tabs.tabs.list.find((e) => e.parked);
  ok(!a.ST.vaultRef && behind?.parked.vaultRef === ref, 'a part from the Documents panel, New part: the mark stays with its own tab', `front ${a.ST.vaultRef?.id ?? null}, behind ${behind?.parked.vaultRef?.id ?? null}`);
}

{ // Add to this part is as it was
  const a = app();
  a.addBox(); a.answers.push('add');
  await a.drop(stepFile());
  ok(a.tabs() === 0 && a.ST.part.features.map((f) => f.type).join() === 'shape,import', 'Add to this part: into the part in front, no tab', JSON.stringify(a.open()));
}

{ // an untouched new part is used as it is: no empty neighbor
  const a = app();
  a.answers.push('new');
  await a.drop(stepFile());
  ok(a.tabs() === 0 && a.open().length === 1 && inFront(a, 'box'), 'an untouched new part: the file takes its place, no second tab', a.tabs() + ' ' + JSON.stringify(a.open()));
}

{ // no tab free: nothing is replaced, and it is said
  const a = app();
  for (let i = 0; i < 11; i++) { a.addBox(); await a.files.newPart(); }
  a.addBox();
  ok(a.tabs() === 12, 'twelve files are open', String(a.tabs()));
  const front = a.ST.part;
  a.answers.push('new'); a.said.length = 0;
  await a.drop(stepFile(), () => a.said.some((m) => /ptabs\.full|most that can be open/.test(m)));
  ok(a.tabs() === 12 && a.ST.part === front && front.features.map((f) => f.type).join() === 'shape', 'no tab free: the part in front stays as it was', JSON.stringify(a.open()[0]));
  ok(a.said.some((m) => /ptabs\.full|most that can be open/.test(m)), 'no tab free: the status line says so', a.said.join(' | '));
}

// ---- "Open with fewer triangles", offered above the measured size: set lower here, so a ball of 100,740 triangles is enough ----
(await load('mesh-large.js')).MEASURED.tris = 100000;
const nodes = (n, test, out = []) => { if (n && typeof n === 'object') { if (test(n)) out.push(n); for (const c of n.children || []) nodes(c, test, out); } return out; };
const ballFile = (() => {
  const U = 230, V = 220, out = ['v 0 0 10', 'v 0 0 -10'], at = (i, j) => (j === 0 ? 1 : j === V ? 2 : 3 + (j - 1) * U + (i % U));
  for (let j = 1; j < V; j++) for (let i = 0; i < U; i++) { const a = Math.PI * j / V, b = 2 * Math.PI * i / U; out.push('v ' + [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)].map((x) => (10 * x).toFixed(6)).join(' ')); }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { if (j) out.push(`f ${at(i, j)} ${at(i, j + 1)} ${at(i + 1, j)}`); if (j < V - 1) out.push(`f ${at(i + 1, j)} ${at(i, j + 1)} ${at(i + 1, j + 1)}`); }
  return () => new File([out.join('\n') + '\n'], 'ball.obj');
})();
// the worker that makes the lighter copy is a stand-in ('onReduce' says what happens to it); the card with its Stop button is the app's own
let onReduce = null;
globalThis.fetch = async (u) => ({ ok: true, text: async () => fs.readFileSync(fileURLToPath(u), 'utf8') });   // a worker's modules, from this build
globalThis.Worker = class {
  constructor(url, o) { if (o.name !== 'PartCraft mesh kernel') throw new Error('no worker'); }   // the mesh is read on this thread
  postMessage(m) { if (m.op === 'meshReduce') onReduce((data) => this.onmessage({ data: { id: m.id, ...data } })); }
  terminate() {}
};
const pressStop = async () => {
  const was = nodes(document.body, (n) => 'data-shell-busy-stop' in (n.attrs || {})).length;
  for (let i = 0; i < 200; i++) {
    const b = nodes(document.body, (n) => 'data-shell-busy-stop' in (n.attrs || {}));
    if (b.length > was) { b.at(-1).listeners.click[0](); return; }
    await new Promise((r) => setTimeout(r, 10));
  }
  ok(false, 'the card with Stop did not come');
};
const fewer = (answer) => (body) => { const tick = nodes(body, (n) => n.dataset?.meshReduce); ok(tick.length === 1, 'the box offers Open with fewer triangles'); if (tick[0]) tick[0].checked = true; return answer; };
const saidOne = (a, re) => () => a.said.some((m) => re.test(m));

for (const [what, reduce, said] of [
  ['stopped', () => { pressStop(); }, /app\.open\.stopped/],
  ['that fails', (answer) => answer({ ok: false, error: 'out of memory' }), /out of memory/]]) {
  const a = app(), front = a.ST.part;
  a.addBox(); a.answers.push(fewer('new')); onReduce = reduce;
  await a.drop(ballFile(), saidOne(a, said));
  ok(saidOne(a, said)(), `fewer triangles ${what}, New part: the status line says so`, a.said.join(' | '));
  ok(a.tabs() === 0 && a.ST.part === front && boxKept(a), `fewer triangles ${what}, New part: no tab is left, the part with its box is in front with its changes and undo step`, a.tabs() + ' ' + JSON.stringify(a.open()));
}

{ // inside another program's window there are no tabs: the part in front is the only one, and it was replaced before Stop (the drop asks about it, New part asks again)
  globalThis.top = {};
  const a = app(), front = a.ST.part;
  globalThis.top = globalThis;
  a.addBox(); a.answers.push('discard', fewer('new'), 'discard'); onReduce = () => { pressStop(); };
  await a.drop(ballFile(), saidOne(a, /app\.open\.stopped/));
  ok(!a.ST.tabs.on() && a.ST.part === front && boxKept(a) && saidOne(a, /app\.open\.stopped/)(), 'fewer triangles stopped, no tabs: the part in front is not replaced', JSON.stringify(a.asked) + JSON.stringify(a.open()));
}

{ // not stopped: the lighter copy in a tab of its own, as any New part
  const a = app();
  a.addBox(); a.answers.push(fewer('new'));
  onReduce = (answer) => answer({ ok: true, result: { positions: Float32Array.from(P3.flat()), indices: Uint32Array.from([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]), moved: 0.5 } });
  await a.drop(ballFile());
  ok(boxKept(a) && a.tabs() === 2 && inFront(a, 'ball') && a.ST.part.features[0].report.triangles === 4, 'fewer triangles, New part: the lighter copy has a tab of its own, the box is kept', a.tabs() + ' ' + JSON.stringify(a.open()));
}

done();
