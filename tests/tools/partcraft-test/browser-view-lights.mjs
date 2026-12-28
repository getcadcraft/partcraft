#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-view-lights.mjs — MW.1729 on /lab/partcraft: Settings › 3D look › Light sources.
 *   node tools/partcraft-test/browser-view-lights.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { state } = cliArgs();
const PHASE = process.env.MW_PHASE || '';   // 1 = the four lights, 2 = fixed to, balanced, looks, reload; unset = both
const h = await startHarness({ state, out: path.join(REPO, 'tmp/shots/mw1729-pc'), exact: false, width: 1000, height: 700 });
const { page, ok, pc, built } = h;
const settle = async () => { await built(); await page.waitForTimeout(400); };
const DOC = JSON.stringify({ format: 'partcraft', version: 2, name: 'Lamp', units: 'mm', resolution: 64, seq: 4, rollback: null, features: [
  { id: 'f1', type: 'shape', kind: 'box', name: 'Box', plane: { kind: 'base', name: 'top' }, at: [0, 0], op: 'add', length: 40, width: 30, height: 20, centred: false },
  { id: 'f2', type: 'shape', kind: 'cylinder', name: 'Post', plane: { kind: 'base', name: 'top' }, at: [60, 15], op: 'add', diameter: 24, height: 35 }] });
const grab = () => pc(() => { const v = window.partcraft.view; v.renderNow(); return v.canvas.toDataURL('image/png'); });
const save = (n, u) => fs.writeFileSync(path.join(h.OUT, n + '.png'), Buffer.from(u.split(',')[1], 'base64'));
// brightness of the model's pixels (those that differ from the background in `ref`): mean, left half, right half, the darkest third of `ref`
const stats = (ref, url) => pc(async ([ref, url]) => {
  const read = async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return { w: i.width, h: i.height, d: x.getImageData(0, 0, i.width, i.height).data }; };
  const p = await read(ref), q = await read(url), bg = [p.d[0], p.d[1], p.d[2]], list = [];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const i = (y * p.w + x) * 4, s = p.d[i] + p.d[i + 1] + p.d[i + 2];
    if (s > 200 && Math.max(Math.abs(p.d[i] - bg[0]), Math.abs(p.d[i + 1] - bg[1]), Math.abs(p.d[i + 2] - bg[2])) > 8) list.push([x, s / 3, (q.d[i] + q.d[i + 1] + q.d[i + 2]) / 3]);
  }
  const mid = list.map((a) => a[0]).sort((a, b) => a - b)[list.length >> 1];
  const dark = list.slice().sort((a, b) => a[1] - b[1]).slice(0, Math.floor(list.length / 3));
  const mean = (a) => +(a.reduce((s, x) => s + x[2], 0) / a.length).toFixed(1);
  return { n: list.length, mean: mean(list), left: mean(list.filter((a) => a[0] < mid)), right: mean(list.filter((a) => a[0] >= mid)), shadow: mean(dark) };
}, [ref, url]);
const differ = (a, b) => pc(async ([a, b]) => {
  const read = async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };
  const p = await read(a), q = await read(b); let n = 0;
  for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) n++;
  return n + Math.abs(p.length - q.length);
}, [a, b]);
const openLook = async () => {
  if (!(await page.locator('dialog[data-app-settings][open]').count())) { await page.click('[data-settings-open]'); await page.waitForSelector('dialog[data-app-settings][open]'); await page.click('[data-settings-tab="app"]'); }
  const nav = page.locator('dialog[data-app-settings] .shell-sec-nav button', { hasText: /^3D look$/ });
  if (await nav.count()) await nav.first().click();
};
const close = async () => { await page.waitForTimeout(100); };   // the dialog stays open: the pictures are of the canvas alone
const ctl = (name, field) => page.locator(`[data-view-lights] [data-vl-light="${name}"][data-vl-field="${field}"]`);
const tick = async (name, on) => { await openLook(); await ctl(name, 'on').setChecked(on); await close(); };
const slide = async (name, field, v) => { await openLook(); await ctl(name, field).fill(String(v)); await close(); };
const fixTo = async (name, v) => { await openLook(); await page.locator(`[data-view-lights] input[name="vlFollow-${name}"][value="${v}"]`).check(); await close(); };
const press = async (set) => { await openLook(); await page.click(`[data-view-lights] [data-vl-set="${set}"]`); await close(); };
const look = async (l) => { await openLook(); await page.click(`input[name="pcLook3d"][value="${l}"]`); await close(); };
const lamps = () => pc(() => { const v = window.partcraft.view, r = (l) => ({ i: l.visible ? +l.intensity.toFixed(3) : 0, on: l.parent === v.camera ? 'view' : 'model' }); return { main: r(v.sun), fill: r(v.fillLight), back: r(v.backLight), around: v.hemi.visible ? v.hemi.intensity : v.scene.environmentIntensity, stored: JSON.parse(localStorage.getItem('partcraft.settings') || '{}').lights3d }; });
const ready = async () => { await page.waitForFunction(() => window.partcraft && window.partcraft.view?.lookSet, null, { timeout: 90000 }); };
const load = async () => { await pc((t) => window.partcraft.openText(t, 'Lamp.partcraft.json'), DOC); await page.waitForTimeout(300); await settle(); await pc(() => { const v = window.partcraft.view; v.view('iso'); v.fit(); }); await page.waitForTimeout(600); };
// a surface point facing front (+Z), and the colour drawn there now
const point = () => pc(async () => {
  const THREE = await import('three'), v = window.partcraft.view, rc = new THREE.Raycaster();
  for (let y = -0.8; y < 0.8; y += 0.05) for (let x = -0.8; x < 0.8; x += 0.05) {
    rc.setFromCamera(new THREE.Vector2(x, y), v.camera);
    const hit = rc.intersectObject(v.mesh, false)[0];
    if (hit && hit.face.normal.z > 0.99) {
      // a little way into the face, clear of its edges
      rc.setFromCamera(new THREE.Vector2(x + 0.04, y + 0.02), v.camera); const b = rc.intersectObject(v.mesh, false)[0];
      if (b && b.face.normal.z > 0.99) return b.point.toArray();
    }
  }
  return null;
});
const at = (pt) => pc(async (pt) => {
  const THREE = await import('three'), v = window.partcraft.view; v.renderNow();
  const p = new THREE.Vector3(...pt).project(v.camera), c = v.canvas, g = document.createElement('canvas'); g.width = c.width; g.height = c.height;
  const x = g.getContext('2d'); x.drawImage(c, 0, 0);
  const d = x.getImageData(Math.round((p.x + 1) / 2 * c.width), Math.round((1 - p.y) / 2 * c.height), 1, 1).data;
  return Math.round((d[0] + d[1] + d[2]) / 3);
}, pt);

try {
  await ready();
  await pc(() => localStorage.removeItem('partcraft.settings'));
  await page.reload({ timeout: 90000, waitUntil: 'domcontentloaded' }); await ready(); await load();
  await look('classic'); await press('defaults'); await look('soft'); await press('defaults'); await look('classic');   // the test account keeps settings between runs
  const start = await grab(); save('start', start);
  const s0 = await stats(start, start); console.log('  start', JSON.stringify(s0));
  if (PHASE !== '2') {
  await openLook();
  ok((await page.locator('[data-view-lights] [data-vl-row]').count()) === 4, 'four rows: Main, Fill, Back, Surrounding');
  await page.screenshot({ path: path.join(h.OUT, 'settings.png') });
  await close();

  await tick('main', false);
  const off = await grab(); save('main-off', off); const so = await stats(start, off);
  ok(so.mean < s0.mean - 15, `Main off darkens the model (${s0.mean} -> ${so.mean})`);
  ok((await lamps()).main.i === 0, 'main light out, surrounding stays');
  await tick('main', true);
  ok((await differ(start, await grab())) === 0, 'Main on again: the first picture, pixel for pixel');

  await slide('fill', 'strength', 0.8); await tick('fill', true);
  const f = await grab(); save('fill', f); const sf = await stats(start, f);
  ok(sf.shadow > s0.shadow + 5 && (await lamps()).fill.i === 0.8, `Fill at 0.8 brightens the shadow side (${s0.shadow} -> ${sf.shadow})`);
  await press('defaults');
  ok((await differ(start, await grab())) === 0, 'Defaults: pixel equal to the picture before any change');

  await slide('main', 'az', -120);
  const m = await grab(); save('main-left', m); const sm = await stats(start, m);
  ok(sm.left - sm.right > s0.left - s0.right + 5, `Main around -120: the bright side moves left (left-right ${(s0.left - s0.right).toFixed(1)} -> ${(sm.left - sm.right).toFixed(1)})`);
  await press('defaults');

  }
  if (PHASE !== '1') {
  if (PHASE === '2') { await look('classic'); await press('defaults'); await look('soft'); await press('defaults'); await look('classic'); }
  const start = await grab();
  // back light: fixed to the model it stays on the face; fixed to the view it travels
  await tick('main', false); await slide('back', 'az', -40); await slide('back', 'el', 10); await slide('back', 'strength', 2); await tick('back', true); await fixTo('back', 'model');
  const pt = await point(); ok(!!pt, 'a front face is in view');
  const m0 = await at(pt); await pc(() => window.partcraft.view.orbitBy(25, 0)); await page.waitForTimeout(500);
  const m1 = await at(pt); save('back-model-orbit', await grab());
  ok(Math.abs(m1 - m0) <= 6, `Fixed to the model: the same face keeps its light (${m0} -> ${m1})`);
  await pc(() => { const v = window.partcraft.view; v.view('iso'); v.fit(); }); await page.waitForTimeout(500);
  await fixTo('back', 'view');
  // aim it steeply across the face as the view sees it, where a turn of the view changes the light most
  const nz = await pc(async () => { const THREE = await import('three'), v = window.partcraft.view; v.camera.updateMatrixWorld(); const n = new THREE.Vector3(0, 0, 1).transformDirection(v.camera.matrixWorldInverse); return Math.round(Math.atan2(n.x, n.z) * 180 / Math.PI); });
  await slide('back', 'az', nz + 65); await slide('back', 'el', 0);
  const v0 = await at(pt); await pc(() => window.partcraft.view.orbitBy(25, 0)); await page.waitForTimeout(500);
  const v1 = await at(pt); save('back-view-orbit', await grab());
  ok(Math.abs(v1 - v0) > 10, `Fixed to my view: it travels with the view (${v0} -> ${v1})`);
  await pc(() => { const v = window.partcraft.view; v.view('iso'); v.fit(); }); await page.waitForTimeout(500);
  await press('defaults');

  await press('balanced');
  let l = await lamps();
  ok(l.main.i === 1.1 && l.fill.i === 0.5 && l.back.i === 0.4 && l.around === 1, 'Balanced: 1.1, 0.5, 0.4, surrounding 1.0 ' + JSON.stringify([l.main.i, l.fill.i, l.back.i, l.around]));
  save('balanced', await grab());

  // each look keeps its own
  await look('soft');
  l = await lamps(); ok(l.fill.i === 0 && l.back.i === 0 && l.main.i === 0.65 && l.around === 0.85, 'Soft has its own (still the defaults) ' + JSON.stringify(l));
  const soft = await grab(); save('soft-start', soft);
  await slide('around', 'strength', 1.6);
  const s2 = await grab(); save('soft-around', s2);
  ok((await stats(soft, s2)).mean > (await stats(soft, soft)).mean + 5 && (await lamps()).around === 1.6, 'Soft: Surrounding scales the light from all around');
  await look('classic');
  l = await lamps(); ok(l.main.i === 1.1 && l.around === 1, 'back to Classic: its own adjustments');
  await page.reload({ timeout: 90000, waitUntil: 'domcontentloaded' }); await ready(); await load();
  l = await lamps(); ok(l.main.i === 1.1 && l.fill.i === 0.5 && l.stored.soft.around.strength === 1.6, 'reload keeps both');
  // another tab's change is taken in
  await pc(() => { const s = JSON.parse(localStorage.getItem('partcraft.settings')); delete s.lights3d; const n = JSON.stringify(s); localStorage.setItem('partcraft.settings', n); window.dispatchEvent(new StorageEvent('storage', { key: 'partcraft.settings', newValue: JSON.stringify({ ...s, lights3d: { classic: { fill: { on: true, strength: 1.2 } } } }) })); });
  await page.waitForTimeout(300);
  ok((await lamps()).fill.i === 1.2, 'a change from another tab is applied');
  await press('defaults'); await look('soft'); await press('defaults'); await look('classic');
  ok((await differ(start, await grab())) === 0, 'all back to defaults: the first picture');
  }
  ok(!h.problems.filter((p) => !/status of 404/.test(p)).length, 'no page errors: ' + h.problems.slice(0, 5).join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();
