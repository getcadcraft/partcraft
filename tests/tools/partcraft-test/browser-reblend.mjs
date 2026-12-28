#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: fixtures/step/rounded.step
/**
 * browser-reblend.mjs — MW.1353, Replace a round, on /lab/partcraft (headless Chromium, the mesh kernel).
 * A block whose four upright edges are rounded 3 mm is written as STEP, opened through File > Open, and each round is changed by
 * real clicks in the view and typed sizes; volumes are compared with the same block built that way. Then a built part.
 *   PC_EXACT=0 node tools/partcraft-test/browser-reblend.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const TMP = path.join(REPO, 'tmp/mw1353');
fs.mkdirSync(TMP, { recursive: true });
const FX = JSON.parse(fs.readFileSync(path.join(HERE, 'reblend-fixtures.json'), 'utf8'));   // node tools/partcraft-test/reblend-fixtures.mjs
const CORNERS = [[0, 0], [60, 0], [60, 40], [0, 40]];
const NATIVE = FX.native;
const STEP = path.join(TMP, 'rounded-block.step');
fs.writeFileSync(STEP, FX.step);

const { state } = cliArgs();
console.log('starting the browser');
process.on('exit', (c) => console.log('node exit ' + c));
const h = await startHarness({ state, out: path.join(TMP, 'shots'), exact: false }).catch((e) => { console.log('could not start: ' + (e?.stack || e)); process.exitCode = 1; throw e; });
const { page, ok, pc, built, shot } = h;
const near = (a, b) => Math.abs(a - b) <= Math.abs(b) * 1e-3;
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };
const last = () => pc(() => {
  const p = window.partcraft, f = p.part.features.filter((x) => x.type === 'reblend').pop();
  if (!f) return null;
  const r = p.regen.results.get(f.id);
  return { id: f.id, kind: f.kind, size: f.size, faces: f.faces.map((x) => x.name), status: r?.status, message: r?.message || '', vol: p.regen.stats.volume };
});
/** Look at a corner from its diagonal and give the screen spot of a model point. */
const spot = (corner, pt) => pc(({ corner, pt }) => {
  const v = window.partcraft.view, cam = v.camera, t = v.controls.target;
  const dx = corner[0] ? 1 : -1, dy = corner[1] ? 1 : -1;
  t.set(30, 20, 10); cam.position.set(30 + dx * 110, 20 + dy * 100, 75); cam.up.set(0, 0, 1); cam.lookAt(t); v.controls.update(); cam.updateMatrixWorld(); v.render();
  const w = new cam.position.constructor(...pt).project(cam), r = v.canvas.getBoundingClientRect();
  return [r.left + (w.x + 1) / 2 * r.width, r.top + (1 - w.y) / 2 * r.height];
}, { corner, pt });
const onRound = (c, r = 3) => { const sx = c[0] ? -1 : 1, sy = c[1] ? -1 : 1, k = r * Math.SQRT1_2; return [c[0] + sx * r - sx * k, c[1] + sy * r - sy * k, 9]; };
const click = async (corner, pt) => { const [x, y] = await spot(corner, pt); await page.mouse.move(x, y); await page.waitForTimeout(150); await page.mouse.click(x, y); await page.waitForTimeout(250); await settle(); };
const addStep = async () => { const n = await pc(() => window.partcraft.part.features.length); await h.tool('reblend'); await page.waitForFunction((k) => window.partcraft.part.features.length === k + 1, n); await settle(); };
const sizeIn = async (v) => { const inp = page.locator('input[data-param-key$=".size"]').first(); await inp.fill(String(v)); await inp.press('Enter'); await settle(); };
const done = async () => { await page.getByRole('button', { name: /Done picking/ }).first().click(); await settle(); };
const openText = async (text, name) => { await pc(({ text, name }) => window.partcraft.openText(text, name), { text, name }); await settle(); };

try {
  console.log('\n== A STEP block with 3 mm rounds');
  await page.setInputFiles('[data-file]', STEP);
  await page.waitForSelector('.pc-dialog');
  await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1);
  await settle();
  const v0 = await pc(() => window.partcraft.regen.stats.volume);
  await addStep();
  ok(/click a round or chamfer face/.test(await h.statusText()), 'the command asks for a face: ' + (await h.statusText()));
  await click(CORNERS[0], onRound(CORNERS[0]));
  let s = await last();
  ok(s.faces.length === 1 && s.kind === 'fillet' && Math.abs(s.size - 3) < 1e-3, `one click on the round: ${s.kind} ${s.size} (${s.faces})`);
  ok(/found fillet 3 mm/.test(await page.textContent('[data-props]')), 'Properties says "found fillet 3 mm"');
  ok(await page.locator('input[data-param-key$=".size"]').first().inputValue() === '3', 'Radius shows 3');
  await click(CORNERS[0], onRound(CORNERS[0]));
  s = await last();
  ok(s.faces.length === 0 && s.size === 0, 'a second click drops it');
  await click(CORNERS[0], onRound(CORNERS[0]));
  await sizeIn(6); await done();
  s = await last();
  const w1 = FX.want.w1;
  ok(s.status === 'ok' && near(s.vol, w1), `radius 6: ${s.status} ${s.message} volume ${s.vol.toFixed(2)} (built ${w1.toFixed(2)}, was ${v0.toFixed(2)})`);
  await shot('mw1353-r6');
  const step1 = s.id;

  await addStep();
  await click(CORNERS[1], onRound(CORNERS[1]));
  await page.locator('[data-props] select.pc-select').filter({ hasText: 'Chamfer' }).first().selectOption('chamfer'); await settle();
  await sizeIn(2); await done();
  s = await last();
  const w2 = FX.want.w2;
  ok(s.kind === 'chamfer' && s.status === 'ok' && near(s.vol, w2), `chamfer 2 on another corner: ${s.status} ${s.message} ${s.vol.toFixed(2)} (built ${w2.toFixed(2)})`);
  await shot('mw1353-chamfer');
  await page.keyboard.press('Control+z'); await settle();
  const u = await last();
  await page.keyboard.press('Control+y'); await settle();
  const rd = await last();
  ok(u.size !== 2 && rd.size === 2 && near(rd.vol, w2), `Undo (size ${u.size}) and Redo (size ${rd.size})`);

  console.log('\n== Two at once, one picked by a side edge');
  await addStep();
  await click(CORNERS[2], onRound(CORNERS[2]));
  await click(CORNERS[3], [3, 40, 9]);
  s = await last();
  ok(s.faces.length === 2, `a face and a side edge picked two rounds (${s.faces}); status: ${await h.statusText()}`);
  await sizeIn(1.5); await done();
  s = await last();
  const w3 = FX.want.w3;
  ok(s.status === 'ok' && near(s.vol, w3), `both to 1.5: ${s.status} ${s.message} ${s.vol.toFixed(2)} (built ${w3.toFixed(2)})`);
  await shot('mw1353-two');

  console.log('\n== A size that does not fit, then save and open');
  await sizeIn(80);
  s = await last();
  ok(s.status === 'error' && /(does|do) not fit/.test(s.message) && !/Keep the far edge/.test(s.message) && near(s.vol, w2), `radius 80 refused, nothing changed: "${s.message}"`);
  await sizeIn(1.5);
  const saved = await pc(() => window.partcraft.toJSON ? window.partcraft.toJSON() : JSON.stringify(window.partcraft.part));
  await openText(saved, 'rounded-block.partcraft.json');
  s = await last();
  ok(s.status === 'ok' && near(s.vol, w3), `saved and opened again: ${s.vol.toFixed(2)}`);
  await page.locator(`.pc-node[data-id="${step1}"]`).first().click(); await page.waitForTimeout(300);
  await sizeIn(5);
  s = await last();
  const w4 = FX.want.w4;
  ok(s.status === 'ok' && near(s.vol, w4), `the first step edited later (6 to 5): ${s.vol.toFixed(2)} (built ${w4.toFixed(2)}) ${s.message}`);

  console.log('\n== A built part: one Fillet step over four edges');
  await openText(NATIVE, 'built.partcraft.json');
  const before = await pc(() => JSON.stringify(window.partcraft.part.features));
  await addStep();
  await click(CORNERS[0], onRound(CORNERS[0]));
  await sizeIn(1); await done();
  s = await last();
  const w5 = FX.want.w5;
  ok(s.status === 'ok' && near(s.vol, w5), `one edge to 1: ${s.status} ${s.message} ${s.vol.toFixed(2)} (built ${w5.toFixed(2)})`);
  const after = await pc(() => JSON.stringify(window.partcraft.part.features.slice(0, -1)));
  ok(after === before, 'the Fillet step and the steps before it are unchanged');
  const row = await page.locator(`.pc-node[data-id="${s.id}"]`).first().textContent();
  ok(/Replace a round|Reblend/.test(row) && /R 1/.test(row), `history row: "${row.trim()}"`);
  await shot('mw1353-built');

  console.log('\n== A round meeting other rounds, and a flat face');
  await addStep();
  await click(CORNERS[1], [60, 20, 20]);
  s = await last();
  ok(s.faces.length === 0, `a flat face is not taken: "${await h.statusText()}"`);
  await done();
  const rounded = fs.readFileSync(path.join(REPO, 'fixtures/step/rounded.step'));
  await page.setInputFiles('[data-file]', { name: 'rounded.step', mimeType: 'application/step', buffer: rounded });
  await page.waitForSelector('.pc-dialog');
  await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1);
  await settle();
  const vr = await pc(() => window.partcraft.regen.stats.volume);
  await addStep();
  // choose a round face of it in the page and click it there
  const at = await pc(() => {
    const p = window.partcraft, v = p.view, cam = v.camera;
    v.view('iso'); cam.updateMatrixWorld();
    const m = p.regen.mesh, r = v.canvas.getBoundingClientRect();
    const cyl = new Set(p.regen.faces.map((f, i) => (f.type === 'cylinder' ? i : -1)));
    const out = [];
    for (let t = 0; t < m.indices.length / 3; t++) {
      if (!cyl.has(m.triFace[t])) continue;
      const c = [0, 1, 2].map((k) => [0, 1, 2].reduce((a, q) => a + m.positions[m.indices[t * 3 + q] * 3 + k], 0) / 3);
      const w = new cam.position.constructor(...c).project(cam);
      out.push([r.left + (w.x + 1) / 2 * r.width, r.top + (1 - w.y) / 2 * r.height]);
    }
    return out.filter((_, i) => i % Math.max(1, Math.floor(out.length / 12)) === 0);
  });
  let said = '';
  for (const [x, y] of at) { await page.mouse.click(x, y); await page.waitForTimeout(300); said = await h.statusText(); if (/cannot|can't|not a plain|replaced/i.test(said)) break; }
  s = await last();
  ok(s.faces.length === 0 && /fillet meeting another|not a plain|not flat/.test(said), `a round that meets other rounds is refused with the reason: "${said}"`);
  ok(near(await pc(() => window.partcraft.regen.stats.volume), vr), 'nothing changed');

  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
