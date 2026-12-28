#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev fixtures/step/plate.step
// lane: browser
/**
 * browser-drag-wheel.mjs — MW.1307 on the page (/lab/partcraft): while a sketch item, an assembly part, Move body's ring or a rim, bridge or
 * deform marker is held, or a line is being drawn, the mouse wheel adds one step; Esc puts back; one undo step; otherwise the wheel zooms.
 *   tools/gpu-remote/run.sh --session mw1307 --lab -- tools/partcraft-test/browser-drag-wheel.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const out = process.env.CC_OUT || path.join(REPO, 'tmp'); fs.mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) { pass++; console.log('  ok   ' + m + (x ? '  ' + x : '')); } else { fail++; console.log('  FAIL ' + m + (x ? '  ' + x : '')); } };
const near = (a, b, t = 1e-3) => Math.abs(a - b) <= t;

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.off = { ...(p.off || {}), print3d: 'user' }; if (p.on) delete p.on.print3d; localStorage.setItem(k, JSON.stringify(p)); } catch {} });
const page = await ctx.newPage(), problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const built = () => pc(() => window.partcraft.built());
const settle = async () => { await built(); await page.waitForTimeout(250); await built(); };
const wheel = async (n, key) => { if (key) await page.keyboard.down(key); for (let i = 0; i < Math.abs(n); i++) await page.mouse.wheel(0, n > 0 ? -100 : 100); if (key) await page.keyboard.up(key); await page.waitForTimeout(150); };
const press = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(150); };
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7).replace(/_/g, ' ');
const section = async (name, fn) => { if (ONLY && name !== ONLY) return; console.log('\n== ' + name); try { await fn(); } catch (e) { fail++; console.log('  FAIL ' + (e.stack || e)); await page.screenshot({ path: path.join(out, `zz-${name.replace(/\W+/g, '-')}.png`) }).catch(() => {}); await page.mouse.up().catch(() => {}); } };

await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
await built();

// ---------------------------------------------------------------- the sketch
const s2p = (p) => pc((p) => { const e = window.partcraft.editor, [x, y] = e.toScreen(p), r = e.canvas.getBoundingClientRect(); return [r.left + x, r.top + y]; }, p);
const click = async (p) => { const [x, y] = await s2p(p); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(120); };
const sk = () => pc(() => { const e = window.partcraft.editor, sk = e.sk; return { pts: sk.entities.filter((q) => q.type === 'point' && q.id !== 'o').map((q) => ({ id: q.id, x: q.x, y: q.y })), lines: sk.entities.filter((q) => q.type === 'line').map((l) => { const a = sk.entities.find((q) => q.id === l.p1), b = sk.entities.find((q) => q.id === l.p2); return { id: l.id, a: [a.x, a.y], b: [b.x, b.y] }; }), dims: sk.constraints.filter((c) => c.value !== undefined).length, s: e.view.s, cx: e.view.cx, undo: window.partcraft.undoDepth, sel: [...e.sel] }; });
const at = async (id) => { const p = (await sk()).pts.find((q) => q.id === id); return [p.x, p.y]; };
const newSketch = async () => {
  await page.click('[data-cmd="new"]');
  if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  await page.click('[data-plane="front"]');
  await page.evaluate(() => document.querySelector('.pc-tools [data-cmd="sketch"]')?.click());
  await page.waitForFunction(() => window.partcraft.mode === 'sketch', null, { timeout: 15000 });
  await pc(() => window.partcraft.editor.setView({ cx: 30, cy: 15, s: 8 }));
};
const tool = (n) => pc((n) => window.partcraft.editor.setTool(n), n);
const dirty = () => pc(() => { window.partcraft.editor.autoRelations = false; });

await section('sketch point', async () => {
  await newSketch(); await dirty(); await tool('point'); await click([40, 20]); await tool('select');
  const id = (await sk()).pts[0].id;
  let r0 = await sk();
  const [x, y] = await s2p([40, 20]);
  await page.mouse.move(x, y); await page.mouse.down();
  await wheel(1); let p = await at(id), r = await sk();
  ok(near(p[0], 41) && near(p[1], 20), 'held, not moved: a notch up moves it one step along X', JSON.stringify(p));
  ok(r.s === r0.s && r.cx === r0.cx, 'the view did not zoom or pan');
  await wheel(-1); p = await at(id); ok(near(p[0], 40), 'a notch down: back', JSON.stringify(p));
  await wheel(1, 'Shift'); p = await at(id); ok(near(p[0], 50), 'Shift: ten times', JSON.stringify(p));
  await wheel(1, 'Control'); p = await at(id); ok(near(p[0], 50.1), 'Ctrl: a tenth', JSON.stringify(p));
  await page.waitForTimeout(1200);
  ok(await pc(() => !document.querySelector('.cl-foot')), 'no list of things under the pointer opens while held');
  await page.mouse.up(); await page.waitForTimeout(200); r = await sk();
  ok(r.undo === r0.undo + 1, 'release: one undo step', `${r0.undo} -> ${r.undo}`);
  await press('Control+z'); p = await at(id); ok(near(p[0], 40) && near(p[1], 20), 'Undo brings it back', JSON.stringify(p));
  // after a move, the notch goes on along the way it was dragged
  const to = await s2p([40, 25]);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(to[0], to[1], { steps: 5 });
  const before = await at(id); await wheel(2); p = await at(id);
  ok(near(p[0], before[0], 0.05) && near(p[1], before[1] + 2, 0.05), 'dragged up, two notches: two steps further up', `${JSON.stringify(before)} -> ${JSON.stringify(p)}`);
  await page.mouse.move(to[0] + 1, to[1]); await page.mouse.move(to[0], to[1]); p = await at(id);
  ok(near(p[1], before[1] + 2, 0.2), 'moving the pointer keeps the steps', JSON.stringify(p));
  r0 = await sk();
  await press('Escape'); await page.mouse.up(); await page.waitForTimeout(200); p = await at(id); r = await sk();
  ok(near(p[0], 40) && near(p[1], 20) && r.undo === r0.undo - 1, 'Esc: back where it was, no undo step', `${JSON.stringify(p)} undo ${r0.undo} -> ${r.undo}`);
  // nothing held
  r0 = await sk(); await page.mouse.move(x, y); await wheel(1); r = await sk();
  ok(r.s !== r0.s, 'nothing held: the wheel zooms', `${r0.s} -> ${r.s}`);
});

await section('sketch line and selection', async () => {
  await newSketch(); await dirty(); await tool('line'); await click([0, 0]); await click([20, 10]); await press('Escape');
  await click([0, 20]); await click([20, 20]); await press('Escape'); await tool('select');
  let r0 = await sk(); ok(r0.lines.length === 2, 'two lines', JSON.stringify(r0.lines));
  let [x, y] = await s2p([10, 5]);
  await page.mouse.move(x, y); await page.mouse.down(); await wheel(2);
  let r = await sk();
  ok(near(r.lines[0].a[0], 2) && near(r.lines[0].b[0], 22) && near(r.lines[0].b[1], 10), 'a held line: both ends two steps along X', JSON.stringify(r.lines[0]));
  await page.mouse.up(); await page.waitForTimeout(200); r = await sk();
  ok(r.undo === r0.undo + 1, 'one undo step'); await press('Control+z');
  await pc(() => { const e = window.partcraft.editor; e.sel = new Set(e.sk.entities.filter((q) => q.type === 'line').map((q) => q.id)); e.draw(); });
  r0 = await sk(); [x, y] = await s2p([10, 20]);
  await page.mouse.move(x, y); await page.mouse.down(); await wheel(1); r = await sk();
  ok(near(r.lines[0].a[0], r0.lines[0].a[0] + 1) && near(r.lines[1].a[0], r0.lines[1].a[0] + 1), 'two picked lines move together by a step', JSON.stringify(r.lines.map((l) => l.a)));
  await press('Escape'); await page.mouse.up(); await page.waitForTimeout(200); r = await sk();
  ok(near(r.lines[0].a[0], 0) && near(r.lines[1].a[0], 0), 'Esc puts both back');
});

await section('a point that cannot move', async () => {
  await newSketch(); await tool('point'); await click([0, 0]); await tool('select');
  await pc(() => { const e = window.partcraft.editor; e.setTool('point'); }); await click([30, 10]); await tool('select');
  const id = (await sk()).pts.at(-1).id;
  await pc((id) => { const e = window.partcraft.editor; e.sel = new Set([id]); e.addRelation('fix'); e.sel.clear(); e.draw(); }, id);
  const [x, y] = await s2p([30, 10]);
  await page.mouse.move(x, y); await page.mouse.down(); await wheel(3); await page.mouse.up(); await page.waitForTimeout(200);
  const p = await at(id), st = await page.textContent('[data-status]');
  ok(near(p[0], 30) && near(p[1], 10) && !/error|fail|cannot/i.test(st), 'a fixed point stays, no error', JSON.stringify([p, st]));
});

await section('line being drawn', async () => {
  await newSketch(); await dirty(); await tool('line'); await click([0, 0]);
  const [x, y] = await s2p([20, 15]); await page.mouse.move(x, y);
  let r0 = await sk();
  await wheel(1);
  let step = await pc(() => ({ len: window.partcraft.editor.step.wheelLen }));
  ok(step.len > 25 && step.len < 29, 'a notch sets a length one step over the pointer\'s 25', JSON.stringify(step));
  const first = step.len; await wheel(2); step = await pc(() => ({ len: window.partcraft.editor.step.wheelLen }));
  ok(step.len > first, 'more notches: longer', `${first} -> ${step.len}`);
  await wheel(-1); const len = await pc(() => window.partcraft.editor.step.wheelLen);
  ok(len < step.len, 'a notch down: shorter', String(len));
  const r = await sk(); ok(r.s === r0.s, 'the view did not zoom');
  await page.screenshot({ path: path.join(out, 'mw1307-line.png') });
  await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(200);
  const l = (await sk()).lines[0], got = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
  ok(near(got, len, 0.02) && near(l.b[1] / l.b[0], 0.75, 0.02), 'the next click places it at that length, toward the pointer', `${got} wanted ${len}`);
  const after = await sk(); ok(after.dims === 0 && after.undo === r0.undo + 1, 'no dimension added; one undo step');
  await press('Escape'); await tool('select');
  const s1 = (await sk()).s; await page.mouse.move(x, y); await wheel(1); ok((await sk()).s !== s1, 'line ended: the wheel zooms again');
});

// ---------------------------------------------------------------- shared by the MW.1498 sections
const setting = (name, value) => pc(([name, value]) => { const i = document.querySelector(`[data-app-settings] input[name="${name}"]`); i.value = value; i.dispatchEvent(new Event('change', { bubbles: true })); return i.value; }, [name, value]);
const screenOf = (p) => pc((p) => { const v = window.partcraft.view, cam = v.camera; cam.updateMatrixWorld(); const q = cam.position.clone().set(p[0], p[1], p[2]).project(cam), r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
const zoom = () => pc(() => window.partcraft.view.camera.zoom + ',' + window.partcraft.view.camera.position.distanceTo(window.partcraft.view.controls.target).toFixed(3));
const at3 = async (p, steps = 6) => { const [x, y] = await screenOf(p); await page.mouse.move(x, y, { steps }); await page.waitForTimeout(150); };

// ---------------------------------------------------------------- Measure: the line to the pointer (MW.1498)
await section('measure', async () => {
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js');
    window.partcraft.openText(P.toJSON(P.newPart('M')), 'M.partcraft.json'); await window.partcraft.built();
    window.partcraft.host.commit('Shape', () => P.addFeature(window.partcraft.part, 'shape', { kind: 'box', length: 40, width: 40, height: 20 }));
  });
  await settle(); await pc(() => { window.partcraft.view.view('top'); window.partcraft.view.fit(); }); await page.waitForTimeout(900);
  const bb = await pc(() => window.partcraft.regen.stats.bbox);
  const corner = [bb.min[0], bb.max[1], bb.max[2]], on = (d) => [corner[0] + d, corner[1], corner[2]];
  await page.focus('.pc-stage canvas'); await press('m'); await page.waitForSelector('[data-measure]');
  const rubber = () => pc(() => { const e = document.querySelector('[data-measure-rubber]'); return e ? { v: Number(e.dataset.measureRubber), text: e.textContent } : null; });
  let z0 = await zoom(); await at3([(bb.min[0] + bb.max[0]) / 2, bb.max[1], (bb.min[2] + bb.max[2]) / 2]); await wheel(1); await page.waitForTimeout(400);
  ok(z0 !== await zoom() && !(await rubber()), 'no point picked: the wheel zooms, no line');
  await wheel(-1); await page.waitForTimeout(400);
  await at3(corner); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(300);
  await at3(on(23.4));
  let r = await rubber();
  ok(r && Math.abs(r.v - 23.4) < 0.4, 'a corner picked: the line follows the pointer with its length', JSON.stringify(r));
  z0 = await zoom();
  const seen = [];
  for (let i = 0; i < 3; i++) { await wheel(1); seen.push((await rubber()).v); }
  ok(seen.join() === '24,25,26', 'three notches up at step 1: 24, 25, 26', seen.join());
  await wheel(1, 'Shift'); r = await rubber(); ok(r.v === 30, 'Shift: the next multiple of 10, 30', JSON.stringify(r));
  await wheel(-1); r = await rubber(); ok(r.v === 29, 'a notch down: 29', JSON.stringify(r));
  ok(z0 === await zoom(), 'the view scale did not change during the notches');
  await page.screenshot({ path: path.join(out, 'mw1498-measure-line.png') });
  await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(400);
  const card = await page.textContent('[data-measure]');
  ok(/29(\.0+)? mm/.test(card) && !(await rubber()), 'click: the list shows that distance', card.replace(/\s+/g, ' ').slice(0, 220));
  await press('Escape'); await at3(corner); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(300);
  await at3(on(10.2)); await wheel(1); await press('Enter'); await page.waitForTimeout(400);
  ok(/11(\.0+)? mm/.test(await page.textContent('[data-measure]')), 'Enter takes the end too (11 mm)');
  await press('Escape'); await at3(corner); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(300); await at3(on(12));
  await press('Escape'); ok(!(await rubber()), 'Esc drops the line');
  await setting('pcWheelLength', '0.5');
  await at3(corner); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(300); await at3(on(10.2)); await wheel(1); r = await rubber();
  ok(r && r.v === 10.5, 'Length step 0.5 from Settings: 10.5', JSON.stringify(r));
  await setting('pcWheelLength', '');
  await press('Escape'); await press('Escape');
});

// ---------------------------------------------------------------- a reference picture dragged in a sketch (MW.1498)
await section('sketch picture', async () => {
  await newSketch(); await pc(() => window.partcraft.exitSketch()); await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await pc(async () => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#88aacc'; g.fillRect(0, 0, 400, 200); g.fillStyle = '#222'; g.fillRect(20, 20, 80, 40);
    const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
    window.partcraft.refpics.toggle(true); await window.partcraft.refpics.add(new File([blob], 'sheet.png', { type: 'image/png' }));
  });
  await page.click('[data-plane="top"]');
  await page.evaluate(() => document.querySelector('.pc-tools [data-cmd="sketch"]')?.click());
  await page.waitForFunction(() => window.partcraft.mode === 'sketch', null, { timeout: 15000 });
  const one = () => pc(() => { const p = window.partcraft.refpics.pics()[0]; return { cx: p.cx, cy: p.cy, w: p.width, h: p.width * p.ih / p.iw, a: p.angle, undo: window.partcraft.undoDepth }; });
  let p0 = await one();
  await pc((p) => window.partcraft.editor.setView({ cx: p.cx + p.w * 0.3, cy: p.cy, s: 4 }), p0); await tool('select'); await page.waitForTimeout(400);
  const to = async (q, steps = 8) => { const [x, y] = await s2p(q); await page.mouse.move(x, y, { steps }); };
  await to([p0.cx + 7, p0.cy + 3]); await page.mouse.down(); await to([p0.cx + 17, p0.cy + 8]); await page.mouse.up(); await page.waitForTimeout(200);
  let p = await one(); ok(p.cx === p0.cx && p.cy === p0.cy, 'not chosen: a drag over the picture does not move it');
  await page.click('[data-refpic="choose"]'); await page.waitForTimeout(250);
  await to([p0.cx + 7, p0.cy + 3]); await page.mouse.down(); await to([p0.cx + 19, p0.cy + 8]); await page.mouse.up(); await page.waitForTimeout(250);
  p = await one(); ok(near(p.cx - p0.cx, 12, 0.3) && near(p.cy - p0.cy, 5, 0.3) && p.undo === p0.undo + 1, 'drag by (12, 5): its place reads that, one undo step', JSON.stringify([p0, p]));
  await press('Control+z'); p = await one(); ok(near(p.cx, p0.cx) && near(p.cy, p0.cy), 'Undo');
  await to([p0.cx + 7, p0.cy + 3]); await page.mouse.down(); await to([p0.cx + 19, p0.cy + 8]); const s0 = await pc(() => window.partcraft.editor.view.s); await wheel(2); await page.mouse.up(); await page.waitForTimeout(250);
  p = await one(); const moved = Math.hypot(p.cx - p0.cx, p.cy - p0.cy);
  ok(moved > 13.15 && near((p.cy - p0.cy) / (p.cx - p0.cx), 5 / 12, 0.03) && s0 === await pc(() => window.partcraft.editor.view.s), 'two notches during the drag: two steps further along the heading, no zoom', `${moved.toFixed(3)} mm from 13`);
  const stepSeen = (moved - 13) / 2; ok([0.1, 0.5, 1, 2, 5, 10].some((s) => Math.abs(stepSeen - s) < 0.2), 'each notch is one length step', stepSeen.toFixed(3));
  await press('Control+z'); p0 = await one();
  const corner = [p0.cx + p0.w / 2, p0.cy + p0.h / 2];
  await to(corner, 3); await page.mouse.down(); await to([corner[0] + 20, corner[1] + 10]); await page.mouse.up(); await page.waitForTimeout(250);
  p = await one(); ok(near(p.w - p0.w, 20, 0.6) && near(p.h / p.w, p0.h / p0.w, 1e-6) && near(p.cx - p.w / 2, p0.cx - p0.w / 2, 1e-6) && near(p.cy - p.h / 2, p0.cy - p0.h / 2, 1e-6) && p.undo === p0.undo + 1, 'corner drag: wider, same ratio, the opposite corner stays, one undo', JSON.stringify([p0, p]));
  await press('Control+z');
  await setting('pcWheelLength', '0.5');
  await to(corner, 3); await page.mouse.down(); await wheel(2); await page.mouse.up(); await page.waitForTimeout(250);
  p = await one(); ok(near(p.w, p0.w + 1, 1e-4), 'two notches at a corner with step 0.5: 1 mm wider', `${p0.w} -> ${p.w}`);
  await press('Control+z');
  await setting('pcWheelLength', ''); await setting('pcWheelAngle', '5');
  const top = await s2p([p0.cx, p0.cy + p0.h / 2]);
  await page.mouse.move(top[0], top[1] - 26); await page.mouse.down(); await wheel(2); await page.screenshot({ path: path.join(out, 'mw1498-picture.png') }); await page.mouse.up(); await page.waitForTimeout(250);
  p = await one(); ok(near(p.a - p0.a, 10, 1e-4) && p.undo === p0.undo + 1, 'turn grip, two notches: twice the angle step, one undo', String(p.a));
  await press('Control+z'); p = await one(); ok(p.a === p0.a, 'Undo the turn');
  await page.mouse.move(top[0], top[1] - 26); await page.mouse.down(); await page.mouse.move(top[0] + 60, top[1] - 10, { steps: 6 }); await press('Escape'); await page.mouse.up(); await page.waitForTimeout(200);
  p = await one(); ok(p.a === p0.a && p.undo === p0.undo, 'Esc during a drag: nothing changed');
  await setting('pcWheelAngle', '1');
  await page.click('[data-refpic="lock"]'); await page.waitForTimeout(200);
  await to([p0.cx + 7, p0.cy + 3]); await page.mouse.down(); await to([p0.cx + 19, p0.cy + 8]); await page.mouse.up(); await page.waitForTimeout(200);
  p = await one(); ok(p.cx === p0.cx, 'a locked picture does not drag');
  await pc(() => window.partcraft.exitSketch()); await page.waitForTimeout(200);
  await pc(() => window.partcraft.refpics.toggle(false));
});

// ---------------------------------------------------------------- Move body's turn ring
await section('move body ring', async () => {
  // bodies need the Exact Solids add-on
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen && window.ccExactSolids && window.ccExactSolids.on, null, { timeout: 90000 });
  await pc(() => window.partcraft.exactReady()); await built();
  const fid = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js');
    window.partcraft.openText(P.toJSON(P.newPart('R')), 'R.partcraft.json'); await window.partcraft.built();
    window.partcraft.host.commit('Shape', () => P.addFeature(window.partcraft.part, 'shape', { kind: 'box', length: 40, width: 20, height: 10 }));
    await window.partcraft.built();
    return true;
  });
  await settle();
  const mid = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'); let f;
    const box = window.partcraft.part.features.at(-1).id;
    window.partcraft.host.commit('Move', () => { f = P.addFeature(window.partcraft.part, 'movebody', { bodies: [window.partcraft.regen.faceBody?.[0] || box], mode: 'rotate', axis: { kind: 'world', axis: 'z' }, angle: 0 }); });
    return f.id;
  });
  await settle(); await page.click(`.pc-tree [data-id="${mid}"]`); await settle();
  await page.waitForFunction(() => window.partcraft.view.overlays.get('movebody-ring'), null, { timeout: 15000 });
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(600);
  let hit = null;
  const size = await pc(() => window.partcraft.view.size);
  const pts = await pc((size) => { const v = window.partcraft.view, V = v.camera.position.constructor, o = v.overlays.get('movebody-ring').userData.proxy, r = v.canvas.getBoundingClientRect(), c = o.position; v.camera.updateMatrixWorld(true); const res = []; for (let f = 0.15; f <= 0.9; f += 0.03) for (let th = 0; th < 6.28; th += 0.35) { const q = o.localToWorld(new V(Math.cos(th) * size * f, Math.sin(th) * size * f, 0)); const s = q.project(v.camera); res.push([r.left + (s.x + 1) / 2 * r.width, r.top + (1 - s.y) / 2 * r.height]); } return res; }, size);
  for (const [x, y] of pts) { await page.mouse.move(x, y); if (await pc(() => window.partcraft.view.overlays.get('movebody-ring')?.controls?.axis === 'Z')) { hit = [x, y]; break; } }
  ok(!!hit, 'the pointer finds the ring');
  if (!hit) return;
  const last = () => pc(() => ({ angle: window.partcraft.part.features.at(-1).angle, undo: window.partcraft.undoDepth, box: [...document.querySelectorAll('[data-props] input')].find((i) => i.closest('div,label')?.textContent?.includes('Angle'))?.value, d: window.partcraft.view.camera.position.distanceTo(window.partcraft.view.controls.target), z: window.partcraft.view.camera.zoom }));
  const r0 = await last();
  await page.mouse.move(hit[0], hit[1]); await page.mouse.down(); await wheel(3);
  let r = await last();
  ok(r.box === '3' && r.d === r0.d && r.z === r0.z, 'ring held: three notches are 3 degrees, the view did not zoom', JSON.stringify(r));
  await wheel(1, 'Shift'); r = await last(); ok(r.box === '13', 'Shift: ten degrees', r.box);
  await page.waitForTimeout(1000); ok(await pc(() => !document.querySelector('.cl-foot')), 'no list opens');
  await page.mouse.up(); await settle(); r = await last();
  ok(r.angle === 13 && r.undo === r0.undo + 1, 'release: 13 degrees, one undo step', JSON.stringify(r));
  await press('Control+z'); await settle(); r = await last(); ok(r.angle === 0, 'Undo', String(r.angle));
  await pc(() => window.partcraft.view.render());
  await page.mouse.move(hit[0], hit[1]); await page.mouse.down(); await wheel(2); await press('Escape'); await page.mouse.up(); await settle(); r = await last();
  ok(r.angle === 0 && r.undo === r0.undo, 'Esc: nothing changed', JSON.stringify(r));
});

// ---------------------------------------------------------------- a body dragged freely (MW.1498)
await section('move body drag', async () => {
  const two = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Two');
    for (const [a, b, d, op] of [[[0, 0], [20, 10], 8, null], [[40, 30], [70, 60], 15, 'new']]) {
      const s = S.newSketch(); S.addRect(s, a, b);
      const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s });
      P.addFeature(part, 'extrude', { sketch: sk.id, depth: d, ...(op ? { op } : {}) });
    }
    return P.toJSON(part);
  });
  await pc(async (t) => { window.partcraft.openText(t, 'Two.partcraft.json'); await window.partcraft.built(); }, two);
  await settle();
  const boxes = () => pc(() => (window.partcraft.regen.bodies || []).map((b) => ({ id: b.id, min: b.bbox.min, max: b.bbox.max })));
  const b0 = await boxes();
  const fid = await pc(async (id) => { const P = await import('/assets/apps/partcraft/dev/part.js'); let f; window.partcraft.host.commit('Move', () => { f = P.addFeature(window.partcraft.part, 'movebody', { bodies: [id] }); }); return f.id; }, b0[0].id);
  await settle(); await page.click(`.pc-tree [data-id="${fid}"]`); await settle();
  await pc(() => { window.partcraft.view.view('front'); window.partcraft.view.fit(); }); await page.waitForTimeout(1000);
  const step = () => pc(() => { const f = window.partcraft.part.features.at(-1); return { mode: f.mode, d: [f.dx, f.dy, f.dz], off: f.offset || null, from: f.from?.kind || null, undo: window.partcraft.undoDepth }; });
  const moved = async () => { const b = await boxes(); return { a: b[0].min.map((v, k) => Number((v - b0[0].min[k]).toFixed(3))), b: b[1].min.map((v, k) => Number((v - b0[1].min[k]).toFixed(3))) }; };
  const grab = [5, 2.7, 8];
  const drag = async (from, to) => { await at3(from, 2); await page.mouse.down(); await at3(to, 8); };
  let r0 = await step();
  await drag(grab, [17, 7.7, 8]);
  ok(await pc(() => !!window.partcraft.view.overlays.get('movebody-snap-preview')), 'a ghost follows the pointer');
  await page.screenshot({ path: path.join(out, 'mw1498-body-drag.png') });
  await page.mouse.up(); await settle();
  let r = await step(), m = await moved();
  ok(r.mode === 'translate' && near(r.d[0], 12, 0.3) && near(r.d[1], 5, 0.3) && near(r.d[2], 0) && r.undo === r0.undo + 1, 'free drag: the step holds the offset, one undo step', JSON.stringify(r));
  ok(near(m.a[0], r.d[0], 1e-3) && near(m.a[1], r.d[1], 1e-3) && m.b.every((v) => v === 0), 'the box moved by it, the other body did not move', JSON.stringify(m));
  await press('Control+z'); await settle(); r = await step(); ok(r.d.every((v) => v === 0), 'Undo');
  await press('Control+y'); await settle(); r = await step(); ok(near(r.d[0], 12, 0.3), 'Redo', JSON.stringify(r.d));
  await press('Control+z'); await settle();
  await page.click(`.pc-tree [data-id="${fid}"]`).catch(() => {}); await settle();
  const z0 = await zoom();
  await drag(grab, [15, 2.7, 8]); await wheel(3); await page.mouse.up(); await settle();
  r = await step(); ok(r.d[0] === 13 && near(r.d[1], 0, 0.3) && z0 === await zoom(), 'from 10 three notches: 13 along the heading, no zoom', JSON.stringify(r.d));
  await press('Control+z'); await settle();
  await setting('pcWheelLength', '0.5');
  await drag(grab, [15, 2.7, 8]); await wheel(2); await page.mouse.up(); await settle();
  r = await step(); ok(near(Math.hypot(...r.d), 11, 1e-3), 'Length step 0.5: two notches from 10 give 11', JSON.stringify(r.d));
  await setting('pcWheelLength', '');
  await press('Control+z'); await settle();
  await drag(grab, [15, 2.7, 8]); await press('Escape'); await page.mouse.up(); await settle(); r = await step();
  ok(r.d.every((v) => v === 0) && r.undo === r0.undo, 'Esc during the drag: nothing changed', JSON.stringify(r));
  // onto the other body's snap mark: mates as a mark drag does
  await drag(grab, [55, 45, 15]); await page.mouse.up(); await settle(); r = await step(); m = await moved();
  ok((r.mode === 'align' || r.mode === 'points') && r.from === 'mark' && !r.off, 'let go on a snap mark of the other body: it mates', JSON.stringify([r, m]));
  await press('Control+z'); await settle();
  // a move that is not a plain distance keeps the drag in Offset X, Y, Z
  await pc((id) => window.partcraft.host.commit('Turn', () => { const f = window.partcraft.part.features.find((x) => x.id === id); f.mode = 'rotate'; f.axis = { kind: 'world', axis: 'z' }; f.angle = 0; }), fid);
  await settle(); await page.click(`.pc-tree [data-id="${fid}"]`).catch(() => {}); await settle();
  await drag(grab, [13, 6.7, 8]); await page.mouse.up(); await settle(); r = await step(); m = await moved();
  ok(r.mode === 'rotate' && r.off && near(r.off[0], 8, 0.3) && near(r.off[1], 4, 0.3) && near(m.a[0], r.off[0], 1e-3), 'turn step: the drag goes to the offset and the body moves by it', JSON.stringify([r, m]));
  const inputs = () => page.locator('[data-props] label', { hasText: 'Offset Z' }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::input[1]');
  await inputs().fill('3'); await inputs().press('Enter'); await settle(); r = await step(); m = await moved();
  ok(r.off?.[2] === 3 && near(m.a[2], 3, 1e-3), 'a typed offset moves it', JSON.stringify([r.off, m.a]));
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await pc(async (t) => { window.partcraft.openText(t, 'Again.partcraft.json'); await window.partcraft.built(); }, saved); await settle(); r = await step(); m = await moved();
  ok(JSON.parse(saved).version === 208 && r.off?.[2] === 3 && near(m.a[2], 3, 1e-3), 'saved (version 208) and opened again keeps it', JSON.stringify(r));
});

// back to the default kernel for the rest
await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); if (p.on) delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); });
await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 90000 });
await built();

// ---------------------------------------------------------------- an assembly part, a planar slide
const I18N = await import(pathToFileURL(DEV + 'i18n.js').href);
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const A = await import(pathToFileURL(DEV + 'assembly.js').href), P = await import(pathToFileURL(DEV + 'part.js').href), S = await import(pathToFileURL(DEV + 'sketch.js').href);
const bar = (name, ats) => {
  const part = P.newPart(name), s0 = S.newSketch(); S.addRect(s0, [Math.min(...ats) - 8, -8], [Math.max(...ats) + 8, 8]);
  const a = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s0 }), e = P.addFeature(part, 'extrude', { sketch: a.id, depth: 5 });
  const hk = S.newSketch(); for (const x of ats) S.addPoint(hk, x, 0);
  const b = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e.id, face: 'end' }, sketch: hk }), h = P.addFeature(part, 'hole', { sketch: b.id, kind: 'simple', d: 4, depth: 5, through: true });
  return { part, e: e.id, h: h.id };
};
const top = (b, inst, k) => ({ inst, plane: { kind: 'face', feature: b.e, face: 'end' }, axis: { feature: b.h, index: k } });
const bottom = (b, inst, k) => ({ inst, plane: { kind: 'face', feature: b.e, face: 'start' }, axis: { feature: b.h, index: k } });
const arm = (lim) => {
  const asm = A.newAssembly('Arm'), base = bar('Base', [0]), ib = A.insertPart(asm, base.part);
  let prev = { b: base, i: ib, k: 0 }; const links = [], joints = [];
  [40].forEach((l, n) => { const b = bar('Link' + n, [0, l]), i = A.insertPart(asm, b.part), j = A.addJoint(asm, 'revolute', top(prev.b, prev.i.id, prev.k), bottom(b, i.id, 0), { angle: 30 }); j.limits = lim; links.push(i); joints.push(j); });
  return { asm, links, joints };
};
const flat = () => {
  const asm = A.newAssembly('Flat'), pl = bar('Plate', [0, 60]), ip = A.insertPart(asm, pl.part), bl = bar('Block', [0]), ib = A.insertPart(asm, bl.part);
  A.addJoint(asm, 'planar', { inst: ip.id, plane: { kind: 'face', feature: pl.e, face: 'end' } }, { inst: ib.id, plane: { kind: 'face', feature: bl.e, face: 'start' } });
  return { asm, block: ib };
};
const open = async (asm) => { await pc((t) => window.partcraft.openText(t, 'wheel.partcraft-asm.json'), A.toJSON(asm)); await page.waitForFunction(() => window.partcraft.mode === 'assembly'); await pc(() => window.partcraft.asmBuilt()); await pc(() => { const v = window.partcraft.view, V = v.camera.position.constructor; v.lookAlong(new V(0, 0, 1), new V(0, 1, 0)); v.camera.updateMatrixWorld(true); }); await page.waitForTimeout(500); };
const world = (id, local) => pc(({ id, local }) => { const m = window.partcraft.asmPlace.world.get(id); return [0, 1, 2].map((k) => m[k] * local[0] + m[4 + k] * local[1] + m[8 + k] * local[2] + m[12 + k]); }, { id, local });
const screen = (p) => pc((p) => { const v = window.partcraft.view; v.camera.updateMatrixWorld(true); const q = new v.camera.position.constructor(...p).project(v.camera), r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
const view = () => pc(() => [window.partcraft.view.camera.zoom.toFixed(4), window.partcraft.view.camera.position.distanceTo(window.partcraft.view.controls.target).toFixed(3)].join());
const hist = () => pc(() => window.partcraft.asmHist.undoStack.length);
const angle = () => pc(() => window.partcraft.asm.joints[0].angle);

await section('assembly drag', async () => {
  const a = arm({ min: -180, max: 180 }), tip = a.links[0];
  await open(a.asm); await page.click(`[data-inst="${tip.id}"]`); await pc(() => window.partcraft.asmBuilt());
  const local = [25, 0, 5], s0 = await screen(await world(tip.id, local));
  const h0 = await hist(), z0 = await view(), a0 = await angle();
  await page.mouse.move(s0[0], s0[1]); await page.mouse.down(); await wheel(1); await pc(() => window.partcraft.asmBuilt());
  const a1 = await angle(), p1 = await world(tip.id, local);
  ok(Math.abs(a1 - a0) > 0.2 && await view() === z0, 'a part held: a notch moves it (a joint turns), the view did not zoom', `${a0} -> ${a1}`);
  await wheel(3, 'Shift'); const a2 = await angle(); ok(Math.abs(a2 - a1) > Math.abs(a1 - a0), 'Shift notches move further', `${a1} -> ${a2}`);
  await page.mouse.up(); await page.waitForTimeout(300); await pc(() => window.partcraft.asmBuilt());
  ok(await hist() === h0 + 1, 'release: one undo step', `${h0} -> ${await hist()}`);
  ok(await pc(() => window.partcraft.asmSel?.kind === 'inst'), 'the part stays picked');
  await pc(() => window.partcraft.undoRedo(true)); await pc(() => window.partcraft.asmBuilt()); ok(near(await angle(), a0, 1e-6), 'Undo puts the pose back');
  await page.click(`[data-inst="${tip.id}"]`);
  const s1 = await screen(await world(tip.id, local));
  await page.mouse.move(s1[0], s1[1]); await page.mouse.down(); await wheel(2); await press('Escape'); await page.mouse.up(); await page.waitForTimeout(300); await pc(() => window.partcraft.asmBuilt());
  ok(near(await angle(), a0, 1e-6) && await hist() === h0, 'Esc: back, no undo step', `${await angle()} ${await hist()}`);
  const c2 = await pc(() => { const r = window.partcraft.view.canvas.getBoundingClientRect(); return [r.left + r.width * 0.5, r.top + r.height * 0.8]; });
  const z2 = await view(); await page.mouse.move(c2[0], c2[1]); await wheel(1); await page.waitForTimeout(400); ok(await view() !== z2, 'nothing held: the wheel zooms');
  // limits
  const b = arm({ min: 25, max: 35 }); await open(b.asm); await page.click(`[data-inst="${b.links[0].id}"]`); await pc(() => window.partcraft.asmBuilt());
  const s2 = await screen(await world(b.links[0].id, local));
  await page.mouse.move(s2[0], s2[1]); await page.mouse.down();
  await wheel(6, 'Shift'); const hi = await angle(); await wheel(1, 'Shift'); const hi2 = await angle(); await wheel(-6, 'Shift'); const lo = await angle();
  ok(hi >= 25 - 1e-6 && hi <= 35 + 1e-6 && near(hi2, hi, 0.05) && lo >= 25 - 1e-6 && lo <= 35 + 1e-6, 'steps stop at the joint limits', JSON.stringify([hi, hi2, lo]));
  await page.mouse.up(); await page.waitForTimeout(300);
});

await section('planar slide', async () => {
  const f = flat(); await open(f.asm); await page.click(`[data-inst="${f.block.id}"]`); await pc(() => window.partcraft.asmBuilt());
  const j = () => pc(() => { const q = window.partcraft.asm.joints[0]; return [q.dx || 0, q.dy || 0]; });
  const s0 = await screen(await world(f.block.id, [3, 3, 5])), h0 = await hist(), z0 = await view(), j0 = await j();
  await page.mouse.move(s0[0], s0[1]); await page.mouse.down(); await wheel(2);
  const j1 = await j(); ok(Math.hypot(j1[0] - j0[0], j1[1] - j0[1]) > 0.5 && await view() === z0, 'a slid part held: two notches move it', JSON.stringify([j0, j1]));
  await page.mouse.up(); await page.waitForTimeout(300); ok(await hist() === h0 + 1, 'one undo step');
  await pc(() => window.partcraft.undoRedo(true)); await pc(() => window.partcraft.asmBuilt());
  await page.click(`[data-inst="${f.block.id}"]`); const s1 = await screen(await world(f.block.id, [3, 3, 5]));
  await page.mouse.move(s1[0], s1[1]); await page.mouse.down(); await wheel(2); await press('Escape'); await page.mouse.up(); await page.waitForTimeout(300);
  ok(JSON.stringify(await j()) === JSON.stringify(j0) && await hist() === h0, 'Esc: back', JSON.stringify(await j()));
});

// ---------------------------------------------------------------- Deform, Cutter and rim markers
const feat = (i = -1) => pc((i) => JSON.parse(JSON.stringify(window.partcraft.part.features.at(i))), i);
const fresh = async () => { await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); window.partcraft.openText(P.toJSON(P.newPart('F')), 'F.partcraft.json'); await window.partcraft.built(); }); await settle(); };
const iso = async () => { await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(500); };
const menu = async (c) => { await page.click('.pc-tools [data-features-menu] summary'); await page.click(`.pc-tools [data-features-menu] [data-cmd="${c}"]`); await settle(); };
const depth = () => pc(() => window.partcraft.undoDepth);

await section('deform markers', async () => {
  await fresh();
  await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); window.partcraft.host.commit('Shape', () => P.addFeature(window.partcraft.part, 'shape', { kind: 'box', length: 10, width: 10, height: 100 })); });
  await settle(); await iso(); await menu('deform'); await iso();
  for (const [key, want] of [['amount', 3], ['lo', null]]) {
    const at0 = await pc((k) => window.partcraft.deformHandles.screenOf(k), key);
    ok(!!at0, key + ' marker is there'); if (!at0) continue;
    const f0 = await feat(), d0 = await depth(), z0 = await view();
    await page.mouse.move(at0[0], at0[1]); await page.mouse.down(); await wheel(3); await settle();
    const f1 = await feat();
    ok(f1[key] > f0[key] && (want === null || near(f1[key] - f0[key], want)) && await view() === z0, `${key} held: three notches`, `${f0[key]} -> ${f1[key]}`);
    await page.mouse.up(); await settle();
    ok(await depth() === d0 + 1 && (await feat())[key] === f1[key], 'release: one undo step', `${d0} -> ${await depth()}`);
    await press('Control+z'); await settle(); ok((await feat())[key] === f0[key], 'Undo');
    const at1 = await pc((k) => window.partcraft.deformHandles.screenOf(k), key);
    await page.mouse.move(at1[0], at1[1]); await page.mouse.down(); await wheel(2); await press('Escape'); await page.mouse.up(); await settle();
    ok((await feat())[key] === f0[key] && await depth() === d0, 'Esc: back');
  }
});

await section('cutter bridge marker', async () => {
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Outline'), sk = S.newSketch(); S.addCircle(sk, [0, 0], 30); S.addCircle(sk, [-10, 8], 5); S.addCircle(sk, [10, 8], 5);
    P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    window.partcraft.openText(P.toJSON(part), 'Outline.partcraft.json'); await window.partcraft.built();
  });
  await settle(); await menu('cutter');
  await pc(() => { const c = window.partcraft.cutterHandles.now(); const nr = c.info.innerLoops[0][0]; window.partcraft.host.commit('b', () => c.f.bridges.at.push([nr[0], nr[1]])); });
  await settle();
  await pc(() => { const c = window.partcraft.cutterHandles.now(), v = window.partcraft.view, V = v.camera.position.constructor; v.lookAlong(new V(...c.frame.n).multiplyScalar(-1), new V(...c.frame.y)); }); await page.waitForTimeout(500);
  await pc(() => window.partcraft.cutterHandles.sync());
  const spot = () => pc(() => { const h = window.partcraft.cutterHandles, c = h.now(), m = c.info.marks.find((q) => q.hand === 0); return m ? h.screen(h.world(c, m.p)) : null; });
  const at0 = await spot(); ok(!!at0, 'the hand-placed marker is there'); if (!at0) return;
  const br = () => pc(() => window.partcraft.part.features.find((f) => f.type === 'cutter').bridges.at[0]);
  const b0 = await br(), d0 = await depth(), z0 = await view();
  await page.mouse.move(at0[0], at0[1]); await page.mouse.down(); await wheel(2); await settle();
  const b1 = await br(), moved = Math.hypot(b1[0] - b0[0], b1[1] - b0[1]);
  ok(moved > 1 && moved < 2.5 && await view() === z0, 'held: two notches slide it two steps along its outline', `${moved}`);
  await page.mouse.up(); await settle(); ok(await depth() === d0 + 1, 'one undo step', `${d0} -> ${await depth()}`);
  await press('Control+z'); await settle(); ok(JSON.stringify(await br()) === JSON.stringify(b0), 'Undo');
  const at1 = await spot(); await page.mouse.move(at1[0], at1[1]); await page.mouse.down(); await wheel(2); await press('Escape'); await page.mouse.up(); await settle();
  ok(JSON.stringify(await br()) === JSON.stringify(b0) && await depth() === d0, 'Esc: back');
});

await section('resize hole rim', async () => {
  await fresh();
  await page.setInputFiles('[data-file]', path.join(REPO, 'fixtures/step', 'plate.step'));
  await page.waitForSelector('.pc-dialog'); await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1); await settle(); await iso();
  // a hole wall, picked by the view itself
  const px = await pc(() => {
    const p = window.partcraft, v = p.view, box = v.canvas.getBoundingClientRect();
    for (let y = box.top + 100; y < box.bottom - 100; y += 4) for (let x = box.left + 200; x < box.right - 200; x += 4) { const h = v.pickAt(x, y); if (h?.kind === 'face' && p.regen.faces[h.face].type === 'cylinder' && Math.abs(p.regen.faces[h.face].r - 4) < 1e-6) return [x, y]; }
    return null;
  });
  ok(!!px, 'a hole wall is on screen'); if (!px) return;
  await page.mouse.click(px[0], px[1]); await page.waitForTimeout(300); await menu('resizehole'); await iso();
  const rim = () => pc(() => { const h = window.partcraft.rimHandles, c = h.now(); if (!c) return null; const r = [...c.info.rims].sort((a, b) => b.c[1] - a.c[1])[0]; const pts = h.circle(r, c.info.axis).map((w) => h.screen(w)); return pts.reduce((a, b) => (b[0] > a[0] ? b : a)); });
  const at0 = await rim(); ok(!!at0, 'the rim is there'); if (!at0) return;
  const d0 = await depth(), z0 = await view();
  await page.mouse.move(at0[0], at0[1]); await page.mouse.down(); await wheel(2); await settle();
  let f = await feat();
  ok(f.moveU > 0 && f.moveV === 0 && await view() === z0, 'rim held: two notches move the hole along its first axis', `${f.moveU}, ${f.moveV}`);
  await page.mouse.up(); await settle(); ok(await depth() === d0 + 1, 'one undo step', `${d0} -> ${await depth()}`);
  await press('Control+z'); await settle(); ok((await feat()).moveU === 0, 'Undo');
  const at1 = await rim(); await page.mouse.move(at1[0], at1[1]); await page.mouse.down(); await wheel(2); await press('Escape'); await page.mouse.up(); await settle();
  ok((await feat()).moveU === 0 && await depth() === d0, 'Esc: back');
});

console.log('\n' + (problems.length ? problems.join('\n') : 'no page errors'));
ok(!problems.length, 'no page errors');
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
