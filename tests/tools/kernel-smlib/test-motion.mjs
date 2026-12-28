#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: heavy
// time-limit: 300
/**
 * test-motion.mjs — the sweep of a flat-faced solid through a motion given step by step (feature 'sweepSolid', motion kind
 * 'general', bind/bind_motion.cpp) against closed forms derived here.
 * SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-motion.mjs [name filter]
 */
import { create } from './engine-node.mjs';

const PI = Math.PI, E = create();
await E.ready();
let good = 0, bad = 0;
const only = process.argv[2];
const box = (corner, size) => E.primitive('box', { corner, size });
function test(name, make, steps, volume, area, rel = 1e-6, way = undefined) {
  if (only && !name.includes(only)) return;
  const t0 = Date.now();
  try {
    const r = E.feature('sweepSolid', make().solid, { motion: { kind: 'general', steps, way } });
    const m = E.measure(r.solid);
    const ok = Math.abs(m.volume - volume) <= rel * volume && (area === null || Math.abs(m.area - area) <= rel * area) && E.tessellate(r.solid, { tol: 0.02 }).closed;
    ok ? good++ : bad++;
    console.log(`${ok ? 'pass' : 'FAIL'} ${name}  V ${m.volume} / ${volume}  A ${m.area} / ${area}  ${Date.now() - t0} ms`);
  } catch (e) { bad++; console.log(`FAIL ${name}  ${e.code} ${JSON.stringify(e.vars)} ${e.vars ? '' : e.stack}  ${Date.now() - t0} ms`); }
}
function refused(name, make, steps, where) {
  if (only && !name.includes(only)) return;
  try { E.feature('sweepSolid', make().solid, { motion: { kind: 'general', steps } }); bad++; console.log(`FAIL ${name}  not refused`); }
  catch (e) { const w = e.vars && e.vars.vars && e.vars.vars.where; const ok = !where || w === where || e.code === where; ok ? good++ : bad++; console.log(`${ok ? 'pass' : 'FAIL'} ${name}  refused: ${e.code} ${w}`); }
}

{ // a box slid along a line that lies in none of its faces: the box + three slabs (a zonotope of four edges)
  const a = [10, 6, 4], d = [8, 5, 3];
  const V = a[0] * a[1] * a[2] + d[0] * a[1] * a[2] + d[1] * a[0] * a[2] + d[2] * a[0] * a[1];
  const A = 2 * (a[0] * a[1] + a[0] * a[2] + a[1] * a[2] + a[0] * Math.hypot(d[1], d[2]) + a[1] * Math.hypot(d[0], d[2]) + a[2] * Math.hypot(d[0], d[1]));
  test('box slid aslant', () => box([0, 0, 0], a), [{ slide: [[0, 0, 0], d] }], V, A);
  test('box slid aslant in two steps', () => box([0, 0, 0], a), [{ slide: [[0, 0, 0], [d[0], 0, 0]] }, { slide: [[0, 0, 0], [0, d[1], d[2]]] }], V, A);
  // carried by a frame that rides a straight path: the frame never turns, so the same again
  test('box carried along a straight path', () => box([0, 0, 0], a), [{ path: { curve: { kind: 'nurbs', degree: 1, cps: [[1, 2, 3], [1 + d[0], 2 + d[1], 3 + d[2]]] } } }], V, A);
  // speeding up along the same line sweeps the same
  test('box slid aslant, speeding up', () => box([0, 0, 0], a), [{ slide: [[0, 0, 0], d.map((x) => x / 2), d.map((x) => x / 2)] }], V, A);
}
{ // a bar [x0, x1] x [-w, w] x [0, h] turned a quarter about z. At radius r the bar covers the angles within acos(x0 / r) of its
  // middle up to its near corners, within asin(w / r) beyond them, and the turn adds a quarter turn to that:
  // area = pi/4 (R^2 - x0^2) + [r^2 acos(x0 / r) - x0 sqrt(r^2 - x0^2)] at the near corner + [r^2 asin(w / r) + w sqrt(r^2 - w^2)] near to far corner
  const x0 = 4, x1 = 6, w = 1, h = 3, rn = Math.hypot(x0, w), R = Math.hypot(x1, w);
  const G = (r) => r * r * Math.asin(w / r) + w * Math.sqrt(r * r - w * w);
  const area = PI / 4 * (R * R - x0 * x0) + rn * rn * Math.acos(x0 / rn) - x0 * w + G(R) - G(rn);
  test('bar turned a quarter', () => box([x0, -w, 0], [x1 - x0, 2 * w, h]), [{ turn: { base: [0, 0, 0], axis: [0, 0, 1], angle: [0, PI / 2] } }], area * h, null);
}
{ // an L of two boxes (two convex parts) slid along x: its volume + its shadow along x times the slide
  const L = () => E.boolean(box([0, 0, 0], [2, 1, 1]).solid, box([0, 1, 0], [1, 1, 1]).solid, 'union');
  test('L slid aslant', L, [{ slide: [[0, 0, 0], [3, 0.5, 0.25]] }], 3 + 3 * 2 + 0.5 * 2 + 0.25 * 3, null);
}
// ---- every swept face at once, cut where they cross by our own arrangement (bind_arrange.cpp), the outside kept
{ // the same closed forms by that way alone
  const a = [10, 6, 4], d = [8, 5, 3];
  const V = a[0] * a[1] * a[2] + d[0] * a[1] * a[2] + d[1] * a[0] * a[2] + d[2] * a[0] * a[1];
  const A = 2 * (a[0] * a[1] + a[0] * a[2] + a[1] * a[2] + a[0] * Math.hypot(d[1], d[2]) + a[1] * Math.hypot(d[0], d[2]) + a[2] * Math.hypot(d[0], d[1]));
  test('arranged: box slid aslant', () => box([0, 0, 0], a), [{ slide: [[0, 0, 0], d] }], V, A, 1e-6, 'arranged');
  // a bar turned a whole turn about a line it does not meet: the ring from its near face (the bar crosses the plane through
  // the line square to that face) out to its farthest corner
  const x0 = 4, x1 = 6, h = 3, R = Math.hypot(x1, 1.5);
  test('arranged: bar turned a whole turn', () => box([x0, -1.5, 0], [x1 - x0, 2.5, h]), [{ turn: { base: [0, 0, 0], axis: [0, 0, 1], angle: [0, 2 * PI] } }],
    PI * (R * R - x0 * x0) * h, 2 * PI * (R * R - x0 * x0) + 2 * PI * (R + x0) * h, 1e-6, 'arranged');
}
{ // a square bar of side s carried once round a circle of radius q without turning (turned back about its own middle as fast
  // as it is carried round): its section sweeps the circle's line widened by the square, s^2 + 4 s q + pi q^2 less the hole, the
  // points whose square (all four corners) stays inside the circle: four arcs of radius q about the square's corners. In one
  // quadrant, with a = s / 2 and b = sqrt(q^2 - a^2): q^2 / 2 (asin(b / q) - asin(a / q)) - a b + a^2, its arc q (asin(b / q) - asin(a / q)).
  // The spans of this motion meet face on face, which SMLib's union refuses: it is made by the arrangement (the fallback).
  const s = 2, q = 5, h = 2, a = s / 2, b = Math.sqrt(q * q - a * a), arc = Math.asin(b / q) - Math.asin(a / q);
  const hole = 4 * (q * q / 2 * arc - a * b + a * a), sect = s * s + 4 * s * q + PI * q * q - hole;
  test('square bar carried round without turning', () => box([q - a, -a, 0], [s, s, h]),
    [{ turn: { base: [q, 0, 0], axis: [0, 0, 1], angle: [0, -2 * PI] } }, { turn: { base: [0, 0, 0], axis: [0, 0, 1], angle: [0, 2 * PI] } }],
    sect * h, 2 * sect + (4 * s + 2 * PI * q + 4 * q * arc) * h);
}
// a solid with a curved face is not this builder's: it goes on to the one-smooth-face sweep, which refuses a cylinder
refused('cylinder tumbled', () => E.primitive('cylinder', { base: [3, 0, 0], axis: [0, 0, 1], radius: 1, height: 2 }), [{ turn: { base: [0, 0, 0], axis: [0, 0, 1], angle: [0, 1] } }, { turn: { base: [0, 0, 0], axis: [1, 0, 0], angle: [0, 1] } }], null);
refused('no steps', () => box([0, 0, 0], [1, 1, 1]), [], 'krn.err.args');

console.log(`${good} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
