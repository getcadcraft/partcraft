#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sketch-others.mjs — 0.16 MW.1235 on https://getcadcraft.com/lab/partcraft with the mouse and keyboard: the drawing tools
 * catch the end points, midpoints and centers of another sketch (same plane, a parallel one, one at right angles), say whose point
 * it is, tie nothing, and catch nothing of a hidden sketch, of a later one, or with Other sketches off.
 * MW.1384: their curves stay on screen faded whatever the tool (counted through editor.fadedDrawn and read off the canvas), are
 * not picked, and go with the same switch, with hiding, suppressing and history order; the switch survives a reload.
 *   node tools/partcraft-test/browser-sketch-others.mjs [--state <file>] [--out <dir>]
 */
// gpu-with: public_html/assets/apps/partcraft/dev
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/mw1235/shots'), exact: false });
const { page, ok, pc, built, tool, shot, problems } = h;
const wait = (ms) => page.waitForTimeout(ms);

const view = async () => { await pc(() => window.partcraft.editor.setView({ cx: 22, cy: 14, s: 10 })); await wait(150); };
const at = (u, v) => pc(([a, b]) => { const E = window.partcraft.editor, r = E.canvas.getBoundingClientRect(), p = E.toScreen([a, b]); return [r.left + p[0], r.top + p[1]]; }, [u, v]);
/** Move to a sketch position, `dx, dy` pixels off it. */
const move = async (u, v, dx = 4, dy = -3) => { const [x, y] = await at(u, v); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await wait(60); };
const click = async (u, v, dx, dy) => { await move(u, v, dx, dy); await page.mouse.down(); await page.mouse.up(); await wait(200); };
const key = async (k) => { await page.keyboard.press(k); await wait(100); };
const snap = () => pc(() => { const s = window.partcraft.editor.snapAt; return s ? { xy: s.xy, ref: s.ref || null, on: s.on || null, other: s.other || null } : null; });
const status = async () => (await page.textContent('[data-status]')).trim();
const open = () => pc(() => { const C = window.partcraft, f = C.part.features.find((x) => x.id === C.editing); return JSON.parse(JSON.stringify({ name: f.name, id: f.id, sketch: f.sketch })); });
const lineStart = async () => { const { sketch: s } = await open(); const l = s.entities.filter((e) => e.type === 'line').at(-1); const p = s.entities.find((e) => e.id === l.p1); return { l, xy: [p.x, p.y], tied: s.constraints.filter((c) => c.refs.includes(l.p1)).length }; };
const newSketch = async (plane) => {
  await page.click(`[data-plane="${plane}"]`);
  await tool('sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await wait(400);
  await view();
};
const exit = async () => { await tool('exit-sketch'); await page.waitForFunction(() => window.partcraft.mode === 'model'); await built(); await wait(300); };
/** A sketch on a plane given as numbers, opened (set-up only: the drawing in it is by the mouse). */
const sketchOn = async (plane) => {
  const id = await pc((p) => { const C = window.partcraft, part = C.part; const f = C.P.addFeature(part, 'sketch', { plane: p, sketch: C.S.newSketch() }); return f.id; }, plane);
  await pc(async () => { const C = window.partcraft; await C.openText(C.P.toJSON(C.part), 'T.partcraft.json'); });
  await built();
  await pc((i) => window.partcraft.editSketch(i), id);
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await wait(400);
  await view();
};
/** MW.1384: a redraw, then the number of faded curves painted. */
const faded = () => pc(() => { const E = window.partcraft.editor; E.draw(); return E.fadedDrawn; });
/** The canvas around a sketch position (7 × 7 px) after a redraw, with Other sketches as it stands or forced to `others`. */
const patch = (u, v, others = null) => pc(([a, b, o]) => {
  const E = window.partcraft.editor, was = E.others;
  if (o !== null) E.others = o;
  E.draw();
  const d = window.devicePixelRatio || 1, p = E.toScreen([a, b]);
  const data = [...E.ctx.getImageData(Math.round(p[0] * d) - 3, Math.round(p[1] * d) - 3, 7, 7).data];
  E.others = was; E.draw();
  return data;
}, [u, v, others]);
/** How much the faded curves change the picture at (u, v): the largest difference of one channel, with them and without. */
const paints = async (u, v) => { const a = await patch(u, v), b = await patch(u, v, false); return Math.max(...a.map((x, i) => Math.abs(x - b[i]))); };
const isOther = (s, kind, x, y) => !!s?.other && s.other.kind === kind && s.other.name === 'Sketch1' && !s.ref && !s.on && Math.hypot(s.xy[0] - x, s.xy[1] - y) < 1e-9;

await page.click('[data-cmd="new"]');
if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
await page.waitForFunction(() => window.partcraft.part.features.length === 0);
await pc(() => localStorage.removeItem('partcraft.sketchOthers'));

console.log('\n== sketch 1 on the top plane: a line and a circle');
await newSketch('top');
await key('l'); await click(0, 0, 0, 0); await click(40, 0, 0, 0); await key('Escape'); await key('Escape');
await key('c'); await click(20, 30, 0, 0); await click(26, 30, 0, 0); await key('Escape');
let s1 = await open();
ok(s1.name === 'Sketch1' && s1.sketch.entities.some((e) => e.type === 'line') && s1.sketch.entities.some((e) => e.type === 'circle'), 'Sketch1 drawn');
await exit();

console.log('\n== sketch 2 on the same plane');
await newSketch('top');
ok(await page.isVisible('[data-sketch-others]') && (await page.getAttribute('[data-sketch-others]', 'aria-pressed')) === 'true', 'Other sketches is on the sketch bar, on');
console.log('\n== MW.1384: the curves of Sketch 1, faded, under Select');
ok((await faded()) === 2, 'a new sketch starts on Line: the curves are there');
await key('Escape');
await page.mouse.move(5, 5);
ok((await pc(() => window.partcraft.editor.tool)) === 'select', 'Select is the tool');
ok((await faded()) === 2, 'the line and the circle of Sketch1 are painted (' + await faded() + ')');
ok((await paints(20, 36)) > 25 && (await paints(26, 30)) > 25, `the circle shows on the canvas (${await paints(20, 36)}, ${await paints(26, 30)})`);
ok((await paints(-20, 36)) === 0, 'and nothing where no curve is');
await shot('0-faded-select');
ok(/stay on screen, faded/.test(await page.getAttribute('[data-sketch-others]', 'title')), 'the tooltip says so');
await click(20, 36, 0, 0);
ok((await pc(() => window.partcraft.editor.sel.size)) === 0 && !(await pc(() => window.partcraft.editor.hover)), 'a click on the faded circle picks nothing');
{
  const [x0, y0] = await at(10, 42), [x1, y1] = await at(32, 20);
  await page.mouse.move(x1, y1); await page.mouse.down(); await page.mouse.move(x0, y0, { steps: 6 }); await page.mouse.up(); await wait(200);
  ok((await pc(() => window.partcraft.editor.sel.size)) === 0, 'a box around it picks nothing');
}
await key('l');
await move(40, 0);
ok(isOther(await snap(), 'end', 40, 0), 'near (40, 0): the end point of Sketch 1 is caught ' + JSON.stringify(await snap()));
await shot('1-end-mark');
await click(40, 0);
ok(/Placed on Sketch1.s end point\. It is not tied to that sketch\./.test(await status()), `the status says placed, not tied ("${await status()}")`);
await click(60, 17);
let got = await lineStart();
ok(got.xy[0] === 40 && got.xy[1] === 0 && got.tied === 0, `the new line starts at exactly (40, 0) with nothing tied (${got.xy}, ${got.tied})`);
ok((await faded()) === 2 && (await paints(20, 36)) > 25, 'still seen while drawing lines');
await key('Escape'); await key('Escape');
await key('l');
await move(40, 0);
ok((await snap())?.ref && !(await snap())?.other, 'the open sketch\'s own point wins at the same place');
await move(0, 0);
ok((await snap())?.ref && !(await snap())?.other, 'the origin wins over the end of Sketch 1 there');
await move(20, 0);
ok(isOther(await snap(), 'mid', 20, 0), 'near (20, 0): the midpoint');
await shot('2-mid-mark');
await move(20, 30);
ok(isOther(await snap(), 'center', 20, 30), 'near (20, 30): the center');
await click(20, 30);
ok(/Sketch1.s center/.test(await status()), 'status: placed on the center');
await click(-8, 22);
got = await lineStart();
ok(got.xy[0] === 20 && got.xy[1] === 30 && got.tied === 0, `starts at exactly (20, 30) (${got.xy})`);
await key('Escape'); await key('Escape');

console.log('\n== hide Sketch1; untick Other sketches');
const sid = s1.id, sid2 = (await open()).id;
const eyeAndBack = async () => {
  await exit();
  await page.click(`[data-sk-hide="${sid}"]`); await wait(300);
  await pc((i) => window.partcraft.editSketch(i), sid2);
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await wait(400); await view();
};
await eyeAndBack();
ok(await pc((i) => window.partcraft.part.features.find((f) => f.id === i).hidden === true, sid), 'Sketch1 hidden by its eye');
await key('l');
await move(20, 0);
ok(!(await snap())?.other && !(await snap())?.ref, 'hidden: its midpoint is not caught');
ok((await faded()) === 0, 'hidden: its curves are not drawn');
await eyeAndBack();
await key('l'); await move(20, 0);
ok(isOther(await snap(), 'mid', 20, 0), 'shown again: caught again');
ok((await faded()) === 2, 'shown again: drawn again');
for (const t of ['project', 'trim', 'extend']) {
  await pc((n) => window.partcraft.editor.setTool(n), t); await wait(150);
  ok((await faded()) === 0 && (await pc(() => window.partcraft.editor.otherCurves().length)) === 2, t + ': its own dashed look, not the faded one');
}
await key('Escape'); await key('l');
await page.click('[data-sketch-others]'); await wait(150);
ok((await page.getAttribute('[data-sketch-others]', 'aria-pressed')) === 'false' && /Other sketches off/.test(await status()), 'the tick goes off and says so');
await key('l'); await move(20, 0);
ok(!(await snap())?.other, 'off: nothing is caught');
ok((await faded()) === 0, 'off: no curves');
ok(/faded curves are hidden/.test(await status()) || /Other sketches off/.test(await status()), 'off status');
ok((await pc(() => localStorage.getItem('partcraft.sketchOthers'))) === '0', 'remembered in this browser');
await shot('3-off');
await page.click('[data-sketch-others]'); await wait(150);
ok(/curves show faded/.test(await status()) && (await faded()) === 2, `on again: back, and said (${await status()})`);
await key('d'); await move(20, 0);
ok(!(await snap())?.other, 'the Dimension tool catches nothing of another sketch');
await key('Escape');
await exit();

console.log('\n== back in Sketch 1: a later sketch is not caught');
await pc((i) => window.partcraft.editSketch(i), sid);
await page.waitForFunction(() => window.partcraft.mode === 'sketch');
await wait(400); await view();
await key('l'); await move(60, 17);
ok(!(await snap())?.other, 'the end of a line of Sketch 2 (later in the history) is not caught');
ok((await faded()) === 0, 'and its curves are not drawn');
await key('Escape');
await exit();

for (const [label, plane, centerAt] of [['a parallel plane 10 mm up', { kind: 'fixed', n: [0, 1, 0], o: [0, 10, 0] }, [20, 30]], ['a plane at right angles (front)', { kind: 'base', name: 'front' }, null]]) {
  console.log('\n== ' + label);
  await sketchOn(plane);
  await key('l');
  await move(40, 0);
  ok(isOther(await snap(), 'end', 40, 0), 'the end point, dropped straight onto the plane ' + JSON.stringify(await snap()));
  if (centerAt) { await move(...centerAt); ok(isOther(await snap(), 'center', ...centerAt), 'the center'); }
  await move(20, 0);
  ok(isOther(await snap(), 'mid', 20, 0), 'the midpoint');
  ok((await faded()) >= 2, 'the curves of the other sketches are drawn, dropped onto this plane (' + await faded() + ')');
  if (centerAt) ok((await paints(20, 36)) > 25, 'the circle seen on the parallel plane');
  await click(40, 0);
  await click(55, 12);
  got = await lineStart();
  ok(Math.abs(got.xy[0] - 40) < 1e-9 && Math.abs(got.xy[1]) < 1e-9 && got.tied === 0, `the line starts at (40, 0), not tied (${got.xy})`);
  await shot(centerAt ? '4-parallel' : '5-right-angle');
  await key('Escape'); await key('Escape');
  await exit();
}

console.log('\n== MW.1384: a suppressed sketch is not drawn; off survives a reload');
await pc((i) => window.partcraft.editSketch(i), sid2);
await page.waitForFunction(() => window.partcraft.mode === 'sketch');
await wait(400); await view();
const before = await faded();
await pc((i) => { window.partcraft.part.features.find((f) => f.id === i).suppressed = true; }, sid);
ok((await faded()) === before - 2, `suppressed: two curves fewer (${before} → ${await faded()})`);
await pc((i) => { window.partcraft.part.features.find((f) => f.id === i).suppressed = false; }, sid);
ok((await faded()) === before, 'back');
await exit();
await pc(() => localStorage.setItem('partcraft.sketchOthers', '0'));
await h.open();
await wait(1500);
ok((await pc(() => window.partcraft.editor.others)) === false && (await page.getAttribute('[data-sketch-others]', 'aria-pressed')) === 'false', 'off is remembered after a reload');
await pc(() => localStorage.removeItem('partcraft.sketchOthers'));
await h.open();
await wait(1500);
ok((await pc(() => window.partcraft.editor.others)) === true, 'on again as it starts');
if (await page.$('dialog[open]')) await page.keyboard.press('Escape');
await page.click('[data-cmd="new"]');
if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
await newSketch('top');

console.log('\n== a narrow window');
await page.waitForFunction(() => window.partcraft.mode === 'sketch');
await page.setViewportSize({ width: 390, height: 780 }); await wait(600);
const box = await page.locator('[data-sketch-others]').boundingBox();
ok(box && box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 780, 'Other sketches is on the screen at 390 px ' + JSON.stringify(box));
await shot('6-narrow');

ok(!problems.length, 'no page errors ' + problems.join(' | '));
await h.finish();
