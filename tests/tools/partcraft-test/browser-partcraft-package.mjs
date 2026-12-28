#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-partcraft-package.mjs — MW.1613: the installed package in a plain page and in a module web worker, served from the folder
 * it was installed into (a static page and an import map, no bundler): the same changes give the same volume as in Node.
 * First:  PKG_DIR=<folder> node tools/partcraft-test/test-partcraft-package.mjs
 * Then:   PKG_DIR=<folder> node tools/partcraft-test/browser-partcraft-package.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const dir = path.resolve(process.env.PKG_DIR || '');
assert.ok(process.env.PKG_DIR && fs.existsSync(path.join(dir, 'node_modules/@getcadcraft/partcraft')), 'set PKG_DIR to the folder test-partcraft-package.mjs installed into');
const want = Number(fs.readFileSync(path.join(dir, 'volume.txt'), 'utf8'));
const PKG = './node_modules/@getcadcraft/partcraft';
const steps = `part.step('Block', 'extrude').set({ depth: 30 });
  part.step('HoleSketch').sketch((s) => s.dim('h', 8));
  part.step('HolePattern').remove();`;
fs.writeFileSync(path.join(dir, 'page.html'), `<!doctype html><meta charset="utf-8"><title>package</title>
<script type="importmap">{ "imports": { "@getcadcraft/partcraft": "${PKG}/lib/browser.js" } }</script>
<script type="module">
import { openPart } from '@getcadcraft/partcraft';
try {
  const part = await openPart(await (await fetch('./block.partcraft.json')).text());
  ${steps}
  const b = await part.build();
  const step = await part.export('step');
  const w = new Worker('./worker.js', { type: 'module' });
  const fromWorker = await new Promise((res, rej) => { w.onmessage = (e) => res(e.data); w.onerror = (e) => rej(new Error(e.message)); w.postMessage('go'); });
  // and the worker entry started as the worker itself, talked to by messages
  const w2 = new Worker('${PKG}/lib/worker.js', { type: 'module' });
  let id = 0;
  const ask = (call, ...args) => new Promise((res, rej) => { const n = ++id; const on = (e) => { if (e.data.id !== n) return; w2.removeEventListener('message', on); e.data.error ? rej(new Error(e.data.error)) : res(e.data.value); }; w2.addEventListener('message', on); w2.onerror = (e) => rej(new Error(e.message)); w2.postMessage({ id: n, call, args }); });
  await ask('openPart', await (await fetch('./block.partcraft.json')).text());
  await ask('part', 'step', 'Block', { set: [{ depth: 30 }] });
  const b2 = await ask('part', 'build');
  window.result = { page: b.volume, kernel: b.kernel, step: step.length, worker: fromWorker, messages: b2.volume };
} catch (e) { window.result = { error: e.stack || e.message }; }
</script>`);
fs.writeFileSync(path.join(dir, 'worker.js'), `import { openPart } from '${PKG}/lib/worker.js';
self.onmessage = async () => {
  try {
    const part = await openPart(await (await fetch('./block.partcraft.json')).text());
    ${steps}
    const b = await part.build();
    const step = await part.export('step');
    self.postMessage({ volume: b.volume, kernel: b.kernel, step: step.length });
  } catch (e) { self.postMessage({ error: e.stack || e.message }); }
};
`);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  const p = path.join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(dir) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const { chromium } = await import('playwright-core');
const cache = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cache, build, s)).find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const page = await browser.newPage();
const problems = [], outside = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text() + ' ' + (m.location().url || '')); });
page.context().on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('blob:')) outside.push(r.url()); });
try {
  await page.goto(base + '/page.html', { timeout: 120000 });
  await page.waitForFunction(() => window.result, null, { timeout: 240000 });
  const r = await page.evaluate(() => window.result);
  console.log(JSON.stringify(r), 'node built', want);
  assert.ok(!r.error, r.error);
  assert.ok(Math.abs(r.page - want) < 1e-3, 'the page gives the volume Node gave');
  console.log('ok 1 a plain page (import map) opens, changes, builds and writes STEP: same volume');
  assert.ok(!r.worker.error, r.worker.error);
  assert.ok(Math.abs(r.worker.volume - want) < 1e-3 && r.worker.step > 1000);
  console.log('ok 2 the same calls in a module web worker: same volume');
  assert.ok(r.messages > 60000 && r.messages < 80000);
  console.log('ok 3 the worker entry started as a worker answers messages');
  assert.deepEqual(outside, []);
  assert.deepEqual(problems.filter((p) => !/favicon/.test(p)), []);
  console.log('ok 4 no request outside the folder, no page errors\n\n4 checks passed');
} finally { if (problems.length) console.log('problems', problems.slice(0, 5)); await browser.close(); server.close(); }
