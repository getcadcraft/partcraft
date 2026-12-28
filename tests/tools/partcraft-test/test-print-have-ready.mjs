#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-print-have-ready.mjs — MW.1557: what to print and what to have ready on the print stage (addons/print3d/have-ready.js, bodies.js). No kernel.
 *   node tools/partcraft-test/test-print-have-ready.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const I = await import(DEV + '/i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + '/lang/en.json', 'utf8')) });
const A = await import(DEV + '/assembly.js'), P = await import(DEV + '/part.js'), BOM = await import(DEV + '/bom.js');
const H = await import(DEV + '/addons/print3d/have-ready.js'), B = await import(DEV + '/addons/print3d/bodies.js');
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' got ' + JSON.stringify(a)));

// a closed cube of side 10, as a part's mesh
const P8 = [0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10, 10];
const I36 = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
const mesh = { positions: P8, indices: I36 };

const asm = A.newAssembly('Machine');
const ids = {};
const put = (name, copies, props = {}) => {
  const first = A.insertPart(asm, P.newPart(name));
  const e = asm.parts[first.part]; e.name = name; Object.assign(e, props);
  const list = [first];
  for (let k = 1; k < copies; k++) { const i = { ...first, id: 'i' + (900 + asm.instances.length), name: name + ' ' + k }; asm.instances.push(i); list.push(i); }
  ids[name + (ids[name] ? '2' : '')] = list;
  return first.part;
};
put('Bracket', 1); put('Spacer', 3); put('M3 screw', 4, { fastener: { kind: 'screw', by: 'hand' } }); put('Motor', 1, { bought: true });
// a sub-assembly holds one more spacer and two more M3 screws, as part entries of its own (as an inserted file brings them)
const s2 = put('Spacer', 1); const m2 = put('M3 screw', 2, { fastener: { kind: 'screw', by: 'hand' } });
asm.subs = [{ id: 'g1', name: 'Head', parent: null, root: ids.Spacer2[0].id, ties: {}, source: { name: 'Head', hash: '' }, map: { insts: {}, joints: {}, subs: {} }, bomOne: true }];
for (const i of [...ids.Spacer2, ...ids['M3 screw2']]) i.sub = 'g1';
BOM.addExtra(asm); BOM.setExtra(asm, 'x1', 'name', 'Glue');
const builds = new Map(Object.keys(asm.parts).map((pid) => [pid, { mesh, stats: { volume: 1000, exact: true } }]));
const before = JSON.stringify(asm);

let l = H.haveReady(asm, builds);
eq(l.print.map((r) => [r.name, r.qty]), [['Bracket', 1], ['Spacer', 4]], 'to print: the spacer inside the sub-assembly (listed as one item) is counted with the others');
eq(l.ready.map((r) => [r.name, r.qty, r.kind]), [['M3 screw', 6, 'screw'], ['Motor', 1, 'bought'], ['Glue', 1, 'own']], 'to have ready: screws of both levels on one line, motor, own row');
eq(H.listText(l).split('\n'), ['1 x Bracket', '4 x Spacer', '6 x M3 screw', '1 x Motor', '1 x Glue'], 'copy text, five lines');
ok(JSON.stringify(asm) === before, 'the assembly is not changed');
ok(s2 && m2, 'two part entries of one name');

const world = new Map(asm.instances.map((i) => [i.id, null]));
const bed = (bought) => B.bodiesOf({ mode: 'assembly', asm, builds, world, applyMat: (m, p) => p, bought });
eq(bed(false).bodies.length, 5, 'the bed holds 5: bracket and four spacers');
eq(bed(false).bodies.map((b) => b.name.split(' ')[0]).filter((x) => x === 'M3' || x === 'Motor').length, 0, 'no screws, no motor');
eq(bed(true).bodies.length, 12, 'switch on: the six screws and the motor too');
eq(H.heldOff(asm).size, 7, 'seven held off');
builds.set(asm.instances.find((i) => asm.parts[i.part].name === 'Motor').part, {});
eq([bed(false).bodies.length, bed(false).notBuilt], [5, null], 'a part held off needs no mesh');

// a different size under the same name keeps its own line
const long = put('M3 screw', 1, { fastener: { kind: 'screw', by: 'hand' } });
builds.set(long, { mesh, stats: { volume: 2000, exact: true } });
eq(H.haveReady(asm, builds).ready.filter((r) => r.kind === 'screw').map((r) => r.qty), [6, 1], 'another size: another line');

// left out by a configurations row: neither listed nor on the bed
asm.instances.find((i) => i.part === long).out = true;
asm.instances.find((i) => asm.parts[i.part].name === 'Bracket').out = true;
eq(H.haveReady(asm, builds).print.map((r) => r.name), ['Spacer'], 'an out copy is not listed');
eq(bed(false).bodies.length, 4, 'nor laid on the bed');

// unit on an own row; an empty or zero row is not listed
BOM.addExtra(asm); BOM.addExtra(asm);
BOM.setExtra(asm, 'x2', 'name', 'Grease'); BOM.setExtra(asm, 'x2', 'qty', '0.5'); BOM.setExtra(asm, 'x2', 'unit', 'ml');
BOM.setExtra(asm, 'x3', 'name', 'None'); BOM.setExtra(asm, 'x3', 'qty', '0');
const own = H.haveReady(asm, builds).ready.filter((r) => r.kind === 'own');
eq(own.map((r) => r.name), ['Glue', 'Grease'], 'zero quantity left out');
ok(H.listText({ print: [], ready: own }).includes('0.5 ml x Grease'), 'unit in the text');

const plain = A.newAssembly('Plain'); A.insertPart(plain, P.newPart('A'));
eq(H.haveReady(plain, new Map()).ready, [], 'nothing to have ready');

console.log('\n' + (n - fails) + ' ok, ' + fails + ' failed');
process.exit(fails ? 1 : 0);
