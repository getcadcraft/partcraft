#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-restore-diff.mjs — 0.16 MW.1375: partcraft/dev/restore-diff.js: steps matched, each kind of change, what is not design left out,
 * one value / a step / a removed step brought back on part texts.
 *   node tools/partcraft-test/test-restore-diff.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { partModules } from '../cli/headless/part.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dev = (f) => import(pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev', f)).href);
const m = await partModules();
const I = await dev('i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/lang/en.json'), 'utf8')) });
const S = await dev('sketch.js'), R = await dev('restore-pc.js'), D = await dev('restore-diff.js');
const { solveSketch } = await dev('solver.js');
const P = m.P;

let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log('  ok   ' + msg); } else { fail++; console.log('  FAIL ' + msg + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); } };
const refused = (fn) => { try { fn(); return null; } catch (e) { return e; } };

const part = P.newPart('Block');
const bs = S.newSketch(); const rect = S.addRect(bs, [0, 0], [60, 40]);
const width = S.addConstraint(bs, 'distance', [rect.lines[0]], 60);
S.addConstraint(bs, 'fix', [bs.entities.find((e) => e.type === 'point').id]);
solveSketch(bs);
const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: bs });
const ex = P.addFeature(part, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth: 20 });
const hk = S.newSketch(); S.addPoint(hk, 30, 20);
const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: ex.id, face: 'end' }, sketch: hk });
const hole = P.addFeature(part, 'hole', { sketch: s2.id, kind: 'simple', d: 6, depth: 20, through: true });

const A = R.snapshotText(part);
const then = D.normalize(A);
console.log('\n== the same part');
let d = D.diffParts(then, D.dataOf(part));
ok(D.isSame(d) && d.counts.same === 4, 'no difference', d.counts);

const noisy = P.readPart(A); noisy.features[0].sketch.entities[0].x += 1e-12;
d = D.diffParts(then, D.dataOf(noisy));
ok(D.isSame(d), 'the last digits of a solve are no change', d.steps[0].values);
console.log('\n== diameter changed, fillet added');
hole.d = 6.5;
const fil = P.addFeature(part, 'fillet', { edges: [{ faces: [ex.id + '.end', ex.id + '.side'], at: [1, 2, 3] }], r: 2 });
const before = R.snapshotText(part);
d = D.diffParts(then, D.dataOf(part));
ok(d.counts.changed === 1 && d.counts.added === 1 && d.counts.removed === 0, 'one changed, one added', d.counts);
const hv = d.steps.find((s) => s.id === hole.id).values;
ok(hv.length === 1 && hv[0].label === 'diameter' && hv[0].then === 6 && hv[0].now === 6.5 && hv[0].unit === 'mm', 'the diameter 6 → 6.5', hv);
ok(R.snapshotText(part) === before, 'comparing leaves the part text byte-equal');

console.log('\n== bring back the diameter');
let got = D.plan(part, then, hv[0].ref);
ok(got.part.features.find((f) => f.id === hole.id).d === 6 && got.part.features.some((f) => f.id === fil.id), 'the hole is 6 again, the fillet stays');
ok(got.label.what === 'diameter' && got.label.step === hole.name, 'the undo words', got.label);
ok(R.snapshotText(part) === before, 'planning leaves the part as it was');

console.log('\n== what is not design is left out');
part.homeView = { a: 1 }; part.savedViews = [];
await (async () => R.addTo(part, await R.makePoint(part, 'x')))();
d = D.diffParts(then, D.dataOf(part));
ok(!d.other.length, 'restore points and views are not listed', d.other.map((o) => o.ref));
delete part.homeView; delete part.savedViews;

console.log('\n== removed, and put back');
const B = D.normalize(R.snapshotText(part));
P.deleteFeatures(part, [fil.id]);
d = D.diffParts(B, D.dataOf(part));
ok(d.counts.removed === 1 && d.steps.at(-1).state === 'removed', 'the fillet is listed as removed at its place');
got = D.plan(part, B, 'put:' + fil.id);
ok(got.part.features.at(-1).id === fil.id && got.edges.length === 1, 'put back after the hole');
P.deleteFeatures(part, [ex.id], false);
const e = refused(() => D.plan(part, B, 'put:' + fil.id));
ok(e?.code === 'restore.diff.err.missing_edge' && e.message.includes('.end') && e.message.includes(ex.name), 'a step whose edge is gone is refused naming it', e?.message);

console.log('\n== a sketch dimension, a relation, a moved point, names, material, order');
const q = P.readPart(A);
const qs = q.features[0].sketch;
qs.constraints.find((c) => c.id === width.id).value = 70; solveSketch(qs);
q.features[2].sketch.entities[0].x = 25;
q.features[3].name = 'Drill';
q.material = { name: 'Brass', density: 8.5 };
q.params = { vars: [{ name: 'w', expr: '12' }], links: [] };
d = D.diffParts(then, D.dataOf(q));
const sv = d.steps.find((s) => s.id === s1.id).values;
const dim = sv.find((v) => v.ref.includes('sketch.d.'));
ok(dim && dim.then === 60 && dim.now === 70 && /^D1 /.test(dim.label), 'the dimension shows under its sketch', sv.map((v) => v.label));
ok(sv.some((v) => v.label.startsWith('Point ')), 'moved points are listed');
ok(d.steps.find((s) => s.id === hole.id).values[0].label === 'Name', 'a rename');
ok(d.materials.length === 1 && d.named.length === 1, 'material and named value groups', [d.materials, d.named]);
got = D.plan(q, then, dim.ref);
const gs = got.part.features[0].sketch;
ok(gs.constraints.find((c) => c.id === width.id).value === 60, 'the dimension is brought back');
ok(Math.abs(Math.max(...gs.entities.filter((x) => x.type === 'point').map((x) => x.x)) - 60) < 1e-6, 'and the sketch is solved to it');
ok(D.plan(q, then, 'mat').part.material === undefined, 'material brought back');
ok(!D.plan(q, then, 'var:w').part.params, 'the named value that was not there is taken away');
ok(D.plan(q, then, 'step:' + s2.id).part.features[2].sketch.entities[0].x === 30, 'all the values of a step');
const rel = P.readPart(A); rel.features[0].sketch.constraints = rel.features[0].sketch.constraints.filter((c) => c.type !== 'horizontal');
d = D.diffParts(then, D.dataOf(rel));
ok(d.steps[0].values.filter((v) => v.label.startsWith('Relation removed')).length === 2, 'relations removed are listed', d.steps[0].values.map((v) => v.label));
const mv = P.readPart(A); const two = mv.features.splice(2, 2); mv.features.unshift(...two);
d = D.diffParts(then, { ...then, features: [...then.features.slice(2), ...then.features.slice(0, 2)] });
ok(d.counts.moved === 2 && d.counts.same === 2, 'moved steps', d.counts);

console.log('\n== a value an equation sets');
const eq = P.readPart(A); eq.params = { vars: [], links: [{ target: hole.id + '.d', expr: '4+3' }] }; eq.features[3].d = 7;
d = D.diffParts(then, D.dataOf(eq));
const dv = d.steps.find((s) => s.id === hole.id).values[0];
ok(dv.driven && !dv.back && refused(() => D.plan(eq, then, dv.ref))?.code === 'restore.diff.err.driven', 'said, and not overwritten');
ok(D.plan(eq, then, 'link:' + hole.id + '.d').part.params === undefined, 'the equation is brought back (taken away)');

console.log('\n== a failed rebuild is told apart');
const bad = D.newFailures({ results: new Map([['f1', { status: 'error' }]]) }, { results: new Map([['f1', { status: 'error' }], ['f2', { status: 'error', message: 'no' }]]) });
ok(bad.length === 1 && bad[0].id === 'f2', 'only the new failure');
ok(D.showValue([1, 2], 'mm') === '(1 mm, 2 mm)' && D.showValue(undefined) === '—', 'values in words');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
