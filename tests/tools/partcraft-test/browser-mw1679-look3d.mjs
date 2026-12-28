#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1679-look3d.mjs — MW.1679 on /lab/partcraft: Settings › 3D look (Classic / Soft). Classic is compared pixel by pixel with the
 * view as it was before the looks (tmp/mw1679/view3d-before.js, served in place of view3d.js for the first pictures, when it is there).
 *   node tools/partcraft-test/browser-mw1679-look3d.mjs            (MW_PHASE=1 the samples, =2 themes, styles, reload; unset = both;
 *   MW_ONLY=angle,tray picks samples: a loaded server needs the parts apart)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const { state } = cliArgs();
const PHASE = process.env.MW_PHASE || '', ONLY = (process.env.MW_ONLY || '').split(',').filter(Boolean);
const beforeFile = path.join(REPO, 'tmp/mw1679/view3d-before.js');
const before = fs.existsSync(beforeFile) ? fs.readFileSync(beforeFile, 'utf8') + '\nView3D.prototype.setLook = function () {}; View3D.prototype.setLights = function () {}; View3D.prototype.lookIsPlain = function () { return false; };\n' : null;
let serveBefore = !!before && (!PHASE || PHASE === '1');
const h = await startHarness({ state, out: path.join(REPO, 'tmp/mw1679/shots'), exact: false, init: async (ctx) => {
  await ctx.route(/\/partcraft\/dev\/view3d\.js/, (route) => (serveBefore ? route.fulfill({ body: before, contentType: 'text/javascript' }) : route.continue()));
} });
const { page, ok, pc, built, shot } = h;
const settle = async () => { await built(); await page.waitForTimeout(500); };

const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const A = await import(DEV + 'assembly.js');
const box = (id, name, at, l, w, hh, op = 'add') => ({ id, type: 'shape', kind: 'box', name, plane: { kind: 'base', name: 'top' }, at, op, length: l, width: w, height: hh, centred: false });
const doc = (name, features) => ({ format: 'partcraft', version: 2, name, units: 'mm', resolution: 64, seq: features.length + 2, rollback: null, features });
// sample 1: a plate with a wall (one long inside corner); sample 2: a tray (four walls)
const L = JSON.stringify(doc('Angle', [box('f1', 'Plate', [0, 0], 60, 40, 8), box('f2', 'Wall', [0, 0], 12, 40, 35)]));
const tray = JSON.stringify(doc('Tray', [box('f1', 'Floor', [0, 0], 50, 50, 6), box('f2', 'W1', [0, 0], 50, 6, 24), box('f3', 'W2', [0, 44], 50, 6, 24), box('f4', 'W3', [0, 0], 6, 50, 24), box('f5', 'W4', [44, 0], 6, 50, 24)]));
const asm = A.newAssembly('Two');
const first = A.insertPart(asm, JSON.parse(L));
A.insertPart(asm, null, { pid: first.part });
asm.instances.forEach((i, k) => { i.place = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 80 * k, 0, 0, 1]; });
const SAMPLES = [['angle', L, 'Angle.partcraft.json'], ['tray', tray, 'Tray.partcraft.json'], ['assembly', A.toJSON(asm), 'Two.partcraft-assembly.json']];

const PICK = ONLY.length ? SAMPLES.filter((s) => ONLY.includes(s[0])) : SAMPLES;
const load = async ([, text, file]) => {
  await pc(([t, f]) => window.partcraft.openText(t, f), [text, file]);
  await page.waitForTimeout(300); await settle();
  await pc(() => { const v = window.partcraft.view; v.view('iso'); v.fit(); }); await page.waitForTimeout(600);
};
/** The 3D canvas alone, drawn now. */
const grab = () => pc(() => { const v = window.partcraft.view; v.renderNow(); return v.canvas.toDataURL('image/png'); });
const compare = (a, b) => pc(async ([a, b]) => {
  const read = async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return { w: i.width, h: i.height, d: x.getImageData(0, 0, i.width, i.height).data }; };
  const p = await read(a), q = await read(b);
  if (p.w !== q.w || p.h !== q.h) return { sizes: [p.w, p.h, q.w, q.h] };
  let differ = 0, darker = 0, lighter = 0, max = 0;
  for (let i = 0; i < p.d.length; i += 4) {
    const s = q.d[i] + q.d[i + 1] + q.d[i + 2] - p.d[i] - p.d[i + 1] - p.d[i + 2];
    const m = Math.max(Math.abs(q.d[i] - p.d[i]), Math.abs(q.d[i + 1] - p.d[i + 1]), Math.abs(q.d[i + 2] - p.d[i + 2]));
    if (m > 2) differ++; if (m > max) max = m; if (s < -12) darker++; if (s > 12) lighter++;
  }
  return { differ, darker, lighter, max, n: p.w * p.h };
}, [a, b]);
const save = (name, url) => fs.writeFileSync(path.join(h.OUT, name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
const data = () => pc(() => ({ ...window.partcraft.view.canvas.dataset }));
const openLook = async () => {
  if (!(await page.locator('dialog[data-app-settings][open]').count())) { await page.click('[data-settings-open]'); await page.waitForSelector('dialog[data-app-settings][open]'); await page.click('[data-settings-tab="app"]'); }
  const nav = page.locator('dialog[data-app-settings] .shell-sec-nav button', { hasText: /^3D look$/ });
  if (await nav.count()) await nav.first().click();
};
const close = async () => { await page.click('dialog[data-app-settings] button[type="submit"].btn-plot'); await page.waitForTimeout(200); };
const choose = async (look) => { await openLook(); await page.click(`input[name="pcLook3d"][value="${look}"]`); await page.waitForTimeout(150); await close(); };
const force = (v) => pc((v) => { window.partcraft.view.contactForTest = v; window.partcraft.view.render(); }, v);
const corner = () => pc(() => { const v = window.partcraft.view; v.renderNow(); const c = v.canvas, g = document.createElement('canvas'); g.width = c.width; g.height = c.height; const x = g.getContext('2d'); x.drawImage(c, 0, 0); return { top: [...x.getImageData(3, 3, 1, 1).data], bottom: [...x.getImageData(3, c.height - 4, 1, 1).data] }; });

try {
  await pc(() => localStorage.removeItem('partcraft.settings'));
  const old = {};
  if (!PHASE || PHASE === '1') {
  if (before) {
    await page.reload({ timeout: 90000, waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.partcraft && window.partcraft.view, null, { timeout: 90000 });
    ok(await pc(() => window.partcraft.view.lookSet === undefined), 'the first pictures are drawn by the view as it was before');
    for (const s of PICK) { await load(s); old[s[0]] = await grab(); save('before-' + s[0], old[s[0]]); }
  } else ok(false, 'no before file: Classic cannot be compared');
  serveBefore = false;
  await page.reload({ timeout: 90000, waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.partcraft && window.partcraft.view?.lookSet, null, { timeout: 90000 });

  // the test account keeps settings between runs: start from Classic whatever an earlier run left
  console.log('  look at the start: ' + (await data()).look3d);
  await pc(() => window.partcraft.view.setLook('soft')); await choose('classic');
  for (const s of PICK) {
    const name = s[0];
    await load(s);
    const classic = await grab(); save('classic-' + name, classic);
    if (old[name]) { const c = await compare(old[name], classic); ok(c.differ === 0, `${name}: Classic is the view as before (${c.differ} of ${c.n} pixels differ, max ${c.max})`); }
    await choose('soft');
    let d = await data();
    ok(d.look3d === 'soft', `${name}: Soft applied at once from Settings`);
    ok(d.contactShade === 'off', `${name}: a software renderer draws Soft without contact shading`);
    const flat = await grab(); save('soft-noshade-' + name, flat);
    await force(true); await page.waitForTimeout(300);
    const soft = await grab(); save('soft-' + name, soft);
    d = await data();
    const c = await compare(flat, soft);
    ok(d.contactShade === 'on' && c.darker > 200 && c.lighter === 0 && c.darker < c.n * 0.2, `${name}: contact shading darkens places only (${c.darker} darker, ${c.lighter} lighter of ${c.n})`);
    const again = await grab();
    ok((await compare(soft, again)).differ === 0, `${name}: the same picture twice (no flicker at rest)`);
    const g = await corner();
    ok(g.top[0] + g.top[1] + g.top[2] > g.bottom[0] + g.bottom[1] + g.bottom[2] + 15, `${name}: gradient background ${g.top.slice(0, 3)} over ${g.bottom.slice(0, 3)}`);
    // turned
    await pc(() => window.partcraft.view.orbitBy(35, 12)); await page.waitForTimeout(600); save('soft-turned-' + name, await grab());
    await pc(() => { const v = window.partcraft.view; v.view('iso'); v.fit(); }); await page.waitForTimeout(400);
    await force(undefined);
    await choose('classic');
    await page.waitForTimeout(300);
    const back = await grab();
    const b = await compare(classic, back);
    ok(b.differ === 0, `${name}: back to Classic is the first picture (${b.differ} differ)`);
  }

  }
  if (!PHASE || PHASE === '2') {
  serveBefore = false;
  await page.reload({ timeout: 90000, waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.partcraft && window.partcraft.view?.lookSet, null, { timeout: 90000 });
  // one part: dark theme, display styles, section, floor shadow, perspective, timing, reload
  await load(SAMPLES[0]);
  await choose('soft'); await openLook();
  ok(await page.locator('[data-pc-look-plain]').isVisible(), 'the settings line says the shading is left out on this computer');
  await page.screenshot({ path: path.join(h.OUT, 'settings.png') });
  await close();
  await force(true);
  const space = await pc(() => document.documentElement.getAttribute('data-space'));
  await pc(() => document.documentElement.setAttribute('data-space', 'model')); await page.waitForTimeout(500);
  const dk = await corner(); save('soft-dark', await grab()); await shot('soft-dark-page');
  ok(dk.top[0] < 110 && dk.top[0] + dk.top[1] + dk.top[2] > dk.bottom[0] + dk.bottom[1] + dk.bottom[2] + 8, `dark theme: the gradient follows ${dk.top.slice(0, 3)} over ${dk.bottom.slice(0, 3)}`);
  await pc((s) => (s ? document.documentElement.setAttribute('data-space', s) : document.documentElement.removeAttribute('data-space')), space); await page.waitForTimeout(400);
  const lit = await grab();
  for (const st of ['hidden', 'wire', 'plain', 'see']) {
    await pc((s) => window.partcraft.view.setDisplayStyle(s), st); await page.waitForTimeout(300);
    save('soft-style-' + st, await grab());
    const d = await data(), g = await corner();
    ok(d.contactShade === (st === 'plain' ? 'on' : 'off') && g.top[0] > g.bottom[0], `display style ${st}: gradient kept, contact ${d.contactShade}`);
    const ink = await pc(() => { const v = window.partcraft.view; return v.edges.material.color.equals(v.colors.ink); });
    ok(ink === (st === 'hidden' || st === 'wire'), `display style ${st}: edge ink ${ink ? 'full' : 'lighter'}`);
  }
  await pc(() => window.partcraft.view.setDisplayStyle('shaded')); await page.waitForTimeout(300);
  ok((await compare(lit, await grab())).differ === 0, 'Shaded again is the same Soft picture');
  await pc(() => window.partcraft.view.setSection({ n: [0, 0, 1], c: 20 })); await page.waitForTimeout(400); save('soft-section', await grab());
  ok((await data()).contactShade === 'on', 'section view drawn in Soft');
  await pc(() => window.partcraft.view.setSection(null));
  for (const cmd of ['view-look-floor', 'view-look-shadow', 'view-look-persp']) await page.locator(`[data-cmd="${cmd}"]`).first().dispatchEvent('click');
  await page.waitForTimeout(600); save('soft-floor-shadow-persp', await grab());
  const p = await data();
  ok(p.contactShade === 'on' && p.groundShadow === 'on' && p.projection === 'perspective', 'ground shadow and perspective with Soft');
  for (const cmd of ['view-look-floor', 'view-look-shadow', 'view-look-persp']) await page.locator(`[data-cmd="${cmd}"]`).first().dispatchEvent('click');
  await page.waitForTimeout(300);

  // frame times on the largest sample here (the assembly), this machine
  await load(SAMPLES[2]);
  if (!process.env.MW_NOTIME) {
  const times = await pc(async () => {
    const v = window.partcraft.view, gl = v.renderer.getContext(), px = new Uint8Array(4);
    const run = () => { const ms = []; for (let i = 0; i < 12; i++) { const t = performance.now(); v.renderNow(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 1) ms.push(performance.now() - t); } ms.sort((a, b) => a - b); return +ms[ms.length >> 1].toFixed(1); };
    const out = {};
    v.setLook('classic'); out.classic = run();
    v.setLook('soft'); v.contactForTest = false; out.softPlain = run();
    v.contactForTest = true; out.softContact = run();
    v.contactForTest = undefined;
    out.size = [v.canvas.width, v.canvas.height];
    return out;
  });
  console.log('  frame ms (median):', JSON.stringify(times));
  }
  // a slow frame with contact shading while the view moves leaves it out until the view rests
  await force(true);
  // a single part (not only an assembly): one slow frame while turning, then the next moving frame goes without
  await load(SAMPLES[0]); await force(true);
  const slow = await pc(async () => {
    const v = window.partcraft.view, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f) => { for (let i = 0; i < 200 && !f(); i++) await wait(100); return f(); };
    v.frameCostForTest = 400; v.orbitBy(3, 0);
    const slowFlag = await until(() => !!v._aoSlow);
    v.moving = true; v.renderNow(); const moving = v.canvas.dataset.contactShade;
    v.moving = false; v.frameCostForTest = undefined; v.renderNow();
    return { slowFlag, moving, rest: v.canvas.dataset.contactShade };
  });
  ok(slow.slowFlag && slow.moving === 'off' && slow.rest === 'on', `slow frames: contact off while moving, back at rest (${JSON.stringify(slow)})`);

  await page.reload({ timeout: 90000, waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.partcraft && window.partcraft.view?.lookSet && window.partcraft.regen, null, { timeout: 90000 }); await page.waitForTimeout(800);
  ok((await data()).look3d === 'soft', 'the choice is kept over a reload');
  await openLook();
  ok(await page.locator('input[name="pcLook3d"][value="soft"]').isChecked(), 'and Settings shows it');
  await close();
  await choose('classic');
  }
  if (!PHASE || PHASE === '3') {
  serveBefore = false;
  await page.reload({ timeout: 90000, waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.partcraft && window.partcraft.view?.lookSet, null, { timeout: 90000 });
  for (const s of [SAMPLES[0], SAMPLES[2]]) {
    await load(s);
    const pictures = {};
    for (const look of ['classic', 'soft']) {
      await choose(look); await force(true); await page.waitForTimeout(300);
      const whole = await grab();
      await pc(() => { const v = window.partcraft.view, c = v.box.getCenter(v.controls.target.clone()); v.setSection({ n: [0, 0, 1], c: c.z }); }); await page.waitForTimeout(500);
      const cut = await grab(); save(look + '-cut-' + s[0], cut);
      ok((await compare(whole, cut)).differ > 1000, `${s[0]} ${look}: the section cuts the part`);
      await pc(() => window.partcraft.view.setSection(null)); await page.waitForTimeout(300);
      // the picture the app takes of the view (Save as picture, screenshots) is the look on screen
      pictures[look] = await pc(() => window.partcraft.view.frame((c) => c.toDataURL('image/png'), 'iso'));
      if (s[0] === 'assembly') {
        await pc(() => { const v = window.partcraft.view; v.setInstanceMatrices(new Map(v.instances.map((r, k) => { const m = [...r.matrix]; m[13] += 30 * k; return [r.id, m]; }))); v.fit(); }); await page.waitForTimeout(500);
        save(look + '-exploded', await grab());
        ok((await data()).contactShade === (look === 'soft' ? 'on' : 'off'), `${look}: parts pulled apart`);
      }
      await force(undefined);
    }
    save('picture-soft-' + s[0], pictures.soft);
    ok((await compare(pictures.classic, pictures.soft)).differ > 20000, `${s[0]}: a picture taken of the view carries the look on screen`);
  }
  await choose('classic');
  }
  ok(!h.problems.length, 'no page errors: ' + h.problems.slice(0, 5).join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();
