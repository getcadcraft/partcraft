#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: fixtures/showcase/modelcraft-cliffside-house.modelcraft
/**
 * view-realistic.mjs — the Realistic face style in the real lab ModelCraft page: a showcase house is opened, shot Shaded and then
 * Realistic at each quality, the passes are counted and timed, a PNG is exported, and the style and quality are checked to stick.
 *   on the GPU workstation: tools/gpu-remote/run.sh --session realistic --lab -- tools/gpu-remote/view-realistic.mjs [--file name]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from './browser.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const FILE = arg('--file', 'modelcraft-cliffside-house.modelcraft');
const SHOTS = path.resolve(arg('--shots', path.join(REPO, 'tmp/shots/realistic')));
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m + (d ? ' (' + d + ')' : '')); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); } catch { /* */ } delete window.showOpenFilePicker; });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { // compiler warnings (D3D writes them for three.js's own shaders) are not errors; a shader that fails says so as an error
  if (m.type() === 'error' && /THREE|WebGL|shader|Uncaught/i.test(m.text())) problems.push(m.text());
});
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const shot = async (name) => page.locator('[data-mc-gl], canvas').first().screenshot({ path: path.join(SHOTS, name + '.png') });
try {
  await page.goto(BASE + '/lab/modelcraft?space=paper', { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.tour-toast, .nh-offer { display: none !important; }' });
  console.log('   ' + await machine(page));
  const text = fs.readFileSync(path.join(REPO, 'fixtures/showcase', FILE), 'utf8');
  const chooser = page.waitForEvent('filechooser', { timeout: 20000 });
  await page.keyboard.press('Control+o');
  await (await chooser).setFiles({ name: FILE, mimeType: 'application/json', buffer: Buffer.from(text) });
  await page.waitForFunction(() => window.modelcraft.model.defs.size > 1 && !window.modelcraft.view.building, null, { timeout: 90000 });
  await page.waitForTimeout(2500);
  await shot('0-shaded');
  ok(await page.$eval('[data-style-quality]', (e) => e.disabled), 'the slider is off while the style is Shaded');
  await page.$eval('[data-style-mode]', (e) => { e.value = 'realistic'; e.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(1500);
  ok(await page.$eval('[data-style-quality]', (e) => !e.disabled && e.value === '0'), 'Realistic turns the slider on, at Low');
  await shot('1-low');
  for (const [i, q] of ['medium', 'high', 'extreme'].entries()) {
    const t0 = Date.now();
    await page.$eval('[data-style-quality]', (e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }, String(i + 1));
    await page.waitForFunction(() => { const r = window.modelcraft.view.real; return r.done === r.passes && !r.refining; }, null, { timeout: 240000 });
    ok(true, q + ' finished', (await page.evaluate(() => window.modelcraft.view.real.done)) + ' passes, ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
    await page.waitForTimeout(200);
    await shot((i + 2) + '-' + q);
  }
  const png = await page.evaluate(async () => { const t0 = performance.now(); const b = await window.modelcraft.view.png(2); const u = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); return { u, ms: performance.now() - t0 }; });
  fs.writeFileSync(path.join(SHOTS, '5-export-2x-extreme.png'), Buffer.from(png.u.split(',')[1], 'base64'));
  ok(png.u.length > 100000, 'PNG export at twice the size, Extreme', (png.ms / 1000).toFixed(1) + ' s');
  ok(await page.evaluate(() => localStorage.getItem('modelcraft.renderQuality') === 'extreme'), 'the quality is remembered');
  await page.$eval('[data-style-mode]', (e) => { e.value = 'shaded'; e.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(1200);
  await shot('6-shaded-again');
  ok(await page.evaluate(() => !window.modelcraft.view.real.on && window.modelcraft.view.scene.environment === null), 'back to Shaded: studio light gone');
  // the layout people get by default: are the style list and the slider there to use?
  await page.goto(BASE + '/lab/modelcraft?space=paper&workspace=pro-cad1', { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.tour-toast, .nh-offer { display: none !important; }' });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(SHOTS, '7-pro-cad1.png') });
  console.log('   pro-cad1: ' + await page.evaluate(() => ['[data-style-mode]', '[data-style-quality]'].map((q) => { const e = document.querySelector(q), r = e.getBoundingClientRect(); return q + (r.width && r.height ? ' shown at ' + Math.round(r.x) + ',' + Math.round(r.y) : ' not on screen, inside ' + (e.closest('[id],[data-ws-panel],section')?.outerHTML.slice(0, 120) || '?')); }).join(' | ')));
} catch (e) {
  ok(false, 'the run', e.message);
  await page.screenshot({ path: path.join(SHOTS, 'error.png') }).catch(() => {});
}
ok(!problems.length, 'no errors from the page or the graphics', problems.slice(0, 3).join(' | ').slice(0, 600));
await browser.close();
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
