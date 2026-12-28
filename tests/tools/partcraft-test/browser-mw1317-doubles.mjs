#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-mw1317-doubles.mjs — 0.16 MW.1317 in the lab, by real clicks and keys: Sketch > Remove doubles and Close with a line.
 *   tools/gpu-remote/run.sh --session mw1317 --lab --timeout 600 -- tools/partcraft-test/browser-mw1317-doubles.mjs --remote
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export async function run(h) {
  const { page, ok, pc, built, shot, nearRel } = h;
  const tool = (cmd) => page.click(`[data-cmd="${cmd}"]:visible`);
  const status = async () => (await page.textContent('[data-status]')).trim();
  const wait = (ms = 80) => page.waitForTimeout(ms);
  h.problems.length = 0; await h.open();
  const sk2page = (p) => pc((q) => { const e = window.partcraft.editor; const r = e.canvas.getBoundingClientRect(); const [x, y] = e.toScreen(q); return [r.left + x, r.top + y]; }, p);
  const clickSk = async (p, shift = false) => { const [x, y] = await sk2page(p); await page.mouse.move(x - 1, y - 1); await page.mouse.move(x, y); if (shift) await page.keyboard.down('Shift'); await page.mouse.click(x, y); if (shift) await page.keyboard.up('Shift'); await wait(); };
  const sk = () => pc(() => { const w = window.partcraft; return JSON.parse(JSON.stringify(w.part.features.find((x) => x.id === w.editing).sketch)); });
  const curves = async () => (await sk()).entities.filter((e) => e.type !== 'point');
  const menu = async (cmd) => { await page.click('[data-sketch-menu] > summary'); await page.click(`[data-sketch-menu] [data-cmd="${cmd}"]`); await wait(150); };
  const esc = async () => { await page.keyboard.press('Escape'); await wait(); };
  // Line, Rectangle and Circle by their keys; the arc from the Sketch menu
  const pick = async (cmd) => { if (cmd === 'tool-arc-sce') await menu(cmd); else await page.keyboard.press({ 'tool-line': 'l', 'tool-rect': 'r', 'tool-circle': 'c' }[cmd]); };
  const draw = async (cmd, ...pts) => { await pick(cmd); for (const p of pts) await clickSk(p); for (let i = 0; i < 3 && await pc(() => window.partcraft.editor.tool !== 'select' || !!window.partcraft.editor.step); i++) await esc(); };
  const select = async (...pts) => { await pc(() => { window.partcraft.editor.setTool('select'); window.partcraft.editor.sel.clear(); }); for (let i = 0; i < pts.length; i++) await clickSk(pts[i], i > 0); };
  const card = () => page.$('[data-doubles-card]');
  const said = async () => (await page.textContent('[data-doubles-said]')).trim();

  await page.click('[data-cmd="new"]');
  if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  await page.click('[data-plane="top"]');
  await tool('sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await pc(() => window.partcraft.editor.setView({ cx: 34, cy: 10, s: 10 }));

  console.log('\n== the menu');
  await page.click('[data-sketch-menu] > summary');
  const items = await page.$$eval('[data-sketch-menu] [data-cmd]', (n) => n.map((b) => [b.dataset.cmd, b.textContent.trim()]));
  const at = items.findIndex((i) => i[0] === 'sk-tie-ends');
  ok(items[at + 1]?.[0] === 'sk-remove-doubles' && items[at + 1][1] === 'Remove doubles' && items[at + 2]?.[1] === 'Close with a line', 'after Tie ends: ' + items.slice(at, at + 3).map((i) => i[1]).join(' | '));
  await pc(() => { document.querySelector('[data-sketch-menu]').open = false; });   // MW.1497: the longer menu covers its button

  console.log('\n== Remove doubles');
  await draw('tool-rect', [0, 0], [40, 20]);
  await draw('tool-line', [0, 0], [40, 0]);
  await draw('tool-line', [15, 20], [25, 20]);
  await draw('tool-circle', [10, 10], [13, 10]);
  await draw('tool-circle', [10, 10], [13, 10]);
  await draw('tool-arc-sce', [33, 10], [30, 10], [30, 13]);
  await draw('tool-arc-sce', [33, 10], [30, 10], [30, 13]);
  let c = await curves();
  const before = await sk();
  ok(c.length === 10, `drawn: ${c.length} curves (${c.map((e) => e.type[0]).join('')}), ${before.constraints.length} relations`);
  await menu('sk-remove-doubles');
  ok(await card() !== null, 'a card asks for the distance: ' + await page.inputValue('[data-doubles-tol]'));
  let msg = await said();
  const sel = await pc(() => window.partcraft.editor.sel.size);
  ok(msg.startsWith('4 curves lie on another curve.') && sel === 4, `"${msg}", ${sel} curves selected`);
  await shot('mw1317-doubles-card');
  await page.click('[data-doubles-ok]'); await wait(300);
  c = await curves();
  ok(c.length === 6 && await card() === null, `Remove: ${c.length} curves left; status: ${await status()}`);
  const check = await pc(() => { const w = window.partcraft; const i = w.editor.host.info(); return { conflicts: (i.conflicts || []).length, red: (i.redundant || []).length }; });
  ok(!check.conflicts, 'no conflict after (redundant ' + check.red + ')');
  await menu('sk-check-profile');
  ok(/2 open ends and 0 branches/.test(await status()), 'only the lone arc is open, the rectangle still closes: ' + await status());
  await tool('undo'); await wait(300);
  ok((await curves()).length === 10, 'one undo brings all 4 back');
  await tool('redo'); await wait(300);
  ok((await curves()).length === 6, 'redo');
  await menu('sk-remove-doubles');
  msg = await said();
  ok(msg === 'No doubles.' && await page.isDisabled('[data-doubles-ok]'), 'run again: ' + msg);
  await page.click('[data-doubles-cancel]');

  console.log('\n== an overlap is shortened, construction is left');
  await draw('tool-line', [35, 20], [46, 20]);
  await pc(() => { const w = window.partcraft, S = w.S; w.editor.host.commit('fixture', (s) => { S.addLine(s, [0, 0], [40, 0], { construction: true }); }); });
  await menu('sk-remove-doubles');
  msg = await said();
  ok(/Overlapping lines and arcs shortened: 1\./.test(msg) && /Construction curves on solid ones, left as they are: 1\./.test(msg), msg);
  await page.press('[data-doubles-tol]', 'Escape');
  ok(await card() === null, 'Esc closes the card');
  await tool('undo'); await tool('undo'); await wait(300);

  console.log('\n== Close with a line');
  await select([30 + 3 * Math.SQRT1_2, 10 + 3 * Math.SQRT1_2]);
  await page.keyboard.press('Delete'); await wait(200);
  await select([40, 10]);
  await page.keyboard.press('Delete'); await wait(200);
  await menu('sk-check-profile');
  ok(/2 open ends and 0 branches/.test(await status()), 'one side deleted: ' + await status());
  let n = (await curves()).length;
  await select([40, 0], [40, 20]);
  await menu('sk-close-line');
  ok((await curves()).length === n + 1, `picked ends: a line drawn (${await status()})`);
  await menu('sk-check-profile');
  ok(/closed|0 open ends|no open/i.test(await status()), 'Check open ends: ' + await status());
  const s = await sk();
  const made = s.entities.filter((e) => e.type === 'line').at(-1);
  ok(s.constraints.filter((k) => k.type === 'coincident' && (k.refs.includes(made.p1) || k.refs.includes(made.p2))).length === 2, 'Coincident at both ends');
  await tool('undo'); await wait(300);
  ok((await curves()).length === n, 'one undo step');
  await pc(() => { window.partcraft.editor.sel.clear(); });
  await menu('sk-close-line');
  await page.waitForSelector('[data-dim-input]:not([hidden])');
  await page.fill('[data-dim-input]', '25'); await page.press('[data-dim-input]', 'Enter'); await wait(300);
  ok((await curves()).length === n + 1 && /Lines drawn: 1\./.test(await status()), 'nothing picked, gap 25: ' + await status());
  await shot('mw1317-closed');

  console.log('\n== Extrude');
  await tool('exit-sketch'); await built();
  await tool('extrude'); await built();
  const st = await pc(() => ({ v: window.partcraft.regen.stats?.volume, d: window.partcraft.part.features.at(-1).depth }));
  ok(st.v && nearRel(st.v, (800 - Math.PI * 9) * st.d, 2e-2), `extruded: ${st.v?.toFixed(1)} mm³ at depth ${st.d} (40 × 20 less the circle: ${((800 - Math.PI * 9) * st.d).toFixed(1)})`);

  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const a = cliArgs();
  if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1317/shots');
  const h = await startHarness({ ...a, exact: false });
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
