#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-print-lay-all.mjs: MW.1437 on the lab page. Lay all down in Export › Parts for printing (a bracket, a plate on edge, a pin),
 * and Each body on its own in Check for 3D printing (a part with two bodies), with the files read back.
 *   tools/gpu-remote/run.sh --session <s> --lab -- tools/partcraft-test/browser-print-lay-all.mjs
 */
import { startHarness, cliArgs } from './browser-harness.mjs';
import path from 'node:path';
import fs from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ctx, ok, pc, shot } = h;
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const load = (f) => import(pathToFileURL(path.join(DEV, f)).href);
const I = await load('i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + '/lang/en.json', 'utf8')) });
const A = await load('assembly.js'), P = await load('part.js'), S = await load('sketch.js');

const front = { kind: 'base', name: 'front' };
const part = (name, build) => { const p = P.newPart(name); build(p); return p; };
const ext = (p, sk, depth, op = 'add') => { const s = P.addFeature(p, 'sketch', { plane: front, sketch: sk }); P.addFeature(p, 'extrude', { sketch: s.id, op, end: 'blind', depth }); };
const rect = (a, b) => { const sk = S.newSketch(); S.addRect(sk, a, b); return sk; };
const bracket = part('Bracket', (p) => { ext(p, rect([0, 0], [40, 60]), 5); ext(p, rect([0, 0], [40, 5]), 30); });
const plate = part('Plate', (p) => ext(p, rect([0, 0], [40, 40]), 3));
const pin = part('Pin', (p) => { const sk = S.newSketch(); S.addCircle(sk, [0, 0], 3); ext(p, sk, 30); });
const asm = A.newAssembly('Stand');
const T = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
A.insertPart(asm, bracket).place = T(0, 0, 0); A.insertPart(asm, plate).place = T(60, 0, 0); A.insertPart(asm, pin).place = T(120, 0, 0);

const unzip = (data) => { const u = new Uint8Array(data), dv = new DataView(u.buffer), res = {}; let o = 0;
  while (o + 30 <= u.length && dv.getUint32(o, true) === 0x04034b50) { const meth = dv.getUint16(o + 8, true), cs = dv.getUint32(o + 18, true), nl = dv.getUint16(o + 26, true), el = dv.getUint16(o + 28, true), nm = new TextDecoder().decode(u.subarray(o + 30, o + 30 + nl)); let body = u.subarray(o + 30 + nl + el, o + 30 + nl + el + cs); if (meth === 8) body = inflateRawSync(body); res[nm] = new Uint8Array(body); o += 30 + nl + el + cs; } return res; };
const objects = (bytes) => [...new TextDecoder().decode(unzip(bytes)['3D/3dmodel.model']).matchAll(/<object id="\d+"[^>]*name="([^"]*)"[^>]*>([\s\S]*?)<\/object>/g)].map((m) => {
  const v = [...m[2].matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)].map((q) => [+q[1], +q[2], +q[3]]), lo = [0, 1, 2].map((k) => Math.min(...v.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...v.map((p) => p[k])));
  return { name: m[1], lo, hi, size: hi.map((x, k) => Math.round((x - lo[k]) * 100) / 100) }; });
const stlBox = (b) => { const d = Buffer.from(b), n = d.readUInt32LE(80), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) { const x = d.readFloatLE(84 + t * 50 + 12 + v * 12 + k * 4); lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); } return { z: Math.round(lo[2] * 1000) / 1000, size: hi.map((x, k) => Math.round((x - lo[k]) * 100) / 100) }; };

const D = 'dialog.pc-dialog ';
const download = async (sel) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click(sel)]); return { name: d.suggestedFilename(), data: fs.readFileSync(await d.path()) }; };
const menu = async (cmd) => { await page.click('[data-export-menu] > summary'); await page.click(`[data-export-menu] [data-cmd="${cmd}"]`); };
const openPP = async () => { await menu('export-asm-print'); await page.waitForSelector('[data-pp-window]'); await page.waitForTimeout(200); };
const close = async () => { await page.click(D + 'button[data-key="cancel"]'); await page.waitForTimeout(300); };
const lay = async (tick) => {
  await page.setChecked('[data-pp-lay-hand]', tick); await page.evaluate(() => { document.querySelector('[data-pp-lay-progress]').textContent = ''; });
  await page.click('[data-pp-lay-all]'); await page.waitForFunction(() => /Laid down/.test(document.querySelector('[data-pp-lay-progress]')?.textContent), null, { timeout: 60000 });
};
const rows = () => page.evaluate(() => [...document.querySelectorAll('[data-pp-row]')].map((r) => ({ name: r.children[1].textContent, key: r.dataset.ppRow, h: +r.dataset.ppH, down: r.dataset.ppDown,
  words: r.querySelector('[data-pp-way-words]')?.textContent || '', support: r.querySelector('[data-pp-way-words]')?.dataset.ppWaySupport, hand: !!r.querySelector('[data-pp-way-hand]'), ways: r.querySelectorAll('[data-pp-way] option').length })));
const by = (list, n) => list.find((r) => r.name === n);
const footprints = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-pp-item]')].map((r) => [r.dataset.ppItem, [Math.round(+r.getAttribute('width')), Math.round(+r.getAttribute('height'))].sort((a, b) => a - b).join('x')])));
const kept = () => page.evaluate(() => JSON.stringify(window.partcraft.asm.print?.parts || {}));

try {
  await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await h.open();
  console.log('\n== Lay all down: parts for printing');
  await pc((t) => window.partcraft.openText(t, 'Stand.partcraft-asm.json'), A.toJSON(asm));
  await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(400);
  await openPP();
  let r = await rows();
  ok(r.length === 3 && r.every((x) => !x.words), 'three parts, no lists before the run: ' + r.map((x) => x.name + ' h=' + x.h).join(', '));
  const before = await kept();
  await lay(false); r = await rows();
  ok(r.every((x) => x.words && x.ways > 1 && /support [\d.]+ cm², height [\d.]+ mm, footprint/.test(x.words)), 'each line has the way, support, height, footprint and a list: ' + r.map((x) => x.name + ': ' + x.words).join(' | '));
  ok(by(r, 'Plate').support === '0' && by(r, 'Plate').h === 3, 'the plate lies flat (support 0, 3 high)');
  ok(/^On the large back face/.test(by(r, 'Bracket').words) && by(r, 'Bracket').h === 30, 'the bracket on its large back');
  ok(by(r, 'Pin').support === '0' && by(r, 'Pin').h === 30, 'the pin as ranked: ' + by(r, 'Pin').words);
  let fp = await footprints();
  ok(fp[by(r, 'Plate').key] === '40x40' && fp[by(r, 'Bracket').key] === '40x60' && fp[by(r, 'Pin').key] === '6x6', 'the plate preview shows them so: ' + JSON.stringify(fp));
  await shot('mw1437-lay-all');
  await close();
  ok(await kept() !== before, 'kept with the assembly: ' + await kept());
  await page.keyboard.press('Control+z'); await page.waitForTimeout(500);
  ok(await kept() === before, 'one Undo restores all three: ' + await kept());

  await openPP(); await lay(false);
  const pinKey = by(await rows(), 'Pin').key;
  const opts = await page.$$eval(`[data-pp-way="${pinKey}"] option`, (o) => o.map((x) => x.textContent));
  await page.selectOption(`[data-pp-way="${pinKey}"]`, String(opts.length - 1)); await page.waitForTimeout(300);
  let p = by(await rows(), 'Pin');
  ok(p.hand && p.h !== 30, 'the pin set by hand from the list (' + opts.at(-1) + '): ' + p.words);
  const handDown = p.down;
  await lay(false); p = by(await rows(), 'Pin');
  ok(p.down === handDown && p.hand && /Kept as set by hand: 1/.test(await page.textContent('[data-pp-lay-progress]')), 'run again: the pin is kept and marked: ' + p.words);
  await lay(true); p = by(await rows(), 'Pin');
  ok(p.down !== handDown && p.h === 30 && !p.hand, 'with the tick it changes: ' + p.words);
  await close();

  console.log('\n== Each body on its own');
  await pc(() => { const k = 'cc-addons:partcraft', s = JSON.parse(localStorage.getItem(k) || '{}'); s.on = { ...(s.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(s)); });
  await h.open();
  const two = part('Two', (q) => { ext(q, rect([0, 0], [4, 50]), 4); ext(q, rect([20, 0], [50, 3]), 30, 'new'); });
  const openTwo = async (text) => { await pc((t) => window.partcraft.openText(t, 'Two.partcraft.json'), text); await h.built(); await page.waitForFunction(() => window.partcraft.regen?.bodies?.length === 2 && window.partcraft.regen.faceBody, null, { timeout: 60000 }); };
  await openTwo(JSON.stringify(two));
  const openEach = async () => {
    await menu('export-print'); await page.waitForSelector(D + '[data-print-ok]', { timeout: 120000 });
    await page.click(D + '[data-print-lay] > summary'); await page.waitForSelector(D + '[data-lay-each]');
    await page.click(D + '[data-lay-each] > summary'); await page.waitForSelector(D + '[data-lay-body-words]', { timeout: 60000 });
  };
  const bodies = () => page.evaluate(() => [...document.querySelectorAll('[data-lay-body]')].map((l) => ({ text: l.querySelector('[data-lay-body-words]')?.textContent, support: l.querySelector('[data-lay-body-words]')?.dataset.layBodySupport })));
  const ways = () => page.evaluate(() => window.partcraft.part.print?.bodies || null);
  await openEach();
  ok(await ways() === null, 'opening the list changes nothing');
  await page.click(D + '[data-lay-all]'); await page.waitForFunction(() => /Laid down: 2/.test(document.querySelector('[data-lay-progress]')?.textContent), null, { timeout: 60000 });
  const b = await bodies(), w = await ways();
  ok(b.length === 2 && b.every((x) => x.support === '0') && w && Object.keys(w).length === 2, 'two bodies laid down: ' + b.map((x) => x.text).join(' | ') + ' ' + JSON.stringify(w));
  await shot('mw1437-each-body');
  const f = await (async () => {
    const got = page.waitForEvent('download', { timeout: 60000 });
    await page.click(D + 'button[data-key="3mf"]');
    const dlg = await page.waitForSelector(D + 'button[data-key="export"]', { timeout: 4000 }).catch(() => null);
    if (dlg) await dlg.click();
    const d = await got; return { name: d.suggestedFilename(), data: fs.readFileSync(await d.path()) };
  })();
  const os = objects(f.data);
  ok(os.length === 2 && os.every((o) => Math.abs(o.lo[2]) < 1e-6), 'the 3MF has two objects, each on Z 0: ' + JSON.stringify(os.map((o) => ({ n: o.name, lo: o.lo, size: o.size }))));
  ok(os.map((o) => o.size[2]).sort((a, c) => a - c).join() === '3,4', 'each at its chosen way (4 and 3 high): ' + os.map((o) => o.size.join('×')).join(' | '));
  ok(/turned its own way/.test(await h.statusText()), 'status says so: ' + await h.statusText());
  const saved = await pc(() => JSON.stringify(window.partcraft.part));
  await page.keyboard.press('Control+z'); await h.built(); await page.waitForTimeout(400);
  ok(await ways() === null, 'one Undo takes both ways back');
  await openTwo(saved);
  ok(JSON.stringify(await ways()) === JSON.stringify(w), 'saved and opened again, the ways are kept');
  await openEach();
  ok((await bodies()).every((x) => x.support === '0'), 'the list shows them again');
  await close();

  await menu('export-asm-print'); await page.waitForSelector('[data-pp-bodies]');
  ok(await page.getAttribute('[data-pp-bodies-note]', 'data-pp-bodies-note') === 'each', 'one file per body says they are turned');
  const z = unzip((await download(D + 'button[data-key="download"]')).data), stl = Object.keys(z).filter((n) => n.endsWith('.stl')).map((n) => stlBox(z[n]));
  ok(stl.length === 2 && stl.every((s) => s.z === 0) && stl.map((s) => s.size[2]).sort((a, c) => a - c).join() === '3,4', 'zip of STL: each on the bed its own way: ' + JSON.stringify(stl));

  await menu('export-print-copies'); await page.waitForSelector('[data-pc-window]');
  await page.selectOption('[data-pc-copies]', 'n'); await page.fill('[data-pc-number]', '2'); await page.waitForTimeout(400);
  ok(await page.getAttribute('[data-pc-down-row]', 'data-pc-down-row') === 'each' && !await page.$('[data-pc-flip]'), 'copies window: each body its own way, no Flip');
  const c = objects((await download(D + 'button[data-key="download"]')).data);
  ok(c.length === 4 && c.every((o) => Math.abs(o.lo[2]) < 1e-6), 'two copies: four objects on Z 0: ' + c.map((o) => o.name + ' ' + o.size.join('×')).join(' | '));
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
