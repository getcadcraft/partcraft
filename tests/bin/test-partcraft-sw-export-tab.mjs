#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-sw-export-tab.mjs — a cadcraft-sw-export file (the feature list a macro writes out of another part modeler)
 * opens in a tab of its own, so the file in front keeps its changes. With tabs on, confirmDiscard() does not ask (a file is
 * to open in a new tab), and openSwExport used to put the rebuilt part in place of the one in front: unsaved work was gone,
 * with no question, no Undo and no recovery copy. The export itself is only read: Save used to write the part in front over it,
 * also in the released app, where the open is refused. The same went for every other .json that File > Open refused (at the end).
 *
 * WHAT THIS PROVES, AND WHAT IT DOES NOT: the rebuild needs an exact kernel. The released app has none: it says "not built
 * yet" and replaces nothing (checked at the end). The kernel here is a stand-in that answers `swImport` with a part made by part.js; what the
 * real one rebuilds is test-partcraft-sw.mjs's. File > Open's host file, the drop handler, Save and the list of several files
 * (files-ui.js, host.js), the tabs (part-tabs-ctl.js) and openText are the app's own (openText is cut out of partcraft.js,
 * which cannot be loaded without a page). The page, the view and the person's answers are stand-ins.
 *   node bin/test-partcraft-sw-export-tab.mjs [--verbose]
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
const done = () => { console.log(`partcraft sw export tab: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };   // the app's timers would keep Node waiting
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

// partcraft.js's own openText: its text, run with the names it uses from init(); a name not given here does nothing
const MAIN = fs.readFileSync(path.join(APP, 'partcraft.js'), 'utf8');
const [OPEN_TEXT] = /^  async function openText\(text, name, tab = null\) \{\r?\n[\s\S]*?^  \}\r?\n/m.exec(MAIN) || [''];
const cutOpenText = (names) => new Function('names', 'with (names) { return (' + OPEN_TEXT + '); }')(new Proxy(names, { has: (n, k) => typeof k === 'string' && (k in n || !(k in globalThis)), get: (n, k) => (k === Symbol.unscopables ? undefined : k in n ? n[k] : () => {}) }));

/** A file on disk that keeps what is written to it (its `written`: the name of each part saved into it). */
const onDisk = (file) => { const h = { kind: 'file', name: file.name, written: [], getFile: async () => file, createWritable: async () => ({ write: async (b) => { h.written.push(JSON.parse(await b.text()).name); }, close: async () => {} }) }; return h; };

// ---- the app, wired as partcraft.js wires it ----
function app({ embed = false, kernel = 'ready' } = {}) {
  location.search = embed ? '?embed' : '';   // inside another program's page there are no tabs: part-tabs-ctl.js reads this when it mounts
  const stage = new El(), gl = new El('canvas'), nav = new El('nav');
  gl.parentElement = stage;
  const ui = { gl, sk: new El('canvas'), sheet: new El(), file: new El('input'), drop: new El(), busy: new El(), busyText: new El(), status: new El() };
  const hist = new P.History(), asmHist = new P.History();
  const said = [], asked = [], answers = [], closed = [], waiters = [];
  const view = { renderer: { domElement: gl }, controls: {}, prefs: {}, camState: () => null, view() {}, setHighlight() {}, setPlanesVisible() {}, renderNow() {} };
  const ST = { part: P.newPart(), mode: 'model', dirty: false, view, regen: { results: new Map(), stats: { volume: 0 } }, newDesign: { start: (p) => p, toggles() {} } };
  const status = (m) => { said.push(String(m)); if (m && ST.openCapture) ST.openCapture.said = m; ui.status.textContent = m || ''; };
  const ask = async ({ title, buttons }) => { asked.push({ title, keys: buttons.map((b) => b[0]) }); return answers.shift() ?? 'cancel'; };
  const commit = (label, fn) => { hist.push(ST.part, label); const r = fn(); ST.dirty = true; return r; };
  // partcraft.js confirmDiscard(): with tabs it does not ask, since a file is to open in a tab of its own
  const confirmDiscard = async () => (ST.tabs?.on() && !ST.tabs.closing) || !ST.dirty || (await ask({ title: 'unsaved', buttons: [['cancel'], ['discard']] })) === 'discard';
  // partcraft.js built(): waits while a build is out
  const built = () => new Promise((res) => { if (!ST.inflight && !ST.again) res(); else waiters.push(res); });
  const buildEnds = () => { ST.inflight = false; for (const w of waiters.splice(0)) w(); };
  // partcraft.js closeAssembly(), as far as these checks go: it would ask when the assembly still has changes
  const closeAssembly = async () => { closed.push({ changes: !!ST.asmDirty }); ST.mode = 'model'; ST.asm = null; return true; };
  // the exact kernel's worker (brep-xcaf.js swImport): reads the file's name and version, answers with a part made by part.js
  const exact = { state: kernel, start: async () => {}, stop() {}, call: async (op, args) => {
    if (op !== 'swImport') throw new Error('the stand-in kernel has no ' + op);
    const raw = JSON.parse(args.json);
    if (raw.version !== 1) throw new Error('This file was written by a newer macro.');
    const part = P.newPart(raw.name);
    P.addFeature(part, 'shape', { kind: 'box' });
    return { part: JSON.parse(P.toJSON(part)), report: { lines: ['1 of 1 features carried over.'] } };
  } };
  const nothing = () => {}, notUsed = async () => { throw new Error('not used here'); };
  const openText = cutOpenText({ ST, P, hist, status, ask, built, closeAssembly, t: (k) => k, DF: { isDrawingText: () => false }, WU: { forget() {} }, openAssemblyText: notUsed, sayFontMissing: async () => {}, openSwExport: (...a) => files.openSwExport(...a) });
  const files = mountFiles({ ST, ui, hist, asmHist, settings: {}, status, exact, exactOff: () => exact.state === 'off', built, commit, endPick: nothing, exitSketch: nothing, renderAll: nothing, confirmDiscard, ask, $: () => stage, ready: new Promise(() => {}), rebuild: nothing, btn: () => new El('button'), syncPlanes: nothing, closeAssembly, saveAssembly: nothing, leaveDrawing: nothing, importStep: notUsed, importMesh: notUsed, importKicadBoard: notUsed, download: nothing, fileBase: () => ST.part.name, openText });
  files.fileHost.configure({ browserFileSystem: true });
  mountPartTabsCtl({ ST, ui, root: { querySelector: (q) => (q === '[data-ptabs]' ? nav : null) }, hist, asmHist, t: (k) => k, status, ask, closeAssembly, exitSketch: nothing, endPick: nothing, leaveDrawing: nothing, openText, newPart: files.newPart, fileBase: () => ST.part.name, renderAll: nothing, confirmDiscard });
  /** A Box added to the new part and not saved. */
  const addBox = () => commit('Add box', () => P.addFeature(ST.part, 'shape', { kind: 'box' }));
  /** A file dropped on the view: the handler does not wait for the open, so wait for the rebuilt part (or for `until`). */
  const drop = async (file, until = () => ST.part.name !== 'Part1') => {
    await stage.listeners.drop[0]({ preventDefault() {}, clientX: 0, clientY: 0, dataTransfer: { files: [file], items: [], types: ['Files'] } });
    for (let i = 0; i < 1000 && !until(); i++) await new Promise((r) => setTimeout(r, 10));
    await new Promise((r) => setTimeout(r, 50));
  };
  /** File > Open (toolbar-ui.js 'open'): the browser's picker answers, the app's host makes its own file objects; one file goes to openFromHost, several to openList. */
  const choose = async (...list) => {
    if (!(await confirmDiscard())) return;
    globalThis.showOpenFilePicker = async () => list.map((file) => (file.getFile ? file : onDisk(file)));
    const got = await files.fileHost.openFile({ multiple: true, types: [] });
    delete globalThis.showOpenFilePicker;
    if (got.length > 1) await files.openList(got); else await files.openFromHost(got[0]);
  };
  /** Save where a file can be written in place, as on the desktop. When it asks for a new file, that is `fresh`. */
  const save = async (fresh) => {
    globalThis.showSaveFilePicker = async ({ suggestedName }) => Object.assign(fresh, { name: suggestedName });
    await files.savePart();
    delete globalThis.showSaveFilePicker;
  };
  const kinds = (part) => part.features.map((f) => f.type).join(',');
  /** Every open file, the one in front first: its kind and name, its steps, whether it is marked unsaved, its undo steps. */
  const open = () => {
    const front = ST.mode === 'assembly' && ST.asm ? { kind: 'assembly', name: ST.asm.name, steps: '', dirty: !!ST.asmDirty, undo: asmHist.undoStack.length }
      : { kind: 'part', name: ST.part.name, steps: kinds(ST.part), dirty: ST.dirty, undo: hist.undoStack.length };
    const behind = ST.tabs.tabs.list.filter((e) => e.parked).map((e) => ({ kind: e.parked.kind, name: e.parked.name, steps: e.parked.kind === 'part' ? kinds(e.parked.obj) : '', dirty: e.parked.dirty, undo: e.parked.history.undoStack.length }));
    return [front, ...behind];
  };
  return { ST, files, said, asked, answers, closed, addBox, drop, choose, save, open, buildEnds, tabs: () => ST.tabs.tabs.count };
}

// the export files are the hand-written ones test-partcraft-sw.mjs rebuilds
const exportText = (name) => fs.readFileSync(path.join(REPO, 'tools/partcraft-sw/fixtures', name + '.cadcraft-sw.json'), 'utf8');
const exportFile = (name, text = exportText(name)) => new File([text], name + '.cadcraft-sw.json');
const FLANGE = JSON.parse(exportText('flange')).name, RING = JSON.parse(exportText('ring-chamfer')).name;

const BOX = { kind: 'part', name: 'Part1', steps: 'shape', dirty: true, undo: 1 };
const boxKept = (a) => JSON.stringify(a.open().find((f) => f.name === 'Part1') || null) === JSON.stringify(BOX);
const inFront = (a, name) => { const f = a.open()[0]; return f.kind === 'part' && f.name === name && f.steps === 'shape' && f.dirty && f.undo === 0; };
const seen = (a) => a.tabs() + ' ' + JSON.stringify(a.open());

ok(OPEN_TEXT.includes('openSwExport(text, name)'), 'openText of partcraft.js was found, and hands an export file to openSwExport');
ok(FLANGE && RING && FLANGE !== RING && ![FLANGE, RING].includes('Part1'), 'the two export files name their parts', FLANGE + ', ' + RING);

for (const [what, how] of [['chosen with File > Open', 'choose'], ['dropped on the view', 'drop']]) {
  const a = app();
  a.addBox();
  await a[how](exportFile('flange'));
  ok(boxKept(a), `An export ${what}: the unsaved part with its box is still open, changed, with its undo step`, seen(a));
  ok(a.tabs() === 2 && inFront(a, FLANGE), `An export ${what}: the rebuilt part has a tab of its own, in front, not saved yet, with no undo step of the other part`, seen(a));
  ok(a.asked.length === 1 && a.asked[0].keys.join() === 'cancel', `An export ${what}: what was carried over is shown once`, JSON.stringify(a.asked));
}

{ // two export files chosen in one go: a tab each, the first of them in front
  const a = app();
  a.addBox();
  await a.choose(exportFile('flange'), exportFile('ring-chamfer'));
  const names = a.open().map((f) => f.name);
  ok(boxKept(a) && a.tabs() === 3 && inFront(a, FLANGE) && names.includes(RING), 'Two exports chosen in one go: the unsaved part and both rebuilt parts are open, the first rebuilt one in front', seen(a));
}

{ // a part that was saved to a file, then changed: its tab keeps that file, and Save of the rebuilt part must not write over it
  const a = app(), file = { name: 'Part1.partcraft.json', writable: true };
  a.addBox(); a.ST.saveTarget = file;
  await a.drop(exportFile('flange'));
  const behind = a.ST.tabs.tabs.list.find((e) => e.parked);
  ok(!a.ST.saveTarget && behind?.parked.saveTarget === file, 'A saved part with changes, an export dropped: the rebuilt part has no file to save over, the other part keeps its own', `front ${a.ST.saveTarget?.name ?? null}, behind ${behind?.parked.saveTarget?.name ?? null}`);
}

for (const several of [false, true]) { // Save after File > Open of an export: the export is only read, the rebuilt part goes to a file of its own
  const a = app(), what = several ? 'Two exports chosen in one go, then Save' : 'An export chosen with File > Open, then Save';
  const file = onDisk(exportFile('flange')), other = onDisk(exportFile('ring-chamfer')), fresh = onDisk(new File([], 'new'));
  await a.choose(...(several ? [file, other] : [file]));
  await a.save(fresh);
  ok(!file.written.length && !other.written.length, what + ': nothing is written over the export', JSON.stringify([file.written, other.written]));
  ok(fresh.written.at(-1) === FLANGE && fresh.name === FLANGE + '.partcraft.json' && !a.ST.dirty, what + ': it asks for a new file and writes the rebuilt part there', JSON.stringify([fresh.name, fresh.written]));
}

{ // an assembly with changes in front: it goes to its tab first, so leaving it has nothing to ask
  const a = app();
  a.ST.mode = 'assembly'; a.ST.asm = A.newAssembly('Rig'); a.ST.asmDirty = true;
  await a.choose(exportFile('flange'));
  const behind = a.open()[1];
  ok(a.tabs() === 2 && inFront(a, FLANGE) && behind?.kind === 'assembly' && behind.name === 'Rig' && behind.dirty, 'An assembly with changes in front: it waits in its own tab, changed, and the rebuilt part is in front', seen(a));
  ok(a.closed.length === 1 && !a.closed[0].changes, 'An assembly with changes in front: it is left once, with its changes already in its tab', JSON.stringify(a.closed));
}

{ // the kernel has just started and is building the part in front: the open waits for that build, it is not turned away
  const a = app();
  a.addBox(); a.ST.inflight = true;
  setTimeout(a.buildEnds, 600);
  await a.choose(exportFile('flange'));
  ok(boxKept(a) && a.tabs() === 2 && inFront(a, FLANGE), 'An export opened while the part in front is being built: both are open once the build has ended', seen(a) + ' | ' + a.said.join(' | '));
}

{ // an untouched new part is used as it is: no empty neighbor
  const a = app();
  await a.choose(exportFile('flange'));
  ok(a.tabs() <= 1 && a.open().length === 1 && inFront(a, FLANGE), 'An untouched new part: the rebuilt part takes its place, no second tab', seen(a));
}

{ // no tab free: nothing is replaced, and it is said
  const a = app();
  for (let i = 0; i < 11; i++) { a.addBox(); await a.files.newPart(); }
  a.addBox();
  ok(a.tabs() === 12, 'twelve files are open', String(a.tabs()));
  const front = a.ST.part, own = a.ST.saveTarget = { name: 'Part1.partcraft.json', writable: true };
  a.said.length = 0;
  await a.choose(exportFile('flange'));
  ok(a.tabs() === 12 && a.ST.part === front && JSON.stringify(a.open()[0]) === JSON.stringify(BOX), 'No tab free: the part in front stays as it was', JSON.stringify(a.open()[0]));
  ok(a.ST.saveTarget === own, 'No tab free: the part in front keeps the file it is saved to', String(a.ST.saveTarget?.name ?? null));
  ok(a.said.some((m) => /ptabs\.full|most that can be open/.test(m)) && !a.asked.length, 'No tab free: the status line says so, and nothing is shown as opened', a.said.join(' | ') + ' ' + JSON.stringify(a.asked));
}

{ // a file the kernel refuses: the part in front is not moved to a tab for it
  const a = app();
  a.addBox();
  await a.choose(exportFile('flange', exportText('flange').replace('"version": 1', '"version": 2')));
  ok(a.tabs() === 0 && JSON.stringify(a.open()) === JSON.stringify([BOX]), 'An export the kernel refuses: the part in front stays, and no tab is made', seen(a));
  ok(a.asked.length === 1 && a.asked[0].keys.join() === 'cancel', 'An export the kernel refuses: the reason is shown', JSON.stringify(a.asked));
}

{ // inside another program's page there are no tabs: as before, the question comes first, then the rebuilt part takes the place
  const a = app({ embed: true });
  a.addBox();
  await a.drop(exportFile('flange'), () => a.asked.length === 1);
  ok(a.asked[0]?.title === 'unsaved' && a.tabs() === 0 && JSON.stringify(a.open()) === JSON.stringify([BOX]), 'Without tabs, the question answered with Cancel: the part in front stays', seen(a) + ' ' + JSON.stringify(a.asked));
  a.answers.push('discard');
  await a.drop(exportFile('flange'));
  ok(a.asked[1]?.title === 'unsaved' && a.tabs() === 0 && a.open().length === 1 && inFront(a, FLANGE), 'Without tabs, the question answered with Discard: the rebuilt part takes the place, as before', seen(a) + ' ' + JSON.stringify(a.asked));
}

{ // the released app: no exact kernel, so the open is refused. The part in front must still be saved to its own file, not into the export
  const a = app({ kernel: 'off' }), own = onDisk(new File([], 'Part1.partcraft.json')), file = onDisk(exportFile('flange'));
  a.addBox(); a.ST.saveTarget = { name: own.name, handle: own, writable: true };
  await a.choose(file);
  ok(a.said.some((m) => /kernel\.not_built|not built yet/.test(m)) && a.tabs() === 0 && JSON.stringify(a.open()) === JSON.stringify([BOX]), 'Without an exact kernel: it is said, and the part in front stays', seen(a) + ' ' + a.said.join(' | '));
  await a.save(onDisk(new File([], 'new')));
  ok(!file.written.length && own.written.join() === 'Part1', 'Without an exact kernel, then Save: the part in front goes to its own file, the export is not written over', JSON.stringify({ export: file.written, own: own.written }));
}

// any other refusal, of an export or of another .json: the chosen file is not in front, so Save must not write to it
const big = exportFile('flange');
Object.defineProperty(big, 'size', { value: 60 * 1024 * 1024 });
const answering = { box: { questions: () => [{ route: 'engine', state: 'working' }] } };   // the Ask box while the assistant works on the part in front
for (const [what, words, chosen, o = {}] of [
  ['An export chosen while the assistant works', /ptabs\.assistant|assistant/, exportFile('flange'), { ask: answering }],
  ['An export that is too large', /app\.file\.too_big|too large/, big],
  ['A .json file that is not a part', /not_partcraft|not a PartCraft/, new File(['{"a":1}'], 'list.json')],
  ['Another part with twelve files open', /ptabs\.full|most that can be open/, new File([P.toJSON(P.newPart('Other'))], 'Other.partcraft.json'), { files: 12 }],
]) {
  const a = app({ kernel: 'off' }), own = onDisk(new File([], 'Part1.partcraft.json')), file = onDisk(chosen);
  for (let i = 1; i < (o.files || 1); i++) { a.addBox(); await a.files.newPart(); }
  a.addBox(); a.ST.saveTarget = { name: own.name, handle: own, writable: true };
  const front = a.ST.part;
  a.said.length = 0; globalThis.ccAsk = o.ask;
  await a.choose(file);
  globalThis.ccAsk = undefined;
  ok(a.ST.part === front && a.said.some((m) => words.test(m)), what + ': it is refused in words, and the part in front stays', seen(a) + ' ' + a.said.join(' | '));
  await a.save(onDisk(new File([], 'new')));
  ok(!file.written.length && own.written.join() === 'Part1', what + ', then Save: the part in front goes to its own file', JSON.stringify({ chosen: file.written, own: own.written }));
}

{ // a part that does open is still saved to the file it came from
  const a = app({ kernel: 'off' }), file = onDisk(new File([P.toJSON(P.newPart('Other'))], 'Other.partcraft.json')), fresh = onDisk(new File([], 'new'));
  a.addBox();
  await a.choose(file);
  a.addBox();
  await a.save(fresh);
  ok(boxKept(a) && file.written.join() === 'Other' && !fresh.written.length, 'A part file that opens, then Save: it is written to the file it came from', seen(a) + ' ' + JSON.stringify([file.written, fresh.written]));
}

done();
