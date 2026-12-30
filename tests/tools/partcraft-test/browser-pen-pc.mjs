#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-pen-pc.mjs — PartCraft with a pen (0.16 MW.1664) at /lab/partcraft, with pen input sent through the browser's
 * DevTools protocol (pointerType 'pen', buttons 0 while hovering). No pen tablet: a real pen was not tried.
 *   node tools/partcraft-test/browser-pen-pc.mjs [--state file] [--out dir]     PEN_ONLY=view|hold|sketch|tail|sheet|buttons: one part
 *   buttons (0.16 MW.1707): the side button, second barrel button and eraser end chosen in Input devices
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

// the lab prints the shell's pen tag (PEN_SHARED), so app-pen.js is on the page beside what is checked here
const init = (ctx) => ctx.addInitScript(() => performance.setResourceTimingBufferSize(20000));

const h = await startHarness({ ...cliArgs(), width: 1100, height: 760, exact: false, init });
const PART = process.env.PEN_ONLY || '';   // 'view', 'hold', 'sketch' or 'tail' (hold in a sketch, freehand, kept), 'sheet': that part only (a loaded server)
const { page, ok, pc, tool, F } = h;
const cdp = await h.ctx.newCDPSession(page);
const wait = (ms) => page.waitForTimeout(ms);
const mouse = (type, p, o) => cdp.send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], ...o });
const hover = (p, ts) => mouse('mouseMoved', p, { button: 'none', buttons: 0, pointerType: 'pen', force: 0, ...(ts ? { timestamp: ts } : {}) });
const penDown = (p) => mouse('mousePressed', p, { button: 'left', buttons: 1, clickCount: 1, pointerType: 'pen', force: 0.5 });
const penMove = (p) => mouse('mouseMoved', p, { button: 'left', buttons: 1, pointerType: 'pen', force: 0.5 });
const penUp = (p) => mouse('mouseReleased', p, { button: 'left', buttons: 0, clickCount: 1, pointerType: 'pen', force: 0 });
const penTap = async (p) => { await hover(p); await penDown(p); await penUp(p); await wait(80); };
const penDrag = async (a, b, n = 8) => { await hover(a); await penDown(a); for (let i = 1; i <= n; i++) await penMove([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); await penUp(b); await wait(200); };
const sideButton = async (p) => { await hover(p); await mouse('mousePressed', p, { button: 'right', buttons: 2, clickCount: 1, pointerType: 'pen', force: 0.3 }); await mouse('mouseReleased', p, { button: 'right', buttons: 0, clickCount: 1, pointerType: 'pen' }); await wait(500); };
const holdPen = async (p, ms, move = 0) => { await hover(p); await penDown(p); if (move) await penMove([p[0] + move, p[1]]); await wait(ms); const ring = await page.locator('[data-pc-penring]').count(); await penUp([p[0] + move, p[1]]); await wait(500); return ring; };
// a path of moves with the time written on each event (12 ms apart), so a loaded machine does not slow the gesture down
let clock = Date.now() / 1000;
const along = async (fn, ms, pointerType = 'pen') => {
  clock = Math.max(clock + 1.5, Date.now() / 1000);
  for (let t = 0; t <= ms; t += 16) await mouse('mouseMoved', fn(t / 1000), { button: 'none', buttons: 0, pointerType, timestamp: clock + t / 1000 });
  clock += ms / 1000; await wait(60);
};
const zig = (c) => (s) => [c[0] + (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * 8 * s)) * 15, c[1]];

const cam = () => pc(() => [...window.partcraft.view.camera.position.toArray(), ...window.partcraft.view.controls.target.toArray()].map((v) => Math.round(v * 1e6) / 1e6).join(','));
const menus = () => pc(() => [...document.querySelectorAll('ul')].filter((u) => (u.dataset.bodyMenu !== undefined || u.dataset.faceMenu !== undefined || u.dataset.spotMenu !== undefined) && u.getClientRects().length).map((u) => u.textContent.trim()).join(' | '));
const menuCount = () => pc(() => [...document.querySelectorAll('ul[data-body-menu], ul[data-face-menu], ul[data-spot-menu]')].filter((u) => u.getClientRects().length).length);
const menuUp = () => page.waitForSelector('ul[data-body-menu] li, ul[data-face-menu] li, ul[data-spot-menu] li', { timeout: 15000 }).catch(() => {});
const closeMenu = async () => { await page.keyboard.press('Escape'); await wait(150); if (await menuCount()) { await page.mouse.click(5, 300); await wait(150); } };
const picked = () => pc(() => { const p = window.partcraft; return { pick: p.pick?.kind || null, multi: p.multi.length, hover: !!p.view.hover }; });
const stored = () => pc(() => JSON.parse(localStorage.getItem('partcraft.settings') || '{}'));
const set = async (name, value) => {
  await pc(([name, value]) => {
    const i = document.querySelector(`dialog[data-app-settings] [name="${name}"]`);
    if (i.type === 'checkbox') i.checked = value; else i.value = value;
    i.dispatchEvent(new Event('change', { bubbles: true }));
  }, [name, value]);
  await wait(80);
};
// a place on screen: a face of the part, and empty space
const places = () => pc(() => {
  const v = window.partcraft.view, r = v.canvas.getBoundingClientRect();
  const free = (x, y) => document.elementFromPoint(x, y) === v.canvas;
  const kind = (x, y) => v.pickAt(x, y, { planes: false })?.kind;
  let face = null, empty = null;
  for (let y = r.top + r.height * 0.3; y < r.bottom - 60 && !face; y += 17) for (let x = r.left + r.width * 0.3; x < r.right - 60; x += 17) {
    if (free(x, y) && [[0, 0], [10, 0], [-10, 0], [0, 10], [0, -10]].every(([a, b]) => kind(x + a, y + b) === 'face')) { face = [x, y]; break; }
  }
  for (let y = r.bottom - 40; y > r.top && !empty; y -= 23) for (let x = r.left + 60; x < r.right - 200; x += 23) if (free(x, y) && !v.pickAt(x, y)) { empty = [x, y]; break; }
  return { face, empty, box: [r.left, r.top, r.width, r.height] };
});

try {
  ok(await pc(() => !document.getElementById('cc-pen') || performance.getEntriesByType('resource').some((r) => /app-pen\.js/.test(r.name))), 'the shell\'s pen module is loaded wherever its tag is printed');
  console.log('     shell pen tag on this page: ' + await pc(() => !!document.getElementById('cc-pen')));
  await pc((t) => window.partcraft.openText(t, 'Flange.partcraft.json'), JSON.stringify(F.flange().part));
  await h.built();
  await wait(600);
  const at = await places();
  ok(at.face && at.empty, 'a face and empty space on screen: ' + JSON.stringify(at));

  if (!PART || PART === 'buttons') {
    console.log('\n== the pen buttons (MW.1707)');
    const made = (p, button, buttons, holds = 0) => pc(async ([p, button, buttons, holds]) => {
      const target = document.elementFromPoint(p[0], p[1]);
      const o = { bubbles: true, cancelable: true, composed: true, pointerId: 77, pointerType: 'pen', isPrimary: true, clientX: p[0], clientY: p[1] };
      target.dispatchEvent(new PointerEvent('pointerdown', { ...o, button, buttons }));
      for (let i = 0; i < holds; i++) { await new Promise((r) => setTimeout(r, 100)); target.dispatchEvent(new PointerEvent('pointermove', { ...o, button: -1, buttons })); target.dispatchEvent(new PointerEvent('pointerdown', { ...o, button, buttons })); }
      target.dispatchEvent(new PointerEvent('pointerup', { ...o, button, buttons: 0 }));
    }, [p, button, buttons, holds]);
    page.on('response', (x) => { if (x.status() === 404) console.log('     404: ' + x.url()); });
    const spy = () => pc(() => { window.__runs = []; const I = window.ccInput; if (!I.__spied) { const run = I.run.bind(I); I.run = async (id) => { window.__runs.push(id); return run(id); }; I.__spied = true; } });
    const runs = () => pc(() => window.__runs.splice(0));
    const dev = (path, v) => pc(([path, v]) => window.ccShellDevices.set(path, v, 'app'), [path, v]);
    const all = async (side, second, eraser) => { await dev('pen.side', side); await dev('pen.barrel2', second); await dev('pen.eraser', eraser); };
    const feats = () => pc(() => window.partcraft.part.features.length);
    const BTN = { side: [2, 2], second: [1, 4], eraser: [5, 32] };
    const press = async (which, p, holds) => { await made(p, ...BTN[which], holds); await wait(600); };
    await page.waitForFunction(() => window.ccShellDevices?.showCard && window.ccInput, null, { timeout: 60000 });
    await pc(() => localStorage.removeItem('cc-devices'));
    await spy();
    await all('cmd:edit.undo', 'view:fit', 'cmd:edit.delete');
    const n0 = await feats();
    const last = await pc(() => window.partcraft.part.features.at(-1).id);
    await page.click(`.pc-node[data-id="${last}"]`); await wait(300);
    await runs();
    await press('eraser', at.face, 3);
    let r = await runs();
    const n1 = await feats();
    ok(r.filter((x) => x === 'edit.delete').length === 1, 'eraser end → Delete, once while held: ' + JSON.stringify([r, n0]));
    if (await pc(() => !!document.querySelector('dialog[open]'))) { console.log('     Delete asked: ' + await pc(() => document.querySelector('dialog[open]').textContent.trim().slice(0, 200))); await page.locator('dialog[open] .btn-plot').first().click(); await wait(800); }
    const n2 = await feats();
    await press('side', at.empty, 3);
    r = await runs();
    ok(r.filter((x) => x === 'edit.undo').length === 1 && await menuCount() === 0, 'side button → Undo, once while held, no menu: ' + JSON.stringify([r, n2, await feats()]));
    ok(n2 === n0 - 1 && await feats() === n0, 'the chosen step was deleted, then brought back: ' + JSON.stringify([n0, n2, await feats()]));
    await h.built(); await wait(500);
    await page.mouse.move(at.empty[0], at.empty[1]); await page.mouse.wheel(0, -600); await wait(800);
    const before = await cam();
    await press('second', at.empty, 2);
    await wait(1200);
    ok(await cam() !== before, 'second barrel button → Fit (the view moved), no command of its own: ' + JSON.stringify(await runs()));
    // real button-2 pen input from the browser, not a made event
    await sideButton(at.empty);
    r = await runs();
    ok(r.filter((x) => x === 'edit.undo').length === 1 && await menuCount() === 0, 'a real button-2 pen press runs Undo, no menu: ' + JSON.stringify(r));
    await page.keyboard.press('Control+y'); await wait(800);
    await h.built(); await wait(300);

    console.log('  -- Nothing, and what the app does');
    await all('off', 'off', 'off');
    await runs();
    const c0 = await cam(), k0 = await feats();
    for (const b of ['side', 'second', 'eraser']) await press(b, at.face);
    await sideButton(at.face);
    ok((await runs()).length === 0 && await menuCount() === 0 && await cam() === c0 && await feats() === k0, 'Nothing: nothing runs, no menu');
    await all('app', 'app', 'app');
    await sideButton(at.face); await menuUp();
    ok(await menuCount() >= 1, 'what the app does: the side button is a right-click: ' + await menus());
    await closeMenu();
    for (const b of ['second', 'eraser']) await press(b, at.empty);
    ok((await runs()).length === 0, 'what the app does: second button and eraser run no command');

    console.log('  -- hold still with the side button set to Undo');
    await all('cmd:edit.undo', 'view:fit', 'cmd:edit.delete');
    await page.click('[data-settings-open]'); await set('pcPenHold', true); await set('pcPenHoldSecs', '0.6'); await page.click('dialog[data-app-settings] button[type="submit"].btn-plot'); await wait(500);
    await page.keyboard.press('Escape'); await wait(200);
    const places2 = await places();
    await runs();
    await holdPen(places2.face, 1100); await menuUp();
    r = await runs();
    ok(await menuCount() >= 1 && !r.includes('edit.undo'), 'holding still opens the menu, Undo does not run: ' + JSON.stringify([await menus(), r]));
    await closeMenu();

    console.log('  -- in a sketch, with a line in progress');
    const sk2page = (p) => pc((p) => { const e = window.partcraft.editor; const b = e.canvas.getBoundingClientRect(); const [x, y] = e.toScreen(p); return [b.left + x, b.top + y]; }, p);
    await page.click('[data-cmd="new"]');
    if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
    await page.waitForFunction(() => window.partcraft.part.features.length === 0);
    await page.click('[data-plane="front"]');
    await tool('sketch');
    await page.waitForFunction(() => window.partcraft.mode === 'sketch');
    await pc(() => window.partcraft.editor.setView({ cx: 50, cy: 10, s: 3 }));
    await pc(() => window.partcraft.editor.setTool('line'));
    const state = () => pc(() => { const p = window.partcraft; const s = p.part.features.find((f) => f.id === p.editing)?.sketch; return JSON.stringify({ mode: p.mode, tool: p.editor.tool, chain: !!p.editor.step, n: s?.entities.length }); });
    const twoLines = async () => { for (const q of [[0, 0], [40, 0], [40, 30]]) { await penTap(await sk2page(q)); } await wait(300); };
    await twoLines();
    const s0 = await state();
    await page.keyboard.press('Control+z'); await wait(700);
    const byKey = await state();
    await page.keyboard.press('Control+y'); await wait(700);
    await pc(() => window.partcraft.editor.setTool('select')); await pc(() => window.partcraft.editor.setTool('line')); await wait(200);
    for (const q of [[0, -20], [20, -20]]) await penTap(await sk2page(q));
    await wait(300);
    await pc(() => window.partcraft.editor.setTool('select')); await pc(() => window.partcraft.editor.setTool('line')); await wait(200);
    for (const q of [[60, 0], [80, 0]]) await penTap(await sk2page(q));
    await wait(300);
    const s1 = await state();
    await runs();
    await press('side', await sk2page([70, 25]), 3);
    r = await runs();
    const byPen = await state();
    ok(r.filter((x) => x === 'edit.undo').length === 1 && JSON.parse(byPen).n < JSON.parse(s1).n && JSON.parse(byPen).mode === 'sketch', 'side button in a sketch with the Line tool: Undo once: ' + JSON.stringify([s0, byKey, s1, byPen, r]));

    console.log('  -- the PartCraft Pen group');
    await all('cmd:edit.undo', 'app', 'cmd:edit.delete');
    await page.click('[data-settings-open]');
    await page.waitForSelector('dialog[data-app-settings][open]');
    await page.click('[data-settings-tab="app"]');
    await wait(400);
    const line = await pc(() => document.querySelector('[data-pc-pen-buttons]').textContent);
    ok(/^Side button: Undo[^.]*\. Second button: what the app does\. Eraser end: Delete[^.]*\.$/.test(line), 'the three choices in words: ' + line);
    await page.locator('dialog[data-app-settings] .shell-sec-nav button', { hasText: /^Pen$/ }).first().click().catch(() => {});
    await wait(300);
    await h.shot('mw1707-pen-group');
    await page.locator('[data-pc-pen-choose]').click();
    await wait(1200);
    ok(await pc(() => { const d = document.querySelector('[data-dev-card="pen"]'); const b = d?.getBoundingClientRect(); return !!d && d.open && b.height > 50 && b.top < innerHeight && b.bottom > 0 && ['pen.side', 'pen.barrel2', 'pen.eraser'].every((p) => d.querySelector(`[data-dev="${p}"]`)); }), 'the button opens Input devices at the Pen card');
    await h.shot('mw1707-pen-card');
    await page.click('dialog[data-app-settings] button[type="submit"].btn-plot'); await wait(400);

    console.log('  -- this app only, and kept');
    ok(await pc(() => window.ccShellDevices.state().apps.partcraft.pen.side === 'cmd:edit.undo' && window.ccShellDevices.state().all.pen.side === 'app'), 'chosen for PartCraft alone');
    const mc = await h.ctx.newPage();
    await mc.goto(h.BASE + '/lab/modelcraft', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await mc.waitForFunction(() => window.ccShellDevices, null, { timeout: 120000 });
    ok(await mc.evaluate(() => { const p = window.ccShellDevices.prefs().pen; return p.side === 'app' && p.barrel2 === 'app' && p.eraser === 'app'; }), 'ModelCraft keeps its own');
    await mc.close();
    await page.reload({ waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => window.partcraft && window.partcraft.regen && window.ccShellDevices && document.querySelector('[data-pc-pen]'), null, { timeout: 120000 });
    await page.click('[data-settings-open]'); await page.click('[data-settings-tab="app"]'); await wait(400);
    ok(await pc(() => /Side button: Undo.*Eraser end: Delete/.test(document.querySelector('[data-pc-pen-buttons]').textContent) && window.ccShellDevices.prefs().pen.side === 'cmd:edit.undo'), 'after a reload they are as chosen');
    await set('pcPenHold', false);
    await page.click('dialog[data-app-settings] button[type="submit"].btn-plot'); await wait(300);
    await pc(() => localStorage.removeItem('cc-devices'));
    // the made presses have no real pointer behind them: the app's own pointer capture refuses them
    const real = h.problems.filter((x) => !/setPointerCapture|status of 404/.test(x));
    ok(real.length === 0, 'no console errors: ' + real.join(' / '));
    h.problems.length = 0;
    if (PART === 'buttons') await h.finish();
  }

  if (PART === 'sheet') {
    console.log('\n== hold the pen still on a drawing sheet');
    await tool('drawing');
    await page.waitForFunction(() => window.partcraft.mode === 'drawing' && window.partcraft.drawing?.sheet, null, { timeout: 60000 });
    await pc(() => document.querySelector('[data-autosave-dialog]')?.remove());
    await page.click('[data-settings-open]'); await set('pcPenHold', true); await page.click('dialog[data-app-settings] button[type="submit"].btn-plot'); await wait(500);
    const label = page.locator('[data-sheet] svg [data-note="vl:front"]');
    const centre = async () => { const r = await label.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    let [x, y] = await centre();
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 90, y, { steps: 5 }); await page.mouse.up(); await wait(500);
    const where = () => pc(() => JSON.stringify(window.partcraft.part.drawing?.layout?.front?.labelOffset));
    const moved = await where();
    const p = await centre();
    await holdPen(p, 1000);
    ok(await page.locator('[data-label-menu-reset]').count() === 1, 'held on a view label: the menu a right-click opens there');
    ok(await where() === moved, 'and the label did not move');
    ok(h.problems.length === 0, 'no console errors: ' + h.problems.join(' / '));
    await h.finish();
  }
  console.log('\n== settings');
  await page.click('[data-settings-open]');
  await page.waitForSelector('dialog[data-app-settings][open]');
  await page.click('[data-settings-tab="app"]');
  const legend = await pc(() => document.querySelector('[data-pc-pen] legend').textContent);
  await page.locator('dialog[data-app-settings] .shell-sec-nav button', { hasText: /^(Pen|Moving the view)$/ }).first().click().catch(() => {});
  ok(legend === 'Pen' && await pc(() => document.querySelector('[data-pc-move]').nextElementSibling?.matches('[data-pc-pen]')), 'a Pen group after Moving the view');
  ok(await pc(() => ['pcPenNever', 'pcPenHold', 'pcPenHoldSecs', 'pcPenShake'].every((n) => document.querySelector(`[name="${n}"]`))), 'its settings');
  await h.shot('mw1664-settings');
  // the signed-in test account carries settings between runs: start from the defaults (test-pen-pc.mjs proves what they are)
  const reset = async () => { await set('pcPenHold', true); await set('pcPenHoldSecs', '0.6'); await set('pcPenHold', false); await set('pcPenShake', 'pen'); };
  await reset();
  ok(await page.inputValue('[name="pcPenShake"]') === 'pen' && !(await page.isChecked('[name="pcPenHold"]')) && await page.inputValue('[name="pcPenHoldSecs"]') === '0.6' && await page.isDisabled('[name="pcPenHoldSecs"]'), 'back and forth Pen, hold off, 0.6 s (greyed while off)');
  await set('pcPenNever', true);
  await page.click('dialog[data-app-settings] button[type="submit"].btn-plot');
  await wait(300);

  if (PART !== 'sketch') {
  if (!PART || PART === 'view') {
  console.log('\n== the pen in the 3D view: hover, pick, side button');
  await page.mouse.move(...at.face); await wait(400);
  const mouseHover = await pc(() => !!window.partcraft.view.hover);
  await page.mouse.move(...at.empty); await wait(400);
  await hover([at.face[0] - 2, at.face[1]]); await hover(at.face); await wait(500);
  ok(mouseHover && await pc(() => !!window.partcraft.view.hover), 'a hovering pen lights what a mouse lights');
  await penTap(at.face); await wait(300);
  ok((await picked()).pick === 'face', 'a pen tap picks the face');
  await page.mouse.click(...at.empty); await wait(300);
  await page.mouse.click(...at.face, { button: 'right' }); await menuUp(); await wait(300);
  const byMouse = await menus(), n1 = await menuCount();
  ok(n1 >= 1, 'a mouse right-click on a face opens a menu: ' + byMouse);
  await closeMenu();
  await sideButton(at.face); await menuUp();
  ok(await menus() === byMouse && await menuCount() === n1, `the pen's side button opens the same menu (${await menuCount()} of ${n1}): ` + await menus());
  await closeMenu();
  await page.mouse.click(...at.empty); await wait(300);

  console.log('\n== the pen never turns the view');
  let c0 = await cam();
  const [x, y, w, hgt] = at.box;
  const from = at.empty;
  const to = [x + w - 80, y + 60];
  await hover(from); await penDown(from); await penMove([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]); await penMove(to);
  const boxShown = await page.locator('[data-pc-penbox]').count();
  await h.shot('mw1664-box');
  await penUp(to); await wait(500);
  ok(boxShown === 1 && await page.locator('[data-pc-penbox]').count() === 0, 'a pen drag over empty space draws a box that goes on the lift');
  ok(await cam() === c0, 'and the camera is exactly where it was');
  const nBox = (await picked()).multi;
  ok(nBox >= 1, `the box picked the faces inside it (${nBox})`);
  await page.mouse.click(...at.empty); await wait(300);
  await penDrag(at.face, [at.face[0] + 90, at.face[1] + 40]);
  ok(await cam() === c0, 'a pen drag that starts on a face does not turn it either');
  await page.mouse.click(...at.empty); await wait(200);
  await touch2([[at.face[0] - 60, at.face[1]], [at.face[0] + 60, at.face[1]]], [90, 50]);
  ok(await cam() !== c0, 'two fingers still move the view');
  c0 = await cam();
  await page.mouse.move(...at.empty); await page.mouse.down(); await page.mouse.move(at.empty[0] + 80, at.empty[1] - 30, { steps: 5 }); await page.mouse.up(); await wait(300);
  ok(await cam() !== c0, 'a mouse drag still turns it');
  await pc(() => window.partcraft.view.fit?.()); await wait(300);
  await page.click('[data-settings-open]'); await set('pcPenNever', false); await page.click('dialog[data-app-settings] button[type="submit"].btn-plot'); await wait(300);
  const at2 = await places();
  c0 = await cam();
  await penDrag(at2.empty, [at2.empty[0] + 120, at2.empty[1] - 50]);
  ok(await cam() !== c0 && await page.locator('[data-pc-penbox]').count() === 0, 'with the setting off the pen turns the view as a mouse does');

  }
  if (!PART || PART === 'hold') {
  console.log('\n== hold the pen still');
  await set('pcPenNever', true);
  await pc(() => window.partcraft.view.fit?.()); await wait(400);
  const a3 = await places();
  ok(await holdPen(a3.face, 800) === 0 && await menuCount() === 0, 'off (the default): holding the pen opens nothing');
  await page.mouse.click(...a3.empty); await wait(300);
  await set('pcPenHold', true);
  await page.mouse.click(...a3.face, { button: 'right' }); await menuUp(); await wait(300);
  const right = { menu: await menus(), n: await menuCount(), ...(await picked()) };
  await closeMenu(); await page.mouse.click(...a3.empty); await wait(300);
  const ring = await holdPen(a3.face, 900); await menuUp(); await wait(300);
  ok(await page.locator('.cl').filter({ visible: true }).count() === 0, 'and the list of things behind did not open as well');
  const held = { menu: await menus(), n: await menuCount(), ...(await picked()) };
  ok(held.n === right.n && held.menu === right.menu, 'held 0.9 s on a face: the same menu as a right-click, once, still open after the lift: ' + held.menu + ' [right-click: ' + right.menu + ' x' + right.n + ', held x' + held.n + ']');
  ok(held.pick === right.pick && held.multi === right.multi, `the lift picked nothing (${held.pick}, as after a right-click ${right.pick})`);
  await h.shot('mw1664-hold-menu');
  await closeMenu(); await page.mouse.click(...a3.empty); await wait(300);
  await set('pcPenHoldSecs', '1.5');   // a loaded server can stretch a 0.25 s hold past 0.6 s
  await holdPen(a3.face, 250);
  ok(await menuCount() === 0 && (await picked()).pick === 'face', `held 0.25 s: no menu, an ordinary tap (${await menuCount()}, ${JSON.stringify(await picked())}, ${await menus()})`);
  await page.mouse.click(...a3.empty); await wait(300);
  await set('pcPenHoldSecs', '0.6');
  await holdPen(a3.face, 900, 20);
  ok(await menuCount() === 0, 'moved 20 px: no menu');
  await page.mouse.click(...a3.empty); await wait(300);
  const row = page.locator('[data-tree] [role="treeitem"]', { hasText: /Extrude|Sketch/ }).first();
  const rb = await row.boundingBox();
  const rp = [rb.x + Math.min(40, rb.width / 2), rb.y + rb.height / 2];
  const openMenus = () => pc(() => [...document.querySelectorAll('ul, [role="menu"]')].filter((u) => u.matches('.dropdown-menu.show, [role="menu"]') && u.getClientRects().length).map((u) => u.textContent.trim().slice(0, 80)).join(' | '));
  await page.mouse.click(...rp, { button: 'right' }); await wait(600);
  const treeRight = await openMenus();
  await page.keyboard.press('Escape'); await wait(200); await page.mouse.click(...a3.empty); await wait(200);
  await holdPen(rp, 900);
  ok(treeRight && await openMenus() === treeRight, 'held on a history row: the menu a right-click opens there: ' + treeRight);
  await page.keyboard.press('Escape'); await wait(200); await page.mouse.click(...a3.empty); await wait(300);

  }
  if (PART === 'view' || PART === 'hold') await h.finish();
  if (PART === 'sketch' || PART === 'tail') { await set('pcPenHold', true); await set('pcPenNever', true); }
  }
  console.log('\n== the sketch: a quick back and forth');
  const sk2page = (p) => pc((p) => { const e = window.partcraft.editor; const r = e.canvas.getBoundingClientRect(); const [x, y] = e.toScreen(p); return [r.left + x, r.top + y]; }, p);
  const sk = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.part.features.find((f) => f.id === window.partcraft.editing).sketch)));
  const count = async () => { const s = await sk(); return { lines: s.entities.filter((e) => e.type === 'line').length, arcs: s.entities.filter((e) => e.type === 'arc').length, tangent: s.constraints.filter((c) => c.type === 'tangent').length, all: s.entities.length }; };
  const arcOn = () => pc(() => !!window.partcraft.editor.step?.arc);
  const fresh = async () => {
    await h.built();   // New is refused while the part is still building (a part run on its own reaches here early)
    await page.click('[data-cmd="new"]');
    if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
    await page.waitForFunction(() => window.partcraft.part.features.length === 0);
    await page.click('[data-plane="front"]');
    await tool('sketch');
    await page.waitForFunction(() => window.partcraft.mode === 'sketch');
    await pc(() => window.partcraft.editor.setView({ cx: 50, cy: 10, s: 3 }));
    await pc(() => window.partcraft.editor.setTool('line'));
    await pc(() => { window.__said = []; const el = document.querySelector('[data-status]'); new MutationObserver(() => window.__said.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); });
    await wait(200);
  };
  await fresh();
  if (PART !== 'tail') {
  await penTap(await sk2page([0, 0])); await penTap(await sk2page([40, 0]));
  ok((await count()).lines === 1, 'two pen taps: one line');
  const z = await sk2page([60, 22]);
  await along(zig(z), 450);
  const said = await pc(() => window.__said.filter((s) => /arc/i.test(s)).at(-1) || '');
  ok(await arcOn() && /next segment is a tangent arc/i.test(said), 'a pen zigzag: the next piece is an arc: ' + said);
  ok((await count()).all === 3, 'the zigzag placed nothing');
  await h.shot('mw1664-arc-preview');
  await penTap(await sk2page([60, 20]));
  const m = await count();
  ok(m.arcs === 1 && m.lines === 1 && m.tangent === 1, 'the tap places an arc tangent to the line: ' + JSON.stringify(m));
  await along(zig(await sk2page([80, 10])), 450);
  ok(await arcOn(), 'a zigzag: arc again');
  await along(zig(await sk2page([80, 10])), 450);
  ok(!(await arcOn()), 'a second zigzag: a line');
  await along((s) => [z[0] + 400 * s, z[1] + 100 * s], 500);
  await along((s) => [z[0] + 120 * Math.cos(2 * s), z[1] + 120 * Math.sin(2 * s)], 1500);
  ok(!(await arcOn()), 'a straight move and a slow curve change nothing');
  await along(zig(z), 450, 'mouse');
  ok(!(await arcOn()), 'set to Pen: a mouse zigzag changes nothing');
  await set('pcPenShake', 'both');
  await along(zig(z), 450, 'mouse');
  ok(await arcOn(), 'set to Pen and mouse: a mouse zigzag switches');
  await along(zig(z), 450, 'mouse');
  ok(!(await arcOn()), 'and back');
  { await touch('touchStart', [z]); for (let t = 0; t <= 450; t += 12) await touch('touchMove', [zig(z)(t / 1000)]); ok(!(await arcOn()), 'a finger zigzag never switches'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); await wait(100); }
  await set('pcPenShake', 'off');
  await along(zig(z), 450);
  await along(zig(z), 450, 'mouse');
  ok(!(await arcOn()), 'Off: nothing switches');
  }
  await set('pcPenShake', 'pen');
  if (PART === 'tail') { await penTap(await sk2page([0, 0])); await penTap(await sk2page([40, 0])); }
  let n = await count();
  await holdPen(await sk2page([70, -20]), 900);
  ok(await pc(() => !window.partcraft.editor.step) && (await count()).all === n.all, 'held still with a chain in progress: the chain finishes, no point is placed');

  console.log('\n== freehand: a zigzag stays a stroke');
  await fresh();
  await pc(() => window.partcraft.editor.setTool('freehand'));
  await wait(200);
  const s0 = await sk2page([20, 10]);
  await hover(s0); await penDown(s0);
  for (let t = 1; t <= 40; t++) await penMove([s0[0] + t * 3, s0[1] + (t % 8 < 4 ? t % 4 : 4 - (t % 4)) * 10]);
  await penUp([s0[0] + 120, s0[1]]); await wait(600);
  ok((await count()).all >= 2 && await pc(() => window.partcraft.editor.tool) === 'freehand', 'one stroke made curves: ' + JSON.stringify(await count()));

  console.log('\n== kept: reload, a profile, another tab');
  await set('pcPenShake', 'both'); await set('pcPenHoldSecs', '1.1');
  let st = await stored();
  ok(st.penTurn === 'never' && st.penHold === true && st.penHoldMs === 1100 && st.penShake === 'both', 'stored: ' + JSON.stringify([st.penTurn, st.penHold, st.penHoldMs, st.penShake]));
  await page.click('[data-settings-open]');
  await page.click('[data-settings-tab="app"]');
  await pc(() => { const i = document.querySelector('[data-pc-prof-name]'); i.value = 'Pen test ' + Date.now(); document.querySelector('[data-pc-prof-save]').click(); });
  await wait(300);
  const prof = await pc(() => JSON.parse(localStorage.getItem('partcraft.settings.profiles') || '{}').profiles?.at(-1));
  ok(prof && prof.values.penTurn === 'never' && prof.values.penHold === true && prof.values.penHoldMs === 1100 && prof.values.penShake === 'both', 'a saved profile carries them');
  const other = await h.ctx.newPage();
  await other.goto(h.BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 120000 });
  await other.waitForSelector('[data-pc-pen]', { state: 'attached', timeout: 120000 });
  await set('pcPenShake', 'off');
  await other.waitForTimeout(500);
  ok(await other.evaluate(() => document.querySelector('[name="pcPenShake"]').value) === 'off', 'another tab follows');
  await other.close();
  await page.reload({ waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen && document.querySelector('[data-pc-pen]'), null, { timeout: 120000 });
  ok(await pc(() => document.querySelector('[name="pcPenShake"]').value === 'off' && document.querySelector('[name="pcPenHold"]').checked && document.querySelector('[name="pcPenHoldSecs"]').value === '1.1' && document.querySelector('[name="pcPenNever"]').checked), 'after a reload they are as chosen');
  await pc(() => localStorage.removeItem('partcraft.settings.profiles'));
  await set('pcPenHoldSecs', '0.6'); await set('pcPenHold', false); await set('pcPenShake', 'pen'); await set('pcPenNever', false);
  ok(h.problems.length === 0, 'no console errors: ' + h.problems.join(' / '));
} catch (e) { await h.failed(e); }
await h.finish();

async function touch2(pts, [dx, dy]) {
  const send = (type, list) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: list.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 4, radiusY: 4, force: 1 })) });
  await send('touchStart', pts);
  for (let i = 1; i <= 8; i++) await send('touchMove', pts.map(([x, y]) => [x + dx * i / 8, y + dy * i / 8]));
  await send('touchEnd', []);
  await page.waitForTimeout(400);
}
async function touch(type, pts) {
  return cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 4, radiusY: 4, force: 1 })) });
}
