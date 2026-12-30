#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-object-fit.mjs: Fit against the object in Check for 3D printing, on /lab/partcraft with the default (mesh) kernel:
 * the line only with a reference body, fits / does not fit / tight / loose / a lip, the Show window (a row turns the view),
 * Test piece here, Measured object on a picked face and from the bodies panel, the tools, saved and reopened.
 *   node tools/partcraft-test/browser-object-fit.mjs [--state <file>] [--out <dir>]
 */
import path from 'node:path';
import fs from 'node:fs';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
// the measured half runs with the Exact Solids add-on on (a second body needs it), as a person switches it on
const solids = (ctx) => ctx.addInitScript(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
const h = await startHarness({ state, out, exact: false, init: ['measured', 'panel'].includes(process.env.OF_PART) ? solids : null });
const { ok } = h;
const { page, pc, built } = h;
const t0 = Date.now(), lap = (m) => console.log('  .. ' + m + ' ' + Math.round((Date.now() - t0) / 1000) + ' s');
const TMP = path.join(out, 'object-fit');
fs.mkdirSync(TMP, { recursive: true });
const D = '/assets/apps/partcraft/dev/';

/** A holder (floor and round wall, inner diameter d) with an optional lip, and an optional scan of a cup (r 30, 60 high, on the floor). */
const make = (o) => pc(async ({ D, d, lip = false, scan = true }) => {
  const P = await import(D + 'part.js'), MI = await import(D + 'meshimport.js');
  const p = P.newPart('Holder');
  const h = lip ? 66 : 30;
  P.addFeature(p, 'shape', { kind: 'cylinder', diameter: 70, height: 3 });
  P.addFeature(p, 'shape', { kind: 'tube', diameter: 70, wall: (70 - d) / 2, height: h });
  if (lip) {
    const pl = P.addFeature(p, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'top' }], d: 63.3 });
    P.addFeature(p, 'shape', { kind: 'tube', diameter: 70, wall: 8, height: 2.7, plane: { kind: 'ref', feature: pl.id } });
  }
  if (scan) {
    const n = 64, pos = [], idx = [];
    for (const y of [3, 63]) for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n; pos.push(30 * Math.cos(a), y, -30 * Math.sin(a)); }
    pos.push(0, 3, 0, 0, 63, 0);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, j, j + n, i, j + n, i + n, 2 * n, j, i, 2 * n + 1, i + n, j + n); }
    P.addFeature(p, 'import', { mesh: MI.encodeMesh({ positions: Float32Array.from(pos), indices: Uint32Array.from(idx) }), units: 'mm', up: 'y', name: 'Cup scan', reference: true });
  }
  return JSON.stringify(p);
}, { D, ...o });
const load = async (text) => { await pc((t) => window.partcraft.openText(t, 'Holder.partcraft.json'), text); await built(); };
const openCheck = async () => {
  await page.click('[data-export-menu] > summary');
  await page.click('[data-export-menu] [data-cmd="export-print"]');
  await page.waitForSelector('dialog.pc-dialog [data-print-ok]', { timeout: 150000 });
};
const verdict = async () => {
  await page.waitForSelector('dialog.pc-dialog [data-fit-verdict]:not([data-fit-verdict="checking"])', { timeout: 60000 });
  return pc(() => { const q = (s) => document.querySelector('dialog.pc-dialog ' + s); const v = q('[data-fit-verdict]'); return { v: v.dataset.fitVerdict, gap: Number(v.dataset.fitGap), vol: Number(v.dataset.fitOverlap), text: v.textContent, way: q('[data-fit-way]')?.textContent || '', wayState: q('[data-fit-way]')?.dataset.fitWay }; });
};
const close = async () => { await page.click('dialog.pc-dialog button[data-key="cancel"]'); await page.waitForSelector('dialog.pc-dialog', { state: 'detached' }); };
const camera = () => pc(() => { const v = window.partcraft.view; return [...v.controls.target.toArray(), ...v.camera.position.toArray(), v.camera.zoom].map((x) => +x.toFixed(2)); });

const PART = process.env.OF_PART || 'scan';   // run one at a time (a busy server): 'scan' (the mesh kernel), then 'measured' and 'panel' (Exact Solids)
if (PART === 'scan') {
console.log('== the line only with a reference body');
await load(await make({ d: 60.6, scan: false }));
await openCheck();
ok(!(await page.$('dialog.pc-dialog [data-object-fit]')) && !!(await page.$('dialog.pc-dialog [data-measured-open]')), 'no reference body: no line, the Measured object button is there');
await close();
console.log('== fits');
await load(await make({ d: 60.6 }));
await openCheck();
let r = await verdict();
ok(r.v === 'fits' && Math.abs(r.gap - 0.3) < 0.05 && /At X/.test(r.text), 'fits, gap ' + r.gap + ' · ' + r.text);
ok(r.wayState === 'free' && /from above/.test(r.way), 'comes out from above: ' + r.way);
await page.screenshot({ path: path.join(TMP, '01-fits.png') });
await close();
console.log('== does not fit');
await load(await make({ d: 59.6 }));
await openCheck(); r = await verdict();
ok(r.v === 'nofit' && r.vol > 500 && r.vol < 1500, 'does not fit: ' + r.text);
const before = await camera();
await page.click('dialog.pc-dialog [data-fit-show]');
await page.waitForSelector('dialog.pc-dialog [data-fit-window]');
await page.waitForTimeout(400);
const ov = await pc(() => window.partcraft.view.overlays.get('object-fit')?.userData.objectFit || null);
ok(ov && ov.overlap > 0, 'the overlap is colored in the view, the arrow drawn: ' + JSON.stringify(ov));
ok(await pc(() => document.querySelector('dialog.pc-dialog').classList.contains('pc-dialog-aside')), 'the window stands aside');
const sides = await page.$$eval('dialog.pc-dialog [data-fit-side]', (l) => l.map((e) => e.textContent));
ok(sides.length === 6 && sides.some((s) => /Above.*no wall/.test(s)), 'six sides: ' + sides.join(' | '));
await page.click('dialog.pc-dialog [data-fit-row="overlap"]');
const after = await camera();
ok(JSON.stringify(before) !== JSON.stringify(after), 'a picked row turns the view');
await page.screenshot({ path: path.join(TMP, '02-window.png') });
await page.click('dialog.pc-dialog button[data-key="testpiece"]');
await page.waitForSelector('dialog.pc-dialog [data-fit-places]');
const ticked = await page.$$eval('dialog.pc-dialog [data-fit-places] li', (l) => l.map((e) => [e.dataset.fitKind, e.querySelector('input').checked]));
ok(ticked.some(([k, c]) => k === 'face' && c) && ticked.every(([k, c]) => k === 'face' || !c), 'Test piece here: only the picked place is ticked: ' + JSON.stringify(ticked));
ok(await pc(() => !window.partcraft.view.overlays.get('object-fit')), 'the colors are gone with the window');
await page.screenshot({ path: path.join(TMP, '03-testpiece.png') });
await close();
console.log('== tight and loose');
await load(await make({ d: 60.2 }));
await openCheck(); r = await verdict();
ok(r.v === 'tight' && Math.abs(r.gap - 0.1) < 0.05, 'tight: ' + r.text);
await page.fill('dialog.pc-dialog [data-fit-play]', '0.05'); await page.dispatchEvent('dialog.pc-dialog [data-fit-play]', 'change');
r = await verdict(); ok(r.v === 'fits', 'with 0.05 wanted it fits: ' + r.text);
await page.fill('dialog.pc-dialog [data-fit-play]', '0.3'); await page.dispatchEvent('dialog.pc-dialog [data-fit-play]', 'change');
await verdict(); await close();
await load(await make({ d: 64 }));
await openCheck(); r = await verdict();
ok(r.v === 'loose' && Math.abs(r.gap - 2) < 0.1, 'loose: ' + r.text);
await close();
console.log('== a lip');
await load(await make({ d: 60.6, lip: true }));
await openCheck(); r = await verdict();
ok(r.wayState === 'blocked' && /blocked from above/.test(r.way) && /At X .*Y 63/.test(r.way), 'from above blocked, and where: ' + r.way);
await page.screenshot({ path: path.join(TMP, '04-lip.png') });
await close();
console.log('== the tools');
const tool = await pc(async () => { const c = window.partcraft.control; c.configure({ enabled: true, groups: ['read'] }); const a = await c.call('object_fit_check', { play: 0.3 }), b = await c.call('print_check', {}); c.configure({ enabled: false }); return { a: a.structuredContent, ae: a.isError ? a.content : null, b: b.structuredContent }; });
ok(tool.a?.objects?.[0]?.verdict && !tool.a.objects[0].paint, 'object_fit_check: ' + (tool.ae ? JSON.stringify(tool.ae) : tool.a?.objects?.[0]?.verdict));
ok(tool.b?.fit?.[0]?.name === 'Cup scan', 'print_check carries the fit: ' + JSON.stringify(tool.b?.fit?.[0]?.verdict));
console.log('== saved and reopened');
const saved = await pc(() => JSON.stringify(window.partcraft.part));
await load(await make({ d: 64, scan: false })); await load(saved);
await openCheck(); r = await verdict(); ok(r.wayState === 'blocked', 'reopened: the same check runs: ' + r.text);
await close();

console.log('== measured object: without Exact Solids it says why');
await load(await make({ d: 60.6, scan: false }));
await openCheck();
await page.click('dialog.pc-dialog [data-measured-open]');
await page.waitForSelector('dialog.pc-dialog', { state: 'detached' });
await page.waitForTimeout(800);
ok(/exact kernel|Exact Solids/.test(await h.statusText()), 'said: ' + await h.statusText());
}
if (PART === 'measured') {
console.log('== measured object on the picked floor (Exact Solids)');
lap('page ready');
await load(await make({ d: 62, scan: false }));
await pc(() => window.partcraft.view.view('top'));
await page.waitForTimeout(600);
const spot = await pc(() => { const v = window.partcraft.view, c = v.camera, p = c.position.clone().set(0.3, 3, 0.3).project(c), b = v.renderer.domElement.getBoundingClientRect(); return { x: b.left + (p.x + 1) / 2 * b.width, y: b.top + (1 - p.y) / 2 * b.height }; });
await page.mouse.click(spot.x, spot.y);
await page.waitForTimeout(1000);
console.log('  .. ' + await h.statusText());
lap('picked');
await openCheck();
lap('check open');
await page.click('dialog.pc-dialog [data-measured-open]');
await page.waitForSelector('dialog.pc-dialog [data-measured]', { timeout: 120000 });
lap('form');
const places = await page.$$eval('dialog.pc-dialog [data-measured-place] option', (l) => l.map((o) => o.value));
ok(places.includes('face'), 'the picked face is offered: ' + places);
await page.selectOption('dialog.pc-dialog [data-measured-shape]', 'cylinder');
await page.fill('dialog.pc-dialog [data-measured-size="diameter"]', '60');
await page.fill('dialog.pc-dialog [data-measured-size="height"]', '40');
await page.fill('dialog.pc-dialog [data-measured-name]', 'Mug');
await page.screenshot({ path: path.join(TMP, '05-measured.png') });
await page.click('dialog.pc-dialog button[data-key="add"]');
await page.waitForSelector('dialog.pc-dialog [data-fit-verdict]:not([data-fit-verdict="checking"])', { timeout: 200000 });
let r = await verdict();
const made = await pc(() => { const p = window.partcraft.part, f = p.features.at(-1); return { type: f.type, kind: f.kind, d: f.diameter, h: f.height, at: f.at, ref: p.bodyInfo?.[f.id]?.ref, name: f.name }; });
ok(made.type === 'shape' && made.ref === true && made.d === 60 && made.name === 'Mug', 'a shape marked as reference: ' + JSON.stringify(made));
ok(r.v === 'fits' && r.gap > 0.35 && r.gap <= 1.01 && made.at.every((v) => Math.abs(v) < 0.7), 'the check runs on it, stood where the floor was clicked: ' + JSON.stringify(made.at) + ' ' + r.text);
ok(await page.textContent('dialog.pc-dialog [data-fit-object-name]').then((t) => /Mug/.test(t)), 'the object is named');
await close();
lap('measured done');
await page.screenshot({ path: path.join(TMP, '05b-on-floor.png') });
}
if (PART === 'panel') {
console.log('== the bodies panel button, a sphere, two objects (Exact Solids)');
const base = JSON.parse(await make({ d: 60.6, scan: false }));
const withMug = await pc(async ({ D, text }) => { const M = await import(D + 'measured-object.js'), p = JSON.parse(text); M.addMeasuredObject(p, { kind: 'cylinder', sizes: { diameter: 60, height: 40 }, name: 'Mug', at: [0, 0] }); return JSON.stringify(p); }, { D, text: JSON.stringify(base) });
await load(withMug);
await page.keyboard.press('Escape');
const btn = await page.$('[data-measured-open="bodies"]');
ok(!!btn, 'the bodies panel has Measured object');
if (btn) {
  await built(); await page.click('[data-measured-open="bodies"]');
  await page.waitForSelector('dialog.pc-dialog [data-measured]', { timeout: 120000 });
  await page.selectOption('dialog.pc-dialog [data-measured-shape]', 'sphere');
  await page.selectOption('dialog.pc-dialog [data-measured-place]', 'origin');
  await page.fill('dialog.pc-dialog [data-measured-size="diameter"]', '20');
  await page.click('dialog.pc-dialog button[data-key="add"]');
  await page.waitForSelector('dialog.pc-dialog', { state: 'detached' });
  await built();
  await openCheck(); await verdict();
  const names = await page.$$eval('dialog.pc-dialog [data-fit-object] option', (l) => l.map((o) => o.textContent));
  ok(names.length === 2 && names.includes('Mug'), 'two objects to pick from: ' + names.join(', '));
  await page.selectOption('dialog.pc-dialog [data-fit-object]', '1'); const r = await verdict();
  ok(r.v === 'nofit', 'the sphere at the origin sits in the floor: ' + r.text);
  await page.screenshot({ path: path.join(TMP, '06-two.png') });
}
}
const problems = h.problems;
ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join('; ') : ''));
await h.finish();
