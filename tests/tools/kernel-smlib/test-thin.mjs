#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-thin.mjs — a thin Boolean result is made with the operands' tolerance tied to its thickness (scale.js, tight; index.js,
 * refine; the module's tighten): two crossed cylinders of radius 5 overlapping to a depth of 0.01 leave a cushion 0.63 across,
 * whose one edge the kernel otherwise places far enough off sideways for the area to be 7e-7 off and for no two orientations
 * to agree on the volume. Held: the verified measure answers (it refuses a body whose turned copies disagree), the numbers are
 * those two other kernels agree on to 1e-9 (the brep-bench case tangent/grazing-cylinders gives them), the same body made the
 * other way round and in another position has the same numbers, and deeper overlaps keep their closed form (the Steinmetz
 * body of two equal cylinders crossing on their axes, 16 r^3 / 3).
 *   SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-thin.mjs
 */
import { create } from './engine-node.mjs';

const E = create({});
await E.ready();
let pass = 0, fail = 0;
const ok = (name, cond, note = '') => { if (cond) { pass++; console.log('pass ', name, note); } else { fail++; console.log('FAIL ', name, note); } };
const O = { measure: false };
const cyl = (base, axis, radius = 5, height = 30) => E.primitive('cylinder', { base, axis, radius, height }, O).solid;
const rel = (a, b) => Math.abs(a - b) / Math.abs(b);
const verified = (s) => { try { return E.measure(s, { verify: true }); } catch (e) { return { failed: e.code + ' ' + JSON.stringify(e.vars || {}).slice(0, 120) }; } };

const V = 0.0015700108780411634, A = 0.6281614113696172;
{
  const r = E.boolean(cyl([-15, 0, 0], [1, 0, 0]), cyl([0, -15, 9.99], [0, 1, 0]), 'intersect', O), m = verified(r.solid);
  ok('cushion: the verified measure answers', !m.failed, m.failed || `by ${m.by}`);
  if (!m.failed) {
    ok('cushion: volume', rel(m.volume, V) <= 1e-7, `${m.volume}: ${rel(m.volume, V).toExponential(2)}`);
    ok('cushion: area', rel(m.area, A) <= 1e-7, `${m.area}: ${rel(m.area, A).toExponential(2)}`);
  }
  // the other way round, elsewhere, about other axes
  const q = E.boolean(cyl([40, 20 - 15, 7 + 9.99], [0, 1, 0]), cyl([40 - 15, 20, 7], [1, 0, 0]), 'intersect', O), n = verified(q.solid);
  ok('cushion made the other way round, elsewhere: the verified measure answers', !n.failed, n.failed || '');
  if (!m.failed && !n.failed) ok('and says the same', rel(n.volume, m.volume) <= 1e-7 && rel(n.area, m.area) <= 1e-7, `${rel(n.volume, m.volume).toExponential(2)} ${rel(n.area, m.area).toExponential(2)}`);
  const p = E.boolean(cyl([0, 0, -15], [0, 0, 1]), cyl([9.99, -15, 0], [0, 1, 0]), 'intersect', O), k = verified(p.solid);
  ok('cushion about other axes: the verified measure answers', !k.failed, k.failed || '');
  if (!k.failed) ok('and says the same', rel(k.volume, V) <= 1e-7 && rel(k.area, A) <= 1e-7, `${rel(k.volume, V).toExponential(2)} ${rel(k.area, A).toExponential(2)}`);
}
{
  // not thin: nothing changes for it
  const r = E.boolean(cyl([-15, 0, 0], [1, 0, 0]), cyl([0, -15, 0], [0, 1, 0]), 'intersect', O), m = verified(r.solid);
  ok('Steinmetz body: the verified measure answers', !m.failed, m.failed || '');
  if (!m.failed) ok('Steinmetz body: 16 r^3 / 3 and 16 r^2', rel(m.volume, 16 * 125 / 3) <= 1e-6 && rel(m.area, 16 * 25) <= 1e-6, `${rel(m.volume, 16 * 125 / 3).toExponential(2)} ${rel(m.area, 400).toExponential(2)}`);
}
E.dispose();
console.log(`\n${pass} passed, ${fail} failed; handles left ${E.live().native}`);
process.exit(fail ? 1 : 0);
