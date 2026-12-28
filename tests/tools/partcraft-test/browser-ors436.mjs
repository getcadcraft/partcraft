#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ors436.mjs — ORS4.36 on /lab/partcraft: the Clearance check says it measured facets and how far off they are, and Check for
 * machining lists an inside corner tighter than the cutter with its tolerance.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4-36 --lab --timeout 600 -- tools/partcraft-test/browser-ors436.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/ors436/shots'), exact: false, width: 1600, height: 1000 });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, shot } = h;
try {
  const [A, V, P, S] = [await import(pathToFileURL(DEV + 'assembly.js')), await import(pathToFileURL(DEV + 'vec.js')), await import(pathToFileURL(DEV + 'part.js')), await import(pathToFileURL(DEV + 'sketch.js'))];
  const { solveSketch } = await import(pathToFileURL(DEV + 'solver.js'));
  const disc = P.newPart('Disc'); P.addFeature(disc, 'shape', { kind: 'cylinder', diameter: 40, height: 10 });
  const asm = A.newAssembly('Gap');
  A.insertPart(asm, disc);
  A.insertPart(asm, structuredClone(disc), { place: V.translation([40.6, 0, 0]) });
  await pc((t) => window.partcraft.openText(t, 'Gap.partcraft-asm.json'), A.toJSON(asm));
  await page.waitForFunction(() => window.partcraft.asmPlace?.world.size === 2, null, { timeout: 60000 });
  await page.waitForTimeout(700);
  await h.tool('asm-clearance');
  await page.fill('.pc-measure input[type="number"], .pc-measure input[inputmode]', '2').catch(() => {});
  await page.click('[data-clr-run]');
  await page.waitForSelector('[data-clr-facets]', { timeout: 30000 });
  const gap = await page.getAttribute('[data-clr-row]', 'data-clr-distance');
  const note = await page.textContent('[data-clr-facets]');
  ok(Math.abs(Number(gap) - 0.6) < 0.2 && /facets/.test(note) && Number(await page.getAttribute('[data-clr-facets]', 'data-clr-facets')) > 0, `two discs 0.6 mm apart: ${gap} mm; ${note}`);
  await shot('clearance');
  await page.click('[data-clr-close]');
  // machining: an L with a sharp inside corner
  const part = P.newPart('L'), sk = S.newSketch();
  const pts = [[0, 0], [60, 0], [60, 20], [20, 20], [20, 50], [0, 50]];
  const first = S.addLine(sk, pts[0], pts[1]); let prev = first; for (let i = 2; i < pts.length; i++) prev = S.addLine(sk, prev.p2, pts[i]); S.addLine(sk, prev.p2, first.p1);
  solveSketch(sk);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 });
  await pc((t) => window.partcraft.openText(t, 'L.partcraft.json'), P.toJSON(part));
  await h.built(); await page.waitForTimeout(700);
  await pc(() => document.querySelector('[data-cmd="export-make-machining"]').click());   // it sits in the Export menu
  await page.click('[data-mc-run]');
  await page.waitForSelector('[data-mc-row]', { timeout: 30000 });
  const rows = await page.$$eval('[data-mc-row]', (r) => r.map((x) => [x.dataset.mcRule, x.dataset.mcState, x.dataset.mcValue, x.dataset.mcEstimate]));
  const card = await page.textContent('[data-mc]');
  ok(rows.length > 0 && /good to/.test(card), 'machining check lists rows and states its tolerance: ' + JSON.stringify(rows));
  await shot('machining');
  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
