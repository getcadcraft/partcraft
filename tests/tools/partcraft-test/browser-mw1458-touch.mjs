#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d public_html/assets/vendor/smlib
/**
 * browser-mw1458-touch.mjs — a reference plane that touches any face at the point nearest a chosen one (lab page, Exact Solids on):
 * a Ø40 sphere and a sketch point, picked with the panel; the point moved; a cone; a cylinder; refusals; the mesh kernel; reload.
 *   node tools/partcraft-test/browser-mw1458-touch.mjs [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = cliArgs();
if (!process.argv.includes('--out')) args.out = path.join(REPO, 'tmp/shots/partcraft-mw1458');
fs.mkdirSync(args.out, { recursive: true });
const h = await startHarness({ ...args, exact: false, width: 1280, height: 800 });
const { page, ctx, ok, pc, built, shot } = h;
const settle = async () => { await built(); await page.waitForTimeout(400); await built(); };
const near = (a, b, t = 1e-6) => !!a && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= t);
const screenOf = (p) => pc((p) => { const v = window.partcraft.view, cam = v.camera; const q = cam.position.clone().set(...p).project(cam); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
const clickWorld = async (p) => { const [x, y] = await screenOf(p); await page.mouse.click(x, y); await page.waitForTimeout(100); };
/** The first plane feature: what the build made and what the panel says. */
const state = () => pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'plane'), g = p.regen.refGeom?.get(f.id), r = p.regen.results.get(f.id);
  const on = p.part.features.find((x) => x.type === 'sketch' && x.plane.kind === 'ref');
  return { n: g?.frame.n, at: g?.center, dist: g?.dist, status: r?.status, message: r?.message || '', face: f.face?.name, point: f.points?.[0], onAt: on ? p.regen.frames?.get(on.id)?.o : null,
    engine: p.regen.krn?.engine, fallback: p.regen.krn?.fallback || null, read: document.querySelector('[data-touch-dist]')?.textContent || '', panel: document.querySelector('[data-props]')?.textContent || '' }; });
const select = async () => { await pc(() => { const p = window.partcraft; p.paramsUI.showTab('props'); p.selectFeature(p.part.features.find((x) => x.type === 'plane').id); }); await page.waitForTimeout(200); };
const open = async (json, name) => {
  await pc(() => window.partcraft.selectFeature(null));
  // the first exact build can take some seconds, and a file is not opened while it runs
  for (let i = 0; i < 60; i++) {
    await pc(([t, n]) => window.partcraft.openText(t, n), [json, name + '.partcraft.json']);
    await settle();
    if (await pc(() => window.partcraft.part.features.some((x) => x.type === 'plane'))) break;
    await page.waitForTimeout(1000);
  }
  await pc(() => { const p = window.partcraft; p.view.view('front'); p.view.fit(); });
  await page.waitForTimeout(300);
};
/** shape: 'sphere' | 'cone' | 'cyl', a sketch with the point, and a Tangent plane with nothing picked yet. */
const partJson = (shape, pt) => pc(([shape, pt]) => {
  const { P, S } = window.partcraft, part = P.newPart(shape), front = { kind: 'base', name: 'front' };
  const sk = S.newSketch();
  if (shape === 'sphere') { const a = S.addArc(sk, [0, 0], [20, 0], [-20, 0]); S.addLine(sk, a.e, a.s); }
  else if (shape === 'cone') { const a = S.addLine(sk, [0, 0], [30, 0]), b = S.addLine(sk, a.p2, [30, 10]), c = S.addLine(sk, b.p2, [0, 20]); S.addLine(sk, c.p2, a.p1); }
  else { const a = S.addLine(sk, [0, 0], [30, 0]), b = S.addLine(sk, a.p2, [30, 10]), c = S.addLine(sk, b.p2, [0, 10]); S.addLine(sk, c.p2, a.p1); }
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  P.addFeature(part, 'revolve', { sketch: s.id, axis: { kind: 'world', axis: 'x' }, angle: 360 });
  const d = S.newSketch(); S.addPoint(d, ...pt);
  P.addFeature(part, 'sketch', { plane: front, sketch: d });
  P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 0 });
  return P.toJSON(part);
}, [shape, pt]);
const pickPoint = async () => { const v = await page.locator('[data-props] [data-touch-point] option[value^="sk:"]').first().getAttribute('value'); await page.selectOption('[data-props] [data-touch-point]', v); await settle(); };
const setUp = async (shape, pt, click) => {
  await open(await partJson(shape, pt), shape);
  await select();
  await page.locator('[data-props] select').filter({ has: page.locator('option', { hasText: 'Tangent to a face at a point' }) }).first().selectOption({ label: 'Tangent to a face at a point' });
  await settle();
  await page.click('[data-props] [data-slot="face"]');
  await clickWorld(click);
  await settle();
  await pickPoint();
};
const movePoint = async (x, y) => { await pc(([x, y]) => { const p = window.partcraft, s = p.part.features.filter((f) => f.type === 'sketch')[1]; const q = s.sketch.entities.find((e) => e.type === 'point'); q.x = x; q.y = y; p.rebuild(); }, [x, y]); await settle(); };

try {
  await ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: { 'exact-solids': true } })); });
  await h.open();
  await page.waitForFunction(() => !!window.ccExactSolids?.on, null, { timeout: 90000 }).catch(() => {});
  ok(await pc(() => !!window.ccExactSolids?.on), 'Exact Solids is on');

  console.log('\n== 1. sphere Ø40, sketch point (30, 0)');
  await setUp('sphere', [30, 0], [-6, 7, 0]);
  let r = await state();
  ok(r.status === 'ok' && !r.fallback && near(r.n, [1, 0, 0]) && near(r.at, [20, 0, 0]), `plane at x 20, normal +X (${r.at} / ${r.n} ${r.message} face ${r.face})`);
  ok(r.read === '10 mm' && /Point to face/.test(r.panel) && /Tangent to a face at a point/.test(r.panel), `the panel reads "${r.read}"`);
  await pc(() => window.partcraft.view.view('iso')); await pc(() => window.partcraft.view.fit()); await shot('1-sphere');

  console.log('\n== 2. the point to (0, 30); a sketch on the plane follows');
  await pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'plane'); const sk = p.S.newSketch(); p.S.addCircle(sk, [0, 0], 3); p.P.addFeature(p.part, 'sketch', { plane: { kind: 'ref', feature: f.id }, sketch: sk }); p.rebuild(); });
  await settle();
  r = await state();
  ok(near(r.onAt, [20, 0, 0]), `a sketch on the plane sits at ${r.onAt}`);
  await movePoint(0, 30);
  await select();
  r = await state();
  ok(r.status === 'ok' && near(r.at, [0, 20, 0]) && near(r.n, [0, 1, 0]) && near(r.onAt, [0, 20, 0]), `plane at y 20, sketch with it (${r.at} / ${r.n}, sketch ${r.onAt})`);

  console.log('\n== 7. save, reopen');
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await open(saved, 'again'); await select();
  r = await state();
  ok(r.status === 'ok' && near(r.at, [0, 20, 0]) && near(r.n, [0, 1, 0]) && near(r.onAt, [0, 20, 0]), `the same after reopen (${r.at}, sketch ${r.onAt})`);

  console.log('\n== 3. a cone, Ø40 to Ø20 over 30');
  await setUp('cone', [15, 25], [15, 3, 0]);
  r = await state();
  const L = Math.hypot(30, 10);
  ok(r.status === 'ok' && near(r.n, [10 / L, 30 / L, 0]) && Math.abs(r.n[0] * 30 / L - r.n[1] * 10 / L) < 1e-9, `the plane holds the cone's straight line: normal ${r.n}, ${r.read} ${r.message}`);
  await shot('3-cone');

  console.log('\n== 5. past the edge, and on the axis');
  await movePoint(60, 12);
  r = await state();
  ok(r.status !== 'ok' && /past the edge/.test(r.message), `past the end: "${r.message}"`);
  await movePoint(15, 0);
  r = await state();
  ok(r.status !== 'ok' && /axis/.test(r.message), `on the axis: "${r.message}"`);
  await shot('5-refused');

  console.log('\n== 4. a cylinder: the radial side of the point, as before');
  await setUp('cyl', [12, 25], [15, 3, 0]);
  r = await state();
  ok(r.status === 'ok' && near(r.n, [0, 1, 0], 1e-12) && near(r.at, [12, 10, 0], 1e-12) && r.read === '15 mm', `plane at (12, 10, 0), normal +Y (${r.at} / ${r.n}, ${r.read} ${r.message})`);

  console.log('\n== 6. the mesh kernel');
  await pc(() => { window.partcraft.part.kernel = 'mesh'; window.partcraft.rebuild(); });
  await settle();
  r = await state();
  // since MW.1548 the mesh kernel builds a plane tangent to a flat face, cylinder, cone or sphere too
  ok(r.status === 'ok' && near(r.n, [0, 1, 0], 1e-12) && near(r.at, [12, 10, 0], 1e-12), `mesh kernel builds the same plane: ${r.at} / ${r.n} "${r.message}"`);

  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ').slice(0, 600) : ''));
} catch (e) { await h.failed(e); }
await h.finish();
