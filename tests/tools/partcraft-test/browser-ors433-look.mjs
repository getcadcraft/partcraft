#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-ors433-look.mjs — ORS4.33 on /lab/partcraft: View menu switches for perspective, floor grid, ground shadow, axes, references, turning.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session ors4b-33 --lab --timeout 600 -- tools/partcraft-test/browser-ors433-look.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/ors433-look/shots'), exact: false, width: 1600, height: 1000 });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, built, shot } = h;
const settle = async () => { await built(); await page.waitForTimeout(400); };
const menu = (cmd) => page.locator(`[data-cmd="${cmd}"]`).first().dispatchEvent('click');
const data = () => pc(() => ({ ...window.partcraft.view.canvas.dataset }));
// where two top corners of the box fall on screen, and the face a click in the middle of the top picks
const probe = () => pc(() => {
  const v = window.partcraft.view, r = v.canvas.getBoundingClientRect();
  const at = (p) => { const q = v.controls.target.clone().set(...p).project(v.camera); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; };
  const len = (a, b) => { const p = at(a), q = at(b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  const c = at([0, 20, 0]), hit = v.pickAt(c[0], c[1], { planes: false });
  return { near: len([-20, 20, 15], [20, 20, 15]), far: len([-20, 20, -15], [20, 20, -15]), hit: hit?.kind, point: hit?.point ? [hit.point.x, hit.point.y, hit.point.z] : null, c };
});
try {
  await pc(() => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] }), 'Part1.partcraft.json'));
  await settle();
  await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); window.partcraft.host.commit('Test', () => P.addFeature(window.partcraft.part, 'shape', { kind: 'box', length: 40, width: 30, height: 20 })); });
  await settle();
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(400);
  const a = await probe();
  ok((await data()).projection !== 'perspective' && Math.abs(a.near - a.far) < 0.5, `parallel to start: near ${a.near.toFixed(1)} px, far ${a.far.toFixed(1)} px`);
  await shot('parallel');
  await menu('view-look-persp'); await page.waitForTimeout(400);
  const b = await probe();
  ok((await data()).projection === 'perspective' && b.near > b.far * 1.01, `perspective: the near edge ${b.near.toFixed(1)} px is longer than the far one ${b.far.toFixed(1)} px`);
  ok(b.hit === 'face' || (b.point && Math.abs(b.point[1] - 20) < 0.5), `a pick in perspective hits the top face: ${b.hit} ${b.point}`);
  await page.mouse.click(b.c[0], b.c[1]); await page.waitForTimeout(300);
  await menu('view-look-floor'); await menu('view-look-shadow'); await page.waitForTimeout(400);
  let d = await data();
  ok(d.viewFloor && d.groundShadow === 'on', `floor grid (${d.viewFloor} mm) and ground shadow on`);
  await shot('perspective-floor-shadow');
  const axes = () => pc(() => window.partcraft.view.planes.children.find((g) => g.userData.axes).visible);
  await menu('view-look-axes'); await page.waitForTimeout(300);
  ok((await axes()) === false, 'origin axes hidden');
  await menu('view-look-refs'); await page.waitForTimeout(200);
  ok(await pc(() => window.partcraft.view.refs.visible === false), 'reference geometry hidden');
  const pos = () => pc(() => window.partcraft.view.camera.position.toArray());
  const p0 = await pos(); await menu('view-spin'); await page.waitForTimeout(900);
  const p1 = await pos();
  ok((await data()).turning === 'on' && Math.hypot(...p1.map((x, i) => x - p0[i])) > 1, 'turning continuously');
  const box = await page.locator('.pc-gl').boundingBox();
  await page.mouse.click(box.x + 40, box.y + box.height - 60); await page.waitForTimeout(200);
  const p2 = await pos(); await page.waitForTimeout(500);
  ok((await data()).turning === 'off' && Math.hypot(...(await pos()).map((x, i) => x - p2[i])) < 1e-6, 'a touch stops the turning');
  await menu('view-look-persp'); await page.waitForTimeout(300);
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(400);
  const e = await probe();
  ok((await data()).projection === 'parallel' && Math.abs(e.near - e.far) < 0.5, 'back to parallel');
  await menu('view-look-persp'); await page.reload(); await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 30000 }); await page.waitForTimeout(800);
  ok((await data()).projection === 'perspective' && (await axes()) === false, 'the switches are kept after a reload');
  // MW.1543: the typed field of view in the view cube menu (Perspective on since the reload)
  await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); if (!window.partcraft.part.features.length) window.partcraft.host.commit('Test', () => P.addFeature(window.partcraft.part, 'shape', { kind: 'box', length: 40, width: 30, height: 20 })); });
  await settle();
  const openCube = () => pc(() => { const c = document.querySelector('[data-vc-home]')?.closest('.pc-cube, [data-viewcube]') || document.querySelector('.cc-viewcube, .viewcube') || document.querySelector('[data-vc-home]').parentElement; c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 700, clientY: 200 })); });
  const typeFov = async (n) => { if (!(await page.locator('.pc-cube-menu').count())) await openCube(); const i = page.locator('.pc-cube-menu [data-view-fov]'); await i.fill(String(n)); await i.press('Enter'); await page.waitForTimeout(400); return Number(await i.inputValue()); };
  await pc(() => window.partcraft.view.view('front')); await page.waitForTimeout(500);
  // width at the target: two points on the plane through the turning point, across the screen
  const widthAt = () => pc(() => { const v = window.partcraft.view, cam = v.camera, r = v.canvas.getBoundingClientRect(), t = v.controls.target;
    const x = t.clone().set(1, 0, 0).applyQuaternion(cam.quaternion); const at = (s) => { const q = t.clone().addScaledVector(x, s).project(cam); return [(q.x + 1) / 2 * r.width, (1 - q.y) / 2 * r.height]; };
    const a = at(-20), b = at(20); return Math.hypot(a[0] - b[0], a[1] - b[1]); });
  const nf = async () => { await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(400); return probe(); };
  ok((await typeFov(10)) === 10 && (await data()).viewFov === '10', 'Field of view 10 typed in the view cube menu');
  await page.keyboard.press('Escape');
  const t10 = await nf();
  ok(t10.hit === 'face' || (t10.point && Math.abs(t10.point[1] - 20) < 0.5), `a pick at 10 degrees hits the top face: ${t10.hit}`);
  await shot('fov-10');
  ok((await typeFov(120)) === 90, '120 is kept to 90');
  ok((await typeFov(3)) === 10, '3 is kept to 10');
  await typeFov(10); await page.keyboard.press('Escape'); await nf(); const wA = await widthAt();
  await typeFov(90); await page.keyboard.press('Escape'); await page.waitForTimeout(300); const wB = await widthAt();   // no refit in between
  const t90 = await nf();
  ok(t90.hit === 'face' || (t90.point && Math.abs(t90.point[1] - 20) < 0.5), `a pick at 90 degrees hits the top face: ${t90.hit}`);
  ok(Math.abs(wB / wA - 1) < 0.01, `10 → 90 degrees: the width at the target stays within 1 %: ${wA.toFixed(2)} → ${wB.toFixed(2)} px`);
  ok(t90.near / t90.far > t10.near / t10.far * 1.05, `the perspective differs: near/far ${(t10.near / t10.far).toFixed(3)} → ${(t90.near / t90.far).toFixed(3)}`);
  await shot('fov-90');
  await menu('view-fit'); await page.waitForTimeout(500);
  const fitted = await pc(() => { const v = window.partcraft.view, cam = v.camera, out = []; for (const x of [-20, 20]) for (const y of [0, 20]) for (const z of [-15, 15]) { const p = v.controls.target.clone().set(x, y, z).project(cam); out.push(Math.abs(p.x) <= 1.05 && Math.abs(p.y) <= 1.05); } return out; });
  ok(fitted.every(Boolean), 'zoom to fit at 90 degrees keeps the box in view: ' + fitted.join());
  await menu('view-section'); await page.waitForTimeout(600);
  ok((await data()).projection === 'perspective', 'section view on at 90 degrees');
  await shot('fov-90-section');
  await menu('view-section'); await page.waitForTimeout(300);
  await pc(() => window.partcraft.view.view('top')); await page.waitForTimeout(500);
  ok((await data()).viewFov === '90', 'view cube view at 90 degrees');
  await page.reload(); await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 30000 }); await page.waitForTimeout(800);
  ok((await data()).viewFov === '90' && (await data()).projection === 'perspective', 'the field of view is there after a reload');
  await typeFov(30); await page.keyboard.press('Escape');
  await menu('view-look-persp'); await menu('view-look-axes'); await menu('view-look-refs'); await menu('view-look-floor'); await menu('view-look-shadow'); await page.waitForTimeout(300);
  const errs = h.problems.filter((x) => !/429/.test(x));
  ok(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
