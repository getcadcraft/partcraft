#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1806: `partcraft diff`, two files matched by kind, name and place. node tools/partcraft-test/test-MW.1806-cli.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(ROOT, 'public_html/assets/apps/partcraft/dev');
(await import(path.join(DEV, 'i18n.js'))).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const P = await import(path.join(DEV, 'part.js')), S = await import(path.join(DEV, 'sketch.js')), D = await import(path.join(DEV, 'restore-diff.js'));
const { solveSketch } = await import(path.join(DEV, 'solver.js'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1806-'));
let n = 0;
const ok = (what) => console.log('ok', ++n, what);
const run = (...args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/partcraft-cli/partcraft.mjs'), ...args], { encoding: 'utf8', cwd: TMP, timeout: 90000 }); return { code: r.status, out: r.stdout, err: r.stderr }; };
const write = (name, part) => fs.writeFileSync(path.join(TMP, name), P.toJSON(part));

/** A block with a hole and (optionally) a fillet. `shift` starts every id (steps and sketch items) somewhere else. */
function block({ d = 6, fillet = true, shift = 0, depth = 20, width = 60, extraCurve = false } = {}) {
  const part = P.newPart('Block');
  part.seq = (part.seq || 1) + shift;
  const bs = S.newSketch(); bs.seq += shift * 3;
  const rect = S.addRect(bs, [0, 0], [width, 40]);
  S.addConstraint(bs, 'distance', [rect.lines[0]], width);
  S.addConstraint(bs, 'fix', [bs.entities.find((e) => e.type === 'point').id]);
  if (extraCurve) S.addLine(bs, [70, 0], [80, 0], { construction: true });
  solveSketch(bs);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: bs });
  const ex = P.addFeature(part, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth });
  const hk = S.newSketch(); hk.seq += shift; S.addPoint(hk, 30, 20);
  const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: ex.id, face: 'end' }, sketch: hk });
  P.addFeature(part, 'hole', { sketch: s2.id, kind: 'simple', d, depth: 20, through: true });
  if (fillet) P.addFeature(part, 'fillet', { edges: [{ faces: [ex.id + '.end', ex.id + '.side:' + rect.lines[0]], at: [30, 0, 20] }], r: 2 });
  return part;
}

const a = block(), b = block({ shift: 7 });
assert.notEqual(a.features[0].id, b.features[0].id);
assert.notEqual(a.features[0].sketch.entities[0].id, b.features[0].sketch.entities[0].id);
write('a.partcraft.json', a);
write('same.partcraft.json', b);
write('b.partcraft.json', block({ shift: 7, d: 6.5, fillet: false }));

let r = run('diff', 'a.partcraft.json', 'same.partcraft.json');
assert.equal(r.code, 0, r.out + r.err);
assert.equal(r.out.trim(), 'the designs are the same'); ok('the same design under other ids, face names included: same, exit 0');

r = run('diff', 'a.partcraft.json', 'b.partcraft.json');
assert.equal(r.code, 1, r.out + r.err);
assert.match(r.out, /Changed {2}hole {2}Hole1\n {4}diameter: 6 mm → 6\.5 mm\n/);
assert.match(r.out, /Removed {2}fillet {2}Fillet1\n/);
assert.match(r.out, /1 changed · 0 added · 1 removed · 0 moved · 3 same/);
assert.equal(r.out.trim().split('\n').length, 4, r.out); ok('exactly the hole value and the missing fillet, exit 1');

r = run('diff', 'a.partcraft.json', 'b.partcraft.json', '--json');
const j = JSON.parse(r.out);
assert.equal(r.code, 1); assert.equal(j.a, 'a.partcraft.json'); assert.equal(j.b, 'b.partcraft.json'); assert.equal(j.counts.removed, 1); ok('--json: the comparison and the two names');

for (const flags of [[], ['--ids']]) {
  fs.copyFileSync(path.join(TMP, 'a.partcraft.json'), path.join(TMP, 'copy.partcraft.json'));
  r = run('diff', 'a.partcraft.json', 'copy.partcraft.json', ...flags);
  assert.equal(r.code, 0, r.out + r.err); assert.equal(r.out.trim(), 'the designs are the same');
}
ok('a file against its copy: same, with and without --ids');

// --ids lists what the Restore points compare window lists (the same function, matched by id)
const later = P.readPart(P.toJSON(a)); later.features[3].d = 8; P.deleteFeatures(later, [later.features.at(-1).id]);
write('later.partcraft.json', later);
r = run('diff', 'a.partcraft.json', 'later.partcraft.json', '--ids', '--json');
const want = D.diffParts(D.normalize(P.toJSON(a)), D.normalize(P.toJSON(later))), got = JSON.parse(r.out);
assert.deepEqual(got.steps, JSON.parse(JSON.stringify(want.steps))); assert.deepEqual(got.counts, want.counts); ok('--ids: two states of one part, the window\'s own differences');

assert.equal(run('to-script', 'a.partcraft.json', '-o', 'a.pcscript').code, 0);
r = run('diff', 'a.partcraft.json', 'a.pcscript');
assert.equal(r.code, 0, r.out + r.err); ok('a part against its own to-script output: same');

write('wide.partcraft.json', block({ shift: 3, width: 70 }));
r = run('diff', 'a.partcraft.json', 'wide.partcraft.json');
assert.equal(r.code, 1); assert.match(r.out, /Changed {2}sketch {2}Sketch1\n/); assert.match(r.out, /D1 \(.*\): 60 mm → 70 mm/); ok('a sketch dimension, by what it ties');
write('more.partcraft.json', block({ shift: 3, extraCurve: true }));
r = run('diff', 'a.partcraft.json', 'more.partcraft.json');
assert.equal(r.code, 1); assert.match(r.out, /sketch differs: 4 curves against 5\n/); assert.doesNotMatch(r.out, /gone:/); ok('sketches that cannot be lined up: one sentence');

// equations on a sketch dimension, a configuration, a pattern's seed and a renamed step, all under other ids
const full = (shift, { seedName = 'Hole1', expr = 'W' } = {}) => {
  const part = block({ shift });
  const [s1, ex, , hole] = part.features;
  const dim = s1.sketch.constraints.find((c) => c.type === 'distance').id;
  hole.name = seedName;
  P.addFeature(part, 'lpattern', { seeds: [hole.id], dir: { kind: 'world', axis: 'x' }, count: 2, spacing: 10 });
  part.params = { vars: [{ name: 'W', expr: '60' }], links: [{ target: s1.id + '.' + dim, expr }, { target: ex.id + '.depth', expr: '20' }] };
  part.featureColors = { [hole.id]: '#ff0000' };
  return part;
};
write('p1.partcraft.json', full(0)); write('p2.partcraft.json', full(9));
r = run('diff', 'p1.partcraft.json', 'p2.partcraft.json');
assert.equal(r.code, 0, r.out + r.err); ok('equations, a pattern seed and a step color follow the pairing');
write('p3.partcraft.json', full(9, { seedName: 'Mounting hole', expr: 'W * 1' }));
r = run('diff', 'p1.partcraft.json', 'p3.partcraft.json');
assert.equal(r.code, 1); assert.match(r.out, /Name: Hole1 → Mounting hole/); assert.match(r.out, /= W → = W \* 1/); assert.match(r.out, /1 changed · 0 added · 0 removed/); ok('a renamed step is paired by kind; an equation change is listed once');

// a STEP file holds bodies only
assert.equal(run('build', 'a.partcraft.json', '--out', 'a.step', '--kernel', 'mesh').code === 0 || fs.existsSync(path.join(TMP, 'a.step')), true);
if (!fs.existsSync(path.join(TMP, 'a.step'))) assert.equal(run('build', 'a.partcraft.json', '--out', 'a.step').code, 0);
r = run('diff', 'a.partcraft.json', 'a.step');
assert.equal(r.code, 1, r.out + r.err); assert.match(r.err, /a\.step carries no history here/); ok('a STEP file as one side: refused, exit 1');

assert.equal(run('diff', 'a.partcraft.json').code, 2);
assert.equal(run('diff', 'a.partcraft.json', 'nothing.partcraft.json').code, 1); ok('usage is 2, an unreadable file 1');

fs.rmSync(TMP, { recursive: true, force: true });
console.log(`${n} checks passed`);
