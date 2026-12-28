#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-supplier-numbers.mjs — MW.1774: supplier order numbers from a CSV file and the order list for one supplier. No kernel.
 *   node tools/partcraft-test/test-supplier-numbers.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const I = await import(DEV + '/i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + '/lang/en.json', 'utf8')) });
const A = await import(DEV + '/assembly.js'), P = await import(DEV + '/part.js'), BOM = await import(DEV + '/bom.js'), SN = await import(DEV + '/supplier-numbers.js'), T = await import(DEV + '/stdparts.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' got ' + JSON.stringify(a)));
const throws = (fn, m) => { try { fn(); ok(false, m); } catch { ok(true, m); } };

// reading
for (const sep of [',', ';', '\t']) {
  const t = SN.readTable(['Order no', 'Name', 'Supplier'].join(sep) + '\r\n' + ['007', '"Plate ' + sep + ' big ""A"""', 'Acme'].join(sep) + '\n\n');
  eq([t.header, t.rows], [['Order no', 'Name', 'Supplier'], [['007', 'Plate ' + sep + ' big "A"', 'Acme']]], 'separator ' + JSON.stringify(sep) + ', quotes, empty lines');
}
throws(() => SN.readTable('Order\n'), 'a header alone is refused');
eq(SN.guessColumns(['Article', 'Supplier', 'Part number', 'Name', 'Description', 'Standard size']), { orderNo: 0, supplier: 1, number: 2, name: 3, description: 4, std: 5 }, 'columns guessed');
const t0 = SN.readTable('a;b\n0042;Arm\n;x\n5;\n');
eq(SN.readEntries(t0, { orderNo: 0, supplier: -1, number: -1, name: 1, description: -1, std: -1 }, 'Acme'), { entries: [{ orderNo: '0042', supplier: 'Acme', name: 'Arm' }], skipped: 2 }, 'leading zeros stay; the typed supplier; lines without a number or a match are skipped');
throws(() => SN.readEntries(t0, { orderNo: -1, name: 1 }), 'an order number column is needed');
throws(() => SN.readEntries(t0, { orderNo: 0, number: -1, name: -1, description: -1, std: -1 }), 'a match column is needed');
eq(SN.fold('  Ab   C '), 'ab c', 'trimmed, case and spaces folded');

// matching
const asm = A.newAssembly('Jig');
const add = (name, part, props) => { const i = A.insertPart(asm, part || P.newPart(name)); asm.parts[i.part].name = name; Object.assign(asm.parts[i.part], props); return i.part; };
const screw = T.makeTemplate('iso4017', 'M8'), nut = T.makeTemplate('iso4032', 'M8');
const sid = add(screw.name, screw, { supplier: 'Acme', cfg: { name: 'M8 × 30', family: 'f', saved: {} } });
const std2 = T.makeTemplate('iso4017', 'M6', { thread: 'modelled', length: 20 });
const mid = add(std2.name, std2, { supplier: 'Acme' });
const base = add('Base', null, { number: 'B-1', supplier: 'Acme' }), arm = add('Arm', null, { description: 'Swing arm' }), pin = add('Pin', null, {}), other = add('Cover', null, { supplier: 'Zed' });
A.insertPart(asm, null, { pid: base });
eq(nut.name, 'Hex nut ISO 4032', 'the standard part name');
ok(SN.stdKeys(asm.parts[sid]).includes('iso 4017 m8x30'), 'a standard part by its configuration');
ok(SN.stdKeys(asm.parts[mid]).includes('iso 4017 m6x20'), 'a standard part by its stored size and length');
eq(SN.stdKeys(asm.parts[base]), [], 'an ordinary part has none');
const builds = new Map();
const rows = () => BOM.bomRows(asm, builds, { extra: true });
const cols = { orderNo: 0, supplier: 1, number: 2, name: 3, description: 4, std: 5 };
const read = SN.readEntries(SN.readTable(['order;supplier;number;name;description;std',
  '00017;Acme;;;;ISO 4017 M8x30', '00018;acme;;;;Hex head screw ISO 4017 (M6 × 20)', 'B-77;Acme;b-1;;;', '0099;;;;swing   ARM;', 'P1;;;pin;;', 'P2;;;pin;;', 'C1;Acme;;Cover;;', 'P1;;;pin;;'].join('\n')), cols);
let res = SN.matchRows(read.entries, rows(), asm);
eq(res.map((r) => [r.row.pid, r.state]), [[sid, 'fill'], [mid, 'fill'], [base, 'fill'], [arm, 'fill'], [pin, 'multi'], [other, 'none']], 'matched, two candidates, another supplier not used');
eq(res[4].candidates.map((c) => c.orderNo), ['P1', 'P2'], 'candidates listed, the same line twice once');
eq(SN.applyMatches(asm, res), 4, 'four rows filled');
eq([sid, mid, base, arm, pin].map((p) => asm.parts[p].orderNo || ''), ['00017', '00018', 'B-77', '0099', ''], 'with their zeros');
eq(asm.parts[arm].supplier, undefined, 'no supplier in the file: none set');
asm.parts[base].orderNo = 'OLD';
res = SN.matchRows(read.entries, rows(), asm);
eq(res.find((r) => r.row.pid === base).state, 'differs', 'a different number is listed');
eq([SN.applyMatches(asm, res), asm.parts[base].orderNo], [0, 'OLD'], 'and left');
eq([SN.applyMatches(asm, res, { replace: true }), asm.parts[base].orderNo], [1, 'B-77'], 'unless Replace');
const x = BOM.addExtra(asm); BOM.setExtra(asm, x.id, 'name', 'Grease'); BOM.setExtra(asm, x.id, 'qty', '0.3'); BOM.setExtra(asm, x.id, 'unit', 'kg');
SN.applyMatches(asm, SN.matchRows([{ orderNo: '0000', supplier: 'Acme', name: 'grease' }], rows(), asm));
eq([asm.bomExtra[0].orderNo, asm.bomExtra[0].supplier], ['0000', 'Acme'], 'a row of your own is filled, with the supplier it had not');

// the order list
asm.parts[mid].orderNo = '00017';
asm.parts[pin].supplier = 'acme';
eq(SN.supplierNames(rows()), ['Acme', 'Zed'], 'suppliers present, once each');
const list = SN.orderList(rows(), 'ACME', 5);
eq(list.lines.map((l) => [l.orderNo, l.qty, l.unit]), [['00017', 10, ''], ['B-77', 10, ''], ['0000', 1.5, 'kg']], 'times five, the same number added up, own rows included');
eq(list.lines[0].name, rows()[0].name + ' / ' + rows()[1].name, 'both names on the added line');
eq(list.missing.map((l) => [l.name, l.qty]), [['Pin', 5]], 'no order number: apart');
const csv = SN.orderCsv(list, 'No order number').replace(/^﻿/, '').split('\r\n');
eq(csv[0], 'Order number,Quantity,Name,Description,Part number,Unit', 'header');
ok(csv[1].startsWith('00017,10,') && csv[5] === 'No order number' && csv[6].startsWith(',5,Pin,'), 'CSV figures and the heading');
ok(SN.orderCsv({ lines: [{ orderNo: '=1', qty: 1, name: '+x', description: '', number: '' }], missing: [] }, 'x').includes("'=1,1,'+x"), 'formulas guarded');
eq([SN.readCount('5'), SN.readCount(''), SN.readCount('0'), SN.readCount('1.5'), SN.readCount('1000001')], [5, null, null, null, null], 'whole number of assemblies');

// the tables kept
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const st = mem(), table = SN.readTable('Article;Vendor;Name\n007;Acme;Arm\n8;Zed;Arm\n'), c = SN.guessColumns(table.header);
const tables = SN.tablesOf(SN.readEntries(table, c).entries, table, c);
ok(SN.saveTables(tables, st), 'saved');
eq(SN.loadTables(st).map((s) => [s.supplier, s.entries[0].orderNo]), [['Acme', '007'], ['Zed', '8']], 'one table per supplier');
eq(SN.columnsFor(['Name', 'Article', 'Vendor'], SN.loadTables(st)), { orderNo: 1, supplier: 2, number: -1, name: 0, description: -1, std: -1 }, 'the column choice is remembered by header');
ok(!SN.saveTables(tables, { setItem: () => { throw new Error('full'); } }), 'a refusal is told');
eq(SN.readTablesFile(SN.tablesJson(tables)).length, 2, 'export and import');
throws(() => SN.readTablesFile('{"format":"other"}'), 'another file is refused');
eq(SN.mergeTables(tables, [{ supplier: 'ACME', headers: {}, entries: [{ orderNo: '1', supplier: 'ACME', name: 'Arm' }] }]).map((s) => s.supplier), ['Zed', 'ACME'], 'a newer table replaces the same supplier');
eq(SN.loadTables({ getItem: () => 'not json' }), [], 'bad kept text: empty');

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
