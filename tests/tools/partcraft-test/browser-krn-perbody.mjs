#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-krn-perbody.mjs — 2026-12-22 (s-3216) on the lab page with Exact Solids on: a thread added to a one-body exact part is held
 * and asked about ("Keep exact" / "Use triangles for this part", the answer kept in the part); a thread on one body of two leaves the
 * other exact; a cut that misses says so on its step.
 *   node tools/partcraft-test/browser-krn-perbody.mjs [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = cliArgs();
if (!process.argv.includes('--out')) args.out = path.join(REPO, 'tmp/shots/partcraft-krn-perbody');
fs.mkdirSync(args.out, { recursive: true });
const h = await startHarness({ ...args, exact: false, width: 1280, height: 800 });
const { page, ctx, ok, pc, built, shot } = h;
const settle = async () => { await built(); await page.waitForTimeout(700); await built(); };
const state = () => pc(() => { const g = window.partcraft.regen, last = window.partcraft.part.features.at(-1), r = g.results.get(last.id); return { vol: g.stats?.volume, fb: g.krn?.fallback || null, held: g.krn?.held?.length || 0, meshOk: window.partcraft.part.meshOk, chip: (document.querySelector('[data-krn]')?.textContent || '').trim(), ask: (document.querySelector('[data-mesh-ask]')?.textContent || '').trim(), last: { status: r?.status, said: r?.message || r?.warning || '' }, bodies: g.bodies?.map((b) => b.volume) }; });
const make = (two) => pc((two) => {
  const { P, S } = window.partcraft, part = P.newPart('Pins'), top = { kind: 'base', name: 'top' };
  if (two) { const a = S.newSketch(); S.addRect(a, [-20, -15], [20, 15]); const s = P.addFeature(part, 'sketch', { plane: top, sketch: a }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 }); }
  const c = S.newSketch(); S.addCircle(c, [two ? 60 : 0, 0], 5); const s = P.addFeature(part, 'sketch', { plane: top, sketch: c });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: 20, ...(two ? { op: 'new' } : {}) });
  return P.toJSON(part);
}, two);
const open = async (two) => { const t = await make(two); await pc((t) => window.partcraft.openText(t, 'pins.partcraft.json'), t); await settle(); await page.waitForFunction(() => window.partcraft.regen?.stats?.volume > 0, null, { timeout: 60000 }); };
const thread = async () => { await pc(() => { const { P, commit, regen } = window.partcraft, face = regen.faces.filter((f) => f.type === 'cylinder').at(-1); commit('Thread', () => P.addFeature(window.partcraft.part, 'thread', { faces: [{ name: face.name, at: face.at }] })); }); await settle(); await settle(); };

try {
  await ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: { 'exact-solids': true } })); });
  await h.open();
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }).catch(() => {});
  ok(await pc(() => !!window.ccExactSolids?.on), 'Exact Solids is on');
  await settle(); await page.waitForTimeout(1500);
  const pin = Math.PI * 25 * 20;

  console.log('\n== one body: asked, kept exact');
  await open(false);
  let r = await state(); ok(!r.fb && Math.abs(r.vol - pin) < 1e-6 && !r.ask, 'exact pin: ' + JSON.stringify(r));
  await thread(); r = await state();
  ok(!r.fb && r.held === 1 && r.meshOk === false && r.last.status === 'skipped' && /Left out so the part stays exact/.test(r.last.said) && Math.abs(r.vol - pin) < 1e-6 && /cannot be built exactly/.test(r.ask), 'held and asked: ' + JSON.stringify(r));
  await shot('ask');
  await page.click('[data-mesh-ask-no]'); r = await state();
  ok(/Steps left out: 1/.test(r.ask), 'Keep exact leaves a small mark: ' + r.ask);
  await page.click('[data-mesh-ask] button'); r = await state();
  ok(/Use triangles for this part/.test(r.ask), 'which asks again');

  console.log('\n== use triangles');
  await page.click('[data-mesh-ask-yes]'); await settle(); r = await state();
  ok(r.fb && !r.fb.partial && r.meshOk === true && !r.ask && r.last.status === 'ok', 'mesh after agreeing: ' + JSON.stringify(r));

  console.log('\n== two bodies: only the threaded one goes to the mesh kernel');
  await open(true); await thread(); r = await state();
  ok(r.fb?.partial && r.meshOk === undefined && !r.ask && r.bodies.length === 2 && r.bodies.some((v) => Math.abs(v - 12000) < 1e-6) && /mesh body/.test(r.chip) && /only this step's body|Only this step's body/i.test(r.last.said), 'partial: ' + JSON.stringify(r));
  await shot('partial');

  console.log('\n== a file that was already on the mesh kernel opens as before (no question), also after an exact part was edited');
  await open(false);
  await pc(() => window.partcraft.commit('Height', () => { window.partcraft.part.features.at(-1).depth = 21; })); await settle();
  const old = await pc(() => { const { P, part, regen } = window.partcraft, copy = P.readPart(P.toJSON(part)); const f = regen.faces.find((x) => x.type === 'cylinder'); P.addFeature(copy, 'thread', { faces: [{ name: f.name, at: f.at }] }); return P.toJSON(copy); });
  await pc((t) => window.partcraft.openText(t, 'old.partcraft.json'), old); await settle(); await settle(); r = await state();
  ok(r.fb && !r.fb.partial && r.meshOk === undefined && !r.ask, 'opened unchanged: ' + JSON.stringify(r));

  console.log('\n== a cut that misses');
  await open(false);
  await pc(() => { const { P, S, commit } = window.partcraft; commit('Cut', () => { const part = window.partcraft.part, c = S.newSketch(); S.addCircle(c, [200, 0], 3); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: c }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 5, op: 'cut' }); }); });
  await settle(); r = await state();
  ok(/removes nothing/.test(r.last.said), 'warned: ' + JSON.stringify(r.last));
  await shot('cut-missed');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
