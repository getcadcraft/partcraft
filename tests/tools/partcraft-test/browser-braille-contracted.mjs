#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-braille-contracted.mjs — MW.1355 (contracted braille from the Contracted braille add-on) on the lab page (/lab/partcraft).
 * Add-on off: no Grade. Switched on in Settings: Braille on a plate, "the knowledge of people", Grade: Contracted: fewer cells, listed by dot
 * numbers, a dome per dot; Uncontracted again; refusals ({Room}); Save; add-on off and reload: the same solid, the text read-only.
 *   tools/gpu-remote/run.sh --session mw1355 --lab --with public_html/assets/apps/partcraft/dev -- tools/partcraft-test/browser-braille-contracted.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { launch, labCookie, BASE, machine } = await import('../gpu-remote/browser.mjs');
const OUT = path.join(REPO, 'tmp/mw1355/shots'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); } catch { /* no storage */ } });
const page = await ctx.newPage();
const problems = [];
const refused = [];   // responses the server throttled (429): listed apart, they are not the app's own errors
page.on('response', (r) => { if (r.status() === 429) refused.push(new URL(r.url()).pathname); });
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const load = async () => {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 90000 });
  await page.evaluate(() => window.partcraft.built());
};
const settle = async () => { await page.evaluate(() => window.partcraft.built()); await page.waitForTimeout(400); await page.evaluate(() => window.partcraft.built()); };
const pc = (fn, a) => page.evaluate(fn, a);
const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.png') });
const closeRecover = async () => { await page.waitForTimeout(700); await pc(() => document.querySelector('dialog[data-autosave-dialog]')?.close()); };
await load(); await closeRecover();

const openPart = (kind, props) => pc(async ({ kind, props }) => { const P = await import('/assets/apps/partcraft/dev/part.js'); const part = P.newPart('Plate'); P.addFeature(part, 'shape', { kind, ...props }); window.partcraft.openText(P.toJSON(part), 'Plate.partcraft.json'); }, { kind, props });
const volume = () => pc(() => window.partcraft.regen.stats.volume);
const braille = () => pc(() => { const f = window.partcraft.part.features.find((x) => x.type === 'braille'); if (!f) return null; const r = window.partcraft.regen.results.get(f.id); return { f: JSON.parse(JSON.stringify(f)), status: r?.status, message: r?.message || '', br: r?.info?.braille || null }; });
const panel = () => pc(() => { const p = document.querySelector('[data-props]'); return { text: p?.textContent || '', lines: [...p.querySelectorAll('[data-br-cells]')].map((n) => n.dataset.brCells), width: p.querySelector('[data-br-width]')?.dataset.brWidth || '', height: p.querySelector('[data-br-height]')?.dataset.brHeight || '', refused: p.querySelector('[data-br-refused]')?.dataset.brRefused || '', warns: [...p.querySelectorAll('[data-br-warn]')].map((n) => n.dataset.brWarn), problem: p.querySelector('[data-br-problem]')?.textContent || '' }; });
const statusText = () => pc(() => document.body.innerText);
/** Click the screen point of a world point. */
const clickAt = async (p) => {
  const at = await pc((p) => { const v = window.partcraft.view, T = window.partcraft.host.THREE, rect = v.canvas.getBoundingClientRect(), q = new T.Vector3(...p).project(v.camera); return { x: rect.left + (q.x + 1) / 2 * rect.width, y: rect.top + (1 - q.y) / 2 * rect.height }; }, p);
  await page.mouse.click(at.x, at.y); await page.waitForTimeout(300);
};
const cmd = async () => { await page.locator('.pc-tools [data-features-menu] summary').waitFor({ state: 'visible', timeout: 15000 }); await page.click('.pc-tools [data-features-menu] summary'); await page.click('.pc-tools [data-cmd="braille"]'); await settle(); };
const bbox = () => pc(() => { const p = window.partcraft.regen.mesh.positions, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[i + k]); hi[k] = Math.max(hi[k], p[i + k]); } return { lo, hi }; });
const view = async (n) => { await pc((n) => { window.partcraft.view.view(n); window.partcraft.view.fit(); }, n); await page.waitForTimeout(900); };
const setNum = async (id, k, v) => { const i = page.locator(`[data-props] input[data-param-key="${id}.${k}"]`).first(); await i.fill(String(v)); await i.press('Enter'); await settle(); };
const setText = async (v) => { const i = page.locator('[data-props] textarea[data-br-text]'); await i.fill(v); await i.press('Control+Enter'); await settle(); };
/** The dome tops in the built mesh: the distinct points at height y, as [x, z]. */
const apexes = (y) => pc((y) => { const p = window.partcraft.regen.mesh.positions, out = new Map(); for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 1] - y) < 1e-4) out.set(p[i].toFixed(3) + ',' + p[i + 2].toFixed(3), [p[i], p[i + 2]]); return [...out.values()]; }, y);
/** Apexes as offsets from the text block's top left corner (top view: right is +x, down the page is +z). */
const offsets = async (y, c) => (await apexes(y)).map(([x, z]) => [+(x - c.f.at[0] + c.br.width / 2).toFixed(2), +(z + c.f.at[1] + c.br.height / 2).toFixed(2)]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
const has = (list, x, y) => list.some(([a, b]) => Math.abs(a - x) < 0.02 && Math.abs(b - y) < 0.02);

const ID = 'braille-contracted';
// open Settings and walk to the add-on's row as a person would: its tab, then its section of the tab's list
const toRow = async (sel) => {
  await page.click('[data-settings-open]'); await page.waitForTimeout(700);
  const el = page.locator(sel).first();
  if (await el.isVisible()) return el;
  for (const tab of await page.locator('dialog[data-app-settings] [data-settings-tab]').all()) {
    if (!(await tab.isVisible())) continue;
    await tab.click(); await page.waitForTimeout(250);
    if (await el.isVisible()) return el;
    for (const nav of await page.locator('dialog[data-app-settings] :is([role="tab"], summary, [data-sec-nav] button, nav button)').all()) {
      if (!(await nav.isVisible())) continue;
      await nav.click().catch(() => {}); await page.waitForTimeout(150);
      if (await el.isVisible()) return el;
    }
  }
  console.log('  chain: ' + await el.evaluate((n) => { const out = []; for (let x = n; x && x !== document.body; x = x.parentElement) out.push(x.tagName + '.' + x.className + (x.hidden ? '[hidden]' : '') + [...x.attributes].filter((a) => a.name.startsWith('data-')).map((a) => '[' + a.name + '=' + a.value + ']').join('') + (getComputedStyle(x).display === 'none' ? '{none}' : '')); return out.join(' < '); }).catch((e) => e.message));
  return el;
};
const closeSettings = async () => { for (let i = 0; i < 3 && (await page.locator('dialog[data-app-settings][open]').count()); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };
const toggle = async (on) => {
  const box = await toRow(`[data-addon-toggle="${ID}"]`);
  const seen = await box.isVisible();
  if (seen) await box.setChecked(on); else await pc(([id, v]) => window.ccAddons.loader.setEnabled(id, v), [ID, on]);
  await page.waitForTimeout(800);
  if (on) await shot('mw1332-0-settings');
  await closeSettings();
  return seen;
};
const state = () => pc((id) => window.ccAddons.list().find((a) => a.id === id)?.state, ID);
const open_ = async () => { await load(); await closeRecover(); await page.waitForFunction(() => window.ccAddons, null, { timeout: 30000 }); await page.waitForTimeout(800); };
const gradeSel = () => page.locator('[data-props] select').filter({ has: page.locator('option', { hasText: 'Uncontracted' }) }).first();
const gradeRow = () => pc(() => /Uncontracted[\s\S]*Contracted/.test([...document.querySelectorAll('[data-props] select')].map((s) => [...s.options].map((o) => o.textContent).join()).join()));
const grade = async (v) => { await gradeSel().selectOption(v); await page.waitForTimeout(1500); await settle(); };
const cellsOf = () => pc(() => [...document.querySelectorAll('[data-props] [data-br-cells]')].map((n) => n.dataset.brCells));
const count = () => pc(() => document.querySelector('[data-props] [data-br-count]')?.dataset.brCount || '');
const waitCells = async (want) => { await page.waitForFunction((w) => [...document.querySelectorAll('[data-props] [data-br-cells]')].map((n) => n.dataset.brCells).join(' / ') === w, want, { timeout: 20000 }).catch(() => {}); await settle(); return (await cellsOf()).join(' / '); };
const meshKey = () => pc(() => { const m = window.partcraft.regen.mesh; return m.positions.length + ':' + Array.from(m.positions).map((v) => v.toFixed(4)).sort().join().split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 0); });
const libRequests = [];
page.on('request', (r) => { if (/braille-contracted\/lib\//.test(r.url())) libRequests.push(new URL(r.url()).pathname.split('/lib/')[1]); });
const foreign = [];
page.on('request', (r) => { const u = new URL(r.url()); if (/^https?:/.test(u.protocol) && u.host !== new URL(BASE).host) foreign.push(u.host); });

const TEXT = 'the knowledge of people';
await open_();
const offAtStart = (await state()) !== 'active';
ok(offAtStart, '1: the add-on is off at first: ' + (await state()));
await openPart('box', { length: 160, width: 30, height: 3 }); await settle();
const top = (await bbox()).hi[1];
await view('iso');
await clickAt([0, top, 0]); await cmd();
await setText(TEXT);
let c = await braille();
const plainCells = c?.br?.cells?.join(), plainVol = await volume(), plainList = (await cellsOf()).join(' / ');
ok(c?.status === 'ok' && plainCells === '23' && c.br.dots > 50, '2: uncontracted: 23 cells, ' + c?.br?.dots + ' dots ' + (c?.message || ''));
ok(!(await gradeRow()) && !(await page.locator('[data-props] [data-br-count]').count()), '3: without the add-on there is no Grade and the panel is as before');

// add it in Settings
const box = await toRow(`[data-addon-toggle="${ID}"]`);
const seen = await box.isVisible();
ok(seen, '4: Contracted braille is listed in Settings, Add-ons');
if (seen) await box.setChecked(true); else await pc((id) => window.ccAddons.loader.setEnabled(id, true), ID);
await page.waitForTimeout(1200); await shot('1-settings'); await closeSettings();
ok((await state()) === 'active', '5: switched on: ' + (await state()));
ok(libRequests.length === 0, '6: the library is not loaded at switch-on: ' + libRequests.join());
await page.getByText('Braille1', { exact: true }).first().click(); await settle();
ok(await gradeRow(), '7: the panel now has Grade');
await grade('2');
let list = await waitCells('2346, space, 13, space, 12356, space, 1234');
c = await braille();
ok(c.status === 'ok' && c.f.grade === '2' && c.f.text === TEXT && c.br.cells.join() === '7' && (await count()) === '7', `8: contracted: ${list} (${await count()} cells) ${c.message}`);
ok(c.br.dots === 4 + 2 + 5 + 4 && (await apexes(top + 0.5)).length === 15 && (await volume()) < plainVol, `9: ${c.br.dots} dots in the mesh, fewer than uncontracted`);
ok(libRequests.includes('liblouis.js') && libRequests.filter((f) => f.startsWith('tables/')).length === 6, '10: the library and six tables came from the add-on folder: ' + libRequests.join(' '));
await shot('2-contracted'); await page.locator('[data-props] [data-br-count]').scrollIntoViewIfNeeded(); await shot('2b-cell-list'); await view('top'); await shot('3-contracted-top'); await view('iso');
const undo = async () => { await page.click('.pc-tools [data-cmd="undo"]'); await settle(); };
await undo(); c = await braille();
ok(!c.f.grade && !c.f.cells && (await volume()) === plainVol, '11: one Undo takes the grade and cells back');
await page.getByText('Braille1', { exact: true }).first().click(); await settle();
await grade('2'); await waitCells('2346, space, 13, space, 12356, space, 1234');
await grade('1'); c = await braille();
ok(!('grade' in c.f) && !('cells' in c.f) && (await cellsOf()).join(' / ') === plainList && (await volume()) === plainVol, '12: Uncontracted again: the same cells as before, no cells kept in the file');
await grade('2'); await waitCells('2346, space, 13, space, 12356, space, 1234');

// changing the text translates it in the same step
await setText('The child'); list = await waitCells('6, 2346, space, 16'); c = await braille();
ok(c.f.text === 'The child' && JSON.stringify(c.f.cells) === '[[[6],[2,3,4,6],[],[1,6]]]', '13: text change translates: ' + list);
await undo(); c = await braille();
ok(c.f.text === TEXT && c.br.cells.join() === '7', '14: Undo takes text and cells back together');
await page.getByText('Braille1', { exact: true }).first().click(); await settle();
await setText('Room {Room}'); await page.waitForTimeout(1500); c = await braille();
ok(c.f.text === TEXT && /cannot take a name in braces/.test(await statusText()), '15: a name in braces is refused with a sentence, nothing changed');
ok((await page.locator('[data-props] textarea[data-br-text]').inputValue()) === TEXT, '16: the box shows the kept text again');
await shot('4-refused');

const good = await volume(), key = await meshKey();
const saved = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
ok(/"grade": ?"2"/.test(saved) && /"cells"/.test(saved) && JSON.parse(saved).version >= 200, '17: saved with grade and cells, file version ' + JSON.parse(saved).version);
await open_();
ok((await state()) === 'active', '18: still on after a reload');
await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), saved); await settle();
ok((await volume()) === good && (await meshKey()) === key, '19: saved and opened: the same body');

// take the add-on away and reload
await pc((id) => window.ccAddons.loader.setEnabled(id, false), ID); await page.waitForTimeout(800);
libRequests.length = 0;
await open_();
ok((await state()) !== 'active', '20: the add-on is off after reload: ' + (await state()));
await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), saved); await settle();
c = await braille();
ok(c.status === 'ok' && (await volume()) === good && (await meshKey()) === key, '21: without the add-on the same body builds');
await view('iso'); await page.getByText('Braille1', { exact: true }).first().click(); await settle();
const area = page.locator('[data-props] textarea[data-br-text]');
ok((await area.inputValue()) === TEXT && (await area.evaluate((n) => n.readOnly)), '22: the text is shown, read-only');
ok((await pc(() => document.querySelector('[data-props] [data-br-needs-addon]')?.textContent)) === 'Contracted (the add-on is needed to change the text)', '23: with the sentence');
ok((await cellsOf()).join(' / ') === '2346, space, 13, space, 12356, space, 1234' && libRequests.length === 0, '24: the cells are listed, nothing of the library is loaded');
await shot('5-without-addon');
await grade('1'); c = await braille();
ok(!c.f.grade && c.br.cells.join() === '23' && !(await area.evaluate((n) => n.readOnly)), '25: Uncontracted without the add-on works');

ok(!foreign.length, '26: no request to another site: ' + [...new Set(foreign)].join(' '));
ok(!problems.length, 'no page errors: ' + problems.slice(0, 4).join(' | '));
console.log('throttled (429): ' + refused.length);
console.log('machine: ' + await machine(await browser.newPage()));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
