#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ors442asm.mjs — ORS4.42 on /lab/partcraft: an assembly takes a second drawing and goes back to the first.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4-42d --lab --timeout 600 -- tools/partcraft-test/browser-ors442asm.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/ors442asm/shots'), exact: false, width: 1920, height: 1200 });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, shot } = h;
try {
  const [A, V, P, S] = [await import(pathToFileURL(DEV + 'assembly.js')), await import(pathToFileURL(DEV + 'vec.js')), await import(pathToFileURL(DEV + 'part.js')), await import(pathToFileURL(DEV + 'sketch.js'))];
  const { solveSketch } = await import(pathToFileURL(DEV + 'solver.js'));
  const part = P.newPart('Block'), sk = S.newSketch(); S.addRect(sk, [0, 0], [40, 40]); solveSketch(sk);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 });
  const asm = A.newAssembly('Blocks');
  const i1 = A.insertPart(asm, part);
  const i2 = A.insertPart(asm, structuredClone(part), { place: V.translation([70, 30, 8]) });
  await pc((t) => window.partcraft.openText(t, 'Blocks.partcraft-asm.json'), A.toJSON(asm));
  await page.waitForFunction(() => window.partcraft.asmPlace?.world.size === 2, null, { timeout: 60000 });
  await page.waitForTimeout(700);
  const settled = async () => { await page.waitForTimeout(600); await page.waitForFunction(() => window.partcraft.drawing?.sheet && !window.partcraft.drawing.pending, null, { timeout: 40000 }); };
  await pc(() => window.partcraft.enterDrawing());
  await page.waitForSelector('[data-drawing-set-block]', { timeout: 60000 }); await settled();
  const state = () => pc(() => { const a = window.partcraft.asm; return { views: !!a.drawing, names: (a.drawingSet?.list || []).map((e) => e.name), at: a.drawingSet?.at ?? null, sheet: a.drawing?.sheet || 'a3' }; });
  await page.click('[data-drawing-new]'); await settled();
  let z = await state();
  ok(z.views && z.names.length === 2 && z.at === 1, 'a second assembly drawing: ' + JSON.stringify(z));
  ok(await pc(() => window.partcraft.drawing.sheet.strokes.length > 0), 'its views are drawn');
  await shot('second');
  await page.selectOption('[data-drawing-set]', '0'); await settled();
  z = await state();
  ok(z.at === 0 && z.views, 'the first opens again: ' + JSON.stringify(z));
  const back = await pc(async () => { const A = await import('/assets/apps/partcraft/dev/assembly.js'); const r = A.readAssembly(JSON.parse(A.toJSON(window.partcraft.asm))); return r.drawingSet.list.length; });
  ok(back === 2, 'both are in the saved assembly: ' + back);
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settled();
  z = await state();
  ok(z.at === 1, 'Undo goes back: ' + JSON.stringify(z));
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }
