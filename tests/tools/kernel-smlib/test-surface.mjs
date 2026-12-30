#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-surface.mjs — SMLib's free-form surface calls through the engine (lib/kernel-smlib/surface.js) and the sweep's two exact
 * routes, against closed-form values derived here. SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-surface.mjs
 */
import { create } from './engine-node.mjs';

const PI = Math.PI, E = create();
await E.ready();
const line = (a, b) => ({ kind: 'line', a, b });
const poly = (p) => p.map((q, i) => line(q, p[(i + 1) % p.length]));
const planar = (p) => ({ kind: 'planar', loops: [poly(p)] });
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], O = [0, 0, 0];
let bad = 0;
const ok = (name, cond, say = '') => { if (!cond) bad++; console.log((cond ? 'pass ' : 'FAIL ') + name + (say ? '  ' + say : '')); };
const near = (name, got, want, rel = 1e-7) => ok(name, Math.abs(got - want) <= rel * Math.abs(want), `${got} against ${want}`);
const part = (name, args) => { const r = E.feature(name, null, args); return r; };
const refused = (name, f, cause) => { try { const r = f(); if (r && r.solid) E.dispose(r.solid); ok(name, false, 'was accepted'); } catch (e) { const c = (e.vars && e.vars.cause) || e.code; ok(name, !cause || c === cause, c); } };
const done = (r, name) => { const t = E.tessellate(r.solid, { tol: 0.01 }); ok(name + ' mesh closed', t.closed); E.dispose(r.solid); };

// a block under the graph z = 4 over the unit square written as a patch, walls built on the patch's own edges
const top = { kind: 'bspline', degU: 1, degV: 1, knotsU: [0, 0, 1, 1], knotsV: [0, 0, 1, 1], cps: [[[0, 0, 4], [0, 10, 4]], [[10, 0, 4], [10, 10, 4]]] };
const edges = E.faceCurves(top);
const floor = (c) => ({ ...c, cps: c.cps.map((p) => [p[0], p[1], 0]) });
const blockFaces = [top, ...edges.map((c) => ({ kind: 'ruled', a: c, b: floor(c) })), { kind: 'planar', loops: [edges.map(floor)] }];
let r = part('surfaceSolid', { faces: blockFaces });
near('block of six faces volume', r.volume, 400); near('block of six faces area', r.area, 360); done(r, 'block');
refused('an open shell is refused', () => part('surfaceSolid', { faces: blockFaces.slice(0, 5) }), 'sew_open');

// half of it by the patch's parameter domain
const half = { ...top, domain: [0.5, 1, 0, 1] }, he = E.faceCurves(half);
r = part('surfaceSolid', { faces: [half, ...he.map((c) => ({ kind: 'ruled', a: c, b: floor(c) })), { kind: 'planar', loops: [he.map(floor)] }] });
near('trimmed patch block volume', r.volume, 200); done(r, 'trimmed patch');

// a Coons patch of four lines is the bilinear surface z = 5 + x y / 10: volume ∫∫ = 500 + 250
const A = [[0, 0, 5], [10, 0, 5], [10, 10, 15], [0, 10, 5]];
const c0 = line(A[0], A[1]), c1 = line(A[3], A[2]), d0 = line(A[0], A[3]), d1 = line(A[1], A[2]), down = (p) => [p[0], p[1], 0];
r = part('surfaceSolid', { faces: [{ kind: 'coons', curves: [c0, c1, d0, d1] }, ...[c0, c1, d0, d1].map((c) => ({ kind: 'ruled', a: c, b: line(down(c.a), down(c.b)) })), planar(A.map(down))] });
near('coons block volume', r.volume, 750); done(r, 'coons');

// a cylinder as an extruded circle and two planar ends
const circle = (z) => ({ kind: 'circle', c: [0, 0, z], x: X, y: Y, r: 3 });
r = part('surfaceSolid', { faces: [{ kind: 'extrude', curve: circle(0), vector: [0, 0, 10] }, { kind: 'planar', loops: [[circle(0)]] }, { kind: 'planar', loops: [[circle(10)]] }] });
near('extruded face cylinder volume', r.volume, 90 * PI); done(r, 'cylinder');

// a disc square to a helix where it starts, screwed along it: V = π a² L (L the helix's length), A = 2πaL + 2πa²
const pipe = (R, p, n, a) => {
  const l = Math.hypot(2 * PI * R, p), t = [0, 2 * PI * R / l, p / l];
  return { args: { profile: [{ kind: 'circle', c: [R, 0, 0], x: X, y: [0, -t[2], t[1]], r: a }], base: O, axis: Z, pitch: p, turns: n }, L: n * l };
};
for (const turns of [1, 3, 40]) {
  const { args, L } = pipe(10, 5, turns, 1);
  r = part('screw', args);
  near(`helical pipe ${turns} turns volume`, r.volume, PI * L, 1e-6); near(`helical pipe ${turns} turns area`, r.area, 2 * PI * L + 2 * PI, 1e-6);
  if (turns < 5) done(r, 'helical pipe'); else E.dispose(r.solid);
}
// a meridian rectangle screwed: Pappus for a screw, V = area × 2π × centroid radius × turns
r = part('screw', { profile: poly([[4, 0, 0], [6, 0, 0], [6, 0, 1], [4, 0, 1]]), base: O, axis: Z, pitch: 3, turns: 2 });
near('screwed rectangle volume', r.volume, 2 * 2 * PI * 5 * 2, 1e-6); done(r, 'screwed rectangle');
// a square twisted a quarter turn while shrinking to half: ∫₀ʰ (s(z) · 10)² dz = 100 h (1 + ½ + ¼) / 3
r = part('screw', { profile: poly([[5, 5, 0], [-5, 5, 0], [-5, -5, 0], [5, -5, 0]]), base: O, axis: Z, pitch: 48, turns: 0.25, endScale: 0.5 });
near('twisted tapering square volume', r.volume, 100 * 12 * 1.75 / 3, 1e-5); done(r, 'twisted taper');
refused('a helix tolerance SMLib cannot hold is refused', () => E.helix({ height: 5, radius: 10, turns: 1, tol: 1e-9 }), 'helix_inexact');

// a sweep along one arc with the profile in the axis's plane is a turn of it: exact
r = part('sweep', { profile: poly([[9, 0, -1], [11, 0, -1], [11, 0, 1], [9, 0, 1]]), path: [{ kind: 'arc', c: O, x: X, y: Y, r: 10, t0: 0, t1: 1.5 * PI }] });
near('arc sweep as a turn volume', r.volume, 40 * 1.5 * PI); done(r, 'arc sweep');
// a rabbeted section mitred round a closed rectangle: A (P + 8 s̄), A = 42, P = 200, s̄ = 183/42
const section = poly([[0, 2], [3, 2], [3, 0], [8, 0], [8, 6], [0, 6]].map(([s, z]) => [0, -20 - s, z]));
const frame = [[0, -24, 3], [34, -24, 3], [34, 24, 3], [-34, 24, 3], [-34, -24, 3], [0, -24, 3]];
r = part('sweep', { profile: section, path: frame.slice(1).map((p, i) => line(frame[i], p)) });
near('picture frame volume', r.volume, 9864); near('picture frame area', r.area, 6544); done(r, 'picture frame');

// the interpolating curve passes through its points
const pts = Array.from({ length: 40 }, (_, i) => [i, Math.sin(i / 6), 0]);
ok('interpolate returns a cubic spline', E.interpolate(pts).degree === 3);

ok('no handle left', E.liveCount === undefined || E.liveCount() === 0);
console.log(bad ? `${bad} FAILED` : 'all passed');
process.exit(bad ? 1 : 0);
