#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts
/**
 * browser-form-interpolate.mjs — MW.1791 in /lab/partcraft: a Box cage with points pulled out, Interpolate (the surface passes
 * through where they were), Undo, two picked points only, a crease with a mirror, the one-face box with no exact answer,
 * and the part saved and opened again.
 *   tools/gpu-remote/run.sh --session mw1791 --lab --timeout 270 -- tools/partcraft-test/browser-form-interpolate.mjs ip=<address>
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');

export async function run(h) {
  const { page, ok, pc, tool, shot } = h;
  const FM = await import(pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/form.js')).href);
  const wait = (ms = 250) => page.waitForTimeout(ms);
  const choose = async (id) => { await page.selectOption('[data-workspace]', id); await page.waitForFunction((id) => window.partcraft.workspace === id, id); };
  const cage = () => pc(() => window.partcraft.part.studies?.form?.cage || null);
  const depth = () => pc(() => window.partcraft.hist.undoStack.length);
  const status = async () => ((await h.statusText()) || '').trim();
  const screen = (p) => pc((p) => { const { view, host } = window.partcraft; const r = view.canvas.getBoundingClientRect(); const v = new host.THREE.Vector3(...p).project(view.camera); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; }, p);
  const look = () => pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const limits = (c, k = 1) => { let m = FM.meshOf(c); for (let i = 0; i < k; i++) m = FM.subdivide(m); const t = FM.topo(m); return c.verts.map((p, v) => FM.limitPoint(m, t, v)); };
  const worst = (c, was, k = 1, ids = was.verts.map((p, v) => v)) => { const L = limits(c, k); return Math.max(...ids.map((v) => dist(L[v], was.verts[v]))); };
  const press = async () => { await page.click('[data-form-act="interpolate"]'); await wait(500); return status(); };
  const undo = async () => { await page.keyboard.press('Control+z'); await wait(350); };
  const emptyPart = (name) => pc((name) => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 3, name, units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), name + '.partcraft.json'), name);
  /** A cage made by the test put into the running study (the pulling-out itself is the gizmo's, checked elsewhere). */
  const give = async (c) => { await pc((c) => { window.partcraft.host.setStudy('form', { cage: c, editing: null }, 'test cage'); }, c); await wait(500); };

  console.log('\n== form: interpolate (MW.1791)');
  await choose('design');
  await emptyPart('InterpTest');
  await choose('form');
  await tool('form-box');
  await page.waitForFunction(() => window.partcraft.part.studies?.form?.cage?.faces.length === 24);
  await look(); await wait(500);
  const box = await cage();
  ok(await page.locator('[data-form-act="interpolate"][data-cmd="form-interpolate"]').count() === 1 && await page.locator('[data-form-act="pull"]').count() === 1, 'the Form panel has Interpolate beside Pull');

  const pulled = structuredClone(box);
  for (const v of [0, 7, 13]) pulled.verts[v] = pulled.verts[v].map((x) => x * 1.45);
  await give(pulled);
  await look(); await wait(400);
  ok(worst(pulled, pulled) > 5, `before: the surface is up to ${worst(pulled, pulled).toFixed(2)} mm from the pulled places`);
  await shot('interp-before');
  let d0 = await depth();
  let said = await press();
  const after = await cage();
  await shot('interp-after');
  ok(/Interpolate: \d+ points moved\. The surface passes within [\d.e-]+ mm/.test(said), said);
  ok(worst(after, pulled) < 0.05, `the smooth surface passes through the old places: ${worst(after, pulled).toExponential(1)} mm`);
  ok(await depth() === d0 + 1 && (await page.textContent('[data-interp-said]')).trim() === said, 'one undo step; the panel shows the error reached');
  await undo();
  ok(JSON.stringify((await cage()).verts) === JSON.stringify(pulled.verts) && await depth() === d0 && await page.locator('[data-interp-said]').count() === 0, 'Undo: one step gives the old cage');

  // two picked points only: Shift+click the two pulled corners nearest the eye
  const eye = await pc(() => { const c = window.partcraft.view.camera.position; return [c.x, c.y, c.z]; });
  const order = pulled.verts.map((p, v) => v).sort((a, b) => dist(pulled.verts[a], eye) - dist(pulled.verts[b], eye));
  await page.keyboard.press('Escape');
  for (const [i, v] of order.slice(0, 2).entries()) {
    const [x, y] = await screen(pulled.verts[v]);
    if (i) await page.keyboard.down('Shift');
    await page.mouse.click(x, y); await wait(250);
    if (i) await page.keyboard.up('Shift');
  }
  said = await press();
  const some = await cage();
  const moved = some.verts.map((p, v) => v).filter((v) => dist(some.verts[v], pulled.verts[v]) > 0);
  await shot('interp-two');
  ok(moved.length === 2 && /2 points moved/.test(said) && worst(some, pulled, 1, moved) < 0.05, `two picked: only points ${moved.join(', ')} move and the surface passes through their places: ${said}`);
  await undo();
  await page.keyboard.press('Escape'); await wait(200);

  // a half-sharp crease and a mirror
  const sym = FM.setSymmetry(FM.crease(pulled, [FM.ek(pulled.faces[0][0], pulled.faces[0][1])], 2.5), 'x');
  await give(sym);
  said = await press();
  const sy = await cage(), pt = FM.partners(sy);
  await shot('interp-crease-mirror');
  ok(worst(sy, sym, 3) < 0.05 && JSON.stringify(sy.creases) === JSON.stringify(sym.creases) && sy.sym?.axis === 'x' && pt.every((j, i) => j >= 0 && Math.abs(sy.verts[i][0] + sy.verts[j][0]) < 1e-9), `crease 2.5 and mirror kept, surface within ${worst(sy, sym, 3).toExponential(1)} mm: ${said}`);

  // one face a side, one corner pulled: no exact answer
  const cube = FM.box(1, 1, 1); cube.verts[0] = cube.verts[0].map((x) => x * 2);
  await give(cube);
  await look(); await wait(300);
  said = await press();
  const near = await cage();
  await shot('interp-noexact');
  ok(/cannot put the surface through every old place.*10\.8.* mm is still left/.test(said) && near.verts.every((p) => p.every(Number.isFinite)), said);

  // save, open again, same shape
  await give(pulled);
  await press();
  const made = await cage();
  const saved = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
  await emptyPart('Other');
  await choose('design');
  await pc((s) => window.partcraft.openText(typeof s === 'string' ? s : JSON.stringify(s), 'InterpTest.partcraft.json'), saved);
  await choose('form'); await wait(500);
  const again = await cage();
  ok(JSON.stringify(again) === JSON.stringify(made) && worst(again, pulled) < 0.05, 'saved and opened again: the same cage, the same shape');
  await look(); await shot('interp-reopened');
  ok(h.problems.length === 0, 'form interpolate: no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const a0 = cliArgs();
  if (!process.argv.includes('--out')) a0.out = path.join(REPO, 'tmp/shots/mw1791');
  const h = await startHarness({ ...a0, exact: false });
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
