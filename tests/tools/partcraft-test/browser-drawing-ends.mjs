#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-drawing-ends.mjs — 0.16 MW.1725 in the lab page https://getcadcraft.com/lab/partcraft (headless Chromium, the
 * shipped mesh kernel): how dimension lines and leaders end, chosen for the drawing, a sheet, and each end of one dimension.
 *   timeout 300 node tools/partcraft-test/browser-drawing-ends.mjs --stage 1   (then 2, then 3: each hands the part file on)
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const TMP = path.join(REPO, 'tmp/mw1725/browser');
fs.mkdirSync(TMP, { recursive: true });

export async function run(h) {
  const { page, ok, pc, built, shot, tool } = h;
  const wait = (ms = 200) => page.waitForTimeout(ms);
  const settled = async () => { await wait(150); await built(); await page.waitForFunction(() => window.partcraft.drawing?.sheet && window.partcraft.drawing.data && !window.partcraft.drawing.pending, null, { timeout: 150000 }); await wait(100); };
  const toScreen = (x, y) => pc(([x, y]) => { const g = document.querySelector('[data-sheet] svg g').getScreenCTM(); const p = new DOMPoint(x, y).matrixTransform(g); return [p.x, p.y]; }, [x, y]);
  const sheetOf = (id, u, v) => pc(([id, u, v]) => window.partcraft.drawing.sheet.maps[id]?.toSheet(u, v) || null, [id, u, v]);
  const clickSheet = async (x, y, mods) => { const p = await toScreen(x, y); if (mods) await page.keyboard.down(mods); await page.mouse.click(p[0], p[1]); if (mods) await page.keyboard.up(mods); await wait(150); };
  const at = async (id, u, v) => { const s = await sheetOf(id, u, v); if (!s) throw new Error('view not on the sheet: ' + id); await clickSheet(s[0], s[1]); };
  const off = async (id, u, v, dx, dy) => { const s = await sheetOf(id, u, v); await clickSheet(s[0] + dx, s[1] + dy); };
  const dimMenu = async (cmd) => { await page.click('[data-dims-menu] > summary'); await page.click(`[data-dims-menu] [data-cmd="dr-${cmd}"]`); await wait(180); };
  const annMenu = async (cmd) => { await page.click('[data-annot-menu] > summary'); await page.click(`[data-annot-menu] [data-cmd="dr-${cmd}"]`); await wait(180); };
  const dr = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.part.drawing || {})));
  const sheet = () => pc(() => { const s = window.partcraft.drawing.sheet; return { id: s.sheetId, dims: s.dims.map((q) => ({ id: q.id, box: q.box, shape: q.shape })), notes: s.notes.map((n) => ({ id: n.id, box: n.box })), items: s.items.map((q) => ({ id: q.id, kind: q.kind, box: q.box })) }; });
  const prop = (name) => page.locator(`[data-props] [data-end="${name}"]`).first();
  const choose = async (name, v) => { await prop(name).selectOption(v); await settled(); };
  const deselect = async () => { if (!(await pc(() => !!(window.partcraft.drawing?.sel || window.partcraft.drawing?.tool || window.partcraft.drawing?.view)))) return; await page.focus('[data-sheet] svg'); await page.keyboard.press('Escape'); await settled(); };
  const mid = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const select = async (id, mods) => { const s = await sheet(); const q = [...s.dims, ...s.items, ...s.notes].find((x) => x.id === id); const c = mid(q.box); await clickSheet(c[0], c[1], mods); await wait(200); };
  const showSheet = async (id) => { await deselect(); await page.selectOption('[data-props] [data-draw="sheet-pick"]', id); await settled(); };
  /** What the composed sheet shown draws as ends: the dimensions of one sheet, worked out again from the model in the page. */
  const ends = () => pc(() => {
    const s = window.partcraft.drawing.sheet;
    const three = s.fills.filter((f) => f.pts.length === 3).length, twelve = s.fills.filter((f) => f.pts.length === 12).length;
    // the dimension pen (0.18) and the leader pen (0.25); a level 3 mm stroke of the leader pen is part of the weld symbol itself
    const segs = s.strokes.filter((q) => (Math.abs(q.width - 0.18) < 1e-9 || Math.abs(q.width - 0.25) < 1e-9) && !q.dash).flatMap((q) => (Math.abs(q.width - 0.25) < 1e-9 ? q.segs.filter((g) => Math.abs(g[1] - g[3]) > 1e-6) : q.segs));
    const len = (g) => Math.hypot(g[2] - g[0], g[3] - g[1]);
    return { arrows: three, dots: twelve, ticks: segs.filter((g) => Math.abs(len(g) - 3) < 1e-6).length, open: segs.filter((g) => Math.abs(len(g) - Math.hypot(3, 0.9)) < 1e-6).length };
  });
  const download = async (format) => {
    await page.click('[data-props] [data-export-sheets-open]');
    await page.waitForSelector('dialog[open] [data-export-sheets="2"]');
    await page.selectOption('dialog[open] [data-export-format]', format);
    const got = page.waitForEvent('download', { timeout: 90000 });
    await page.click('dialog[open] button[data-key="save"]');
    const d = await got, f = path.join(TMP, format + '-' + d.suggestedFilename()); await d.saveAs(f); return f;
  };
  const unzip = (f) => { if (!/\.zip$/i.test(f)) return [f]; const dir = f + '.d'; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); spawnSync('unzip', ['-q', f, '-d', dir]); return fs.readdirSync(dir).sort().map((n) => path.join(dir, n)); };

  const STAGE = Number(process.argv[process.argv.indexOf('--stage') + 1]) || 1;
  const t0 = Date.now(), step = (what) => console.log('\n== ' + what + '  [' + Math.round((Date.now() - t0) / 1000) + ' s]');
  const keepFile = (n) => path.join(TMP, 'stage' + n + '.json');
  const keep = async (n, ids) => fs.writeFileSync(keepFile(n), JSON.stringify({ ids, part: await pc(() => window.partcraft.P.toJSON(window.partcraft.part)) }));
  const load = async (text) => { await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), text); await built(); await tool('drawing'); await page.waitForFunction(() => window.partcraft.mode === 'drawing' && window.partcraft.drawing?.sheet, null, { timeout: 150000 }); await settled(); };
  const quiet = () => { const problems = h.problems.filter((p) => !/status of (429|404)/.test(p)); ok(!problems.length, 'no page errors' + (problems.length ? ': ' + problems.join(' | ') : '')); };

  let lin, ang, rad, leader, s2, d, e;
  page.on('response', (r) => { if (r.status() === 404) console.log('  (404: ' + r.url() + ')'); });
  if (STAGE === 1) {
  const json = await pc(() => {
    const { P, S } = window.partcraft; const part = P.newPart('Plate');
    const a = S.newSketch(); const r = S.addRect(a, [0, 0], [100, 50]);
    const o = a.entities.find((e) => e.id === a.entities.find((q) => q.id === r.lines[0]).p1);
    S.addConstraint(a, 'coincident', [o.id, 'O']); S.addConstraint(a, 'distance', [r.lines[0]]); S.addConstraint(a, 'distance', [r.lines[1]]);
    S.addCircle(a, [30, 20], 6);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: a }); P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    return P.toJSON(part);
  });
  await load(json);
  await page.selectOption('[data-props] [data-draw="sheet-size"]', 'a2'); await settled(); await page.selectOption('[data-props] [data-draw="sheet-scale"]', '1'); await settled();

  step('MW.1725 dimensions and leaders on sheet 1');
  await dimMenu('dim'); await at('top', 0, 0); await at('top', 100, 0); await off('top', 50, 0, 0, -14); await settled();
  await dimMenu('dimangle'); await at('top', 0, 36); await at('top', 70, 0); await off('top', 0, 0, 14, 14); await settled();
  await dimMenu('dimradius'); await at('top', 36, 20); await off('top', 36, 20, 12, 14); await settled();
  await annMenu('leader'); await at('top', 100, 50); await off('top', 100, 50, 25, 20); await settled();
  const d0 = await dr();
  ok(d0.dims.length === 3 && d0.dims.map((m) => m.type).join() === 'h,angle,radius' && d0.items[0].kind === 'leader' && !('head' in d0.items[0]), 'a linear, an angle and a radius dimension and a note leader (no head of its own): ' + d0.dims.map((m) => m.type).join());
  [lin, ang, rad] = d0.dims.map((m) => m.id); leader = d0.items[0].id;
  // a weld symbol and a tolerance frame, so their leaders are there too
  await pc(() => window.partcraft.commit('symbols', () => window.partcraft.part.drawing.notes.push(
    { id: 'g1', kind: 'fcf', view: 'front', at: [80, 20], off: [25, 25], char: 'flatness', dia: false, tol: 0.1, mod: '', datums: [] },
    { id: 'g2', kind: 'weld', view: 'front', at: [20, 0], off: [-30, -30], arrow: { type: 'fillet', size: '3', length: '' }, other: null, around: false, field: false, tail: '' })));
  await settled(); await deselect();
  await page.click('[data-props] [data-draw="sheet-duplicate"]'); await settled();
  d = await dr();
  ok(d.sheets?.length === 1 && d.dims.length === 6, 'sheet 1 copied to a second sheet, with its three dimensions');
  s2 = d.sheets[0].id;
  await keep(1, { lin, ang, rad, leader, s2 });
  quiet();
  return;
  }
  const from = JSON.parse(fs.readFileSync(keepFile(STAGE - 1), 'utf8'));
  ({ lin, ang, rad, leader, s2 } = from.ids);
  await load(from.part);
  if (STAGE === 2) {
  await showSheet('s1');
  const before = await ends();
  ok(before.arrows >= 5 && !before.ticks && !before.dots, 'nothing chosen: arrows (' + JSON.stringify(before) + ')');
  await shot('mw1725-1-arrows');

  step('drawing ends = slash, sheet 2 = dot, one dimension open / none');
  await choose('drawing-dim', 'slash');
  await page.locator('[data-props] [data-dim="overall"] input, [data-props] input[data-dim="overall"]').first().uncheck(); await settled();
  e = await ends();
  ok(e.ticks >= 5 && !e.dots && e.arrows === 3, 'sheet 1: every dimension in slashes; the three leaders still arrows ' + JSON.stringify(e));
  await showSheet(s2);
  e = await ends();
  ok(e.ticks >= 5 && !e.dots, 'sheet 2: slashes too ' + JSON.stringify(e));
  await choose('sheet-dim', 'dot');
  e = await ends();
  ok(e.dots >= 5 && !e.ticks, 'sheet 2 ends dot: dots ' + JSON.stringify(e));
  await shot('mw1725-2-sheet2-dots');
  await showSheet('s1');
  e = await ends();
  const slashes = e.ticks;
  ok(slashes >= 5 && !e.dots, 'sheet 1 keeps slashes ' + JSON.stringify(e));
  await select(lin);
  ok(await prop('end-start').count() === 1 && await prop('end-far').count() === 1 && await prop('end-both').count() === 1, 'the selected dimension has Both ends, Start end, Far end');
  await choose('end-start', 'open'); await choose('end-far', 'none');
  d = await dr();
  const m = d.dims.find((q) => q.id === lin);
  await deselect(); e = await ends();
  ok(m.end1 === 'open' && m.end2 === 'none' && e.ticks === slashes - 2 && e.open === 2, 'one dimension: an open arrow at the start, nothing at the far end, the others unchanged ' + JSON.stringify(e));
  await shot('mw1725-3-one-dim');
  await select(rad);
  ok(await prop('end-one').count() === 1 && await prop('end-start').count() === 0, 'a radius has one End');
  await deselect();
  await select(ang); await select(rad, 'Shift');
  ok(await prop('end-both').count() === 1, 'several dimensions selected: the end choices');
  await choose('end-both', 'dot');
  d = await dr();
  ok(d.dims.find((q) => q.id === ang).end === 'dot' && d.dims.find((q) => q.id === rad).end === 'dot' && d.dims.find((q) => q.id === lin).end1 === 'open', 'both change together, the third stays');
  await page.focus('[data-sheet] svg'); await page.keyboard.press('Control+z'); await settled();
  ok(!('end' in (await dr()).dims.find((q) => q.id === ang)), 'undo takes the ends back');
  await page.focus('[data-sheet] svg'); await page.keyboard.press('Control+y'); await settled();
  ok((await dr()).dims.find((q) => q.id === ang).end === 'dot', 'redo puts them again');
  await page.focus('[data-sheet] svg'); await page.keyboard.press('Control+z'); await settled();

  step('leader ends = dot, one note None');
  await deselect();
  await choose('drawing-leader', 'dot');
  e = await ends();
  ok(e.arrows === 0 && e.dots === 3, 'note, weld and tolerance frame leaders end in dots ' + JSON.stringify(e));
  await select(leader);
  await page.locator('[data-props] [data-item-field="head"]').selectOption('none'); await settled(); await deselect();
  e = await ends();
  ok(e.dots === 2 && e.arrows === 0 && (await dr()).items.find((q) => q.id === leader).head === 'none', 'the note set to None keeps none ' + JSON.stringify(e));
  await select('g1');
  ok(await prop('symbol-leader').count() === 1, 'a selected symbol has Leader ends');
  await choose('symbol-leader', 'slash'); await deselect();
  e = await ends();
  ok(e.dots === 1 && e.ticks === slashes - 2 + 1, 'its own end wins over the drawing ' + JSON.stringify(e));
  await select('g1'); await choose('symbol-leader', ''); await deselect();
  await shot('mw1725-4-leader-dots');
  await showSheet(s2);
  await choose('sheet-leader', 'open');
  e = await ends();
  ok(e.open >= 2, 'sheet 2 can choose its own leader end ' + JSON.stringify(e));
  await choose('sheet-leader', ''); await showSheet('s1');

  await keep(2, { lin, ang, rad, leader, s2, slashes });
  quiet();
  return;
  }
  step('export');
  const svgs = unzip(await download('svg')).map((f) => fs.readFileSync(f, 'utf8'));
  // the dimension pen (0.18) only: ticks are 3 long, the two strokes of an open arrow hypot(3, 0.9); a dot is a filled 12-gon
  const lines = (s) => [...s.matchAll(/<path stroke-width="0\.18"[^>]* d="([^"]*)"/g)].flatMap((p) => [...p[1].matchAll(/M([-\d.]+) ([-\d.]+)L([-\d.]+) ([-\d.]+)/g)].map((q) => Math.hypot(q[3] - q[1], q[4] - q[2])));
  const filled = (s, corners) => [...s.matchAll(/d="(M[^"]*Z)"/g)].filter((q) => (q[1].match(/L/g) || []).length === corners - 1).length;
  const tally = svgs.map((s) => ({ ticks: lines(s).filter((l) => Math.abs(l - 3) < 0.01).length, open: lines(s).filter((l) => Math.abs(l - Math.hypot(3, 0.9)) < 0.01).length, arrows: filled(s, 3), dots: filled(s, 12) }));
  ok(svgs.length === 2 && tally[0].ticks === 3 && tally[0].open === 2 && tally[0].dots === 2 && tally[1].ticks === 0 && tally[1].dots === 8 && tally[0].arrows === 0 && tally[1].arrows === 0, 'SVG of both sheets: sheet 1 slashes, the open arrow and two leader dots; sheet 2 eight dots; no filled arrows ' + JSON.stringify(tally));
  const dxfs = unzip(await download('dxf'));
  ok(dxfs.length === 2 && dxfs.every((f) => fs.statSync(f).size > 2000), 'DXF of both sheets');
  const pdf = await download('pdf');
  ok(fs.statSync(pdf).size > 2000, 'PDF of both sheets');
  spawnSync('pdftoppm', ['-r', '110', '-png', pdf, path.join(TMP, 'page')]);

  step('template, save and reopen');
  await deselect();
  await page.fill('[data-props] [data-template-name]', 'MW1725 ticks');
  await page.click('[data-props] [data-template-save]'); await wait(400);
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  const version = JSON.parse(saved).version;
  ok(version >= 251, 'the saved part says version ' + version);
  await page.click('[data-props] [data-template-new]'); await wait(500);
  if (await page.isVisible('dialog[open]')) { await page.click('dialog[open] button[data-key="ok"], dialog[open] button.is-primary, dialog[open] button[data-key="save"]'); }
  await settled();
  d = await dr();
  ok(d.dimEnd === 'slash' && d.leaderEnd === 'dot' && !d.dims?.length, 'a new drawing from the template: slashes and leader dots (' + d.dimEnd + ', ' + d.leaderEnd + ')');
  await dimMenu('dim'); await at('top', 0, 0); await at('top', 100, 0); await off('top', 50, 0, 0, -14); await settled();
  e = await ends();
  ok(e.ticks >= 2 && e.arrows === 0, 'and its first dimension ends in slashes ' + JSON.stringify(e));
  await pc(() => window.partcraft.leaveDrawing());
  await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), saved); await built();
  await tool('drawing'); await settled();
  d = await dr();
  const s1m = d.dims.find((q) => q.id === lin);
  ok(d.dimEnd === 'slash' && d.leaderEnd === 'dot' && d.sheets[0].dimEnd === 'dot' && s1m.end1 === 'open' && s1m.end2 === 'none' && d.items.find((q) => q.id === leader).head === 'none', 'saved and opened again: every choice is there');
  e = await ends();
  ok(e.open === 2 && e.arrows === 0, 'and drawn the same ' + JSON.stringify(e));
  await shot('mw1725-5-reopened');

  step('a drawing that uses none of this');
  const plain = await pc((t) => { const { P } = window.partcraft; const p = P.readPart(t); p.drawing = { section: null, detail: null, notes: [] }; return JSON.parse(P.toJSON(p)).version; }, saved);
  ok(plain < 251, 'saves with its old version (' + plain + ')');
  quiet();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const a = cliArgs();
  if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1725/shots');
  const h = await startHarness({ ...a, exact: false });
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
