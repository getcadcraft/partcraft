#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-pattern-gap.mjs — MW.1575: the gap form of a linear pattern through its words: the chain line, the script written from a
 * part, part.pattern of the TypeScript script, and a part whose box is off. The maths is in test-pattern-extent.mjs, the screen
 * in browser-pattern-gap.mjs.   node tools/partcraft-test/test-pattern-gap.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const SC = await import(DEV + 'script.js'), P = await import(DEV + 'part.js');
const { createPartGather } = await import(DEV + 'cs-ts-part.js');

const lp = (part) => part.features.find((f) => f.type === 'lpattern');
for (const [text, gap] of [['box 80 20 5 | cut (cylinder 5 20) | row 4 gap 2 x', true], ['box 80 20 5 | cut (cylinder 5 20) | row 4 gap 0', true], ['box 80 20 5 | cut (cylinder 5 20) | row 4 15 x', false]]) {
  const made = SC.scriptToPart(text + '\n');
  const f = lp(made.part);
  ok(f && f.count === 4 && (f.spacingIs === 'gap') === gap, 'chain ' + text + ': ' + JSON.stringify(f));
  const back = SC.partToScript(made.part, { chain: true }).text;
  ok(gap ? /row 4 gap \d/.test(back) : /row 4 15/.test(back), 'writes the chain back: ' + back.split('\n').filter((l) => /row/.test(l)));
  const full = SC.partToScript(made.part).text;
  ok(/spacingIs gap/.test(full) === gap, 'Save as script writes spacingIs: ' + gap);
  const again = lp(SC.scriptToPart(full).part);
  ok(again.spacingIs === f.spacingIs && again.spacing === f.spacing && again.count === f.count, 'and reads it back');
  ok((JSON.parse(P.toJSON(made.part)).version === 221) === gap && (gap || JSON.parse(P.toJSON(made.part)).version < 221), 'file version ' + JSON.parse(P.toJSON(made.part)).version);
}
let threw = null;
try { SC.scriptToPart('box 80 20 5 | cut (cylinder 5 20) | row 4 gap -2 x\n'); } catch (e) { threw = e; }
ok(threw, 'a negative gap in the chain line is refused');

const pattern = (o) => { const g = createPartGather({ fn: (n, impl) => impl, dict: () => ({}), fail: (code) => { throw new Error(code); }, line: () => 1 }); const sk = g.table.sketch('top'); g.table.pattern(sk, Object.assign(Object.create(null), o)); return g.records.at(-1).args.inputs; };
try {
  let a = pattern({ count: 4, gap: 2, dir: 'x' });
  ok(a.spacingIs === 'gap' && a.spacing === 2 && !a.reverse, 'part.pattern gap: ' + JSON.stringify(a));
  a = pattern({ count: 3, gap: 2, dir: 'x', count2: 2, dir2: 'z', gap2: 3 });
  ok(a.spacingIs === 'gap' && a.spacing2 === 3 && a.count2 === 2 && a.dir2 === 'z', 'part.pattern grid: ' + JSON.stringify(a));
  for (const [o, code] of [[{ count: 3, gap: -1, dir: 'x' }, 'part_gap_negative'], [{ count: 3, gap: 1, spacing: 2, dir: 'x' }, 'part_gap'], [{ count: 3, gap2: 1, dir: 'x' }, 'part_gap']]) {
    let c = ''; try { pattern(o); } catch (e) { c = e.message; }
    ok(c === code, JSON.stringify(o) + ' refused: ' + c);
  }
} catch (e) { ok(false, 'script: ' + e.message); }

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
