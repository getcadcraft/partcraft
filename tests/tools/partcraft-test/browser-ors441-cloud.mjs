#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-ors441-cloud.mjs: ORS4.41, the point cloud host in PartCraft at /lab/partcraft. A made-up scan (LAS, metres, Z up) of a 100 x 60 mm
 * plate top at 10 mm with a round post on it: open it, place it on a box, compare, color the part, measure, fit a flat face and a cylinder,
 * add one to Surfaces, save and reopen.
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';

const OUT = path.join(process.cwd(), 'tmp/shots/ors441pc');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (d ? '  [' + d + ']' : '')); };
const errors = [];

// file coordinates in metres, Z up. In the part (mm, Y up): part x = file x*1000, part y = file z*1000, part z = -file y*1000.
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5;
const pts = [];
for (let i = 0; i <= 200; i++) for (let j = 0; j <= 120; j++) { const x = i * 0.0005, y = j * 0.0005; if (Math.hypot(x - 0.05, y - 0.03) > 0.012) pts.push([x, y, 0.010 + rnd() * 0.0001]); }
for (let i = 0; i < 160; i++) for (let k = 0; k <= 50; k++) { const a = (i / 160) * 2 * Math.PI, r = 0.012 + rnd() * 0.0001; pts.push([0.05 + r * Math.cos(a), 0.03 + r * Math.sin(a), 0.010 + k * 0.0004]); }
function las(points) {
  const n = points.length, hdr = Buffer.alloc(227), buf = Buffer.alloc(n * 20);
  const mn = [0, 1, 2].map((k) => points.reduce((a, p) => Math.min(a, p[k]), Infinity)), mx = [0, 1, 2].map((k) => points.reduce((a, p) => Math.max(a, p[k]), -Infinity));
  hdr.write('LASF', 0, 'latin1'); hdr[24] = 1; hdr[25] = 2; hdr.writeUInt16LE(227, 94); hdr.writeUInt32LE(227, 96); hdr[104] = 0; hdr.writeUInt16LE(20, 105); hdr.writeUInt32LE(n, 107);
  [0.00001, 0.00001, 0.00001, 0, 0, 0].forEach((v, k) => hdr.writeDoubleLE(v, 131 + 8 * k));
  [mx[0], mn[0], mx[1], mn[1], mx[2], mn[2]].forEach((v, k) => hdr.writeDoubleLE(v, 179 + 8 * k));
  points.forEach((p, i) => { for (let k = 0; k < 3; k++) buf.writeInt32LE(Math.round(p[k] * 100000), i * 20 + 4 * k); });
  return Buffer.concat([hdr, buf]);
}

const browser = await launch({ webgl: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', serviceWorkers: 'block', acceptDownloads: true });
  const own = labCookie();
  await ctx.addCookies([...own, { ...own[0], name: 'cc_lang', value: 'en', httpOnly: false }]);
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch {} });
  const page = await ctx.newPage();
  const limited = (m) => /status of 429/.test(m.text());
  page.on('console', (m) => { if (m.type() === 'error' && !limited(m) && !/WebGL|GPU stall|GL_|favicon/i.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message + ' :: ' + String(e.stack).split('\n').slice(0, 5).join(' < ')));
  if (process.env.PCDBG) { page.on('console', (m) => console.log('    CON ' + m.type() + ' ' + m.text().slice(0, 300))); page.on('worker', (w) => { console.log('    WORKER ' + w.url()); w.on('console', (m) => console.log('    WCON ' + m.text())); }); page.on('response', (r) => { if (/worker|octree|pointcloud/.test(r.url()) && r.status() >= 300) console.log('    HTTP ' + r.status() + ' ' + r.url()); }); }
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load' });
  await page.waitForFunction(() => window.partcraft?.part && window.ccAddons?.list?.().some((a) => a.id === 'pointcloud'), null, { timeout: 90000 });
  console.log(await machine(page));
  const ev = (fn, a) => page.evaluate(fn, a);
  const frame = () => ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 150)))));
  const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
  while (await page.$('[data-autosave-dialog] [data-autosave-discard], [data-autosave] [data-autosave-discard]')) { await page.locator('[data-autosave-discard]').first().click().catch(() => {}); await page.waitForTimeout(200); }
  // a plate 100 x 60 x 10 with a post of radius 12 and height 20, in the part's own features
  await ev(async () => {
    const pc = window.partcraft;
    await pc.ready;
    const P = pc.P;
    pc.commit('plate', () => { pc.part.features.length = 0; });
  });
  await ev(() => window.ccAddons.loader.setEnabled('pointcloud', true));
  await page.waitForFunction(() => window.ccPointCloud, null, { timeout: 60000 }).catch(async (e) => {
    console.log('add-on state', JSON.stringify(await ev(() => window.ccAddons.list().filter((a) => a.id === 'pointcloud').map((a) => ({ state: a.state, reason: a.reason, version: a.version })))), errors.join(' | '));
    throw e;
  });
  ok(true, 'the Point clouds add-on goes on in PartCraft');
  await page.locator('[role="tab"][data-rtab^="addon-pointcloud"]').dispatchEvent('click');
  ok(await page.isVisible('[data-pc-panel]'), 'the Point clouds tab opens');
  // a box for the plate: added as a mesh body through the app's own STL open
  await ev(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); window.partcraft.host.commit('Test', () => P.addFeature(window.partcraft.part, 'shape', { kind: 'box', length: 100, width: 60, height: 10 })); });
  await ev(() => window.partcraft.built());
  const bbox = await ev(() => { const m = window.partcraft.regen?.mesh; if (!m) return null; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < m.positions.length; i++) { lo[i % 3] = Math.min(lo[i % 3], m.positions[i]); hi[i % 3] = Math.max(hi[i % 3], m.positions[i]); } return { lo: lo.map((v) => +v.toFixed(2)), hi: hi.map((v) => +v.toFixed(2)) }; });
  console.log('    part box ' + JSON.stringify(bbox));
  ok(!!bbox, 'the part is there', JSON.stringify(bbox));
  await ev(() => { if (window.ccImportUnits) window.ccImportUnits.resolve = async () => ({ unit: 'm' }); });
  await page.setInputFiles('[data-pc-file]', { name: 'plate.las', mimeType: 'application/octet-stream', buffer: las(pts) });
  await page.waitForTimeout(1500);
  const go = page.locator('[data-pc-build]');
  if (await go.count()) await go.first().click();
  const settled = async () => { await page.waitForFunction(() => { const x = window.ccPointCloud; if (!x?.cloud) return false; const s = x.view.stats(); return s.drawn > 0 && s.loading === 0; }, null, { timeout: 90000 }); await frame(); };
  await settled().catch(async (e) => { await shot('zz-build'); console.log('    build state ' + JSON.stringify(await ev(() => ({ cloud: !!window.ccPointCloud?.cloud, st: window.ccPointCloud?.view?.stats?.(), text: document.querySelector('[data-pc-panel]')?.textContent.replace(/\s+/g, ' ').slice(0, 500), dlg: [...document.querySelectorAll('dialog[open]')].map((d) => d.textContent.slice(0, 200)) }))) + ' ' + errors.join(' | ')); throw e; });
  ok(true, 'the scan is built and drawn', JSON.stringify(await ev(() => window.ccPointCloud.view.stats().drawn)));
  ok(await ev(() => !!window.partcraft.part.addonData?.pointcloud?.link), 'the part keeps a link to the scan');
  // place: the part's box, the scan moved so its plate top lies on the part's top
  const fold = async (k) => { await page.locator(`[data-pcx-fold="${k}"]`).evaluate((e) => { e.open = true; e.scrollIntoView(); }); };
  await fold('place');
  const want = await ev(() => {
    const x = window.ccPointCloud, c = x.cloud, T = x.placement().T;
    // the file's (0, 0, 10 mm) point in the part, before any move
    const f = [0, 0, 0.010].map((v, k) => v - c.origin[k] + T[k]);
    return [f[0] * 1000, f[2] * 1000, -f[1] * 1000];
  });
  // the STL's Z-up plate opens as the part shows it: find which way its thickness runs
  const up = [0, 1, 2].find((k) => Math.abs(bbox.hi[k] - bbox.lo[k] - 10) < 0.01);
  ok(up === 1, 'the plate lies flat (thickness along Y)', String(up));
  const target = [bbox.lo[0], bbox.hi[1], bbox.hi[2]];
  for (const [i, k] of ['x', 'y', 'z'].entries()) await page.fill(`[data-pcx-${k}]`, (target[i] - want[i]).toFixed(3)).then(() => page.locator(`[data-pcx-${k}]`).dispatchEvent('change'));
  await frame(); await settled();
  await ev(() => window.partcraft.view3d.view('iso'));
  await frame(); await settled(); await shot('01-scan-on-part');
  // compare
  await page.locator('[data-pc-sec="compare"]').evaluate((e) => { e.open = true; e.scrollIntoView(); e.dispatchEvent(new Event('toggle')); });
  await page.fill('[data-pcx-tol]', '1');
  await page.click('[data-pcx-run]');
  await page.waitForFunction(() => document.querySelectorAll('[data-pcx-row]').length > 0, null, { timeout: 90000 }).catch(() => {});
  const cmp = await ev(() => ({ out: document.querySelector('[data-pcx-cmp-out]').textContent, legend: document.querySelector('[data-pcx-legend]').textContent, rows: [...document.querySelectorAll('[data-pcx-row]')].map((r) => r.textContent) }));
  console.log('    ' + JSON.stringify(cmp));
  ok(cmp.rows.length >= 1 && /%/.test(cmp.legend), 'compare: a table per body and shares per band');
  await frame(); await shot('02-compare');
  // color the part
  await fold('paint');
  await page.fill('[data-pcx-paint-tol]', '1');
  await page.click('[data-pcx-paint]');
  await page.waitForFunction(() => /%/.test(document.querySelector('[data-pcx-paint-out]').textContent), null, { timeout: 90000 }).catch(() => {});
  const painted = await ev(() => document.querySelector('[data-pcx-paint-out]').textContent);
  ok(/within it/.test(painted), 'the part is colored by its distance from the scan', painted);
  ok(await ev(() => window.partcraft.view3d.overlays.has('pointcloud:paint')), 'the colored surface is in the view');
  await frame(); await shot('03-painted');
  await page.click('[data-pcx-unpaint]');
  // measure: two points on the plate top, 80 mm apart along x, found on screen
  await ev(() => window.partcraft.view3d.view('top'));
  await frame(); await settled();
  await fold('measure');
  await page.click('[data-pcx-measure]');
  const screen = (mm) => ev((mm) => { const v = window.partcraft.view3d; v.camera.updateMatrixWorld(); const p = new v.camera.position.constructor(...mm).project(v.camera), r = v.canvas.getBoundingClientRect(); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height }; }, mm);
  const fileToPart = (f) => [target[0] + f[0] * 1000, target[1] + (f[2] - 0.010) * 1000, target[2] - f[1] * 1000];
  const clickAt = async (mm) => { const s = await screen(mm); await page.mouse.click(s.x, s.y); await frame(); };
  await clickAt(fileToPart([0.010, 0.010, 0.010])); await clickAt(fileToPart([0.090, 0.010, 0.010]));
  const meas = await ev(() => document.querySelector('[data-pcx-measure-out]').textContent);
  const d = Number(/Distance ([\d.]+) mm/.exec(meas)?.[1]);
  ok(Math.abs(d - 80) < 1.5, 'measure reads the 80 mm between two scan points', meas);
  await shot('04-measure');
  await page.click('[data-pcx-measure]');
  // fit a flat face, then the cylinder
  await fold('fit');
  await page.fill('[data-pcx-fit-radius]', '14'); await page.fill('[data-pcx-fit-tol]', '0.2');
  await page.click('[data-pcx-fit]');
  await clickAt(fileToPart([0.018, 0.030, 0.010]));
  await page.waitForFunction(() => /RMS|No face/.test(document.querySelector('[data-pcx-fit-out]').textContent), null, { timeout: 60000 }).catch(() => {});
  const flat = await ev(() => document.querySelector('[data-pcx-fit-out]').textContent);
  ok(/Flat: .*RMS 0\.0/.test(flat), 'a flat face is fitted to the plate top', flat);
  await page.click('[data-pcx-fit]');   // off, then the cylinder
  await ev(() => window.partcraft.view3d.view('iso'));
  await frame(); await settled();
  await page.selectOption('[data-pcx-fit-kind]', 'cylinder');
  await page.fill('[data-pcx-fit-radius]', '16');
  await page.click('[data-pcx-fit]');
  await clickAt(fileToPart([0.05 + 0.012 * Math.cos(-Math.PI / 4), 0.03 + 0.012 * Math.sin(-Math.PI / 4), 0.020]));
  await page.waitForFunction(() => /RMS|No face|No scan/.test(document.querySelector('[data-pcx-fit-out]').textContent), null, { timeout: 60000 }).catch(() => {});
  const cyl = await ev(() => document.querySelector('[data-pcx-fit-out]').textContent);
  const r = Number(/Radius ([\d.]+) mm/.exec(cyl)?.[1]);
  ok(Math.abs(r - 12) < 0.2, 'the post is fitted as a cylinder of radius 12', cyl);
  await shot('05-fit');
  await page.click('[data-pcx-fit-add]');
  await page.waitForTimeout(800);
  const study = await ev(() => (window.partcraft.part.studies?.nurbs?.items || []).map((i) => i.name));
  ok(study.some((n) => /cylinder/i.test(n)), 'the fitted face is in the Surfaces set', JSON.stringify(study));
  await ev(() => window.partcraft.setWorkspace('surfaces')); await frame(); await shot('06-surfaces');
  await ev(() => window.partcraft.setWorkspace('design')); await frame();
  // save and reopen: the link and the place come back
  const text = await ev(() => window.partcraft.P.toJSON(window.partcraft.part));
  const before = await ev(() => window.partcraft.part.addonData.pointcloud.link);
  await ev(async () => { await window.ccPointCloud.setCloud(null); });
  await ev(async (t) => { await window.partcraft.openText(t, 'again.part.json'); }, text);
  await page.waitForFunction(() => window.ccPointCloud?.cloud, null, { timeout: 60000 }).catch(() => {});
  const after = await ev(() => ({ id: window.ccPointCloud?.cloud?.id, place: window.partcraft.part.addonData?.pointcloud?.link?.place }));
  ok(after.id === before.id && JSON.stringify(after.place) === JSON.stringify(before.place), 'save and reopen: the scan opens again in its place', JSON.stringify(after));
  await page.click('[role="tab"][data-rtab^="addon-pointcloud"]').catch(() => {});
  // switching the add-on off puts the view back
  await ev(() => window.ccAddons.loader.setEnabled('pointcloud', false));
  await frame();
  ok(await ev(() => !window.ccPointCloud && !window.partcraft.view3d.scene.getObjectByName('pointcloud-units') && ![...window.partcraft.view3d.overlays.keys()].some((k) => k.startsWith('pointcloud:'))), 'switched off: nothing of the scan is left in the view');
  ok(!errors.length, 'no page errors', errors.slice(0, 3).join(' | '));
} catch (e) { fail++; console.log('  FAIL ' + (e.stack || e.message)); } finally {
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
}
process.exit(fail ? 1 : 0);
