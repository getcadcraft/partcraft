#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-episode.mjs — MW.1383 on the lab page, through the Python add-on: stepping an assembly against closed forms (energy of a free
 * pendulum, the time of one swing, the holding effort, a limit, the seed, a slider under a constant force).
 *   node tools/partcraft-test/browser-episode.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const A = await import(pathToFileURL(DEV + 'assembly.js').href);
const { barChain } = await import('./fixtures-mw67.mjs');
const out = process.env.CC_OUT || path.join(REPO, 'tmp'); fs.mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ on: { python: true } })); } catch { /* no storage */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(60000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/429|Too Many|Failed to load resource/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const openAsm = async (c) => {
  await pc((t) => window.partcraft.openText(t, 'Arm.partcraft-asm.json'), A.toJSON(c.asm));
  await page.waitForFunction((n) => window.partcraft.asm && window.partcraft.asmPlace && window.partcraft.asmPlace.world.size === n, c.asm.instances.length, { timeout: 60000 });
  await pc(() => window.partcraft.asmBuilt());
};
const runPy = async (lines) => {
  await pc((s) => { const ta = document.querySelector('.pyp-ta'); ta.value = s; ta.dispatchEvent(new Event('input')); document.querySelector('.pyp-con').textContent = ''; [...document.querySelectorAll('.pyp-bar .pyp-b')].find((b) => b.textContent.trim() === 'Run').click(); }, ['import cadcraft as cc', 'import json, math', ...lines, 'print("DONE")'].join('\n'));
  await page.waitForFunction(() => { const s = document.querySelector('.pyp-stop'), t = document.querySelector('.pyp-con').textContent; return s && s.disabled && /DONE|Error/.test(t); }, null, { timeout: 180000 });
  await page.waitForTimeout(300);
  return pc(() => document.querySelector('.pyp-con').textContent);
};
const pick = (text, tag) => text.split('\n').filter((l) => l.startsWith(tag + ' ')).map((l) => l.slice(tag.length + 1));

try {
  await page.goto(BASE + '/lab/partcraft?workspace=standard', { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 90000 });
  await page.waitForSelector('.pyp-ta', { state: 'attached' });
  await page.waitForTimeout(1500);
  const notNow = page.locator('dialog[open] button', { hasText: 'Not now' });
  if (await notNow.count()) await notNow.first().click();

  const one = barChain([60]);
  one.asm.joints[0].limits = { min: -180, max: 180 };
  await openAsm(one);
  // the arm by hand: a 76 × 16 × 5 mm bar with two 4 mm holes 60 mm apart, 2.7 g/cm³, turning about one hole (its center is 30 mm away)
  const box = 2700 * 76 * 16 * 5 * 1e-9, hole = 2700 * Math.PI * 4 * 5 * 1e-9, m = box - 2 * hole, d = 0.030;
  const bar = { m, d, I: box * (76 ** 2 + 16 ** 2) * 1e-6 / 12 - 2 * hole * (2e-6 + 0.030 ** 2) + m * d * d };
  const G = 9.81, hold = bar.m * G * bar.d, T0 = 2 * Math.PI * Math.sqrt(bar.I / hold);
  console.log('       arm: ' + JSON.stringify(bar) + ', m·g·d ' + hold + ', period ' + T0);
  const before = await pc(() => window.partcraft.A.toJSON(window.partcraft.asm)), undo = await pc(() => window.partcraft.asmHist.undoStack.length);
  let text = await runPy([
    // the holding effort from the assembly's own potential energy: its slope at level (the holes are facets, so not exactly the formula's)
    'u = [cc.assembly_episode_reset(joints={"Shoulder": v})["energy"]["potential"] for v in (-0.1, 0.1)]',
    'slope = (u[1] - u[0]) / math.radians(0.2)',
    'print("SLOPE", slope)',
    'e0 = cc.assembly_episode_reset(dt=0.001)["energy"]["total"]',
    'worst = 0',
    'for i in range(40):', '    o = cc.assembly_episode_step(steps=50)', '    worst = max(worst, abs(o["energy"]["total"] - e0))',
    'print("ENERGY", worst, o["time"])',
    'cc.assembly_episode_reset(joints={"Shoulder": 85}, dt=0.001)',
    'prev = 0.0', 'tops = []', 't = 0.0',
    'while len(tops) < 2 and t < 2:',
    '    o = cc.assembly_episode_step(steps=2)', '    v = o["speeds"]["Shoulder"]', '    t = o["time"]',
    '    if (prev < 0) and v >= 0: tops.append(t - 0.002 * v / (v - prev))',
    '    prev = v',
    'print("PERIOD", tops[1] - tops[0])',
    'cc.assembly_episode_reset(dt=0.001)',
    'o = cc.assembly_episode_step(efforts={"Shoulder": slope}, steps=1000)',
    'print("HOLD", o["joints"]["Shoulder"], o["time"])',
    'a = cc.assembly_episode_reset(noise=3, seed=5)', 'b = cc.assembly_episode_step(efforts={"Shoulder": 0.001}, steps=300)',
    'c = cc.assembly_episode_reset(noise=3, seed=5)', 'd = cc.assembly_episode_step(efforts={"Shoulder": 0.001}, steps=300)',
    'x = cc.assembly_episode_reset(noise=3, seed=6)',
    'print("SEED", a == c and b == d, a["joints"]["Shoulder"], x["joints"]["Shoulder"])',
  ]);
  const [worst] = (pick(text, 'ENERGY')[0] || '').split(' ').map(Number);
  ok(worst / hold < 0.001, `free swing from level, 2 s at 1 ms: energy stays within ${(100 * worst / hold).toFixed(5)} % of m·g·d`);
  const T = Number(pick(text, 'PERIOD')[0]);
  ok(Math.abs(T / T0 - 1) < 0.01, `one swing from 5° off hanging ${T.toFixed(4)} s against ${T0.toFixed(4)} s` + (T ? '' : ' ' + text.slice(0, 900)));
  const held = (pick(text, 'HOLD')[0] || '9 9').split(' ').map(Number);
  const slope = Number(pick(text, 'SLOPE')[0]);
  ok(Math.abs(Math.abs(slope) / hold - 1) < 0.001, `gravity's moment at level ${slope} N·m against m·g·d ${hold}`);
  ok(Math.abs(held[0]) < 0.01 && held[1] === 1, `that effort holds it level for 1 s (moved ${held[0]}°)`);
  const seed = (pick(text, 'SEED')[0] || '').split(' ');
  ok(seed[0] === 'True' && seed[1] !== seed[2], 'the same seed gives the same numbers, another seed another start: ' + seed.join(' '));
  ok((await pc(() => window.partcraft.A.toJSON(window.partcraft.asm))) === before && (await pc(() => window.partcraft.asmHist.undoStack.length)) === undo, 'the assembly is not changed, no undo step');

  const lim = barChain([60]);
  lim.asm.joints[0].limits = { min: -30, max: 30 };
  await openAsm(lim);
  text = await runPy(['cc.assembly_episode_reset()', `o = cc.assembly_episode_step(efforts={"Shoulder": ${50 * hold}}, steps=500)`, 'print("LIM", o["joints"]["Shoulder"], o["speeds"]["Shoulder"], ",".join(o["limited"]))']);
  ok(pick(text, 'LIM')[0] === '30 0 Shoulder', 'limits of ±30°, pushed hard: ' + (pick(text, 'LIM')[0] || text.slice(0, 600)));

  const sl = barChain([60]), j = sl.asm.joints[0];
  j.type = 'slider'; delete j.a.axis; delete j.b.axis;
  await openAsm(sl);
  const F = 0.05;
  text = await runPy(['cc.assembly_episode_reset(dt=0.002)', `o = cc.assembly_episode_step(efforts={"Shoulder": ${F}}, steps=500)`, 'print("SLIDE", o["joints"]["Shoulder"], o["time"])']);
  const got = Number((pick(text, 'SLIDE')[0] || '').split(' ')[0]), want = 1000 * F / (2 * bar.m);
  ok(Math.abs(got / want - 1) < 0.001, `a slider along a level axis, ${F} N for 1 s: ${got} mm against F·t²/(2m) = ${want.toFixed(4)} mm` + (got ? '' : ' ' + text.slice(0, 700)));
  await page.screenshot({ path: path.join(out, 'mw1383-acceptance.png') }).catch(() => {});
  ok(!problems.length, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (err) {
  fail++; console.log('  FAIL ' + String(err.stack || err).slice(0, 1500));
  if (problems.length) console.log('    ' + problems.join('\n    '));
}
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
