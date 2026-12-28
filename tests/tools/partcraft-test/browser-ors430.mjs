#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ors430.mjs — ORS4.30 on /lab/partcraft: a sheet rule saved from a Base flange and picked on another part, a new flange
 * starting with its relief, and Convert to sheet metal listing the bend radii.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4-30 --lab --timeout 600 -- tools/partcraft-test/browser-ors430.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/ors430/shots'), exact: false, width: 1600, height: 1100 });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, built, shot } = h;
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };
const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([id, r]) => id + ': ' + r.message).join(' | '));
const feature = (type) => pc((t) => window.partcraft.part.features.filter((f) => f.type === t).at(-1), type);
const open = async (make, arg) => {
  await pc(async ({ src, arg }) => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    await window.partcraft.openText(P.toJSON(new Function('P', 'S', 'arg', src)(P, S, arg)), 'S.partcraft.json');
  }, { src: make, arg });
  await settle();
};
const PLATE = "const part = P.newPart('Plate'); const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(part, 'sheetbase', { sketch: s.id, t: arg, r: 2, k: 0.44 }); return part;";
const select = async (type) => { const id = (await feature(type)).id; await page.click(`.pc-tree [data-id="${id}"]`); await settle(); };
try {
  await pc(() => window.localStorage.removeItem('partcraft.sheetRules'));
  await open(PLATE, 1.5);
  await select('sheetbase');
  await page.click('[data-sheet-rules-block] > summary');
  await page.fill('[data-sheet-rule="name"]', 'Shop steel');
  await page.fill('[data-sheet-rule="material"]', 'Mild steel');
  await page.selectOption('[data-sheet-rules-block] .pc-props select >> nth=1', 'slit');
  await page.click('[data-sheet-rule-save]'); await settle();
  ok((await feature('sheetbase')).rule?.name === 'Shop steel', 'saved as a rule and noted on the part');
  await shot('rule-saved');
  await open(PLATE, 3);
  await select('sheetbase');
  await page.click('[data-sheet-rules-block] > summary');
  await page.selectOption('[data-sheet-rule-pick]', 'Shop steel'); await settle();
  const b = await feature('sheetbase');
  ok(b.t === 1.5 && b.rule?.relief === 'slit' && !(await bad()), `picked on another part: t ${b.t}, relief ${b.rule?.relief} ${await bad()}`);
  await shot('rule-picked');
  await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="sheetflange"]'); await settle();
  ok((await feature('sheetflange')).relief === 'slit', 'a new flange starts with the rule\'s relief: ' + (await feature('sheetflange')).relief);
  await page.keyboard.press('Escape'); await settle();
  await select('sheetbase');
  await page.click('[data-sheet-rule-delete]'); await settle();
  ok((await pc(() => JSON.parse(window.localStorage.getItem('partcraft.sheetRules')).length)) === 0 && (await feature('sheetbase')).t === 1.5, 'deleted from the list, the part keeps its figures');
  // the radii of an imported kind of solid: an L with a 2 mm inside bend made as a plain extrude
  await open("const part = P.newPart('L'); const sk = S.newSketch(); const a = S.addLine(sk, [4, 0], [40, 0]); const b = S.addLine(sk, a.p2, [40, 2]); const c = S.addLine(sk, b.p2, [4, 2]); const d = S.addArc(sk, [4, 4], [2, 4], c.p2); const e = S.addLine(sk, d.s, [2, 30]); const f = S.addLine(sk, e.p2, [0, 30]); const g = S.addLine(sk, f.p2, [0, 4]); S.addArc(sk, [4, 4], g.p2, a.p1); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 50 }); return part;", null);
  const face = await pc(() => { const fs = window.partcraft.regen.faces.filter((f) => f.type === 'plane' && Math.abs(Math.abs(f.n[1]) - 1) < 1e-6).sort((a, b) => b.area - a.area); return fs[0] && { name: fs[0].name, at: fs[0].at }; });
  if (face) {
    await pc(async (face) => { const P = await import('/assets/apps/partcraft/dev/part.js'); window.partcraft.host.commit('Test', () => P.addFeature(window.partcraft.part, 'sheetconvert', { face, r: 2, k: 0.44 })); }, face);
    await settle(); await select('sheetconvert');
  }
  const radii = await page.getAttribute('[data-sheet-radii]', 'data-sheet-radii', { timeout: 8000 }).catch(() => null);
  ok(radii === '2', 'Convert to sheet metal lists the radius it found: ' + radii + ' ' + await bad());
  await shot('convert-radii');
  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
