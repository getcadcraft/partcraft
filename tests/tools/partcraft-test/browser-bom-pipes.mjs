#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-bom-pipes.mjs — MW.1420 on https://getcadcraft.com/lab/partcraft, Exact Solids on: a part with a Pipe along a three-line
 * path, two copies and a block in an assembly; the parts list, a changed path, the CSV, the drawing's table, with a harness too.
 *   tools/gpu-remote/run.sh --session mw1420 --lab --timeout 600 -- tools/partcraft-test/browser-bom-pipes.mjs
 */
import fs from 'node:fs';
import { startHarness, cliArgs } from './browser-harness.mjs';
const h = await startHarness({ ...cliArgs(), exact: false, width: 1600, height: 1000 });
const { page, ok, pc, built, shot } = h;
const H3 = '[data-harness3d-panel]';
const wait = async () => { await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(600); };
const table = () => page.evaluate(() => { const t = document.querySelector('table[data-bom]'); return t ? [...t.rows].map((tr) => [...tr.cells].map((c) => c.textContent.trim())) : null; });
const under = () => page.evaluate(() => ({ totals: [...document.querySelectorAll('[data-bom-pipe-total]')].map((p) => p.textContent), hint: document.querySelector('[data-bom-pipe-hint]')?.textContent || '', mass: document.querySelector('[data-bom-total]')?.textContent || '' }));
const csvNow = async () => { await page.waitForTimeout(200); const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.evaluate(() => document.querySelector('[data-bom-csv]').click())]); return fs.readFileSync(await dl.path(), 'utf8').replace(/^﻿/, '').trim().split('\r\n'); };
const openText = async (t, name) => { await pc(([t, n]) => window.partcraft.openText(t, n), [t, name]); };
const showProps = async () => { await page.evaluate(() => document.querySelector('[data-rtab="props"], [data-panel-tab="props"], [data-tab="props"]')?.click()); await page.waitForTimeout(500); };
const fields = (l) => l.replace(/"(?:[^"]|"")*"/g, 'q').split(',').length;   // commas inside quotes are not separators
// the path: up `a`, across `b`, down `c`
const PATH = `(sk, S, a, b, c) => { S.addLine(sk, [0, 0], [0, a]); S.addLine(sk, [0, a], [b, a]); S.addLine(sk, [b, a], [b, a - c]); }`;
const lengthFor = (a, b, c) => a + b + c - 4 * 30 + Math.PI * 30;   // two 90° bends of radius 30
try {
  await page.context().addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); delete window.showSaveFilePicker; delete window.showOpenFilePicker; } catch { /* */ } });
  await h.open();
  await page.waitForFunction(() => window.ccAddons?.list().some((x) => x.id === 'exact-solids'), null, { timeout: 90000 });
  await pc(() => window.ccAddons.loader.whenStarted);
  await pc(() => window.ccAddons.loader.setEnabled('exact-solids', true));
  await page.waitForFunction(() => !!window.ccExactSolids && window.partcraft.regen.krn, null, { timeout: 90000 });

  // 1. the part: what the Pipe feature itself says
  const rail = await pc((src) => {
    const { P, S } = window.partcraft, part = P.newPart('Rail'), sk = S.newSketch();
    new Function('return ' + src)()(sk, S, 100, 150, 80);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'pipe', { path: [{ sketch: s.id }], op: 'add', d: 20, wall: 2, bend: 30 });
    return JSON.stringify(part);
  }, PATH);
  await openText(rail, 'Rail.partcraft.json'); await built(); await page.waitForTimeout(500);
  const own = await pc(() => { const f = window.partcraft.part.features.at(-1), r = window.partcraft.regen.results.get(f.id); return { id: f.id, status: r?.status, message: r?.message || '', length: r?.pipe?.length, bends: r?.pipe?.bends.length }; });
  ok(own.status === 'ok' && own.bends === 2 && Math.abs(own.length - lengthFor(100, 150, 80)) < 1e-6, `1. the Pipe feature: ${own.length} mm, ${own.bends} bends ${own.message}`);
  const shownLength = String(+own.length.toFixed(3)) + ' mm';

  const text = await page.evaluate(async (rail) => {
    const A = await import('/assets/apps/partcraft/dev/assembly.js');
    const { P, S } = window.partcraft;
    const block = P.newPart('Block'), sk = S.newSketch(); S.addRect(sk, [0, 0], [40, 40]);
    const f = P.addFeature(block, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(block, 'extrude', { sketch: f.id, op: 'add', end: 'blind', depth: 40 });
    const asm = A.newAssembly('Frame'), at = (x) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1];
    const i = A.insertPart(asm, JSON.parse(rail)); asm.parts[i.part].name = 'Rail';
    A.insertPart(asm, null, { pid: i.part, place: at(250) });
    const b = A.insertPart(asm, block, { place: at(500) }); asm.parts[b.part].name = 'Block';
    return A.toJSON(asm);
  }, rail);
  await openText(text, 'Frame.partcraft-asm.json'); await wait(); await showProps();

  // 2. the list
  let t = await table(), u = await under();
  const col = (name) => t[0].indexOf(name);
  const row = (name) => t.find((r) => r[col('Name')]?.startsWith(name));
  ok(!!t && col('Kind') === 1 && col('Length') === 3 && col('Size') === 4, '2. Kind, Length and Size columns: ' + JSON.stringify(t?.[0]));
  let r = row('Rail'), bl = row('Block');
  ok(!!r && r[col('Kind')] === 'Pipe' && r[col('Size')].startsWith('20 x 2 mm') && /2 bends/.test(r[col('Size')]) && r[col('Length')] === shownLength && r[col('Qty')] === '2', '2. the rail row: ' + JSON.stringify(r));
  ok(!!bl && bl[col('Kind')] === 'Part' && bl[col('Length')] === '' && bl[col('Size')] === '', '2. the block is a part: ' + JSON.stringify(bl));
  ok(u.totals.length === 1 && u.totals[0].includes('20 x 2 mm') && u.totals[0].includes(String(+(2 * own.length).toFixed(3)) + ' mm'), '2. total twice the length: ' + u.totals.join());
  ok(/center line/.test(u.hint) && /center line/.test(await page.getAttribute('[data-bom-length-head]', 'title')), '2. the hint: ' + u.hint);
  await shot('mw1420-list');

  // 3. CSV
  let csv = await csvNow();
  console.log(csv.join('\n'));
  ok(csv[0].endsWith(',Kind,Length,Size,Bends') && csv.some((l) => l.includes(',Rail,') && l.endsWith(`,Pipe,${shownLength},20 x 2 mm,2`)) && csv.some((l) => l.includes('Pipe total 20 x 2 mm') && l.includes(String(+(2 * own.length).toFixed(3)) + ' mm')), '3. CSV has the row and the total');

  // 4. change the path in the part and come back
  await page.locator('[data-tree]').getByText('Rail', { exact: true }).first().locator('xpath=ancestor::li[1]').locator('button, [role="button"], i').first().click(); await page.waitForTimeout(500);
  const picked = await page.evaluate(() => { const n = [...document.querySelectorAll('[data-tree] [data-inst]')].find((x) => x.textContent.includes('Rail')); n?.click(); return n?.textContent || [...document.querySelectorAll('[data-tree] [data-inst]')].map((x) => x.textContent).join('|'); });
  ok(picked.includes('Rail'), '4. a copy of the rail is picked: ' + picked); await page.waitForTimeout(500);
  await h.tool('asm-edit'); await page.waitForTimeout(800); await built();
  await pc((src) => {
    const { S } = window.partcraft, part = window.partcraft.part;
    window.partcraft.commit('Path', () => { const f = window.partcraft.part.features.find((x) => x.type === 'sketch'), sk = S.newSketch(); new Function('return ' + src)()(sk, S, 160, 150, 80); f.sketch = sk; });
    void part;
  }, PATH);
  await built(); await page.waitForTimeout(500);
  console.log('open part: ' + await pc(() => window.partcraft.part.name));
  const longer = await pc((id) => window.partcraft.regen.results.get(id)?.pipe?.length, own.id);
  ok(Math.abs(longer - lengthFor(160, 150, 80)) < 1e-6, '4. the part with a longer path: ' + longer);
  await h.tool('asm-back'); await wait(); await page.keyboard.press('Escape'); await page.waitForTimeout(400); await showProps();
  t = await table(); u = await under(); r = row('Rail');
  ok(!!r && r[col('Length')] === String(+longer.toFixed(3)) + ' mm' && u.totals[0].includes(String(+(2 * longer).toFixed(3))), '4. the list follows: ' + JSON.stringify(r) + ' ' + u.totals);

  // 5. with a routed harness
  const withPipes = await pc(() => JSON.stringify(window.partcraft.asm));
  await page.waitForFunction(() => window.ccAddons?.list().some((x) => x.id === 'harness3d'), null, { timeout: 90000 });
  await pc(() => window.ccAddons.loader.whenStarted);
  await pc(() => window.ccAddons.loader.setEnabled('harness3d', true));
  await page.waitForFunction(() => window.ccAddons.list().find((x) => x.id === 'harness3d')?.state === 'active', null, { timeout: 30000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector('[data-rtab="addon-harness3d-harness3d"], [data-panel-tab="addon-harness3d-harness3d"], [data-tab="addon-harness3d-harness3d"]')?.click());
  await page.waitForFunction((r) => !!document.querySelector(r + ' [data-ecp-act="route"]') && !!window.ccHarness3d?.panel, H3, { timeout: 30000 });
  await pc(() => {
    const parts = window.ccHarness3d.api.assembly.parts();
    const i = parts.findIndex((p) => p.mesh?.positions?.length);
    const p = parts[i], P = p.mesh.positions, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let k = 0; k < P.length; k += 3) for (let a = 0; a < 3; a++) { const v = p.world[a] * P[k] + p.world[4 + a] * P[k + 1] + p.world[8 + a] * P[k + 2] + p.world[12 + a]; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); }
    const m = p.world, held = (x, y, z) => ({ x, y, z, on: p.id, lx: x - m[12], ly: y - m[13], lz: z - m[14] });
    window.ccHarness3d.panel.set({ name: 'mw1420', connectors: [{ id: 'X1', ...held(lo[0], hi[1], (lo[2] + hi[2]) / 2) }, { id: 'X2', ...held(hi[0], hi[1], (lo[2] + hi[2]) / 2) }],
      wires: [{ id: 'W1', from: 'X1', to: 'X2', od: 2.8, mm2: 1.5 }], options: { clearance: 2, cell: 0, allow: 15, loop: 20, slack: 3, bendFactor: 1 }, via: [] });
  });
  await page.evaluate((r) => { for (const d of document.querySelectorAll(r + ' details')) d.open = true; document.querySelector(r + ' [data-ecp-act="route"]').click(); }, H3);
  await page.waitForTimeout(3000);
  await showProps(); t = await table(); u = await under();
  const kinds = t.slice(1).map((x) => x[1]);
  ok(kinds.includes('Pipe') && kinds.includes('Harness') && kinds.indexOf('Harness') > Math.max(kinds.lastIndexOf('Pipe'), kinds.lastIndexOf('Part')), '5. pipe rows and harness rows, parts first: ' + kinds.join());
  ok(t.every((x) => x.length === t[0].length) && u.totals.length === 1, '5. every row has the same cells: ' + JSON.stringify(t));
  csv = await csvNow();
  ok(csv.some((l) => l.includes(',Harness,') && fields(l) === fields(csv[0])) && csv.some((l) => l.includes(',Pipe,')), '5. CSV has both: ' + csv.join(' / '));
  await shot('mw1420-harness');

  // 6. the drawing's table
  await page.evaluate(() => document.querySelector('[data-asm-sheet]').click());
  await page.waitForFunction(() => [...document.querySelectorAll('svg text')].some((x) => x.textContent === 'Kind'), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const svg = await pc(() => [...document.querySelectorAll('svg text')].map((x) => x.textContent));
  ok(['Kind', 'Length', 'Size', 'Pipe', String(+longer.toFixed(3)) + ' mm', '20 x 2 mm', 'Harness'].every((w) => svg.includes(w)), '6. the drawing table: ' + svg.join('|').slice(0, 600));
  await shot('mw1420-drawing');

  // 7. without pipes the list is as before
  await pc(() => window.ccAddons.loader.setEnabled('harness3d', false));
  await h.open();
  const plain = await page.evaluate(async (t) => { const j = JSON.parse(t); for (const p of Object.values(j.parts)) p.part.features = p.part.features.filter((f) => f.type !== 'pipe' && !(p.name === 'Rail' && f.type === 'sketch')); for (const [k, p] of Object.entries(j.parts)) if (p.name === 'Rail') { delete j.parts[k]; j.instances = j.instances.filter((i) => i.part !== k); } return JSON.stringify(j); }, withPipes);
  await openText(plain, 'Frame.partcraft-asm.json'); await wait(); await showProps();
  t = await table(); u = await under(); csv = await csvNow();
  ok(!!t && !t[0].includes('Kind') && !t[0].includes('Size') && !u.totals.length && !u.hint && !/Kind|Pipe|Size/.test(csv[0]), '7. no pipes: the list and CSV as before: ' + JSON.stringify(t));
  ok(h.problems.length === 0, '8. no console errors: ' + h.problems.slice(0, 5).join(' / '));
} catch (e) {
  ok(false, 'stopped: ' + e.stack + ' | status: ' + await h.statusText().catch(() => '') + ' | ' + h.problems.slice(0, 5).join(' / '));
  await shot('mw1420-fail').catch(() => {});
}
await h.finish();
