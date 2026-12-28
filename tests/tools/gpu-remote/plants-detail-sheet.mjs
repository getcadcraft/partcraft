#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * plants-detail-sheet.mjs — the detailed trees and shrubs (lib/entourage/detail.js) in the real lab ModelCraft: one contact sheet
 * drawn by the Render dialog's own path tracer, a garden of many placements, save and reopen, and the hand-off package.
 *   on the GPU workstation: tools/gpu-remote/run.sh --session plants --lab --no-detach -- tools/gpu-remote/plants-detail-sheet.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from './browser.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(REPO, 'tmp/shots/plants');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m + (d ? ' (' + d + ')' : '')); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
const browser = await launch({ webgpu: true, webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); } catch { /* */ } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('  pageerror: ' + e.message));
const png = (name, url) => fs.writeFileSync(path.join(SHOTS, name), Buffer.from(url.split(',')[1], 'base64'));
try {
  await page.goto(BASE + '/lab/modelcraft?space=paper', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.modelcraft?.model, null, { timeout: 60000 });
  console.log('   ' + await machine(page));
  await page.evaluate(async () => {
    const D = '/assets/apps/modelcraft/dev/';
    const [M, ST, SW, DT, R, PT, L, C, H, F] = await Promise.all(['model.js', 'starter.js', 'detail-swap.js', 'detail.js', 'render-mc.js', 'render/render-pt.js', 'render/looks.js', 'camera.js', 'handoff-mc.js', 'plants/plants.js'].map((f) => import(D + f)));
    const style = { sun: { month: 6, day: 21, hour: 14, lat: 40, lon: -105, tz: -7 } };
    const view = (eye, target) => { const c = new C.Camera(); c.set({ eye, target, fov: 30, persp: true }); c.sceneRadius = 100; return c; };
    const still = async (model, cam, w, h, seconds) => {
      const settings = L.cleanSettings({ mode: 'hq', sky: 'clear' });
      const scene = R.mcScene(model, cam, style, settings, { detail: true, species: await SW.speciesFor(model) });
      const r = await PT.pathTraceStill(scene, settings, { w, h, seconds });
      const bmp = await createImageBitmap(r.blob);
      scene.dispose(); r.release?.();
      return { bmp, engine: r.engine, items: scene.items.length, geometries: new Set(scene.items.map((i) => i.geometry)).size, ms: r.ms, fallback: r.fallback };
    };
    window.__plants = { M, ST, SW, DT, R, H, F, still, view };
  });
  const sheet = await page.evaluate(async () => {
    const { M, ST, DT, still, view } = window.__plants;
    const W = 420, COLS = 7, kinds = DT.DETAIL_KINDS;
    const c = document.createElement('canvas'); c.width = W * COLS; c.height = (W + 34) * Math.ceil(kinds.length / COLS);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    let engine = '', fallback = '';
    for (let i = 0; i < kinds.length; i++) {
      const k = kinds[i], model = new M.Model();
      model.change('plant', (m) => { const d = ST.buildStarter(m, 'ent-' + k.slug, k.slug); d.starter = 'ent-' + k.slug; m.place(m.root, d.id, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); });
      const w = k.size[0] / 1000, h = k.size[2] / 1000, far = Math.max(h, w * 0.95) * 2.15;
      const r = await still(model, view([far * 0.25, -far, h * 0.5 + far * 0.22], [0, 0, h * 0.46]), W, W, 6);
      engine = r.engine; fallback = r.fallback || '';
      const x = (i % COLS) * W, y = Math.floor(i / COLS) * (W + 34);
      g.drawImage(r.bmp, x, y);
      const tris = DT.detailedPlant(k.slug, 1).parts.reduce((s, p) => s + p.indices.length / 3, 0);
      g.fillStyle = '#111'; g.font = '18px sans-serif'; g.fillText(k.slug + '  ' + (k.size[2] / 1000) + ' m  ' + tris.toLocaleString('en-US') + ' tri', x + 8, y + W + 23);
    }
    return { url: c.toDataURL('image/png'), engine, fallback };
  });
  png('plants-contact-sheet.png', sheet.url);
  ok(true, 'contact sheet drawn', sheet.engine + (sheet.fallback ? ', ' + sheet.fallback : ''));
  const garden = await page.evaluate(async () => {
    const { M, ST, SW, H, F, still, view } = window.__plants;
    const T = (x, y) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, 0, 1];
    const list = await ST.plantList();
    const willow = list.find((s) => s.type === 'tree' && s.form === 'weeping');
    const model = new M.Model();
    model.change('garden', (m) => {
      const put = (d, x, y) => m.place(m.root, d.id, T(x, y));
      const kind = (id) => { const d = ST.buildStarter(m, id, id); d.starter = id; return d; };
      const old = ['tree-deciduous-10m', 'tree-conifer-8m', 'tree-birch-9m', 'tree-ornamental-4m', 'tree-columnar-7m'].map((s) => ST.buildEntourage(m, s, s));
      for (let i = 0; i < 25; i++) put(old[i % 5], -30 + (i % 9) * 7.5 + (i % 3), 6 + Math.floor(i / 9) * 9);
      const shrubs = ['ent-shrub-hydrangea', 'ent-shrub-azalea', 'ent-shrub-lavender', 'ent-shrub-grass-fountain', 'ent-shrub-boxwood', 'ent-shrub-fern', 'ent-shrub-juniper', 'ent-shrub-agave'].map(kind);
      for (let i = 0; i < 32; i++) put(shrubs[i % 8], -12 + (i % 16) * 1.6, -3 - Math.floor(i / 16) * 2.2);
      const w = ST.buildPlant(m, willow, 'Willow'); w.starter = 'plant:' + willow.key; put(w, -19, -1);
      put(ST.buildEntourage(m, 'tree-deciduous-6m', 'Winter', { omit: ['leaves'], key: 'winter' }), 17, -1);
    });
    const cam = view([6, -42, 12], [0, 4, 2.5]);
    const r = await still(model, cam, 1600, 900, 40);
    const c = document.createElement('canvas'); c.width = 1600; c.height = 900; c.getContext('2d').drawImage(r.bmp, 0, 0);
    // save and reopen: the same plants are found again, and the file holds only the light ones
    const text = JSON.stringify(model.toJSON());
    const back = new M.Model(); back.load(JSON.parse(text));
    const species = await SW.speciesFor(back);
    const count = (mm) => [...mm.defs.values()].filter((d) => SW.plantOf(mm, d, species)).length;
    const file = model.toJSON();
    const t0 = performance.now();
    const pkg = await H.mcHandoff({ model, cam, style: {}, file, name: 'garden', appVersion: '0' })({ sky: 'clear' }, { w: 1280, h: 720, glb: true });
    const sizes = Object.fromEntries(Object.entries(pkg.files).map(([n, b]) => [n, b.length]));
    return { url: c.toDataURL('image/png'), items: r.items, geometries: r.geometries, ms: r.ms, before: count(model), after: count(back), bytes: text.length, after2: JSON.stringify(model.toJSON()).length, sizes, handoffMs: Math.round(performance.now() - t0) };
  });
  png('plants-garden.png', garden.url);
  ok(garden.items > 100 && garden.geometries < garden.items, 'garden drawn with shared geometry', garden.items + ' items, ' + garden.geometries + ' geometries, ' + Math.round(garden.ms / 1000) + ' s');
  ok(garden.before > 0 && garden.before === garden.after, 'plants are found again after save and reopen', garden.before + ' / ' + garden.after);
  ok(garden.bytes === garden.after2, 'drawing and hand-off leave the file as it was', (garden.bytes / 1024 / 1024).toFixed(1) + ' MB');
  ok(true, 'hand-off package', JSON.stringify(garden.sizes) + ' in ' + garden.handoffMs + ' ms');
} catch (e) { ok(false, 'the run', String(e.stack || e)); }
await browser.close();
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
