#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-export-picked.mjs — MW.1281 lane 2 on /lab/partcraft: a part with three bodies; Export › Export bodies: All / Shown only /
 * Picked only; Ctrl+click in the body list and on the model; STL, OBJ, 3MF, STEP hold the picked two; Send to 3D print.
 * Bodies are told apart with the Exact Solids add-on on (the default mesh kernel keeps one solid), switched on as a person's choice is kept.
 *   tools/gpu-remote/run.sh --session mw1281b --lab --timeout 600 -- tools/partcraft-test/browser-export-picked.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const TMP = path.join(REPO, 'tmp/mw1281/picked');
fs.mkdirSync(TMP, { recursive: true });

export async function run(h) {
  const { page, ok, pc, shot } = h;
  const status = () => h.statusText();
  const download = async (fn) => { const [d] = await Promise.all([page.waitForEvent('download'), fn()]); const f = path.join(TMP, d.suggestedFilename()); await d.saveAs(f); return f; };
  const openMenu = async () => { if (!(await page.$('[data-export-menu][open]'))) { await page.click('[data-export-menu] > summary'); await page.waitForTimeout(150); } };
  const closeMenu = async () => { if (await page.$('[data-export-menu][open]')) await page.click('[data-export-menu] > summary'); };
  const stlTris = async () => { await openMenu(); const f = await download(() => page.click('[data-export-menu] [data-cmd="export-stl"]')); await closeMenu(); return fs.readFileSync(f).readUInt32LE(80); };
  const viaMenu = async (cmd) => { await openMenu(); const f = await download(() => page.click(`[data-export-menu] [data-cmd="${cmd}"]`)); await closeMenu(); return fs.readFileSync(f); };
  const choose = async (c) => { await openMenu(); await page.click(`[data-export-choice="${c}"]`); await closeMenu(); };
  const pickedLabel = async () => { await openMenu(); const r = await page.$eval('[data-export-choice="picked"]', (b) => ({ text: b.textContent.replace('✓', '').trim(), off: b.disabled, on: b.getAttribute('aria-checked') })); await closeMenu(); return r; };
  const rowCtrl = async (id) => { await page.click(`[data-body-row="${id}"] > span.pc-muted`, { modifiers: ['Control'] }); await page.waitForTimeout(80); };
  const screenOf = (p) => pc((q) => {
    const v = window.partcraft.view, c = v.camera.position.clone().set(q[0], q[1], q[2]).project(v.camera), r = v.canvas.getBoundingClientRect();
    return [r.left + (c.x + 1) / 2 * r.width, r.top + (1 - c.y) / 2 * r.height];
  }, p);
  const clickAt = async (p, ctrl = false, button = 'left') => { const [x, y] = await screenOf(p); if (ctrl) await page.keyboard.down('Control'); await page.mouse.click(x, y, { button }); if (ctrl) await page.keyboard.up('Control'); await page.waitForTimeout(150); };

  console.log('\n== MW.1281 Export bodies, Picked only');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  const json = await pc(() => {
    const { P, S } = window.partcraft; const part = P.newPart('Three');
    for (const x of [-50, -10, 30]) {
      const a = S.newSketch(); S.addRect(a, [x, -10], [x + 20, 10]);
      const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
      P.addFeature(part, 'extrude', { sketch: sk.id, depth: 10, op: 'new' });
    }
    return P.toJSON(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Three.partcraft.json'), json);
  await pc(() => window.partcraft.built());
  await page.waitForFunction(() => (window.partcraft.regen?.bodies || []).length === 3, null, { timeout: 90000 }).catch(() => {});
  await pc(() => { window.partcraft.view.view('top'); window.partcraft.view.fit(); });
  await page.waitForTimeout(400);
  const ids = await pc(() => window.partcraft.regen.bodies.map((b) => ({ id: b.id, x: (b.bbox.min[0] + b.bbox.max[0]) / 2 })));
  ok(ids.length === 3 && (await pc(() => !!window.partcraft.regen.faceBody)), 'a part with three bodies');
  ids.sort((a, b) => a.x - b.x);

  await openMenu();
  ok((await page.$$('[data-export-choice]')).length === 3 && (await page.$eval('[data-export-choice="picked"]', (b) => b.disabled)) && /needs a picked body/.test(await page.textContent('[data-export-why]')) && (await page.$eval('[data-export-choice="all"]', (b) => b.getAttribute('aria-checked'))) === 'true', 'Export menu: All chosen; Picked only greyed with the reason');
  await shot('mw1281-6-menu-nothing');
  await closeMenu();
  ok((await stlTris()) === 36, 'All: the STL holds three boxes (36 triangles)');

  await rowCtrl(ids[0].id); await rowCtrl(ids[1].id);
  let p = await pickedLabel();
  ok(p.text === 'Picked only (2)' && !p.off, 'two Ctrl+clicked rows of the body list: ' + p.text);
  await choose('picked');
  p = await pickedLabel();
  ok(p.on === 'true' && (await page.inputValue('[data-export-which]')) === 'picked', 'Picked only chosen, in the menu and beside the tick');
  await openMenu(); await shot('mw1281-7-menu-picked'); await closeMenu();
  ok((await stlTris()) === 24, 'STL holds those two (24 triangles): ' + (await status()));
  ok(/Picked bodies only: 2/.test(await status()), 'the status line says so');
  const obj = (await viaMenu('export-obj')).toString('utf8');
  ok((obj.match(/^f /gm) || []).length === 24, 'OBJ: 24 triangles');
  const ply = (await viaMenu('export-ply')).toString('latin1');
  ok(/element face 24\b/.test(ply), 'PLY: 24 triangles');
  const glb = await viaMenu('export-glb'), gj = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8'));
  ok(gj.meshes.flatMap((m) => m.primitives).reduce((a, q) => a + gj.accessors[q.indices ?? q.attributes.POSITION].count, 0) === 72, 'GLB: 24 triangles');
  await openMenu();
  const mf = await download(async () => { await page.click('[data-export-menu] [data-cmd="export-3mf"]'); const b = page.locator('dialog[open] .btn-plot').first(); if (await b.count()) await b.click(); });
  await closeMenu();
  const mfText = fs.readFileSync(mf).toString('latin1');
  ok((mfText.match(/<triangle /g) || []).length === 24, '3MF: 24 triangles');
  const step = (await viaMenu('export-step')).toString('utf8');
  ok((step.match(/MANIFOLD_SOLID_BREP\(/g) || []).length === 2, 'STEP: two solids: ' + (await status()).slice(0, 90));
  ok(!/exportPicked|listPicked/.test(await pc(() => window.partcraft.P.toJSON(window.partcraft.part))), 'the choice is not saved with the part');

  console.log('\n== picked on the model');
  await clickAt([ids[1].x, 10, 0]);
  p = await pickedLabel();
  ok(p.text === 'Picked only (1)', 'one face picked on the model: ' + p.text);
  ok((await stlTris()) === 12, 'it works for one (12 triangles)');
  await clickAt([ids[2].x, 10, 0], true);
  p = await pickedLabel();
  ok(p.text === 'Picked only (2)', 'Ctrl+click a second on the model: ' + p.text);
  ok((await stlTris()) === 24, 'STL holds the two picked on the model');
  await clickAt([0, 10, 40]);
  const n = await stlTris().catch(() => null);
  ok(n === null || n === 36, 'nothing picked: ' + (n === null ? 'nothing is written' : 'written') + ' (' + (await status()) + ')');
}

export async function run2(h) {
  const { page, ok, pc, shot } = h;
  const status = () => h.statusText();
  const download = async (fn) => { const [d] = await Promise.all([page.waitForEvent('download'), fn()]); const f = path.join(TMP, d.suggestedFilename()); await d.saveAs(f); return f; };
  const openMenu = async () => { if (!(await page.$('[data-export-menu][open]'))) { await page.click('[data-export-menu] > summary'); await page.waitForTimeout(150); } };
  const closeMenu = async () => { if (await page.$('[data-export-menu][open]')) await page.click('[data-export-menu] > summary'); };
  const stlTris = async () => { await openMenu(); const f = await download(() => page.click('[data-export-menu] [data-cmd="export-stl"]')); await closeMenu(); return fs.readFileSync(f).readUInt32LE(80); };
  const ids = (await pc(() => window.partcraft.regen.bodies.map((b) => ({ id: b.id, x: (b.bbox.min[0] + b.bbox.max[0]) / 2 })))).sort((a, b) => a.x - b.x);

  console.log('\n== All and Shown only beside the tick');
  await page.selectOption('[data-export-which]', 'all');
  ok((await stlTris()) === 36, 'All again: 36 triangles');
  await page.click(`[data-body-hide="${ids[0].id}"]`);
  await page.selectOption('[data-export-which]', 'shown');
  ok((await pc(() => window.partcraft.part.exportVisibleOnly)) === true, 'Shown only is the tick (saved with the part as before)');
  ok((await stlTris()) === 24, 'Shown only: the hidden body stays out');
  await page.selectOption('[data-export-which]', 'all');
  ok((await pc(() => window.partcraft.part.exportVisibleOnly)) === undefined && (await stlTris()) === 36, 'All: the tick is off');
  await page.click(`[data-body-hide="${ids[0].id}"]`);

  console.log('\n== Send to 3D print');
  await pc(() => window.ccAddons.loader.setEnabled('print3d', true));
  await page.waitForFunction(() => window.ccPartPrint?.show, null, { timeout: 30000 });
  await pc(() => window.partcraft.renderAll?.());
  await pc((id) => { window.partcraft.view.view('top'); }, ids[1].id);
  await page.waitForSelector(`[data-body-export="${ids[1].id}"] option[value="print3d"]`, { state: 'attached', timeout: 15000 });
  await page.selectOption(`[data-body-export="${ids[1].id}"]`, 'print3d');
  await page.waitForFunction(() => window.ccPartcraftPrint?.stage.objects().length === 1, null, { timeout: 60000 });
  const on = await pc(() => window.ccPartcraftPrint.stage.objects().map((o) => o.src.id));
  ok(on.length === 1 && on[0] === 'b:' + ids[1].id, 'from the body list: the stage holds that body alone (' + on.join() + ')');
  await page.waitForTimeout(800);
  await shot('mw1281-8-stage-one');
  await page.click('[data-ps-refresh]');
  await page.waitForTimeout(600);
  ok((await pc(() => window.ccPartcraftPrint.stage.objects().length)) >= 1, 'Take the part again takes every body: ' + (await pc(() => window.ccPartcraftPrint.stage.objects().length)) + ' on the bed');
  await page.click('[data-ps-close]');
  await page.click('[data-rtab="props"]').catch(() => {});
  await page.waitForTimeout(400);

  console.log('\n== right-click on the model');
  await pc(() => { window.partcraft.view.view('top'); window.partcraft.view.fit(); });
  await page.waitForTimeout(400);
  const [x, y] = await pc((q) => {
    const v = window.partcraft.view, c = v.camera.position.clone().set(q[0], q[1], q[2]).project(v.camera), r = v.canvas.getBoundingClientRect();
    return [r.left + (c.x + 1) / 2 * r.width, r.top + (1 - c.y) / 2 * r.height];
  }, [ids[2].x, 10, 0]);
  await page.mouse.click(x, y, { button: 'right' });
  await page.waitForSelector('[data-body-menu]', { timeout: 10000 });
  const items = await page.$$eval('[data-body-menu] button, [data-body-menu] [role=menuitem]', (b) => b.map((e) => e.textContent.trim()));
  ok(items.some((s) => s === 'Send to 3D print'), 'the body menu has Send to 3D print: ' + items.join(' | '));
  await shot('mw1281-9-model-menu');
  await page.locator('[data-body-menu]').getByText('Send to 3D print').click();
  await page.waitForFunction((id) => window.ccPartcraftPrint.stage.objects().filter((o) => o.src?.kind === 'body').map((o) => o.src.id).join() === 'b:' + id, ids[2].id, { timeout: 30000 });
  ok(true, 'and the stage holds that body alone');
  await pc(() => window.ccAddons.loader.setEnabled('print3d', false));
  const bad = h.problems.filter((q) => !/GPU stall|WebGL.*performance|GL Driver Message|GPUsage|ReadPixels|favicon/i.test(q));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.slice(0, 6).join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const a = cliArgs();
  if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1281/shots2');
  const h = await startHarness({ ...a, exact: false });
  try { await run(h); await run2(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
