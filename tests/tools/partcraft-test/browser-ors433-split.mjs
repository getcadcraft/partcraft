#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/apps/modelcraft/dev
/**
 * browser-ors433-split.mjs — ORS4.33 on /lab/partcraft and /lab/modelcraft: views side by side, linked and separate, a window of its own,
 * saved by name.
 *   tools/gpu-remote/run.sh --session ors4b-34 --lab --timeout 600 -- tools/partcraft-test/browser-ors433-split.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const OUT = path.join(process.cwd(), 'tmp/shots/ors433-split');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
const browser = await launch({ webgl: true });
const wait = (page, ms = 500) => page.waitForTimeout(ms);
// how many different colors a pane's canvas holds (an empty one holds one)
const colors = (page, i) => page.evaluate((n) => { const c = document.querySelector(`.split-pane[data-pane="${n}"] canvas`); if (!c || !c.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = new Set(); for (let k = 0; k < d.length; k += 4 * 37) s.add(d[k] << 16 | d[k + 1] << 8 | d[k + 2]); return s.size; }, i);
const picture = (page, i) => page.evaluate((n) => document.querySelector(`.split-pane[data-pane="${n}"] canvas`).toDataURL(), i);
try {
  for (const app of ['partcraft', 'modelcraft']) {
    console.log('\n== ' + app);
    const errors = [];
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, locale: 'en-US', serviceWorkers: 'block' });
    const own = labCookie();
    await ctx.addCookies([...own, { ...own[0], name: 'cc_lang', value: 'en', httpOnly: false }]);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/status of 429|WebGL|GL_|favicon/.test(m.text())) errors.push(m.text()); });
    await page.goto(BASE + '/lab/' + app, { waitUntil: 'load' });
    if (app === 'partcraft') {
      await page.waitForFunction(() => window.partcraft?.regen, null, { timeout: 60000 });
      await page.evaluate(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); window.partcraft.host.commit('Test', () => P.addFeature(window.partcraft.part, 'shape', { kind: 'box', length: 40, width: 30, height: 20 })); await window.partcraft.built(); window.partcraft.view.view('iso'); });
    } else {
      await page.waitForFunction(() => window.modelcraft?.model && window.ccInput?.current(), null, { timeout: 60000 });
      await page.evaluate(async () => {
        const url = [...document.scripts].map((s) => s.src).find((s) => /modelcraft\.js/.test(s));
        const M = await import(new URL('model.js', url).href), mc = window.modelcraft, m = mc.model;
        m.change('box', (mm) => { M.addPolygon(mm.root, M.rectPts([0, 0, 0], [1, 0, 0], [0, 1, 0], 4, 3)); M.pushPull(mm.root, [...mm.root.faces.keys()].pop(), 2.5); });
        mc.cam.fit(m.bbox(), [-0.62, -1, 0.5]); mc.view.invalidate();
      });
    }
    await page.evaluate(() => document.querySelectorAll('.tour-toast, [data-autosave-card], [data-hint]').forEach((n) => n.remove()));
    await wait(page, 800);
    const trigger = app === 'partcraft' ? '[data-cmd="view-split"]' : '[data-split-views]';
    await page.locator(trigger).first().dispatchEvent('click');
    await page.waitForSelector('dialog.split-dialog[open]', { timeout: 10000 });
    await page.click('.split-layouts [data-layout="four"]');
    await wait(page);
    await page.screenshot({ path: path.join(OUT, app + '-dialog.png') });
    await page.click('.split-dialog .dlg-foot-cc button');
    await wait(page, 900);
    // the site's own "Limited drawing area" offer may come up over a small drawing area
    await page.locator('button', { hasText: 'No, not now' }).click({ timeout: 2000 }).catch(() => {});
    ok(await page.locator('.split-pane').count() === 3, 'four views: the main one and three panes');
    const c = [await colors(page, 1), await colors(page, 2), await colors(page, 3)];
    ok(c.every((n) => n > 1), 'every pane shows the model: colors ' + c.join(' '));
    const main = await page.evaluate((a) => { const r = document.querySelector(a === 'partcraft' ? '.pc-gl' : '[data-gl]').getBoundingClientRect(); return { w: r.width, h: r.height }; }, app);
    ok(main.w < 800 && main.h < 500, `the main view took a quarter: ${main.w.toFixed(0)} x ${main.h.toFixed(0)}`);
    await page.screenshot({ path: path.join(OUT, app + '-four.png') });
    // linked: a change of the main view's zoom redraws the panes
    const before = await picture(page, 1);
    await page.evaluate((a) => { if (a === 'partcraft') window.partcraft.view.zoomBy(2); else { window.modelcraft.cam.zoomAt(0.5); window.modelcraft.view.invalidate(); } }, app);
    await wait(page, 900);
    const after = await picture(page, 1);
    ok(before !== after, 'a linked pane follows the main view\'s zoom');
    // separate: drag turns only that pane
    await page.click('.split-pane[data-pane="2"] .split-link');
    const sep = await picture(page, 2), other = await picture(page, 1);
    const b = await page.locator('.split-pane[data-pane="2"] canvas').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + 90, b.y + b.height / 2 + 40, { steps: 6 }); await page.mouse.up();
    await wait(page);
    ok(await picture(page, 2) !== sep && await picture(page, 1) === other, 'an unlinked pane turns by itself');
    await page.selectOption('.split-pane[data-pane="3"] select', 'back'); await wait(page);
    // its own window
    const [pop] = await Promise.all([page.waitForEvent('popup', { timeout: 8000 }), page.click('.split-pane[data-pane="1"] .split-out')]);
    await wait(page, 900);
    ok(await pop.evaluate(() => { const c = document.querySelector('canvas'); return !!c && c.width > 100; }), 'a pane opens in a window of its own');
    await pop.close();
    // saved by name, then applied again after a reload
    await page.locator(trigger).first().dispatchEvent('click');
    await page.fill('.split-name', 'Review set');
    await page.click('.split-save');
    ok(await page.locator('.split-use').filter({ hasText: 'Review set' }).count() === 1, 'the set is saved by name');
    await page.click('.split-layouts [data-layout="one"]'); await wait(page);
    ok(await page.locator('.split-pane').count() === 0, 'One view puts the single view back');
    await page.click('.split-use'); await wait(page, 900);
    const back = await page.evaluate((a) => (a === 'partcraft' ? null : window.modelcraft.split.spec), app);
    ok(await page.locator('.split-pane').count() === 3 && await page.locator('.split-pane[data-pane="3"] select').inputValue() === 'back' && await page.locator('.split-pane[data-pane="2"] .split-link').getAttribute('aria-pressed') === 'false', 'the saved set comes back with its panes' + (back ? '' : ''));
    await page.click('.split-layouts [data-layout="cols"]'); await wait(page);
    await page.click('.split-dialog .dlg-foot-cc button'); await wait(page, 900);
    await page.screenshot({ path: path.join(OUT, app + '-two.png') });
    ok(await page.locator('.split-pane').count() === 1, 'two columns');
    await page.locator(trigger).first().dispatchEvent('click');
    await page.click('.split-layouts [data-layout="one"]'); await page.click('.split-del'); await page.click('.split-dialog .dlg-foot-cc button');
    ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
    await ctx.close();
  }
} catch (e) { fail++; console.log('  FAIL ' + (e.stack || e)); }
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
