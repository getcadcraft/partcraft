#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sketch-padlock.mjs — MW.1544 (sketch-padlock.js): which sizes show for what is picked, locking one, the refusal of a size
 * the sketch already fixes, and freeing it again.
 *   node tools/partcraft-test/test-sketch-padlock.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const S = await import(DEV + 'sketch.js');
const PL = await import(DEV + 'sketch-padlock.js');
const SD = await import(DEV + 'sketch-define.js');
const { solveSketch } = await import(DEV + 'solver.js');

const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const list = (sk, sel) => PL.shownSizes(sk, sel).map((s) => s.type).join(',');

const sk = S.newSketch();
const line = S.addLine(sk, [0, 0], [30, 40]);
const circle = S.addCircle(sk, [60, 0], 7);
const par = S.addLine(sk, [0, 10], [30, 50]);
const cross = S.addLine(sk, [0, 40], [40, 0]);
const arc = S.addArc(sk, [100, 0], [110, 0], [100, 10]);
const P = S.addPoint(sk, 5, -9), Q = S.addPoint(sk, 8, -5);
const ell = S.addEllipse(sk, [0, -40], [20, -40], 6);

ok(list(sk, [line.id]) === 'distance' && near(PL.shownSizes(sk, [line.id])[0].value, 50), 'a line: its length, 50');
ok(list(sk, [circle.id]) === 'diameter' && near(PL.shownSizes(sk, [circle.id])[0].value, 14), 'a circle: its diameter');
ok(list(sk, [arc.id]) === 'radius' && near(PL.shownSizes(sk, [arc.id])[0].value, 10), 'an arc: its radius');
ok(list(sk, [ell.id]) === 'major,minor', 'an ellipse: both axes');
ok(list(sk, [line.id, par.id]) === 'distance' && near(PL.shownSizes(sk, [line.id, par.id])[0].value, S.measure(sk, 'distance', [line.id, par.id]).value), 'two parallel lines: the distance');
ok(list(sk, [line.id, cross.id]) === 'angle', 'two crossing lines: the angle');
ok(list(sk, [P, Q]) === 'distance' && near(PL.shownSizes(sk, [P, Q])[0].value, 5), 'two points: the distance');
ok(list(sk, [P, line.id]) === 'distance' && list(sk, [line.id, P]) === 'distance', 'a point and a line: the distance');
ok(list(sk, [S.ORIGIN, P]) === 'distance', 'the origin and a point');
ok(list(sk, []) === '' && list(sk, [P]) === '' && list(sk, [line.id, par.id, cross.id]) === '' && list(sk, [circle.id, line.id]) === '' && list(sk, ['nothing']) === '', 'no label for nothing, a point alone, three items, a circle with a line');

// lock: a driving dimension at the measured value
const c = PL.lockSize(sk, PL.shownSizes(sk, [line.id])[0]);
ok(c && c.type === 'distance' && near(c.value, 50) && !c.driven && sk.constraints.length === 1, 'locked: a driving length of 50');
ok(list(sk, [line.id]) === '' && PL.padDims(sk, [line.id]).map((d) => d.id).join() === c.id, 'a locked size has no second label; its own dimension carries the padlock');
ok(list(sk, [line.p1, line.p2]) === '' && PL.padDims(sk, [line.p1, line.p2]).length === 1, 'the line length is also the distance of its ends');
ok(PL.padDims(sk, [c.id]).length === 1, 'a picked dimension label keeps its padlock');
ok(PL.padDims(sk, [circle.id]).length === 0, 'no padlock on the other items');
// remove
S.removeConstraints(sk, [c.id]);
ok(list(sk, [line.id]) === 'distance' && sk.constraints.length === 0, 'freed: the light label is back');
// a radius states the diameter
S.addConstraint(sk, 'radius', [circle.id]);
ok(list(sk, [circle.id]) === '' && PL.padDims(sk, [circle.id])[0].type === 'radius', 'a radius dimension covers the circle');
// a reference dimension keeps its (open) padlock
const ref = S.addConstraint(sk, 'angle', [line.id, cross.id], undefined, { driven: true });
ok(list(sk, [line.id, cross.id]) === '' && PL.padDims(sk, [line.id, cross.id])[0].id === ref.id, 'a reference dimension: its label carries the padlock');

// refused: a rectangle after Fully define, a side whose length the other sides already fix
const r = S.newSketch();
const pts = [[0, 0], [40, 0], [40, 25], [0, 25]];
pts.forEach((a, i) => S.addLine(r, a, pts[(i + 1) % 4]));
SD.apply(r, SD.plan(r));
ok(solveSketch(r).status === 'full', 'the rectangle is fully defined');
const lines = r.entities.filter((e) => e.type === 'line');
const free = lines.filter((l) => PL.shownSizes(r, [l.id]).length);
ok(free.length >= 1, `${free.length} sides have no dimension of their own`);
for (const l of free) {
  const before = JSON.stringify(r);
  ok(PL.lockSize(r, PL.shownSizes(r, [l.id])[0]) === null && JSON.stringify(r.constraints) === JSON.stringify(JSON.parse(before).constraints), `side ${l.id}: already fixed, nothing added`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
