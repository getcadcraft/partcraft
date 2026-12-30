#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-export-on-save.mjs — 0.14 MW.590 Export on every save in PartCraft: tick it with STEP and the drawing PDF, pick a folder, change a
 * dimension, Save: the line says both files were written and the STEP has the new size; reopen: still on; switch off from the line: Save writes only the part.
 * Headless Chromium cannot click the folder picker, so showDirectoryPicker is answered with a real directory handle of the page's own file system (OPFS).
 *   node tools/partcraft-test/browser-export-on-save.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';
import * as P from '../../public_html/assets/apps/partcraft/dev/part.js';
const block = () => { const b = P.newPart('Block'), { sk } = F0.blockSketch(100, 50), s1 = P.addFeature(b, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(b, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth: 30 }); return b; };
const F0 = await import('./fixtures.mjs');
import * as A from '../../public_html/assets/apps/partcraft/dev/assembly.js';
import * as M from './fixtures-mw1511.mjs';
const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { ok, page, F } = h;
const zExtent = (text) => { const v = [...text.matchAll(/CARTESIAN_POINT\s*\([^,]*,\s*\(\s*([-0-9.eE+]+)\s*,\s*([-0-9.eE+]+)\s*,\s*([-0-9.eE+]+)\s*\)/g)].map((m) => +m[2]); return Math.max(...v) - Math.min(...v); };   // the extrusion runs along Y (a sketch on the front plane)
const readDir = () => page.evaluate(async () => { const d = await window.__eosDir(); const o = {}; for await (const [n, hd] of d.entries()) { const f = await hd.getFile(); o[n] = { size: f.size, at: f.lastModified, head: await f.slice(0, 8).text(), text: n.endsWith('.step') ? await f.text() : '' }; } return o; });
// ---- MW.1175: DWG for the sheets, Write now, writing only on a change of status
const line = () => page.evaluate(() => { const e = document.querySelector('[data-export-on-save-line]'); return e && !e.hidden ? e.querySelector('[data-export-on-save-text]').textContent : ''; });
const lineIs = (re) => page.waitForFunction((src) => { const e = document.querySelector('[data-export-on-save-line]'); return e && !e.hidden && new RegExp(src).test(e.textContent); }, re.source, { timeout: 60000 }).then(line);
const save = async () => { await page.evaluate(() => window.partcraft.savePart()); };
const listDir = () => page.evaluate(async () => { const o = {}; for await (const [n, hd] of (await window.__eosDir()).entries()) o[n] = Array.from(new Uint8Array(await (await hd.getFile()).arrayBuffer())); return o; });
const emptyDir = () => page.evaluate(async () => { const d = await window.__eosDir(), names = []; for await (const n of d.keys()) names.push(n); for (const n of names) await d.removeEntry(n); });
const count = async () => Object.keys(await listDir()).length;
/** the entries of a stored (not compressed) zip */
const unzip = (b) => { const o = {}; for (let i = 0; i + 30 <= b.length && b.readUInt32LE(i) === 0x04034b50;) { const n = b.readUInt32LE(i + 18), nl = b.readUInt16LE(i + 26), xl = b.readUInt16LE(i + 28), at = i + 30 + nl + xl; o[b.slice(i + 30, i + 30 + nl).toString()] = b.slice(at, at + n); i = at + n; } return o; };
const status_ = async (value) => { await page.selectOption('[data-props] select[data-stamp="status"]', value); await page.waitForTimeout(250); };
const openDlg = async () => { await page.evaluate(() => { window.__dlg = window.partcraft.exportOnSave.open(); }); await page.waitForSelector('[data-export-on-save]'); };
const closeDlg = async (b) => { await page.click(`dialog[open] button:has-text("${b}")`); await page.evaluate(() => window.__dlg); };

async function mw1175() {
  console.log('\n== DWG, Write now, When (MW.1175)');
  const two = block(); two.drawing = { section: null, detail: null, notes: [], rings: true, sheets: [{ id: 's2' }], status: { key: 'work' } };
  await page.evaluate(async (t) => { await window.partcraft.openText(t, 'Block.partcraft.json'); await window.partcraft.built(); }, JSON.stringify(two));
  await emptyDir();
  await openDlg();
  const order = await page.$$eval('[data-eos-format]', (a) => a.map((x) => x.value + ':' + x.parentElement.textContent.trim()));
  ok(order[5] === 'dwg:DWG (each drawing sheet)' && order[4].startsWith('dxf:'), 'the sixth tick is DWG, after DXF: ' + order.join(' | '));
  for (const f of ['step', 'pdf', 'dxf']) await page.uncheck(`[data-eos-format="${f}"]`);
  await page.check('[data-eos-format="dwg"]');
  // The DWG writer stamps each file with the time and a random id (two Save as DWG differ too): both are held still for the byte comparison
  await page.evaluate(() => {
    const D = Date, fixed = D.UTC(2026, 0, 1);
    window.__real = { D, r: crypto.getRandomValues.bind(crypto) };
    window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return D.now(); } };
    crypto.getRandomValues = (a) => { a.fill(7); return a; };
  });
  // Write now with the setting off
  await page.click('[data-eos-now]');
  await page.waitForFunction(() => /Written now|not written/.test(document.querySelector('[data-eos-said]')?.textContent || ''), null, { timeout: 90000 });
  const said = await page.textContent('[data-eos-said]');
  ok(/^Written now: .*\.dwg, .*\.dwg \(\d+\.\d s\)$/.test(said) && (await line()) === said, 'Write now says on the line what was written: ' + said);
  let files = await listDir(); const names = Object.keys(files).sort();
  ok(names.length === 2 && names[0].endsWith('-Sheet1.dwg') && names[1].endsWith('-Sheet2.dwg'), 'one DWG a sheet, the sheet in its name: ' + names.join(', '));
  await h.shot('eos-write-now');
  await closeDlg('Cancel');
  ok(await page.evaluate(() => !window.partcraft.part.exportOnSave), 'Write now kept no setting');
  // the bytes against the drawing's own Save as DWG (all sheets)
  await page.evaluate(() => window.partcraft.enterDrawing());
  await page.waitForFunction(() => window.partcraft.mode === 'drawing' && window.partcraft.drawing?.sheet && document.querySelector('[data-sheet-format="dwg"]'), null, { timeout: 60000 });
  await page.selectOption('[data-sheet-formats] select', 'all');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-sheet-format="dwg"]')]);
  const zip = unzip((await import('node:fs')).readFileSync(await dl.path())), own = Object.keys(zip).sort();
  const same = own.length === 2 && own.every((n, i) => zip[n].equals(Buffer.from(files[names[i]])));
  for (const [i, n] of own.entries()) { const x = zip[n], y = Buffer.from(files[names[i]]), at = []; for (let k = 0; k < Math.max(x.length, y.length); k++) if (x[k] !== y[k]) at.push(k); if (at.length) console.log(`       ${n}: ${x.length} vs ${y.length} bytes, ${at.length} differ, first at ${at.slice(0, 8).join(',')}`); }
  ok(same && zip[own[0]].slice(0, 6).toString() === 'AC1015', `the same bytes as Save as DWG: ${own.join(', ')} (${own.map((n) => zip[n].length).join(', ')} bytes)`);
  await page.evaluate(() => { window.Date = window.__real.D; crypto.getRandomValues = window.__real.r; });
  // When the status changes
  await emptyDir();
  await openDlg();
  await page.check('[data-eos-on]'); await page.check('[data-eos-format="dwg"]');
  for (const f of ['step', 'pdf', 'dxf']) await page.uncheck(`[data-eos-format="${f}"]`);
  await page.selectOption('[data-eos-when]', 'status');
  await closeDlg('Keep');
  await save();
  ok((await lineIs(/nothing due/)) === 'Export on save: nothing due, the status has not changed' && (await count()) === 0, 'status choice, no change: nothing written, the line says so');
  // MW.1511: a status the rule waits for is written at once, the part not yet saved
  await status_('review');
  const at1 = await lineIs(/not yet saved/);
  ok(/^Status: For review\. Also wrote: .*Sheet1\.dwg, .*Sheet2\.dwg.*written on status change, part not yet saved/.test(at1) && (await count()) === 2 && (await page.evaluate(() => window.partcraft.part.drawing.status.key)) === 'review', 'a status change writes at once and the line says the part is not saved: ' + at1);
  await h.shot('eos-status-now');
  await emptyDir(); await save();
  ok(/^Status: For review\. Also wrote/.test(await lineIs(/Also wrote/)) && !/not yet saved/.test(await line()) && (await count()) === 2, 'the save writes again and the unsaved note goes: ' + await line());
  await emptyDir(); await save();
  ok(/nothing due/.test(await lineIs(/nothing due/)) && (await count()) === 0, 'a second save writes nothing');
  // becomes Released
  await openDlg(); await page.selectOption('[data-eos-when]', 'released'); await closeDlg('Keep');
  await status_('work'); await status_('review'); await page.waitForTimeout(800);
  ok((await count()) === 0, 'For review writes nothing');
  await status_('released');
  ok(/^Status: Released\. Also wrote.*not yet saved/.test(await lineIs(/not yet saved/)) && (await count()) === 2, 'Released writes at once');
  await h.shot('eos-released');
  await save(); await lineIs(/Also wrote/);
  await emptyDir(); await status_('obsolete'); await save();
  ok(/nothing due/.test(await lineIs(/nothing due/)) && (await count()) === 0, 'a change away from Released writes nothing');
  // reopen
  const text = await page.evaluate(() => window.partcraft.P.toJSON(window.partcraft.part));
  await page.evaluate(async (t) => { await window.partcraft.openText(t, 'Block.partcraft.json'); await window.partcraft.built(); }, text);
  await openDlg();
  ok(await page.evaluate(() => document.querySelector('[data-eos-on]').checked && document.querySelector('[data-eos-format="dwg"]').checked && document.querySelector('[data-eos-when]').value === 'released' && document.querySelector('[data-eos-pattern]').value.includes('{name}')), 'reopened: tick, pattern and When are back');
  await h.shot('eos-dialog');
  await closeDlg('Cancel');
  await save();
  ok(/nothing due/.test(await lineIs(/nothing due/)) && (await count()) === 0, 'a file opened and saved unchanged writes nothing');
}

// ---- MW.1511: the sheets `cadcraft queue` is compared with, and an assembly
async function mw1511() {
  console.log('\n== Sheets for the queue, and an assembly (MW.1511)');
  const eosC = { on: true, formats: ['pdf', 'dxf'], pattern: '{name}' };
  await page.evaluate(async (t) => { await window.partcraft.openText(t, 'cmp.partcraft.json'); await window.partcraft.built(); }, P.toJSON(M.block(P, F0, 'Compare', eosC, { drawing: M.twoSheets() })));
  await emptyDir(); await openDlg();
  await page.click('[data-eos-now]');
  await page.waitForFunction(() => /Written now|not written/.test(document.querySelector('[data-eos-said]')?.textContent || ''), null, { timeout: 90000 });
  await closeDlg('Cancel');
  let files = await listDir(), names = Object.keys(files).sort();
  ok(names.join(' ') === 'Compare-Sheet1.dxf Compare-Sheet2.dxf Compare.pdf', 'with a drawing the app writes a DXF a sheet and the PDF: ' + names.join(' '));
  const numbers = { pdf: M.pdfText(Buffer.from(files['Compare.pdf'])), dxf: ['Compare-Sheet1.dxf', 'Compare-Sheet2.dxf'].map((n) => M.dxfCounts(Buffer.from(files[n] || []))) };
  // the assembly: the card is there, a save writes, the STL holds both parts
  const asm = M.pair(P, A, F0, { on: true, formats: ['stl', '3mf', 'step', 'pdf'], pattern: '{name}' });
  asm.drawing = { section: null, detail: null, notes: [], noOverall: true };
  await page.evaluate(async (t) => { await window.partcraft.openText(t, 'Pair.partcraft-asm.json'); }, A.toJSON(asm));
  await page.waitForFunction(() => window.partcraft.mode === 'assembly', null, { timeout: 60000 });
  await page.evaluate(() => window.partcraft.asmBuilt());
  await emptyDir(); await openDlg();
  ok(await page.evaluate(() => !!document.querySelector('[data-eos-what="assembly"]') && document.querySelector('[data-eos-on]').checked && !document.querySelector('[data-eos-keep-design]')), 'the card opens in an assembly with the file’s rules');
  await h.shot('eos-assembly-dialog');
  await closeDlg('Cancel');
  await save();
  const said = await lineIs(/Also wrote|not written/);
  files = await listDir(); names = Object.keys(files).sort();
  ok(names.join(' ') === 'Pair.3mf Pair.pdf Pair.stl Pair.step'.split(' ').sort().join(' '), 'saving the assembly writes its outputs: ' + names.join(' ') + ' · ' + said);
  numbers.asmTriangles = files['Pair.stl'] ? Buffer.from(files['Pair.stl']).readUInt32LE(80) : 0;
  ok(numbers.asmTriangles === 24, 'the STL holds both parts: ' + numbers.asmTriangles + ' triangles');
  (await import('node:fs')).writeFileSync((await import('node:path')).join(h.OUT, 'queue-app-numbers.json'), JSON.stringify(numbers, null, 1) + '\n');
  await openDlg();
  ok(await page.evaluate(() => !document.querySelector('[data-eos-when]') && /for this assembly|assembly/.test(document.querySelector('[data-export-on-save]').textContent)), 'no status choice for an assembly; the words are about the assembly');
  await h.shot('eos-assembly-dialog');
  await closeDlg('Cancel');
  ok(await page.evaluate(() => [...document.querySelectorAll('[data-cmd="export-on-save"]')].every((b) => !b.disabled)), 'the menu command is not greyed in an assembly');
}

try {
  console.log('\n== Export on every save (MW.590)');
  await page.evaluate(async (t) => {
    const root = await navigator.storage.getDirectory(); await root.removeEntry('eos-test', { recursive: true }).catch(() => {});
    const dir = await root.getDirectoryHandle('eos-test', { create: true });
    window.__eosDir = async () => dir; window.showDirectoryPicker = async () => dir;
    await window.partcraft.openText(t, 'Block.partcraft.json'); await window.partcraft.built();
  }, JSON.stringify(block()));
  // MW.1175: Write now with no folder granted says what Save says, with "Also write on every save" off
  const dlg0 = page.evaluate(() => window.partcraft.exportOnSave.open());
  await page.waitForSelector('[data-export-on-save]');
  await page.evaluate(() => { window.__pick = window.showDirectoryPicker; window.showDirectoryPicker = async () => { throw new DOMException('no', 'AbortError'); }; });
  await page.click('[data-eos-now]');
  await page.waitForFunction(() => /no folder was chosen/.test(document.querySelector('[data-eos-said]')?.textContent || ''), null, { timeout: 30000 });
  ok(true, 'Write now with no folder: ' + await page.textContent('[data-eos-said]'));
  await page.evaluate(() => { window.showDirectoryPicker = window.__pick; });
  await page.click('dialog[open] button:has-text("Cancel")'); await dlg0;
  // 1: the dialog
  const dlg = page.evaluate(() => window.partcraft.exportOnSave.open());
  await page.waitForSelector('[data-export-on-save]');
  await page.check('[data-eos-on]'); await page.check('[data-eos-format="step"]'); await page.check('[data-eos-format="pdf"]');
  await page.fill('[data-eos-pattern]', '{name}-{sheet}');
  await page.click('dialog[open] button:has-text("Keep")'); await dlg;
  ok(await page.evaluate(() => { const s = window.partcraft.part.exportOnSave; return s && s.on && s.formats.join() === 'step,pdf'; }), 'the part carries the setting: on, STEP and PDF');
  // 2: change a dimension, Save
  const before = await page.evaluate(() => { const f = window.partcraft.part.features.find((x) => x.type === 'extrude'); return f.depth; });
  await page.evaluate(() => window.partcraft.commit('Longer', () => { const f = window.partcraft.part.features.find((x) => x.type === 'extrude'); f.depth += 10; }));
  await page.evaluate(() => window.partcraft.built());
  await page.evaluate(() => window.partcraft.savePart());
  await page.waitForFunction(() => /Also wrote/.test(document.querySelector('[data-export-on-save-text]')?.textContent || ''), null, { timeout: 60000 });
  const line = await page.textContent('[data-export-on-save-line]');
  ok(/Also wrote: .*\.step.*\.pdf.* s\)/.test(line) || /Also wrote: .*\.pdf.*\.step/.test(line), `the line says both were written: "${line.trim()}"`);
  await h.shot('eos-line');
  let files = await readDir(); const names = Object.keys(files);
  ok(names.length === 2 && names.some((n) => n.endsWith('.step')) && names.some((n) => /-Sheet1\.pdf$/.test(n)), 'two files in the folder: ' + names.join(', '));
  const stepName = names.find((n) => n.endsWith('.step')), pdfName = names.find((n) => n.endsWith('.pdf'));
  ok(files[pdfName].head.startsWith('%PDF'), 'the PDF is a PDF');
  // MW.1434: the STEP written on save is remembered by its fingerprint (the PDF is not)
  await page.waitForFunction(() => window.partcraft.part.exportRecord?.length === 1, null, { timeout: 30000 });
  ok(await page.evaluate(() => window.partcraft.part.exportRecord[0].kind === 'step' && /^[0-9a-f]{64}$/.test(window.partcraft.part.exportRecord[0].sha256)), 'the STEP written on save has its line on the list');
  const z1 = zExtent(files[stepName].text);
  // change again: the STEP is not older than the part
  await page.evaluate(() => window.partcraft.commit('Longer', () => { const f = window.partcraft.part.features.find((x) => x.type === 'extrude'); f.depth += 10; }));
  await page.evaluate(() => window.partcraft.built());
  await page.evaluate(() => window.partcraft.savePart());
  await page.waitForFunction(() => /Also wrote/.test(document.querySelector('[data-export-on-save-text]')?.textContent || ''), null, { timeout: 60000 });
  await page.waitForTimeout(300);
  files = await readDir(); const z2 = zExtent(files[stepName].text);
  ok(z1 > 0 && Math.abs((z2 - z1) - 10) < 1e-3, `the STEP shows the new size: depth ${z1.toFixed(3)} then ${z2.toFixed(3)} mm (depth was ${before}, +10 each save)`);
  // 3: reopen, still on; switch off from the line
  const text = await page.evaluate(() => window.partcraft.P.toJSON(window.partcraft.part));
  ok(JSON.parse(text).exportOnSave?.on === true && JSON.parse(text).version === 54, 'the saved part file holds the setting (version 54)');
  await page.evaluate((t) => window.partcraft.openText(t, 'Block.partcraft.json'), text);
  ok(await page.evaluate(() => window.partcraft.part.exportOnSave?.on === true), 'reopened: the setting is still on');
  await page.evaluate(() => window.partcraft.savePart());
  await page.waitForSelector('[data-export-on-save-off]', { timeout: 60000 });
  await page.waitForFunction(() => /Also wrote|not written/.test(document.querySelector('[data-export-on-save-text]')?.textContent || ''), null, { timeout: 60000 });
  await page.click('[data-export-on-save-off]');
  const at = (await readDir())[stepName].at;
  await page.waitForTimeout(1100);
  await page.evaluate(() => window.partcraft.savePart());
  await page.waitForTimeout(2500);
  const after = await readDir();
  ok(!(await page.evaluate(() => window.partcraft.part.exportOnSave)) && after[stepName].at === at && Object.keys(after).length === 2, 'switched off: Save writes only the part (the STEP is not touched)');
  await mw1175();
  await mw1511();
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.slice(0, 3).join(' | ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();
