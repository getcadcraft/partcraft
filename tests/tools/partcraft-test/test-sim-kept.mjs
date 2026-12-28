#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sim-kept.mjs — MW.1763: the kept study results (sim-kept.js): the file reader's limits, a full list refuses, the compare
 * table with differences, the part file round trip and undo leaving the list alone, the comparison page.
 *   node tools/partcraft-test/test-sim-kept.mjs
 */
import fs from 'node:fs';
import './fixtures.mjs';
import { partModules, PartSession } from '../cli/headless/part.mjs';

const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url).href;
const m = await partModules();
const I = await import(DEV + 'i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL(DEV + 'lang/en.json'), 'utf8')) });
const K = await import(DEV + 'sim-kept.js');
const R = await import(DEV + 'sim-report.js');
const U = await import(DEV + 'sim-report-ui.js');

let n = 0, bad = 0;
const ok = (c, what, extra) => { n++; if (!c) { bad++; console.log('  FAIL ' + what + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); } };

const pic = 'data:image/jpeg;base64,' + 'A'.repeat(1000);
const item = (name, vm, more = {}) => ({ name, when: '2026-12-26T00:00:00Z', kind: 'static', words: 'w', nums: [{ id: 'maxVm', v: vm, unit: 'MPa' }, { id: 'minSafety', v: 276 / vm, unit: '' }], picture: pic, shows: 'stress', ...more });

let list = [];
for (let i = 0; i < 12; i++) { const r = K.addKept(list, item('r' + i, 10 + i)); list = r.list; }
ok(list.length === 12 && new Set(list.map((k) => k.id)).size === 12, 'twelve kept, each with its own id');
const full = K.addKept(list, item('one more', 1));
ok(full.error === 'full' && list.length === 12 && list[0].name === 'r0', 'a thirteenth is refused and the oldest stays');
ok(K.addKept([], item('   ', 1)).error === 'name', 'a result needs a name');
ok(K.addKept([], item('big', 1, { picture: 'data:image/jpeg;base64,' + 'A'.repeat(30000) })).list[0].picture === '', 'a picture over the cap is left out');
ok(K.addKept([], item('png', 1, { picture: 'data:image/png;base64,AAAA' })).list[0].picture === '', 'only a JPEG is kept');
ok(K.cleanKept('x').length === 0 && K.cleanKept([null, 5, { id: 'k1' }, { ...item('a', 1), id: 'k1' }, { ...item('b', 1), id: 'k1' }, { ...item('c', 1), id: 'k2', kind: 'evil' }]).length === 1, 'the reader drops broken, duplicate and unknown entries');
ok(K.cleanKept([{ ...item('a'.repeat(99), 1), id: 'k1', words: 'w'.repeat(5000), nums: [{ id: 'maxVm', v: Infinity }, { id: '<x>', v: 1 }] }])[0].nums.length === 0, 'numbers that are not numbers go');
ok(K.cleanKept([{ ...item('a'.repeat(99), 1), id: 'k1', words: 'w'.repeat(5000) }]).every((k) => k.name.length === 60 && k.words.length === 900), 'long texts are cut');

const cols = [{ ...item('3 mm', 100), id: 'k1' }, { ...item('5 mm', 60), id: 'k2' }, { ...item('now', 50), id: 'now' }, { ...item('m', 1, { kind: 'modal', nums: [{ id: 'freq', n: 1, v: 100, unit: 'Hz' }] }), id: 'k3' }];
const tb = K.compareTables(cols);
ok(tb.length === 2 && tb[0].kind === 'static' && tb[0].columns.length === 3 && tb[1].kind === 'modal', 'one table per kind');
ok(tb[0].rows[0].cells[0].diff === null && tb[0].rows[0].cells[1].diff === -40 && tb[0].rows[0].cells[1].pct === -40 && tb[0].rows[0].cells[2].pct === -50, 'difference and percent against the first', tb[0].rows[0]);
const tb2 = K.compareTables(cols, 'k2');
ok(tb2[0].base === 1 && tb2[0].rows[0].cells[0].diff === 40 && Math.abs(tb2[0].rows[0].cells[0].pct - 66.6667) < 0.01, 'another base column');
const words = U.wordTables(cols, null);
ok(words[0].rows[0].name === 'Highest von Mises stress' && words[0].rows[0].cells[1].diff === '-40 MPa (-40 %)', 'the cells in words', words[0].rows[0]);
const page = R.comparisonHtml({ partName: 'P<', date: 'd', tables: words, pictures: [{ src: pic, caption: '3 mm: stress' }] });
ok(page.includes('P&lt;') && page.includes('-40 MPa (-40 %)') && page.includes('its own color scale') && /<img /.test(page) && !/<script/i.test(page), 'the comparison page');

// the part file keeps them; undo and redo leave them alone
const s = new PartSession(m.P.newPart('T'), m);
s.hist.push(s.part, 'one'); s.part.name = 'Two';
s.hist.adopt(s.part, () => { s.part.simKept = list.slice(0, 2); });
const before = s.hist.undoStack.length;
s.hist.push(s.part, 'three'); s.part.name = 'Three';
const u1 = s.hist.undo(s.part), u2 = s.hist.undo(s.part);
ok(u1 && u2 && s.part.simKept?.length === 2 && before === 1, 'undo keeps the kept results, and keeping made no step', { before });
const steps = s.hist.undoStack.concat(s.hist.redoStack);
ok(!JSON.stringify(steps.map((x) => [[...x.undo], [...x.redo]])).includes('A'.repeat(200)), 'no picture in the undo history');
const back = m.P.readPart(JSON.parse(m.P.toJSON(s.part)));
ok(back.simKept?.length === 2 && back.simKept[0].picture === pic && back.simKept[1].name === 'r1', 'saved and opened again, both are there');
delete s.part.simKept;
ok(!m.P.toJSON(s.part).includes('simKept'), 'a part with none has no key');

console.log(`${n - bad} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
