#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-params-unused.mjs — the parameters nothing uses (0.16 MW.1245; params-unused.js): each kind of use keeps a parameter
 * out of the list, measured / shared / noted ones are offered apart, the chain case, nothing unused.
 *   node tools/partcraft-test/test-params-unused.mjs [--verbose]    (or runParamsUnusedTests() from bin/test-partcraft.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

export async function runParamsUnusedTests({ ok, section }) {
  const I18N = await import(DEV + 'i18n.js');
  I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
  const F = await import(path.join(HERE, 'fixtures.mjs'));
  const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), PP = await import(DEV + 'params-part.js');
  const U = await import(DEV + 'params-uses.js'), X = await import(DEV + 'params-unused.js');

  const part = P.newPart('Unused');
  const b = F.blockSketch(100, 50);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b.sk });
  const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 20 });
  const dimKey = [...PP.partAdapter.targets(part).keys()].find((k) => k.startsWith(s1.id + '.'));
  const base = () => ({ vars: [{ name: 'a', expr: '1' }], links: [] });
  const fresh = () => { part.params = base(); delete part.configs; delete part.studies; delete part.drawing; delete part.props; delete part.rules; delete part.picParams; delete part.paramSweep; delete part.notes; delete part.features[1].buildWhen; };
  const none = () => X.unusedNames(part).join() === '';

  section('each kind of use keeps a parameter out');
  fresh(); ok(X.unusedNames(part).join() === 'a', 'nothing uses it');
  const kinds = {
    'a feature field': () => { part.params.links = [{ target: e1.id + '.depth', expr: 'a' }]; },
    'a sketch dimension': () => { part.params.links = [{ target: dimKey, expr: 'a * 2' }]; },
    'a configuration': () => { part.configs = { rows: [{ name: 'S', values: { a: 2 } }], active: null }; },
    'a script': () => { part.studies = { script: { v: 1, active: 0, scripts: [{ name: 's.craft', lang: 'craft', text: "x = param('a')" }] } }; },
    'a Build when condition': () => { part.features[1].buildWhen = 'a > 0'; },
    'a word link': () => { part.params.vars[0] = { name: 'a', expr: 'hi', kind: 'word', text: 'hi' }; part.params.wlinks = [{ target: 'x.text', name: 'a' }]; },
    'a configuration rule': () => { part.rules = [{ id: 'r1', when: 'a > 5', then: 'refuse', message: 'm' }]; },
    'the target of a rule': () => { part.rules = [{ id: 'r1', when: '1', then: 'set', target: 'a', value: '2' }]; },
    'a drawing text': () => { part.drawing = { items: [{ kind: 'note', text: 'Wall {param:a} mm' }] }; },
    'a drawing table column': () => { part.drawing = { sheets: [{ items: [{ kind: 'table', cfg: { cols: ['a'] } }] }] }; },
    'a worked-out property': () => { part.props = { fields: [{ name: 'Label', kind: 'formula', value: 'W{a * 2}' }] }; },
    'a picture parameter': () => { part.picParams = [{ name: 'logo', items: [], chosen: 0, follow: 'a + 1' }]; },
    'the design study': () => { part.studies = { design: { source: { kind: 'parameters', params: [{ name: 'a', from: 1, to: 2 }] } } }; },
    'the parameter sweep': () => { part.paramSweep = { specs: [{ name: 'a' }] }; },
  };
  for (const [what, set] of Object.entries(kinds)) { fresh(); set(); ok(none(), what); ok(U.usesCount(U.paramUses(part).get('a')) > 0, what + ': the row line counts it'); }
  fresh(); part.params.vars.push({ name: 'b', expr: 'a + 1' }); ok(X.unusedNames(part).join() === 'b', "another parameter's formula");
  fresh(); part.drawing = { items: [{ text: '{param:other} {a}' }] }; ok(X.unusedNames(part).join() === 'a', 'a drawing naming another, or bare braces, is no use');

  section('perhaps wanted');
  const maybe = () => X.optionalNames(part).map((x) => x.name + ':' + x.why).join();
  fresh(); part.params.vars[0].measure = { kind: 'distance' }; ok(none() && maybe() === 'a:measured', 'measured');
  fresh(); part.params.shared = { name: 'f', id: 'f', vars: [{ name: 'a', expr: '2' }] }; ok(none() && maybe() === 'a:shared', 'also in the shared file');
  fresh(); part.params = { vars: [], links: [], shared: { name: 'f', id: 'f', vars: [{ name: 'z', expr: '2' }] } }; ok(none() && maybe() === '', "the shared file's own names are never listed");
  fresh(); part.notes = [{ id: 'n', on: { kind: 'param', ref: { name: 'a' } } }]; ok(none() && maybe() === 'a:note', 'with a note');

  section('the chain');
  fresh(); part.params = { vars: [{ name: 'w', expr: '40' }, { name: 'h', expr: 'w / 2' }, { name: 't', expr: '3' }, { name: 'c', expr: '7' }, { name: 'p', expr: 'c * 2' }, { name: 'q', expr: 'w' }], links: [{ target: e1.id + '.depth', expr: 'h' }, { target: dimKey, expr: 't' }] };
  const n = X.unusedNames(part);
  ok(n.join() === 'p,q', 'two unused: ' + n);
  ok(X.onlyUsedByUnused(part, n).join() === 'c', 'c is used only by these; w has another use');
  ok(X.onlyUsedByUnused(part, ['q']).join() === '', 'c is not mentioned when its user stays');
  fresh(); part.params.links = [{ target: e1.id + '.depth', expr: 'a' }]; ok(none() && X.optionalNames(part).length === 0, 'nothing unused');
  fresh(); part.params = { vars: [], links: [] }; ok(none(), 'no parameters');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let pass = 0, fail = 0;
  const verbose = process.argv.includes('--verbose');
  await runParamsUnusedTests({ ok: (c, m) => { if (c) { pass++; if (verbose) console.log('  ok ' + m); } else { fail++; console.log('  FAIL ' + m); } }, section: (s) => { if (verbose) console.log('\n== ' + s); } });
  console.log(`test-params-unused: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
