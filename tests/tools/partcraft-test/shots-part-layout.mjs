#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shots-part-layout.mjs: MW.1452 pictures for partcraft/layout-part, from /lab/partcraft in the PRO-cad1 Ribbon layout.
 * Writes PNGs to tmp/shots/partcraft-layout-part/; convert to WebP into assets/help/img/partcraft/.
 *   tools/gpu-remote/run.sh --session mw1452doc --lab -- tools/partcraft-test/shots-part-layout.mjs
 */
// gpu-with: public_html/assets/apps/partcraft/dev
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { quietInit } from './browser-harness.mjs';
import { sources } from './part-links-fixtures.mjs';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev')).href + '/';
const OUT = path.join(REPO, 'tmp/shots/partcraft-layout-part');
fs.mkdirSync(OUT, { recursive: true });
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL(DEV + 'lang/en.json'), 'utf8')) });
const P = await import(DEV + 'part.js');
const F = await sources(DEV);
const text = (o) => P.toJSON(F.layout(o));

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const own = labCookie();
await ctx.addCookies([...own, { ...own[0], name: 'cc_lang', value: 'en', httpOnly: false }]);
await quietInit(ctx);
await ctx.addInitScript(() => {
  localStorage.setItem('cc-workspace', 'pro-cad1'); localStorage.setItem('cc-autofocus', 'off');
  window.showOpenFilePicker = async () => { const n = (window.__picks || []).shift(); const r = await navigator.storage.getDirectory(); return [await r.getFileHandle(n)]; };
});
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
const pc = (fn, a) => page.evaluate(fn, a);
const wait = (ms = 400) => page.waitForTimeout(ms);
const settle = async (ms = 600) => { await pc(() => window.partcraft.built()); await wait(ms); };
const write = (name, t) => pc(async ([n, x]) => { const r = await navigator.storage.getDirectory(); const f = await r.getFileHandle(n, { create: true }); const w = await f.createWritable(); await w.write(x); await w.close(); }, [name, t]);
const fit = async () => { await pc(() => window.partcraft.view.fit()); await wait(800); };

// an orange ring round a control, with the step's numbered disc on its corner
async function shot(n, sel) {
  await page.mouse.move(700, 880);
  if (sel) {
    await page.locator(sel).first().scrollIntoViewIfNeeded(); await wait(300);
    const b = await page.locator(sel).first().boundingBox();
    await pc(({ b, n }) => {
      const add = (css, t) => { const d = document.createElement('div'); d.setAttribute('data-hw-ring', ''); d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;' + css; if (t) d.textContent = t; (document.querySelector('dialog[open]') || document.body).appendChild(d); };
      add(`border:3px solid #e8590c;border-radius:6px;box-shadow:0 0 0 2px rgba(255,255,255,.85);left:${b.x - 4}px;top:${b.y - 4}px;width:${b.width + 8}px;height:${b.height + 8}px`);
      if (!document.querySelector('dialog[open]')) add(`width:46px;height:46px;border-radius:50%;background:#e8590c;color:#fff;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.45);font:700 26px/40px Arial,sans-serif;text-align:center;left:${b.x + b.width + 8}px;top:${Math.max(4, b.y - 8)}px`, String(n));
    }, { b, n });
  }
  await page.screenshot({ path: path.join(OUT, n + '.png'), ...(n === 2 ? { clip: await page.locator('dialog[open]').boundingBox() } : {}) });
  await pc(() => document.querySelectorAll('[data-hw-ring]').forEach((x) => x.remove()));
  console.log('shot ' + n + ' · ' + (await page.textContent('[data-status]').catch(() => '')).trim());
}

await page.goto(BASE + '/lab/partcraft?shot=1&workspace=pro-cad1', { waitUntil: 'load' });
await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
await settle(1500);
await page.waitForFunction(() => !/Starting up/.test(document.body.innerText), null, { timeout: 90000 }); await wait(1500);
console.log('machine: ' + await machine(page));
const fresh = async () => {
  await pc(() => { window.partcraft.run('new'); }); await wait(900);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await wait(600);
};
const node = async (name) => `.pc-node[data-id="${await pc((n) => window.partcraft.part.features.find((f) => f.name === n)?.id, name)}"]`;
const nothing = async () => { await page.keyboard.press('Escape'); await wait(300); };
await write('layout.partcraft.json', text({}));
// 1. the layout: sketches and a plane, no solid
await pc((t) => window.partcraft.openText(t, 'layout.partcraft.json'), text({})); await settle(1200);
await fit(); await shot(1);
// 2. the card
await fresh(); await nothing();
await pc(() => { window.__picks = ['layout.partcraft.json']; });
await page.locator('[data-fixed-body="link"]').click();
await page.waitForSelector('dialog[open] [data-link-card]'); await wait(500);
await shot(2, 'dialog[open] button[data-key="link"]');
await page.click('dialog[open] button[data-key="link"]'); await settle(1000);
// 3. what arrived
await fit(); await shot(3, '[data-layout-link]');
// 4. the plate from Outline, a post from a sketch on Shelf
await page.click(await node('Outline')); await wait();
await pc(() => window.partcraft.run('extrude')); await wait(800); await settle();
if (await page.$('dialog[open]')) { await page.click('dialog[open] button[data-key="ok"]'); await settle(); }
await nothing();
await page.click(await node('Shelf')); await wait();
await pc(() => window.partcraft.run('sketch'));
await page.waitForFunction(() => window.partcraft.mode === 'sketch'); await wait(800);
const sid = await pc(() => window.partcraft.editing);
await pc(() => window.partcraft.editor.setView({ cx: 25, cy: 0, s: 8 })); await wait();
await pc(() => window.partcraft.run('tool-project')); await wait();
const [x, y] = await pc(() => { const E = window.partcraft.editor, b = E.canvas.getBoundingClientRect(), q = E.toScreen([31, 0]); return [b.left + q[0], b.top + q[1]]; });
await page.mouse.move(x + 2, y + 1, { steps: 4 }); await wait(150); await page.mouse.down(); await page.mouse.up(); await wait(400);
console.log('projected: ' + JSON.stringify(await pc((i) => window.partcraft.part.features.find((s) => s.id === i).sketch.entities.filter((e) => e.type === 'circle').map((e) => [e.r, !!e.src]), sid)));
await page.keyboard.press('Escape');
await pc(() => window.partcraft.run('exit-sketch')); await page.waitForFunction(() => window.partcraft.mode === 'model'); await settle();
await pc((i) => window.partcraft.commit('post', () => window.partcraft.P.addFeature(window.partcraft.part, 'extrude', { name: 'Post up', sketch: i, depth: 30, reverse: true })), sid);
await settle(); await nothing(); await fit(); await shot(4);
// 5. the layout changes; Check links, Update
await write('layout.partcraft.json', text({ w: 150, post: 40 }));
await page.locator('[data-link-check]').click(); await wait(1000);
await page.locator('[data-link-update]').click(); await settle(1500);
await nothing(); await fit(); await shot(5, '[data-body-links] [data-link-row]');
await browser.close();
