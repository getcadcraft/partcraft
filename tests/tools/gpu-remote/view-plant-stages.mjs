#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: fixtures/showcase/civilcraft-garden.civilcraft.json
/**
 * view-plant-stages.mjs — "Show planting at" in the real lab CivilCraft page: the sample garden rendered with our path tracer at planting and
 * at maturity from the same camera, and the dialog, the plant schedule's spacing and ModelCraft / BimCraft modules loading.
 *   tools/gpu-remote/run.sh --session stages --lab --no-detach -- tools/gpu-remote/view-plant-stages.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from './browser.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(REPO, 'tmp/shots/plant-stages');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m + (d ? ' (' + d + ')' : '')); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
const browser = await launch({ webgpu: true, webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => {
  try {
    localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off');
    localStorage.setItem('civilcraft.render', JSON.stringify({ mode: 'hq', sky: 'physical', size: 'hd', quality: 'good', minutes: 5, denoise: true }));
  } catch { /* */ }
  delete window.showOpenFilePicker; delete window.showSaveFilePicker;
});
const page = await ctx.newPage();
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('response', (r) => { if (r.status() >= 400 && r.status() !== 429) problems.push(r.status() + ' ' + r.url()); });
page.on('console', (m) => { if (/status of 429/.test(m.text())) return; if (m.type() === 'error' || /i18n|missing/i.test(m.text())) problems.push(m.type() + ': ' + m.text().slice(0, 300)); });
try {
  await page.goto(BASE + '/lab/civilcraft?space=paper', { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.tour-toast, .nh-offer { display: none !important; }' });
  await page.waitForFunction(() => !!window.civilcraft, null, { timeout: 60000 });
  console.log('   ' + await machine(page));
  let chooser = null;
  for (let i = 0; i < 3 && !chooser; i++) {
    await page.waitForTimeout(3000);
    const c = page.waitForEvent('filechooser', { timeout: 15000 }).catch(() => null);
    await page.keyboard.press('Control+o');
    chooser = await c;
  }
  await chooser.setFiles({ name: 'garden.civilcraft.json', mimeType: 'application/json', buffer: fs.readFileSync(path.join(REPO, 'fixtures/showcase/civilcraft-garden.civilcraft.json')) });
  await page.waitForTimeout(5000);
  await page.evaluate(() => window.civilcraft.landscape.setActive(true));
  const setStage = async (value, shot) => {
    await page.evaluate(() => window.civilcraft.landscape.command('ls-size'));
    await page.waitForSelector('[data-ls-stage]');
    const labels = await page.$$eval('[data-ls-stage] option', (o) => o.map((x) => x.textContent));
    await page.selectOption('[data-ls-stage]', value);
    if (shot) { await page.screenshot({ path: path.join(SHOTS, shot) }); console.log('   choices: ' + labels.join(' | ')); }
    await page.click('[data-ls-stage-close]');
    return page.evaluate(() => window.civilcraft.project.state.landscape.show);
  };
  const render = async (label) => {
    if (!(await page.isVisible('[data-view3d] [data-3d-picture]'))) { await page.keyboard.press('d'); await page.waitForSelector('[data-3d-picture]', { state: 'visible', timeout: 60000 }); }
    await page.waitForTimeout(3000);
    await page.click('[data-3d-picture]');
    await page.waitForSelector('[data-render-go]', { timeout: 60000 });
    ok((await page.$('[data-render-planting]')) === null, 'CivilCraft has no second control in the Render dialog');
    await page.click('[data-render-go]');
    await page.waitForFunction(() => !document.querySelector('[data-render-save]').disabled && !/Stop/.test(document.querySelector('[data-render-go]').textContent), null, { timeout: 420000 });
    const data = await page.evaluate(async () => {
      const i = document.querySelector('[data-render-image]');
      if (i.tagName === 'CANVAS') return i.toDataURL('image/png');
      await i.decode();
      const b = await (await fetch(i.src)).blob();
      return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
    });
    fs.writeFileSync(path.join(SHOTS, label + '.png'), Buffer.from(data.split(',')[1], 'base64'));
    ok(true, label + ' rendered', await page.$eval('[data-render-status]', (e) => e.textContent));
    await page.click('[data-render-close]');
  };
  ok(await page.isChecked('[data-ls-planmature]'), 'plans always show mature spread: on by default');
  if (!(await page.isVisible('[data-ls-planmature]'))) await page.click('#cv-ls-plants-h');   // the panel's sections open folded
  await page.uncheck('[data-ls-planmature]');
  ok(await page.evaluate(() => window.civilcraft.project.state.landscape.planMature === false), 'turned off, kept in the project');
  await page.check('[data-ls-planmature]');
  ok(await page.evaluate(() => window.civilcraft.project.state.landscape.planMature === undefined), 'turned on again');
  await page.locator('[data-ls-plants]').screenshot({ path: path.join(SHOTS, 'panel.png') });
  ok((await setStage('mature', 'dialog.png')) === 'mature', 'default mature');
  await render('garden-mature');
  ok((await setStage('plant')) === 'plant', 'at planting kept in the project');
  await render('garden-planting');
  ok((await setStage('young')) === 'young', 'young kept in the project');
  await render('garden-young');
  await setStage('mature');
  await page.waitForTimeout(2000);
  await page.locator('[data-view3d]').first().screenshot({ path: path.join(SHOTS, 'view3d-default.png') });
  for (const [k, on] of [['eg', false], ['fg', false], ['egclip', true], ['proposed', true]]) {
    await page.evaluate(([key, v]) => { const c = document.querySelector('[data-3d-show="' + key + '"]'); if (c && c.checked !== v) { c.checked = v; c.dispatchEvent(new Event('change', { bubbles: true })); } }, [k, on]);
    await page.waitForTimeout(1500);
  }
  await page.locator('[data-view3d]').first().screenshot({ path: path.join(SHOTS, 'view3d-clipped-proposed.png') });
  await page.keyboard.press('d');
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.civilcraft.landscape.command('ls-schedule'));
  await page.waitForSelector('[data-ls-sch-table]');
  console.log('   schedule: ' + (await page.$$eval('[data-ls-sch-table] tr', (r) => r.map((x) => [...x.children].map((c) => c.textContent).join(' ; ')))).join('\n             '));
  await page.screenshot({ path: path.join(SHOTS, 'schedule.png') });
  // the other two apps' pages load with the change (module errors would show here)
  for (const app of ['modelcraft', 'bimcraft']) {
    await page.goto(BASE + '/lab/' + app, { waitUntil: 'load', timeout: 90000 });
    const bad = await page.evaluate(async (a) => {
      const out = [];
      for (const m of a === 'modelcraft' ? ['detail-swap.js', 'render-mc.js', 'handoff-mc.js', 'render/render-ui.js'] : ['plant-stage.js', 'render-bim.js', 'render-export-ui.js', 'render/render-ui.js']) {
        try { await import('/assets/apps/' + a + '/dev/' + m); } catch (e) { out.push(m + ': ' + e.message); }
      }
      return out;
    }, app);
    ok(!bad.length, app + ' modules load', bad.join(' | '));
  }
} catch (e) { ok(false, 'the run', e.message.slice(0, 2500)); await page.screenshot({ path: path.join(SHOTS, 'error.png') }).catch(() => {}); }
ok(!problems.length, 'no errors from the page', problems.slice(0, 8).join(' | ').slice(0, 1500));
await browser.close();
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
