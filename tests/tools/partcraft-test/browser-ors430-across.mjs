#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ors430-across.mjs — ORS4.30 on /lab/partcraft: a Perforate from a sketch outline that runs over a bend wraps the holes round the
 * bend and on up the flange, and the flat pattern and its DXF hold them.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session part-30 --lab --timeout 600 -- tools/partcraft-test/browser-ors430-across.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/ors430x/shots'), exact: false, width: 1600, height: 1100 });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, built, shot } = h;
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };
try {
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Guard');
    const a = S.newSketch(); S.addRect(a, [0, 0], [200, 120]);
    const lines = a.entities.filter((e) => e.type === 'line');
    P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
    P.addFeature(part, 'sheetbase', { sketch: 'f1', t: 1.5, r: 1.5 });
    P.addFeature(part, 'sheetflange', { edge: { faces: ['f2.end', 'f2.side:' + lines[2].id], at: [100, 120, 1.5] }, angle: 90, length: 40 });
    const sk = S.newSketch(); S.addRect(sk, [40, 80], [120, 150]);
    P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: 'f2', face: 'end' }, sketch: sk });
    await window.partcraft.openText(P.toJSON(part), 'Guard.partcraft.json');
  });
  await settle();
  await pc(() => window.partcraft.selectFeature('f4'));
  await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="perforate"]'); await settle();
  const g = await pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'cellgrid'); const r = f && p.regen.results.get(f.id); return r && { id: f.id, status: r.status, message: r.message || '', info: r.info }; });
  ok(g?.status === 'ok' && g.info.across > 0 && g.info.bends === 1, `More › Perforate on the sketch over the bend: ${g?.info?.cells} holes, ${g?.info?.across} on the bend or the flange ${g?.message || ''}`);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await shot('across-3d');
  await pc(() => window.partcraft.selectFeature('f2'));
  await page.click('[data-props] [data-sheet-flat]');
  await page.waitForSelector('[data-sheet-flat-svg]', { timeout: 60000 });
  await shot('across-flat');
  const ev = page.waitForEvent('download');
  await page.click('[data-sheet-dxf]');
  const d = await ev; const file = path.join(h.OUT, 'across.dxf'); await d.saveAs(file);
  const text = fs.readFileSync(file, 'utf8');
  const circles = (text.match(/\r\n  0\r\nCIRCLE\r\n/g) || []).length, polys = (text.match(/\r\n  0\r\n(LWPOLYLINE|POLYLINE|LINE)\r\n/g) || []).length;
  ok(circles > 0 && circles <= g.info.cells && polys > 4, `the DXF holds the holes: ${circles} CIRCLE, ${polys} line entities for ${g.info.cells} holes`);
  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
