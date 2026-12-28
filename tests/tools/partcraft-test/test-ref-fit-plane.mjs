#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-ref-fit-plane.mjs — 0.16 MW.1548: a plane Fitted to points (refgeom.js), alone and on both kernels. The distances are
 * worked out here on their own (not with the code under test).
 *   node tools/partcraft-test/test-ref-fit-plane.mjs [--verbose]
 */
import { block, builders, S, P, B, V, DEV } from './mw1548-block.mjs';

const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, t = 1e-9) => !!a && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= t);
const { fitPlane, refFeature } = await import(DEV + 'refgeom.js');

console.log('\n== the maths');
let f = fitPlane([[0, 0, 20], [60, 0, 20], [60, 40, 20], [0, 40, 20]]);
ok(near(f.n.map(Math.abs), [0, 0, 1]) && f.o[2] === 20 && f.maxDist === 0, `four coplanar corners: ${f.n} ${f.o} ${f.maxDist}`);
// Four corners of a 2a × 2b rectangle, one lifted by h: by symmetry the fit of heights is z = h/4 (1 + x/a + y/b), so the
// vertical residuals are ±h/4; the least-squares-of-distances plane is found here by a fine independent search.
const independent = (pts) => {
  const o = pts.reduce((s, p) => s.map((v, i) => v + p[i] / pts.length), [0, 0, 0]);
  const cost = (u, v) => { const n = [u, v, 1], l = Math.hypot(...n); return pts.reduce((s, p) => s + ((p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1] + (p[2] - o[2]) * n[2]) ** 2, 0) / (l * l); };
  // Newton on the two slopes, derivatives by differences
  let u = 0, v = 0;
  for (let k = 0; k < 40; k++) {
    const h = 1e-4, c = cost(u, v), gu = (cost(u + h, v) - cost(u - h, v)) / (2 * h), gv = (cost(u, v + h) - cost(u, v - h)) / (2 * h);
    const uu = (cost(u + h, v) - 2 * c + cost(u - h, v)) / (h * h), vv = (cost(u, v + h) - 2 * c + cost(u, v - h)) / (h * h);
    const uv = (cost(u + h, v + h) - cost(u + h, v - h) - cost(u - h, v + h) + cost(u - h, v - h)) / (4 * h * h);
    const det = uu * vv - uv * uv;
    u -= (vv * gu - uv * gv) / det; v -= (uu * gv - uv * gu) / det;
  }
  const l = Math.hypot(u, v, 1);
  return Math.max(...pts.map((p) => Math.abs((p[0] - o[0]) * u + (p[1] - o[1]) * v + p[2] - o[2]) / l));
};
const lifted = [[0, 0, 20], [60, 0, 20], [60, 40, 21], [0, 40, 20]], truth = independent(lifted);
f = fitPlane(lifted);
ok(Math.abs(f.maxDist - truth) < 1e-6 && Math.abs(truth - 0.25) < 1e-3, `one corner lifted by 1: largest distance ${f.maxDist}, on its own ${truth}`);
ok(fitPlane([[0, 0, 0], [1, 1, 1], [5, 5, 5]]) === null, 'three points on a line: no plane');
ok(fitPlane([[0, 0, 0], [1, 1, 1], [5, 5, 5], [7, 7, 7]]) === null, 'four on a line: no plane');
f = fitPlane([[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
ok(near(f.n.map(Math.abs), [1, 1, 1].map(() => 1 / Math.sqrt(3))) && f.maxDist === 0, 'three points: the three-point plane');
const R = { point: (r) => r, fail: (m) => { throw new Error(m); } };
const plane = (points, more = {}) => refFeature({ type: 'plane', mode: 'fit', points, ...more }, R);
ok(plane(lifted).frame.n[2] > 0.99 && plane(lifted, { toward: [0.3, 0.2, -1] }).frame.n[2] < -0.99, 'the normal takes the side looked from');
ok(plane(lifted, { toward: [0, 0, 1], flip: true }).frame.n[2] < -0.99, 'Flip turns it over');
const msg = (fn) => { try { fn(); return ''; } catch (e) { return e.message; } };
ok(/at least three/.test(msg(() => plane([[0, 0, 0], [1, 0, 0]]))), 'two points are refused in words');
ok(/one line/.test(msg(() => plane([[0, 0, 0], [1, 0, 0], [2, 0, 0]]))), 'points on a line are refused in words');

for (const kernel of ['default', 'exact']) {
  console.log('\n== ' + kernel);
  const build = builders[kernel];
  const { part, extrude } = await block(build);
  const r0 = await build(part);
  const edge = (fn) => { const e = r0.edges.find(fn); if (!e) throw new Error('edge not found'); return B.edgeRef(e); };
  const top = (e) => e.type === 'line' && Math.abs(e.a[2] - 20) < 1e-6 && Math.abs(e.b[2] - 20) < 1e-6;
  const x0 = edge((e) => top(e) && Math.abs(e.a[1]) < 1e-6 && Math.abs(e.b[1]) < 1e-6);
  const xL = edge((e) => top(e) && Math.abs(e.a[1] - 40) < 1e-6 && Math.abs(e.b[1] - 40) < 1e-6);
  const holeE = edge((e) => e.type === 'circle' && Math.abs(e.circ.c[2] - 20) < 1e-6 && Math.abs(e.circ.r - 5) < 1e-6);
  const c = (edgeRef, p) => ({ kind: 'vertex', edge: edgeRef, p });
  const corners = [c(x0, [0, 0, 20]), c(x0, [60, 0, 20]), c(xL, [52, 40, 20]), c(xL, [0, 40, 20])];
  const p = P.readPart(P.toJSON(part));
  const flat = P.addFeature(p, 'plane', { mode: 'fit', points: corners, toward: [0.5, -0.5, 0.7] });
  const sk = S.newSketch(); S.addPoint(sk, 60, 40);
  const psk = P.addFeature(p, 'sketch', { plane: { kind: 'fixed', o: [0, 0, 21], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }, sketch: sk });
  const up = { kind: 'sketch', sketch: psk.id, entity: S.loosePoints(psk.sketch)[0].id };
  const up4 = [c(x0, [0, 0, 20]), c(x0, [60, 0, 20]), up, c(xL, [0, 40, 20])];
  const bent = P.addFeature(p, 'plane', { mode: 'fit', points: up4, toward: [0, 0, 1] });
  const line = P.addFeature(p, 'plane', { mode: 'fit', points: [c(x0, [0, 0, 20]), c(x0, [60, 0, 20]), { kind: 'fixed', p: [30, 0, 20] }], toward: [0, 0, 1] });
  const ring = P.addFeature(p, 'plane', { mode: 'fit', points: [{ kind: 'center', edge: holeE }, c(x0, [0, 0, 20]), c(x0, [60, 0, 20])], toward: [0, 0, 1] });
  const onIt = S.newSketch(); S.addCircle(onIt, [0, 0], 2);
  const s2 = P.addFeature(p, 'sketch', { plane: { kind: 'ref', feature: flat.id }, sketch: onIt });
  const json = P.toJSON(p), back = P.readPart(json);
  ok(JSON.stringify(JSON.parse(P.toJSON(back)).features.map((x) => x.points)) === JSON.stringify(JSON.parse(json).features.map((x) => x.points)) && back.features.find((x) => x.id === flat.id).points.length === 4 && back.features.find((x) => x.id === ring.id).points[0].kind === 'center', 'save and reopen keeps the lists');
  ok(JSON.parse(json).version === 217, `the file says version ${JSON.parse(json).version}`);
  let r = await build(back), g = r.refGeom.get(flat.id);
  ok(r.results.get(flat.id).status === 'ok' && near(g.frame.n, [0, 0, 1]) && Math.abs(g.center[2] - 20) < 1e-9 && g.maxDist === 0, `the four top corners: ${g?.frame.n} at ${g?.center}, ${g?.maxDist} ${r.results.get(flat.id).message || ''}`);
  g = r.refGeom.get(bent.id);
  const want = independent([[0, 0, 20], [60, 0, 20], [60, 40, 21], [0, 40, 20]]);
  ok(g && Math.abs(g.maxDist - want) < 1e-6, `one point a sketch point 1 mm up: ${g?.maxDist} against ${want} ${r.results.get(bent.id).message || ''}`);
  ok(/one line/.test(r.results.get(line.id).message || ''), `three in a line: ${r.results.get(line.id).message}`);
  g = r.refGeom.get(ring.id);
  ok(g && near(g.frame.n, [0, 0, 1], 1e-9), `a circle's center and two corners ${r.results.get(ring.id).message || ''}`);
  ok(r.results.get(s2.id).status === 'ok', 'a sketch on the fitted plane');
  back.features.find((x) => x.id === extrude.id).depth = 30;
  r = await build(back); g = r.refGeom.get(flat.id);
  ok(g && Math.abs(g.center[2] - 30) < 1e-9 && near(g.frame.n, [0, 0, 1]) && Math.abs(r.refGeom.get(ring.id).center[2] - 30) < 1e-9 && r.results.get(s2.id).status === 'ok', `height 30: the plane, its sketch and the center follow (${g?.center})`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
