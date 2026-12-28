#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-bump-bend.mjs — a sketched bend made as a row of small bends, against /lab/partcraft, on the workstation:
 *   tools/gpu-remote/run.sh --session bump-bend --lab -- tools/partcraft-test/browser-bump-bend.mjs
 * Hand figures (90°, radius wanted 60, t 2, r 2, K 0.44: neutral R = 60.88): 8 bends → 11.25°, 2·R·sin 5.625° = 11.935 apart,
 * stray R·(1 − cos 5.625°) = 0.293; 12 bends → 7.5°, 7.963 apart; 13 is under the smallest flange (4 × 2 = 8 mm), 12 the most.
 * Fails on any console error (429 rate-limit lines are counted and set aside).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
import { quietInit } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/shots/partcraft-bump-bend');
fs.mkdirSync(OUT, { recursive: true });
// the log is kept beside the pictures too: a line written just before exit can be lost on the way back
const LOG = path.join(OUT, 'log.txt');
fs.writeFileSync(LOG, '');
const say = (x) => { fs.appendFileSync(LOG, x + '\n'); console.log(x); };
let pass = 0, fail = 0, limited = 0;
const ok = (c, m) => { if (c) { pass++; say('  ok   ' + m); } else { fail++; say('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const problems = [];
try {
  say('machine: ' + await machine(await browser.newPage()));
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addCookies(labCookie());
  await quietInit(ctx);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() !== 'error') return; if (/429/.test(m.text())) limited++; else problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  const pc = (fn, a) => page.evaluate(fn, a);
  const built = async () => { await pc(() => window.partcraft.built()); await page.waitForTimeout(250); await pc(() => window.partcraft.built()); };
  await built();
  const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
  const last = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.part.features.at(-1))));
  const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([k, r]) => k + ': ' + r.message).join('; '));
  const box = () => pc(() => window.partcraft.regen.stats?.bbox);
  const out = (k) => page.locator(`[data-props] [data-sheet-bump-out="${k}"]`).textContent();
  const outs = async () => [await out('n'), await out('each'), await out('pitch'), await out('chord')].join(' | ');
  const field = (k) => page.locator(`[data-props] [data-sheet-bump-field="${k}"]`);
  const type = async (k, v) => { await field(k).fill(String(v)); await field(k).press('Enter'); await built(); };
  const tick = async () => { await page.click('[data-props] label:has-text("Make as small bends")'); await built(); };
  const select = async () => { const f = await last(); await pc((id) => window.partcraft.selectFeature(id), f.id); await page.waitForTimeout(200); };
  const layFlat = async () => {
    if (!(await page.locator('[data-sheet-flat-facts]').count())) await page.click('[data-props] [data-sheet-flat]');
    await page.waitForSelector('[data-sheet-flat-facts]', { timeout: 30000 });
    await page.waitForTimeout(300);
    const facts = (await page.textContent('[data-sheet-flat-facts]')).replace(/\s+/g, ' ');
    const list = (await page.locator('[data-sheet-bend-list] li').allTextContents()).map((x) => x.replace(/\s+/g, ' ').trim());
    return { facts, list };
  };

  say('\n== the part: a 2 mm base 200 × 100 and a line across it');
  if ((await pc(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await page.waitForTimeout(300); }
  const json = await pc(() => {
    const { P, S } = window.partcraft, part = P.newPart('Curve');
    const sk = S.newSketch(); S.addRect(sk, [0, 0], [200, 100]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'sheetbase', { sketch: s1.id, t: 2, r: 2, k: 0.44 });
    const l = S.newSketch(); S.addLine(l, [120, -5], [120, 105]);
    P.addFeature(part, 'sketch', { plane: { kind: 'fixed', o: [0, 0, 2], n: [0, 0, 1] }, sketch: l });
    return JSON.stringify(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Curve.partcraft.json'), json);
  await built();
  await pc(() => document.querySelector('dialog[data-autosave-dialog]')?.close());
  await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="sheetbend"]'); await built();
  await select();
  ok((await last()).type === 'sheetbend' && !(await last()).bump && !(await bad()), 'Sketched bend, 90°: one plain bend, the switch is off ' + await bad());
  const plainBox = await box();

  say('\n== on: radius 60, 8 bends');
  await tick();
  let f = await last();
  ok(f.bump?.radius === 60 && f.bump?.count === 8 && !(await bad()), 'ticked: radius wanted 60, 8 bends ' + await bad());
  let text = await outs();
  ok(text === '8 | 11.25° | 11.935 mm | 0.293 mm', 'the read-only lines: ' + text);
  ok(await page.locator('[data-props]').textContent().then((s) => s.includes('Strays from the true curve by at most')), 'the stray line is labelled');
  const rowBox = await box();
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); }); await page.waitForTimeout(600); await shot('row-front');
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(600); await shot('row-iso');
  let got = await layFlat();
  ok(got.facts.includes('200 × 100 mm') && got.list.length === 8 && got.list.every((x) => x.includes('11.25°') && x.includes('radius 2 mm')), `flat 200 × 100 with 8 bends of 11.25° R2: ${got.facts} :: ${got.list[0]} … ${got.list[7]}`);
  await shot('row-flat');

  say('\n== a saved bend order, then 12');
  await page.click('[data-sheet-bend-list] [data-bend-down="1"]'); await built(); await page.waitForTimeout(300);
  const order = () => pc(() => window.partcraft.part.features.find((x) => x.type === 'sheetbase').bendOrder || null);
  ok((await order())?.length === 8, 'a bend moved down: an order is saved');
  await select();
  await type('count', 12);
  ok(!(await bad()) && (await order()) === null, 'changed to 12: the saved order of this step is forgotten ' + await bad());
  text = await outs();
  ok(text.startsWith('12 | 7.5° | 7.963 mm'), 'lines: ' + text);
  got = await layFlat();
  ok(got.list.length === 12 && got.list.every((x) => x.includes('7.5°')), `12 bend lines and rows: ${got.list.length}`);

  say('\n== too short a step');
  await select();
  await type('count', 13);
  let why = await bad();
  ok(/13 small bends/.test(why) && /is 12\./.test(why), '13 is refused, naming 12: ' + why);
  await shot('refused');
  await select();
  ok((await out('n')) === '13', 'the panel still shows the figures of the refused row');
  await type('count', 8);
  await page.selectOption('[data-props] [data-sheet-bump-by]', 'step'); await built();
  await type('step', 12);
  f = await last();
  ok(f.bump.step === 12 && f.bump.count === undefined && (await out('n')) === '8' && !(await bad()), `widest step 12 → ${await out('n')} bends ` + await bad());
  await type('step', 7);
  why = await bad();
  ok(/is 12\./.test(why), 'a widest step of 7 is refused: ' + why);
  await select();
  await type('step', 12);
  await type('radius', '=2*35');
  ok((await last()).bump.radius === 70 && !(await bad()), 'the radius takes a formula: =2*35 → ' + (await last()).bump.radius);
  await type('radius', 60);

  say('\n== undo, save, reopen, off');
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  ok(JSON.parse(saved).version >= 182 && JSON.parse(saved).features.at(-1).bump.step === 12, 'saved: file version ' + JSON.parse(saved).version + ' with the row');
  await pc((t) => window.partcraft.openText(t, 'Curve.partcraft.json'), saved); await built();
  await pc(() => document.querySelector('dialog[data-autosave-dialog]')?.close());
  await select();
  ok(!(await bad()) && (await out('n')) === '8' && JSON.stringify(await box()) === JSON.stringify(rowBox), 'reopened: the same eight bends ' + await bad());
  await tick();
  ok(!(await last()).bump && !(await bad()) && JSON.stringify(await box()) === JSON.stringify(plainBox), 'off again: the plain bend as before');
  got = await layFlat();
  ok(got.list.length === 1 && got.list[0].includes('90°'), 'one bend in the flat: ' + got.list.join());
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (e) { fail++; say('  FAIL ' + (e.stack || e.message)); }
await browser.close();
say(`429 lines set aside: ${limited}`);
say(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail || !pass ? 1 : 0;
