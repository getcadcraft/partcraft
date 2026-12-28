#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev
/**
 * browser-supplier-order.mjs — MW.1774 on https://getcadcraft.com/lab/partcraft: supplier order numbers from a CSV file, Fill from my
 * supplier tables, the order list for one supplier with its CSV and print page, the BOM's CSV, save and reopen.
 *   tools/gpu-remote/run.sh --session mw1774 --lab --timeout 280 -- tools/partcraft-test/browser-supplier-order.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ctx, ok, pc, shot } = h;
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const U = pathToFileURL(DEV).href;   // Windows Node takes file: URLs only
const I = await import(U + '/i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + '/lang/en.json', 'utf8')) });
const A = await import(U + '/assembly.js'), P = await import(U + '/part.js'), S = await import(U + '/sketch.js'), V = await import(U + '/vec.js');
const C = await import(U + '/asm-config.js'), T = await import(U + '/stdparts.js');
const box = (name, w) => { const part = P.newPart(name); const sk = S.newSketch(); S.addRect(sk, [0, 0], [w, w]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 5 }); return part; };
const machine = (name) => {
  const asm = A.newAssembly(name);
  let k = 0;
  const copies = (i, qty) => { for (let n = 1; n < qty; n++) asm.instances.push({ ...i, id: 'i' + (100 * (k + 1) + n), name: i.name + ' ' + (n + 1), place: V.translation([25 * n, 30 * k, 0]) }); k++; };
  for (const [size, cfg, qty] of [['M8', 'M8 × 32', 2], ['M6', 'M6 × 25', 3]]) {
    const tpl = T.makeTemplate('iso4017', size);
    const i = C.insertConfigured(asm, { name: tpl.name, part: tpl }, cfg, { place: V.translation([0, 30 * k, 0]) });
    copies(i, qty);
  }
  for (const [n, w, qty] of [['Base', 20, 1], ['Arm', 12, 2], ['Pin', 4, 4], ['Cover', 16, 1]]) {
    const i = A.insertPart(asm, box(n, w)); i.name = n; i.place = V.translation([0, 30 * k, 0]); asm.parts[i.part].name = n;
    if (n === 'Base') asm.parts[i.part].number = 'B-1';
    copies(i, qty);
  }
  return asm;
};
const FIRST = machine('Jig');
const pids = Object.keys(FIRST.parts);   // M8, M6, Base, Arm, Pin, Cover
const second = machine('Second jig');
for (const k of [0, 1, 2, 4]) second.parts[Object.keys(second.parts)[k]].supplier = 'Acme';
const CSV = ['Order number;Supplier;Part number;Name;Description;Standard size', '00017;Acme;;;;ISO 4017 M8x32', '00018;Acme;;;;ISO 4017 M6x25', 'B-077;Acme;B-1;;;', '0099;Acme;;arm;;',
  'P-1;Acme;;Pin;;', 'P-2;Acme;;Pin;;', '00500;Acme;Z-9;;;', '00501;Acme;;Washer;;', '00502;Acme;;;unused line;', '=00503;Acme;;Nothing;;'].join('\r\n') + '\r\n';
fs.mkdirSync(out, { recursive: true });
const csvFile = path.join(out, 'acme.csv');
fs.writeFileSync(csvFile, CSV);
const wait = async () => { await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(250); };
const col = (field) => page.evaluate(([ids, f]) => ids.map((id) => document.querySelector(`[data-bom] tr[data-bom-row="${id}"] [data-bom-cell="${f}"]`)?.textContent.trim() ?? '?'), [pids, field]);
const typeCell = async (pid, field, text) => { await page.click(`[data-bom] tr[data-bom-row="${pid}"] [data-bom-cell="${field}"]`); await page.fill(`[data-bom-input="${field}"]`, text); await page.keyboard.press('Enter'); await wait(); };
const download = async (click) => { const [dl] = await Promise.all([page.waitForEvent('download'), click()]); return { name: dl.suggestedFilename(), text: fs.readFileSync(await dl.path(), 'utf8') }; };
const rowsOf = (sel) => page.$$eval(sel + ' tbody tr', (rows) => rows.map((r) => [...r.cells].map((c) => c.textContent.trim()).slice(0, 3).join('|')));
const status = () => h.statusText();
try {
  await ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
  await h.open();
  await pc(() => localStorage.removeItem('partcraft.supplierNumbers'));
  await pc((t) => window.partcraft.openText(t, 'Jig.partcraft-asm.json'), A.toJSON(FIRST));
  await wait();
  ok((await col('orderNo')).join() === ',,,,,', '0. six rows, a new Order number column, empty: ' + (await col('orderNo')).join());
  for (const k of [0, 1, 2, 4]) await typeCell(pids[k], 'supplier', 'Acme');
  ok((await col('supplier')).join() === 'Acme,Acme,Acme,,Acme,', '0. suppliers typed for four rows: ' + (await col('supplier')).join());

  // (a) Load CSV
  await page.click('[data-so-open]');
  await page.setInputFiles('[data-so-file]', csvFile);
  await page.waitForSelector('[data-so-counts]');
  const picked = await page.$$eval('[data-so-col]', (s) => s.map((x) => x.dataset.soCol + '=' + x.value).join(' '));
  ok(picked === 'orderNo=0 supplier=1 number=2 name=3 description=4 std=5', 'a. columns guessed: ' + picked);
  const counts = await page.textContent('[data-so-counts]');
  ok(/Rows to fill: 4\b/.test(counts) && /More than one match: 1\b/.test(counts) && /No match: 1\b/.test(counts), 'a. ' + counts);
  const multi = await page.textContent('[data-so-list="multi"]');
  ok(/Pin/.test(multi) && /P-1/.test(multi) && /P-2/.test(multi), 'a. two candidates listed: ' + multi);
  ok(await page.$$eval('[data-so-preview] tbody tr', (r) => r.length) === 5, 'a. preview of the first five rows');
  await shot('mw1774-a-load');
  await page.click('dialog [data-key="apply"]'); await wait();
  const want = '00017,00018,B-077,0099,,';
  ok((await col('orderNo')).join() === want, 'a. four rows filled with their zeros: ' + (await col('orderNo')).join());
  ok((await col('supplier'))[3] === 'Acme', 'a. the row without a supplier got it');
  ok(/4/.test(await status()), 'a. status: ' + await status());
  await pc(() => document.activeElement?.blur()); await page.keyboard.press('Control+z'); await wait();
  ok((await col('orderNo')).join() === ',,,,,' && (await col('supplier'))[3] === '', 'a. one Undo clears them: ' + (await col('orderNo')).join());
  await page.keyboard.press('Control+y'); await wait();
  ok((await col('orderNo')).join() === want, 'a. Redo');

  // (b) a second assembly
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Second.partcraft-asm.json'), A.toJSON(second));
  await wait();
  await page.click('[data-so-fill]'); await wait();
  await page.waitForSelector('[data-so-filled]');
  ok(/P-1/.test(await page.textContent('[data-so-filled]')), 'b. the row with two matches is told');
  await page.click('dialog [data-key="cancel"]');
  ok((await col('orderNo')).join() === want, 'b. filled from the kept table: ' + (await col('orderNo')).join());

  // (c) the order list: two rows with one number, one row without
  await typeCell(pids[1], 'orderNo', '00017');
  await page.click('[data-so-orderbtn]');
  await page.fill('[data-so-count]', '5');
  const lines = await rowsOf('[data-so-order]');
  ok(lines.length === 3 && lines[0].startsWith('00017|25|') && lines[1].startsWith('B-077|5|') && lines[2].startsWith('0099|10|'), 'c. times five, the same number added up: ' + lines.join(' / '));
  const missing = await rowsOf('[data-so-missing]');
  ok(missing.length === 1 && missing[0] === '|20|Pin' && (await page.textContent('[data-so-missing-head]')) === 'No order number', 'c. the row with no number under its heading: ' + missing.join());
  ok(/Second jig/.test(await page.textContent('[data-so-page] h3')) && /Acme/.test(await page.textContent('[data-so-meta]')), 'c. ' + await page.textContent('[data-so-meta]'));
  await shot('mw1774-c-order');
  const oc = await download(() => page.click('[data-so-csv]'));
  const ol = oc.text.replace(/^﻿/, '').trim().split('\r\n');
  ok(ol[0] === 'Order number,Quantity,Name,Description,Part number' && ol[1].startsWith('00017,25,') && ol[2].startsWith('B-077,5,') && ol[3].startsWith('0099,10,') && ol.includes('No order number') && ol.at(-1).startsWith(',20,Pin,'), 'c. ' + oc.name + ': ' + ol.join(' // '));
  await pc(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await page.click('[data-so-print]');
  await page.emulateMedia({ media: 'print' });
  const printed = await pc(() => { const s = document.querySelector('.pc-order-print'); return { n: window.__printed, shown: !!s && getComputedStyle(s).display !== 'none' && s.getBoundingClientRect().height > 50, others: [...document.body.children].filter((x) => x !== s && getComputedStyle(x).display !== 'none').length, text: s?.textContent.slice(0, 80) }; });
  ok(printed.n === 1 && printed.shown && printed.others === 0, 'c. print: only the order page on paper ' + JSON.stringify(printed));
  await shot('mw1774-c-print');
  await page.emulateMedia({ media: 'screen' });
  await pc(() => window.dispatchEvent(new Event('afterprint')));
  ok(await pc(() => !document.querySelector('.pc-order-print') && !document.body.classList.contains('pc-printing-order')), 'c. taken away after printing');
  await page.click('dialog [data-key="cancel"]');

  // (d) the whole BOM
  const bom = await download(() => page.click('[data-bom-csv]'));
  const bl = bom.text.replace(/^﻿/, '').trim().split('\r\n');
  ok(bl[0].endsWith(',Order number') && bl[1].endsWith(',00017') && bl[4].endsWith(',0099'), 'd. Order number is the last column: ' + bl[0]);

  // (e) save and reopen
  await pc(() => document.activeElement?.blur());
  const saved = await download(() => page.keyboard.press('Control+s'));
  const j = JSON.parse(saved.text);
  ok(Object.values(j.parts).filter((p) => p.orderNo).length === 4 && saved.text.includes('"0099"'), 'e. saved as text, file version ' + j.version);
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Second.partcraft-asm.json'), saved.text);
  await wait();
  ok((await col('orderNo')).join() === '00017,00017,B-077,0099,,', 'e. reopened: ' + (await col('orderNo')).join());

  // the assembly drawing's parts list offers Order number
  await page.click('[data-asm-sheet]');
  await page.waitForSelector('[data-pl-col="orderNo"]', { timeout: 30000 });
  ok(!(await page.locator('[data-pl-col="orderNo"] input').isChecked()), 'drawing: Order number is offered, off until ticked');
  await page.locator('[data-pl-col="orderNo"] input').check(); await page.waitForTimeout(1500);
  const sheet = await pc(() => document.body.innerHTML);
  ok(/>Order number</.test(sheet) && />00017</.test(sheet) && />B-077</.test(sheet), 'drawing: the sheet draws the column with its numbers');
  await shot('mw1774-f-sheet');

  // the released build opens the same file and does not show them
  await h.open('/use/partcraft');
  await pc((t) => window.partcraft.openText(t, 'Second.partcraft-asm.json'), saved.text);
  await wait().catch(() => {});
  const rel = await pc(() => ({ parts: Object.keys(window.partcraft.asm?.parts || {}).length, column: !!document.querySelector('[data-bom-cell="orderNo"]'), url: location.pathname }));
  ok(rel.parts === 6 && !rel.column, 'e. the released build opens it, without the numbers ' + JSON.stringify(rel));

  // Export, Forget, Import
  await h.open();
  await pc((t) => window.partcraft.openText(t, 'Second.partcraft-asm.json'), saved.text);
  await wait();
  await page.click('[data-so-open]');
  const tables = await download(() => page.click('[data-so-export]'));
  await page.click('[data-so-forget]');
  ok(await page.$$eval('[data-so-table]', (x) => x.length) === 0, 'Forget');
  const tf = path.join(out, 'supplier-numbers.json'); fs.writeFileSync(tf, tables.text);
  await page.setInputFiles('[data-so-import]', tf);
  await page.waitForSelector('[data-so-table="Acme"]');
  ok(/10 lines|Acme: 1?\d lines/.test(await page.textContent('[data-so-table="Acme"]')), 'Export and Import: ' + await page.textContent('[data-so-table="Acme"]'));
  await page.click('dialog [data-key="cancel"]');
  await pc(() => localStorage.removeItem('partcraft.supplierNumbers'));
  ok(h.problems.length === 0, 'no console errors: ' + h.problems.join(' / '));
} catch (e) {
  ok(false, 'stopped: ' + e.stack);
  await shot('mw1774-fail').catch(() => {});
}
await h.finish();
