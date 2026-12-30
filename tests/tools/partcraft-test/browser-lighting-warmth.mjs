#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-lighting-warmth.mjs — MW.1559: Warmth and Shadow softness of a lighting in PartCraft, in the lab page.
 *   node tools/partcraft-test/browser-lighting-warmth.mjs --only probe|hq|panel
 * One part a run: High quality runs on the software WebGPU adapter here, a minute or more a picture (run `--only hq` three times).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
import { lightProbe } from '../render-test/light-probe.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const TMP = path.join(REPO, 'tmp/mw1559');
fs.mkdirSync(TMP, { recursive: true });
const BASE = '/assets/apps/partcraft/dev/render/';
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
const fmt = (r) => `edge ${r.width.toFixed(1)} dots, ground ${r.rgb} (R/B ${r.rb.toFixed(3)}, mean ${r.mean.toFixed(1)}), ${r.engine}, ${r.passes} passes, ${(r.ms / 1000).toFixed(1)} s`;

export async function run(h) {
  const { page, ok, pc, shot } = h;
  /** The acceptance numbers for one engine: soft = pictures at softness 0, 50, 100; warm = pictures by kelvin. */
  const judge = (name, soft, warm) => {
    ok(soft[0].width < soft[1].width && soft[1].width < soft[2].width, `${name}: the shadow's edge grows with softness: ${soft.map((s) => s.width.toFixed(1)).join(' < ')} dots`);
    ok(soft[2].width >= 4 * soft[0].width, `${name}: at least four times wider at 100 than at 0 (${(soft[2].width / soft[0].width).toFixed(1)} times)`);
    ok(warm[3000].rb > 1.3, `${name}: 3000 K: red to blue of the lit ground ${warm[3000].rb.toFixed(3)} > 1.3`);
    ok(warm[9000].rb < 0.9, `${name}: 9000 K: red to blue ${warm[9000].rb.toFixed(3)} < 0.9`);
    const means = [3000, 6500, 9000].map((k) => warm[k].mean), spread = (Math.max(...means) - Math.min(...means)) / warm[6500].mean;
    ok(spread < 0.05, `${name}: the ground's mean brightness changes ${(spread * 100).toFixed(1)} % across the three (< 5 %)`);
  };
  const probe = async (settings, extra = {}) => { const r = await page.evaluate(lightProbe, { base: BASE, settings, ...extra }); console.log('    ' + JSON.stringify(settings) + ' ' + (extra.mode || 'fast') + ': ' + fmt(r)); return r; };
  const save = async (name, key) => fs.writeFileSync(path.join(TMP, name + '.png'), Buffer.from((await pc((k) => window[k], key)).split(',')[1], 'base64'));

  if (!only || only === 'probe') {
    console.log('\n== ball above a white ground, the fast render');
    const soft = [];
    for (const v of [0, 50, 100]) { soft.push(await probe({ softness: v }, { keep: '__p' })); await save(`fast-soft-${v}`, '__p'); }
    const warm = {};
    for (const k of [3000, 6500, 9000]) { warm[k] = await probe({ warmth: k }, { keep: '__p' }); await save(`fast-warm-${k}`, '__p'); }
    judge('fast', soft, warm);
    ok(warm[6500].hash === soft[1].hash, 'fast: 6500 K and softness 50 give the same picture as no values at all, dot for dot');
  }
  if (!only || only === 'hq') {
    // a minute or more a picture on the software adapter: two pictures a run, kept in tmp/mw1559/hq.json until all are there
    console.log('\n== ball above a white ground, High quality (WebGPU)');
    const file = path.join(TMP, 'hq.json'), want = [['s0', { softness: 0 }], ['s50', { softness: 50 }], ['s100', { softness: 100 }], ['w3000', { warmth: 3000 }], ['w9000', { warmth: 9000 }]];
    const got = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    let made = 0;
    for (const [key, settings] of want) {
      if (got[key] || made === 2) continue;
      got[key] = await probe(settings, { mode: 'hq', quality: 'draft', size: 72, half: 1, keep: '__p' });
      await save('hq-' + key, '__p');
      fs.writeFileSync(file, JSON.stringify(got));
      made++;
    }
    const left = want.filter(([k]) => !got[k]).length;
    if (left) console.log(`    ${left} picture(s) still to make: run this part again`);
    else {
      judge('High quality', [got.s0, got.s50, got.s100], { 3000: got.w3000, 6500: got.s50, 9000: got.w9000 });
      ok(Object.values(got).every((r) => r.engine === 'webgpu'), 'High quality ran on WebGPU');
    }
  }
  if (only && only !== 'panel') return;

  console.log('\n== the Render workspace');
  await pc(() => { try { localStorage.removeItem('cc-pc-render'); } catch { /* none */ } });
  await h.open();
  const json = await pc(() => {
    const { P, S } = window.partcraft; const part = P.newPart('Ball');
    const a = S.newSketch(); S.addCircle(a, [0, 0], 20);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 18 });
    return P.toJSON(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Ball.partcraft.json'), json);
  await pc(() => window.partcraft.built());
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  // View > Ground shadow on (the menu's own command)
  await pc(() => { if (window.partcraft.view.canvas.dataset.groundShadow !== 'on') document.querySelector('[data-cmd="view-look-shadow"]').click(); });
  await page.selectOption('[data-workspace]', 'render');
  await page.waitForSelector('[data-pcrender-warmth]');
  const state = (fn) => page.evaluate(`(${fn})(window.partcraft.WS.getWorkspace('render')._state)`);
  await state((S) => { S.override = { w: 300, h: 200 }; });
  const type = async (sel, v) => { await page.fill(sel, String(v)); await page.$eval(sel, (e) => e.dispatchEvent(new Event('change'))); };
  const val = (sel) => page.inputValue(sel);
  await page.selectOption('[data-pcrender-lighting]', 'daylight');
  ok(await val('[data-pcrender-warmth-num]') === '6500' && await val('[data-pcrender-softness-num]') === '50', 'Daylight starts at 6500 K and 50');

  // the picture follows the slider
  await page.selectOption('[data-pcrender-quality]', 'draft');
  await page.click('[data-pcrender-go]');
  await page.waitForSelector('[data-pcrender-save]', { timeout: 120000 });
  const meanRb = () => pc(async () => { const img = document.querySelector('[data-pcrender-image]'); await img.decode(); const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let r = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; } return r / b; });
  const before = await meanRb(), src = await page.getAttribute('[data-pcrender-image]', 'src');
  await page.$eval('[data-pcrender-warmth]', (e) => { e.value = '3000'; e.dispatchEvent(new Event('input')); });
  await page.waitForFunction((s) => document.querySelector('[data-pcrender-image]')?.getAttribute('src') !== s, src, { timeout: 60000 });
  const after = await meanRb();
  ok(after > before * 1.1, `moving Warmth redraws the picture on show warmer (red/blue ${before.toFixed(3)} → ${after.toFixed(3)})`);
  await shot('mw1559-panel-follow');
  await page.click('[data-pcrender-close]');
  await page.$eval('[data-pcrender-warmth]', (e) => e.dispatchEvent(new Event('change')));
  ok(await val('[data-pcrender-warmth-num]') === '3000', 'the number box follows the slider');
  await type('[data-pcrender-softness-num]', 80);
  ok(await val('[data-pcrender-softness]') === '80', 'the slider follows a typed number');
  await type('[data-pcrender-softness-num]', 400);
  ok(await val('[data-pcrender-softness-num]') === '80', 'a number out of range is refused');

  // a saved set: export, remove, import
  await page.fill('[data-pcrender-set-name]', 'Warm soft');
  await page.click('[data-pcrender-set-save]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-pcrender-set-to-file]')]);
  const file = path.join(TMP, 'sets.json');
  await dl.saveAs(file);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(saved.sets[0].warmth === 3000 && saved.sets[0].softness === 80, 'the exported file holds 3000 K and 80');
  await page.click('[data-pcrender-set-delete]');
  await page.selectOption('[data-pcrender-lighting]', 'softbox');
  ok(await val('[data-pcrender-warmth-num]') === '6500' && await val('[data-pcrender-softness-num]') === '50', 'the set removed, a ready lighting is back at 6500 K and 50');
  await page.setInputFiles('[data-pcrender-set-from-file]', file);
  await page.waitForFunction(() => document.querySelector('[data-pcrender-warmth-num]')?.value === '3000');
  ok(await val('[data-pcrender-softness-num]') === '80', 'imported: both values are back');
  const old = path.join(TMP, 'old-sets.json');
  fs.writeFileSync(old, JSON.stringify({ kind: 'partcraft-lighting', version: 1, sets: [{ name: 'Old set', lighting: 'daylight', sky: '', brightness: 0.5, ground: true, lamps: [] }] }));
  await page.setInputFiles('[data-pcrender-set-from-file]', old);
  await page.waitForFunction(() => document.querySelector('[data-pcrender-set-name]')?.value === 'Old set');
  ok(await val('[data-pcrender-warmth-num]') === '6500' && await val('[data-pcrender-softness-num]') === '50' && await val('[data-pcrender-brightness]') === '0.5', 'a set file from before loads with 6500 K and 50 and its own brightness');

  // the working view's ground shadow
  const viewShot = async (v) => {
    await type('[data-pcrender-softness-num]', v);
    await page.waitForTimeout(300);
    await shot('mw1559-view-soft-' + v);
    return pc(() => { const c = window.partcraft.view.canvas; window.partcraft.view.render(); const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const g = o.getContext('2d'); g.drawImage(c, 0, 0); return { soft: c.dataset.groundSoftness, shadow: c.dataset.groundShadow, px: Array.from(g.getImageData(0, 0, o.width, o.height).data.filter((_, i) => i % 4 === 0)) }; });
  };
  const hard = await viewShot(50), wide = await viewShot(100);
  console.log('    ground shadow ' + hard.shadow + ', softness ' + hard.soft + ' / ' + wide.soft);
  const levels = (a) => new Set(a.px).size;
  let changed = 0;
  for (let i = 0; i < hard.px.length; i++) if (Math.abs(hard.px[i] - wide.px[i]) > 2) changed++;
  ok(hard.shadow === 'on' && hard.soft === '50' && wide.soft === '100' && changed > 200, `the view's ground shadow follows: ${changed} dots differ between 50 and 100 (${levels(hard)} → ${levels(wide)} shades)`);
  ok(!h.problems.length, 'no errors on the page' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // WebGPU on the software adapter, so High quality runs its own path tracer here
  const h = await startHarness({ ...cliArgs(), exact: false, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-webgpu-adapter=swiftshader'] });
  try { await run(h); } catch (e) { await h.failed(e); }
  await h.finish();
}
