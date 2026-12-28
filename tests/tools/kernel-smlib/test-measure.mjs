#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: heavy
/**
 * test-measure.mjs — the quadrature our patch puts before SMLib's Runge-Kutta passes in a face's mass properties
 * (patches/0020-quadrature-mass-properties.patch) held against those passes (measure(..., { integral: 'runge-kutta' }), the
 * module's measureSlow) and against closed forms: the same volume, area and centroid, on analytic faces, on spline faces, on
 * faces holding a pole, on many-knot helical faces and on slivers; and how long each takes.
 *   SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-measure.mjs
 */
import { create } from './engine-node.mjs';

const E = create({});
await E.ready();
let pass = 0, fail = 0;
const ok = (name, cond, note = '') => { if (cond) { pass++; console.log('pass ', name, note); } else { fail++; console.log('FAIL ', name, note); } };
const O = { measure: false };
const { PI, sqrt, cos, sin, acos, hypot } = Math;
const box = (corner, size) => E.primitive('box', { corner, size }, O).solid;
const cyl = (base, radius, height, axis = [0, 0, 1]) => E.primitive('cylinder', { base, axis, radius, height }, O).solid;
const sph = (center, radius) => E.primitive('sphere', { center, radius }, O).solid;
const tor = (center, major, minor) => E.primitive('torus', { center, axis: [0, 0, 1], major, minor }, O).solid;
const cone = (base, radius, radius2, height) => E.primitive('cone', { base, axis: [0, 0, 1], radius, radius2, height }, O).solid;
const bool = (a, b, op) => E.boolean(a, b, op, O).solid;
const line = (a, b) => ({ kind: 'line', a, b });
const poly = (pts) => pts.map((p, i) => line(p, pts[(i + 1) % pts.length]));

/** fast against slow (both at `acc`), and against the closed form where there is one. `agree`: the relative difference allowed
 *  between the two integrals (the slow one is asked for 1e-9 and comes out a little under that on curved trims). */
function hold(name, solid, { volume, area, centroid, agree = 2e-9, exact = 1e-9, acc = 1e-9, slow = true, settle = 2e-10, centre = 1e-8 } = {}) {
  let f, s, g, tf, ts;
  try {
    let t0 = performance.now(); f = E.measure(solid, { by: 'kernel', accuracy: acc }); tf = performance.now() - t0;
    g = E.measure(solid, { by: 'kernel', accuracy: acc, integral: 'tight' });
    if (slow) { t0 = performance.now(); s = E.measure(solid, { by: 'kernel', accuracy: acc, integral: 'runge-kutta' }); ts = performance.now() - t0; }
  } catch (e) { ok(name, false, e.code + ' ' + JSON.stringify(e.vars)); return; }
  const size = Math.cbrt(Math.abs(f.volume)) || 1;
  const rel = (x, y) => Math.abs(x - y) / Math.abs(y);
  // held a hundred times closer, the quadrature gives the same numbers
  ok(name + ': settled', rel(f.volume, g.volume) <= settle && rel(f.area, g.area) <= settle, `dV ${rel(f.volume, g.volume).toExponential(1)} dA ${rel(f.area, g.area).toExponential(1)}`);
  if (slow) {
    const dc = hypot(...f.centroid.map((x, i) => x - s.centroid[i])) / size;
    ok(name + ': quadrature = Runge-Kutta', rel(f.volume, s.volume) <= agree && rel(f.area, s.area) <= agree && dc <= Math.max(agree, centre),
      `dV ${rel(f.volume, s.volume).toExponential(1)} dA ${rel(f.area, s.area).toExponential(1)} dC ${dc.toExponential(1)} | ${tf.toFixed(0)} ms against ${ts.toFixed(0)} ms`);
  }
  if (volume !== undefined) {
    const eF = Math.max(rel(f.volume, volume), area === undefined ? 0 : rel(f.area, area));
    const eS = slow ? Math.max(rel(s.volume, volume), area === undefined ? 0 : rel(s.area, area)) : Infinity;
    // never further from the closed form than the slow passes are (beyond rounding), and within `exact` of it
    ok(name + ': closed form', eF <= exact && eF <= Math.max(eS + agree, 1e-13), `quadrature off ${eF.toExponential(1)}` + (slow ? `, Runge-Kutta off ${eS.toExponential(1)}` : ''));
  }
  if (centroid) ok(name + ': centroid', hypot(...f.centroid.map((x, i) => x - centroid[i])) <= 1e-9 * size, f.centroid.join(' '));
}

// ---- analytic faces, untrimmed and trimmed by lines and circles
hold('box', box([1, 2, 3], [4, 5, 6]), { volume: 120, area: 148, centroid: [3, 4.5, 6] });
hold('cylinder', cyl([0, 0, 0], 3, 10), { volume: 90 * PI, area: 78 * PI, centroid: [0, 0, 5] });
hold('leaning cylinder', cyl([1, 2, 3], 2, 7, [2 / 7, 3 / 7, 6 / 7]), { volume: 28 * PI, area: 36 * PI, centroid: [2, 3.5, 6] });
hold('sphere', sph([0, 0, 0], 5), { volume: 500 * PI / 3, area: 100 * PI, centroid: [0, 0, 0] });
hold('sphere off the origin', sph([30, -20, 10], 5), { volume: 500 * PI / 3, area: 100 * PI, centroid: [30, -20, 10] });
hold('torus', tor([0, 0, 0], 10, 3), { volume: 2 * PI * PI * 90, area: 4 * PI * PI * 30 });
hold('frustum', cone([0, 0, 0], 5, 2, 9), { volume: PI * 9 * (25 + 10 + 4) / 3, area: PI * (25 + 4 + 7 * sqrt(81 + 9)) });
hold('cone to its point', cone([0, 0, 0], 5, 0, 12), { volume: 100 * PI, area: PI * (25 + 5 * 13) });
// ---- Booleans: circles and ellipses on planes, cylinders, spheres; spline trims on crossing cylinders
hold('box less a bore', bool(box([0, 0, 0], [10, 10, 10]), cyl([5, 5, -1], 2, 12), 'subtract'), { volume: 1000 - 40 * PI, area: 600 - 8 * PI + 40 * PI });
hold('ball cap', bool(sph([0, 0, 0], 5), box([-6, -6, 3], [12, 12, 6]), 'intersect'), { volume: PI * 4 * (15 - 2) / 3, area: 2 * PI * 5 * 2 + PI * 16 });
hold('ball less a ball', bool(sph([0, 0, 0], 5), sph([6, 0, 0], 5), 'subtract'), { volume: 500 * PI / 3 - 2 * PI * 4 * (15 - 2) / 3, exact: 1e-6 });
{ const steinmetz = bool(cyl([0, 0, -10], 3, 20), cyl([-10, 0, 0], 3, 20, [1, 0, 0]), 'intersect');
  hold('crossing cylinders', steinmetz, { volume: 16 * 27 / 3, area: 16 * 9, exact: 1e-6 }); }
hold('cylinder cut aslant', bool(cyl([0, 0, 0], 3, 20), E.transform(box([-10, -10, 0], [20, 20, 30]), [0.8, 0, 0.6, 0, 0, 1, 0, 0, -0.6, 0, 0.8, 10, 0, 0, 0, 1], O).solid, 'subtract'), { volume: 90 * PI });
hold('torus less a slab', bool(tor([0, 0, 0], 10, 3), box([-20, -20, 1], [40, 40, 5]), 'subtract'));
hold('ball drilled off centre', bool(sph([0, 0, 0], 5), cyl([1, 2, -10], 1.5, 20), 'subtract'));
{ let s = sph([0, 0, 0], 10);
  for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0.6, 0.8, 0], [0, -0.6, 0.8]]) s = bool(s, sph(d.map((x) => 10.6 * x), 1.2), 'subtract');
  const cap = (R, r, d) => { const h1 = (r * r - (d - R) * (d - R)) / (2 * d), a = R - (d * d + R * R - r * r) / (2 * d), b = r - (d * d - R * R + r * r) / (2 * d); return [PI * a * a * (3 * R - a) / 3 + PI * b * b * (3 * r - b) / 3, 2 * PI * R * a, 2 * PI * r * b]; };
  const [v, off, on] = cap(10, 1.2, 10.6);
  hold('dimpled ball', s, { volume: 4000 * PI / 3 - 6 * v, area: 400 * PI + 6 * (on - off), exact: 1e-7 }); }
// ---- spline faces: extrudes, revolves and sweeps of spline profiles; a fillet's faces
{ const P = [[14, 0], [12, 8], [4, 6], [0, -21 / 8], [-4, 6], [-12, 8], [-14, 0], [-12, -8], [-4, -6], [0, 21 / 8], [4, -6], [12, -8]].map(([x, y]) => [x, y, 0]);
  const peanut = [{ kind: 'nurbs', degree: 3, knots: [...Array(19)].map((_, i) => i - 3), cps: [...P, ...P.slice(0, 3)] }];
  hold('spline prism', E.feature('extrude', null, { profile: peanut, direction: [0, 0, 1], distance: 10 }, O).solid); }
{ const bez = { kind: 'nurbs', degree: 3, knots: [0, 0, 0, 0, 1, 1, 1, 1], cps: [[0, 0, 0], [12, 16, 0], [26, 8, 0], [24, 0, 16]] };
  hold('pipe on a twisted cubic', E.feature('sweep', null, { profile: [{ kind: 'circle', c: [0, 0, 0], x: [-0.8, 0.6, 0], y: [0, 0, 1], r: 3 }], path: [bez] }, O).solid); }
{ const b = box([0, 0, 0], [10, 8, 6]);
  const r = E.feature('fillet', b, { edges: E.edges(b).edges.map((e) => e.index), radius: 1 }, O).solid;
  hold('box rounded all over', r, { volume: 480 - (4 - PI) * (10 + 8 + 6 - 6) * 1 - 8 * (1 - PI / 6) + 0 * 1, exact: 1 }); }
{ const b = bool(box([0, 0, 0], [20, 20, 10]), cyl([10, 10, -1], 4, 12), 'subtract');
  const rim = E.edges(b).edges.filter((e) => e.type === 'circle' || /circle|arc/.test(e.kind || e.type || '')).map((e) => e.index);
  if (rim.length) hold('bore with rounded rims', E.feature('fillet', b, { edges: rim, radius: 1 }, O).solid); }
// ---- a helical face of many knot spans, alone and cut
{ const coil = E.feature('screw', null, { profile: [{ kind: 'circle', c: [10, 0, 0], x: [1, 0, 0], y: [0, 0, 1], r: 1 }], base: [0, 0, 0], axis: [0, 0, 1], pitch: 5, turns: 3 }, O).solid;
  hold('coil of three turns', coil, { volume: PI * 2 * PI * 10 * 3, exact: 1e-6 });
  hold('coil cut by a slab', bool(coil, box([-20, 0, -5], [40, 40, 40]), 'intersect'));
  const thread = E.feature('screw', null, { profile: poly([[4, 0, -0.4], [5, 0, -0.1], [5, 0, 0.1], [4, 0, 0.4]]), base: [0, 0, 0], axis: [0, 0, 1], pitch: 1, turns: 12 }, O).solid;
  hold('thread ridge of twelve turns', thread, { volume: 12 * 2 * PI * (3.2 * (25 - 16) / 2 - 0.6 * (125 - 64) / 3), exact: 1e-6 });   // 2 pi r h(r), h = 0.8 - 0.6 (r - 4), r from 4 to 5
  hold('thread ridge inside a rod', bool(thread, cyl([0, 0, 2], 4.6, 7), 'intersect')); }
// ---- slivers: very little inside for the surface (the integral is asked tighter there)
hold('pole cap a ten-thousandth high', bool(sph([0, 0, 0], 5), box([-6, -6, 5 - 1e-4], [12, 12, 2]), 'intersect'), { volume: PI * 1e-8 * (15 - 1e-4) / 3, area: 2 * PI * 5 * 1e-4 + PI * (25 - (5 - 1e-4) ** 2), agree: 1e-7, exact: 1e-7, settle: 1e-8, centre: 1e-5 });   // each point of the ball is right to about 1e-13 mm, the cap 1e-4 high
hold('plate a thousandth thick', box([0, 0, 0], [100, 100, 0.001]), { volume: 10, area: 20000.4 });
// ---- far from the origin, and large
hold('ball a million out', sph([1e6, -2e6, 5e5], 5), { volume: 500 * PI / 3, area: 100 * PI, centroid: [1e6, -2e6, 5e5] });
hold('large torus', tor([0, 0, 0], 50000, 30000), { volume: 2 * PI * PI * 50000 * 30000 ** 2, area: 4 * PI * PI * 50000 * 30000 });

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
