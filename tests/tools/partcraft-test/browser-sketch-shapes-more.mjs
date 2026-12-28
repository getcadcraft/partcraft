#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-sketch-shapes-more.mjs — MW.1251 on /lab/partcraft, a sketch on the Top plane, by real clicks and keys: an ellipse from two
 * corners of its box (also typed coordinates, a flat box refused), a rectangle that is free to turn (option, right click both ways,
 * one undo step, a corner drag turns it), and Show sizes always off (pick, hover, box select, panel list; kept after a reload).
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1251 --lab --timeout 600 -- tools/partcraft-test/browser-sketch-shapes-more.mjs
 */
import { startHarness, cliArgs } from './browser-harness.mjs';
const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, shot } = h;
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const sk2page = (p) => pc((p) => { const e = window.partcraft.editor; const r = e.canvas.getBoundingClientRect(); const [x, y] = e.toScreen(p); return [r.left + x, r.top + y]; }, p);
const wait = () => page.waitForTimeout(120);
const move = async (p) => { await page.mouse.move(...await sk2page(p), { steps: 3 }); await wait(); };
const click = async (p, o) => { await move(p); await page.mouse.click(...await sk2page(p), o); await wait(); };
const press = async (k) => { await page.keyboard.press(k); await wait(); };
const status = () => page.textContent('[data-status]');
const pick = async (cmd, tool) => { if ((await pc(() => window.partcraft.editor.tool)) !== tool) await menu(cmd); };   // the button of the tool in use would put it away
const section = async (name, fn) => { console.log('\n== ' + name); try { await fn(); } catch (err) { ok(false, name + ': ' + err.message.split('\n').slice(0, 3).join(' ')); await shot('mw1251-fail-' + name.slice(0, 6).replace(/\W/g, '')); } };
const menu = async (cmd) => { await page.click('[data-sketch-menu] > summary'); await page.click(`[data-sketch-menu] [data-cmd="${cmd}"]`); await wait(); };
const drag = async (a, b) => { await move(a); await page.mouse.down(); const q = await sk2page(b); await page.mouse.move(q[0], q[1], { steps: 12 }); await page.mouse.up(); await wait(); };
// the sketch as plain data: entities with their points resolved
const sketch = () => pc(() => { const sk = window.partcraft.editor.sk; const P = (id) => { if (id === 'O') return [0, 0]; const q = sk.entities.find((x) => x.id === id); return [q.x, q.y]; };
  return { lines: sk.entities.filter((e) => e.type === 'line').map((l) => ({ id: l.id, a: P(l.p1), b: P(l.p2) })), ellipses: sk.entities.filter((e) => e.type === 'ellipse').map((e) => ({ id: e.id, c: P(e.c), m: P(e.m), r: e.r })), rel: sk.constraints.map((c) => ({ id: c.id, type: c.type, refs: c.refs, value: c.value })) }; });
const count = (s, type) => s.rel.filter((c) => c.type === type).length;
const shownSizes = () => pc(() => window.partcraft.editor.dimBoxes.map((b) => b.id));
const squareCorners = (ls) => ls.every((l, i) => { const n = ls[(i + 1) % 4], u = [l.b[0] - l.a[0], l.b[1] - l.a[1]], v = [n.b[0] - n.a[0], n.b[1] - n.a[1]]; return Math.abs(u[0] * v[0] + u[1] * v[1]) < 1e-5 * Math.hypot(...u) * Math.hypot(...v); });
const openSketch = async () => {
  if ((await pc(() => window.partcraft.mode)) === 'sketch') await h.tool('exit-sketch');
  await page.click('[data-cmd="new"]');
  if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  await page.click('[data-plane="top"]');
  await h.tool('sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await pc(() => window.partcraft.editor.setView({ cx: 50, cy: 0, s: 4 }));
};
let s, e;
try {
  await h.open();
  await openSketch();

  await section('an ellipse from two corners of its box', async () => {
  await menu('tool-ellipse-box');
  ok((await pc(() => window.partcraft.editor.tool)) === 'ellipse2' && /Ellipse by two corners/.test(await status()), 'More › Ellipse by two corners picks the tool: ' + await status());
  await click([0, 0]); await move([60, 30]); await shot('mw1251-ellipse-preview'); await click([60, 30]);
  s = await sketch(); e = s.ellipses[0];
  ok(s.ellipses.length === 1 && near(e.c[0], 30) && near(e.c[1], 15) && near(e.m[0], 60) && near(e.m[1], 15) && near(e.r, 15), 'clicks at (0, 0) and (60, 30): center (30, 15), 60 wide, 30 high ' + JSON.stringify(e));
  await pick('tool-ellipse-box', 'ellipse2');
  await click([-30, 0]); await click([-30, 30]);
  ok((await sketch()).ellipses.length === 1 && /width and a height/.test(await status()), 'a box with no width is refused in words: ' + await status());
  await press('Escape');
  await pick('tool-ellipse-box', 'ellipse2');
  for (const txt of ['80,0', '@20,40']) { await page.keyboard.press(txt[0]); await wait(); await page.fill('[data-dim-input]', txt); await page.press('[data-dim-input]', 'Enter'); await wait(); }
  s = await sketch(); e = s.ellipses[1];
  ok(e && near(e.c[0], 90) && near(e.c[1], 20) && near(e.m[1], 40) && near(e.r, 10), 'typed corners 80,0 and @20,40: an upright ellipse 20 × 40 ' + JSON.stringify(e));
  // sized and dragged like the other one
  await press('s');
  await click([30, 30]);
  await page.click('.pc-actions button:has-text("Major")'); await wait();
  if (await page.isVisible('[data-dim-input]')) { await page.fill('[data-dim-input]', '35'); await page.press('[data-dim-input]', 'Enter'); await wait(); }
  s = await sketch();
  ok(count(s, 'major') === 1, 'the ellipse takes a Major radius size like the three-click one');
  });

  await section('a rectangle that is free to turn', async () => {
  await openSketch();
  await press('r');
  const box = page.locator('[data-rect-options] input[type=checkbox]');
  ok(await box.isVisible() && !(await box.isChecked()), 'the Rectangle tool shows Free to turn, off');
  await box.check(); await wait();
  await click([10, 10]); await click([50, 30]);
  s = await sketch();
  ok(s.lines.length === 4 && count(s, 'horizontal') + count(s, 'vertical') === 0 && count(s, 'perpendicular') === 1 && count(s, 'parallel') === 2, 'drawn free: one Perpendicular, two Parallels, no Horizontal or Vertical');
  await press('s');
  await drag([50, 30], [46, 48]);
  s = await sketch();
  const tilt = (l) => Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 180 / Math.PI;
  ok(squareCorners(s.lines) && Math.abs(tilt(s.lines[0])) > 3, `dragging a corner turned it by ${tilt(s.lines[0]).toFixed(1)}° and the corners stay square`);
  ok(s.lines.some((l) => near(l.a[0], 46, 0.6) && near(l.a[1], 48, 0.6)), 'the dragged corner went where the pointer let go');
  await shot('mw1251-rect-turned');

  await press('r'); await box.uncheck(); await wait();
  await click([83, -41]); await click([123, -19]);   // away from the first one's heights: a click level with a point is tied to it
  s = await sketch();
  ok(count(s, 'horizontal') === 2 && count(s, 'vertical') === 2 && count(s, 'perpendicular') === 1, 'option off: the next rectangle is level as before');
  await press('s');
  await click([103, -41], { button: 'right' });
  const item = page.locator('[data-rect-turn]');
  ok(await item.isVisible() && (await item.textContent()) === 'Free to turn', 'right click on the level rectangle: Free to turn');
  await shot('mw1251-rect-menu');
  await item.click(); await wait();
  s = await sketch();
  ok(count(s, 'horizontal') + count(s, 'vertical') === 0 && count(s, 'perpendicular') === 2 && count(s, 'parallel') === 4, 'swapped for perpendicular and parallel ones: ' + await status());
  await press('Control+z');
  s = await sketch();
  ok(count(s, 'horizontal') === 2 && count(s, 'vertical') === 2 && count(s, 'perpendicular') === 1, 'one Ctrl+Z brings the level relations back');
  await click([103, -41], { button: 'right' }); await item.click(); await wait();
  await drag([123, -19], [119, -13]);
  s = await sketch();
  const second = s.lines.slice(4);
  ok(squareCorners(second) && Math.abs(tilt(second[0])) > 1, `the freed rectangle turns when a corner is dragged (${tilt(second[0]).toFixed(1)}°)`);
  const side = [(second[0].a[0] + second[0].b[0]) / 2, (second[0].a[1] + second[0].b[1]) / 2];
  await press('Escape');
  await click(side, { button: 'right' });
  ok(await item.isVisible() && (await item.textContent()) === 'Make level', 'right click on the turned one: Make level');
  await item.click(); await wait();
  s = await sketch();
  ok(Math.abs(tilt(s.lines[4])) < 1e-4 && count(s, 'horizontal') === 2 && count(s, 'vertical') === 2, 'made level: ' + await status());
  });

  await section('sizes shown only when picked', async () => {
  await openSketch();
  await press('r'); await click([0, 0]); await click([60, 30]);
  await press('d');
  await click([30, 0]); await click([30, -10]); await press('Enter');
  await press('d');
  await click([60, 15]); await click([72, 15]); await press('Enter');
  await press('s');
  s = await sketch();
  const [w, hh] = s.rel.filter((c) => c.type === 'distance').map((c) => c.id);
  await click([100, 40]);
  ok((await shownSizes()).join() === [w, hh].join(), 'switch on (as it comes): both sizes drawn');
  await menu('sk-show-sizes'); await click([100, 40]);
  ok((await shownSizes()).length === 0, 'off: the sizes vanish');
  await shot('mw1251-sizes-off');
  await move([30, 0]);
  ok((await shownSizes()).join() === w, 'hovering the bottom side shows its size only');
  await click([60, 15]); await move([100, 40]);
  ok((await shownSizes()).join() === hh, 'picking the right side shows its size, also with the pointer away');
  await shot('mw1251-sizes-picked');
  await click([100, 40]);
  await drag([-20, -25], [85, 45]);
  ok((await shownSizes()).length === 2, 'box select shows the sizes of what it picked');
  await click([100, 40]);
  await page.locator('.pc-list li', { hasText: /60/ }).first().locator('button:has-text("Select")').click().catch(async () => { await page.locator('.pc-rel-group summary', { hasText: 'Distance' }).click(); await page.locator('.pc-rel-group[data-rel-group="distance"] li').first().locator('button:has-text("Select")').click(); });
  await wait();
  ok((await shownSizes()).length === 1, 'a size picked in the panel list shows');
  await click([100, 40]);
  await drag([60, 30], [70, 40]);
  s = await sketch();
  const len = (l) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
  ok(near(len(s.lines[0]), 60, 1e-6) && near(len(s.lines[1]), 30, 1e-6), 'a hidden size still holds while its corner is dragged');
  await page.reload();
  await page.waitForFunction(() => window.partcraft && window.partcraft.editor);
  ok((await pc(() => window.partcraft.editor.sizesAlways)) === false, 'the choice is kept after a reload');
  ok(!(await pc(() => JSON.stringify(window.partcraft.part).includes('sizesAlways'))), 'and is not in the part');
  await openSketch();
  await menu('sk-show-sizes');
  ok((await pc(() => window.partcraft.editor.sizesAlways)) === true && /All sizes are shown/.test(await status()), 'switched on again: ' + await status());
  });
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
