#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-braille.mjs — MW.1234 (braille on a part) on the lab page (/lab/partcraft, the mesh kernel).
 * An 80 × 30 × 3 plate: click the top, Features > More > Braille; type "Room 12": the cells and the block size in the panel, a dome per dot
 * at the braille spacings (counted from the built mesh); a second line 10 mm below; Backing plate with margin and height; é refused; too
 * wide; Save, reload, open; Undo; Export STL with the domes in the file.
 *   tools/gpu-remote/run.sh --session mw1234 --lab --with public_html/assets/apps/partcraft/dev -- tools/partcraft-test/browser-braille.mjs
 * MW.1457: braille characters typed or pasted (same solid as the letters), eight-dot refused, save and reload.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { launch, labCookie, BASE, machine } = await import('../gpu-remote/browser.mjs');
const OUT = path.join(REPO, 'tmp/mw1234/shots'); fs.mkdirSync(OUT, { recursive: true });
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

await openPart('box', { length: 80, width: 30, height: 3 }); await settle();
const bb = await bbox(), top = bb.hi[1];
ok(Math.abs((await volume()) - 7200) < 0.01, 'plate 80 x 30 x 3');
await view('iso');
await clickAt([0, top, 0]); await cmd();
let c = await braille();
ok(!!c && c.status === 'ok', 'Braille added from the menu on the clicked face: ' + (c ? c.status + ' ' + c.message : 'none'));
const id = c.f.id;
ok(Math.hypot(...c.f.at) < 1, 'placed where the face was clicked: ' + c.f.at.join(', '));
await setText('Room 12');
c = await braille();
let p = await panel();
ok(c.status === 'ok' && c.f.text === 'Room 12', 'typed: ' + c.message);
ok(p.lines.length === 1 && p.lines[0] === 'capital, r, o, o, m, space, number, 1, 2', 'panel cells: ' + p.lines.join(' / '));
ok(p.width === '52' && p.height === '6.5' && /Text block: 52 × 6\.5 mm/.test(p.text), `panel block size: ${p.width} x ${p.height}`);
ok(c.f.dotDia === 1.5 && c.f.dotHeight === 0.5 && c.f.dotSpacing === 2.5 && c.f.cellSpacing === 6, 'standard sizes');
// dots: capital 1, r 4, o 3, o 3, m 3, space 0, number sign 4, a 1, b 2
let o = await offsets(top + 0.5, c);
ok(o.length === 21 && c.br.dots === 21, `21 domes in the mesh (${o.length})`);
ok(has(o, 3.25, 5.75) && !has(o, 0.75, 0.75), 'the capital sign is dot 6: right column, bottom row of the first cell');
ok(has(o, 6.75, 0.75) && has(o, 6.75, 3.25) && has(o, 6.75, 5.75) && has(o, 9.25, 3.25), 'r is dots 1235 in the second cell, 6 mm on, dots 2.5 mm apart');
ok(Math.abs((await bbox()).hi[1] - (top + 0.5)) < 1e-4, 'the dots stand 0.5 mm up');
const v12 = (await volume()) - 7200;
ok(v12 > 21 * 0.45 * 0.9 && v12 < 21 * 0.56, `dome volume added ${v12.toFixed(3)} mm3 (cap formula 21 x ${(Math.PI * 0.5 * (3 * 0.75 ** 2 + 0.25) / 6).toFixed(3)})`);
await shot('1-room12-iso'); await view('top'); await shot('2-room12-top'); await view('iso');

await setText('Room 12\nab');
c = await braille(); p = await panel();
o = await offsets(top + 0.5, c);
ok((await page.locator('[data-props] textarea[data-br-text]').inputValue()) === 'Room 12\nab', 'the Text box holds what was typed');
ok(c.status === 'ok' && p.lines.length === 2 && p.lines[1] === 'a, b' && p.height === '16.5' && o.length === 24, `two lines: ${p.lines.join(' / ')}, ${p.height} mm, ${o.length} domes`);
ok(has(o, 0.75, 10.75) && has(o, 6.75, 10.75) && has(o, 6.75, 13.25), 'the second line sits 10 mm below');
await view('top'); await shot('3-two-lines-top'); await view('iso');

const before = await volume();
await page.locator('[data-props]').getByText('Backing plate', { exact: true }).click(); await settle();
c = await braille();
ok(c.status === 'ok' && c.f.plate === true && c.f.margin === 3 && c.f.plateHeight === 0.6, 'Backing plate ticked: ' + c.message);
const slab = (await volume()) - before, full = (52 + 6) * (16.5 + 6) * 0.6;
ok(slab > full - 3 && slab <= full + 0.01 && Math.abs((await bbox()).hi[1] - (top + 1.1)) < 1e-4, `a plate ${slab.toFixed(1)} of ${full.toFixed(1)} mm3 (rounded corners), dots on top of it`);
await setNum(id, 'margin', 2); await setNum(id, 'plateHeight', 1);
c = await braille();
ok(c.status === 'ok' && c.f.margin === 2 && c.f.plateHeight === 1 && Math.abs((await bbox()).hi[1] - (top + 1.5)) < 1e-4 && (await apexes(top + 1.5)).length === 24, 'typed margin 2 and height 1: ' + c.message);
await view('iso'); await shot('4-plate-iso'); await view('top'); await shot('5-plate-top'); await view('iso');

await setNum(id, 'dotDia', 2);
p = await panel(); c = await braille();
ok(c.status === 'ok' && c.f.dotDia === 2 && p.warns.join() === 'dotDia' && /usual braille is 1\.4 to 1\.6 mm/.test(p.text), 'a large dot is taken with a warning: ' + p.warns.join());
await setNum(id, 'dotDia', 1.5);
const good = await volume();

await setText('Caf\u00e9');
c = await braille(); p = await panel();
ok(c.status === 'error' && /No braille cell for: é/.test(c.message) && p.refused === 'é', 'é refused: ' + c.message);
ok(Math.abs((await volume()) - 7200) < 0.01, 'nothing is built');
await shot('6-refused');

await setText('abcdefghijklmnop');
c = await braille(); p = await panel();
ok(c.status === 'error' && /16 cells and 13 fit across/.test(c.message) && /13 fit across/.test(p.problem), 'too wide: ' + c.message);
ok((await statusText()).includes('wider than the face'), 'the warning is on the page');
await shot('7-too-wide');

await setText('Room 12\nab');
ok(Math.abs((await volume()) - good) < 0.01, 'back to the good text');

// Export STL: the domes are in the file
const [dl] = await Promise.all([page.waitForEvent('download'), pc(() => document.querySelector('[data-cmd="export-stl"]').click())]);
const stl = fs.readFileSync(await dl.path()), tris = stl.readUInt32LE(80), tops = new Set(), heights = [0, 1, 2].map(() => -1e9);
for (let t = 0; t < tris; t++) for (let v = 0; v < 3; v++) { const at = 84 + t * 50 + 12 + v * 12; for (let k = 0; k < 3; k++) heights[k] = Math.max(heights[k], stl.readFloatLE(at + 4 * k)); }
for (let t = 0; t < tris; t++) for (let v = 0; v < 3; v++) { const at = 84 + t * 50 + 12 + v * 12; if (Math.abs(stl.readFloatLE(at + 8) - heights[2]) < 1e-3) tops.add(stl.readFloatLE(at).toFixed(3) + ',' + stl.readFloatLE(at + 4).toFixed(3)); }
ok(stl.length === 84 + tris * 50 && tops.size === 24, `STL ${dl.suggestedFilename()}: ${tris} triangles, ${tops.size} dome tops at z ${heights[2].toFixed(3)}`);

// save, reload, open
const saved = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
const version = JSON.parse(saved).version;
await load(); await closeRecover();
await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), saved); await settle();
const c2 = await braille();
ok(c2.status === 'ok' && c2.f.text === 'Room 12\nab' && c2.f.plate === true && c2.f.margin === 2 && c2.f.plateHeight === 1 && Math.abs((await volume()) - good) < 0.01, `saved (file version ${version}), reloaded, opened: the same feature`);

// Undo: a change, then the feature itself

await view('iso');
await page.getByText('Braille1', { exact: true }).first().click(); await settle();
await setText('xyz');
ok((await braille()).f.text === 'xyz', 'changed to xyz');
const undo = async () => { await page.click('.pc-tools [data-cmd="undo"]').catch(async () => { await pc(() => window.partcraft.view.canvas.focus()); await page.keyboard.press('Control+z'); }); await settle(); };
await undo();
ok((await braille()).f.text === 'Room 12\nab', 'Undo: the text is back');
await openPart('box', { length: 80, width: 30, height: 3 }); await settle();
await view('iso');
await clickAt([0, top, 0]); await cmd();
ok((await braille())?.status === 'ok', 'added again on a new plate');
await undo();
ok((await braille()) === null && Math.abs((await volume()) - 7200) < 0.01, 'Undo removes it');

// MW.1457: braille characters typed or pasted are built as they are
await openPart('box', { length: 80, width: 30, height: 3 }); await settle();
await view('iso');
await clickAt([0, top, 0]); await cmd();
await setText('hi');
c = await braille(); p = await panel();
const typedVol = await volume(), typedDots = await offsets(top + 0.5, c);
ok(c.status === 'ok' && p.lines[0] === 'h, i' && c.br.dots === 5 && typedDots.length === 5, 'typed hi: 5 domes: ' + p.lines.join());
await setText('');
/** Paste through the clipboard into the Text box, then apply. */
const paste = async (v) => { await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); await pc((v) => navigator.clipboard.writeText(v), v); const i = page.locator('[data-props] textarea[data-br-text]'); await i.fill(''); await i.focus(); await page.keyboard.press('Control+v'); await page.keyboard.press('Control+Enter'); await settle(); };
await paste('\u2813\u280a');
c = await braille(); p = await panel();
const givenDots = await offsets(top + 0.5, c);
ok(c.status === 'ok' && c.f.text === '\u2813\u280a' && p.lines[0] === 'dots 1-2-5, dots 2-4', 'pasted cells named by their dots: ' + p.lines.join() + ' ' + c.message);
ok((await volume()) === typedVol && JSON.stringify(givenDots) === JSON.stringify(typedDots), `the same solid as typed hi: ${await volume()} / ${typedVol}, ${givenDots.length} dome centers equal`);
await view('top'); await shot('8-pasted-top'); await view('iso');
await setText('A \u2801'); p = await panel();
ok(p.lines[0] === 'capital, a, space, dots 1', 'A and a given cell: ' + p.lines.join());
await setText('\u283c\u2801b'); p = await panel();
ok(p.lines[0] === 'dots 3-4-5-6, dots 1, b', 'no letter sign after given cells: ' + p.lines.join());
await setText('12\u28003'); p = await panel();
ok(p.lines[0] === 'number, 1, 2, space, number, 3', 'blank cell: ' + p.lines.join());
await setText('\u2840'); c = await braille(); p = await panel();
ok(c.status === 'error' && /\u2840: braille cells with dot 7 or dot 8 are not built/.test(c.message) && /No braille cell for: \u2840.*dot 7 or dot 8/.test(p.text) && p.refused === '\u2840', 'eight-dot refused: ' + c.message);
ok(Math.abs((await volume()) - 7200) < 0.01, 'nothing is built');
await shot('9-eight-dot');
await setText('\u283f'.repeat(16)); c = await braille();
ok(c.status === 'error' && /16 cells and 13 fit across/.test(c.message), 'given cells too wide: ' + c.message);
await setText('\u283f\u283f'); await setNum(c.f.id, 'cellSpacing', 4); c = await braille();
ok(c.status === 'error' && /run into each other/.test(c.message), 'given cells that would touch: ' + c.message);
await setNum(c.f.id, 'cellSpacing', 6);
await setText('Room \u2813\u280a');
c = await braille(); p = await panel();
const mixedVol = await volume();
ok(c.status === 'ok' && p.lines[0] === 'capital, r, o, o, m, space, dots 1-2-5, dots 2-4', 'mixed with ordinary text: ' + p.lines.join());
await shot('10-mixed-panel');
const saved2 = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
await load(); await closeRecover();
await pc((t) => window.partcraft.openText(t, 'Plate.partcraft.json'), saved2); await settle();
await view('iso');
await page.getByText('Braille1', { exact: true }).first().click(); await settle();
c = await braille();
ok(c.status === 'ok' && (await page.locator('[data-props] textarea[data-br-text]').inputValue()) === 'Room \u2813\u280a' && (await volume()) === mixedVol, 'saved, reloaded: the box shows the braille characters, same volume ' + mixedVol);

// a curved face
await openPart('cylinder', { diameter: 30, height: 40 }); await settle();
await view('front');
const cb = await bbox();
await clickAt([0, (cb.lo[1] + cb.hi[1]) / 2, cb.hi[2]]); await cmd();
ok((await braille()) === null && (await statusText()).includes('This face is curved'), 'a curved face is refused in words, nothing added');

// MW.1553: ready ASCII braille (BRF): grade, typed text, a file, pages, refusals, save and reopen
const gradeList = () => page.locator('[data-props] select').filter({ has: page.locator('option', { hasText: 'ASCII braille (BRF)' }) });
const pageList = () => page.locator('[data-props] select').filter({ has: page.locator('option', { hasText: /^1 of / }) });
const choose = async (list, v) => { await list.selectOption(v); await settle(); };
const give = async (name, body) => { await page.locator('[data-props] input[data-br-file]').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(body, 'latin1') }); await page.waitForTimeout(200); await settle(); };
const addOn = async (size) => { await openPart('box', size); await settle(); const t2 = (await bbox()).hi[1]; await view('iso'); await clickAt([0, t2, 0]); await cmd(); return t2; };
const small = { length: 80, width: 30, height: 3 };

let t1 = await addOn(small);
ok((await gradeList().count()) === 1 && (await gradeList().inputValue()) === '1' && (await gradeList().locator('option').count()) >= 2, 'the Grade list is there without any add-on');
await choose(gradeList(), 'brf');
await setText(',HELLO #AB');
c = await braille(); p = await panel();
const dots10 = p.lines[0]?.split(', ') || [];
ok(c.status === 'ok' && c.f.grade === 'brf' && c.br.cells.join() === '10' && dots10.filter((_, i) => i !== 6).join() === '6,125,15,123,123,135,3456,1,12' && !/^\d/.test(dots10[6]), '(a) ten cells: ' + p.lines.join(' / ') + ' ' + c.message);
ok((await page.locator('[data-props] [data-brf-note]').count()) === 1 && !/written in braces|\{Room\}/.test(p.text), 'the BRF note, no name hint');
const brfVol = await volume(), brfDots = await offsets(t1 + 0.5, c);
await view('top'); await shot('11-brf-top'); await view('iso');
await setText(',hello #ab'); c = await braille();
ok((await volume()) === brfVol && JSON.stringify(await offsets(t1 + 0.5, c)) === JSON.stringify(brfDots), '(b) small letters give the same cells');
await choose(gradeList(), '1'); await setText('\u2820\u2813\u2811\u2807\u2807\u2815\u2800\u283c\u2801\u2803'); c = await braille();
ok((await volume()) === brfVol && JSON.stringify(await offsets(t1 + 0.5, c)) === JSON.stringify(brfDots), '(a) the same domes and spacing as Uncontracted braille characters');
await setText('HELLO'); const uncVol = await volume(); c = await braille();
await choose(gradeList(), 'brf'); const c5 = await braille();
ok(c.br.cells.join() === '10' && c5.br.cells.join() === '5' && uncVol !== await volume(), '(c) HELLO: 10 cells uncontracted, 5 as ASCII braille');
await setText('{W}'); c = await braille(); p = await panel();
ok(c.status === 'ok' && c.br.cells.join() === '3' && p.lines[0] === '246, 2456, 12456', '(f) {W} is three cells: ' + p.lines.join());
await setText('Caf\u00e9'); c = await braille(); p = await panel();
ok(c.status === 'error' && /\u201c\u00e9\u201d \(line 1\) is not an ASCII braille character/.test(c.message) && p.refused === '\u00e9' && Math.abs((await volume()) - 7200) < 0.01, '(e) accent refused: ' + c.message);
await shot('12-brf-refused');
await setText('AB'); const good2 = await volume();
await give('bad.brf', 'AB\r\nC\xe9');
ok(/byte 233 on line 2/.test(await statusText()) && (await braille()).f.text === 'AB' && (await volume()) === good2, 'a byte above 126 is refused in words, nothing changes');
await choose(gradeList(), '1'); await give('plain.txt', 'ab\r\ncd\r\n'); c = await braille(); p = await panel();
ok(c.status === 'ok' && c.f.grade === undefined && c.f.text === 'ab\ncd\n' && p.lines.length === 2, 'a .txt file fills the box, the grade stays');
await give('page.BRL', 'ab\r\n'); c = await braille();
ok(c.f.grade === 'brf' && c.br.cells.join() === '2', 'a .brl file switches to ASCII braille');

// (d) two pages, 25 lines of 40 cells on page 1
const line = 'THE QUICK BROWN FOX JUMPS OVER THE LAZY ';
const page1 = Array(25).fill(line.slice(0, 39) + '=').join('\r\n'), page2 = 'PAGE TWO\r\n\r\nEND';
t1 = await addOn({ length: 260, width: 260, height: 3 });
let t0 = Date.now();
await give('book.brf', page1 + '\r\n\f' + page2 + '\r\n\f');
c = await braille();
const secs = (Date.now() - t0) / 1000;
ok(c.status === 'ok' && c.f.grade === 'brf' && c.br.cells.length === 25 && c.br.cells.every((n) => n === 40), `(d) a full page built: ${c.br?.dots} dots in ${secs.toFixed(1)} s with the file read ${c.message}`);
ok((await pageList().count()) === 1 && (await pageList().inputValue()) === '1' && (await pageList().locator('option').allTextContents()).join() === '1 of 2,2 of 2', '(d) Page shows 1 of 2');
await view('top'); await shot('13-brf-page1');
t0 = Date.now(); await choose(pageList(), '2'); c = await braille(); p = await panel();
ok(c.status === 'ok' && c.f.page === 2 && c.br.cells.join() === '8,0,3' && p.lines.length === 3, `(d) page 2 builds the second page: ${c.br?.cells.join()} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
await view('top'); await shot('14-brf-page2'); await view('iso');
const vol2 = await volume();
await choose(gradeList(), '1');
ok((await braille()).f.grade === 'brf' && /too long/i.test(await statusText()), 'a long text is not switched to a grade that cannot hold it');
const saved3 = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
await load(); await closeRecover();
await pc((t) => window.partcraft.openText(t, 'Book.partcraft.json'), saved3); await settle();
await view('iso');
await page.getByText('Braille1', { exact: true }).locator('visible=true').first().click({ timeout: 8000 }).catch(async () => { await shot('15-tree'); await pc(() => [...document.querySelectorAll('.pc-node-name')].find((n) => n.textContent === 'Braille1')?.click()); }); await settle();
c = await braille();
ok(JSON.parse(saved3).version >= 219 && c.status === 'ok' && c.f.grade === 'brf' && c.f.page === 2 && c.f.text === page1.replace(/\r/g, '') + '\n\f' + page2.replace(/\r/g, '') + '\n\f' && (await pageList().inputValue()) === '2' && (await gradeList().inputValue()) === 'brf' && (await volume()) === vol2, `(g) saved (version ${JSON.parse(saved3).version}), reopened: grade, text and page kept`);
await shot('15-brf-reopened');

ok(!problems.length, 'no page errors: ' + problems.slice(0, 4).join(' | '));
console.log('throttled (429): ' + refused.length + (refused.length ? ': ' + [...new Set(refused)].join(' ') : ''));
console.log('machine: ' + await machine(await browser.newPage()));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
