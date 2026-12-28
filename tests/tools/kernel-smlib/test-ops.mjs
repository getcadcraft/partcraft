/* SPDX-License-Identifier: Apache-2.0 */
// test-ops.mjs — face draft, lofts between unequal sections and along guides, and fillets of conic / Bezier sections, through the
// engine, against closed forms; and what must be refused.
//   SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-ops.mjs
import { create } from './engine-node.mjs';

const E = await create();
await E.ready();
const { PI, tan, sqrt } = Math;
const O = [0, 0, 0], X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const line = (a, b) => ({ kind: 'line', a, b });
const poly = (p) => p.map((a, i) => line(a, p[(i + 1) % p.length]));
const arc = (c, r, t0, t1) => ({ kind: 'arc', c, x: X, y: Y, r, t0, t1 });
const box = (corner, size) => E.primitive('box', { corner, size }).solid;
const cyl = (base, radius, height) => E.primitive('cylinder', { base, axis: Z, radius, height }).solid;
let failed = 0, passed = 0;
function ok(name, fn) {
  if (!E.loaded) throw new Error('the module stopped before ' + name);
  try { fn(); passed++; console.log('pass  ' + name); }
  catch (e) { failed++; console.log('FAIL  ' + name + '  ' + (e.code || '') + ' ' + e.message + ' ' + JSON.stringify(e.vars || {}).slice(0, 300)); }
}
const near = (got, want, rel = 1e-6) => { if (!(Math.abs(got - want) <= rel * Math.abs(want))) throw new Error('got ' + got + ' want ' + want); };
const refused = (fn) => { try { fn(); } catch (e) { if (/^krn\.err\./.test(e.code) && !(e.vars && e.vars.cause === 'engine_crash')) return; throw e; } throw new Error('not refused'); };
const volume = (s) => E.measure(s).volume;
const standing = (s) => E.faces(s).faces.filter((f) => f.type === 'cylinder' || (f.type === 'plane' && Math.abs(f.n[2]) < 1e-9)).map((f) => f.index);
const draft = (s, faces, deg, neutral, more = {}) => E.feature('draft', s, { faces, pull: Z, neutral, angle: deg * PI / 180, ...more }).solid;
/** A frustum of height h between radii a and b. */
const frustum = (a, b, h) => PI * h * (a * a + a * b + b * b) / 3;

ok('draft: a hole leans into the material (kernel local operation)', () => {
  const s = E.boolean(box([-15, -15, 0], [30, 30, 20]), cyl([0, 0, -1], 6, 22), 'subtract').solid;
  near(volume(draft(s, E.faces(s).faces.filter((f) => f.type === 'cylinder').map((f) => f.index), 3, 0)), 30 * 30 * 20 - frustum(6, 6 + 20 * tan(3 * PI / 180), 20));
});
ok('draft: a boss on a plate', () => {
  const s = E.boolean(box([-20, -20, 0], [40, 40, 5]), cyl([0, 0, 5], 8, 12), 'union').solid;
  near(volume(draft(s, E.faces(s).faces.filter((f) => f.type === 'cylinder').map((f) => f.index), 4, 5)), 8000 + frustum(8, 8 - 12 * tan(4 * PI / 180), 12));
});
ok('draft: parted about the middle of a cylinder', () => {
  const s = cyl(O, 10, 20);
  near(volume(draft(s, standing(s), 3, 10, { parting: true })), 2 * frustum(10, 10 - 10 * tan(3 * PI / 180), 10));
});
ok('draft: a tangent wall loop (rounded rectangle)', () => {
  const [w, d, r, h, a] = [30, 20, 4, 10, 5 * PI / 180];
  const rim = [line([r, 0, 0], [w - r, 0, 0]), arc([w - r, r, 0], r, -PI / 2, 0), line([w, r, 0], [w, d - r, 0]), arc([w - r, d - r, 0], r, 0, PI / 2),
    line([w - r, d, 0], [r, d, 0]), arc([r, d - r, 0], r, PI / 2, PI), line([0, d - r, 0], [0, r, 0]), arc([r, r, 0], r, PI, 1.5 * PI)];
  const s = E.feature('extrude', null, { profile: rim, direction: Z, distance: h }).solid;
  // the section at height z is the rim offset inwards by z tan(a): area A - P t + PI t^2
  const A = w * d - (4 - PI) * r * r, P = 2 * (w + d) - (8 - 2 * PI) * r, t = h * tan(a);
  near(volume(draft(s, standing(s), 5, 0)), h * (A - P * t / 2 + PI * t * t / 3));
});
ok('draft: a neutral level outside the walls is refused', () => {
  const s = cyl(O, 10, 20);
  refused(() => draft(s, standing(s), 3, 40, { parting: true }));
});

const pt = (p) => ({ kind: 'point', p });
ok('loft: a square to a square turned (points pair the corners)', () => {
  const bottom = [], top = [], s = [[-4, -4, 0], [4, -4, 0], [4, 4, 0], [-4, 4, 0]], t = [[0, -4, 6], [4, 0, 6], [0, 4, 6], [-4, 0, 6]];
  for (let k = 0; k < 4; k++) { const b = s[(k + 1) % 4]; bottom.push(line(s[k], b), pt(b)); top.push(pt(t[k]), line(t[k], t[(k + 1) % 4])); }
  // the prismatoid formula h/6 (A0 + 4 Am + A1): the square 64, the middle octagon 56, the turned square 32
  near(volume(E.feature('loft', null, { sections: [bottom, top] }).solid), 6 * (64 + 4 * 56 + 32) / 6);
});
ok('loft: along guides, a frustum', () => {
  const sq = (h, z) => [[h, h, z], [-h, h, z], [-h, -h, z], [h, -h, z]], a = sq(5, 0), b = sq(2, 9);
  const s = E.feature('loft', null, { sections: [poly(a), poly(b)], guides: a.map((p, k) => line(p, b[k])) }).solid;
  near(volume(s), 9 * (100 + 16 + 40) / 3);
});
ok('loft: a guide that misses its corner is refused', () => {
  const sq = (h, z) => [[h, h, z], [-h, h, z], [-h, -h, z], [h, -h, z]], a = sq(5, 0), b = sq(2, 9);
  refused(() => E.feature('loft', null, { sections: [poly(a), poly(b)], guides: a.map((p, k) => line(p, b[(k + 1) % 4])) }));
});

const edgeOf = (s, x, z) => E.edges(s).edges.filter((e) => [e.a, e.b].every((p) => Math.abs(p[0] - x) < 1e-9 && Math.abs(p[2] - z) < 1e-9)).map((e) => e.index);
const blend = (section, more) => {
  const s = box(O, [20, 10, 10]), side = E.faces(s).faces.find((f) => f.type === 'plane' && f.n[2] > 0.5).name;
  return volume(E.feature('fillet', s, { edges: edgeOf(s, 20, 10), section, side, ...more }).solid);
};
ok('fillet section: a parabola (rho 0.5)', () => near(blend({ rho: 0.5 }, { distance: 3 }), 2000 - 10 * 1.5));
ok('fillet section: curvature-continuous quartic', () => near(blend({ g2: true }, { distance: 3 }), 2000 - 10 * 0.9));
ok('fillet section: rho sqrt2 - 1 is the quarter ellipse', () => near(blend({ rho: sqrt(2) - 1 }, { distance: 1, distance2: 3 }), 2000 - 10 * 3 * (1 - PI / 4)));
ok('fillet section: a rho of 1 is refused', () => refused(() => blend({ rho: 1 }, { distance: 3 })));

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
