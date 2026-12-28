#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-MW.1492-splines.mjs — splines in the 3D sketch on /lab/partcraft: a line up Z and a spline of five control points
 * drawn with the pointer, related and dimensioned on the sides of its control polygon to 0 free, drag, conflict, insert and
 * delete, a 6 mm circle swept along it on Exact Solids, saved, reopened, edited, then the same file on the built-in engine.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session mw1492 --lab --timeout 600 -- tools/partcraft-test/browser-MW.1492-splines.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/mw1492/shots'), exact: false });
const { page, ok, pc } = h;
const settle = async () => { await h.built(); await page.waitForTimeout(300); };
const J = (v) => JSON.stringify(v);
const at = async (p) => { const [x, y] = await pc((q) => window.partcraft.sketch3d.screen(q), p); const box = await page.locator('[data-s3d-layer]').boundingBox(); return [box.x + x, box.y + y]; };
const clickAt = async (p, mods = []) => { const [x, y] = await at(p); for (const m of mods) await page.keyboard.down(m); await page.mouse.move(x, y, { steps: 3 }); await page.mouse.click(x, y); for (const m of mods) await page.keyboard.up(m); await page.waitForTimeout(100); };
const sketch = () => pc(() => { const s = window.partcraft.sketch3d.sketch; return { pts: Object.fromEntries(s.points.map((p) => [p.id, [p.x, p.y, p.z]])), splines: s.splines || [], lines: s.lines, rels: s.constraints }; });
const free = () => page.getAttribute('[data-s3d-panel] [data-s3d-free]', 'data-s3d-free');
const len = (s, a, b) => Math.hypot(...[0, 1, 2].map((k) => s.pts[b][k] - s.pts[a][k]));
const sideLen = (s, k) => len(s, s.splines[0].pts[k], s.splines[0].pts[k + 1]);
const mid = async (a, b) => { const s = await sketch(); return [0, 1, 2].map((k) => (s.pts[a][k] + s.pts[b][k]) / 2); };
/** Pick the sides (by number) and lines of the sketch with the pointer; Shift adds. */
async function pickSides(list) {
  let first = true;
  for (const k of list) {
    const s = await sketch(), c = s.splines[0];
    const [a, b] = k === 'line' ? [s.lines[0].a, s.lines[0].b] : [c.pts[k], c.pts[k + 1]];
    await clickAt(await mid(a, b), first ? [] : ['Shift']);
    first = false;
  }
}
const relate = async (type, list) => { await pickSides(list); await page.click(`[data-s3d-rel="${type}"]`); await page.waitForTimeout(120); };
const dimension = async (list, v) => { await pickSides(list); await page.fill('[data-s3d-value]', String(v)); await page.click('[data-s3d="dimension"]'); await page.waitForTimeout(120); };
const volume = () => pc(() => { const f = window.partcraft.part.features.find((x) => x.type === 'sweep'); const R = window.partcraft.regen, r = R.results.get(f.id); return { status: r.status, message: r.message || r.warning || '', volume: R.stats?.volume, engine: R.krn?.engine || 'mesh' }; });
const addons = (on) => pc((v) => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': v }; localStorage.setItem(k, JSON.stringify(p)); }, on);
try {
  await addons(true);
  await h.open();
  await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); await window.partcraft.openText(P.toJSON(P.newPart('Spline')), 'Spline.partcraft.json'); });
  await settle();
  await page.click('.pc-tools [data-cmd="sketch3d"]');
  // looking down Y: the screen is the XZ plane, so free points land on the path's plane
  await pc(() => window.partcraft.view.view('top'));
  await page.waitForTimeout(600);
  ok(await page.isVisible('[data-s3d="spline"]'), 'the Spline tool is beside Line');
  // the part is empty: zoom out until 120 mm fit
  const box = await page.locator('[data-s3d-layer]').boundingBox();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6);
  for (let i = 0; i < 12; i++) { const a = await at([0, 0, 0]), b = await at([45, 0, 110]); if ([a, b].every(([x, y]) => x > box.x + 330 && x < box.x + box.width - 40 && y > box.y + 40 && y < box.y + box.height - 60)) break; await page.mouse.wheel(0, 120); await page.waitForTimeout(150); }
  // 30 along Z from the origin
  await clickAt([0, 0, 0]);
  const up = await at([0, 0, 22]); await page.mouse.move(...up, { steps: 4 });
  await page.keyboard.type('30'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
  let s = await sketch();
  ok(s.lines.length === 1 && Math.abs(s.pts.P2[2] - 30) < 1e-6 && s.rels.map((c) => c.type).join() === 'alongz,distance', 'line 30 along Z from the origin: ' + J(s.pts));
  // five control points from its top (Alt: no snapping for the free ones)
  await page.click('[data-s3d="spline"]');
  await clickAt([0, 0, 30]);
  for (const p of [[2, 0, 48], [34, 0, 50], [46, 0, 78], [48, 0, 108]]) await clickAt(p, ['Alt']);
  ok(await page.locator('[data-s3d-layer] [data-pending="curve"]').count() === 1, 'the curve is previewed while its points are clicked');
  await page.keyboard.press('Backspace');
  await clickAt([48, 0, 108], ['Alt']);
  await page.keyboard.press('Enter');
  s = await sketch();
  ok(s.splines.length === 1 && s.splines[0].pts.length === 5 && s.splines[0].pts[0] === 'P2' && s.splines[0].degree === 3, 'Enter ends a spline of five control points sharing the line’s end: ' + J(s.splines));
  ok(await page.locator('[data-s3d-layer] [data-side]').count() === 4 && await page.locator('[data-s3d-layer] [data-spline]').count() === 1, 'four dashed polygon sides and the curve are drawn');
  ok(await free() === '12', 'twelve free: ' + await free());
  await h.shot('mw1492-drawn');
  const ys = Object.values((await sketch()).pts).map((q) => q[1]);
  ok(ys.every((y) => Math.abs(y) < 0.01), 'the points are drawn in the XZ plane: ' + J(ys));
  // drag one free control point: only it moves
  await page.click('[data-s3d="select"]');
  const was = await sketch(), id = was.splines[0].pts[3];
  const from = await at(was.pts[id]);
  await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(from[0] + 30, from[1] + 10, { steps: 6 }); await page.mouse.up();
  s = await sketch();
  ok(len({ pts: { a: was.pts[id], b: s.pts[id] } }, 'a', 'b') > 1 && Object.keys(s.pts).filter((k) => k !== id).every((k) => len({ pts: { a: was.pts[k], b: s.pts[k] } }, 'a', 'b') < 1e-6), 'dragging a free control point moves only it');
  await page.keyboard.press('Control+z');
  // relations on the sides, free counts by hand
  await relate('alongz', [0]); ok(await free() === '10', 'side 1 Along Z: ' + await free());
  await pickSides(['line', 0]);
  ok(Math.abs(Number(await page.inputValue('[data-s3d-value]'))) < 1e-3, 'the angle between the line and the start of the curve reads 0');
  await relate('alongx', [1]); ok(await free() === '8', 'side 2 Along X: ' + await free());
  await dimension([1], 40); ok(await free() === '7', 'side 2 length 40: ' + await free());
  await relate('parallel', [3, 'line']); ok(await free() === '5', 'last side parallel to the line: ' + await free());
  await dimension([1, 2], 90); ok(await free() === '4', 'angle 90 between sides 2 and 3: ' + await free());
  await dimension([0], 15); ok(await free() === '3', 'side 1 length: ' + await free());
  await dimension([2], 30); ok(await free() === '2', 'side 3 length: ' + await free());
  await dimension([3], 25); ok(await free() === '1', 'side 4 length: ' + await free());
  await relate('alongz', [2]); ok(await free() === '0', 'side 3 Along Z: fully defined ' + await free());
  s = await sketch();
  ok(Math.abs(sideLen(s, 1) - 40) < 1e-6 && Math.abs(sideLen(s, 3) - 25) < 1e-6, 'lengths hold: ' + J([0, 1, 2, 3].map((k) => sideLen(s, k))));
  await h.shot('mw1492-defined');
  // 40 → 55
  const d40 = s.rels.find((c) => c.type === 'distance' && c.value === 40).id;
  const field = page.locator(`[data-s3d-edit="${d40}"]`);
  await field.fill('55'); await field.press('Tab'); await page.waitForTimeout(200);
  s = await sketch();
  ok([15, 55, 30, 25].every((v, k) => Math.abs(sideLen(s, k) - v) < 1e-6), '40 becomes 55, the other lengths hold: ' + J([0, 1, 2, 3].map((k) => sideLen(s, k))));
  // a conflicting relation
  await relate('alongy', [1]);
  ok(await page.locator('[data-s3d-row].text-danger').count() >= 2, 'a conflicting relation: those at odds are shown in red: ' + await page.textContent('[data-s3d-free]') + ' ' + J(await page.locator('[data-s3d-row].text-danger').allTextContents()));
  await h.shot('mw1492-conflict');
  await page.keyboard.press('Control+z');
  ok(await free() === '0', 'undo takes the conflict back');
  // insert and delete
  await pickSides([2]);
  await page.click('[data-s3d="insert"]');
  s = await sketch(); ok(s.splines[0].pts.length === 6, 'Add point on a side: six control points, free ' + await free());
  await page.keyboard.press('Control+z'); ok((await sketch()).splines[0].pts.length === 5, 'undo of insert');
  await page.keyboard.press('Control+y'); s = await sketch(); ok(s.splines[0].pts.length === 6, 'redo of insert');
  await clickAt(s.pts[s.splines[0].pts[3]]);
  await page.click('[data-s3d="delete"]');
  ok((await sketch()).splines[0].pts.length === 5, 'delete a control point');
  await page.keyboard.press('Control+z'); ok((await sketch()).splines[0].pts.length === 6, 'undo of delete');
  await page.keyboard.press('Control+y'); ok((await sketch()).splines[0].pts.length === 5, 'redo of delete');
  for (let i = 0; i < 2; i++) await page.keyboard.press('Control+z');
  s = await sketch(); ok(s.splines[0].pts.length === 5 && await free() === '0', 'back to five, fully defined');
  s = await sketch();
  const rm = await at(await mid(s.splines[0].pts[1], s.splines[0].pts[2]));
  await page.mouse.click(...rm, { button: 'right' }); await page.waitForTimeout(200);
  ok((await sketch()).splines[0].pts.length === 6, 'a right-click on a side adds a control point');
  await page.keyboard.press('Control+z');
  // the curve: its length, hide and show the polygon
  const curveMid = await pc(async () => { const S = await import('/assets/apps/partcraft/dev/sketch3d.js'); const k = window.partcraft.sketch3d.sketch; const q = S.curvePoints(S.splineCurve(k, k.splines[0])); return q[Math.floor(q.length * 0.3)]; });
  await clickAt(curveMid);
  const reading = await page.textContent('[data-s3d-reading]').catch(() => '');
  const splineLen = Number((/: ([\d.]+) mm/.exec(reading) || [])[1]);
  ok(splineLen > 80 && splineLen < 130, 'the picked curve reads its length: ' + reading);
  await page.click('[data-s3d="polygon"]');
  ok(await page.locator('[data-s3d-layer] [data-side]').count() === 0, 'Hide polygon');
  await page.click('[data-s3d="polygon"]');
  ok(await page.locator('[data-s3d-layer] [data-side]').count() === 4, 'Show polygon');
  await page.click('[data-s3d="finish"]'); await settle();
  // a 6 mm circle swept along line and spline
  const path = 30 + await pc(async () => { const S = await import('/assets/apps/partcraft/dev/sketch3d.js'); const f = window.partcraft.part.features.find((x) => x.type === 'sketch3d'); return S.splineLength(f.sketch3d, 'S1'); });
  ok(Math.abs(path - 30 - splineLen) < 0.01, 'the length read is the length of the path: ' + (path - 30) + ' / ' + splineLen);
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    window.partcraft.commit('Sweep', () => {
      const part = window.partcraft.part, f3 = part.features.find((x) => x.type === 'sketch3d');
      const sk = S.newSketch(); S.addCircle(sk, [0, 0], 3);
      const prof = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
      P.addFeature(part, 'sweep', { sketch: prof.id, path: [{ sketch: f3.id }] });
    });
  });
  await settle(); await settle();
  const want = Math.PI * 9 * path;
  let v = await volume();
  ok(v.status === 'ok' && v.engine !== 'mesh' && Math.abs(v.volume / want - 1) < 0.005, `Exact Solids sweep: ${J(v)} want ${want.toFixed(1)}`);
  await h.shot('mw1492-sweep');
  // save, reopen, edit 55 again
  const saved = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
  ok(JSON.parse(saved).version >= 206, 'the file says a newer version: ' + JSON.parse(saved).version);
  await pc(async (text) => { const P = await import('/assets/apps/partcraft/dev/part.js'); await window.partcraft.openText(P.toJSON(P.newPart('x')), 'x.partcraft.json'); await window.partcraft.openText(text, 'Spline.partcraft.json'); }, saved);
  await settle(); await settle();
  v = await volume(); ok(v.status === 'ok' && Math.abs(v.volume / want - 1) < 0.005, 'reopened, the sweep builds: ' + J(v));
  const s3id = await pc(() => window.partcraft.part.features.find((x) => x.type === 'sketch3d').id);
  await page.dblclick(`.pc-tree [data-id="${s3id}"]`); await settle();
  const again = page.locator(`[data-s3d-edit="${d40}"]`);
  await again.fill('45'); await again.press('Tab'); await page.waitForTimeout(200);
  await page.click('[data-s3d="finish"]'); await settle(); await settle();
  const path2 = 30 + await pc(async () => { const S = await import('/assets/apps/partcraft/dev/sketch3d.js'); const f = window.partcraft.part.features.find((x) => x.type === 'sketch3d'); return S.splineLength(f.sketch3d, 'S1'); });
  v = await volume();
  ok(path2 < path - 5 && v.status === 'ok' && Math.abs(v.volume / (Math.PI * 9 * path2) - 1) < 0.005, `edited to 45, the sweep rebuilds: ${J(v)} path ${path.toFixed(2)} → ${path2.toFixed(2)}`);
  const saved2 = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
  // the built-in engine: Exact Solids off
  await addons(false);
  await h.open();
  await pc(async (text) => { await window.partcraft.openText(text, 'Spline.partcraft.json'); }, saved2);
  await settle(); await settle();
  v = await volume();
  ok(v.status === 'ok' && v.engine === 'mesh' && Math.abs(v.volume / (Math.PI * 9 * path2) - 1) < 0.01, `without Exact Solids the sweep builds: ${J(v)} want ${(Math.PI * 9 * path2).toFixed(1)}`);
  await h.shot('mw1492-mesh');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }
