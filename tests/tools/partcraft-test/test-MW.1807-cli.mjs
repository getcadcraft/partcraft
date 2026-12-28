#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1807: `partcraft history` and `partcraft deps` for parts, assemblies and files read as names only. node tools/partcraft-test/test-MW.1807-cli.mjs
 *  --keep <dir> writes the test files there and leaves them (for a run from another tree). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as SW from './sldprt-fixtures.mjs';
import { plateDocument } from './fcstd-fixtures.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(ROOT, 'public_html/assets/apps/partcraft/dev');
(await import(path.join(DEV, 'i18n.js'))).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const P = await import(path.join(DEV, 'part.js')), S = await import(path.join(DEV, 'sketch.js')), PR = await import(path.join(DEV, 'params.js'));
const PP = await import(path.join(DEV, 'params-part.js')), A = await import(path.join(DEV, 'assembly.js')), V = await import(path.join(DEV, 'vec.js'));

const keep = process.argv.indexOf('--keep');
const TMP = keep > 0 ? path.resolve(process.argv[keep + 1]) : fs.mkdtempSync(path.join(os.tmpdir(), 'mw1807-'));
fs.mkdirSync(TMP, { recursive: true });
const at = (f) => path.join(TMP, f);
let n = 0;
const ok = (what) => console.log('ok', ++n, what);
const run = (...args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/partcraft-cli/partcraft.mjs'), ...args], { encoding: 'utf8', cwd: TMP, timeout: 90000 }); return { code: r.status, out: r.stdout + r.stderr, stdout: r.stdout }; };
const text = (...args) => { const r = run(...args); assert.equal(r.code, 0, r.out); return r.stdout; };
const json = (...args) => { const r = run(...args, '--json'); assert.equal(r.code, 0, r.out); return JSON.parse(r.stdout); };

/** A plate: sketch, extrude, a hole on its top face (its position sketch), the hole patterned, a fillet; `width` drives an equation and a dimension. */
function plate() {
  const part = P.newPart('Plate'), sk = S.newSketch();
  const rect = S.addRect(sk, [0, 0], [40, 20]);
  const dim = S.addConstraint(sk, 'distance', [rect.lines[0]], 40);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 10 });
  const spots = S.newSketch(); S.addPoint(spots, 8, 8);
  const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: spots });
  const hole = P.addFeature(part, 'hole', { sketch: s2.id, d: 4, through: true });
  P.addFeature(part, 'lpattern', { seeds: [hole.id], dir: { kind: 'world', axis: 'x' }, count: 3, spacing: 10 });
  P.addFeature(part, 'fillet', { edges: [{ faces: [e1.id + '.end', e1.id + '.side:' + rect.lines[0]], at: [20, 10, 0] }], r: 2 });
  const p = PP.paramsOf(part);
  PR.setVar(p, 'width', '40');
  assert.ok(PR.setLink(p, PP.partAdapter, part, s1.id + '.' + (dim.id ?? dim), 'width').ok, 'sketch dimension link');
  assert.ok(PR.setLink(p, PP.partAdapter, part, e1.id + '.depth', 'width/4').ok, 'depth equation');
  return part;
}

const part = plate();
const [sk1, ex, sk2, hole, pat, fil] = part.features.map((f) => f.name);
fs.writeFileSync(at('plate.partcraft.json'), P.toJSON(part));

{ // history
  const h = json('history', 'plate.partcraft.json');
  assert.deepEqual(h.steps.map((s) => [s.n, s.name, s.state]), [sk1, ex, sk2, hole, pat, fil].map((name, i) => [i + 1, name, 'built']));
  const by = Object.fromEntries(h.steps.map((s) => [s.name, s]));
  assert.deepEqual(by[sk1].on, []); assert.deepEqual(by[ex].on, [sk1]); assert.deepEqual(by[sk2].on, [ex]);
  assert.deepEqual(by[hole].on, [ex, sk2]); assert.deepEqual(by[pat].on, [hole]); assert.deepEqual(by[fil].on, [ex]);
  assert.equal(by[sk1].sketch.curves, 4); assert.equal(by[sk1].sketch.dimensions, 1); assert.ok(by[sk1].sketch.relations > 0); assert.equal(by[sk1].sketch.fullyDefined, false); assert.ok(by[sk1].sketch.dof > 0);
  const t = text('history', 'plate.partcraft.json');
  assert.match(t, new RegExp(`${pat}\\s+.*built\\s+on: ${hole}`)); assert.match(t, /4 curves, 1 dimension, .* degrees? of freedom/);
  assert.equal(t.trim().split('\n').length, 7);
  ok('history: six steps in order, each with what it is built on; the sketch counts');
}
{ // deps on steps
  const d = json('deps', 'plate.partcraft.json', sk1);
  assert.deepEqual(d.usedBy, [ex]); assert.deepEqual(d.downstream, [ex, sk2, hole, pat, fil]); assert.deepEqual(d.builtOn, []);
  const f = json('deps', 'plate.partcraft.json', fil);
  assert.deepEqual(f.downstream, []); assert.deepEqual(f.usedBy, []); assert.deepEqual(f.builtOn, [sk1, ex]);
  assert.match(text('deps', 'plate.partcraft.json', fil), /Nothing depends on it\./);
  assert.deepEqual(json('deps', 'plate.partcraft.json', pat).builtOn, [sk1, ex, sk2, hole]);
  assert.deepEqual(json('deps', 'plate.partcraft.json', ex.toLowerCase()).usedBy, [sk2, hole, fil]);
  ok('deps of a step: built on, used by, downstream');
}
{ // deps on a parameter
  const d = json('deps', 'plate.partcraft.json', 'width');
  assert.deepEqual(d.equations.map((e) => e.expr).sort(), ['width', 'width/4']);
  assert.deepEqual(d.steps, [sk1, ex]); assert.deepEqual(d.downstream, [sk2, hole, pat, fil]);
  const t = text('deps', 'plate.partcraft.json', 'width');
  assert.match(t, /Equations that use it:[\s\S]*width\/4[\s\S]*Steps whose numbers it drives:[\s\S]*Everything downstream:/);
  ok('deps of a parameter: equations, driven steps, downstream');
}
{ // exit codes, names
  const r = run('deps', 'plate.partcraft.json', 'widht');
  assert.equal(r.code, 2, r.out); assert.match(r.out, /Nearest names: width/);
  const clash = plate(); clash.features[1].name = 'width';
  fs.writeFileSync(at('clash.partcraft.json'), P.toJSON(clash));
  const c = run('deps', 'clash.partcraft.json', 'width');
  assert.equal(c.code, 2, c.out); assert.match(c.out, /--step or --param/);
  assert.equal(json('deps', 'clash.partcraft.json', 'width', '--step').step.kind, 'Extrude');
  assert.equal(json('deps', 'clash.partcraft.json', 'width', '--param').param.name, 'width');
  assert.equal(run('deps', 'plate.partcraft.json').code, 2);
  assert.equal(run('history', 'missing.partcraft.json').code, 2);
  ok('unknown and double names, --step and --param, exit 2');
}
{ // suppressed and rolled back
  const q = plate();
  q.features[3].suppressed = true;
  q.rollback = 5;
  fs.writeFileSync(at('rolled.partcraft.json'), P.toJSON(q));
  for (const flags of [[], ['--no-build']]) {
    const r = run('history', 'rolled.partcraft.json', '--json', ...flags), h = JSON.parse(r.stdout);
    assert.equal(h.steps[3].state, 'suppressed'); assert.equal(h.steps[5].state, 'after the bar');
    if (flags.length) assert.deepEqual([h.steps[0].state, r.code], [null, 0]);
    else { assert.equal(h.steps[4].state, 'failed'); assert.ok(h.steps[4].message); assert.equal(r.code, 1, r.out); }
  }
  ok('history: suppressed, after the bar, failed with its message; --no-build leaves the rest empty');
}
{ // assembly
  const box = () => { const q = P.newPart('Block'), sk = S.newSketch(); S.addRect(sk, [0, 0], [10, 10]); P.addFeature(q, 'extrude', { sketch: P.addFeature(q, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }).id, depth: 10 }); return q; };
  const asm = A.newAssembly('Stack');
  const a = A.insertPart(asm, box()), b = A.insertPart(asm, null, { pid: a.part, place: V.translation([20, 0, 0]) }), c = A.insertPart(asm, Object.assign(box(), { name: 'Cap' }), { place: V.translation([40, 0, 0]) });
  const end = (i) => ({ inst: i.id, plane: { kind: 'face', feature: asm.parts[i.part].part.features[1].id, face: 'end' } });
  A.addJoint(asm, 'rigid', end(a), end(b)); A.addJoint(asm, 'revolute', end(b), end(c));
  fs.writeFileSync(at('stack.partcraft-asm.json'), A.toJSON(asm));
  const h = json('history', 'stack.partcraft-asm.json');
  assert.deepEqual(h.parts.map((p) => [p.name, p.copies, p.fixed]), [['Block', 2, true], ['Cap', 1, false]]);
  assert.deepEqual(h.parts[0].instances.map((i) => i.fixed), [true, false]);
  assert.deepEqual(h.joints.map((j) => j.parts), [[a.name, b.name], [b.name, c.name]]);
  assert.match(text('history', 'stack.partcraft-asm.json'), /Joints\n.*Rigid1 \(Rigid\)/);
  const d = json('deps', 'stack.partcraft-asm.json', b.name);
  assert.equal(d.joints.length, 2); assert.deepEqual(d.tiedTo, [a.name, c.name]);
  assert.match(text('deps', 'stack.partcraft-asm.json', b.name), /Rigid1[\s\S]*Revolute1[\s\S]*Ties it to:/);
  assert.equal(run('deps', 'stack.partcraft-asm.json', 'Nothing').code, 2);
  // the two copies stand in a sub-assembly of their own
  const S2 = await import(path.join(DEV, 'asm-sub.js'));
  const top = A.newAssembly('Machine'); A.insertPart(top, box()); S2.insertSub(top, A.readAssembly(A.toJSON(asm)), {});
  fs.writeFileSync(at('machine.partcraft-asm.json'), A.toJSON(top));
  const m = json('history', 'machine.partcraft-asm.json');
  assert.equal(m.subs.length, 1); assert.equal(m.subs[0].joints.length, 2); assert.equal(m.joints.length, 0);
  assert.match(text('history', 'machine.partcraft-asm.json'), /Sub-assemblies\n\s+\S+.*\n\s+Parts/);
  ok('assembly: parts, joints, sub-assemblies; deps of the middle part lists both joints');
}
{ // ties of an assembly part other than joints
  const G = await import(path.join(DEV, 'asm-groups.js')), Pt = await import(path.join(DEV, 'asm-pattern.js')), C = await import(path.join(DEV, 'asm-couple.js'));
  const asm = A.readAssembly(fs.readFileSync(at('stack.partcraft-asm.json'), 'utf8'));
  const [a, b, c] = asm.instances;
  const block = () => { const q = P.newPart('Pin'), sk = S.newSketch(); S.addRect(sk, [0, 0], [2, 2]); P.addFeature(q, 'extrude', { sketch: P.addFeature(q, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }).id, depth: 8 }); return q; };
  const pin = A.insertPart(asm, block(), { place: V.translation([0, 40, 0]) }), plate = A.insertPart(asm, Object.assign(block(), { name: 'Base' }), { place: V.translation([0, 60, 0]) });
  G.makeGroup(asm, [pin.id, plate.id], new Map(asm.instances.map((i) => [i.id, i.place])), 'Frame');
  const solo = A.insertPart(asm, Object.assign(block(), { name: 'Peg' }), { place: V.translation([0, 80, 0]) });
  Pt.addPattern(asm, solo.id, { kind: 'linear', count: 3, spacing: 10, dir: [1, 0, 0] });
  const d4 = A.insertPart(asm, Object.assign(block(), { name: 'Wheel' }), { place: V.translation([0, 100, 0]) });
  const end = (i) => ({ inst: i.id, plane: { kind: 'face', feature: asm.parts[i.part].part.features[1].id, face: 'end' } });
  const j3 = A.addJoint(asm, 'revolute', end(a), end(d4));
  C.addCoupling(asm, 'gear', { joint: asm.joints[1].id, key: 'angle' }, { joint: j3.id, key: 'angle' }, { za: 20, zb: 40 });
  asm.parts[c.part].link = { file: 'cap.partcraft.json', hash: '0'.repeat(16), local: '0'.repeat(16) };
  fs.writeFileSync(at('ties.partcraft-asm.json'), A.toJSON(asm));
  const kinds = (name) => json('deps', 'ties.partcraft-asm.json', name);
  const g = kinds(pin.name); assert.deepEqual(g.links.map((l) => [l.kind, l.name]), [['group', 'Frame']]); assert.deepEqual(g.tiedTo, [plate.name]);
  const pg = kinds(solo.name); assert.deepEqual(pg.links.map((l) => l.kind), ['pattern']); assert.equal(pg.tiedTo.length, 2);
  const cp = kinds(c.name); assert.deepEqual(cp.links.map((l) => l.kind), ['coupling', 'file']); assert.deepEqual(cp.tiedTo, [a.name, b.name, d4.name]);
  assert.match(text('deps', 'ties.partcraft-asm.json', c.name), /joint coupling \S+.*\n.*linked to the file cap\.partcraft\.json/);
  assert.match(text('history', 'ties.partcraft-asm.json'), /Cap\s+cap\.partcraft\.json\s+1 copy/);
  ok('deps of an assembly part: rigid group, component pattern, joint coupling, linked file');
}
{ // another program's file that comes as a part with steps
  fs.writeFileSync(at('plate.FCStd'), plateDocument());
  const h = json('history', 'plate.FCStd');
  assert.equal(h.kind, 'part'); assert.ok(h.steps.length >= 4, JSON.stringify(h.steps));
  const first = h.steps[0].name, d = json('deps', 'plate.FCStd', first);
  assert.deepEqual(d.usedBy, [h.steps[1].name]); assert.deepEqual(h.steps[3].on, [h.steps[2].name]);
  ok('a .FCStd whose steps match: history and deps as for a part');
}
{ // another program's file read as names only
  fs.writeFileSync(at('box.sldprt'), SW.box());
  const h = json('history', 'box.sldprt');
  assert.equal(h.kind, 'names'); assert.match(h.note, /steps themselves were not read/);
  const d = run('deps', 'box.sldprt', 'x');
  assert.equal(d.code, 1, d.out); assert.match(d.out, /steps themselves were not read/);
  ok('a .sldprt: history prints the names and says the steps were not read; deps refuses with exit 1');
}
if (keep < 0) fs.rmSync(TMP, { recursive: true, force: true });
console.log(n + ' checks passed');
