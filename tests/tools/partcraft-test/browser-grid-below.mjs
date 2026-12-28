#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-grid-below.mjs (MW.1551): Settings > PartCraft > Grid and ground from below, on a new part at /lab/partcraft: pixels of
 * fixed views from above and below against a before-picture drawn with the change stubbed out; the Top base plane's fill at
 * 100, 50 and 0 %; picking it in the view and in the tree; turning through edge-on; the slider, kept after a reload.
 *   node tools/partcraft-test/browser-grid-below.mjs        (on the lab server, as root)
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { showSetting } from '../shell-test/show-setting.mjs';

const { launch, labCookie, BASE, machine } = await import('../gpu-remote/browser.mjs');
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tmp/shots/grid-below');
fs.mkdirSync(out, { recursive: true });
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); } catch { /* no storage */ } });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/WebGL|GPU stall|GL_|favicon|status of 429/i.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' - ' + d : '')); } };
const ev = (fn, a) => page.evaluate(fn, a);
const wait = (ms = 300) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: path.join(out, 'pc-' + n + '.png') });
const ready = async () => { await page.waitForFunction(() => window.partcraft?.regen && window.partcraft.view, null, { timeout: 90000 }); await ev(() => window.partcraft.built()); await wait(); const h = await page.$('[data-hint]'); if (h) await ev(() => { document.querySelectorAll('[data-hint]').forEach((e) => { e.hidden = true; }); }); };
const helpers = () => ev(() => {
  const v = window.partcraft.view;
  const G = window.__g = {
    pics: {},
    // a view up or down at `deg` degrees (positive deg = looking up from underneath)
    cam(deg) { const a = deg * Math.PI / 180, c = v.camera, T = v.controls.target, r = 4 * v.size; c.up.set(0, 1, 0); c.position.set(T.x + r * Math.cos(a) * 0.6, T.y - r * Math.sin(a), T.z + r * Math.cos(a) * 0.8); c.lookAt(T); c.updateMatrixWorld(true); },
    grab(n) { v.renderNow(); const g0 = v.renderer.domElement, c = document.createElement('canvas'); c.width = g0.width; c.height = g0.height; const g = c.getContext('2d'); g.drawImage(g0, 0, 0); G.pics[n] = g.getImageData(0, 0, c.width, c.height).data; },
    diff(a, b) { const p = G.pics[a], q = G.pics[b]; let n = 0, sum = 0; for (let i = 0; i < p.length; i += 4) { const d = Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) + Math.abs(p[i + 3] - q[i + 3]); if (d > 3) n++; sum += d; } return { n, sum }; },
    top: () => v.planes.children.find((g) => g.userData.plane === 'top'),
    // the view as it was before this row
    before(n) { const f = v.followBelow, keep = v._below; v.followBelow = () => {}; v._below = 0; v.planes.children.forEach((g) => v.tintPlane(g)); G.grab(n); v.followBelow = f; v._below = keep; v.planes.children.forEach((g) => v.tintPlane(g)); },
    set(p) { v.setGridBelow(p); },
  };
});

try {
  await page.goto(BASE + '/lab/partcraft?workspace=standard&space=model', { waitUntil: 'load' });
  await ready();
  console.log(await machine(page));
  await helpers();
  let s = await ev(() => ({ set: window.partcraft.view.gridBelow ?? 100, features: window.partcraft.part.features.length, planes: window.partcraft.view.planes.visible, floor: window.partcraft.view.canvas.dataset.floorGrid }));
  ok(s.set === 100 && s.features === 0 && s.planes && s.floor, 'a fresh profile, a new part with base planes and the grid: 100 %', JSON.stringify(s));

  for (const [side, deg] of [['above', -35], ['below', 35]]) {
    const r = await ev((deg) => {
      const G = window.__g; G.cam(deg); G.set(100); G.before('before');
      const out = {};
      for (const p of [100, 50, 0]) { G.set(p); G.grab('p' + p); const f = G.top().children[0].material; out['d' + p] = G.diff('p' + p, 'before').n; out['f' + p] = [f.opacity, f.visible]; }
      // the fill alone, against the same view without it
      const v = window.partcraft.view, f = G.top().children[0];
      for (const p of [100, 50, 0]) { G.set(p); G.grab('w' + p); f.visible = false; G.grab('bare'); f.visible = true; out['fill' + p] = G.diff('w' + p, 'bare'); }
      out.others = v.planes.children.filter((g) => ['front', 'right'].includes(g.userData.plane)).map((g) => g.children[0].material.opacity);
      out.line = G.top().children[1].material.opacity; G.set(100);
      return out;
    }, deg);
    console.log('  ' + side + ' ' + JSON.stringify(r));
    ok(r.d100 === 0, side + ': 100 % is pixel for pixel the picture from before the change');
    if (side === 'above') ok(r.d50 === 0 && r.d0 === 0 && r.f0[0] === 0.07 && r.f0[1], 'above: 50 % and 0 % change no pixel');
    else {
      ok(Math.abs(r.f50[0] - 0.035) < 1e-12 && r.f50[1], 'below at 50 %: the Top fill is half as opaque');
      const ratio = r.fill50.sum / r.fill100.sum;
      ok(r.fill100.n > 1000 && ratio > 0.3 && ratio < 0.7, 'below at 50 %: the fill measures about half as strong', ratio.toFixed(3));
      ok(r.f0[0] === 0 && !r.f0[1] && r.d0 > 1000, 'below at 0 %: the Top fill is not drawn');
      ok(r.line === 0.6 && r.others.every((o) => o === 0.07), 'its outline and the two upright planes are as before', JSON.stringify(r.others));
    }
    await ev((deg) => { window.__g.cam(deg); window.__g.set(0); window.partcraft.view.renderNow(); }, deg);
    await shot(side + '-0');
  }

  console.log('\n== picking at 0 % from underneath');
  const at = await ev(() => {
    const G = window.__g, v = window.partcraft.view; G.cam(35); G.set(0); v.renderNow();
    const r = v.renderer.domElement.getBoundingClientRect(), line = G.top().children[1].geometry.getAttribute('position');
    // points just inside the outline's four edges
    const pts = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, q = v.camera.position.clone().fromArray([0, 0, 0]);
      q.set((line.getX(i) + line.getX(j)) * 0.497, 0, (line.getZ(i) + line.getZ(j)) * 0.497).project(v.camera);
      pts.push({ x: r.left + (q.x + 1) / 2 * r.width, y: r.top + (1 - q.y) / 2 * r.height });
    }
    return pts;
  });
  let picked = '';
  for (const p of at) {
    const hit = await ev((p) => document.elementFromPoint(p.x, p.y)?.tagName, p);
    if (hit !== 'CANVAS') continue;
    await page.mouse.click(p.x, p.y); await wait();
    picked = await ev(() => window.partcraft.view.selectedPlane || '');
    if (picked === 'top') break;
  }
  ok(picked === 'top', 'a click at its outline picks the Top plane', picked);
  s = await ev(() => { const f = window.__g.top().children[0].material; return [f.opacity, f.visible]; });
  ok(s[0] === 0.22 && s[1], 'selected, it keeps its highlight', JSON.stringify(s));
  await shot('below-selected');
  await page.keyboard.press('Escape'); await wait();
  const row = page.locator('[role="treeitem"]', { hasText: /^\s*Top/ }).first();
  if (await row.count()) { await row.click(); await wait(); ok(await ev(() => window.partcraft.view.selectedPlane) === 'top', 'picked from the tree'); }
  else ok(false, 'the tree row for the Top plane was found');
  await page.keyboard.press('Escape'); await wait();

  console.log('\n== turning slowly through edge-on');
  const seq = await ev(() => {
    const G = window.__g, v = window.partcraft.view; v.setPlaneState(null, null); G.set(0);
    const a = [];
    for (let deg = -4; deg <= 12; deg += 0.25) { G.cam(deg); v.renderNow(); const f = G.top().children[0].material; a.push(f.visible ? f.opacity / 0.07 : 0); }
    let back = 0, step = 0;
    for (let i = 1; i < a.length; i++) { if (a[i] > a[i - 1] + 1e-12) back++; step = Math.max(step, a[i - 1] - a[i]); }
    return { first: a[0], last: a.at(-1), back, step };
  });
  console.log('  ' + JSON.stringify(seq));
  ok(seq.first === 1 && seq.last === 0 && seq.back === 0 && seq.step < 0.1, 'the fill only goes one way, in small steps');

  console.log('\n== the slider in Settings, kept after a reload');
  await ev(() => window.__g.set(100));
  const open = async () => { await page.click('[data-settings-open]'); await page.click('[data-settings-tab="app"]'); await showSetting(page, 'input[name="pcGridBelow"]'); };
  await open();
  await page.locator('input[name="pcGridBelow"]').fill('25'); await wait();
  s = await ev(() => ({ view: window.partcraft.view.gridBelow, out: document.querySelector('[data-pc-gridbelow-out]').textContent, kept: JSON.parse(localStorage.getItem('partcraft.settings')).gridBelow }));
  ok(s.view === 25 && s.out === '25 %' && s.kept === 25, 'the slider sets it and says so', JSON.stringify(s));
  await shot('settings');
  await page.keyboard.press('Escape'); await wait();
  ok(!(await ev(() => JSON.stringify(window.partcraft.P.toJSON(window.partcraft.part)).includes('gridBelow'))), 'not in the saved part');
  await page.reload({ waitUntil: 'load' }); await ready();
  s = await ev(() => ({ view: window.partcraft.view.gridBelow, box: document.querySelector('input[name="pcGridBelow"]').value }));
  ok(s.view === 25 && s.box === '25', 'kept after a reload', JSON.stringify(s));
  await open(); await page.locator('input[name="pcGridBelow"]').fill('100'); await page.keyboard.press('Escape'); await wait();
} catch (e) { fail++; console.log('  FAIL ' + e.message); }
ok(problems.length === 0, 'no console errors', problems.slice(0, 3).join(' | '));
console.log(`grid-below (PartCraft): ${pass} ok, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
