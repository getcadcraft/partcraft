#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 400
/**
 * browser-ors442-set.mjs — ORS4.42 on /lab/partcraft: a part takes a second drawing, renamed, switched and deleted; saved and reopened.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4-42b --lab --timeout 600 -- tools/partcraft-test/browser-ors442-set.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/ors442set/shots'), exact: false });
const { page, ok, pc } = h;
const settle = async () => { await h.built(); await page.waitForTimeout(600); };
const state = () => pc(() => { const p = window.partcraft.part; return { sheet: p.drawing?.sheet || 'a3', names: (p.drawingSet?.list || []).map((e) => e.name), at: p.drawingSet?.at ?? null }; });
try {
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Block'), sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 });
    await window.partcraft.openText(P.toJSON(part), 'Block.partcraft.json');
  });
  await settle();
  await pc(() => window.partcraft.enterDrawing());
  await page.waitForSelector('[data-drawing-set-block]', { timeout: 30000 }); await settle();
  await page.click('[data-drawing-new]'); await settle();
  let s = await state();
  ok(s.names.length === 2 && s.at === 1, 'New drawing adds a second one and shows it: ' + JSON.stringify(s));
  await page.fill('[data-drawing-name]', 'Shop sheet'); await page.press('[data-drawing-name]', 'Enter'); await settle();
  s = await state();
  ok(s.names[1] === 'Shop sheet', 'renamed: ' + JSON.stringify(s.names));
  await pc(() => window.partcraft.commit && 0);
  await page.selectOption('[data-drawing-set]', '0'); await settle();
  s = await state();
  ok(s.at === 0, 'the first drawing opens: ' + JSON.stringify(s));
  ok(await page.isVisible('[data-drawing-set-block]'), 'the list stays on screen');
  await h.shot('ors442-two-drawings');
  const back = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); const r = P.readPart(JSON.parse(P.toJSON(window.partcraft.part))); return r.drawingSet.list.map((e) => e.name).join(); });
  ok(/Shop sheet/.test(back), 'both are in the saved file: ' + back);
  await page.selectOption('[data-drawing-set]', '1'); await settle();
  await page.click('[data-drawing-delete]'); await settle();
  s = await state();
  ok(s.names.length === 1 && s.at === 0, 'Delete drawing leaves the first: ' + JSON.stringify(s));
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle();
  s = await state();
  ok(s.names.length === 2, 'Undo brings it back: ' + JSON.stringify(s));
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }
