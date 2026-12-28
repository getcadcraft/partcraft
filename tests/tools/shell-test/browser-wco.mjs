// SPDX-License-Identifier: Apache-2.0
// 0.17 FX.1396: one title bar in an installed web app (assets/scripts/app-wco.js). Every app, classic and every built-in layout, in /lab.
// runs-as: root
// lane: browser
// A test browser cannot be an installed app with the overlay on, so navigator.windowControlsOverlay is stood in for (buttons 150 x 33 at the right);
// the manifest itself is read by the real browser. Checked per page: the top row becomes the title bar, nothing that can be clicked lies under the
// window buttons, the row drags and its controls do not, and turning the overlay off puts every padding back.
//   tools/gpu-remote/run.sh --session fx1396-wco --lab --timeout 1500 -- tools/shell-test/browser-wco.mjs [--apps a,b] [--layouts x,y]
import fs from 'node:fs';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const APPS = arg('--apps', 'cadcraft,bimcraft,modelcraft,markupcraft,takeoffcraft,civilcraft,detailcraft,partcraft').split(',');
const LAYOUTS = arg('--layouts', 'classic,docked,toolbox,autorev,duncan,vector,sketch,rhino,pro-cad1,pro-cad2,pro-cad3,pro-cad4,simple,rail,focus').split(',');
const SHOTS = 'tmp/wco'; fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };

const standIn = () => {
  const w = new EventTarget(); w.visible = true; w.left = 0;
  w.getTitlebarAreaRect = () => new DOMRect(w.left, 0, innerWidth - 150 - w.left, 33);
  Object.defineProperty(navigator, 'windowControlsOverlay', { configurable: true, value: w });
  try { localStorage.setItem('cadcraft.tour', 'skipped'); } catch {}
};
const set = (page, v) => page.evaluate((v) => { Object.assign(navigator.windowControlsOverlay, v); navigator.windowControlsOverlay.dispatchEvent(new Event('geometrychange')); }, v).then(() => page.waitForTimeout(600));
const read = (page) => page.evaluate(() => {
  const bar = document.querySelector('[data-cc-wco-bar]'), buttons = innerWidth - 150;
  const name = (n) => n.tagName.toLowerCase() + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const region = (n) => getComputedStyle(n).getPropertyValue('app-region') || getComputedStyle(n).getPropertyValue('-webkit-app-region');
  const under = [], dragging = [];
  for (const n of document.querySelectorAll('a, button, input, select, summary, [role=tab], [role=menuitem]')) {
    const r = n.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(n).visibility === 'hidden' || n.closest('details:not([open]) > :not(summary)') || r.right <= buttons + 1 || r.left >= innerWidth || r.top >= 32 || r.bottom <= 1) continue;
    const at = document.elementFromPoint(Math.min(innerWidth - 2, Math.max(r.left + r.width / 2, buttons + 2)), Math.max(1, Math.min(31, r.top + r.height / 2)));
    if (at && (n === at || n.contains(at))) under.push(name(n) + ' ' + (n.getAttribute('aria-label') || n.textContent || '').trim().slice(0, 30));
  }
  let controls = 0, left = null, right = null, overflow = 0;
  if (bar) {
    const b = bar.getBoundingClientRect(), cs = getComputedStyle(bar);
    for (const n of bar.querySelectorAll('a, button, input, select, summary')) { if (!n.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true }) || n.closest('details:not([open]) > :not(summary)')) continue; controls++; if (region(n) !== 'no-drag') dragging.push(name(n)); const r = n.getBoundingClientRect(); if (r.width && r.right > b.right - parseFloat(cs.paddingRight) + 2) overflow++; }
    left = parseFloat(cs.paddingLeft); right = parseFloat(cs.paddingRight);
  }
  return { on: document.documentElement.classList.contains('cc-wco'), strip: document.documentElement.classList.contains('cc-wco-strip'), bar: bar ? name(bar) : null,
    top: bar ? Math.round(bar.getBoundingClientRect().top) : null, height: bar ? Math.round(bar.getBoundingClientRect().height) : null, region: bar ? region(bar) : null,
    left, right, controls, dragging, overflow, under, layout: [...document.body.classList].find((c) => c.startsWith('ws-layout-'))?.slice(10) || 'classic',
    theme: document.querySelector('meta[name="theme-color"]')?.content || null, width: innerWidth };
});

const browser = await launch({ webgl: true });
const open = async (app, layout, { fake = true, width = 1366 } = {}) => {
  const ctx = await browser.newContext({ viewport: { width, height: 768 }, serviceWorkers: 'block' }); await ctx.addCookies(labCookie());
  if (fake) await ctx.addInitScript(standIn); else await ctx.addInitScript(() => Object.defineProperty(navigator, 'windowControlsOverlay', { configurable: true, value: undefined }));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '/lab/' + app + (layout === 'classic' ? '' : '?workspace=' + layout), { waitUntil: 'load', timeout: 90000 });
  if (layout !== 'classic') await page.waitForFunction(() => !document.documentElement.hasAttribute('data-cc-ws-boot'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(2500);
  return { ctx, page, errors };
};
const one = async (app, layout) => {
  const tag = app + ' ' + layout;
  try {
    const { ctx, page, errors } = await open(app, layout);
    const r = await read(page);
    console.log(tag, JSON.stringify(r));
    ok(r.on, tag + ': the overlay class is on');
    if (layout === 'focus') ok(r.strip && !r.bar, tag + ': no top row (floating tools only), so a drag strip holds the title bar height');
    else {
      ok(r.bar && !r.strip, tag + ': a top row is the title bar');
      ok(r.top === 0 && r.height >= 33, tag + ': at the top, title bar height (top ' + r.top + ', ' + r.height + ')');
      ok(r.region === 'drag', tag + ': the row drags (' + r.region + ')');
      ok(!r.dragging.length, tag + ': controls do not drag: ' + r.dragging.slice(0, 5));
      ok(r.right >= 150, tag + ': room left for the window buttons (' + r.right + ')');
    }
    ok(!r.under.length, tag + ': nothing clickable under the window buttons: ' + r.under.slice(0, 6));
    ok(!r.overflow, tag + ': ' + r.overflow + ' control(s) pushed past the row');
    if (app === 'cadcraft' || layout === 'pro-cad1') {
      await page.evaluate(() => { const d = document.createElement('div'); d.id = 'fake-buttons'; d.textContent = '⌄  —  □  ✕'; d.style.cssText = 'position:fixed;top:0;right:0;width:150px;height:33px;z-index:2147483647;background:' + (document.querySelector('meta[name="theme-color"]')?.content || '#17202B') + ';color:#888;font:14px sans-serif;text-align:center;line-height:33px;outline:1px dashed #f0f'; document.body.append(d); });
      await page.screenshot({ path: SHOTS + '/' + app + '-' + layout + '.png' });
      await page.evaluate(() => document.getElementById('fake-buttons').remove());
    }
    await set(page, { left: 80 });   // macOS: the buttons at the left
    const m = await read(page);
    if (layout !== 'focus') ok(m.left >= 80 && m.right >= 150, tag + ': room at the left too (' + m.left + ')');
    await set(page, { left: 0, visible: false });
    const off = await read(page);
    const left = await page.evaluate(() => [...document.querySelectorAll('.ws-top > *, body > .app-bar')].filter((n) => ['padding-left', 'padding-right', 'min-height', 'box-sizing'].some((p) => n.style.getPropertyPriority(p) === 'important')).map((n) => n.className));
    ok(!off.on && !off.bar && !left.length, tag + ': overlay off takes it all away ' + left);
    const plain = await open(app, layout, { fake: false });
    const none = await read(plain.page);
    ok(!none.on && !none.bar, tag + ': a browser without the API is untouched');
    const mine = errors.filter((e) => /wco|windowControls|getTitlebarAreaRect/i.test(e));
    ok(!mine.length, tag + ': no errors from the script ' + mine);
    await plain.ctx.close(); await ctx.close();
  } catch (e) { ok(false, tag + ': ' + e.message.split('\n')[0]); }
};

const jobs = APPS.flatMap((a) => LAYOUTS.map((l) => [a, l]));
await Promise.all([0, 1, 2].map(async () => { for (let j; (j = jobs.shift());) await one(...j); }));

// The manifest, as the browser itself reads it, and narrow windows (the bars fold).
for (const app of APPS) {
  const { ctx, page } = await open(app, 'classic', { width: 900 });
  const cdp = await ctx.newCDPSession(page);
  const m = await cdp.send('Page.getAppManifest');
  const j = m.data ? JSON.parse(m.data) : {};
  ok(j.id === '/lab/' + app && j.display_override?.[0] === 'window-controls-overlay' && !m.errors.length, app + ': lab manifest read by the browser ' + JSON.stringify(m.errors));
  const inst = await cdp.send('Page.getInstallabilityErrors').catch((e) => ({ installabilityErrors: e.message }));
  console.log(app, 'installability', JSON.stringify(inst.installabilityErrors));
  const r = await read(page);
  ok(r.bar && !r.under.length && !r.overflow, app + ' 900 px: ' + JSON.stringify(r));
  await page.screenshot({ path: SHOTS + '/' + app + '-900.png' });
  await ctx.close();
}
await browser.close();
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
