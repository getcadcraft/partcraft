#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-weld-passes.mjs — 0.16: a fillet weld laid in several passes (/lab/partcraft, Exact Solids on): the Passes field, the body
 * count, the sum line, the volume of each pass body, edge welds, intermittent welds, limits, undo, save and open again.
 *   tools/gpu-remote/run.sh --session mw1238 --lab --timeout 600 -- tools/partcraft-test/browser-weld-passes.mjs
 */
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, r = 1e-5) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));
const browser = await launch({ webgl: true });
const problems = [];
const open = async (exactOn) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies(labCookie());
  await ctx.addInitScript((on) => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}) }; p.off = { ...(p.off || {}), print3d: 'user' }; delete p.on.print3d; if (on) p.on['exact-solids'] = true; else delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } }, exactOn);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  if (exactOn) await page.evaluate(() => window.partcraft.exactReady());
  return page;
};
let page = await open(true);
const pc = (fn, a) => page.evaluate(fn, a);
const built = async () => { await pc(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await pc(() => window.partcraft.built()); await page.waitForTimeout(250); };
const openText = async (t) => { await pc((t) => window.partcraft.openText(t, 'Weld.partcraft.json'), t); await built(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(150); };
/** kind 'upright' (L = plate length, lift = gap under it, block = a third block across), or 'butt' (lift = the seam gap). */
const partText = (kind, o = {}) => pc(([kind, o]) => {
  const { P, S } = window.partcraft, part = P.newPart('Weld'), front = { kind: 'base', name: 'front' };
  const rect = (plane, a, b, depth, op) => { const sk = S.newSketch(); S.addRect(sk, a, b); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...(op ? { op } : {}) }); };
  if (kind === 'web') { rect(front, [0, -50], [200, 50], 8); const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 8 }); rect({ kind: 'ref', feature: at.id }, [0, -4], [200, 4], 60, 'new'); return P.toJSON(part); }
  if (kind === 'butt') { rect(front, [0, 0], [100, 50], 5); rect(front, [100 + (o.lift || 0), 0], [200, 50], 5, 'new'); return P.toJSON(part); }
  rect(front, [-20, -20], [180, 30], 10);
  const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 10 + (o.lift || 0) });
  rect({ kind: 'ref', feature: at.id }, [0, 0], [o.L || 100, 5], 50, 'new');
  if (o.block) { const z = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 10 }); rect({ kind: 'ref', feature: z.id }, [40, -10], [60, 15], 20, 'new'); }
  return P.toJSON(part);
}, [kind, o]);
const state = () => pc(() => {
  const p = window.partcraft, f = p.part.features.find((x) => x.type === 'weld'), r = f && p.regen.results.get(f.id);
  const beads = f ? (p.regen.bodies || []).filter((b) => b.id.split(':')[0] === f.id).map((b) => ({ v: b.volume, min: b.bbox.min, max: b.bbox.max })) : [];
  return { has: !!f, status: r?.status, warning: r?.warning || '', message: r?.message || '', bodies: (p.regen.bodies || []).length, beads, undo: p.undoDepth, krn: p.regen.krn?.engine,
    joints: [...document.querySelectorAll('[data-props] [data-weld-joint]')].map((c) => ({ kind: c.dataset.weldJoint, len: +c.dataset.length, on: c.querySelector('input').checked, text: c.textContent.trim() })),
    sum: document.querySelector('[data-props] [data-weld-sum]')?.textContent || '' };
});
const weld = async () => { await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="weld"]'); await built(); };
const typeNum = async (key, v) => { const b = page.locator(`[data-props] [data-param-key$=".${key}"]`).first(); await b.fill(String(v)); await b.press('Enter'); await built(); };
const tick = async (i) => { await page.locator('[data-props] [data-weld-joint] input').nth(i).click(); await built(); };
const st = () => pc(() => document.querySelector('[data-status]')?.textContent || '');
const feat = () => pc(() => window.partcraft.part.features.find((x) => x.type === 'weld'));
const passesBox = () => page.locator('[data-props] [data-weld-passes]');
const typePasses = async (v) => { await passesBox().fill(String(v)); await passesBox().press('Enter'); await built(); };
const reselect = async () => { const id = (await feat()).id; await pc((id) => window.partcraft.selectFeature?.(id), id); if (!(await passesBox().count())) await page.click(`.pc-tree [data-id="${id}"]`); await built(); };
const version = () => pc(() => JSON.parse(window.partcraft.P.toJSON(window.partcraft.part)).version);
try {
  console.log('\n== an upright on a base: Weld, leg 9, the two long joints');
  await openText(await partText('upright'));
  await weld(); await typeNum('leg', 9);
  let s = await state();
  const long = s.joints.map((j, k) => (near(j.len, 100) ? k : -1)).filter((k) => k >= 0);
  await page.locator('[data-props] [data-weld-none]').click(); await built();
  for (const k of long) await tick(k);
  s = await state();
  const one = s.beads.map((b) => b.v), text1 = await pc(() => window.partcraft.P.toJSON(window.partcraft.part)), v1 = JSON.parse(text1).version;
  ok(s.beads.length === 2 && one.every((v) => near(v, 4050, 1e-4)) && await passesBox().inputValue() === '1' && !text1.includes('"passes"'), `Passes starts at 1: two beads of ${one.map((v) => v.toFixed(3)).join(', ')} mm3, "${s.sum}", file version ${v1}`);
  const order = await pc(() => [...document.querySelectorAll('[data-props] .pc-props label')].map((l) => l.textContent.trim()));
  ok(order.indexOf('Passes') === order.findIndex((x) => x.startsWith('Fillet leg')) + 1, 'the Passes field follows Fillet leg: ' + order.join(' | '));
  const u0 = await pc(() => window.partcraft.undoDepth);
  await typePasses(3); s = await state();
  ok(s.status === 'ok' && s.beads.length === 6 && s.undo === u0 + 1, `3 passes: ${s.beads.length} weld bodies in one undo step ${s.message}`);
  ok(/^Welds: 2\. Passes: 3 each, 6 bodies\. Total length: 200 mm\.$/.test(s.sum), `"${s.sum}"`);
  ok([0, 3].every((i, w) => s.beads.slice(i, i + 3).every((b) => near(b.v, one[w] / 3, 1e-6)) && near(s.beads.slice(i, i + 3).reduce((a, b) => a + b.v, 0), one[w], 1e-6)), `volumes ${s.beads.map((b) => b.v.toFixed(3)).join(', ')} mm3: equal, and add up to the one-pass bead`);
  ok(s.beads.every((b) => near(b.max[0] - b.min[0], 100)), 'each pass runs the whole 100 mm');
  await page.screenshot({ path: 'tmp/mw1238-three.png' });
  // select one pass body: the part panel lists it with a volume of its own
  await pc(() => window.partcraft.selectFeature?.(null)); await page.keyboard.press('Escape'); await built();
  const rows = await pc(() => [...document.querySelectorAll('[data-props] [data-body-row]')].map((li) => ({ id: li.dataset.bodyRow, name: li.querySelector('input[data-body-name]')?.value, vol: li.querySelector('.pc-muted')?.textContent })));
  const passRows = rows.slice(2);
  ok(passRows.length === 6 && passRows.every((r) => /1[,\s]?350/.test(r.vol)), `the part panel lists each pass body with its volume: ${rows.map((r) => r.name + ' ' + r.vol).join(' | ')}`);
  if (passRows.length) {
    const name = page.locator(`[data-props] [data-body-name="${passRows[0].id}"]`);
    await name.click(); await name.fill('Root pass'); await name.press('Enter'); await built();
    ok(await pc((id) => document.querySelector(`[data-props] [data-body-name="${id}"]`)?.value === 'Root pass', passRows[0].id), 'one pass body is renamed by itself');
    await page.locator(`[data-props] [data-body-hide="${passRows[2].id}"]`).click(); await built();
    await page.screenshot({ path: 'tmp/mw1238-hidden-outer.png' });
    await page.keyboard.press('Control+z'); await built(); await page.keyboard.press('Control+z'); await built();
  }
  await reselect();
  console.log('\n== limits');
  for (const v of [11, 0, 2.5]) {
    await typePasses(v); s = await state();
    const said = await st();
    ok(s.beads.length === 6 && await passesBox().inputValue() === '3' && /(1 to 10|from 1|whole)/i.test(said), `${v} is refused: "${said}"`);
  }
  console.log('\n== undo, redo, save and open again');
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await built(); s = await state();
  ok(s.beads.length === 2, `Undo: ${s.beads.length} beads`);
  await page.keyboard.press('Control+y'); await built(); s = await state();
  ok(s.beads.length === 6, `Redo: ${s.beads.length} bodies`);
  const text3 = await pc(() => window.partcraft.P.toJSON(window.partcraft.part)), v3 = JSON.parse(text3).version;
  await openText(await partText('butt')); await openText(text3); await reselect(); s = await state();
  ok(v3 > v1 && s.status === 'ok' && s.beads.length === 6 && await passesBox().inputValue() === '3', `saved (version ${v3}) and opened again: ${s.beads.length} bodies, "${s.sum}"`);
  console.log('\n== back to 1');
  await typePasses(1); s = await state();
  const textB = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  ok(s.beads.length === 2 && s.beads.every((b) => near(b.v, 4050, 1e-4)) && !textB.includes('"passes"') && JSON.parse(textB).version === v1, `one body per weld, file written as before (version ${JSON.parse(textB).version}): "${s.sum}"`);
  console.log('\n== intermittent 50 / 100');
  await typePasses(3);
  await page.locator('[data-props] [data-weld-run]').selectOption('stitch'); await built();
  await typeNum('stitchLength', 50); await typeNum('stitchPitch', 100); s = await state();
  ok(s.beads.length === 6 && s.beads.every((b) => near(b.max[0] - b.min[0], 50) && near(b.v, 675, 1e-4)) && /Welds: 2\. Passes: 3 each, 6 bodies\. Total length: 100 mm\./.test(s.sum), `every short weld is three bodies: "${s.sum}"`);
  await page.screenshot({ path: 'tmp/mw1238-stitch.png' });
  console.log('\n== a gap, and 10 passes on a 0.1 mm leg');
  await openText(await partText('upright', { lift: 1 })); await weld(); await typeNum('gap', 2); await typePasses(3); s = await state();
  ok(s.status === 'ok' && s.beads.length === 12, `across a 1 mm gap: ${s.beads.length} bodies ${s.message}`);
  await typeNum('gap', 0.5); await openText(await partText('upright')); await weld(); await typeNum('leg', 0.1); await typePasses(10); s = await state();
  ok(s.status === 'ok' && s.beads.length === 40 && s.beads.every((b) => b.v > 0), `0.1 mm leg at 10 passes: ${s.beads.length} bodies ${s.message}`);
  console.log('\n== edge welds are one pass');
  await openText(await partText('butt')); await weld(); s = await state();
  const n1 = s.beads.length;
  await typePasses(3); s = await state();
  const note = await pc(() => document.querySelector('[data-props] [data-weld-edge-pass]')?.textContent || '');
  ok(s.status === 'ok' && s.beads.length === n1 && note === 'Edge welds are made in one pass.', `${s.beads.length} edge beads, note "${note}", "${s.sum}"`);
  await page.locator('[data-props] [data-weld-run]').selectOption('spots'); await built();
  ok(!(await passesBox().count()) && !('passes' in (await feat())), 'Spots has no Passes field and drops it');
  ok(await pc(async () => (await (await fetch('/assets/apps/partcraft/dev/help/help.js')).text()).includes('Passes** (0.16)') || (await (await fetch('/assets/apps/partcraft/dev/help/help.js')).text()).includes('root pass')), 'the compiled help has the Passes paragraph');
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (e) { ok(false, e.stack || String(e)); await page.screenshot({ path: 'tmp/mw1238-failure.png' }).catch(() => {}); }
console.log('  ' + await machine(page).catch(() => ''));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
