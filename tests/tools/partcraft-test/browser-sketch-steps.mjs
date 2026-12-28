#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-sketch-steps.mjs — 0.16 MW.1449 on https://getcadcraft.com/lab/partcraft: View > Sketch steps (off at first), the strip above the
 * history while a sketch is open (two lines, a circle and a dimension by clicks and keys = four steps), click back and forward, Ctrl+Z moves
 * the mark, a new step after going back drops the grayed ones, finish and reopen, Undo right after opening, hover lights the step's items,
 * one tab stop with arrows and Enter, the tick kept after a reload, no console errors.
 *   node tools/partcraft-test/browser-sketch-steps.mjs [--state <file>] [--out <dir>]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/mw1449/shots'), exact: false });
const { page, ok, pc, built, tool, shot } = h;
await h.ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const wait = (ms = 120) => page.waitForTimeout(ms);
const sk2page = (p) => pc((p) => { const e = window.partcraft.editor; const r = e.canvas.getBoundingClientRect(); const [x, y] = e.toScreen(p); return [r.left + x, r.top + y]; }, p);
const clickSk = async (p) => { const [x, y] = await sk2page(p); await page.mouse.move(x, y); await page.mouse.click(x, y); await wait(60); };
const key = async (k) => { await page.keyboard.press(k); await wait(60); };
const sketchNow = () => pc(() => { const f = window.partcraft.part.features.find((x) => x.id === window.partcraft.editing); const t = (ty) => f.sketch.entities.filter((e) => e.type === ty).length; return { line: t('line'), circle: t('circle'), dims: f.sketch.constraints.filter((c) => c.value !== undefined).length }; });
const strip = () => pc(() => { const b = document.querySelector('.pc-sksteps'); if (!b || b.hidden) return null; return [...b.querySelectorAll('button')].map((x) => ({ label: x.textContent, ahead: x.classList.contains('is-ahead'), cur: x.getAttribute('aria-current') === 'step' })); });
const show = (s) => (s ? s.map((x) => x.label + (x.ahead ? '*' : '') + (x.cur ? '<' : '')).join(' | ') : 'no strip');
const step = async (i) => { await page.click(`.pc-sksteps [data-sketch-step="${i}"]`); await wait(200); await built(); };
const tick = () => pc(() => { const m = document.querySelector('[data-views-menu]'); m.open = true; m.querySelector('[data-cmd="view-sketch-steps"]').click(); m.open = false; });
const ticked = () => pc(() => document.querySelector('[data-cmd="view-sketch-steps"]').getAttribute('aria-checked'));
const mode = () => pc(() => window.partcraft.mode);
const openSketch = async (plane) => {
  await page.click(`[data-plane="${plane}"]`); await tool('sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await pc(() => window.partcraft.editor.setView({ cx: 30, cy: 0, s: 4 })); await wait();
};
const reset = async () => { await page.click('[data-cmd="new"]'); if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]'); await page.waitForFunction(() => window.partcraft.part.features.length === 0); };
try {
  if (await ticked() === 'true') await tick();
  await reset();
  console.log('\n== tick off');
  ok(await ticked() === 'false', 'the tick is off at first');
  await openSketch('front');
  ok(await strip() === null, 'tick off: a sketch opens with no strip');
  await tool('exit-sketch'); await built();
  console.log('\n== tick on: four steps');
  await reset();
  await tick();
  ok(await ticked() === 'true', 'View > Sketch steps is ticked');
  await openSketch('front');
  let s = await strip();
  ok(s && s.length === 0, 'new sketch: the strip is there and empty (' + show(s) + ')');
  ok(/No steps in this sketch yet/.test(await page.textContent('.pc-sksteps')), 'and says so');
  await key('l'); await clickSk([0, 10]); await clickSk([30, 10]); await key('Escape');
  await clickSk([0, -10]); await clickSk([30, -14]); await key('Escape'); await key('Escape');
  await key('c'); await clickSk([55, 0]); await clickSk([63, 0]); await key('Escape');
  await key('d'); await clickSk([15, 10]); await clickSk([15, 18]);
  await page.waitForSelector('[data-dim-input]:not([hidden])'); await page.fill('[data-dim-input]', '40'); await page.press('[data-dim-input]', 'Enter'); await wait(200); await key('Escape'); await built();
  s = await strip();
  const names = await pc(() => window.partcraft.hist.undoStack.slice(-4).map((e) => e.label));
  console.log('    ' + show(s));
  ok(s && s.length === 4 && s.map((x) => x.label).join() === names.join(), 'four steps with the app\'s undo labels: ' + names.join(', '));
  ok(s && s[3].cur && s.filter((x) => x.cur).length === 1, 'the last is marked');
  const full = await sketchNow();
  ok(full.line === 2 && full.circle === 1 && full.dims === 1, 'two lines, a circle, a dimension ' + JSON.stringify(full));
  await shot('four-steps');
  console.log('\n== back and forward');
  await step(1); s = await strip(); let now = await sketchNow();
  ok(now.line === 2 && now.circle === 0 && now.dims === 0, 'click step 2: the circle and the dimension are gone ' + JSON.stringify(now));
  ok(s && s[2].ahead && s[3].ahead && !s[1].ahead && s[1].cur, 'their steps are gray: ' + show(s));
  await shot('back-to-two');
  await step(3); s = await strip(); now = await sketchNow();
  ok(now.circle === 1 && now.dims === 1 && s && s[3].cur && !s.some((x) => x.ahead), 'click step 4: both are back ' + show(s));
  await key('Control+z'); await built(); s = await strip();
  ok(s && s[2].cur && s[3].ahead, 'Ctrl+Z moves the mark one to the left ' + show(s));
  await key('Control+y'); await built(); s = await strip();
  ok(s && s[3].cur, 'Ctrl+Y moves it right');
  console.log('\n== hover lights the step\'s items');
  await page.hover('.pc-sksteps [data-sketch-step="2"]'); await wait();
  let lit = await pc(() => { const e = window.partcraft.editor, f = window.partcraft.part.features.find((x) => x.id === window.partcraft.editing); return [...(e.lit || [])].map((id) => [...f.sketch.entities, ...f.sketch.constraints].find((x) => x.id === id)?.type).join(); });
  ok(/circle/.test(lit) && !/line/.test(lit), 'the circle step lights the circle: ' + lit);
  await shot('hover-circle');
  await page.mouse.move(700, 400); await wait();
  ok(await pc(() => !window.partcraft.editor.lit), 'and goes out when the pointer leaves');
  console.log('\n== keyboard');
  ok(await page.$$eval('.pc-sksteps button', (b) => b.filter((x) => x.tabIndex === 0).length) === 1, 'one tab stop');
  await page.focus('.pc-sksteps button[tabindex="0"]'); await key('Home'); await key('ArrowRight'); await key('Enter'); await wait(200); await built();
  s = await strip();
  ok(s && s[1].cur && s[2].ahead, 'arrows move, Enter jumps ' + show(s));
  ok(await pc(() => document.activeElement?.dataset?.sketchStep) === '1', 'focus stays on the strip');
  await pc(() => document.activeElement.blur());
  console.log('\n== a new step after going back');
  await key('r'); await clickSk([-30, -5]); await clickSk([-10, 8]); await key('Escape'); await built();
  s = await strip();
  ok(s && s.length === 3 && s[2].cur && !s.some((x) => x.ahead) && /ect/.test(s[2].label), 'the gray steps are gone, the rectangle is step 3: ' + show(s));
  console.log('\n== finish and reopen');
  const sid = await pc(() => window.partcraft.editing);
  await tool('exit-sketch'); await built(); await wait(200);
  ok(await strip() === null, 'finished: the strip goes');
  ok(await page.$$eval('.pc-tree .pc-node[data-id]', (n) => n.filter((x) => /^f/.test(x.dataset.id)).length) === 1, 'the history shows the sketch as one item');
  await page.dblclick(`.pc-tree .pc-node[data-id="${sid}"]`); await page.waitForFunction(() => window.partcraft.mode === 'sketch'); await wait(200);
  s = await strip();
  ok(s && s.length === 0, 'opened again: the strip starts empty ' + show(s));
  await tool('exit-sketch'); await built();
  await reset();
  await openSketch('top');
  await key('Control+z'); await wait(200); await built();
  ok(await mode() === 'model' && await strip() === null, 'Undo right after opening leaves the sketch and the strip goes with it (' + await mode() + ')');
  console.log('\n== reload');
  await h.open();
  ok(await ticked() === 'true', 'after a reload the tick is still on');
  await reset(); await openSketch('front');
  ok((await strip())?.length === 0, 'and the strip shows');
  await tool('exit-sketch'); await built();
  await tick();
  ok(await ticked() === 'false', 'untick');
  ok(h.problems.length === 0, 'no console errors ' + h.problems.join(' / '));
} catch (e) { await h.failed(e); }
await h.finish();
