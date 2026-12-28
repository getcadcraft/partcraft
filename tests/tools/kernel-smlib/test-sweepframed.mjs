#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sweepframed.mjs — the sweep along a free curve by frames of the binding's own (bind_surface.cpp, opSweepFramed; the
 * engine's feature('sweep', null, { profile, path, frames: true })), held against closed forms: a closed pipe tied in a trefoil,
 * a square bar along the same knot (the frame's left-over turn spread along the length), a rectangle carried half round a
 * circle (Pappus), a pipe along a helix (open, capped), a tighter and a looser tolerance; and what it refuses: a path bending
 * tighter than the profile reaches, a path passing through its own pipe, a path with a corner.
 *   SMLIB_MODULE=<smlib.mjs> node tools/kernel-smlib/test-sweepframed.mjs
 */
import { create } from './engine-node.mjs';

const E = create({});
await E.ready();
let pass = 0, fail = 0;
const ok = (name, cond, note = '') => { if (cond) { pass++; console.log('pass ', name, note); } else { fail++; console.log('FAIL ', name, note); } };
const { PI, sqrt, cos, sin, hypot } = Math;
const sub = (a, b) => a.map((x, i) => x - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = hypot(...a); return a.map((x) => x / l); };
const line = (a, b) => ({ kind: 'line', a, b });
const poly = (pts) => pts.map((p, i) => line(p, pts[(i + 1) % pts.length]));
const rel = (a, b) => Math.abs(a - b) / Math.abs(b);
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };
const why = (e) => (e ? e.code + ' ' + JSON.stringify(e.vars || {}).slice(0, 160) : 'nothing thrown');
function swept(name, profile, path, { volume, area, tol, to = 1e-8 } = {}) {
  const t0 = performance.now();
  let r;
  try { r = E.feature('sweep', null, { profile, path: [path], frames: true, ...(tol ? { tol } : {}) }, {}); }
  catch (e) { ok(name + ': built', false, why(e)); return null; }
  const ms = Math.round(performance.now() - t0);
  const m = E.measure(r.solid, {}), mesh = E.tessellate(r.solid, { tol: 0.05 });
  ok(name + ': a closed solid', mesh.closed === true, `${ms} ms`);
  if (volume !== undefined) ok(name + ': volume', rel(m.volume, volume) <= to, `${m.volume} against ${volume}: ${rel(m.volume, volume).toExponential(2)}`);
  if (area !== undefined) ok(name + ': area', rel(m.area, area) <= to, `${m.area} against ${area}: ${rel(m.area, area).toExponential(2)}`);
  return { solid: r.solid, m };
}

// ---- the trefoil 10 (4 cos 2t, 4 sin 2t, 3 cos 3t) / (5 - 3 sin 3t), exactly: six rational pieces of degree 6
const C3 = (t) => { const q = 10 / (5 - 3 * sin(3 * t)); return [q * 4 * cos(2 * t), q * 4 * sin(2 * t), q * 3 * cos(3 * t)]; };
function trefoil() {
  const pieces = 6, w0 = Math.tan(PI / pieces / 2), binom = [1, 6, 15, 20, 15, 6, 1];
  const hom = (mid, w) => { const t = mid + 2 * Math.atan(w), g = (1 + w * w) ** 3; return [40 * cos(2 * t) * g, 40 * sin(2 * t) * g, 30 * cos(3 * t) * g, (5 - 3 * sin(3 * t)) * g]; };
  const bernstein = (vals) => {
    const A = vals.map((v, j) => [...binom.map((c, k) => c * (j / 6) ** k * (1 - j / 6) ** (6 - k)), v]);
    for (let i = 0; i < 7; i++) {
      let p = i; for (let r = i + 1; r < 7; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      [A[i], A[p]] = [A[p], A[i]];
      for (let r = 0; r < 7; r++) if (r !== i) { const m = A[r][i] / A[i][i]; for (let q = i; q < 8; q++) A[r][q] -= m * A[i][q]; }
    }
    return A.map((row, i) => row[7] / row[i]);
  };
  const cps = [], w = [], knots = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < pieces; i++) {
    const mid = (2 * i + 1) * PI / pieces, at = Array.from({ length: 7 }, (_, j) => hom(mid, -w0 + 2 * w0 * j / 6));
    const co = [0, 1, 2, 3].map((q) => bernstein(at.map((h) => h[q])));
    for (let k = i ? 1 : 0; k < 7; k++) { cps.push([co[0][k] / co[3][k], co[1][k] / co[3][k], co[2][k] / co[3][k]]); w.push(co[3][k]); }
    for (let q = 0; q < 6; q++) knots.push(i + 1);
  }
  knots.push(pieces); cps[cps.length - 1] = cps[0]; w[w.length - 1] = w[0];
  return { kind: 'nurbs', degree: 6, knots, cps, w };
}
const knot = trefoil(), L = 5 * PI * sqrt(145);
const d = unit(sub(C3(1e-6), C3(-1e-6))), u = unit(cross(d, [0, 0, 1])), v = cross(d, u), at0 = C3(0);
const on = (a, b) => at0.map((x, i) => x + a * u[i] + b * v[i]);

swept('trefoil pipe', [{ kind: 'circle', c: at0, x: u, y: v, r: 1 }], knot, { volume: PI * L, area: 2 * PI * L });
// a square bar centred on the path: its area times the length, whatever the frame does (the sides' area is not four times the
// length: the turn spread along the knot twists them a little)
swept('trefoil square bar', poly([on(-0.5, -0.5), on(0.5, -0.5), on(0.5, 0.5), on(-0.5, 0.5)]), knot, { volume: L, to: 1e-8 });
{
  const loose = swept('trefoil pipe, tol 5e-6', [{ kind: 'circle', c: at0, x: u, y: v, r: 1 }], knot, { tol: 5e-6 });
  const tight = swept('trefoil pipe, tol 1e-8', [{ kind: 'circle', c: at0, x: u, y: v, r: 1 }], knot, { tol: 1e-8, volume: PI * L, area: 2 * PI * L, to: 1e-9 });
  const e = thrown(() => E.feature('sweep', null, { profile: [{ kind: 'circle', c: at0, x: u, y: v, r: 1 }], path: [knot], frames: true, tol: 1e-3 }, {}));
  ok('a tolerance looser than the solid\'s own is refused by the engine\'s check of every such sweep', e && e.vars && e.vars.cause === 'sweep_inexact', why(e));
  if (loose && tight) ok('the looser tolerance is within itself', rel(loose.m.volume, PI * L) <= 2e-5 && rel(loose.m.volume, PI * L) >= rel(tight.m.volume, PI * L), `${rel(loose.m.volume, PI * L).toExponential(2)} and ${rel(tight.m.volume, PI * L).toExponential(2)}`);
}

// ---- half a circle of radius 10 as two rational quarter arcs; a rectangle off the path: Pappus
{
  const s = Math.SQRT1_2, half = { kind: 'nurbs', degree: 2, knots: [0, 0, 0, 1, 1, 2, 2, 2], cps: [[10, 0, 0], [10, 10, 0], [0, 10, 0], [-10, 10, 0], [-10, 0, 0]], w: [1, s, 1, s, 1] };
  const rect = poly([[9, 0, -1], [12, 0, -1], [12, 0, 2], [9, 0, 2]]);
  swept('rectangle half round a circle', rect, half, { volume: 9 * 10.5 * PI, area: PI * 12 * 3 + PI * 9 * 3 + PI * (144 - 81) + 18 });
}

// ---- a pipe along two turns of a helix (the engine's own helix curve): open, two flat ends
{
  const R = 6, h = 5, turns = 2, r = 0.8;
  const hx = E.helix({ base: [0, 0, 0], axis: [0, 0, 1], x: [1, 0, 0], height: h, radius: R, turns, tol: 2e-7 });
  const len = hypot(2 * PI * R * turns, h), t = unit([0, 2 * PI * R * turns, h]), a = unit(cross(t, [0, 0, 1])), b = cross(t, a);
  swept('pipe along a helix', [{ kind: 'circle', c: [R, 0, 0], x: a, y: b, r }], hx, { volume: PI * r * r * len, area: 2 * PI * r * len + 2 * PI * r * r, to: 1e-6 });
}

// ---- refused
{
  // a cubic through a hairpin: the bend is tighter than a pipe of radius 2 can take
  const hairpin = { kind: 'nurbs', degree: 3, knots: [0, 0, 0, 0, 1, 1, 1, 1], cps: [[0, 0, 0], [10, 0, 0], [10, 1, 0], [0, 1, 0]] };
  const e1 = thrown(() => E.feature('sweep', null, { profile: [{ kind: 'circle', c: [0, 0, 0], x: [0, 1, 0], y: [0, 0, 1], r: 2 }], path: [hairpin], frames: true }, {}));
  ok('refused: a bend tighter than the profile reaches', e1 && /sweep_self/.test(e1.code + JSON.stringify(e1.vars || {})), why(e1));
  // a thin pipe takes the same hairpin's bend, but its two legs are 1 apart: a pipe of radius 0.6 would run into itself
  const hook = { kind: 'nurbs', degree: 3, knots: [0, 0, 0, 0, 1, 2, 3, 3, 3, 3], cps: [[0, 0, 0], [8, 0, 0], [14, 0, 0], [14, 1, 0], [8, 1, 0], [0, 1, 0]] };
  const e2 = thrown(() => E.feature('sweep', null, { profile: [{ kind: 'circle', c: [0, 0, 0], x: [0, 1, 0], y: [0, 0, 1], r: 0.2 }], path: [hook], frames: true }, {}));
  const e3 = thrown(() => E.feature('sweep', null, { profile: [{ kind: 'circle', c: [0, 0, 0], x: [0, 1, 0], y: [0, 0, 1], r: 0.6 }], path: [hook], frames: true }, {}));
  ok('a thin pipe round a hook is built or refused for its bend only', !e2 || /sweep_self/.test(e2.code + JSON.stringify(e2.vars || {})), why(e2));
  ok('refused: a pipe that would run into itself', e3 && /sweep_self/.test(e3.code + JSON.stringify(e3.vars || {})), why(e3));
  const bent = { kind: 'nurbs', degree: 1, knots: [0, 0, 1, 2, 2], cps: [[0, 0, 0], [10, 0, 0], [10, 10, 0]] };
  const e4 = thrown(() => E.feature('sweep', null, { profile: [{ kind: 'circle', c: [0, 0, 0], x: [0, 1, 0], y: [0, 0, 1], r: 1 }], path: [bent], frames: true }, {}));
  ok('refused: a path with a corner', e4 && /sweep_corner/.test(e4.code + JSON.stringify(e4.vars || {})), why(e4));
}
E.dispose();
console.log(`\n${pass} passed, ${fail} failed; handles left ${E.live().native}`);
process.exit(fail ? 1 : 0);
