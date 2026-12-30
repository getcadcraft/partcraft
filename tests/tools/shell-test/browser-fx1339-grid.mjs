#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-fx1339-grid.mjs: FX.1339 ("the style panel sometimes stays hidden after clicking it"; "only the title Style is displaying"). A property grid category that is
 * closed (Collapse all, or Left arrow on its heading; the choice is remembered) must open with a mouse click or Enter on the heading, and close with the next one.
 * MarkupCraft (the Style category of a drawn rectangle) and CadCraft (a selected line), across layouts and window sizes.
 *   tools/gpu-remote/run.sh --session fxcad-fx1339 --lab --timeout 600 -- tools/shell-test/browser-fx1339-grid.mjs [--apps markupcraft,cadcraft]
 */
// gpu-with: tools/gpu-remote fixtures/pdf/kitchen-plan-sheet.pdf
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const APPS = arg('--apps', 'markupcraft,cadcraft').split(',');
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/fx1339'); fs.mkdirSync(OUT, { recursive: true });
const LAYOUTS = ['', 'standard', 'pro-cad1', 'pro-cad2', 'duncan', 'toolbox', 'rail', 'rhino', 'docked'];
const SIZES = [[1920, 1080], [1536, 864], [1280, 720], [1024, 768]];
// every layout at one size, every size in classic and PRO-cad1
const RUNS = [...LAYOUTS.map((l) => [l, 1440, 900]), ...SIZES.flatMap(([w, h]) => ['', 'pro-cad1'].map((l) => [l, w, h]))];
let pass = 0, fail = 0, skip = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
const browser = await launch({ webgl: true });

async function select(page, app) {
  if (app === 'cadcraft') {
    await page.waitForFunction(() => !!window.cadcraft, null, { timeout: 60000 });
    await page.evaluate(() => { const c = window.cadcraft; let id; c.doc.change('test', () => { const e = c.doc.add({ type: 'line', layer: '0', x1: 0, y1: 0, x2: 100, y2: 0 }); id = typeof e === 'object' ? e.id : e; }); c.host.setSelection(new Set([id])); });
  } else {
    await page.setInputFiles('[data-file]', [path.join(REPO, 'fixtures/pdf/kitchen-plan-sheet.pdf')]);
    await page.waitForFunction(() => window.markupcraft?.sheets.length >= 1 && window.markupcraft.view.page, null, { timeout: 60000 });
    const draw = async () => {
      const over = page.locator('[data-over]'); await over.focus(); await page.keyboard.press('r');
      if (await page.evaluate(() => /^r$/i.test(document.activeElement?.value || ''))) await page.keyboard.press('Enter');   // PRO layouts: keys go to the command line
      await page.waitForTimeout(200);
      const b = await over.boundingBox();   // the box after any command line row
      await page.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.35); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.55, b.y + b.height * 0.6, { steps: 6 }); await page.mouse.up();
    };
    await draw(); await page.waitForTimeout(400);
    if (await page.locator('dialog.mc-dialog[open]').count()) {   // the author question, asked once
      await page.fill('#mc-dlg-author', 'Grid Tester'); await page.click('dialog.mc-dialog button[data-key="save"]'); await page.waitForSelector('dialog.mc-dialog', { state: 'detached' }); await draw();
    }
  }
  await page.waitForTimeout(800);
}

for (const app of APPS) {
  for (const [layout, width, height] of RUNS) {
    const tag = `${app} ${layout || 'default'} ${width}x${height}`;
    const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' });
    await ctx.addCookies(labCookie());
    await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); } catch { /* none */ } });
    const page = await ctx.newPage();
    try {
      await page.goto(`${BASE}/lab/${app}?space=paper${layout ? '&workspace=' + layout : ''}`, { waitUntil: 'load', timeout: 120000 });
      await page.waitForTimeout(3000);
      await select(page, app);
      const pg = page.locator('.pg:visible').first();
      if (!(await pg.count())) { skip++; console.log('  skip ' + tag + ': no property grid on screen'); await page.screenshot({ path: path.join(OUT, `nogrid-${app}-${layout || 'default'}-${width}.png`) }); continue; }
      await pg.locator('.pg-tool').nth(3).click();   // Collapse all
      const cats = await pg.locator('.pg-cat-b').evaluateAll((b) => b.map((x) => x.getAttribute('data-pg-cat')));
      const cat = cats.find((c) => /style/i.test(c)) || cats[0];
      const head = pg.locator(`.pg-cat-b[data-pg-cat="${cat}"]`);
      const state = async () => ({ exp: await head.getAttribute('aria-expanded'), rows: await head.evaluate((b) => { const r = b.closest('.pg-cat').querySelector('.pg-rows'); return !r.hidden && r.getBoundingClientRect().height > 0; }) });
      const seen = [];
      for (const how of ['click', 'click', 'click', 'Enter', 'Enter']) {
        if (how === 'click') await head.click({ timeout: 5000 }); else { await head.focus(); await page.keyboard.press('Enter'); }
        await page.waitForTimeout(250);
        const s = await state(); seen.push(how + ':' + (s.exp === 'true' && s.rows ? 'shown' : s.exp === 'false' && !s.rows ? 'hidden' : 'MIXED'));
      }
      // the spot where the column divider runs down the panel: the heading must take that click too
      const at = await head.evaluate((b) => { const d = b.closest('.pg').querySelector('.pg-divider').getBoundingClientRect(), h = b.getBoundingClientRect(); return { x: d.x + d.width / 2 - h.x, y: h.height / 2 }; });
      await head.click({ timeout: 5000, position: at }); await page.waitForTimeout(250);
      seen.push('at-divider:' + ((await state()).exp === 'false' ? 'hidden' : 'shown'));
      ok(seen.join(' ') === 'click:shown click:hidden click:shown Enter:hidden Enter:shown at-divider:hidden', `${tag} "${cat}": ${seen.join(' ')}`);
      if (layout === 'pro-cad1' && width === 1440 || layout === '' && width === 1280) await page.screenshot({ path: path.join(OUT, `${app}-${layout || 'default'}-${width}.png`) });
    } catch (e) { ok(false, tag + ': ' + e.message.split('\n').slice(0, 14).join(' / ')); await page.screenshot({ path: path.join(OUT, `err-${app}-${layout || 'default'}-${width}.png`) }).catch(() => {}); }
    finally { await ctx.close(); }
  }
}
await browser.close();
console.log(`\n${pass} passed, ${fail} failed, ${skip} skipped`);
process.exit(fail ? 1 : 0);
