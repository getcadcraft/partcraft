#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-script-ts-edit.mjs — MW.1613, a TypeScript script changes the steps of the open part in the Script workspace (/lab/partcraft):
 * set, a sketch dimension, rename, suppress, move, remove and a parameter; the history shows them, ONE Undo puts everything back, a
 * refused call changes nothing and the console says why with the line. Run on the lab server: node tools/partcraft-test/browser-script-ts-edit.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const a = cliArgs();
if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1613/shots');
const h = await startHarness({ ...a, exact: false });
const { page, ok, pc, built, shot } = h;
const wait = (ms = 300) => page.waitForTimeout(ms);
const TA = '[data-cs-editor]';
const consoleText = () => pc(() => document.querySelector('[data-cs-console]').textContent);
const runIt = async (text) => {
  await page.fill(TA, text);
  const n = (await consoleText()).length;
  await page.focus(TA); await page.keyboard.press('F5');
  await page.waitForFunction((n) => /Done in|line \d|Line \d|Added|Nothing was added/i.test(document.querySelector('[data-cs-console]').textContent.slice(n)), n, { timeout: 400000 }).catch(async (e) => { console.log('console now:', (await consoleText()).slice(-600), 'problems:', h.problems.join(' | ')); throw e; });
  await wait(1500); await built(); await wait(500);
  return (await consoleText()).slice(n);
};
const state = () => pc(() => { const P = window.partcraft.part; return { order: P.features.map((f) => f.name), depth: P.features.find((f) => f.name === 'Block')?.depth,
  dia: P.features.find((f) => f.name === 'HoleSketch')?.sketch.constraints.find((c) => c.type === 'diameter')?.value, off: P.features.filter((f) => f.suppressed).map((f) => f.name),
  width: P.params?.vars.find((v) => v.name === 'width')?.expr, undo: window.partcraft.undoDepth }; });

await page.selectOption('[data-ws-select]', 'script').catch(async () => { await pc(() => window.partcraft.setWorkspace('script')); });
await page.waitForSelector('[data-cs-panel]', { timeout: 30000 });
await page.selectOption('[data-cs-lang]', 'ts');
await wait(2000);
let out = await runIt(`const base = part.sketch('top', { name: 'BaseSketch' }).rect(0, 0, 60, 40, { name: 'r' });
const block = part.extrude(base, 20, { name: 'Block' });
const hs = part.sketch({ on: block, face: 'end' }, { name: 'HoleSketch' }).circle(10, 20, 3, { name: 'h' }).dim('diameter', ['h'], 6);
const hole = part.extrude(hs, 20, { op: 'cut', end: 'through', name: 'Hole' });
part.pattern(hole, { step: [20, 0], count: 3, name: 'HolePattern' });
part.fillet({ where: 'vertical', radius: 2, name: 'Round' });
part.params.add('width', 60);`);
console.log('  console:', out.replace(/\s+/g, ' ').slice(0, 200));
const s0 = await state();
ok(s0.order.join() === 'BaseSketch,Block,HoleSketch,Hole,HolePattern,Round' && s0.depth === 20 && s0.dia === 6 && s0.width === '60', 'the open part has a block, a hole, a pattern and a fillet: ' + JSON.stringify(s0));
await shot('1-made');

out = await runIt(`part.step('Block', 'extrude').set({ depth: 30 });
part.step('HoleSketch').sketch((s) => { s.dim('h', 8); });
const round = part.step('Round');
round.rename('Corners').suppress();
round.moveBefore(part.step('HolePattern'));
part.step('HolePattern').remove();
part.param('width').set('50 + 30');
print(part.steps().map((s) => s.name).join(','));`);
console.log('  console:', out.replace(/\s+/g, ' ').slice(0, 300));
const s1 = await state();
console.log('  ', JSON.stringify(s1));
ok(s1.depth === 30 && s1.dia === 8 && s1.width === '50 + 30', 'depth, the hole\'s diameter and the parameter changed');
ok(s1.order.join() === 'BaseSketch,Block,HoleSketch,Hole,Corners' && s1.off.join() === 'Corners', 'renamed, suppressed, moved, and the pattern is gone');
await pc(() => window.partcraft.setWorkspace('design')); await wait(2000);
await shot('2-design-after');
const tree = await pc(() => [...document.querySelectorAll('.pc-tree [data-id], [role="treeitem"], .pc-feature')].map((e) => e.textContent.trim()).join(' | '));
console.log('  tree:', tree.slice(0, 300));
ok(/Corners/.test(tree) && !/HolePattern/.test(tree), 'the history list shows the new names');
await page.keyboard.press('Control+z'); await built(); await wait(1500);
const s2 = await state();
console.log('  ', JSON.stringify(s2));
ok(JSON.stringify({ ...s2, undo: 0 }) === JSON.stringify({ ...s0, undo: 0 }), 'one Undo puts everything back');
await shot('3-undone');

await pc(() => window.partcraft.setWorkspace('script')); await wait(1000);
const d = (await state()).undo;
out = await runIt(`part.step('Block').rename('Plate');

part.step('HoleSketch').remove();`);
console.log('  console:', out.replace(/\s+/g, ' ').slice(0, 300));
const s3 = await state();
ok(/Nothing was added/.test(out) && /line 3/i.test(out) && /needed by/.test(out), 'a refused call says the line and the reason');
ok(s3.order.join() === s0.order.join() && s3.undo <= d + 1, 'and nothing of the run is kept (the rename before it too)');
out = await runIt(`part.step('Block', 'extrude').set({ dpeth: 30 });`);
ok(/dpeth/.test(out) && (await state()).depth === 20, 'a wrong input name is a type error before the run: ' + out.replace(/\s+/g, ' ').slice(0, 160));
await shot('4-refused');
ok(h.problems.length === 0, 'no console or page errors ' + h.problems.slice(0, 4).join(' | '));
await h.finish();
