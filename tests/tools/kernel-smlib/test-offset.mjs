/* SPDX-License-Identifier: Apache-2.0 */
// test-offset.mjs — round offsets, walls and thickened sheets through the engine, against closed forms; and what must be refused.
//   SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-offset.mjs
import { create } from './engine-node.mjs';

const E = await create();
await E.ready();
const { PI, sqrt } = Math;
const O = [0, 0, 0], X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const line = (a, b) => ({ kind: 'line', a, b });
const poly = (p) => p.map((a, i) => line(a, p[(i + 1) % p.length]));
const arc = (c, x, y, r, t0, t1) => ({ kind: 'arc', c, x, y, r, t0, t1 });
const box = (a, b, c) => E.primitive('box', { corner: O, size: [a, b, c] }).solid;
const face = (s, name) => E.faces(s).faces.find((f) => f.name === name).name;
const top = (s) => ({ at: [5, 4, 6] });
let failed = 0, passed = 0;
function ok(name, fn) {
  if (!E.loaded) throw new Error('the module stopped before ' + name);
  try { const note = fn(); passed++; console.log('pass  ' + name + (note ? '  ' + note : '')); }
  catch (e) { failed++; console.log('FAIL  ' + name + '  ' + (e.code || '') + ' ' + e.message + ' ' + JSON.stringify(e.vars || {}).slice(0, 300)); }
}
const near = (got, want, rel = 1e-6) => { if (!(Math.abs(got - want) <= rel * Math.abs(want))) throw new Error('got ' + got + ' want ' + want); };
const refused = (fn) => { try { fn(); } catch (e) { if (e.code === 'krn.err.failed' && e.vars.cause !== 'engine_crash') return e.vars.cause; throw e; } throw new Error('not refused'); };
const offset = (s, distance, corners) => E.feature('offset', s, { distance, corners });
const shell = (s, args) => E.feature('shell', s, args);
const thick = (s, thickness, more = {}) => E.feature('thicken', s, { thickness, ...more });
const flat = (pts) => E.sheet('planar', { profile: poly(pts) }).solid;

ok('box grown round: Steiner', () => {
  const [a, b, c, d] = [10, 8, 6, 1];
  const r = offset(box(a, b, c), d, 'round');
  near(r.volume, a * b * c + 2 * (a * b + b * c + c * a) * d + PI * (a + b + c) * d * d + 4 * PI * d ** 3 / 3);
  near(r.area, 2 * (a * b + b * c + c * a) + 2 * PI * (a + b + c) * d + 4 * PI * d * d);
});
ok('box grown sharp stays the sharp box', () => near(offset(box(10, 8, 6), 1, 'sharp').volume, 12 * 10 * 8));
ok('cylinder grown round', () => {
  const c = E.primitive('cylinder', { base: O, axis: Z, radius: 5, height: 10 }).solid;
  near(offset(c, 1, 'round').volume, PI * 25 * 10 + (2 * PI * 5 * 10 + 2 * PI * 25) + (PI * 10 + PI * PI * 5) + 4 * PI / 3);
});
ok('wall, floor of its own thickness', () => near(shell(box(10, 8, 6), { open: [top()], thickness: 1, faces: [{ at: [5, 4, 0], thickness: 2 }] }).volume, 480 - 8 * 6 * 4));
ok('wall with one thickness, open top', () => near(shell(box(10, 8, 6), { open: [top()], thickness: 1 }).volume, 480 - 8 * 6 * 5));
ok('wall through a curved opening: two disks', () => {
  const c = E.primitive('cylinder', { base: O, axis: Z, radius: 5, height: 10 }).solid;
  near(shell(c, { open: [{ at: [5, 0, 5] }], thickness: 1 }).volume, 2 * PI * 25);
});
ok('a wall at a tangent opening runs on to the opening\'s surface, never ending short of it', () => {
  const cyl = E.primitive('cylinder', { base: O, axis: Z, radius: 5, height: 10 }).solid;
  const ball = E.primitive('sphere', { center: [0, 0, 10], radius: 5 }).solid;
  const cap = E.boolean(ball, E.primitive('box', { corner: [-6, -6, 4], size: [12, 12, 6] }).solid, 'subtract').solid;
  const s = E.boolean(cyl, cap, 'union').solid;
  // floor 16 pi, side wall 90 pi, then the ring between the inner cylinder r 4 and the sphere from z 10 to 13: 18 pi
  near(shell(s, { open: [{ at: [3, 0, 14] }], thickness: 1 }).volume, 124 * PI);
});
ok('thicken a rectangle, both signs', () => {
  const r = () => flat([O, [10, 0, 0], [10, 8, 0], [0, 8, 0]]);
  near(thick(r(), 2).volume, 160); near(thick(r(), -2).volume, 160); near(thick(r(), 2, { both: true }).volume, 160);
});
const bracket = () => E.sheet('sew', { sheets: [flat([O, [10, 0, 0], [10, 8, 0], [0, 8, 0]]), flat([O, [0, 8, 0], [0, 8, 10], [0, 0, 10]])] }).solid;
ok('thicken a bent sheet: sharp or rounded crease', () => {
  const signs = [1, -1].map((s) => { try { return thick(bracket(), s).volume; } catch (_) { return null; } });
  const inner = signs.find((v) => v && Math.abs(v - 152) < 1e-4);
  if (!inner) throw new Error('inward: ' + signs);
  const out = signs[0] && Math.abs(signs[0] - 152) < 1e-4 ? -1 : 1;
  near(thick(bracket(), out).volume, 168);
  near(thick(bracket(), out, { corners: 'round' }).volume, 160 + 8 * PI / 4);
});
ok('thicken a hemisphere both ways and either way', () => {
  const s = () => E.sheet('revolve', { profile: [arc(O, X, Z, 5, 0, PI / 2)], base: O, axis: Z }).solid;
  const half = (r1, r2) => 2 / 3 * PI * (r2 ** 3 - r1 ** 3);
  near(thick(s(), 2, { both: true }).volume, half(4, 6));
  near(thick(s(), 1).volume, half(5, 6)); near(thick(s(), -1).volume, half(4, 5));
});
ok('thicken to the sphere center and past it: the half ball, or refused', () => {
  const s = () => E.sheet('revolve', { profile: [arc(O, X, Z, 5, 0, PI / 2)], base: O, axis: Z }).solid;
  near(thick(s(), -5).volume, 250 * PI / 3);
  try { near(thick(s(), -6).volume, 250 * PI / 3); } catch (e) { if (!(e.code === 'krn.err.failed' && e.vars.cause !== 'engine_crash')) throw e; }
});
ok('a plate with two holes, both sides', () => {
  const s = E.sheet('planar', { profile: [...poly([[-10, -10, 0], [10, -10, 0], [10, 10, 0], [-10, 10, 0]]), ...[-5, 5].map((x) => arc([x, 0, 0], X, Y, 3, 0, 2 * PI))] }).solid;
  near(thick(s, 2, { both: true }).volume, 800 - 36 * PI);
});
ok('shrink that splits a body is refused or right', () => {
  const p = [[0, 0], [10, 0], [10, 4], [14, 4], [14, 0], [24, 0], [24, 10], [14, 10], [14, 6], [10, 6], [10, 10], [0, 10]].map(([x, y]) => [x, y, 0]);
  const s = E.feature('extrude', null, { profile: poly(p), direction: Z, distance: 6 }).solid;
  // two 7 x 7 squares, 3 high, each with the sliver its neck's two corners leave: refused, or exactly that
  const sliver = 2 * (1.5 - (Math.sqrt(1.25) + 2.25 * Math.asin(2 / 3)) / 2);
  try { near(offset(s, -1.5, 'round').volume, 6 * (49 + sliver)); } catch (e) { if (!(e.code === 'krn.err.failed' && e.vars.cause !== 'engine_crash')) throw e; }
});
// A convex body with flat faces shrunk until a face is gone: what lies behind every plane moved in (offset.js, the 'planes' way).
// The block on 24 x 16, 20 tall, its sides leaning in 15°, shrunk by 4: the two long sides meet below the moved top, in a ridge.
ok('a tapered block shrunk until its top closes to a ridge', () => {
  const al = 15 * PI / 180, t = Math.tan(al), d = 4, p = 12 - d / Math.cos(al), q = 8 - d / Math.cos(al);
  const F = (z) => 4 * (p * q * z - (p + q) * t * z * z / 2 + t * t * z ** 3 / 3);
  const make = () => E.feature('extrude', null, { profile: poly([[-12, -8, 0], [12, -8, 0], [12, 8, 0], [-12, 8, 0]]), direction: Z, distance: 20, taper: al }).solid;
  for (const corners of ['round', 'sharp']) {
    const r = offset(make(), -d, corners);
    near(r.volume, F(q / t) - F(d), 1e-9);
    if (E.faces(r.solid).faces.length !== 5) throw new Error('faces ' + E.faces(r.solid).faces.length);
  }
});
// A solid with a closed cavity is offset shell by shell, each shell copied inside the kernel so that a turned face stays a
// surface of revolution: the cube grown less the cavity shrunk, and the other way about. The pieces are the engine's own.
ok('a box with a turned cavity grown and shrunk keeps its cavity, moved the other way', () => {
  const cube = () => E.primitive('box', { corner: [-10, -10, -10], size: [20, 20, 20] }).solid;
  const egg = () => E.feature('revolve', null, { profile: [{ kind: 'ellipse', c: O, x: X, y: Z, a: 6, b: 3, t0: -PI / 2, t1: PI / 2 }, line([0, 0, 3], [0, 0, -3])], base: O, axis: Z, angle: 2 * PI }).solid;
  for (const d of [1, -1]) {
    const hollow = E.boolean(cube(), egg(), 'subtract').solid;
    const r = offset(hollow, d, 'round');
    near(r.volume, offset(cube(), d, 'round').volume - offset(egg(), -d, 'round').volume, 1e-7);
    if (r.shells !== 2) throw new Error('shells ' + r.shells);
  }
});
// A shallow slice of a large ball, a thin wall, open at its flat: the wall is the slice less the inner ball's slice. (The cut
// once handed out the inner slice itself, and then the slice unhollowed; both passed the wall's checks, which now ask for the
// kept faces and set their owed points at the thickness from the face, not from the mesh.)
ok('a thin wall in a shallow slice of a large ball is the wall, not its cavity', () => {
  const R = 10.42, h = 1.125, t = 0.424, cap = (r, x) => PI * x * x * (3 * r - x) / 3;
  const ball = E.primitive('sphere', { center: O, radius: R }).solid;
  const s = E.boolean(ball, E.primitive('box', { corner: [-2 * R, -2 * R, h - R], size: [4 * R, 4 * R, 4 * R] }).solid, 'subtract').solid;
  near(shell(s, { open: [{ at: [0.001, 0.001, h - R] }], thickness: t }).volume, cap(R, h) - cap(R - t, h - t), 1e-8);
});
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
