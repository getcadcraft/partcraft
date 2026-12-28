#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-drawing-frames.mjs — 0.16 MW.1755 in the lab page https://getcadcraft.com/lab/partcraft: the extension line of a
 * dimension hidden on one side, and a tolerance frame that hangs on a dimension.
 *   tools/gpu-remote/run.sh --session mw1755 --lab -- tools/partcraft-test/browser-drawing-frames.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const TMP = path.join(REPO, 'tmp/mw1755');
fs.mkdirSync(TMP, { recursive: true });

export async function run(h) {
  const { page, ok, pc, built, shot, tool } = h;
  const t0 = Date.now(), step = (what) => console.log('\n== ' + what + '  [' + Math.round((Date.now() - t0) / 1000) + ' s]');
  const wait = (ms = 200) => page.waitForTimeout(ms);
  const settled = async () => { await wait(150); await built(); await page.waitForFunction(() => window.partcraft.drawing?.sheet && window.partcraft.drawing.data && !window.partcraft.drawing.pending, null, { timeout: 90000 }); await wait(100); };
  const toScreen = (x, y) => pc(([x, y]) => { const g = document.querySelector('[data-sheet] svg g').getScreenCTM(); const p = new DOMPoint(x, y).matrixTransform(g); return [p.x, p.y]; }, [x, y]);
  const sheetOf = (id, u, v) => pc(([id, u, v]) => window.partcraft.drawing.sheet.maps[id]?.toSheet(u, v) || null, [id, u, v]);
  const clickSheet = async (x, y, mods) => { const p = await toScreen(x, y); if (mods) await page.keyboard.down(mods); await page.mouse.click(p[0], p[1]); if (mods) await page.keyboard.up(mods); await wait(200); };
  const at = async (id, u, v) => { const s = await sheetOf(id, u, v); if (!s) throw new Error('view not on the sheet: ' + id); await clickSheet(s[0], s[1]); };
  const off = async (id, u, v, dx, dy) => { const s = await sheetOf(id, u, v); await clickSheet(s[0] + dx, s[1] + dy); };
  const dimMenu = async (cmd) => { await page.click('[data-dims-menu] > summary'); await page.click(`[data-dims-menu] [data-cmd="dr-${cmd}"]`); await wait(180); };
  const dr = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.part.drawing || {})));
  const sheet = () => pc(() => { const s = window.partcraft.drawing.sheet; return { id: s.sheetId, dims: s.dims.map((q) => ({ id: q.id, box: q.box, shape: q.shape, view: q.view, text: q.text })), notes: s.notes.map((n) => ({ id: n.id, box: n.box, onDim: n.onDim || null, view: n.view })), segs: s.strokes.reduce((a, q) => a + q.segs.length, 0), fills: s.fills.filter((f) => f.pts.length === 3).length, texts: s.texts.map((q) => q.text) }; });
  const deselect = async () => { if (!(await pc(() => !!(window.partcraft.drawing?.sel || window.partcraft.drawing?.tool || window.partcraft.drawing?.view)))) return; await page.focus('[data-sheet] svg'); await page.keyboard.press('Escape'); await settled(); };
  const selId = () => pc(() => window.partcraft.drawing?.sel || null);
  /** Press the figure of a dimension (the top of its box: the frame hangs below). */
  const figureOf = async (id) => { const q = (await sheet()).dims.find((x) => x.id === id); return [(q.box[0] + q.box[2]) / 2, q.box[3] - 1.2]; };
  const selectDim = async (id, mods) => { const c = await figureOf(id); await clickSheet(c[0], c[1], mods); await wait(150); };
  const prop = (sel) => page.locator('[data-props] ' + sel).first();
  const choose = async (sel, v) => { await prop(sel).selectOption(v); await settled(); };
  const press = async (sel) => { await prop(sel).click(); await settled(); };
  const frameBox = async (id) => (await sheet()).notes.find((n) => n.id === id)?.box || null;
  const frames = async () => (await dr()).notes || [];
  const undo = async () => { await page.keyboard.press('Control+z'); await settled(); };
  const download = async (format) => {
    await page.click('[data-props] [data-export-sheets-open]');
    await page.waitForSelector('dialog[open] [data-export-sheets]');
    await page.selectOption('dialog[open] [data-export-format]', format);
    const got = page.waitForEvent('download', { timeout: 60000 });
    await page.click('dialog[open] button[data-key="save"]');
    const d = await got, f = path.join(TMP, format + '-' + d.suggestedFilename()); await d.saveAs(f); return f;
  };
  const svgText = async () => fs.readFileSync(await download('svg'), 'utf8');
  const paths = (svg) => [...svg.matchAll(/M[-\d.]+ [-\d.]+L[-\d.]+ [-\d.]+/g)].length;
  const pdfText = async () => {
    const buf = fs.readFileSync(await download('pdf')), s = buf.toString('latin1');
    let out = '';
    for (const m of s.matchAll(/stream\r?\n([\s\S]*?)endstream/g)) { const raw = Buffer.from(m[1], 'latin1'); try { out += zlib.inflateSync(raw).toString('latin1'); } catch { out += m[1]; } }
    return out;
  };
  const pdfLines = (s) => [...s.matchAll(/ l\b/g)].length;

  step('a turned shaft with a block beside it');
  const json = await pc(async () => {
    const { P, S } = window.partcraft; const part = P.newPart('Shaft');
    const s = S.newSketch(); const pts = [[0, 0], [10, 0], [10, 20], [6, 30], [0, 30]];
    for (let i = 0; i < pts.length; i++) S.addLine(s, pts[i], pts[(i + 1) % pts.length]);
    S.addLine(s, [0, -5], [0, 40], { construction: true });
    const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s }); P.addFeature(part, 'revolve', { sketch: sk.id, angle: 360 });
    const b = S.newSketch(); const q = [[30, 0], [42, 0], [42, 4], [30, 10]]; for (let i = 0; i < 4; i++) S.addLine(b, q[i], q[(i + 1) % 4]);
    const sk2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: b }); P.addFeature(part, 'extrude', { sketch: sk2.id, depth: 8 });
    return P.toJSON(part);
  });
  const load = async (text) => { await pc((t) => window.partcraft.openText(t, 'Shaft.partcraft.json'), text); await built(); if ((await pc(() => window.partcraft.mode)) !== 'drawing') await tool('drawing'); await page.waitForFunction(() => window.partcraft.mode === 'drawing' && window.partcraft.drawing?.sheet, null, { timeout: 90000 }); await settled(); };
  await load(json);
  await page.selectOption('[data-props] [data-draw="sheet-size"]', 'a2'); await settled(); await page.selectOption('[data-props] [data-draw="sheet-scale"]', '2'); await settled();

  step('a dimension across the diameter, an angle, a diameter');
  await dimMenu('dim'); await at('front', -10, 0); await at('front', 10, 0); await off('front', 0, 0, 0, -16); await settled();
  await dimMenu('dimangle'); await at('front', 36, 0); await at('front', 36, 7); await off('front', 17, 9, 0, 0); await settled();
  await dimMenu('dimdiameter'); await at('top', 0, 10); await off('top', 7, 7, 18, 16); await settled();
  await deselect();
  let d = await dr();
  console.log('  dims: ' + (d.dims || []).map((m) => m.type + ' on ' + m.view).join(', '));
  const lin = d.dims.find((m) => m.type === 'h')?.id, ang = d.dims.find((m) => m.type === 'angle')?.id, dia = d.dims.find((m) => m.type === 'diameter')?.id;
  ok(!!lin && !!dia, 'a linear dimension across the diameter and a diameter dimension, placed by mouse');
  ok(!!ang, 'an angle dimension, placed by mouse');
  const texts0 = (await sheet()).dims.map((q) => q.text).join(' | ');
  ok(/20/.test(texts0), 'figures: ' + texts0);

  step('hide the far extension line');
  const svg0 = await svgText(), pdf0 = await pdfText(), s0 = await sheet();
  await selectDim(lin);
  ok((await selId()) === lin, 'the linear dimension is selected');
  await choose('[data-end="ext-far"]', 'hide');
  let s1 = await sheet();
  ok((await dr()).dims.find((m) => m.id === lin).ext2 === 'hide' && s1.segs === s0.segs - 1 && s1.fills === s0.fills, `one line less on the sheet, the arrows stay (${s0.segs} -> ${s1.segs} lines, ${s0.fills} -> ${s1.fills} arrows)`);
  await shot('mw1755-1-ext-hidden');
  await deselect();
  const svg1 = await svgText(), pdf1 = await pdfText();
  ok(paths(svg1) === paths(svg0) - 1, `the SVG lacks that line (${paths(svg0)} -> ${paths(svg1)})`);
  ok(pdfLines(pdf1) === pdfLines(pdf0) - 1, `the PDF lacks it too (${pdfLines(pdf0)} -> ${pdfLines(pdf1)})`);
  await selectDim(lin); await choose('[data-end="end-far"]', 'none');
  let s2 = await sheet();
  ok(s2.fills === s1.fills - 1, 'that end set to none as well: a half dimension');
  await shot('mw1755-2-half');
  await undo(); ok((await sheet()).fills === s1.fills, 'undo brings the arrow back');
  if (ang) {
    await deselect(); await selectDim(ang);
    const before = (await sheet()).segs;
    const has = await prop('[data-end="ext-start"]').count();
    if (has) { await choose('[data-end="ext-start"]', 'hide'); const a1 = (await sheet()).segs; await choose('[data-end="ext-far"]', 'hide'); const a2 = (await sheet()).segs; ok((await dr()).dims.find((m) => m.id === ang).ext1 === 'hide' && a2 <= before && before - a2 >= 1, `an angle: sides hidden (${before} -> ${a1} -> ${a2} lines)`); }
    else ok(false, 'the angle panel has no extension line rows');
    await shot('mw1755-3-angle');
  }
  await deselect();

  step('two picked together');
  await selectDim(lin); await selectDim(dia, 'Shift');
  ok(await prop('[data-end="ext-start"]').count() === 1, 'with a linear and a diameter dimension picked the extension line rows are there');
  await choose('[data-end="ext-start"]', 'hide');
  d = await dr();
  ok(d.dims.find((m) => m.id === lin).ext1 === 'hide' && !('ext1' in d.dims.find((m) => m.id === dia)), 'set on the linear one only');
  await undo(); await deselect();

  step('a frame on the diameter dimension');
  await selectDim(dia);
  if ((await selId()) !== dia) console.log('  debug: ', JSON.stringify(await pc(([x, y]) => { const g = document.querySelector('[data-sheet] svg g').getScreenCTM(); const p = new DOMPoint(x, y).matrixTransform(g); const e = document.elementFromPoint(p.x, p.y); return { tag: e?.tagName, data: { ...e?.dataset }, sel: window.partcraft.drawing.sel, box: window.partcraft.drawing.sheet.dims.map((q) => [q.id, q.box]), at: [p.x, p.y] }; }, await figureOf(dia))));
  ok((await selId()) === dia, 'the diameter dimension is selected');
  await press('[data-dim="add-frame"]');
  const fid = await selId();
  ok(/^g/.test(fid || ''), 'the frame panel opens on the new frame');
  await page.locator('[data-props] select').filter({ has: page.locator('option[value="circularRunout"]') }).first().selectOption('circularRunout'); await settled();
  const zone = page.locator('[data-props]').getByLabel(/Zone/).first(); await zone.fill('0.05'); await zone.press('Enter'); await settled();
  let f = (await frames()).find((n) => n.id === fid);
  ok(f && f.dim === dia && f.char === 'circularRunout' && f.tol === 0.05 && f.datums[0]?.letter === 'A', 'circular runout 0.05 to datum A, hanging on the dimension: ' + JSON.stringify(f));
  ok(await prop('[data-frame-detach]').count() === 1, 'its panel offers Detach');
  ok(await prop('[data-end="symbol-leader"]').count() === 0, 'no leader end choice on a frame that has no leader');
  await shot('mw1755-4-frame-panel');
  await deselect(); await shot('mw1755-5-frame');
  const fb0 = await frameBox(fid), db0 = (await sheet()).dims.find((q) => q.id === dia).box;
  ok(fb0 && db0[1] <= fb0[1] + 1e-6 && db0[3] > fb0[3] + 2, 'the frame stands under the figure');
  // drag the dimension by its figure
  const c = await figureOf(dia), from = await toScreen(c[0], c[1]), to = await toScreen(c[0] + 14, c[1] + 9);
  await page.mouse.move(from[0], from[1]); await page.mouse.down(); await page.mouse.move(to[0], to[1], { steps: 8 }); await page.mouse.up(); await settled();
  const fb1 = await frameBox(fid);
  ok(fb1 && fb1[0] - fb0[0] > 4 && fb1[1] - fb0[1] > 6, `drag the dimension: the frame follows (${(fb1[0] - fb0[0]).toFixed(1)}, ${(fb1[1] - fb0[1]).toFixed(1)} mm)`);
  await deselect();
  // drag the frame itself: it stays
  const fc = await toScreen((fb1[0] + fb1[2]) / 2, (fb1[1] + fb1[3]) / 2), fc2 = [fc[0] + 60, fc[1] - 40];
  await page.mouse.move(fc[0], fc[1]); await page.mouse.down(); await page.mouse.move(fc2[0], fc2[1], { steps: 8 }); await page.mouse.up(); await settled();
  ok(Math.abs((await frameBox(fid))[0] - fb1[0]) < 0.01 && (await selId()) === fid, 'dragging the frame alone picks it and leaves it on its dimension');
  await deselect();
  const svgF = await svgText();
  ok(svgF.includes('0.05'), 'the frame is in the SVG');

  step('hide the body');
  const viewClick = async () => { const s = await sheetOf('top', -4, -4); await clickSheet(s[0], s[1]); await settled(); };
  await viewClick();
  const fold = page.locator('[data-props] details').filter({ has: page.locator('[data-body-eye]') }).first();
  if (await fold.count() && !(await fold.evaluate((e) => e.open))) await fold.locator('summary').first().click();
  const eyes = page.locator('[data-props] [data-body-eye]');
  console.log('  body eyes: ' + await eyes.count());
  await eyes.first().click(); await settled();
  let sh = await sheet();
  ok(!sh.dims.some((q) => q.id === dia) && !sh.notes.some((n) => n.id === fid), 'the body hidden in the view: dimension and frame both hide');
  await shot('mw1755-6-hidden');
  await undo(); await deselect();
  sh = await sheet();
  ok(sh.dims.some((q) => q.id === dia) && sh.notes.some((n) => n.id === fid), 'undo: both are back');

  step('copy the sheet');
  await press('[data-dim="sheet-duplicate"], [data-draw="sheet-duplicate"]');
  d = await dr();
  const copies = d.notes.filter((n) => n.dim && n.id !== fid);
  ok(copies.length === 1 && copies[0].dim !== dia && d.dims.some((m) => m.id === copies[0].dim && m.view === copies[0].view), 'the copy’s frame hangs on the copy’s dimension: ' + copies.map((n) => n.id + ' on ' + n.dim).join());
  const copied = await sheet();
  ok(copied.notes.some((n) => n.id === copies[0]?.id && n.onDim === copies[0].dim), 'and is drawn under it on the new sheet');
  await shot('mw1755-7-copy');
  await undo(); await deselect();

  step('delete the dimension three ways');
  await selectDim(dia); await press('[data-dim="delete"]');
  ok(!(await frames()).length && !(await dr()).dims.some((m) => m.id === dia), 'by the panel: the frame goes');
  await undo(); ok((await frames()).length === 1, 'undo brings both');
  await deselect(); await selectDim(dia); await selectDim(lin, 'Shift');
  await page.focus('[data-sheet] svg'); await page.keyboard.press('Delete'); await settled();
  ok(!(await frames()).length && !(await dr()).dims.some((m) => m.id === dia), 'by Delete with a selection: the frame goes');
  await undo(); ok((await frames()).length === 1, 'undo');
  await deselect();
  await pc((id) => window.partcraft.commit('break', () => { const m = window.partcraft.part.drawing.dims.find((q) => q.id === id); m.refs = m.refs.map((a) => ({ ...a, faces: ['f99.gone', 'f98.gone'].slice(0, a.faces?.length || 1), p: [500, 500, 500], ...(a.o ? { o: [500, 500, 500], r: 77 } : {}) })); }), dia);
  await settled(); await deselect();
  const clean = prop('[data-dim="remove-lost"]');
  ok(await clean.count() === 1, 'the clean-up of lost references is offered');
  await clean.click(); await settled();
  ok(!(await frames()).length && !(await dr()).dims.some((m) => m.id === dia), 'by the clean-up of lost references: the frame goes');
  await undo(); await undo(); await deselect();
  ok((await frames()).length === 1 && (await sheet()).notes.some((n) => n.id === fid && n.onDim === dia), 'undo both steps: the frame is back on its dimension');

  step('detach, attach again, save and reopen');
  const clickFrame = async () => { const b = await frameBox(fid); await clickSheet((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); };
  await clickFrame();
  ok((await selId()) === fid, 'a press on the frame selects the frame, not the dimension');
  const held = await frameBox(fid), lines0 = (await sheet()).segs;
  await press('[data-frame-detach]');
  f = (await frames()).find((n) => n.id === fid);
  const freeBox = await frameBox(fid);
  ok(f && !('dim' in f) && (await sheet()).segs > lines0, `Detach: a free frame with a leader again (${lines0} -> ${(await sheet()).segs} lines)`);
  ok(Math.abs(freeBox[0] - held[0]) < 40 && !(await sheet()).notes.find((n) => n.id === fid).onDim, 'near where it was drawn');
  await shot('mw1755-8-detached');
  await choose('[data-frame-attach]', dia);
  ok((await frames()).find((n) => n.id === fid).dim === dia, 'Attach to a dimension puts it back');
  await deselect();
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  const sj = JSON.parse(saved);
  ok(sj.version >= 255 && sj.drawing.notes[0].dim === dia && sj.drawing.dims.find((m) => m.id === lin).ext2 === 'hide', 'saved with the hold and the hidden line, version ' + sj.version);
  const before = await sheet();
  await load(saved);
  const after = await sheet();
  ok(after.segs === before.segs && after.notes.some((n) => n.onDim === dia), 'reopened the same');
  const bare = JSON.parse(saved); bare.drawing.notes = []; for (const m of bare.drawing.dims) { delete m.ext1; delete m.ext2; }
  await load(JSON.stringify(bare));
  const plain = await pc(() => JSON.parse(window.partcraft.P.toJSON(window.partcraft.part)).version);
  ok(plain < 255, 'a drawing without these keeps its old version: ' + plain);

  const problems = h.problems.filter((p) => !/status of (429|404)/.test(p)); ok(!problems.length, 'no page errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const a = cliArgs();
  a.out = path.join(TMP, 'shots');
  const h = await startHarness({ ...a, exact: true });
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
