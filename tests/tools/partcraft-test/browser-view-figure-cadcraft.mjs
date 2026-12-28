#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** browser-view-figure-cadcraft.mjs — 0.16 MW.1337: the shared cube gained an optional figure; CadCraft's 3D tab, which gives it none, shows and clicks the cube as before.
 *  tools/gpu-remote/run.sh --session mw1337 --lab --timeout 600 -- tools/partcraft-test/browser-view-figure-cadcraft.mjs */
import fs from 'node:fs';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
fs.mkdirSync('tmp/mw1337/shots', { recursive: true });
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cadcraft.tour', 'skipped'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); } catch {} });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(BASE + '/lab/cadcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => !!window.cadcraft?.commands, null, { timeout: 90000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  await page.click('[data-tabs] [role="tab"]:has-text("3D")');
  await page.waitForFunction(() => window.cadcraft.host.ws3d?.active === true, null, { timeout: 30000 });
  await page.waitForTimeout(2000);
  const cube = () => page.evaluate(() => { const e = [...document.querySelectorAll('.cc-vc')].find((x) => x.getBoundingClientRect().width); if (!e) return null;
    const r = e.querySelector('.vc-face[data-vc-face="front"] .vc-face-bg').getBoundingClientRect();
    return { faces: [...e.querySelectorAll('.vc-face')].filter((f) => f.getAttribute('display') !== 'none').length, fig: !!e.querySelector('.vc-figure'), view: e.dataset.vcView, front: [r.x + r.width / 2, r.y + r.height / 2] }; });
  const a = await cube();
  ok(a && a.faces >= 1 && !a.fig, 'CadCraft 3D shows the cube ' + JSON.stringify(a));
  if (a.view !== 'front') { await page.mouse.click(...a.front); await page.waitForTimeout(1200); }
  const b = await cube();
  ok(b.view === 'front' || b.faces === 1, 'a click on the cube\'s Front goes to Front: ' + JSON.stringify(b));
  await page.screenshot({ path: 'tmp/mw1337/shots/11-cadcraft-3d.png' });
  ok(!errors.length, 'no page errors ' + errors.join(' | '));
} catch (e) { ok(false, 'run: ' + e.message); }
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
