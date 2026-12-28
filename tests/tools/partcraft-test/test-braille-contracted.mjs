#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-braille-contracted.mjs — MW.1355: the Contracted braille add-on's translator (liblouis inside the add-on) in Node, against cells
 * from the published Unified English Braille rules: whole-word and letter contractions, capitals, numbers, punctuation.
 *   node tools/partcraft-test/test-braille-contracted.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ADDON = path.join(REPO, 'public_html/assets/apps/partcraft/dev/addons/braille-contracted/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };

const { createTranslator, TABLES } = await import(ADDON + 'translate.js');
const strings = JSON.parse(fs.readFileSync(ADDON + 'lang/en.json', 'utf8'));
let loads = 0;
const translate = createTranslator({
  loadLibrary: async () => { loads++; return (await import(ADDON + 'lib/liblouis.js')).default; },
  readTable: async (n) => new Uint8Array(fs.readFileSync(ADDON + 'lib/tables/' + n)),
  t: (k, v = {}) => strings[k].replace(/\{(\w+)\}/g, (m, n) => v[n] ?? m),
});
const spell = async (text) => { const r = await translate(text); return r.ok ? r.cells.map((l) => l.map((c) => c.join('') || '_').join(' ')).join(' / ') : 'refused: ' + r.why; };

ok(loads === 0, 'nothing is loaded before the first text');
// every table an included table names is in the folder and in the list
for (const n of TABLES) for (const m of fs.readFileSync(ADDON + 'lib/tables/' + n, 'utf8').matchAll(/^\s*include\s+(\S+)/gm)) ok(TABLES.includes(m[1]), `${n} includes ${m[1]}`);
ok(fs.readdirSync(ADDON + 'lib/tables').sort().join() === [...TABLES].sort().join(), 'only the Grade 2 tables are carried');

const cases = {
  the: '2346', and: '12346', for: '123456', of: '12356', with: '23456',
  knowledge: '13', people: '1234', but: '12', can: '14', do: '145', from: '124', have: '125', it: '1346', you: '13456', child: '16',
  this: '1456', which: '156', friend: '124 1235', braille: '12 1235 123', sing: '234 346',
  'the knowledge of people': '2346 _ 13 _ 12356 _ 1234',
  The: '6 2346', THE: '6 6 2346',
  123: '3456 1 12 14',
  '3.5': '3456 14 256 15',
  'cat.': '14 1 2345 256',
  'Hello, world!': '6 125 15 123 123 135 2 _ 456 2456 235',
  'Room 12': '6 1235 135 135 134 _ 3456 1 12',
  'the\nand': '2346 / 12346',
  'the\n\nand': '2346 /  / 12346',
};
for (const [text, want] of Object.entries(cases)) { const got = await spell(text); ok(got === want, `${JSON.stringify(text)}: ${got}${got === want ? '' : ' (wanted ' + want + ')'}`); }
ok(loads === 1, 'loaded once');
{
  const r = await translate('');
  ok(r.ok && r.cells.length === 1 && r.cells[0].length === 0, 'an empty string is one empty line');
  const long = 'the knowledge of people and children. '.repeat(14).slice(0, 500);
  const l = await translate(long), n = l.ok ? l.cells[0].length : 0;
  ok(long.length === 500 && l.ok && n > 150 && n < 400, `500 characters give ${n} cells`);
  ok(l.ok && l.cells[0].every((c) => c.length <= 6 && c.every((d, i) => d >= 1 && d <= 6 && (!i || d > c[i - 1]))), 'every cell is a list of dots 1 to 6');
  const bad = await translate('ab 😀');
  ok(!bad.ok && bad.why.includes('😀'), 'a character with no cell is refused by name: ' + bad.why);
  ok((await spell('the')) === '2346', 'still works after a refusal');
}
{
  const broken = createTranslator({ loadLibrary: async () => { throw new Error('offline'); }, readTable: async () => new Uint8Array(), t: (k) => strings[k] });
  const warn = console.warn; console.warn = () => {};
  const r = await broken('the'); console.warn = warn;
  ok(!r.ok && r.why === strings['err.load'], 'a failed load is a sentence, not a crash');
}
console.log(`test-braille-contracted: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
