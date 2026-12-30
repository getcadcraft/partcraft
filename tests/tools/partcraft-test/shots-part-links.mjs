#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shots-part-links.mjs: MW.1451 tutorial pictures for partcraft/linked-bodies-walkthrough, from /lab/partcraft in the PRO-cad1 Ribbon
 * layout. Writes PNGs to tmp/shots/partcraft-linked-bodies/; convert to WebP into assets/help/img/partcraft/.
 *   tools/gpu-remote/run.sh --session mw1451doc --lab -- tools/partcraft-test/shots-part-links.mjs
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
const OUT = path.join(REPO, 'tmp/shots/partcraft-linked-bodies');
fs.mkdirSync(OUT, { recursive: true });
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL(DEV + 'lang/en.json'), 'utf8')) });
const P = await import(DEV + 'part.js');
const F = await sources(DEV);
const text = (o) => P.toJSON(F.block({ rod: false, ...o }));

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
  await page.screenshot({ path: path.join(OUT, n + '.png'), ...(n === 2 ? { clip: { x: 468, y: 352, width: 504, height: 206 } } : {}) });
  await pc(() => document.querySelectorAll('[data-hw-ring]').forEach((x) => x.remove()));
  console.log('shot ' + n + ' · ' + (await page.textContent('[data-status]').catch(() => '')).trim());
}

await page.goto(BASE + '/lab/partcraft?shot=1&workspace=pro-cad1', { waitUntil: 'load' });
await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
await settle(1500);
console.log('machine: ' + await machine(page));
await write('block.partcraft.json', text({}));
const fresh = async () => {
  await pc(() => { window.partcraft.run('new'); }); await wait(900);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await wait(600);
};
// 1. the source part
await pc((t) => window.partcraft.openText(t, 'block.partcraft.json'), text({})); await settle(1200);
await fit(); await shot(1);
// the card
await fresh();
const x = page.getByRole('button', { name: 'Close' });
await page.keyboard.press('Escape'); await wait(500);
console.log('start panel buttons: ' + await x.count());
console.log('body-link controls: ' + JSON.stringify(await page.$$eval('[data-cmd="body-link"], [data-fixed-body="link"], [data-cmd="body-paste"]', (n) => n.map((e) => [e.dataset.cmd || e.dataset.fixedBody, !!e.offsetParent]))));
await pc(() => { window.__picks = ['block.partcraft.json']; });
await page.locator('[data-fixed-body="link"]').click();
await page.waitForSelector('dialog[open] [data-link-card]'); await wait(500);
await shot(2, 'dialog[open] button[data-key="link"]');
await page.click('dialog[open] button[data-key="link"]'); await settle(1000);
await fit(); await shot(3, '[data-body-links] [data-link-row]');
// 4. the ring, by the steps in the text: sketch on the top face, project the hole edge, a larger circle, extrude 5
const clickWorld = async (p) => {
  const [x, y] = await pc(([a]) => { const v = window.partcraft.view; v.renderNow(); const q = new v.camera.position.constructor(...a).project(v.camera), b = v.renderer.domElement.getBoundingClientRect(); return [b.left + (q.x + 1) / 2 * b.width, b.top + (1 - q.y) / 2 * b.height]; }, [p]);
  await page.mouse.move(x, y, { steps: 3 }); await wait(100); await page.mouse.click(x, y); await wait();
};
const tool = (cmd) => pc((c) => { window.partcraft.run(c); }, cmd);
await clickWorld([-20, 20, 10]);
await tool('sketch');
await page.waitForFunction(() => window.partcraft.mode === 'sketch'); await wait(800);
const sid = await pc(() => window.partcraft.editing);
const uv = (p) => pc(([a]) => { const fr = window.partcraft.editor.host.frame(), d = a.map((v, k) => v - fr.o[k]), dot = (e) => d[0] * e[0] + d[1] * e[1] + d[2] * e[2]; return [dot(fr.x), dot(fr.y)]; }, [p]);
const centre = await uv([0, 20, 0]), onHole = await uv([0, 20, 5]), outer = await uv([0, 20, 14]);
await pc(([x, y]) => window.partcraft.editor.setView({ cx: x, cy: y, s: 12 }), centre); await wait();
const at = (p) => pc(([a]) => { const E = window.partcraft.editor, b = E.canvas.getBoundingClientRect(), q = E.toScreen(a); return [b.left + q[0], b.top + q[1]]; }, [p]);
const click = async (p) => { const [x, y] = await at(p); await page.mouse.move(x + 2, y + 1, { steps: 4 }); await wait(100); await page.mouse.down(); await page.mouse.up(); await wait(300); };
// the sketch tool by its command id, wherever the ribbon keeps it
await pc(() => window.partcraft.run('tool-project')); await wait();
await click(onHole);
await page.keyboard.press('Escape'); await page.keyboard.press('c'); await wait();
await click(centre); await click(outer);
await page.keyboard.press('Escape');
console.log('circles: ' + JSON.stringify(await pc((i) => window.partcraft.part.features.find((x) => x.id === i).sketch.entities.filter((e) => e.type === 'circle').map((e) => [e.r, !!e.proj]), sid)));
await tool('exit-sketch'); await page.waitForFunction(() => window.partcraft.mode === 'model'); await settle();
await pc((i) => window.partcraft.commit('ring', () => window.partcraft.P.addFeature(window.partcraft.part, 'extrude', { sketch: i, depth: 5 })), sid);
await settle(); await page.keyboard.press('Escape'); await fit(); await shot(4);
// 5. the hole in the file is made 16 mm; Check links, Update
await write('block.partcraft.json', text({ d: 16 }));
await page.locator('[data-link-check]').click(); await wait(1000);
await page.locator('[data-link-update]').click(); await settle(1500);
await fit(); await shot(5, '[data-body-links] [data-link-row]');
await browser.close();
