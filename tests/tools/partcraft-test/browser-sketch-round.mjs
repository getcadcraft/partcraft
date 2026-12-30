#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sketch-round.mjs — 0.16 MW.1526 on the page as it ships: https://getcadcraft.com/lab/partcraft (the mesh kernel). New sketch on a
 * cylinder of diameter 60, height 80 (a real click on the face): the flat view 188.50 x 80 with its seam; a 20 mm circle drawn with the mouse and a
 * text at the middle, shown wrapped; Emboss cut 1 mm where the sketch shows; diameter 80; Extrude refused; save and reopen. A cone: ring sector
 * and a slot.
 *   tools/gpu-remote/run.sh --session mw1526 --lab --timeout 600 -- tools/partcraft-test/browser-sketch-round.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { state, out } = cliArgs();
const h = await startHarness({ state, out: process.argv.includes('--out') ? out : path.join(REPO, 'tmp/mw1526/shots'), exact: false });
const { page, ok, pc, built, shot } = h;
await h.ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const settle = async () => { await built(); await page.waitForTimeout(400); await built(); };
const run = async (c) => { await pc((c) => window.partcraft.run(c), c); await settle(); };
const statusNow = async () => (await h.statusText()) || '';
const info = () => pc(() => { const p = window.partcraft, s = p.regen.stats; return { vol: s.volume, bodies: s.bodies, bad: [...p.regen.results].filter(([, r]) => r.status !== 'ok').map(([, r]) => r.message || r.status) }; });
const toPage = (w) => pc((w) => { const v = window.partcraft.view3d, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
const clickAt = async (w) => { const [x, y] = await toPage(w); await page.mouse.move(x, y); await page.waitForTimeout(200); await page.mouse.click(x, y); await page.waitForTimeout(400); };
const skClick = async (uv) => { const at = await pc((uv) => window.partcraft.editor.toScreen(uv), uv); const b = await page.locator('canvas[data-sketch-canvas]').boundingBox(); await page.mouse.move(b.x + at[0], b.y + at[1]); await page.waitForTimeout(100); await page.mouse.click(b.x + at[0], b.y + at[1]); await page.waitForTimeout(250); };
const newPart = async (shape) => {
  const json = await pc(async (shape) => { const P = await import('/assets/apps/partcraft/dev/part.js'); const part = P.newPart('R'); part.resolution = 96; P.addFeature(part, 'shape', shape); return P.toJSON(part); }, shape);
  await pc((t) => window.partcraft.openText(t, 'r.partcraft.json'), json); await settle();
};
// New sketch, then a real click on the round face, seen from the iso view
const sketchOnFace = async (point) => {
  await pc(() => window.partcraft.view3d.view('iso')); await page.waitForTimeout(600);
  await clickAt(point);
  const pick = await pc(() => { const k = window.partcraft.pick; return k ? k.info?.type : null; });
  await run('sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch', null, { timeout: 15000 });
  await page.waitForTimeout(500);
  return pick;
};
// the lines the 3D view shows for sketches, as world points
const shownLines = () => pc(() => window.partcraft.view3d.extra.children.filter((l) => l.userData.sketch).map((l) => { const a = l.geometry.attributes.position, out = []; for (let i = 0; i < a.count; i++) out.push([a.getX(i), a.getY(i), a.getZ(i)]); return out; }));
const lastId = () => pc(() => window.partcraft.part.features.at(-1).id);
const floorUnder = (radius) => pc(async (radius) => {
  const R = await import('/assets/apps/partcraft/dev/sketch-round.js'), p = window.partcraft, sk = p.part.features.find((f) => f.type === 'sketch');
  const map = R.roundMap(p.regen.frames.get(sk.id).round), m = p.regen.mesh, P = m.positions ?? m.vertices;
  let n = 0, far = 0;
  for (let i = 0; i < P.length; i += 3) { const q = [P[i], P[i + 1], P[i + 2]]; if (Math.abs(Math.hypot(q[0], q[2]) - radius) > 0.02) continue; const [u, v] = map.toFlat(q); if (Math.abs(v) > 30) continue; n++; far = Math.max(far, Math.hypot(u, v)); }
  return { n, far };
}, radius);

console.log('\n== (a) cylinder 60 x 80');
await newPart({ kind: 'cylinder', diameter: 60, height: 80 });
const type = await sketchOnFace([30 * Math.SQRT1_2, 55, 30 * Math.SQRT1_2]);
ok(type === 'cylinder', 'a real click picks the round face: ' + type);
let s = await statusNow();
ok(/188\.50\s*×\s*80\.00/.test(s), 'the flat view: ' + s);
const barName = await page.textContent('body');
ok(barName.includes('the round face of'), 'the sketch bar names the place');
ok((await pc(() => window.partcraft.view3d.partVisible)) === false, 'the solid is put aside while drawing on the flat face');
await pc(() => window.partcraft.editor.setTool('circle'));
await skClick([0, 0]); await skClick([10, 0]);
const circ = await pc(() => { const e = window.partcraft.editor.sk.entities.find((x) => x.type === 'circle'); return e ? e.r : 0; });
ok(Math.abs(circ - 10) < 0.6, 'a circle drawn with the mouse: r ' + circ);
await pc(() => window.partcraft.commit('r10', () => { const e = window.partcraft.editor.sk.entities.find((x) => x.type === 'circle'); e.r = 10; }));
await pc(() => window.partcraft.editor.setTool('text'));
await skClick([-6, -2]);
await page.waitForFunction(() => window.partcraft.editor.sel.size === 1, null, { timeout: 15000 });
await page.locator('[data-text-words]').fill('AB'); await page.locator('[data-text-words]').dispatchEvent('change'); await page.waitForTimeout(400);
await page.locator('[data-text-field="size"]').fill('6'); await page.locator('[data-text-field="size"]').dispatchEvent('change'); await page.waitForTimeout(600);
ok((await pc(() => window.partcraft.editor.sk.texts?.length)) === 1, 'a text at the middle');
await shot('a1-flat-view');
await pc(() => window.partcraft.exitSketch()); await settle();
ok((await pc(() => window.partcraft.view3d.partVisible)) === true, 'the solid is back after the sketch');
await pc(() => window.partcraft.view3d.view('iso')); await page.waitForTimeout(600);
const lines = await shownLines();
const pts = lines.flat(), offR = Math.max(0, ...pts.map((p) => Math.abs(Math.hypot(p[0], p[2]) - 30)));
ok(lines.length >= 3 && offR < 1e-3, `3D view: ${lines.length} sketch lines, ${pts.length} points on the cylinder (off by at most ${offR.toExponential(1)} mm)`);
await shot('a2-wrapped');
const before = await info();
const skId = await pc(() => window.partcraft.part.features.find((f) => f.type === 'sketch').id);
ok((await pc(() => window.partcraft.sel?.id)) === skId, 'the sketch is selected');
await run('emboss');
const em = await lastId();
const eF = await pc(() => JSON.parse(JSON.stringify(window.partcraft.part.features.at(-1))));
ok(eF.type === 'emboss' && eF.faces.length === 1 && eF.method === 'wrap' && (await pc(() => window.partcraft.mode)) === 'model', 'Emboss takes face and place from the sketch, no placing step');
await page.locator('[data-props] select').filter({ has: page.locator('option[value="cut"]') }).first().selectOption('cut'); await settle();
const props = await page.textContent('[data-props]');
ok(props.includes('come from the sketch'), 'the properties say the face and place come from the sketch');
let now = await info();
ok(!now.bad.length && now.vol < before.vol - 100, `cut 1 mm: ${(before.vol - now.vol).toFixed(2)} mm3 taken ${now.bad.join()}`);
let fl = await floorUnder(29);
ok(fl.n > 20 && fl.far < 10.05 && fl.far > 9.9, `the cut floor lies where the sketch shows (${fl.n} points within ${fl.far.toFixed(3)} mm of the middle)`);
await shot('a3-cut');

console.log('\n== (c) diameter 80');
await pc(() => window.partcraft.commit('d80', () => { window.partcraft.part.features[0].diameter = 80; })); await settle();
now = await info(); fl = await floorUnder(39);
ok(!now.bad.length && fl.n > 20 && fl.far < 10.05 && fl.far > 9.9, `diameter 80: the cut follows at the same flat place (${fl.far.toFixed(3)} mm) ${now.bad.join()}`);
await shot('c-diameter80');

console.log('\n== (d) Extrude refused');
await pc((id) => { window.partcraft.editSketch(id); window.partcraft.exitSketch(); }, skId); await settle();
await run('extrude');
const ex = await pc(() => { const f = window.partcraft.part.features.at(-1); return { type: f.type, sketch: f.sketch, msg: window.partcraft.regen.results.get(f.id)?.message || '' }; });
ok(ex.type === 'extrude' && /round face/.test(ex.msg) && /Emboss/.test(ex.msg), 'Extrude: ' + ex.msg);
await shot('d-extrude-refused');
await pc(() => window.partcraft.commit('drop', () => { window.partcraft.part.features.pop(); })); await settle();

console.log('\n== (e) save and reopen');
const saved = await info();
const json = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
await h.open(); await page.waitForTimeout(900); await page.getByRole('button', { name: 'Not now' }).click({ timeout: 2000 }).catch(() => {});
await pc((t) => window.partcraft.openText(t, 'r.partcraft.json'), json); await settle();
now = await info();
ok(!now.bad.length && Math.abs(now.vol - saved.vol) < 1e-6 * saved.vol && now.bodies === 1, `reopened: ${now.vol.toFixed(3)} mm3 as saved`);
fl = await floorUnder(39);
ok(fl.n > 20 && fl.far < 10.05, 'reopened: the sketch and the cut in the same place');
await pc((id) => window.partcraft.editSketch(id), skId); await page.waitForTimeout(800);
s = await statusNow();
ok(/251\.33\s*×\s*80\.00/.test(s), 'the reopened flat view: ' + s);
await shot('e-reopened-flat');
await pc(() => window.partcraft.exitSketch()); await settle();

console.log('\n== (b) cone 40 to 30, 100 high');
await newPart({ kind: 'cone', diameter: 40, diameter2: 30, height: 100 });
const ct = await sketchOnFace([17.5 * Math.SQRT1_2, 55, 17.5 * Math.SQRT1_2]);
ok(ct === 'cone', 'a real click picks the cone face: ' + ct);
s = await statusNow();
ok(/300\.37/.test(s) && /400\.50/.test(s) && /17\.9\d/.test(s), 'ring sector: ' + s);
await pc(() => window.partcraft.editor.setTool('slot'));
await skClick([-6, 0]); await skClick([6, 0]); await skClick([0, 3]);
ok((await pc(() => window.partcraft.editor.sk.entities.filter((x) => x.type === 'arc').length)) === 2, 'a slot drawn there');
await shot('b1-cone-flat');
const c0 = (await info()).vol;
await pc(() => window.partcraft.exitSketch()); await settle();
await run('emboss');
await page.locator('[data-props] select').filter({ has: page.locator('option[value="cut"]') }).first().selectOption('cut'); await settle();
now = await info();
const floor = await pc(async () => {
  const R = await import('/assets/apps/partcraft/dev/sketch-round.js'), p = window.partcraft, sk = p.part.features.find((f) => f.type === 'sketch');
  const g = p.regen.frames.get(sk.id).round, map = R.roundMap(g), m = p.regen.mesh, P = m.positions ?? m.vertices;
  let n = 0, out = 0, w = 0;
  for (let i = 0; i < P.length; i += 3) {
    const v = [P[i] - g.o[0], P[i + 1] - g.o[1], P[i + 2] - g.o[2]], a = v[0] * g.d[0] + v[1] * g.d[1] + v[2] * g.d[2], rad = Math.hypot(v[0] - a * g.d[0], v[1] - a * g.d[1], v[2] - a * g.d[2]);
    if (Math.abs((rad - g.k * a) / Math.hypot(1, g.k) + 1) > 0.02) continue;
    const [u, y] = map.toFlat([P[i], P[i + 1], P[i + 2]]); n++; w = Math.max(w, Math.abs(u)); if (Math.abs(u) > 9.1 || Math.abs(y) > 3.2) out++;
  }
  return { n, out, w };
});
ok(!now.bad.length && now.vol < c0 - 20 && floor.n > 20 && floor.out === 0, `slot cut 1 mm square to the cone: ${(c0 - now.vol).toFixed(2)} mm3, floor ${floor.n} points, ${floor.out} outside the slot ${now.bad.join()}`);
await pc(() => window.partcraft.view3d.view('front')); await page.waitForTimeout(600);
await shot('b2-cone-cut');

console.log('\nconsole problems: ' + JSON.stringify(h.problems));
await h.finish();
