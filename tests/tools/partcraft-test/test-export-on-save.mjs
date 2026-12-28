#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-export-on-save.mjs: MW.590 Export on every save: the file form round trip, the name pattern, a failing exporter does not stop the rest. node tools/partcraft-test/test-export-on-save.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
(await import(DEV + '/i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + '/lang/en.json', 'utf8')) });
const E = await import(DEV + '/export-on-save.js'), P = await import(DEV + '/part.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };

// the setting: cleaned, formats once each in order, a pattern with no {name} falls back
const c = E.cleanExportOnSave({ on: true, formats: ['pdf', 'step', 'step', 'x', 'dxf'], pattern: 'a/b' });
ok(c.on && c.formats.join() === 'step,pdf,dxf' && c.pattern === '{name}', 'clean: order, no repeats, unknown dropped, bad pattern -> {name}: ' + JSON.stringify(c));
ok(E.cleanExportOnSave({ on: true, formats: [] }).on === false, 'on with no format is off');
ok(E.cleanExportOnSave(null) === null && E.cleanExportOnSave([]) === null, 'not an object -> null');

// the name pattern
ok(E.fileNameFor('{name}', { name: 'Bracket' }, 'step') === 'Bracket.step', 'name only');
ok(E.fileNameFor('{name}-{sheet}', { name: 'Bracket', sheet: 'Sheet1' }, 'pdf') === 'Bracket-Sheet1.pdf', 'name and sheet');
ok(E.fileNameFor('{name}-{sheet}', { name: 'Bracket' }, 'stl') === 'Bracket.stl', 'empty sheet leaves no dangling dash');
ok(!/[\\/:]/.test(E.fileNameFor('{name}', { name: 'a/b:c\\d' }, 'step')), 'no path characters from the part name');

// the file form: round trip, version 54 only when on
const base = P.newPart('Block');
ok(!('exportOnSave' in JSON.parse(P.toJSON(base))) && JSON.parse(P.toJSON(base)).version < 54, 'unset: nothing written, version below 54');
const withIt = P.newPart('Block'); withIt.exportOnSave = { on: true, formats: ['step', 'pdf'], pattern: '{name}-{sheet}' };
const text = P.toJSON(withIt), j = JSON.parse(text);
ok(j.version === 54 && P.VERSION >= 54 && j.exportOnSave.formats.join() === 'step,pdf', 'on: version 54 and the setting in the file');
const back = P.readPart(text);
ok(back.exportOnSave && back.exportOnSave.on && back.exportOnSave.pattern === '{name}-{sheet}' && P.toJSON(back) === text, 'reopen: the same setting, same bytes');
const off = JSON.parse(text); off.exportOnSave.on = false;
ok(!P.readPart(JSON.stringify(off)).exportOnSave, 'a file with it off opens with none');
const junk = JSON.parse(text); junk.exportOnSave = 'x';
ok(!P.readPart(JSON.stringify(junk)).exportOnSave, 'a damaged setting is left out, the part opens');
let refused = false; try { const n = JSON.parse(text); n.version = P.VERSION + 1; P.readPart(JSON.stringify(n)); } catch { refused = true; }
ok(refused, 'a newer file is refused by its version');

// a failing exporter does not stop the others; the run never throws
const wrote = [];
const res = await E.runExportOnSave({ on: true, formats: ['step', 'stl', 'pdf', 'dxf'], pattern: '{name}-{sheet}' }, {
  name: 'Block',
  produce: async (f) => { if (f === 'stl') throw new Error('mesh broke'); if (f === 'dxf') return null; return { bytes: new Uint8Array([1, 2, 3]), sheet: f === 'pdf' ? 'Sheet1' : '' }; },
  write: async (file, bytes) => { if (/pdf$/.test(file)) throw new Error('disk full'); wrote.push(file + ':' + bytes.length); },
});
ok(wrote.join() === 'Block.step:3', 'only the step was written: ' + wrote);
ok(res.wrote === 1 && res.failed === 3 && res.files.find((f) => f.format === 'stl').error === 'mesh broke' && res.files.find((f) => f.format === 'pdf').error === 'disk full', 'each failure says why: ' + JSON.stringify(res.files));
ok((await E.runExportOnSave({ on: false, formats: ['step'] }, { produce: () => { throw new Error('no'); }, write: () => {} })).files.length === 0, 'off: nothing runs');
// ---- MW.1175: DWG, When, Write now
const c2 = E.cleanExportOnSave({ on: true, formats: ['dwg', 'dxf'], pattern: '{name}', when: 'released' });
ok(c2.formats.join() === 'dxf,dwg' && c2.when === 'released' && E.cleanExportOnSave(c2).when === 'released', 'DWG after DXF, When kept');
ok(!('when' in E.cleanExportOnSave({ on: true, formats: ['step'], when: 'save' })) && !('when' in E.cleanExportOnSave({ on: true, formats: ['step'], when: 'x' })), 'every save and unknown: not written');
ok(JSON.stringify(j.exportOnSave) === '{"on":true,"formats":["step","pdf"],"pattern":"{name}-{sheet}"}' && j.version === 54, "a file of today keeps exactly today's three keys and version");
const w = P.newPart('Block'); w.exportOnSave = { on: true, formats: ['dwg'], pattern: '{name}', when: 'status' };
const wt = P.toJSON(w);
ok(P.readPart(wt).exportOnSave.when === 'status' && P.toJSON(P.readPart(wt)) === wt && JSON.parse(wt).version === 54, 'DWG and When come back after reopen, no new file version');

// due: every pair of statuses, each When
const states = [null, { key: 'work' }, { key: 'review' }, { key: 'released' }, { key: 'obsolete' }, { key: 'own', text: 'A' }, { key: 'own', text: 'B' }];
const id = (s) => (s ? s.key + (s.text || '') : '');
let wrong = 0;
for (const a of states) for (const b of states) for (const when of E.WHEN) {
  const want = when === 'save' ? true : when === 'status' ? id(a) !== id(b) : b?.key === 'released' && a?.key !== 'released';
  if (E.dueNow({ on: true, formats: ['step'], when }, { statusBefore: a, statusNow: b }).due !== want) wrong++;
}
ok(wrong === 0, 'dueNow for every pair and When: ' + wrong + ' wrong');
const dr = (key) => (key ? { status: { key, date: '2026-01-01' } } : {});
const two = (at, a, b) => ({ drawing: dr(at === 0 ? a : b), drawingSet: { at, list: [{ name: 'D1', ...(at === 0 ? {} : { drawing: dr(a) }) }, { name: 'D2', ...(at === 1 ? {} : { drawing: dr(b) }) }] } });
const st = E.statusSnapshot, cfgR = { on: true, formats: ['step'], when: 'status' };
ok(!E.dueNow(cfgR, { statusBefore: st(two(0, 'released', 'work')), statusNow: st(two(1, 'released', 'work')) }).due, 'showing another drawing is no change of status');
ok(E.dueNow(cfgR, { statusBefore: st(two(0, 'released', 'work')), statusNow: st(two(1, 'released', 'review')) }).due, 'a change on the second drawing is');
ok(!E.dueNow(cfgR, { statusBefore: st({ drawing: dr('work') }), statusNow: st(two(1, 'work', '')) }).due, 'a new drawing with no status is not');

// DWG names for two sheets; a pattern with no {sheet} still keeps them apart
for (const [pattern, want] of [['{name}', 'Block-Sheet1.dwg,Block-Sheet2.dwg'], ['{name}_{sheet}', 'Block_Sheet1.dwg,Block_Sheet2.dwg'], ['{sheet} {name}', 'Sheet1 Block.dwg,Sheet2 Block.dwg']]) {
  const got = [];
  await E.runExportOnSave({ on: true, formats: ['dwg'], pattern }, { name: 'Block', produce: async () => ['Sheet1', 'Sheet2'].map((sheet) => ({ bytes: new Uint8Array([1]), sheet, perSheet: true })), write: async (f) => { got.push(f); } });
  ok(got.join() === want, pattern + ': ' + got);
}
const same = [];
await E.runExportOnSave({ on: true, formats: ['dwg'] }, { name: 'B', produce: async () => [1, 2].map(() => ({ bytes: new Uint8Array([1]), sheet: 'Top', perSheet: true })), write: async (f) => { same.push(f); } });
ok(same.join() === 'B-Top.dwg,B-Top (2).dwg', 'two sheets of one name: ' + same);
// Write now with the setting off
const offCfg = { on: false, formats: ['step'] }, io = { produce: async () => ({ bytes: new Uint8Array([1]) }), write: async () => {} };
ok((await E.runExportOnSave(offCfg, io)).wrote === 0 && (await E.runExportOnSave(offCfg, { ...io, force: true })).wrote === 1, 'force writes with the setting off');
// MW.1511: an assembly file keeps the same setting (version 38 while it is on)
{
  const A = await import(DEV + '/assembly.js');
  const asm = A.newAssembly('Rig');
  A.insertPart(asm, P.newPart('Block'));
  ok(JSON.parse(A.toJSON(asm)).version < 38, 'assembly with no rules: version as before');
  asm.exportOnSave = { on: true, formats: ['stl', 'x'], pattern: '{name}' };
  const back = A.readAssembly(A.toJSON(asm));
  ok(back.exportOnSave.formats.join() === 'stl' && back.version === 38, 'assembly: rules cleaned and kept, version 38');
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
