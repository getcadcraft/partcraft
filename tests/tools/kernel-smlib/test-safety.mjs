#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-safety.mjs — the checks an app switches on so that what it shows is as safe as a benchmark run (lib/kernel-smlib/index.js):
 *   measure      `verified` says whether the number was checked; opts.verify takes SMLib's own integral twice (measureTwice) and
 *                keeps the answer; opts.verifyBudget (ms) ends a check that runs long as a refusal (cause measure_unverified,
 *                why 'time'), and the next call with time checks again.
 *   boolean      opts.bounds 'exact' holds the volume bounds with measure: false (the operands and the result measured by cc-nurbs).
 *   boolean      a difference that leaves nothing is refused with the cause bool_empty (not as a kernel fault).
 *   made solids  an extrude, revolve, sweep or loft whose face names came from the binding's own interior point (insidePoint's
 *                fallback, counted by the module's insideFallbacks) is handed out only verified, and says insideFallback.
 * The module is wrapped (as in test-crash.mjs) to count a fallback that did not happen, and to hand back a wrong Boolean.
 *   SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-safety.mjs
 */
import { pathToFileURL } from 'node:url';
import { modulePath } from './engine-node.mjs';
import { createSmlibEngine } from '../../lib/kernel-smlib/index.js';
import * as N from '../../lib/nurbs/index.js';

let pass = 0, fail = 0;
const ok = (name, cond, note = '') => { if (cond) { pass++; console.log('pass ', name); } else { fail++; console.log('FAIL ', name, note); } };
const factory = (await import(pathToFileURL(modulePath).href)).default;
const fake = { fallbackOn: null, extra: 0, swap: null };
const load = () => factory().then((M) => new Proxy(M, { get(t, k) {
  const v = t[k];
  if (k === 'insideFallbacks') return typeof v === 'function' ? () => v.call(t) + fake.extra : (fake.extra || fake.fallbackOn ? () => fake.extra : v);
  if (typeof v !== 'function') return v;
  return (...a) => {
    if (k === fake.fallbackOn) { fake.fallbackOn = null; fake.extra++; }
    if (fake.swap && k === fake.swap.on) return fake.swap.with(v.bind(t), a);
    return v.apply(t, a);
  };
} }));
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };
const E = createSmlibEngine({ nurbs: N, load });
await E.ready();
const box = (x = 0, s = 2) => E.primitive('box', { corner: [x, 0, 0], size: [s, s, s] }, { measure: false }).solid;

{ // ---- measure: verified
  const b = E.primitive('box', { corner: [0, 0, 0], size: [50, 50, 30] }, { measure: false }).solid;
  const plain = E.measure(b);
  ok('an analytic solid is measured exactly and says verified', plain.method === 'exact' && plain.verified === true && Math.abs(plain.volume - 75000) < 1e-6, JSON.stringify(plain));
  const top = E.edges(b).edges.filter((e) => e.faces.some((n) => n.endsWith('zmax'))).map((e) => e.index);
  const f = E.feature('fillet', b, { edges: top, radius: 5 }, { measure: false }).solid;
  const m0 = E.measure(f);
  ok('a solid with fitted geometry: the plain measure is the kernel integral and says not verified', m0.by === 'kernel' && m0.verified === false, JSON.stringify({ by: m0.by, verified: m0.verified }));
  const late = thrown(() => E.measure(f, { verify: true, verifyBudget: 0.0001 }));
  ok('a check that runs out of its time budget is a refusal that says so', late && late.code === 'krn.err.failed' && late.vars.cause === 'measure_unverified' && late.vars.vars.why === 'time', late && JSON.stringify(late.vars));
  const t0 = performance.now(), m1 = E.measure(f, { verify: true }), ms1 = performance.now() - t0;
  ok('with time it is verified (the budget refusal was not kept)', m1.verified === true && Math.abs(m1.volume - m0.volume) < 1e-4 * m0.volume, JSON.stringify({ v: m1.volume, v0: m0.volume }));
  const t1 = performance.now(), m2 = E.measure(f, { verify: true }), ms2 = performance.now() - t1;
  ok('the verified measure is kept: asked again it costs nothing', m2.volume === m1.volume && m2.verified === true && ms2 < Math.max(2, ms1 / 3), ms1.toFixed(1) + ' ms then ' + ms2.toFixed(2) + ' ms');
  console.log('      (verified measure of the filleted box: ' + ms1.toFixed(1) + ' ms, again ' + ms2.toFixed(2) + ' ms)');
}
{ // ---- boolean: bounds with measure: false
  const a = box(0, 4), b = box(2, 4);
  const r = E.boolean(a, b, 'subtract', { measure: false, bounds: 'exact' });
  ok('bounds exact: a right result passes, still unmeasured', !!r.solid && Math.abs(E.measure(r.solid).volume - 32) < 1e-9);
  // a wrong answer: the module answers every difference with the union (closed, a solid, the wrong volume), at every scale it is asked
  const c = box(0, 4), d = box(3, 2);    // c - d is 60; the union is 68, larger than c
  let swapped = 0;
  fake.swap = { on: 'boolean', with: (real, args) => { swapped++; return real(args[0], args[1], args[2] === 1 ? 0 : args[2], ...args.slice(3)); } };
  const e = thrown(() => E.boolean(c, d, 'subtract', { measure: false, bounds: 'exact' }));
  fake.swap = null;
  ok('bounds exact: a result larger than its first solid is refused with measure: false', swapped > 0 && e && e.code === 'krn.err.failed' && e.vars.cause === 'bool_volume', (e ? JSON.stringify(e.vars) : 'no refusal') + ' swapped ' + swapped);
  swapped = 0;
  fake.swap = { on: 'boolean', with: (real, args) => { swapped++; return real(args[0], args[1], args[2] === 1 ? 0 : args[2], ...args.slice(3)); } };
  const loose = thrown(() => E.boolean(box(0, 4), box(3, 2), 'subtract', { measure: false }));
  fake.swap = null;
  console.log('      (the same wrong answer without bounds: ' + (loose ? 'refused, ' + JSON.stringify(loose.vars.cause) : 'handed out') + ')');
}
{ // ---- a difference that leaves nothing is said as that
  const a = box(1, 2), big = E.primitive('box', { corner: [-5, -5, -5], size: [20, 20, 20] }, { measure: false }).solid;
  const e = thrown(() => E.boolean(a, big, 'subtract', { measure: false, bounds: 'exact' }));
  ok('a solid cut away whole: refused with the cause bool_empty', e && e.code === 'krn.err.failed' && e.vars.cause === 'bool_empty', e ? JSON.stringify(e.vars) : 'a result');
  const b0 = E.primitive('box', { corner: [0, 0, 0], size: [50, 50, 30] }, { measure: false }).solid;
  const top = E.edges(b0).edges.filter((x) => x.faces.some((n) => n.endsWith('zmax'))).map((x) => x.index);
  const f = E.feature('fillet', b0, { edges: top.slice(0, 1), radius: 3 }, { measure: false }).solid;
  const cover = E.primitive('box', { corner: [-100, -100, -100], size: [300, 300, 300] }, { measure: false }).solid;
  const e2 = thrown(() => E.boolean(f, cover, 'subtract', { measure: false, bounds: 'exact' }));
  ok('a rounded solid cut away whole: bool_empty too', e2 && e2.code === 'krn.err.failed' && e2.vars.cause === 'bool_empty', e2 ? JSON.stringify(e2.vars) : 'a result');
  ok('the solids are still there after it', Math.abs(E.measure(a).volume - 8) < 1e-9 && E.measure(f).volume > 74000);
}
{ // ---- made solids: the binding's interior-point fallback
  const circle = [{ kind: 'circle', c: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], r: 3 }];
  const x = E.feature('extrude', null, { profile: circle, direction: [0, 0, 1], distance: 5 }, {});
  ok('an extrude without the fallback is as before', x.insideFallback === undefined && Math.abs(x.volume - Math.PI * 45) < 1e-6, String(x.volume));
  fake.fallbackOn = 'stats';   // counts one fallback during the next build (whatever call comes first after the solid is made)
  const y = E.feature('extrude', null, { profile: circle, direction: [0, 0, 1], distance: 5 }, {});
  ok('an extrude named through the fallback is verified and says so', y.insideFallback === true && Math.abs(y.volume - Math.PI * 45) < 1e-6, JSON.stringify({ f: y.insideFallback, v: y.volume, armed: fake.fallbackOn }));
  const z = E.feature('extrude', null, { profile: circle, direction: [0, 0, 1], distance: 5 }, {});
  ok('the next one is plain again', z.insideFallback === undefined);
}
console.log(`\nsafety: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
