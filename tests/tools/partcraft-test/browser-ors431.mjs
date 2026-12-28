#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ors431.mjs — ORS4.31 on /lab/partcraft: isolate and show all, a copy's color and color by part, identical parts, the bought
 * mark, and a joint made with the parts kept where they are (picked by clicking two faces).
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4-31 --lab --timeout 600 -- tools/partcraft-test/browser-ors431.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/ors431/shots'), exact: false, width: 1920, height: 1200 });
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
  const st = () => pc(() => window.partcraft.asm.instances.map((i) => ({ hidden: !!i.hidden, color: i.color || null, place: i.place.map((v) => +v.toFixed(4)) })));
  const inst = (id) => page.click(`.pc-tree [data-inst="${id}"], .pc-tree [data-id="${id}"]`);
  await inst(i1.id); await page.waitForSelector('[data-inst-isolate]');
  await page.click('[data-inst-isolate]'); await page.waitForTimeout(400);
  ok((await st())[1].hidden && !(await st())[0].hidden, 'Isolate hides the other part');
  await shot('isolate');
  await page.click('[data-show-all]'); await page.waitForTimeout(400);
  ok((await st()).every((x) => !x.hidden), 'Show all parts brings it back');
  await page.$eval('[data-inst-color]', (i) => { i.value = '#c0392b'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(400);
  ok((await st())[0].color === '#c0392b', 'the copy is colored');
  await page.click('[data-inst-color-clear]'); await page.waitForTimeout(300);
  ok((await st())[0].color === null, 'and back to the part\'s color');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.getByLabel('Color by part').check(); await page.waitForTimeout(500);
  const drawn = await pc(() => window.partcraft.view.instances.map((i) => i.color));
  ok(new Set(drawn).size === 2 && (await st()).every((x) => x.color === null), 'color by part draws two colors and saves none: ' + JSON.stringify(drawn));
  await shot('by-part');
  await page.getByLabel('Color by part').uncheck();
  await page.click('[data-same-parts-find]'); await page.waitForTimeout(400);
  const same = await page.textContent('[data-same-parts]');
  ok(/Same shape, built by the same steps/.test(same), 'identical parts: ' + same);
  await inst(i1.id); await page.waitForSelector('[data-inst-isolate]');
  await page.getByLabel('Bought, not made').check(); await page.waitForTimeout(400);
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  ok(!!(await page.$('[data-bom-bought]')), 'the parts list marks the bought part');
  await shot('bought');
  // a joint where the parts are: top face of the first block, bottom face of the second
  const before = await st();
  await h.tool('asm-joint');
  await page.check('[data-joint-keep] input, input[data-joint-keep]').catch(async () => page.getByLabel('Keep the parts where they are').check());
  const F = V.BASE_PLANES.top;
  const at = (u, v, w) => [0, 1, 2].map((k) => F.o[k] + F.x[k] * u + F.y[k] * v + F.n[k] * w);
  const click = async (p) => {
    const [x, y] = await pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), q = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
    await page.mouse.click(x, y); await page.waitForTimeout(600);
  };
  const look = async (n) => { await pc((n) => { window.partcraft.view.view(n); window.partcraft.view.fit(); }, n); await page.waitForTimeout(700); };
  await look('top');
  await click(at(10, 10, 10));
  await look('bottom');
  await click(V.add(at(20, 20, 0), [70, 30, 8]));
  const j = await pc(() => window.partcraft.asm.joints.at(-1) || null);
  ok(!!j, 'a joint was made: ' + JSON.stringify(j && { type: j.type, angle: j.angle, offset: j.offset, ox: j.ox, oy: j.oy }) + ' | ' + await h.statusText());
  const after = await st();
  ok(j && after[1].place.every((v, k) => Math.abs(v - before[1].place[k]) < 1e-3), 'and nothing moved');
  const world = await pc(() => [...window.partcraft.asmPlace.world.values()].map((m) => m.map((v) => +v.toFixed(3))));
  ok(Math.abs(world[1][12] - 70) < 0.01 && Math.abs(world[1][13] - 30) < 0.01 && Math.abs(world[1][14] - 8) < 0.01, 'the second block is placed at (70, 30, 8): ' + world[1].slice(12, 15));
  await shot('joint-in-place');
  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
