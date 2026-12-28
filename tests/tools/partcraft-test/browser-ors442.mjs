#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 400
/**
 * browser-ors442.mjs — ORS4.42 on /lab/partcraft: a logo goes into the title block of a drawing (kept in the part, in the PDF), and a
 * hatch takes a pattern from a .pat file.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4-42 --lab --timeout 600 -- tools/partcraft-test/browser-ors442.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/ors442/shots'), exact: false, width: 1600, height: 1000 });
const { page, ok, pc } = h;
try {
  await pc(async () => {
    window.localStorage.removeItem('partcraft.drawingPatterns');
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Plate'), sk = S.newSketch(); S.addRect(sk, [0, 0], [80, 50]);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 });
    await window.partcraft.openText(P.toJSON(part), 'Plate.partcraft.json');
  });
  await h.built();
  await pc(() => window.partcraft.enterDrawing());
  await page.waitForFunction(() => document.querySelectorAll('[data-sheet] svg text').length > 10, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 100; const g = c.getContext('2d'); g.fillStyle = '#c00'; g.fillRect(0, 0, 300, 100); g.fillStyle = '#fff'; g.font = 'bold 60px sans-serif'; g.fillText('ACME', 50, 72); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 20000 }), page.click('[data-title-logo]')]);
  await chooser.setFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png });
  await page.waitForFunction(() => window.partcraft.part.drawing?.title?.logo && document.querySelector('[data-sheet] svg image'), null, { timeout: 30000 });
  ok(true, 'the logo is on the sheet and kept in the part');
  const back = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.readPart(JSON.parse(P.toJSON(window.partcraft.part))).drawing.title.logo.px; });
  ok(back === 300, 'it is read back from the file: ' + back);
  await h.shot('ors442-logo');
  // a hatch with a pattern from a file: add a hatch item, then give it the file's pattern in its panel
  const id = await pc(async () => {
    const I = await import('/assets/apps/partcraft/dev/drawing-items.js');
    let n; window.partcraft.commit('Test', () => { window.partcraft.part.drawing ||= {}; n = I.addItem(window.partcraft.part.drawing, { kind: 'hatch', sheet: 's1', loops: [[20, 20, 90, 20, 90, 70, 20, 70]], pattern: 'ANSI31', scale: 1, angle: 0, outline: true }); });
    return n;
  });
  await page.evaluate(() => window.partcraft.enterDrawing()).catch(() => {});
  await page.waitForTimeout(1200);
  const sheetBox = async () => pc(([x, y]) => { const g = document.querySelector('[data-sheet] svg g').getScreenCTM(); const p = new DOMPoint(x, y).matrixTransform(g); return [p.x, p.y]; }, [55, 20]);
  const at = await sheetBox();
  await page.mouse.click(at[0], at[1]); await page.waitForTimeout(400);
  const has = await page.$('[data-pat-load]');
  ok(!!has, 'the hatch panel offers a pattern file (item ' + id + ')');
  if (has) {
    const [c2] = await Promise.all([page.waitForEvent('filechooser', { timeout: 20000 }), page.click('[data-pat-load]')]);
    await c2.setFiles({ name: 'shop.pat', mimeType: 'text/plain', buffer: Buffer.from('*SHOPLINES, level lines 4 mm apart\n0, 0,0, 0,4\n') });
    await page.waitForTimeout(1200);
    const item = await pc((i) => JSON.parse(JSON.stringify(window.partcraft.part.drawing.items.find((q) => q.id === i))), id);
    ok(item?.pattern === 'SHOPLINES' && item.patdef?.length === 1, 'the hatch uses the file\'s pattern: ' + item?.pattern);
    await h.shot('ors442-pattern');
  }
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }
