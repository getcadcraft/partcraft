#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-dim-name-pick.mjs — click a dimension to put its name in a value box (0.16 MW.1772; dim-name-pick.js): the three
 * cases (bare name, plain number, formula), the refusals, the naming and the ring check.
 *   node tools/partcraft-test/test-dim-name-pick.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.join(HERE, '../../public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');

const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), PP = await import(DEV + 'params-part.js');
const PR = await import(DEV + 'params.js'), N = await import(DEV + 'dim-name-pick.js');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };

function make() {
  const part = P.newPart('Pick');
  const sk = S.newSketch();
  const a = S.addPoint(sk, 0, 0), b = S.addPoint(sk, 40, 0), c = S.addPoint(sk, 0, 25), r = S.addCircle(sk, S.addPoint(sk, 10, 10), 4);
  const w = S.addConstraint(sk, 'distance', [a, b], 40), h = S.addConstraint(sk, 'distance', [a, c], 25);
  const rad = S.addConstraint(sk, 'radius', [r.id ?? r], 4);
  const l1 = S.addLine(sk, a, b), l2 = S.addLine(sk, a, c);
  const ang = S.addConstraint(sk, 'angle', [l1.id ?? l1, l2.id ?? l2], 90);
  const sf = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const ex = P.addFeature(part, 'extrude', { sketch: sf.id, depth: 10 });
  const key = (x) => sf.id + '.' + x.id;
  return { part, sf, ex, w: key(w), h: key(h), rad: key(rad), ang: key(ang), depth: ex.id + '.depth', wc: w };
}
const params = (part) => (part.params ? PR.cloneParams(part.params) : PR.emptyParams());

// (b) a plain number: a new parameter with the present value, the dimension reads it
{
  const m = make();
  const plan = N.planPick(m.part, m.h, m.w);
  ok(plan.ok && plan.name === 'Sketch1_width' && plan.expr === '40mm' && plan.literal, 'plain number: Sketch1_width = 40mm, got ' + JSON.stringify(plan));
  ok(!m.part.params, 'planning changes nothing');
  const p = params(m.part);
  const done = N.applyPick(p, m.part, m.w, plan);
  ok(done.ok && p.vars.length === 1 && p.links.length === 1 && p.links[0].target === m.w && p.links[0].expr === 'Sketch1_width', 'applied: parameter and link');
  ok(N.planPick(m.part, m.w, m.h).name === 'Sketch1_height', 'a plumb distance is a height');
  ok(N.planPick(m.part, m.depth, m.rad).name === 'Sketch1_radius', 'radius');
  ok(N.planPick(m.part, m.depth, m.w, ['Sketch1_width']).name === 'Sketch1_d1', 'taken: falls back to the D number');
  ok(N.planPick(m.part, m.depth, m.w, ['Sketch1_width', 'Sketch1_d1']).name === 'Sketch1_d1_2', 'taken twice: numbered');
  m.sf.name = 'Étage 2 (côté)';
  const n = N.planPick(m.part, m.depth, m.w).name;
  ok(n === 'Etage_2_cote_width' && !PR.nameProblem(n), 'a sketch name is made legal: ' + n);
  m.sf.name = '板';
  ok(N.planPick(m.part, m.depth, m.w).name === 'Sketch_width', 'no Latin letters: Sketch');
}
// (a) a bare parameter name: insert it, make nothing
{
  const m = make();
  m.part.params = { vars: [{ name: 'wide', expr: '40' }], links: [{ target: m.w, expr: 'wide' }] };
  const plan = N.planPick(m.part, m.h, m.w);
  ok(plan.ok && plan.name === 'wide' && plan.expr === null, 'bare name is reused');
  const p = params(m.part);
  ok(N.applyPick(p, m.part, m.w, plan).ok && p.vars.length === 1, 'nothing made');
}
// (c) a formula: it moves into the new parameter
{
  const m = make();
  m.part.params = { vars: [{ name: 'w', expr: '80' }], links: [{ target: m.w, expr: 'w/2' }] };
  const plan = N.planPick(m.part, m.h, m.w);
  ok(plan.ok && plan.expr === 'w/2' && !plan.literal, 'formula: the new parameter holds it');
  const p = params(m.part);
  ok(N.applyPick(p, m.part, m.w, plan).ok && p.vars.find((v) => v.name === plan.name).expr === 'w/2' && p.links[0].expr === plan.name, 'dimension reads the name');
  ok(PR.evaluateVars(p).values.get(plan.name) === 40, 'value 40');
}
// refusals
{
  const m = make();
  ok(N.planPick(m.part, m.w, m.w).why === 'own', 'the box itself');
  ok(N.planPick(m.part, m.depth, m.ang).why === 'angle_in_length', 'angle into a length box');
  ok(N.planPick(m.part, m.ang, m.w).why === 'length_in_angle', 'length into an angle box');
  ok(N.planPick(m.part, m.depth, m.sf.id + '.k999').why === 'gone', 'no such dimension');
  m.wc.driven = true;
  ok(N.planPick(m.part, m.h, m.w).why === 'reference', 'reference dimension');
  delete m.wc.driven; m.sf.linked = { file: 'x' };
  ok(N.planPick(m.part, m.depth, m.w).why === 'linked', 'dimension of a linked file');
}
// a ring: a parameter already names the one that would be made
{
  const m = make();
  m.part.params = { vars: [{ name: 'a', expr: 'Sketch1_width + 1' }], links: [{ target: m.w, expr: 'a * 2' }] };
  const plan = N.planPick(m.part, m.h, m.w);
  ok(!plan.ok && plan.why === 'cycle', 'ring refused: ' + JSON.stringify(plan));
}
ok(N.usedNames('= Sketch1_width*2 + q', ['Sketch1_width', 'other']).join() === 'Sketch1_width' && !N.usedNames('2 +', ['x']).length, 'usedNames');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
