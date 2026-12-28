#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-MW.1469-sketch3d.mjs — 3D sketch on /lab/partcraft: drawn with the pointer on a cube (corner, along blue, along red,
 * middle of an edge), dimensioned to 0 free, the cube resized, a circle swept along it, saved, reopened, edited, undone.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session mw1469 --lab --timeout 600 -- tools/partcraft-test/browser-MW.1469-sketch3d.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/mw1469/shots'), exact: false });   // the kernel a person gets (Exact Solids)
const { page, ok, pc } = h;
const settle = async () => { await h.built(); await page.waitForTimeout(300); };
const near = (p, q, e = 1e-5) => !!p && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < e;
const J = (v) => JSON.stringify(v);
/** The page position of a model point while the 3D sketch is open. */
const at = async (p) => {
  const [x, y] = await pc((q) => window.partcraft.sketch3d.screen(q), p);
  const box = await page.locator('[data-s3d-layer]').boundingBox();
  return [box.x + x, box.y + y];
};
const hover = async (p) => { const [x, y] = await at(p); await page.mouse.move(x, y, { steps: 3 }); };
const clickAt = async (p) => { await hover(p); const [x, y] = await at(p); await page.mouse.click(x, y); await page.waitForTimeout(120); };
const pts = () => pc(() => window.partcraft.sketch3d.sketch.points.map((p) => [p.x, p.y, p.z]));
const free = () => page.getAttribute('[data-s3d-panel] [data-s3d-free]', 'data-s3d-free');
const stepGeom = () => pc(() => { const f = window.partcraft.part.features.find((x) => x.type === 'sketch3d'); if (!f) return null; const r = window.partcraft.regen.results.get(f.id); return { id: f.id, status: r.status, message: r.message || r.warning || '', dof: r.solve?.dof, pts: f.sketch3d.points.map((p) => [p.x, p.y, p.z]), lines: f.sketch3d.lines.length, rels: f.sketch3d.constraints.map((c) => c.type) }; });
const types = () => pc(() => window.partcraft.part.features.map((f) => f.type));
try {
  // the engine a person has: the Exact Solids add-on, switched on as Settings does
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Cube'), sk = S.newSketch(); S.addRect(sk, [0, 0], [60, 60]);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 60 });
    await window.partcraft.openText(P.toJSON(part), 'Cube.partcraft.json');
  });
  await settle();
  await page.click('.pc-tools [data-cmd="sketch3d"]');
  ok(await page.isVisible('[data-s3d-panel]'), 'the 3D sketch button opens the panel');
  await pc(() => { window.partcraft.view?.view?.('iso'); });
  await page.click('.pc-tools [data-cmd="view-iso"]').catch(() => {});
  await page.waitForTimeout(500);
  // room around the cube for the three legs
  const box = await page.locator('[data-s3d-layer]').boundingBox();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5);
  for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(150); }
  await page.waitForTimeout(400);

  await hover([60, 60, 60]);
  ok(await page.getAttribute('[data-s3d-layer] [data-snap]', 'data-snap') === 'corner', 'the pointer snaps to a top corner');
  await clickAt([60, 60, 60]);
  await hover([60, 60, 92]);
  ok(await page.getAttribute('[data-s3d-layer] [data-rubber]', 'data-rubber') === 'z', 'from the corner the line follows the blue axis');
  await h.shot('mw1469-along-blue');
  await page.keyboard.type('30'); await page.keyboard.press('Enter');
  let p = await pts();
  ok(p.length === 2 && near(p[0], [60, 60, 60]) && near(p[1], [60, 60, 90]), 'typed 30 along Z: ' + J(p));
  await hover([104, 60, 90]);
  ok(await page.getAttribute('[data-s3d-layer] [data-rubber]', 'data-rubber') === 'x', 'then the line follows the red axis');
  await clickAt([104, 60, 90]);
  await hover([30, 60, 60]);
  ok(await page.getAttribute('[data-s3d-layer] [data-snap]', 'data-snap') === 'mid', 'snaps to the middle of an edge');
  await clickAt([30, 60, 60]);
  await page.keyboard.press('Escape');
  p = await pts();
  ok(p.length === 4 && near(p[3], [30, 60, 60]), 'the fourth point is the middle of the edge: ' + J(p));
  ok(await free() === '1', 'one movement free (the red leg): ' + await free());
  // Ctrl+Z and Ctrl+Y are steps of the sketch
  await page.keyboard.press('Control+z');
  ok((await pts()).length === 3, 'undo takes back the last line only');
  await page.keyboard.press('Control+y');
  ok((await pts()).length === 4 && (await types()).length === 2, 'redo brings it back; the part is untouched');
  // dimension the red leg
  await page.click('[data-s3d="select"]');
  // a free end drags along its relation
  const from = await at((await pts())[2]), to = await at([124, 60, 90]);
  await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 6 }); await page.mouse.up();
  const dragged = (await pts())[2];
  ok(Math.abs(dragged[0] - 124) < 1 && Math.abs(dragged[1] - 60) < 1e-6 && Math.abs(dragged[2] - 90) < 1e-6, 'dragging the free end keeps it along X: ' + J(dragged));
  await page.keyboard.press('Control+z');
  const q = await pts();
  await clickAt([(q[1][0] + q[2][0]) / 2, q[1][1], q[1][2]]);
  await page.fill('[data-s3d-value]', '40');
  await page.click('[data-s3d="dimension"]');
  p = await pts();
  ok(near(p[2], [100, 60, 90]) && await free() === '0', 'length 40: fully defined: ' + J(p) + ' free ' + await free());
  await h.shot('mw1469-drawn');
  await page.click('[data-s3d="finish"]'); await settle();
  let g = await stepGeom();
  ok(g && g.status === 'ok' && g.dof === 0 && g.lines === 3 && !(await page.isVisible('[data-s3d-panel]')), 'Finish adds the step: ' + J(g));
  ok(g.rels.join() === 'alongz,distance,alongx,distance', 'the relations kept: ' + g.rels.join());

  // the cube to 80: the bound ends follow
  await pc(async () => {
    const S = await import('/assets/apps/partcraft/dev/sketch.js');
    window.partcraft.commit('Cube 80', () => {
      const [s, e] = window.partcraft.part.features; const sk = S.newSketch(); S.addRect(sk, [0, 0], [80, 80]); s.sketch = sk; e.depth = 80;
    });
  });
  await settle(); await settle();
  g = await stepGeom();
  ok(g.status === 'ok' && near(g.pts[0], [80, 80, 80]) && near(g.pts[1], [80, 80, 110]) && near(g.pts[2], [120, 80, 110]) && near(g.pts[3], [40, 80, 80]), 'cube 80: corner, legs and edge middle follow: ' + J(g));

  // a 6 mm circle where the path starts, swept along it (the button picks the 3D sketch as the path)
  const circle = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js'), V = await import('/assets/apps/partcraft/dev/vec.js');
    const plane = { kind: 'fixed', o: [80, 80, 80], n: [0, 0, 1] };
    let id;
    window.partcraft.commit('Circle', () => { const sk = S.newSketch(); const c = V.toPlane(V.fixedFrame(plane), [80, 80, 80]); S.addCircle(sk, c, 3); id = P.addFeature(window.partcraft.part, 'sketch', { plane, sketch: sk }).id; });
    return id;
  });
  await settle();
  await page.click(`.pc-tree [data-id="${circle}"]`); await settle();
  await page.click('.pc-tools [data-cmd="sweep"]').catch(async () => { await page.click('[data-features-menu] summary'); await page.click('[data-features-menu] [data-cmd="sweep"]'); });
  await settle(); await settle();
  const swept = () => pc(() => { const f = window.partcraft.part.features.find((x) => x.type === 'sweep'); if (!f) return null; const R = window.partcraft.regen, r = R.results.get(f.id); return { path: f.path, status: r.status, message: r.message || r.warning || '', bodies: r.bodies?.length, volume: R.stats?.volume, max: R.stats?.bbox?.max }; });
  let s = await swept();
  ok(s && s.status === 'ok' && s.path.length === 1 && s.path[0].sketch === g.id, 'Sweep takes the 3D sketch as its path: ' + J(s));
  const legs = 30 + 40 + Math.hypot(80, 30), want = 512000 + Math.PI * 9 * legs;
  ok(s && s.bodies === 1 && s.volume > 512000 + 0.9 * Math.PI * 9 * legs && s.volume < want * 1.001 && s.max[0] > 119 && s.max[2] > 110, `one solid through three legs: volume ${s?.volume} (about ${want.toFixed(0)}), ${J(s?.max)}`);
  ok(await page.locator('[data-props] .pc-checks label', { hasText: 'Sketch3D' }).count() === 1, 'the Sweep panel lists the 3D sketch as a path');
  const engine = await pc(() => window.partcraft.regen.krn?.engine || 'mesh');
  ok(engine === 'nurbs' || engine === 'smlib', 'built by Exact Solids: ' + engine);
  await h.shot('mw1469-sweep');

  // a pipe takes the same lines
  const pipe = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js');
    const f3 = window.partcraft.part.features.find((x) => x.type === 'sketch3d'); let id;
    window.partcraft.commit('Pipe', () => { id = P.addFeature(window.partcraft.part, 'pipe', { path: [{ sketch: f3.id }], d: 4, wall: 0, bend: 3, op: 'new' }).id; });
    await window.partcraft.built(); await new Promise((r) => setTimeout(r, 400));
    const r = window.partcraft.regen.results.get(id);
    return { id, status: r.status, message: r.message || '' };
  });
  ok(pipe.status === 'ok', 'a Pipe follows the 3D sketch too: ' + J(pipe));
  await page.click('.pc-tools [data-cmd="undo"]'); await settle();

  // save, undo back to the cube, reopen, edit
  const saved = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
  ok(JSON.parse(saved).version >= 202, 'the file says a newer version: ' + JSON.parse(saved).version);
  for (let i = 0; i < 8 && (await types()).length > 2; i++) { await page.click('.pc-tools [data-cmd="undo"]'); await settle(); }
  ok((await types()).join() === 'sketch,extrude', 'undo goes back to the cube: ' + (await types()).join());
  await pc(async (text) => { await window.partcraft.openText(text, 'Cube.partcraft.json'); }, saved);
  await settle(); await settle();
  s = await swept(); g = await stepGeom();
  ok(s?.status === 'ok' && s.bodies === 1 && g.status === 'ok' && g.lines === 3, 'reopened: the sketch and the sweep build: ' + J([s, g.status]));
  await page.dblclick(`.pc-tree [data-id="${g.id}"]`); await settle();
  ok(await page.isVisible('[data-s3d-panel]'), 'double-click edits the step');
  const edit = page.locator('[data-s3d-row="distance"] [data-s3d-edit]').last();
  await edit.fill('50'); await edit.press('Tab'); await page.waitForTimeout(200);
  ok(near((await pts())[2], [130, 80, 110]), 'a changed length moves the chain: ' + J((await pts())[2]));
  await h.shot('mw1469-edit');
  await page.click('[data-s3d="finish"]'); await settle(); await settle();
  g = await stepGeom(); s = await swept();
  ok(near(g.pts[2], [130, 80, 110]) && s.status === 'ok' && s.max[0] > 129, 'the sweep follows the edit: ' + J([g.pts[2], s.max, s.message]));
  await page.click(`.pc-tree [data-id="${g.id}"]`); await settle();
  ok(/3 lines, 4 points/.test(await page.textContent('[data-props]')), 'the step panel says what it holds');
  await page.click('.pc-tools [data-cmd="undo"]'); await settle();
  ok(near((await stepGeom()).pts[2], [120, 80, 110]), 'undo gives the old length back');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }
