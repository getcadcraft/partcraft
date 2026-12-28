#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bom-pipes.mjs — MW.1420: parts with a Pipe listed as pipes (size, cut length, totals, CSV, drawing rows). No kernel: the
 * builds are stand-ins carrying what the Pipe feature reports.   node tools/partcraft-test/test-bom-pipes.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const I = await import(DEV + '/i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + '/lang/en.json', 'utf8')) });
const A = await import(DEV + '/assembly.js'), P = await import(DEV + '/part.js'), BOM = await import(DEV + '/bom.js'), PL = await import(DEV + '/asm-parts-list.js');
const PR = await import(DEV + '/asm-pipe-rows.js'), SUB = await import(DEV + '/asm-sub.js'), MARK = await import(DEV + '/bom-marks.js'), DR = await import(DEV + '/drawing-items-draw.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' got ' + JSON.stringify(a)));

const asm = A.newAssembly('Frame');
const add = (name) => { const i = A.insertPart(asm, P.newPart(name)); asm.parts[i.part].name = name; return i.part; };
const one = add('Rail'), two = add('Manifold'), hole = add('Block');
A.insertPart(asm, null, { pid: one });
const pipe = (id, d, wall, op = 'add') => ({ id, type: 'pipe', name: id, path: [], op, d, wall, bend: 30, capped: false });
asm.parts[one].part.features.push(pipe('f1', 20, 2));
asm.parts[two].part.features.push(pipe('f1', 20, 2), pipe('f2', 10, 0), pipe('f3', 8, 1, 'cut'), pipe('f4', 30, 3));
asm.parts[hole].part.features.push(pipe('f1', 5, 1, 'cut'));
const built = (map) => ({ stats: { volume: 1000, exact: true }, results: new Map(Object.entries(map)) });
const res = (length, n) => ({ status: 'ok', pipe: { length, bends: Array(n).fill(90) } });
const builds = new Map([[one, built({ f1: res(400.1234, 2) })], [two, built({ f1: res(100, 0), f2: res(50, 1), f3: res(999, 0), f4: { status: 'error' } })], [hole, built({ f1: res(5, 0) })]]);

const rows = BOM.bomRows(asm, builds), [r1, r2, r3] = rows;
eq([r1.kind, r1.size, r1.bends, r1.pipes, r1.qty, r1.length], ['pipe', '20 x 2 mm', 2, 1, 2, 400.1234], 'one pipe, two copies: length is per copy');
eq([r2.size, r2.bends, r2.pipes, r2.length], ['20 x 2 mm, 10 solid mm', 1, 2, 150], 'two pipes; the cut pipe and the failed one are not counted');
ok(r3.kind === undefined && r3.length === undefined, 'a part whose only pipe cuts is an ordinary part');
eq(PR.pipeTotals(rows, asm).map((p) => [p.size, +p.length.toFixed(4)]), [['10 solid mm', 50], ['20 x 2 mm', 900.2468]], 'one total per size over all copies');

const csv = BOM.bomCsv(rows, { asm }).replace('﻿', '').trim().split('\r\n');
ok(csv[0].endsWith('Kind,Length,Size,Bends'), 'CSV header: ' + csv[0]);
ok(csv[1].endsWith(',Pipe,400.123 mm,20 x 2 mm,2') && csv[3].endsWith(',Part,,,'), 'CSV rows');
ok(csv.some((l) => l.includes('Pipe total 20 x 2 mm') && l.endsWith(',Pipe,900.247 mm,20 x 2 mm,') && l.split(',').length === csv[0].split(',').length), 'CSV total line, same width as the header');

const pl = PL.newPartsList(), list = PL.partsRows(pl, rows);
eq(list.map((r) => [r.kind, r.length, r.size]), [['Pipe', '400.123 mm', '20 x 2 mm'], ['Pipe', '150 mm', '20 x 2 mm, 10 solid mm'], ['Part', '', '']], 'drawing rows');
eq(PL.listCols(pl, list).slice(0, 5), ['item', 'kind', 'qty', 'length', 'size'], 'drawing columns');
ok(DR.partsRecord(list, PL.listCols(pl, list)), 'the drawing table is made');

const node = MARK.listTree(asm, builds).find((n) => n.pid === one);
eq(node.pipe, { size: '20 x 2 mm', lengthMm: 400.1234, bends: 2, pipes: 1 }, 'the tree list (assistant) carries the pipe');
ok(SUB.bomTree(asm, builds).length === 3, 'tree has the three parts');

asm.sizeUnits = { unit: 'in', style: 'decimal' };
const inch = BOM.bomRows(asm, builds)[0];
ok(/^0\.7874\d* x 0\.0787\d*"$/.test(inch.size) && /^15\.75\d*"$/.test(inch.lengthText), 'inches: ' + inch.size + ' / ' + inch.lengthText);
delete asm.sizeUnits;

const none = BOM.bomRows(asm, new Map());
ok(none.every((r) => r.kind === undefined), 'nothing built: no pipe rows');
ok(!BOM.bomCsv(none, { asm }).includes('Kind') && !PL.listCols(pl, PL.partsRows(pl, none)).includes('kind'), 'without pipes the list is as before');
// an assembly part built on the mesh engine: the Pipe fails there, so the path is read from the part's own sketches
const S = await import(DEV + '/sketch.js');
const mesh = async (draw, over = {}) => {
  const part = P.newPart('R'), sk = S.newSketch(); draw(sk);
  const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  P.addFeature(part, 'pipe', { path: [{ sketch: f.id }], op: 'add', d: 20, wall: 2, bend: 30, ...over });
  const build = { results: new Map([[f.id, { status: 'ok' }], [part.features[1].id, { status: 'skipped' }]]), frames: new Map([[f.id, { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }]]) };
  return PR.pipesOf(part, build);
};
const three = (sk) => { S.addLine(sk, [0, 0], [0, 100]); S.addLine(sk, [0, 100], [150, 100]); S.addLine(sk, [150, 100], [150, 20]); };
let got = (await mesh(three))[0];
ok(got && got.bends === 2 && Math.abs(got.length - (330 - 4 * 30 + Math.PI * 30)) < 1e-9, 'worked out from the sketch: ' + JSON.stringify(got));
got = (await mesh(three, { bend: 0 }))[0];
ok(got && Math.abs(got.length - 330) < 1e-9 && got.bends === 2, 'mitered corners: the legs as drawn');
ok((await mesh(three, { bend: 500 })).length === 0, 'a bend that does not fit: the Pipe would not build, not listed');
got = (await mesh((sk) => S.addCircle(sk, [0, 0], 50), { bend: 0 }))[0];
ok(got && Math.abs(got.length - 2 * Math.PI * 50) < 1e-9, 'a circle: ' + JSON.stringify(got));
ok((await mesh(three, { op: 'cut' })).length === 0, 'a cut pipe is not counted');
got = (await mesh((sk) => S.addSpline(sk, [[0, 0], [40, 30], [90, 40], [140, 10], [180, 60]]), { bend: 0 }))[0];
ok(got && got.length > 200 && got.length < 300, 'a spline: ' + JSON.stringify(got));
// and the real mesh engine's build of such a part
{
  const { default: Module } = await import(path.resolve(DEV, '../../../vendor/manifold-3d/current/manifold.js'));
  const MF = await Module(); MF.setup();
  const K = await import(DEV + '/kernel.js');
  const part = P.newPart('Real'), sk = S.newSketch(); three(sk);
  const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  const pf = P.addFeature(part, 'pipe', { path: [{ sketch: f.id }], op: 'add', d: 20, wall: 2, bend: 30 });
  const b = K.regenerate(part, MF);
  const real = PR.pipesOf(part, b)[0];
  ok(b.results.get(pf.id).status === 'skipped' && real && Math.abs(real.length - (330 - 4 * 30 + Math.PI * 30)) < 1e-9, 'mesh engine build: ' + b.results.get(pf.id).status + ' ' + JSON.stringify(real));
}
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
