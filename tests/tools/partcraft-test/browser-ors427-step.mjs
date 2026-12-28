#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ors427-step.mjs — ORS4.27 on /lab/partcraft: an opened STEP solid. Offset face on a flat face and on the round wall of its hole.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4b-27 --lab --timeout 600 -- tools/partcraft-test/browser-ors427-step.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/ors427-step/shots'), exact: false, width: 1600, height: 1000 });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, built, shot } = h;
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };
const vol = () => pc(() => window.partcraft.regen.stats?.volume);
const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([id, r]) => id + ': ' + r.message).join(' | '));
const commit = (fn, arg) => pc(async ({ fn, arg }) => { const P = await import('/assets/apps/partcraft/dev/part.js'); let id; window.partcraft.host.commit('Test', () => { id = new Function('P', 'part', 'arg', fn)(P, window.partcraft.part, arg); }); return id; }, { fn, arg });
try {
  await pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'Part1.partcraft.json'));
  await settle();
  await page.setInputFiles('[data-file]', path.join(REPO, 'tools/partcraft-test/fixtures/block-hole.step'));
  await page.waitForSelector('.pc-dialog, [data-step-open-as]', { timeout: 60000 }).catch(() => {});
  await page.click('.pc-dialog button[data-key="new"]').catch(() => {});
  await page.waitForFunction(() => window.partcraft.part.features.length >= 1, null, { timeout: 60000 });
  await settle();
  const faces = await pc(() => window.partcraft.regen.faces.map((f) => ({ name: f.name, type: f.type, r: f.r, n: f.n, area: f.area, at: f.at })));
  const v0 = await vol();
  const hole = faces.find((f) => f.type === 'cylinder');
  const flat = faces.filter((f) => f.type === 'plane').sort((a, b) => b.area - a.area)[0];
  ok(v0 > 0 && hole && flat && !(await bad()), `the STEP solid opened: ${v0.toFixed(1)} mm3, ${faces.length} faces, hole radius ${hole?.r} ${await bad()}`);
  const add = (name, d) => commit("return P.addFeature(part, 'offsetface', { faces: [{ name: arg[0] }], distance: arg[1] }).id", [name, d]);
  const a = await add(flat.name, 2); await settle();
  const v1 = await vol();
  ok(!(await bad()) && Math.abs(v1 - v0 - flat.area * 2) < flat.area * 0.02, `the largest flat face out 2 mm: ${v1.toFixed(1)} (was ${v0.toFixed(1)}, face ${flat.area.toFixed(1)} mm2) ${await bad()}`);
  // the hole's depth after the step, from what the volume gives when its radius shrinks by 1
  const b = await add(hole.name, 1); await settle();
  const after = await pc((n) => window.partcraft.regen.faces.find((f) => f.name === n), hole.name);
  const v2 = await vol();
  ok(!(await bad()) && after?.type === 'cylinder' && Math.abs(after.r - (hole.r - 1)) < 1e-6 && v2 > v1, `the hole's wall offset 1 mm: radius ${after?.r} (was ${hole.r}), ${v2.toFixed(1)} mm3 ${await bad()}`);
  await page.click(`.pc-tree [data-id="${b}"]`); await settle();
  ok(await page.$('[data-offsetface-volume]') !== null && await page.$(`input[data-param-key="${b}.distance"]`) !== null, 'the step shows its volume and an editable distance');
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(400);
  await shot('step-offset');
  const text = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  await pc((s) => window.partcraft.openText(s, 's.partcraft.json'), text); await settle();
  ok(Math.abs((await vol()) - v2) < 0.5 && !(await bad()), 'saved and reopened the same: ' + (await vol()).toFixed(1));
  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  void a;
} catch (e) { await h.failed(e); }
await h.finish();
