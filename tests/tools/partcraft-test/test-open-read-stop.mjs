#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-open-read-stop.mjs: 0.16: STEP, BREP, .3dm, DXF, DWG, KiCad, .sc, .fcstd and .sldprt read in open-read-worker.js (run here on
 * worker_threads) give what the same reader gives on the page; a broken file the same error code; a stopped read rejects with
 * `stopped`, ends its worker and delivers nothing later; a worker that cannot start falls back to the page (never after Stop).
 *   node tools/partcraft-test/test-open-read-stop.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import * as DWGFX from './dwg3d-fixture.mjs';
import * as FCFX from './fcstd-fixtures.mjs';
import * as SWFX from './sldprt-fixtures.mjs';
import * as SCFX from './sc-fixtures.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev');
const imp = (f) => import(pathToFileURL(path.join(DEV, f)));
const strings = JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8'));
(await imp('i18n.js')).init({ locale: 'en', strings });
const { readInWorker, isStopped } = await imp('open-read.js');
const { run } = await imp('open-read-kinds.js');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
// everything in an answer, typed arrays and Maps included, as one string
const sig = (v) => JSON.stringify(v, (k, x) => (ArrayBuffer.isView(x) ? Array.from(x) : x instanceof Map ? ['map', ...x] : x instanceof Set ? ['set', ...x] : typeof x === 'function' ? 'FUNCTION' : x));

const made = [];
const makeWorker = () => {
  const src = `const { parentPort } = require('node:worker_threads'); const q = []; globalThis.self = { postMessage: (m, t) => parentPort.postMessage(m, t) };
    parentPort.on('message', (d) => (self.onmessage ? self.onmessage({ data: d }) : q.push(d)));
    import(${JSON.stringify(pathToFileURL(path.join(DEV, 'open-read-worker.js')).href)});`;
  const w = new Worker(src, { eval: true });
  const face = { dead: false, onPage: false, onmessage: null, onerror: null, postMessage: (m, t) => w.postMessage(m, t), terminate() { this.dead = true; w.terminate(); } };
  w.on('message', (data) => { if (data.onPage) face.onPage = true; face.onmessage?.({ data }); });
  w.on('error', (e) => face.onerror?.(e));
  made.push(face);
  return face;
};

const FCP = await imp('fcstd-part.js'), SWP = await imp('sldprt-part.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const enc = (s) => new TextEncoder().encode(s);
const u8 = (b) => new Uint8Array(b);
const KICAD = `(kicad_pcb (version 20221018) (general (thickness 1.6)) (gr_rect (start 0 0) (end 40 30) (stroke (width 0.1) (type solid)) (layer "Edge.Cuts")))`;
const CASES = [
  ['STEP', 'solid', 'box.step', u8(fs.readFileSync(path.join(REPO, 'fixtures/step/box.step'))), { fmt: 'step' }],
  ['BREP', 'solid', 'box_hole.brep', u8(fs.readFileSync(path.join(REPO, 'tools/partcraft-test/fixtures-brep/box_hole.brep'))), { fmt: 'brep' }],
  ['3DM', 'solid', 'plate.3dm', u8(fs.readFileSync(path.join(REPO, 'tools/partcraft-test/mw391-plate.3dm'))), { fmt: '3dm' }],
  ['DXF', 'drawing', 'solids.dxf', enc(DWGFX.dxfText()), { isDxf: true }],
  ['DWG', 'drawing', 'solids.dwg', u8(DWGFX.dwgBytes()), { isDxf: false }],
  ['KiCad', 'kicad', 'board.kicad_pcb', enc(KICAD), {}],
  ['SC', 'sc', 'box.sc', u8(SCFX.makeDesign({ bodies: [{ name: 'Box', bytes: SCFX.encodeBody(SCFX.box().solid) }] })), {}],
  ['FCStd', 'fcstd', 'plate.FCStd', u8(FCFX.plateDocument().bytes || FCFX.plateDocument()), {}],
  ['SLDPRT', 'sw', 'box.sldprt', u8(SWFX.part(SWFX.boxNodes(0.01, 0.02, 0.03))), {}],
];

for (const [label, kind, name, bytes, data] of CASES) {
  let page;
  try { page = await run(kind, bytes.slice(), name, data); } catch (e) { fail++; console.log('  FAIL ' + label + ' page reader: ' + (e.code || e.message)); continue; }
  const before = made.length;
  let got;
  try { got = await readInWorker(kind, bytes, name, { data, makeWorker }); } catch (e) { fail++; console.log('  FAIL ' + label + ' worker: ' + (e.code || e.message)); continue; }
  const w = made[before];
  if (kind === 'fcstd' || kind === 'sw') {   // the document stays in the worker: planning from it gives what planning on the page gives
    const plan = kind === 'fcstd' ? (d) => FCP.planImport(d, { M, name: 'p' }) : (d) => SWP.planPart(d, { M, name: 'p' });
    const [a, b] = [await plan(page.doc), await plan(got.doc)];
    ok(sig(a.part.features) === sig(b.part.features) && a.part.features.length > 0, label + ': the plan from the worker is the page plan');
    ok(!w.dead, label + ': the worker is kept while the document is in use');
    got.doc.dispose();
  } else if (label === 'DWG') ok(sig(got.gathered) === sig(page.gathered), 'DWG: the worker gathers the same solids');   // the written test file carries its own times
  else ok(sig(got) === sig(page), label + ': the worker gives what the page gives');
  ok(kind === 'fcstd' || kind === 'sw' || !sig(got).includes('"FUNCTION"'), label + ': nothing in the answer is a function');
  ok(w && w.dead, label + ': its worker is ended');
  ok(bytes.length > 0, label + ': the caller keeps its bytes');
  console.log('  ' + label + (w.onPage ? ' (read on the page: the answer cannot cross)' : ''));

  // Stop: at once, and nothing arrives afterwards
  const ac = new AbortController();
  let delivered = false, err = null;
  const at = made.length;
  const p = readInWorker(kind, bytes, name, { data, signal: ac.signal, makeWorker }).then(() => { delivered = true; }, (e) => { err = e; });
  ac.abort();
  await p;
  await new Promise((r) => setTimeout(r, 200));
  ok(!delivered && isStopped(err), label + ': a stopped read rejects with stopped');
  ok(made[at].dead, label + ': a stopped read ends its worker');
}

// a broken file: the same code as on the page
for (const [label, kind, data] of [['STEP', 'solid', { fmt: 'step' }], ['DXF', 'drawing', { isDxf: true }], ['DWG', 'drawing', { isDxf: false }]]) {
  let a, b;
  await run(kind, enc('not a file at all'), 'x', data).catch((e) => { a = e.code || e.message; });
  await readInWorker(kind, enc('not a file at all'), 'x', { data, makeWorker }).catch((e) => { b = e.code || e.message; });
  ok(!!a && a === b, label + ': a broken file says the same (' + a + ' / ' + b + ')');
}

// no worker: the page reads; after Stop it does not
let onPage = false;
const r = await readInWorker('kicad', enc(KICAD), 'b.kicad_pcb', { makeWorker: () => { throw new Error('no workers'); }, onPage: () => { onPage = true; } });
ok(onPage && !!r.made?.part, 'no worker: read on the page, the card told first');
const ac = new AbortController(); ac.abort();
await readInWorker('kicad', enc(KICAD), 'b', { signal: ac.signal, makeWorker: () => { throw new Error('x'); } }).then(() => ok(false, 'read after Stop'), (e) => ok(isStopped(e), 'after Stop nothing is read'));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
