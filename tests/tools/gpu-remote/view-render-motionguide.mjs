#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: fixtures/showcase/modelcraft-cliffside-house.modelcraft
/**
 * view-render-motionguide.mjs — the render-motionguide add-on (C++ renderer as WebAssembly) in the real lab ModelCraft page: the add-on
 * is switched on, a showcase house is opened, and the Render dialog draws it with every pass, then at Extreme quality; cancel works.
 *   on the GPU workstation: tools/gpu-remote/run.sh --session motionguide --lab -- tools/gpu-remote/view-render-motionguide.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from './browser.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const FILE = arg('--file', 'modelcraft-cliffside-house.modelcraft');
const SHOTS = path.resolve(arg('--shots', path.join(REPO, 'tmp/shots/motionguide')));
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m + (d ? ' (' + d + ')' : '')); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => {
  try {
    localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off');
    localStorage.setItem('cc-addons:modelcraft', JSON.stringify({ off: {}, on: { 'render-motionguide': true } }));
  } catch { /* */ }
  delete window.showOpenFilePicker;
});
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && /motionguide|wasm|WebAssembly|Content Security|worker/i.test(m.text())) problems.push(m.text()); });
const workers = [];
page.on('worker', (w) => workers.push(w.url()));
const status = () => page.$eval('[data-render-status]', (e) => e.textContent);
const render = async (name, opts) => {
  for (const [k, v] of Object.entries(opts)) await page.selectOption('[data-engine-field="' + k + '"]', v);
  const before = await page.evaluate(() => document.querySelector('img[data-render-image]')?.src || '');
  const t0 = Date.now();
  await page.click('[data-render-go]');
  await page.waitForFunction((b) => { const i = document.querySelector('img[data-render-image]'); return i && i.src !== b && i.complete; }, before, { timeout: 180000 });
  const got = await page.evaluate(async () => { const i = document.querySelector('img[data-render-image]'); await i.decode(); const b = await (await fetch(i.src)).blob(); return { w: i.naturalWidth, h: i.naturalHeight, u: await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }) }; });
  fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(got.u.split(',')[1], 'base64'));
  ok(true, name + ' drawn', got.w + ' x ' + got.h + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s; ' + (await status()));
};
try {
  await page.goto(BASE + '/lab/modelcraft?space=paper', { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.tour-toast, .nh-offer { display: none !important; }' });
  console.log('   ' + await machine(page));
  const chooser = page.waitForEvent('filechooser', { timeout: 30000 });
  await page.keyboard.press('Control+o');
  await (await chooser).setFiles({ name: FILE, mimeType: 'application/json', buffer: fs.readFileSync(path.join(REPO, 'fixtures/showcase', FILE)) });
  await page.waitForFunction(() => window.modelcraft.model.defs.size > 1 && !window.modelcraft.view.building, null, { timeout: 120000 });
  await page.waitForTimeout(3000);
  await page.$eval('[data-export="render"]', (e) => e.click());
  await page.waitForSelector('[data-render-engine] option[value="render-motionguide.cpp"]', { state: 'attached', timeout: 30000 });
  ok(true, 'the add-on is in the Engine list');
  await page.selectOption('[data-render-engine]', 'render-motionguide.cpp');
  ok(await page.$eval('[data-engine-field="quality"]', (e) => e.value === 'low'), 'quality starts at Low');
  await page.selectOption('[data-render-size]', 'hd');
  await render('1-shaded-low', { pass: 'shaded', quality: 'low' });
  await render('2-wire-high', { pass: 'wire', quality: 'high' });
  await render('3-depth-medium', { pass: 'depth', quality: 'medium' });
  await render('4-ids-low', { pass: 'ids', quality: 'low' });
  await render('5-shaded-extreme', { pass: 'shaded', quality: 'extreme' });
  await page.screenshot({ path: path.join(SHOTS, '6-dialog.png') });
  ok(workers.some((u) => u.includes('render-motionguide')), 'it drew in the add-on\'s worker');
  await page.selectOption('[data-render-size]', 'uhd');
  await page.click('[data-render-go]');
  await page.waitForFunction(() => /\d+\s*%/.test(document.querySelector('[data-render-status]').textContent), null, { timeout: 60000 });
  await page.click('[data-render-go]');
  await page.waitForTimeout(800);
  ok(/stop/i.test(await status()), 'cancel stops a 4K Extreme render', await status());
} catch (e) {
  ok(false, 'the run', e.message.slice(0, 400));
  console.log('   status: ' + await status().catch(() => '-'));
  await page.screenshot({ path: path.join(SHOTS, 'error.png') }).catch(() => {});
}
ok(!problems.length, 'no errors from the page', problems.slice(0, 3).join(' | ').slice(0, 600));
await browser.close();
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
