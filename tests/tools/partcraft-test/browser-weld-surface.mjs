#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/**
 * browser-weld-surface.mjs — 0.16: the welding process of a Weld step and the surface of its bead on the page (/lab/partcraft,
 * Exact Solids on): the Process list and the tick, save and open, the four surfaces in the drawn pixels, the setting, the same
 * volume and triangles, and the welding order CSV.
 *   tools/gpu-remote/run.sh --session mw1305 --lab -- tools/partcraft-test/browser-weld-surface.mjs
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
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); if (/THREE\.|shader/i.test(m.text()) && m.type() !== 'log') problems.push('gl: ' + m.text().slice(0, 600)); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const built = async () => { await pc(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await pc(() => window.partcraft.built()); await page.waitForTimeout(300); };
const openText = async (t) => { await pc((t) => window.partcraft.openText(t, 'Weld.partcraft.json'), t); await built(); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(200); };
const weldId = () => pc(() => window.partcraft.part.features.find((f) => f.type === 'weld')?.id);
const panel = async () => { if (!(await page.locator('[data-props] [data-weld-find]').count())) { await page.click(`.pc-tree [data-id="${await weldId()}"]`); await built(); } };
const choose = async (v) => { await panel(); await page.selectOption('[data-props] [data-weld-process]', v); await built(); };
const state = () => pc(() => {
  const p = window.partcraft, f = p.part.features.find((x) => x.type === 'weld'), r = p.regen.results.get(f.id);
  const m = p.regen.mesh;
  return { process: f.process || '', surface: f.surface, version: JSON.parse(p.P.toJSON(p.part)).version, tris: +(p.view.canvas.dataset.weldSurface || 0), undo: p.undoDepth,
    volume: p.regen.bodies.filter((b) => b.id.split(':')[0] === f.id).map((b) => b.volume.toFixed(6)).join(), mesh: m.positions.length + ':' + m.positions.reduce((a, x, i) => a + x * (i % 7 + 1), 0).toFixed(4),
    beads: p.regen.bodies.filter((b) => b.id.split(':')[0] === f.id).length, surfaced: Object.keys(r.weld.surfaces || {}).length, kinds: [...new Set(Object.values(r.weld.surfaces || {}).map((x) => x.kind))].join(), rows: [...document.querySelectorAll('[data-props] [data-weld-joint]')].map((c) => c.textContent.trim()) };
});
/** The drawn pixels of the view, gray values; `clear` takes the selection and highlight away first. */
const pixels = async () => {
  await page.mouse.move(5, 5);
  await pc(() => { const v = window.partcraft.view; v.setHighlight(null); v.setHover(null); v.render(); });
  return pc(() => {
    const v = window.partcraft.view; v.render();
    const c = document.createElement('canvas'); c.width = v.canvas.width; c.height = v.canvas.height;
    const g = c.getContext('2d'); g.drawImage(v.canvas, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, out = new Array(c.width * c.height);
    for (let i = 0; i < out.length; i++) out[i] = d[4 * i] + d[4 * i + 1] + d[4 * i + 2];
    return out;
  });
};
/** The same framing for every picture compared. */
const framed = async () => { await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(250); return pixels(); };
const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 18) n++; return n; };
const csv = async () => { await panel(); const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-props] [data-weld-csv]')]); return readFile(await d.path(), 'utf8'); };
const setting = async (on) => {
  await page.click('[data-settings-open]');
  await page.waitForSelector('[data-app-settings][open], [data-app-settings].show');
  await page.locator('[data-app-settings]').getByText('Edge under the pointer', { exact: true }).first().click();
  const i = page.locator('input[name="pcWeldSurfaces"]');
  await i.scrollIntoViewIfNeeded(); await i.setChecked(on);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
};
/** A short base and upright, so the bead is large in the view. */
const plates = () => pc(() => {
  const { P, S } = window.partcraft, part = P.newPart('Weld'), front = { kind: 'base', name: 'front' };
  const rect = (plane, a, b, depth, op) => { const sk = S.newSketch(); S.addRect(sk, a, b); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...(op ? { op } : {}) }); };
  rect(front, [0, -25], [60, 30], 8);
  const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 8 });
  rect({ kind: 'ref', feature: at.id }, [8, 0], [52, 5], 30, 'new');
  return P.toJSON(part);
});

try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  await pc(() => window.partcraft.exactReady());
  console.log('\n== 1: weld, Process');
  await openText(await plates());
  await page.click('[data-features-menu] > summary'); await page.click('[data-features-menu] [data-cmd="weld"]'); await built();
  await panel();
  const leg = page.locator('[data-props] [data-param$=".leg"], [data-props] input[data-key$=".leg"]');
  await pc(() => { const p = window.partcraft, f = p.part.features.find((x) => x.type === 'weld'); f.leg = 6; p.rebuild(); }); await built(); await panel();
  let s = await state();
  const options = await page.locator('[data-props] [data-weld-process] option').allTextContents();
  ok(options.join() === 'Not said,Stick,Wire feed,TIG,Spot or tack' && s.process === '' && s.version === 115, `Process starts at Not said: ${options} (version ${s.version})`);
  ok(!(await page.locator('[data-props] [data-weld-surface]').count()) && s.tris === 0, 'no tick and nothing drawn while not said');
  const plain = s, shotPlain = await framed();
  let c = await csv();
  ok(c.split('\r\n')[0] === 'Number,Weld,Body 1,Body 2,Joint length (mm),Weld size (mm)', 'CSV with no process has no Process column');

  console.log('\n== 2: Stick, save and open');
  const u0 = (await state()).undo;
  await choose('stick'); s = await state();
  ok(s.process === 'stick' && s.undo === u0 + 1 && s.version >= 191 && s.kinds === 'ripples' && s.tris > 0, `Stick: one undo step, version ${s.version}, ${s.tris} triangles with ripples`);
  await panel();
  ok(await page.locator('[data-props] [data-weld-surface] input').isChecked(), 'Show the bead surface is ticked');
  ok(s.rows.length && s.rows.every((r) => r.includes('Stick')), `the order list names the process: ${s.rows[0]}`);
  const txt = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(await plates()); await openText(txt); await panel(); s = await state();
  ok(s.process === 'stick' && (await page.locator('[data-props] [data-weld-process]').inputValue()) === 'stick' && s.tris > 0, 'saved and opened: Stick is kept');
  c = await csv();
  ok(c.split('\r\n')[0].endsWith(',Process') && c.split('\r\n')[1].endsWith(',Stick'), 'CSV: ' + c.split('\r\n').slice(0, 2).join(' / '));

  console.log('\n== 3: the four surfaces in the pixels');
  const shots = {};
  for (const [v, kind] of [['stick', 'ripples'], ['wire', 'bands'], ['tig', 'cups'], ['spot', 'puddles']]) {
    await choose(v);
    shots[v] = await framed(); s = await state();
    const n = differ(shots[v], shotPlain);
    ok(s.kinds === kind && n > 150, `${v}: ${kind}, ${n} pixels differ from plain`);
    ok(s.volume === plain.volume && s.mesh === plain.mesh, `${v}: same volume (${s.volume.split(',')[0]}) and same triangles`);
    await page.screenshot({ path: `tmp/mw1305-${v}.png` });
  }
  const names = Object.keys(shots);
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const n = differ(shots[names[i]], shots[names[j]]); ok(n > 100, `${names[i]} and ${names[j]} differ (${n} pixels)`); }

  console.log('\n== 4: the tick and the setting');
  await choose(''); await panel();
  const base = await framed();   // plain, with the panel and the view in the state the next pictures have
  await choose('tig'); await panel();
  const on = differ(await framed(), base);
  ok(on > 150, `TIG against that plain picture: ${on} pixels differ`);
  await panel();
  await page.locator('[data-props] [data-weld-surface] input').click(); await built(); s = await state();
  let n = differ(await framed(), base);
  ok(s.surface === false && s.tris === 0 && n < 30, `unticked: drawn plain (${n} pixels differ)`);
  await panel(); await page.locator('[data-props] [data-weld-surface] input').click(); await built(); s = await state();
  ok(s.surface === undefined && s.tris > 0, 'ticked again');
  await setting(false); s = await state();
  n = differ(await framed(), base);
  await page.screenshot({ path: 'tmp/mw1305-off.png' });
  ok(s.tris === 0 && n < 30, `setting off: every bead plain (${n} pixels differ)`);
  await setting(true); s = await state();
  ok(s.tris > 0, 'setting on: drawn again');

  console.log('\n== 5: tacks, other bead kinds, see-through, hide');
  await choose('spot'); await panel();
  await page.selectOption('[data-props] [data-weld-run]', 'tacks'); await built(); s = await state();
  ok(s.kinds === 'puddles' && s.tris > 0, 'tacks: a puddle each');
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.screenshot({ path: 'tmp/mw1305-tacks.png' });
  await panel(); await page.selectOption('[data-props] [data-weld-run]', 'full'); await built(); await choose('stick'); await panel();
  await page.fill('[data-props] [data-weld-passes]', '3'); await page.press('[data-props] [data-weld-passes]', 'Enter'); await built(); s = await state();
  ok(s.tris > 0 && s.beads === 12 && s.surfaced === 12, `3 passes: ${s.beads} bead bodies, ${s.surfaced} with a surface`);
  await pc(() => { const v = window.partcraft.view; v.setDisplayStyle('see'); }); await page.screenshot({ path: 'tmp/mw1305-see.png' });
  await pc(() => window.partcraft.view.setDisplayStyle('shaded'));
  await choose(''); s = await state();
  ok(s.process === '' && s.tris === 0 && s.version === 163, `Not said again: plain, nothing of the process in the file (version ${s.version})`);
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
  ok(await pc(async () => (await (await fetch('/assets/apps/partcraft/dev/help/help.js')).text()).includes('Process and bead surface')), 'the compiled help has the paragraph');
} catch (e) { ok(false, e.stack || String(e)); await page.screenshot({ path: 'tmp/mw1305-failure.png' }).catch(() => {}); }
console.log('  ' + await machine(page).catch(() => ''));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
