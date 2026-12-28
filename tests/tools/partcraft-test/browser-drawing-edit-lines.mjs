#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-drawing-edit-lines.mjs — MW.1765 in the lab: https://getcadcraft.com/lab/partcraft.
 * (a) on both kernels, a block 80 x 40 x 20 with a blind hole, its drawing: Edit lines on the front view (hide the right edge line,
 *     color the bottom line red), on the top view color the hole's rim red; sheet, PDF, SVG, DXF; a deeper extrude: the choices follow;
 *     the hole deleted: listed as lost, Clear lost, undo, Show all, undo, save and reopen; a part without choices keeps its version.
 * (b) a block with rounded long edges: turned freely, Export > Current view as flat lines, DXF with tangent edges off and full,
 *     opened in /lab/cadcraft at true size; the drawing gets no view.
 *   node tools/partcraft-test/browser-drawing-edit-lines.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TMP = path.join(REPO, 'tmp/mw1765/browser'); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const exact = !process.argv.includes('mesh');
const a = cliArgs();
if (!process.argv.includes('--out')) a.out = path.join(REPO, 'tmp/mw1765/shots-' + (exact ? 'exact' : 'mesh'));
const h = await startHarness({ ...a, exact });
const { page, ok, pc, built, shot, tool } = h;
const wait = (ms = 250) => page.waitForTimeout(ms);
const settled = async () => { await wait(200); await page.waitForFunction(() => window.partcraft.drawing?.sheet && !window.partcraft.drawing.pending, null, { timeout: 60000 }); };
const download = async (fn, as) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), fn()]); const f = path.join(TMP, as || d.suggestedFilename()); await d.saveAs(f); return f; };
const propsTab = async () => { await page.evaluate(() => { const b = [...document.querySelectorAll('[id^="pc-tab-"]')].find((x) => /prop/.test(x.id)); b?.click(); }); await wait(150); };
const click = async (sel) => { await page.click('[data-props] ' + sel); await settled(); };
const state = () => pc(() => {
  const st = window.partcraft.drawing, sh = st.sheet;
  const red = sh.strokes.filter((s) => s.color === '#c0161c').flatMap((s) => s.segs);
  const inView = (k, g) => { const m = sh.maps[k]; return [[g[0], g[1]], [g[2], g[3]]].every(([x, y]) => x >= m.x - 0.01 && x <= m.x + m.w + 0.01 && y >= m.y - 0.01 && y <= m.y + m.h + 0.01); };
  const count = (k) => (sh.viewLines[k] || []).reduce((n, q) => n + q.segs.length, 0);
  return { tool: st.tool, red: { front: red.filter((g) => inView('front', g)).length, top: red.filter((g) => inView('top', g)).length }, front: count('front'), top: count('top'),
    lost: Object.fromEntries(Object.entries(sh.lineChoices || {}).map(([k, c]) => [k, c.lost.length])), choices: Object.fromEntries(Object.entries(window.partcraft.part.drawing?.layout || {}).filter(([, l]) => l.lines).map(([k, l]) => [k, l.lines.length])) };
});
/** Screen point of a sheet point, from the paper rectangle on screen. */
const at = (x, y) => pc(([x, y]) => { const r = document.querySelector('.pc-sheet-svg .pc-sheet-paper').getBoundingClientRect(); const sh = window.partcraft.drawing.sheet, k = r.width / sh.w; return [r.left + x * k, r.top + (sh.h - y) * k]; }, [x, y]);
const map = (k) => pc((k) => { const m = window.partcraft.drawing.sheet.maps[k]; return { x: m.x, y: m.y, w: m.w, h: m.h, s: m.s }; }, k);
/** How many line pieces the front view draws along its right edge (the exact kernel draws the front and the back edge both). */
const rightEdge = () => pc(() => { const sh = window.partcraft.drawing.sheet, m = sh.maps.front; return (sh.viewLines.front || []).flatMap((q) => q.segs).filter((g) => Math.abs(g[0] - m.x - m.w) < 1e-6 && Math.abs(g[2] - m.x - m.w) < 1e-6).length; });
const clickSheet = async (x, y) => { const p = await at(x, y); await page.mouse.move(p[0], p[1]); await wait(100); await page.mouse.click(p[0], p[1]); await wait(250); };
const picked = () => pc(() => window.partcraft.drawing.lines?.picked.length);
const editLines = async (view) => { if (await page.locator('[data-props] [data-draw="view-done"]').count()) await click('[data-draw="view-done"]'); await page.locator(`[data-props] [data-view-row="${view}"] button`).last().click(); await settled(); await click('[data-edit-lines]'); };
const call = (name, args = {}) => pc(async ([name, args]) => {
  const C = window.partcraft.control;
  const r = await C.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'mw1765', { name: 'Helper', version: '1' });
  return r.error ? { isError: true, text: r.error.message } : { isError: !!r.result.isError, text: r.result.content.map((c) => c.text).join('\n') };
}, [name, args]);
const fileOf = async (format, as, extra = {}) => { const dl = page.waitForEvent('download', { timeout: 60000 }); const r = await call('drawing_export', { format, ...extra }); if (r.isError) throw new Error(r.text); const f = path.join(TMP, as); await (await dl).saveAs(f); return f; };
const pdfOps = (f) => { const b = fs.readFileSync(f); const s = b.toString('latin1'); let out = s; for (const m of s.matchAll(/stream\r?\n/g)) { const i = m.index + m[0].length, j = s.indexOf('endstream', i); try { out += zlib.inflateSync(b.subarray(i, j)).toString('latin1'); } catch { /* not flate */ } } return out; };
const red242 = (f) => (fs.readFileSync(f, 'latin1').match(/\n\s*62\r?\n\s*242\r?\n/g) || []).length;
const openPart = async (json) => { await pc((t) => window.partcraft.openText(t, 'Bracket.partcraft.json'), json); await built(); await propsTab(); await tool('drawing'); await page.waitForFunction(() => window.partcraft.mode === 'drawing' && window.partcraft.drawing?.sheet, null, { timeout: 90000 }); await settled(); };
const leave = () => pc(() => window.partcraft.leaveDrawing());

try {
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'suggest', 'edit', 'save', 'export'] }));
  console.log(`\n== (a) Edit lines, ${exact ? 'exact' : 'mesh'} kernel`);
  const json = await pc(() => {
    const { P, S } = window.partcraft; const part = P.newPart('Bracket'); const sk = S.newSketch(); S.addRect(sk, [0, 0], [80, 40]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); const e = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    const b = S.newSketch(); S.addPoint(b, 40, 20);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e.id, face: 'end' }, sketch: b });
    P.addFeature(part, 'hole', { sketch: s2.id, d: 10, depth: 8, through: false });
    return P.toJSON(part);
  });
  const v0 = JSON.parse(json).version;
  await openPart(json);
  ok(await pc(() => !!window.partcraft.drawing.sheet.exact) === exact, 'the sheet is made by the ' + (exact ? 'exact' : 'mesh') + ' kernel');
  const before = await state();
  await editLines('front');
  ok((await state()).tool === 'editlines' && await page.locator('[data-props] [data-line-hide]').count() === 1, 'Edit lines is on, with its panel');
  let m = await map('front');
  const p0 = await at(m.x + m.w * 0.3, m.y); await page.mouse.move(...p0); await wait(400);
  ok(await page.locator('.pc-sheet-svg [data-over="hover"]').count() === 1, 'the line under the pointer lights up');
  const edge0 = await rightEdge();
  await clickSheet(m.x + m.w, m.y + m.h * 0.5);
  ok(await picked() === 1, 'a click picks the right edge line');
  await click('[data-line-hide]');
  let s = await state();
  ok(edge0 > 0 && await rightEdge() === 0 && s.front === before.front - edge0 && s.choices.front === 1, `Hide: the right edge line is gone from the front view (${before.front} to ${s.front} pieces)`);
  ok(await page.locator('.pc-sheet-svg [data-over="hidden"]').count() === 1, 'the hidden line is drawn faint while the tool is on');
  await clickSheet(m.x + m.w * 0.3, m.y);
  await click('[data-line-color="red"]');
  s = await state();
  ok(s.red.front >= 1 && s.choices.front === 2, 'Red: the bottom line of the front view is red');
  ok(await page.locator('[data-props] [data-lines-under]').count() === 1, 'lines lying on each other are listed');
  await shot('1-front');
  // a box over the front view picks several lines
  const c0 = await at(m.x - 2, m.y - 2), c1 = await at(m.x + m.w + 2, m.y + m.h + 2);
  await page.mouse.move(...c0); await page.mouse.down(); await page.mouse.move(c1[0], c1[1], { steps: 6 }); await page.mouse.up(); await wait(300);
  const n = await picked();
  ok(n >= 4, 'a box picks several lines (' + n + ')');
  await click('[data-lines-done]');
  ok((await state()).tool === null && await page.locator('.pc-sheet-svg [data-line-over]').count() === 0, 'Done: the marks are gone');
  await editLines('top');
  m = await map('top');
  await clickSheet(m.x + m.w / 2 + 5 * m.s, m.y + m.h / 2);
  ok(await picked() === 1, 'a click picks the hole rim');
  await click('[data-line-color="red"]');
  s = await state();
  ok(s.red.top > 20, 'the whole rim takes the color (' + s.red.top + ' chords)');
  await page.keyboard.press('Escape'); await settled();
  ok((await state()).tool === null, 'Esc ends the tool');
  const done = await state();
  await shot('2-sheet');
  const pdf = pdfOps(await fileOf('pdf', 'choices.pdf')), svg = fs.readFileSync(await fileOf('svg', 'choices.svg'), 'utf8'), dxf = await fileOf('dxf', 'choices.dxf');
  ok(/0?\.75\d* 0?\.08\d* 0?\.10?\d* RG/.test(pdf), 'the PDF strokes in the red');
  ok(svg.includes('#c0161c'), 'the SVG has the red');
  ok(red242(dxf) > 20, 'the DXF has the red lines colored red (ACI 242): ' + red242(dxf));
  // undo is one step per action
  await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press('Control+z'); await settled();
  ok((await state()).red.top === 0, 'Undo takes the last color back');
  await page.keyboard.press('Control+y'); await settled();
  ok((await state()).red.top === done.red.top, 'Redo gives it again');
  // save, reopen
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  ok(JSON.parse(saved).version > v0, `with choices the file takes a new version (${v0} to ${JSON.parse(saved).version})`);
  await leave();
  // a dimension of the model changed: the choices follow
  const deeper = JSON.parse(saved); deeper.features.find((f) => f.type === 'extrude').depth = 32;
  await openPart(JSON.stringify(deeper));
  s = await state(); m = await map('front');
  ok(s.red.front === done.red.front && s.red.top === done.red.top && s.front === done.front && !s.lost.front && !s.lost.top, 'deeper extrude: the choices follow their edges, nothing lost ' + JSON.stringify(s));
  await leave();
  // the feature that made an edge deleted
  const nohole = JSON.parse(saved); nohole.features = nohole.features.filter((f) => f.type !== 'hole' && !(f.type === 'sketch' && f.plane?.kind === 'face'));
  await openPart(JSON.stringify(nohole));
  s = await state();
  ok(s.lost.top === 1 && s.red.top === 0, 'the hole deleted: the rim choice is lost, not moved');
  await editLines('top');
  ok(await page.locator('[data-props] [data-lines-lost="1"]').count() === 1, 'the panel lists the lost choice');
  await shot('3-lost');
  await click('[data-lines-clear-lost]');
  ok(!(await state()).choices.top && await page.locator('[data-props] [data-lines-lost]').count() === 0, 'Clear lost removes it');
  await click('[data-lines-done]');
  await editLines('front');
  const withChoices = (await state()).front;
  await click('[data-lines-show-all]');
  s = await state();
  ok(!s.choices.front && s.red.front === 0 && await rightEdge() > 0 && s.front > withChoices, `Show all brings every line back (${withChoices} to ${s.front})`);
  await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press('Control+z'); await settled();
  ok((await state()).choices.front === 2, 'Undo brings the choices back');
  await page.keyboard.press('Escape'); await leave();
  await openPart(json);
  ok(JSON.parse(await pc(() => window.partcraft.P.toJSON(window.partcraft.part))).version === v0, 'a part without choices keeps its file version');
  await leave();

  console.log('\n== (b) Current view as flat lines');
  const round = await pc(async () => {
    const { P, S } = window.partcraft; const part = P.newPart('Round'); const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 50]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
    await window.partcraft.openText(P.toJSON(part), 'Round.partcraft.json'); await window.partcraft.built();
    const edges = window.partcraft.regen.edges.filter((e) => e.type === 'line' && Math.abs(e.a[1] - 20) < 1e-6 && Math.abs(e.b[1] - 20) < 1e-6 && Math.abs(e.a[0] - e.b[0]) > 50).map((e) => ({ faces: e.faces, at: e.at }));
    P.addFeature(part, 'fillet', { edges, r: 5 });
    return P.toJSON(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Round.partcraft.json'), round); await built(); await wait(600);
  const box = await page.locator('[data-partcraft] canvas').first().boundingBox();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.3); await page.mouse.down({ button: 'middle' }); await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.38, { steps: 8 }); await page.mouse.up({ button: 'middle' }); await wait(500);
  const exportView = async (tangent, format, as) => {
    await page.evaluate(() => { const b = document.querySelector('.pc-tools [data-cmd="export-view-lines"]'); b.click(); });
    await page.waitForSelector('[data-view-lines-form]', { timeout: 20000 });
    await page.selectOption('[data-view-lines="tangent"]', tangent); await page.selectOption('[data-view-lines="format"]', format);
    if (as === 'view-off.dxf') await shot('4-dialog');
    return download(() => page.locator('dialog[open] button:has-text("Save")').click(), as);
  };
  const off = await exportView('off', 'dxf', 'view-off.dxf');
  const full = await exportView('on', 'dxf', 'view-full.dxf');
  const viaTool = await fileOf('dxf', 'view-tool.dxf', { view: 'current' });
  ok(fs.readFileSync(viaTool).equals(fs.readFileSync(off)), 'the assistant\'s drawing_export {view: current} gives the same bytes as tangent off');
  ok(await pc(() => !window.partcraft.part.drawing?.views?.length), 'the drawing has no new view');
  // the true size: the extent of the turned model on the screen's plane, worked out apart from the export
  const want = await pc(async () => {
    const V = await import('/assets/apps/partcraft/dev/vec.js');
    const view = window.partcraft.cubeView();   // the view cube's reading of the camera, in its own Z-up coordinates
    const app = (v) => [v[0], v[2], -v[1]];
    const d = app(view.dir), up = app(view.up), right = V.norm(V.cross(d, up)), e = [0, 0, 0, 0, 0, 0, 0, 0, -d[0], -d[1], -d[2]];
    const P = window.partcraft.regen.mesh.positions; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < P.length; i += 3) { const p = [P[i], P[i + 1], P[i + 2]], x = V.dot(p, right), y = V.dot(p, up); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { w: x1 - x0, h: y1 - y0, dir: [e[8], e[9], e[10]] };
  });
  ok(want.dir.every((v) => Math.abs(v) < 0.999), 'the model is turned freely: ' + want.dir.map((v) => v.toFixed(3)).join(', '));
  await page.goto(h.BASE + '/lab/cadcraft', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.cadcraft, null, { timeout: 30000 });
  const inCad = async (f) => {
    await page.goto(h.BASE + '/lab/cadcraft', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => !!window.cadcraft, null, { timeout: 30000 });
    await pc(() => { const d = document.querySelector('[data-autosave-dialog]'); if (d) { d.close(); d.remove(); } });
    await page.setInputFiles('[data-file]', f);
    await page.waitForFunction(() => [...window.cadcraft.doc.model.values()].length >= 4, null, { timeout: 30000 });
    await wait(800);
    await page.evaluate(() => window.cadcraft.host.zoomExtents?.()); await wait(500);
    return pc(() => {
      const all = [...window.cadcraft.doc.model.values()];
      const pts = all.flatMap((e) => (e.type === 'line' ? [[e.x1, e.y1], [e.x2, e.y2]] : (e.points || e.vertices || e.pts || []).map((p) => (Array.isArray(p) ? p : [p.x, p.y]))));
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      return { n: all.length, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), length: all.reduce((s, e) => s + (e.type === 'line' ? Math.hypot(e.x2 - e.x1, e.y2 - e.y1) : 0), 0) + pts.length * 0, types: [...new Set(all.map((e) => e.type))] };
    });
  };
  const cOff = await inCad(off);
  await shot('5-cadcraft-off');
  const cFull = await inCad(full);
  await shot('6-cadcraft-full');
  ok(Math.abs(cOff.w - want.w) < 0.05 && Math.abs(cOff.h - want.h) < 0.05, `CadCraft opens it at true size: ${cOff.w.toFixed(3)} x ${cOff.h.toFixed(3)}, the model seen so is ${want.w.toFixed(3)} x ${want.h.toFixed(3)}`);
  const size = (f) => fs.statSync(f).size;
  ok(cFull.n > cOff.n && size(full) > size(off), `tangent full adds the lines where the rounds meet the faces: ${cOff.n} objects ${size(off)} B, full ${cFull.n} objects ${size(full)} B`);
  const bad = h.problems.filter((p) => !/status of 429/.test(p));
  ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();
