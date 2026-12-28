#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cli-tsrun.mjs — MW.1422: the files `partcraft run x.ts --out` writes open in /lab/partcraft: the steps are ordinary steps in
 * the history, a new extrude height rebuilds the part, the STEP file opens as one solid, and the help says how. Make the files first:
 *   MW1422_KEEP=tmp/mw1422 node tools/partcraft-test/test-mw1422-cli.mjs
 *   tools/gpu-remote/run.sh --session mw1422 --lab --with tmp/mw1422 -- tools/partcraft-test/browser-cli-tsrun.mjs
 * gpu-with: tmp/mw1422 tools/partcraft-test public_html/assets/apps/partcraft/dev
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = path.join(REPO, 'tmp/mw1422');
const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built, shot } = h;
const noRecover = async () => { for (let i = 0; i < 3 && await page.locator('dialog[data-autosave-dialog][open]').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); } };
const openFile = async (file) => {
  await h.open(); await noRecover();
  await page.setInputFiles('input[data-file]', path.join(DIR, file));
  await page.waitForTimeout(1500);
  if (await page.locator('dialog[open] button[data-key="new"]').count()) await page.locator('dialog[open] button[data-key="new"]').click();
  await page.waitForFunction(() => window.partcraft.part?.features.length >= 1 && window.partcraft.regen?.stats?.volume > 0, null, { timeout: 60000 });
  await built(); await page.waitForTimeout(500);
};
const feats = () => pc(() => window.partcraft.part.features.map((f) => ({ id: f.id, type: f.type, name: f.name, fail: f.fail || null })));
const stats = () => pc(() => { const s = window.partcraft.regen.stats; return { volume: s.volume, bodies: s.bodies, size: [0, 1, 2].map((i) => s.bbox.max[i] - s.bbox.min[i]).sort((a, b) => a - b) }; });
const PLATE = 14400 - 3 * Math.PI * 6.25 * 6 - 4 * (1 - Math.PI / 4) * 9 * 6;

try {
  console.log('== the new part');
  await openFile('plate.partcraft.json');
  let fl = await feats(), s = await stats();
  console.log('  ' + JSON.stringify(fl.map((f) => f.type + ':' + f.name)) + ' ' + JSON.stringify(s));
  ok(fl.map((f) => f.type).join() === 'sketch,extrude,sketch,hole,lpattern,fillet' && fl.every((f) => !f.fail), 'six ordinary steps in the history, none failing');
  ok(h.near(s.size[0], 6, 0.01) && h.near(s.volume, PLATE, 60), `the plate: height ${s.size[0]} mm, volume ${s.volume.toFixed(1)} mm³`);
  for (const f of fl) ok(await page.locator(`[data-id="${f.id}"]`).count() > 0, 'the history shows ' + f.name);
  await shot('mw1422-1-open');
  const ex = fl.find((f) => f.type === 'extrude');
  await page.click(`[data-id="${ex.id}"]`); await page.waitForTimeout(700);
  const depth = page.locator(`[data-props] input[data-param-key="${ex.id}.depth"], .pc-right input[data-param-key="${ex.id}.depth"]`).first();
  await depth.fill('10'); await depth.press('Enter'); await page.waitForTimeout(800); await built(); await page.waitForTimeout(500);
  s = await stats(); fl = await feats();
  ok(h.near(s.size[0], 10, 0.01) && s.volume > PLATE * 1.5 && fl.every((f) => !f.fail), `extrude height 10: the part rebuilds (${s.size[0].toFixed(2)} mm, ${s.volume.toFixed(1)} mm³)`);
  await shot('mw1422-2-height');

  console.log('== the saved part with the new steps after the old');
  await openFile('boss.partcraft.json');
  fl = await feats(); s = await stats();
  ok(fl.map((f) => f.type).join() === 'sketch,extrude,sketch,hole,lpattern,fillet,sketch,extrude' && fl[7].name === 'Boss' && fl.every((f) => !f.fail), 'old steps first, then the boss: ' + fl.map((f) => f.name).join(', '));
  ok(h.near(s.size[0], 10, 0.01), 'the boss stands 4 mm on the 6 mm plate: ' + s.size.map((v) => v.toFixed(2)).join(' × '));
  await shot('mw1422-3-boss');

  console.log('== the STEP file');
  await openFile('plate.step');
  s = await stats();
  console.log('  ' + JSON.stringify(s) + ' ' + JSON.stringify((await feats()).map((f) => f.type)));
  ok((s.bodies === 1 || s.bodies === undefined) && h.near(s.size[0], 6, 0.05) && h.near(s.size[1], 40, 0.05) && h.near(s.size[2], 60, 0.05) && h.near(s.volume, PLATE, 60), `plate.step opens as one solid: ${JSON.stringify(s.size)}, ${s.volume.toFixed(1)} mm³`);
  await shot('mw1422-4-step');

  console.log('== help');
  await h.open(); await noRecover();
  const P = '[data-help-panel]';
  for (const [title, re] of [['Scripts and the command line', /Build a part from a TypeScript script/], ['Scripts in TypeScript', /partcraft run on the command line/]]) {
    if (!(await page.evaluate(() => { const p = document.querySelector('[data-help-panel]'); return !!p && !p.hidden; }))) await page.click('[data-help-open]');
    await page.waitForSelector(P + ' .help-search', { timeout: 30000 });
    await page.fill(P + ' .help-search', title);
    await page.locator(P + ' .help-topic-title', { hasText: title }).first().click({ timeout: 20000 });
    await page.waitForFunction((t) => document.querySelector('[data-help-panel] .help-body h2.help-h')?.textContent === t, title, { timeout: 30000 });
    ok(re.test((await page.locator(P + ' .help-body').innerText()).replace(/`/g, '')), `help topic "${title}" shows the new text`);
    await shot('mw1422-help-' + title.split(' ').pop().toLowerCase());
  }
  const errs = h.problems.filter((p) => !/favicon/.test(p));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.join(' | ').slice(0, 400) : ''));
} catch (e) { await h.failed(e); }
await h.finish();
