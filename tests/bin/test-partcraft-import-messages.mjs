#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-import-messages.mjs — what the import of a file says.
 *   1. "With exact surfaces" on a STEP of flat facets (the app's own faceted export): the refusal is a sentence, not a message key.
 *   2. The row "Import as a reference body": the label and the sentence beside it each have room.
 *   3. A mesh kept as a scan is reported as the reference body it is, not as a solid body of 0 mm³.
 * The import (drawing-export-ui.js), its readers, the STEP writer and the words are the app's own; the page, the view, the kernel, the
 * conversion engine (it hands the same solid back) and the person's answers are stand-ins.
 *   node bin/test-partcraft-import-messages.mjs [--verbose]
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
const done = () => { console.log(`partcraft import messages: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };   // the app's timers would keep Node waiting
process.on('uncaughtException', (e) => { ok(false, 'uncaught error', String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); done(); });
process.on('unhandledRejection', (e) => { ok(false, 'unhandled rejection', String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); done(); });

// ---- a stand-in for the page: just enough of an element for these modules to mount ----
class El {
  constructor(tag = 'div') { Object.assign(this, { nodeType: 1, tagName: tag, className: '', children: [], dataset: {}, style: {}, attrs: {}, listeners: {}, hidden: false, parentElement: null }); this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false }; }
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
  querySelector() { return null; }
  querySelectorAll() { return []; }
  closest() { return null; }
  contains() { return false; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
}
const store = new Map();
Object.assign(globalThis, {
  window: globalThis,
  document: Object.assign(new El('html'), { head: new El('head'), body: new El('body'), documentElement: new El('html'), createElement: (t) => new El(t), createElementNS: (n, t) => new El(t), createTextNode: (t) => ({ nodeType: 3, textContent: String(t) }), getElementById: () => null, activeElement: null, defaultView: globalThis, adoptedStyleSheets: [] }),
  location: { href: 'http://localhost/', search: '', hash: '', pathname: '/' },
  localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  CSSStyleSheet: class { replaceSync() {} }, requestAnimationFrame: (f) => setTimeout(f, 0),
  addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true,
});
globalThis.self = globalThis.top = globalThis;

// 'three' is an import map entry on the page
const THREE = pathToFileURL(path.join(REPO, 'public_html/assets/vendor/three/current/')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { return next(s === 'three' ? '${THREE}three.module.js' : s.startsWith('three/addons/') ? '${THREE}addons/' + s.slice(13) : s, c); }`));
const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
const words = JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8'));
const I18N = await load('i18n.js');
I18N.init({ locale: 'en', strings: words });
const P = await load('part.js');
const { mountDrawingSheet } = await load('drawing-sheet-ui.js');
const { stepFaceted } = await load('export.js');

// the conversion engine: a worker that gives back the file it was given, as the engine writes a solid of flat facets
const engine = [];
globalThis.Worker = class {
  constructor(url, o) { if (o.name !== 'conversion engine') throw new Error('no worker'); }
  postMessage(m) {
    engine.push(m.op);
    if (m.op === 'open') this.bytes = m.bytes.slice();
    const answer = { init: {}, open: { doc: 1, module: 'step', summary: {} }, measure: { measure: null }, save: { bytes: this.bytes } }[m.op] || {};
    queueMicrotask(() => this.onmessage({ data: { id: m.id, ok: true, ...answer } }));
  }
  terminate() {}
};

/** The import in an empty part, with the person's answers; → what was asked, what the status line said, the part. */
async function importFile(file, opts, ...answers) {
  const part = P.newPart(), hist = new P.History(), said = [], asked = [];
  const ui = { gl: new El('canvas'), sk: new El('canvas'), sheet: new El(), file: new El('input'), drop: new El(), busy: new El(), busyText: new El(), status: new El() };
  const view = { controls: {}, prefs: {}, camState: () => null, view() {}, setHighlight() {}, setPlanesVisible() {}, renderNow() {} };
  const ST = { part, mode: 'model', dirty: false, view, regen: { results: { get: () => ({ status: 'ok' }) }, stats: { volume: 0 } } };   // the kernel built the step
  const nothing = () => {};
  const ask = async (o) => { asked.push(o); return answers.shift() ?? 'cancel'; };
  const drawing = mountDrawingSheet({ ST, ui, hist, asmHist: new P.History(), editor: {}, settings: {}, status: (m) => { said.push(String(m)); }, exact: { state: 'off' }, exactOff: () => true, built: async () => {}, commit: (label, fn) => fn(), endPick: nothing, exitSketch: nothing, renderAll: nothing, renderProps: nothing, updateTools: nothing, confirmDiscard: async () => true, ask, f3: (x) => String(x), commitAsm: nothing });
  await drawing.importMesh(file, opts);
  return { asked, said, part: ST.part };
}
const find = (n, test) => { if (!n || typeof n !== 'object') return null; if (test(n)) return n; for (const c of n.children || []) { const f = find(c, test); if (f) return f; } return null; };

const V = [[0, 0, 0], [20, 0, 0], [20, 10, 0], [0, 10, 0], [0, 0, 5], [20, 0, 5], [20, 10, 5], [0, 10, 5]];
const BLOCK = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];

// ---- 1. a STEP of flat facets, With exact surfaces ----
{
  globalThis.partcraft = { surfaces: { receive: () => { throw new Error('nothing to receive'); } } };   // the Surfaces workspace is there
  const text = stepFaceted({ positions: Float64Array.from(V.flat()), indices: Uint32Array.from(BLOCK.flat()) }, 'block').text;
  ok(/FACETED_BREP\(/.test(text), 'the app wrote the block as flat facets');
  const r = await importFile(new File([text], 'block.step'), { step: true }, 'exact');
  ok(r.asked[0]?.buttons.some((b) => b[0] === 'exact'), 'the import box offers With exact surfaces', JSON.stringify(r.asked[0]?.buttons));
  ok(engine.includes('save'), 'the conversion engine was asked when our own reader found nothing exact', engine.join());
  const want = 'This file cannot be read with exact surfaces: ' + words['nurbs.err.step_empty'];
  ok(r.asked[1]?.text === want, 'the refusal says why in words', JSON.stringify(r.asked[1]?.text));

  // the same reading, as Import… in the Surfaces panel gets it: every refusal of the STEP reader, in the language of the page
  const X = await load('convert/exact.js');
  const why = async (body, t) => { try { await X.exactFromEngine(new File([body], 'a.step'), t ? { t } : {}); return 'read'; } catch (e) { return e.code + ' ' + e.vars?.why; } };
  ok(await why('no such thing', I18N.t) === 'nurbs.ui.exact.err.read ' + words['nurbs.err.step_not'], 'a file that is not STEP: in words', await why('no such thing', I18N.t));
  ok(await why('no such thing') === 'nurbs.ui.exact.err.read nurbs.err.step_not', 'a caller with no words still gets the code');
}

// ---- 2. the row with the tick, its label and a sentence about it ----
{
  const r = await importFile(new File([stepFaceted({ positions: Float64Array.from(V.flat()), indices: Uint32Array.from(BLOCK.flat()) }, 'block').text], 'block.step'), { step: true }, 'cancel');
  const row = find(r.asked[0]?.body, (n) => /pc-mesh-row/.test(n.className) && find(n, (x) => x.dataset?.refImport));
  ok(row && row.children.length === 3 && row.className === 'pc-check pc-mesh-row', 'the row holds the tick, the label and the sentence', row?.className + ' ' + row?.children.length);
  // the columns that apply to it: the last rule of the most classes
  const rules = [...fs.readFileSync(path.join(APP, 'partcraft.css'), 'utf8').matchAll(/^((?:\.pc-check|\.pc-mesh-row)+) \{[^}]*grid-template-columns: ([^;]+);/gm)].map((m) => ({ n: m[1].split('.').length, cols: m[2].match(/minmax\([^)]*\)|\S+/g) }));
  const cols = rules.sort((a, b) => a.n - b.n).at(-1)?.cols || [];
  ok(cols.length === 3 && cols[0] === 'auto' && cols.slice(1).every((c) => /^minmax\(0, \d+fr\)$/.test(c)), 'the label and the sentence share the row, so a long sentence wraps', cols.join(' '));
}

// ---- 3. a mesh that does not close, kept as a scan ----
{
  const fin = [...V, [10, 5, 5], [10, 5, 15], [15, 5, 15]];   // a fin on the top face: not the surface of one solid
  const obj = fin.map((p) => 'v ' + p.join(' ')).join('\n') + '\n' + [...BLOCK, [4, 6, 9], [8, 9, 10]].map((f) => 'f ' + f.map((i) => i + 1).join(' ')).join('\n') + '\n';
  const r = await importFile(new File([obj], 'finscan.obj'), {}, 'scan');
  ok(r.asked[0]?.buttons.some((b) => b[0] === 'scan') && r.part.features[0]?.reference === true, 'the mesh is kept as a reference body', JSON.stringify(r.asked[0]?.buttons.map((b) => b[0])));
  const want = I18N.t('refbody.import.done', { name: 'finscan.obj' });
  ok(r.said.includes(want), 'the status line calls it a reference body', JSON.stringify(r.said));
  ok(!r.said.some((m) => /solid body/.test(m)), 'and not a solid body', JSON.stringify(r.said));

  // a closed mesh whose report also opens by itself is a solid body, as before
  const open = [...BLOCK.slice(0, -1)];   // one triangle short: filled on opening, and reported
  const s = await importFile(new File([V.map((p) => 'v ' + p.join(' ')).join('\n') + '\n' + open.map((f) => 'f ' + f.map((i) => i + 1).join(' ')).join('\n') + '\n'], 'block.obj'), {}, 'new');
  ok(s.said.some((m) => m.startsWith('block.obj is a solid body:')) && !s.part.features[0]?.reference, 'a mesh that closes is a solid body, as before', JSON.stringify(s.said));
}

done();
