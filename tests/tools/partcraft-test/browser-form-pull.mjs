#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-form-pull.mjs — 0.16 MW.1256 in /lab/partcraft, by real clicks: an opened STL ball of 80 mm, a 100 mm Box cage, Pull
 * (every point, then the four of a picked face), Undo, Gap 2, No farther than 10 with the cage far off, symmetry, and the refusal in a part with no body.
 *   tools/gpu-remote/run.sh --session mw1256 --lab --timeout 600 -- tools/partcraft-test/browser-form-pull.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');

/** An ASCII STL ball of radius R (latitude/longitude, outward winding), Z up as STL files are. */
function ballStl(R, ns = 96) {
  const at = (i, j) => { const th = Math.PI * i / ns, ph = 2 * Math.PI * j / ns; return [R * Math.sin(th) * Math.cos(ph), R * Math.sin(th) * Math.sin(ph), R * Math.cos(th)].map((v) => +v.toFixed(7) + 0); };
  const out = ['solid ball'];
  const tri = (a, b, c) => out.push('facet normal 0 0 0', 'outer loop', ...[a, b, c].map((p) => 'vertex ' + p.join(' ')), 'endloop', 'endfacet');
  for (let i = 0; i < ns; i++) for (let j = 0; j < ns; j++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    if (i < ns - 1) tri(a, b, c);
    if (i > 0) tri(a, c, d);
  }
  out.push('endsolid ball');
  return out.join('\n');
}

export async function run(h) {
  const { page, ok, pc, built, tool, shot } = h;
  const FM = await import(pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/form.js')).href);
  const wait = (ms = 200) => page.waitForTimeout(ms);
  const choose = async (id) => { await page.selectOption('[data-workspace]', id); await page.waitForFunction((id) => window.partcraft.workspace === id, id); };
  const study = () => pc(() => window.partcraft.part.studies?.form || null);
  const depth = () => pc(() => window.partcraft.hist.undoStack.length);
  const status = async () => ((await h.statusText()) || '').trim();
  const screen = (p) => pc((p) => { const { view, host } = window.partcraft; const r = view.canvas.getBoundingClientRect(); const v = new host.THREE.Vector3(...p).project(view.camera); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; }, p);
  const look = () => pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  const radii = async () => { const c = (await study()).cage, m = FM.subdivide(FM.meshOf(c)), t = FM.topo(m); return c.verts.map((p, v) => Math.hypot(...FM.limitPoint(m, t, v))); };
  const off = (rs, R) => Math.max(...rs.map((r) => Math.abs(r - R)));
  const pull = async (re) => { await page.click('[data-form-act="pull"]'); await page.waitForFunction((s) => new RegExp(s).test(document.querySelector('#main')?.textContent + document.body.textContent), re.source, { timeout: 15000 }).catch(() => {}); await wait(300); return status(); };
  const undo = async () => { await page.keyboard.press('Control+z'); await wait(300); };
  const set = async (sel, v) => { await page.fill(sel, String(v)); await page.press(sel, 'Tab'); await wait(150); };
  const emptyPart = (name) => pc((name) => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 3, name, units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), name + '.partcraft.json'), name);

  console.log('\n== form: pull a cage onto a body');
  await emptyPart('PullTest');
  await page.setInputFiles('[data-file]', { name: 'ball.stl', mimeType: 'model/stl', buffer: Buffer.from(ballStl(40)) });
  await wait(800);
  const dlg = page.locator('dialog.pc-dialog[open] .is-primary, dialog[open] .is-primary');
  if (await dlg.count()) { await dlg.first().click(); await wait(500); }
  await page.waitForFunction(() => window.partcraft.regen?.mesh?.indices.length > 1000, null, { timeout: 20000 });
  ok(true, 'an STL ball of 80 mm is in the part (' + await pc(() => window.partcraft.regen.mesh.indices.length / 3) + ' triangles)');
  await choose('form');
  await tool('form-box');
  await page.waitForFunction(() => window.partcraft.part.studies?.form?.cage?.faces.length === 24);
  await look(); await wait(500);
  const box = (await study()).cage;
  ok(await page.locator('[data-form-act="pull"]').count() === 1 && await page.locator('[data-pull-gap]').count() === 1 && await page.locator('[data-pull-far]').count() === 1, 'the Form panel has the Pull group: Gap, No farther than, Pull');
  let d0 = await depth();
  let said = await pull(/Pull: \d+ points moved/);
  await shot('pull-all');
  ok(/Pull: 26 points moved\. Largest distance left: 0(\.0+\d*)? mm\./.test(said), 'nothing picked: ' + said);
  ok(off(await radii(), 40) < 0.05 && await depth() === d0 + 1, `the smooth surface touches the ball at every cage point (off by ${off(await radii(), 40).toFixed(4)} mm on the faceted ball); one undo step`);
  await undo();
  ok(JSON.stringify((await study()).cage.verts) === JSON.stringify(box.verts) && await depth() === d0, 'Undo: one step puts the box back');

  // one face: its four points only
  const top = box.faces.findIndex((f) => f.every((v) => box.verts[v][1] > 49) && f.every((v) => box.verts[v][0] >= -1e-9 && box.verts[v][2] >= -1e-9));
  const corners = box.faces[top];
  const [cx, cy] = await screen([0, 1, 2].map((i) => corners.reduce((s, v) => s + box.verts[v][i], 0) / 4));
  await page.mouse.click(cx, cy); await wait(250);
  ok(/1 face/.test(await page.textContent('#main')), 'a face is picked (its four points)');
  said = await pull(/Pull: 4 points moved/);
  await shot('pull-face');
  const one = (await study()).cage, rr = await radii();
  ok(/4 points moved/.test(said) && one.verts.every((p, i) => corners.includes(i) || JSON.stringify(p) === JSON.stringify(box.verts[i])) && corners.every((v) => Math.abs(rr[v] - 40) < 0.05), 'only the four move, and they lie on the ball: ' + said);
  await undo();
  await page.keyboard.press('Escape'); await wait(200);

  // gap
  await set('[data-pull-gap]', 2);
  said = await pull(/Pull: \d+ points moved/);
  ok(off(await radii(), 42) < 0.06, `Gap 2: the surface stands 2 mm off the ball (off by ${off(await radii(), 42).toFixed(4)} mm from radius 42)`);
  await shot('pull-gap');
  await undo();
  await set('[data-pull-gap]', 0);

  // the limit, with the cage 40 mm away
  await page.click('[data-form-act="discard"]'); await wait(300);
  await page.locator('dialog[open] .is-primary').first().click(); await wait(400);
  await page.fill('[data-form-size]', '200'); await page.press('[data-form-size]', 'Tab'); await wait(150);
  await page.click('[data-prim="box"]'); await wait(500);
  await look(); await wait(400);
  const big = (await study()).cage;
  const away = Math.min(...(await radii())) - 40;
  await set('[data-pull-far]', 10);
  d0 = await depth();
  said = await pull(/points left alone/);
  await shot('pull-limit');
  ok(away > 10 && /nothing moved\. 26 points left alone: farther than 10 mm\./.test(said) && JSON.stringify((await study()).cage.verts) === JSON.stringify(big.verts) && await depth() === d0, `No farther than 10 with the cage ${away.toFixed(0)} mm or more away: ${said}`);
  await set('[data-pull-far]', '');

  // symmetry
  await page.selectOption('[data-sym]', 'x'); await wait(400);
  const sym = (await study()).cage;
  said = await pull(/Pull: \d+ points moved/);
  await shot('pull-sym');
  const sy = (await study()).cage, pt = FM.partners(sy);
  const seam = sym.verts.filter((p) => Math.abs(p[0]) < 1e-9).length;
  ok(pt.every((j, i) => j >= 0 && Math.abs(sy.verts[i][0] + sy.verts[j][0]) < 1e-9) && sy.verts.filter((p) => Math.abs(p[0]) < 1e-9).length === seam && seam > 0 && off(await radii(), 40) < 0.05, `symmetry on: the mirrored side follows, ${seam} seam points stay on the plane: ${said}`);

  // no body
  await choose('design');
  await emptyPart('NoBody');
  await choose('form');
  await tool('form-box');
  await page.waitForFunction(() => window.partcraft.part.studies?.form?.cage?.faces.length === 24);
  d0 = await depth();
  said = await pull(/Pull needs a body/);
  await shot('pull-nobody');
  ok(/Pull needs a body in the part/.test(said) && await depth() === d0, 'a part with no body: refused in words: ' + said);
  ok(h.problems.length === 0, 'form pull: no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const a0 = cliArgs();
  if (!process.argv.includes('--out')) a0.out = path.join(REPO, 'tmp/shots/mw1256');
  // the mesh kernel alone (what /lab/partcraft ships): the exact kernel does not build a body from a mesh file
  const h = await startHarness({ ...a0, exact: false });
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
