#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-drawing-pat.mjs — ORS4.42: a pattern from a .pat file on a drawing hatch: read, kept, drawn in sheet millimetres. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const { parsePat } = await import(DEV + 'draftkit/patfile.js');
const I = await import(DEV + 'drawing-items.js'), D = await import(DEV + 'drawing-items-draw.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const p = parsePat('*SHOPLINES, level lines 4 mm apart\n0, 0,0, 0,4\n').patterns[0];
ok(p?.name === 'SHOPLINES' && p.lines.length === 1, 'a .pat file is read');
const lines = I.readPatDef(p.lines);
ok(!!lines && I.readPatDef([{ angle: 0, x: 0, y: 0, dx: 0, dy: 0, dashes: [] }]) === null && I.readPatDef('x') === null, 'a sound pattern is kept, a broken one refused');
const square = [[0, 0, 40, 0, 40, 20, 0, 20]];
const loops = [[[0, 0], [40, 0], [40, 20], [0, 20]]];
let segs = D.hatchSegs(loops, 'SHOPLINES', 1, 0, lines);
if (!segs || !segs.length) segs = D.hatchSegs(square, 'SHOPLINES', 1, 0, lines);
ok(!!segs && segs.every((s) => Math.abs(s[1] - s[3]) < 1e-9), 'its lines are level');
const ys = [...new Set((segs || []).map((s) => +s[1].toFixed(6)))].sort((a, b) => a - b);
ok(ys.length >= 4 && ys.every((y, i) => !i || Math.abs(y - ys[i - 1] - 4) < 1e-6), 'and 4 mm apart: ' + ys.join(' '));
const two = D.hatchSegs(square, 'SHOPLINES', 2, 0, lines) || D.hatchSegs(loops, 'SHOPLINES', 2, 0, lines);
ok(!!two && two.length < (segs || []).length, 'the scale applies');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
