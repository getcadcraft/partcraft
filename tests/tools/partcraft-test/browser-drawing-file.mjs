#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-drawing-file.mjs: 0.16 MW.1433 on /lab/partcraft, two pages: an assembly in one, its drawing file in the other.
 * The browser's file pickers are stood in for by the page's own private file system, so handles, reading back, a rename and a
 * write from outside are real; only the picker dialog is not.
 *   tools/gpu-remote/run.sh --session mw1433 --lab --timeout 500 -- tools/partcraft-test/browser-drawing-file.mjs
 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/vendor/manifold-3d/current
import { startHarness, cliArgs } from './browser-harness.mjs';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page: A1, ctx, ok } = h;
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const use = (f) => import(pathToFileURL(DEV + f).href);
(await use('i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const A = await use('assembly.js'), P = await use('part.js'), S = await use('sketch.js');

const block = (name, w, ht, d) => {
  const part = P.newPart(name);
  const sk = S.newSketch(); S.addRect(sk, [-w / 2, -ht / 2], [w / 2, ht / 2]);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: d });
  return part;
};
const at = (x) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1];
const gear = (name) => {
  const a = A.newAssembly(name);
  A.insertPart(a, block('Base', 60, 40, 10), { place: at(0) });
  A.insertPart(a, block('Pin', 10, 10, 30), { place: at(60) });
  A.insertPart(a, block('Cap', 20, 20, 6), { place: at(110) });
  return A.toJSON(a);
};

await ctx.addInitScript(() => {
  localStorage.setItem('cc-autofocus', 'off');
  const root = () => navigator.storage.getDirectory();
  window.showOpenFilePicker = async () => [await (await root()).getFileHandle(window.__pick)];
  window.showSaveFilePicker = async (o) => (await root()).getFileHandle(window.__save || o?.suggestedName || 'file.json', { create: true });
});
const write = (p, name, text) => p.evaluate(async ([n, t]) => { const f = await (await navigator.storage.getDirectory()).getFileHandle(n, { create: true }); const w = await f.createWritable(); await w.write(t); await w.close(); }, [name, text]);
const read = (p, name) => p.evaluate(async (n) => (await (await (await navigator.storage.getDirectory()).getFileHandle(n)).getFile()).text(), name);
const remove = (p, name) => p.evaluate(async (n) => { await (await navigator.storage.getDirectory()).removeEntry(n); }, name);
// PartCraft in a plain browser saves by download: what was downloaded is put where the picker reads it
const saved = async (p, act, as = null) => { const dl = p.waitForEvent('download', { timeout: 20000 }); await act(); const d = await dl; const text = fs.readFileSync(await d.path(), 'utf8'); await write(p, as || d.suggestedFilename(), text); return text; };
const click = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error('no ' + s); e.click(); }, sel);
const openFile = async (p, name) => { await p.evaluate((n) => { window.__pick = n; }, name); await click(p, '[data-cmd="open"]'); };
const settle = async (p) => { await p.evaluate(() => window.partcraft.asmBuilt()); await p.waitForTimeout(600); };
const seen = (p) => p.evaluate(() => {
  const sh = window.partcraft.drawing?.sheet, d = window.partcraft.dfile;
  if (!sh) return null;
  const row = (name) => { const n = sh.texts.find((x) => x.text === name); return n ? sh.texts.filter((x) => Math.abs(x.y - n.y) < 0.01).map((x) => x.text) : null; };
  const items = sh.items || [];
  return { inst: window.partcraft.asm.instances.length, pin: row('Pin'), base: row('Base'), cap: row('Cap'), balloons: items.filter((x) => x.kind === 'balloon').length, lost: items.filter((x) => x.lost).length,
    views: Object.keys(sh.maps), marked: sh.texts.some((x) => x.outOfDate), mark: sh.texts.find((x) => x.outOfDate)?.text, segs: sh.strokes.reduce((n, s) => n + s.segs.length, 0), texts: sh.texts.filter((x) => !x.outOfDate).map((x) => x.text).sort().join('|'),
    state: d?.state, frozen: d?.frozen, tree: document.querySelector('[data-dfile="state"]')?.textContent || null, bar: document.querySelector('[data-dfile-bar]')?.textContent || null };
});
const until = async (p, fn, ms = 15000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await seen(p); if (v && fn(v)) return { v, ms: Date.now() - t0 }; await p.waitForTimeout(400); } return { v, ms: null }; };
const addPin = (p) => p.evaluate(async () => {
  const A = await import('/assets/apps/partcraft/dev/assembly.js');
  const a = window.partcraft.asm, pid = Object.keys(a.parts).find((k) => a.parts[k].name === 'Pin');
  window.partcraft.commitAsm('Add a pin', () => A.insertPart(window.partcraft.asm, null, { pid, place: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 150 + 20 * window.partcraft.asm.instances.length, 0, 0, 1] }));
});
const saveAsm = async (p) => { const dl = p.waitForEvent('download'); await click(p, '[data-cmd="save"]'); await dl; };

try {
  await h.open();
  await write(A1, 'Gear.partcraft-asm.json', gear('Gear'));
  await openFile(A1, 'Gear.partcraft-asm.json');
  await A1.waitForFunction(() => window.partcraft.asm?.instances.length === 3, null, { timeout: 30000 });
  await settle(A1);

  console.log('\n== 1. a new drawing file from the assembly file (second page)');
  const B = await ctx.newPage();
  B.on('pageerror', (e) => h.problems.push('pageerror B: ' + e.message));
  B.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) h.problems.push('console B: ' + m.text()); });
  await B.goto(h.BASE + '/lab/partcraft', { waitUntil: 'load' });
  await B.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 30000 });
  await B.evaluate(() => window.partcraft.built());
  await B.evaluate(() => { window.__pick = 'Gear.partcraft-asm.json'; });
  const first = await saved(B, () => click(B, '[data-cmd="new-drawing"]'), 'Gear.partcraft-drawing.json');
  await B.waitForFunction(() => window.partcraft.dfile && window.partcraft.drawing?.sheet, null, { timeout: 30000 });
  await settle(B);
  let v = await seen(B);
  ok(v.inst === 3 && v.views.join() === 'iso' && v.pin && v.base && v.cap, 'the drawing file opened: one sheet, one view, three parts list rows (' + JSON.stringify([v.views, v.pin, v.base]) + ')');
  ok(v.tree === 'up to date' && !v.bar, 'the tree says the linked assembly is up to date');
  const file1 = JSON.parse(first);
  ok(file1.kind === 'drawing' && file1.link.path === 'Gear.partcraft-asm.json' && !file1.parts && !file1.instances && file1.snapshot[0].data.views.iso.visible.length > 0, 'the file on disk holds the link, the sheet and the snapshot, no part data');
  await click(B, '[data-cmd="dr-autoballoon"]');
  await B.waitForTimeout(800);
  v = await seen(B);
  ok(v.balloons === 3 && !v.lost, 'auto balloons put three balloons on the parts');
  ok((await saved(B, () => B.locator('[data-dfile="save"]').click(), 'Gear.partcraft-drawing.json')).includes('"balloon"'), 'Save writes the drawing file');
  ok((await read(B, 'Gear.partcraft-asm.json')) === gear('Gear'), 'the assembly file was not written');
  await B.bringToFront(); await B.screenshot({ path: path.join(h.OUT, 'mw1433-drawing.png') });

  console.log('\n== 2. redraw when the assembly is saved (the other page)');
  await addPin(A1); await settle(A1); await saveAsm(A1);
  let r = await until(B, (x) => x.inst === 4);
  await settle(B); v = await seen(B);
  ok(r.ms !== null && r.ms < 10000, 'redrawn without a click in ' + r.ms + ' ms');
  ok(v.pin?.[1] === '2' && v.balloons === 3 && !v.lost, 'the parts list shows two pins and the three balloons are still on their parts (' + JSON.stringify(v.pin) + ')');
  await click(B, '[data-cmd="undo"]');
  r = await until(B, (x) => x.inst === 3 && x.pin?.[1] === '1', 8000);
  ok(r.ms !== null && r.v.pin[1] === '1', 'one Undo takes the redraw back');
  await click(B, '[data-cmd="redo"]');
  r = await until(B, (x) => x.inst === 4, 8000);
  ok(r.ms !== null, 'and Redo brings it again');

  console.log('\n== 3. Ask');
  await B.locator('[data-dfile="redraw"]').selectOption('ask');
  await addPin(A1); await settle(A1); await saveAsm(A1);
  await B.locator('[data-dfile-bar-act="redraw"]').waitFor({ timeout: 10000 });
  v = await seen(B);
  ok(v.inst === 4 && v.state === 'changed' && /has changed/.test(v.bar), 'set to Ask: a bar offers Redraw and the sheet is left alone (' + v.bar + ')');
  const box = () => B.evaluate(() => document.querySelector('.pc-sheet svg, [data-sheet] svg, svg.pc-sheet-svg')?.getAttribute('viewBox') || [...document.querySelectorAll('svg')].map((e) => e.getAttribute('viewBox') || '').sort((a, b) => b.length - a.length)[0]);
  await B.bringToFront();
  await B.mouse.move(700, 500); await B.mouse.wheel(0, -400); await B.waitForTimeout(400);
  const zoomed = await box();
  await B.locator('[data-dfile-bar-act="redraw"]').click();
  r = await until(B, (x) => x.inst === 5);
  ok((await box()) === zoomed, 'the redraw keeps the zoom (' + zoomed + ')');
  ok(r.ms !== null && r.v.pin[1] === '3' && !r.v.bar, 'Redraw draws the fifth instance');

  console.log('\n== 4. a change written from outside (no message): the file is read again');
  await B.locator('[data-dfile="redraw"]').selectOption('auto');
  await write(A1, 'Gear.partcraft-asm.json', gear('Gear'));
  r = await until(B, (x) => x.inst === 3, 16000);
  ok(r.ms !== null, 'noticed by the timer in ' + r.ms + ' ms');

  console.log('\n== 5. PDF: the same as the sheet inside the assembly');
  await saved(B, () => B.locator('[data-dfile="save"]').click(), 'Gear.partcraft-drawing.json');
  const fromFile = await seen(B);
  const dl = B.waitForEvent('download'); await click(B, '[data-cmd="dr-pdf"]');
  const pdf = fs.readFileSync(await (await dl).path());
  ok(pdf.subarray(0, 5).toString() === '%PDF-' && pdf.length > 1500, 'a PDF is saved from the drawing file (' + pdf.length + ' bytes)');

  console.log('\n== 6. Bring sheets in, Move the sheets out');
  await openFile(A1, 'Gear.partcraft-asm.json');
  await A1.waitForFunction(() => window.partcraft.asm?.instances.length === 3, null, { timeout: 30000 });
  await settle(A1);
  ok(await A1.evaluate((t) => window.partcraft.drawfile.bringIn(t), await read(B, 'Gear.partcraft-drawing.json')), 'Bring sheets in takes the drawing file of this assembly');
  await click(A1, '[data-cmd="drawing"]');
  await A1.waitForFunction(() => window.partcraft.drawing?.sheet, null, { timeout: 30000 });
  await settle(A1);
  const inside = await seen(A1);
  ok(inside.balloons === 3 && inside.segs === fromFile.segs && inside.texts === fromFile.texts, 'inside the assembly: the same drawn items as in the drawing file (' + inside.segs + ' lines)');
  const dl2 = A1.waitForEvent('download'); await click(A1, '[data-cmd="dr-pdf"]');
  const pdf2 = fs.readFileSync(await (await dl2).path());
  ok(Math.abs(pdf2.length - pdf.length) < 80, 'the PDFs match in size (' + pdf.length + ' and ' + pdf2.length + ' bytes)');
  await click(A1, '[data-cmd="dr-back"]');
  await A1.bringToFront();
  await A1.waitForTimeout(400);
  const shown = await A1.evaluate(() => ['drawing-file-new', 'drawing-file-out', 'drawing-file-in', 'new-drawing'].map((c) => { const e = document.querySelector('[data-cmd="' + c + '"]'); return !!e && !e.hidden && e.getClientRects().length > 0; }));
  await A1.screenshot({ path: path.join(h.OUT, 'mw1433-assembly.png') }).catch(() => {});
  ok(shown.every(Boolean), 'the four commands are on the toolbar in an assembly (' + shown.join() + ')');
  const movedText = await saved(A1, () => click(A1, '[data-cmd="drawing-file-out"]'), 'Moved.partcraft-drawing.json');
  await A1.waitForFunction(() => !window.partcraft.asm.drawing, null, { timeout: 15000 });
  const moved = JSON.parse(movedText);
  ok(moved.sheets.length === 1 && moved.sheets[0].drawing.items.filter((q) => q.kind === 'balloon').length === 3 && moved.snapshot[0], 'Move the sheets out made a drawing file and the assembly has no drawing left');
  await click(A1, '[data-cmd="undo"]');
  ok(await A1.evaluate(() => !!window.partcraft.asm.drawing), 'one Undo puts them back');

  console.log('\n== 7. a template');
  await B.locator('[data-dfile="template"]').click();
  await B.locator('[data-tpl-name]').fill('House');
  await B.locator('dialog[open] button', { hasText: 'Save template' }).click();
  await B.waitForTimeout(500);
  await write(A1, 'Second.partcraft-asm.json', gear('Second'));
  await openFile(A1, 'Second.partcraft-asm.json');
  const disc = A1.locator('dialog[open] button', { hasText: 'Discard' });
  if (await disc.count()) await disc.first().click();
  await A1.waitForFunction(() => window.partcraft.asm?.name === 'Second', null, { timeout: 30000 });
  await settle(A1);
  await click(A1, '[data-cmd="drawing-file-new"]');
  await A1.locator('[data-tpl-pick]').selectOption({ label: 'House' });
  await saved(A1, () => A1.locator('dialog[open] button.is-primary').click(), 'Second.partcraft-drawing.json');
  await A1.waitForFunction(() => window.partcraft.dfile && window.partcraft.drawing?.sheet, null, { timeout: 30000 });
  await settle(A1);
  v = await seen(A1);
  ok(v.views.join() === 'iso' && v.balloons === 3 && !v.lost && v.pin, 'the template fills from the second assembly: same view, balloons on its parts');

  console.log('\n== 8. the assembly file renamed');
  await write(B, 'Renamed.partcraft-asm.json', await read(B, 'Gear.partcraft-asm.json'));
  await remove(B, 'Gear.partcraft-asm.json');
  const C = await ctx.newPage();
  C.on('pageerror', (e) => h.problems.push('pageerror C: ' + e.message));
  await C.goto(h.BASE + '/lab/partcraft', { waitUntil: 'load' });
  await C.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 30000 });
  await C.evaluate(() => window.partcraft.built());
  await openFile(C, 'Gear.partcraft-drawing.json');
  await C.waitForFunction(() => window.partcraft.dfile && window.partcraft.drawing?.sheet, null, { timeout: 30000 });
  await C.waitForTimeout(800);
  v = await seen(C);
  ok(v.frozen && v.state === 'missing' && v.marked && v.balloons === 3 && v.segs > 20, 'opens from its snapshot, marked: ' + v.mark);
  await C.bringToFront(); await C.screenshot({ path: path.join(h.OUT, 'mw1433-missing.png') });
  await C.locator('[data-cmd="dr-partslist"]').count();
  await click(C, '[data-cmd="dr-autoballoon"]');
  await C.waitForTimeout(300);
  ok(/cannot be changed/.test(await C.evaluate(() => document.querySelector('[data-status], .pc-status')?.textContent || document.body.innerText)), 'editing of views is off, and it says so');
  const dl3 = C.waitForEvent('download'); await click(C, '[data-cmd="dr-pdf"]');
  const marked = fs.readFileSync(await (await dl3).path());
  const body = marked.toString('latin1'), zlib = await import('node:zlib');
  const inflated = [...body.matchAll(/stream\r?\n([\s\S]*?)endstream/g)].map((m) => { try { return zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1'); } catch { return m[1]; } }).join('');
  ok((body + inflated).includes('Out of date'), 'its PDF carries the mark (' + marked.length + ' bytes)');
  await C.locator('[data-title-block] input').first().fill('Typed without the assembly');
  await C.locator('[data-title-block] input').first().press('Tab');
  await C.waitForTimeout(400);
  ok((await seen(C)).texts.includes('Typed without the assembly'), 'the title block can still be edited');
  await C.evaluate(() => { window.__pick = 'Renamed.partcraft-asm.json'; });
  await C.locator('[data-dfile="point"]').click();
  await C.waitForTimeout(800);
  const yes = C.locator('dialog[open] button', { hasText: 'Link to it' });
  if (await yes.count()) await yes.click();
  r = await until(C, (x) => !x.frozen && !x.marked);
  ok(r.ms !== null && r.v.state === 'current' && r.v.balloons === 3 && !r.v.lost, 'Point to the file… mends it');
  await C.bringToFront(); await C.screenshot({ path: path.join(h.OUT, 'mw1433-mended.png') });

  console.log('\n== 8b. set to Ask, the assembly changed while the drawing was closed');
  const j = JSON.parse(await read(B, 'Gear.partcraft-drawing.json')); j.settings.redraw = 'ask'; j.link.path = 'Ask.partcraft-asm.json';
  await write(B, 'Ask.partcraft-drawing.json', JSON.stringify(j));
  const more = A.readAssembly(gear('Gear')); A.insertPart(more, null, { pid: Object.keys(more.parts)[1], place: at(170) });
  await write(B, 'Ask.partcraft-asm.json', A.toJSON(more));
  const D = await ctx.newPage();
  D.on('pageerror', (e) => h.problems.push('pageerror D: ' + e.message));
  await D.goto(h.BASE + '/lab/partcraft', { waitUntil: 'load' });
  await D.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 30000 });
  await D.evaluate(() => window.partcraft.built());
  // the reader keeps a picked file's handle under its name: pick it once
  await D.evaluate(async () => { await new Promise((res) => { const q = indexedDB.open('cadcraft-partcraft-links', 1); q.onupgradeneeded = () => q.result.createObjectStore('handles'); q.onsuccess = async () => { const f = await (await navigator.storage.getDirectory()).getFileHandle('Ask.partcraft-asm.json'); const tx = q.result.transaction('handles', 'readwrite'); tx.objectStore('handles').put(f, 'Ask.partcraft-asm.json'); tx.oncomplete = () => { q.result.close(); res(); }; }; }); });
  await openFile(D, 'Ask.partcraft-drawing.json');
  await D.waitForFunction(() => window.partcraft.dfile && window.partcraft.drawing?.sheet, null, { timeout: 30000 });
  await D.waitForTimeout(800);
  v = await seen(D);
  ok(v.frozen && v.state === 'changed' && v.marked && v.pin?.[1] === '1', 'opens as last drawn and says the assembly changed: ' + v.mark);
  await D.locator('[data-dfile-bar-act="redraw"]').click();
  r = await until(D, (x) => !x.frozen && x.pin?.[1] === '2');
  ok(r.ms !== null && !r.v.marked && r.v.balloons === 3, 'Redraw brings it up to date');
  await D.close();

  console.log('\n== 9. another file in front and back; the workspaces');
  await C.evaluate(() => window.partcraft.setWorkspace('script'));
  ok(await C.evaluate(() => window.partcraft.workspace === 'design'), 'a drawing file offers no other workspace');
  await click(C, '[data-cmd="new"]');
  await C.waitForTimeout(800);
  const kind = C.locator('dialog[open] button', { hasText: /^Part/ });
  if (await kind.count()) await kind.first().click();
  await C.waitForFunction(() => !window.partcraft.dfile && window.partcraft.mode === 'model', null, { timeout: 15000 });
  ok(await C.evaluate(() => getComputedStyle(document.querySelector('[data-facts]')).display !== 'none' && !document.querySelector('[data-dfile-bar]')), 'New part: the drawing waits in its tab and the part has its panels back');
  await C.locator('[data-ptabs] [role="tab"]').first().click();
  await C.waitForFunction(() => window.partcraft.dfile && window.partcraft.drawing?.sheet, null, { timeout: 30000 });
  await C.waitForTimeout(800);
  v = await seen(C);
  ok(!v.frozen && v.balloons === 3 && v.tree === 'up to date', 'the tab brings the drawing file back');
} catch (e) {
  ok(false, 'the run stopped: ' + (e.stack || e.message));
  for (const [i, p] of ctx.pages().entries()) { await p.screenshot({ path: path.join(h.OUT, 'mw1433-fail-' + i + '.png') }).catch(() => {}); console.log('page ' + i + ': ' + JSON.stringify(await seen(p).catch(() => null))?.slice(0, 600)); }
}
ok(!h.problems.length, 'no console or page errors' + (h.problems.length ? ': ' + h.problems.slice(0, 6).join(' · ') : ''));
await h.finish();
