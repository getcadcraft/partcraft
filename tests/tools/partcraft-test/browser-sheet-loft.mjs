/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-sheet-loft.mjs — 0.16 MW.1431: Lofted sheet in /lab/partcraft, a person's path: square to round from two sketches,
 * the tolerance, the seam, Lay it flat, the DXF read back, Formed, an edge flange, Check sheet metal, Undo, save and reopen.
 *   tools/gpu-remote/run.sh --session mw1431 --lab -- tools/partcraft-test/browser-sheet-loft.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { launch, labCookie, machine, BASE } = await import('../gpu-remote/browser.mjs');
const { quietInit } = await import('./browser-harness.mjs');
const OUT = path.join(REPO, 'tmp/mw1431');
fs.mkdirSync(OUT, { recursive: true });
const PI = Math.PI;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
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
const stats = () => pc(() => ({ v: window.partcraft.regen.stats.volume, bodies: window.partcraft.regen.stats.bodies, box: window.partcraft.regen.stats.bbox }));
const look = async () => { await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(700); };
const clickAt = async (p) => {
  const [x, y] = await pc((q0) => { const v = window.partcraft.view; const q = v.camera.position.clone().set(...q0).project(v.camera); const r = v.canvas.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, p);
  await page.mouse.click(x, y); await built();
};
const menu = async (cmd) => { await page.click('[data-features-menu] > summary'); await page.click(`[data-features-menu] [data-cmd="${cmd}"]`); await built(); };
const openText = async (t) => { await pc((x) => window.partcraft.openText(x, 'Loft.partcraft.json'), t); await built(); await look(); };
const flatFacts = async () => {
  await page.click('[data-props] [data-sheet-flat]');
  await page.waitForSelector('[data-sheet-flat-svg], [data-sheet-flat-block] .pc-msg', { timeout: 30000 });
  return (await page.textContent('[data-sheet-flat-block]')).replace(/\s+/g, ' ');
};
const download = async (sel, name) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(sel)]); const f = path.join(OUT, name); await d.saveAs(f); return fs.readFileSync(f, 'utf8'); };
const setNum = async (label, v) => { const i = page.locator('[data-props] label', { hasText: label }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::input').first(); await i.fill(String(v)); await i.press('Enter'); await built(); };
const select = async (field, v) => { await page.selectOption(`[data-props] [data-loft-field="${field}"]`, v); await built(); };
const loft = async () => (await feats()).find((f) => f.type === 'sheetloft');
const panel = async () => (await page.textContent('[data-props]')).replace(/\s+/g, ' ');
const info = async () => (await loft())?.info?.loft;
const bendLines = (dxf) => {   // LINE entities on layer BEND of the DXF text
  const l = dxf.split(/\r?\n/).map((x) => x.trim()); let n = 0;
  for (let i = 0; i + 1 < l.length; i++) if (l[i] === '0' && l[i + 1] === 'LINE') { for (let j = i + 2; j + 1 < l.length && l[j] !== '0'; j += 2) if (l[j] === '8' && l[j + 1] === 'BEND') { n++; break; } }
  return n;
};
try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.partcraft?.regen, null, { timeout: 90000 });
  console.log('machine: ' + await machine(page));
  if ((await pc(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await page.waitForTimeout(300); }

  console.log('\n== square to round from two sketches');
  await openText(await pc(() => { const { P, S } = window.partcraft; const part = P.newPart('Loft'); const a = S.newSketch(); S.addRect(a, [-50, -50], [50, 50]); P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a }); const up = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'front' }], d: 80 }); const b = S.newSketch(); S.addCircle(b, [0, 0], 30); P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: up.id }, sketch: b }); return JSON.stringify(part); }));
  await page.click('[data-features-menu] > summary');
  const item = await pc(() => { const b = document.querySelector('[data-features-menu] [data-cmd="sheetloft"]'); return b && { text: b.textContent.trim(), off: b.disabled }; });
  ok(item && item.text === 'Lofted sheet' && !item.off, 'the Features menu has Lofted sheet: ' + JSON.stringify(item));
  await pc(() => { document.querySelector('[data-features-menu]').open = false; });
  await menu('sheetloft');
  let f = await loft(), s = await stats();
  ok(f && f.status === 'ok' && f.seam?.gap === 1 && s.bodies === 1, `built from the two sketches, seam ${JSON.stringify(f?.seam)} ${f?.message || ''}`);
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.find((x) => x.type === 'sheetloft').id));
  const n05 = (await info())?.bends;
  ok(n05 > 15 && (await panel()).includes(`Bends: ${n05}.`), `panel says Bends: ${n05}`);
  await shot('01-loft');
  await setNum('chord tolerance', 0.2);
  const n02 = (await info())?.bends;
  ok(n02 > n05 && (await panel()).includes(`Bends: ${n02}.`), `tolerance 0.2: ${n02} bends, was ${n05}`);
  await shot('02-fine');
  await setNum('chord tolerance', 0.5);

  console.log('\n== the seam picked on profile A');
  const before = (await loft()).seam.at;
  const box = await page.locator('[data-loft-seam-picker]').boundingBox();
  await page.locator('[data-loft-seam-picker]').click({ position: { x: box.width - box.width * 0.055, y: box.height / 2 } }); await built();
  f = await loft();
  ok(Math.abs(f.seam.at - before) > 0.1 && f.status === 'ok', `seam moved by a click: ${before} to ${f.seam.at} ${f.message || ''}`);

  console.log('\n== Lay it flat and the DXF');
  let text = await flatFacts();
  const listed = await pc(() => window.partcraft.regen.results.get(window.partcraft.part.features.at(-1).id).info.loft.bends);
  ok(await page.$('[data-sheet-flat-svg]') && text.includes('mm'), 'the flat pattern shows: ' + text.slice(0, 160));
  await shot('03-flat');
  const dxf = await download('[data-props] [data-sheet-dxf]', 'loft.dxf');
  ok(bendLines(dxf) === listed && listed > 15, `DXF read back: ${bendLines(dxf)} lines on layer BEND, ${listed} bends listed`);
  ok(/UP [0-9.]+|DOWN [0-9.]+/i.test(dxf), 'bend texts carry up or down and the angle');

  const csv = await download('[data-props] button:has-text("Save bend table")', 'bends.csv');
  const rows = csv.trim().split(/\r?\n/);
  ok(rows.filter((r) => /(^|,|;)(Up|Down)(,|;|$)/i.test(r)).length === listed, `Save bend table: ${rows.length} lines, one row a bend (${listed})`);

  console.log('\n== the flat pattern view on a drawing');
  await page.click('.pc-tools [data-cmd="drawing"]');
  await page.waitForFunction(() => window.partcraft.mode === 'drawing', null, { timeout: 20000 });
  const sel = await page.evaluateHandle(() => [...document.querySelectorAll('[data-props] select')].find((x) => [...x.options].some((o) => o.value === 'flat')) || null);
  const has = await sel.evaluate((x) => !!x);
  if (has) { await sel.asElement().selectOption('flat'); await page.waitForTimeout(1500); }
  const sheetText = await page.evaluate(() => (document.querySelector('[data-sheet]') || document.body).textContent);
  const props = await page.textContent('[data-props]');
  ok(has && /(UP|DOWN) ?[0-9.]+/i.test(sheetText) && !/could not be made|exact kernel/i.test(props), 'Drawing: the flat pattern view shows the bend lines with up or down and the angle: ' + (sheetText.match(/(UP|DOWN) ?[0-9.]+[^A-Z]{0,4}/i) || [''])[0]);
  await shot('03b-drawing');
  await openText(await pc(() => window.partcraft.P.toJSON(window.partcraft.part)));
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.find((x) => x.type === 'sheetloft').id));

  console.log('\n== Formed');
  await select('output', 'formed');
  f = await loft();
  ok(f.status === 'ok' && f.info.loft.bends === 0 && (await stats()).bodies === 1, `formed: one smooth body, no bends ${f.message || ''}`);
  text = await flatFacts();
  ok(/Formed, not bent/.test(text), 'the flat pattern says formed, not bent');
  await look(); await shot('04-formed');
  await select('output', 'bends');

  console.log('\n== Check sheet metal');
  await setNum('chord tolerance', 0.08);
  if ((await loft()).status === 'ok') {
    await menu('sheet-check');
    await page.waitForSelector('[data-sheetcheck]');
    const chk = (await page.textContent('[data-sheetcheck]')).replace(/\s+/g, ' ');
    ok(/strips between bends are narrower/.test(chk), 'a fine tolerance: Check lists the narrow strips: ' + chk.slice(0, 200));
    await shot('05-check');
    await page.keyboard.press('Escape');
  } else ok(/tolerance/.test((await loft()).message), 'a very fine tolerance is refused in words: ' + (await loft()).message);
  await openText(await pc(() => { const p = window.partcraft.part; const lf = p.features.find((x) => x.type === 'sheetloft'); lf.tol = 0.5; lf.seam = { at: 0.125, gap: 1 }; return window.partcraft.P.toJSON(p); }));

  console.log('\n== an edge flange on a straight edge of the wall');
  const n0 = (await feats()).length;
  await menu('sheetflange');
  await look();
  await clickAt([50, 0, 0]);
  let fl = (await feats()).find((x) => x.type === 'sheetflange');
  console.log('  flange: ' + JSON.stringify(fl && { edge: fl.edge, status: fl.status, message: fl.message }));
  ok(fl && fl.edge && fl.status === 'ok' && (await stats()).bodies === 1, `an edge flange is added on the square side ${fl?.message || ''}`);
  await shot('06-flange');
  if (fl && fl.status === 'ok') { await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.at(-1).id)); text = await flatFacts(); ok(!/lie over|cannot/i.test(text) && await page.$('[data-sheet-flat-svg]'), 'and lies flat: ' + text.slice(0, 140)); }
  for (let i = 0; i < 4 && (await feats()).some((x) => x.type === 'sheetflange'); i++) { await page.keyboard.press('Control+z'); await built(); }
  ok((await feats()).length === n0 && !(await feats()).some((x) => x.type === 'sheetflange'), 'Undo takes the flange away');

  console.log('\n== panel edit, save, reopen');
  await setNum('chord tolerance', 0.5);
  await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.find((x) => x.type === 'sheetloft').id));
  await setNum('Seam at', 62.5);
  ok(Math.abs((await loft()).seam.at - 0.625) < 1e-9 && (await loft()).status === 'ok', 'seam typed at 62.5 %');
  await setNum('Corner relief size', 3);
  ok((await loft()).reliefWidth === 3 && (await loft()).status === 'ok', 'relief size 3 rebuilds');
  await setNum('Seam gap', 3);
  ok((await loft()).seam.gap === 3 && (await loft()).status === 'ok', 'seam gap 1 to 3 rebuilds: ' + JSON.stringify((await loft()).seam) + ' ' + ((await loft()).message || '') + ' | ' + (await panel()).slice(0, 500));
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  const want = await info();
  await openText(saved);
  f = await loft();
  ok(f && f.seam.gap === 3 && f.status === 'ok' && f.info.loft.bends === want.bends, 'save and reopen: the same lofted sheet, built');
  await shot('07-reopened');
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (e) {
  ok(false, e.stack || e.message);
  console.log('page problems: ' + problems.slice(0, 8).join(' | '));
  await shot('99-fail').catch(() => {});
}
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
