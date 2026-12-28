// MW.1262, MW.1441: Simplify spline, dragging several picked curves, and bending a line with a drag. node test-sketch-simplify-drag-bend.mjs
import assert from 'node:assert/strict';
const D = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url);
const S = await import(new URL('sketch.js', D));
const SP = await import(new URL('sketch-spline.js', D));
const SM = await import(new URL('sketch-simplify.js', D));
const BD = await import(new URL('sketch-bend.js', D));
const CV = await import(new URL('sketch-curves.js', D));
const { solveSketch } = await import(new URL('solver.js', D));
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok', name); };
const near = (a, b, t = 1e-6) => assert.ok(Math.abs(a - b) <= t, `${a} ≠ ${b}`);
const wave = (m) => Array.from({ length: m }, (_, i) => { const x = i * 100 / (m - 1); return [x, 8 * Math.sin(x / 100 * 3 * Math.PI)]; });
const dist = (sk, e, was) => { const c = S.splineCurve(sk, e); let w = 0; for (const p of SP.tessellate(was, 6)) { const q = SP.pointAt(c, SP.closestParam(c, p, 40)); w = Math.max(w, Math.hypot(q[0] - p[0], q[1] - p[1])); } return w; };

test('open spline: fewer points within the tolerance, ends and end directions kept', () => {
  const sk = S.newSketch(), { id, pts } = S.addSpline(sk, wave(25));
  const was = S.splineCurve(sk, S.byId(sk, id)), tan = [0, 1].map((k) => SP.derivsAt(was, SP.domain(was)[k], 1)[1]);
  const p = SM.apply(sk, SM.plan(sk, id, 0.05));
  const e = S.byId(sk, id);
  assert.ok(p.to < 18 && p.to === e.pts.length, 'points ' + p.to);
  assert.ok(p.worst <= 0.05);
  assert.ok(dist(sk, e, was) <= 0.0505, 'moved ' + dist(sk, e, was));
  assert.equal(e.pts[0], pts[0]); assert.equal(e.pts.at(-1), pts.at(-1));
  const c = S.splineCurve(sk, e);
  [0, 1].forEach((k) => { const d = SP.derivsAt(c, SP.domain(c)[k], 1)[1]; near(Math.atan2(d[1], d[0]), Math.atan2(tan[k][1], tan[k][0]), 1e-6); });
  assert.equal(sk.entities.filter((x) => x.type === 'point').length, p.to);
});

test('closed spline', () => {
  const sk = S.newSketch(), { id } = S.addSpline(sk, Array.from({ length: 24 }, (_, i) => [30 * Math.cos(i / 24 * 2 * Math.PI), 20 * Math.sin(i / 24 * 2 * Math.PI)]), { closed: true });
  const was = S.splineCurve(sk, S.byId(sk, id));
  const p = SM.apply(sk, SM.plan(sk, id, 0.05));
  assert.ok(p.to < 20 && p.worst <= 0.05, p.to + ' ' + p.worst);
  assert.ok(dist(sk, S.byId(sk, id), was) <= 0.0505);
});

test('nothing to take leaves the sketch alone', () => {
  const sk = S.newSketch(), { id } = S.addSpline(sk, wave(25)), before = JSON.stringify(sk);
  const p = SM.plan(sk, id, 1e-9);
  assert.equal(p.removed, 0); SM.apply(sk, p);
  assert.equal(JSON.stringify(sk), before);
});

test('points with relations or dimensions stay and are counted', () => {
  const sk = S.newSketch(), { id, pts } = S.addSpline(sk, wave(25));
  S.addConstraint(sk, 'distance', [pts[7], S.ORIGIN]);
  S.addConstraint(sk, 'fix', [pts[11]]);
  S.addLine(sk, pts[5], [0, -20]);
  const p = SM.plan(sk, id, 0.5);
  for (const i of [5, 7, 11]) assert.ok(p.ids.includes(pts[i]), 'kept ' + i);
  assert.equal(p.held, 3);
  SM.apply(sk, p);
  assert.ok(solveSketch(sk).ok);
});

test('control splines and fixed splines are refused', () => {
  const sk = S.newSketch(), a = S.addSpline(sk, wave(8), { kind: 'control' }), b = S.addSpline(sk, wave(9).map((q) => [q[0], q[1] + 40]));
  assert.ok(SM.whyNot(sk, a.id)); assert.equal(SM.whyNot(sk, b.id), null);
  S.addConstraint(sk, 'fix', [b.id]); assert.ok(SM.whyNot(sk, b.id));
});

// ---- group drag
const scene = () => {
  const sk = S.newSketch();
  const r = [[0, 0], [20, 0], [20, 10], [0, 10]];
  const lines = r.map((p, i) => S.addLine(sk, p, r[(i + 1) % 4]));
  lines.forEach((l, i) => S.addConstraint(sk, 'coincident', [l.p2, lines[(i + 1) % 4].p1]));
  const c1 = S.addCircle(sk, [50, 30], 5), c2 = S.addCircle(sk, [70, 30], 4);
  const l = S.addLine(sk, [50, 30], [20, 10]);
  S.addConstraint(sk, 'coincident', [l.p1, c1.c]); S.addConstraint(sk, 'coincident', [l.p2, lines[2].p1]);
  return { sk, c1, c2, l, lines };
};
const drag = (sk, ids, d) => new Map(ids.map((id) => { const p = S.pointXY(sk, id); return [id, [p[0] + d[0], p[1] + d[1]]]; }));

test('group drag moves every picked curve, the line follows, the rectangle stays', () => {
  const { sk, c1, c2, l, lines } = scene();
  const rect = JSON.stringify(lines.map((x) => [S.pointXY(sk, x.p1), S.pointXY(sk, x.p2)]));
  const r = solveSketch(sk, { pin: drag(sk, [c1.c, c2.c], [6, -3]), slide: true });
  assert.ok(r.dragged);
  near(S.pointXY(sk, c1.c)[0], 56); near(S.pointXY(sk, c1.c)[1], 27); near(S.pointXY(sk, c2.c)[0], 76);
  near(S.pointXY(sk, l.p1)[0], 56); near(S.pointXY(sk, l.p2)[0], 20);
  assert.equal(JSON.stringify(lines.map((x) => [S.pointXY(sk, x.p1), S.pointXY(sk, x.p2)])), rect);
});

test('group drag obeys a dimension: the held circle slides, nothing jumps', () => {
  const { sk, c1, c2, l } = scene();
  S.addConstraint(sk, 'distance', [c1.c, S.ORIGIN]);
  const R = Math.hypot(50, 30), start = [S.pointXY(sk, c1.c), S.pointXY(sk, c2.c)];
  let prev = start[0];
  for (let k = 1; k <= 20; k++) {
    const pin = new Map([[c1.c, [start[0][0] + k / 2, start[0][1] + k / 4]], [c2.c, [start[1][0] + k / 2, start[1][1] + k / 4]]]);
    const r = solveSketch(sk, { pin, slide: true });
    assert.ok(r.ok);
    const at = S.pointXY(sk, c1.c);
    near(Math.hypot(...at), R, 1e-6);
    assert.ok(Math.hypot(at[0] - prev[0], at[1] - prev[1]) < 1, 'jump');
    prev = at;
    near(S.pointXY(sk, c2.c)[0], start[1][0] + k / 2, 1e-6);
    near(S.pointXY(sk, l.p1)[0], at[0], 1e-6);
  }
});

test('a drag with everything fixed stays put', () => {
  const { sk, c1, c2 } = scene();
  S.addConstraint(sk, 'fix', [c1.c]);
  solveSketch(sk, { pin: drag(sk, [c1.c, c2.c], [6, 6]), slide: true });
  near(S.pointXY(sk, c1.c)[0], 50); near(S.pointXY(sk, c2.c)[0], 76);
});

// ---- bend
const one = () => { const sk = S.newSketch(), l = S.addLine(sk, [0, 0], [20, 0]); return { sk, l }; };
const onArc = (sk, id, q) => { const a = S.arcAngles(sk, S.byId(sk, id)); let t = Math.atan2(q[1] - a.c[1], q[0] - a.c[0]) - a.a0; while (t < 0) t += 2 * Math.PI; return Math.abs(Math.hypot(q[0] - a.c[0], q[1] - a.c[1]) - a.r) < 1e-6 && t <= a.sweep + 1e-9; };

test('bend keeps the end ids and the curve id, both sides, big bulge too', () => {
  for (const through of [[10, 4], [10, -4], [10, 30], [3, 2], [25, 8]]) {
    const { sk, l } = one();
    BD.bendLine(sk, l.id, through, 0.1);
    const a = S.byId(sk, l.id);
    assert.equal(a.type, 'arc');
    assert.deepEqual([a.s, a.e].sort(), [l.p1, l.p2].sort());
    assert.ok(onArc(sk, l.id, through), 'through ' + through);
    assert.ok(solveSketch(sk).ok);
    near(S.pointXY(sk, l.p1)[0], 0); near(S.pointXY(sk, l.p2)[0], 20);
  }
});

test('an arc bends again and snaps back to a line', () => {
  const { sk, l } = one();
  BD.bendLine(sk, l.id, [10, 4], 0.1);
  BD.bendArc(sk, l.id, [10, -7], 0.1);
  assert.ok(onArc(sk, l.id, [10, -7]));
  assert.equal(sk.entities.filter((e) => e.type === 'point').length, 3);
  BD.bendArc(sk, l.id, [10, 0.05], 0.1);
  assert.equal(S.byId(sk, l.id).type, 'line');
  assert.equal(sk.entities.filter((e) => e.type === 'point').length, 2);
  const before = JSON.stringify(sk);
  BD.bendLine(sk, l.id, [10, 0.05], 0.1);
  assert.equal(JSON.stringify(sk), before);
});

test('each relation that holds the line refuses and is named', () => {
  for (const type of ['horizontal', 'vertical', 'fix', 'distance', 'parallel', 'collinear', 'perpendicular', 'equal']) {
    const sk = S.newSketch(), l = S.addLine(sk, [0, 0], type === 'vertical' ? [0, 20] : [20, 0]);
    const other = S.addLine(sk, [0, 5], type === 'perpendicular' ? [0, 25] : [20, type === 'collinear' ? 0 : 5]);
    const c = S.addConstraint(sk, type, ['parallel', 'collinear', 'perpendicular', 'equal'].includes(type) ? [l.id, other.id] : [l.id]);
    const r = BD.canBend(sk, l.id);
    assert.equal(r.ok, false, type); assert.equal(r.rel, c.id); assert.ok(r.why, type);
    assert.throws(() => BD.bendLine(sk, l.id, [10, 4], 0.1));
  }
  const { sk, l } = one();
  S.addConstraint(sk, 'horizontal', [l.p1, l.p2]);
  assert.equal(BD.canBend(sk, l.id).ok, false);
  const k = one(), c = BD.bendLine(k.sk, k.l.id, [10, 4]);
  S.addConstraint(c, 'radius', [k.l.id]);
  assert.equal(BD.canBend(c, k.l.id).ok, false);
});

// ---- MW.1441: smooth joins
const deg = Math.PI / 180;
const tangentPair = (kind = 'free') => {
  const sk = S.newSketch(), l = S.addLine(sk, [0, 0], [30, 0]), a = S.addArc(sk, [30, 10], [30, 0], [40, 10]);
  const arc = S.byId(sk, a.id);
  S.addConstraint(sk, 'coincident', [l.p2, arc.s]);
  S.addConstraint(sk, 'tangent', [l.id, a.id]);
  if (kind === 'held') S.addConstraint(sk, 'horizontal', [l.id]), S.addConstraint(sk, 'fix', [l.p1]);
  assert.ok(solveSketch(sk).ok);
  return { sk, l, a: arc };
};
const agree = (sk, x, px, y, py) => { const u = BD.leaving(sk, S.byId(sk, x), px), v = BD.leaving(sk, S.byId(sk, y), py); near(u[0] * v[1] - u[1] * v[0], 0, 1e-9); assert.ok(u[0] * v[0] + u[1] * v[1] < -0.999999, 'flipped'); };
const bulge = (sk, id, by) => {   // the arc's middle moved `by` further out
  const a = S.arcAngles(sk, S.byId(sk, id)), m = a.a0 + a.sweep / 2;
  return [a.c[0] + (a.r + by) * Math.cos(m), a.c[1] + (a.r + by) * Math.sin(m)];
};

test('bend an arc tangent to a free line: the line turns, the join stays smooth and put', () => {
  const { sk, l, a } = tangentPair();
  const through = bulge(sk, a.id, 3), p = BD.bendPlan(sk, a.id, through);
  assert.ok(p.ok && p.held === undefined, p.why || p.held);
  agree(p.sk, a.id, a.s, l.id, l.p2);
  near(S.pointXY(p.sk, l.p2)[0], 30, 1e-12); near(S.pointXY(p.sk, l.p2)[1], 0, 1e-12);
  near(S.pointXY(p.sk, a.e)[0], 40, 1e-12);
  assert.ok(onArc(p.sk, a.id, through));
  assert.ok(Math.abs(S.pointXY(p.sk, l.p1)[1]) > 1, 'the line turned');
  assert.ok(solveSketch(p.sk).ok);
});

test('with the line held the arc stays and the holding relation is named', () => {
  const { sk, a } = tangentPair('held');
  const p = BD.bendPlan(sk, a.id, bulge(sk, a.id, 3));
  assert.ok(!p.ok, 'moved');
  assert.match(p.why, /bend\.stopped$|Horizontal/);   // without the language file the key is what comes back
});

test('a line held only in length turns all the way', () => {
  const { sk, l, a } = tangentPair();
  S.addConstraint(sk, 'distance', [l.id]);
  const p = BD.bendPlan(sk, a.id, bulge(sk, a.id, 3));
  assert.ok(p.ok && p.held === undefined, p.why);
  near(Math.hypot(...[0, 1].map((k) => S.pointXY(p.sk, l.p1)[k] - S.pointXY(p.sk, l.p2)[k])), 30, 1e-9);
  agree(p.sk, a.id, a.s, l.id, l.p2);
});

test('as far as the relations allow, then stop', () => {
  const { sk, l, a } = tangentPair();
  const c = S.addCircle(sk, [0, 3], 3);   // the line's far end may only be on this circle
  S.addConstraint(sk, 'coincident', [l.p1, c.id]); S.addConstraint(sk, 'fix', [c.id]);
  assert.ok(solveSketch(sk).ok);
  const p = BD.bendPlan(sk, a.id, bulge(sk, a.id, 6));
  assert.ok(p.ok && p.held !== undefined, JSON.stringify([p.ok, p.why, p.held]));
  agree(p.sk, a.id, a.s, l.id, l.p2);
});

test('a corner stays a corner', () => {
  const sk = S.newSketch(), l = S.addLine(sk, [0, 0], [30, 0]), l2 = S.addLine(sk, [30, 0], [30, 20]);
  S.addConstraint(sk, 'coincident', [l.p2, l2.p1]);
  const p = BD.bendPlan(sk, l2.id, [34, 10]);
  assert.ok(p.ok && p.joins === 0, p.why);
  assert.equal(JSON.stringify([S.byId(p.sk, l.id), S.pointXY(p.sk, l.p1)]), JSON.stringify([S.byId(sk, l.id), [0, 0]]));
});

test('an arc between two tangent lines, and a line tangent to two arcs', () => {
  const { sk, l, a } = tangentPair();
  const up = S.addLine(sk, [40, 10], [40, 30]);
  S.addConstraint(sk, 'coincident', [a.e, up.p1]); S.addConstraint(sk, 'tangent', [a.id, up.id]);
  assert.ok(solveSketch(sk).ok);
  for (const by of [2, -1]) {
    const p = BD.bendPlan(sk, a.id, bulge(sk, a.id, by));
    assert.ok(p.ok && p.held === undefined, p.why);
    agree(p.sk, a.id, a.s, l.id, l.p2); agree(p.sk, a.id, a.e, up.id, up.p1);
  }
  const k = S.newSketch(), a1 = S.addArc(k, [0, 10], [-10, 10], [0, 0]), mid = S.addLine(k, [0, 0], [20, 0]), a2 = S.addArc(k, [20, 10], [20, 0], [30, 10]);
  S.addConstraint(k, 'coincident', [S.byId(k, a1.id).e, mid.p1]); S.addConstraint(k, 'coincident', [mid.p2, S.byId(k, a2.id).s]);
  S.addConstraint(k, 'tangent', [a1.id, mid.id]); S.addConstraint(k, 'tangent', [mid.id, a2.id]);
  assert.ok(solveSketch(k).ok);
  const q = BD.bendPlan(k, mid.id, [10, -2]);
  assert.ok(q.ok && q.held === undefined, q.why);
  assert.equal(S.byId(q.sk, mid.id).type, 'arc');
  agree(q.sk, mid.id, mid.p1, a1.id, S.byId(k, a1.id).e); agree(q.sk, mid.id, mid.p2, a2.id, S.byId(k, a2.id).s);
  assert.ok(solveSketch(q.sk).ok);
});

test('a spline joined tangent changes its end direction only', () => {
  const sk = S.newSketch(), s = S.addSpline(sk, [[0, 0], [10, 3], [20, 2], [30, 0]]), a = S.addArc(sk, [30, 10], [30, 0], [40, 10]);
  S.addConstraint(sk, 'coincident', [s.pts[3], S.byId(sk, a.id).s]);
  S.addConstraint(sk, 'tangent', [s.id, a.id]);
  assert.ok(solveSketch(sk).ok);
  const pts = s.pts.map((q) => S.pointXY(sk, q));
  const p = BD.bendPlan(sk, a.id, bulge(sk, a.id, 2));
  assert.ok(p.ok, p.why);
  agree(p.sk, a.id, S.byId(sk, a.id).s, s.id, s.pts[3]);
  s.pts.forEach((q, i) => { near(S.pointXY(p.sk, q)[0], pts[i][0], 1e-9); near(S.pointXY(p.sk, q)[1], pts[i][1], 1e-9); });
});

test('Equal curvature: a control spline follows; a fit spline that cannot says so', () => {
  const make = (kind) => {
    const sk = S.newSketch(), s = S.addSpline(sk, [[0, 0], [8, 0], [18, 0], [30, 0]], { kind }), a = S.addArc(sk, [30, 10], [30, 0], [40, 10]);
    S.addConstraint(sk, 'coincident', [s.pts[3], S.byId(sk, a.id).s]);
    S.addConstraint(sk, 'curvature', [s.id, a.id]);
    return { sk, s, a: S.byId(sk, a.id), ok: solveSketch(sk).ok };
  };
  const k = make('control');
  assert.ok(k.ok);
  const p = BD.bendPlan(k.sk, k.a.id, bulge(k.sk, k.a.id, 1));
  assert.ok(p.ok, p.why);
  agree(p.sk, k.a.id, k.a.s, k.s.id, k.s.pts[3]);
  assert.ok(solveSketch(p.sk).ok);
  assert.deepEqual(S.pointXY(p.sk, k.s.pts[0]), S.pointXY(k.sk, k.s.pts[0]));
  const f = make('fit');
  if (f.ok) { const q = BD.bendPlan(f.sk, f.a.id, bulge(f.sk, f.a.id, 1)); assert.ok(q.ok ? solveSketch(q.sk).ok : q.why, 'neither solved nor explained'); }
});

// ---- MW.1441: splines, ellipses, free curves
const six = [[0, 0], [10, 6], [20, -4], [30, 5], [40, -3], [50, 0]];
for (const kind of ['fit', 'control']) test(kind + ' spline: passes the pointer, ends and first and last inner points hold', () => {
  const sk = S.newSketch(), s = S.addSpline(sk, six, { kind });
  const c = S.splineCurve(sk, S.byId(sk, s.id)), dom = SP.domain(c), mid = SP.pointAt(c, (dom[0] + dom[1]) / 2);
  const to = [mid[0], mid[1] + 4], p = BD.bendPlan(sk, s.id, to, { press: mid });
  assert.ok(p.ok && p.held === undefined, p.why);
  assert.ok(BD.offCurve(p.sk, s.id, to) < 0.01, 'off ' + BD.offCurve(p.sk, s.id, to));
  for (const i of [0, 1, 4, 5]) assert.deepEqual(S.pointXY(p.sk, s.pts[i]), six[i]);
});

test('closed and short splines, a fixed one refused, a relation obeyed', () => {
  const sk = S.newSketch(), s = S.addSpline(sk, [[0, 0], [10, 0], [10, 10], [0, 10]], { closed: true });
  const c = S.splineCurve(sk, S.byId(sk, s.id)), at = SP.pointAt(c, SP.domain(c)[0] + 5);
  const p = BD.bendPlan(sk, s.id, [at[0], at[1] - 3], { press: at });
  assert.ok(p.ok && BD.offCurve(p.sk, s.id, [at[0], at[1] - 3]) < 0.01, p.why);
  const k = S.newSketch(), two = S.addSpline(k, [[0, 0], [10, 0]]);
  assert.ok(!BD.bendPlan(k, two.id, [5, 3], { press: [5, 0] }).ok);
  S.addConstraint(sk, 'fix', [s.id]);
  assert.ok(!BD.bendPlan(sk, s.id, [5, -6], { press: at }).ok);
  const j = S.newSketch(), t = S.addSpline(j, six), l = S.addLine(j, [20, -4], [20, -30]);
  S.addConstraint(j, 'coincident', [l.p1, t.pts[2]]);
  const cj = S.splineCurve(j, S.byId(j, t.id)), m = SP.pointAt(cj, (SP.domain(cj)[0] + SP.domain(cj)[1]) / 2);
  const q = BD.bendPlan(j, t.id, [m[0], m[1] + 4], { press: m });
  assert.ok(q.ok, q.why);
  assert.deepEqual(S.pointXY(q.sk, l.p1), S.pointXY(q.sk, t.pts[2]));
  assert.deepEqual(S.pointXY(q.sk, l.p2), [20, -30]);
});

test('ellipse: the nearer axis changes, center and the other radius kept', () => {
  const sk = S.newSketch(), e = S.addEllipse(sk, [0, 0], [20, 0], 8);
  const p = BD.bendPlan(sk, e.id, [2, 12], { press: [2, 7.96] });
  assert.ok(p.ok, p.why);
  const el = S.ellipseOf(p.sk, S.byId(p.sk, e.id));
  near(el.a, 20, 1e-12); near(el.b, 12 / Math.sqrt(1 - 0.01), 1e-9); near(el.c[0], 0); near(el.c[1], 0);
  const q = BD.bendPlan(sk, e.id, [25, 1], { press: [19.9, 0.8] });
  assert.ok(q.ok, q.why);
  near(S.ellipseOf(q.sk, S.byId(q.sk, e.id)).b, 8, 1e-12);
  assert.ok(!BD.bendPlan(sk, e.id, [40, 12], { press: [2, 7.96] }).ok);
});

test('part of an ellipse keeps both ends', () => {
  const sk = S.newSketch(), e = S.addEllipse(sk, [0, 0], [20, 0], 8, { s: [20, 0], e: [-20, 0] });
  const p = BD.bendPlan(sk, e.id, [0, 12], { press: [0, 8] });
  assert.ok(p.ok, p.why);
  const got = S.byId(p.sk, e.id), el = S.ellipseOf(p.sk, got);
  near(el.a, 20, 1e-9); assert.deepEqual(S.pointXY(p.sk, got.s), S.pointXY(sk, e.s)); assert.deepEqual(S.pointXY(p.sk, got.e), S.pointXY(sk, e.e));
  near(CV.ellipseResidual(el, [0, 12]), 0, 1e-7); near(CV.ellipseResidual(el, [20, 0]), 0, 1e-7);
  assert.ok(solveSketch(p.sk).ok);
  // a shorter part: the ends are not the ends of the kept axis, so the center moves
  const k = S.newSketch(), f = S.addEllipse(k, [0, 0], [20, 0], 8, { s: [17.320508, 4], e: [-17.320508, 4] });
  const ends = [S.byId(k, f.id).s, S.byId(k, f.id).e].map((q) => S.pointXY(k, q));
  const u = BD.bendPlan(k, f.id, [0, 10], { press: [0, 8] });
  assert.ok(u.ok, u.why);
  const now = S.ellipseOf(u.sk, S.byId(u.sk, f.id));
  near(now.a, 20, 1e-9); assert.ok(Math.abs(now.c[1]) > 0.1, 'center stayed'); near(now.c[0], 0, 1e-7);
  for (const q of [...ends, [0, 10]]) near(CV.ellipseResidual(now, q), 0, 1e-7);
});

test('Alt+Shift: a line becomes a free curve; what a spline cannot carry is dropped, a dimension refuses', () => {
  const sk = S.newSketch(), a = S.addLine(sk, [0, -10], [0, 0]), l = S.addLine(sk, [0, 0], [20, 0]), b = S.addLine(sk, [20, 0], [20, -10]);
  S.addConstraint(sk, 'coincident', [a.p2, l.p1]); S.addConstraint(sk, 'coincident', [l.p2, b.p1]);
  S.addConstraint(sk, 'horizontal', [l.id]); S.addConstraint(sk, 'equal', [a.id, b.id]);
  const p = BD.bendPlan(sk, l.id, [10, 5], { free: true });
  assert.ok(p.ok, p.why);
  const s = S.byId(p.sk, l.id);
  assert.equal(s.type, 'spline'); assert.equal(s.pts.length, 3); assert.equal(p.dropped.length, 1);
  assert.ok(BD.offCurve(p.sk, l.id, [10, 5]) < 1e-9);
  assert.ok(p.sk.constraints.filter((c) => c.type === 'coincident').length === 2 && solveSketch(p.sk).ok);
  S.addConstraint(sk, 'distance', [l.id]);
  const q = BD.bendPlan(sk, l.id, [10, 5], { free: true });
  assert.ok(!q.ok); assert.match(q.why, /dimension|Distance|20/);
});

test('a free curve keeps a tangent join and a fixed line keeps its ends', () => {
  const { sk, l, a } = tangentPair();
  const p = BD.bendPlan(sk, l.id, [15, 4], { free: true });
  assert.ok(p.ok, p.why);
  agree(p.sk, l.id, l.p2, a.id, a.s);
  const k = S.newSketch(), m = S.addLine(k, [0, 0], [20, 0]);
  S.addConstraint(k, 'fix', [m.id]);
  const q = BD.bendPlan(k, m.id, [10, 4], { free: true });
  assert.ok(q.ok, q.why);
  assert.equal(q.sk.constraints.filter((c) => c.type === 'fix').length, 2);
});

console.log(n + ' passed');
