#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: heavy
/**
 * test-scale.mjs — working scale (lib/kernel-smlib/scale.js): Booleans on small models and hairline features against closed
 * forms worked out here, the refusal of a result that cannot be one, and no handle left behind.
 *   SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-scale.mjs
 */
import { create } from './engine-node.mjs';
import * as SC from '../../lib/kernel-smlib/scale.js';

const E = create({});
await E.ready();
let pass = 0, fail = 0;
const ok = (name, cond, note = '') => { if (cond) { pass++; console.log('pass ', name); } else { fail++; console.log('FAIL ', name, note); } };
const made = [];
const keep = (r) => { made.push(r.solid); return r.solid; };
const box = (corner, size) => keep(E.primitive('box', { corner, size }, { measure: false }));
const cyl = (base, radius, height) => keep(E.primitive('cylinder', { base, axis: [0, 0, 1], radius, height }, { measure: false }));
const sph = (center, radius) => keep(E.primitive('sphere', { center, radius }, { measure: false }));

/** a op b against volume (and area) by closed form, 1e-6 relative as the benchmark grades; the mesh closed; operands kept. */
function check(name, a, b, op, volume, area) {
  const live = E.live().native;
  try {
    const r = E.boolean(a, b, op, {});
    const near = (x, y) => y === undefined || Math.abs(x - y) <= 1e-6 * Math.abs(y);
    ok(name + ': measures', near(r.volume, volume) && near(r.area, area), `${r.volume} ${r.area}`);
    ok(name + ': closed mesh', E.tessellate(r.solid, { tol: 1e-4 }).closed);
    E.dispose(r.solid);
  } catch (e) { ok(name, false, e.code + ' ' + JSON.stringify(e.vars)); }
  ok(name + ': no handle left', E.live().native === live, `${E.live().native} against ${live}`);
}

{ const s = 0.0015, t = 0.000015;
  check('small cube less itself raised', box([0, 0, 0], [s, s, s]), box([0, 0, t], [s, s, s]), 'subtract', s * s * t, 2 * s * s + 4 * s * t);
  check('small cube with itself raised', box([0, 0, 0], [s, s, s]), box([0, 0, t], [s, s, s]), 'union', s * s * (s + t)); }
{ const r = 0.00075, h = 0.0015, d = 0.000015, L = 2 * r * r * Math.acos(d / (2 * r)) - (d / 2) * Math.sqrt(4 * r * r - d * d);
  check('small cylinders slid apart', cyl([0, 0, 0], r, h), cyl([d, 0, 0], r, h), 'subtract', h * (Math.PI * r * r - L)); }
check('a slot a millionth wide', box([0, 0, 0], [10, 10, 10]), box([5, -1, 5], [1e-6, 12, 6]), 'subtract', 1000 - 1e-6 * 10 * 5, 600 + 100 - 2 * 1e-6 * 5);
{ const v = (10 + 1e-6 + 1e-7) * (6 - 1e-8) * (4 + 5e-8 + 1e-5) ; void v;
  // second box a hair larger on four sides and a hair smaller on two: the union by inclusion and exclusion
  const a = [10, 6, 4], lo = [-1e-7, 2e-7, -1e-5], sz = [10 + 1e-6, 6 - 1e-8, 4 + 5e-8];
  const com = [0, 1, 2].reduce((p, i) => p * (Math.min(a[i], lo[i] + sz[i]) - Math.max(0, lo[i])), 1);
  check('blocks a hair apart united', box([0, 0, 0], a), box(lo, sz), 'union', a[0] * a[1] * a[2] + sz[0] * sz[1] * sz[2] - com); }
check('a bore a millionth from the wall', cyl([0, 0, 0], 5, 10), cyl([0.999999, 0, -1], 4, 12), 'subtract', Math.PI * 9 * 10, 2 * Math.PI * 9 * 10 + 2 * Math.PI * 9);
// ordinary models are not scaled
{ const r = E.boolean(box([0, 0, 0], [10, 10, 10]), box([5, 5, 5], [10, 10, 10]), 'union', {});
  ok('an ordinary Boolean runs at its own scale', r.workScale === undefined && Math.abs(r.volume - 1875) < 1e-9, String(r.workScale)); E.dispose(r.solid); }
// a result that cannot be the answer is refused: the sphere and a cylinder that leaves it cannot unite into the sphere
{ const s = sph([0, 0, 0], 10), c = cyl([5, 0, -12], 5, 24), live = E.live().native;
  try { const r = E.boolean(s, c, 'union', {}); ok('viviani union is the hull of its operands or refused', r.volume > 4188.8 + 600, String(r.volume)); E.dispose(r.solid); }
  catch (e) { ok('viviani union is the hull of its operands or refused', e.code === 'krn.err.failed', e.code); }
  ok('a refused Boolean leaves no handle', E.live().native === live, `${E.live().native} against ${live}`); }
// scale rules
ok('factors are powers of two and above one', SC.factors(0.0015).every((k) => k > 1 && Number.isInteger(Math.log2(k))) && SC.factors(1e9).length === 0);
ok('a thin primitive is built scaled, an ordinary one not', SC.primitiveScale([1e-6, 12, 6]) >= 1e6 && SC.primitiveScale([1, 2, 3]) === 1);
ok('box rule', SC.boxFault({ lo: [0, 0, 0], hi: [1, 1, 1] }, { lo: [0, 0, 0], hi: [1, 1, 1] }, { lo: [0, 0, 0], hi: [2, 1, 1] }, 'union', 1e-6) === 'bool_box');

for (const s of made) E.dispose(s);
ok('everything freed', E.live().native === 0, String(E.live().native));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
