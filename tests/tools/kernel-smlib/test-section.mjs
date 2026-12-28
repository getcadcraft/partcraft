/* SPDX-License-Identifier: Apache-2.0 */
// test-section.mjs — offsets, walls and thickened sheets of solids of revolution and right extrusions, worked in the section,
// against closed forms; the mesh of nested shells; and what must still be refused.
//   SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-section.mjs
import { create } from './engine-node.mjs';

const E = await create();
await E.ready();
const { PI } = Math;
const O = [0, 0, 0], Z = [0, 0, 1];
let failed = 0, passed = 0;
function ok(name, fn) {
  if (!E.loaded) throw new Error('the module stopped before ' + name);
  try { const note = fn(); passed++; console.log('pass  ' + name + (note ? '  ' + note : '')); }
  catch (e) { failed++; console.log('FAIL  ' + name + '  ' + (e.code || '') + ' ' + e.message + ' ' + JSON.stringify(e.vars || {}).slice(0, 300)); }
}
const near = (got, want, rel = 1e-6) => { if (!(Math.abs(got - want) <= rel * Math.abs(want))) throw new Error('got ' + got + ' want ' + want); };
const cyl = (r, h, base = O) => E.primitive('cylinder', { base, axis: Z, radius: r, height: h }).solid;
const ball = (r, center = O) => E.primitive('sphere', { center, radius: r }).solid;

ok('cone grown round: the apex becomes a cap of a ball', () => {
  const cone = E.primitive('cone', { base: O, axis: Z, radius: 3, radius2: 0, height: 4 }).solid;
  near(E.feature('offset', cone, { distance: 1, corners: 'round' }).volume, 150.72175801789774);
});
ok('a sealed wall thicker than the radius is the solid itself', () => {
  const c = cyl(5, 10);
  near(E.feature('shell', c, { open: [], thickness: 6 }).volume, PI * 250);
});
ok('the mesh of shells inside shells holds what the faces hold', () => {
  const outer = E.boolean(ball(10), ball(8, [1, 0, 0]), 'subtract').solid;
  const middle = E.boolean(ball(6, [1, 1, 0]), ball(4, [1, 1, 1]), 'subtract').solid;
  const s = E.boolean(E.boolean(outer, middle, 'union').solid, ball(2, [1, 1.5, 1.5]), 'union').solid;
  const t = E.tessellate(s, { tol: 0.005 });
  if (!t.closed) throw new Error('mesh not closed');
  near(t.volume, E.measure(s).volume, 0.005);
});
ok('a hemisphere thickened inward by its radius is the half ball', () => {
  const quarter = { kind: 'arc', c: O, x: [1, 0, 0], y: Z, r: 5, t0: 0, t1: PI / 2 };
  const sheet = E.sheet('revolve', { profile: [quarter], base: O, axis: Z }).solid;
  const signs = [5, -5].map((t) => { try { return E.feature('thicken', sheet, { thickness: t }).volume; } catch (_) { return null; } });
  if (!signs.some((v) => v && Math.abs(v - 250 * PI / 3) < 1e-4)) throw new Error('got ' + signs);
});
ok('a half ball walled outward, open at its dome, is the slab on its flat face alone', () => {
  const half = E.boolean(ball(5), E.primitive('box', { corner: [-6, -6, 0], size: [12, 12, 6] }).solid, 'intersect').solid;
  const r = E.feature('shell', half, { open: [{ at: [0, 3, 4] }], thickness: -1 });
  near(r.volume, 77.4926187887);
});
// a sphere and a cylinder touching it from inside: their curve of meeting crosses itself, and the Boolean is worked in halves
const viviani = () => [ball(10), cyl(5, 24, [5, 0, -12])];
ok('a sphere and a cylinder tangent to it from inside: cut, common and union add up', () => {
  const vol = (op) => { const [a, b] = viviani(); return E.boolean(a, b, op).volume; };
  const inter = vol('intersect');
  near(inter, 2 * 1000 / 3 * (PI - 4 / 3));
  near(vol('subtract'), 4000 * PI / 3 - inter);
  near(vol('union'), 4000 * PI / 3 + PI * 25 * 24 - inter);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
