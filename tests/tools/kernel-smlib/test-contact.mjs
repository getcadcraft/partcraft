/* SPDX-License-Identifier: Apache-2.0 */
// test-contact.mjs — Booleans where faces touch, lie on one another or nearly do, and what they are checked by: holes that overlap
// along their length, a post inside a closed hollow, a wedge a millionth of a radian steep, a sweep round a path of lines and arcs
// cut again where a tool touched its walls, and a body tens of metres across. Through the engine, against closed forms.
//   SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-contact.mjs
import { create } from './engine-node.mjs';

const E = await create();
await E.ready();
const { PI, sqrt, acos, atan, cos, sin } = Math;
const O = [0, 0, 0], X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const line = (a, b) => ({ kind: 'line', a, b });
const poly = (p) => p.map((a, i) => line(a, p[(i + 1) % p.length]));
const box = (corner, size) => E.primitive('box', { corner, size }).solid;
const cyl = (base, radius, height) => E.primitive('cylinder', { base, axis: Z, radius, height }).solid;
const ball = (center, radius) => E.primitive('sphere', { center, radius }).solid;
const bool = (a, b, op) => E.boolean(a, b, op).solid;
let failed = 0, passed = 0;
function ok(name, fn) {
  if (!E.loaded) throw new Error('the module stopped before ' + name);
  try { fn(); passed++; console.log('pass  ' + name); }
  catch (e) { failed++; console.log('FAIL  ' + name + '  ' + (e.code || '') + ' ' + e.message + ' ' + JSON.stringify(e.vars || {}).slice(0, 300)); }
}
const near = (got, want, rel = 1e-6) => { if (!(Math.abs(got - want) <= rel * Math.abs(want))) throw new Error('got ' + got + ' want ' + want); };
const volume = (s) => E.measure(s, { verify: true }).volume;
/** The mesh closes, every edge once each way, and holds the solid's volume to `rel`. */
const closed = (s, rel = 2e-2, opts = {}) => { const t = E.tessellate(s, opts); if (!t.closed) throw new Error('the mesh is open'); near(t.volume, E.measure(s).volume, rel); };
/** Two circles of radius r with centres d apart: the area they share. */
const lens = (r, d) => 2 * r * r * acos(d / (2 * r)) - d / 2 * sqrt(4 * r * r - d * d);

// SmCone::IntersectWithCone dropped the lines two parallel cylinders share when a face covers part of its cylinder's length
for (const [r, d, t, over] of [[5, 6, 10, 1], [3, 2, 4, 3], [5, 9.9, 10, 0.5]]) {
  ok(`two holes that overlap, the second cut by a longer tool (r ${r}, ${d} apart)`, () => {
    let s = box([-20, -20, 0], [40, 40, t]);
    s = bool(s, cyl([0, 0, -1], r, t + 2), 'subtract');
    s = bool(s, cyl([d, 0, -over], r, t + 2 * over), 'subtract');
    near(volume(s), (1600 - 2 * PI * r * r + lens(r, d)) * t);
    closed(s);
  });
}
ok('a ring of six holes that run into one another frees the core', () => {
  let s = cyl([0, 0, 0], 20, 6);
  for (let k = 0; k < 6; k++) s = bool(s, cyl([10 * cos(k * PI / 3), 10 * sin(k * PI / 3), -1 - k], 5.5, 8 + 2 * k), 'subtract');
  near(volume(s), (PI * 400 - 6 * PI * 5.5 * 5.5 + 6 * lens(5.5, 10)) * 6);
  closed(s);
});

// the mesh of a part with a closed hollow: a face of the hollow whose surface normal points into the hollow was meshed inside out
for (const z of [0, 7]) {
  ok(`a post inside a closed dome on a base (floor at z = ${z})`, () => {
    const dome = bool(bool(ball([0, 0, z], 20), ball([0, 0, z], 18), 'subtract'), box([-21, -21, z], [42, 42, 21]), 'intersect');
    const base = bool(cyl([0, 0, z - 2], 20, 2), dome, 'union');
    closed(base);
    const s = bool(base, cyl([0, 0, z], 3, 19), 'union'), q = sqrt(315);
    near(volume(s), PI * 400 * 2 + 2 * PI / 3 * (8000 - 5832) + 2 * PI / 3 * (5832 - q ** 3));
    closed(s);
  });
}
ok('a plate closing a box with a pocket: the hollow is meshed right side out', () => {
  const s = bool(box([-10, -10, 3], [20, 20, 2]), bool(box([-10, -10, 5], [20, 20, 12]), box([-8, -8, 5], [16, 16, 10]), 'subtract'), 'union');
  near(volume(s), 20 * 20 * 14 - 16 * 16 * 10);
  closed(s, 1e-9);
});

// two planes a very small angle apart are one plane only while they stay within the tolerance of each other
for (const slope of [1e-6, 1e-5, 1e-3]) {
  ok(`a block cut by a plane ${slope} steep through its top: the wedge`, () => {
    const a = atan(slope), tilted = E.transform(box([-10, -10, 0], [20, 20, 10]), [1, 0, 0, 0, 0, cos(a), -sin(a), 0, 0, sin(a), cos(a), 0, 0, 0, 0, 1]).solid;
    near(volume(bool(box([-5, -5, -10], [10, 10, 10]), tilted, 'intersect')), 10 * 5 * 5 * slope / 2, 1e-6);
  });
}
ok('boxes on one plane exactly still unite as one', () => near(volume(bool(box(O, [10, 6, 4]), box([10, 0, 0], [5, 6, 4]), 'union')), 15 * 6 * 4));

// a sweep along lines and arcs with no corner: true planes and cylinders, and a later cut that touches its walls along lines
const arcOf = (c, x, y, r, t1) => ({ kind: 'arc', c, x, y, r, t0: 0, t1 });
function racetrack(z, half, r) {
  // a closed path: two straights 2·half long joined by half circles of radius r, starting in the middle of the first straight
  return [line([0, -r, z], [half, -r, z]), arcOf([half, 0, z], [0, -1, 0], X, r, PI), line([half, r, z], [-half, r, z]), arcOf([-half, 0, z], Y, [-1, 0, 0], r, PI), line([-half, -r, z], [0, -r, z])];
}
for (const [half, r, w, h] of [[20, 10, 6, 8], [12, 7, 4, 5]]) {
  ok(`a groove swept round a racetrack (straights ${2 * half}, radius ${r}): walls are planes and cylinders`, () => {
    const section = poly([[0, -r - w / 2, -h], [0, -r + w / 2, -h], [0, -r + w / 2, 1], [0, -r - w / 2, 1]]);
    const tool = E.feature('sweep', null, { profile: section, path: racetrack((1 - h) / 2, half, r) }).solid;
    const kinds = new Set(E.faces(tool).faces.map((f) => f.type));
    for (const k of kinds) if (k !== 'plane' && k !== 'cylinder') throw new Error('a face of kind ' + k);
    near(volume(tool), (4 * half + 2 * PI * r) * w * (h + 1), 1e-9);
    let s = bool(box([-half - r - 10, -r - 10, -h - 4], [2 * (half + r + 10), 2 * (r + 10), h + 4]), tool, 'subtract');
    const groove = (4 * half + 2 * PI * r) * w * h;
    near(volume(s), 2 * (half + r + 10) * 2 * (r + 10) * (h + 4) - groove);
    // a plunge of the groove's own width on the path: it touches both walls along a line and takes nothing more away
    s = bool(s, cyl([half / 2, -r, -h], w / 2, h + 3), 'subtract');
    near(volume(s), 2 * (half + r + 10) * 2 * (r + 10) * (h + 4) - groove);
    closed(s);
  });
}
ok('a sweep along a path with a corner is still made (the kernel mitres it)', () => {
  const s = E.feature('sweep', null, { profile: poly([[0, -1, -1], [0, 1, -1], [0, 1, 1], [0, -1, 1]]), path: [line(O, [10, 0, 0]), line([10, 0, 0], [10, 10, 0])] }).solid;
  near(volume(s), 4 * 20, 1e-6);
});

// chords meant for models of ordinary size are taken in the model's own measure on one far larger
ok('two balls tens of metres across united: checked and meshed without running out of memory', () => {
  const R = 50000, r = 40000, c = [20000, 30000, 60000], d = Math.hypot(...c);
  const s = bool(ball(O, R), ball(c, r), 'union');
  const cap = (a, h) => PI * h * h * (3 * a - h) / 3, x = (d * d + R * R - r * r) / (2 * d);
  near(volume(s), 4 / 3 * PI * (R ** 3 + r ** 3) - cap(R, R - x) - cap(r, r - (d - x)));
  closed(s);
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
