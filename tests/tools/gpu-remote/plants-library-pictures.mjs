#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// needs-args: run by hand (tmp/library-plants/map.json first)
// gpu-with: tmp/library-plants/map.json
/**
 * plants-library-pictures.mjs — one color picture per Library plant, drawn from lib/entourage/detail.js in the species' own size
 * and colors by ModelCraft's path tracer. Reads tmp/library-plants/map.json [{slug, uuid, plant}], writes
 * tmp/shots/library-plants/<slug>.webp (480 x 360) and contact-60.webp (one species per shape).
 * For a staged set: --map=<json>, --detail=<a staged detail.js, served to the page in place of the lab's>, --sample=80 (the sheet,
 * spread over the records' habitats).
 *   on the GPU workstation: tools/gpu-remote/run.sh --session plants --lab --timeout 3600 -- tools/gpu-remote/plants-library-pictures.mjs [--sheet-only] [--only=slug,slug]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, BASE } from './browser.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const opt = (n, d) => process.argv.find((a) => a.startsWith('--' + n + '='))?.slice(n.length + 3) || d;
const SHOTS = path.join(REPO, 'tmp/shots/library-plants');
fs.mkdirSync(SHOTS, { recursive: true });
const all = JSON.parse(fs.readFileSync(path.join(REPO, opt('map', 'tmp/library-plants/map.json')), 'utf8'));
const browser = await launch({ webgpu: true, webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
const staged = opt('detail', '');
if (staged) await page.route('**/apps/modelcraft/dev/detail.js*', (route) => route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(REPO, staged), 'utf8') }));
page.on('pageerror', (e) => console.log('  pageerror: ' + e.message));
let pass = 0, fail = 0;
try {
  await page.goto(BASE + '/lab/modelcraft?space=paper', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.modelcraft?.model, null, { timeout: 60000 });
  console.log('   ' + await machine(page));
  const picks = await page.evaluate(async ([all, opt]) => {
    const D = '/assets/apps/modelcraft/dev/';
    const [M, R, PT, L, C, DT, THREE] = await Promise.all([...['model.js', 'render-mc.js', 'render/render-pt.js', 'render/looks.js', 'camera.js', 'detail.js'].map((f) => import(D + f)), import('three')]);
    const kindOf = (p) => DT.plantSlugFor({ type: p.type, form: p.form, foliage: p.foliage, h: p.size.mature.h, s: p.size.mature.s, botanical: p.botanical });
    const style = { sun: { month: 6, day: 21, hour: 14, lat: 40, lon: -105, tz: -7 } }, settings = L.cleanSettings({ mode: 'hq', sky: 'white' });
    window.__draw = async (x) => {
      const p = x.plant, slug = kindOf(p), look = DT.plantLook(p), d = DT.detailedPlant(slug, 1, look);
      const turf = p.form === 'turf';
      // a lawn species is a few centimeters each way: its picture is a square meter of it
      const s = turf ? 1 : p.size.mature.s, h = turf ? Math.max(0.05, p.size.mature.h) : p.size.mature.h;
      const k = [s / d.size[0], s / d.size[1], h / d.size[2]];
      const items = d.parts.map((part) => {
        const I = part.indices, P = part.positions, pos = new Float32Array(I.length * 3);
        for (let i = 0; i < I.length; i++) for (let a = 0; a < 3; a++) pos[i * 3 + a] = P[I[i] * 3 + a] * k[a];
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals();
        return { geometry: g, look: part.color };
      });
      // the camera: higher over a low carpet, then far enough that the whole plant fits a 4:3 frame
      const el = h / s < 0.45 ? 0.55 : h / s < 0.8 ? 0.32 : 0.16, az = 0.22;
      const dir = [Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el)];
      const t = Math.tan((15 * Math.PI) / 180), wide = s * 1.08, tall = h * Math.cos(el) + s * Math.sin(el);
      const far = Math.max(wide / (2 * t * (4 / 3)), tall / (2 * t)) * 1.14 + s * 0.45;
      const target = [0, 0, h * 0.47];
      const cam = new C.Camera(); cam.set({ eye: target.map((v, a) => v + dir[a] * far), target, fov: 30, persp: true }); cam.sceneRadius = Math.max(4, far * 2);
      const scene = R.mcScene(new M.Model(), cam, style, settings);
      scene.items.push(...items);
      scene.bounds = { min: [-s / 2, -s / 2, 0], max: [s / 2, s / 2, h] }; scene.groundAt = 0;
      const r = await PT.pathTraceStill(scene, settings, { w: 960, h: 720, seconds: 4 });
      const big = await createImageBitmap(r.blob), c = document.createElement('canvas'); c.width = 480; c.height = 360;
      const g2 = c.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(big, 0, 0, 480, 360);
      scene.dispose(); r.release?.(); for (const it of items) it.geometry.dispose();
      return { url: c.toDataURL('image/webp', 0.86), slug, engine: r.engine };
    };
    // one species per shape, then every n-th, 60 in all
    const seen = new Set(), first = [];
    for (const x of all) { const k = kindOf(x.plant); if (!seen.has(k)) { seen.add(k); first.push(x); } }
    const order = [...first].sort((a, b) => kindOf(a.plant).localeCompare(kindOf(b.plant)));
    while (order.length > 60) order.splice(Math.floor((order.length * ((order.length * 7) % 11)) / 11), 1);
    const want = opt.sample;
    if (!want) return order.map((x) => x.slug);
    // so many per habitat, a shape at most twice, spread through the list
    const halves = new Map(), habitats = [...new Set(all.map((x) => x.plant.region[0]))], out = [];
    for (const hab of habitats) {
      const list = all.filter((x) => x.plant.region[0] === hab), mine = [], per = Math.ceil(want / habitats.length);
      for (const round of [0, 1]) for (const x of list) { const k = kindOf(x.plant); if (mine.length < per && !mine.includes(x) && (halves.get(k) || 0) <= round) { halves.set(k, (halves.get(k) || 0) + 1); mine.push(x); } }
      out.push(...mine);
    }
    return out.map((x) => x.slug);
  }, [all, { sample: Number(opt('sample', 0)) }]);
  const sheetOnly = process.argv.includes('--sheet-only');
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  const todo = only ? all.filter((x) => only.includes(x.slug)) : sheetOnly ? all.filter((x) => picks.includes(x.slug)) : all;
  const made = new Map(), t0 = Date.now();
  for (const x of todo) {
    try {
      const r = await page.evaluate((v) => window.__draw(v), x);
      const bytes = Buffer.from(r.url.split(',')[1], 'base64');
      fs.writeFileSync(path.join(SHOTS, x.slug + '.webp'), bytes);
      made.set(x.slug, r.url); pass++;
      if (pass % 50 === 0) console.log('  ' + pass + ' drawn, ' + Math.round((Date.now() - t0) / 1000) + ' s, ' + r.engine);
    } catch (e) { fail++; console.log('  FAIL ' + x.slug + ' ' + e.message.split('\n')[0]); }
  }
  const sheet = await page.evaluate(async (cells) => {
    const COLS = 6, W = 480, H = 390, c = document.createElement('canvas'); c.width = W * COLS; c.height = H * Math.ceil(cells.length / COLS);
    const g = c.getContext('2d'); g.fillStyle = '#20242a'; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < cells.length; i++) {
      const img = new Image(); img.src = cells[i].url; await img.decode();
      const x = (i % COLS) * W, y = Math.floor(i / COLS) * H;
      g.drawImage(img, x + 3, y + 3, W - 6, 354); g.fillStyle = '#eee'; g.font = '19px sans-serif'; g.fillText(cells[i].name, x + 8, y + 380);
    }
    return c.toDataURL('image/webp', 0.85);
  }, picks.filter((s) => made.has(s)).map((s) => { const p = all.find((x) => x.slug === s).plant; return { url: made.get(s), name: opt('sample', '') ? p.names.en + ' (' + p.region[0] + ')' : s }; }));
  if (!only) fs.writeFileSync(path.join(SHOTS, opt('sample', '') ? 'contact-sample.webp' : 'contact-60.webp'), Buffer.from(sheet.split(',')[1], 'base64'));
} catch (e) { fail++; console.log('  FAIL ' + String(e.stack || e)); }
await browser.close();
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
