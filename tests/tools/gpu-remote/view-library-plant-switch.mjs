// SPDX-License-Identifier: Apache-2.0
// The plant item page's Plan | Image switch on the live site: one view at a time.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { launch } = await import('./browser.mjs');
const OUT = path.join(REPO, 'tmp/shots/plant-switch'); fs.mkdirSync(OUT, { recursive: true });
const b = await launch({});
const page = await (await b.newContext({ viewport: { width: 1400, height: 1000 }, serviceWorkers: 'block' })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(process.argv[2] || 'https://getcadcraft.com/library/item/field-maple-acer-campestre', { waitUntil: 'load' });
await page.waitForTimeout(2500);
const state = () => page.evaluate(() => { const v = (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }; return { image: v('.lib-preview .lib-plant-pic'), plan: v('.lib-preview-frame'), bar: v('.lib-views'), label: document.querySelector('.lib-preview .lib-tb-cell .v').textContent }; });
for (const step of ['open', 'plan', 'image', '3d']) {
  if (step !== 'open') await page.click(`[data-lib-view="${step}"]`);
  await page.waitForTimeout(step === '3d' ? 5000 : 0);
  console.log(step, JSON.stringify(await state()), await page.evaluate(() => !!document.querySelector('.lib-3d canvas') && document.querySelector('.lib-3d').getClientRects().length > 0));
  await page.locator('.lib-preview').screenshot({ path: path.join(OUT, step + '.png') });
}
console.log('page errors', errors.length, errors.join(' | '));
await b.close();
