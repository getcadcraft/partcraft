#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-drawing-set.mjs — ORS4.42: several drawings of one part: add, open, rename, delete, saved and reopened. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const SET = await import(DEV + 'drawing-set.js'), P = await import(DEV + 'part.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
const blank = (sheet) => ({ section: null, detail: null, notes: [], ...(sheet ? { sheet } : {}) });

const part = P.newPart('Block');
part.drawing = blank('a4');
ok(SET.drawingList(part, 'Drawing').length === 1 && P.fileVersion(part) < P.VERSION, 'one drawing: nothing new in the file');
ok(SET.addDrawing(part, 'Drawing', '', blank('a2')), 'a second drawing is added');
ok(part.drawing.sheet === 'a2' && SET.drawingList(part, 'Drawing').map((e) => e.name).join() === 'Drawing,Drawing 2', 'and shown, with a free name');
ok(SET.renameDrawing(part, 'Drawing', '  Shop   copy ') && SET.drawingList(part, 'Drawing')[1].name === 'Shop copy', 'renamed');
ok(SET.openDrawing(part, 0) && part.drawing.sheet === 'a4', 'the first opens with its own settings');
ok(P.fileVersion(part) === 173, 'two drawings need file version 173');
const back = P.readPart(JSON.parse(P.toJSON(part)));
ok(back.drawingSet.list.length === 2 && back.drawing.sheet === 'a4', 'saved and reopened');
ok(SET.openDrawing(back, 1) && back.drawing.sheet === 'a2', 'the other is in the file');
ok(SET.removeDrawing(back) && back.drawing.sheet === 'a4' && back.drawingSet.list.length === 1, 'deleting shows the one before');
ok(!SET.removeDrawing(back), 'the last one is not deleted');
let bad = false;
try { P.readPart({ ...JSON.parse(P.toJSON(part)), drawingSet: { at: 5, list: [{ name: 'x' }] } }); } catch { bad = true; }
ok(bad, 'a broken list is refused');
const h = new P.History(), p2 = P.newPart('Undo');
p2.drawing = blank('a4');
h.push(p2, 'new'); SET.addDrawing(p2, 'Drawing', '', blank('a2'));
h.undo(p2);
ok(!p2.drawingSet && p2.drawing.sheet === 'a4', 'one Undo takes the new drawing back');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
