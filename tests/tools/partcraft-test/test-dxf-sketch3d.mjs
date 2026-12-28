// MW.1509: a DXF with heights as a 3D sketch (DOM-free).  node tools/partcraft-test/test-dxf-sketch3d.mjs
import assert from 'node:assert/strict';
import * as F from './dxf-sketch3d-file.mjs';
const D = '../../public_html/assets/apps/partcraft/dev/';
const X = await import(D + 'dxf-sketch.js');
const SP = await import(D + 'dxf-space.js');
const S = await import(D + 'sketch3d.js');
const FIT = await import(D + 'dxf-space-fit.js');
const C = await import(D + 'nurbs/curve.js');
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok ' + name); };
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`);
const model = (text) => X.dxfModelOf(new TextEncoder().encode(text)).model;
const read = (entities, units = 4, opts = {}) => SP.importSketch3d(model(F.dxf(units, entities)), opts);
const P = (sk, id) => S.xyz(S.byId(sk, id));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const solved = (sk) => { const before = JSON.stringify(sk); const r = S.solveSketch3d(sk); assert.equal(r.ok, true, JSON.stringify(r.conflicts)); assert.deepEqual(r.redundant, []); return { r, moved: JSON.stringify(sk) !== before }; };

test('the drawing of the brief: what each piece becomes, shared corners, exact lengths and heights', () => {
  const { sketch: sk, report } = read(F.MAIN);
  assert.deepEqual(report.made, { line: 16, arc: 1, circle: 1, spline: 0 });
  assert.equal(sk.lines.length, 4 + 4 + 4 + 4);
  assert.equal(report.over, null); assert.equal(report.fitted, null);
  assert.equal(report.points, 8 + 3 + 1 + 5); assert.equal(sk.points.length, 17);
  assert.equal(report.joined, 4 + 4 + 8 + 3);
  near(report.heights.max, 40);
  const corners = sk.points.filter((p) => Math.abs(p.z - 25) < 1e-9);
  assert.equal(corners.length, 4);
  for (const p of corners) assert.equal(sk.lines.filter((l) => l.a === p.id || l.b === p.id).length, 3);
  const lengths = sk.lines.map((l) => dist(P(sk, l.a), P(sk, l.b)));
  assert.equal(lengths.filter((v) => Math.abs(v - 40) < 1e-9).length, 4);   // both rectangles
  const posts = sk.lines.filter((l) => Math.abs(S.byId(sk, l.a).z - S.byId(sk, l.b).z) > 20);
  assert.equal(posts.length, 4);
  F.BOTTOM.forEach((p, i) => near(dist([...p, 0], [...F.TOP[i], 25]), dist(P(sk, posts[i].a), P(sk, posts[i].b))));
  const g = S.curveGeometry(sk, 'A1');
  near(g.r, 8); near(g.sweep, 2 * Math.PI / 3); near(g.n[1], -0.6); near(g.n[2], 0.8);
  near(sk.circles[0].r, 10); near(S.byId(sk, sk.circles[0].c).z, 40);
  const { moved } = solved(sk);
  assert.equal(moved, false, 'the sketch comes in as the file has it');
});

test('along Z on a post and Distance 25, a dragged corner, the arc radius', () => {
  const { sketch: sk } = read(F.MAIN);
  const free = S.solveSketch3d(sk).dof;
  assert.equal(free, 3 * (17 - 3 - 1) + 8 + 6 - 3 * 0);
  const post = sk.lines.find((l) => Math.abs(S.byId(sk, l.a).z - S.byId(sk, l.b).z) > 20).id;
  S.addConstraint(sk, 'alongz', [post]); assert.equal(solved(sk).r.dof, free - 2);
  S.addConstraint(sk, 'distance', [post], { value: 25 }); assert.equal(solved(sk).r.dof, free - 3);
  S.addConstraint(sk, 'radius', ['A1'], { value: 11 }); assert.equal(solved(sk).r.dof, free - 4);
  const g = S.curveGeometry(sk, 'A1');
  near(g.r, 11, 1e-7); near(dist(g.b, g.c), 11, 1e-7);
  const corner = sk.points.find((p) => Math.abs(p.z - 25) < 1e-6 && sk.lines.filter((l) => l.a === p.id || l.b === p.id).length === 3 && p.id !== S.byId(sk, post).a && p.id !== S.byId(sk, post).b);
  const ends = () => sk.lines.filter((l) => l.a === corner.id || l.b === corner.id);
  S.solveSketch3d(sk, { pin: new Map([[corner.id, [30, 30, 30]]]) });
  near(S.byId(sk, corner.id).x, 30, 1e-6); assert.equal(ends().length, 3);
});

test('hold everything in place: every point fixed, the arc plane and circle still free', () => {
  const { sketch: sk } = read(F.MAIN, 4, { hold: true });
  assert.equal(sk.constraints.length, sk.points.length);
  assert.equal(solved(sk).r.dof, 3);   // the circle's radius and plane
});

test('extrusion (0, 0, -1) mirrors x; units in inches; a polyline with bulges; a mirrored block copy', () => {
  let { sketch: sk } = read(F.ARC('A', [10, 0, -5], 4, 0, 90, [0, 0, -1]));
  let g = S.curveGeometry(sk, 'A1');
  assert.deepEqual(g.c.map((v) => Math.round(v * 1e9) / 1e9 + 0), [-10, 0, 5]); near(g.n[2], -1); near(g.sweep, Math.PI / 2);
  near(g.a[0], -14); near(g.b[1], 4);
  ({ sketch: sk } = read(F.ARC('A', [0, 0, 0], 1, 0, 90), 1));
  near(S.curveGeometry(sk, 'A1').r, 25.4);
  ({ sketch: sk } = read(F.LW('B', [[0, 0], [10, 0], [10, 10]], 3, false, [1, -0.4])));
  assert.equal(sk.arcs.length, 2); assert.equal(sk.lines.length, 0); assert.equal(sk.points.length, 5);
  near(S.curveGeometry(sk, 'A1').sweep, Math.PI);
  assert.ok([sk.arcs[1].a, sk.arcs[1].b].some((id) => sk.arcs[0].a === id || sk.arcs[0].b === id), 'the two bulges share a point');
  solved(sk);
});

test('an ellipse and a spline become splines within 0.01 mm, with shared ends; a sketch-like spline is exact', () => {
  const ellipse = [[0, 'ELLIPSE'], [8, 'E'], [10, 0], [20, 0], [30, 5], [11, 40], [21, 0], [31, 0], [40, 0.5], [41, 0], [42, 2 * Math.PI]];
  const { sketch: sk, report } = read(ellipse);
  assert.ok(sk.splines.length >= 2 && report.fitted.pieces === sk.splines.length && report.fitted.dev <= 0.01, JSON.stringify(report.fitted));
  // every point of every fitted spline is on the ellipse
  let worst = 0;
  for (const s of sk.splines) for (const q of S.curvePoints(S.splineCurve(sk, s), 40)) {
    let best = Infinity, t = Math.atan2(q[1] / 20, q[0] / 40);
    for (let i = -200; i <= 200; i++) { const u = t + i * 1e-4; best = Math.min(best, Math.hypot(q[0] - 40 * Math.cos(u), q[1] - 20 * Math.sin(u), q[2] - 5)); }
    worst = Math.max(worst, best);
  }
  assert.ok(worst <= 0.0101, 'off by ' + worst);
  const c = { deg: 3, knots: [0, 0, 0, 0, 1, 2, 2, 2, 2], cvs: [[0, 0, 0], [10, 0, 5], [10, 10, 10], [0, 10, 15], [0, 20, 20]], w: null };
  const ex = FIT.sketchSplines(c, 0.01);
  assert.equal(ex.exact, true); assert.deepEqual(ex.parts[0].cvs, c.cvs);
  const w = { deg: 2, knots: [0, 0, 0, 1, 1, 1], cvs: [[10, 0, 0], [10, 10, 0], [0, 10, 3]], w: [1, Math.SQRT1_2, 1] };
  const fit = FIT.sketchSplines(w, 0.01);
  assert.ok(!fit.exact && fit.dev <= 0.01);
  for (const u of [0, 0.3, 0.77, 1]) {
    const q = C.point(w, u);
    const d = Math.min(...fit.parts.map((p) => { const cur = { deg: 3, knots: S.splineCurve(null, { pts: p.cvs.map((_, i) => i) }, (i) => p.cvs[i]).knots, cvs: p.cvs, w: null }; return Math.min(...S.curvePoints(cur, 400).map((x) => dist(x, q))); }));
    assert.ok(d < 0.03, 'sample off by ' + d);
  }
});

test('over the limit: refused with the count, nothing made; join distance 0 keeps ends apart', () => {
  const many = Array.from({ length: 3000 }, (_, i) => F.LINE('L', [i, 0, 0], [i, 5, 1])).flat();
  const r = read(many);
  assert.equal(r.sketch, null); assert.equal(r.report.over.key, 'dxf.s3.too_many_pieces'); assert.equal(r.report.over.vars.lines, 3000);
  assert.equal(SP.importCurves(model(F.dxf(4, F.LINE('L', [0, 0, 0], [1, 1, 1]))), {}).curves.length, 1);
  const gap = [...F.LINE('L', [0, 0, 0], [10, 0, 1]), ...F.LINE('L', [10.005, 0, 1], [20, 0, 0])];
  assert.equal(read(gap).sketch.points.length, 3); assert.equal(read(gap, 4, { join: 0.001 }).sketch.points.length, 4);
});

test('a block copy mirrored and moved: the arc stays a true arc; a copy scaled out of round is fitted', () => {
  const arc = F.ARC('0', [5, 0, 0], 2, 0, 90);
  const ins = (sx, sy) => [[0, 'INSERT'], [8, 'I'], [2, 'B'], [10, 100], [20, 0], [30, 7], [41, sx], [42, sy], [43, 1]];
  const text = (sx, sy) => F.dxf(4, ins(sx, sy)).replace('0\nSECTION\n2\nENTITIES', ['0', 'SECTION', '2', 'BLOCKS', '0', 'BLOCK', '8', '0', '2', 'B', '70', '0', '10', '0', '20', '0', '30', '0', ...arc.flat().map(String), '0', 'ENDBLK', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'].join('\n'));
  const { sketch: sk } = SP.importSketch3d(model(text(-1, 1)));
  const g = S.curveGeometry(sk, 'A1');
  near(g.c[0], 95); near(g.c[2], 7); near(g.r, 2); near(g.n[2], -1); near(g.sweep, Math.PI / 2); near(g.a[0], 93); near(g.b[1], 2);
  const out = SP.importSketch3d(model(text(2, 1)));
  assert.equal(out.sketch.arcs, undefined); assert.ok(out.sketch.splines.length >= 1 && out.report.fitted.dev <= 0.01);
});

console.log(`${n} tests passed`);
