#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-handle-wheel.mjs — MW.1229 on the page (/lab/partcraft): while a drag handle is held the mouse wheel adds one step (Shift ten times,
 * Ctrl a tenth), the view does not zoom, moving the pointer keeps the steps, one undo step; an angle and a whole-number handle; the two
 * settings; Esc; a typed value; with no handle held the wheel zooms as before.
 *   tools/gpu-remote/run.sh --session mw1229 --lab -- tools/partcraft-test/browser-handle-wheel.mjs
 */
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.off = { ...(p.off || {}), print3d: 'user' }; if (p.on) delete p.on.print3d; localStorage.setItem(k, JSON.stringify(p)); } catch {} });
const page = await ctx.newPage(), problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const built = () => pc(() => window.partcraft.built());
const settle = async () => { await page.waitForTimeout(200); await built(); };

const make = (kind) => pc(async (kind) => {
  const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
  const part = P.newPart('Wheel'), sk = S.newSketch();
  const small = kind === 'lpattern';
  S.addRect(sk, small ? [20, 0] : [0, 0], small ? [26, 5] : [40, 40]);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const e = P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: 20 });
  const load = async () => { window.partcraft.openText(P.toJSON(part), 'MW1229.partcraft.json'); await window.partcraft.built(); };
  let f = e;
  if (kind === 'draft') {
    await load();
    const side = window.partcraft.regen.faces.filter((q) => q.type === 'plane' && q.name?.includes('.side:') && q.n[0] > 0.9)[0];
    f = P.addFeature(part, 'draft', { faces: [{ name: side.name, at: [...side.at] }], neutral: { kind: 'fixed', n: [0, 1, 0], o: [0, 0, 0] }, angle: 5 });
  } else if (kind === 'lpattern') f = P.addFeature(part, 'lpattern', { seeds: [e.id], count: 3, spacing: 20, dir: { kind: 'world', axis: 'x' } });
  await load();
  return f.id;
}, kind);

const state = (id, key) => pc(([id, key]) => {
  const p = window.partcraft, f = p.part.features.find((x) => x.id === id), v = p.view;
  return { v: f[key], undo: p.undoDepth, zoom: [v.camera.zoom, v.camera.position.distanceTo(v.controls.target)].map((x) => x.toFixed(4)).join(), dragging: p.handles.dragging,
    box: document.querySelector(`[data-handle-box="${key}"]`)?.value, status: document.querySelector('[data-status]')?.textContent || '' };
}, [id, key]);
const select = async (id) => { await page.click(`.pc-tree [data-id="${id}"]`); await settle(); };
const points = (key, delta) => pc(([key, delta]) => {
  const hd = window.partcraft.handles, it = hd.items.find((q) => q.h.key === key), k = hd.size();
  const V = it.anchor.constructor, dir = new V(...it.h.dir), grip = it.anchor.clone().addScaledVector(dir, -k * 0.7);
  const scr = (p) => { const q = p.clone().project(hd.view.camera), r = hd.view.canvas.getBoundingClientRect(); return { x: r.left + (q.x + 1) / 2 * r.width, y: r.top + (1 - q.y) / 2 * r.height }; };
  return { from: scr(grip), to: scr(grip.clone().addScaledVector(dir, delta)) };
}, [key, delta]);
const press = async (key, delta = 0) => { const p = await points(key, delta); await page.mouse.move(p.from.x, p.from.y); await page.mouse.down(); return p; };
/** `n` notches, up = more, with a key held. */
const wheel = async (n, key) => { if (key) await page.keyboard.down(key); for (let i = 0; i < Math.abs(n); i++) await page.mouse.wheel(0, n > 0 ? -100 : 100); if (key) await page.keyboard.up(key); await settle(); };
const up = async () => { await page.mouse.up(); await settle(); await built(); };
const undo = async () => { await page.keyboard.press('Control+z'); await settle(); };
const setting = (name, value) => pc(([name, value]) => { const i = document.querySelector(`[data-app-settings] input[name="${name}"]`); i.value = value; i.dispatchEvent(new Event('change', { bubbles: true })); return i.value; }, [name, value]);

await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
await built();

console.log('\n== depth arrow');
let id = await make('extrude'); await select(id);
let r0 = await state(id, 'depth');
await press('depth');
let r = await state(id, 'depth');
ok(/Wheel: 1 mm, Shift 10 mm, Ctrl 0\.1 mm\./.test(r.status) && r.v === 20, `pressed: the status line names the step: "${r.status}"`);
await wheel(1); r = await state(id, 'depth');
ok(r.v === 21 && parseFloat(r.box) === 21 && r.zoom === r0.zoom && r.dragging, `one notch up: depth ${r.v}, box ${r.box}, the view did not zoom; "${r.status}"`);
await page.screenshot({ path: 'tmp/shots/partcraft/mw1229-held.png' }).catch(() => {});
await wheel(-1); r = await state(id, 'depth');
ok(r.v === 20 && r.zoom === r0.zoom, `one notch down: back to ${r.v}`);
await wheel(3);
const p = await points('depth', 0);
await page.keyboard.press('Shift'); await up();   // a press with the wheel alone, no movement, still commits
r = await state(id, 'depth');
ok(r.v === 23 && r.undo === r0.undo + 1, `released without moving: ${r.v}, one undo step`);
await undo(); r = await state(id, 'depth'); ok(r.v === 20, `Undo brings back ${r.v}`);

// the pointer alone, for comparison
let q = await press('depth', 6);
await page.mouse.move(q.to.x, q.to.y, { steps: 6 }); await settle();
const alone = (await state(id, 'depth')).v;
await page.keyboard.press('Escape'); await page.mouse.up(); await settle();
r0 = await state(id, 'depth');
q = await press('depth', 6);
await wheel(3);
// the arrow has moved with the depth; the pointer is where the press was, so the target stays the same screen point
await page.mouse.move(q.to.x, q.to.y, { steps: 6 }); await settle();
r = await state(id, 'depth');
ok(alone > 22 && r.v === alone + 3, `three notches then a pointer move: ${r.v} = the pointer's ${alone} + 3`);
await wheel(1);
await page.mouse.move(q.to.x + 1, q.to.y); await page.mouse.move(q.to.x, q.to.y); await settle();
r = await state(id, 'depth');
ok(r.v === alone + 4, `a further notch and pointer move: ${r.v}`);
await up(); r = await state(id, 'depth');
ok(r.v === alone + 4 && r.undo === r0.undo + 1, `release: ${r.v}, one undo step; "${r.status}"`);
await undo(); r = await state(id, 'depth'); ok(r.v === 20, `Undo brings back ${r.v}`);

await press('depth'); await wheel(1, 'Shift'); r = await state(id, 'depth');
ok(r.v === 30, `Shift + wheel: ten times the step (${r.v})`);
await wheel(-1, 'Shift'); await wheel(1, 'Control'); r = await state(id, 'depth');
ok(r.v === 20.1, `Ctrl + wheel: a tenth (${r.v})`);
const prevented = await pc(() => !window.partcraft.view.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -3, ctrlKey: true, bubbles: true, cancelable: true })));
ok(prevented && (await state(id, 'depth')).v === 20.1, 'Ctrl + wheel is taken from the browser (no page zoom); a part of a notch does nothing yet');
r0 = await state(id, 'depth');
await page.keyboard.press('Escape'); await page.mouse.up(); await settle();
r = await state(id, 'depth');
ok(r.v === 20 && r.undo === r0.undo && !r.dragging, `Esc cancels the drag with its wheel steps: ${r.v}, no undo step`);

await press('depth'); await wheel(1); await page.waitForTimeout(1500);
ok(await pc(() => !document.querySelector('.cl-foot')), 'a handle held still opens no list of things under the pointer');
await page.keyboard.press('Escape'); await page.mouse.up(); await settle();
r = await state(id, 'depth');
ok(r.v === 20 && r.box && parseFloat(r.box) === 20, `after Esc the release picks nothing: the arrow stays (${r.box})`);

console.log('\n== no handle held');
await page.mouse.move(400, 250); await settle();
r0 = await state(id, 'depth');
await page.mouse.wheel(0, -100); await page.waitForTimeout(500);
r = await state(id, 'depth');
ok(r.zoom !== r0.zoom && r.v === 20, `the wheel zooms the view as before (${r0.zoom} -> ${r.zoom})`);

console.log('\n== typed value while held');
await press('depth'); await wheel(1);
await pc(() => { const b = document.querySelector('[data-handle-box="depth"]'); b.value = '33'; b.dispatchEvent(new Event('input', { bubbles: true })); });
await wheel(2); r = await state(id, 'depth');
ok(r.v === 21 && r.box === '33', `once typed in the box, the wheel is left alone (depth ${r.v}, box ${r.box})`);
await pc(() => { const b = document.querySelector('[data-handle-box="depth"]'); b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
await page.mouse.up(); await settle(); r = await state(id, 'depth');
ok(r.v === 33, `Enter: the typed value wins (${r.v})`);

console.log('\n== settings');
await setting('pcWheelLength', '2.5'); await setting('pcWheelAngle', '5');
id = await make('extrude'); await select(id);
await press('depth'); await wheel(1); r = await state(id, 'depth');
ok(r.v === 22.5 && /Wheel: 2\.5 mm, Shift 25 mm, Ctrl 0\.25 mm\./.test(r.status), `Length 2.5: ${r.v}; "${r.status}"`);
await page.keyboard.press('Escape'); await page.mouse.up(); await settle();
ok(await setting('pcWheelLength', '-4') === '2.5', 'a step out of range is refused and the old one stays');
ok(await pc(() => { const s = JSON.parse(localStorage.getItem('partcraft.settings')); return s.wheelLength === 2.5 && s.wheelAngle === 5; }), 'both are kept');

console.log('\n== angle handle (draft)');
id = await make('draft'); await select(id);
await press('angle'); await wheel(1); r = await state(id, 'angle');
ok(r.v === 10 && /Wheel: 5°, Shift 50°, Ctrl 0\.5°\./.test(r.status), `typed angle step 5: ${r.v}; "${r.status}"`);
await page.keyboard.press('Escape'); await page.mouse.up(); await settle();
await setting('pcWheelAngle', ''); await setting('pcWheelLength', '');
ok(await pc(() => { const s = JSON.parse(localStorage.getItem('partcraft.settings')); return s.wheelLength === null && s.wheelAngle === 1; }), 'emptied: Automatic and 1°');
await press('angle'); await wheel(1); r = await state(id, 'angle'); ok(r.v === 6, `default: one degree (${r.v})`);
await wheel(1, 'Shift'); r = await state(id, 'angle'); ok(r.v === 16, `Shift: ten degrees (${r.v})`);
await wheel(1, 'Control'); r = await state(id, 'angle'); ok(r.v === 16.1 && /Wheel: 1°, Shift 10°, Ctrl 0\.1°\./.test(r.status), `Ctrl: a tenth (${r.v}); "${r.status}"`);
r0 = r; await up(); r = await state(id, 'angle'); ok(r.v === 16.1 && r.undo === r0.undo + 1, `release: ${r.v}, one undo step`);

console.log('\n== count handle');
id = await make('lpattern'); await select(id);
await press('count'); await wheel(1); r = await state(id, 'count');
ok(r.v === 4 && /Wheel: 1 per notch\./.test(r.status), `count: ${r.v}; "${r.status}"`);
await wheel(1, 'Shift'); await wheel(1, 'Control'); r = await state(id, 'count'); ok(r.v === 6, `one per notch with Shift or Ctrl too (${r.v})`);
await wheel(-9); r = await state(id, 'count'); ok(r.v === 2, `stops at the minimum (${r.v})`);
await wheel(1); r = await state(id, 'count'); ok(r.v === 3, `and answers at once on the way back (${r.v})`);
await page.keyboard.press('Escape'); await page.mouse.up(); await settle();

console.log('\n== settings dialog');
const shown = await pc(() => { const f = document.querySelector('[data-pc-wheel]'); return f ? { legend: f.querySelector('legend').textContent.trim(), ph: f.querySelector('[name=pcWheelLength]').placeholder, hint: f.querySelector('p').textContent.trim().slice(0, 60) } : null; });
ok(shown?.legend === 'Wheel step while dragging' && shown.ph === 'Automatic', 'Settings has the two fields: ' + JSON.stringify(shown));
ok(!problems.length, 'no page errors ' + problems.join(' | '));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
