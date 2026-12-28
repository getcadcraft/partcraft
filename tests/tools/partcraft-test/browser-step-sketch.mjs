#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-step-sketch.mjs — the loose curves of a STEP file inserted into a sketch, in the lab (https://getcadcraft.com/lab/partcraft):
 * the plate outline with its circle (placed, extruded, saved, reopened, undone), splines and an ellipse, inches, a tilted plane,
 * two planes, and the refusals. The files are written by step-sketch-fixture.mjs.
 */
// gpu-with: tools/partcraft-test
/*
 *   tools/gpu-remote/run.sh --session mw1163 --lab --with tools/partcraft-test --timeout 600 -- tools/partcraft-test/browser-step-sketch.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
import { plate, splines, writer } from './step-sketch-fixture.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const a = cliArgs();
if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1163/shots');

const h = await startHarness({ ...a, exact: false });
const { page, ok, pc, built, shot, tool } = h;
const wait = (ms = 250) => page.waitForTimeout(ms);
const status = () => h.statusText();
const near = (x, y, t = 1e-6) => Math.abs(x - y) <= t;

/** A new part with a sketch open on the Top plane, seen at (30, 20). */
const newSketch = async () => {
  await page.click('[data-cmd="new"]');
  await wait(300);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 0 && window.partcraft.mode !== 'sketch');
  await page.click('[data-plane="top"]');
  await tool('sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await pc(() => window.partcraft.editor.setView({ cx: 30, cy: 20, s: 8 }));
};
const choose = async (name, text) => {
  const chooser = page.waitForEvent('filechooser', { timeout: 8000 });
  await page.click('[data-sketch-menu] > summary'); await page.click('[data-sketch-menu] [data-cmd="tool-svg"]');
  const fc = await chooser;
  const accept = await fc.element().getAttribute('accept');
  await fc.setFiles({ name, mimeType: 'application/step', buffer: Buffer.from(text) });
  return accept;
};
const placing = () => page.waitForFunction(() => window.partcraft.editor.step?.svg, null, { timeout: 30000 });
const clickAt = async (x, y) => {
  const at = await pc(([px, py]) => { const e = window.partcraft.editor, r = e.canvas.getBoundingClientRect(), [sx, sy] = e.toScreen([px, py]); return [r.left + sx, r.top + sy]; }, [x, y]);
  await page.mouse.move(at[0] - 1, at[1] - 1); await page.mouse.move(at[0], at[1]);
};
const place = async (x = 0, y = 0) => { await clickAt(x, y); await page.mouse.down(); await page.mouse.up(); await wait(500); };
const sketch = () => pc(() => {
  const w = window.partcraft, sk = w.part.features.find((f) => f.id === w.editing).sketch, S = w.S;
  const of = (t) => sk.entities.filter((e) => e.type === t);
  const pts = of('line').flatMap((e) => [S.pointXY(sk, e.p1), S.pointXY(sk, e.p2)]);
  const origin = of('line')[0] ? S.pointXY(sk, of('line')[0].p1) : null;
  return {
    n: sk.entities.filter((e) => e.type !== 'point').length, lines: of('line').length, origin,
    lens: of('line').map((e) => { const p = S.pointXY(sk, e.p1), q = S.pointXY(sk, e.p2); return Math.hypot(q[0] - p[0], q[1] - p[1]); }).sort((x, y) => x - y),
    w: pts.length ? Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0])) : 0,
    arcs: of('arc').map((e) => S.arcAngles(sk, e).r), circles: of('circle').map((e) => e.r),
    splines: of('spline').map((e) => ({ kind: e.kind, poles: e.pts.length, deg: e.deg || 3, w: !!e.w, knots: !!e.knots })),
  };
});
const volume = () => pc(() => window.partcraft.regen.stats.volume);
const isPlate = (s) => s.lines === 4 && s.arcs.length === 4 && s.circles.length === 1 && s.arcs.every((r) => near(r, 5)) && near(s.circles[0], 5);

try {
  console.log('\n== 1. the plate outline with its circle');
  await newSketch();
  const accept = await choose('plate.step', plate());
  ok(/\.step,\.stp/.test(accept) && /\.svg/.test(accept), 'the chooser takes SVG and STEP: ' + accept);
  await placing();
  ok(/plate\.step: 9 curves, 60\.?\d* × 40/.test(await status()), await status());
  await clickAt(5, 0); await wait(300);
  await shot('1-preview');
  await place(5, 0);
  ok(/9 curves, .*2 closed loops/.test(await status()), await status());
  let s = await sketch();
  ok(isPlate(s) && near(s.origin[0], 5) && near(s.origin[1], 0), `4 lines, 4 arcs r ${s.arcs}, circle r ${s.circles}, first start at ${s.origin}`);
  await shot('1-placed');
  await tool('undo'); await wait(300);
  s = await sketch();
  ok(s.n === 0, 'one undo takes it all out: ' + s.n + ' curves left');
  await choose('plate.stp', plate()); await placing(); await place(5, 0);
  ok(isPlate(await sketch()), 'the .stp name is taken too');
  await tool('exit-sketch'); await built();
  await tool('extrude'); await built(); await wait(400);
  const depth = page.getByLabel(/^Depth/).first();
  await depth.fill('5'); await depth.press('Enter');
  await built(); await wait(500);
  const f = await pc(() => window.partcraft.part.features.map((x) => [x.type, x.depth]));
  const v = await volume();
  ok(f.length === 2 && f[1][0] === 'extrude' && f[1][1] === 5 && near(v, 11500, 1e-6 * 11500), `extruded ${JSON.stringify(f)}: volume ${v} (60 × 40 × 5 less corners and hole = 11500)`);
  await pc(() => { const w = window.partcraft.view; w.lookAlong(...w.sideOf('top')); });
  await wait(1200);
  await shot('1-extruded');

  console.log('\n== save and reopen');
  const saved = await pc(async () => { const src = document.querySelector('script[src*="partcraft.js"]')?.src || location.origin + '/assets/apps/partcraft/dev/partcraft.js'; const P = await import(new URL('part.js', src).href); return P.toJSON(window.partcraft.part); });
  await pc((t) => window.partcraft.openText(t, 'p.partcraft.json'), saved); await built(); await wait(300);
  ok(near(await volume(), 11500, 1e-6 * 11500), 'reopened: ' + await volume());

  console.log('\n== 3. splines and an ellipse');
  await newSketch();
  await choose('curves.step', splines()); await placing(); await place(0, 0);
  s = await sketch();
  const sp = s.splines;
  ok(sp.length === 7 && sp.every((x) => x.kind === 'control') && sp[0].poles === 5 && sp[0].knots && !sp[0].w && sp[1].poles === 3 && sp[1].deg === 2 && sp[1].w && sp[2].poles === 4 && sp[2].deg === 2 && sp.slice(3).every((x) => x.deg === 2 && x.w), JSON.stringify(sp));
  await pc(() => window.partcraft.editor.setView({ cx: 35, cy: 35, s: 7 }));
  await shot('3-splines');

  console.log('\n== 4. inches, tilted, two planes, refusals');
  await newSketch();
  await choose('inch.step', plate({ inch: true })); await placing();
  ok(/9 curves, 60\.?\d* × 40/.test(await status()), 'inches at true size: ' + await status());
  await place(5, 0);
  ok(isPlate(await sketch()), 'inches: the same outline');
  const c30 = Math.cos(Math.PI / 6), s30 = 0.5;
  const tilt = (p) => [p[0] + 3, p[1] * c30 - p[2] * s30 - 4, p[1] * s30 + p[2] * c30 + 9];
  await newSketch();
  await choose('tilted.step', plate({ map: tilt, z: [0, -s30, c30], x: [1, 0, 0] })); await placing(); await place(5, 0);
  s = await sketch();
  ok(isPlate(s) && near(s.lens[0], 30) && near(s.lens[3], 50) && near(s.origin[0], 5) && near(s.origin[1], 0), `tilted 30°: laid flat, lines ${s.lens.map((x) => x.toFixed(6))}`);
  await newSketch();
  await choose('two.step', plate({ extra: (w) => [w.line([0, 0, 10], [10, 0, 10]), w.line([10, 0, 10], [10, 10, 10])] })); await placing();
  ok(/2 curves are not in the sketch plane/.test(await status()), await status());
  await place(5, 0);
  ok(isPlate(await sketch()) && /2 closed loops.*2 curves are not in the sketch plane/.test(await status()), await status());

  const refuse = async (name, text, re) => {
    await newSketch(); await choose(name, text);
    await page.waitForFunction(() => window.partcraft.editor.tool === 'select', null, { timeout: 15000 });
    await wait(200);
    const msg = await status();
    ok(re.test(msg) && (await sketch()).n === 0, `${name}: ${msg}`);
  };
  await refuse('solid.step', writer().file([], { solidsOnly: true }), /holds solid bodies and no loose curves\. Use Open or Import for a solid\./);
  await refuse('nothing.step', writer().file([]), /holds no loose curve/);
  await refuse('words.step', 'hello, this is not a STEP file', /That is not a STEP file/);
  await shot('4-refused');

  const problems = h.problems.filter((p) => !/status of 429/.test(p));
  ok(!problems.length, 'no errors in the page' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
