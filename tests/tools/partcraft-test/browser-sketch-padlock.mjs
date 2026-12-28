#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sketch-padlock.mjs — MW.1544 by real clicks and keys at /lab/partcraft: the light size of a picked line, circle, arc and
 * pair of lines; the open padlock (no value box), the drag that no longer changes the length, one Undo, the closed padlock, the
 * number that opens the value box, a rectangle side the sketch already fixes, a reference dimension made driving, and the question
 * before a toleranced dimension goes.
 *   node tools/partcraft-test/browser-sketch-padlock.mjs [--state …] [--out dir]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { page, ok, pc, tool, shot, near, built } = h;
  const sketch = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.editor.sk)));
  const status = () => page.textContent('[data-status]');
  const sk2page = (p) => pc((p) => { const e = window.partcraft.editor; const r = e.canvas.getBoundingClientRect(); const [x, y] = e.toScreen(p); return [r.left + x, r.top + y]; }, p);
  const clickSk = async (p, shift = false) => { const [x, y] = await sk2page(p); await page.mouse.move(x, y); if (shift) await page.keyboard.down('Shift'); await page.mouse.click(x, y); if (shift) await page.keyboard.up('Shift'); await page.waitForTimeout(120); };
  const pads = () => pc(() => window.partcraft.editor.padBoxes.map((b) => ({ kind: b.kind, closed: b.closed, driven: b.driven, id: b.id, text: b.text, type: b.size?.type, x: b.x, y: b.y, w: b.w, h: b.h })));
  const clickPad = async (kind) => {
    const b = (await pads()).find((q) => q.kind === kind);
    if (!b) throw new Error('no ' + kind + ' box: ' + JSON.stringify(await pads()));
    const r = await pc(() => { const q = window.partcraft.editor.canvas.getBoundingClientRect(); return [q.left, q.top]; });
    await page.mouse.move(r[0] + b.x + b.w / 2, r[1] + b.y + b.h / 2);
    await page.mouse.click(r[0] + b.x + b.w / 2, r[1] + b.y + b.h / 2);
    await page.waitForTimeout(250);
  };
  const boxOpen = () => pc(() => { const i = document.querySelector('[data-dim-input]'); return !!i && !i.hidden; });
  const inputFocused = () => pc(() => ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName));
  const length = (sk, id) => { const l = sk.entities.find((e) => e.id === id), P = (q) => sk.entities.find((e) => e.id === q); return Math.hypot(P(l.p2).x - P(l.p1).x, P(l.p2).y - P(l.p1).y); };
  const escape = async () => { await pc(() => { const e = window.partcraft.editor; e.sel.clear(); e.host.changed(); e.draw(); }); await page.waitForTimeout(80); };
  const fresh = async () => {
    if ((await pc(() => window.partcraft.mode)) === 'sketch') await tool('exit-sketch');
    await page.click('[data-cmd="new"]');
    if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
    await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  };
  const openSketch = async () => {
    await page.click('[data-plane="front"]');
    await tool('sketch');
    await page.waitForFunction(() => window.partcraft.mode === 'sketch');
    await pc(() => window.partcraft.editor.setView({ cx: 62, cy: 20, s: 6 }));
    await page.keyboard.press('Escape');
    await page.keyboard.press('s');   // a new sketch starts with the Line tool
    await page.waitForFunction(() => window.partcraft.editor.tool === 'select');
  };
  const make = (fnText) => pc(async (body) => {
    const S = await import('/assets/apps/partcraft/dev/sketch.js');
    let out = null;
    window.partcraft.editor.host.commit('setup', (sk) => { out = new Function('S', 'sk', body)(S, sk); });
    window.partcraft.editor.draw();
    return out;
  }, fnText);

  console.log('\n== MW.1544: a line: its length with an open padlock');
  await fresh();
  await openSketch();
  const ids = await make(`
    const line = S.addLine(sk, [0, 0], [30, 17]);
    const circle = S.addCircle(sk, [60, 30], 7.5);
    const a = S.addLine(sk, [5, 35], [35, 35]), b = S.addLine(sk, [5, 45], [35, 45]);
    const c = S.addLine(sk, [45, 0], [75, 15]);
    return { line: line.id, p2: line.p2, circle: circle.id, a: a.id, b: b.id, c: c.id };`);
  await clickSk([15, 8.5]);
  let list = await pads();
  const want = Math.hypot(30, 17);
  const label = list.find((b) => b.kind === 'size');
  ok(label && label.type === 'distance' && near(Number(label.text), want, 6e-4) && list.some((b) => b.kind === 'open' && !b.closed), `picked: light label "${label?.text}" (measured ${want.toFixed(4)}) with an open padlock`);
  await shot('padlock-open');
  await clickPad('open');
  let sk = await sketch();
  let dims = sk.constraints.filter((c) => c.type === 'distance');
  ok(dims.length === 1 && near(dims[0].value, want, 1e-9) && !dims[0].driven, `padlock: one driving length ${dims[0]?.value}`);
  ok(!(await boxOpen()) && !(await inputFocused()), 'no value box, no field has the focus');
  list = await pads();
  ok(list.length === 1 && list[0].kind === 'lock' && list[0].closed, 'its label now has a closed padlock: ' + JSON.stringify(list.map((b) => b.kind)));
  ok(/Size kept/.test(await status()), 'status: ' + (await status()));
  await shot('padlock-closed');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(250);
  ok((await sketch()).constraints.length === 0, 'one Undo: no dimension');
  await escape();
  await clickSk([15, 8.5]);
  await clickPad('open');
  // drag the free end: the length holds
  const [x0, y0] = await sk2page([30, 17]);
  await escape();
  await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x0 + 40, y0 + 90, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(250);
  sk = await sketch();
  const end = sk.entities.find((e) => e.id === ids.p2);
  ok(Math.hypot(end.x - 30, end.y - 17) > 3 && near(length(sk, ids.line), want, 1e-6), `end dragged to (${end.x.toFixed(2)}, ${end.y.toFixed(2)}): the length holds ${length(sk, ids.line).toFixed(6)}`);
  // the closed padlock frees it
  await escape();
  const mid = await pc((id) => { const sk = window.partcraft.editor.sk, l = sk.entities.find((e) => e.id === id), P = (q) => sk.entities.find((e) => e.id === q); return [(P(l.p1).x + P(l.p2).x) / 2, (P(l.p1).y + P(l.p2).y) / 2]; }, ids.line);
  await clickSk(mid);
  await clickPad('lock');
  sk = await sketch();
  list = await pads();
  ok(!sk.constraints.length && list.some((b) => b.kind === 'size') && list.some((b) => b.kind === 'open'), 'closed padlock: the dimension is gone, the light label is back on the picked line');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  ok((await sketch()).constraints.length === 1, 'and that too is one undo step');
  await page.keyboard.press('Control+Shift+z'); await page.waitForTimeout(200);
  if ((await sketch()).constraints.length) { await page.keyboard.press('Control+y'); await page.waitForTimeout(200); }
  ok((await sketch()).constraints.length === 0, 'redone: free again');

  console.log('\n== circle, two parallel lines, two crossing lines');
  await escape();
  await clickSk([60, 37.5]);
  list = await pads();
  ok(list.find((b) => b.kind === 'size')?.text === 'Ø15', 'circle: ' + list.find((b) => b.kind === 'size')?.text);
  await clickPad('open');
  ok((await sketch()).constraints.some((c) => c.type === 'diameter' && near(c.value, 15, 1e-9)), 'locked: diameter 15');
  await escape();
  await clickSk([20, 35]); await clickSk([20, 45], true);
  list = await pads();
  ok(list.find((b) => b.kind === 'size')?.type === 'distance' && list.find((b) => b.kind === 'size')?.text === '10', 'parallel lines: distance ' + list.find((b) => b.kind === 'size')?.text);
  await escape();
  await clickSk([20, 35]); await clickSk([60, 7.5], true);
  list = await pads();
  const ang = Math.atan2(15, 30) * 180 / Math.PI;
  ok(list.find((b) => b.kind === 'size')?.type === 'angle' && near(parseFloat(list.find((b) => b.kind === 'size').text), ang, 6e-4), `crossing lines: angle ${list.find((b) => b.kind === 'size')?.text} (${ang.toFixed(3)})`);
  await shot('padlock-angle');

  console.log('\n== the number opens the value box; a tolerance asks first');
  await escape();
  await clickSk([20, 45]);
  await clickPad('size');
  ok(await boxOpen(), 'a click on the number: the value box is open');
  await page.fill('[data-dim-input]', '32');
  await page.press('[data-dim-input]', 'Enter');
  await page.waitForTimeout(250);
  ok((await sketch()).constraints.some((c) => c.type === 'distance' && c.refs[0] === ids.b && c.value === 32), 'typed 32: the line is 32 long');
  await make(`const k = sk.constraints.find((q) => q.type === 'distance'); k.tol = { upper: 0.1, lower: -0.1 }; return 1;`);
  await escape();
  await clickSk([20, 45]);
  await clickPad('lock');
  await page.waitForSelector('dialog[open]');
  ok(/tolerance/.test(await page.textContent('dialog[open]')), 'asked: ' + (await page.textContent('dialog[open] .pc-dialog-text')));
  await page.click('dialog[open] button[data-key="cancel"]');
  await page.waitForTimeout(200);
  ok((await sketch()).constraints.some((c) => c.type === 'distance'), 'Cancel keeps it');
  await clickSk([20, 45]);
  await clickPad('lock');
  await page.click('dialog[open] button[data-key="remove"]');
  await page.waitForTimeout(250);
  ok(!(await sketch()).constraints.some((c) => c.type === 'distance'), 'Remove removes it');

  console.log('\n== a reference dimension: its open padlock makes it driving');
  await escape();
  await make(`S.addConstraint(sk, 'distance', ['${ids.a}'], undefined, { driven: true }); return 1;`);
  await clickSk([20, 35]);
  list = await pads();
  ok(list.length === 1 && list[0].kind === 'lock' && !list[0].closed && list[0].driven, 'reference: one open padlock, no second label: ' + JSON.stringify(list.map((b) => [b.kind, b.closed])));
  await clickPad('lock');
  ok((await sketch()).constraints.some((c) => c.type === 'distance' && !c.driven), 'now driving');
  list = await pads();
  ok(list.length === 1 && list[0].closed, 'closed padlock');

  console.log('\n== a rectangle after Fully define: a side already fixed is refused');
  await fresh();
  await openSketch();
  await page.keyboard.press('r');
  await clickSk([10, 5]); await clickSk([50, 30]);
  if (await boxOpen()) await page.keyboard.press('Escape');
  await escape();
  await page.click('[data-sketch-menu] > summary');
  await page.click('[data-sketch-menu] [data-cmd="sk-fully-define"]');
  await page.waitForSelector('.pc-define');
  await page.click('dialog[open] button[data-key="ok"]');
  await page.waitForTimeout(300);
  await escape();
  sk = await sketch();
  const had = sk.constraints.length;
  const P = (q) => sk.entities.find((e) => e.id === q);
  const free = sk.entities.filter((e) => e.type === 'line' && !sk.constraints.some((c) => c.type === 'distance' && c.refs.join() === e.id));
  ok(free.length >= 2, free.length + ' sides without a dimension of their own');
  await clickSk([(P(free[0].p1).x + P(free[0].p2).x) / 2, (P(free[0].p1).y + P(free[0].p2).y) / 2]);
  await clickPad('open');
  ok((await sketch()).constraints.length === had && /already fixed by the sketch/.test(await status()), 'refused: ' + (await status()));
  ok((await pads()).some((b) => b.kind === 'open'), 'still open');
  await shot('padlock-refused');
  await tool('exit-sketch');
  await built();
  ok((await pc(() => window.partcraft.editor.active)) === false, 'sketch closed');
  ok(h.problems.length === 0, 'padlock: no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness(cliArgs());
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
