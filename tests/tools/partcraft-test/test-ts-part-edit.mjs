// MW.1613: a TypeScript script changes, renames, suppresses, moves and removes the steps of a saved part, and sets parameters,
// with `partcraft run edit.ts --part in --out out` (no window). Node only; run: node tools/partcraft-test/test-ts-part-edit.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CLI = path.join(ROOT, 'tools/partcraft-cli/partcraft.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1613-'));
const at = (f) => path.join(dir, f);
let n = 0;
const ok = (what) => { n++; console.log('ok', n, what); };

// type checking loads the 9 MB compiler (about 5 s a run), so only the runs that are about types check
function run(script, src, part, out, check = false) {
  fs.writeFileSync(at(script), src);
  const args = ['run', at(script), ...(part ? ['--part', at(part)] : []), '--out', at(out), ...(check ? [] : ['--no-check'])];
  try { return { code: 0, out: execFileSync('node', [CLI, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; }
  catch (e) { return { code: e.status, out: String(e.stdout) + String(e.stderr) }; }
}
const load = (f) => JSON.parse(fs.readFileSync(at(f), 'utf8'));
const by = (p, name) => p.features.find((f) => f.name === name);
const order = (p) => p.features.map((f) => f.name);
const dia = (p) => by(p, 'HoleSketch').sketch.constraints.find((c) => c.type === 'diameter').value;
const volume = (f) => {
  const r = run('nothing.ts', 'print(1);\n', f, 'vol.step');
  const m = /volume ([0-9.]+) mm³/.exec(r.out);
  assert.ok(m, r.out);
  return Number(m[1]);
};
const near = (a, b, what) => assert.ok(Math.abs(a - b) / b < 0.001, `${what}: ${a} is not ${b} within 0.1 %`);

// ---------------------------------------------------------------- the saved part: a block, a hole, a pattern of the hole, a fillet
let r = run('make.ts', `
const base = part.sketch('top', { name: 'BaseSketch' }).rect(0, 0, 60, 40, { name: 'r' });
const block = part.extrude(base, 20, { name: 'Block' });
const hs = part.sketch({ on: block, face: 'end' }, { name: 'HoleSketch' }).circle(10, 20, 3, { name: 'h' }).dim('diameter', ['h'], 6);
const hole = part.extrude(hs, 20, { op: 'cut', end: 'through', name: 'Hole' });
part.pattern(hole, { step: [20, 0], count: 3, name: 'HolePattern' });
part.fillet({ where: 'vertical', radius: 2, name: 'Round' });
part.params.add('width', 60);
`, null, 'base.partcraft.json');
assert.equal(r.code, 0, r.out);
assert.deepEqual(order(load('base.partcraft.json')), ['BaseSketch', 'Block', 'HoleSketch', 'Hole', 'HolePattern', 'Round']);
assert.equal(load('base.partcraft.json').params.vars[0].expr, '60');
ok('the test part was made by a script (six steps, one parameter)');
const baseBytes = fs.readFileSync(at('base.partcraft.json'), 'utf8');

// ---------------------------------------------------------------- change, rename, suppress, move, remove, parameter
r = run('edit.ts', `
part.step('Block', 'extrude').set({ depth: 30 });
part.step('HoleSketch').sketch((s) => { s.dim('h', 8); });
const round = part.step('Round');
round.rename('Corners').suppress();
round.moveBefore(part.step('HolePattern'));
part.step('HolePattern').remove();
part.param('width').set('50 + 30');
print(part.steps().map((s) => s.name).join(','), '|', part.param('width').value);
`, 'base.partcraft.json', 'out.partcraft.json', true);
assert.equal(r.code, 0, r.out);
assert.match(r.out, /BaseSketch,Block,HoleSketch,Hole,Corners \| 80/);
assert.match(r.out, /Made 6 changes|Made 7 changes/);
const o = load('out.partcraft.json');
assert.equal(by(o, 'Block').depth, 30);
assert.equal(dia(o), 8);
assert.equal(by(o, 'Corners').suppressed, true);
assert.deepEqual(order(o), ['BaseSketch', 'Block', 'HoleSketch', 'Hole', 'Corners']);
assert.equal(o.params.vars[0].expr, '50 + 30');
ok('inputs, sketch dimension, name, suppression, order, removal and parameter read back from the file');
near(volume('out.partcraft.json'), 60 * 40 * 30 - Math.PI * 16 * 30, 'volume after the edit');
ok('volume of the changed part is within 0.1 %');
assert.equal(fs.readFileSync(at('base.partcraft.json'), 'utf8'), baseBytes);

// ---------------------------------------------------------------- cascade
r = run('mirror.ts', `part.mirror(part.step('HolePattern'), { plane: 'right', name: 'Mirrored' });\n`, 'base.partcraft.json', 'dep.partcraft.json');
assert.equal(r.code, 0, r.out);
const depBytes = fs.readFileSync(at('dep.partcraft.json'), 'utf8');
r = run('nocascade.ts', `part.step('Block').rename('Plate');\n\npart.step('HolePattern').remove();\n`, 'dep.partcraft.json', 'dep.partcraft.json');
assert.equal(r.code, 1, r.out);
assert.match(r.out, /nocascade\.ts:3: error: HolePattern is needed by Mirrored/);
assert.match(r.out, /remove\(\{ cascade: true \}\)/);
assert.equal(fs.readFileSync(at('dep.partcraft.json'), 'utf8'), depBytes);
ok('remove without cascade is refused with the names and the line; the file keeps its bytes (the rename before it is undone too)');
r = run('cascade.ts', `part.step('HolePattern').remove({ cascade: true });\n`, 'dep.partcraft.json', 'dep2.partcraft.json');
assert.equal(r.code, 0, r.out);
assert.ok(!by(load('dep2.partcraft.json'), 'HolePattern') && !by(load('dep2.partcraft.json'), 'Mirrored'));
ok('remove with cascade takes the steps that needed it');

// ---------------------------------------------------------------- refusals
r = run('typo.ts', `const b = part.step('Block', 'extrude');\nb.set({ dpeth: 30 });\n`, 'base.partcraft.json', 'typo.partcraft.json', true);
assert.equal(r.code, 1, r.out);
assert.match(r.out, /typo\.ts:2:\d+: error: type check.*dpeth/);
assert.ok(!fs.existsSync(at('typo.partcraft.json')));
r = run('typo2.ts', `part.step('Block').set({ depth: 'deep' });\n`, 'base.partcraft.json', 'typo.partcraft.json', true);
assert.equal(r.code, 1, r.out);
assert.match(r.out, /type check/);
ok('a wrong input name or type is a type error with the line, and nothing is written');
r = run('wrongkind.ts', `part.step('Block').set({ r: 3 });\n`, 'base.partcraft.json', 'typo.partcraft.json');
assert.equal(r.code, 1, r.out);
assert.ok(!fs.existsSync(at('typo.partcraft.json')));
ok('an input the step\'s kind does not have is refused when applied');
r = run('missing.ts', `part.step('Blok').suppress();\n`, 'base.partcraft.json', 'typo.partcraft.json');
assert.equal(r.code, 1, r.out);
assert.match(r.out, /missing\.ts:1.*there is no step "Blok"; the steps are: BaseSketch, Block, HoleSketch, Hole, HolePattern, Round/);
ok('a missing step fails with the line and the names that are there');
r = run('break.ts', `part.param('width').set(70);\npart.step('BaseSketch').remove({ cascade: false });\n`, 'base.partcraft.json', 'base.partcraft.json');
assert.equal(r.code, 1, r.out);
r = run('break2.ts', `part.step('Block').rename('Plate');\npart.step('Block').set({ depth: -5 });\n`, 'base.partcraft.json', 'base.partcraft.json');
assert.equal(r.code, 1, r.out);
assert.equal(fs.readFileSync(at('base.partcraft.json'), 'utf8'), baseBytes);
ok('a refused record leaves the file\'s bytes unchanged');

// ---------------------------------------------------------------- order rules, rollback, params, new steps changed in the same run
r = run('more.ts', `
const hole = part.step('Hole');
const s = part.sketch('front', { name: 'Side' }).circle(0, 0, 2, { name: 'c' }).dim('diameter', ['c'], 4);
const boss = part.extrude(s, 5, { name: 'Boss' });
boss.set({ depth: 7 });
boss.rename('Peg');
s.sketch((e) => { e.dim('c', 5); });
part.params.add('wall', 2, { unit: 'mm', min: 1, max: 5 });
part.params.rename('wall', 'skin');
part.params.link('Peg.depth', 'skin * 3');
part.param('skin').set(3);
part.params.add('spare', 1);
part.params.remove('spare');
const round = part.step('Round');
round.suppress();
round.suppress(false);
part.rollback(boss);
part.rollback('end');
`, 'base.partcraft.json', 'more.partcraft.json');
assert.equal(r.code, 0, r.out);
const m = load('more.partcraft.json');
assert.equal(by(m, 'Peg').depth, 9);
assert.deepEqual(m.params.vars.map((v) => v.name), ['width', 'skin']);
assert.equal(m.params.vars[1].expr, '3');
assert.equal(by(m, 'Side').sketch.constraints.find((c) => c.type === 'diameter').value, 5);
ok('steps added in the same run take the same calls; parameters added, renamed, linked, set and removed; rollback');
r = run('order.ts', `part.step('Block').moveAfter(part.step('Hole'));\n`, 'base.partcraft.json', 'typo.partcraft.json');
assert.equal(r.code, 1, r.out);
ok('a move that puts a step before one it needs is refused');

// ---------------------------------------------------------------- the part changed while the script ran
const P = await import(pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/part.js')).href);
const { createStepSession } = await import('../partcraft-cli/tsrun.mjs');
const session = await createStepSession({ P, doc: P.readPart(load('base.partcraft.json')), build: async () => ({ r: { results: new Map() } }) });
const res = await session.apply([{ n: 1, line: 1, tool: 'feature_rename', args: { feature: 'f2', name: 'X' } }], 'not the stamp');
assert.equal(res.ok, false);
assert.match(res.message, /changed while the script ran/);
assert.ok(!by(session.part(), 'X'));
ok('a part that changed since the script read it refuses the run');

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${n} checks passed`);
