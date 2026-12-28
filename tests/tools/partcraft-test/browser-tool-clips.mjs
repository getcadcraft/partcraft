#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-tool-clips.mjs — MW.1651 in headless Chromium against /lab/partcraft: the card after a rest on a sketch tool button,
 * the Tool guide tab of the Lessons panel, Try it, the setting, reduced motion, the dark look, and six pictures' last frames.
 *   node tools/partcraft-test/browser-tool-clips.mjs [--out dir]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const i = process.argv.indexOf('--out');
const out = i > 0 ? process.argv[i + 1] : path.join(REPO, 'tmp/MW.1651-shots');
// count animation frame callbacks asked for by the player
const init = (ctx) => ctx.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__clipFrames = 0;
  window.requestAnimationFrame = (f) => { if (/drawClip|playing/.test(String(f))) window.__clipFrames++; return raf(f); };
});
const h = await startHarness({ out, exact: false, init });
const { page, ok, pc, tool } = h;
const wait = (ms) => page.waitForTimeout(ms);
const CARD = '[data-tool-clip-card]';
const shapes = () => page.$$eval(CARD + ' .tcl-shape, ' + CARD + ' .tcl-point', (n) => n.length);
const away = async () => { await page.mouse.move(720, 600); await wait(100); };

await page.click('[data-plane="top"]');
await tool('sketch');
await page.waitForFunction(() => window.partcraft.mode === 'sketch');

console.log('\n== the card on a button');
const line = page.locator('.pc-tools [data-cmd="tool-line"], [data-cmd="tool-line"]').filter({ visible: true }).first();
await line.hover();
await wait(400);
ok(await page.locator(CARD).count() === 0, 'no card before the rest is over');
await page.waitForSelector(CARD, { timeout: 4000 });
ok(await page.getAttribute(CARD, 'data-tool-clip-card') === 'tool-line' && /Line/.test(await page.textContent(CARD)) && /L/.test(await page.textContent(CARD + ' kbd')), 'Line: the card shows the name and the key');
const n0 = await shapes(); await wait(2200); const n1 = await shapes();
ok(n1 > n0, `the picture's shapes grow over two seconds (${n0} → ${n1})`);
ok(/Picture of the .* tool: Click the start/.test(await page.getAttribute(CARD + ' svg', 'aria-label')), 'the picture has a text alternative from the step words');
ok(await page.evaluate(() => !document.activeElement?.closest('[data-tool-clip-card]')), 'the card takes no focus');
await h.shot('card-line');
await away();
ok(await page.locator(CARD).count() === 0, 'pointer away: the card goes');
const f0 = await pc(() => window.__clipFrames); await wait(700); const f1 = await pc(() => window.__clipFrames);
ok(f0 > 0 && f1 === f0, `frames ran while it showed and none after (${f0}, ${f1})`);
await line.hover(); await page.waitForSelector(CARD, { timeout: 4000 });
await page.keyboard.press('Shift'); await wait(100);
ok(await page.locator(CARD).count() === 0, 'a key takes the card away');
await away();

console.log('\n== the More list');
await page.click('[data-sketch-menu] > summary');
const item = page.locator('[data-sketch-menu] [data-cmd="tool-slot-arc"]').first();
await item.scrollIntoViewIfNeeded(); await item.hover();
await page.waitForSelector(CARD, { timeout: 4000 }).catch(() => {});
ok(await page.locator(CARD).count() === 1 && await page.getAttribute(CARD, 'data-tool-clip-card') === 'tool-slot-arc', 'an entry of the More list shows its card');
await h.shot('card-more');
await away();
await pc(() => { document.querySelector('[data-sketch-menu]').open = false; });

console.log('\n== keyboard focus');
await line.focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
await page.waitForSelector(CARD, { timeout: 4000 }).catch(() => {});
ok(await page.locator(CARD).count() === 1, 'keyboard focus shows the card after the same wait');
await page.evaluate(() => document.activeElement.blur()); await away();

console.log('\n== reduced motion');
await page.emulateMedia({ reducedMotion: 'reduce' });
await line.hover(); await page.waitForSelector(CARD, { timeout: 4000 });
const still0 = await page.innerHTML(CARD + ' svg'); await wait(1200); const still1 = await page.innerHTML(CARD + ' svg');
ok(await page.locator(CARD + ' .tcl-mark').count() === 3 && still0 === still1, 'three numbered click marks, and it does not move');
await h.shot('card-still');
await away();
await page.emulateMedia({ reducedMotion: 'no-preference' });

console.log('\n== the Tool guide');
await page.click('[data-tool-open="lessons"]');
await page.click('[data-k="tab-guide"]');
const total = await page.locator('[data-tool-row]').count();
ok(total === 78, `the guide lists every tool of the tables (${total})`);
await page.fill('[data-k="tool-search"]', 'slot');
const slots = await page.$$eval('[data-tool-row]', (n) => n.map((b) => b.dataset.toolRow));
ok(slots.length >= 4 && slots.length < 10 && slots.every((c) => c.includes('slot')), `search "slot" narrows the list (${slots.join(' ')})`);
await h.shot('guide-search');
await page.fill('[data-k="tool-search"]', 'polygon');
await page.click('[data-tool-row="tool-polygon"]');
ok(await page.locator('[data-tool-guide] .tcl-big svg').count() === 1 && await page.locator('[data-tool-guide] ol li').count() === 3, 'one tool: the large picture and its three steps');
const w = await page.$eval('[data-tool-guide] .tcl-big svg', (s) => s.getBoundingClientRect().width);
ok(w > 240, `the picture is large (${Math.round(w)} px wide)`);
ok(!/null/.test(await page.textContent('[data-tool-guide]')), 'no stray words in the one-tool view');
await h.shot('guide-polygon');
await page.click('[data-k="tool-try"]');
ok((await pc(() => window.partcraft.editor.tool)) === 'polygon', 'Try it with a sketch open: Polygon is the current tool');
await page.click('[data-k="tool-try"]');
ok((await pc(() => window.partcraft.editor.tool)) === 'polygon', 'Try it again leaves it on');
// draw with it
const at = await pc(() => { const e = window.partcraft.editor; const r = e.canvas.getBoundingClientRect(); return [r.left + r.width * 0.3, r.top + r.height * 0.5]; });
await page.mouse.click(at[0], at[1]); await page.mouse.click(at[0] + 80, at[1]);
await page.waitForSelector('[data-dim-input]:not([hidden])'); await page.press('[data-dim-input]', 'Enter'); await wait(300);
ok(await pc(() => window.partcraft.part.features.at(-1).sketch.entities.filter((e) => e.type === 'line').length) === 6, 'and it draws: a hexagon by two clicks and Enter');
await page.click('[data-k="tool-read"]');
await wait(1500);
ok(await page.locator('.help-open').count() > 0, 'Read more opens the help');
await h.shot('guide-read-more');
await pc(() => window.cadcraftHelp.close());

console.log('\n== Try it with no sketch open');
await tool('exit-sketch');
await page.waitForFunction(() => window.partcraft.mode === 'model');
await h.built();
if (await page.locator('[data-tool-try], [data-k="tool-try"]').filter({ visible: true }).count() === 0) await page.click('[data-tool-open="lessons"]');
const before = await pc(() => JSON.stringify(window.partcraft.part));
await page.click('[data-k="tool-try"]');
ok(/Open a sketch first/.test(await page.textContent('[data-tool-said]')) && (await pc(() => window.partcraft.mode)) === 'model' && (await pc(() => JSON.stringify(window.partcraft.part))) === before, 'the message, and nothing changes');

console.log('\n== the dark look');
await page.emulateMedia({ colorScheme: 'dark' });
await pc(() => { document.documentElement.dataset.space = 'model'; });
await page.click('[data-k="tool-back"]');
await page.fill('[data-k="tool-search"]', '');
await page.click('[data-tool-row="tool-line"]');
await wait(2500);
const col = await page.evaluate(() => {
  const s = document.querySelector('[data-tool-guide] .tcl-shape');
  const probe = document.createElement('i'); probe.style.color = 'var(--layer-blue, #2f6fd6)'; document.body.append(probe);
  const want = getComputedStyle(probe).color; probe.remove();
  return s ? [getComputedStyle(s).stroke, want, getComputedStyle(s.closest('svg')).backgroundColor] : null;
});
ok(col && col[0] === col[1] && col[0] === 'rgb(110, 149, 255)' && col[2] === 'rgb(37, 45, 55)', `dark: the picture's line color is the sketch view's, on a dark sheet (${col})`);
await h.shot('guide-dark');
await page.click('[data-tool-open="lessons"]').catch(() => {});

console.log('\n== six last frames');
await page.evaluate(async () => {
  const P = await import(new URL('tool-clips.js', document.querySelector('script[type="module"][src*="partcraft.js"]').src).href);
  const D = await import(new URL('tool-clips-data.js', document.querySelector('script[type="module"][src*="partcraft.js"]').src).href);
  const box = document.createElement('div'); box.id = 'six';
  box.style.cssText = 'position:fixed;inset:20px 20px auto 20px;z-index:2147483000;display:grid;grid-template-columns:repeat(3,420px);gap:10px;justify-content:center';
  for (const id of ['tool-line', 'tool-arc-3p', 'tool-slot', 'tool-trim', 'tool-cpattern', 'tool-text']) {
    const d = document.createElement('div'); d.textContent = id;
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); d.append(s); box.append(d);
    P.playClip(s, D.CLIPS[id], { t: P.timeline(D.CLIPS[id]).total - 1 });
  }
  document.body.append(box);
});
await h.shot('six');
await pc(() => document.getElementById('six').remove());
await page.emulateMedia({ colorScheme: 'light' });
await pc(() => { delete document.documentElement.dataset.space; });

console.log('\n== the setting off');
await pc(() => { const b = document.querySelector('input[name="pcToolClips"]'); b.checked = false; b.dispatchEvent(new Event('change', { bubbles: true })); });
await away();
await page.click('[data-plane="front"]'); await tool('sketch');
await page.waitForFunction(() => window.partcraft.mode === 'sketch');
await line.hover(); await wait(1500);
ok(await page.locator(CARD).count() === 0, 'no card on hover');
await page.click('[data-tool-open="lessons"]');
ok(await page.locator('[data-tool-guide] svg, [data-tool-row]').count() > 0, 'the guide is still there');
await page.click('[data-k="tab-lessons"]');
ok(await page.locator('[data-lesson]').count() >= 4, 'the Lessons tab still lists the lessons');
await pc(() => localStorage.removeItem('partcraft.toolclips'));

console.log('\n== the marking menu and the Feature tree ribbon');
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => window.partcraft && window.partcraft.regen);
await h.built();
await page.click('[data-plane="top"]'); await tool('sketch');
await page.waitForFunction(() => window.partcraft.mode === 'sketch');
const markMenu = (on) => pc((on) => { const b = document.querySelector('input[name="pcMarkMenu"]'); b.checked = on; b.dispatchEvent(new Event('change', { bubbles: true })); }, on);
await markMenu(true);
const mid = await pc(() => { const b = window.partcraft.editor.canvas.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
await page.mouse.move(mid[0], mid[1]); await page.keyboard.press('Shift+M');
await page.locator('.mm-item[data-cmd="sketch.line"]').hover();
await page.waitForSelector(CARD, { timeout: 4000 }).catch(() => {});
ok(await page.locator(CARD).count() === 1, 'a marking menu entry shows its card');
await page.keyboard.press('Escape'); await markMenu(false);
await pc(() => window.ccInput.setStyle('feature'));
await wait(800);
await page.getByRole('tab', { name: 'Sketch', exact: true }).click().catch(() => {});
await page.mouse.move(700, 600);
await page.locator('button[data-cmd="sketch.trim"]').filter({ visible: true }).first().hover();
await page.waitForSelector(CARD, { timeout: 4000 }).catch(() => {});
ok(await page.locator(CARD).count() === 1, 'a ribbon button shows its card');
await pc(() => window.ccInput.setStyle('partcraft'));
ok(!h.problems.length, 'no console errors (' + h.problems.slice(0, 3).join(' | ') + ')');
await h.finish();
