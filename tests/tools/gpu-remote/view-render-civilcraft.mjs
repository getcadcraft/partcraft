#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: fixtures/showcase/civilcraft-hillside.civilcraft.json fixtures/showcase/civilcraft-garden.civilcraft.json fixtures/showcase/civilcraft-subdivision.civilcraft.json
/**
 * view-render-civilcraft.mjs — Render a picture in the real lab CivilCraft page: sample sites (roads, massing, plants, hardscape; a
 * water area is added to the hillside here) rendered with our path tracer, and handed to the C++ engine add-on and the USD / glTF files.
 *   on the GPU workstation: tools/gpu-remote/run.sh --session civilrender --lab -- tools/gpu-remote/view-render-civilcraft.mjs [--only hillside]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from './browser.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SHOTS = path.resolve(arg('--shots', path.join(REPO, 'tmp/shots/civilrender')));
const ONLY = arg('--only', '');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m + (d ? ' (' + d + ')' : '')); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };

/** A sample site; the hillside gets a pond in its lowest corner (the fixtures hold no water area). */
function sample(name) {
  const doc = JSON.parse(fs.readFileSync(path.join(REPO, 'fixtures/showcase', 'civilcraft-' + name + '.civilcraft.json'), 'utf8'));
  if (name !== 'hillside') return doc;
  const pts = doc.points.map((p) => (Array.isArray(p) ? { x: p[1], y: p[2], z: p[3] } : p)).filter((p) => Number.isFinite(p.z));
  if (pts.length) {
    const low = pts.reduce((a, b) => (b.z < a.z ? b : a)), xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const cx = low.x + (low.x < (Math.min(...xs) + Math.max(...xs)) / 2 ? 45 : -45), cy = low.y + (low.y < (Math.min(...ys) + Math.max(...ys)) / 2 ? 30 : -30);
    const ring = Array.from({ length: 33 }, (_, i) => { const a = ((i % 32) / 32) * Math.PI * 2; return [cx + 42 * Math.cos(a), cy + 22 * Math.sin(a), low.z + 1.6]; });
    doc.gis = { layers: [{ id: 'g900', name: 'Water', geom: 'pg', hasZ: true, fields: [{ name: 'AREA_KIND', type: 'text' }], visible: true, color: 'blue', source: { file: '', format: 'OpenStreetMap', crs: null } }], maps: [] };
    doc.gisFeatures = { g900: [[{ t: 'pg', c: [[ring]] }, { AREA_KIND: 'water' }]] };
  }
  return doc;
}

const browser = await launch({ webgpu: true, webgl: true });
const problems = [];
async function open(name, { workspace = '' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off');
      localStorage.setItem('cc-addons:civilcraft', JSON.stringify({ off: {}, on: { 'render-motionguide': true, 'render-blender': true } }));
      localStorage.setItem('civilcraft.render', JSON.stringify({ mode: 'hq', sky: 'physical', size: 'hd', quality: 'good', minutes: 5, denoise: true }));
    } catch { /* */ }
    delete window.showOpenFilePicker; delete window.showSaveFilePicker;
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(name + ' pageerror: ' + e.message));
  // 429: the Library sign-in's own throttle after many test sessions in one hour, nothing of rendering
  page.on('console', (m) => { if (/status of 429/.test(m.text())) return; if (m.type() === 'error' || /i18n|missing/i.test(m.text())) problems.push(name + ' ' + m.type() + ': ' + m.text().slice(0, 300)); });
  page.on('response', (r) => { if (r.status() >= 400 && r.status() !== 429) problems.push(name + ' ' + r.status() + ' ' + r.url()); });
  await page.goto(BASE + '/lab/civilcraft?space=paper' + (workspace ? '&workspace=' + workspace : ''), { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.tour-toast, .nh-offer { display: none !important; }' });
  await page.waitForFunction(() => !!window.civilcraft, null, { timeout: 60000 });
  let chooser = null;
  for (let i = 0; i < 3 && !chooser; i++) {   // the keys are bound a moment after the page is up
    await page.waitForTimeout(3000);
    const c = page.waitForEvent('filechooser', { timeout: 15000 }).catch(() => null);
    await page.keyboard.press('Control+o');
    chooser = await c;
  }
  await chooser.setFiles({ name: name + '.civilcraft.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(sample(name))) });
  await page.waitForTimeout(5000);
  return { ctx, page };
}
const status = (page) => page.$eval('[data-render-status]', (e) => e.textContent).catch(() => '-');
const savePicture = async (page, file) => {
  const data = await page.evaluate(async () => {
    const i = document.querySelector('[data-render-image]');
    if (i.tagName === 'CANVAS') return i.toDataURL('image/png');
    await i.decode();
    const b = await (await fetch(i.src)).blob();
    return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
  });
  fs.writeFileSync(path.join(SHOTS, file), Buffer.from(data.split(',')[1], 'base64'));
};
const openDialog = async (page) => {
  if (!(await page.isVisible('[data-view3d] [data-3d-picture]'))) { await page.keyboard.press('d'); await page.waitForSelector('[data-3d-picture]', { state: 'visible', timeout: 60000 }); await page.waitForTimeout(3000); }
  await page.screenshot({ path: path.join(SHOTS, 'view.png') });
  await page.click('[data-3d-picture]');
  await page.waitForSelector('[data-render-go]', { timeout: 60000 });
};
const render = async (page, label) => {
  const t0 = Date.now();
  await page.click('[data-render-go]');
  await page.waitForFunction(() => !document.querySelector('[data-render-save]').disabled && !/Stop/.test(document.querySelector('[data-render-go]').textContent), null, { timeout: 420000 });
  await savePicture(page, label + '.png');
  ok(true, label + ' rendered', ((Date.now() - t0) / 1000).toFixed(1) + ' s; ' + (await status(page)));
};

try {
  for (const name of ['hillside', 'subdivision', 'garden'].filter((n) => !ONLY || n === ONLY)) {
    console.log('-- ' + name);
    const { ctx, page } = await open(name);
    try {
      if (name === 'hillside') console.log('   ' + await machine(page));
      await openDialog(page);
      await render(page, name + '-1-pathtraced');
      if (name !== 'subdivision') {
        await page.waitForSelector('[data-render-engine] option[value="render-motionguide.cpp"]', { state: 'attached', timeout: 30000 });
        ok((await page.$$('[data-render-engine] option[value="render-blender.cycles"]')).length === 1, 'both engine add-ons are in the Engine list');
        await page.selectOption('[data-render-engine]', 'render-motionguide.cpp');
        await page.selectOption('[data-engine-field="quality"]', 'high');
        await render(page, name + '-2-cpp');
        for (const [id, ext] of [['open.usd', 'usdc'], ['open.glb', 'glb']]) {
          await page.selectOption('[data-render-engine]', id);
          const dl = page.waitForEvent('download', { timeout: 300000 });
          await page.click('[data-render-go]');
          const file = path.join(SHOTS, name + '-scene.' + ext);
          await (await dl).saveAs(file);
          ok(fs.statSync(file).size > 10000, name + ' ' + ext + ' handed over', (fs.statSync(file).size / 1e6).toFixed(1) + ' MB');
        }
        await page.selectOption('[data-render-engine]', 'fast');
        await render(page, name + '-3-fast');
      }
    } catch (e) {
      ok(false, name, e.message.slice(0, 400));
      console.log('   status: ' + await status(page));
      await page.screenshot({ path: path.join(SHOTS, name + '-error.png') }).catch(() => {});
    }
    await ctx.close();
  }
  if (!ONLY || ONLY === 'garden') {
    console.log('-- the command in a ribbon layout');
    const { ctx, page } = await open('garden', { workspace: 'pro-cad1' });
    try {
      await page.keyboard.type('RENDER');
      await page.keyboard.press('Enter');
      await page.waitForSelector('[data-render-go]', { timeout: 90000 });
      ok(true, 'RENDER typed in PRO-cad1 opens the dialog from the plan');
    } catch (e) { ok(false, 'the typed command', e.message.slice(0, 200)); }
    await page.screenshot({ path: path.join(SHOTS, 'pro-cad1.png') }).catch(() => {});
    await ctx.close();
  }
} catch (e) { ok(false, 'the run', e.message.slice(0, 400)); }
ok(!problems.length, 'no errors from the page', problems.slice(0, 8).join(' | ').slice(0, 1500));
await browser.close();
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
