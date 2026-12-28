#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-open-stop.mjs — /lab/partcraft: a large STL, OBJ, PLY and 3MF and a large .partcraft.json open behind the shared card.
 * Stop while reading (or repairing) leaves the part as it was; letting it run gives the import box with the same counts; the window
 * stays live; the own file says when it can no longer stop; small files show no card. The files are made here.
 * STEP, BREP, .3dm, NASTRAN, DXF and DWG (0.16) the same; one dropped on the view; small ones of every kind read in the worker.
 *   tools/gpu-remote/run.sh --session mw1230 --lab --timeout 600 -- tools/partcraft-test/browser-open-stop.mjs [cad]   (cad: only the CAD files)
 */
// gpu-with: public_html/assets/apps/partcraft/dev
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
import * as GEN from './open-stop-files.mjs';
import * as SCFX from './sc-fixtures.mjs';
import * as FCFX from './fcstd-fixtures.mjs';
import * as SWFX from './sldprt-fixtures.mjs';

const ONLY = process.argv[2] === 'cad';

let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra ? ' — ' + extra : '')); } };
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1230-pc-'));
// a closed block with a wavy top on an N x N grid
function block(N) {
  const v = [], t = [];
  const id = (i, j, top) => (top ? (N + 1) * (N + 1) : 0) + j * (N + 1) + i;
  for (const top of [0, 1]) for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) v.push([i / 4, j / 4, top ? 20 + Math.sin(i / 17) * Math.cos(j / 23) * 3 : 0]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    t.push([id(i, j, 1), id(i + 1, j, 1), id(i + 1, j + 1, 1)], [id(i, j, 1), id(i + 1, j + 1, 1), id(i, j + 1, 1)]);
    t.push([id(i, j, 0), id(i + 1, j + 1, 0), id(i + 1, j, 0)], [id(i, j, 0), id(i, j + 1, 0), id(i + 1, j + 1, 0)]);
  }
  const side = (a, b, c, d) => t.push([a, c, d], [a, d, b]);
  for (let i = 0; i < N; i++) {
    side(id(i, 0, 0), id(i, 0, 1), id(i + 1, 0, 0), id(i + 1, 0, 1)); side(id(i + 1, N, 0), id(i + 1, N, 1), id(i, N, 0), id(i, N, 1));
    side(id(0, i + 1, 0), id(0, i + 1, 1), id(0, i, 0), id(0, i, 1)); side(id(N, i, 0), id(N, i, 1), id(N, i + 1, 0), id(N, i + 1, 1));
  }
  return { v, t };
}
const stlOf = ({ v, t }) => { const b = Buffer.alloc(84 + t.length * 50); b.writeUInt32LE(t.length, 80); t.forEach((f, k) => f.forEach((c, n) => v[c].forEach((x, a) => b.writeFloatLE(x, 84 + k * 50 + 12 + n * 12 + a * 4)))); return b; };
function zip(entries) {   // stored, or deflated
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = table[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const parts = [], dir = []; let at = 0;
  for (const [name, data] of entries) {
    const n = Buffer.from(name), z = zlib.deflateRawSync(data, { level: 1 }), head = Buffer.alloc(30), cd = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(8, 8); head.writeUInt32LE(crc(data), 14); head.writeUInt32LE(z.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(n.length, 26);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(8, 10); cd.writeUInt32LE(crc(data), 16); cd.writeUInt32LE(z.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(n.length, 28); cd.writeUInt32LE(at, 42);
    parts.push(head, n, z); dir.push(cd, n); at += 30 + n.length + z.length;
  }
  const d = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(d.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, d, end]);
}
const big = block(300), small = block(2);
const file = (name, data) => fs.writeFileSync(path.join(DIR, name), data);
file('big.stl', stlOf(big));
file('big.obj', big.v.map((p) => 'v ' + p.join(' ')).join('\n') + '\n' + big.t.map((f) => 'f ' + f.map((i) => i + 1).join(' ')).join('\n') + '\n');
file('big.ply', 'ply\nformat ascii 1.0\nelement vertex ' + big.v.length + '\nproperty float x\nproperty float y\nproperty float z\nelement face ' + big.t.length + '\nproperty list uchar int vertex_indices\nend_header\n' + big.v.map((p) => p.join(' ')).join('\n') + '\n' + big.t.map((f) => '3 ' + f.join(' ')).join('\n') + '\n');
file('big.3mf', zip([['[Content_Types].xml', Buffer.from('<Types/>')], ['3D/3dmodel.model', Buffer.from('<?xml version="1.0"?><model unit="millimeter"><resources><object id="1" type="model"><mesh><vertices>' + big.v.map((p) => `<vertex x="${p[0]}" y="${p[1]}" z="${p[2]}"/>`).join('') + '</vertices><triangles>' + big.t.map((f) => `<triangle v1="${f[0]}" v2="${f[1]}" v3="${f[2]}"/>`).join('') + '</triangles></mesh></object></resources><build><item objectid="1"/></build></model>')]]));
file('small.stl', stlOf(small));
file('broken.stl', Buffer.alloc(20));

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, serviceWorkers: 'block', locale: 'en-US' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); } catch {} });
const page = await ctx.newPage();
const problems = [];
let readerAt = '';   // where the lab serves the reader: beside the modules the page loaded
page.on('request', (q) => { const u = q.url(); if (!readerAt && /\/files-ui\.js/.test(u)) readerAt = new URL('./open-read.js', u).href; });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/429|favicon|ERR_|Failed to load resource/.test(m.text())) problems.push(m.text()); });
try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.partcraft && !!document.querySelector('[data-busy]'), null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  console.log('machine: ' + await machine(page));
  await page.evaluate(() => {
    window.__w = { log: [], stopAt: '', frames: 0, title: '' };
    const look = () => {
      const c = document.querySelector('#shell-busy-stack')?.firstElementChild; if (!c) return;
      const stage = c.querySelector('.shell-busy-stage')?.textContent || '', b = c.querySelector('[data-shell-busy-stop]'), stop = !!b && !b.hidden && !b.disabled;
      const line = stage + ' | stop ' + stop;
      if (window.__w.log.at(-1) !== line) window.__w.log.push(line);
      window.__w.title = c.textContent.replace(/\s+/g, ' ');
      if (window.__w.stopAt && new RegExp(window.__w.stopAt).test(stage) && stop) { window.__w.stopAt = ''; b.click(); }
    };
    new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    const tick = () => { window.__w.frames++; requestAnimationFrame(tick); }; tick();
  });
  const reset = (stopAt = '') => page.evaluate((s) => { window.__w.log = []; window.__w.title = ''; window.__w.stopAt = s; window.__w.frames = 0; }, stopAt);
  const cardUp = () => page.evaluate(() => !!document.querySelector('#shell-busy-stack')?.firstElementChild);
  const part = () => page.evaluate(() => { const p = window.partcraft.part; return { n: p.features.length, name: p.name, text: JSON.stringify(p).length }; });
  const bodyText = () => page.evaluate(() => document.body.innerText);
  const dialog = () => page.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.innerText : ''; });
  const closeDialogs = () => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  const open = (name) => page.setInputFiles('[data-file]', path.join(DIR, name));
  const waitText = (s, ms = 120000) => page.waitForFunction((x) => document.body.innerText.includes(x), s, { timeout: ms });

  const before = await part();
  // ---------------------------------------------------------------- CAD files (0.16)
  const BIG = [['step', () => GEN.step(70)], ['brep', () => GEN.brep(80)], ['3dm', () => GEN.threedm(20, 60)], ['nas', () => GEN.nas(280)], ['dxf', () => GEN.dxf(200)], ['dwg', () => GEN.dwg(200)]];
  const asked = '[data-mesh-import], [data-drawing3d]';
  for (const [ext, make] of BIG) {
    const name = 'big.' + ext;
    file(name, make());
    console.log('== ' + ext + ' (' + (fs.statSync(path.join(DIR, name)).size / 1048576).toFixed(1) + ' MB): Stop while reading');
    const was = await part();
    await reset('Reading|repairing|Working'); await open(name);
    await waitText('Stopped: ' + name + ' was not opened', 60000).catch(() => {});
    await page.waitForTimeout(3000);
    let w = await page.evaluate(() => window.__w);
    ok((await bodyText()).includes('Stopped: ' + name + ' was not opened. The part has not changed.'), ext + ': says it was not opened', JSON.stringify([w.log, await dialog()]));
    ok(JSON.stringify(await part()) === JSON.stringify(was) && !await dialog() && !await cardUp(), ext + ': the part is as it was, nothing arrives later', await dialog());
    ok(w.title.includes('Opening ' + name), ext + ': the card said Opening <file>', w.title);
    await closeDialogs();
    console.log('== ' + ext + ': again, to the end');
    await reset(); const t0 = Date.now(); await open(name);
    await page.waitForFunction((s) => !!document.querySelector(s), asked, { timeout: 120000 }).catch(() => {});
    w = await page.evaluate(() => window.__w);
    ok(await page.evaluate((s) => !!document.querySelector(s), asked), ext + ': it opens after a Stop', await dialog());
    ok(w.log.some((l) => /stop true/.test(l)) && !await cardUp(), ext + ': the card offered Stop and is gone', JSON.stringify(w.log));
    ok(w.frames > 5, ext + ': frames were drawn while it read (' + w.frames + ' in ' + (Date.now() - t0) + ' ms)');
    console.log('   ' + (Date.now() - t0) + ' ms; card: ' + w.log.join(' / '));
    await closeDialogs(); await page.waitForTimeout(600); await closeDialogs();
  }
  console.log('== Esc, and a drop on the view');
  {
    await reset(); await open('big.step');
    await page.waitForFunction(() => /Reading/.test(document.querySelector('#shell-busy-stack .shell-busy-stage')?.textContent || ''), null, { timeout: 30000 });
    await page.keyboard.press('Escape');
    await waitText('Stopped: big.step was not opened', 30000).catch(() => {});
    await page.waitForTimeout(2000);
    ok((await bodyText()).includes('Stopped: big.step') && !await dialog() && JSON.stringify(await part()) === JSON.stringify(before), 'Esc is Stop');
    await reset('Reading|repairing');
    const b64 = fs.readFileSync(path.join(DIR, 'big.step')).toString('base64');
    await page.evaluate((data) => {
      const dt = new DataTransfer();
      dt.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'dropped.step'));
      document.querySelector('[data-stage]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, b64);
    await waitText('Stopped: dropped.step was not opened', 60000).catch(() => {});
    await page.waitForTimeout(2000);
    ok((await bodyText()).includes('Stopped: dropped.step') && !await dialog() && !await cardUp(), 'a dropped STEP has the card and Stop too', JSON.stringify(await page.evaluate(() => window.__w.log)));
    await closeDialogs();
  }
  console.log('== small files of every kind are read by the worker');
  {
    const KICAD = '(kicad_pcb (version 20221018) (general (thickness 1.6)) (gr_rect (start 0 0) (end 40 30) (stroke (width 0.1) (type solid)) (layer "Edge.Cuts")))';
    const small = [['solid', 'a.step', GEN.step(2), { fmt: 'step' }], ['solid', 'a.brep', GEN.brep(2), { fmt: 'brep' }], ['solid', 'a.3dm', GEN.threedm(1, 2), { fmt: '3dm' }], ['solid', 'a.nas', GEN.nas(2), { fmt: 'nas' }],
      ['drawing', 'a.dxf', GEN.dxf(2), { isDxf: true }], ['drawing', 'a.dwg', GEN.dwg(2), { isDxf: false }], ['kicad', 'a.kicad_pcb', Buffer.from(KICAD), {}],
      ['sc', 'a.sc', Buffer.from(SCFX.makeDesign({ bodies: [{ name: 'Box', bytes: SCFX.encodeBody(SCFX.box().solid) }] })), {}],
      ['fcstd', 'a.FCStd', Buffer.from(FCFX.plateDocument().bytes || FCFX.plateDocument()), {}], ['sw', 'a.sldprt', Buffer.from(SWFX.part(SWFX.boxNodes(0.01, 0.02, 0.03))), {}]];
    for (const [kind, name, bytes, data] of small) {
      const r = await page.evaluate(async ([k, n, b, d, at]) => {
        const M = await import(at);
        let onPage = false;
        try {
          const out = await M.readInWorker(k, Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), n, { data: d, onPage: () => { onPage = true; } });
          let asked = '';
          if (out.doc && k === 'fcstd') asked = typeof await out.doc.shapeText([...out.doc.objects.values()][0]);
          if (out.doc && k === 'sw') asked = typeof await out.doc.geometry();
          out.doc?.dispose?.();
          return { onPage, keys: Object.keys(out), asked };
        } catch (e) { return { onPage, error: e.code || e.message }; }
      }, [kind, name, bytes.toString('base64'), data, readerAt]);
      ok(!r.error && !r.onPage, name + ': read in the worker', JSON.stringify(r));
    }
    // and through Open: a small file shows no card
    file('small.step', GEN.step(2));
    await reset(); await open('small.step');
    await page.waitForFunction(() => !!document.querySelector('[data-mesh-import]'), null, { timeout: 30000 }).catch(() => {});
    ok(await page.evaluate(() => !!document.querySelector('[data-mesh-import]')) && (await page.evaluate(() => window.__w.log.length)) === 0, 'a small STEP opens with no card');
    await closeDialogs(); await page.waitForTimeout(500);
  }
  for (const ext of ONLY ? [] : ['stl', 'obj', 'ply', '3mf']) {
    console.log('== ' + ext + ': Stop while reading');
    await reset('Reading|repairing'); await open('big.' + ext);
    await waitText('Stopped: big.' + ext + ' was not opened', 60000).catch(() => {});
    await page.waitForTimeout(1500);
    let w = await page.evaluate(() => window.__w);
    ok((await bodyText()).includes('Stopped: big.' + ext + ' was not opened. The part has not changed.'), ext + ': says it was not opened', JSON.stringify(w.log));
    ok(JSON.stringify(await part()) === JSON.stringify(before) && !await dialog() && !await cardUp(), ext + ': the part is as it was, no import box, no card', await dialog());
    await closeDialogs(); await page.waitForTimeout(500);

    console.log('== ' + ext + ': to the end');
    await reset(); const t0 = Date.now(); await open('big.' + ext);
    await page.waitForFunction(() => !!document.querySelector('[data-mesh-import]'), null, { timeout: 120000 });
    const ms = Date.now() - t0; w = await page.evaluate(() => window.__w);
    const d = await dialog();
    ok(d.replace(/[,.\s\u00a0]/g, '').includes(String(big.t.length)), ext + ': the import box has every triangle (' + big.t.length + ')', d.slice(0, 300));
    ok(w.log.some((l) => /(Reading the file|repairing).*stop true/.test(l)) && !await cardUp(), ext + ': the card offered Stop and is gone', JSON.stringify(w.log));
    ok(w.frames > 5, ext + ': frames were drawn while it read (' + w.frames + ' in ' + ms + ' ms)');
    console.log('   ' + ms + ' ms; card: ' + w.log.join(' / '));
    await closeDialogs(); await page.waitForTimeout(500); await closeDialogs();
  }

  if (ONLY) throw Object.assign(new Error('done'), { done: true });
  console.log('== Stop while repairing');
  await reset('repairing'); await open('big.stl');
  await waitText('Stopped: big.stl was not opened', 60000).catch(() => {});
  await page.waitForTimeout(1500);
  { const w = await page.evaluate(() => window.__w);
    ok(w.log.some((l) => /repairing.*stop true/.test(l)) && !await dialog() && JSON.stringify(await part()) === JSON.stringify(before), 'Stop during repair: no import box, the part as it was', JSON.stringify(w.log)); }

  console.log('== small and broken');
  await reset(); await open('small.stl');
  await page.waitForFunction(() => !!document.querySelector('[data-mesh-import]'), null, { timeout: 30000 });
  ok((await page.evaluate(() => window.__w.log.length)) === 0, 'a small file shows no card');
  await closeDialogs();
  await open('broken.stl');
  await page.waitForFunction(() => !!document.querySelector('dialog[open]'), null, { timeout: 30000 });
  ok(/broken\.stl/.test(await dialog()) && !await cardUp(), 'a broken file gives its usual message', await dialog());
  await closeDialogs();

  console.log('== .partcraft.json');
  // a big own file: the big STL taken into the part, its saved text kept
  await open('big.stl');
  await page.waitForFunction(() => !!document.querySelector('[data-mesh-import]'), null, { timeout: 120000 });
  await page.evaluate(() => [...document.querySelectorAll('dialog[open] button')].at(-1).click());
  await page.waitForFunction(() => window.partcraft.part.features.length > 0, null, { timeout: 120000 });
  await page.waitForTimeout(4000); await closeDialogs();
  const own = await page.evaluate(() => JSON.stringify(window.partcraft.part));
  file('big.partcraft.json', own);
  console.log('   big.partcraft.json: ' + (own.length / 1048576).toFixed(1) + ' MB');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.partcraft, null, { timeout: 60000 });
  await page.waitForTimeout(2500); await closeDialogs();
  await page.evaluate(() => {
    window.__w = { log: [], stopAt: '', title: '' };
    new MutationObserver(() => {
      const c = document.querySelector('#shell-busy-stack')?.firstElementChild; if (!c) return;
      const stage = c.querySelector('.shell-busy-stage')?.textContent || '', b = c.querySelector('[data-shell-busy-stop]'), stop = !!b && !b.hidden && !b.disabled;
      const line = stage + ' | stop ' + stop;
      if (window.__w.log.at(-1) !== line) window.__w.log.push(line);
      if (window.__w.stopAt && new RegExp(window.__w.stopAt).test(stage) && stop) { window.__w.stopAt = ''; b.click(); }
    }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  const fresh = await part();
  const discard = async () => { await page.waitForTimeout(600); await page.evaluate(() => { const d = document.querySelector('dialog[open]'); if (d && !d.querySelector('[data-mesh-import]')) [...d.querySelectorAll('button')].at(-1).click(); }); };
  await reset('Reading'); await open('big.partcraft.json'); await discard();
  await waitText('was not opened', 60000).catch(() => {});
  await page.waitForTimeout(2000);
  { const w = await page.evaluate(() => window.__w);
    ok((await bodyText()).includes('Stopped: big.partcraft.json was not opened') && JSON.stringify(await part()) === JSON.stringify(fresh), 'Stop while the file is read leaves the part as it was', JSON.stringify([w.log, fresh, await part(), await dialog()])); }
  await reset(); await open('big.partcraft.json'); await discard();
  await page.waitForFunction(() => window.partcraft.part.features.length > 0, null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(3000);
  { const w = await page.evaluate(() => window.__w);
    ok((await part()).n > 0 && !await cardUp(), 'the file opens', JSON.stringify([await part(), await dialog()]));
    ok(w.log.some((l) => /cannot be stopped.*stop false/.test(l)), 'replacing the part has no Stop and says why', JSON.stringify(w.log));
    console.log('   card: ' + w.log.join(' / ')); }
  await page.screenshot({ path: 'tmp/mw1230-partcraft.png' }).catch(() => {});
} catch (e) { if (!e.done) ok(false, 'the run', e.stack); }
ok(!problems.length, 'no page errors', problems.slice(0, 5).join(' | '));
await browser.close();
fs.rmSync(DIR, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
