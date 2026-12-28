#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-crash.mjs — what the engine does after a WebAssembly trap (lib/kernel-smlib/index.js, crashed / revive): the operation
 * is refused (krn.err.failed, cause 'engine_crash'), every handle is dead, and
 *   without a spare instance  the engine is not loaded until ready() has loaded a fresh one;
 *   with one (spare: true)    the error says recovered: true and the very next call works, on the spare; ready() loads the next
 *                             spare, so a second trap is taken the same way.
 * The trap is a module call made to throw a WebAssembly.RuntimeError (the module is wrapped; the engine cannot tell).
 *   SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-crash.mjs
 */
import { pathToFileURL } from 'node:url';
import { modulePath } from './engine-node.mjs';
import { createSmlibEngine } from '../../lib/kernel-smlib/index.js';

let pass = 0, fail = 0;
const ok = (name, cond, note = '') => { if (cond) { pass++; console.log('pass ', name); } else { fail++; console.log('FAIL ', name, note); } };
const factory = (await import(pathToFileURL(modulePath).href)).default;
let trapOn = null, loads = 0;
const load = () => factory().then((M) => { loads++; return new Proxy(M, { get(t, k) {
  const v = t[k];
  if (typeof v !== 'function') return v;
  return (...a) => { if (k === trapOn) { trapOn = null; throw new WebAssembly.RuntimeError('unreachable'); } return v.apply(t, a); };
} }); });
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };
const box = (E, x = 0) => E.primitive('box', { corner: [x, 0, 0], size: [2, 2, 2] }, {}).solid;

{ // ---- no spare: as before
  const E = createSmlibEngine({ load });
  await E.ready();
  ok('no spare: one instance loaded', loads === 1);
  const a = box(E), b = box(E, 1);
  trapOn = 'boolean';
  const e = thrown(() => E.boolean(a, b, 'union', {}));
  ok('no spare: the operation is refused as a crash', e && e.code === 'krn.err.failed' && e.vars.cause === 'engine_crash' && e.vars.vars.recovered === false, e && JSON.stringify(e.vars));
  ok('no spare: not loaded', E.loaded === false);
  const n = thrown(() => box(E));
  ok('no spare: the next call says not ready', n && n.code === 'krn.err.not_ready', n && n.code);
  await E.ready();
  ok('no spare: ready() loads a fresh instance', E.loaded === true && loads === 2);
  const h = thrown(() => E.measure(a));
  ok('no spare: an old handle is dead', h && h.code === 'krn.err.handle', h && h.code);
  const r = E.boolean(box(E), box(E, 1), 'union', {});
  ok('no spare: the fresh instance works', Math.abs(r.volume - 12) < 1e-9, r.volume);
  ok('no spare: it holds only what was made in it', E.live().native === 3, JSON.stringify(E.live()));
}
{ // ---- a spare instance
  loads = 0;
  const E = createSmlibEngine({ load, spare: true });
  await E.ready();
  ok('spare: two instances loaded', loads === 2);
  const a = box(E), b = box(E, 1);
  trapOn = 'boolean';
  const e = thrown(() => E.boolean(a, b, 'union', {}));
  ok('spare: the operation is refused, and the engine says it goes on', e && e.code === 'krn.err.failed' && e.vars.cause === 'engine_crash' && e.vars.vars.recovered === true, e && JSON.stringify(e.vars));
  const h = thrown(() => E.measure(a));
  ok('spare: an old handle is dead', h && h.code === 'krn.err.handle', h && h.code);
  ok('spare: loaded again at the next call', E.loaded === true);
  const r = E.boolean(box(E), box(E, 1), 'union', {});
  ok('spare: the next operation works, with no ready() between', Math.abs(r.volume - 12) < 1e-9, r.volume);
  ok('spare: the fresh instance holds only what was made in it', E.live().native === 3 && E.live().handles === 3, JSON.stringify(E.live()));
  ok('spare: no third instance yet', loads === 2);
  // a second trap before ready() was called again: no spare is left
  trapOn = 'box';
  const e2 = thrown(() => box(E));
  ok('spare: a second trap with the spare used up is a crash', e2 && e2.vars.cause === 'engine_crash' && e2.vars.vars.recovered === false && E.loaded === false, e2 && JSON.stringify(e2.vars));
  await E.ready();
  ok('spare: ready() loads an instance and the next spare', loads === 4 && E.loaded === true, String(loads));
  const s = box(E);
  trapOn = 'measure';
  const e3 = thrown(() => E.measure(s, { by: 'kernel', accuracy: 1e-8 }));
  ok('spare: the next trap is taken the same way', e3 && e3.vars.cause === 'engine_crash' && e3.vars.vars.recovered === true, e3 && JSON.stringify(e3.vars));
  ok('spare: and the engine works', Math.abs(E.measure(box(E)).volume - 8) < 1e-9);
  // a trap inside an operation that makes its own calls (a Boolean's checks): the handles it held are never used on the spare
  await E.ready();
  const p = box(E), q = box(E, 1);
  trapOn = 'stats';
  const e4 = thrown(() => E.boolean(p, q, 'subtract', {}));
  ok('spare: a trap deep inside an operation comes out as the crash it was', e4 && e4.code === 'krn.err.failed' && e4.vars.cause === 'engine_crash', e4 && (e4.code + ' ' + JSON.stringify(e4.vars)));
  ok('spare: and the engine works after it', Math.abs(E.measure(box(E)).volume - 8) < 1e-9 && E.live().native === 1, JSON.stringify(E.live()));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
