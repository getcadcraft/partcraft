#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 400
/**
 * browser-ors442-sym.mjs — ORS4.42 on /lab/partcraft: a symbol saved from lines on one drawing is placed on another.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4-42c --lab --timeout 600 -- tools/partcraft-test/browser-ors442-sym.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/ors442sym/shots'), exact: false });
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
  const id = await pc(async () => {
    const I = await import('/assets/apps/partcraft/dev/drawing-items.js');
    let made;
    window.partcraft.commit('Test', () => { made = I.addItem(window.partcraft.part.drawing ||= { section: null, detail: null, notes: [] }, { kind: 'sketch', sheet: 's1', shape: 'poly', pen: 'visible', ends: 'none', closed: true, pts: [[40, 40], [70, 40], [55, 70]] }); });
    window.partcraft.drawing.sel = made;
    window.partcraft.commit('Test2', () => {});
    return made;
  });
  await settle();
  ok(await page.isVisible('[data-symbol-name]'), 'with lines selected the panel offers to keep them');
  await page.fill('[data-symbol-name]', 'Triangle'); await page.click('[data-symbol-save]'); await settle();
  ok(await page.isVisible('[data-symbol-row="Triangle"]'), 'Triangle is in My symbols');
  await pc(() => { window.partcraft.drawing.sel = null; window.partcraft.commit('Test3', () => {}); }); await settle();
  await page.click('[data-drawing-new]'); await settle();
  await page.click('[data-symbol-place]'); await settle();
  const n = await pc(() => (window.partcraft.part.drawing.items || []).filter((q) => q.kind === 'sketch').length);
  ok(n === 1, 'placed on the new drawing: ' + n);
  await h.shot('ors442-symbol');
  await page.click('[data-symbol-delete]'); await settle();
  ok(!(await page.isVisible('[data-symbol-row]')), 'deleted from the list');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }
