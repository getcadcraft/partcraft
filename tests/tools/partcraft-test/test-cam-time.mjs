#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-cam-time.mjs — PartCraft's cycle time with acceleration (cam-sim.js cycleTime, planRun; 0.16 MW.1757) against
 * times worked by hand. Synthetic paths only: no kernel.
 *   node tools/partcraft-test/test-cam-time.mjs [--verbose]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.join(HERE, '../../public_html/assets/apps/partcraft/dev/');

export async function runCamTimeTests({ ok, section, near }) {
  const CS = await import(DEV + 'cam-sim.js');
  const C = await import(DEV + 'cam.js');
  const M = await import(DEV + 'cam-machlib.js');
  const at = (x, y, z = 0) => [x, y, z];
  const feed = (x, y, f = 600, z = 0) => ({ k: 'feed', p: at(x, y, z), f });
  const start = { k: 'rapid', p: at(0, 0) };   // the first move only says where the path begins
  const ph = (moves, more = {}) => ({ op: { id: 'a' }, tool: { id: 't1' }, moves: [start, ...moves], ...more });
  const setup = (accel, cornerTol) => ({ machine: { rapid: 6000, toolChange: 15, ...(accel === undefined ? {} : { accel }), ...(cornerTol === undefined ? {} : { cornerTol }) } });
  const time = (paths, a, tol) => CS.cycleTime({ paths }, setup(a, tol));

  section('cycle time: a square, by hand');
  const square = [ph([feed(100, 0), feed(100, 100), feed(0, 100), feed(0, 0)])];
  const old = time(square);
  ok(near(old.seconds, 40, 1e-9) && !('plain' in old) && !('accel' in old), 'no acceleration: 400 mm at 10 mm/s, and nothing new in the result');
  ok(JSON.stringify(time(square, 100)) === JSON.stringify(old) && JSON.stringify(time(square, undefined, 0.05)) === JSON.stringify(old), 'one field alone changes nothing');
  // corner: v² = a·tol·h/(1−h) with h = cos 45°; ends at rest
  const h = Math.SQRT1_2, vc = Math.sqrt(100 * 0.05 * h / (1 - h)), V = 10, a = 100;
  const t1 = V / a + (V - vc) / a + (100 - V * V / (2 * a) - (V * V - vc * vc) / (2 * a)) / V;
  const t2 = 2 * (V - vc) / a + (100 - (V * V - vc * vc) / a) / V;
  const got = time(square, 100, 0.05);
  ok(near(got.seconds, 2 * t1 + 2 * t2, 1e-9) && near(got.plain, 40, 1e-9) && got.seconds > 40.2, `a square at 100 mm/s² and 0.05 mm: ${got.seconds.toFixed(4)} s by hand ${(2 * t1 + 2 * t2).toFixed(4)}`);
  ok(near(got.feed, got.seconds, 1e-9) && near(got.perOp.a, got.seconds, 1e-9), 'the operation and feed totals are the planned ones');
  ok(Math.abs(time(square, 100000, 0.05).seconds / 40 - 1) < 0.01, 'a very quick machine comes within one percent of the plain time');

  section('cycle time: corners, arcs, stops');
  ok(CS.cornerSpeed([1, 0, 0], [1, 0, 0], 100, 0.05) === Infinity && CS.cornerSpeed([1, 0, 0], [-1, 0, 0], 100, 0.05) === 0, 'straight on is free, a reversal stops');
  ok(near(time([ph([feed(100, 0), feed(0, 0)])], 100, 0.05).seconds, 2 * 10.1, 1e-9), 'out and back: two runs from rest to rest');
  ok(near(time([ph([feed(50, 0), feed(100, 0)])], 100, 0.05).seconds, 10.1, 1e-9), 'a straight run in two moves is not slowed in the middle');
  const circle = [{ op: { id: 'a' }, tool: { id: 't1' }, moves: [{ k: 'rapid', p: at(1, 0) }, { k: 'arc', p: at(1, 0), c: at(0, 0), sw: 2 * Math.PI, f: 6000 }] }];
  ok(near(time(circle, 100, 0.05).seconds, 2 * Math.PI / 10 + 0.1, 1e-9), 'a 1 mm circle is held to v² = a·r');
  const drill = (dwell) => [{ op: { id: 'd' }, tool: { id: 't1' }, moves: [{ k: 'cycle', kind: 'drill', init: 5, f: 600, dwell, holes: [{ at: [0, 0], r: 2, z: -8, q: 0, ret: 'init' }, { at: [20, 0], r: 2, z: -8, q: 0, ret: 'init' }] }] }];
  const d0 = time(drill(0), 100, 0.05), d1 = time(drill(1.5), 100, 0.05);
  ok(near(d1.plain - d0.plain, 3, 1e-9) && d1.seconds - d0.seconds >= 3 - 1e-9 && d1.seconds > d1.plain, 'a dwell is counted, and the tool stops for it');
  const tap = drill(0); tap[0].moves[0].kind = 'tap';
  ok(near(time(tap, 100, 0.05).feed, time(tap).feed, 1e-9), 'tapping is fed by the spindle: plain time');
  const lathe = [{ op: { id: 'l' }, tool: { id: 't1' }, kind: 'lathe', speeds: { css: null, fixedRpm: 500 }, moves: [{ k: 'rapid', p: at(10, 0) }, { k: 'feed', p: [10, 0, -20], f: 0.2 }, { k: 'thread', p: [10, 0, -30], f: 1.5 }] }];
  ok(near(time(lathe, 100, 0.05).feed, time(lathe).feed, 1e-9), 'lathe feeds and threading keep the plain time');
  const two = [...square, ph([feed(10, 0)], { op: { id: 'b' }, tool: { id: 't2' } })];
  ok(near(time(two, 100, 0.05).seconds, got.seconds + 1.1 + 15, 1e-9), 'a tool change stops and adds its time');

  section('cycle time: setup and machine fields');
  const s = C.newSetup();
  ok(!('accel' in C.readSetup(s).machine), 'a setup without the fields reads as before');
  s.machine.accel = 500; s.machine.cornerTol = 0.05;
  const back = C.readSetup(JSON.parse(JSON.stringify(s)));
  ok(back.machine.accel === 500 && back.machine.cornerTol === 0.05, 'the setup keeps both');
  const fails = (fn) => { try { fn(); return false; } catch { return true; } };
  ok(fails(() => C.readSetup({ ...s, machine: { ...s.machine, accel: 0 } })) && fails(() => C.readSetup({ ...s, machine: { ...s.machine, cornerTol: 50 } })), 'a value out of range is refused');
  const def = M.readMachineDef(M.newMachineDef({ name: 'Q', accel: 800, cornerTol: 0.02 })), plain = M.readMachineDef(M.newMachineDef({ name: 'P' }));
  ok(def.accel === 800 && def.cornerTol === 0.02 && !('accel' in plain) && M.readMachines(M.exportMachines([def]))[0].accel === 800 && M.MACHINE_VERSION === 1, 'a machine keeps them in its library file (same version)');
  const m = C.newSetup().machine;
  M.applyMachineDef(m, def);
  ok(m.accel === 800 && m.cornerTol === 0.02 && M.changedFromMachine(m).length === 0, 'choosing a machine fills Setup');
  m.accel = 100;
  ok(M.changedFromMachine(m).join() === 'accel', 'a value typed over is named');
  M.applyMachineDef(m, plain);
  ok(!('accel' in m) && !('cornerTol' in m) && M.changedFromMachine(m).length === 0, 'a machine without them clears them');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  let pass = 0, fail = 0;
  const verbose = process.argv.includes('--verbose');
  await runCamTimeTests({
    ok: (c, m) => { if (c) { pass++; if (verbose) console.log('  ok ' + m); } else { fail++; console.log('  FAIL ' + m); } },
    section: (n) => console.log(n),
    near: (a, b, e) => Math.abs(a - b) <= e,
  });
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
