#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-s3d-blend.mjs — MW.1734: a blend curve of the 3D sketch (sketch3d.js, with the blend of nurbs/match.js). The
 * expected values are worked out here, apart from the code under test: derivatives by arc length of lines, circles and the
 * parent spline at their ends, and how fast the blend's curvature closes on the parent's for each order of continuity. Then
 * the blend in use: part file version, a flat loft section, and a pipe and a sweep along it on the mesh engine.
 *   node bin/test-partcraft-s3d-blend.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const S = await import(DEV + 'sketch3d.js');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL('lang/en.json', DEV), 'utf8')) });
const P = await import(DEV + 'part.js'), K = await import(DEV + 'kernel.js'), SK = await import(DEV + 'sketch.js');
const R = await import(DEV + 'path-runs.js'), L = await import(DEV + 'loft-section3.js');
const { default: Module } = await import(new URL('../../../vendor/manifold-3d/current/manifold.js', DEV).href);
const M = await Module(); M.setup();
const C = await import(DEV + 'nurbs/curve.js');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (a, b, tol, m) => ok(dist(a, b) <= tol, `${m} (${a.map((v) => +v.toFixed(9))} vs ${b.map((v) => +v.toFixed(9))})`);
const neg = (a) => a.map((v) => -v);

// ---------------------------------------------------------------- derivatives by arc length
/** [c, c', c'', c''', c''''] at a parameter → the first four derivatives by arc length, by series inversion. */
function byArcLength(d) {
  const a = [1, 2, 6, 24].map((f, k) => d[k + 1].slice(0, 3).map((v) => v / f));
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const v = a.map((p, k) => p.map((x) => x * (k + 1)));   // c'(t) as a series in t
  const q = [dot(v[0], v[0]), 2 * dot(v[0], v[1]), 2 * dot(v[0], v[2]) + dot(v[1], v[1]), 2 * dot(v[0], v[3]) + 2 * dot(v[1], v[2])];
  const w0 = Math.sqrt(q[0]), w1 = q[1] / (2 * w0), w2 = (q[2] - w1 * w1) / (2 * w0), w3 = (q[3] - 2 * w1 * w2) / (2 * w0);
  const [s1, s2, s3, s4] = [w0, w1 / 2, w2 / 3, w3 / 4];   // s(t)
  const t = [0, 1 / s1, -s2 / s1 ** 3, (2 * s2 * s2 - s1 * s3) / s1 ** 5, (5 * s1 * s2 * s3 - s1 * s1 * s4 - 5 * s2 ** 3) / s1 ** 7];   // t(s)
  const times = (x, y) => [0, 1, 2, 3, 4].map((n) => { let r = 0; for (let i = 0; i <= n; i++) r += x[i] * y[n - i]; return r; });
  const out = [0, 1, 2, 3].map(() => [0, 0, 0]);
  let power = [1, 0, 0, 0, 0];
  for (let k = 0; k < 4; k++) { power = times(power, t); for (let n = 1; n <= 4; n++) out[n - 1] = out[n - 1].map((x, i) => x + a[k][i] * power[n]); }
  return out.map((p, n) => p.map((x) => x * [1, 2, 6, 24][n]));
}
{ // y = x²/2 at 0: curvature 1, its rate 0, and d4 = (0, -4, 0). The same whatever the parameter is.
  const want = [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -4, 0]];
  const plain = byArcLength([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 0], [0, 0, 0]]);
  const other = byArcLength([[0, 0, 0], [2, 0, 0], [2, 4, 0], [0, 12, 0], [0, 12, 0]]);   // the same curve with x = 2u + u²
  want.forEach((w, k) => { near(plain[k], w, 1e-12, 'the check itself, parabola d' + (k + 1)); near(other[k], w, 1e-11, 'another parameter, d' + (k + 1)); });
}

// ---------------------------------------------------------------- the parents
/** A line, an arc (center above the origin side) and a spline, none of them in one plane. */
function parents() {
  const sk = S.newSketch3d(), P = (p) => S.addPoint(sk, p);
  const line = S.addLine(sk, P([-60, 0, 0]), P([-20, 0, 0]));
  const arc = S.addArc(sk, P([40, 20, 10]), P([40, 0, 10]), P([60, 20, 10]), [0, 0, 1]);   // radius 20, from the bottom to the right
  const pts = [[0, 40, -10], [10, 55, 0], [30, 50, 20], [45, 65, 5], [70, 60, 15]].map(P);
  const spline = S.addSpline(sk, pts);
  return { sk, line, arc, spline };
}
const flip = (d) => d.map((v, k) => (k % 2 ? v : neg(v)));   // the same curve run the other way: odd derivatives turn round
const derivsAt = (curve, u) => byArcLength(C.derivs(curve, u, 4));
const minus = (a, b) => a.map((v, k) => v - b[k]);
const scaled = (a, f) => a.map((v) => v * f);
const unit = (a) => scaled(a, 1 / Math.hypot(...a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A parent's end → its point, and the derivatives by arc length of the parent carried on past that end. */
function expected(sk, { curve, end }) {
  const at = (id) => S.xyz(S.byId(sk, id)), out = end === 'b' ? 1 : -1;
  const line = sk.lines.find((l) => l.id === curve), arc = (sk.arcs || []).find((c) => c.id === curve);
  if (line) return { p: at(line[end]), d: [scaled(unit(minus(at(line.b), at(line.a))), out), [0, 0, 0], [0, 0, 0], [0, 0, 0]] };
  if (arc) {
    const c = at(arc.c), p = at(arc[end]), r = Math.hypot(...minus(at(arc.a), c)), u = unit(minus(p, c)), T = scaled(unit(cross(arc.n, u)), out);
    return { p, d: [T, scaled(u, -1 / r), scaled(T, -1 / (r * r)), scaled(u, 1 / r ** 3)] };
  }
  const spline = S.splineCurve(sk, S.byId(sk, curve)), u = C.domain(spline)[end === 'a' ? 0 : 1];
  const d = byArcLength(C.derivs(spline, u, 4));
  return { p: C.point(spline, u).slice(0, 3), d: end === 'a' ? flip(d) : d };
}

// ---------------------------------------------------------------- every end kind at every order
{
  const { sk, line, arc, spline } = parents();
  const ends = [[line, 'a'], [line, 'b'], [arc, 'a'], [arc, 'b'], [spline, 'a'], [spline, 'b']];
  let checked = 0;
  for (const [fc, fe] of ends) for (const [tc, te] of ends) {
    if (fc === tc) continue;
    for (let n = 0; n < 25; n++) {
      const g = Math.floor(n / 5), g1 = n % 5, from = { curve: fc, end: fe }, to = { curve: tc, end: te };
      const curve = S.blendCurveOf(sk, { from, to, g: [g, g1], bulge: [1, 1.5] });
      const a = expected(sk, from), b = expected(sk, to);
      if (!curve || curve.deg !== g + g1 + 1) { ok(false, `no blend ${fc}.${fe} to ${tc}.${te} at G${g}/G${g1}`); continue; }
      near(curve.cvs[0], a.p, 1e-12, `starts at ${fc}.${fe}`);
      near(curve.cvs.at(-1), b.p, 1e-12, `ends at ${tc}.${te}`);
      const s = derivsAt(curve, 0), e = derivsAt(curve, 1);
      // leaving: the first parent carried on. Arriving: travel is into the second curve, so its carried-on curve runs backwards
      const back = flip(b.d);
      for (let k = 0; k < g; k++) near(s[k], a.d[k], 1e-6, `${fc}.${fe} G${g} d${k + 1}`);
      for (let k = 0; k < g1; k++) near(e[k], back[k], 1e-6, `${tc}.${te} G${g1} d${k + 1}`);
      checked++;
    }
  }
  ok(checked === 600, 'all pairs of ends at all orders: ' + checked);
}

// ---------------------------------------------------------------- against the parents themselves
{
  const { sk, arc, spline } = parents();
  const curve = S.blendCurveOf(sk, { from: { curve: spline, end: 'b' }, to: { curve: arc, end: 'a' }, g: [2, 2], bulge: [1, 1] });
  const parent = S.splineCurve(sk, S.byId(sk, spline)), hi = C.domain(parent)[1];
  near(C.curvatureVector(curve, 0), C.curvatureVector(parent, hi), 1e-9, 'curvature of the spline at its end');
  near(C.tangent(curve, 0), C.tangent(parent, hi), 1e-9, 'tangent of the spline at its end');
  const g = S.curveGeometry(sk, arc);
  near(C.curvatureVector(curve, 1), g.c.map((v, k) => (v - g.a[k]) / (g.r * g.r)), 1e-9, 'curvature of the arc: toward its center, 1/r');
  near(C.tangent(curve, 1), [1, 0, 0], 1e-9, 'arrives the way the arc leaves its start');
}
{ // the higher orders: how fast the curvature closes on 1/r near an arc end. Halving the distance: about 2 at G2, 4 at G3, 8 at G4
  const { sk, line, arc } = parents(), r = S.curveGeometry(sk, arc).r;
  for (const [g, low, high] of [[2, 1.7, 2.4], [3, 3.3, 4.8], [4, 6.5, 9.8]]) {
    const curve = S.blendCurveOf(sk, { from: { curve: arc, end: 'a' }, to: { curve: line, end: 'b' }, g: [g, 2], bulge: [1, 1] });
    const off = (h) => Math.abs(C.curvature(curve, h) - 1 / r);
    ok(off(0) < 1e-9, `G${g}: the arc's curvature at the end`);
    const ratio = off(0.002) / off(0.001);
    ok(ratio > low && ratio < high, `G${g}: the curvature closes on the arc's as it should (ratio ${ratio.toFixed(3)})`);
  }
}
{ // between two lines on one straight line, the blend is that straight line
  const sk = S.newSketch3d(), P = (p) => S.addPoint(sk, p);
  const a = S.addLine(sk, P([0, 0, 0]), P([10, 10, 10])), b = S.addLine(sk, P([40, 40, 40]), P([50, 50, 50]));
  const id = S.addBlend(sk, { curve: a, end: 'b' }, { curve: b, end: 'a' }, { g: [4, 4] });
  const curve = S.blendCurveOf(sk, id);
  ok(curve.deg === 9 && curve.cvs.every((p, i) => dist(p, [10 + 30 * i / 9, 10 + 30 * i / 9, 10 + 30 * i / 9]) < 1e-9), 'straight, evenly spaced control points');
}

// ---------------------------------------------------------------- refusals
{
  const { sk, line, arc, spline } = parents(), P = (p) => S.addPoint(sk, p);
  const ring = S.addCircle(sk, P([0, -40, 0]), 5, [0, 0, 1]);
  const loop = S.addSpline(sk, [P([80, 0, 0]), P([90, 10, 0]), P([80, 20, 0])], { closed: true });
  const to = { curve: arc, end: 'a' };
  ok(S.addBlend(sk, { curve: arc, end: 'b' }, to) === null, 'one curve twice');
  ok(S.addBlend(sk, { curve: ring, end: 'a' }, to) === null, 'a circle has no ends');
  ok(S.addBlend(sk, { curve: loop, end: 'a' }, to) === null, 'a closed spline has no ends');
  ok(S.addBlend(sk, { curve: line, end: 'c' }, to) === null, 'an unknown end');
  ok(S.addBlend(sk, { curve: line, end: 'b' }, to, { g: [5, 1] }) === null, 'past G4');
  ok(S.addBlend(sk, { curve: line, end: 'b' }, to, { bulge: [0, 1] }) === null, 'no bulge at all');
  const made = S.addBlend(sk, { curve: line, end: 'b' }, to);
  ok(made === 'B1' && sk.blends[0].g.join() === '2,2' && sk.blends[0].bulge.join() === '1,1', 'G2 and bulge 1 to start with');
  ok(S.addBlend(sk, to, { curve: line, end: 'b' }) === null, 'the same two ends again, the other way round');
  const touching = S.addLine(sk, P([-20, 0, 0]), P([-20, -30, 0]));
  ok(S.addBlend(sk, { curve: line, end: 'b' }, { curve: touching, end: 'a' }) === null, 'two ends at one place');
  ok(S.setBlend(sk, made, { g: [4, 3] }) && sk.blends[0].g.join() === '4,3', 'the continuity changes');
  ok(S.setBlend(sk, made, { bulge: [99, 1] }) === null && S.setBlend(sk, made, { bulge: [0.01, 1] }) === null && sk.blends[0].bulge.join() === '1,1', 'a bulge out of range changes nothing');
  ok(S.setBlend(sk, made, { bulge: [0.2, 3] }) && sk.blends[0].bulge.join() === '0.4,1.6', 'at G3 and G4 the bulge is held between 0.4 and 1.6');
  ok(S.setBlend(sk, made, { g: [2, 2] }) && S.setBlend(sk, made, { bulge: [0.2, 3] }) && sk.blends[0].bulge.join() === '0.2,3', 'at G2 it is as typed');
  ok(S.setBlend(sk, made, { g: [2, 3] }) && sk.blends[0].bulge.join() === '0.4,1.6', 'and held again when an end goes to G3');
  ok(S.kindOf(sk, made) === 'blend' && S.byId(sk, made) === sk.blends[0] && S.blendCurveOf(sk, spline) === null, 'found by its id');
}

// ---------------------------------------------------------------- it follows its parents, and goes with them
{
  const { sk, line, arc } = parents();
  const id = S.addBlend(sk, { curve: line, end: 'b' }, { curve: arc, end: 'a' });
  const end = S.byId(sk, S.byId(sk, line).b);
  const was = S.blendCurveOf(sk, id);
  [end.x, end.y, end.z] = [-25, 8, 4];
  const moved = S.blendCurveOf(sk, id);
  near(moved.cvs[0], [-25, 8, 4], 1e-12, 'the end of the line moved, the blend with it');
  ok(dist(was.cvs[1], moved.cvs[1]) > 1, 'and its shape');
  S.addConstraint(sk, 'radius', [arc], { value: 30 });
  S.addConstraint(sk, 'fixed', [S.byId(sk, arc).c]);
  ok(S.solveSketch3d(sk).ok, 'the arc is re-dimensioned');
  const g = S.curveGeometry(sk, arc);
  near(C.curvatureVector(S.blendCurveOf(sk, id), 1), g.c.map((v, k) => (v - g.a[k]) / (g.r * g.r)), 1e-7, 'the blend takes the new radius');
  ok(Math.abs(g.r - 30) < 1e-6, 'radius 30');
  const clone = S.clone3d(sk);
  S.remove(clone, [line]);
  ok(!clone.blends && clone.arcs.length === 1, 'the line goes, the blend with it');
  const other = S.clone3d(sk);
  S.remove(other, [S.byId(other, arc).c]);
  ok(!other.blends && !other.arcs, 'a point that takes the arc takes the blend');
  const alone = S.clone3d(sk);
  S.remove(alone, [id]);
  ok(!alone.blends && alone.lines.length === 1 && alone.arcs.length === 1 && alone.points.length === sk.points.length, 'a blend goes alone');
}
{ // a spline that loses a control point keeps its blend, from its new first point
  const { sk, spline, line } = parents();
  const id = S.addBlend(sk, { curve: spline, end: 'a' }, { curve: line, end: 'a' });
  const second = S.byId(sk, S.byId(sk, spline).pts[1]);
  S.remove(sk, [S.byId(sk, spline).pts[0]]);
  near(S.blendCurveOf(sk, id).cvs[0], S.xyz(second), 1e-12, 'from the point that is now the first');
}

{ // ends that meet: the blend is not made and is out of the path; it comes back when they part
  const { sk, line, arc } = parents();
  const id = S.addBlend(sk, { curve: line, end: 'b' }, { curve: arc, end: 'a' });
  const end = S.byId(sk, S.byId(sk, line).b), was = S.xyz(end), meet = S.xyz(S.byId(sk, S.byId(sk, arc).a));
  [end.x, end.y, end.z] = meet;
  ok(S.blendCurveOf(sk, id) === null && !S.pathSegments(sk).some((s) => s.id === id) && !R.describe(sk).some((c) => c.id === id), 'not made while the ends are at one place');
  [end.x, end.y, end.z] = was;
  ok(!!S.blendCurveOf(sk, id) && R.describe(sk).find((c) => c.id === id)?.kind === 'blend', 'made again');
}

{ // ends that a Coincident relation joins are a hair apart after solving: that is one place too
  for (const [x, y, z] of [[3, 2, 1], [17, -9, 4], [250, 120, -60]]) {
    const sk = S.newSketch3d(), Pt = (p) => S.addPoint(sk, p);
    const first = S.addLine(sk, Pt([0, 0, 0]), Pt([0, 0, 30])), second = S.addLine(sk, Pt([x, y, 30 + z]), Pt([20, 0, 70]));
    const id = S.addBlend(sk, { curve: first, end: 'b' }, { curve: second, end: 'a' }, { g: [1, 1] });
    const a = S.byId(sk, first), b = S.byId(sk, second);
    S.addConstraint(sk, 'fixed', [a.a]);
    S.addConstraint(sk, 'fixed', [b.b]);
    S.addConstraint(sk, 'coincident', [a.b, b.a]);
    ok(!!id && S.solveSketch3d(sk).ok, 'the two ends are joined by a relation');
    ok(S.blendCurveOf(sk, id) === null && !S.pathSegments(sk).some((s) => s.id === id), 'no sliver of a blend between them');
    ok(!R.checkPath(R.describe(sk)).branch, 'and the two lines are one path, with no branch');
  }
}

// ---------------------------------------------------------------- the path of a sweep or a pipe
{
  const { sk, line, arc } = parents();
  const id = S.addBlend(sk, { curve: line, end: 'b' }, { curve: arc, end: 'a' });
  const segs = S.pathSegments(sk, [line, id, arc]);
  const [l, a, b] = [line, arc, id].map((k) => segs.find((s) => s.id === k));
  ok(segs.length === 3 && b?.curve, 'the blend is a piece of the path, with its curve');
  near(b.a, l.b, 1e-9, 'joined to the line');
  near(b.b, a.a, 1e-9, 'joined to the arc');
  ok(S.pathSegments(sk).some((s) => s.id === id), 'taken with the whole sketch');
  S.byId(sk, id).construction = true;
  ok(!S.pathSegments(sk).some((s) => s.id === id), 'not when it is construction');
  delete S.byId(sk, id).construction;
  ok(S.analyze(sk).determined.has(id) === false, 'free while its curves are free');
}

// ---------------------------------------------------------------- the part file's data
{
  const { sk, line, arc, spline } = parents();
  S.addBlend(sk, { curve: line, end: 'b' }, { curve: arc, end: 'a' }, { g: [1, 4], bulge: [0.5, 2] });
  ok(sk.blends[0].bulge.join() === '0.5,1.6', 'a new blend at G4 holds its bulge too');
  S.addBlend(sk, { curve: arc, end: 'b' }, { curve: spline, end: 'b' }, { construction: true });
  const read = (j) => S.readSketch3d(j, { readPlane: (r) => r, goodName: () => true });
  const back = read(S.clone3d(sk));
  ok(back && JSON.stringify(back.blends) === JSON.stringify(sk.blends), 'read back as written');
  const bad = (change) => { const j = S.clone3d(sk); change(j.blends[0], j); return read(j) === null; };
  ok(bad((b) => { b.from.curve = 'L9'; }), 'a curve that is not there');
  ok(bad((b) => { b.to = { ...b.from }; }), 'one curve twice');
  ok(bad((b) => { b.from.end = 'x'; }), 'an unknown end');
  ok(bad((b) => { b.g = [2, 9]; }), 'an order past G4');
  ok(bad((b) => { b.bulge = [1, -1]; }), 'a bulge below zero');
  ok(bad((b) => { b.id = 'B2'; }), 'an id used twice');
  ok(bad((b, j) => { j.blends = {}; }), 'not a list');
}

// ---------------------------------------------------------------- a flat loft section closed by two blends
{
  const sk = S.newSketch3d(), Pt = (p) => S.addPoint(sk, p);
  const low = S.addLine(sk, Pt([0, 0, 7]), Pt([30, 0, 7])), high = S.addLine(sk, Pt([30, 20, 7]), Pt([0, 20, 7]));
  const right = S.addBlend(sk, { curve: low, end: 'b' }, { curve: high, end: 'a' }), left = S.addBlend(sk, { curve: high, end: 'b' }, { curve: low, end: 'a' }, { g: [1, 1] });
  const made = L.sectionOf3(sk);
  ok(!made.refusal && made.ids?.length === 4, 'the outline closes: ' + JSON.stringify(made.refusal || made.ids));
  const splines = (made.sk?.entities || []).filter((e) => e.type === 'spline');
  ok(splines.length === 2 && splines.map((e) => e.deg).sort().join() === '3,5', 'each blend is a control spline of its degree: ' + splines.map((e) => e.deg).join() + ' of ' + (made.sk?.entities || []).map((e) => e.type).join());
  const points = new Set((made.sk?.entities || []).filter((e) => e.type === 'line').flatMap((e) => [e.p1, e.p2]));
  ok(splines.every((e) => points.has(e.pts[0]) && points.has(e.pts.at(-1))), 'through the points the lines end at');
  ok(!!right && !!left, 'both made');
}

// ---------------------------------------------------------------- the part file, and a pipe and a sweep along a blend
{
  const sk = S.newSketch3d(), Pt = (p) => S.addPoint(sk, p);
  const up = S.addLine(sk, Pt([0, 0, 0]), Pt([0, 0, 30])), along = S.addLine(sk, Pt([0, 20, 50]), Pt([0, 50, 50]));
  const circle = () => { const pf = SK.newSketch(); SK.addCircle(pf, [0, 0], 3); return pf; };
  const build = (type) => {
    const part = P.newPart('Blend path');
    const prof = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: circle() });
    const s3 = P.addFeature(part, 'sketch3d', { sketch3d: S.clone3d(sk) });
    const f = P.addFeature(part, type, type === 'pipe' ? { path: [{ sketch: s3.id }], d: 6, wall: 0, bend: 0 } : { sketch: prof.id, path: [{ sketch: s3.id }] });
    return { part, f, s3 };
  };
  const plain = build('pipe');
  ok(P.fileVersion(plain.part) < 280, 'without a blend the version is as before: ' + P.fileVersion(plain.part));
  const id = S.addBlend(sk, { curve: up, end: 'b' }, { curve: along, end: 'a' });
  const curve = S.blendCurveOf(sk, id), [lo, hi] = C.domain(curve);
  let length = 0, last = C.point(curve, lo);
  for (let i = 1; i <= 2000; i++) { const q = C.point(curve, lo + (hi - lo) * i / 2000); length += dist(q, last); last = q; }
  const want = Math.PI * 9 * (60 + length);
  for (const type of ['pipe', 'sweep']) {
    const x = build(type), r = K.regenerate(x.part, M), got = r.results.get(x.f.id);
    ok(got.status === 'ok' && Math.abs(r.stats.volume - want) < want * 0.01, `${type} along line, blend, line: ${got.status} ${got.message || ''} volume ${r.stats?.volume?.toFixed(1)} want ${want.toFixed(1)}`);
  }
  { // as a loft centerline or guide the three pieces are one chain, from the foot of the first line to the far end of the second
    const made = L.chains3(sk, [along, id, up]), chain = made.chains?.[0];
    const ends = chain ? [chain.f(0), chain.f(1)].sort((a, b) => a[1] - b[1]) : [];
    ok(made.chains?.length === 1 && !chain.closed && chain.breaks.length >= 1 && dist(ends[0], [0, 0, 0]) < 1e-9 && dist(ends[1], [0, 50, 50]) < 1e-9, 'one chain: ' + JSON.stringify(made.refusal || [made.chains?.length, chain?.breaks]));
  }
  const x = build('pipe'), file = JSON.parse(P.toJSON(x.part));
  ok(P.fileVersion(x.part) === 280 && file.version === 280, 'a blend makes the part file version 280: ' + file.version);
  ok(JSON.stringify(P.readPart(file).features.find((g) => g.id === x.s3.id).sketch3d.blends) === JSON.stringify(sk.blends), 'and is read back');
  S.setBlend(sk, id, { g: [0, 0] });   // a straight joint from one end to the other: two corners
  const c = build('sweep'), got = K.regenerate(c.part, M).results.get(c.f.id);
  ok(got.status !== 'ok' && /sharp corner/.test(got.message), 'a path with a corner at a G0 blend is refused: ' + got.status + ' ' + (got.message || ''));
}

console.log(`test-partcraft-s3d-blend: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
