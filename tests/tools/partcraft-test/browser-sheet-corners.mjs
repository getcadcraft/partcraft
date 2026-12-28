#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1578 on /lab/partcraft by real clicks: Fillet and Chamfer, Sheet corners. node tools/partcraft-test/browser-sheet-corners.mjs
 *  (EXACT=1 runs it with Exact Solids). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1578/shots'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); if (location.search.includes('exact')) localStorage.setItem('partcraft.exactKernel', '/assets/vendor/replicad-opencascadejs/current/replicad_single.js'); localStorage.setItem('cc-workspace', 'standard'); localStorage.removeItem('cc-workspace-app'); localStorage.setItem('cc-hint-closed:partcraft', '1'); } catch { /* no storage */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/\/api\/(library|account)\//.test(m.location()?.url || '') && !/status of 429/.test(m.text())) problems.push('console: ' + m.text() + ' ' + (m.location()?.url || '')); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const settle = async () => { await pc(() => window.partcraft.built()); await page.waitForTimeout(400); await pc(() => window.partcraft.built()); };
const shot = async (n) => { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const status = () => page.textContent('[data-status]');
const tool = async (cmd) => {
  const b = page.locator(`.pc-tools [data-cmd="${cmd}"]`).first();
  if (!(await b.isVisible())) await page.click(`.pc-tools details:has([data-cmd="${cmd}"]) > summary`);
  await b.click(); await page.waitForTimeout(300); await settle();
};
const screen3d = (p) => pc((p) => { const v = new window.partcraft.host.THREE.Vector3(...p).project(window.partcraft.view.camera), r = window.partcraft.view.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, p);
const click3d = async (p, mods = []) => { const [x, y] = await screen3d(p); await page.mouse.move(x, y); for (const m of mods) await page.keyboard.down(m); await page.mouse.click(x, y); for (const m of mods) await page.keyboard.up(m); await settle(); };
const view = async (name) => { await pc((n) => { window.partcraft.view.view(n); window.partcraft.view.fit(); }, name); await page.waitForTimeout(900); };
const feat = () => pc(() => { const f = window.partcraft.part.features.at(-1); return { id: f.id, type: f.type, r: f.r, d: f.d, edges: (f.edges || []).length, status: window.partcraft.regen.results.get(f.id)?.status, message: window.partcraft.regen.results.get(f.id)?.message || '' }; });
/** Where the listed edges of the last feature are (midpoints). */
const picked = () => pc(() => window.partcraft.part.features.at(-1).edges.map((e) => e.at.map((v) => +v.toFixed(2)).join(',')).sort());

const openPart = async () => {
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Corners'), sk = S.newSketch();
    const pts = [[0, 0], [42.5, 0], [42.5, 15], [57.5, 15], [57.5, 0], [100, 0], [100, 60], [0, 60]];
    let prev = S.addLine(sk, pts[0], pts[1]); const first = prev;
    for (let i = 2; i < pts.length; i++) prev = S.addLine(sk, prev.p2, pts[i]);
    S.addLine(sk, prev.p2, first.p1); S.addCircle(sk, [20, 30], 5);
    const at = (id) => sk.entities.find((e) => e.id === id);
    const top = sk.entities.find((e) => e.type === 'line' && at(e.p1).y === 60 && at(e.p2).y === 60).id;
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    const base = P.addFeature(part, 'sheetbase', { sketch: s.id, t: 2, r: 2, k: 0.44 });
    P.addFeature(part, 'sheetflange', { edge: { faces: [`${base.id}.end`, `${base.id}.side:${top}`], at: [50, 60, 2] }, angle: 90, length: 20 });
    const b = S.newSketch(); S.addRect(b, [130, 0], [160, 30]);
    const bs = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: b });
    P.addFeature(part, 'extrude', { sketch: bs.id, depth: 6, op: 'add' });
    window.partcraft.openText(P.toJSON(part), 'Corners.partcraft.json');
  });
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await settle(); await page.waitForTimeout(600); await pc(() => document.querySelector('dialog[data-autosave-dialog]')?.close());
};
const setNumber = async (key, value) => {
  const id = (await feat()).id;
  const i = page.locator(`input[data-param-key="${id}.${key}"]`).first();
  await i.fill(String(value)); await i.press('Enter'); await settle();
};
const measureAt = async (p) => {
  await page.keyboard.press('m'); await page.waitForSelector('[data-measure]');
  await click3d(p);
  const rows = await pc(() => [...document.querySelectorAll('[data-measure] dt')].map((d) => d.textContent + ': ' + d.nextElementSibling.textContent));
  await page.keyboard.press('Escape'); if (await page.$('[data-measure]')) await page.keyboard.press('Escape');
  return rows;
};
const flat = () => pc(async () => {
  const U = await import('/assets/apps/partcraft/dev/sheet-unfold.js');
  const fl = U.flatFromRegen(window.partcraft.part, window.partcraft.regen);
  return { arcs: fl.segs.filter((s) => s.type === 'arc').map((a) => +a.r.toFixed(3)), bends: fl.bends.length, chamfers: fl.segs.filter((s) => s.type === 'line' && Math.abs(Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) - 3 * Math.SQRT2) < 0.01).length };
});

try {
  await page.goto(BASE + '/lab/partcraft' + (process.env.EXACT ? '?exact=1' : ''), { waitUntil: 'load' });
  await page.waitForFunction(() => window.partcraft?.built);
  for (const type of ['fillet', 'chamfer']) {
    console.log('\n== ' + type);
    await openPart();
    if (process.env.EXACT) { await page.waitForFunction(() => window.partcraft.regen?.exact, null, { timeout: 90000 }); await settle(); console.log('  exact kernel'); }
    const bad = await pc(() => [...window.partcraft.regen.results].filter(([, r]) => r.status !== 'ok').map(([k, r]) => k + ' ' + r.status + ' ' + r.message));
    ok(!bad.length, 'the sheet part builds ' + bad.join('; '));
    await view('front');
    await tool(type);
    const box = page.locator('[data-sheet-corners]');
    ok(await box.count() === 1, 'the Sheet corners box is shown in the pick');
    if (type === 'fillet') {
      await page.check('[data-face-click]'); await box.check(); await settle();
      ok(!(await page.isChecked('[data-face-click]')) && await box.isChecked(), 'checking Sheet corners unchecks Click a face for its edges');
      await page.check('[data-face-click]'); await settle(); ok(!(await box.isChecked()), 'and the other way round');
    }
    await box.check(); await settle();
    await click3d([75, 35, 2]);
    let f = await feat();
    ok(f.edges === 4, `panel face, Outside corners: ${f.edges} edges ${JSON.stringify(await picked())} — ${await status()}`);
    await shot(type + '-1-outside');
    await click3d([75, 35, 2]);
    ok((await feat()).edges === 0, `the same face again takes them off — ${await status()}`);
    await page.selectOption('[data-sheet-corners-which]', 'both'); await click3d([75, 35, 2]);
    ok((await feat()).edges === 6, `Outside and inside: ${(await feat()).edges} edges`);
    await view('back');
    await click3d([75, 35, 0]);
    ok((await feat()).edges === 6, `the other big face gives the same edges, no doubles: ${(await feat()).edges} — ${await status()}`);
    await view('front');
    await click3d([75, 35, 2]);
    ok((await feat()).edges === 0, 'first face again: taken off');
    await page.selectOption('[data-sheet-corners-which]', 'out'); await click3d([75, 35, 2]);
    await view('top');
    await click3d([30, 64, 14]);
    f = await feat();
    ok(f.edges === 6, `the flange's face adds its 2 free corners: ${f.edges} ${JSON.stringify(await picked())}`);
    await click3d([30, 64, 14]);
    ok((await feat()).edges === 4, 'and takes them off again');
    await view('front');
    await click3d([145, 15, 6]);
    ok((await feat()).edges === 4 && /sheet panel/.test(await status()), `an ordinary body: nothing taken, the hint shows: "${await status()}"`);
    const key = type === 'fillet' ? 'r' : 'd', size = type === 'fillet' ? 5 : 3;
    await setNumber(key, size);
    await shot(type + '-2-size');
    await page.getByRole('button', { name: /^Done/ }).first().click(); await settle();
    f = await feat();
    ok(f.status === 'ok' && f[key] === size && f.edges === 4, `${type} ${size} builds: ${f.status} ${f.message}`);
    await view('front'); await shot(type + '-3-built');
    if (type === 'fillet') {
      for (const p of [[0.3015, 3.2899, 2], [99.6985, 3.2899, 2]]) {
        const rows = await measureAt(p);
        ok(rows.some((r) => /Radius: 5(\.0+)? mm/.test(r)), `Measure at ${p[0]}: ${rows.filter((r) => /Radius|Length/.test(r)).join(' | ') || rows.join(' | ')}`);
      }
    }
    const fl = process.env.EXACT ? null : await flat();   // Exact Solids lays flat in its own worker: test-sheet-corners.mjs
    if (!fl) { /* none */ }
    else if (type === 'fillet') ok(fl.arcs.length === 4 && fl.arcs.every((r) => Math.abs(r - 5) < 0.01), `flat pattern: round corners ${fl.arcs}`);
    else ok(!fl.arcs.length && fl.chamfers === 4, `flat pattern: ${fl.chamfers} chamfer lines`);
    await page.keyboard.press('Control+z'); await settle();
    const u = await feat();
    ok(u[key] !== size || u.edges !== 4 || u.type !== type, `Undo steps back (${u.type} ${u.edges} edges, ${u[key]})`);
    await page.keyboard.press('Control+y'); await settle();
    f = await feat(); ok(f.type === type && f.edges === 4 && f[key] === size && f.status === 'ok', `Redo restores (${f.edges} edges, ${f[key]})`);
    await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); window.partcraft.openText(P.toJSON(window.partcraft.part), 'Corners2.partcraft.json'); });
    if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
    await settle();
    f = await feat(); ok(f.type === type && f.edges === 4 && f[key] === size && f.status === 'ok', `saved and reopened: ${f.edges} edges, ${f.status}`);
  }
  ok(!problems.length, 'no page errors ' + problems.slice(0, 4).join(' ; '));
} catch (e) { ok(false, e.message.split('\n').slice(0, 6).join(' ')); await shot('error'); }
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
