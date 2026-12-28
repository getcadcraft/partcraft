#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1808: `partcraft measure` — every configuration and every step as one table. node tools/partcraft-test/test-MW.1808-cli.mjs */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(ROOT, 'public_html/assets/apps/partcraft/dev');
(await import(path.join(DEV, 'i18n.js'))).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const P = await import(path.join(DEV, 'part.js')), S = await import(path.join(DEV, 'sketch.js'));
const PP = await import(path.join(DEV, 'params-part.js')), PR = await import(path.join(DEV, 'params.js')), CF = await import(path.join(DEV, 'configs.js'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1808-'));
const at = (f) => path.join(TMP, f);
let n = 0;
const ok = (what) => console.log('ok', ++n, what);
const run = (...args) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/partcraft-cli/partcraft.mjs'), 'measure', ...args], { encoding: 'utf8', cwd: TMP, timeout: 100000 }); return { code: r.status, out: r.stdout, err: r.stderr }; };
const json = (...args) => { const r = run(...args, '--json'); return { code: r.code, ...JSON.parse(r.out) }; };
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} is not ${b}`);

/** A 100 × 50 × 10 plate, then one 10 mm through hole; the length is the parameter L; configurations short and long. */
export function plate() {
  const part = P.newPart('Plate');
  const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 50]);
  const base = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: base.id, depth: 10 });
  const hs = S.newSketch(); S.addCircle(hs, [30, 25], 5);
  const holeSk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: hs });
  P.addFeature(part, 'extrude', { sketch: holeSk.id, depth: 10, op: 'cut', reverse: true });
  return part;
}

const part = plate();
// drive the rectangle's length by the parameter L: dimension it, then link it
const p = PP.paramsOf(part);
const made = PR.setVar(p, 'L', '100');
assert.ok(made.ok, made.error);
const sk = part.features[0].sketch;
const bottom = sk.entities.find((e) => e.type === 'line' && S.pointXY(sk, e.p1)[1] === 0 && S.pointXY(sk, e.p2)[1] === 0);
assert.ok(bottom, 'the bottom line');
const len = S.addConstraint(sk, 'distance', [bottom.id], 100);
p.links.push({ target: `${part.features[0].id}.${len.id}`, expr: 'L' });
S.addConstraint(sk, 'fix', [bottom.p1]);   // the corner at the origin stays: the plate grows to the right
part.configs = { rows: [{ name: 'short', values: { L: 60 } }, { name: 'long', values: { L: 200 } }], active: null };
P.readPart(P.toJSON(part));   // the file opens

const file = 'plate.partcraft.json';
fs.writeFileSync(at(file), P.toJSON(part));
const hash = () => crypto.createHash('sha256').update(fs.readFileSync(at(file))).digest('hex');
const before = hash();
const HOLE = Math.PI * 25 * 10, vol = (L) => L * 50 * 10 - HOLE;

{
  const r = json(file, '--each-config', '--kernel', 'exact');
  assert.equal(r.code, 0, JSON.stringify(r));
  assert.deepEqual(r.rows.map((x) => x.config), ['short', 'long']);
  near(r.rows[0].volume, vol(60), 1e-9); near(r.rows[1].volume, vol(200), 1e-9);
  near(r.rows[1].size[0], 200, 1e-9);
  near(r.rows[1].centerOfMass[0], (200 * 50 * 10 * 100 - HOLE * 30) / vol(200), 1e-8);   // the hand sum: plate less hole assert.equal(r.rows[0].bodies, 1); assert.equal(r.rows[0].mass, null);
  ok('each configuration with Exact Solids: the hand sums');
  const saved = json(file, '--kernel', 'exact');
  assert.equal(saved.rows.length, 1); assert.equal(saved.rows[0].config, ''); assert.equal(saved.rows[0].upto, null);
  near(saved.rows[0].volume, vol(100), 1e-9);
  ok('the part as saved is one line');
  const t = run(file, '--each-config');
  assert.equal(t.code, 0, t.out + t.err);
  assert.match(t.out, /short/); assert.match(t.out, /long/); assert.match(t.out, /no material/);
  assert.equal(t.out.match(/no material/g).length, 1);
  ok('the table, and the material note once');
}
{
  const r = json(file, '--each-step', '--kernel', 'mesh');
  assert.equal(r.code, 0, JSON.stringify(r));
  assert.deepEqual(r.rows.map((x) => x.upto), part.features.map((f) => f.name));
  assert.equal(r.rows[0].volume, 0); assert.equal(r.rows[0].bodies, 0);
  near(r.rows[1].volume, 50000, 1e-9); near(r.rows[2].volume, 50000, 1e-9);
  near(r.rows[1].volume - r.rows[3].volume, HOLE, 0.01);
  near(r.rows[1].centerOfMass[1], 5, 1e-9);   // Y is up: the thickness
  assert.ok(r.notes.some((x) => /mesh kernel/.test(x)));
  ok('each step: the plate, then less the hole (facets), with the kernel note');
  const one = json(file, '--upto', part.features[1].name, '--config', 'LONG', '--kernel', 'exact');
  assert.equal(one.rows.length, 1); near(one.rows[0].volume, 100000, 1e-9); assert.equal(one.rows[0].config, 'long');
  const both = json(file, '--each-config', '--each-step', '--kernel', 'exact');
  assert.equal(both.rows.length, 8); assert.deepEqual(both.rows.map((x) => x.config), ['short', 'short', 'short', 'short', 'long', 'long', 'long', 'long']);
  ok('--upto with --config, and a block per configuration');
}
{
  const c = run(file, '--each-config', '--kernel', 'exact', '--csv'), j = json(file, '--each-config', '--kernel', 'exact');
  const [head, ...body] = c.out.trim().split('\n').map((l) => l.split(','));
  assert.deepEqual(head, 'config,upto,bodies,volume_mm3,area_mm2,mass_g,com_x_mm,com_y_mm,com_z_mm,size_x_mm,size_y_mm,size_z_mm,error'.split(','));
  body.forEach((row, i) => {
    const x = j.rows[i];
    assert.deepEqual(row.slice(2, 12), [x.bodies, x.volume, x.area, x.mass, ...x.centerOfMass, ...x.size].map((v) => (v === null ? '' : String(v))));
  });
  const m = json(file, '--unit', 'in', '--kernel', 'exact');
  near(m.rows[0].volume, vol(100) / 25.4 ** 3, 1e-9); near(m.rows[0].size[2], 50 / 25.4, 1e-9); assert.equal(m.massUnit, 'lb');
  const inch = structuredClone(part); inch.sizeUnits = { unit: 'cm' };
  fs.writeFileSync(at('cm.partcraft.json'), P.toJSON(inch));
  const c10 = json('cm.partcraft.json', '--kernel', 'exact');
  assert.equal(c10.unit, 'cm'); near(c10.rows[0].volume, vol(100) / 1000, 1e-9);
  assert.equal(json('cm.partcraft.json', '--unit', 'mm', '--kernel', 'exact').unit, 'mm');
  ok('--csv and --json hold the same numbers; --unit in; the part’s own unit without --unit');
}
{
  const withMat = structuredClone(part); withMat.material = { name: 'Steel', density: 7.85 };
  fs.writeFileSync(at('steel.partcraft.json'), P.toJSON(withMat));
  const r = json('steel.partcraft.json', '--each-config', '--kernel', 'exact');
  for (const x of r.rows) near(x.mass, x.volume * 7.85 / 1000, 1e-12);
  assert.doesNotMatch(run('steel.partcraft.json').out, /no material/);
  near(json('steel.partcraft.json', '--unit', 'm', '--kernel', 'exact').rows[0].mass, vol(100) * 7.85 / 1e6, 1e-9);
  ok('mass = volume × density');
}
{
  const bad = structuredClone(part); bad.configs.rows.push({ name: 'broken', values: { L: -5 } });
  fs.writeFileSync(at('bad.partcraft.json'), P.toJSON(bad));
  const r = json('bad.partcraft.json', '--each-config', '--kernel', 'exact');
  assert.equal(r.code, 1, JSON.stringify(r));
  assert.ok(r.rows[2].error && r.rows[2].error.startsWith(part.features[0].name + ': '), JSON.stringify(r.rows[2]));
  assert.equal(r.rows[2].volume, null); near(r.rows[1].volume, vol(200), 1e-9);
  const t = run('bad.partcraft.json', '--each-config');
  assert.equal(t.code, 1); assert.match(t.out, /broken .*not built: /);
  ok('a broken configuration names its step, the others are measured, exit 1');
}
{
  // a configuration that switches the hole off: its step is not a line, and the plate is whole
  const off = structuredClone(part); off.configs.rows.push({ name: 'blank', values: { L: 100 }, off: [off.features[3].id] });
  fs.writeFileSync(at('off.partcraft.json'), P.toJSON(off));
  const r = json('off.partcraft.json', '--config', 'blank', '--each-step', '--kernel', 'exact');
  assert.equal(r.rows.length, 3); near(r.rows[2].volume, 50000, 1e-9);
  const rolled = structuredClone(part); rolled.rollback = 2;
  fs.writeFileSync(at('rolled.partcraft.json'), P.toJSON(rolled));
  const b = json('rolled.partcraft.json', '--kernel', 'exact');
  assert.equal(b.rows[0].upto, part.features[1].name); near(b.rows[0].volume, 50000, 1e-9);
  ok('a switched-off step is skipped; the rollback bar holds');
  for (const [args, re] of [[['--config', 'medium'], /short, long/], [['--upto', 'Nothing'], new RegExp(part.features[0].name)], [['--config', 'short', '--each-config'], /not both/], [['--unit', 'cm'], /mm, m or in/]]) {
    const x = run(file, ...args);
    assert.equal(x.code, 2, x.out + x.err); assert.match(x.err, re);
  }
  ok('unknown configuration or step: exit 2 with the names');
}
assert.equal(hash(), before);
ok('the part file’s bytes are unchanged');
fs.rmSync(TMP, { recursive: true, force: true });
console.log(n + ' checks passed');
