#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: fixtures/step
/**
 * browser-krn-shapes-step.mjs — 2026-12-22 (s-3214, s-3215, s-3233) on the lab page with Exact Solids on: a plain extrude comes out exact;
 * a cylinder shape added and one cut on it stay exact; a STEP file's main button is With exact surfaces, and an assembly comes in placed.
 *   node tools/partcraft-test/browser-krn-shapes-step.mjs [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = cliArgs();
if (!process.argv.includes('--out')) args.out = path.join(REPO, 'tmp/shots/partcraft-krn-shapes-step');
fs.mkdirSync(args.out, { recursive: true });
const h = await startHarness({ ...args, exact: false, width: 1280, height: 800 });
const { page, ctx, ok, pc, built, shot, nearRel } = h;
const settle = async () => { await built(); await page.waitForTimeout(500); await built(); };
const regen = () => pc(() => { const g = window.partcraft.regen; return { vol: g.stats?.volume, fallback: g.krn ? g.krn.fallback || null : 'no krn', method: g.krn?.method, chip: (document.querySelector('[data-krn]')?.textContent || '').trim() }; });
const json = (ops) => pc((ops) => {
  const { P, S } = window.partcraft, part = P.newPart('Shapes'), top = { kind: 'base', name: 'top' };
  const a = S.newSketch(); S.addRect(a, [-40, -30], [40, 30]);
  const s0 = P.addFeature(part, 'sketch', { plane: top, sketch: a });
  const plate = P.addFeature(part, 'extrude', { sketch: s0.id, depth: 10 });
  for (const op of ops) P.addFeature(part, 'shape', { kind: 'cylinder', op, diameter: 20, height: 10, at: [op === 'add' ? -20 : 20, 0], angle: 0, reverse: false, plane: { kind: 'face', feature: plate.id, face: 'end' } });
  return P.toJSON(part);
}, ops);
const open = async (t) => { await pc(() => window.partcraft.selectFeature(null)); await pc((t) => window.partcraft.openText(t, 'shapes.partcraft.json'), t); await settle();
  await page.waitForFunction(() => !!window.partcraft.regen?.krn && window.partcraft.regen.stats?.volume > 0, null, { timeout: 60000 }).catch(async () => console.log('    no exact build: ' + JSON.stringify(await pc(() => ({ on: window.ccExactSolids?.on, kernel: window.partcraft.part.kernel, ls: localStorage.getItem('partcraft.kernel'), status: document.querySelector('[data-status]')?.textContent, stats: window.partcraft.regen?.stats, bodies: window.partcraft.regen?.bodies?.map((b) => [b.volume, b.stats?.volume, b.kind]), results: [...(window.partcraft.regen?.results || [])].map(([k, v]) => [k, v.status, v.message]), features: window.partcraft.part.features.map((f) => f.type) }))) + h.problems.join(' ; '))); };

try {
  await ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: { 'exact-solids': true } })); });
  await h.open();
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }).catch(() => {});
  ok(await pc(() => !!window.ccExactSolids?.on), 'Exact Solids is on');
  await settle(); await page.waitForTimeout(2000); await settle();
  for (const [ops, want, label] of [[[], 48000, 'a plain extrude'], [['add'], 48000 + Math.PI * 1000, 'a cylinder added'], [['add', 'cut'], 48000, 'a cylinder added and one cut']]) {
    await open(await json(ops));
    const r = await regen();
    ok(r.fallback === null && r.method === 'exact' && nearRel(r.vol, want, 1e-9), `${label}: ${r.method} ${JSON.stringify(r.fallback)} ${r.vol} (${want}) chip "${r.chip}"`);
  }
  await shot('shapes');

  console.log('\n== STEP: the default button');
  await h.open('/lab/partcraft');
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }).catch(() => {});
  await page.setInputFiles('[data-file]', path.join(REPO, 'fixtures/step/assembly.step'));
  await page.waitForSelector('[data-step-facts]', { timeout: 150000 });
  const facts = (await page.textContent('[data-step-facts]')).trim();
  ok(/With exact surfaces keeps/.test(facts) && !/not in this build/.test(facts), 'the dialog: ' + facts);
  const primary = await pc(() => [...document.querySelectorAll('.pc-dialog button.is-primary')].map((b) => b.dataset.key));
  ok(primary.length === 1 && primary[0] === 'exact', 'the main button: ' + JSON.stringify(primary));
  await shot('step-dialog');
  await page.click('.pc-dialog button[data-key="exact"]');
  await page.waitForFunction(() => /From assembly\.step/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 150000 });
  const line = await h.statusText();
  ok(/3 solids/.test(line), 'placed copies come in: ' + line.trim());
  await shot('step-exact');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
