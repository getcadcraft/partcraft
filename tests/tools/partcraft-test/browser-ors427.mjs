#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ors427.mjs — ORS4.27 Replace face on /lab/partcraft (mesh kernel): Offset face on a box top, Move to a reference plane that tilts,
 * the volume, edit the plane, Undo, onto a picked face, save and reopen.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4-27 --lab --timeout 600 -- tools/partcraft-test/browser-ors427.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/ors427-replace/shots'), exact: false, width: 1600, height: 1000 });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, built, shot } = h;
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };
const near = (a, b, t) => Math.abs(a - b) <= t;
const vol = () => pc(() => window.partcraft.regen.stats?.volume);
const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([id, r]) => id + ': ' + r.message).join(' | '));
const commit = (fn, arg) => pc(async ({ fn, arg }) => { const P = await import('/assets/apps/partcraft/dev/part.js'); let id; window.partcraft.host.commit('Test', () => { id = new Function('P', 'part', 'arg', fn)(P, window.partcraft.part, arg); }); return id; }, { fn, arg });
const toPage = (w) => pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
try {
  await pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'Part1.partcraft.json'));
  await settle();
  const box = await commit("return P.addFeature(part, 'shape', { kind: 'box', length: 40, width: 30, height: 20 }).id", null);
  await commit("return P.addFeature(part, 'shape', { kind: 'box', length: 10, width: 30, height: 28, at: [60, 0], op: 'add' }).id", null);
  const plane = await commit("return P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'top' }], d: 26 }).id", null);
  await settle();
  const info = await pc((id) => ({ g: window.partcraft.regen.refGeom?.get(id)?.frame, f: window.partcraft.part.features.find((x) => x.id === id) }), plane);
  console.log('plane', JSON.stringify(info));
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(400);
  const v0 = await vol();
  const face = await commit("return P.addFeature(part, 'offsetface', { faces: [{ name: arg + '.end' }], distance: 2 }).id", box);
  await settle();
  await page.click(`.pc-tree [data-id="${face}"]`); await settle();
  await page.waitForSelector('[data-offsetface-to]');
  ok(near(await vol(), v0 + 2400, 1), 'Offset face by 2 first: ' + await vol() + ' ' + await bad());
  await page.selectOption('[data-offsetface-to]', 'ref:' + plane); await settle();
  ok(near(await vol(), v0 + 40 * 30 * 6, 1), 'Move to the reference plane at 26: ' + await vol() + ' ' + await bad());
  ok(!(await page.$('input[data-param-key="' + face + '.distance"]')), 'the distance box is gone while a plane is chosen');
  await shot('to-plane');
  await commit("const f = part.features.find((x) => x.id === arg); f.d = 24; return f.id", plane); await settle();
  ok(near(await vol(), v0 + 40 * 30 * 4, 1), 'the plane moved to 24 and the face followed: ' + await vol() + ' ' + await bad());
  await commit("const f = part.features.find((x) => x.id === arg); const s = Math.hypot(0.15, 1); f.to = { kind: 'fixed', o: [0, 24, 0], n: [0.15 / s, 1 / s, 0] }; return f.id", face); await settle();
  ok(near(await vol(), v0 + 40 * 30 * 4, 1), 'a tilted target through the middle of the face: ' + await vol() + ' ' + await bad());
  await shot('tilted');
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Control+z'); await settle();
  const before = await vol();
  // a face of the body, picked in the view, as the target: the other box's top (28 high)
  await page.click(`.pc-tree [data-id="${face}"]`); await settle();
  const [px, py] = await toPage([60, 28, 0]);
  await page.mouse.click(px, py); await page.waitForTimeout(500);
  const opts = await page.$$eval('[data-offsetface-to] option', (o) => o.map((x) => x.value)).catch(() => []);
  ok(opts.includes('pick'), 'with the step selected, a click on another face offers "The picked face": ' + opts.join(','));
  if (opts.includes('pick')) {
    await page.selectOption('[data-offsetface-to]', 'pick'); await settle();
    ok(near(await vol(), v0 + 40 * 30 * 8, 1), 'onto the picked face (28): ' + await vol() + ' ' + await bad());
    await shot('to-face');
  }
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Control+z'); await settle();
  ok(near(await vol(), before, 1), 'Undo goes back to the plane: ' + await vol());
  const text = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  ok(JSON.parse(text).version >= 172, 'saved as version ' + JSON.parse(text).version);
  await pc((s) => window.partcraft.openText(s, 'r.partcraft.json'), text); await settle();
  ok(near(await vol(), before, 1), 'reopened the same: ' + await vol() + ' ' + await bad());
  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ` (${h.problems.length} rate-limit lines set aside)`));
} catch (e) { await h.failed(e); }
await h.finish();
