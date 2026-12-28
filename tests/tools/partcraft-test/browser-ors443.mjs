#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ors443.mjs — ORS4.43 on /lab/partcraft (mesh kernel): several named motion studies (new, rename, choose, delete, Undo, saved and
 * reopened); a kept path says how many samples it came from, is edited by its settings, and is added to a part as a Surfaces curve.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4-43 --lab --timeout 600 -- tools/partcraft-test/browser-ors443.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/ors443/shots'), exact: false, width: 1920, height: 1200 });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, shot } = h;
try {
  const [A, V, P, S] = [await import(pathToFileURL(DEV + 'assembly.js')), await import(pathToFileURL(DEV + 'vec.js')), await import(pathToFileURL(DEV + 'part.js')), await import(pathToFileURL(DEV + 'sketch.js'))];
  const { solveSketch } = await import(pathToFileURL(DEV + 'solver.js'));
  const box = (name, w, d, depth) => { const part = P.newPart(name), sk = S.newSketch(); S.addRect(sk, [0, 0], [w, d]); solveSketch(sk); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); const e = P.addFeature(part, 'extrude', { sketch: s.id, depth }); return { part, ext: e.id }; };
  const base = box('Base', 40, 40, 10), crank = box('Crank', 75, 10, 6);
  const asm = A.newAssembly('Crank');
  const i1 = A.insertPart(asm, base.part);
  const i2 = A.insertPart(asm, crank.part, { place: V.translation([0, 60, 0]) });
  A.addJoint(asm, 'revolute', { inst: i1.id, plane: { kind: 'face', feature: base.ext, face: 'end' } }, { inst: i2.id, plane: { kind: 'face', feature: crank.ext, face: 'start' } });
  const open = async (text) => {
    await pc((t) => window.partcraft.openText(t, 'Crank.partcraft-asm.json'), text);
    await page.waitForFunction(() => window.partcraft.asm?.name === 'Crank' && window.partcraft.asmPlace?.world.size === 2, null, { timeout: 60000 });
    await page.waitForTimeout(600);
  };
  await open(A.toJSON(asm));
  await h.tool('asm-motion');
  await page.waitForSelector('[data-motion]');
  const set = async (sel, v) => { await page.fill(sel, String(v)); await page.press(sel, 'Tab'); await page.waitForTimeout(150); };
  const motion = () => pc(() => JSON.parse(JSON.stringify({ m: window.partcraft.asm.motion || null, all: window.partcraft.asm.motions || null, at: window.partcraft.asm.motionAt })));
  const val = (sel) => page.inputValue(sel);
  await set('[data-motion] [data-mot-to]', 360);
  await set('[data-motion] [data-mot-steps]', 48);
  await page.selectOption('[data-motion] [data-mot-inst]', i2.id);
  await page.click('[data-motion] [data-mot-add-mid]');
  await page.click('[data-motion] [data-mot-study-new]');
  await page.waitForSelector('[data-motion] [data-mot-study]');
  let m = await motion();
  ok(m.all?.length === 2 && m.all[0].name === 'Study 1' && m.all[1].name === 'Study 2' && m.at === 1, 'New study: two named studies, the new one chosen: ' + JSON.stringify(m.all?.map((s) => s.name)));
  await set('[data-motion] [data-mot-study-name]', 'Half turn');
  await set('[data-motion] [data-mot-to]', 180);
  await page.click('[data-motion] [data-mot-run]');
  await page.waitForSelector('[data-motion] [data-mot-result]', { timeout: 60000 });
  m = await motion();
  ok(m.all[1].name === 'Half turn' && m.all[1].to === 180 && m.all[0].to === 360, 'renamed; its settings are its own (180° here, 360° in Study 1)');
  await shot('studies');
  await page.selectOption('[data-motion] [data-mot-study]', '0');
  await page.waitForTimeout(200);
  ok(await val('[data-motion] [data-mot-to]') === '360' && !(await page.$('[data-motion] [data-mot-result]')), 'choosing Study 1 shows its settings and drops the other\'s result');
  await page.click('[data-motion] [data-mot-study-delete]');
  await page.waitForTimeout(300);
  m = await motion();
  ok(m.all.length === 1 && m.all[0].name === 'Half turn' && await val('[data-motion] [data-mot-to]') === '180', 'Delete study removes it; the other is shown');
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(800);
  m = await motion();
  ok(m.all.length === 2 && await val('[data-motion] [data-mot-to]') === '360', 'Undo brings the deleted study back, card with it: ' + JSON.stringify(m.all.map((s) => [s.name, s.to])));
  const saved = await pc(() => window.partcraft.A.toJSON(window.partcraft.asm));
  ok(JSON.parse(saved).version === 34, 'saved as assembly version 34');
  await page.click('[data-motion] [data-mot-close]');
  await open(saved);
  await h.tool('asm-motion');
  await page.waitForSelector('[data-motion] [data-mot-study]');
  const names = await page.$$eval('[data-motion] [data-mot-study] option', (o) => o.map((x) => x.textContent));
  ok(names.join('|') === 'Study 1|Half turn', 'reopened: both studies are listed: ' + names.join(', '));

  // a kept path
  await page.click('[data-motion] [data-mot-run]');
  await page.waitForSelector('[data-motion] [data-mot-keep="0"]', { timeout: 60000 });
  await page.click('[data-motion] [data-mot-keep="0"]');
  await page.waitForFunction(() => window.partcraft.asm.traces?.length === 1, null, { timeout: 30000 });
  await page.click('[data-motion] [data-mot-close]');
  const tid = await pc(() => window.partcraft.asm.traces[0].id);
  await page.click('[data-trace="' + tid + '"]');
  await page.waitForSelector('[data-trace-facts]');
  ok(/Made from\s*49 samples/.test((await page.textContent('[data-trace-facts]')).replace(/\s+/g, ' ')), 'the panel says the path was made from 49 samples');
  const length = () => pc(() => +document.querySelector('[data-trace-length]').dataset.traceLength);
  const full = await length();
  await set('[data-trace-set="to"]', 180);
  await page.waitForTimeout(500);
  const half = await length();
  ok(Math.abs(half / full - 0.5) < 0.01, `edited by its settings: end 360 → 180, length ${full.toFixed(2)} → ${half.toFixed(2)} mm`);
  await set('[data-trace-set="steps"]', 12);
  await page.waitForTimeout(500);
  ok(await page.getAttribute('[data-trace-samples]', 'data-trace-samples') === '13', 'steps 12: made from 13 samples');
  await shot('trace');
  await page.selectOption('[data-trace-into]', i1.id);
  await page.click('[data-trace-curve]');
  await page.waitForTimeout(800);
  const cur = await pc((pid) => window.partcraft.asm.parts[pid].part.studies?.nurbs?.items?.map((i) => ({ name: i.name, kind: i.kind, n: i.curve.cvs.length })) || null, i1.part);
  ok(cur?.length === 1 && cur[0].kind === 'curve' && /13 samples/.test(cur[0].name), 'Add to the part: a Surfaces curve of Base: ' + JSON.stringify(cur));
  const file = await pc(() => window.partcraft.A.toJSON(window.partcraft.asm));
  await open(file);
  ok((await pc((pid) => window.partcraft.asm.parts[pid].part.studies?.nurbs?.items?.length, i1.part)) === 1, 'the curve is kept in the saved assembly');
  // the part on its own shows the curve in Surfaces
  const part = JSON.stringify(JSON.parse(file).parts[i1.part].part);
  await pc((t) => window.partcraft.openText(t, 'Base.partcraft.json'), part);
  await page.waitForTimeout(1500);
  const snap = await pc(async () => { const r = window.partcraft.surfaces.receive; return { have: window.partcraft.part.studies?.nurbs?.items?.length, receive: typeof r }; });
  ok(snap.have === 1, 'opened as a part, Base has the curve');
  await pc(() => window.partcraft.setWorkspace?.('surfaces'));
  await page.waitForTimeout(2500);
  await shot('curve-in-surfaces');
  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ` (${h.problems.length} rate-limit lines set aside)`));
} catch (e) { await h.failed(e); }
await h.finish();
