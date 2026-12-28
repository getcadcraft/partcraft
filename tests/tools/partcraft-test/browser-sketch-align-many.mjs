#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-sketch-align-many.mjs — MW.1554 in https://getcadcraft.com/lab/partcraft, headless Chromium, by real clicks and
 * keys: Horizontal and Vertical on three or more points (a box or Shift+click) and on several lines, one Undo for all of
 * them, the refusal in words, points already level, and the mix that is not offered.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export async function run(h) {
  const { page, ok, pc, built, tool, shot } = h;
  h.problems.length = 0; await h.open();
  const sk2page = (p) => pc((q) => { const e = window.partcraft.editor; const r = e.canvas.getBoundingClientRect(); const [x, y] = e.toScreen(q); return [r.left + x, r.top + y]; }, p);
  const clickSk = async (p, shift = false) => { const [x, y] = await sk2page(p); await page.mouse.move(x - 1, y - 1); await page.mouse.move(x, y); if (shift) await page.keyboard.down('Shift'); await page.mouse.click(x, y); if (shift) await page.keyboard.up('Shift'); await page.waitForTimeout(80); };
  const boxSk = async (a, b) => { const [x0, y0] = await sk2page(a), [x1, y1] = await sk2page(b); await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await page.mouse.move(x1, y1, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(120); };
  const sk = () => pc(() => { const w = window.partcraft; return JSON.parse(JSON.stringify(w.part.features.find((x) => x.id === w.editing).sketch)); });
  const pts = async (ids) => { const s = await sk(); return ids.map((id) => { const e = s.entities.find((q) => q.id === id); return [e.x, e.y]; }); };
  const count = async (type) => (await sk()).constraints.filter((c) => c.type === type).length;
  const solve = () => pc(() => { const i = window.partcraft.editor.host.info(); return { dof: i.dof, bad: (i.conflicts || []).length + (i.redundant || []).length }; });
  const sel = () => pc(() => [...window.partcraft.editor.sel]);
  const buttons = () => page.$$eval('.pc-actions button', (n) => n.map((b) => b.textContent.trim()).filter((x) => /Horizontal$|Vertical$/.test(x)));
  const press = async (word) => { await page.click(`.pc-actions button:has-text("${word}"):not(:has-text("distance"))`); await page.waitForTimeout(200); await built(); };
  const undo = async () => { await page.keyboard.press('Control+z'); await page.waitForTimeout(200); await built(); };
  const status = async () => (await page.textContent('[data-status]')).trim();
  const fresh = async (make) => {
    if (await pc(() => window.partcraft.mode === 'sketch')) { await tool('exit-sketch'); await built(); }
    await page.click('[data-cmd="new"]');
    if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
    await page.waitForFunction(() => window.partcraft.part.features.length === 0);
    await page.click('[data-plane="top"]');
    await tool('sketch');
    await page.waitForFunction(() => window.partcraft.mode === 'sketch');
    await pc(() => { window.partcraft.editor.setTool('select'); window.partcraft.editor.setView({ cx: 30, cy: 10, s: 7 }); });
    // the geometry is laid down directly (no automatic relations), then everything after is by mouse and keys
    const ids = await pc((src) => window.partcraft.editor.host.commit('Set up', (s) => { window.__ids = new Function('S', 's', src)(window.partcraft.S, s); }) || window.__ids, make);
    await page.waitForTimeout(150); await built();
    return ids;
  };
  const same = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
  const FIVE = [[3, 7], [14, 1], [26, 18], [38, -4], [50, 11]];
  const five = `return ${JSON.stringify(FIVE)}.map((p) => S.addPoint(s, p[0], p[1]));`;

  for (const [word, type, k] of [['Horizontal', 'horizontal', 1], ['Vertical', 'vertical', 0]]) {
    console.log(`\n== five points, ${word}`);
    const ids = await fresh(five);
    const dof0 = (await solve()).dof, at0 = await pts(ids);
    // the third point is picked first: it is the one that stays
    const order = [2, 0, 4, 1, 3];
    for (const [i, n] of order.entries()) await clickSk(FIVE[n], i > 0);
    ok((await sel()).join() === order.map((n) => ids[n]).join(), 'Shift+click keeps the order of picking');
    ok((await buttons()).length === 2, 'Horizontal and Vertical are offered for five points: ' + (await buttons()).join(' | '));
    await press(word);
    const at = await pts(ids);
    ok(at.every((p) => same(p[k], at0[2][k])) && same(at[2][1 - k], at0[2][1 - k]), `all five at the first pick's ${k ? 'height' : 'x'} within 1e-9 (${at.map((p) => p[k]).join(' ')})`);
    ok(await count(type) === 4, 'four relations');
    const s1 = await solve();
    ok(dof0 - s1.dof === 4 && !s1.bad, `the freedoms fall by 4 (${dof0} → ${s1.dof}), nothing over defined`);
    ok((await pc(() => window.partcraft.editor.glyphBoxes.length)) >= 4, 'their marks are drawn');
    await shot('mw1554-five-' + type);
    await undo();
    const back = await pts(ids);
    ok(await count(type) === 0 && back.every((p, i) => same(p[0], at0[i][0]) && same(p[1], at0[i][1])), 'one Undo removes all four and the points return');
    if (type === 'horizontal') {
      await boxSk([-4, 24], [58, -9]);
      ok((await sel()).length === 5 && (await buttons()).length === 2, 'a box around the five points offers both as well');
      await press(word);
      const bx = await pts(ids);
      ok(await count(type) === 4 && bx.every((p) => same(p[1], FIVE[0][1])), 'after a box the lowest id is the first: all at its height');
      await press(word);
      ok(await count(type) === 4 && /already/.test(await status()), 'pressed again: nothing added, the status says so: ' + await status());
    }
  }

  console.log('\n== three lines at angles');
  const L = [[[2, 2], [18, 8]], [[24, 14], [36, 6]], [[42, 0], [56, 9]]];
  const lines = await fresh(`return ${JSON.stringify(L)}.map(([a, b]) => S.addLine(s, a, b).id);`);
  for (const [i, [a, b]] of L.entries()) await clickSk([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], i > 0);
  ok((await sel()).join() === lines.join() && (await buttons()).length === 2, 'three lines picked: both offered');
  const level = async () => { const s = await sk(); return lines.map((id) => { const l = s.entities.find((q) => q.id === id), y = (p) => s.entities.find((q) => q.id === p).y; return Math.abs(y(l.p1) - y(l.p2)); }); };
  await press('Horizontal');
  ok((await level()).every((d) => d <= 1e-9) && await count('horizontal') === 3, 'all three horizontal, three relations');
  await shot('mw1554-lines');
  await undo();
  ok(await count('horizontal') === 0 && (await level()).every((d) => d > 5), 'one Undo takes the three back');

  console.log('\n== two points held apart by a dimension');
  const held = await fresh(`const ids = ${JSON.stringify([[3, 2], [20, 12], [40, 6]])}.map((p) => S.addPoint(s, p[0], p[1])); S.addConstraint(s, 'vdistance', [ids[1], ids[2]], 10); return ids;`);
  const before = JSON.stringify(await sk()), now = await pts(held);
  for (const [i, p] of now.entries()) await clickSk(p, i > 0);
  ok((await buttons()).length === 2, 'offered for three points');
  await press('Horizontal');
  const said = await status();
  ok(/Horizontal cannot be met/.test(said) && /Vertical distance 10/.test(said) && /Nothing was added/.test(said), 'refused, the words name it: ' + said);
  ok(JSON.stringify(await sk()) === before, 'the sketch is unchanged');
  await shot('mw1554-refused');

  console.log('\n== two already level');
  const part = await fresh(`const ids = ${five.slice(7, -1)}; S.addConstraint(s, 'horizontal', [ids[3], ids[1]]); return ids;`);
  const p0 = await pts(part), d0 = (await solve()).dof;
  for (const [i, p] of p0.entries()) await clickSk(p, i > 0);
  await press('Horizontal');
  const p1 = await pts(part), s2 = await solve();
  ok(await count('horizontal') === 4 && p1.every((p) => same(p[1], p0[0][1])) && !s2.bad && d0 - s2.dof === 3, `only the three missing ones are added, not over defined (${d0} → ${s2.dof})`);

  console.log('\n== two points and a line');
  const mix = await fresh(`const a = S.addPoint(s, 3, 3), b = S.addPoint(s, 20, 12), l = S.addLine(s, [30, 0], [50, 8]); return [a, b, l.id];`);
  await clickSk([3, 3]); await clickSk([20, 12], true); await clickSk([40, 4], true);
  ok((await sel()).join() === mix.join() && (await buttons()).length === 0, 'a mix of points and a line: neither is offered');

  const left = h.problems.filter((m) => !/status of 429/.test(m));
  ok(left.length === 0, 'no console errors' + (left.length ? ': ' + left.join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const a = cliArgs();
  if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1554/shots');
  const h = await startHarness({ ...a, exact: false });
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
