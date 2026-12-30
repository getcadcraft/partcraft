#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sketch-preview.mjs — 0.16 MW.1594: a sketch's Preview (the bars go, drawing goes on) and Presentation (lines and
 * fills only, full screen, look but never change), in the square-on view and in a turned one.
 *   node tools/partcraft-test/browser-sketch-preview.mjs        (on the lab server)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
import { quietInit } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/shots/mw1594'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const problems = [];
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
await ctx.addCookies([{ name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/' }]);
await quietInit(ctx);
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const ev = (fn, a) => page.evaluate(fn, a);
const wait = (ms = 120) => page.waitForTimeout(ms);
const shot = async (n) => { await wait(150); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const at = (p) => ev((p) => { const e = window.partcraft.editor; e.syncMap(); const r = e.canvas.getBoundingClientRect(); const [x, y] = e.toScreen(p); return [r.left + x, r.top + y]; }, p);
const click = async (p) => { await page.mouse.move(...await at(p)); await wait(40); await page.mouse.down(); await page.mouse.up(); await wait(90); };
const state = () => ev(() => {
  const w = window.partcraft, e = w.editor, f = w.part.features.find((q) => q.id === w.editing);
  return { mode: w.mode, sk: f && JSON.stringify(f.sketch), curves: f?.sketch.entities.filter((q) => q.type !== 'point').length, undo: w.undoCount ?? null, tool: e.tool, sel: [...e.sel], view: JSON.stringify(e.view), cam: JSON.stringify(w.view.saveCam()), step: !!e.step };
});
const cls = () => ev(() => document.querySelector('.pc').className);
/** Which of the app's bars and panels have a box on screen. */
const boxes = () => ev(() => {
  const seen = (s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0);
  return Object.fromEntries(['.app-bar', '.pc-tools', '.pc-left', '.pc-right', '.pc-sketch-bar', '.pc-status', '.pc-ptabs', '.pc-hint', '.pc-stage .cc-vc', '.pc-sketch', '[data-skview-exit]'].map((s) => [s, seen(s)]));
});
/** Every visible thing that is not the stage's canvases, to catch a bar this list did not think of. */
const strays = () => ev(() => [...document.querySelectorAll('body *')].filter((el) => {
  if (el.closest('canvas, [data-skview-exit]') || el.matches('.pc, .pc-stage, main, body, div.app, .shell-edge')) return false;
  const r = el.getBoundingClientRect(), s = getComputedStyle(el);
  return r.width > 8 && r.height > 8 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && s.visibility !== 'hidden' && s.opacity !== '0' && !el.contains(document.querySelector('.pc'))
    && !el.parentElement.closest('[data-strayseen]') && (el.setAttribute('data-strayseen', ''), true);
}).map((el) => { const r = el.getBoundingClientRect(); el.removeAttribute('data-strayseen'); return `${el.tagName}.${String(el.className).slice(0, 40)} ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`; }).slice(0, 12));
/** The canvas pixel at a sketch place. */
const pixel = (p) => ev((p) => { const e = window.partcraft.editor; e.syncMap(); const [x, y] = e.toScreen(p); const d = window.devicePixelRatio || 1; return [...e.ctx.getImageData(Math.round(x * d), Math.round(y * d), 1, 1).data].join(); }, p);
const same = (a, b) => a.split(',').every((v, i) => Math.abs(v - b.split(',')[i]) <= 3);

await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 120000 });
await ev(() => window.partcraft.built());

async function openSketch(keep) {
  await page.click('[data-cmd="new"]');
  if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  await ev((v) => { const i = document.querySelector(`input[name="pcSketchOpen"][value="${v}"]`); i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); }, keep ? 'keep' : 'square');
  if (keep) await ev(() => window.partcraft.view.view('iso'));
  await wait(400);
  await page.click('[data-plane="top"]');
  await page.click('.pc-tools [data-cmd="sketch"]');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await wait(500);
}

for (const keep of [false, true]) {
  const view = keep ? 'turned' : 'square';
  console.log(`\n== ${view} view: a rectangle holding a circle, a construction line, an open line, three sizes`);
  await openSketch(keep);
  const U = await ev(() => 70 / window.partcraft.editor.view.s);
  const tool = (n) => ev((n) => window.partcraft.editor.setTool(n), n);
  await tool('rect'); await click([-3 * U, -2 * U]); await click([3 * U, 2 * U]);
  await tool('circle'); await click([0, 0]); await click([U, 0]);
  await tool('centerline'); await click([-4 * U, -3 * U]); await click([-4 * U, 3 * U]); await page.keyboard.press('Escape');
  await tool('line'); await click([4 * U, -2 * U]); await click([5 * U, U]); await page.keyboard.press('Escape');
  await tool('select');
  await ev(() => window.partcraft.editor.host.commit('sizes', (k) => {
    const lines = k.entities.filter((e) => e.type === 'line' && !e.construction), c = k.entities.find((e) => e.type === 'circle');
    const add = (type, refs, value) => { k.constraints.push({ id: 'k' + (900 + k.constraints.length), type, refs, value, at: [0, 0] }); };
    const len = (l) => { const p = (id) => k.entities.find((e) => e.id === id); return Math.hypot(p(l.p1).x - p(l.p2).x, p(l.p1).y - p(l.p2).y); };
    add('distance', [lines[0].p1, lines[0].p2], len(lines[0])); add('distance', [lines[1].p1, lines[1].p2], len(lines[1])); add('radius', [c.id], c.r);
  }));
  await wait(200);
  let s = await state();
  ok(s.curves === 7, `seven curves drawn (${s.curves})`);
  ok(await ev(() => window.partcraft.editor.dimBoxes.length) >= 3, 'three sizes on the normal picture');

  console.log('== Preview');
  const normal = await boxes();
  ok(normal['.pc-tools'] && normal['.pc-left'] && normal['.pc-right'], 'bars there before');
  await page.keyboard.press('Shift+W'); await wait(400);
  let b = await boxes();
  ok(/is-skpreview/.test(await cls()), 'Shift+W turns Preview on');
  ok(!b['.app-bar'] && !b['.pc-tools'] && !b['.pc-left'] && !b['.pc-right'] && !b['.pc-sketch-bar'] && !b['.pc-ptabs'] && !b['.pc-stage .cc-vc'], 'menu bar, toolbar, sides, sketch bar not drawn ' + JSON.stringify(b));
  ok(b['.pc-sketch'] && b['[data-skview-exit]'], 'the canvas and the Leave mark stay');
  const left = await strays();
  console.log('  strays', JSON.stringify(left));
  ok(!left.some((x) => /sp-tab/.test(x)) && (await ev(() => Math.round(document.querySelector('.pc-sketch').getBoundingClientRect().top))) === 0, 'no floating side tab, the canvas starts at the top');
  await shot(view + '-1-preview');
  const before = (await state()).curves;
  await page.keyboard.press('l'); await wait(150);
  await click([-3 * U, 3 * U]);
  await page.mouse.move(...await at([-U, 3 * U])); await wait(80);
  await page.keyboard.type('25'); await wait(250);
  const boxShown = await ev(() => { const i = document.querySelector('[data-dim-input]'); return !i.hidden && i.getClientRects().length > 0; });
  await page.keyboard.press('Enter'); await wait(250);
  s = await state();
  ok(boxShown && s.curves === before + 1, `a line drawn with its length typed in the value box (${boxShown}, ${before} → ${s.curves})`);
  ok((await boxes())['.pc-status'], 'the message row floats');
  await page.keyboard.press('Control+k'); await wait(600);
  ok(await ev(() => !!document.querySelector('dialog[open]')), 'the command search opens over Preview');
  await page.keyboard.press('Escape'); await wait(200);
  // Esc: the running tool first, then Preview
  for (let i = 0; i < 4 && (await state()).tool !== 'select'; i++) { await page.keyboard.press('Escape'); await wait(120); }
  ok(/is-skpreview/.test(await cls()) && (await state()).tool === 'select', 'Esc ends the tool first, Preview stays');
  if ((await state()).sel.length) { await page.keyboard.press('Escape'); await wait(120); }
  await page.keyboard.press('Escape'); await wait(200);
  s = await state();
  ok(!/is-skpreview/.test(await cls()) && s.mode === 'sketch', 'Esc with no tool leaves Preview and the sketch stays open');
  b = await boxes();
  ok(b['.pc-tools'] && b['.pc-left'] && b['.pc-right'] && !b['[data-skview-exit]'], 'everything back');
  // take the drawn line out again so the fill places below are clear of it
  await page.keyboard.press('Control+z'); await wait(300);

  console.log('== Presentation');
  await ev(() => { const e = window.partcraft.editor; e.sel.clear(); });
  await tool('line');
  s = await state();
  const corner = [3 * U, 2 * U];
  const gridOn = await ev(() => window.partcraft.editor.grid);
  if (!gridOn) await ev(() => window.partcraft.editor.setGrid(true));
  await wait(150);
  const at0 = await state();
  await page.keyboard.press('Shift+P'); await wait(900);
  b = await boxes();
  ok(/is-skpresent/.test(await cls()), 'Shift+P starts Presentation');
  ok(!b['.app-bar'] && !b['.pc-tools'] && !b['.pc-left'] && !b['.pc-right'] && !b['.pc-status'] && !b['.pc-sketch-bar'], 'no bar, panel or status row ' + JSON.stringify(b));
  console.log('  strays', JSON.stringify(await strays()), 'full screen:', await ev(() => !!document.fullscreenElement));
  const lp = await ev(() => window.partcraft.editor.lastPresent);
  ok(lp.curves === 6 && lp.loops === 2, 'six curves (no construction line) and two filled outlines ' + JSON.stringify(lp));
  const bg = await pixel([-5 * U, 3.5 * U]), between = await pixel([2 * U, 1.3 * U]), hole = await pixel([0.4 * U, 0.3 * U]);
  ok(!same(between, bg), `filled between rectangle and circle (${between} on ${bg})`);
  ok(same(hole, bg), `the circle is not filled (${hole})`);
  ok(same(await pixel([0, 0]), bg), 'no origin or axis at the middle');
  ok(same(await pixel([-4 * U, 1.4 * U]), bg) && same(await pixel([-4 * U, -1.3 * U]), bg), 'no construction line');
  const grids = await ev(() => { const e = window.partcraft.editor, d = e.ctx.getImageData(0, 0, e.canvas.width, 80).data, seen = new Set(); for (let i = 0; i < d.length; i += 4) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); return seen.size; });
  ok(grids === 1, `the empty part of the canvas is one plain color, no grid (${grids})`);
  await shot(view + '-2-present');
  const inside = await state();
  // wheel zooms
  const p0 = await at(corner);
  await page.mouse.move(700, 450); await page.mouse.wheel(0, -200); await wait(250);
  const p1 = await at(corner);
  ok(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 10, 'the wheel zooms');
  // a drag on the corner pans and moves nothing
  await page.mouse.move(...p1); await page.mouse.down(); await page.mouse.move(p1[0] + 80, p1[1] + 40, { steps: 6 }); await page.mouse.up(); await wait(200);
  const p2 = await at(corner);
  ok(Math.hypot(p2[0] - p1[0] - 80, p2[1] - p1[1] - 40) < 3, 'a drag pans');
  await page.mouse.click(...p2); await page.mouse.click(...await at([0, 2 * U]), { button: 'right' });
  await page.click('[data-step-finish]').catch(() => {});   // MW.1758: a half-drawn shape asks Finish or Cancel
  for (const k of ['Delete', 'Backspace', 'Control+a', 'Control+z', 'Control+y', 'Control+v', 'r', 'c', 'q', 'Enter']) await page.keyboard.press(k);
  await page.keyboard.press('Control+k'); await wait(500);
  const searched = await ev(() => !!document.querySelector('dialog[open]'));
  await wait(200);
  let now = await state();
  ok(now.sk === inside.sk, 'the drawing is unchanged by the drag, clicks and keys (same coordinates and curve count)');
  ok(now.tool === inside.tool && JSON.stringify(now.sel) === JSON.stringify(inside.sel) && now.mode === 'sketch', 'tool, selection and mode unchanged');
  ok(!searched, 'the command search does not open');
  ok(!(await ev(() => !!document.querySelector('.cc-mm:not([hidden]), [role="menu"].is-open'))), 'no menu from a right click');
  await page.keyboard.press('f'); await wait(200);
  await page.mouse.move(700, 450); await page.mouse.dblclick(700, 450); await wait(200);
  ok((await state()).sk === inside.sk, 'F and a double click only fit');
  await page.keyboard.press('Escape'); await wait(800);
  now = await state();
  ok(!/is-skpresent/.test(await cls()), 'Esc leaves Presentation');
  ok(now.tool === at0.tool && now.mode === 'sketch', `back to the sketch with the tool that was active (${now.tool})`);
  const back = await at(corner);
  await wait(200);
  ok(keep ? now.cam === at0.cam : now.view === at0.view, 'the same zoom and view as before ' + (keep ? '' : now.view + ' ' + at0.view));
  ok(now.sk === at0.sk, 'the sketch is as it was');
  ok(await ev(() => !document.fullscreenElement), 'full screen is left again');
  // still works after: undo is back
  await page.keyboard.press('Escape'); await wait(150);
  // the Leave mark, the Views menu
  await page.click('[data-views-menu] > summary'); await page.click('[data-cmd="view-sketch-present"]'); await wait(700);
  ok(/is-skpresent/.test(await cls()), 'the Views menu starts Presentation');
  await page.click('[data-skview-exit]'); await wait(700);
  ok(!/is-skpresent/.test(await cls()), 'the Leave mark ends it');
  await page.click('[data-views-menu] > summary'); await page.click('[data-cmd="view-sketch-preview"]'); await wait(300);
  ok(/is-skpreview/.test(await cls()), 'the Views menu starts Preview');
  // dark theme
  await ev(() => document.documentElement.setAttribute('data-space', 'model'));
  await wait(300);
  await page.keyboard.press('Shift+P'); await wait(700);
  await shot(view + '-3-present-dark');
  const lum = (p) => p.split(',').slice(0, 3).reduce((a, v) => a + Number(v), 0) / 3;
  const dbg = await pixel([-5 * U, 3.5 * U]), dfill = await pixel([2 * U, 1.3 * U]);
  const ink = await ev((u) => { const e = window.partcraft.editor; e.syncMap(); const [x, y] = e.toScreen([-3 * u, 0]); const d = window.devicePixelRatio || 1; const px = e.ctx.getImageData(Math.round(x * d) - 4, Math.round(y * d) - 4, 9, 9).data; let best = 0; for (let i = 0; i < px.length; i += 4) best = Math.max(best, (px[i] + px[i + 1] + px[i + 2]) / 3); return best; }, U);
  ok(lum(dbg) < 90 && ink > 170 && !same(dfill, dbg), `dark theme readable: dark ground (${dbg}), light lines (${Math.round(ink)}), fill seen (${dfill})`);
  await page.keyboard.press('Shift+P'); await wait(500);
  ok(/is-skpreview/.test(await cls()) && !/is-skpresent/.test(await cls()), 'Shift+P again goes back to Preview');
  await ev(() => document.documentElement.setAttribute('data-space', 'paper'));
  // Finish ends Preview
  await ev(() => document.querySelector('.pc-tools [data-cmd="exit-sketch"]').click()); await wait(800);
  if (await page.$('dialog[open]')) await page.keyboard.press('Escape');
  ok(!/is-sk/.test(await cls()) && (await state()).mode !== 'sketch', 'leaving the sketch ends Preview');
  ok(await ev(() => document.querySelector('[data-cmd="view-sketch-preview"]').hidden && document.querySelector('[data-cmd="view-sketch-present"]').hidden), 'the two menu entries show only with a sketch open');
}
ok(!problems.length, 'no page or console errors ' + problems.slice(0, 6).join(' | '));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
