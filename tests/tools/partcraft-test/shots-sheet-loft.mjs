/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shots-sheet-loft.mjs — step pictures for help/sheet-metal.md "Try it: square to round" (MW.1431), from /lab/partcraft in PRO-cad1.
 *   tools/gpu-remote/run.sh --session mw1431-shots --lab -- tools/partcraft-test/shots-sheet-loft.mjs
 * PNGs land in the run folder under mw1431-shots/; convert to assets/help/img/partcraft/sheet-metal-<n>.webp.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { launch, labCookie, BASE } = await import('../gpu-remote/browser.mjs');
const { quietInit } = await import('./browser-harness.mjs');
const OUT = path.resolve(HERE, '../../tmp/mw1431-shots');
fs.mkdirSync(OUT, { recursive: true });
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
await ctx.addCookies([{ name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/' }]);
await ctx.addInitScript(() => { try { localStorage.removeItem('partcraft.exactKernel'); localStorage.removeItem('cc-workspace'); } catch { /* no storage */ } });
await quietInit(ctx);
const page = await ctx.newPage();
const built = () => page.evaluate(() => window.partcraft.built());
const look = async () => { await page.evaluate(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(900); };

/** Orange ring and numbered disc on a control, as the other tutorial pictures have them. */
async function ring(loc, n) {
  const b = await loc.first().boundingBox();
  if (!b) throw new Error('nothing to ring for step ' + n);
  await page.evaluate(({ b, n }) => {
    const add = (css, text) => { const d = document.createElement('div'); d.setAttribute('data-hw-ring', ''); d.textContent = text || ''; d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;' + css; document.body.appendChild(d); };
    add(`border:3px solid #e8590c;border-radius:6px;box-shadow:0 0 0 2px rgba(255,255,255,.85);left:${b.x - 4}px;top:${b.y - 4}px;width:${b.width + 8}px;height:${b.height + 8}px`);
    add(`width:46px;height:46px;border-radius:50%;background:#e8590c;color:#fff;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.45);font:700 26px/40px Arial,sans-serif;text-align:center;left:${Math.max(4, b.x - 46)}px;top:${b.y + b.height - 10}px`, String(n));
  }, { b, n });
}
const shot = async (n, opts = {}) => {
  await page.evaluate(() => document.querySelectorAll('.nh-offer').forEach((e) => e.remove()));
  await page.mouse.move(700, 860); await page.waitForTimeout(600);
  // the feature tree's own stray "null" beside Isolate is kept out of the picture (reported to the owner, MW.1431 notes)
  console.log('null text nodes blanked: ' + await page.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n, k = 0; while ((n = w.nextNode())) if (n.textContent.trim() === 'null') { n.textContent = ''; k++; } return k; }));
  await page.screenshot({ path: path.join(OUT, n + '.png'), ...opts });
  await page.evaluate(() => document.querySelectorAll('[data-hw-ring]').forEach((e) => e.remove()));
  console.log('shot ' + n);
};
const field = (label) => page.locator('[data-props] label', { hasText: label }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::input').first();
try {
  await page.goto(BASE + '/lab/partcraft?shot=1&workspace=pro-cad1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.partcraft?.regen, null, { timeout: 90000 });
  await page.evaluate(() => { const { P, S } = window.partcraft; const part = P.newPart('Square to round'); const a = S.newSketch(); S.addRect(a, [-50, -50], [50, 50]); P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a }); const up = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'front' }], d: 80 }); const b = S.newSketch(); S.addCircle(b, [0, 0], 30); P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: up.id }, sketch: b }); window.partcraft.openText(JSON.stringify(part), 'Square to round.partcraft.json'); });
  await built(); await look();
  await page.getByText('Surfaces', { exact: true }).first().click(); await page.waitForTimeout(700);
  const btn = page.getByRole('button', { name: 'Lofted sheet', exact: true });
  await ring(btn, 3); await shot('1');
  await btn.first().click(); await built(); await page.waitForTimeout(500);
  await page.evaluate(() => window.partcraft.selectFeature(window.partcraft.part.features.find((x) => x.type === 'sheetloft').id));
  await look();
  const tol = field('hord tolerance');
  await tol.fill('0.25'); await tol.press('Enter'); await built(); await look();
  await ring(field('hord tolerance'), 4); await shot('2');
  console.log('info ' + JSON.stringify(await page.evaluate(() => window.partcraft.regen.results.get(window.partcraft.part.features.at(-1).id).info.loft.bends)));
  await page.click('[data-props] [data-sheet-flat]');
  await page.waitForSelector('[data-sheet-flat-svg]', { timeout: 30000 });
  // the flat blank itself: the app's own vector preview, enlarged over the window so its bend lines can be read
  const keep = await page.evaluate(() => { const s = document.querySelector('[data-sheet-flat-svg]'); const svg = s.matches('svg') ? s : s.querySelector('svg'); const d = document.createElement('div'); d.setAttribute('data-hw-ring', ''); d.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:#fff;display:flex;align-items:center;justify-content:center'; const c = svg.cloneNode(true); c.removeAttribute('width'); c.removeAttribute('height'); c.style.cssText = 'width:1300px;height:820px;max-width:none;max-height:none'; const w = document.createElement('div'); w.className = svg.parentElement.className; w.appendChild(c); d.appendChild(w); c.querySelectorAll('circle, text').forEach((e) => e.remove()); svg.closest('[data-props]').appendChild(d); return svg.getAttribute('viewBox'); });
  console.log('flat viewBox ' + keep);
  await page.evaluate(() => { const b = document.createElement('div'); b.setAttribute('data-hw-ring', ''); b.textContent = '5'; b.style.cssText = 'position:fixed;z-index:2147483647;left:24px;top:24px;width:46px;height:46px;border-radius:50%;background:#e8590c;color:#fff;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.45);font:700 26px/40px Arial,sans-serif;text-align:center'; document.body.appendChild(b); });
  await shot('3');
  await field('hord tolerance').scrollIntoViewIfNeeded();
  await page.selectOption('[data-props] [data-loft-field="output"]', 'formed'); await built(); await look();
  await ring(page.locator('[data-props] [data-loft-field="output"]'), 6); await shot('4');
} catch (e) { console.log('FAIL ' + (e.stack || e.message)); await shot('99-fail'); process.exitCode = 1; }
await browser.close();
