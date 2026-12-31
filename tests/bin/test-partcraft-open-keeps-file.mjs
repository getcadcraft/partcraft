#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-open-keeps-file.mjs — opening a file sends the part in front to a tab of its own, with its own file (the one Save writes
 * to), its mark in the Documents panel and its unsaved mark as they were; and an open that is refused changes none of them.
 * The readers of other programs' files (sldprt-ui.js, fcstd-ui.js, sc-ui.js, dwg3d-ui.js) and Open from a web address took the file
 * away before the part went to its tab, and marked the part in front as changed when the open was refused; openText did the same with
 * the mark in the Documents panel.
 * Close assembly shows the part behind the assembly: it never gets the file or the mark of the assembly, or those of a part in another tab.
 *
 * The drop handler, Save and the web address (files-ui.js, open-link-ui.js, host.js), the four readers with the mesh kernel, the tabs
 * (part-tabs-ctl.js), openText, openAssemblyText, startAssembly and closeAssembly are the app's own; the last four are cut out of
 * partcraft.js and assembly-ui.js, which cannot be loaded without a page. The page, the view, the web site and the person's answers are stand-ins.
 *   node bin/test-partcraft-open-keeps-file.mjs [--verbose]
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
const done = () => { console.log(`partcraft open keeps file: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };   // the app's timers would keep Node waiting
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
  click() {}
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
  requestAnimationFrame: (f) => setTimeout(f, 0),
  addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true,
});
globalThis.self = globalThis.top = globalThis;   // the page is not inside another program's window: tabs are on

// 'three' is an import map entry on the page
const THREE = pathToFileURL(path.join(REPO, 'public_html/assets/vendor/three/current/')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { return next(s === 'three' ? '${THREE}three.module.js' : s.startsWith('three/addons/') ? '${THREE}addons/' + s.slice(13) : s, c); }`));
const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
const P = await load('part.js');
const A = await load('assembly.js');
const UL = await load('asm-unload.js');
const { mountFiles } = await load('files-ui.js');
const { mountPartTabsCtl } = await load('part-tabs-ctl.js');
const M = await (await import(pathToFileURL(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)).default();
M.setup();

// a function of a file that needs a page: its text, run with the names it uses there; a name not given here does nothing
const cut = (file, head) => {
  const text = fs.readFileSync(path.join(APP, file), 'utf8').replace(/\r\n/g, '\n'), at = text.indexOf('\n  ' + head), end = text.indexOf('\n  }\n', at);
  ok(at > 0 && end > at, `${file}: ${head} was found`);
  return (names) => new Function('names', 'with (names) { return (' + text.slice(at, end) + '\n  }); }')(new Proxy(names, { has: (n, k) => typeof k === 'string' && (k in n || !(k in globalThis)), get: (n, k) => (k === Symbol.unscopables ? undefined : k in n ? n[k] : () => {}) }));
};
const cutOpenText = cut('partcraft.js', 'async function openText(text, name, tab = null) {');
const cutOpenAssembly = cut('assembly-ui.js', 'async function openAssemblyText(text, name, tab = null) {');
const cutStartAssembly = cut('assembly-ui.js', 'function startAssembly(kind) {');
const cutCloseAssembly = cut('assembly-ui.js', 'async function closeAssembly() {');

const nothing = () => {};
const quiet = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : nothing), set: (o, k, v) => { o[k] = v; return true; } });   // a tool or a view: whatever it is asked, it does nothing
const wait = async (until) => { for (let i = 0; i < 1000 && !until(); i++) await new Promise((r) => setTimeout(r, 10)); await new Promise((r) => setTimeout(r, 30)); };

// ---- the app, wired as partcraft.js wires it ----
function app({ embed = false } = {}) {
  location.search = embed ? '?embed' : '';   // inside another program's page there are no tabs: part-tabs-ctl.js reads this when it mounts
  const stage = new El(), gl = new El('canvas'), nav = new El('nav');
  gl.parentElement = stage;
  const ui = { gl, sk: new El('canvas'), sheet: new El(), file: new El('input'), drop: new El(), busy: new El(), busyText: new El(), status: new El() };
  const hist = new P.History(), asmHist = new P.History();
  const said = [], asked = [], written = [];
  const view = Object.assign(quiet(), { renderer: { domElement: gl }, controls: {}, prefs: {}, camState: () => null });
  const tools = Object.fromEntries(['asmTools', 'measure'].map((k) => [k, quiet()]));
  const ST = { part: P.newPart(), mode: 'model', dirty: false, M, view, ...tools, regen: { results: new Map(), stats: { volume: 0 } }, newDesign: { start: (p) => p, toggles() {} } };
  const status = (m) => { said.push(String(m)); ui.status.textContent = m || ''; };
  // the person goes on with whatever a reader offers: the box's main button
  const ask = async ({ title, buttons }) => { asked.push(String(title)); return buttons.at(-1)[0]; };
  const commit = (label, fn) => { hist.push(ST.part, label); const r = fn(); ST.dirty = true; return r; };
  const confirmDiscard = async () => true;   // partcraft.js: with tabs it does not ask, since a file is to open in a tab of its own
  const built = async () => {};
  const startedFrom = new WeakMap();   // assembly-ui.js: which part an assembly was started from
  const startAssembly = cutStartAssembly({ ST, A, asmHist, startedFrom, bornNow: (x) => x, notInDesign: () => false });
  const closeAssembly = cutCloseAssembly({ ST, ui, asmHist, startedFrom, status, ask, t: (k) => k, conMarks: quiet() });
  const exact = { state: 'off', start: async () => {}, stop() {}, call: async () => ({}) };
  const openAssemblyText = cutOpenAssembly({ ST, A, UL, asmHist, status, ask, t: (k) => k, missingConfigs: () => [] });
  const openText = cutOpenText({ ST, P, hist, status, ask, built, closeAssembly, t: (k) => k, DF: { isDrawingText: () => false }, WU: { forget() {} }, openAssemblyText, sayFontMissing: async () => {} });
  const files = mountFiles({ ST, ui, hist, asmHist, settings: {}, status, exact, exactOff: () => true, built, commit, endPick: nothing, exitSketch: nothing, renderAll: nothing, confirmDiscard, ask, $: () => stage, ready: Promise.resolve(true), rebuild: nothing, btn: () => new El('button'), syncPlanes: nothing, closeAssembly, saveAssembly: nothing, leaveDrawing: nothing, importStep: nothing, importMesh: nothing, importKicadBoard: nothing, importDxf: nothing, download: nothing, fileBase: () => ST.part.name, openText });
  files.fileHost.configure({ browserFileSystem: true });
  mountPartTabsCtl({ ST, ui, root: { querySelector: (q) => (q === '[data-ptabs]' ? nav : null) }, hist, asmHist, t: (k) => k, status, ask, closeAssembly, asmBuilt: built, exitSketch: nothing, endPick: nothing, leaveDrawing: nothing, openText, newPart: files.newPart, fileBase: () => ST.part.name, renderAll: nothing, confirmDiscard });
  // a part with a Box, saved to a file of its own, opened from the Documents panel
  const handle = { kind: 'file', name: 'Part1.partcraft.json', getFile: async () => new File([], 'Part1.partcraft.json'), createWritable: async () => ({ write: async (b) => { written.push(JSON.parse(await b.text()).name); }, close: async () => {} }) };
  const own = { name: handle.name, handle, writable: true }, ref = { id: 'v1', path: 'plates/Part1.partcraft.json', folder: 'Project' };
  const saved = ({ dirty = false } = {}) => { commit('Add box', () => P.addFeature(ST.part, 'shape', { kind: 'box' })); ST.saveTarget = own; ST.vaultRef = ref; ST.dirty = dirty; };
  /** A file dropped on the view: the handler does not wait for the open. */
  const drop = async (file, until) => {
    await stage.listeners.drop[0]({ preventDefault() {}, clientX: 0, clientY: 0, dataTransfer: { files: [file], items: [], types: ['Files'] } });
    await wait(until);
  };
  return { ST, startAssembly, closeAssembly, files, said, asked, written, own, ref, saved, drop, tabs: () => ST.tabs.tabs };
}

// ---- one small file of each kind, made here or from fixtures/ ----
const SC = await import(pathToFileURL(path.join(REPO, 'tools/partcraft-test/sc-fixtures.mjs')).href);
const DW = await import(pathToFileURL(path.join(REPO, 'tools/partcraft-test/dwg3d-fixture.mjs')).href);
const fixture = (name) => fs.readFileSync(path.join(REPO, 'fixtures/convert-14', name));
const onePart = DW.model(); onePart.blocks[0].entities = onePart.blocks[0].entities.filter((e) => e.layer === 'FACES');
const twoBodies = SC.makeDesign({ bodies: [{ name: 'A', bytes: SC.encodeBody(SC.box().solid) }, { name: 'B', bytes: SC.encodeBody(SC.box(5, 5, 5).solid) }] });
const oneBody = SC.makeDesign({ bodies: [{ name: 'A', bytes: SC.encodeBody(SC.box().solid) }] });
const noSolids = JSON.stringify({ format: 'solidcraft/20', name: 'Plain', units: 'mm', features: [{ id: 1, name: 'Tet', type: 'import', meshes: [{ name: 'tet', ...SC.TETRA }] }] });
const KINDS = [   // what, the file, what it opens as, whether it opens unsaved
  ['A SolidWorks part', () => new File([fixture('plane_front_blind.SLDPRT')], 'plane.SLDPRT'), 'part', true],
  ['A FreeCAD file', () => new File([fixture('core_design_product.FCStd')], 'core.FCStd'), 'part', true],
  ['A DXF with one 3D body', () => new File([DW.dxfText(onePart)], 'cube.dxf'), 'part', true],
  ['A DXF with placed 3D blocks', () => new File([DW.dxfText()], 'blocks.dxf'), 'assembly', true],
  ['A .sc design of one body', () => new File([oneBody], 'one.sc'), 'part', true],
  ['A .sc design of two bodies', () => new File([twoBodies], 'two.sc'), 'assembly', true],
  ['A .sc design with no saved solids', () => new File([noSolids], 'plain.sc'), 'assembly', true],
  ['A part file', () => new File([P.toJSON(P.newPart('Other'))], 'Other.partcraft.json'), 'part', false],
  ['An assembly file', () => new File([A.toJSON(A.newAssembly('Rig'))], 'Rig.partcraft-asm.json'), 'assembly', false],
];
const marks = (x) => JSON.stringify({ file: x.saveTarget?.name ?? null, documents: x.vaultRef?.id ?? null, unsaved: !!x.dirty });
const KEPT = (dirty) => JSON.stringify({ file: 'Part1.partcraft.json', documents: 'v1', unsaved: dirty });
const front = (a) => ({ saveTarget: a.ST.saveTarget, vaultRef: a.ST.vaultRef, dirty: a.ST.dirty || a.ST.asmDirty });
const full = (m) => /ptabs\.full|most that can be open/.test(m);

for (const [what, file, kind, unsaved] of KINDS) {
  { // it opens: the part in front waits in its tab as it was, and comes back as it was
    const a = app(), changed = kind === 'part';   // once with changes that are not saved, once without
    a.saved({ dirty: changed });
    await a.drop(file(), () => a.tabs().count === 2 && !!front(a).dirty === unsaved);
    const behind = a.tabs().list.find((e) => e.parked);
    ok(a.tabs().count === 2 && (a.ST.mode === 'assembly') === (kind === 'assembly') && marks(front(a)) === JSON.stringify({ file: null, documents: null, unsaved }), `${what} opens as ${kind === 'part' ? 'a part' : 'an assembly'} in a tab of its own, with no file and no Documents mark`, a.tabs().count + ' ' + a.ST.mode + ' ' + marks(front(a)) + ' ' + a.said.join(' | '));
    ok(behind && marks(behind.parked) === KEPT(changed), `${what}: the part that was in front keeps its file, its Documents mark and its unsaved mark`, behind ? marks(behind.parked) : 'no tab');
    if (behind) await a.ST.tabs.switchTo(behind.id);
    ok(marks(front(a)) === KEPT(changed), `${what}: the part has them again when its tab comes back`, marks(front(a)));
    a.ST.vaultRef = null;   // Save of a file from the Documents panel asks the panel first
    await a.files.savePart();
    ok(a.written.join() === 'Part1', `${what}: Save then writes the part to its own file`, JSON.stringify(a.written));
  }
  { // twelve files are open: it is refused, and nothing about the part in front changes
    const a = app();
    for (let i = 0; i < 11; i++) { a.saved(); await a.files.newPart(); }
    a.saved();
    const part = a.ST.part;
    a.said.length = 0;
    await a.drop(file(), () => a.said.some(full));
    ok(a.said.some(full) && a.tabs().count === 12 && a.ST.part === part && a.ST.mode === 'model', `${what} with twelve files open: refused, the part stays in front`, a.said.join(' | '));
    ok(marks(front(a)) === KEPT(false) && !part.openReport, `${what} with twelve files open: the part keeps its file and its Documents mark, and is not marked as changed`, marks(front(a)) + (part.openReport ? ' + the report of the other file' : ''));
    ok(a.said.findLastIndex(full) === a.said.length - 1, `${what} with twelve files open: nothing says after that that it was opened`, a.said.join(' | '));
  }
}

for (const [what, text, opens] of [['A part from a web address', P.toJSON(P.newPart('Other')), true], ['A file from a web address that is not a part', '{"a":1}', false]]) {
  const a = app();
  a.saved();
  globalThis.fetch = async () => new Response(text);
  await a.ST.openLink.openAddress('https://example.com/Other.partcraft.json');
  const kept = opens ? a.tabs().list.find((e) => e.parked)?.parked : front(a);
  ok(a.ST.part.name === (opens ? 'Other' : 'Part1') && !!kept && marks(kept) === KEPT(false), `${what}: the part that was in front keeps its file and its Documents mark`, a.ST.part.name + ' ' + (kept ? marks(kept) : 'no tab'));
  if (opens) ok(!a.ST.saveTarget && !a.ST.vaultRef, `${what}: it has no file to save over, and no Documents mark`, marks(front(a)));
}

for (const [what, file, kind, unsaved] of KINDS.filter((k) => k[2] === 'part')) { // without tabs the opened part takes the place: Save must not write it over the other part's file
  const a = app({ embed: true });
  a.saved();
  await a.drop(file(), () => a.ST.part.name !== 'Part1' && !!a.ST.dirty === unsaved);
  ok(a.ST.part.name !== 'Part1' && !a.tabs().count && !a.ST.saveTarget && !a.ST.vaultRef, `${what} without tabs: it takes the place of the part, with no file to save over and no Documents mark`, a.ST.part.name + ' ' + marks(front(a)));
}

// ---- Close assembly: the part that shows then is saved to its own file or asks for a place, never over another file ----
const onDisk = (name, text, wrote) => { // a file picked with File > Open that Save can write in place
  const f = new File([text], name);
  return Object.assign(f, { writable: true, handle: { kind: 'file', name, getFile: async () => f, createWritable: async () => ({ write: async (b) => { wrote.push(JSON.parse(await b.text()).name); }, close: async () => {} }) } });
};
const rig = () => A.toJSON(A.newAssembly('Rig'));
const save = async (a) => { a.ST.vaultRef = null; await a.files.savePart(); };
{
  const a = app(), wrote = [];
  a.saved();
  await a.files.openFromHost(onDisk('Rig.partcraft-asm.json', rig(), wrote));
  a.ST.vaultRef = { id: 'v2', path: 'Rig.partcraft-asm.json', folder: 'Project' };
  await a.closeAssembly();
  ok(a.ST.mode === 'model' && !a.ST.saveTarget && !a.ST.vaultRef, 'an assembly that was opened is closed: its file and its Documents mark go with it', marks(front(a)));
  await save(a);
  ok(!wrote.length, 'Save then does not write the part over the assembly file', wrote.join());
}
{
  const a = app(), wrote = [];
  a.saved();
  await a.files.openFromHost(onDisk('Rig.partcraft-asm.json', rig(), wrote));
  await a.drop(KINDS.find((k) => k[0].startsWith('A .sc design of one'))[1](), () => a.tabs().count === 3 && a.ST.dirty);
  const rest = a.tabs().list.filter((e) => e.parked).map((e) => e.id);
  for (const id of rest) { await a.ST.tabs.switchTo(id); if (a.ST.mode === 'model') await save(a); }
  ok(rest.length === 2 && !wrote.length, 'a .sc design opened over an assembly: Save in the other tabs writes no part over the assembly file', rest.length + ' ' + wrote.join());
}
for (const [what, file] of KINDS.filter((k) => k[2] === 'part' && !/\.sc /.test(k[0]))) {
  const a = app();
  a.saved(); a.startAssembly('assembly');
  await a.drop(file(), () => a.tabs().count === 2 && a.ST.mode === 'model');
  await wait(() => a.ST.part.name !== 'Part1');
  await a.ST.tabs.switchTo(a.tabs().list.find((e) => e.parked).id);
  await a.closeAssembly();
  const shown = a.ST.part.name, mark = a.ST.vaultRef?.id;
  await save(a);
  ok(shown === 'Part1' || (!mark && !a.written.length), `${what} opened over an assembly started from the part: after Close assembly it is not saved over the part's file`, shown + ' ' + mark + ' ' + a.written.join());
}
{
  const a = app();
  a.saved(); a.startAssembly('assembly'); await a.closeAssembly();
  ok(marks(front(a)) === KEPT(false), 'an assembly started from the part is closed: the part keeps its file and its Documents mark', marks(front(a)));
  a.startAssembly('assembly');
  await a.drop(new File([rig()], 'Rig.partcraft-asm.json'), () => a.tabs().count === 2 && a.ST.asm?.name === 'Rig');
  await a.ST.tabs.switchTo(a.tabs().list.find((e) => e.parked).id);
  await a.closeAssembly();
  ok(a.ST.part.name === 'Part1' && marks(front(a)) === KEPT(false), 'the same after another assembly was opened in between', a.ST.part.name + ' ' + marks(front(a)));
}

done();
