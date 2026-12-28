#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-print-objects.mjs — 0.16 MW.1302 on /lab/partcraft, real clicks, the downloads read back: a gray lid with a red plate flush in its
 * pocket and a blue peg beside it: the Print objects list, the 3MF (2 build items, 3 meshes), Print on its own, Put into…, the tick, one
 * color, the choice kept with the part, a deleted body.
 *   tools/gpu-remote/run.sh --session mw1302 --lab -- tools/partcraft-test/browser-print-objects.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, machine, remote, BASE } from '../gpu-remote/browser.mjs';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tmp/shots/partcraft-print-objects');
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const n = (s, re) => (s.match(re) || []).length;
const unzip = (b) => { const out = {}; let o = 0; while (o + 30 <= b.length && b.readUInt32LE(o) === 0x04034b50) { const cs = b.readUInt32LE(o + 18), nl = b.readUInt16LE(o + 26), xl = b.readUInt16LE(o + 28); out[b.subarray(o + 30, o + 30 + nl).toString()] = b.subarray(o + 30 + nl + xl, o + 30 + nl + xl + cs).toString('utf8'); o += 30 + nl + xl + cs; } return out; };
const xmlOf = (b) => unzip(b)['3D/3dmodel.model'] || '';
const counts = (x) => [n(x, /<item /g), n(x, /<mesh>/g), n(x, /<components>/g)].join(' ');
const colors = (x) => [...x.matchAll(/displaycolor="(#[0-9A-F]{6})FF"/g)].map((m) => m[1]).sort().join(' ');

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(90000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));

const load1 = async () => { await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 45000 }); };
const menu = async (cmd) => { await page.click('[data-export-menu] summary'); await page.click(`[data-export-menu] [data-cmd="${cmd}"]`); };
const open3mf = async () => { await menu('export-3mf'); await page.waitForSelector('dialog [data-print-objects]'); };
const save = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.click('dialog button[data-key="export"]')]); await page.waitForSelector('dialog [data-print-objects]', { state: 'detached' }); return xmlOf(fs.readFileSync(await d.path())); };
const cancel = async () => { await page.click('dialog button[data-key="cancel"]'); await page.waitForSelector('dialog [data-print-objects]', { state: 'detached' }); };
const lines = () => page.$$eval('dialog li[data-print-object] > [data-print-object-name]', (e) => e.map((x) => x.textContent));
const whys = () => page.$$eval('dialog [data-print-why]', (e) => e.map((x) => x.textContent));
const shot = (name) => page.screenshot({ path: path.join(OUT, name + '.png') });
const same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ': ' + JSON.stringify(a));

/** Open a part: text = a saved part, or null = build the lid, the plate and the peg. → the ids of their bodies */
const load = (text = null) => page.evaluate(async (text_) => {
  const dev = '/assets/apps/partcraft/dev/';
  const P = await import(dev + 'part.js'), S = await import(dev + 'sketch.js');
  if (text_) { await window.partcraft.openText(text_, 'Lid.partcraft.json'); await window.partcraft.built(); return null; }
  const p = P.newPart('Lid set'), front = { kind: 'base', name: 'front' };
  const box = (a, b, depth, op) => { const sk = S.newSketch(); S.addRect(sk, a, b); const f = P.addFeature(p, 'sketch', { plane: front, sketch: sk }); return P.addFeature(p, 'extrude', { sketch: f.id, op, end: 'blind', depth, reverse: op !== 'cut' }).id; };
  const lid = box([0, 0], [60, 40], 4, 'add'), cut = box([10, 10], [30, 20], 1, 'cut'), plate = box([10, 10], [30, 20], 1, 'new'), peg = box([70, 0], [74, 4], 10, 'new');
  p.featureColors = { [lid]: '#8b8f94', [cut]: '#8b8f94', [plate]: '#c62828', [peg]: '#1565c0' };
  p.bodyInfo = { [lid]: { name: 'Lid' }, [plate]: { name: 'Plate' }, [peg]: { name: 'Peg' } };
  await window.partcraft.openText(P.toJSON(p), 'Lid.partcraft.json');
  await window.partcraft.built();
  return { lid, plate, peg, cut };
}, text);
const saved = () => page.evaluate(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));

try {
  try { await load1(); } catch { await page.waitForTimeout(30000); await load1(); }
  console.log(await machine(page));
  const id = await load();
  await page.waitForFunction(() => window.partcraft.regen?.bodies?.length === 3 && window.partcraft.regen.faceBody);
  await page.evaluate(() => localStorage.removeItem('pc.print3mf.colors'));

  console.log('\n== found by itself');
  await open3mf();
  same((await lines()).sort(), ['Lid (2 parts: Lid, Plate)', 'Peg'], 'the list');
  same(await whys(), ['Plate was put into Lid because it sits in it.'], 'why');
  await shot('01-list');
  let x = await save();
  same(counts(x), '2 3 1', '3MF: build items, meshes, components objects');
  same(colors(x), '#1565C0 #8B8F94 #C62828', 'colors');

  console.log('\n== by hand');
  await open3mf();
  await page.click(`dialog [data-print-alone="${id.plate}"]`);
  same((await lines()).sort(), ['Lid', 'Peg', 'Plate'], 'Print on its own');
  x = await save();
  same(counts(x), '3 3 0', '3MF: three build items');
  let text = await saved();
  same(JSON.parse(text).printObjects, { alone: [id.plate] }, 'the choice is in the saved part');
  await load(); await load(text);
  await open3mf();
  same((await lines()).sort(), ['Lid', 'Peg', 'Plate'], 'saved, opened again: the same list');
  await page.selectOption(`dialog [data-print-into="${id.plate}"]`, id.lid);
  same((await lines()).sort(), ['Lid (2 parts: Lid, Plate)', 'Peg'], 'Put into… Lid');
  await page.selectOption(`dialog [data-print-into="${id.peg}"]`, id.lid);
  same(await lines(), ['Lid (3 parts: Lid, Plate, Peg)'], 'Put into… by hand');
  same((await whys()).sort(), ['Peg was put into Lid by your choice.', 'Plate was put into Lid because it sits in it.'], 'why, by hand');
  await shot('02-by-hand');
  x = await save();
  same(counts(x), '1 3 1', '3MF: one build item of three parts');
  same(await page.evaluate(() => window.partcraft.part.printObjects), { into: { [id.peg]: id.lid } }, 'only the change by hand is kept');

  console.log('\n== one color, the tick');
  await open3mf();
  await page.click(`dialog [data-print-alone="${id.peg}"]`);
  await page.click('dialog [data-print-color-mode="one"]');
  x = await save();
  same([counts(x), n(x, /basematerials/g), n(x, /<component objectid/g)], ['2 3 1', 0, 2], 'one color: one object of two parts, no colors');
  same(await page.evaluate(() => window.partcraft.part.printObjects || null), null, 'back to what is found: nothing kept');
  await open3mf();
  await page.click('dialog [data-print-color-mode="keep"]');
  await page.click('dialog [data-print-mode="each"]');
  same((await lines()).sort(), ['Lid', 'Peg', 'Plate'], 'unticked: every body its own');
  same(await page.locator('dialog [data-print-into]').count(), 0, 'unticked: nothing to put into');
  x = await save();
  same([counts(x), colors(x)], ['3 3 0', '#1565C0 #8B8F94 #C62828 #C8C8C8'], 'unticked: the file as before (the default color under the painted faces stays, as it was)');
  text = await saved();
  same(JSON.parse(text).printObjects, { off: true }, 'the choice is kept');

  console.log('\n== a deleted body, undo, cancel');
  const gone = JSON.parse(text);
  gone.printObjects = { into: { [id.peg]: id.lid } };
  gone.features = gone.features.slice(0, -2);   // the peg's sketch and extrude
  delete gone.featureColors[id.peg]; delete gone.bodyInfo[id.peg];
  await load(JSON.stringify(gone));
  await open3mf();
  same(await lines(), ['Lid (2 parts: Lid, Plate)'], 'the deleted peg drops out');
  await cancel();
  await load();
  await open3mf();
  await page.click(`dialog [data-print-alone="${id.plate}"]`);
  await cancel();
  same(await page.evaluate(() => window.partcraft.part.printObjects), { alone: [id.plate] }, 'a change is kept though the file was not saved');
  await page.click('body', { position: { x: 700, y: 450 } });
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => !window.partcraft.part.printObjects);
  ok(true, 'Undo takes the change back');

  const bad = problems.filter((p) => !/status of 429/.test(p));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
} catch (e) {
  fail++; console.log('  FAIL ' + (e.stack || e.message));
  await shot('99-failed').catch(() => {});
  console.log(problems.join('\n'));
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed${remote ? '' : ' (VPS)'}`);
process.exit(fail ? 1 : 0);
