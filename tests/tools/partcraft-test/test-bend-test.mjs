#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bend-test.mjs — MW.1636 (bend-test.js): each check tripped and passed, the expected bend against the formula by hand, the
 * stiffness got back from a made-up measured bend, units, bad input refused with a reason, the assistant tool, and one strip built as a
 * part and solved in the simulation (the set-up of test-simulation.mjs) with its end bend within a few percent of the module's.
 *   node tools/partcraft-test/test-bend-test.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const BT = await import(DEV + 'bend-test.js');

let pass = 0, fail = 0;
const ok = (c, what) => { if (c) pass++; else { fail++; console.log('  FAIL ' + what); } };
const rel = (a, b, r = 1e-9) => Math.abs(a - b) <= r * Math.abs(b);
const refused = (fn, re) => { try { fn(); return false; } catch (e) { return e instanceof BT.BendTestError && re.test(e.message); } };

const G = 9.80665, P = 0.05 * G;
const base = { width: 20, thickness: 3, free: 120, clamped: 30, load: { mass: 50, unit: 'g' }, material: 'pla' };
const run = (more = {}) => BT.checkBendTest({ ...base, ...more });
const chk = (r, id) => r.checks.find((c) => c.id === id);

// the figures against the formulas by hand
const r = run();
const I = 20 * 27 / 12;
ok(rel(r.I_mm4, I) && I === 45, 'I = b t³ / 12 = 45 mm⁴');
ok(rel(r.load_N, P), '50 g with standard gravity = 0.4903325 N');
ok(rel(r.expected_bend_mm, P * 120 ** 3 / (3 * 3600 * 45)) && rel(r.expected_bend_mm, 1.7434044, 1e-6), 'δ = P L³ / 3 E I = 1.7434 mm');
ok(rel(r.stress_MPa, 6 * P * 120 / (20 * 9)), 'σ = 6 P L / b t²');
ok(rel(r.strain, r.stress_MPa / 3600), 'strain = σ / E');
const wq = 1240e-9 * G * 60;
ok(rel(r.self_bend_mm, wq * 120 ** 4 / (8 * 3600 * 45)), 'own weight w L⁴ / 8 E I');
ok(r.ok && r.checks.length === 7 && r.checks.every((c) => c.ok === true && c.why === ''), 'acceptance strip 20 × 3 × 120, 50 g: every check passes');

// acceptance: 30 mm free is too short, and says why
const s = run({ free: 30 });
ok(!s.ok && chk(s, 'length').ok === false && /too short/.test(chk(s, 'length').why), '30 mm free: too short, with the reason');

// each check tripped, with the neighbour just inside passing
const trip = (id, bad, good) => ok(chk(run(bad), id).ok === false && chk(run(bad), id).why.length > 20 && chk(run(good), id).ok === true, id + ' trips and passes');
trip('length', { free: 44 }, { free: 45 });
trip('width', { width: 31 }, { width: 30 });
trip('stress', { load: { mass: 800, unit: 'g' }, material: { E: 3600, yield: 60, density: 1240 }, free: 400 }, {});
trip('bend', { load: { mass: 500 } }, {});
trip('clamp', { clamped: 14 }, { clamped: 15 });
trip('weight', { free: 300, load: { mass: 1 } }, {});
trip('readable', { material: 'al6061' }, {});
ok(chk(run({ limits: { minLengthRatio: 50 } }), 'length').ok === false, 'a passed-in limit is used');

// stiffness from a measured bend
const E = 2750, d = P * 120 ** 3 / (3 * E * 45);
const m = run({ measured: d });
ok(rel(m.stiffness_MPa, E) && m.listed_MPa === 3600 && rel(m.difference_percent, (E - 3600) / 36), 'E got back from the measured bend, and its distance from the listed value');
const n = run({ measured: d, material: {} });
ok(rel(n.stiffness_MPa, E) && n.listed_MPa === undefined && n.expected_bend_mm === null, 'no material: stiffness still worked out');
ok(chk(n, 'stress').ok === null && /no elastic limit/.test(chk(n, 'stress').why) && chk(n, 'weight').ok === null && chk(n, 'bend').ok === true && !n.ok, 'no elastic limit or density: not checked, with the reason, never a pass');
const q = run({ material: {} });
ok(['stress', 'bend', 'weight', 'readable'].every((id) => chk(q, id).ok === null && chk(q, id).why) && q.stiffness_MPa === undefined, 'no stiffness and no measurement: four checks not checked');
ok(chk(run({ material: { E: 3600, density: 1240 } }), 'stress').ok === null, 'no yield alone: stress not checked');

// units
const inch = BT.checkBendTest({ width: 20 / 25.4, thickness: 3 / 25.4, free: 120 / 25.4, clamped: 30 / 25.4, unit: 'in', load: { force: P / 4.4482216152605, unit: 'lbf' }, material: 'pla', measured: d / 25.4 });
ok(rel(inch.expected_bend_mm, r.expected_bend_mm) && rel(inch.stiffness_MPa, E), 'inches and lbf give the same figures');
ok(rel(run({ load: P }).load_N, P) && rel(run({ load: { force: 0.05, unit: 'kgf' } }).load_N, P) && rel(run({ load: { mass: 0.05, unit: 'kg' } }).load_N, P), 'load as N, kgf, kg');

// bad input refused with a reason
ok(refused(() => run({ width: 0 }), /width/) && refused(() => run({ thickness: -1 }), /thickness/) && refused(() => run({ free: NaN }), /free/) && refused(() => run({ clamped: undefined }), /clamped/) && refused(() => run({ free: '120' }), /free/) && refused(() => run({ free: 20000 }), /10000/), 'bad sizes');
ok(refused(() => run({ load: 0 }), /load/) && refused(() => run({ load: { mass: 5, unit: 'oz' } }), /load unit/) && refused(() => run({ load: null }), /load/), 'bad load');
ok(refused(() => run({ measured: -2 }), /measured/) && refused(() => run({ material: { E: -1 } }), /material/) && refused(() => run({ material: 'unobtainium' }), /material/) && refused(() => run({ unit: 'furlong' }), /unit/) && refused(() => run({ limits: { stressShare: 0 } }), /limit/), 'bad measured, material, unit, limit');
ok(refused(() => run({ width: 1e-200, thickness: 1e-200 }), /too large or too small|width/), 'numbers that underflow are refused');

// the assistant tool: same input, same output
const def = BT.BEND_TOOL_DEFS[0];
ok(def.name === 'bend_test_check' && def.group === 'read' && JSON.stringify(await def.exec({ ...base, measured: d })) === JSON.stringify(m.stiffness_MPa ? run({ measured: d }) : null), 'bend_test_check returns what the module returns');

// the strip solved in the simulation
{
  const VX = await import(DEV + 'fea.js');
  const S = await import(DEV + 'sketch.js');
  const PT = await import(DEV + 'part.js');
  const B = await import(DEV + 'brep.js');
  const { default: init } = await import(path.join(REPO, 'public_html/assets/vendor/replicad-opencascadejs/current/replicad_single.js'));
  const oc = await init({ print: () => {}, printErr: () => {} });
  const part = PT.newPart('Strip');
  const sk = S.newSketch(); S.addRect(sk, [0, 0], [120, 3]);
  const s1 = PT.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  PT.addFeature(part, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth: 18 });
  const regen = B.regenerateBrep(part, oc);
  const face = (nx) => regen.faces.findIndex((f) => f.type === 'plane' && f.n[0] * nx > 0.999);
  const res = VX.solveStudy({ mesh: regen.mesh, faces: regen.faces, material: 'pla', h: 1.5, elem: 'h8i', bcs: { constraints: [{ type: 'fixed', faces: [face(-1)] }], loads: [{ type: 'force', faces: [face(1)], total: P, dir: [0, -1, 0] }] } });
  const got = res.maxDisp.value, want = run({ width: 18 }).expected_bend_mm;   // 120 × 18 × 3 fits 1.5 mm cubes exactly
  console.log(`  simulation end bend ${got.toFixed(5)} mm, module ${want.toFixed(5)} mm (${((got / want - 1) * 100).toFixed(2)} %)`);
  ok(rel(got, want, 0.04), 'the simulation\'s end bend is within 4 % of the module\'s');
}

console.log(`test-bend-test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
