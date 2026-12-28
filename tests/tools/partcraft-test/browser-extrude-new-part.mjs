#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-extrude-new-part.mjs — MW.1450 on /lab/partcraft: Extrude's Operation › New part while a part of an assembly is open.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session mw1450 --lab --timeout 600 -- tools/partcraft-test/browser-extrude-new-part.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/mw1450/shots'), exact: false });
const { page, ok, pc } = h;
const settle = async () => { await page.waitForTimeout(500); await pc(() => window.partcraft.built()); await page.waitForTimeout(300); };
const near = (a, b) => Math.abs(a - b) < 0.05;
try {
  const [A, P, S] = [await import(pathToFileURL(DEV + 'assembly.js')), await import(pathToFileURL(DEV + 'part.js')), await import(pathToFileURL(DEV + 'sketch.js'))];
  const { solveSketch } = await import(pathToFileURL(DEV + 'solver.js'));
  const square = (a, b) => { const k = S.newSketch(); S.addRect(k, a, b); solveSketch(k); return k; };
  const plate = P.newPart('Plate');
  const sk = P.addFeature(plate, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: square([0, 0], [100, 60]) });
  const base = P.addFeature(plate, 'extrude', { sketch: sk.id, depth: 10 });

  /** Volume and box of one instance of the open assembly, in the assembly's coordinates. */
  const inst = (i) => pc((n) => {
    const a = window.partcraft.asm, x = a.instances[n], m = window.partcraft.asmBuilds.get(x.part)?.mesh, w = window.partcraft.asmPlace.world.get(x.id);
    if (!m) return null;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let v = 0;
    const pt = (j) => [0, 1, 2].map((k) => m.positions[j * 3 + k]);
    for (let t = 0; t < m.indices.length; t += 3) {
      const [p, q, r] = [0, 1, 2].map((k) => pt(m.indices[t + k]));
      v += (p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
      for (const s of [p, q, r]) { const g = [0, 1, 2].map((k) => w[k] * s[0] + w[4 + k] * s[1] + w[8 + k] * s[2] + w[12 + k]); g.forEach((c, k) => { lo[k] = Math.min(lo[k], c); hi[k] = Math.max(hi[k], c); }); }
    }
    return { id: x.id, pid: x.part, name: a.parts[x.part].name, v, lo, hi, size: hi.map((c, k) => c - lo[k]), types: a.parts[x.part].part.features.map((f) => f.type) };
  }, i);
  const counts = () => pc(() => ({ parts: Object.keys(window.partcraft.asm.parts).length, inst: window.partcraft.asm.instances.length }));
  const addBoss = (at, depth) => pc(async ({ at, depth, feature }) => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    let id;
    window.partcraft.commit('Test', () => {
      const k = S.newSketch(); S.addRect(k, at, [at[0] + 20, at[1] + 20]);
      const sk = P.addFeature(window.partcraft.part, 'sketch', { plane: { kind: 'face', feature, face: 'end' }, sketch: k });
      id = P.addFeature(window.partcraft.part, 'extrude', { sketch: sk.id, depth }).id;
    });
    await window.partcraft.built();
    return id;
  }, { at, depth, feature: base.id });
  const pickStep = async (id) => { await page.click(`[role="treeitem"][data-id="${id}"]`); await page.waitForTimeout(400); };
  const opSelect = page.locator('select:has(option[value="part"])').first();
  const offered = () => opSelect.evaluate((s) => !/off here/.test(s.querySelector('[value="part"]').textContent));
  const bodies = () => pc(() => new Set(Array.from(window.partcraft.regen.mesh.triFace, (f) => window.partcraft.regen.faceBody?.[f] ?? 'one')).size);
  const undoKey = async (k) => { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press(k); await settle(); };
  const open = async (asm) => {
    await pc((t) => window.partcraft.openText(t, 'Rig.partcraft-asm.json'), asm);
    await page.waitForFunction(() => window.partcraft.asm && window.partcraft.asmPlace?.world.size === window.partcraft.asm.instances.length, null, { timeout: 60000 });
    await settle();
  };
  const editPart = async (id) => { await page.click(`[data-inst="${id}"]`); await settle(); await h.tool('asm-edit'); await settle(); };
  const back = async () => { await h.tool('asm-back'); await page.waitForFunction(() => window.partcraft.mode === 'assembly' && window.partcraft.asmPlace?.world.size === window.partcraft.asm.instances.length, null, { timeout: 60000 }); await settle(); };

  // New body needs Exact Solids: switched on the way a person's choice is kept
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open(); await settle();

  // 6: a part by itself
  // the first Exact Solids build loads the engine: opening waits until the page takes the file
  for (let i = 0; i < 20; i++) {
    await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), P.toJSON(plate)); await settle();
    if (await pc(() => window.partcraft.part.name === 'Plate')) break;
    await page.waitForTimeout(2000);
  }
  await pickStep(base.id);
  ok(!(await offered()) && /Edit part/.test(await page.textContent('[data-new-part-note="off"]')), 'a part by itself: New part is listed but off, with the reason');
  await opSelect.selectOption('part'); await settle();
  ok(await opSelect.inputValue() === 'add' && await pc(() => { const f = window.partcraft.part.features[1]; return f.op === 'add' && !f.toPart; }), 'picking it changes nothing');

  const asm = A.newAssembly('Rig'); A.insertPart(asm, plate);
  await open(A.toJSON(asm));
  const before = await inst(0);
  await page.click('[data-new-part-here]'); await settle();
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    window.partcraft.commit('Test', () => { const k = S.newSketch(); S.addRect(k, [0, 0], [5, 5]); const sk = P.addFeature(window.partcraft.part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: k }); P.addFeature(window.partcraft.part, 'extrude', { sketch: sk.id, depth: 5 }); });
    await window.partcraft.built();
  });
  await pickStep(await pc(() => window.partcraft.part.features[1].id));
  ok(!(await offered()), 'New part here: New part is off');
  await h.tool('asm-back'); await settle();
  await undoKey('Control+z');
  ok((await counts()).inst === 1, 'setup: the New part here trial is undone');

  // 1: Edit part, extrude on the top face, Operation › New part
  await editPart(before.id);
  const boss = await addBoss([10, 10], 30);
  await pickStep(boss);
  await opSelect.selectOption('part'); await settle();
  ok(await opSelect.inputValue() === 'part' && await page.isVisible('[data-new-part-note="on"]'), 'Operation shows New part, with what happens on the way back');
  ok(await bodies() === 2, 'the preview is a separate solid on the plate');
  ok(await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); const t = P.toJSON(window.partcraft.part); return !t.includes('toPart') && window.partcraft.part.features.at(-1).toPart === true; }), 'a file written now holds New body, not the choice');
  await h.shot('1-extrude-new-part');

  // 2: Back
  await back();
  let c = await counts();
  const after = await inst(0), made = await inst(1);
  ok(c.parts === 2 && c.inst === 2, 'two parts in the assembly: ' + JSON.stringify(c));
  ok(near(after.v, before.v) && after.types.join() === 'sketch,extrude', `the plate is as it was: ${after.v} / ${before.v}`);
  ok(made && near(made.v, 12000) && near(made.size[0], 20) && near(made.size[1], 30) && near(made.size[2], 20) && near(made.lo[1], before.hi[1]), 'the new part is 20 × 30 (up) × 20 with its foot on the top face: ' + JSON.stringify(made && { v: made.v, lo: made.lo, hi: made.hi }));
  ok(await pc(() => window.partcraft.asm.joints.length === 0 && window.partcraft.asmSel.id === window.partcraft.asm.instances[1].id), 'no joint; the new part is selected');
  ok(/was made from the extrude in Plate/.test(await h.statusText()), 'status: ' + await h.statusText());
  ok((await page.locator(`[data-inst="${made.id}"]`).count()) >= 1, 'the parts list has a line for it');
  await h.shot('2-back');

  // 3: one Undo, one Redo
  await undoKey('Control+z');
  c = await counts();
  ok(c.inst === 1 && c.parts === 1 && near((await inst(0)).v, before.v), 'one Undo: the new part is gone, the plate as before the edit');
  await undoKey('Control+y');
  c = await counts();
  ok(c.inst === 2 && near((await inst(1)).v, 12000), 'Redo brings it back');

  // 4: Edit part on the new part
  await editPart(made.id);
  ok((await pc(() => window.partcraft.part.features.map((f) => f.type).join())) === 'sketch,extrude', 'the new part has a sketch and an extrude');
  const ext = await pc(() => window.partcraft.part.features[1].id);
  await pickStep(ext);
  await pc((id) => { window.partcraft.commit('Depth', () => { window.partcraft.part.features.find((f) => f.id === id).depth = 50; }); }, ext); await settle();
  await back();
  const tall = await inst(1);
  ok(near(tall.size[1], 50) && near(tall.lo[1], before.hi[1]), '50 tall, still on the plate: ' + JSON.stringify(tall.size));

  // 7: save and open again
  const saved = await pc(() => window.partcraft.A.toJSON(window.partcraft.asm));
  ok(!saved.includes('toPart'), 'the assembly file holds no New part choice');
  await open(saved);
  const again = await inst(1);
  ok((await counts()).inst === 2 && near(again.lo[0], tall.lo[0]) && near(again.lo[1], tall.lo[1]) && near(again.size[1], 50), 'opened again: two parts, same places');

  // 5: the plate twice; the new part is made once, at the copy that was opened
  const two = A.newAssembly('Rig2'); const one = A.insertPart(two, plate); A.insertPart(two, null, { pid: one.part, place: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] });
  const V = await import(pathToFileURL(DEV + 'vec.js'));
  two.instances[1].place = V.translation([250, 0, 0]);
  await open(A.toJSON(two));
  const copy = await inst(1);
  await editPart(copy.id);
  const b2 = await addBoss([10, 10], 30);
  await pickStep(b2); await opSelect.selectOption('part'); await settle();
  await back();
  c = await counts();
  const at = await inst(2);
  ok(c.inst === 3 && c.parts === 2 && at && near(at.lo[0], copy.lo[0] + (made.lo[0] - before.lo[0])) && near(at.lo[1], copy.hi[1]), 'made once, on the copy that was opened: ' + JSON.stringify({ c, lo: at?.lo, copy: copy.lo }));
  await h.shot('5-two-copies');

  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }
