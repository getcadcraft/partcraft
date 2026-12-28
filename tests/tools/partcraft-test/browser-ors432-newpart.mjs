#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-ors432-newpart.mjs — ORS4.32 on /lab/partcraft: "New part here" starts an empty part inside an assembly and puts it in on the
 * way back (nothing when it has no solid; one Undo step); "Save as its own file" writes one part of the assembly as a part file.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4-32 --lab --timeout 600 -- tools/partcraft-test/browser-ors432-newpart.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/ors432/shots'), exact: false });
const { page, ok, pc } = h;
const settle = () => page.waitForTimeout(700);
try {
  const [A, P, S] = [await import(pathToFileURL(DEV + 'assembly.js')), await import(pathToFileURL(DEV + 'part.js')), await import(pathToFileURL(DEV + 'sketch.js'))];
  const { solveSketch } = await import(pathToFileURL(DEV + 'solver.js'));
  const box = P.newPart('Base'), sk = S.newSketch(); S.addRect(sk, [0, 0], [40, 40]); solveSketch(sk);
  const s = P.addFeature(box, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(box, 'extrude', { sketch: s.id, depth: 10 });
  const asm = A.newAssembly('Rig'); A.insertPart(asm, box);
  await pc((t) => window.partcraft.openText(t, 'Rig.partcraft-asm.json'), A.toJSON(asm));
  await page.waitForFunction(() => window.partcraft.asm?.name === 'Rig' && window.partcraft.asmPlace?.world.size === 1, null, { timeout: 60000 });
  await settle();
  const count = () => pc(() => ({ parts: Object.values(window.partcraft.asm.parts).map((p) => p.name), inst: window.partcraft.asm.instances.length }));
  await page.click('[data-new-part-here]'); await settle();
  ok(await pc(() => window.partcraft.mode === 'model' && window.partcraft.part.features.length === 0), 'an empty part is open inside the assembly');
  await h.tool('asm-back'); await settle();
  ok((await count()).inst === 1 && /nothing was added/.test(await h.statusText()), 'back with no solid adds nothing: ' + await h.statusText());
  await page.click('[data-new-part-here]'); await settle();
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    window.partcraft.commit('Test', () => {
      const k = S.newSketch(); S.addRect(k, [50, 0], [70, 20]);
      const sk = P.addFeature(window.partcraft.part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: k });
      P.addFeature(window.partcraft.part, 'extrude', { sketch: sk.id, depth: 5 });
    });
    await window.partcraft.built();
  });
  await h.tool('asm-back');
  await page.waitForFunction(() => window.partcraft.asmPlace?.world.size === 2, null, { timeout: 60000 }).catch(() => {});
  await settle();
  let c = await count();
  ok(c.inst === 2 && c.parts.length === 2, 'with a solid it is in the assembly: ' + c.parts.join(', '));
  await h.shot('ors432-new-part');
  const made = await pc(() => window.partcraft.asm.instances[1].id);
  await page.click(`[data-inst="${made}"]`); await settle();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('[data-inst-save-own]')]);
  const file = path.join(h.OUT, 'own.partcraft.json'); await dl.saveAs(file);
  const read = P.readPart(JSON.parse(fs.readFileSync(file, 'utf8')));
  ok(read.name === c.parts[1] && read.features.length === 2, `the part saved on its own opens: ${read.name}, ${read.features.length} steps`);
  ok((await count()).inst === 2, 'and the assembly is unchanged');
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await settle();
  c = await count();
  ok(c.inst === 1 && c.parts.length === 1, 'Undo takes the new part out: ' + c.parts.join(', '));
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }
