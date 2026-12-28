#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: heavy
/**
 * view-render-blender.mjs — the render-blender add-on end to end: the lab ModelCraft page, Render a picture, the connector on this
 * machine, a real Blender. Start the connector first; give its token in CC_BLENDER_TOKEN. Cycles on the processor, so it is slow.
 *   node tools/gpu-remote/view-render-blender.mjs [--file name] [--quality low] [--device cpu] [--shots dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from './browser.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const FILE = arg('--file', 'modelcraft-cliffside-house.modelcraft');
const QUALITIES = arg('--quality', 'low').split(',');
const DEVICE = arg('--device', 'cpu');
const SHOTS = path.resolve(arg('--shots', path.join(REPO, 'tmp/shots/render-blender')));
const token = process.env.CC_BLENDER_TOKEN || '';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m + (d ? ' (' + d + ')' : '')); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await ctx.addCookies(labCookie());
await ctx.grantPermissions(['local-network-access'], { origin: new URL(BASE).origin }).catch(() => {});
await ctx.addInitScript((tok) => {
  try {
    localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off');
    localStorage.setItem('cc-addons:modelcraft', JSON.stringify({ off: {}, on: { 'render-blender': true } }));
    localStorage.setItem('cc-render-blender', JSON.stringify({ address: 'http://127.0.0.1:8766', token: tok }));
  } catch { /* */ }
  delete window.showOpenFilePicker;
}, token);
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('  pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || /add-ons/i.test(m.text())) console.log('  console: ' + m.text().slice(0, 200)); });
try {
  await page.goto(BASE + '/lab/modelcraft?space=paper', { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.tour-toast, .nh-offer { display: none !important; }' });
  const chooser = page.waitForEvent('filechooser', { timeout: 30000 });
  await page.keyboard.press('Control+o');
  await (await chooser).setFiles({ name: FILE, mimeType: 'application/json', buffer: fs.readFileSync(path.join(REPO, 'fixtures/showcase', FILE)) });
  await page.waitForFunction(() => window.modelcraft.model.defs.size > 1 && !window.modelcraft.view.building, null, { timeout: 120000 });
  await page.waitForTimeout(3000);
  await page.$eval('[data-export="render"]', (e) => e.click());
  await page.waitForSelector('[data-render-engine] option[value="render-blender.cycles"]', { state: 'attached', timeout: 30000 });
  ok(true, 'the add-on is in the Engine list');
  await page.selectOption('[data-render-engine]', 'render-blender.cycles');
  for (const q of QUALITIES) {
    await page.selectOption('[data-engine-field="quality"]', q);
    await page.selectOption('[data-engine-field="device"]', DEVICE);
    const before = await page.evaluate(() => document.querySelector('img[data-render-image]')?.src || '');
    const t0 = Date.now();
    await page.click('[data-render-go]');
    const end = await (await page.waitForFunction((b) => { const i = document.querySelector('img[data-render-image]'); if (i && i.src !== b) return 'picture'; const s = [...document.querySelectorAll('dialog[open] [role="status"], dialog[open] p')].map((e) => e.textContent).find((x) => /could not|failed|stopped/i.test(x)); return s || false; }, before, { timeout: 1500000, polling: 1000 })).jsonValue();
    if (end !== 'picture') throw new Error(end);
    const got = await page.evaluate(async () => { const i = document.querySelector('img[data-render-image]'); const b = await (await fetch(i.src)).blob(); return { w: i.naturalWidth, h: i.naturalHeight, u: await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }) }; });
    fs.writeFileSync(path.join(SHOTS, 'blender-' + q + '.png'), Buffer.from(got.u.split(',')[1], 'base64'));
    ok(true, q + ' rendered by Blender', got.w + ' x ' + got.h + ', ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  }
} catch (e) { ok(false, e.message.slice(0, 300)); await page.screenshot({ path: path.join(SHOTS, 'fail.png') }).catch(() => {}); }
await browser.close();
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
