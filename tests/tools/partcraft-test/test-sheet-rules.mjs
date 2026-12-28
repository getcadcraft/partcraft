#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-sheet-rules.mjs — ORS4.30: a person's own sheet rules (sheet-rules.js) and what a part keeps of them.
 *   node tools/partcraft-test/test-sheet-rules.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const R = await import(DEV + 'sheet-rules.js'), S = await import(DEV + 'sheetmetal.js'), P = await import(DEV + 'part.js');
const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
ok(R.loadRules(store, S.cleanTable).length === 0, 'the list starts empty');
const table = { kind: 'allowance', rows: [[1.5, 2, 90, 4.1]] };
let res = R.saveRule(store, { name: ' Shop  steel ', material: 'Mild steel', t: 1.5, r: 2, k: 0.4, table, relief: 'slit', reliefWidth: 1 }, S.cleanTable);
ok(res.ok && res.list.length === 1 && res.list[0].name === 'Shop steel', 'saved, name tidied');
ok(!R.saveRule(store, { name: '', t: 1, r: 1, k: 0.4 }, S.cleanTable).ok, 'no name refused');
ok(!R.saveRule(store, { name: 'x', t: -1, r: 1, k: 0.4 }, S.cleanTable).ok, 'bad thickness refused');
res = R.saveRule(store, { name: 'Shop steel', material: 'Mild steel', t: 2, r: 2, k: 0.42 }, S.cleanTable);
ok(res.ok && res.list.length === 1 && res.list[0].t === 2, 'the same name replaces');
const part = P.newPart('S');
const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' } });
const base = P.addFeature(part, 'sheetbase', { sketch: sk.id });
R.applyRule(base, { name: 'Shop steel', material: 'Mild steel', t: 1.5, r: 3, k: 0.4, table, relief: 'slit', reliefWidth: 1 });
ok(base.t === 1.5 && base.r === 3 && base.table.rows.length === 1 && base.rule.relief === 'slit', 'the rule fills the base flange');
const back = P.readPart(JSON.parse(P.toJSON(part))).features.find((f) => f.type === 'sheetbase');
ok(back.rule?.name === 'Shop steel' && back.rule.material === 'Mild steel' && back.t === 1.5, 'the file keeps the rule name and figures');
const conv = { type: 'sheetconvert', t: undefined, r: 2, k: 0.44 };
R.applyRule(conv, { name: 'a', t: 9, r: 1, k: 0.3 });
ok(conv.t === undefined && conv.r === 1 && !conv.table, 'a converted solid keeps its own thickness');
ok(R.removeRule(store, 'Shop steel', S.cleanTable).length === 0, 'removed');
mem.set(R.STORE_KEY, '{broken'); ok(R.loadRules(store, S.cleanTable).length === 0, 'a damaged list reads as empty');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
