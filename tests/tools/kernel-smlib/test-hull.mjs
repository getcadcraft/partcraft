#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-hull.mjs — the convex hull and Minkowski sum (lib/kernel-smlib/hull.js), the offset by an ellipsoid, the offset of a
 * model far above the working size, the round that runs out to nothing and the sweep with a scale, against closed-form values
 * derived here. SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-hull.mjs
 */
import { create } from './engine-node.mjs';

const PI = Math.PI, E = create();
await E.ready();
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], O = [0, 0, 0];
let bad = 0;
const ok = (name, cond, say = '') => { if (!cond) bad++; console.log((cond ? 'pass ' : 'FAIL ') + name + (say ? '  ' + say : '')); };
const near = (name, got, want, rel = 1e-7) => ok(name, Math.abs(got - want) <= rel * Math.abs(want), `${got} against ${want}`);
const refused = (name, f, code) => { try { const r = f(); if (r && r.solid) E.dispose(r.solid); ok(name, false, 'was accepted'); } catch (e) { const c = (e.vars && e.vars.cause) || e.code; ok(name, !code || c === code || e.code === code, String(c)); } };
const closed = (r, name) => { const t = E.tessellate(r.solid, { tol: 0.01 }); ok(name + ' mesh closed', t.closed); };
const box = (o, a, b, c) => E.primitive('box', { corner: o, size: [a, b, c] }).solid;

// ---- the hull of points: a cube's corners with points inside it and on its faces
const corners = []; for (const x of [0, 2]) for (const y of [0, 3]) for (const z of [0, 5]) corners.push([x, y, z]);
let r = E.feature('hull', null, { points: [...corners, [1, 1, 1], [1, 1.5, 0], [0.5, 0, 2.5]] });
near('hull of a box volume', r.volume, 30); near('hull of a box area', r.area, 62); ok('hull of a box faces', E.faces(r.solid).faces.length === 6); closed(r, 'hull of a box'); E.dispose(r.solid);
// a regular octahedron of half-diagonal 3: volume 4/3 a^3, area 2 sqrt(3) a^2 · 2
r = E.feature('hull', null, { points: [[3, 0, 0], [-3, 0, 0], [0, 3, 0], [0, -3, 0], [0, 0, 3], [0, 0, -3]] });
near('hull octahedron volume', r.volume, 36); near('hull octahedron area', r.area, 36 * Math.sqrt(3)); E.dispose(r.solid);
refused('hull of points in one plane is refused', () => E.feature('hull', null, { points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]] }));

// ---- the hull of two circles: the oloid (two unit circles in square planes, each through the other's center): area 4 pi r^2
r = E.feature('hull', null, { curves: [{ kind: 'circle', c: O, x: X, y: Y, r: 10 }, { kind: 'circle', c: [10, 0, 0], x: X, y: Z, r: 10 }] });
near('oloid area', r.area, 4 * PI * 100, 1e-6); near('oloid volume', r.volume, 3.0524184684 * 1000, 1e-6); closed(r, 'oloid'); E.dispose(r.solid);
// two equal circles on one axis: the cylinder between them
r = E.feature('hull', null, { curves: [{ kind: 'circle', c: O, x: X, y: Y, r: 4 }, { kind: 'circle', c: [0, 0, 9], x: X, y: Y, r: 4 }] });
near('hull of two coaxial circles volume', r.volume, PI * 16 * 9, 1e-6); near('hull of two coaxial circles area', r.area, 2 * PI * 16 + 2 * PI * 4 * 9, 1e-6); E.dispose(r.solid);

// ---- the Minkowski sum of two boxes is the box of the summed sizes; of a box and a turned box, a zonotope of known volume
const A = box(O, 2, 3, 5), B = box([10, 10, 10], 1, 1, 1);
r = E.feature('minkowski', A, { other: B });
near('sum of two boxes volume', r.volume, 3 * 4 * 6); near('sum of two boxes area', r.area, 2 * (12 + 18 + 24)); closed(r, 'sum of two boxes'); E.dispose(r.solid);
// a cube of side a and a segment-like slab: sum of a unit cube and a cube turned 45 degrees about z (side s): prism over an octagon
const s = Math.SQRT2, q = [[0, 0], [1, 1], [0, 2], [-1, 1]];
const turned = E.feature('hull', null, { points: [...q.map(([x, y]) => [x, y, 0]), ...q.map(([x, y]) => [x, y, 1])] }).solid;
r = E.feature('minkowski', box(O, 1, 1, 1), { other: turned });
// octagon: unit square (1) + turned square (2) + 2 · mixed area (perimeter-like term: 4 edges of length sqrt2 each sweeping the unit square's width sqrt2/… ) = 1 + 2 + 4
near('sum of a cube and a turned cube volume', r.volume, (1 + 2 + 4) * 2); ok('sum of a cube and a turned cube faces', E.faces(r.solid).faces.length === 10); E.dispose(r.solid);

// ---- the offset by an ellipsoid: a box grown by the ellipsoid of half-axes (a, b, c): V = V0 + 2(a·yz + b·xz + c·xy) + pi(ab·z + bc·x + ac·y) + 4/3 pi abc
{
  const [x, y, z] = [12, 8, 5], [a, b, c] = [3, 3, 2];
  r = E.feature('offset', box([-6, -4, -2.5], x, y, z), { ellipsoid: [a, b, c] });
  near('box grown by a spheroid volume', r.volume, x * y * z + 2 * (a * y * z + b * x * z + c * x * y) + PI * (a * b * z + b * c * x + a * c * y) + 4 / 3 * PI * a * b * c, 1e-6); closed(r, 'box grown by a spheroid'); E.dispose(r.solid);
  // by a ball it is the round offset
  r = E.feature('offset', box(O, x, y, z), { ellipsoid: [2, 2, 2] });
  near('box grown by a ball volume', r.volume, x * y * z + 4 * (y * z + x * z + x * y) + PI * 4 * (x + y + z) + 4 / 3 * PI * 8, 1e-6);
  near('box grown by a ball area', r.area, 2 * (x * y + y * z + x * z) + 2 * PI * 2 * (x + y + z) + 4 * PI * 4, 1e-6); E.dispose(r.solid);
  refused('an ellipsoid with a zero half-axis is refused', () => E.feature('offset', box(O, 1, 1, 1), { ellipsoid: [1, 0, 1] }));
}

// ---- a round offset far above the working size (the copy scaled to the working size and back): a drilled plate 200 across grown by its hole's radius, 30
{
  const plate = E.boolean(box([-100, -100, 0], 200, 200, 40), E.primitive('cylinder', { base: [0, 0, -10], axis: Z, radius: 30, height: 60 }).solid, 'subtract').solid;
  r = E.feature('offset', plate, { distance: 30, corners: 'round' });
  ok('large drilled plate: the way taken is said', typeof r.way === 'string', String(r.way));
  // the hole's wall closes at exactly its radius; what is left is the box grown by a ball of 30, less a dimple at each mouth (under
  // the round of the hole's rim, a torus of tube radius d about a circle of radius d): 2 pi d^3 (5/6 - pi/4) each
  const [x, y, z, d] = [200, 200, 40, 30];
  near('large drilled plate grown by its hole volume', r.volume, x * y * z + 2 * d * (y * z + x * z + x * y) + PI * d * d * (x + y + z) + 4 / 3 * PI * d ** 3 - 4 * PI * d ** 3 * (5 / 6 - PI / 4), 1e-6); E.dispose(r.solid);
}

// ---- a round that runs out to nothing: the cube's edge, radius 2 down to 0. Taken away: the cone over the quarter-round gap
{
  const cube = box(O, 10, 10, 10), e = E.edges(cube).edges.find((q) => [q.a, q.b].every((p) => Math.abs(p[0] - 10) < 1e-9 && Math.abs(p[1] - 10) < 1e-9));
  const up = e.a[2] < e.b[2];
  r = E.feature('fillet', cube, { edges: [e.index], radii: up ? [[0, 2], [1, 0]] : [[0, 0], [1, 2]] });
  near('round running out to nothing volume', r.volume, 1000 - (4 - PI) * 10 / 3, 1e-7); closed(r, 'round running out to nothing'); E.dispose(r.solid);
  refused('a radius law of nothing at both ends is refused', () => E.feature('fillet', cube, { edges: [e.index], radii: [[0, 0], [1, 0]] }));
  refused('a radius of nothing between the ends is refused', () => E.feature('fillet', cube, { edges: [e.index], radii: [[0, 1], [0.5, 0], [1, 1]] }));
}

// ---- the sweep with a scale
{
  const sq = (c, h) => [[c + h, 0, -h], [c + h, 0, h], [c - h, 0, h], [c - h, 0, -h]].map((p, i, a) => ({ kind: 'line', a: p, b: a[(i + 1) % 4] }));
  // along a straight path: the frustum of a square pyramid, V = L/3 (A0 + A1 + sqrt(A0 A1))
  r = E.feature('sweep', null, { profile: sq(0, 6), path: [{ kind: 'line', a: O, b: [0, 40, 0] }], scale: 0.5 });
  near('square narrowed along a line volume', r.volume, 40 / 3 * (144 + 36 + 72)); closed(r, 'square narrowed along a line'); E.dispose(r.solid);
  // round a quarter turn of radius R, half-width h(t) = h0 (1 + (k - 1) t): the section's centroid stays on the arc, V = R · (pi/2) · mean of (2h)^2
  const R = 30, h0 = 9, k = 6 / 9;
  r = E.feature('sweep', null, { profile: sq(R, h0), path: [{ kind: 'arc', c: O, x: X, y: Y, r: R, t0: 0, t1: PI / 2 }], scale: k });
  near('square narrowed round a quarter turn volume', r.volume, R * PI / 2 * 4 * h0 * h0 * (1 + k + k * k) / 3, 1e-6); closed(r, 'square narrowed round a quarter turn'); E.dispose(r.solid);
  refused('a scale of 1 is refused (the plain sweep is asked without it)', () => E.feature('sweep', null, { profile: sq(R, h0), path: [{ kind: 'line', a: O, b: [0, 40, 0] }], scale: 1 }), 'krn.err.args');
}

console.log(bad ? `${bad} FAILED` : 'all passed');
process.exit(bad ? 1 : 0);
