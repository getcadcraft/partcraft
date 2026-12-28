#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-kicad-layers.mjs — MW.1345 on /lab/partcraft, real clicks: open our 40 x 30 mm test board, tick Copper and solder mask as layers in the
 * report (both sub-ticks), count the bodies, hide the mask and show it again, look at the parameters, save the STL and 3MF, reopen the saved part,
 * and one Undo puts the board back without layers. Then a board with no stack-up and a 400-pad board.
 *   tools/gpu-remote/run.sh --session mw1345 --lab --timeout 600 -- tools/partcraft-test/browser-kicad-layers.mjs
 */
// gpu-with: tools/partcraft-test/kicad-layers-fixture.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';
import { layersBoard, bigBoard } from './kicad-layers-fixture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '../../tmp/shots/partcraft-kicad-layers');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, t = 1e-3) => Math.abs(a - b) <= t;

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); delete window.showOpenFilePicker; delete window.showSaveFilePicker; } catch { /* no storage */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(60000);
const problems = []; const logs = [];
page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) problems.push('console: ' + m.text()); if (/\[kicad\]/.test(m.text())) logs.push(m.text()); });
page.on('response', (r) => { if (r.status() >= 400 && r.status() !== 429 && !/addons\/print3d\/lang\//.test(r.url())) problems.push('http ' + r.status() + ' ' + r.url()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
const fresh = async () => {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.partcraft && window.partcraft.built, null, { timeout: 120000 });
  await page.evaluate(() => window.partcraft.built());
};
const state = () => page.evaluate(() => { const p = window.partcraft; return { layers: p.part.features.filter((f) => f.layer).map((f) => ({ k: f.layer, cu: f.layerCu, m: f.layerMask, b: f.layerBoard, hidden: !!f.layerHidden })), vars: (p.part.params?.vars || []).map((v) => v.name + '=' + v.expr), bad: [...p.regen.results.values()].filter((r) => r.status === 'error').length, bbox: p.regen.stats?.bbox }; });
const okBtn = () => page.click('dialog[open] button[data-key="cancel"]');
const open = async (name, text) => {
  await page.setInputFiles('[data-file]', { name, mimeType: 'text/plain', buffer: Buffer.from(text) });
  await page.waitForSelector('dialog[open] [data-board-open-as]', { timeout: 90000 });   // MW.1644: Open as
  await page.check('dialog[open] [data-board-as="part"]'); await page.click('dialog[open] button[data-key="open"]');
  await page.waitForSelector('dialog[open] [data-kicad-report]');
};
const addLayers = async () => {
  await page.click('dialog[open] [data-kicad-layers]');
  await page.waitForFunction(() => /outlines to come/.test(document.querySelector('dialog[open] [data-kicad-layers-note]')?.textContent || ''), null, { timeout: 90000 });
  const note = await page.$eval('dialog[open] [data-kicad-layers-note]', (e) => e.textContent);
  await okBtn();
  await page.waitForFunction(() => /t_copper/.test(document.querySelector('dialog[open] .pc-dialog-text')?.textContent || ''), null, { timeout: 90000 });
  const rep = await page.$eval('dialog[open] .pc-dialog-text', (e) => e.textContent);
  await okBtn();
  return { note, rep };
};
const bodyRows = () => page.$$eval('[data-body-list] [data-body-row]', (l) => l.map((e) => e.textContent.trim().slice(0, 40)));

try {
  await fresh();
  console.log(await machine(page));
  // ---- 1: off by default
  await open('layers.kicad_pcb', layersBoard());
  ok(!(await page.isChecked('dialog[open] [data-kicad-layers]')) && !(await page.isVisible('dialog[open] [data-kicad-layers-mask]')), 'the report has Copper and solder mask as layers, off; the sub-ticks are folded');
  await okBtn();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.partcraft.built());
  let s = await state();
  ok(s.layers.length === 0 && s.vars.some((v) => v === 'board_t=1.6'), 'left off: the board as before (board_t 1.6)');

  // ---- 2: with both ticks
  await fresh();
  await open('layers.kicad_pcb', layersBoard());
  const { note, rep } = await addLayers();
  ok(/Copper outlines to come: \d+ on the top face, \d+ on the bottom face/.test(note), 'the count note: ' + note);
  ok(/Copper 0\.07 mm, solder mask 0\.02 mm, board between them 1\.42 mm, 1\.6 mm in all/.test(rep) && /2 vias, of them 1 bare/.test(rep) && /no stored fill/.test(rep), 'the report: ' + rep.slice(0, 300));
  await page.evaluate(() => window.partcraft.built());
  s = await state();
  ok(s.layers.map((l) => l.k).join() === 'cuF,maskF,maskFcu,cuB,maskB,maskBcu' && s.bad === 0 && ['t_board=1.42', 't_copper=0.07', 't_mask=0.02'].every((v) => s.vars.includes(v)), 'six layer steps and t_board, t_copper, t_mask: ' + JSON.stringify(s.vars));
  const rows = await bodyRows();
  ok(rows.length === 6, 'the Bodies list has a row for each of the six layers: ' + rows.length + ' ' + rows.join(' | '));
  await page.evaluate(() => window.partcraft.view.view('iso'));
  await page.waitForTimeout(800);
  await shot('01-layers');
  await page.evaluate(() => window.partcraft.view.view('top'));
  await page.waitForTimeout(800);
  await shot('02-top');
  const badge = await page.evaluate(() => [...window.partcraft.regen.results.values()].filter((r) => r.status !== 'ok').length);
  ok(badge === 0 && (await page.evaluate(() => window.partcraft.regen.stats.bodies)) === 1, 'the board and its parts are one solid');
  console.log('  warnings: ' + JSON.stringify(await page.evaluate(() => [...window.partcraft.regen.results.values()].filter((r) => r.status !== 'ok' || r.warning).map((r) => r.status + ':' + (r.warning || r.message)))));
  const probs = await page.$('button[aria-label*="roblem"], [data-problems]');
  if (probs) { await probs.click(); await page.waitForTimeout(600); await shot('02c-problems'); await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
  // the Parameters panel: t_copper edited there moves the copper and the board
  await page.getByRole('tab', { name: 'Parameters' }).click();
  await page.waitForTimeout(500);
  await shot('02d-params');
  const field = await page.evaluateHandle(() => [...document.querySelectorAll('[data-params] input')].find((i) => i.value === '0.07'));
  const el0 = field.asElement();
  ok(!!el0, 'Parameters has t_copper with 0.07');
  if (el0) {
    await el0.fill('0.14'); await el0.press('Enter'); await page.waitForTimeout(800); await page.evaluate(() => window.partcraft.built());
    s = await state();
    ok(s.vars.includes('t_copper=0.14') && s.layers.every((l) => l.cu === 0.14) && near(s.bbox.min[1], -0.14 - 1.42), 't_copper 0.14 in Parameters: every layer and the board follow ' + JSON.stringify(s.bbox));
    await page.keyboard.press('Control+z'); await page.waitForTimeout(700); await page.evaluate(() => window.partcraft.built());
  }
  await page.getByRole('tab', { name: 'Properties' }).click();
  await page.waitForTimeout(400);
  await shot('02e-bodies');
  // ---- 3: hide the mask
  await page.click('[data-board-layers-show="mask"]');
  await page.waitForTimeout(800);
  await page.evaluate(() => window.partcraft.built());
  s = await state();
  ok(s.layers.filter((l) => l.hidden).map((l) => l.k).join() === 'maskF,maskFcu,maskB,maskBcu' && (await bodyRows()).length === rows.length - 4, 'Show solder mask off: the four mask bodies leave the list, copper stays');
  await shot('03-mask-hidden');
  // ---- 4: the STL holds what is shown
  const stlTris = async () => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.querySelector('[data-cmd="export-stl"]').click())]);
    const buf = fs.readFileSync(await dl.path());
    return buf.readUInt32LE(80);
  };
  let hiddenN = 0, shownN = 0;
  try { hiddenN = await stlTris(); } catch (e) { console.log('  stl: ' + e.message.slice(0, 200)); }
  await page.click('[data-board-layers-show="mask"]');
  await page.waitForTimeout(800);
  try { shownN = await stlTris(); } catch (e) { console.log('  stl: ' + e.message.slice(0, 200)); }
  ok(hiddenN > 0 && shownN > hiddenN, 'STL triangles with the mask hidden ' + hiddenN + ', shown ' + shownN);
  // ---- 5: Undo back past the two show changes and then the layers (one step)
  let undos = 0;
  for (; undos < 6 && (await state()).layers.length; undos++) { await page.evaluate(() => { document.activeElement?.blur(); window.partcraft.undoRedo('undo'); }); await page.waitForTimeout(500); await page.evaluate(() => window.partcraft.built()); }
  s = await state();
  ok(s.layers.length === 0 && s.vars.includes('board_t=1.6'), 'after ' + undos + ' Undos the board is back without layers');
  ok(!(await page.evaluate(() => window.partcraft.part.features.some((f) => f.layer))), 'no layer step is left');

  // ---- 5b: the saved part opens again with its layers
  await fresh();
  await open('layers.kicad_pcb', layersBoard());
  await addLayers();
  const saved = await page.evaluate(() => window.partcraft.P.toJSON(window.partcraft.part));
  await fresh();
  await page.evaluate((t) => window.partcraft.openText(t, 'layers'), typeof saved === 'string' ? saved : JSON.stringify(saved));
  await page.waitForTimeout(1000); await page.evaluate(() => window.partcraft.built());
  s = await state();
  ok(s.layers.length === 6 && s.bad === 0, 'the saved part opens again with six layers (' + (typeof saved) + ')');
  await shot('03b-reopened');
  // ---- 6: no stack-up, and 400 pads
  await fresh();
  await open('plain.kicad_pcb', layersBoard({ stackup: false }));
  const plain = await addLayers();
  ok(/no layer stack/.test(plain.rep), 'no stack-up: the defaults are said');
  await fresh();
  await open('big.kicad_pcb', bigBoard(400));
  const t0 = Date.now();
  const big = await addLayers();
  await page.evaluate(() => window.partcraft.built());
  s = await state();
  const alive = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(true))));
  ok(alive && s.layers.length === 3 && /400 on the top/.test(big.note) && s.bad === 0, '400 pads: ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s, window live; ' + logs.at(-1));
  await shot('04-big');
  ok(problems.length === 0, 'no console errors or failed requests ' + problems.slice(0, 5).join(' / '));
} catch (e) {
  fail++; console.log('  FAIL threw: ' + e.stack);
  await shot('99-error').catch(() => {});
}
await browser.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
