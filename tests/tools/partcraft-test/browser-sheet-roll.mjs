/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-sheet-roll.mjs — 0.16 MW.1430: Contour roll in /lab/partcraft, a person's path: the menu, a click on a sheet edge,
 * Lay it flat, an edge flange on the roll's far edge, the DXF, Undo, save and reopen, and a roll alone from a sketch with an arc.
 *   tools/gpu-remote/run.sh --session mw1430 --lab -- tools/partcraft-test/browser-sheet-roll.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { launch, labCookie, machine, BASE } = await import('../gpu-remote/browser.mjs');
const { quietInit } = await import('./browser-harness.mjs');
const OUT = path.join(REPO, 'tmp/mw1430');
fs.mkdirSync(OUT, { recursive: true });
const PI = Math.PI;
let pass = 0, fail = 0;
// also kept in a file: the runner fetches tmp/ back even when the console output is lost
const say = (t) => { console.log(t); fs.appendFileSync(path.join(OUT, 'run.txt'), t + '\n'); };
const ok = (c, m) => { if (c) pass++; else fail++; say((c ? '  ok   ' : '  FAIL ') + m); };
for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, (e) => { say(ev + ': ' + (e?.stack || e)); process.exitCode = 1; });
fs.rmSync(path.join(OUT, 'run.txt'), { force: true });
say('start');
process.on('exit', (c) => fs.appendFileSync(path.join(OUT, 'run.txt'), 'exit ' + c + '\n'));
const browser = await launch({ webgl: true });
say('browser up');
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addCookies([{ name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/' }]);
await ctx.addInitScript(() => { try { localStorage.removeItem('partcraft.exactKernel'); localStorage.removeItem('cc-workspace'); } catch { /* no storage */ } });
await quietInit(ctx);
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const built = () => page.evaluate(() => window.partcraft.built());
const shot = async (n) => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const feats = () => pc(() => window.partcraft.part.features.map((f) => ({ ...f, status: window.partcraft.regen.results.get(f.id)?.status, message: window.partcraft.regen.results.get(f.id)?.message, info: window.partcraft.regen.results.get(f.id)?.info })));
const roll = async () => (await feats()).find((f) => f.type === 'sheetroll');
const stats = () => pc(() => ({ v: window.partcraft.regen.stats.volume, bodies: window.partcraft.regen.stats.bodies, box: window.partcraft.regen.stats.bbox }));
const look = async () => { await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(700); };
const clickAt = async (p) => {
  const [x, y] = await pc((q0) => { const v = window.partcraft.view; const q = v.camera.position.clone().set(...q0).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
  await page.mouse.click(x, y); await built();
};
const menu = async (cmd) => { await page.click('[data-features-menu] > summary'); await page.click(`[data-features-menu] [data-cmd="${cmd}"]`); await built(); };
const openText = async (t) => { await pc((x) => window.partcraft.openText(x, 'Roll.partcraft.json'), t); await built(); await look(); };
const flatFacts = async () => {
  await page.click('[data-props] [data-sheet-flat]');
  await page.waitForSelector('[data-sheet-flat-svg], [data-sheet-flat-block] .pc-msg', { timeout: 30000 });
  return (await page.textContent('[data-sheet-flat-block]')).replace(/\s+/g, ' ');
};
const download = async (sel, name) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(sel)]); const f = path.join(OUT, name); await d.saveAs(f); return fs.readFileSync(f, 'utf8'); };
const setNum = async (label, v) => { const key = { 'Roll radius': 'radius', Angle: 'angle', 'Unroll length': 'unrollL', 'Unroll radius': 'unrollR' }[label]; const i = page.locator(`[data-props] input[data-param-key$=".${key}"]`); await i.fill(String(v)); await i.press('Enter'); await built(); };
const select = async (field, v) => { await page.selectOption(`[data-props] [data-roll-field="${field}"]`, v); await built(); };
const q = PI / 2 * 20.88;   // quarter turn at the neutral layer: radius 20, t 2, K 0.44
const r3 = (v) => String(+v.toFixed(3));
try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.partcraft?.regen, null, { timeout: 90000 });
  say('machine: ' + await machine(page));
  if ((await pc(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await page.waitForTimeout(300); }

  say('\n== a roll joined to a plate edge');
  await openText(await pc(() => { const { P, S } = window.partcraft; const part = P.newPart('Roll'); const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(part, 'sheetbase', { sketch: s.id, t: 2, r: 2, k: 0.44 }); return JSON.stringify(part); }));
  await page.click('[data-features-menu] > summary');
  const item = await pc(() => { const b = document.querySelector('[data-features-menu] [data-cmd="sheetroll"]'); return b && { text: b.textContent.trim(), title: b.title, off: b.disabled }; });
  ok(item && item.text === 'Contour roll' && !item.off && /axis/.test(item.title), 'the Features menu has Contour roll: ' + JSON.stringify(item));
  await pc(() => { document.querySelector('[data-features-menu]').open = false; });
  await menu('sheetroll');
  let f = await roll();
  ok(f && !f.edge && /straight edge/.test(await pc(() => document.querySelector('[data-status]')?.textContent || document.body.textContent)), 'with nothing picked it waits for an edge');
  await look();
  await clickAt([50, 60, 2]);
  f = await roll();
  if (f.radius !== 20) await setNum('Roll radius', 20);
  f = await roll();
  let s = await stats();
  ok(f.edge && f.status === 'ok' && s.bodies === 1 && Math.abs(s.box.max[1] - 82) < 1e-3 && Math.abs(s.box.max[2] - 22) < 1e-3, `click on the far 100 edge: radius 20, 90 degrees, one body to y 82, z 22 ${f.message || ''} ${JSON.stringify(s.box)}`);
  // tangent: the normal of the curved face where it leaves the flat face, against the flat face's own
  const ang = await pc(() => {
    const R = window.partcraft.regen, id = window.partcraft.part.features.find((x) => x.type === 'sheetroll').id;
    const flat = R.faces.find((x) => x.type === 'plane' && x.name.endsWith('.end') && Math.abs(x.n[2]) > 0.99);
    return R.faces.filter((x) => x.type === 'cylinder' && x.name.startsWith(id + '.')).map((c) => {
      const d = c.axis.d, v = [50 - c.axis.o[0], 60 - c.axis.o[1], 2 - c.axis.o[2]], h = v[0] * d[0] + v[1] * d[1] + v[2] * d[2], n = v.map((a, i) => a - h * d[i]), l = Math.hypot(...n);
      return { r: c.r, l, deg: Math.acos(Math.min(1, Math.abs(n[0] * flat.n[0] + n[1] * flat.n[1] + n[2] * flat.n[2]) / l)) * 180 / Math.PI };
    }).filter((x) => Math.abs(x.l - x.r) < 1e-3);
  });
  ok(ang.length === 1 && ang[0].deg < 0.1 && Math.abs(ang[0].r - 20) < 1e-6, `tangent at the edge: ${JSON.stringify(ang)}`);
  await shot('01-joined');
  let text = await flatFacts();
  ok(text.includes(`100 × ${r3(60 + q)} mm`), `Lay it flat: one rectangle 100 × ${r3(60 + q)} (${text.slice(0, 120)})`);
  ok(await pc(() => document.querySelectorAll('[data-sheet-flat-svg] [data-roll-mark]').length) === 2, 'the flat view has the two roll marks');
  await shot('02-flat');
  let dxf = await download('[data-props] [data-sheet-dxf]', 'joined.dxf');
  ok((dxf.match(/roll R20/g) || []).length === 2 && /\r\nBEND\r\n/.test(dxf), 'Save DXF: two "roll R20" texts, lines on layer BEND');

  say('\n== an edge flange on the roll\'s far edge');
  await page.keyboard.press('Escape');
  await menu('sheetflange');
  await look();
  await clickAt([50, 82, 22]);
  const fl = (await feats()).find((x) => x.type === 'sheetflange');
  ok(fl && fl.edge && fl.status === 'ok' && (await stats()).bodies === 1, `a flange is added on the far edge ${fl?.message || ''}`);
  text = await flatFacts();
  const BA = PI / 2 * 2.88;
  ok(text.includes(`100 × ${r3(60 + q + BA + 20)} mm`), `and unfolds: 100 × ${r3(60 + q + BA + 20)} (${text.slice(0, 120)})`);
  await shot('03-flange');
  say('  problems: ' + await pc(() => JSON.stringify((window.ccProblems?.list?.() || []).map((x) => [x.code, x.msg?.key]))));
  await page.keyboard.press('Control+z'); await built();
  ok(!(await feats()).some((x) => x.type === 'sheetflange' && x.edge), 'Undo takes the flange away');
  for (let i = 0; i < 3 && (await feats()).some((x) => x.type === 'sheetflange'); i++) { await page.keyboard.press('Control+z'); await built(); }

  say('\n== panel edits, save, reopen');
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.find((x) => x.type === 'sheetroll').id));
  await setNum('Angle', 120);
  ok((await roll()).angle === 120 && (await roll()).status === 'ok', 'angle 90 to 120 rebuilds');
  const off = page.locator('[data-props]').getByLabel('Offset at the start').first();
  await off.fill('5'); await off.press('Enter'); await built();
  f = await roll();
  ok(f.offsets[0] === 5 && f.status === 'ok', `a typed offset of 5 at the start applies ${JSON.stringify(f.offsets)} ${f.message || ''}`);
  await off.fill('0'); await off.press('Enter'); await built();
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(saved);
  f = await roll();
  ok(f && f.angle === 120 && f.radius === 20 && f.edge && f.status === 'ok', 'save and reopen: the same roll, built');

  say('\n== a roll alone from a sketch with an arc');
  await openText(await pc(() => { const { P, S } = window.partcraft; const part = P.newPart('Alone'); const sk = S.newSketch(); S.addLine(sk, [0, 0], [0, 10], { construction: true }); S.addLine(sk, [40, 0], [40, 20]); S.addArc(sk, [50, 20], [50, 30], [40, 20]); P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); return JSON.stringify(part); }));
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features[0].id));
  await menu('sheetroll');
  f = await roll();
  ok(f && f.sketch && f.t === 2 && f.status === 'ok' && (await stats()).bodies === 1, `alone: its own thickness 2, built ${f?.message || ''}`);
  await setNum('Angle', 90);
  text = await flatFacts();
  ok(/100|×/.test(text) && text.includes(r3(PI / 2 * 40.88)) && /22\.31 % longer/.test(text), `middle of the section: length ${r3(PI / 2 * 40.88)}, stretch 22.31 % (${text.slice(0, 200)})`);
  await shot('04-alone');
  await select('unroll', 'length');
  await setNum('Unroll length', 70);
  text = await flatFacts();
  ok(text.includes('70 × '), 'a typed length 70 (' + text.slice(0, 80) + ')');
  await select('unroll', 'radius');
  await setNum('Unroll radius', 45);
  text = await flatFacts();
  ok(text.includes(r3(PI / 2 * 45)), 'a typed radius 45');
  await select('unroll', 'middle');
  await pc(() => window.partcraft.run?.('feature.sheetcheck'));
  if (!(await page.$('[data-sheetcheck]'))) await menu('sheet-check');
  await page.waitForSelector('[data-sheetcheck]');
  ok(/stretches or shrinks/.test(await page.textContent('[data-sheetcheck]')), 'Check sheet metal lists the stretch');
  ok(/Measured [\d.]+ % · limit 5 %/.test(await page.textContent('[data-sheetcheck]')), 'the measured stretch is shown in percent');
  await shot('05-check');
  dxf = await (async () => { await flatFacts().catch(() => {}); return download('[data-props] [data-sheet-dxf]', 'alone.dxf'); })();
  ok((dxf.match(/roll R/g) || []).length === 2, 'DXF of the roll alone: two roll marks');
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (e) {
  ok(false, e.stack || e.message);
  await shot('99-fail').catch(() => {});
}
await browser.close();
say(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
