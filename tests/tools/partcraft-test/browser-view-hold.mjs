#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-view-hold.mjs — 0.16 MW.1249 at /lab/partcraft with real mouse, keyboard and (CDP) touch input: Hold this view /
 * Release the view, and Shift+Alt keeping the view level while turning freely.
 *   node tools/partcraft-test/browser-view-hold.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, F } = h;
const D = 180 / Math.PI;
const cam = () => pc(() => {
  const v = window.partcraft.view; v.camera.updateMatrixWorld();
  const e = v.camera.matrixWorld.elements;
  return { f: [-e[8], -e[9], -e[10]], u: [e[4], e[5], e[6]], t: v.controls.target.toArray(), zoom: v.camera.zoom, half: (v.viewHalf || v.size) / v.camera.zoom, held: v.held?.side || null, persp: !!v.camera.isPerspectiveCamera };
});
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b) / Math.hypot(...a) / Math.hypot(...b)))) * D;
const turned = (a, b) => Math.max(angle(a.f, b.f), angle(a.u, b.u));
const moved = (a, b) => Math.hypot(a.t[0] - b.t[0], a.t[1] - b.t[1], a.t[2] - b.t[2]);
let R;
const box = async () => { R = await pc(() => { const r = window.partcraft.view.canvas.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }); };
const at = (dx, dy) => [R.x + R.w / 2 + dx, R.y + R.h / 2 + dy];
async function drag(from, to, button = 'left', steps = 12) {
  await page.mouse.move(...from); await page.mouse.down({ button }); await page.mouse.move(...to, { steps }); await page.mouse.up({ button });
  await page.waitForTimeout(80);
}
const during = async (button = 'left') => { const a = await cam(); await drag(at(-60, 120), at(40, 150), button); return [a, await cam()]; };
const view = async (n) => { await pc((n) => { window.partcraft.view.view(n); }, n); await page.waitForTimeout(80); };
const status = () => h.statusText();
const lock = () => pc(() => { const l = document.querySelector('.pc-view-lock'); return l && !l.hidden && l.offsetParent ? l.title : null; });
const cubeClick = async (sel) => { await page.click(sel); await page.waitForTimeout(700); };
const menu = async (act) => {
  await page.click('[data-viewcube] svg', { button: 'right' });
  await page.waitForTimeout(150);
  await page.click(`[data-home-act="${act}"]`);
  await page.waitForTimeout(150);
};
const toolHidden = (c) => pc((c) => [...document.querySelectorAll(`[data-cmd="${c}"]`)].every((b) => b.hidden), c);
const cmd = (c) => pc((c) => document.querySelector(`[data-cmd="${c}"]`).click(), c);

try {
  await pc(() => localStorage.removeItem('partcraft.settings'));
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Flange.partcraft.json'), JSON.stringify(F.flange().part));
  await h.built();
  await box();

  console.log('\n== a view off a side is refused');
  await view('iso');
  await menu('hold');
  ok((await cam()).held === null && (await status()).includes('Look from a side first.'), 'iso: ' + (await status()));

  console.log('\n== Front, Hold this view from the cube menu');
  await view('front');
  await drag(at(-60, 120), at(20, 140), 'right');   // pan first: what Release brings back
  const before = await cam();
  await menu('hold');
  let a = await cam();
  ok(a.held === 'front' && !a.persp, 'held on Front, parallel projection');
  ok((await status()).includes('View held on Front. Pan and zoom still work.'), 'status: ' + (await status()));
  ok((await lock()) === 'View held on Front', 'the lock on the cube: ' + (await lock()));
  ok((await toolHidden('view-hold')) && !(await toolHidden('view-release')), 'View menu shows Release, not Hold');
  await h.shot('mw1249-held');

  console.log('\n== held: no turning, pan and zoom work');
  await pc(() => { document.querySelector('.pc-status').dataset.x = ''; });
  let [p, q] = await during('left');
  ok(turned(p, q) < 1e-6 && moved(p, q) < 1e-9, `left drag does not turn (${turned(p, q).toFixed(4)}°)`);
  ok((await status()).includes('View held on Front'), 'the hint again on the first try');
  [p, q] = await during('right');
  ok(turned(p, q) < 1e-6 && moved(p, q) > 1, 'right drag pans');
  p = await cam(); await page.mouse.move(...at(0, 100)); await page.mouse.wheel(0, -300); await page.waitForTimeout(200); q = await cam();
  ok(q.zoom > p.zoom * 1.1 && turned(p, q) < 1e-6, `wheel zooms (×${(q.zoom / p.zoom).toFixed(2)})`);
  await page.keyboard.down('Shift'); [p, q] = await during('left'); await page.keyboard.up('Shift');
  ok(turned(p, q) < 1e-6 && moved(p, q) > 1, 'Shift + left drag still pans');
  await page.focus('.pc-gl').catch(() => {});
  p = await cam(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp'); await pc(() => window.partcraft.view.orbitBy(30, 10)); await page.waitForTimeout(100); q = await cam();
  ok(turned(p, q) < 1e-6, 'keys that turn do not');
  // the cube's own drag, from its Front face
  const cube = await page.locator('[data-viewcube] svg').boundingBox();
  const mid = [cube.x + cube.width / 2, cube.y + cube.height / 2];
  p = await cam(); await drag(mid, [mid[0] + 40, mid[1] + 25]); q = await cam();
  ok(turned(p, q) < 1e-6 && q.held === 'front', 'dragging the cube does not turn');

  console.log('\n== another side while held');
  await page.click('[data-viewcube] [data-vc-step="right"] .vc-hit', { force: true });
  await page.waitForTimeout(700);
  q = await cam();
  ok(q.held === 'right' && angle(q.f, [-1, 0, 0]) < 0.1, 'the cube\'s arrow goes to Right and stays held: ' + q.held);
  ok((await lock()) === 'View held on Right', 'lock: ' + (await lock()));
  await view('top'); q = await cam();
  ok(q.held === 'top', 'View › Top while held goes there and stays held');
  await view('right');
  [p, q] = await during('left');
  ok(turned(p, q) < 1e-6 && q.held === 'right', 'still cannot turn on Right');
  // roll keeps the hold
  await cmd('view-roll-right'); await page.waitForTimeout(100); q = await cam();
  ok(q.held === 'right' && angle(q.u, p.u) > 5 && angle(q.f, p.f) < 0.01, 'Roll keeps the hold');

  console.log('\n== release: back to the view before the hold');
  await menu('release');
  await page.waitForTimeout(600);
  a = await cam();
  ok(a.held === null && turned(before, a) < 0.1 && moved(before, a) < 1e-6 && Math.abs(a.half / before.half - 1) < 1e-9, `back to Front with its pan and zoom (turned ${turned(before, a).toFixed(3)}°, moved ${moved(before, a).toExponential(1)})`);
  ok((await lock()) === null && (await status()).includes('View released.'), 'lock gone, status: ' + (await status()));
  [p, q] = await during('left');
  ok(turned(p, q) > 5, `turning works again (${turned(p, q).toFixed(1)}°)`);

  console.log('\n== Orientation menu, Find a command, Escape');
  await view('back');
  await cmd('view-hold'); await page.waitForTimeout(100);
  ok((await cam()).held === 'back', 'the View menu entry holds');
  await page.click('.pc-gl', { position: { x: 20, y: R.h / 2 } });
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  ok((await cam()).held === null, 'Escape releases');
  await view('front'); await cmd('view-hold');
  await page.keyboard.press('m'); await page.waitForTimeout(200);
  const measuring = await pc(() => document.querySelector('[data-cmd="view-measure"]').getAttribute('aria-checked'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok(measuring === 'true' && (await cam()).held === 'front', 'with Measure running, Escape goes to Measure and the view stays held');
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  ok((await cam()).held === null, 'the next Escape releases');
  await view('front'); await cmd('view-hold');
  await view('iso');
  ok((await cam()).held === null && (await lock()) === null, 'View › Isometric ends the hold');

  console.log('\n== a named view and a sketch end the hold without the turn back');
  await view('top'); await cmd('view-home-set'); await view('front'); await cmd('view-hold');
  await cmd('view-home'); await page.waitForTimeout(700); q = await cam();
  ok(q.held === null && angle(q.f, [0, -1, 0]) < 0.1, 'Home view (saved on Top) ends the hold and goes there');
  await view('front'); await cmd('view-hold');
  await pc(() => window.partcraft.view.setSketch({ o: [0, 0, 0], x: [1, 0, 0], y: [0, 0, -1], n: [0, 1, 0] }, { cx: 0, cy: 0, s: 4 }));
  ok((await pc(() => window.partcraft.view.held)) === null, 'starting a sketch ends the hold');
  await pc(() => window.partcraft.view.setSketch(null));
  await view('front');
  ok((await pc(() => window.partcraft.view.controls.enableRotate)) === true, 'turning is on again');
  ok(!(await pc(() => /held|viewHold/i.test(JSON.stringify(window.partcraft.part)))), 'the hold is not in the part');

  console.log('\n== Find a command, and the four-view layout');
  await view('front');
  await page.keyboard.press('Control+k'); await page.waitForTimeout(300); await page.keyboard.type('hold this view'); await page.waitForTimeout(300);
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  ok((await cam()).held === 'front', 'Find a command: Hold this view');
  await page.keyboard.press('Control+k'); await page.waitForTimeout(300); await page.keyboard.type('release the view'); await page.waitForTimeout(300);
  await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  ok((await cam()).held === null, 'Find a command: Release the view');
  await view('front'); await cmd('view-hold');
  await pc(async () => {
    const src = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/view3d\.js/.test(n));
    const m = await import(new URL('viewports-partcraft.js', src).href);
    const v = window.partcraft.view;
    window.testViews = m.createViewports({ stage: v.canvas.parentElement, getView: () => v, getCanvas: () => v.canvas, t: (k) => k });
    window.testViews.set('four');
  });
  await page.waitForTimeout(600);
  ok((await pc(() => window.testViews.layout)) === 'four' && (await cam()).held === null, 'entering four views ends the hold');
  await cmd('view-hold'); await page.waitForTimeout(150);
  ok((await cam()).held === null && (await status()).includes('works with one view'), 'four views: refused in words: ' + (await status()));
  await pc(() => window.testViews.set('single'));
  await page.waitForTimeout(300); await box();

  console.log('\n== touch: two fingers cannot turn a held view, pinch zooms');
  await pc(() => { const s = window.partcraft.settings; window.partcraft.view.setViewPrefs({ ...s, touchTwo: 'turn' }); });
  await view('front'); await cmd('view-hold');
  const cdp = await h.ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 4, radiusY: 4, force: 1 })) });
  const fingers = async (from, to, n = 10) => {
    for (let k = 1; k <= from.length; k++) await touch('touchStart', from.slice(0, k));
    for (let i = 1; i <= n; i++) await touch('touchMove', from.map((pt, j) => [pt[0] + (to[j][0] - pt[0]) * i / n, pt[1] + (to[j][1] - pt[1]) * i / n]));
    await touch('touchEnd', []);
    await page.waitForTimeout(150);
  };
  p = await cam(); await fingers([at(-60, 140), at(60, 140)], [at(30, 140), at(150, 140)]); q = await cam();
  ok(turned(p, q) < 1e-6, `two fingers do not turn (${turned(p, q).toFixed(4)}°)`);
  p = await cam(); await fingers([at(-40, 140), at(40, 140)], [at(-140, 140), at(140, 140)]); q = await cam();
  ok(q.zoom > p.zoom * 1.5 && turned(p, q) < 1e-6, `pinch zooms (×${(q.zoom / p.zoom).toFixed(2)})`);
  p = await cam(); await fingers([at(-80, 140)], [at(55, 140)]); q = await cam();
  ok(turned(p, q) < 1e-6 && q.held === 'front', 'one finger does not turn');
  await page.mouse.click(...at(0, 200));

  console.log('\n== the level key (Turning style Free)');
  await page.click('[data-settings-open]');
  await page.waitForSelector('dialog[data-app-settings][open]');
  await page.click('[data-settings-tab="app"]');
  await pc(() => {
    const fs = document.querySelector('[data-pc-move]').closest('[data-settings-pane] > *');
    [...document.querySelectorAll('dialog[data-app-settings] .shell-sec-nav button')].find((x) => x.ccSet === fs)?.click();
  });
  ok((await page.textContent('[data-pc-move]')).includes('Shift+Alt'), 'the settings page names the key under Turning style');
  await h.shot('mw1249-settings');
  await page.click('label:has(input[name="pcTurnStyle"][value="free"])');
  await page.click('dialog[data-app-settings] button[type="submit"].btn-plot');
  await page.waitForTimeout(150); await box();
  const tiltNow = (c) => { // the picture's lean: the screen's right has a world-up part when the model is tilted sideways
    const r = [c.f[1] * c.u[2] - c.f[2] * c.u[1], c.f[2] * c.u[0] - c.f[0] * c.u[2], c.f[0] * c.u[1] - c.f[1] * c.u[0]];
    return Math.asin(Math.max(-1, Math.min(1, r[1]))) * D;
  };
  await view('iso');
  await drag(at(-150, -60), at(60, 120)); await drag(at(-100, 100), at(120, 60));
  a = await cam();
  ok(Math.abs(tiltNow(a)) > 3, `free: the model tilts (${tiltNow(a).toFixed(1)}°)`);
  // key down before the press
  await page.keyboard.down('Alt'); await page.keyboard.down('Shift');
  await page.mouse.move(...at(-60, 140)); await page.mouse.down();
  const leans = [];
  for (let x = -50; x <= 60; x += 10) { await page.mouse.move(...at(x, 140 + (x + 60) / 4)); leans.push(Math.abs(tiltNow(await cam()))); }
  b0: { const b = await cam(); ok(Math.max(...leans) < 0.05 && angle(a.f, b.f) > 5 && moved(a, b) < 1e-6, `Shift+Alt held: level all through the drag (worst lean ${Math.max(...leans).toExponential(1)}°), and it turned ${angle(a.f, b.f).toFixed(0)}° about the target`); }
  // let go mid-drag: free turning goes on from there
  const level = await cam();
  await page.keyboard.up('Shift'); await page.keyboard.up('Alt');
  await page.mouse.move(...at(61, 171));
  const first = await cam();
  ok(angle(level.f, first.f) < 1.5 && angle(level.u, first.u) < 1.5, `keys let go mid-drag: no jump (${turned(level, first).toFixed(2)}° for 1 px)`);
  await page.mouse.move(...at(-60, -60), { steps: 14 });
  let c = await cam();
  ok(Math.abs(tiltNow(c)) > 3, `then it turns freely again (lean ${tiltNow(c).toFixed(1)}°)`);
  // pressed again mid-drag: level again
  await page.keyboard.down('Shift'); await page.keyboard.down('Alt');
  await page.mouse.move(...at(-40, -50), { steps: 3 });
  c = await cam();
  ok(Math.abs(tiltNow(c)) < 0.05, `pressed mid-drag: the view levels (lean ${tiltNow(c).toExponential(1)}°)`);
  await page.mouse.up(); await page.keyboard.up('Shift'); await page.keyboard.up('Alt');
  await h.shot('mw1249-level');

  console.log('\n== with Turning style Upright the key does nothing');
  await pc(() => { const s = window.partcraft.settings; s.turnStyle = 'upright'; window.partcraft.view.setViewPrefs(s); });
  await view('iso');
  a = await cam();
  await page.keyboard.down('Shift'); await page.keyboard.down('Alt');
  await drag(at(-60, 140), at(40, 150));
  await page.keyboard.up('Shift'); await page.keyboard.up('Alt');
  let b = await cam();
  ok(turned(a, b) < 0.01 && moved(a, b) > 1, 'Upright: Shift+Alt+drag is the Shift drag it was (pans)');
  await pc(() => localStorage.removeItem('partcraft.settings'));

  const errs = h.problems.filter((x) => !/favicon|429|Failed to load resource/.test(x));
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' | ') : ''));
} catch (err) {
  await h.failed(err);
}
await h.finish();
