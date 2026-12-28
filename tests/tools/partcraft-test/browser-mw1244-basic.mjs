#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-mw1244-basic.mjs — MW.1244 on /lab/partcraft: basic dimensions (the figure in a box) on a drawing.
 *   tools/gpu-remote/run.sh --session mw1244 --lab -- tools/partcraft-test/browser-mw1244-basic.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
const TMP = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), 'tmp/mw1244');
fs.mkdirSync(TMP, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
const pc = (fn, a) => page.evaluate(fn, a);
const built = async () => { await pc(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await pc(() => window.partcraft.built()); await page.waitForTimeout(200); };
const tool = async (cmd) => { const q = page.locator(`[data-cmd="${cmd}"]`).first(); if (await q.isVisible()) await q.click(); else await pc((c) => document.querySelector(`[data-cmd="${c}"]`).click(), cmd); await page.waitForTimeout(200); };
const h = { statusText: () => pc(() => document.querySelector('[data-status]')?.textContent || '') };
const wait = (ms = 200) => page.waitForTimeout(ms);
const download = async (fn) => { const [d] = await Promise.all([page.waitForEvent('download'), fn()]); const f = path.join(TMP, d.suggestedFilename()); await d.saveAs(f); return f; };
const dr = () => pc(() => window.partcraft.part.drawing || {});
const settled = async () => { await wait(150); await built(); await page.waitForFunction(() => window.partcraft.drawing?.sheet && window.partcraft.drawing.data && !window.partcraft.drawing.pending, null, { timeout: 20000 }); await wait(80); };
const toScreen = (x, y) => pc(([x, y]) => { const g = document.querySelector('[data-sheet] svg g').getScreenCTM(); const p = new DOMPoint(x, y).matrixTransform(g); return [p.x, p.y]; }, [x, y]);
/** Sheet millimetres of a view point. */
const sheetOf = (id, u, v) => pc(([id, u, v]) => { const m = window.partcraft.drawing.sheet.maps[id]; return m ? m.toSheet(u, v) : null; }, [id, u, v]);
const clickSheet = async (x, y) => { const p = await toScreen(x, y); await page.mouse.click(p[0], p[1]); await wait(130); };
const at = async (id, u, v) => { const s = await sheetOf(id, u, v); if (!s) throw new Error('view not on the sheet: ' + id); await clickSheet(s[0], s[1]); };
/** A click beside a view: (u, v) of the view plus (dx, dy) sheet mm. */
const off = async (id, u, v, dx, dy) => { const s = await sheetOf(id, u, v); await clickSheet(s[0] + dx, s[1] + dy); };
const menu = async (cmd) => { await page.click('[data-dims-menu] > summary'); await page.click(`[data-dims-menu] [data-cmd="dr-${cmd}"]`); await wait(180); };
const status = () => h.statusText();
const items = () => pc(() => window.partcraft.drawing.sheet.dims.map((q) => ({ id: q.id, view: q.view, text: q.text, lost: !!q.lost, box: q.box })));
const last = async () => (await items()).at(-1);
const words = () => page.evaluate(() => [...document.querySelectorAll('[data-sheet] svg text')].map((t) => t.textContent));
const panel = (name) => page.locator(`[data-props] [data-dim="${name}"]`).first();
const pick = async (name, value) => { await panel(name).selectOption(value); await settled(); };
const typeIn = async (name, v) => { const i = panel(name); await i.fill(String(v)); await i.press('Enter'); await settled(); };
const press = async (name) => { await panel(name).click(); await settled(); };
const deselect = async () => { if (await page.isVisible('[data-props] [data-dim="done"]')) await press('done'); };
const select = async (id) => { const q = (await items()).find((x) => x.id === id); const p = await toScreen((q.box[0] + q.box[2]) / 2, (q.box[1] + q.box[3]) / 2); await page.mouse.click(p[0], p[1]); await wait(250); };

/** 100 × 50 × 20 plate (width, height and hole positions dimensioned in the sketches) with two counterbored Ø6 holes. */
const plate = (width, name = 'Plate') => pc(([W, name]) => {
  const { P, S } = window.partcraft; const part = P.newPart(name);
  const a = S.newSketch(); const r = S.addRect(a, [0, 0], [W, 50]); const bottom = r.lines[0], right = r.lines[1];
  const idOf = (x) => (typeof x === 'object' ? x.id : x);
  const o = a.entities.find((e) => e.id === a.entities.find((q) => q.id === bottom).p1);
  S.addConstraint(a, 'coincident', [o.id, 'O']); S.addConstraint(a, 'distance', [bottom]); S.addConstraint(a, 'distance', [right]);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a }); const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
  const b = S.newSketch(); const h1 = idOf(S.addPoint(b, 30, 20)), h2 = idOf(S.addPoint(b, W - 30, 20));
  S.addConstraint(b, 'hdistance', ['O', h1]); S.addConstraint(b, 'vdistance', ['O', h1]); S.addConstraint(b, 'hdistance', [h1, h2]);
  const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: b });
  P.addFeature(part, 'hole', { sketch: s2.id, d: 6, through: true, kind: 'cbore', cboreD: 12, cboreDepth: 4 });
  return P.toJSON(part);
}, [width, name]);
const openPart = async (json) => { await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), json); await built(); if ((await page.evaluate(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await wait(300); } };
const enter = async () => { await tool('drawing'); await page.waitForFunction(() => window.partcraft.mode === 'drawing' && window.partcraft.drawing?.sheet, null, { timeout: 20000 }); await settled(); };
const setSheet = async () => { await page.selectOption('[data-props] [data-draw="sheet-size"]', 'a2'); await settled(); await page.selectOption('[data-props] [data-draw="sheet-scale"]', '1'); await settled(); };

const key = async (k) => { await page.keyboard.press(k); await wait(150); };
const shot = async (name) => { const d = TMP; await page.screenshot({ path: path.join(d, name + '.png') }); };

const boxes = () => pc(() => [...document.querySelectorAll('[data-sheet] svg path[data-pen="basic-box"]')].reduce((n, p) => n + (p.getAttribute('d').match(/Z/g) || []).length, 0));
const rows = () => pc(() => window.partcraft.drawing.sheet.dims.map((q) => ({ id: q.id, text: q.text })));
const textOf = async (id) => (await rows()).find((q) => q.id === id)?.text;
const dimOf = async (id) => (await dr()).dims.find((q) => q.id === id);
const choose = async (id) => { await deselect(); await page.locator(`[data-props] [data-dim-row="${id}"] button`).evaluate((b) => b.click()); await wait(200); };
const checked = (name) => page.locator(`[data-props] [data-dim="${name}"] input`).isChecked();
try {
  await openPart(await plate(100));
  await enter();
  await setSheet();
  console.log('\n== 1: a linear 40, then Basic');
  await menu('dimh'); await at('top', 30, 20); await at('top', 70, 20); await off('top', 50, 50, 0, 10); await settled();
  const id = (await last()).id;
  ok(await textOf(id) === '40', 'the dimension reads 40');
  await choose(id);
  await pick('tol', 'sym');
  ok(await textOf(id) === '40 ±0.1' && await boxes() === 0, 'with a tolerance: ' + await textOf(id));
  const labels = await page.locator('[data-props]').innerText();
  ok(/Reference dimension \(in brackets\)/.test(labels) && /Basic dimension \(in a box\)/.test(labels), 'the panel shows both check boxes');
  await press('basic');
  ok(await textOf(id) === '40' && await boxes() === 1 && (await dimOf(id)).tol?.v === 0.1, 'ticked: the figure 40 in one box, the tolerance kept but not drawn');
  ok(await panel('tol').isDisabled() && await panel('tol-v').isDisabled() && await page.locator('[data-props] [data-dim-basic]').isVisible(), 'the tolerance fields are disabled, with a note');
  const geo = () => pc(() => { const p = document.querySelector('[data-sheet] svg path[data-pen="basic-box"]').getBBox(); const t = [...document.querySelectorAll('[data-sheet] svg text')].find((x) => x.textContent === '40'); const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(t.getAttribute('transform')); return { x: p.x, y: p.y, w: p.width, h: p.height, tx: +m[1], ty: +m[2], size: +t.getAttribute('font-size'), tw: t.getComputedTextLength() }; });
  const g = await geo();
  ok(Math.abs(g.tx - g.x - 0.25 * g.size) < 0.02 && Math.abs(g.w - g.tw - 0.5 * g.size) < 0.25 && Math.abs(g.h - 1.22 * g.size) < 0.02, `the box is round the figure: ${g.w.toFixed(2)} x ${g.h.toFixed(2)} mm round ${g.tw.toFixed(2)} mm of text`);
  await shot('basic-40');
  await press('paren');
  ok(!await checked('basic') && await textOf(id) === '(40 ±0.1)' && await boxes() === 0, 'Reference ticked: Basic unticks: ' + await textOf(id));
  await press('basic');
  ok(!await checked('paren') && await checked('basic') && await boxes() === 1, 'Basic ticked: Reference unticks');
  await page.focus('[data-sheet] svg'); await key('Control+z'); await settled();
  ok((await dimOf(id)).paren === true && !(await dimOf(id)).basic && await boxes() === 0, 'one Undo puts both check boxes back');
  await page.focus('[data-sheet] svg'); await key('Control+y'); await settled();
  ok((await dimOf(id)).basic === true && await boxes() === 1, 'Redo boxes it again');
  await choose(id); await typeIn('pre', '2×'); await typeIn('post', 'THRU');
  const w = await words();
  ok(await textOf(id) === '2× 40 THRU' && w.includes('2×') && w.includes('40') && w.includes('THRU'), 'text before and after stay outside the box');

  console.log('\n== 2: aligned, upright, radius, diameter, angle, chain, baseline');
  await menu('dimaligned'); await at('top', 0, 0); await at('top', 70, 20); await at('top', 38, 17); await settled();
  await menu('dimv'); await at('top', 0, 0); await at('top', 30, 20); await off('top', 0, 10, -22, 0); await settled();
  await menu('dimradius'); await at('top', 33, 20); await off('top', 30, 20, 14, 14); await settled();
  await menu('dimdiameter'); await at('top', 76, 20); await off('top', 70, 20, -12, 16); await settled();
  await menu('dimangle'); await at('top', 0, 25); await at('top', 50, 0); await off('top', 0, 0, 16, 16); await settled();
  await menu('dimchain'); await at('top', 0, 50); await at('top', 30, 20); await at('top', 70, 20); await at('top', 100, 50); await off('top', 50, 50, 0, 26); await settled();
  await menu('dimbaseline'); await at('top', 0, 0); await at('top', 30, 20); await at('top', 70, 20); await off('top', 50, 0, 0, -26); await settled();
  const all = await rows();
  ok(all.length >= 11, 'made: ' + all.map((q) => q.text).join(' | '));
  for (const q of all) { if ((await dimOf(q.id)).basic) continue; await choose(q.id); await press('basic'); }
  const n = (await rows()).length;
  const types = [...new Set((await dr()).dims.map((q) => q.type))];
  ok(await boxes() === n && ['h', 'v', 'aligned', 'radius', 'diameter', 'angle'].every((t) => types.includes(t)), `every dimension boxed: ${await boxes()} of ${n} (${types.join(' ')})`);
  const after = (await rows()).map((q) => q.text);
  ok(after.some((t) => /^R/.test(t)) && after.some((t) => /^Ø/.test(t)) && after.some((t) => /°$/.test(t)) && !after.some((t) => /[±(]/.test(t)), 'signs inside, no brackets: ' + after.join(' | '));

  console.log('\n== 3: ordinate');
  await deselect();
  await menu('dimordinate'); await at('top', 0, 0); await at('top', 30, 20); await at('top', 70, 20); await off('top', 50, 50, 0, 40); await settled();
  await key('Escape'); await wait(200);
  let series = (await dr()).ordinates || [];
  if (series.length) {
    await choose(series[0].id);
    await press('basic');
    series = (await dr()).ordinates;
    const m = await pc(() => window.partcraft.drawing.sheet.ordinates[0].numbers.length);
    ok(series[0].basic === true && await boxes() === n + m, `the ordinate check box boxes its ${m} numbers (${await boxes()})`);
  } else ok(false, 'no ordinate series was made');
  await deselect();
  const total = await boxes();
  await shot('basic-all');

  console.log('\n== 4: exports');
  const svg = fs.readFileSync(await download(() => page.click('[data-sheet-format="svg"]')), 'utf8');
  const rings = [...svg.matchAll(/ d="((?:M[^"LZ]+(?:L[^"LZM]+){4}Z)+)"/g)].reduce((k, m) => k + m[1].split('Z').length - 1, 0);
  ok(rings === total, `SVG: ${rings} closed boxes`);
  const dxf = fs.readFileSync(await download(() => page.click('[data-sheet-format="dxf"]')), 'latin1').split(/\r?\n/).map((x) => x.trim());
  let poly = 0;
  for (let i = 0; i + 1 < dxf.length; i += 2) if (dxf[i] === '0' && dxf[i + 1] === 'LWPOLYLINE') { const e = dxf.indexOf('AcDbPolyline', i); if (dxf[e + 2] === '4' && (Number(dxf[e + 4]) & 1)) poly++; }
  ok(poly === total, `DXF: ${poly} closed four-corner polylines`);
  const dwg = fs.statSync(await download(() => page.click('[data-sheet-format="dwg"]')));
  ok(dwg.size > 1000, 'DWG written: ' + dwg.size + ' bytes');
  const pdfFile = await download(() => tool('dr-pdf'));
  const pdf = fs.readFileSync(pdfFile);
  let stream = pdf.toString('latin1');
  for (const m of stream.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) { try { stream += zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1'); } catch { /* not deflated */ } }
  ok((stream.match(/^h$/gm) || []).length === total, `PDF: ${(stream.match(/^h$/gm) || []).length} closed boxes`);

  console.log('\n== 5: save and open again');
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await pc(() => window.partcraft.leaveDrawing());
  await openPart(await plate(100)); await openPart(saved); await enter();
  ok(await boxes() === total && (await dr()).dims.every((q) => q.basic) && (await dr()).ordinates[0].basic === true, 'opened again: the same ' + await boxes() + ' boxes');
  await choose((await rows())[0].id);
  ok(await checked('basic'), 'and the check box is ticked');
  await shot('basic-reopened');
  ok(!problems.length, 'no console errors ' + problems.join(' ; ').slice(0, 300));
} catch (e) { fail++; console.log('  FAIL ' + e.stack); await shot('fail').catch(() => {}); }
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
