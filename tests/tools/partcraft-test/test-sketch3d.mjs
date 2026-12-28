// MW.1469: 3D sketch model and solver (DOM-free).  node tools/partcraft-test/test-sketch3d.mjs
import assert from 'node:assert/strict';
const D = '../../public_html/assets/apps/partcraft/dev/';
const S = await import(D + 'sketch3d.js');
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok ' + name); };
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`);
const at = (sk, id, p) => { const q = S.byId(sk, id); near(q.x, p[0]); near(q.y, p[1]); near(q.z, p[2]); };

function chain() {
  const sk = S.newSketch3d();
  const o = S.addPoint(sk, [0, 0, 0], { kind: 'origin' }), a = S.addPoint(sk, [38, 1, 2]), b = S.addPoint(sk, [39, 28, -1]), c = S.addPoint(sk, [41, 29, 22]);
  const l = [S.addLine(sk, o, a), S.addLine(sk, a, b), S.addLine(sk, b, c)];
  S.addConstraint(sk, 'alongx', [l[0]]); S.addConstraint(sk, 'alongy', [l[1]]); S.addConstraint(sk, 'alongz', [l[2]]);
  const d = [S.addConstraint(sk, 'distance', [l[0]], { value: 40 }), S.addConstraint(sk, 'distance', [l[1]], { value: 30 }), S.addConstraint(sk, 'distance', [l[2]], { value: 20 })];
  return { sk, a, b, c, l, d };
}

test('three lines from the origin: nothing free, and the chain follows a new value', () => {
  const { sk, a, b, c, d } = chain();
  let r = S.solveSketch3d(sk);
  assert.equal(r.ok, true); assert.equal(r.dof, 0); assert.equal(r.status, 'full'); assert.deepEqual(r.conflicts, []); assert.deepEqual(r.redundant, []);
  at(sk, a, [40, 0, 0]); at(sk, b, [40, 30, 0]); at(sk, c, [40, 30, 20]);
  sk.constraints.find((x) => x.id === d[0]).value = 50;
  r = S.solveSketch3d(sk);
  assert.equal(r.dof, 0); at(sk, a, [50, 0, 0]); at(sk, b, [50, 30, 0]); at(sk, c, [50, 30, 20]);
});

test('a conflicting pair is named, and the geometry stays', () => {
  const { sk, a, d } = chain();
  S.solveSketch3d(sk);
  const extra = S.addConstraint(sk, 'distance', [sk.lines[0].id], { value: 70 });
  const r = S.solveSketch3d(sk);
  assert.equal(r.ok, false); assert.equal(r.status, 'over');
  assert.ok(r.conflicts.includes(extra) && r.conflicts.includes(d[0]), String(r.conflicts));
  assert.ok(!r.conflicts.includes(d[2]));
  at(sk, a, [40, 0, 0]);
});

test('parallel + equal + distance, on skew lines', () => {
  const sk = S.newSketch3d();
  const p = [[0, 0, 0], [10, 1, 1], [0, 5, 7], [8, 9, 6]].map((q) => S.addPoint(sk, q));
  const l1 = S.addLine(sk, p[0], p[1]), l2 = S.addLine(sk, p[2], p[3]);
  S.addConstraint(sk, 'parallel', [l1, l2]); S.addConstraint(sk, 'equal', [l1, l2]); S.addConstraint(sk, 'distance', [l1], { value: 25 });
  const r = S.solveSketch3d(sk);
  assert.equal(r.ok, true); assert.deepEqual(r.redundant, []);
  assert.equal(r.dof, 12 - 4);
  near(S.measure(sk, 'distance', [l2]), 25); near(S.measure(sk, 'angle', [l1, l2]), 0, 1e-4);
});

test('angle and perpendicular do not make skew lines meet', () => {
  const sk = S.newSketch3d();
  const p = [[0, 0, 0], [10, 0, 0], [0, 0, 5], [2, 9, 5]].map((q) => S.addPoint(sk, q));
  const l1 = S.addLine(sk, p[0], p[1]), l2 = S.addLine(sk, p[2], p[3]);
  for (const x of p.slice(0, 3)) S.addConstraint(sk, 'fixed', [x]);
  S.addConstraint(sk, 'perpendicular', [l1, l2]);
  let r = S.solveSketch3d(sk);
  assert.equal(r.ok, true); assert.equal(r.dof, 2); near(S.measure(sk, 'angle', [l1, l2]), 90, 1e-6); near(S.byId(sk, p[2]).z, 5);
  sk.constraints.pop(); S.addConstraint(sk, 'angle', [l1, l2], { value: 30 });
  r = S.solveSketch3d(sk);
  assert.equal(r.ok, true); near(S.measure(sk, 'angle', [l1, l2]), 30, 1e-6);
});

test('coincident, on plane, on line, midpoint, a drag, bound points and removal', () => {
  const sk = S.newSketch3d();
  const a = S.addPoint(sk, [0, 0, 0], { kind: 'mid', faces: ['a', 'b'], at: [0, 0, 0] }), b = S.addPoint(sk, [10, 10, 10]), m = S.addPoint(sk, [1, 2, 3]), q = S.addPoint(sk, [4, 4, 9]);
  const l = S.addLine(sk, a, b);
  S.addConstraint(sk, 'midpoint', [m, l]); const on = S.addConstraint(sk, 'online', [q, l]);
  S.addConstraint(sk, 'onplane', [b], { plane: { kind: 'base', name: 'top' } });
  assert.equal(S.refresh(sk, { point: () => [2, 0, 0], plane: () => ({ o: [0, 6, 0], n: [0, 1, 0] }) }), 0);
  let r = S.solveSketch3d(sk);
  assert.equal(r.ok, true); at(sk, a, [2, 0, 0]); near(S.byId(sk, b).y, 6);
  near(S.byId(sk, m).x, (2 + S.byId(sk, b).x) / 2);
  assert.equal(r.dof, 3);   // b in its plane (2), q along the line (1)
  const along = S.byId(sk, q), end = S.byId(sk, b), k = (along.x - 2) / (end.x - 2);
  near(along.y, k * end.y); near(along.z, k * end.z);
  sk.constraints = sk.constraints.filter((x) => x.id !== on);
  r = S.solveSketch3d(sk, { pin: new Map([[b, [20, 30, 5]]]) });
  near(S.byId(sk, b).y, 6); near(S.byId(sk, b).x, 20, 0.1);
  const c = S.addPoint(sk, [7, 7, 7]); S.addConstraint(sk, 'coincident', [c, b]); S.solveSketch3d(sk);
  at(sk, c, [S.byId(sk, b).x, S.byId(sk, b).y, S.byId(sk, b).z]);
  assert.equal(S.addConstraint(sk, 'parallel', [a, b]), null);
  S.remove(sk, [l]);
  assert.equal(sk.lines.length, 0); assert.ok(!sk.constraints.some((x) => x.type === 'midpoint'));
  assert.equal(S.pathSegments(sk).length, 0);
});
const P = await import(D + 'part.js');
const { TOOL_DEFS } = await import(D + 'feature-edit.js');

test('the part file keeps the step, says a newer version, and refuses damaged data', () => {
  const part = P.newPart('x'), { sk } = chain();
  P.addFeature(part, 'sketch3d', { sketch3d: sk });
  const j = JSON.parse(JSON.stringify(P.toJSON(part)));
  const text = typeof P.toJSON(part) === 'string' ? JSON.parse(P.toJSON(part)) : j;
  assert.ok(text.version >= 202);
  const back = P.readPart(text);
  assert.equal(back.features[0].type, 'sketch3d'); assert.equal(back.features[0].sketch3d.constraints.length, 6);
  text.features[0].sketch3d.lines[0].b = 'P99';
  assert.throws(() => P.readPart(text));
  assert.ok(TOOL_DEFS.some((t) => t.name === 'sketch3d_add'));
});
// ---- MW.1485: mirror and patterns
const X = { kind: 'axis', axis: 0 }, Y = { kind: 'axis', axis: 1 }, Z = { kind: 'axis', axis: 2 };
const yz = [{ kind: 'base', name: 'right' }, { o: [0, 0, 0], n: [1, 0, 0] }];
/** An L: 30 along Z, then 40 along X, clear of the plane x = 0. */
function ell(x = 10) {
  const sk = S.newSketch3d();
  const p = [[x, 0, 0], [x, 0, 30], [x + 40, 0, 30]].map((q) => S.addPoint(sk, q));
  const l = [S.addLine(sk, p[0], p[1]), S.addLine(sk, p[1], p[2])];
  return { sk, p, l };
}
const fails = (fn, code) => assert.throws(fn, (e) => e.code === code, code);
const json = (sk) => JSON.stringify(sk);
const read = (sk) => S.readSketch3d(JSON.parse(json(sk)), { readPlane: (r) => ({ ...r }), goodName: () => true });

test('mirror: two new lines, nothing more free; drag and a moved plane keep the originals right', () => {
  const { sk, p, l } = ell();
  const before = S.solveSketch3d(sk).dof;
  S.addMirror(sk, l, ...yz);
  assert.equal(sk.lines.length, 4); assert.equal(sk.points.length, 6);
  let r = S.solveSketch3d(sk);
  assert.equal(r.ok, true); assert.equal(r.dof, before); assert.deepEqual(r.redundant, []); assert.deepEqual(r.conflicts, []);
  const copy = sk.patterns[0].copies[0].ids;
  at(sk, copy[1], [-10, 0, 30]);
  S.solveSketch3d(sk, { pin: new Map([[p[1], [15, 2, 33]]]) });
  at(sk, p[1], [15, 2, 33]); at(sk, copy[1], [-15, 2, 33]);
  S.solveSketch3d(sk, { pin: new Map([[copy[1], [-20, 4, 35]]]) });
  at(sk, copy[1], [-20, 4, 35]); at(sk, p[1], [20, 4, 35]);
  near(S.measure(sk, 'distance', [l[1]]), S.measure(sk, 'distance', [sk.patterns[0].copies[0].ids[4]]));
  S.refresh(sk, { point: () => [0, 0, 0], plane: () => ({ o: [-5, 0, 0], n: [1, 0, 0] }) });
  r = S.solveSketch3d(sk);
  assert.equal(r.ok, true); at(sk, p[1], [20, 4, 35]); at(sk, copy[1], [-30, 4, 35]);
  // a relation on a copy goes through the solver (not only placed after it)
  S.addConstraint(sk, 'fixed', [copy[1]], { at: [-40, 4, 35] });
  r = S.solveSketch3d(sk);
  assert.equal(r.ok, true); assert.equal(r.dof, before - 3); at(sk, p[1], [30, 4, 35]);
});

test('mirror: a point on the plane is its own copy, so the chain stays one', () => {
  const { sk, p, l } = ell(0);
  S.addMirror(sk, l, ...yz);
  const c = sk.patterns[0].copies[0].ids;
  assert.equal(c[0], p[0]); assert.equal(c[1], p[1]); assert.equal(c[3], null);
  assert.equal(sk.points.length, 4); assert.equal(sk.lines.length, 3);
  assert.equal(S.pathSegments(sk).length, 3);
  const one = S.newSketch3d(), a = S.addPoint(one, [0, 1, 1]);
  fails(() => S.addMirror(one, [a], ...yz), 'nothing');
  fails(() => S.addMirror(sk, [c[4]], ...yz), 'copy_of_copy');
});

test('linear: one direction, the number and spacing change, two directions, a line as direction', () => {
  const { sk, p, l } = ell();
  const free = S.solveSketch3d(sk).dof;
  const id = S.addPattern(sk, l, { kind: 'linear', dir: Y, n: 4, step: 25 });
  const ys = () => [...new Set(sk.points.map((q) => +q.y.toFixed(6)))].sort((a, b) => a - b);
  assert.equal(sk.lines.length, 8); assert.deepEqual(ys(), [0, 25, 50, 75]);
  assert.equal(S.solveSketch3d(sk).dof, free);
  const kept = sk.lines.map((x) => x.id);
  S.setPattern(sk, id, { n: 5 }); assert.equal(sk.lines.length, 10);
  assert.ok(kept.every((k) => S.byId(sk, k)));
  S.setPattern(sk, id, { step: 30 }); assert.deepEqual(ys(), [0, 30, 60, 90, 120]);
  S.setPattern(sk, id, { n: 2 }); assert.equal(sk.lines.length, 4); assert.equal(sk.points.length, 6);
  assert.equal(S.spacingFromDistance(sk, [p[0], sk.patterns[0].copies[0].ids[0]], 45), true);
  assert.equal(sk.patterns[0].step, 45); assert.deepEqual(ys(), [0, 45]);
  S.setPattern(sk, id, { n: 3, n2: 2, dir2: Z, step2: 100 });
  assert.equal(sk.lines.length, 12); assert.equal(S.solveSketch3d(sk).dof, free);
  S.unlinkPattern(sk, id); assert.equal(sk.patterns, undefined); assert.equal(sk.lines.length, 12);
  assert.equal(S.solveSketch3d(sk).dof, sk.points.length * 3);
  const two = ell();
  const g = S.addLine(two.sk, S.addPoint(two.sk, [0, 0, 0]), S.addPoint(two.sk, [0, 3, 4]));
  S.addPattern(two.sk, [two.p[0]], { kind: 'linear', dir: { kind: 'line', id: g }, n: 2, step: 10 });
  at(two.sk, two.sk.patterns[0].copies[0].ids[0], [10, 6, 8]);
  fails(() => S.addPattern(two.sk, [two.p[1]], { kind: 'linear', dir: Y, n: 1, step: 5 }), 'count');
  fails(() => S.addPattern(two.sk, [two.p[1]], { kind: 'linear', dir: Y, n: 3, step: 0 }), 'step');
  fails(() => S.addPattern(two.sk, [], { kind: 'linear', dir: Y, n: 3, step: 1 }), 'select');
});

test('circular: six over a full turn, total and between, an axis through a point', () => {
  const sk = S.newSketch3d();
  const a = S.addPoint(sk, [20, 0, 5]), b = S.addPoint(sk, [30, 0, 15]), l = S.addLine(sk, a, b);
  const id = S.addPattern(sk, [l], { kind: 'circular', axis: Z, n: 6 });
  assert.equal(sk.lines.length, 6);
  for (const q of sk.points) assert.ok([20, 30].some((r) => Math.abs(Math.hypot(q.x, q.y) - r) < 1e-9));
  const first = sk.patterns[0].copies[0].ids[0];
  at(sk, first, [10, 20 * Math.sin(Math.PI / 3), 5]);
  S.setPattern(sk, id, { total: false, angle: 90, n: 3 }); assert.equal(sk.lines.length, 3); at(sk, first, [0, 20, 5]);
  S.setPattern(sk, id, { total: true }); at(sk, first, [20 * Math.SQRT1_2, 20 * Math.SQRT1_2, 5]);
  assert.equal(S.solveSketch3d(sk).dof, 6);
  const s2 = S.newSketch3d(), c = S.addPoint(s2, [5, 5, 0]), m = S.addPoint(s2, [10, 5, 0]), l2 = S.addLine(s2, c, m);
  S.addPattern(s2, [l2], { kind: 'circular', axis: { ...Z, through: c }, n: 4 });
  assert.equal(s2.points.length, 5); assert.equal(s2.lines.length, 4);
  at(s2, s2.patterns[0].copies[1].ids[1], [0, 5, 0]);
});

test('free a copy, delete a copy, delete an original', () => {
  const { sk, p, l } = ell();
  const id = S.addPattern(sk, l, { kind: 'linear', dir: Y, n: 4, step: 25 });
  const copy = (k) => sk.patterns[0].copies[k].ids;
  const freed = copy(1).slice(), dof = S.solveSketch3d(sk).dof;
  assert.equal(S.freeCopy(sk, [freed[4]]), 1);
  assert.equal(S.solveSketch3d(sk).dof, dof + 9);
  S.solveSketch3d(sk, { pin: new Map([[freed[1], [1, 2, 3]]]) });
  at(sk, freed[1], [1, 2, 3]); at(sk, p[1], [10, 0, 30]);
  S.remove(sk, [copy(0)[4]]);   // one copy line: left out, and it stays left out
  assert.equal(copy(0)[4], null); assert.equal(sk.lines.length, 7);
  S.setPattern(sk, id, { n: 5 }); assert.equal(sk.lines.length, 9); assert.equal(copy(0)[4], null);
  S.remove(sk, [l[1]]);   // an original takes its copies; the freed geometry stays
  assert.equal(sk.patterns[0].of.length, 3);
  assert.ok(S.byId(sk, freed[4]), 'the freed line stays');
  assert.equal(sk.lines.length, 6);
  assert.ok(sk.constraints.every((c) => c.refs.every((r) => S.byId(sk, r))));
  S.remove(sk, [l[0]]);
  assert.equal(sk.patterns, undefined); assert.equal(sk.lines.length, 2);
  const m = ell(); S.addMirror(m.sk, m.l, ...yz);
  const c = m.sk.patterns[0].copies[0].ids;
  S.freeCopy(m.sk, [c[3]]);
  assert.equal(m.sk.constraints.length, 1, 'the far end stays tied');
  const axis = ell(), g = S.addLine(axis.sk, S.addPoint(axis.sk, [0, 0, 0]), S.addPoint(axis.sk, [0, 0, 9]), true);
  S.addPattern(axis.sk, axis.l, { kind: 'circular', axis: { kind: 'line', id: g }, n: 3 });
  S.remove(axis.sk, [g]);
  assert.equal(axis.sk.patterns, undefined); assert.equal(axis.sk.constraints.length, 0); assert.equal(axis.sk.lines.length, 6);
});

test('construction lines stay construction, and the limits say what fits', () => {
  const { sk, l } = ell();
  S.byId(sk, l[0]).construction = true;
  S.addMirror(sk, l, ...yz);
  assert.equal(sk.lines.filter((x) => x.construction).length, 2);
  const big = ell();
  assert.throws(() => S.addPattern(big.sk, big.l, { kind: 'linear', dir: Y, n: 200, step: 1, dir2: Z, n2: 10, step2: 50 }), (e) => e.code === 'too_many' && e.data.n === 66);
  assert.equal(big.sk.lines.length, 2);
  S.addPattern(big.sk, big.l, { kind: 'linear', dir: Y, n: 66, step: 1, dir2: Z, n2: 10, step2: 50 });
  assert.ok(big.sk.points.length <= 2000);
  const t0 = Date.now();
  assert.equal(S.solveSketch3d(big.sk).dof, 9);
  assert.ok(Date.now() - t0 < 5000, 'copies need no unknowns: ' + (Date.now() - t0) + ' ms');
});

test('the file keeps mirror and patterns only when used, and refuses damaged ones', () => {
  assert.ok(!('patterns' in read(ell().sk)));
  const { sk, l } = ell();
  S.addMirror(sk, l, ...yz);
  S.addPattern(sk, l, { kind: 'linear', dir: Y, n: 3, step: 25 });
  S.addPattern(sk, [l[0]], { kind: 'circular', axis: Z, n: 3 });
  S.freeCopy(sk, [sk.patterns[1].copies[0].ids[0]]);
  const back = read(sk);
  assert.deepEqual(back.patterns, sk.patterns); assert.equal(back.constraints.length, sk.constraints.length);
  const bad = JSON.parse(json(sk)); delete bad.patterns; assert.equal(read(bad), null);
  const bad2 = JSON.parse(json(sk)); bad2.patterns[0].copies[0].ids[0] = 'P999'; assert.equal(read(bad2), null);
  const part = P.newPart('y'); P.addFeature(part, 'sketch3d', { sketch3d: sk });
  const file = JSON.parse(P.toJSON(part));
  assert.equal(file.version, 204);
  assert.equal(P.readPart(file).features[0].sketch3d.patterns.length, 3);
  const plain = P.newPart('z'); P.addFeature(plain, 'sketch3d', { sketch3d: ell().sk });
  assert.equal(JSON.parse(P.toJSON(plain)).version, 202);
});
console.log(`${n} tests passed`);

// ---------------------------------------------------------------- splines (MW.1492)
console.log('== splines');
let m = 0;
const sp = (name, fn) => { fn(); m++; console.log('ok ' + name); };
/** A line of 30 up Z from the origin and a spline of five control points from its top, roughly drawn. */
function bent() {
  const sk = S.newSketch3d();
  const o = S.addPoint(sk, [0, 0, 0], { kind: 'origin' }), top = S.addPoint(sk, [0.5, 0.3, 28]), l = S.addLine(sk, o, top);
  S.addConstraint(sk, 'alongz', [l]); S.addConstraint(sk, 'distance', [l], { value: 30 });
  const rest = [[2, 1, 45], [35, 2, 50], [45, 1, 80], [47, 3, 110]].map((q) => S.addPoint(sk, q));
  const s = S.addSpline(sk, [top, ...rest]);
  return { sk, l, s, top, side: (k) => S.sideId(s, k) };
}
const P3 = (sk, id) => S.xyz(S.byId(sk, id));
const solved = (sk, dof) => { const r = S.solveSketch3d(sk); assert.equal(r.ok, true); assert.deepEqual(r.conflicts, []); assert.equal(r.dof, dof); return r; };
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const CRV = await import(D + 'nurbs/curve.js');

sp('the curve starts and ends on the polygon, tangent to its end sides; three points are a parabola', () => {
  const { sk, s } = bent(), c = S.byId(sk, s), curve = S.splineCurve(sk, c), [lo, hi] = CRV.domain(curve);
  assert.equal(c.degree, 3);
  const P = c.pts.map((id) => P3(sk, id));
  CRV.point(curve, lo).forEach((v, k) => near(v, P[0][k])); CRV.point(curve, hi).forEach((v, k) => near(v, P[4][k]));
  unit(CRV.derivs(curve, lo, 1)[1]).forEach((v, k) => near(v, unit(P[1].map((x, j) => x - P[0][j]))[k]));
  unit(CRV.derivs(curve, hi, 1)[1]).forEach((v, k) => near(v, unit(P[4].map((x, j) => x - P[3][j]))[k]));
  const q = S.newSketch3d(), ids = [[0, 0, 0], [10, 10, 0], [20, 0, 0]].map((p) => S.addPoint(q, p));
  const three = S.byId(q, S.addSpline(q, ids));
  assert.equal(three.degree, 2);
  CRV.point(S.splineCurve(q, three), 0.5).forEach((v, k) => near(v, [10, 5, 0][k]));
  assert.equal(S.addSpline(q, ids.slice(0, 2)), null); assert.equal(S.addSpline(q, [ids[0], ids[1], ids[1]]), null);
});

sp('relations on the sides: the free count falls by the worked numbers to zero, and a changed length moves the curve', () => {
  const { sk, l, s, side } = bent();
  solved(sk, 12);   // four free control points
  const steps = [['alongz', [side(0)], 10], ['alongx', [side(1)], 8], ['distance', [side(1)], 7, 40], ['parallel', [side(3), l], 5],
    ['angle', [side(1), side(2)], 4, 90], ['distance', [side(0)], 3, 15], ['distance', [side(2)], 2, 30], ['distance', [side(3)], 1, 25], ['alongz', [{ spline: s, side: 2 }], 0]];
  let d40 = null;
  for (const [type, refs, dof, value] of steps) {
    const id = S.addConstraint(sk, type, refs, value === undefined ? {} : { value });
    assert.ok(id, type);
    if (value === 40) d40 = id;
    const r = solved(sk, dof);
    assert.deepEqual(r.redundant, [], type);
  }
  near(S.measure(sk, 'angle', [l, side(0)]), 0, 1e-4);
  const c = S.byId(sk, s), was = c.pts.map((id) => P3(sk, id)), before = S.splineLength(sk, s);
  sk.constraints.find((x) => x.id === d40).value = 55;
  solved(sk, 0);
  near(P3(sk, c.pts[2])[0] - was[2][0], 15, 1e-6); near(S.measure(sk, 'distance', [side(0)]), 15); near(S.measure(sk, 'distance', [side(2)]), 30); near(S.measure(sk, 'distance', [side(3)]), 25);
  assert.ok(S.splineLength(sk, s) > before + 8);
  const extra = S.addConstraint(sk, 'distance', [side(1)], { value: 90 });
  const r = S.solveSketch3d(sk);
  assert.equal(r.ok, false); assert.ok(r.conflicts.includes(extra) && r.conflicts.includes(d40), String(r.conflicts));
});

sp('equal, perpendicular, online, midpoint on a side; a line and a side on the same points count once', () => {
  const { sk, side, s } = bent(), c = S.byId(sk, s);
  solved(sk, 12);
  S.addConstraint(sk, 'equal', [side(1), side(2)]); solved(sk, 11);
  S.addConstraint(sk, 'perpendicular', [side(0), side(1)]); solved(sk, 10);
  const p = S.addPoint(sk, [1, 1, 1]); S.addConstraint(sk, 'midpoint', [p, side(2)]); solved(sk, 10);
  const q = S.addPoint(sk, [9, 1, 1]); S.addConstraint(sk, 'online', [q, side(3)]); solved(sk, 11);
  const line = S.addLine(sk, c.pts[1], c.pts[2]);
  S.addConstraint(sk, 'alongx', [side(1)]); solved(sk, 9);
  const again = S.addConstraint(sk, 'alongx', [line]);
  const r = S.solveSketch3d(sk);
  assert.equal(r.dof, 9); assert.deepEqual(r.redundant, [again]);
});

sp('tangent end: a line and the end side at the shared point; a drag of a free point moves only it', () => {
  const { sk, l, side, s } = bent();
  assert.equal(S.matchRefs(sk, 'tangentend', [l, side(1)]), null);
  assert.equal(S.matchRefs(sk, 'tangentend', [l, side(3)]), null);
  assert.ok(S.addConstraint(sk, 'tangentend', [side(0), l]));
  solved(sk, 10);
  near(S.measure(sk, 'angle', [l, side(0)]), 0, 1e-4);
  const c = S.byId(sk, s), was = sk.points.map(S.xyz);
  S.solveSketch3d(sk, { pin: new Map([[c.pts[3], [50, 20, 70]]]) });
  sk.points.forEach((p, i) => { if (p.id !== c.pts[3]) S.xyz(p).forEach((v, k) => near(v, was[i][k], 1e-6)); });
  P3(sk, c.pts[3]).forEach((v, k) => near(v, [50, 20, 70][k], 1e-6));
});

sp('insert and delete a control point: the relations follow their sides', () => {
  const { sk, l, s, side } = bent();
  S.addConstraint(sk, 'alongz', [side(0)]); S.addConstraint(sk, 'parallel', [side(3), l]); S.addConstraint(sk, 'distance', [side(3)], { value: 25 }); S.addConstraint(sk, 'alongx', [side(1)]);
  solved(sk, 5);
  const made = S.insertControl(sk, side(3));
  assert.equal(made.dropped, 1); assert.equal(S.byId(sk, s).pts.length, 6);
  assert.deepEqual(sk.constraints.filter((c) => c.type === 'parallel')[0].refs, [side(4), l]);
  solved(sk, 9);   // one more free point, one length less
  S.remove(sk, [made.id]);
  assert.equal(S.byId(sk, s).pts.length, 5);
  assert.deepEqual(sk.constraints.map((c) => c.type), ['alongz', 'distance', 'alongz', 'alongx']);
  S.remove(sk, [S.byId(sk, s).pts[4]]);   // the last point: the last side goes, the others stay
  assert.equal(S.byId(sk, s).pts.length, 4); assert.equal(sk.constraints.length, 4);
  S.remove(sk, [S.byId(sk, s).pts[3]]);
  assert.equal(S.byId(sk, s).degree, 2);
  S.remove(sk, [S.byId(sk, s).pts[2]]);   // fewer than three: the spline goes, the line stays
  assert.equal(sk.splines, undefined); assert.equal(sk.lines.length, 1); assert.equal(sk.points.length, 2);
});

sp('closed splines, mirror with the points, path segments, limits', () => {
  const sk = S.newSketch3d(), ids = [[0, 5, 0], [30, 5, 0], [30, 35, 0], [0, 35, 0]].map((p) => S.addPoint(sk, p));
  const s = S.addSpline(sk, ids, { closed: true }), curve = S.splineCurve(sk, S.byId(sk, s)), [lo, hi] = CRV.domain(curve);
  CRV.point(curve, lo).forEach((v, k) => near(v, CRV.point(curve, hi)[k]));
  assert.equal(S.sideCount(S.byId(sk, s)), 4);
  assert.equal(S.pathSegments(sk).length, 1); assert.equal(S.pathSegments(sk)[0].closed, true);
  S.addMirror(sk, [s], { kind: 'base', name: 'top' }, { o: [0, 0, 0], n: [0, 1, 0] });
  assert.equal(sk.splines.length, 2); assert.equal(sk.points.length, 8);
  solved(sk, 12);
  near(S.splineLength(sk, 'S2'), S.splineLength(sk, 'S1'));
  S.insertControl(sk, S.sideId(s, 0));
  assert.deepEqual(sk.splines.map((c) => c.pts.length), [5, 5]);
  assert.throws(() => S.insertControl(sk, 'S2:0'), /copy_spline/);
  solved(sk, 15);
  S.remove(sk, [s]);
  assert.equal(sk.splines, undefined); assert.equal(sk.points.length, 0); assert.equal(sk.patterns, undefined);
  const many = Array.from({ length: 51 }, (_, i) => S.addPoint(sk, [i, 0, 0]));
  assert.equal(S.addSpline(sk, many), null); assert.ok(S.addSpline(sk, many.slice(0, 50)));
  assert.equal(S.insertControl(sk, 'S1:0'), null);
});

await (async () => {
  const P = await import(D + 'part.js');
  sp('file: splines round trip, written only when used, the version steps, damage is refused', () => {
    const { sk, side } = bent();
    S.addConstraint(sk, 'alongz', [side(0)]); S.solveSketch3d(sk);
    const part = P.newPart('y'); P.addFeature(part, 'sketch3d', { sketch3d: sk });
    const file = JSON.parse(P.toJSON(part));
    assert.equal(file.version, 206);
    const back = P.readPart(file).features[0].sketch3d;
    assert.deepEqual(back.splines, sk.splines); assert.deepEqual(back.constraints.at(-1).refs, ['S1:0']);
    for (const damage of [(j) => { j.splines[0].pts.length = 2; }, (j) => { j.splines[0].degree = 7; }, (j) => { j.splines[0].pts[1] = 'P99'; }, (j) => { j.constraints.at(-1).refs = ['S1:4']; }, (j) => { delete j.splines; }]) {
      const bad = JSON.parse(JSON.stringify(file)); damage(bad.features[0].sketch3d);
      assert.throws(() => P.readPart(bad));
    }
  });
})();
console.log(`${m} spline tests passed`);

// ---------------------------------------------------------------- arcs and circles (MW.1509)
const A = await import(D + 'sketch3d-arc.js');
let k = 0;
const ac = (name, fn) => { fn(); k++; console.log('ok ' + name); };
const free = (sk) => { const r = S.solveSketch3d(sk); assert.equal(r.ok, true, 'solve: ' + JSON.stringify(r.conflicts)); assert.deepEqual(r.redundant, []); return r.dof; };
/** An arc of radius 10 about the origin in z = 0, from 0° to 90°. */
function quarter() {
  const sk = S.newSketch3d();
  const c = S.addPoint(sk, [0, 0, 0]), a = S.addPoint(sk, [10, 0, 0]), b = S.addPoint(sk, [0, 10, 0]);
  return { sk, c, a, b, arc: S.addArc(sk, c, a, b, [0, 0, 1]) };
}
const onArc = (sk, id) => { const g = S.curveGeometry(sk, id); for (const p of [g.a, g.b].filter(Boolean)) { const v = A.sub(p, g.c); near(A.len(v), g.r); near(A.dot(v, g.n), 0); } };

ac('an arc has 8 free values and a circle 6; fixed points and dimensions take them away', () => {
  const { sk, c, arc } = quarter();
  assert.equal(free(sk), 8);
  S.addConstraint(sk, 'fixed', [c]); assert.equal(free(sk), 5);
  const r = S.addConstraint(sk, 'radius', [arc]); assert.equal(free(sk), 4);
  S.addConstraint(sk, 'normalz', [arc]); assert.equal(free(sk), 2);
  sk.constraints.find((x) => x.id === r).value = 25;
  assert.equal(free(sk), 2); onArc(sk, arc); near(S.curveGeometry(sk, arc).r, 25); near(S.curveLength(sk, arc), 25 * Math.PI / 2, 1e-5);
  const s2 = S.newSketch3d(), o = S.addPoint(s2, [1, 2, 3]), ring = S.addCircle(s2, o, 5, [0, 1, 0]);
  assert.equal(free(s2), 6);
  S.addConstraint(s2, 'radius', [ring], { value: 8 }); assert.equal(free(s2), 5); near(s2.circles[0].r, 8);
  S.addConstraint(s2, 'normalx', [ring]); assert.equal(free(s2), 3); near(Math.abs(s2.circles[0].n[0]), 1);
});

ac('a normal relation turns a tilted arc, ends and all; a wrong radius pair is a conflict and nothing moves', () => {
  const sk = S.newSketch3d(), c = S.addPoint(sk, [0, 0, 0]), a = S.addPoint(sk, [0, 10, 0]), b = S.addPoint(sk, [0, 0, 10]);
  const arc = S.addArc(sk, c, a, b, [1, 0, 0]);
  S.addConstraint(sk, 'normalz', [arc]);
  assert.equal(free(sk), 6); onArc(sk, arc); near(Math.abs(sk.arcs[0].n[2]), 1);
  S.addConstraint(sk, 'radius', [arc], { value: 10 }); free(sk);
  const bad = S.addConstraint(sk, 'radius', [arc], { value: 12 });
  const was = JSON.stringify(sk);
  const r = S.solveSketch3d(sk);
  assert.equal(r.ok, false); assert.ok(r.conflicts.includes(bad)); assert.equal(JSON.stringify(sk), was);
});

ac('point on arc, equal radius, concentric, on a plane', () => {
  const { sk, arc } = quarter();
  const p = S.addPoint(sk, [7, 8, 2]);
  S.addConstraint(sk, 'oncurve', [p, arc]); assert.equal(free(sk), 8 + 3 - 2);
  const g = S.curveGeometry(sk, arc), v = A.sub(S.xyz(S.byId(sk, p)), g.c);
  near(A.len(v), g.r); near(A.dot(v, g.n), 0);
  const o = S.addPoint(sk, [30, 0, 5]), ring = S.addCircle(sk, o, 3, [0.1, 0, 1]);
  const before = free(sk);
  S.addConstraint(sk, 'equalradius', [arc, ring]); assert.equal(free(sk), before - 1); near(S.curveGeometry(sk, arc).r, sk.circles[0].r);
  S.addConstraint(sk, 'concentric', [arc, ring]); assert.equal(free(sk), before - 4);
  const s2 = S.newSketch3d(), c2 = S.addPoint(s2, [1, 1, 1]), r2 = S.addCircle(s2, c2, 4, [0.3, 0.2, 1]);
  S.addConstraint(s2, 'onplane', [r2], { plane: { kind: 'base', name: 'top' }, frame: { o: [0, 0, 7], n: [0, 0, 1] } });
  assert.equal(free(s2), 3); near(s2.points[0].z, 7); near(Math.abs(s2.circles[0].n[2]), 1);
});

ac('tangent: a line and an arc at the shared end, a line and a circle, two arcs sharing an end', () => {
  const { sk, a, b, arc } = quarter();
  const e = S.addPoint(sk, [-9, 13, 1]), line = S.addLine(sk, b, e);
  const before = free(sk);
  S.addConstraint(sk, 'tangent', [line, arc]); assert.equal(free(sk), before - 2);
  const g = S.curveGeometry(sk, arc), d = A.unit(A.sub(S.xyz(S.byId(sk, e)), g.b));
  near(A.dot(d, A.unit(A.sub(g.b, g.c))), 0, 1e-8); near(A.dot(d, g.n), 0, 1e-8);
  const c2 = S.addPoint(sk, [22, -3, 1]), f = S.addPoint(sk, [20, 9, 0]), arc2 = S.addArc(sk, c2, f, a, [0, 0, 1]);
  assert.ok(arc2);
  const two = free(sk);
  assert.ok(S.addConstraint(sk, 'tangent', [arc2, arc])); free(sk); assert.ok(free(sk) < two);
  const g1 = S.curveGeometry(sk, arc), g2 = S.curveGeometry(sk, arc2), p = S.xyz(S.byId(sk, a));
  near(A.len(A.cross(A.unit(A.cross(g1.n, A.sub(p, g1.c))), A.unit(A.cross(g2.n, A.sub(p, g2.c))))), 0, 1e-8);
  const s2 = S.newSketch3d(), o = S.addPoint(s2, [0, 0, 0]), ring = S.addCircle(s2, o, 10, [0, 0, 1]);
  const l2 = S.addLine(s2, S.addPoint(s2, [-8, 12, 1]), S.addPoint(s2, [9, 11, -1]));
  const n0 = free(s2);
  S.addConstraint(s2, 'tangent', [l2, ring]); assert.equal(free(s2), n0 - 3);
  assert.equal(S.matchRefs(s2, 'tangent', [ring, ring]), null);
});

ac('three points make an arc that passes the third; remove, path segments, a drag keeps the ends on it', () => {
  for (const via of [[0, 10, 0], [0, -10, 0]]) {
    const q = A.through3([10, 0, 0], [-10, 0, 0], via);
    near(A.len(q.c), 0); near(q.r, 10); near(A.sweepOf(q.c, q.n, [10, 0, 0], via), Math.PI / 2);
  }
  assert.equal(A.through3([0, 0, 0], [1, 1, 1], [2, 2, 2]), null);
  const { sk, c, a, b, arc } = quarter();
  const e = S.addPoint(sk, [0, 30, 0]); S.addLine(sk, b, e);
  const o = S.addPoint(sk, [50, 0, 0]), ring = S.addCircle(sk, o, 3, [1, 0, 0]);
  const segs = S.pathSegments(sk);
  assert.deepEqual(segs.map((s) => [s.id, !!s.closed, !!s.arc]), [['L1', false, false], ['A1', false, true], ['O1', true, true]]);
  for (let i = 0; i < 3; i++) near(segs[1].a[i], [10, 0, 0][i]);
  for (let i = 0; i < 3; i++) near(segs[1].b[i], [0, 10, 0][i]);
  S.solveSketch3d(sk, { pin: new Map([[a, [14, 2, 3]]]) }); onArc(sk, arc); near(S.byId(sk, a).x, 14, 1e-6);
  S.remove(sk, [arc]);
  assert.equal(sk.arcs, undefined); assert.deepEqual(sk.points.map((p) => p.id), [b, e, o]); assert.ok(c);
  S.remove(sk, [o]); assert.equal(sk.circles, undefined); assert.ok(ring);
});

await (async () => {
  const P = await import(D + 'part.js');
  ac('file: arcs and circles round trip, version 210 only when used, damage is refused', () => {
    const { sk, arc } = quarter();
    S.addCircle(sk, S.addPoint(sk, [0, 0, 40]), 7, [0, 0, 1]);
    S.addConstraint(sk, 'radius', [arc]);
    const part = P.newPart('a'); P.addFeature(part, 'sketch3d', { sketch3d: sk });
    const file = JSON.parse(P.toJSON(part));
    assert.equal(file.version, 210);
    const back = P.readPart(file).features[0].sketch3d;
    assert.deepEqual(back.arcs, sk.arcs); assert.deepEqual(back.circles, sk.circles);
    for (const damage of [(j) => { j.arcs[0].n = [0, 0, 3]; }, (j) => { j.arcs[0].b = j.arcs[0].a; }, (j) => { j.circles[0].r = -1; }, (j) => { delete j.circles; delete j.arcs; }]) {
      const bad = JSON.parse(JSON.stringify(file)); damage(bad.features[0].sketch3d);
      assert.throws(() => P.readPart(bad));
    }
    const plain = P.newPart('b'), s0 = S.newSketch3d(); S.addLine(s0, S.addPoint(s0, [0, 0, 0]), S.addPoint(s0, [1, 0, 0])); P.addFeature(plain, 'sketch3d', { sketch3d: s0 });
    assert.equal(JSON.parse(P.toJSON(plain)).version, 202);
  });
})();
test('the base plane facing the view: the closest direction, kept until another is closer by more than 5 degrees', () => {
  const d = (deg) => deg * Math.PI / 180;
  const fromFront = (deg) => [0, -Math.sin(d(deg)), -Math.cos(d(deg))];   // looking at the front, tipped toward the top view
  assert.equal(S.facingAxis([0, 0, -1]), 2); assert.equal(S.facingAxis([0, -1, 0]), 1); assert.equal(S.facingAxis([1, 0, 0]), 0);
  assert.equal(S.facingAxis(fromFront(10)), 2);
  assert.equal(S.facingAxis(fromFront(46)), 1);        // with no plane in use the closest one wins at once
  assert.equal(S.facingAxis(fromFront(47), 2), 2);     // Top is closer by 4 degrees: Front stays
  assert.equal(S.facingAxis(fromFront(48), 2), 1);     // closer by 6 degrees: Top
  assert.equal(S.facingAxis(fromFront(43), 1), 1);     // and back the same way
  assert.equal(S.facingAxis(fromFront(42), 1), 2);
  assert.equal(S.facingAxis(fromFront(10).map((v) => v * 3), null), 2);
});

// ---------------------------------------------------------------- MW.1697: diameter and length along an arc
const val = (sk, id) => sk.constraints.find((c) => c.id === id).value;
const sweepDeg = (sk, id) => S.curveGeometry(sk, id).sweep * 180 / Math.PI;

ac('MW.1697 a: a diameter of 30 makes an arc of radius 10 one of 15', () => {
  const { sk, arc } = quarter();
  const d = S.addConstraint(sk, 'diameter', [arc], { value: 30 });
  assert.ok(d); free(sk); near(S.curveGeometry(sk, arc).r, 15); onArc(sk, arc); near(S.measure(sk, 'diameter', [arc]), 30);
});

ac('MW.1697 b: a length of 20 is radius x sweep, and stays when an end is dragged', () => {
  const { sk, arc, b } = quarter();
  S.addConstraint(sk, 'arclength', [arc], { value: 20 });
  free(sk); near(S.curveLength(sk, arc), 20); onArc(sk, arc);
  S.solveSketch3d(sk, { pin: new Map([[b, [2, 18, 0]]]) }); near(S.curveLength(sk, arc), 20); onArc(sk, arc);
});

ac('MW.1697 c: a circle has a diameter first and no length; a script or reader asking is refused', () => {
  const sk = S.newSketch3d(), ring = S.addCircle(sk, S.addPoint(sk, [0, 0, 0]), 4, [0, 0, 1]);
  assert.deepEqual(S.roundKinds(sk, ring), ['radius', 'diameter']); assert.equal(S.defaultRoundKind(sk, ring), 'diameter');
  assert.equal(S.addConstraint(sk, 'arclength', [ring], { value: 5 }), null);
  const q = quarter(); assert.deepEqual(S.roundKinds(q.sk, q.arc), ['radius', 'diameter', 'arclength']); assert.equal(S.defaultRoundKind(q.sk, q.arc), 'radius');
  assert.equal(S.addConstraint(q.sk, 'diameter', [q.arc], { value: 1e-6 }), null);
  assert.equal(S.addConstraint(q.sk, 'arclength', [q.arc], { value: 0 }), null);
  S.addConstraint(q.sk, 'radius', [q.arc], { value: 10 });
  assert.equal(S.addConstraint(q.sk, 'arclength', [q.arc], { value: 63 }), null);   // past a full turn of a held radius
  assert.ok(S.addConstraint(q.sk, 'arclength', [q.arc], { value: 62 }));
});

ac('MW.1697 d: radius 5 to diameter is 10 and nothing moves; to length and back', () => {
  const { sk, arc } = quarter();
  const d = S.addConstraint(sk, 'radius', [arc], { value: 5 }); free(sk);
  const was = JSON.stringify(sk.points);
  S.setRoundKind(sk, d, 'diameter'); assert.equal(val(sk, d), 10); free(sk); assert.equal(JSON.stringify(sk.points), was);
  S.setRoundKind(sk, d, 'arclength'); near(val(sk, d), S.curveLength(sk, arc)); free(sk);
  S.setRoundKind(sk, d, 'radius'); near(val(sk, d), 5);
  const c = S.newSketch3d(), ring = S.addCircle(c, S.addPoint(c, [0, 0, 0]), 4, [0, 0, 1]), r = S.addConstraint(c, 'radius', [ring]);
  assert.equal(S.setRoundKind(c, r, 'arclength'), null);
});

ac('MW.1697 e: radius and diameter on one arc are over-defined, quickly', () => {
  const { sk, arc } = quarter();
  S.addConstraint(sk, 'radius', [arc], { value: 10 }); const d = S.addConstraint(sk, 'diameter', [arc]);
  assert.equal(S.solveSketch3d(sk).status, 'over');
  sk.constraints.find((c) => c.id === d).value = 30;
  const t0 = performance.now(), r = S.solveSketch3d(sk);
  assert.equal(r.ok, false); assert.ok(r.conflicts.includes(d)); assert.ok(performance.now() - t0 < 2000);
});

ac('MW.1697 f: a 270 degree arc held by length stays over a half turn', () => {
  for (const value of [10 * 1.5 * Math.PI, 40, 56]) {
    const sk = S.newSketch3d(), c = S.addPoint(sk, [0, 0, 0]), a = S.addPoint(sk, [10, 0, 0]), b = S.addPoint(sk, [0, -10, 0]), arc = S.addArc(sk, c, a, b, [0, 0, 1]);
    near(sweepDeg(sk, arc), 270);
    S.addConstraint(sk, 'arclength', [arc], { value }); free(sk); near(S.curveLength(sk, arc), value);
    assert.ok(sweepDeg(sk, arc) > 180, value + ' -> ' + sweepDeg(sk, arc));
  }
});

await (async () => {
  const P = await import(D + 'part.js'), PP = await import(D + 'params-part.js'), PR = await import(D + 'params.js');
  ac('MW.1697 g: an equation d1 * 2 drives a 3D sketch diameter', () => {
    const { sk, arc } = quarter(), cid = S.addConstraint(sk, 'diameter', [arc], { value: 20 });
    const part = P.newPart('g'), f = P.addFeature(part, 'sketch3d', { sketch3d: sk });
    const p = PP.paramsOf(part); PR.setVar(p, 'd1', '10');
    assert.equal(PR.setLink(p, PP.partAdapter, part, f.id + '.' + cid, 'd1 * 2').ok, true);
    PR.setVar(p, 'd1', '18'); PP.applyPartParams(part);
    near(f.sketch3d.constraints[0].value, 36); near(S.curveGeometry(f.sketch3d, arc).r, 18);
  });
  ac('MW.1697 h: the file version rises only for the new kinds or an equation; round trip', () => {
    const make = (type, value) => { const { sk, arc } = quarter(); S.addConstraint(sk, type, [arc], { value }); const part = P.newPart('h'); const f = P.addFeature(part, 'sketch3d', { sketch3d: sk }); return { part, f, sk }; };
    assert.equal(JSON.parse(P.toJSON(make('radius', 10).part)).version, 210);
    for (const [type, value] of [['diameter', 20], ['arclength', 15]]) {
      const { part, sk } = make(type, value), file = JSON.parse(P.toJSON(part));
      assert.equal(file.version, 248);   // MW.1716 took 249
      assert.deepEqual(P.readPart(file).features[0].sketch3d.constraints, sk.constraints);
      const bad = JSON.parse(JSON.stringify(file)); bad.features[0].sketch3d.constraints[0].value = 0;
      assert.throws(() => P.readPart(bad));
    }
    const { part, f } = make('radius', 10), p = PP.paramsOf(part); PR.setVar(p, 'd1', '10');
    PR.setLink(p, PP.partAdapter, part, f.id + '.' + f.sketch3d.constraints[0].id, 'd1');
    const file = JSON.parse(P.toJSON(part)); assert.equal(file.version, 248); assert.equal(P.readPart(file).params.links.length, 1);
    assert.throws(() => P.readPart({ ...file, version: P.VERSION + 1 }), /newer/i);
  });
})();

await (async () => {
  const P = await import(D + 'part.js'), K = await import(D + 'kernel.js');
  const SK = await import(D + 'sketch.js');
  const { default: Module } = await import('../../public_html/assets/vendor/manifold-3d/current/manifold.js');
  const M = await Module(); M.setup();
  ac('MW.1697 i: a sweep along a path with a diameter-held arc rebuilds when the value changes', () => {
    const sk = S.newSketch3d();
    const p = [[0, 0, 0], [0, 0, 30], [20, 0, 30], [20, 0, 50]].map((x) => S.addPoint(sk, x));
    S.addConstraint(sk, 'fixed', [p[0]]);
    const l = S.addLine(sk, p[0], p[1]); S.addConstraint(sk, 'alongz', [l]); S.addConstraint(sk, 'distance', [l], { value: 30 });
    const arc = S.addArc(sk, p[2], p[1], p[3], [0, 1, 0]);
    S.addConstraint(sk, 'normaly', [arc]); S.addConstraint(sk, 'alongx', [p[1], p[2]]); S.addConstraint(sk, 'alongz', [p[2], p[3]]);
    const d = S.addConstraint(sk, 'diameter', [arc], { value: 40 }); assert.equal(S.solveSketch3d(sk).ok, true);
    const volume = (value) => {
      sk.constraints.find((c) => c.id === d).value = value;
      const part = P.newPart('s'), pf = SK.newSketch(); SK.addCircle(pf, [0, 0], 2);
      const prof = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: pf });
      const s3 = P.addFeature(part, 'sketch3d', { sketch3d: sk }), f = P.addFeature(part, 'sweep', { sketch: prof.id, path: [{ sketch: s3.id }] });
      const r = K.regenerate(part, M); assert.equal(r.results.get(f.id).status, 'ok', r.results.get(f.id).message); return r.stats.volume;
    };
    for (const v of [40, 60]) { const want = Math.PI * 4 * (30 + (v / 2) * Math.PI / 2), got = volume(v); assert.ok(Math.abs(got - want) < want * 0.02, v + ': ' + got + ' != ' + want); }
  });
})();

console.log(`${k} arc tests passed`);

// MW.1758: typed Move and Turn
(() => {
  const made = () => {
    const sk = S.newSketch3d();
    const [a, b, c, d, e, o] = [[0, 0, 0], [40, 0, 0], [40, 30, 0], [0, 50, 0], [40, 50, 0], [100, 0, 0]].map((p) => S.addPoint(sk, p));
    const l1 = S.addLine(sk, a, b), l2 = S.addLine(sk, b, c), other = S.addLine(sk, d, e), ring = S.addCircle(sk, o, 10, [1, 0, 0]);
    S.addConstraint(sk, 'alongx', [l1]); S.addConstraint(sk, 'alongy', [l2]); S.addConstraint(sk, 'fixed', [a]); S.addConstraint(sk, 'normalx', [ring]);
    S.addConstraint(sk, 'parallel', [l1, other]); S.addConstraint(sk, 'distance', [l1], { value: 40 });
    return { sk, a, b, c, d, l1, l2, other, ring, o };
  };
  const types = (sk) => sk.constraints.map((k) => k.type).sort().join();
  test('MW.1758 a: Move keeps directions and sizes, takes out the tie to what stays and the broken fixed', () => {
    const m = made();
    const r = S.transform3d(m.sk, [m.l1, m.l2, m.ring], { move: [0, 0, 10] });
    assert.equal(r.removed, 2); assert.equal(types(m.sk), 'alongx,alongy,distance,normalx');
    at(m.sk, m.a, [0, 0, 10]); at(m.sk, m.c, [40, 30, 10]); at(m.sk, m.o, [100, 0, 10]); at(m.sk, m.d, [0, 50, 0]);
    assert.equal(S.solveSketch3d(m.sk).ok, true); at(m.sk, m.c, [40, 30, 10]);
  });
  test('MW.1758 b: a quarter turn about Z is exact and turns the circle plane; held directions that break go', () => {
    const m = made();
    const r = S.transform3d(m.sk, [m.l1, m.l2, m.ring], { axis: { kind: 'axis', axis: 2 }, angle: 90 });
    assert.equal(r.removed, 4);   // alongx, alongy, normalx, parallel; fixed at the axis still holds
    assert.equal(types(m.sk), 'distance,fixed');
    const p = S.byId(m.sk, m.c); assert.deepEqual([p.x, p.y, p.z], [-30, 40, 0]);
    assert.deepEqual(S.byId(m.sk, m.ring).n, [0, 1, 0]);
    assert.equal(S.solveSketch3d(m.sk).ok, true); at(m.sk, m.o, [0, 100, 0]);
  });
  test('MW.1758 c: turn about a sketch line and a through point; 30 degrees', () => {
    const m = made();
    S.transform3d(m.sk, [m.ring], { axis: { kind: 'line', id: m.l1 }, angle: 30 });
    at(m.sk, m.o, [100, 0, 0]);
    S.transform3d(m.sk, [m.d], { axis: { kind: 'axis', axis: 2 }, through: m.b, angle: 180 });
    at(m.sk, m.d, [80, -50, 0]);
  });
  test('MW.1758 d: refused: a point held by the model, a pattern copy, nothing picked, not a number', () => {
    const m = made(), held = S.addPoint(m.sk, [0, 0, 5], { kind: 'origin' }), before = JSON.stringify(m.sk);
    assert.throws(() => S.transform3d(m.sk, [held, m.l1], { move: [1, 0, 0] }), (e) => e.code === 'bound');
    assert.throws(() => S.transform3d(m.sk, [], { move: [1, 0, 0] }), (e) => e.code === 'select');
    assert.throws(() => S.transform3d(m.sk, [m.l1], { move: [NaN, 0, 0] }), (e) => e.code === 'number');
    assert.equal(JSON.stringify(m.sk), before);
    S.addPattern(m.sk, [m.other], { kind: 'linear', dir: { kind: 'axis', axis: 2 }, n: 2, step: 5 });
    const copy = m.sk.lines.at(-1).id;
    assert.throws(() => S.transform3d(m.sk, [copy], { move: [1, 0, 0] }), (e) => e.code === 'is_copy');
    S.transform3d(m.sk, [m.other], { move: [0, 0, 1] });   // the original moves, its copy follows
    const l = S.byId(m.sk, copy); near(S.byId(m.sk, l.a).z, 6);
  });
  console.log('MW.1758 3D tests passed');
})();

// MW.1812: Turn about a line picked in the view; a circular pattern about a model edge or an axis step
await (async () => {
  const P = await import(D + 'part.js'), K = await import(D + 'kernel.js'), SK = await import(D + 'sketch.js'), B = await import(D + 'brep.js');
  const { default: Module } = await import('../../public_html/assets/vendor/manifold-3d/current/manifold.js');
  const M = await Module(); M.setup();
  const Z = (o) => ({ kind: 'edge', o, d: [0, 0, 1] });
  const xyzOf = (sk, id) => { const p = S.byId(sk, id); return [p.x, p.y, p.z]; };

  test('MW.1812 a: a quarter turn about an edge axis off the origin is exact', () => {
    const sk = S.newSketch3d();
    const a = S.addPoint(sk, [25, 10, 0]), b = S.addPoint(sk, [25, 10, 7]), c = S.addPoint(sk, [30, 12, 7]);
    const l = [S.addLine(sk, a, b), S.addLine(sk, b, c)];
    S.transform3d(sk, l, { axis: Z([20, 10, -5]), angle: 90 });
    assert.deepEqual([a, b, c].map((i) => xyzOf(sk, i)), [[20, 15, 0], [20, 15, 7], [18, 20, 7]]);
    assert.equal(sk.patterns, undefined);
    assert.throws(() => S.transform3d(sk, l, { axis: { kind: 'edge', o: [0, 0, 0], d: [0, 0, 0] }, angle: 90 }), (e) => e.code === 'guide');
  });

  const boxPart = () => {
    const part = P.newPart('p'), pf = SK.newSketch(); SK.addRect(pf, [0, 0], [40, 30]);
    const prof = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: pf });
    const ext = P.addFeature(part, 'extrude', { sketch: prof.id, depth: 20 });
    return { part, prof, ext };
  };
  const build = (part) => K.regenerate(part, M);
  // the upright edge at the box's far X corner, and a short line 5 mm further along X
  const withPattern = () => {
    const x = boxPart(), r = build(x.part);
    const e = r.edges.filter((q) => q.type === 'line' && Math.abs(q.a[2] - q.b[2]) > 19).sort((p, q) => q.a[0] - p.a[0] || q.a[1] - p.a[1])[0];
    assert.ok(e?.faces?.length === 2);
    const sk = S.newSketch3d(), o = [e.a[0], e.a[1], 0];
    const p = S.addPoint(sk, [o[0] + 5, o[1], 0]), q = S.addPoint(sk, [o[0] + 10, o[1], 0]), l = S.addLine(sk, p, q);
    S.addPattern(sk, [l], { kind: 'circular', axis: { kind: 'edge', ref: B.edgeRef(e), o: [...e.a], d: [0, 0, 1] }, n: 4 });
    const s3 = P.addFeature(x.part, 'sketch3d', { sketch3d: sk });
    return { ...x, sk, s3, l, p, o };
  };
  const spots = (sk) => sk.points.map((q) => [+q.x.toFixed(6), +q.y.toFixed(6), +q.z.toFixed(6)]);

  test('MW.1812 b: a circular pattern about a box edge follows the box, keeps through save and open, and says the newer version', () => {
    const x = withPattern();
    assert.equal(x.sk.points.length, 8); assert.equal(x.sk.lines.length, 4);
    const radius = (sk, o) => sk.points.map((q) => +Math.hypot(q.x - o[0], q.y - o[1]).toFixed(6)).sort((m, n) => m - n);
    assert.deepEqual(radius(x.sk, x.o), [5, 5, 5, 5, 10, 10, 10, 10]);
    const file = JSON.parse(P.toJSON(x.part));
    assert.equal(file.version, P.VERSION);
    const back = P.readPart(file);
    assert.deepEqual(back.features[2].sketch3d.patterns, x.sk.patterns);
    // the box's corner moves: the originals stay where they are, so the copies turn about the new place of the edge
    const r0 = build(x.part).results.get(x.s3.id);
    assert.equal(r0.status, 'ok', r0.message); assert.deepEqual(spots(r0.sketch3d), spots(x.sk));
    for (const e of x.prof.sketch.entities) if (e.type === 'point' && Math.abs(e.x - 40) < 1e-9) e.x = 60;
    const r = build(x.part).results.get(x.s3.id);
    assert.equal(r.status, 'ok', r.message);
    const g = r.sketch3d.patterns[0].axis;
    near(Math.abs(g.o[0]), 60); assert.deepEqual(g.d, [0, 0, 1]);
    const ids = r.sketch3d.patterns[0].copies[1].ids, half = xyzOf(r.sketch3d, ids[0]), from = xyzOf(r.sketch3d, x.p);
    near(half[0], 2 * g.o[0] - from[0]); near(half[1], 2 * g.o[1] - from[1]);
  });

  test('MW.1812 c: the step that made the edge is deleted: the sketch stays, the pattern ends, the copies stay, one message', () => {
    const x = withPattern(), had = spots(x.sk);
    P.deleteFeatures(x.part, [x.ext.id]);
    assert.ok(P.featureById(x.part, x.s3.id), 'the 3D sketch is not deleted with the box');
    const r = build(x.part).results.get(x.s3.id);
    assert.equal(r.status, 'ok', r.message); assert.ok(r.warning && /axis_lost|axis step is gone/.test(r.warning), r.warning);
    assert.equal(r.sketch3d.patterns, undefined); assert.equal(r.sketch3d.lines.length, 4); assert.deepEqual(spots(r.sketch3d), had);
    assert.equal(r.sketch3d.constraints.filter((c) => c.pattern).length, 0);
  });

  test('MW.1812 d: about an axis step; only Turn used keeps the version; a damaged axis is refused', () => {
    const x = boxPart(), ax = P.addFeature(x.part, 'axis', { mode: 'fixed', o: [50, 0, 0], d: [0, 0, 1] });
    const sk = S.newSketch3d(), p = S.addPoint(sk, [55, 0, 0]), q = S.addPoint(sk, [60, 0, 0]), l = S.addLine(sk, p, q);
    const s3 = P.addFeature(x.part, 'sketch3d', { sketch3d: sk });
    const before = P.fileVersion(x.part);
    S.transform3d(s3.sketch3d, [l], { axis: Z([50, 0, 0]), angle: 90 });
    assert.equal(P.fileVersion(x.part), before);
    S.addPattern(s3.sketch3d, [l], { kind: 'circular', axis: { kind: 'edge', ref: { feature: ax.id }, o: [50, 0, 0], d: [0, 0, 1] }, n: 2 });
    assert.equal(P.fileVersion(x.part), P.VERSION);
    const file = JSON.parse(P.toJSON(x.part));
    assert.deepEqual(P.readPart(file).features.at(-1).sketch3d.patterns, s3.sketch3d.patterns);
    const bad = JSON.parse(JSON.stringify(file)); bad.features.at(-1).sketch3d.patterns[0].axis.d = [0, 0, 2];
    assert.throws(() => P.readPart(bad));
    ax.o = [50, 10, 0];
    let r = build(x.part).results.get(s3.id);
    assert.equal(r.status, 'ok', r.message); assert.deepEqual(r.sketch3d.patterns[0].axis.o, [50, 10, 0]);
    P.deleteFeatures(x.part, [ax.id]);
    r = build(x.part).results.get(s3.id);
    assert.equal(r.status, 'ok', r.message); assert.equal(r.sketch3d.patterns, undefined); assert.equal(r.sketch3d.lines.length, 2);
  });
  console.log('MW.1812 3D tests passed');
})();
