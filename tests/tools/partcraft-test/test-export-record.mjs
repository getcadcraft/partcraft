#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-export-record.mjs: MW.1434 the record of exported files: bounds, the 200-line cap, find by fingerprint, the part's fingerprint, undo, CSV; MW.1439 kept designs. node tools/partcraft-test/test-export-record.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
(await import(DEV + '/i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + '/lang/en.json', 'utf8')) });
const R = await import(DEV + '/export-record.js'), P = await import(DEV + '/part.js'), S = await import(DEV + '/sketch.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const H = (c) => c.repeat(64);
const line = (o = {}) => ({ name: 'a.stl', kind: 'stl', bytes: 10, sha256: H('a'), partPrint: H('b'), at: '2026-12-22T10:00:00.000Z', ...o });

ok(R.kindOfName('a.STL') === 'stl' && R.kindOfName('b.stp') === 'step' && R.kindOfName('c.3mf') === '3mf' && R.kindOfName('d.glb') === 'glb' && R.kindOfName('e.obj') === 'obj', 'the kinds that carry the shape');
ok(['a.pdf', 'a.png', 'a.csv', 'a.dxf', 'a', ''].every((n) => R.kindOfName(n) === ''), 'pictures, PDF, CSV and DXF are not recorded');

// bounds
ok(R.cleanRecord(null).length === 0 && R.cleanRecord({}).length === 0 && R.cleanRecord('x').length === 0, 'not a list -> empty');
ok(R.cleanRecord([null, 5, {}, line({ kind: 'exe' }), line({ name: '' }), line({ at: 'soon' })]).length === 0, 'bad lines are left out');
const c = R.cleanRecord([line({ name: 'x'.repeat(999), bytes: -1, sha256: 'zz', partPrint: 5, extra: 1 })])[0];
ok(c.name.length === 200 && c.bytes === 0 && c.sha256 === '' && c.partPrint === '' && !('extra' in c), 'every value is bounded');
const part = P.newPart('Block');
for (let i = 0; i < 230; i++) R.addExport(part, line({ name: 'f' + i + '.stl' }));
ok(part.exportRecord.length === 200 && part.exportRecord[0].name === 'f30.stl' && part.exportRecord.at(-1).name === 'f229.stl', '200 lines at most, the oldest dropped');
ok(R.cleanRecord(Array.from({ length: 500 }, (_, i) => line({ name: i + '.stl' })))[0].name === '300.stl', 'a file with too many lines keeps the newest 200');

// find by fingerprint
const two = P.newPart('T');
R.addExport(two, line({ name: 'one.stl', sha256: H('1') })); R.addExport(two, line({ name: 'two.stl', sha256: H('2') }));
ok(R.findBySha(two, H('1')).name === 'one.stl' && R.findBySha(two, H('3')) === null && R.findBySha(two, '') === null && R.findBySha(P.newPart(), H('1')) === null, 'find by fingerprint');
ok(await R.sha256Hex('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'SHA-256 of "abc"');

// the file
ok(!('exportRecord' in JSON.parse(P.toJSON(P.newPart('X')))), 'no lines: nothing written');
const back = P.readPart(P.toJSON(two));
ok(back.exportRecord.length === 2 && back.exportRecord[1].name === 'two.stl', 'the record is kept in the part file');
ok(P.readPart(P.toJSON({ ...P.newPart('X'), exportRecord: [{ junk: 1 }] })).exportRecord === undefined, 'a list with nothing right is left out');

// the part's fingerprint
const sk = S.emptySketch ? S.emptySketch() : null;
const make = () => {
  const p = P.newPart('Plate'), s = sk ? structuredClone(sk) : { points: [], entities: [], constraints: [], seq: 1 };
  S.addCircle(s, [15, 20], 3);
  const f = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s });
  P.addFeature(p, 'extrude', { sketch: f.id, depth: 6 });
  return p;
};
const a = make(), before = await R.partPrint(a);
ok(await R.partPrint(P.readPart(P.toJSON(a))) === before, 'the same after a reload');
R.addExport(a, line());
ok(await R.partPrint(a) === before, 'the same before and after an export is noted');
a.name = 'Renamed'; a.homeView = { x: 1 }; a.combView = { len: 0.2, dens: 32 }; a.features[1].name = 'Base';
ok(await R.partPrint(a) === before, 'not changed by the name or the view');
const shuffled = JSON.parse(P.toJSON(a)); const rev = (v) => (Array.isArray(v) ? v.map(rev) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).reverse().map((k) => [k, rev(v[k])])) : v);
ok(await R.partPrint(P.readPart(rev(shuffled))) === before, 'not changed by the order of the keys');
ok(await R.partPrint(P.toJSON(a)) === before, 'the text of an export moment says the same as the part');
a.features[1].depth = 7;
ok(await R.partPrint(a) !== before, 'a model change changes it');
a.features[1].depth = 6;
ok(await R.partPrint(a) === before, 'and changing back gives it again');

// undo and redo leave the list as it is
const u = make(), hist = new P.History();
hist.push(u, 'depth'); u.features[1].depth = 9;
R.addExport(u, line({ name: 'after.stl' }));
hist.undo(u);
ok(u.features[1].depth === 6 && u.exportRecord?.length === 1, 'undo takes back the model change, not the record');
hist.redo(u);
ok(u.features[1].depth === 9 && u.exportRecord?.length === 1, 'redo too');
delete u.exportRecord; hist.undo(u);
ok(u.exportRecord === undefined, 'a cleared list stays cleared through undo');

// MW.1439: the design kept with an export
const k = make(), print = await R.partPrint(k), text = R.designText(k);
const exp = async (p, o) => { const pr = await R.partPrint(p), tx = R.designText(p); R.addExport(p, line({ partPrint: pr, ...o })); R.keepDesign(p, pr, tx, o?.at || line().at); return pr; };
await exp(k, { name: 'one.stl' }); await exp(k, { name: 'one.3mf', kind: '3mf' });
ok(Object.keys(k.exportDesigns).length === 1 && k.exportDesigns[print].text === text && k.exportDesigns[print].bytes === Buffer.byteLength(text), 'two files of one state: the design kept once');
ok(await R.partPrint(k) === print, 'the kept designs do not change the fingerprint');
k.keepExportDesigns = false;
ok(await R.partPrint(k) === print, 'nor does the setting');
k.features[1].depth = 8; const off = await exp(k, { name: 'off.stl' });
ok(!k.exportDesigns[off] && Object.keys(k.exportDesigns).length === 1 && R.designState(k, k.exportRecord.at(-1)) === '', 'setting off: none kept from then on, none removed');
const kb = P.readPart(P.toJSON(k));
ok(kb.keepExportDesigns === false && kb.exportDesigns[print].text === text, 'designs and the setting are kept in the part file');
delete k.keepExportDesigns;
const two2 = await exp(k, { name: 'two.stl', at: '2026-12-22T11:00:00.000Z' });
const list = R.keptDesigns(k);
ok(list.length === 2 && list[0].print === two2 && list[1].names.join() === 'one.stl,one.3mf', 'newest first, one entry per design naming its files');
const copy = R.designPart(list[1].text, k, 'Plate as exported');
ok(copy.features[1].depth === 6 && copy.name === 'Plate as exported' && copy.features[1].name === k.features[1].name && !copy.exportRecord && await R.partPrint(copy) === print, 'a copy is the part as it was, with the names the steps have');
ok(k.features[1].depth === 8, 'the part itself is not touched');
ok(!('exportDesigns' in JSON.parse(P.toJSON(P.newPart('X')))) && P.readPart(P.toJSON({ ...P.newPart('X'), exportDesigns: { [H('a')]: { text: 'x', bytes: 1, at: line().at } } })).exportDesigns === undefined, 'a design no line names is left out');
// limits
const big = P.newPart('B');
R.addExport(big, line({ partPrint: H('c') })); R.keepDesign(big, H('c'), 'x'.repeat(R.MAX_DESIGN_BYTES + 1), line().at);
ok(big.exportDesigns[H('c')].too === 'large' && !big.exportDesigns[H('c')].text && R.designState(big, big.exportRecord[0]) === 'large' && !R.keptDesigns(big).length, 'over 2 MB: not kept, its line says why');
ok(P.readPart(P.toJSON(big)).exportDesigns[H('c')].too === 'large', 'and after a reload');
const full = P.newPart('F'), hex = (i) => i.toString(16).padStart(64, '0');
for (let i = 0; i < 12; i++) { const at = `2026-12-22T10:${String(i).padStart(2, '0')}:00.000Z`; R.addExport(full, line({ partPrint: hex(i), at })); R.keepDesign(full, hex(i), 'y'.repeat(1900000), at); }
const states = full.exportRecord.map((l) => R.designState(full, l));
ok(states.join() === 'dropped,dropped,' + Array(10).fill('kept').join() && Object.values(full.exportDesigns).reduce((n, e) => n + (e.text?.length || 0), 0) <= R.MAX_DESIGNS_BYTES, 'under 20 MB in all, the oldest dropped first: ' + states.join());
// dropped with the last line that names it
const gone = P.newPart('G');
R.addExport(gone, line({ partPrint: H('d') })); R.keepDesign(gone, H('d'), 'old', line().at);
for (let i = 0; i < 199; i++) R.addExport(gone, line({ name: i + '.stl', partPrint: H('e') }));
ok(gone.exportDesigns?.[H('d')], 'still named: still kept');
R.addExport(gone, line({ partPrint: H('e') }));
ok(!gone.exportDesigns, 'its last line left the record: the design went with it');
// undo leaves the designs
const v = make(), h2 = new P.History();
h2.push(v, 'depth'); v.features[1].depth = 9;
h2.adopt(v, () => { R.addExport(v, line({ partPrint: H('f') })); R.keepDesign(v, H('f'), 'z'.repeat(1000), line().at); });
ok(h2.undoStack.length === 1 && h2.undoStack[0].bytes < 2000 && ![...h2.undoStack[0].redo.keys()].includes('k:exportDesigns'), 'a kept design is no part of an undo step');
h2.undo(v);
ok(v.features[1].depth === 6 && v.exportDesigns?.[H('f')] && v.exportRecord.length === 1, 'undo takes back the model change only');

// CSV
const csv = R.recordCsv([line({ name: '=1+1,"x".stl' })], ['Name', 'Kind', 'Date', 'Size (bytes)', 'Fingerprint']);
ok(csv.startsWith('\ufeffName,Kind,Date,Size (bytes),Fingerprint\r\n') && csv.endsWith('\r\n') && csv.split('\r\n').length === 3, 'byte order mark, head, one line, CRLF');
ok(csv.includes('"\'=1+1,""x"".stl",stl,'), 'a leading = is quoted as text: ' + csv);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
