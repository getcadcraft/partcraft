#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-bend-test.mjs — MW.1636 at /lab/partcraft: My materials, a copy of PLA saved as "Strip PLA", Find the stiffness from a bend
 * test; 20 × 3 strip 30 mm free is too short (with the reason); 120 mm and 50 g pass every check and show the expected bend; a measured
 * bend gives the stiffness; Save puts it on the material and it is there after a reload. Limits (caret on the right, reset), a bad value
 * refused, a heavy load that fails; then the command search with BENDTEST: a built-in material cannot be saved, an own one can; a part in
 * inches; no console errors.
 *   node tools/partcraft-test/browser-bend-test.mjs [--out dir]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export async function run(h) {
  const { page, ok, pc, shot } = h;
  console.log('\n== bend test');
  await pc(() => { localStorage.removeItem('partcraft.materials'); localStorage.removeItem('partcraft.bendtest.limits'); });
  const cards = () => pc(() => JSON.parse(localStorage.getItem('partcraft.materials') || '[]'));
  const openMine = async () => { await page.click('[data-part-my-materials]'); await page.waitForSelector('[data-my-materials][open]'); };
  const state = (id) => page.getAttribute(`[data-bend-check="${id}"]`, 'data-bend-state');
  const set = (k, v) => page.fill(`[data-bend="${k}"]`, v);
  const text = (sel) => page.textContent(sel);

  // the assistant tool, as a connected assistant calls it, and the help topic
  const reply = await pc(async () => {
    const C = window.partcraft.control;
    C.configure({ enabled: true, groups: ['read'] });
    const r = await C.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'bend_test_check', arguments: { width: 20, thickness: 3, free: 30, clamped: 30, load: { mass: 50, unit: 'g' }, material: 'pla' } } }, 'bend', { name: 'Helper', version: '1' });
    C.configure({ enabled: false });
    return r.result?.structuredContent || r;
  });
  ok(reply.checks?.find((c) => c.id === 'length')?.ok === false, 'bend_test_check answers like the window: ' + JSON.stringify(reply).slice(0, 120));
  const topic = await pc(async () => (await (await fetch('/assets/apps/partcraft/dev/help/help.en.search.js')).text()).includes('bend-test'));
  ok(topic, 'the help has the Bend test topic');
  if (process.argv.includes('--tool-only')) return;
  if (!process.argv.includes('--inches-only')) {
  await openMine();
  await page.selectOption('[data-mym-copy]', 'pla');
  await page.click('[data-mym-copy-btn]');
  await page.fill('[data-mym="name"]', 'Strip PLA');
  await page.click('[data-mym-bend-test]');
  ok(/Save the card first/.test(await text('[data-mym-msg]')) && (await page.$('[data-bend-test]')) === null, 'an unsaved card: asked to save it first');
  await page.click('[data-mym-save]');
  await page.click('[data-mym-bend-test]');
  await page.waitForSelector('[data-bend-test][open]');
  ok((await page.isDisabled('[data-bend="material"]')) && /Strip PLA/.test(await text('[data-bend="material"] option:checked')), 'opened from the material: it is the one picked');

  await set('width', '20'); await set('thickness', '3'); await set('free', '30');
  ok((await state('length')) === 'fail', '30 mm free: the length check is not passed');
  ok(/too short/.test(await text('[data-bend-why="length"]')), 'with the reason: ' + (await text('[data-bend-why="length"]')));
  await shot('bend-too-short');
  await set('free', '120');
  const states = await page.$$eval('[data-bend-check]', (l) => l.map((n) => n.dataset.bendCheck + ':' + n.dataset.bendState));
  ok(states.length === 7 && states.every((s) => s.endsWith(':pass')), '120 mm and 50 g: every check passes: ' + states.join(' '));
  ok(/Expected bend: 1\.743 mm/.test(await text('[data-bend-expected]')), 'the expected bend: ' + (await text('[data-bend-expected]')));
  ok(/120 mm/.test(await text('[data-bend-draw]')) && /load 50 g/.test(await text('[data-bend-draw]')), 'the drawing carries the sizes and the load');
  ok(await page.isDisabled('[data-bend-save]'), 'no measured bend: nothing to save');

  await set('measured', '-1');
  ok(/measured bend must be/.test(await text('[data-bend-msg]')) && (await page.isDisabled('[data-bend-save]')), 'a bad measured bend is refused with the reason');
  await set('measured', '2');
  const E = Number(await page.getAttribute('[data-bend-e]', 'data-bend-e'));
  const want = 0.05 * 9.80665 * 120 ** 3 / (3 * 2 * 45);
  ok(Math.abs(E - want) < 1e-6 * want, `stiffness from 2 mm: ${E.toFixed(2)} MPa (by hand ${want.toFixed(2)})`);
  ok(/3600 MPa; your figure is 12\.8 % lower/.test(await text('[data-bend-listed]')), 'how far from the listed value: ' + (await text('[data-bend-listed]')));
  await shot('bend-measured');

  // limits: caret on the right, a changed limit is used and kept, reset
  const caretRight = await pc(() => { const b = document.querySelector('[data-bend-limits]'), i = b.querySelector('i').getBoundingClientRect(), s = b.querySelector('span').getBoundingClientRect(); return i.left > s.right; });
  ok(caretRight, 'Limits: the caret is on the right');
  await page.click('[data-bend-limits]');
  await page.fill('[data-bend-limit="minLengthRatio"]', '50'); await page.press('[data-bend-limit="minLengthRatio"]', 'Tab');
  ok((await state('length')) === 'fail' && /not a standard/.test(await text('[data-bend-limit-box]')), 'a changed limit is used; the window says the limits are not a standard');
  await page.click('[data-bend-reset]');
  ok((await state('length')) === 'pass' && (await page.inputValue('[data-bend-limit="minLengthRatio"]')) === '15', 'reset brings the limits back');

  await page.click('[data-bend-save]');
  await page.waitForFunction(() => /Saved: Strip PLA/.test(document.querySelector('[data-bend-msg]').textContent));
  let c = (await cards()).find((x) => x.name === 'Strip PLA');
  ok(c && Math.abs(c.E - want) < 0.1 && /Bend test .*free 120 mm.*bend 2 mm/.test(c.src?.E || ''), 'saved on the material with the test noted: ' + c?.E + ' / ' + c?.src?.E);
  await page.click('[data-bend-close]');
  ok(Math.abs(Number(await page.inputValue('[data-mym="E"]')) - want) < 0.1, 'the card form shows the new stiffness');
  await page.click('[data-mym-close]');

  await h.open();
  await openMine();
  await page.click('[data-mym-card="Strip PLA"]');
  ok(Math.abs(Number(await page.inputValue('[data-mym="E"]')) - want) < 0.1 && /Bend test/.test(await page.inputValue('[data-mym="src_E"]')), 'after a reload the stiffness is still on the material');
  await page.click('[data-mym-close]');

  // the command search, typed BENDTEST
  await page.keyboard.press('Control+k'); await page.waitForTimeout(300);
  await page.keyboard.type('BENDTEST'); await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForSelector('[data-bend-test][open]');
  ok(true, 'the typed command BENDTEST opens the window');
  await page.selectOption('[data-bend="material"]', 'b:al6061');
  await set('width', '20'); await set('thickness', '3'); await set('free', '120');
  ok((await state('readable')) === 'fail' && /too small/.test(await text('[data-bend-why="readable"]')), 'aluminium with 50 g: the bend is too small to read, with the reason');
  await set('load', '2000'); await set('measured', '3');
  ok(/built-in material cannot be changed/i.test(await text('[data-bend-save-note]')) && (await page.isDisabled('[data-bend-save]')), 'a built-in material is not written');
  await page.selectOption('[data-bend="material"]', '');
  ok((await state('stress')) === 'skip' && /no elastic limit/.test(await text('[data-bend-why="stress"]')) && (await page.$('[data-bend-e]')) !== null, 'no material: stress is "not checked" with the reason, the stiffness is still worked out');
  await page.selectOption('[data-bend="material"]', 'c0');
  await set('load', '60'); await set('measured', '2,5');
  await page.click('[data-bend-save]');
  await page.waitForFunction(() => /Saved: Strip PLA/.test(document.querySelector('[data-bend-msg]').textContent));
  c = (await cards()).find((x) => x.name === 'Strip PLA');
  const want2 = 0.06 * 9.80665 * 120 ** 3 / (3 * 2.5 * 45);
  ok((await cards()).length === 1 && Math.abs(c.E - want2) < 0.1, 'from the command the own card is written too (decimal comma read): ' + c.E);
  await page.click('[data-bend-close]');

  }
  // a part in inches
  await page.selectOption('[data-part-units]', 'in');
  if (await page.$('[data-part-units]') && (await page.inputValue('[data-part-units]')) === 'in') {
    await page.keyboard.press('Control+k'); await page.waitForTimeout(300);
    await page.keyboard.type('BENDTEST'); await page.waitForTimeout(300);
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-bend-test][open]');
    await page.selectOption('[data-bend="material"]', 'b:pla');
    await set('width', '0.8'); await set('thickness', '1/8'); await set('free', '5');
    ok(/\(in\)/.test(await text('[data-bend-test] .pc-props')) && /Expected bend: [\d.]+ in/.test(await text('[data-bend-expected]')), 'a part in inches: sizes and bend in inches: ' + (await text('[data-bend-expected]')));
    await shot('bend-inches');
    await page.click('[data-bend-close]');
    await page.selectOption('[data-part-units]', 'mm');
  } else ok(false, 'the part units box was not found');
  await pc(() => { localStorage.removeItem('partcraft.materials'); localStorage.removeItem('partcraft.lastUnits'); });
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const args = cliArgs();
  if (!process.argv.includes('--out')) args.out = path.join(HERE, '../../tmp/shots/partcraft-bend-test');
  const h = await startHarness(args);
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
