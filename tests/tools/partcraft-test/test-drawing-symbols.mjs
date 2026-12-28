#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-drawing-symbols.mjs — ORS4.42: own drawn symbols: kept by name, replaced, placed as copies, deleted. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const SY = await import(DEV + 'drawing-symbols.js'), I = await import(DEV + 'drawing-items.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
const d = { section: null, detail: null, notes: [], sheet: 'a3' };
const id = I.addItem(d, { kind: 'sketch', sheet: 's1', shape: 'poly', pen: 'thin', ends: 'none', pts: [[10, 10], [30, 10], [20, 30]], closed: true });
const clip = I.copyObjects(d, [id]);
ok(SY.saveSymbol('  ', clip, store) === 'name' && SY.saveSymbol('Tri', { items: [], notes: [] }, store) === 'empty', 'a name and something to keep are needed');
ok(SY.saveSymbol('Tri', clip, store) === null && SY.loadSymbols(store).length === 1, 'kept');
ok(SY.saveSymbol('Tri', clip, store) === null && SY.loadSymbols(store).length === 1, 'the same name replaces');
const other = { section: null, detail: null, notes: [] };
const made = I.pasteObjects(other, SY.loadSymbols(store)[0].clip, { shift: [0, 0] });
ok(made.length === 1 && other.items[0].pts.length === 3, 'placed on another drawing as a copy');
mem.set(SY.SYMBOL_KEY, JSON.stringify([{ name: 'bad', clip: { items: [{ kind: 'nothing' }] } }]));
ok(SY.loadSymbols(store).length === 0, 'a broken entry is left out');
SY.saveSymbol('Tri', clip, store); SY.deleteSymbol('Tri', store);
ok(SY.loadSymbols(store).length === 0, 'deleted');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
