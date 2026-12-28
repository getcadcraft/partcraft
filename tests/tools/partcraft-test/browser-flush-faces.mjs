#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-flush-faces.mjs — MW.1304 on /lab/partcraft: faces of two bodies that lie on each other. A 40 × 40 × 10 block and a second
 * body half over it with its top in the same plane. Calm: one color at six view angles. Hatch: the shared area is hatched once a
 * body is picked (real clicks), with a line in the status row. The setting is kept over a reload.
 *   node tools/partcraft-test/browser-flush-faces.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { state, out } = cliArgs();
const h = await startHarness({ state, out: process.argv.includes('--out') ? out : path.join(REPO, 'tmp/mw1304/shots'), exact: true });   // a New body needs Exact Solids
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, shot } = h;
const wait = (ms = 500) => page.waitForTimeout(ms);
const mode = async (v) => { await pc((x) => document.querySelector(`input[name="pcFlush"][value="${x}"]`).click(), v); await wait(); };
const status = () => pc(() => document.querySelector('[data-status]').textContent);
const hatch = () => pc(() => window.partcraft.view.overlays.get('flushHatch')?.userData.flushHatch || 0);
const build = async (depth, lift) => {
  const json = await pc(([depth, lift]) => {
    const { P, S } = window.partcraft;
    const part = P.newPart('Flush');
    const a = S.newSketch(); S.addRect(a, [-20, -20], [20, 20]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 10 });
    const b = S.newSketch(); S.addRect(b, [10, -10], [30, 10]);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b });
    const e2 = P.addFeature(part, 'extrude', { sketch: s2.id, op: 'new', end: 'blind', depth });
    if (lift) P.addFeature(part, 'movebody', { bodies: [e2.id], mode: 'translate', dx: 0, dy: lift[1], dz: lift[2] });
    part.featureColors = { [e2.id]: '#2f6fd6', ...(lift ? { [part.features[part.features.length - 1].id]: '#2f6fd6' } : {}) };
    return JSON.stringify(part);
  }, [depth, lift]);
  await pc((t) => window.partcraft.openText(t, 'Flush.partcraft.json'), json);
  await pc(() => window.partcraft.built()); await wait(1200);
};
/** Both bodies' boxes → the up axis (the block is 10 along it) and points in the middle of the shared area and of the small top alone. */
const where = () => pc(() => {
  const r = window.partcraft.regen, m = r.mesh;
  const box = r.bodies.map(() => ({ min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }));
  for (let t = 0; t < m.indices.length / 3; t++) {
    const b = box[r.bodies.findIndex((x) => x.id === r.faceBody[m.triFace[t]])];
    if (!b) continue;
    for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) { const v = m.positions[m.indices[3 * t + k] * 3 + c]; b.min[c] = Math.min(b.min[c], v); b.max[c] = Math.max(b.max[c], v); }
  }
  const [A, B] = box, up = [0, 1, 2].find((c) => Math.abs(A.max[c] - A.min[c] - 10) < 0.01);
  const over = [0, 1, 2].find((c) => c !== up && Math.abs(B.min[c] - 10) < 0.01);
  const shared = [0, 1, 2].map((c) => (c === up ? A.max[c] : (Math.max(A.min[c], B.min[c]) + Math.min(A.max[c], B.max[c])) / 2));
  const alone = shared.slice(); alone[over] = 26; alone[up] = B.max[up];
  const far = shared.slice(); far[over] = -12;
  return { up, shared, alone, far, box };
});
const screen = (p) => pc((p) => {
  const v = window.partcraft.view; v.render(); v.camera.updateMatrixWorld();
  const q = new v.camera.position.constructor(...p).project(v.camera), r = v.canvas.getBoundingClientRect();
  return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height];
}, p);
/** Colors of a 21 × 21 patch of the canvas around a world point, drawn fresh. */
const patch = (p) => pc((p) => {
  const v = window.partcraft.view; v.renderer.render(v.scene, v.camera);
  const c = v.canvas, g = document.createElement('canvas'); g.width = c.width; g.height = c.height;
  const x = g.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0);
  const q = new v.camera.position.constructor(...p).project(v.camera);
  const d = x.getImageData(Math.round((q.x + 1) / 2 * c.width) - 10, Math.round((1 - q.y) / 2 * c.height) - 10, 21, 21).data;
  let blue = 0, grey = 0, warm = 0;
  for (let i = 0; i < d.length; i += 4) { const [r, gg, b] = [d[i], d[i + 1], d[i + 2]]; if (r - b > 60) warm++; else if (b - r > 50) blue++; else grey++; }
  return { blue, grey, warm };
}, p);
const clickAt = async (p, opts = {}) => { const [x, y] = await screen(p); if (opts.ctrl) await page.keyboard.down('Control'); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); if (opts.ctrl) await page.keyboard.up('Control'); await wait(); };
const clear = async () => { await page.keyboard.press('Escape'); await wait(); };
const six = async (pt) => {
  const seen = [];
  await pc(() => { window.partcraft.view.view('top'); window.partcraft.view.fit(); }); await wait();
  for (const [dx, dy] of [[0, 0], [25, 20], [-30, 10], [20, -15], [50, 5], [-10, -20]]) {
    await pc(([dx, dy]) => { const v = window.partcraft.view; v.view('top'); v.fit(); if (dx || dy) v.orbitBy(dx, dy); }, [dx, dy]); await wait(250);
    seen.push(await patch(pt));
  }
  return seen;
};
const hitAt = (p) => screen(p).then((s) => pc(([x, y]) => { const v = window.partcraft.view, hit = v.pickAt(x, y, { planes: false }); return hit ? hit.kind + ':' + (window.partcraft.regen.faceBody[hit.face] || '') : null; }, s));
try {
  await h.open();
  await pc(() => window.partcraft.exactReady());
  ok(await pc(() => document.querySelector('input[name="pcFlush"][value="hatch"]').checked), 'Settings › PartCraft starts on Hatch');
  const labels = await pc(() => document.querySelector('[data-pc-flush]').textContent.replace(/\s+/g, ' ').trim());
  ok(/Faces that lie on each other/.test(labels) && /Hatch/.test(labels) && /Calm/.test(labels) && /As before/.test(labels), 'the setting and its three choices: ' + labels.slice(0, 80));

  console.log('\n== 10 mm small body (top and bottom in the block\'s planes)');
  await build(10);
  const W = await where(); console.log('   ' + JSON.stringify(W));
  ok(await pc(() => window.partcraft.regen.bodies.length === 2), 'two bodies');
  await mode('flicker');
  const old = await six(W.shared); console.log('   As before, six angles: ' + JSON.stringify(old));
  await shot('flush-1-as-before');
  ok(await pc(() => !window.partcraft.view.mesh.geometry.getAttribute('bodyBack')), 'As before: the drawing carries no depth order');
  const pickOld = await hitAt(W.shared);
  await mode('calm');
  const calm = await six(W.shared); console.log('   Calm, six angles: ' + JSON.stringify(calm));
  await shot('flush-2-calm');
  ok(calm.every((c) => c.blue > 400 && c.grey === 0 && c.warm === 0), 'Calm: the shared area shows the later body\'s color at all six angles');
  ok(await hitAt(W.shared) === pickOld && /^face:/.test(pickOld), 'a click on the shared area picks the same as before (' + pickOld + ')');
  const edge = await pc(() => !!window.partcraft.view.edges.visible);
  ok(edge, 'edges are drawn');
  await mode('hatch');
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await wait();
  ok(await hatch() === 0, 'Hatch with nothing picked: no hatch');
  await clickAt(W.alone);
  ok(await hatch() > 0 && await status() === '2 faces lie on a face of another body.', 'small body picked: ' + await hatch() + ' hatch triangles, "' + await status() + '"');
  await shot('flush-3-hatch-10');
  await clear();
  ok(await hatch() === 0 && !/another body/.test(await status()), 'selection cleared: no hatch, no line');

  console.log('\n== only the tops in one plane');
  const up = [0, 0, 0]; up[W.up] = 5;
  await build(5, up);
  const V = await where();
  ok(Math.abs(V.box[1].max[V.up] - V.box[0].max[V.up]) < 0.01 && Math.abs(V.box[1].min[V.up] - V.box[0].min[V.up]) > 1, 'tops in one plane, bottoms not: ' + JSON.stringify(V.box));
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await wait();
  await clickAt(V.alone);
  ok(await status() === '1 face lies on a face of another body.', 'status: "' + await status() + '"');
  const last = await pc(() => window.partcraft.flushLast);
  ok(Math.abs(last.area - 200) < 2, 'shared area ' + last.area.toFixed(2) + ' mm²');
  await pc(() => { window.partcraft.view.view('top'); window.partcraft.view.fit(); }); await wait();
  await shot('flush-4-hatch-face-picked');
  // picked by its row in the body list instead: no face highlight under the hatch, so the pixels are the calm color and the hatch
  await clear();
  const smallId = await pc(() => window.partcraft.regen.bodies[1].id);
  const row = (id) => pc((id) => document.querySelector(`[data-body-row="${id}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })), id);
  await row(smallId); await wait();
  const on = await patch(V.shared), off = await patch(V.far), rest = await patch(V.alone);
  ok(on.warm > 30 && on.blue > 100 && off.warm === 0 && rest.warm === 0, 'hatch over the calm color in the shared area only: ' + JSON.stringify({ on, off, rest }));
  await shot('flush-4-hatch-top');
  await row(smallId); await wait();
  ok(await hatch() === 0, 'the row clicked again: no hatch');
  await clickAt(V.alone);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await wait(); await shot('flush-5-hatch-iso');
  await mode('calm'); ok(await hatch() === 0 && !/another body/.test(await status()), 'changing to Calm removes the hatch');
  await mode('hatch'); ok(await hatch() > 0, 'back to Hatch with the body still picked: hatched again');
  await clear(); ok(await hatch() === 0, 'cleared');
  // both bodies: Ctrl+click their rows in the body list
  for (const id of await pc(() => window.partcraft.regen.bodies.map((b) => b.id))) await pc((id) => document.querySelector(`[data-body-row="${id}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })), id);
  await wait();
  ok(await hatch() > 0 && /^1 face lies/.test(await status()), 'both bodies picked in the list: ' + await hatch() + ' triangles, "' + await status() + '"');

  console.log('\n== moved up 0.5 mm, and face to face');
  const half = [0, 0, 0]; half[W.up] = 0.5;
  await build(10, half);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await wait();
  await clickAt((await where()).alone);
  ok(await hatch() === 0 && !/another body/.test(await status()), 'moved up 0.5 mm: no hatch, no line');
  const on10 = [0, 0, 0]; on10[W.up] = 10;
  await build(5, on10);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await wait();
  const F = await where(); await clickAt(F.alone);
  ok(await pc(() => window.partcraft.flushLast?.faces === 0) && await hatch() === 0 && !/another body/.test(await status()), 'a body standing on the block (faces look away from each other): not hatched, not counted');

  console.log('\n== kept, and in profiles');
  await mode('calm');
  await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 30000 });
  ok(await pc(() => document.querySelector('input[name="pcFlush"][value="calm"]').checked), 'Calm is kept after a reload');
  // a settings profile carries it: saved on Calm, changed to Hatch, applied again (the buttons of Settings › PartCraft)
  const click = (q) => pc((q) => document.querySelector(q).click(), q);
  await pc(() => { const f = document.querySelector('[data-pc-prof-name]'); f.value = 'Flush test'; f.dispatchEvent(new Event('input', { bubbles: true })); });
  await click('[data-pc-prof-save]'); await wait();
  await mode('hatch');
  await click('[data-pc-prof-list] [data-pc-prof-act="apply"]'); await wait();
  await click('[data-pc-prof-go]'); await wait();
  ok(await pc(() => document.querySelector('input[name="pcFlush"][value="calm"]').checked), 'applying a settings profile brings Calm back');
  await mode('hatch');
  ok(h.problems.length === 0, 'no console errors ' + h.problems.join(' / '));
} catch (e) { await h.failed(e); }
await h.finish();
