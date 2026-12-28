#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sketch-pdf.mjs: a PDF page and an EPS drawing into a sketch in the lab (https://getcadcraft.com/lab/partcraft), with
 * the hand-made files of sketch-pdf-fixtures.mjs: width 40, placing, counts, Extrude, the page question, scale and width boxes,
 * one undo step and the refusals.
 *   timeout 900 tools/gpu-remote/run.sh --session mw1167 --lab --timeout 600 -- tools/partcraft-test/browser-sketch-pdf.mjs
 */
import { startHarness, cliArgs } from './browser-harness.mjs';
import { MM, makePdf, makeEps, drawing, EXTRAS } from './sketch-pdf-fixtures.mjs';

const h = await startHarness({ ...cliArgs(), exact: false });
const { page, ok, pc, built, shot, tool } = h;
const wait = (ms = 300) => page.waitForTimeout(ms);
const status = () => h.statusText();
const near = (a, b, t = 0.01) => Math.abs(a - b) <= t;

const sketchOf = () => pc(() => {
  const w = window.partcraft, sk = w.part.features.find((x) => x.id === w.editing)?.sketch;
  if (!sk) return null;
  const n = (t) => sk.entities.filter((e) => e.type === t).length;
  const xy = sk.entities.filter((e) => e.type === 'point').map((e) => [e.x, e.y]);
  return { line: n('line'), arc: n('arc'), circle: n('circle'), spline: n('spline'), w: xy.length ? Math.max(...xy.map((p) => p[0])) - Math.min(...xy.map((p) => p[0])) : 0 };
});
const fresh = async () => {
  await page.keyboard.press('Escape');
  if (await pc(() => window.partcraft.mode === 'sketch')) { await tool('exit-sketch'); await built(); }
  await page.click('[data-cmd="new"]'); await wait();
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  await page.click('[data-plane="top"]');
  await tool('sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await pc(() => window.partcraft.editor.setView({ cx: 20, cy: 10, s: 10 }));
};
const choose = async (name, bytes) => {
  const chooser = page.waitForEvent('filechooser', { timeout: 8000 });
  await page.click('[data-sketch-menu] > summary'); await page.click('[data-sketch-menu] [data-cmd="tool-svg"]');
  const c = await chooser;
  const accept = await c.element().getAttribute('accept');
  await c.setFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) });
  return accept;
};
const placing = () => page.waitForFunction(() => window.partcraft.editor.step?.svg?.pdf, null, { timeout: 40000 });
const screen = (p) => pc((q) => { const e = window.partcraft.editor, r = e.canvas.getBoundingClientRect(), [x, y] = e.toScreen(q); return [r.left + x, r.top + y]; }, p);
const clickAt = async (p) => { const [x, y] = await screen(p); await page.mouse.move(x - 2, y - 2); await page.mouse.move(x, y); await page.mouse.click(x, y); await wait(600); };
const widthBox = () => page.inputValue('[data-pdf-width]');
const scaleBox = () => page.inputValue('[data-pdf-scale]');

try {
  console.log('\n== 1. a one-page PDF');
  await fresh();
  const accept = await choose('plate.pdf', makePdf([{ content: drawing() + '\n' + EXTRAS }]));
  ok(/\.pdf/.test(accept) && /\.eps/.test(accept) && /\.epsf/.test(accept), 'the chooser takes: ' + accept);
  await placing();
  ok(await widthBox() === '40' && await scaleBox() === '1:1', `width ${await widthBox()}, scale ${await scaleBox()}`);
  let s = await status();
  ok(/plate\.pdf: 9 curves, 40 × 20 mm/.test(s) && /1 piece of text/.test(s) && /1 picture/.test(s) && /1 shaded fill/.test(s) && /clipping/.test(s), s);
  const [mx, my] = await screen([10, 5]); await page.mouse.move(mx - 3, my); await page.mouse.move(mx, my); await wait();
  await shot('pdf-1-outline');
  await clickAt([0, 0]);
  let k = await sketchOf();
  ok(k.line === 4 && k.spline === 5 && k.circle === 0 && near(k.w, 40), 'placed: ' + JSON.stringify(k));
  s = await status();
  ok(/PDF inserted: 4 lines, 5 splines/.test(s) && /Left out:/.test(s), s);
  ok(!(await page.$('[data-pdf-bar]')), 'the panel is gone');
  await shot('pdf-1-placed');
  await page.keyboard.press('Control+z'); await wait(500);
  k = await sketchOf();
  ok(k.line === 0 && k.spline === 0, 'one undo takes it all out: ' + JSON.stringify(k));
  await page.keyboard.press('Control+y'); await wait(500);
  ok((await sketchOf()).spline === 5, 'redo');
  // the loose cubic: pick it at its middle and delete it, then Extrude
  await clickAt([7, 4.875]);
  await page.keyboard.press('Delete'); await wait(500);
  k = await sketchOf();
  ok(k.line === 4 && k.spline === 4, 'open curve deleted: ' + JSON.stringify(k));
  await tool('exit-sketch'); await built();
  await tool('extrude'); await built();
  const ex = await pc(() => { const w = window.partcraft, f = w.part.features.at(-1); return { type: f.type, status: w.regen.results.get(f.id)?.status, vol: w.regen.stats?.volume, d: f.depth }; });
  const want = (800 - Math.PI * 16) * ex.d;
  ok(ex.type === 'extrude' && ex.status === 'ok' && near(ex.vol / want, 1, 0.005), `Extrude: a plate with a hole, ${ex.vol?.toFixed(1)} mm³ (expected ${want.toFixed(1)})`);
  await shot('pdf-1-extruded');

  console.log('\n== 2. three pages: the page first; width and scale boxes');
  await fresh();
  await choose('set.pdf', makePdf([{ content: '10 10 72 72 re S' }, { content: drawing(), w: 100 * MM, h: 50 * MM }, { content: '' }]));
  await page.waitForSelector('[data-pdf-page]', { timeout: 40000 }); await wait(500);
  let info = await page.textContent('[data-pdf-page-info]');
  ok(/^of 3 · 210 × 297 mm$/.test(info), 'beside the box: ' + info);
  await clickAt([0, 0]);
  ok(await page.$('[data-pdf-page]') && /Choose the page/.test(await status()), 'a click in the sketch before the page: ' + await status());
  await page.fill('[data-pdf-page]', '4'); await page.press('[data-pdf-page]', 'Enter'); await wait();
  ok(/no page 4: this PDF has 3 pages/.test(await status()), await status());
  await page.fill('[data-pdf-page]', '3'); await page.press('[data-pdf-page]', 'Enter'); await wait(800);
  ok(/nothing here can become a curve/.test(await status()) && !!(await page.$('[data-pdf-page]')), 'empty page: ' + await status());
  await page.fill('[data-pdf-page]', '2'); await wait(500);
  info = await page.textContent('[data-pdf-page-info]');
  ok(/100 × 50 mm/.test(info), info);
  await shot('pdf-2-page-box');
  await page.press('[data-pdf-page]', 'Enter');
  await placing();
  ok(/page 2 of 3: 9 curves/.test(await status()), await status());
  await page.fill('[data-pdf-scale]', '1:50');
  ok(await widthBox() === '2000', 'scale 1:50 → width ' + await widthBox());
  await shot('pdf-2-scale');
  await page.fill('[data-pdf-width]', '80');
  ok(await scaleBox() === '1:2', 'width 80 → scale ' + await scaleBox());
  await page.fill('[data-pdf-width]', '20');
  ok(await scaleBox() === '2:1', 'width 20 → scale ' + await scaleBox());
  await page.fill('[data-pdf-width]', '80');
  await page.press('[data-pdf-width]', 'Enter'); await wait();
  const [ax, ay] = await screen([20, 10]); await page.mouse.move(ax, ay); await page.mouse.move(ax + 1, ay);
  await page.keyboard.press('6');   // a digit in the sketch goes to the width box
  ok(await pc(() => document.activeElement?.hasAttribute('data-pdf-width')) && await widthBox() === '6', 'typed digit → width box: ' + await widthBox());
  await page.keyboard.type('0'); await page.keyboard.press('Enter'); await wait();
  await clickAt([0, 0]);
  k = await sketchOf();
  ok(k.line === 4 && k.spline === 5 && near(k.w, 60), 'page 2 at width 60: ' + JSON.stringify(k));

  console.log('\n== 3. an EPS');
  await fresh();
  await choose('plate.eps', makeEps());
  await placing();
  ok(await widthBox() === '40', 'width ' + await widthBox());
  s = await status();
  ok(/plate\.eps: 9 curves, 40 × 20 mm/.test(s) && /1 piece of text/.test(s) && /clipping/.test(s), s);
  await clickAt([0, 0]);
  k = await sketchOf();
  ok(k.line === 4 && k.spline === 5 && near(k.w, 40), 'placed: ' + JSON.stringify(k));
  ok(/EPS inserted: 4 lines, 5 splines/.test(await status()), await status());
  await shot('eps-placed');

  console.log('\n== 4. refusals');
  const refused = async (name, bytes, re) => {
    await fresh();
    await choose(name, bytes);
    await page.waitForFunction((r) => new RegExp(r).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout: 40000 }).catch(() => {});
    const msg = await status(), left = await sketchOf();
    ok(re.test(msg) && left.line + left.spline + left.circle === 0 && !(await page.$('[data-pdf-bar]')), `${name}: ${msg}`);
  };
  await refused('locked.pdf', makePdf([{ content: drawing() }], { locked: true }), /protected with a password/);
  await refused('notes.pdf', Buffer.from('just words'), /is not a PDF, EPS, SVG or STEP file/);
  await refused('many.pdf', makePdf([{ content: Array.from({ length: 5001 }, (_, i) => `${i % 100 * 3} ${Math.floor(i / 100) * 3} 2 2 re`).join(' ') + ' S' }]), /20004 curves: more than the 20000/);
  await refused('blank.pdf', makePdf([{ content: '' }]), /blank\.pdf: nothing here can become a curve/);
  await refused('broken.pdf', Buffer.from('%PDF-1.5\nbroken'), /cannot be read/);
  await fresh();
  await choose('box.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="30mm" height="10mm" viewBox="0 0 30 10"><rect width="30" height="10"/></svg>'));
  await page.waitForFunction(() => window.partcraft.editor.step?.svg, null, { timeout: 30000 });
  ok(!(await page.$('[data-pdf-bar]')) && /box\.svg: 4 curves, 30 × 10 mm/.test(await status()), 'an SVG as before: ' + await status());

  const problems = h.problems.filter((p) => !/status of 429|PasswordException|Invalid PDF/i.test(p));
  ok(!problems.length, 'no errors in the page' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
