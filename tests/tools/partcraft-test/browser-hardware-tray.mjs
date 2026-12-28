#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-hardware-tray.mjs — MW.1728 (Insert tray) on https://getcadcraft.com/lab/partcraft: the acceptance steps.
 *   node tools/partcraft-test/browser-hardware-tray.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1728/shots'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addCookies([{ name: 'cc_lang', value: 'en', url: BASE }]);
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); } catch { /* none */ } });
const page = await ctx.newPage();
page.setDefaultNavigationTimeout(90000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('dialog', (d) => d.accept());
const missed = [];
page.on('response', (r) => { if (r.status() >= 400 && r.status() !== 429) missed.push(r.status() + ' ' + new URL(r.url()).pathname); });
const pc = (fn, a) => page.evaluate(fn, a);
const built = () => pc(() => window.partcraft.built());
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };
const shot = async (n) => { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const goto = async () => { await page.goto(BASE + '/lab/partcraft', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 90000 }); await built(); await pc(() => { for (const b of document.querySelectorAll('button')) if (/^not now$/i.test(b.textContent.trim())) b.click(); }); };
const open = async (text, name) => { await pc((a) => window.partcraft.openText(a.text, a.name), { text, name }); await settle(); };
const empty = (units = 'mm') => open(JSON.stringify({ format: 'partcraft', version: 2, name: 'Part1', units, resolution: 64, seq: 1, rollback: null, features: [] }), 'Part1.partcraft.json');
const feats = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.part.features)));
const last = async () => (await feats()).at(-1);
const bad = () => pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([, r]) => r.message || r.status));
const cmd = async (c) => { await page.click('.pc-tools [data-features-menu] summary'); await page.click(`.pc-tools [data-cmd="${c}"]`); await settle(); };
const setField = async (id, k, v) => { const i = page.locator(`input[data-param-key="${id}.${k}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const select = async (i) => { await pc((i) => window.partcraft.selectFeature(i), i); await settle(); };
const selectBy = async (value, v) => { await page.locator('[data-props] select', { has: page.locator(`option[value="${value}"]`) }).first().selectOption(v); await settle(); };
const note = (attr) => pc((a) => { const n = document.querySelector(`[data-props] [data-${a}]`); return n ? { ...n.dataset, text: n.textContent.trim() } : null; }, attr);
const panel = () => pc(() => document.querySelector('[data-props]').textContent.replace(/\s+/g, ' '));
const save = async () => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.keyboard.press('Control+s')]); return fs.readFileSync(await dl.path(), 'utf8'); };
const view = async (k) => { await pc((n) => window.partcraft.view.view(n), k); await page.waitForTimeout(900); };
/** The solid pieces of the built mesh (view axes: y up), largest extents first by x. */
const pieces = () => pc(() => {
  const m = window.partcraft.regen.mesh, I = m.indices, P = m.positions, ids = new Map(), of = [];
  for (let v = 0; v < P.length / 3; v++) { const k = [0, 1, 2].map((c) => Math.round(P[v * 3 + c] * 1e4)).join(); if (!ids.has(k)) ids.set(k, ids.size); of.push(ids.get(k)); }
  const up = Array.from({ length: ids.size }, (_, i) => i), find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let i = 0; i < I.length; i += 3) for (let k = 1; k < 3; k++) up[find(of[I[i]])] = find(of[I[i + k]]);
  const out = new Map();
  for (let i = 0; i < I.length; i++) { const r = find(of[I[i]]); if (!out.has(r)) out.set(r, { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); const b = out.get(r); for (let c = 0; c < 3; c++) { const v = P[I[i] * 3 + c]; b.lo[c] = Math.min(b.lo[c], v); b.hi[c] = Math.max(b.hi[c], v); } }
  return [...out.values()].filter((b) => [0, 1, 2].every((c) => b.hi[c] - b.lo[c] > 0.05)).sort((a, b) => a.lo[0] - b.lo[0]);
});
const dims = (p) => [0, 1, 2].map((c) => +(p.hi[c] - p.lo[c]).toFixed(2));
const size = async () => (await note('tray-size'))?.traySize;
const openbox = async () => {
  await empty(); await cmd('hardware-openbox'); const b = await last();
  await setField(b.id, 'length', 100); await setField(b.id, 'width', 60); await setField(b.id, 'height', 40); await setField(b.id, 'wall', 2);
  await pc(() => { window.partcraft.pick = null; });
  await cmd('hardware-tray');
  return { box: b.id, tray: (await last()).id };
};
/** A download from a panel button. */
const grab = async (kind) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click(`[data-props] [data-tray-save="${kind}"]`)]); return fs.readFileSync(await dl.path()); };
const stl = (buf) => {
  const n = buf.readUInt32LE(80), ids = new Map(), edges = new Map(), up = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let t = 0; t < n; t++) {
    const v = [0, 1, 2].map((k) => { const p = [0, 1, 2].map((c) => buf.readFloatLE(84 + t * 50 + 12 + k * 12 + c * 4)); for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], p[c]); hi[c] = Math.max(hi[c], p[c]); } const key = p.map((x) => x.toFixed(4)).join(); if (!ids.has(key)) { ids.set(key, up.length); up.push(up.length); } return ids.get(key); });
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3]; if (a === b) continue; const e = a < b ? a + ',' + b : b + ',' + a; edges.set(e, (edges.get(e) || 0) + (a < b ? 1 : -1)); up[find(a)] = find(b); }
  }
  return { shells: new Set(up.map((_, i) => find(i))).size, open: [...edges.values()].filter((x) => x !== 0).length, size: [0, 1, 2].map((c) => +(hi[c] - lo[c]).toFixed(2)), lowZ: +lo[2].toFixed(3) };
};

try {
  await goto();
  console.log('machine: ' + (await machine(browser).catch(() => '?')));
  console.log('\n== 1: Open box 100 x 60 x 40, wall 2, Insert tray from the menu');
  const a = await openbox();
  let f = await last();
  ok(f.kind === 'tray' && f.trFor === a.box, 'the menu entry adds an Insert tray for the box');
  ok((await bad()).length === 0 && (await size()) === '95.6 x 55.6 x 38', 'tray ' + (await size()) + ' ' + (await bad())[0]);
  let p = await pieces();
  ok(p.length === 2 && String(dims(p[0])) === '100,40,60' && String(dims(p[1])) === '95.6,38,55.6' && Math.abs(p[1].lo[0] - p[0].hi[0] - 10) < 0.01 && Math.abs(p[1].lo[1]) < 0.01, 'measured on the mesh: box ' + dims(p[0]) + ', tray ' + dims(p[1]) + ' laid 10 beside it, floor down');
  const text = await panel();
  ok(/Clearance per side/.test(text) && /Floor plate/.test(text) && /Wall height/.test(text) && /Rests at/.test(text) && !/hardware\.|tray\./.test(text), 'Properties: words, no bare keys');
  console.log('  facts: ' + (await note('tray-size'))?.text);
  await view('iso'); await pc(() => window.partcraft.view.fit()); await shot('1-openbox');
  await setField(a.tray, 'trL', 3); await setField(a.tray, 'trW', 2); await selectBy('two', 'two');
  const cells = await note('tray-cells');
  ok(cells?.trayCells === '6' && (await bad()).length === 0 && (await pieces()).length === 2, '3 x 2 compartments: ' + cells?.text);
  await view('top'); await shot('2-cells-notches'); await view('front'); await shot('2-notches-front');
  await select(a.box); await setField(a.box, 'length', 120); await select(a.tray);
  ok((await size()) === '115.6 x 55.6 x 38', 'box 120 long: tray ' + (await size()));

  console.log('\n== 2: refusals, show in place, parameters of the tray itself');
  await setField(a.tray, 'clearance', 30);
  let why = (await bad())[0] || ''; ok(/No room is left/.test(why), 'clearance 30: ' + why);
  await setField(a.tray, 'clearance', 0.2);
  await setField(a.tray, 'trRest', 10); why = (await bad())[0] || ''; ok(/no ledge 10 mm above the floor/.test(why), 'rest in a plain box: ' + why); await setField(a.tray, 'trRest', 0);
  await setField(a.tray, 'trHigh', 50); why = (await bad())[0] || ''; ok(/at most 38 mm/.test(why), 'too high: ' + why); await setField(a.tray, 'trHigh', 0);
  const show = () => page.locator('[data-props] label', { hasText: 'Show in place' }).locator('input[type=checkbox]');
  await show().setChecked(true); await settle();
  p = await pieces();
  ok((await bad()).length === 0 && p.length === 2 && !!(await note('tray-in-place')), 'show in place: inside the box, two pieces: ' + p.map(dims).join(' | '));
  await view('iso'); await pc(() => window.partcraft.view.fit()); await shot('3-inplace');
  await show().setChecked(false); await settle();

  console.log('\n== 3: save the tray alone');
  const s = stl(await grab('stl'));
  ok(s.shells === 1 && s.open === 0 && String(s.size) === '115.6,55.6,38' && Math.abs(s.lowZ) < 0.001, `tray STL: ${s.shells} piece, ${s.open} open edges, ${s.size}, lowest z ${s.lowZ}`);
  const mf = await grab('3mf'); ok(mf.length > 500 && mf.slice(0, 2).toString() === 'PK', '3MF saved, ' + mf.length + ' bytes');

  console.log('\n== 4: save, reopen, undo, redo, inches');
  const saved = await save();
  await goto(); await empty(); await open(saved, 'tray.partcraft.json');
  await select((await last()).id);
  ok((await bad()).length === 0 && (await size()) === '115.6 x 55.6 x 38' && JSON.parse(saved).version === 253, 'reopened after a reload, file version ' + JSON.parse(saved).version);
  await setField(a.tray, 'trFloor', 2);
  await page.locator('.pc-stage, canvas').first().click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('Control+z'); await settle();
  ok((await last()).trFloor === 0.8, 'undo: floor back to 0.8');
  await page.keyboard.press('Control+y'); await settle();
  ok((await last()).trFloor === 2, 'redo: floor 2 again');
  const units = await pc(() => [...document.querySelector('[data-unit-switch]').options].map((o) => o.value));
  await page.selectOption('[data-unit-switch]', units.find((u) => /^in/.test(u))); await settle(); await select(a.tray);
  const wall = await page.locator(`input[data-param-key="${a.tray}.wall"]`).first().inputValue();
  ok(Math.abs(Number(wall) - 1.2 / 25.4) < 1e-3, 'inches: the wall field reads ' + wall);
  await shot('4-inches');
  await page.selectOption('[data-unit-switch]', 'mm'); await settle();

  console.log('\n== 5: Box and lid with a plug lid, then a Drawer box');
  await empty(); await cmd('boxlid-sizes'); const bl = await last(); await pc(() => { window.partcraft.pick = null; }); await cmd('hardware-tray');
  const tz = await note('tray-zone'), h = Number((await size())?.split(' x ')[2]);
  ok((await bad()).length === 0 && bl.style === 'plug' && h > 0 && bl.floor + h <= bl.height - bl.depth - 0.19, `plug lid reaches ${tz?.trayZone} in: tray ${await size()} stays under it (floor ${bl.floor} + ${h} < ${bl.height - bl.depth})`);
  ok((await pieces()).length === 3, 'box, lid and tray apart');
  await view('iso'); await pc(() => window.partcraft.view.fit()); await shot('5-boxlid');
  await empty(); await cmd('hardware-drawerbox'); await pc(() => { window.partcraft.pick = null; }); await cmd('hardware-tray');
  ok((await bad()).length === 0 && (await size())?.startsWith('67.2 x'), 'drawer: tray ' + (await size()) + ' inside a cavity ' + (await note('tray-size'))?.trayCavity);
  await show().setChecked(true); await settle(); ok((await bad()).length === 0 && (await pieces()).length === 3, 'drawer: in place, three pieces'); await view('iso'); await pc(() => window.partcraft.view.fit()); await shot('5-drawer-inplace');

  console.log('\n== 6: a shelled L, the rim clicked');
  await goto(); await empty(); await open(fs.readFileSync(path.join(REPO, 'tmp/mw1728/L.json'), 'utf8'), 'L.partcraft.json');
  await pc(() => { window.partcraft.pick = null; }); await cmd('hardware-tray');
  f = await last();
  ok(f.trFor === '' && /Choose what the tray is for/.test((await bad())[0] || ''), 'nothing picked, no box step: ' + (await bad())[0]);
  await page.click('[data-props] [data-tray-pick]'); await settle();
  await view('top'); await pc(() => window.partcraft.view.fit()); await page.waitForTimeout(600);
  const xy = await pc(() => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), q = new v.camera.position.constructor(1, 25, -35).project(v.camera); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; });
  await page.mouse.click(xy[0], xy[1]); await settle();
  f = await last(); await select(f.id);
  ok(f.trFor === 'rim' && !!f.trRim && (await bad()).length === 0 && (await size()) === '75.6 x 65.6 x 23', 'clicked rim: L-shaped tray ' + (await size()) + ' ' + ((await bad())[0] || ''));
  await view('top'); await pc(() => window.partcraft.view.fit()); await shot('6-L-laid');
  await show().setChecked(true); await settle();
  ok((await bad()).length === 0, 'L in place');
  await view('top'); await shot('6-L-inplace');

  console.log('\n== 7: a vase narrower at the rim');
  await goto(); await empty(); await open(fs.readFileSync(path.join(REPO, 'tmp/mw1728/vase.json'), 'utf8'), 'vase.partcraft.json');
  const rimAt = await pc(() => { const r = window.partcraft.regen.faces.map((x, i) => [x, i]).filter(([x]) => x.type === 'plane' && x.n[1] > 0.99).sort((a, b) => b[0].at[1] - a[0].at[1])[0]; return r[0].at; });
  await view('top'); await pc(() => window.partcraft.view.fit()); await page.waitForTimeout(600);
  const at = await pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), q = new v.camera.position.constructor(19, w, 0).project(v.camera); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, rimAt[1]);
  await page.mouse.click(at[0], at[1]); await page.waitForTimeout(500);
  await cmd('hardware-tray');
  f = await last();
  ok(f.trFor === 'rim' && (await bad()).length === 0 && (await size()) === '35.6 x 35.6 x 38', 'rim selected first: sized by the rim ' + (await size()) + ' ' + ((await bad())[0] || ''));
  await show().setChecked(true); await settle();
  ok((await bad()).length === 0, 'vase: in place'); await view('front'); await shot('7-vase-inplace');
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('x'); await page.waitForTimeout(1200); await shot('7-vase-section');

  console.log('  console errors: ' + problems.length + (problems.length ? ' (' + problems.join(' | ').slice(0, 600) + ')' : ''));
  console.log('  refused addresses: ' + [...new Set(missed)].join(' '));
  ok(!problems.filter((m) => !/Failed to load resource/.test(m)).length, 'no script errors');
} catch (e) { fail++; console.log('  FAIL threw: ' + e.stack.slice(0, 800)); await shot('threw').catch(() => {}); }
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
