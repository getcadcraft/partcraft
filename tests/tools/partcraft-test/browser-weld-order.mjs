#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-weld-order.mjs — 0.16: the welding order of a Weld step on the page (/lab/partcraft, Exact Solids on): the numbers in the
 * panel, Earlier and Later with focus and the status line, save and open again, the CSV, unticking, a longer upright, a fourth
 * body's new joints, Undo, and a part in inches.
 *   tools/gpu-remote/run.sh --session mw1236 --lab -- tools/partcraft-test/browser-weld-order.mjs     (or here: node <this file>)
 */
import { readFile } from 'node:fs/promises';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; p.off = { ...(p.off || {}), print3d: 'user' }; delete p.on.print3d; localStorage.setItem(k, JSON.stringify(p)); } catch { /* no storage */ } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const built = async () => { await pc(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await pc(() => window.partcraft.built()); await page.waitForTimeout(300); };
const openText = async (t) => { await pc((t) => window.partcraft.openText(t, 'Weld.partcraft.json'), t); await built(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(150); };
const weldId = () => pc(() => window.partcraft.part.features.find((f) => f.type === 'weld')?.id);
const panel = async () => { if (!(await page.locator('[data-props] [data-weld-find]').count())) { await page.click(`.pc-tree [data-id="${await weldId()}"]`); await built(); } };
/** The joints as the panel shows them, top to bottom. */
const state = () => pc(() => {
  const p = window.partcraft, f = p.part.features.find((x) => x.type === 'weld'), r = f && p.regen.results.get(f.id);
  return { order: f?.order || null, version: JSON.parse(p.P.toJSON(p.part)).version, undo: p.undoDepth, krnN: r?.weld?.joints.map((j) => [j.key, j.n]) || [],
    status: document.querySelector('[data-status]')?.textContent || '',
    rows: [...document.querySelectorAll('[data-props] [data-weld-joint]')].map((c) => { const row = c.closest('.pc-weld-row'); return { key: c.dataset.weldKey, n: c.dataset.weldNumber ? +c.dataset.weldNumber : null, text: c.textContent.trim(), on: c.querySelector('input').checked,
      btns: row ? [...row.querySelectorAll('button')].map((b) => ({ name: b.getAttribute('aria-label'), words: b.textContent, off: b.getAttribute('aria-disabled') === 'true' })) : [] }; }) };
});
const press = async (key, move) => { await page.locator('[data-props] [data-weld-move="' + move + '"]').nth(key).click(); await built(); };
const focused = () => pc(() => ({ move: document.activeElement?.dataset?.weldMove || null, key: document.activeElement?.dataset?.weldKey || null, name: document.activeElement?.getAttribute('aria-label') || '' }));
const numbers = (s) => s.rows.map((r) => r.key + '=' + r.n).sort().join();
const csv = async () => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-props] [data-weld-csv]')]); return { name: d.suggestedFilename(), text: await readFile(await d.path(), 'utf8') }; };

/** A base plate and two uprights as three bodies (the Weld step is added by clicking). */
const threeBodies = () => pc(() => {
  const { P, S } = window.partcraft, part = P.newPart('Weld'), front = { kind: 'base', name: 'front' };
  const rect = (plane, a, b, depth, op) => { const sk = S.newSketch(); S.addRect(sk, a, b); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...(op ? { op } : {}) }); };
  rect(front, [-20, -20], [180, 30], 10);
  const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 10 });
  rect({ kind: 'ref', feature: at.id }, [0, 0], [60, 5], 50, 'new');
  rect({ kind: 'ref', feature: at.id }, [90, 0], [150, 5], 40, 'new');
  return P.toJSON(part);
});

try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  await pc(() => window.partcraft.exactReady());
  console.log('\n== 1: three bodies, Weld, numbers in front');
  await openText(await threeBodies());
  await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="weld"]'); await built(); await panel();
  let s = await state();
  ok(s.rows.length === 8 && s.rows.every((r, i) => r.n === i + 1 && r.text.startsWith((i + 1) + '. ')), `eight joints numbered: ${s.rows.map((r) => r.text).join(' | ')}`);
  ok(s.order === null && s.version === 115, 'no order in the file until one is changed');
  ok(s.rows[0].btns.map((b) => b.name).join() === 'Weld joint 1 earlier,Weld joint 1 later' && s.rows[0].btns[0].off && !s.rows[0].btns[1].off && s.rows.at(-1).btns[1].off && s.rows.at(-1).btns[0].name === 'Weld joint 8 earlier', 'two buttons per joint with their names, off at the ends');

  console.log('\n== 2: Later and Earlier');
  const [k1, k2] = [s.rows[0].key, s.rows[1].key], u0 = s.undo;
  await press(0, 'later'); s = await state();
  ok(s.rows[0].key === k2 && s.rows[1].key === k1 && s.rows[1].n === 2 && s.undo === u0 + 1, `Later on joint 1: it is 2, the other 1, one undo step (${s.undo - u0})`);
  ok(/joint 1 is now joint 2/.test(s.status), `status: "${s.status}"`);
  let f = await focused();
  ok(f.move === 'later' && f.key === k1 && f.name === 'Weld joint 2 later', `focus stays on Later of the same joint (${f.name})`);
  ok(new Map(s.krnN).get(k1) === 2 && new Map(s.krnN).get(k2) === 1, 'the rebuild lists the same numbers');
  await page.keyboard.press('Enter'); await built(); s = await state(); f = await focused();
  ok(s.rows[2].key === k1 && f.key === k1 && f.name === 'Weld joint 3 later', `from the keyboard, again: ${f.name}`);
  const last = s.rows.at(-1).key;
  await press(7, 'earlier'); s = await state();
  ok(s.rows[6].key === last && /joint 8 is now joint 7/.test(s.status) && s.undo === u0 + 3, `Earlier on the last moves it up one: "${s.status}"`);
  const u1 = s.undo;
  await page.locator('[data-props] [data-weld-move="earlier"]').first().focus(); await page.keyboard.press('Enter'); await built(); s = await state();
  ok(s.undo === u1, 'Earlier on joint 1 does nothing (no undo step)');
  const kept = s.rows.map((r) => r.key);
  await page.screenshot({ path: 'tmp/mw1236-order.png' });

  console.log('\n== 3: save and open again');
  const txt = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(await threeBodies()); await openText(txt); await panel(); s = await state();
  ok(s.rows.map((r) => r.key).join() === kept.join() && s.rows.every((r, i) => r.n === i + 1) && s.version === 115, `the same order after opening (file version ${s.version})`);

  console.log('\n== 4: the CSV');
  let c = await csv();
  const lines = c.text.trim().split('\r\n');
  ok(/weld order\.csv$/.test(c.name) && lines[0] === 'Number,Weld,Body 1,Body 2,Joint length (mm),Weld size (mm)' && lines.length === 9 && lines.slice(1).every((l, i) => l.startsWith((i + 1) + ',Fillet,')), `${c.name}: ${lines.join(' / ')}`);
  const lens = s.rows.map((r) => r.text.match(/Fillet, ([\d.]+) mm/)[1]);
  ok(lines.slice(1).map((l) => l.split(',').at(-2)).join() === lens.join() && lines.slice(1).every((l) => l.endsWith(',4')), 'lengths in welding order and the leg as size');

  console.log('\n== 5: untick, tick again');
  const gone = s.rows[2].key, u2 = s.undo;
  await page.locator('[data-props] [data-weld-joint] input').nth(2).click(); await built(); s = await state();
  ok(s.rows.at(-1).key === gone && s.rows.at(-1).n === null && !/^\d+\. /.test(s.rows.at(-1).text) && !s.rows.at(-1).btns.length, `unticked: no number, after the others ("${s.rows.at(-1).text}")`);
  ok(s.rows.slice(0, 7).map((r) => r.n).join() === '1,2,3,4,5,6,7' && s.rows.slice(0, 7).map((r) => r.key).join() === kept.filter((k) => k !== gone).join(), 'the others close up');
  c = await csv();
  ok(c.text.trim().split('\r\n').length === 8, 'the CSV lists the ticked joints only');
  await page.keyboard.press('Control+z'); await built(); s = await state();
  ok(s.rows.map((r) => r.key).join() === kept.join() && s.undo === u2, 'Undo: ticked again, its old number');

  console.log('\n== 6: an upright made longer');
  const before = numbers(s);
  await pc(() => { const p = window.partcraft, sks = p.part.features.filter((f) => f.type === 'sketch'); for (const e of sks[1].sketch.entities) if (e.type === 'point' && Math.abs(e.x - 60) < 1e-9) e.x = 75; p.rebuild(); });
  await built(); await panel(); s = await state();
  ok(numbers(s) === before && s.rows.some((r) => /, 75 mm/.test(r.text)), 'the order holds with the longer upright');

  console.log('\n== 7: a fourth body with a new joint');
  const four = await pc(() => {
    const { P, S } = window.partcraft, part = P.readPart(JSON.parse(P.toJSON(window.partcraft.part)));
    const at = part.features.find((x) => x.type === 'plane'), sk = S.newSketch(); S.addRect(sk, [165, 0], [170, 20]);
    const sketch = P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: at.id }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: sketch.id, depth: 30, op: 'new' });
    const w = part.features.findIndex((x) => x.type === 'weld'); part.features.push(...part.features.splice(w, 1));
    return P.toJSON(part);
  });
  const old = s.rows.map((r) => r.key);
  await openText(four); await panel(); s = await state();
  ok(s.rows.length === 12 && s.rows.slice(0, 8).map((r) => r.key).join() === old.join() && s.rows.slice(8).map((r) => r.n).join() === '9,10,11,12', `the new joints are last: ${s.rows.slice(8).map((r) => r.text).join(' | ')}`);
  await page.screenshot({ path: 'tmp/mw1236-four.png' });

  console.log('\n== 8: Undo back through each change');
  await openText(await threeBodies()); await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="weld"]'); await built(); await panel();
  const seen = [(await state()).rows.map((r) => r.key).join()];
  await press(0, 'later'); seen.push((await state()).rows.map((r) => r.key).join());
  await press(3, 'earlier'); seen.push((await state()).rows.map((r) => r.key).join());
  await page.keyboard.press('Control+z'); await built(); s = await state();
  ok(s.rows.map((r) => r.key).join() === seen[1], 'first Undo');
  await page.keyboard.press('Control+z'); await built(); s = await state();
  ok(s.rows.map((r) => r.key).join() === seen[0] && s.order === null, 'second Undo: as first welded, no order');
  await page.keyboard.press('Control+y'); await built(); await page.keyboard.press('Control+y'); await built(); s = await state();
  ok(s.rows.map((r) => r.key).join() === seen[2], 'Redo twice');

  console.log('\n== 9: a part in inches');
  const inch = await pc(() => { const j = JSON.parse(window.partcraft.P.toJSON(window.partcraft.part)); j.sizeUnits = { unit: 'in' }; return JSON.stringify(j); });
  await openText(inch); await panel(); s = await state();
  c = await csv();
  const il = c.text.trim().split('\r\n');
  ok(il[0] === 'Number,Weld,Body 1,Body 2,Joint length (in),Weld size (in)' && il.slice(1).some((l) => /,2\.36\d*,0\.157\d*$/.test(l)), `inches: ${il[0]} / ${il[1]}`);

  ok(await pc(async () => (await (await fetch('/assets/apps/partcraft/dev/help/help.js')).text()).includes('Save weld order as CSV')), 'the compiled help has the welding order');
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (e) { ok(false, e.stack || String(e)); await page.screenshot({ path: 'tmp/mw1236-failure.png' }).catch(() => {}); }
console.log('  ' + await machine(page).catch(() => ''));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
