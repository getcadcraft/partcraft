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

  await otherPlaces({ ok, section, P, F, U, X });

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

/**
 * The other places a part file keeps a parameter's name, each made by the module that writes it: a parameter named only there
 * is in use, so "Delete unused…" leaves it.
 */
async function otherPlaces({ ok, section, P, F, U, X }) {
  const EX = await import(DEV + 'expect.js'), CF = await import(DEV + 'configs.js'), DS = await import(DEV + 'drawing-set.js');
  const ST = await import(DEV + 'study/study.js'), SF = await import(DEV + 'script-feature.js'), SC = await import(DEV + 'script.js');
  const FM = await import(DEV + 'param-form.js'), WP = await import(DEV + 'web-page-keep.js');
  const CT = await import(DEV + 'code-template.js'), CP = await import(DEV + 'code-part.js');
  const CALC = await import(path.join(REPO, 'public_html/assets/js/calc.js'));

  const block = () => {
    const part = P.newPart('Places');
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: F.blockSketch(100, 50).sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth: 20 });
    part.params = { vars: [{ name: 'a', expr: '1' }], links: [] };
    return part;
  };
  const word = (part) => { part.params.vars[0] = { name: 'a', expr: '0', kind: 'word', text: 'oak' }; };
  const expects = (part, list) => { part.expects = EX.cleanExpects(list).list; };
  const sheet = (part, expr, drive) => {
    const c = CALC.createCalcs({});
    c.addSheet({ id: 's' });
    c.setRow('s', null, { name: 'x', expr });
    if (drive) c.setDrive('s.x', drive);
    part.studies = { calcs: c.save() };
  };
  // a component placed with the parameter in one of its inputs or places; the steps it makes hold plain numbers
  const placed = (use) => SC.scriptToPart(`pcscript 1\nparam a = 10\ncomponent Post(height = 5)\nsketch Base\n  on top\n  point c 0, 0\n  circle o c 3\nextrude E\n  sketch Base\n  depth = height\nend\n${use}\n`).part;
  const step = (text) => { const part = block(); part.features.push(SF.makeStep({ id: 'f99', lang: 'craft', text })); return part; };
  const coded = () => {
    const plate = block();
    const tpl = CT.checkTemplate({ name: 'Coded', target: { kind: 'partfile', part: JSON.parse(P.toJSON(plate)) }, fields: [{ kind: 'text', text: 'N' }, { kind: 'number', sets: 'a', min: 1, max: 9 }] });
    return CP.partFromCode(tpl.template, 'N5').part;
  };
  const make = (set) => () => { const part = block(); set(part); return part; };

  section('the reported case: an expectation alone uses it, after a save and an open');
  const rep = block();
  rep.params.vars = [{ name: 'maxvol', expr: '50000' }, { name: 'spare', expr: '7' }];
  expects(rep, [{ kind: 'volume', op: '<=', expr: 'maxvol' }]);
  const opened = P.readPart(JSON.parse(P.toJSON(rep)));
  ok(opened.expects?.[0]?.expr === 'maxvol', 'the file keeps the expectation');
  ok(X.unusedNames(opened).join() === 'spare', 'only the spare one is unused: ' + X.unusedNames(opened));

  section('the other places a part names a parameter');
  // code: the place fixes what kind of value the parameter holds, so the Kind list is not offered
  // reads: the place reads the value, so the configurations table says "used elsewhere" (one that only sets it is still "not used")
  const places = {
    'an expectation': { code: true, reads: true, make: make((p) => expects(p, [{ kind: 'volume', op: '<=', expr: 'a' }])) },
    'the text of a QR code': { code: true, reads: true, make: make((p) => P.addFeature(p, 'qrcode', { text: 'SN {a}' })) },
    'braille text': { code: true, reads: true, make: make((p) => P.addFeature(p, 'braille', { text: '{a} mm' })) },
    'the second side of a between expectation': { code: true, reads: true, make: make((p) => expects(p, [{ kind: 'volume', op: 'between', value: 1, expr2: 'a * 2' }])) },
    'a word a configuration sets': { code: true, make: make((p) => { word(p); p.configs = CF.saveRow(null, CF.rowFromCurrent(p.params, 'S')); }) },
    'a script step': { code: true, reads: true, make: () => step("x = param('a')") },
    'a script step that reads every parameter': { code: true, reads: true, make: () => step('x = params()') },
    'a calc sheet reading it': { code: true, reads: true, make: make((p) => sheet(p, '@a * 2')) },
    'a calc sheet reading it, quoted': { code: true, reads: true, make: make((p) => sheet(p, '1 + @"a"')) },
    'a calc sheet driving it': { code: true, make: make((p) => sheet(p, '3', 'a')) },
    'a component input': { code: true, reads: true, make: () => placed('use Post(height = a)') },
    'a component position': { code: true, reads: true, make: () => placed('use Post() at (a, 0, 0)') },
    'a component turn': { code: true, reads: true, make: () => placed('use Post() turned (0, a, 0)') },
    'a drawing that is not the one shown': { code: false, reads: true, make: make((p) => { p.drawing = { items: [] }; DS.addDrawing(p, 'One', 'Two', { items: [{ kind: 'note', text: '{param:a}' }] }); DS.openDrawing(p, 0); }) },
    'a table column on a drawing that is not shown': { code: false, reads: true, make: make((p) => { p.drawing = { items: [] }; DS.addDrawing(p, 'One', 'Two', { items: [{ kind: 'table', cfg: { cols: ['a'] } }] }); DS.openDrawing(p, 0); }) },
    'the variants of a list design study': { code: false, make: make((p) => { p.studies = { design: ST.readStudy({ source: { kind: 'list', variants: [{ set: { a: 2 } }] }, metrics: [{ key: 'volume' }] }) }; }) },
    'the parameter form': { code: false, make: make((p) => { p.paramForm = FM.cleanParamForm({ rows: [{ kind: 'var', name: 'a' }] }, p.params).form; }) },
    'the web page choices': { code: false, make: make((p) => { p.webPage = WP.cleanWebPage({ mode: 'sliders', picks: [{ name: 'a', min: 1, max: 2, steps: 3 }] }); }) },
    'the ordering code': { code: false, make: coded },
  };
  for (const [what, x] of Object.entries(places)) {
    const part = x.make(), u = U.paramUses(part).get('a');
    ok(!X.unusedNames(part).includes('a'), what);
    ok(U.usesCount(u) > 0, what + ': the row line counts it');
    ok((U.codeUses(u) > 0) === x.code, what + (x.code ? ': its kind is fixed' : ': its kind can still change'));
    if (x.reads) ok(U.sourceText(U.paramSources(part).get('a')) !== 'not used', what + ': the configurations table does not say "not used"');
  }

  section('what is no use');
  const idle = (part) => X.unusedNames(part).join() === 'a';
  ok(idle(make((p) => expects(p, [{ kind: 'volume', op: '<=', value: 5 }]))()), 'an expectation with a plain number');
  ok(idle(make((p) => P.addFeature(p, 'qrcode', { text: 'a {ab} {A}' }))()), 'a QR code that writes other names');
  ok(idle(make((p) => P.addFeature(p, 'braille', { grade: 'brf', text: '{a}' }))()), 'braces in a .brf braille file, which are braille');
  ok(idle(make((p) => sheet(p, '@ab + 1'))()), 'a calc sheet reading another name');
  ok(idle(make((p) => { p.studies = { calcs: { sheets: [{ id: 's', rows: [{ name: 'a', expr: '2' }, { name: 'b', expr: 'a * 2' }] }] } }; })()), 'a calc row of the same name');
  ok(idle(make((p) => { p.paramForm = { rows: [{ kind: 'heading', text: 'a' }] }; })()), 'a form heading');
  ok(idle(make((p) => { p.webPage = WP.cleanWebPage({ mode: 'configs', picks: [{ name: 'a', min: 1, max: 2, steps: 3 }], configs: ['S'] }); })()), 'a slider filled in while the web page shows configurations');
  ok(idle(make((p) => { p.codePart = { template: { target: { kind: 'standard' } }, code: 'x', values: { a: 1 } }; })()), 'a size of a standard part code');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let pass = 0, fail = 0;
  const verbose = process.argv.includes('--verbose');
  await runParamsUnusedTests({ ok: (c, m) => { if (c) { pass++; if (verbose) console.log('  ok ' + m); } else { fail++; console.log('  FAIL ' + m); } }, section: (s) => { if (verbose) console.log('\n== ' + s); } });
  console.log(`test-params-unused: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
