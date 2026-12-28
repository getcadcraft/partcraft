#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-numpad.mjs — the number pad for touch and pen (assets/scripts/numpad.js) in the /lab builds of PartCraft, ModelCraft
 * and CadCraft: headless Chromium with a touch screen, real touch input through the DevTools protocol (pointerType "touch").
 * No tablet, pen or Studio window.   node tools/shell-test/browser-numpad.mjs [partcraft] [modelcraft] [cadcraft] [--shots <dir>]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as P from '../../public_html/assets/apps/partcraft/dev/part.js';
import { blockSketch } from '../partcraft-test/fixtures.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://getcadcraft.com';
const args = process.argv.slice(2);
const si = args.indexOf('--shots');
const SHOTS = si >= 0 ? args.splice(si, 2)[1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const apps = args.length ? args : ['partcraft', 'modelcraft', 'cadcraft'];
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra !== '' ? ' — ' + extra : '')); } };

const { chromium } = await import('playwright-core');
const cacheDir = path.join(process.env.HOME || '/root', '.cache/ms-playwright');
const build = fs.readdirSync(cacheDir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))[0];
const exe = ['chrome-linux64/chrome', 'chrome-linux/chrome'].map((s) => path.join(cacheDir, build, s)).find((p) => fs.existsSync(p));
const admin = JSON.parse(execFileSync('sudo', ['-u', 'www-data', 'php', path.join(REPO, 'tools/cadcraft-test/admin.php'), 'session'], { encoding: 'utf8' }));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--host-resolver-rules=MAP getcadcraft.com 127.0.0.1', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];

async function open(app, ready) {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, serviceWorkers: 'block', hasTouch: true, locale: 'en-US' });
  await ctx.addCookies([{ name: admin.name, value: admin.value, domain: 'getcadcraft.com', path: '/', secure: true, httpOnly: true },
    { name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/', secure: true }]);
  await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cadcraft.tour', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); } catch {} });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  page.on('console', (m) => { if (m.type() === 'error' && !/WebGL|GPU stall|GL_|favicon|status of 429/i.test(m.text())) problems.push(app + ' console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push(app + ' pageerror: ' + e.message));
  await page.goto(BASE + '/lab/' + app + (app === 'cadcraft' ? '?space=paper' : app === 'modelcraft' ? '?space=model' : ''), { waitUntil: 'load' });
  await page.waitForFunction(ready, null, { timeout: 90000 });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  const tap = async (x, y) => { await touch('touchStart', x, y); await touch('touchEnd', x, y); await sleep(120); };
  const rect = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
  const tapEl = async (sel) => { await page.locator(sel).first().scrollIntoViewIfNeeded(); const r = await rect(sel); await tap(r.x + r.w / 2, r.y + r.h / 2); };
  const key = async (...keys) => { for (const k of keys) { const b = await page.locator(`.cc-numpad [data-np="${k}"]`).boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); } };
  const padOpen = () => page.evaluate(() => !!document.querySelector('.cc-numpad'));
  /** Where the pad is against the box: whole inside the window, not over the box. */
  const placed = (sel) => page.evaluate((s) => {
    const p = document.querySelector('.cc-numpad')?.getBoundingClientRect(), b = document.querySelector(s).getBoundingClientRect(), v = window.visualViewport;
    if (!p) return { none: true };
    return { inside: p.left >= -0.5 && p.top >= -0.5 && p.right <= v.width + 0.5 && p.bottom <= v.height + 0.5, over: p.left < b.right && b.left < p.right && p.top < b.bottom && b.top < p.bottom,
      minKey: Math.min(...[...document.querySelectorAll('.cc-numpad-keys button')].map((k) => Math.min(k.offsetWidth, k.offsetHeight))), p: [p.x, p.y, p.width, p.height].map(Math.round), b: [b.x, b.y, b.width, b.height].map(Math.round) };
  }, sel);
  const shot = (n) => SHOTS && page.screenshot({ path: path.join(SHOTS, n + '.png') });
  return { ctx, page, cdp, tap, tapEl, rect, key, padOpen, placed, shot };
}

async function partcraft() {
  console.log('\n== PartCraft');
  const a = await open('partcraft', () => window.partcraft && window.partcraft.regen);
  const { page, tapEl, key, padOpen, placed } = a;
  const part = P.newPart('Block');
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: blockSketch().sk });
  P.addFeature(part, 'extrude', { sketch: sk.id, op: 'add' });
  const load = async () => {
    await page.evaluate(async (t) => { await window.partcraft.openText(t, 'Block.partcraft.json'); await window.partcraft.built(); }, JSON.stringify(part));
    await page.click('[data-tree] >> text=Extrude');
    await page.waitForSelector('[data-param-key="f2.depth"]');
    await sleep(400);
  };
  const feat = () => page.evaluate(() => window.partcraft.part.features.find((f) => f.type === 'extrude'));
  const DEPTH = 'input[data-param-key="f2.depth"]', TWIST = 'input[data-param-key="f2.twist"]';
  const val = (s) => page.inputValue(s);
  const focused = () => page.evaluate(() => { const f = document.activeElement; return f?.dataset.paramKey || f?.dataset.handleBox || f?.tagName; });
  await load();

  // (f) first, with a mouse
  await page.click(DEPTH);
  await sleep(400);
  ok(!(await padOpen()), '(f) a mouse click on the depth box opens no pad');
  await page.evaluate(() => document.activeElement?.blur());

  await tapEl(DEPTH);
  await page.waitForSelector('.cc-numpad');
  let p = await placed(DEPTH);
  ok(p.inside && !p.over && p.minKey >= 44, '(a) a finger tap on Extrude depth opens the pad beside it: inside the window, not over the box, keys 44 px or more', JSON.stringify(p));
  ok((await page.getAttribute(DEPTH, 'inputmode')) === 'none', '(a) the box asks for no system keyboard (inputmode none)');
  ok(await page.locator('.cc-numpad [data-np="mm"]').count() === 1 && await page.locator('.cc-numpad [data-np="in"]').count() === 1, 'a length box has the unit keys mm and in');
  await a.shot('pc-1-depth');
  await key('1', '2', '.', '5');
  ok((await val(DEPTH)) === '12.5', '(b) 1 2 . 5 replaces the number in the box', await val(DEPTH));
  await key('enter');
  await page.evaluate(() => window.partcraft.built());
  ok((await feat()).depth === 12.5 && !(await padOpen()), '(b) Enter builds 12.5 and closes the pad', JSON.stringify([(await feat()).depth, await padOpen()]));
  ok((await page.getAttribute(DEPTH, 'inputmode')) !== 'none', 'the box has its own inputmode again');

  // (c) sums and a minus in an equation field (the twist angle takes both)
  await sleep(600);
  await tapEl(TWIST);
  await page.waitForSelector('.cc-numpad');
  ok(await page.locator('.cc-numpad [data-np="°"]').count() === 1, 'an angle box has the degree key');
  await key('-', '3', 'enter');
  await page.evaluate(() => window.partcraft.built());
  await sleep(300);
  ok((await feat()).twist === -3, '(c) - 3 Enter gives -3', (await feat()).twist);
  await tapEl(TWIST);
  await page.waitForSelector('.cc-numpad');
  await key('(', '1', '0', '+', '5', ')', '/', '2', 'enter');
  await page.evaluate(() => window.partcraft.built());
  await sleep(300);
  ok((await feat()).twist === 7.5, '(c) (10+5)/2 Enter gives 7.5', (await feat()).twist);

  // (e) caret and backspace
  await tapEl(DEPTH);
  await page.waitForSelector('.cc-numpad');
  await key('clear', '1', '2', '5');
  await page.evaluate((s) => document.querySelector(s).setSelectionRange(2, 2), DEPTH);
  await key('back');
  ok((await val(DEPTH)) === '15', '(e) backspace with the caret in the middle takes the character before it', await val(DEPTH));
  await key('4');
  ok((await val(DEPTH)) === '145', '(e) the next digit goes in at the caret', await val(DEPTH));

  // (d) Next
  await key('next');
  await page.waitForFunction(() => window.partcraft.part.features.find((f) => f.type === 'extrude').depth === 145);
  await sleep(1800);
  const now = await focused();
  ok((await padOpen()) && now === 'f2.taper', '(d) Next takes 145 and moves the pad to the tool\'s next value box', now + ' ' + await padOpen());
  await key('esc');
  ok(!(await padOpen()), 'the pad\'s ✕ closes it (as Esc)');

  // the value box on the model
  await load();
  const HB = 'input[data-handle-box="depth"]';
  await tapEl(HB);
  await page.waitForSelector('.cc-numpad');
  p = await placed(HB);
  ok(p.inside && !p.over, 'the value box on the model opens the pad beside it', JSON.stringify(p));
  await key('3', '0', 'enter');
  await page.evaluate(() => window.partcraft.built());
  await sleep(300);
  ok((await feat()).depth === 30, 'and 3 0 Enter there sets the depth to 30', (await feat()).depth);

  // tap outside
  await tapEl(DEPTH);
  await page.waitForSelector('.cc-numpad');
  await a.tap(20, 800);
  ok(!(await padOpen()), 'a tap outside the pad and the box closes it');

  // (k) abc
  await load();
  await tapEl(DEPTH);
  await page.waitForSelector('.cc-numpad');
  await key('abc');
  ok(!(await padOpen()) && (await page.getAttribute(DEPTH, 'inputmode')) === 'text' && (await focused()) === 'f2.depth', '(k) abc closes the pad and asks for the letter keyboard for this box', await page.getAttribute(DEPTH, 'inputmode'));
  await tapEl(DEPTH);
  await sleep(300);
  ok(!(await padOpen()), '(k) a second tap in that box stays with the keyboard');
  await a.tap(20, 800);
  await tapEl(DEPTH);
  await sleep(300);
  ok(await padOpen(), '(k) after leaving the box the pad is back');

  // (g) a real keyboard
  await page.keyboard.press('7');
  await sleep(200);
  ok(!(await padOpen()), '(g) a real key press closes the pad');
  await a.tap(20, 800);
  await load();
  await tapEl(DEPTH);
  await sleep(300);
  ok(!(await padOpen()), '(g) and a later finger tap does not open it (Auto)');
  await a.tap(20, 800);
  const setMode = (m) => page.evaluate((v) => { const s = document.querySelector('select[data-cc-numpad]'); s.value = v; s.dispatchEvent(new Event('change')); }, m);
  ok(await page.locator('select[data-cc-numpad]').count() === 1, 'the setting Number pad on touch is in Settings');
  await page.evaluate(() => sessionStorage.setItem('cc-numpad-kbd', '1'));
  await page.evaluate(() => localStorage.setItem('cc-numpad', 'always'));
  await tapEl(DEPTH);
  await sleep(300);
  ok(await padOpen(), '(g) Always opens it again');
  await a.tap(20, 800);
  await setMode('never');
  await tapEl(DEPTH);
  await sleep(300);
  ok(!(await padOpen()) && (await page.getAttribute(DEPTH, 'inputmode')) !== 'none', '(g) Never: no pad, the box is left alone');
  await a.tap(20, 800);
  await setMode('auto');

  // the sketch's dimension box
  await load();
  await page.evaluate(() => { const p = window.partcraft; p.editSketch(p.part.features.find((f) => f.type === 'sketch').id); });
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await sleep(500);
  const dim = await page.evaluate(() => { const p = window.partcraft, c = p.editor.sk.constraints.find((k) => k.type === 'distance'); p.editor.editDimension(c.id); return c.id; });
  await sleep(400);
  await tapEl('[data-dim-input]');
  await sleep(400);
  ok(await padOpen() && (await page.getAttribute('[data-dim-input]', 'inputmode')) === 'none', 'the sketch dimension box opens the pad');
  if (await padOpen()) {
    await key('clear', '8', '0', 'enter');
    await sleep(500);
    const v = await page.evaluate((id) => window.partcraft.editor.sk.constraints.find((k) => k.id === id).value, dim);
    ok(v === 80, 'and 8 0 Enter sets that dimension to 80', v);
  }
  await page.evaluate(() => window.partcraft.exitSketch());

  // a field of a part's Customize form (param-form-fields.js)
  const formed = JSON.parse(JSON.stringify(part));
  formed.params = { vars: [{ name: 'wall', expr: '3' }], links: [] };
  formed.paramForm = { rows: [{ kind: 'var', name: 'wall', min: 1, max: 9 }] };
  await page.evaluate(async (t) => { await window.partcraft.openText(t, 'Formed.partcraft.json'); await window.partcraft.built(); }, JSON.stringify(formed));
  await sleep(600);
  const PF = 'input.pc-pval[data-pform="wall"]';
  if (!(await page.locator(PF).first().isVisible().catch(() => false))) await page.evaluate(() => document.querySelector('[data-param-form-open]')?.click());
  await sleep(400);
  if (await page.locator(PF).first().isVisible().catch(() => false)) {
    await page.evaluate(() => document.activeElement?.blur());
    await page.locator(PF).first().scrollIntoViewIfNeeded();
    await tapEl('input.pc-pval[data-pform="wall"]');
    await sleep(400);
    ok(await padOpen(), 'a field of the Customize form opens the pad');
    if (await padOpen()) { await key('5', 'enter'); await sleep(500); ok((await page.evaluate(() => window.partcraft.part.params.vars[0].expr)) === '5', 'and 5 Enter sets its value', await page.evaluate(() => window.partcraft.part.params.vars[0].expr)); }
  } else console.log('  note: the Customize form was not shown by this script');

  // (h) every corner of a small screen, held up and turned
  const corners = async (w, h) => {
    await page.setViewportSize({ width: w, height: h });
    await sleep(300);
    await page.evaluate(() => {
      document.querySelectorAll('.np-corner').forEach((e) => e.remove());
      const spots = { tl: 'left:2px;top:2px', tr: 'right:2px;top:2px', bl: 'left:2px;bottom:2px', br: 'right:2px;bottom:2px', mid: 'left:calc(50% - 45px);top:calc(50% - 15px)' };
      for (const [k, css] of Object.entries(spots)) { const i = document.createElement('input'); i.className = 'np-corner'; i.id = 'np-' + k; i.inputMode = 'decimal'; i.style.cssText = 'position:fixed;width:90px;height:30px;z-index:100000;' + css; document.body.append(i); }
    });
    const bad = [];
    for (const k of ['tl', 'tr', 'bl', 'br', 'mid']) {
      await tapEl('#np-' + k);
      await sleep(250);
      const q = await placed('#np-' + k);
      if (q.none || !q.inside || q.over) bad.push(k + ' ' + JSON.stringify(q));
      if (k === 'mid') await a.shot(`pc-2-${w}x${h}`);
      await page.evaluate(() => document.activeElement?.blur());
      await key('esc').catch(() => {});
    }
    ok(!bad.length, `(h) ${w} × ${h}: in each corner and the middle the pad is whole inside the screen and off the box`, bad.join('; '));
  };
  await corners(360, 640);
  await corners(640, 360);
  // turned while open
  await page.setViewportSize({ width: 360, height: 640 });
  await tapEl('#np-br');
  await sleep(250);
  await page.setViewportSize({ width: 640, height: 360 });
  await sleep(500);
  const q = await placed('#np-br');
  ok(q.inside && !q.over, '(h) turning the screen with the pad open places it again', JSON.stringify(q));
  await a.ctx.close();
}

async function modelcraft() {
  console.log('\n== ModelCraft');
  const a = await open('modelcraft', () => window.modelcraft?.model && window.ccInput?.current());
  const { page, tapEl, key, padOpen, placed, rect } = a;
  await a.tap(700, 15); await sleep(2000);
  await page.evaluate(() => { const h = document.querySelector('[data-hint]'); if (h) h.hidden = true; });
  await page.selectOption('[data-units]', 'mm');
  await page.evaluate(() => window.modelcraft.tools.set('rect'));
  await sleep(800);
  if ((await page.evaluate(() => window.modelcraft.tools.name)) !== 'rect') await page.evaluate(() => window.modelcraft.tools.set('rectangle'));
  const o2 = await page.evaluate(() => { const r = window.modelcraft.ui.over.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  // the first finger on the drawing settles the touch layout (the existing touch tests do the same): then choose the tool again
  await a.tap(o2.x + o2.w * 0.3, o2.y + o2.h * 0.3);
  await sleep(1500);
  await page.keyboard.press('Escape');
  await page.evaluate(() => { sessionStorage.removeItem('cc-numpad-kbd'); window.modelcraft.tools.set('select'); window.modelcraft.tools.set('rect'); });
  await sleep(500);
  await a.tap(o2.x + o2.w * 0.45, o2.y + o2.h * 0.6);
  await tapEl('[data-vcb]');
  await page.waitForSelector('.cc-numpad', { timeout: 5000 }).catch(() => {});
  ok(await padOpen(), 'a finger tap on the value box opens the pad', await page.evaluate(() => window.modelcraft.tools.name));
  const p = await placed('[data-vcb]');
  ok(p.inside && !p.over && p.minKey >= 44, 'it is inside the window and off the box', JSON.stringify(p));
  ok((await page.getAttribute('[data-vcb]', 'inputmode')) === 'none', 'the value box asks for no system keyboard');
  for (const k of ['x', ',', '\'', '"', 'mm']) ok(await page.evaluate((q) => [...document.querySelectorAll('.cc-numpad [data-np]')].filter((b) => b.dataset.np === q).length === 1, k), `the value box's pad has the key ${k}`);
  await a.shot('mc-1-vcb');
  await key('2', '0', '0', ',', '1', '0', '0');
  await key('enter');
  await sleep(600);
  // the model keeps metres
  const size = await page.evaluate(() => { const v = [...window.modelcraft.model.context([]).def.verts.values()]; return v.length ? [0, 1, 2].map((i) => 1000 * (Math.max(...v.map((q) => q[i])) - Math.min(...v.map((q) => q[i])))) : []; });
  const s = size.map(Math.round).sort((x, y) => y - x);
  ok(s[0] === 200 && s[1] === 100 && s[2] === 0 && !(await padOpen()), '(i) a rectangle drawn by touch with 2 0 0 , 1 0 0 Enter is 200 by 100', JSON.stringify(size));
  // abc: the pad's key and the toggle are one choice
  await tapEl('[data-vcb]');
  await page.waitForSelector('.cc-numpad');
  await key('abc');
  ok(!(await padOpen()) && (await page.getAttribute('[data-vcb]', 'inputmode')) === 'text' && (await page.getAttribute('[data-vcb-kbd]', 'aria-pressed')) === 'true', '(k) abc on the pad is the abc toggle: letters, and the toggle shows pressed');
  await a.tap(700, 15);
  await tapEl('[data-vcb]');
  await sleep(300);
  ok(!(await padOpen()), '(k) with letters chosen the value box keeps the system keyboard');
  await a.tap(700, 15);
  await tapEl('[data-vcb-kbd]');
  await tapEl('[data-vcb]');
  await sleep(300);
  ok(await padOpen(), '(k) the toggle back to numbers brings the pad back');
  ok(await page.locator('select[data-cc-numpad]').count() === 1, 'the setting Number pad on touch is in Settings');
  // a number field of a dialog (Settings): type=number, inside a modal dialog
  await page.evaluate(() => document.querySelector('[data-settings-open]').click());
  await sleep(1000);
  const found = await page.evaluate(() => {
    const d = document.querySelector('[data-app-settings]'), i = d?.querySelector('input[name="mcReduceLimit"]');
    if (!i) return false;
    d.querySelector(`[data-settings-tab="${i.closest('[data-settings-pane]')?.dataset.settingsPane}"]`)?.click();
    for (const g of d.querySelectorAll('[aria-expanded="false"]')) g.click();
    i.closest('fieldset')?.classList.remove('shell-sec-off');   // the dialog shows one group of settings at a time
    i.scrollIntoView({ block: 'center' });
    const q = document.querySelector('[data-app-settings]');
    return !!i.getClientRects().length;
  });
  if (found) {
    await sleep(300);
    await tapEl('input[name="mcReduceLimit"]');
    await sleep(300);
    ok(await padOpen(), 'a number field in a dialog opens the pad');
    await key('clear', '5', '0', '0', '0');
    ok((await page.inputValue('input[name="mcReduceLimit"]')) === '5000', 'and takes the keys there', await page.inputValue('input[name="mcReduceLimit"]'));
    await a.shot('mc-2-dialog');
    await key('enter');
    ok((await page.getAttribute('input[name="mcReduceLimit"]', 'type')) === 'number', 'the field is a number box again after');
  } else console.log('  note: the Settings number field was not reachable by this script');
  await a.ctx.close();
}

async function cadcraft() {
  console.log('\n== CadCraft');
  const a = await open('cadcraft', () => !!window.cadcraft && !!window.cadcraft.host.touchCrosshair);
  const { page, tapEl, key, padOpen, placed } = a;
  await page.evaluate(() => { window.cadcraft.host.touchCrosshair.set({ mode: 'off' }); for (const n of ['osnap', 'gsnap', 'ortho', 'polar', 'otrack']) { const b = document.querySelector('[data-toggle="' + n + '"]'); if (b?.getAttribute('aria-pressed') === 'true') b.click(); } const d = document.querySelector('[data-toggle="dyn"]'); if (d && d.getAttribute('aria-pressed') !== 'true') d.click(); });
  await page.waitForSelector('[data-over]', { state: 'attached' }).catch(async (e) => { console.log('  note: ' + page.url() + ' ' + await page.evaluate(() => document.body.innerText.slice(0, 300))); throw e; });
  const r = await page.evaluate(() => { const b = document.querySelector('[data-over]').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
  const lines = () => page.evaluate(() => window.cadcraft.doc.all().filter((e) => e.type === 'line').map((e) => Math.hypot(e.x2 - e.x1, e.y2 - e.y1)));
  await a.tap(r.x + 5, r.y + 5);
  await page.keyboard.press('Escape').catch(() => {});
  await page.evaluate(() => { sessionStorage.removeItem('cc-numpad-kbd'); window.cadcraft.engine.run('LINE'); });
  await a.tap(r.x + r.w * 0.3, r.y + r.h * 0.5);
  await page.waitForSelector('.cc-dyn-f', { state: 'visible', timeout: 5000 }).catch(() => {});
  await sleep(500);
  await tapEl('.cc-dyn-f.is-active');
  await page.waitForSelector('.cc-numpad', { timeout: 5000 }).catch(() => {});
  ok(await padOpen(), 'a finger tap on the value by the crosshair opens the pad');
  const p = await placed('.cc-dyn-type');
  ok(p.inside && !p.over, 'beside it, off the box', JSON.stringify(p));
  ok(await page.evaluate(() => getComputedStyle(document.querySelector('.cc-keyrow > .is-enter')).display === 'none'), 'the key row hides its Enter while the pad is open');
  await a.shot('cc-1-dyn');
  await key('5', '0', 'next');
  await sleep(300);
  ok(await padOpen(), '(d) Next locks the length and moves to the angle');
  await key('0', 'enter');
  await sleep(600);
  const l = await lines();
  ok(l.length === 1 && Math.abs(l[0] - 50) < 1e-6 && !(await padOpen()), '(j) a line by touch with its length typed on the pad is 50 long', JSON.stringify(l));
  await page.evaluate(() => window.cadcraft.engine.cancel?.());
  ok(await page.evaluate(() => getComputedStyle(document.querySelector('.cc-keyrow > .is-enter')).display !== 'none'), 'the key row\'s Enter is back after it closes');
  await tapEl('[data-cmd-input]');
  await sleep(300);
  ok(!(await padOpen()), 'the command line keeps the system keyboard: no pad');
  // a number box of a panel
  const PANEL = '[data-props] input[type="number"], .pg-input.pg-num';
  if (await page.locator(PANEL).count()) {
    await page.locator(PANEL).first().scrollIntoViewIfNeeded();
    await page.evaluate(() => document.activeElement?.blur());
    await tapEl('.pg-input.pg-num');
    await sleep(400);
    ok(await padOpen(), 'a number box of the properties panel opens the pad');
    await key('esc');
  }
  ok(await page.locator('select[data-cc-numpad]').count() === 1, 'the setting Number pad on touch is in Settings');
  await a.ctx.close();
}

try {
  const run = { partcraft, modelcraft, cadcraft };
  for (const app of apps) {
    try { await run[app](); } catch (e) { fail++; console.log('  FAIL ' + app + ' stopped: ' + e.message.split('\n').slice(0, 4).join(' | ')); }
  }
  ok(problems.length === 0, 'no console errors', problems.join('\n    '));
} finally { await browser.close(); }
console.log(`\nbrowser-numpad: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
