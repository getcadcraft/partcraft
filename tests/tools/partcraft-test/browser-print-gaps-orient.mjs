#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-print-gaps-orient.mjs: Check for 3D printing on the page: narrow gaps (PartCraft and ModelCraft's Wall thickness
 * card) and Lay it down with its preview and Use this (PartCraft).
 *   tools/gpu-remote/run.sh --session <s> --lab -- tools/partcraft-test/browser-print-gaps-orient.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built } = h;
const TMP = path.join(out, 'gaps-orient');
fs.mkdirSync(TMP, { recursive: true });
const D = 'dialog.pc-dialog ';
const openCheck = async () => {
  await page.click('[data-export-menu] > summary');
  await page.click('[data-export-menu] [data-cmd="export-print"]');
  await page.waitForSelector(D + '[data-print-ok]', { timeout: 120000 });
};
const close = () => page.click(D + 'button[data-key="cancel"]');
const blue = () => page.evaluate(() => { const m = window.partcraft.view?.mesh, c = m && m.geometry.getAttribute('color'); if (!c || !m.material.vertexColors) return 0; let n = 0; for (let i = 0; i < c.count; i += 3) if (c.getZ(i) > c.getX(i) * 1.6 && c.getZ(i) > c.getY(i) * 1.2) n++; return n; });
const gaps = () => page.evaluate(() => { const d = document.querySelector('dialog.pc-dialog'); return { n: d.querySelector('[data-gaps-result]')?.dataset.gapsResult ?? null, field: d.querySelector('[data-gap-min]')?.value, items: [...d.querySelectorAll('[data-gaps-list] li')].map((l) => l.textContent) }; });
const setGap = async (v) => { await page.fill(D + '[data-gap-min]', String(v)); await page.dispatchEvent(D + '[data-gap-min]', 'change'); await page.waitForTimeout(500); };
const build = async (fn, arg, name) => { const text = await pc(fn, arg); await pc(([t, n]) => window.partcraft.openText(t, n), [text, name]); await built(); };

try {
  console.log('\n== Narrow gaps (PartCraft)');
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('partcraft.settings') || '{}'); delete s.gapMin; localStorage.setItem('partcraft.settings', JSON.stringify(s)); });
  await h.open();
  const slots = async (nozzle) => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const p = P.newPart('Slots');
    const sk = (x0, y0, x1, y1) => { const a = S.newSketch(); S.addRect(a, [x0, y0], [x1, y1]); return P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a }).id; };
    P.addFeature(p, 'extrude', { sketch: sk(0, 0, 40, 10), op: 'add', end: 'blind', depth: 20 });
    P.addFeature(p, 'extrude', { sketch: sk(10, 2, 10.3, 10), op: 'cut', end: 'blind', depth: 20, reverse: true });
    P.addFeature(p, 'extrude', { sketch: sk(28, 2, 30, 10), op: 'cut', end: 'blind', depth: 20, reverse: true });
    if (nozzle) p.nozzle = nozzle;
    return JSON.stringify(p);
  };
  await build(slots, 0, 'Slots.partcraft.json');
  await openCheck(); await page.waitForSelector(D + '[data-gaps-result]', { timeout: 60000 });
  let g = await gaps(), nb = await blue();
  ok(g.field === '0.4' && g.n === '2' && g.items.length === 2 && g.items.every((t) => /Gap 0\.30 mm at \(1[0-9.]+, /.test(t)), 'limit 0.4: the 0.3 slot, both walls listed: ' + JSON.stringify(g));
  ok(nb >= 2, 'its walls are blue on the part: ' + nb + ' triangles');
  await page.screenshot({ path: path.join(TMP, '01-gaps.png') });
  const cam = () => page.evaluate(() => { const v = window.partcraft.view; return JSON.stringify([v.controls.target.toArray(), v.camera.zoom]); });
  const before = await cam(); await page.click(D + '[data-gaps-show]'); ok(before !== await cam(), 'Show frames the gap');
  await setGap(2.5); g = await gaps(); const nb2 = await blue();
  ok(g.n === '4' && g.items.some((t) => /Gap 2\.00 mm/.test(t)) && nb2 > nb, 'limit 2.5: both slots (' + g.n + ' sides, ' + nb2 + ' blue)');
  await setGap(0); g = await gaps();
  ok(g.n === null && g.items.length === 0 && await blue() === 0, 'limit 0: off, no lines, no blue: ' + JSON.stringify(g));
  await setGap(0.4); await close();
  ok(await blue() === 0, 'window closed: colors gone');
  await build(slots, 0.6, 'Slots06.partcraft.json');
  await openCheck(); await page.waitForSelector(D + '[data-gaps-result]');
  g = await gaps(); ok(g.field === '0.6' && g.n === '2', 'a part with a 0.6 nozzle starts at 0.6: ' + g.field);
  await close();

  console.log('\n== Lay it down (PartCraft)');
  const ell = async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const p = P.newPart('Bracket');
    const sk = (x0, y0, x1, y1) => { const a = S.newSketch(); S.addRect(a, [x0, y0], [x1, y1]); return P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a }).id; };
    P.addFeature(p, 'extrude', { sketch: sk(0, 0, 40, 60), op: 'add', end: 'blind', depth: 5 });
    P.addFeature(p, 'extrude', { sketch: sk(0, 0, 40, 5), op: 'add', end: 'blind', depth: 30 });
    return JSON.stringify(p);
  };
  await build(ell, null, 'Bracket.partcraft.json');
  const rows = () => page.evaluate(() => [...document.querySelectorAll('dialog.pc-dialog [data-lay-list] li')].map((l) => ({ text: l.textContent, cur: l.dataset.layCurrent, support: +l.dataset.laySupport })));
  const scene = () => page.evaluate(() => { const v = window.partcraft.view; return { overlay: v.overlays.has('print-lay'), visible: v.partVisible !== false, down: window.partcraft.part?.print?.down || null }; });
  const size = () => page.evaluate(() => [...document.querySelectorAll('dialog.pc-dialog .pc-print-facts li')].map((l) => l.textContent).find((t) => /×/.test(t)));
  await openCheck();
  const size0 = await size();
  await page.click(D + '[data-print-lay] > summary'); await page.waitForSelector(D + '[data-lay-list] li');
  let r = await rows();
  ok(r.length >= 2 && r.length <= 8 && /^On the large back face: support 0 cm², height 30 mm, footprint 40 × 60 mm/.test(r[0].text), 'first: ' + r[0]?.text);
  ok(r.filter((x) => x.cur === '1').length === 1 && /\(current\)/.test(r.find((x) => x.cur === '1').text), 'the current way is marked: ' + r.find((x) => x.cur === '1')?.text);
  ok(r.every((x, i) => !i || r[i - 1].support <= x.support) && r[r.length - 1].support > 0, 'worst last: ' + r[r.length - 1].text);
  const partText = await pc(() => JSON.stringify(window.partcraft.part));
  await page.hover(D + '[data-lay-list] li:first-child'); await page.waitForTimeout(600);
  let s = await scene();
  ok(s.overlay && !s.visible && !s.down, 'pointing at a row shows the turned part, the part unchanged: ' + JSON.stringify(s));
  await page.screenshot({ path: path.join(TMP, '02-preview.png') });
  await page.hover(D + '.pc-print-facts'); await page.waitForTimeout(300);
  s = await scene(); ok(!s.overlay && s.visible, 'leaving the row removes the preview: ' + JSON.stringify(s));
  ok(partText === await pc(() => JSON.stringify(window.partcraft.part)), 'the part is byte for byte what it was');
  await page.hover(D + '[data-lay-list] li:last-child'); await page.waitForTimeout(300);
  await close();
  s = await scene(); ok(!s.overlay && s.visible, 'closing the window with a preview showing leaves no copy behind: ' + JSON.stringify(s));
  await openCheck(); await page.click(D + '[data-print-lay] > summary'); await page.waitForSelector(D + '[data-lay-list] li');
  await page.click(D + '[data-lay-list] li:first-child [data-lay-use]');
  await page.waitForSelector(D + '[data-lay-drawn]', { state: 'attached', timeout: 60000 }).catch(() => {});
  await page.waitForSelector(D + '[data-print-ok]');
  if (!await page.$(D + '[data-print-lay][open]')) await page.click(D + '[data-print-lay] > summary');
  await page.waitForSelector(D + '[data-lay-list] li');
  s = await scene(); r = await rows();
  const size1 = await size();
  ok(JSON.stringify(s.down) === '[0,0,-1]' && s.visible && !s.overlay, 'Use this keeps the way with the part: ' + JSON.stringify(s));
  ok(size1 !== size0 && /30/.test(size1), 'the check ran again on the turned part: ' + size0 + ' → ' + size1);
  ok(r[0].cur === '1', 'the back face is now the current one: ' + r[0].text);
  await page.screenshot({ path: path.join(TMP, '03-used.png') });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click(D + 'button[data-key="stl"]')]);
  const buf = fs.readFileSync(await dl.path()), n = buf.readUInt32LE(80), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) { const x = buf.readFloatLE(84 + t * 50 + 12 + v * 12 + k * 4); lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); }
  const ext = hi.map((v, k) => Math.round((v - lo[k]) * 100) / 100);
  ok(ext.join() === '40,60,30' && Math.abs(lo[2]) < 1e-4, 'the STL from the check lies as checked: ' + ext.join(' × ') + ', Z from ' + lo[2]);
  await page.keyboard.press('Control+z'); await built();
  s = await scene(); ok(!s.down, 'one undo takes it back: ' + JSON.stringify(s));

  console.log('\n== Narrow gaps (ModelCraft)');
  const m = await h.ctx.newPage();
  m.on('console', (x) => { if (x.type() === 'error' && !/status of 429/.test(x.text())) h.problems.push('modelcraft console: ' + x.text()); });
  m.on('pageerror', (e) => h.problems.push('modelcraft pageerror: ' + e.message));
  await m.goto(h.BASE + '/lab/modelcraft', { waitUntil: 'load' });
  await m.waitForFunction(() => window.modelcraft, null, { timeout: 60000 });
  await m.evaluate(async () => {
    const map = JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports;
    const M = await import(Object.entries(map).find(([k]) => /\/modelcraft\/dev\/model\.js/.test(k))[1]);
    const mc = window.modelcraft, prof = [[0, 0], [40, 0], [40, 10], [30, 10], [30, 2], [28, 2], [28, 10], [10.3, 10], [10.3, 2], [10, 2], [10, 10], [0, 10]];
    mc.model.change('test shape', (mm) => {
      mm.root.insts.clear(); mm.root.faces.clear(); mm.root.edges.clear();
      M.addPolygon(mm.root, prof.map(([x, z]) => [x / 1000, 0, z / 1000]));
      const f = [...mm.root.faces.keys()][0], nn = M.faceNormal(mm.root, mm.root.faces.get(f));
      M.pushPull(mm.root, f, nn[1] > 0 ? 0.02 : -0.02);
    });
    mc.host.changed?.();
    document.querySelector('[data-hint]').hidden = true;
  });
  await m.click('[data-act="extents"]');
  await m.click('[data-export-menu] > summary');
  await m.click('[data-export="print3d"]');
  await m.waitForSelector('dialog.mc-dialog [data-print-ok]', { timeout: 120000 });
  await m.click('dialog.mc-dialog [data-prep-tools] button[data-key="tool:walls"]');
  const card = '[data-ptool="walls"] ';
  await m.waitForSelector(card + '[data-ptool-gaps]', { timeout: 120000 });
  const mg = () => m.evaluate(() => { const c = document.querySelector('[data-ptool="walls"]'); let layer = 0; window.modelcraft.view.scene.getObjectByName?.('print-tools')?.children.forEach((o) => { if (o.material?.color && o.material.color.b > o.material.color.r * 1.5) layer += o.geometry.attributes.position.count / 3; }); return { n: c.querySelector('[data-ptool-gaps]')?.dataset.ptoolGaps ?? null, field: c.querySelector('input[name="mcPtool-gap"]').value, items: [...c.querySelectorAll('[data-ptool-gap-list] li')].map((l) => l.textContent), blue: layer }; });
  const mset = async (v) => { await m.fill(card + 'input[name="mcPtool-gap"]', String(v)); await m.dispatchEvent(card + 'input[name="mcPtool-gap"]', 'change'); await m.waitForTimeout(700); };
  let q = await mg();
  ok(q.field === '0.4' && q.n === '2' && q.items.every((t) => /Gap 0\.30 mm at \(/.test(t)) && q.blue >= 2, 'ModelCraft, 0.4: the 0.3 slot, blue: ' + JSON.stringify(q));
  await m.screenshot({ path: path.join(TMP, '04-modelcraft.png') });
  await mset(2.5); q = await mg(); ok(q.n === '4', 'ModelCraft, 2.5: both slots: ' + q.n);
  await mset(0); q = await mg(); ok(q.n === null && q.blue === 0 && !q.items.length, 'ModelCraft, 0: off: ' + JSON.stringify(q));
  await m.close();
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
