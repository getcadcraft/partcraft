#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-mesh-read-stop.mjs — 0.16: an STL / OBJ / PLY / 3MF read in mesh-read-worker.js (run here on worker_threads) gives what
 * the page reader gives (same arrays, counts, box, report), a broken file the same error code, a stopped read rejects and ends
 * its worker, and a worker that cannot start falls back to the page reader (never after Stop).
 *   node tools/partcraft-test/test-mesh-read-stop.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev');
const imp = (f) => import(pathToFileURL(path.join(DEV, f)));
(await imp('i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const MI = await imp('meshimport.js'), X = await imp('export.js');
const { readMeshAsync } = await imp('mesh-read-async.js');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const same = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;
const box = (p) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p[i]); hi[i % 3] = Math.max(hi[i % 3], p[i]); } return JSON.stringify([lo, hi]); };

// the module worker on worker_threads, with the few browser names it uses
const made = [];
const makeWorker = () => {
  const src = `const { parentPort } = require('node:worker_threads'); const q = []; globalThis.self = { postMessage: (m, t) => parentPort.postMessage(m, t) };
    parentPort.on('message', (d) => (self.onmessage ? self.onmessage({ data: d }) : q.push(d)));
    import(${JSON.stringify(pathToFileURL(path.join(DEV, 'mesh-read-worker.js')).href)});`;
  const w = new Worker(src, { eval: true });
  const face = { dead: false, onmessage: null, onerror: null, postMessage: (m, t) => w.postMessage(m, t), terminate() { this.dead = true; w.terminate(); } };
  w.on('message', (data) => face.onmessage?.({ data }));
  w.on('error', (e) => face.onerror?.(e));
  made.push(face);
  return face;
};

// a wavy grid sheet closed into a block, written four ways
const N = 60, verts = [], tris = [];
const id = (i, j, top) => (top ? (N + 1) * (N + 1) : 0) + j * (N + 1) + i;
for (const top of [0, 1]) for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) verts.push([i, j, top ? 20 + Math.sin(i / 5) * Math.cos(j / 7) : 0]);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  tris.push([id(i, j, 1), id(i + 1, j, 1), id(i + 1, j + 1, 1)], [id(i, j, 1), id(i + 1, j + 1, 1), id(i, j + 1, 1)]);
  tris.push([id(i, j, 0), id(i + 1, j + 1, 0), id(i + 1, j, 0)], [id(i, j, 0), id(i, j + 1, 0), id(i + 1, j + 1, 0)]);
}
const side = (a, b) => { tris.push([a[0], b[0], b[1]], [a[0], b[1], a[1]]); };
for (let i = 0; i < N; i++) {
  side([id(i, 0, 0), id(i, 0, 1)], [id(i + 1, 0, 0), id(i + 1, 0, 1)]); side([id(i + 1, N, 0), id(i + 1, N, 1)], [id(i, N, 0), id(i, N, 1)]);
  side([id(0, i + 1, 0), id(0, i + 1, 1)], [id(0, i, 0), id(0, i, 1)]); side([id(N, i, 0), id(N, i, 1)], [id(N, i + 1, 0), id(N, i + 1, 1)]);
}
const enc = (s) => new TextEncoder().encode(s);
const mesh = { positions: Float32Array.from(verts.flat()), indices: Uint32Array.from(tris.flat()) };
const yUp = { positions: Float32Array.from(verts.flatMap((v) => [v[0], v[2], -v[1]])), indices: mesh.indices };   // stlBinary turns Y up back to Z up
const files = {
  'b.stl': new Uint8Array(X.stlBinary(yUp, 'b')),
  'b.obj': enc(verts.map((v) => 'v ' + v.join(' ')).join('\n') + '\n' + tris.map((t) => 'f ' + t.map((i) => i + 1).join(' ')).join('\n') + '\n'),
  'b.ply': enc(`ply\nformat ascii 1.0\nelement vertex ${verts.length}\nproperty float x\nproperty float y\nproperty float z\nelement face ${tris.length}\nproperty list uchar int vertex_indices\nend_header\n` + verts.map((v) => v.join(' ')).join('\n') + '\n' + tris.map((t) => '3 ' + t.join(' ')).join('\n') + '\n'),
  'b.3mf': new Uint8Array(X.zipStored([{ name: '[Content_Types].xml', data: enc('<Types/>') }, { name: '3D/3dmodel.model', data: enc(`<?xml version="1.0"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>${verts.map((v) => `<vertex x="${v[0]}" y="${v[1]}" z="${v[2]}"/>`).join('')}</vertices><triangles>${tris.map((t) => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`).join('')}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>`) }])),
};

for (const [name, bytes] of Object.entries(files)) {
  const read = await MI.readMeshFile(bytes, name), fixed = MI.repairMesh(read);
  const stages = [];
  const len = bytes.length;
  const r = await readMeshAsync(bytes, name, { makeWorker, onStage: (s) => stages.push(s), onPage: () => stages.push('page') });
  ok(stages.join() === 'repair', name + ': read in the worker (' + stages + ')');
  ok(bytes.length === len, name + ": the caller's bytes are kept");
  ok(r.fixed.report.triangles === fixed.report.triangles && r.fixed.report.vertices === fixed.report.vertices && r.fixed.report.triangles === tris.length, `${name}: the same counts (${r.fixed.report.triangles} triangles)`);
  ok(box(r.fixed.positions) === box(fixed.positions), name + ': the same bounding box');
  ok(same(r.fixed.positions, fixed.positions) && same(r.fixed.indices, fixed.indices), name + ': the same arrays');
  ok(JSON.stringify(r.fixed.report) === JSON.stringify(fixed.report) && r.read.unit === read.unit && r.read.format === read.format && JSON.stringify(r.read.notes) === JSON.stringify(read.notes), name + ': the same report, unit, format and notes');
  ok(made.at(-1).dead, name + ': its worker is ended');
}
{ // a broken file: the reader's own code
  let a = null, b = null;
  try { await MI.readMeshFile(enc('not a mesh'), 'x.ply'); } catch (e) { a = e.code; }
  try { await readMeshAsync(enc('not a mesh'), 'x.ply', { makeWorker }); } catch (e) { b = e.code; }
  ok(a && a === b, 'a broken file: the same error code ' + a + ' / ' + b);
}
{ // Stop: before the start, and while the worker is at it
  const ctl = new AbortController(); let page = 0, err = null;
  const p = readMeshAsync(files['b.obj'], 'b.obj', { makeWorker, signal: ctl.signal, onPage: () => page++ });
  ctl.abort();
  try { await p; } catch (e) { err = e; }
  ok(err?.stopped === true && made.at(-1).dead && !page, 'a stopped read rejects, ends its worker, reads nothing on the page');
  const n = made.length; err = null;
  try { await readMeshAsync(files['b.obj'], 'b.obj', { makeWorker, signal: ctl.signal }); } catch (e) { err = e; }
  ok(err?.stopped === true && made.length === n, 'already stopped: no worker is started');
  const again = await readMeshAsync(files['b.obj'], 'b.obj', { makeWorker });
  ok(again.fixed.report.triangles === tris.length, 'the next read starts a fresh worker and works');
}
{ // a worker that cannot start
  let page = 0;
  const r = await readMeshAsync(files['b.stl'], 'b.stl', { makeWorker: () => { throw new Error('no'); }, onPage: () => page++ });
  ok(page === 1 && r.fixed.report.triangles === tris.length, 'no worker: read on the page');
  const bad = () => { const w = { postMessage() {}, terminate() {} }; setTimeout(() => w.onerror?.({ message: 'load failed' }), 5); return w; };
  const r2 = await readMeshAsync(files['b.stl'], 'b.stl', { makeWorker: bad, onPage: () => page++ });
  ok(page === 2 && r2.fixed.report.triangles === tris.length, 'a worker that fails while loading: read on the page');
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
