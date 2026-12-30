#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-form-all.mjs — MW.1275: the Form handle set to All (key T). Four picked cage points; an arrow is dragged (move), a ring
 * (turn) and a box (scale), each one undo step; W, E and R give the single handles again. Run alone or from browser-form.mjs.
 *   node tools/partcraft-test/browser-form-all.mjs [--state file] [--out dir]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// gpu-with: public_html/assets/apps/partcraft/dev

export async function run(h) {
  const { page, ok, pc, tool, shot } = h;
  console.log('\n== form: the All handle (move, turn and scale at once)');
  await pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 2, name: 'AllTest', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'AllTest.partcraft.json'));
  await pc(() => window.partcraft.exactReady());
  await page.selectOption('[data-workspace]', 'form');
  await page.waitForFunction(() => window.partcraft.workspace === 'form');
  await tool('form-box');
  await page.waitForFunction(() => window.partcraft.part.studies?.form?.cage?.faces.length === 24);
  const cage = () => pc(() => window.partcraft.part.studies.form.cage);
  const screen = (p) => pc((p) => { const { view, host } = window.partcraft; const r = view.canvas.getBoundingClientRect(); const v = new host.THREE.Vector3(...p).project(view.camera); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; }, p);
  const c0 = await cage();
  const find = (x, y, z) => c0.verts.findIndex((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < 1e-6);
  const ids = [find(0, 50, 0), find(50, 50, 0), find(50, 50, 50), find(0, 50, 50)];
  let k = 0;
  for (const i of ids) {
    const q = await screen(c0.verts[i]);
    if (k++) await page.keyboard.down('Shift');
    await page.mouse.click(q[0], q[1]);
    await page.keyboard.up('Shift');
    await page.waitForTimeout(150);
  }
  const pickedText = await page.textContent('#main');
  ok(/4 (vertices|points)/i.test(pickedText), 'four cage points picked');
  await page.keyboard.press('t');
  await page.waitForTimeout(250);
  const shown = () => pc(() => [...window.partcraft.view.overlays.entries()].filter(([k, o]) => k.startsWith('form-gizmo') && o.visible).map(([k]) => k).sort());
  ok((await shown()).length === 3, 'T: arrows, rings and boxes show together (' + (await shown()).join(', ') + ')');
  ok(await page.locator('[data-gizmo="all"].is-primary').count() === 1, 'the panel button All is the chosen one');
  await shot('form-all');
  const centre = (c) => [0, 1, 2].map((i) => ids.reduce((s, v) => s + c.verts[v][i], 0) / 4);
  /** A point of a handle: `off` is in units of the handle's own size (the controls keep a constant size on screen). */
  const handle = (c, off) => pc(({ c, off }) => {
    const { view, host } = window.partcraft, cam = view.camera, p = new host.THREE.Vector3(...c), at = new host.THREE.Vector3();
    cam.getWorldPosition(at);
    const factor = cam.isOrthographicCamera ? (cam.top - cam.bottom) / cam.zoom : p.distanceTo(at) * Math.min(1.9 * Math.tan(Math.PI * cam.fov / 360) / cam.zoom, 7);
    const u = factor / 4, r = view.canvas.getBoundingClientRect();
    const v = p.clone().add(new host.THREE.Vector3(off[0] * u, off[1] * u, off[2] * u)).project(cam);
    return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top];
  }, { c, off });
  const drag = async (from, to) => {
    await page.mouse.move(from[0], from[1]); await page.waitForTimeout(80);
    await page.mouse.down();
    for (let j = 1; j <= 10; j++) await page.mouse.move(from[0] + (to[0] - from[0]) * j / 10, from[1] + (to[1] - from[1]) * j / 10);
    await page.mouse.up(); await page.waitForTimeout(250);
  };
  const undoN = () => pc(() => window.partcraft.hist.undoStack.length);
  const last = () => pc(() => window.partcraft.hist.undoStack.at(-1)?.label);
  const n0 = await undoN();
  // the Y arrow (size 0.7: the shaft reaches 0.35)
  const a = centre(await cage());
  const from = await handle(a, [0, 0.3, 0]);
  await drag(from, [from[0], from[1] - 50]);
  const c1 = await cage(), a1 = centre(c1);
  const rel = (c, m) => ids.map((v) => c.verts[v].map((x, i) => x - m[i]));
  const same = (p, q, tol = 1e-6) => p.every((v, i) => v.every((x, j) => Math.abs(x - q[i][j]) < tol));
  ok(a1[1] > a[1] + 3 && Math.abs(a1[0] - a[0]) < 1e-6 && same(rel(c1, a1), rel(c0, a)), `dragging an arrow moves the four points (y ${a[1].toFixed(1)} → ${a1[1].toFixed(1)})`);
  ok(await undoN() === n0 + 1 && /[Mm]ove/.test(await last()), `one undo step: ${await last()}`);
  // the ring about Z (size 1.55: radius 0.775). Where it crosses an arrow or a box on screen those win, so look how much of it is free.
  const free = [];
  for (let deg = 0; deg < 360; deg += 15) {
    const q = await handle(a1, [0.775 * Math.cos(deg * Math.PI / 180), 0.775 * Math.sin(deg * Math.PI / 180), 0]);
    await page.mouse.move(q[0], q[1]); await page.waitForTimeout(30);
    const on = await pc(() => ['form-gizmo', 'form-gizmo-rotate', 'form-gizmo-scale'].map((n) => { const c = window.partcraft.view.overlays.get(n).controls; return c.enabled ? c.axis : null; }));
    if (on[1] === 'Z' && on[0] === null && on[2] === null) free.push(deg);
  }
  ok(free.length >= 10, `the Z ring is caught at ${free.length} of 24 places round it`);
  const deg = free[Math.floor(free.length / 2)] ?? 45, at = (d) => [0.775 * Math.cos(d * Math.PI / 180), 0.775 * Math.sin(d * Math.PI / 180), 0];
  const rf = await handle(a1, at(deg)), rt = await handle(a1, at(deg + 35));
  await drag(rf, rt);
  const c2 = await cage(), a2 = centre(c2);
  const radii = (c, m) => rel(c, m).map((v) => Math.hypot(...v));
  ok(!same(rel(c2, a2), rel(c1, a1), 1e-3) && radii(c2, a2).every((v, i) => Math.abs(v - radii(c1, a1)[i]) < 1e-6), 'dragging a ring turns them (distances to the middle kept)');
  ok(await undoN() === n0 + 2 && /[Rr]otate|[Tt]urn/.test(await last()), `one undo step: ${await last()}`);
  // the X box (size 1.15: at 0.575, past the arrow's tip)
  const bf = await handle(a2, [0.575, 0, 0]), bt = await handle(a2, [0.85, 0, 0]);
  await drag(bf, bt);
  const c3 = await cage(), a3 = centre(c3);
  const r2 = rel(c2, a2), r3 = rel(c3, a3);
  const ratio = r3.map((v, i) => (Math.abs(r2[i][0]) > 1 ? v[0] / r2[i][0] : null)).filter((v) => v !== null);
  ok(ratio.length && ratio.every((v) => v > 1.1 && Math.abs(v - ratio[0]) < 1e-6) && r3.every((v, i) => Math.abs(v[1] - r2[i][1]) < 1e-6 && Math.abs(v[2] - r2[i][2]) < 1e-6), `dragging a box scales them in X only (x ${ratio[0]?.toFixed(3)})`);
  ok(await undoN() === n0 + 3 && /[Ss]cale/.test(await last()), `one undo step: ${await last()}`);
  await shot('form-all-dragged');
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  ok(JSON.stringify((await cage()).verts) === JSON.stringify(c0.verts), 'three undos give the box back');
  for (const [key, mode] of [['w', 'translate'], ['e', 'rotate'], ['r', 'scale']]) {
    await page.keyboard.press(key); await page.waitForTimeout(150);
    const one = await pc(() => ({ shown: [...window.partcraft.view.overlays.entries()].filter(([k, o]) => k.startsWith('form-gizmo') && o.visible).map(([k]) => k), mode: document.querySelector('[data-gizmo].is-primary')?.dataset.gizmo }));
    ok(one.mode === mode && (one.shown.length <= 1), `${key.toUpperCase()} gives the single ${mode} handle (${one.shown.join(',') || 'none shown: nothing picked after undo'})`);
  }
  await page.selectOption('[data-workspace]', 'design');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness(cliArgs());
  try { await run(h); ok0(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
function ok0(h) { h.ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : '')); }
