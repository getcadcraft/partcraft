#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-dialog-place.mjs — s-3263: Settings, moved once by its title bar, opens wholly on the screen at the next start, with the motion that grows it out of
 * the gear running, and stays there when Layout density changes. `--old <app-shell.js>` serves another script to show the fault.
 *
 *   tools/gpu-remote/run.sh --session <name> --lab -- tools/shell-test/browser-dialog-place.mjs
 */
import fs from 'node:fs';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
const old = process.argv.indexOf('--old') > 0 ? fs.readFileSync(process.argv[process.argv.indexOf('--old') + 1], 'utf8') : null;
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (extra ? ' — ' + extra : '')); };
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'no-preference' });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
if (old) await page.route(/\/app-shell\.js(\?|$)/, (r) => r.fulfill({ contentType: 'text/javascript', body: old }));
const ready = async () => { await page.waitForFunction(() => window.ccShellSettingsAt && window.ccShellDialogs && !document.documentElement.hasAttribute('data-cc-ws-boot'), null, { timeout: 120000 }); await page.waitForTimeout(2500); };
const rect = () => page.evaluate(() => { const d = document.querySelector('[data-app-settings]'), r = d.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: innerWidth, h: innerHeight }; });
const whole = (r) => r.l >= 0 && r.t >= 0 && r.r <= r.w && r.b <= r.h;
const gear = async () => { await page.mouse.click(1440 - 21, 16); await page.waitForTimeout(1800); };
await page.goto(BASE + '/lab/cadcraft?workspace=pro-cad1', { waitUntil: 'load' }); await ready();
await gear();
const h = await page.locator('[data-app-settings] .shell-dlg-head h2').boundingBox();
await page.mouse.move(h.x + 5, h.y + 5); await page.mouse.down(); await page.mouse.move(h.x - 150, h.y + 20, { steps: 5 }); await page.mouse.up();
const kept = await rect();
await page.keyboard.press('Escape');
await page.reload({ waitUntil: 'load' }); await ready();
await gear();
let r = await rect();
ok(whole(r), 'the first opening after a start is wholly on the screen', JSON.stringify(r));
ok(Math.abs(r.l - kept.l) < 3, 'and where it was left', r.l + ' / ' + kept.l);
await page.evaluate(() => window.ccShellSettingsAt('[data-density]'));
for (const v of ['compact', 'comfortable']) {
  await page.locator('[data-app-settings] [data-density]').selectOption(v); await page.waitForTimeout(900);
  r = await rect(); ok(whole(r) && Math.abs(r.l - kept.l) < 3, v + ': stays in place, on the screen', JSON.stringify(r));
}
await browser.close();
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
