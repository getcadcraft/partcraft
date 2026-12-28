#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-sketch-sysclip.mjs — MW.1322 by real keys and clicks, two pages of one browser (/lab/partcraft and /lab/cadcraft):
 * sketch curves copied into a drawing (millimeters and inches, one undo), a drawing's objects pasted into a sketch (left-out
 * line, one undo), PartCraft's own copy kept when it is the newer, and a browser that refuses the clipboard.
 *   tools/gpu-remote/run.sh --session <name> --lab -- tools/partcraft-test/browser-sketch-sysclip.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
import { quietInit } from './browser-harness.mjs';

const SHOTS = 'tmp/mw1322'; fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra ? ' — ' + extra : '')); } };
const problems = [];
let limited = 0;

const sectionDxf = () => {
  const L = (layer, x0, y0, x1, y1) => [[0, 'LINE'], [8, layer], [10, x0], [20, y0], [11, x1], [21, y1]];
  const ents = [...L('A', 0, 0, 40, 0), ...L('A', 40, 0, 40, 20), ...L('A', 40, 20, 0, 20), ...L('A', 0, 20, 0, 0), ...L('CONSTRUCTION', 0, 0, 40, 20),
    [0, 'CIRCLE'], [8, 'A'], [10, 10], [20, 10], [40, 5], [0, 'ARC'], [8, 'A'], [10, 28], [20, 8], [40, 4], [50, 0], [51, 120]].flat();
  const g = [[0, 'SECTION'], [2, 'HEADER'], [9, '$INSUNITS'], [70, 4], [0, 'ENDSEC'], [0, 'SECTION'], [2, 'ENTITIES']];
  const all = [...g.flat()];
  for (let i = 0; i < ents.length; i++) all.push(ents[i]);
  all.push(0, 'ENDSEC', 0, 'EOF');
  const out = [];
  for (let i = 0; i < all.length; i += 2) out.push(String(all[i]).padStart(3), all[i + 1]);
  return out.join('\n') + '\n';
};

async function context(browser, { grant = true, refuse = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  if (grant) await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  await ctx.addCookies(labCookie());
  await quietInit(ctx);
  await ctx.addInitScript((refuse) => {
    try { localStorage.setItem('cadcraft.tour', 'skipped'); localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-tours', 'off'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-fit', 'never'); localStorage.removeItem('cadcraft.cmdline'); } catch { /* none */ }
    if (refuse && navigator.clipboard) {
      const no = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
      for (const k of ['read', 'readText', 'write', 'writeText']) navigator.clipboard[k] = no;
    }
  }, refuse);
  return ctx;
}
function watch(page) {
  // the sign-in library calls answer 429 when many test runs share one address: noted apart, not this feature's
  page.on('console', (m) => { if (m.type() !== 'error') return; if (/status of 429/.test(m.text()) && /\/api\/(account\/library-session|library\/connect-auto)/.test(m.location()?.url || '')) { limited++; return; } problems.push('console: ' + m.text() + ' ' + (m.location()?.url || '')); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
}
const closeDialogs = (page) => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
async function part(ctx) {
  const page = await ctx.newPage(); watch(page);
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.partcraft && !!window.partcraft.editor && !!window.partcraft.part, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await closeDialogs(page);
  return page;
}
async function cad(ctx) {
  const page = await ctx.newPage(); watch(page);
  await page.goto(BASE + '/lab/cadcraft', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.cadcraft && !!window.cadcraft.commands, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await closeDialogs(page);
  return page;
}
const status = (p) => p.textContent('[data-status]');
const tool = (p, cmd) => p.click(`.pc-tools [data-cmd="${cmd}"]`);
const sketch = (p) => p.evaluate(() => { const c = window.partcraft; return JSON.parse(JSON.stringify(c.part.features.find((f) => f.id === c.editing).sketch)); });
const kinds = (sk) => { const n = {}; for (const e of sk.entities) n[e.type] = (n[e.type] || 0) + 1; return n; };
async function newSketch(p) {
  if ((await p.evaluate(() => window.partcraft.mode)) === 'sketch') await tool(p, 'exit-sketch');
  await p.click('[data-cmd="new"]');
  if (await p.$('dialog[open]')) await p.click('dialog[open] button[data-key="discard"]');
  await p.waitForFunction(() => window.partcraft.part.features.length === 0);
  await p.click('[data-plane="front"]');
  await tool(p, 'sketch');
  await p.waitForFunction(() => window.partcraft.mode === 'sketch');
  await p.evaluate(() => window.partcraft.editor.setView({ cx: 30, cy: 15, s: 6 }));
}
async function skClick(p, xy) {
  const [x, y] = await p.evaluate((xy) => { const e = window.partcraft.editor; const r = e.canvas.getBoundingClientRect(); const [a, b] = e.toScreen(xy); return [r.left + a, r.top + b]; }, xy);
  await p.mouse.move(x - 3, y - 2); await p.mouse.move(x, y); await p.mouse.click(x, y); await p.waitForTimeout(250);
}
/** Ctrl+V in a sketch, wait for the hanging paste (or the refusal line). */
async function pasteKey(p) {
  await p.keyboard.press('Control+v');
  await p.waitForFunction(() => window.partcraft.editor.tool === 'paste' || /Nothing to paste/.test(document.querySelector('[data-status]').textContent), null, { timeout: 8000 }).catch(() => {});
  return p.evaluate(() => window.partcraft.editor.tool);
}
const bounds = (p) => p.evaluate(() => {
  const all = window.cadcraft.doc.all().filter((e) => e.type === 'line' && e.layer !== 'CONSTRUCTION');
  const xs = all.flatMap((e) => [e.x1, e.x2]), ys = all.flatMap((e) => [e.y1, e.y2]);
  return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
});
async function cadPaste(p, x, y) {
  await p.bringToFront();
  await p.evaluate(() => window.cadcraft.host.zoomWindow({ x: -20, y: -20 }, { x: 200, y: 140 }));
  const at = async () => p.evaluate(([x, y]) => { const r = document.querySelector('[data-over]').getBoundingClientRect(); const s = window.cadcraft.view.toScreen(x, y); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
  let q = await at(); await p.mouse.move(q.x - 4, q.y - 3); await p.mouse.move(q.x, q.y); await p.waitForTimeout(200);
  await p.keyboard.press('Control+v');
  await p.waitForFunction(() => window.cadcraft.engine.running === 'PASTECLIP', null, { timeout: 8000 }).catch(() => {});
  q = await at(); await p.mouse.move(q.x, q.y); await p.mouse.click(q.x, q.y); await p.waitForTimeout(600);
}
const cadCount = (p) => p.evaluate(() => window.cadcraft.doc.all().length);

const browser = await launch();
try {
  const ctx = await context(browser);
  const pp = await part(ctx);
  console.log('machine: ' + await machine(pp));

  console.log('== sketch to drawing');
  await pp.setInputFiles('[data-file]', { name: 'plate.dxf', mimeType: 'application/dxf', buffer: Buffer.from(sectionDxf()) });
  await pp.waitForSelector('[data-dxf-import]');
  await pp.click('dialog[open] button[data-key="ok"]');
  await pp.waitForFunction(() => window.partcraft.part.features.length === 1);
  await pp.evaluate(() => window.partcraft.editSketch(window.partcraft.part.features[0].id));
  await pp.waitForFunction(() => window.partcraft.mode === 'sketch');
  const src = await sketch(pp);
  await pp.evaluate(() => window.partcraft.editor.setView({ cx: 30, cy: 15, s: 6 }));
  await pp.keyboard.press('Control+a');
  await pp.keyboard.press('Control+c');
  await pp.waitForTimeout(600);
  console.log('  status: ' + await status(pp));
  const text = await pp.evaluate(() => navigator.clipboard.readText());
  ok(/^\s*0\r?\n\s*SECTION/.test(text) && text.includes('CONSTRUCTION'), 'Copy put DXF text on the system clipboard (' + text.length + ' characters)');

  console.log('== PartCraft\'s own paste is as before');
  ok(await pasteKey(pp) === 'paste', 'Ctrl+V hangs the copy on the pointer');
  console.log('  status: ' + await status(pp));
  await skClick(pp, [60, 30]);
  console.log('  after click: ' + await pp.evaluate(() => window.partcraft.editor.tool) + ' / ' + await status(pp));
  let sk = await sketch(pp);
  ok(sk.entities.filter((e) => e.type === 'line').length === 10 && sk.entities.filter((e) => e.type === 'circle').length === 2, 'the sketch now holds it twice', JSON.stringify(kinds(sk)));
  const pp2 = await part(ctx);
  await newSketch(pp2);
  ok(await pasteKey(pp2) === 'paste', 'another tab: Ctrl+V takes the own copy');
  await skClick(pp2, [30, 10]);
  ok((await sketch(pp2)).entities.filter((e) => e.type !== 'point').length === src.entities.filter((e) => e.type !== 'point').length, 'the same curves arrive in the other tab');
  await pp2.close();

  console.log('== drawing in millimeters');
  const cp = await cad(ctx);
  await cp.evaluate(() => { localStorage.removeItem('cadcraft.clipboard'); localStorage.removeItem('cadcraft.sysclip'); });
  await cp.reload({ waitUntil: 'networkidle' }); await cp.waitForFunction(() => !!window.cadcraft?.commands); await cp.waitForTimeout(800); await closeDialogs(cp);
  await cp.evaluate(() => { const d = window.cadcraft.doc; d.meta.units = 'millimeters'; });
  await cadPaste(cp, 20, 20);
  let ents = await cp.evaluate(() => window.cadcraft.doc.all().map((e) => ({ type: e.type, layer: e.layer, r: e.r })));
  const by = (t, layer) => ents.filter((e) => e.type === t && (e.layer === 'CONSTRUCTION') === !!layer).length;
  ok(by('line') === 4 && by('circle') === 1 && by('arc') === 1 && by('line', true) === 1, 'four lines, a circle, an arc and the construction line on CONSTRUCTION', JSON.stringify(ents));
  let b = await bounds(cp);
  ok(Math.abs(b[0] - 40) < 1e-6 && Math.abs(b[1] - 20) < 1e-6 && Math.abs(ents.find((e) => e.type === 'circle').r - 5) < 1e-9, '40 x 20 with radius 5 (' + b.join(' x ') + ')');
  await cp.screenshot({ path: path.join(SHOTS, 'drawing-mm.png') });
  await cp.keyboard.press('Control+z'); await cp.waitForTimeout(500);
  ok(await cadCount(cp) === 0, 'one undo step takes the paste back');

  console.log('== drawing in inches');
  await cp.evaluate(() => { const d = window.cadcraft.doc; d.meta.units = 'inches'; });
  await cadPaste(cp, 2, 2);
  b = await bounds(cp);
  const r = await cp.evaluate(() => window.cadcraft.doc.all().find((e) => e.type === 'circle')?.r);
  const log = await cp.evaluate(() => [...document.querySelectorAll('[data-history] *, .cc-history *, [data-cmdlog] *')].map((n) => n.textContent).filter((t) => /unit|scal|inch/i.test(t)).slice(-2));
  ok(Math.abs(b[0] - 40 / 25.4) < 1e-6 && Math.abs(r - 5 / 25.4) < 1e-6, 'inches: rescaled to real size (' + b.join(' x ') + ', r ' + r + ')');
  console.log('  drawing said: ' + JSON.stringify(log));

  console.log('== drawing to sketch');
  await cp.evaluate(() => {
    const { doc } = window.cadcraft;
    doc.meta.units = 'millimeters';
    doc.change('mw1322 setup', () => {
      for (const e of doc.all()) doc.remove(e.id);
      doc.add({ type: 'line', x1: 0, y1: 0, x2: 30, y2: 0 });
      doc.add({ type: 'line', x1: 30, y1: 0, x2: 30, y2: 10 });
      doc.add({ type: 'circle', cx: 50, cy: 10, r: 6 });
      doc.add({ type: 'arc', cx: 70, cy: 10, r: 8, a0: 0, a1: Math.PI / 2 });
      doc.add({ type: 'poly', closed: true, pts: [{ x: 0, y: 20, b: 0 }, { x: 20, y: 20, b: 1 }, { x: 20, y: 30, b: 0 }, { x: 0, y: 30, b: 0 }] });
      doc.add({ type: 'text', x: 0, y: 40, h: 4, rot: 0, s: 'note', ha: 'left', va: 'baseline', wf: 1 });
      doc.add({ type: 'dim', kind: 'linear', p1: { x: 0, y: 0 }, p2: { x: 30, y: 0 }, loc: { x: 15, y: -8 }, rot: 0 });
    });
    window.cadcraft.host.systemCopied = null;
    window.cadcraft.host.setSelection(new Set(doc.all().map((e) => e.id)));
  });
  await cp.bringToFront();
  await cp.keyboard.press('Control+c');
  await cp.waitForFunction(() => !!window.cadcraft.host.systemCopied, null, { timeout: 15000 }).catch(() => {});
  await cp.waitForTimeout(500);
  console.log('  drawing wrote: ' + await cp.evaluate(() => JSON.stringify(window.cadcraft.host.systemCopied?.types)));
  console.log('  clipboard reads as: ' + await cp.evaluate(async () => JSON.stringify((await navigator.clipboard.read()).flatMap((i) => i.types))));
  await pp.bringToFront();
  await newSketch(pp);
  ok(await pasteKey(pp) === 'paste', 'Ctrl+V in the sketch hangs the drawing\'s curves on the pointer');
  const hang = await status(pp);
  ok(/2 objects left out \((text, dimension|dimension, text)\)/.test(hang), 'the status line names what was left out: ' + hang);
  await skClick(pp, [20, 15]);
  sk = await sketch(pp);
  const k = kinds(sk);
  ok(k.line === 5 && k.circle === 1 && k.arc === 2, 'lines, circle, arc and the polyline as lines and an arc', JSON.stringify(k));
  ok(k.point === 3 + 1 + 3 + 5, 'ends joined (' + k.point + ' points)');
  const circle = sk.entities.find((e) => e.type === 'circle');
  ok(Math.abs(circle.r - 6) < 1e-9, 'millimeters: radius 6');
  console.log('  after click: ' + await status(pp));
  await pp.screenshot({ path: path.join(SHOTS, 'sketch.png') });
  await pp.keyboard.press('Control+z'); await pp.waitForTimeout(600);
  ok((await sketch(pp)).entities.length === 0, 'one undo step takes the paste back');

  console.log('== the own copy wins when it is the newer');
  await pasteKey(pp); await skClick(pp, [20, 15]);
  await pp.keyboard.press('Control+a'); await pp.keyboard.press('Control+c'); await pp.waitForTimeout(500);
  // now leave only one circle selected and copy it: that is the newest thing
  await pp.evaluate(() => { const c = window.partcraft; const sk = c.part.features.find((f) => f.id === c.editing).sketch; c.editor.sel = new Set([sk.entities.find((e) => e.type === 'circle').id]); });
  await pp.keyboard.press('Control+c'); await pp.waitForTimeout(500);
  const n0 = (await sketch(pp)).entities.filter((e) => e.type !== 'point').length;
  await pasteKey(pp); await skClick(pp, [60, 40]);
  ok((await sketch(pp)).entities.filter((e) => e.type !== 'point').length === n0 + 1, 'Ctrl+V pasted the one circle, not the drawing');
  await cp.bringToFront(); await cp.keyboard.press('Control+c'); await cp.waitForTimeout(1200);
  await pp.bringToFront();
  const n1 = (await sketch(pp)).entities.filter((e) => e.type !== 'point').length;
  await pasteKey(pp); await skClick(pp, [20, 60]);
  ok((await sketch(pp)).entities.filter((e) => e.type !== 'point').length === n1 + 8, 'a newer drawing copy is pasted instead', String((await sketch(pp)).entities.filter((e) => e.type !== 'point').length - n1));
  await ctx.close();

  for (const [name, opts] of [['refused', { grant: true, refuse: true }], ['no permission given', { grant: false }]]) {
    console.log('== clipboard ' + name);
    const c2 = await context(browser, opts);
    const p = await part(c2);
    await newSketch(p);
    await p.keyboard.press('Control+v'); await p.waitForTimeout(700);
    ok(/Nothing to paste/.test(await status(p)) && /Drawings could not be reached/.test(await status(p)), 'nothing copied yet: Ctrl+V says so: ' + await status(p));
    await p.keyboard.press('c'); await skClick(p, [10, 10]); await skClick(p, [16, 10]); await p.keyboard.press('Escape');
    await p.keyboard.press('Control+a'); await p.keyboard.press('Control+c'); await p.waitForTimeout(600);
    console.log('  copy said: ' + await status(p));
    if (opts.refuse) ok(/Drawings could not be reached/.test(await status(p)), 'the copy says drawings could not be reached');
    const n = (await sketch(p)).entities.filter((e) => e.type === 'circle').length;
    ok(n === 1 && await pasteKey(p) === 'paste', 'paste inside PartCraft still works');
    console.log('  paste said: ' + await status(p));
    if (opts.refuse) ok(/Drawings could not be reached/.test(await status(p)), 'the paste says drawings could not be reached');
    await skClick(p, [40, 20]);
    ok((await sketch(p)).entities.filter((e) => e.type === 'circle').length === 2, 'the circle was pasted');
    await c2.close();
  }
  console.log('rate-limited sign-in calls (429): ' + limited);
  console.log('\nproblems: ' + (problems.length ? '\n' + problems.join('\n') : 'none'));
  ok(problems.length === 0, 'no console errors');
} catch (err) {
  ok(false, 'the run stopped: ' + (err && err.stack ? err.stack.split('\n').slice(0, 6).join(' | ') : err));
} finally {
  await browser.close();
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
