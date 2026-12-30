#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// needs-args: probe only
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
const browser = await launch({ webgl: true });
for (const app of ['partcraft', 'modelcraft']) {
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, serviceWorkers: 'block' });
  await ctx.addCookies(labCookie());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(app, 'pageerror', e.message, String(e.stack).split('\n').slice(0, 4).join(' < ')));
  page.on('console', (m) => { if (m.type() === 'error') console.log(app, 'console', m.text().slice(0, 300)); });
  page.on('response', (r) => { if (r.status() >= 400) console.log(app, r.status(), r.url()); });
  const t = Date.now();
  await page.goto(BASE + '/lab/' + app, { waitUntil: 'load' });
  try { await page.waitForFunction((a) => window[a]?.[a === 'partcraft' ? 'regen' : 'model'], app, { timeout: 60000 }); console.log(app, 'booted in', Date.now() - t, 'ms'); }
  catch { console.log(app, 'NOT booted', await page.evaluate(() => document.querySelector('.pc-status, [data-status]')?.textContent)); }
  await ctx.close();
}
await browser.close();
