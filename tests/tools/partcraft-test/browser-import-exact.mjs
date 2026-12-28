#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: tools/partcraft-test/fixtures
/**
 * browser-import-exact.mjs — FX.1391 on the lab page with Exact Solids on: a STEP file opened as a part (not in the Surfaces
 * workspace) is an exact part body, a cut on it stays exact, and it is the same after the drawing is saved and opened again.
 *   node tools/partcraft-test/browser-import-exact.mjs [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = cliArgs();
if (!process.argv.includes('--out')) args.out = path.join(REPO, 'tmp/shots/partcraft-import-exact');
fs.mkdirSync(args.out, { recursive: true });
const h = await startHarness({ ...args, exact: false, width: 1280, height: 800 });
const { page, ctx, ok, pc, built, shot, nearRel } = h;
const settle = async () => { await built(); await page.waitForTimeout(700); await built(); };
const regen = () => pc(() => { const g = window.partcraft.regen, f = window.partcraft.part.features[0]; return { vol: g.stats?.volume, fallback: g.krn ? g.krn.fallback || null : 'no krn', method: g.krn?.method, topo: !!f?.topo, types: window.partcraft.part.features.map((x) => x.type) }; });

try {
  await ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: { 'exact-solids': true } })); });
  await h.open();
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }).catch(() => {});
  ok(await pc(() => !!window.ccExactSolids?.on), 'Exact Solids is on');
  await settle();
  await page.setInputFiles('[data-file]', path.join(REPO, 'tools/partcraft-test/fixtures/block-hole.step'));
  await page.waitForSelector('[data-step-facts]', { timeout: 150000 });
  await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features[0]?.type === 'import', null, { timeout: 90000 });
  await settle(); await page.waitForTimeout(2000); await settle();
  const a = await regen();
  ok(a.topo && a.fallback === null && a.method === 'exact' && a.vol > 0, 'the opened file is an exact part body: ' + JSON.stringify(a));
  await shot('01-exact-body');

  const file = await pc(() => { const { P, S, part } = window.partcraft, copy = JSON.parse(P.toJSON(part)); const sk = S.newSketch(); S.addRect(sk, [-1, -70], [25, 10]);
    const s = P.addFeature(copy, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(copy, 'extrude', { sketch: s.id, op: 'cut', through: true, depth: 1000, reverse: true }); return P.toJSON(copy); });
  await pc((t) => window.partcraft.openText(t, 'cut.partcraft.json'), file);
  await settle(); await page.waitForTimeout(2000); await settle();
  const b = await regen();
  ok(b.topo && b.fallback === null && b.method === 'exact' && b.vol > 0 && b.vol < a.vol, 'saved, opened again and cut: still exact: ' + JSON.stringify(b));
  await shot('02-cut');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
