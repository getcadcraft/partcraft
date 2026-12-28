#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-print3d-fixes.mjs — Check for 3D printing on the page: the Support angle and the colored faces, Blocking only (with the
 * print_check tool still holding every warning) and Chamfer the bed edges. Runs on the mesh kernel; --exact runs the chamfer
 * part again with Exact Solids. Screenshots. No console errors.
 *   node tools/partcraft-test/browser-print3d-fixes.mjs [--exact] [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const EXACT = process.argv.includes('--exact');
const h = await startHarness({ state, out, exact: EXACT });
const { page, ok, pc, built } = h;
const TMP = path.join(out, 'print3d-fixes' + (EXACT ? '-exact' : ''));
fs.mkdirSync(TMP, { recursive: true });
const D = 'dialog.pc-dialog ';
const openCheck = async () => {
  await page.click('[data-export-menu] > summary');
  await page.click('[data-export-menu] [data-cmd="export-print"]');
  await page.waitForSelector(D + '[data-print-ok]', { timeout: 120000 });
  await page.waitForSelector(D + '[data-print-support]', { timeout: 120000 });
};
const close = async () => { await page.click(D + 'button[data-key="cancel"]'); await page.waitForTimeout(300); };
const read = () => page.evaluate(() => {
  const d = document.querySelector('dialog.pc-dialog');
  return { warnings: [...d.querySelectorAll('[data-print-warnings] li')].map((l) => l.textContent), held: d.querySelector('[data-print-held]')?.textContent || null,
    problems: [...d.querySelectorAll('[data-print-problems] li')].map((l) => l.textContent), marked: d.querySelector('[data-support-marked]')?.textContent || '', angle: d.querySelector('[data-support-angle]')?.value,
    why: d.querySelector('[data-bed-why]')?.textContent || '', code: d.querySelector('[data-bed-why]')?.dataset.bedWhy || '' };
});
/** Triangles of the view whose color is not the body's: how many, and the heights (model Y) they span. */
const painted = () => page.evaluate(() => {
  const v = window.partcraft.view, m = v.mesh, c = m.geometry.getAttribute('color'), p = m.geometry.getAttribute('position'), idx = m.geometry.index;
  if (!c || !m.material.vertexColors) return { n: 0, lo: null, hi: null };
  const b = v.bodyColor; let n = 0, lo = Infinity, hi = -Infinity;
  const at = (i) => (idx ? idx.getX(i) : i), count = idx ? idx.count : p.count;
  for (let i = 0; i < count; i += 3) {
    const k = at(i);
    if (Math.abs(c.getX(k) - b.r) + Math.abs(c.getY(k) - b.g) + Math.abs(c.getZ(k) - b.b) < 0.02) continue;
    n++;
    for (let j = 0; j < 3; j++) { const y = p.getY(at(i + j)); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  }
  return { n, lo, hi };
});
const setAngle = async (v) => { await page.fill(D + '[data-support-angle]', String(v)); await page.dispatchEvent(D + '[data-support-angle]', 'change'); await page.waitForTimeout(500); };
const mk = (name, pts, plane = 'front', holes = [], depth = 10) => pc(async ({ name, pts, plane, holes, depth }) => {
  const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
  const p = P.newPart(name), sk = S.newSketch(), ids = pts.map(([x, y]) => S.addPoint(sk, x, y));
  ids.forEach((id, i) => S.addLine(sk, id, ids[(i + 1) % ids.length]));
  for (const [x, y, r] of holes) S.addCircle(sk, [x, y], r);
  const f = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: plane }, sketch: sk });
  P.addFeature(p, 'extrude', { sketch: f.id, op: 'add', end: 'blind', depth });
  return P.toJSON(p);
}, { name, pts, plane, holes, depth });
const openText = async (text) => { await pc((t) => window.partcraft.openText(t, 'T.partcraft.json'), text); await built(); };
const TEE = [[15, 0], [25, 0], [25, 30], [40, 30], [40, 40], [0, 40], [0, 35], [15, 23.28]];
const chamfers = () => pc(() => window.partcraft.part.features.filter((f) => f.type === 'chamfer').map((f) => ({ name: f.name, d: f.d, edges: f.edges.length, status: window.partcraft.regen.results.get(f.id)?.status })));
const volume = () => pc(() => window.partcraft.regen?.stats?.volume ?? null);

try {
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('partcraft.settings') || '{}'); delete s.bed; delete s.supportColors; delete s.printBlockOnly; localStorage.setItem('partcraft.settings', JSON.stringify(s)); });
  await h.open();
  if (!EXACT) {
    console.log('\n== Support angle and colored faces');
    await openText(await mk('Tee', TEE));
    await openCheck();
    let d = await read();
    const share = (w) => w.map((x) => /^(\d+)% .*more than ([\d.]+)°/.exec(x)).find(Boolean);
    ok(d.angle === '45' && share(d.warnings)?.[2] === '45', 'angle 45, the warning says more than 45°: ' + d.warnings.join(' | '));
    ok((await painted()).n === 0, 'no tick: nothing colored');
    await page.check(D + '[data-support-colors]');
    await page.waitForTimeout(500);
    const at45 = await painted(); d = await read();
    ok(at45.n > 0 && at45.lo > 23 && at45.hi < 35.5, '45°: the undersides of the arms are colored, nothing else: ' + JSON.stringify(at45));
    ok(/^2 faces that need support/.test(d.marked), 'the window says how many: ' + d.marked);
    ok(/2 faces that need support/.test(await h.statusText()), 'and the status line: ' + await h.statusText());
    ok(await page.evaluate(() => { const r = document.querySelector('dialog.pc-dialog').getBoundingClientRect(); return r.left > innerWidth / 2; }), 'the window steps to the side so the colors show');
    await page.screenshot({ path: path.join(TMP, '01-45.png') });
    const s45 = share(d.warnings)[1];
    await setAngle(60);
    const at60 = await painted(); d = await read();
    ok(at60.n > 0 && at60.n < at45.n && at60.lo > 29.9, '60°: only the flat underside: ' + JSON.stringify(at60));
    ok(share(d.warnings)?.[2] === '60' && share(d.warnings)[1] !== s45 && /^1 face /.test(d.marked), 'the percent changes: ' + s45 + ' → ' + share(d.warnings)?.[1] + ', ' + d.marked);
    await page.screenshot({ path: path.join(TMP, '02-60.png') });
    await setAngle(90);
    ok((await read()).angle === '60', 'an angle out of range is refused and the field keeps 60');
    await close();
    ok((await painted()).n === 0, 'closing the check clears the colors');
    const saved = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
    ok(JSON.parse(saved).print?.supportAngle === 60, 'saved with the part');
    await openText(await mk('Other', TEE));
    await openText(saved);
    await openCheck(); d = await read();
    ok(d.angle === '60' && await page.isChecked(D + '[data-support-colors]') && (await painted()).n === at60.n, 'opened again: 60 is kept, the tick is remembered');
    await close();

    console.log('\n== Blocking only');
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('partcraft.settings') || '{}'); s.bed = [20, 20, 20]; localStorage.setItem('partcraft.settings', JSON.stringify(s)); window.dispatchEvent(new StorageEvent('storage', { key: 'partcraft.settings', newValue: JSON.stringify(s) })); });
    await openCheck();
    const all = (await read()).warnings;
    await page.check(D + '[data-print-block-only]');
    d = await read();
    ok(all.length >= 2 && d.warnings.length === 1 && /larger than your printer/.test(d.warnings[0]) && d.held === `${all.length - 1} warning${all.length === 2 ? '' : 's'} not shown`, 'only the bed fault shows: ' + d.warnings.join(' | ') + ' / ' + d.held);
    await page.screenshot({ path: path.join(TMP, '03-blocking.png') });
    const tool = await pc(async () => { window.partcraft.control.configure({ enabled: true, groups: ['read'] }); const r = await window.partcraft.control.call('print_check', {}); window.partcraft.control.configure({ enabled: false }); return { err: !!r.isError, data: r.structuredContent, content: r.content }; });
    ok(!tool.err && tool.data.warnings.length === all.length && tool.data.warnings.some((w) => w.kind === 'overhang') && tool.data.supportAngle === 60, 'print_check still holds every warning: ' + JSON.stringify(tool.data?.warnings || tool.content).slice(0, 300));
    await close();
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('partcraft.settings') || '{}'); s.bed = null; localStorage.setItem('partcraft.settings', JSON.stringify(s)); window.dispatchEvent(new StorageEvent('storage', { key: 'partcraft.settings', newValue: JSON.stringify(s) })); });
    await openCheck(); d = await read();
    ok(d.warnings.length === 0 && /^\d+ warnings? not shown$/.test(d.held || ''), 'no fault: the warnings are one line: ' + d.held);
    await page.uncheck(D + '[data-print-block-only]');
    ok((await read()).warnings.length >= 1, 'unticked: they are back');
    await page.uncheck(D + '[data-support-colors]');
    ok((await painted()).n === 0, 'tick off: colors gone');
    await close();
  }

  console.log('\n== Chamfer the bed edges' + (EXACT ? ' (Exact Solids)' : ''));
  const chamferRun = async (name, text, edges) => {
    await openText(text);
    const v0 = await volume(), n0 = await pc(() => window.partcraft.part.features.length);
    await openCheck();
    ok(await page.inputValue(D + '[data-bed-size]') === '0.4', name + ': 0.4 mm to start');
    await page.click(D + '[data-bed-chamfer]');
    await page.waitForSelector('dialog.pc-dialog', { state: 'detached', timeout: 60000 }).catch(() => {});
    await built(); await page.waitForTimeout(500);
    const c = await chamfers(), said = await h.statusText();
    ok(c.length === 1 && c[0].name === 'Bed edge chamfer' && c[0].d === 0.4 && c[0].edges === edges && c[0].status === 'ok' && await volume() < v0, name + ': one Chamfer step on ' + edges + ' edges, built: ' + JSON.stringify(c) + (await page.$('dialog.pc-dialog') ? ' ' + (await read()).why : ''));
    ok(new RegExp('on ' + edges + ' edges at 0\\.4 mm').test(said), name + ': the status line says how many: ' + said);
    await page.screenshot({ path: path.join(TMP, '04-' + name + '.png') });
    await openCheck();
    await page.click(D + '[data-bed-chamfer]');
    await page.waitForTimeout(1000);
    ok((await chamfers()).length === 1 && /already has a Bed edge chamfer/.test(await h.statusText()) && !(await page.$('dialog.pc-dialog')), name + ': pressed again: the step is selected, nothing added: ' + await h.statusText());
    await page.keyboard.press('Control+z');
    await built(); await page.waitForTimeout(500);
    ok((await chamfers()).length === 0 && await pc(() => window.partcraft.part.features.length) === n0, name + ': Undo removes it');
  };
  await chamferRun('tee', await mk('Tee', TEE), 4);
  await chamferRun('holed', await mk('Holed', [[0, 0], [30, 0], [30, 20], [0, 20]], 'top', [[15, 10, 4]]), 5);
  await openText(await mk('Point', [[0, 0], [10, 10], [-10, 10]]));
  await openCheck();
  await page.click(D + '[data-bed-chamfer]');
  await page.waitForSelector(D + '[data-bed-why]:not([hidden])', { timeout: 60000 });
  let d = await read();
  ok(d.code === 'nobed' && /Nothing on the part lies flat/.test(d.why) && (await chamfers()).length === 0, 'nothing flat on the bed: ' + d.why);
  await page.fill(D + '[data-bed-size]', '5');
  await page.click(D + '[data-bed-chamfer]');
  await page.waitForTimeout(500);
  ok((await read()).code === 'size', 'a size of 5 mm is refused: ' + (await read()).why);
  await page.screenshot({ path: path.join(TMP, '05-why.png') });
  await close();
  // a chamfer that leaves nothing never gets in: a 1 mm wide, 0.5 mm high strip and a 2 mm chamfer
  await openText(await mk('Thin', [[0, 0], [20, 0], [20, 1], [0, 1]], 'top', [], 0.5));
  await openCheck();
  await page.fill(D + '[data-bed-size]', '2');
  await page.click(D + '[data-bed-chamfer]');
  await page.waitForTimeout(3000);
  const left = await page.$('dialog.pc-dialog') ? await read() : null;
  ok(left?.code === 'fails' && (await chamfers()).length === 0, 'a chamfer that does not build is not added: ' + (left ? left.why : 'it built: ' + JSON.stringify(await chamfers())));
  if (left) await close();
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('partcraft.settings') || '{}'); delete s.bed; delete s.supportColors; delete s.printBlockOnly; localStorage.setItem('partcraft.settings', JSON.stringify(s)); });

  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
