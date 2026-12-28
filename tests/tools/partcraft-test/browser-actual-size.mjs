#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-actual-size.mjs — MW.1220 on /lab/partcraft: View › Actual size, the card (drag and keys), a box of 85.6 × 54 × 10
 * measured on the canvas, orbit / wheel / Fit, the sketch editor, inches, Settings, Not now, 125% zoom, a drawing sheet.
 *   tools/gpu-remote/run.sh --session mw1220 --lab -- tools/partcraft-test/browser-actual-size.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1220/shots'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); } catch { /* no storage */ } });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const wait = (ms = 600) => page.waitForTimeout(ms);
const load = async () => { await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 }); await pc(() => window.partcraft.built()); await wait(); };
const status = () => pc(() => document.querySelector('[data-status]')?.textContent || '');
const run = async (cmd) => { await pc((c) => window.partcraft.run(c), cmd); await wait(); };
const box = async () => {
  await pc(async () => {
    const a = window.partcraft, part = a.P.newPart('Card box'), sk = a.S.newSketch();
    a.S.addRect(sk, [-42.8, -27], [42.8, 27]);
    const s = a.P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    a.P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 });
    await a.openText(a.P.toJSON ? a.P.toJSON(part) : JSON.stringify(part), 'Card box.partcraft.json');
    await a.built();
  });
  await wait(1200);
};
/** CSS px between two model points as the canvas shows them. */
const span = (p, q) => pc(([a, b]) => { const v = window.partcraft.view3d, c = v.camera, V = c.position.constructor; c.updateMatrixWorld(); const s = (m) => { const n = new V(...m).project(c); return [(n.x + 1) / 2 * v.canvas.clientWidth, (1 - n.y) / 2 * v.canvas.clientHeight]; }; const A = s(a), B = s(b); return Math.hypot(A[0] - B[0], A[1] - B[1]); }, [p, q]);
const longSide = () => span([-42.8, 10, 27], [42.8, 10, 27]);
const ppu = () => pc(() => window.partcraft.view3d.pxPerUnit());
const near = (a, b, tol) => Math.abs(a - b) <= tol;

try {
  await load();
  console.log('machine: ' + await machine(page));
  await box();
  const bb = await pc(() => { const b = window.partcraft.view3d.box; return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z]; });
  ok(near(bb[0], 85.6, 0.01) && near(bb[1], 10, 0.01) && near(bb[2], 54, 0.01), 'box 85.6 × 10 high × 54: ' + bb.map((v) => v.toFixed(2)));
  await run('view-top');

  console.log('\n== where it is');
  ok(await pc(() => !!document.querySelector('[data-cmd="view-fit"]') && !!document.querySelector('[data-cmd="view-actual"]')), 'a button and menu item beside Fit');
  await page.keyboard.press('Control+k'); await wait(); await page.keyboard.type('actual size'); await wait();
  ok(await pc(() => [...document.querySelectorAll('[role="option"], [data-palette] li, dialog[open] li')].some((n) => /Actual size/.test(n.textContent) && n.offsetParent !== null)), 'in the command search');
  await page.screenshot({ path: path.join(OUT, 'search.png') });
  await page.keyboard.press('Escape'); await wait();

  console.log('\n== the card, set with the bank card way');
  await pc(() => { window.partcraft.run('view-actual'); }); await wait(900);
  ok(!!(await page.$('dialog.pc-as[open]')), 'first use opens the card');
  await page.screenshot({ path: path.join(OUT, 'card.png') });
  const barW = async () => (await (await page.$('.pc-as-bar')).boundingBox()).width;
  const w0 = await barW();
  await page.keyboard.press('ArrowRight'); const w1 = await barW();
  await page.keyboard.press('Shift+ArrowRight'); const w2 = await barW();
  await page.keyboard.press('Shift+ArrowLeft'); await page.keyboard.press('ArrowLeft');
  ok(near(w1 - w0, 1, 0.01) && near(w2 - w1, 10, 0.01) && near(await barW(), w0, 0.01), `arrow keys 1 px, with Shift 10 (${w0} ${w1} ${w2})`);
  const h = await (await page.$('[data-as-handle]')).boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down();
  await page.mouse.move(h.x + h.width / 2 + (400 - w0), h.y + h.height / 2, { steps: 8 }); await page.mouse.up();
  const W = await barW();
  ok(near(W, 400, 1), 'dragged the bar to ' + W + ' px');
  await page.click('dialog.pc-as [data-as="use"]'); await wait(900);
  const kept = await pc(() => JSON.parse(localStorage.getItem('partcraft.screenSize')).screens[0]);
  ok(near(kept.pxPerMm, W / 85.6, 1e-9), `kept ${kept.pxPerMm} px per mm = W / 85.6`);
  ok(await pc(() => !JSON.stringify(window.partcraft.settings).includes('pxPerMm') && !window.partcraft.part.screenSize), 'not in the settings that sync, not in the part');
  let L = await longSide();
  ok(near(L, W, 1), `top view: the 85.6 mm side is ${L.toFixed(2)} px (card bar ${W})`);
  ok((await status()) === 'Actual size', 'status: ' + await status());
  await page.screenshot({ path: path.join(OUT, 'actual-top.png') });

  console.log('\n== orbit, wheel, Fit');
  const z0 = await ppu();
  await pc(() => window.partcraft.view3d.canvas.focus());
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await wait();
  const c = await page.$('[data-gl]'), cb = await c.boundingBox();
  await page.mouse.move(cb.x + cb.width * 0.3, cb.y + cb.height * 0.4); await page.mouse.down(); await page.mouse.move(cb.x + cb.width * 0.4, cb.y + cb.height * 0.45, { steps: 6 }); await page.mouse.up(); await wait();
  ok(near(await ppu(), z0, 1e-6), 'orbit keeps the zoom');
  ok((await status()) === 'Actual size', 'status stays: ' + await status());
  await page.screenshot({ path: path.join(OUT, 'actual-orbit.png') });
  await page.setViewportSize({ width: 1440, height: 760 }); await wait(900);
  ok(near(await ppu(), z0, z0 * 0.002), 'a smaller window keeps actual size');
  await page.setViewportSize({ width: 1440, height: 900 }); await wait(900);
  await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2); await page.mouse.wheel(0, 240); await wait(900);
  ok(!near(await ppu(), z0, 0.01) && (await status()) !== 'Actual size', 'the wheel changes the zoom and the note goes: "' + await status() + '"');
  await run('view-actual');
  ok((await status()) === 'Actual size' && !(await page.$('dialog.pc-as')), 'again: no card, actual size');
  await run('view-fit');
  ok((await status()) !== 'Actual size', 'Fit takes the note away: "' + await status() + '"');

  console.log('\n== sketch');
  await pc(() => window.partcraft.editSketch(window.partcraft.part.features[0].id)); await wait(1500);
  await run('view-actual');
  const sk = await pc(() => { const e = window.partcraft.editor; return { s: e.view.s, side: Math.abs(e.toScreen([42.8, 0])[0] - e.toScreen([-42.8, 0])[0]), mode: window.partcraft.mode }; });
  ok(sk.mode === 'sketch' && near(sk.s, W / 85.6, 1e-9) && near(sk.side, W, 1), `sketch editor: ${sk.s} px per mm, the side is ${sk.side.toFixed(2)} px`);
  ok((await status()) === 'Actual size', 'status: ' + await status());
  await page.screenshot({ path: path.join(OUT, 'sketch.png') });
  await pc(() => window.partcraft.exitSketch()); await wait(1200);

  console.log('\n== inches');
  await pc(async () => { window.partcraft.part.sizeUnits = { unit: 'in' }; await window.partcraft.rebuild(); await window.partcraft.built(); }); await wait();
  await run('view-top'); await run('view-actual');
  const inch = await span([0, 10, 0], [25.4, 10, 0]);
  ok(near(inch, W / 85.6 * 25.4, 1), `part in inches: 25.4 mm is ${inch.toFixed(2)} px, one inch on this screen`);

  console.log('\n== Settings');
  await page.click('[data-settings-open]'); await wait(900);
  await pc(() => { const f = document.querySelector('[data-pc-actualsize]'); for (const d of [f.closest('details')]) if (d) d.open = true; });
  const shown = await pc(() => document.querySelector('[data-pc-actualsize] [data-as-value]').textContent);
  const ppi = Math.round(W / 85.6 * 25.4 * 10) / 10;
  ok(shown === `${ppi} pixels per inch`, 'Settings shows: ' + shown);
  await pc(() => { const f = document.querySelector('[data-pc-actualsize]'); [...document.querySelectorAll('dialog[data-app-settings] .shell-sec-nav button')].find((x) => x.ccSet === f)?.click(); });
  await wait();
  ok(await (await page.$('[data-pc-actualsize]')).isVisible(), 'the Settings group shows under PartCraft');
  await page.locator('[data-pc-actualsize]').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(OUT, 'settings.png') });
  await page.click('[data-pc-actualsize] [data-as-set]'); await wait();
  ok(!!(await page.$('dialog.pc-as[open]')), 'Set again opens the card over Settings');
  await page.keyboard.press('Escape'); await wait();
  await page.click('[data-pc-actualsize] [data-as-forget]'); await wait();
  ok(/^Not set/.test(await pc(() => document.querySelector('[data-pc-actualsize] [data-as-value]').textContent)), 'Forget: not set');
  await pc(() => document.querySelector('[data-app-settings]').close()); await wait();

  console.log('\n== Not now, and the ruler way');
  await run('view-top');
  await pc(() => { window.partcraft.run('view-actual'); }); await wait(900);
  await page.click('dialog.pc-as [data-as="later"]'); await wait(900);
  ok((await status()) === 'Actual size (screen not set)', 'status: ' + await status());
  L = await longSide();
  ok(near(L, 85.6 * 96 / 25.4, 1), `96 per inch: the side is ${L.toFixed(2)} px`);
  await run('view-actual');
  ok(!(await page.$('dialog.pc-as')), 'no card again after Not now');
  await page.click('[data-settings-open]'); await wait(900);
  await pc(() => document.querySelector('[data-pc-actualsize] [data-as-set]').click()); await wait();
  await page.check('dialog.pc-as input[value="ruler"]'); await wait();
  const rule = (await (await page.$('[data-as-rule]')).boundingBox()).width;
  await page.fill('#pc-as-mm', '90'); await page.screenshot({ path: path.join(OUT, 'ruler.png') });
  await page.click('dialog.pc-as [data-as="use"]'); await wait();
  const k2 = await pc(() => JSON.parse(localStorage.getItem('partcraft.screenSize')).screens[0].pxPerMm);
  ok(near(k2, rule / 90, 1e-3), `ruler: ${rule} px measured 90 mm → ${k2}`);
  await pc(() => document.querySelector('[data-app-settings]').close()); await wait();

  console.log('\n== assembly and drawing sheet');
  await run('drawing'); await wait(1500);
  const dr = await pc(() => [window.partcraft.mode, [...document.querySelectorAll('[data-cmd="view-actual"]')].every((b) => b.disabled)]);
  ok(dr[0] === 'drawing' && dr[1], 'on a drawing sheet the command is disabled ' + dr);
  await load(); await box();
  await pc(() => document.querySelector('[data-cmd="asm-new"]').click());
  await page.waitForFunction(() => window.partcraft.mode === 'assembly', null, { timeout: 20000 }); await wait(2000);
  await run('view-actual');
  ok(near(await ppu(), k2, 1e-6) && (await status()) === 'Actual size', 'assembly: same camera call, ' + await ppu());
  console.log('\n== browser zoom 125%');
  await load(); await box(); await run('view-top'); await run('view-actual');
  const W1 = await longSide();
  const scr = await pc(() => [screen.width, screen.height, innerWidth, innerHeight]);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: Math.round(scr[2] / 1.25), height: Math.round(scr[3] / 1.25), deviceScaleFactor: 1.25, mobile: false, screenWidth: scr[0], screenHeight: scr[1] });
  await wait(1500);
  const z = await pc(() => [window.devicePixelRatio, screen.width, screen.height]);
  await run('view-actual');
  const L2 = await longSide();
  ok(z[0] === 1.25 && near(L2 * z[0], W1, 1.5) && (await status()) === 'Actual size', `dpr ${z[0]}, screen ${z[1]}×${z[2]} (was ${scr[0]}×${scr[1]}): the side is ${L2.toFixed(2)} CSS px = ${(L2 * z[0]).toFixed(2)} device px (was ${W1.toFixed(2)}): same length on the glass`);
  await page.screenshot({ path: path.join(OUT, 'zoom125.png') });
} catch (e) { fail++; console.log('  FAIL ' + e.stack); await page.screenshot({ path: path.join(OUT, 'error.png') }).catch(() => {}); }
console.log('problems: ' + (problems.length ? '\n' + problems.join('\n') : 'none'));
console.log(`\n${pass} ok, ${fail} fail`);
await browser.close();
process.exit(fail ? 1 : 0);
