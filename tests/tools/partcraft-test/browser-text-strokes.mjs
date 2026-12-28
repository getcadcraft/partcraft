#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-text-strokes.mjs — MW.1777 on /lab/partcraft: a plate, "PART 12" in the Single line font (8 mm) and an open spline in a sketch
 * on its top; Extrude gives the message; a Contour engraves the strokes and the spline 0.2 below the face; G-code, laser list, DXF, save
 * and reopen, text along an arc.
 *   tools/gpu-remote/run.sh --session mw1777 --lab -- tools/partcraft-test/browser-text-strokes.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';
// gpu-with: public_html/assets/apps/partcraft/dev

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built, tool, shot } = h;
const T = (ms) => page.waitForTimeout(ms);
const near = (a, b, r = 1e-6) => Math.abs(a - b) <= r;
try {
  await built();
  console.log('\n== a plate and a sketch on its top');
  const ids = await pc(() => {
    const w = window.partcraft;
    const s1 = w.commit('plate sketch', () => { const sk = w.S.newSketch(); w.S.addRect(sk, [-40, -25], [40, 25]); return w.P.addFeature(w.part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); });
    w.commit('plate', () => w.P.addFeature(w.part, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth: 5 }));
    const s2 = w.commit('words sketch', () => w.P.addFeature(w.part, 'sketch', { plane: { kind: 'fixed', o: [0, 5, 0], n: [0, 1, 0] } }));
    w.editSketch(s2.id, true);
    return { plate: s1.id, words: s2.id };
  });
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await pc(() => document.querySelector('[data-cmd="tool-text"]').click());
  const cv = await page.locator('canvas[data-sketch-canvas]').boundingBox();
  await page.mouse.click(cv.x + cv.width * 0.45, cv.y + cv.height * 0.5);
  await page.waitForFunction(() => window.partcraft.editor.sel.size === 1 && window.partcraft.editor.tool === 'select', null, { timeout: 20000 });
  const fill = async (sel, v) => { await page.fill(sel, v); await page.dispatchEvent(sel, 'change'); await T(350); };
  await page.locator('[data-fp-button]').click(); await page.locator('[data-fp-value="single"]').click(); await T(600);
  await fill('[data-text-words]', 'PART 12');
  await fill('[data-text-field="size"]', '8');
  await fill('[data-text-field="x"]', '-22');
  await fill('[data-text-field="y"]', '2');
  const rec = () => pc(() => window.partcraft.editor.sk.texts[0]);
  let r = await rec();
  ok(r.font === 'single' && r.loops.length === 0 && r.strokes.length >= 10, `the text is ${r.strokes.length} single strokes and no outlines`);
  ok(await page.locator('[data-text-flag="bold"]').isDisabled() && await page.locator('[data-text-flag="italic"]').isDisabled() && await page.locator('[data-text-stencil]').count() === 0, 'Bold and Italic are greyed and there is no stencil tick');
  ok(await page.locator('[data-text-single-note]').count() === 1 && await page.locator('[data-text-missing]').count() === 0, 'the note says what single line is; nothing is missing');
  await fill('[data-text-words]', 'A☃');
  ok(/: 1\./.test(await page.textContent('[data-text-missing]')), 'a character with no shape is counted in the panel');
  await fill('[data-text-words]', 'PART 12');
  await pc(() => { const w = window.partcraft, sk = w.editor.sk; w.editor.runTool('spline', (s) => { w.S.addSpline(s, [[-25, -12], [-10, -6], [5, -16], [22, -9]]); return {}; }, () => 'spline'); });
  await T(300);
  await shot('strokes-1-sketch');
  await pc(() => window.partcraft.exitSketch()); await built();

  console.log('\n== Extrude says why not');
  const ex = await pc(async (id) => { const w = window.partcraft; const f = w.commit('try extrude', () => w.P.addFeature(w.part, 'extrude', { sketch: id, op: 'add', end: 'blind', depth: 3 })); await w.built(); return w.regen.results.get(f.id); }, ids.words);
  ok(ex && ex.status !== 'ok' && /Single-line text has no area/.test(ex.message), 'Extrude: ' + ex?.message);
  await page.keyboard.press('Control+z'); await built();

  console.log('\n== Manufacture: Contour on the line');
  await page.selectOption('[data-workspace]', 'manufacture');
  await page.waitForFunction(() => window.partcraft.workspace === 'manufacture');
  await page.click('[data-mnew]');
  await page.waitForFunction(() => !!window.partcraft.part.studies?.manufacture);
  await page.click('[data-mtab="ops"]');
  await tool('manufacture-contour');
  await page.waitForSelector('[data-mpick][aria-pressed="true"]');
  await page.click('[data-views-menu] summary'); await page.click('[data-cmd="view-top"]'); await T(400);
  // a real click on the first stroke of the text takes the whole word
  const screenOf = (pt) => pc(({ id, pt }) => { const w = window.partcraft, f = w.regen.frames.get(id), v = new w.host.THREE.Vector3(...[0, 1, 2].map((k) => f.o[k] + f.x[k] * pt[0] + f.y[k] * pt[1])).project(w.view.camera), b = w.view.canvas.getBoundingClientRect(); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; }, { id: ids.words, pt });
  const stroke = await pc((id) => { const t = window.partcraft.part.features.find((f) => f.id === id).sketch.texts[0]; const s = t.strokes[0]; return [t.x + (s[0] + s[2]) / 2, t.y + (s[1] + s[3]) / 2]; }, ids.words);
  let p = await screenOf(stroke);
  await page.mouse.click(p[0], p[1]); await T(500);
  const picked = () => pc(() => window.partcraft.part.studies.manufacture.ops.at(-1).geo.sketch?.loops || []);
  let got = await picked();
  const nStrokes = await pc((id) => window.partcraft.part.features.find((f) => f.id === id).sketch.texts[0].strokes.length, ids.words);
  ok(got.length === nStrokes, `one click on a letter stroke takes all ${got.length} strokes of the text`);
  p = await screenOf([-25, -12]);
  await page.mouse.click(p[0], p[1]); await T(500);
  got = await picked();
  ok(got.length === nStrokes + 1, `a click on the spline adds it (${got.length} paths)`);
  await page.click('[data-mpick]'); await T(300);
  const sides = await page.$$eval('[data-mshapeside]', (l) => l.map((s) => [...s.options].map((o) => o.textContent).join('|')));
  ok(sides.length === got.length && sides.every((s) => !s.includes('|')) && /On the line/i.test(sides[0]), `every side list holds only "${sides[0]}"`);
  ok(Math.abs(parseFloat(await page.inputValue('[data-mdepth]')) - 0.2) < 1e-9 && await page.getAttribute('[data-mdepthhint]', 'data-mdepthhint') === 'lines', 'Depth shows 0.2, measured from the sketch face');
  const chamfer = await pc(() => window.partcraft.part.studies.manufacture.tools.find((t) => t.kind === 'chamfer')?.id || null);
  if (chamfer) { const sel = page.locator('select').filter({ has: page.locator(`option[value="${chamfer}"]`) }).first(); if (await sel.count()) { await sel.selectOption(chamfer); await T(300); } }
  ok(!!chamfer && await pc((c) => window.partcraft.part.studies.manufacture.ops.at(-1).tool === c, chamfer), 'the V (chamfer) cutter is chosen');
  await tool('manufacture-simulate');
  await page.waitForFunction(() => !!document.querySelector('[data-mgouges]') && !/Generating/.test(document.querySelector('[data-mprogram]')?.textContent || ''), null, { timeout: 120000 });
  await T(500);
  ok(await page.getAttribute('[data-mgouges]', 'data-mgouges') === '0', 'no gouges');
  const flags = await page.evaluate(() => [...document.querySelectorAll('[data-mop] .pc-node-flag')].map((n) => n.textContent));
  ok(flags.some((f) => /moves/.test(f)), 'the operation has a toolpath: ' + flags.join(', '));
  await page.focus('[data-mplay]'); await page.keyboard.press('End'); await T(800);
  await shot('strokes-2-simulated');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-mpost]')]);
  const file = path.join(h.OUT, 'strokes.nc'); await dl.saveAs(file);
  const g = fs.readFileSync(file, 'utf8');
  ok(!/G4[12]\b/.test(g), 'the G-code has no cutter compensation (no G41 / G42)');
  const moves = g.split('\n').filter((l) => !l.startsWith('('));   // the header's comments name the stock's own Z
  const zs = moves.map((l) => l.match(/Z(-?[\d.]+)/)?.[1]).filter(Boolean).map(Number);
  const low = Math.min(...zs);
  const above = await pc(() => window.partcraft.part.studies.manufacture.setup.stock.top);
  ok(near(low, -(above + 0.2), 1e-3), `deepest move Z ${low}: 0.2 below the face, which is ${above} under the stock top`);
  const plunges = moves.filter((l) => new RegExp(`Z${low}(?![\\d.])`).test(l)).length;
  ok(plunges >= 8 && plunges <= nStrokes + 1, `${plunges} plunges for ${nStrokes} strokes and a spline`);

  console.log('\n== Laser');
  await page.selectOption('[data-workspace]', 'design').catch(() => {});
  await page.waitForFunction(() => window.partcraft.workspace !== 'manufacture');
  await page.click('[data-export-menu] > summary');
  await page.click('[data-export-menu] [data-cmd="export-laser"]');
  await page.waitForSelector('dialog [data-laser]');
  await T(800);
  const src = page.locator('dialog select').filter({ has: page.locator(`option[value="${ids.words}"]`) }).first();
  if (await src.count()) { await src.selectOption(ids.words); await T(1200); }
  const txt = await page.textContent('dialog');
  ok(/PART 12/.test(txt) || await page.locator('dialog input[value="PART 12"]').count() > 0, 'the laser panel lists the text');
  await page.selectOption('dialog tr[data-lp-text="PART 12"] [data-lp="vt-as"]', 'fixed'); await T(1500);
  ok(await page.locator('dialog [data-lp-layer="TEXT"]').count() === 1, 'burned "the same on every piece", a TEXT layer holds its lines');
  await page.selectOption('dialog [data-lp-layer="TEXT"] [data-lp="mode"]', 'fill'); await T(900);
  ok(/open shape cannot be filled/.test(await page.textContent('dialog')), 'Fill on the text says an open shape is left out');
  await page.selectOption('dialog [data-lp-layer="TEXT"] [data-lp="mode"]', 'engrave'); await T(900);
  const [ldl] = await Promise.all([page.waitForEvent('download'), page.click('dialog [data-lp-save]')]);
  const lg = fs.readFileSync(await ldl.path(), 'utf8');
  const burns = lg.split('\n').filter((l) => /^G0 /.test(l)).length;
  ok(/layer TEXT/.test(lg) && burns >= nStrokes, `the laser G-code engraves the strokes (${burns} moves to a start for ${nStrokes} strokes)`);
  await page.locator('dialog [data-lp-save]').scrollIntoViewIfNeeded().catch(() => {});
  await shot('strokes-3-laser');
  await page.keyboard.press('Escape'); await T(400);

  console.log('\n== DXF, save and reopen, text along an arc');
  const dxf = await pc(async (id) => { const m = await import('/assets/apps/partcraft/dev/dxf2000-export.js'); const d = m.dxf2000Sketch(window.partcraft.part.features.find((f) => f.id === id).sketch); return { n: d.counts.polyline, lw: (d.text.match(/LWPOLYLINE/g) || []).length }; }, ids.words);
  ok(dxf.n === nStrokes && dxf.lw === nStrokes, `DXF of the sketch: ${dxf.lw} polylines for ${nStrokes} strokes`);
  const before = await pc((id) => JSON.stringify(window.partcraft.part.features.find((f) => f.id === id).sketch.texts[0].strokes), ids.words);
  const json = await pc(() => JSON.stringify(window.partcraft.part));
  await pc((t) => window.partcraft.openText(t, 'Words.partcraft.json'), json); await built(); await T(500);
  const after = await pc((id) => { const w = window.partcraft, s = w.part.features.find((f) => f.id === id).sketch.texts[0]; return { s: JSON.stringify(s.strokes), ops: w.part.studies.manufacture.ops.at(-1).geo.sketch.loops.length, v: w.P.fileVersion(w.part) }; }, ids.words);
  ok(after.s === before && after.ops === nStrokes + 1, `saved and opened again (file version ${after.v}): the same strokes and picks`);
  const arc = await pc(async () => {
    const w = window.partcraft;
    const f = w.commit('arc sketch', () => { const sk = w.S.newSketch(); w.S.addCircle(sk, [0, 0], 30); return w.P.addFeature(w.part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); });
    w.editSketch(f.id, true);
    return f.id;
  });
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await pc(() => window.partcraft.editor.setTool('text'));
  const cv2 = await page.locator('canvas[data-sketch-canvas]').boundingBox();
  await page.mouse.click(cv2.x + cv2.width * 0.5, cv2.y + cv2.height * 0.2);
  await page.waitForFunction(() => window.partcraft.editor.sel.size === 1 && window.partcraft.editor.tool === 'select', null, { timeout: 20000 });
  await page.locator('[data-fp-button]').click(); await page.locator('[data-fp-value="single"]').click(); await T(500);
  const onArc = await pc(async () => { const w = window.partcraft, sk = w.editor.sk, c = sk.entities.find((e) => e.type === 'circle'); await w.editor.editText(sk.texts.at(-1).id, { path: { curve: c.id, start: 'start', side: 1, across: 'above', offset: 0 } }); const t = sk.texts.at(-1); return { placed: t.placed?.length, strokes: t.strokes.length, radii: (t.placed || []).flatMap((l) => l.reduce((a, v, i) => (i % 2 ? a : [...a, Math.hypot(v, l[i + 1])]), [])) }; });
  ok(onArc.placed === onArc.strokes && onArc.radii.every((q) => q > 29 && q < 45), `text along a circle: ${onArc.placed} strokes, all just outside the radius 30`);
  await shot('strokes-4-arc');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
