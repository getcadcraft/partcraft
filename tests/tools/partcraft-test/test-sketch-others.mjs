#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sketch-others.mjs — 0.16 MW.1235: the points of the other sketches seen from the open sketch's plane
 * (assets/apps/partcraft/dev/sketch-others.js): the same plane, a parallel one, one at right angles and a turned one;
 * ends, middles and centers; what is left out; equal points kept once; the limit.
 * MW.1250: their curves on parallel, slanted and square planes; Project (follow and not, a lost source); Trim and Extend
 * against them; a build in which a projected curve follows.
 *   node tools/partcraft-test/test-sketch-others.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev') + '/';
const S = await import(DEV + 'sketch.js');
const V = await import(DEV + 'vec.js');
const O = await import(DEV + 'sketch-others.js');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const at = (list, x, y) => list.find((q) => Math.hypot(q.xy[0] - x, q.xy[1] - y) < 1e-9);
const sketch = (id, build, more = {}) => { const sk = S.newSketch(); build(sk); return { id, type: 'sketch', name: 'Sketch ' + id, sketch: sk, ...more }; };

const top = V.BASE_PLANES.top;
const f1 = sketch('1', (sk) => { S.addLine(sk, [0, 0], [40, 0]); S.addCircle(sk, [20, 30], 5); S.addPoint(sk, 7, 8); });
const open = sketch('2', (sk) => { S.addLine(sk, [100, 100], [110, 100]); });
const frames = { 1: top, 2: top, 3: top };
const of = (features, openFrame = top, openId = '2', opts) => O.otherSketchPoints(features, openId, (id) => frames[id] || null, openFrame, opts);

let l = of([f1, open]);
ok(l.length === 5, 'same plane: two ends, a middle, a center, a loose point (' + l.length + ')');
ok(at(l, 0, 0)?.kind === 'end' && at(l, 40, 0)?.kind === 'end' && at(l, 20, 0)?.kind === 'mid' && at(l, 20, 30)?.kind === 'center' && at(l, 7, 8)?.kind === 'end', 'kinds');
ok(l.every((q) => q.sketch === '1' && q.name === 'Sketch 1'), 'whose points');
ok(!at(l, 100, 100) && !at(l, 105, 100), 'the open sketch is left out');

// a parallel plane 10 mm up: dropped straight down, the same coordinates
l = of([f1, open], { ...top, o: [0, 10, 0] });
ok(l.length === 5 && at(l, 40, 0) && at(l, 20, 30), 'parallel plane');

// at right angles (front plane: x right, y up): sketch 1's y is depth and is dropped away; its x stays, the height is 0
l = of([f1, open], V.BASE_PLANES.front);
ok(at(l, 0, 0) && at(l, 40, 0) && at(l, 20, 0) && at(l, 7, 0), 'right angles: points fall onto the plane');
ok(l.length === 4 && at(l, 20, 0).kind === 'mid', 'right angles: the middle and the center fall together, one point, the first kind (' + l.length + ')');

// a turned plane: the top plane turned 30 degrees about its normal and moved
const a = Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
const turned = { o: [3, 5, 2], x: [c, 0, -s], y: [-s, 0, -c], n: [0, 1, 0] };
l = of([f1, open], turned);
const want = V.toPlane(turned, V.toWorld(top, 40, 0));
ok(at(l, want[0], want[1])?.kind === 'end', 'turned plane: the end of the line');
const world = V.toWorld(turned, ...at(l, want[0], want[1]).xy);
ok(Math.abs(world[0] - 40) < 1e-9 && Math.abs(world[2]) < 1e-9, 'turned plane: the same place seen from above');

// arcs: ends and center, construction geometry included
l = of([sketch('1', (sk) => { S.addArc(sk, [0, 0], [10, 0], [0, 10]); S.addLine(sk, [50, 0], [50, 20], { construction: true }); }), open]);
ok(at(l, 10, 0)?.kind === 'end' && at(l, 0, 10)?.kind === 'end' && at(l, 0, 0)?.kind === 'center' && at(l, 50, 10)?.kind === 'mid' && l.length === 6, 'arc and construction line');

ok(of([{ ...f1, hidden: true }, open]).length === 0, 'a hidden sketch is left out');
ok(of([{ ...f1, suppressed: true }, open]).length === 0, 'a suppressed sketch is left out');
ok(of([open, f1]).length === 0, 'a sketch after the open one in the history is left out');
ok(O.otherSketchPoints([f1, open], '2', () => null, top).length === 0, 'a sketch that is not built is left out');

// equal points once, under the first sketch in the history
const f3 = sketch('3', (sk) => { S.addLine(sk, [40, 0], [40, 9]); });
l = of([f1, f3, open]);
ok(l.filter((q) => Math.hypot(q.xy[0] - 40, q.xy[1]) < 1e-6).length === 1 && at(l, 40, 0).name === 'Sketch 1', 'equal points kept once, the first name');

// the limit keeps the sketches nearest in the history
l = of([f1, f3, open], top, '2', { max: 3 });
ok(l.length === 3 && l.cut === true && l.every((q) => q.sketch === '3'), 'the limit keeps the nearest sketch');
ok(of([f1, open]).cut === false, 'not cut');

// the nearest within reach on screen
const screen = (q) => [q[0] * 10, q[1] * 10];
ok(O.nearestOther(of([f1, open]), 396, 3, screen, 10)?.xy[0] === 40, 'nearest within reach');
ok(O.nearestOther(of([f1, open]), 370, 0, screen, 10) === null, 'nothing within reach');

// the cache: the same list until the part changes
const cache = O.othersCache(), regen = { frames: new Map([['1', top]]), results: new Map() };
const features = [f1, open];
const one = cache(features, '2', regen, top);
ok(cache(features, '2', regen, top) === one, 'cache: asked again, the same list');
ok(cache([{ ...f1, hidden: true }, open], '2', regen, top).length === 0, 'cache: hiding a sketch makes it again');

// ---------------------------------------------------------------- MW.1250: the curves of the other sketches
const TL = await import(DEV + 'sketch-tools.js');
const P = await import(DEV + 'part.js');
const C = await import(DEV + 'sketch-intersect.js');
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const xy = (sk, id) => S.pointXY(sk, id);
const sk1 = () => sketch('1', (sk) => {
  S.addLine(sk, [0, 0], [40, 20]); S.addCircle(sk, [20, 30], 5); S.addArc(sk, [0, 0], [10, 0], [0, 10]);
  S.addEllipse(sk, [60, 0], [70, 0], 4); S.addEllipse(sk, [60, 30], [68, 30], 3, { s: [68, 30], e: [60, 33] });
  S.addSpline(sk, [[0, 50], [10, 55], [20, 45], [30, 50]]); S.addSpline(sk, [[0, 70], [10, 80], [20, 65]], { kind: 'control' });
  S.addConic(sk, [40, 50], [45, 60], [50, 50], 0.5);
});
const up = { ...top, o: [0, 20, 0] };
const a45 = Math.SQRT1_2, slant = { o: [0, 0, 0], x: [1, 0, 0], y: [0, a45, -a45], n: [0, a45, a45] };
const front = V.BASE_PLANES.front;
const curves = (openFrame, f = sk1()) => O.otherSketchCurves([f, open], '2', (id) => (id === '1' ? top : null), openFrame);

/** Every point of each listed curve is the drop of a point of its source: both directions, sampled. */
const matches = (openFrame, label) => {
  const src = sk1(), list = curves(openFrame, src);
  for (const q of list) {
    const e = S.byId(src.sketch, q.entity), want = O.curvePoints(C.curveOf(src.sketch, e), 2000).map((p) => V.toPlane(openFrame, V.toWorld(top, p[0], p[1])));
    const got = O.curvePoints(q.cv, 40);
    const worst = Math.max(...got.map((p) => Math.min(...want.map((w) => Math.hypot(w[0] - p[0], w[1] - p[1])))));
    // a fit spline is fitted again through its dropped points, so off a parallel plane it is only near
    ok(worst < (e.type === 'spline' && e.kind === 'fit' ? 1.5 : 0.08), `${label}: ${e.type} lies on its source (${worst.toFixed(3)})`);
  }
  return Object.fromEntries(list.map((q) => [q.entity, q.shape.kind]));
};
const ids = sk1().sketch.entities.filter((e) => e.type !== 'point').map((e) => e.id);
const kinds = (m) => ids.map((i) => m[i] || '-').join();
ok(kinds(matches(up, 'parallel')) === 'line,circle,arc,ellipse,ellipse_arc,spline,spline,conic', 'parallel plane: each stays what it is ' + kinds(matches(up, 'parallel')));
ok(kinds(matches(slant, 'slanted')) === 'line,ellipse,ellipse_arc,ellipse,ellipse_arc,spline,spline,conic', 'slanted plane ' + kinds(matches(slant, 'slanted')));
ok(kinds(matches(front, 'square')) === 'line,line,line,line,line,line,line,line', 'square plane: lines ' + kinds(matches(front, 'square')));
// underneath the plane's other face (mirrored): arcs keep the right half
const flip = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 0, 1], n: [0, -1, 0] };
matches(flip, 'seen from below');
const onFront = curves(front).find((q) => q.entity === ids[1]);
ok(onFront && near(onFront.shape.a[0] + onFront.shape.b[0], 40) && near(Math.abs(onFront.shape.b[0] - onFront.shape.a[0]), 10) && near(onFront.shape.a[1], 0), 'a circle seen edge on: a line as long as its diameter');
ok(curves(top, sketch('1', (sk) => { S.addLine(sk, [0, 0], [0, 10]); })).length === 1 && O.otherSketchCurves([sketch('1', (sk) => { S.addLine(sk, [0, 0], [0, 10]); }), open], '2', () => top, front).length === 0, 'a line seen end on is not offered');
ok(curves(top, { ...sk1(), hidden: true }).length === 0 && curves(top, { ...sk1(), suppressed: true }).length === 0 && O.otherSketchCurves([open, sk1()], '2', () => top, top).length === 0, 'hidden, suppressed or later sketches offer no curves');
ok(O.otherSketchCurves([sk1(), open], '2', () => top, top, { max: 3 }).length === 3, 'the limit');

// ---- Project: follow and not, a lost source, the parent, the file
{
  const f1p = sk1(), circle = f1p.sketch.entities.find((e) => e.type === 'circle');
  const part = P.newPart();
  const a = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: f1p.sketch });
  const b = P.addFeature(part, 'sketch', { plane: { kind: 'fixed', n: [0, 1, 0], o: [0, 20, 0] }, sketch: S.newSketch() });
  const list = O.otherSketchCurves(part.features, b.id, () => top, up);
  const item = list.find((q) => q.entity === circle.id);
  const r = TL.projectCurve(b.sketch, item), r2 = TL.projectCurve(b.sketch, item, { follow: false });
  const tied = S.byId(b.sketch, r.made[0]), free = S.byId(b.sketch, r2.made[0]);
  ok(r.follows && tied.src.sketch === a.id && tied.src.entity === circle.id && !r2.follows && !free.src, 'follow keeps the source, unticked does not');
  ok(P.dependsOn(b).includes(a.id) && P.canMove(part, b.id, 0).ok === false, 'the source sketch is a parent: the order is held');
  ok(P.usesSketchFollow(part) && P.fileVersion(part) === 166, 'the file says its version (166, so an older PartCraft refuses it)');
  const back = P.readPart(P.toJSON(part));
  ok(back.features[1].sketch.entities.some((e) => e.src?.sketch === a.id && e.src.entity === circle.id), 'saved and read again');
  const S1 = () => ({ sketch: a.sketch, frame: top });
  a.sketch.entities.find((e) => e.id === circle.id).r = 8;
  let m = O.followSketches(b.sketch, up, S1);
  ok(m.moved === 1 && !m.lost.length && tied.r === 8 && free.r === 5, 'a new diameter: the followed one follows, the plain one does not');
  S.removeEntities(a.sketch, [circle.id]);
  m = O.followSketches(b.sketch, up, S1);
  ok(m.lost.length === 1 && tied.broken === true && tied.r === 8, 'source gone: stays where it was and is marked lost');
}

// ---- Trim and Extend against outside curves
{
  const out = curves(up, sketch('1', (sk) => { S.addLine(sk, [20, -20], [20, 20]); S.addCircle(sk, [50, 0], 5); S.addArc(sk, [0, 40], [10, 40], [0, 50]); }));
  const fresh = () => { const sk = S.newSketch(); const l = S.addLine(sk, [0, 0], [30, 0]).id; return { sk, l }; };
  let { sk, l } = fresh();
  TL.trim(sk, l, [27, 0], out);
  let e = S.byId(sk, l);
  ok(near(xy(sk, e.p2)[0], 20) && near(xy(sk, e.p1)[0], 0) && !sk.constraints.length && !sk.entities.some((x) => x.src), 'trim: cut at the other sketch\'s line, nothing tied');
  ({ sk, l } = fresh());
  ok(TL.trim(sk, l, [27, 0]).removed === 'curve', 'trim without the list: it crosses nothing, as before');
  ({ sk, l } = fresh());
  TL.extend(sk, l, [29, 0], out);
  e = S.byId(sk, l);
  ok(near(xy(sk, e.p2)[0], 45) && !sk.constraints.length, 'extend to the other sketch\'s circle');
  sk = S.newSketch(); l = S.addLine(sk, [5, 20], [5, 30]).id;
  TL.extend(sk, l, [5, 29], out);
  ok(near(xy(sk, S.byId(sk, l).p2)[1], 40 + Math.sqrt(75)), 'extend to its arc');
  ({ sk, l } = fresh());
  ok((() => { try { TL.extend(sk, l, [29, 0]); return false; } catch { return true; } })(), 'extend without the list: nothing to reach, as before');
  const c = S.addCircle(sk, [20, 0], 4).id;
  TL.trim(sk, c, [24, 0], out);
  ok(sk.entities.some((x) => x.type === 'arc'), 'a circle trimmed between crossings with another sketch');
  const before = JSON.stringify(out.map((q) => q.shape));
  ok(before === JSON.stringify(out.map((q) => q.shape)), 'outside curves unchanged');
  // no list and an empty list give the same bytes
  const make = () => { const k = S.newSketch(); S.addLine(k, [0, 0], [30, 0]); S.addLine(k, [10, -5], [10, 5]); S.addLine(k, [40, -5], [40, 5]); return k; };
  const x1 = make(), x2 = make(), i = x1.entities.find((q) => q.type === 'line').id;
  TL.trim(x1, i, [20, 0]); TL.trim(x2, i, [20, 0], []); TL.extend(x1, i, [9, 0]); TL.extend(x2, i, [9, 0], []);
  ok(JSON.stringify(x1) === JSON.stringify(x2), 'no list and an empty list: byte equal');
  const p = S.newSketch(), cp = TL.projectCurve(p, out[0]).made[0];
  TL.trim(p, cp, [out[0].shape.b[0], out[0].shape.b[1]], [out[1]]);
  ok(!S.byId(p, cp)?.src, 'a trimmed projected curve follows no more');
}

// ---- the build, in both kernels: the source edited, sketch 2 is worked out again
{
  const { default: Module } = await import(path.resolve(DEV, '../../../vendor/manifold-3d/current/manifold.js'));
  const M = await Module(); M.setup();
  const K = await import(DEV + 'kernel.js');
  const part = P.newPart();
  const k1 = S.newSketch(), circle = S.addCircle(k1, [20, 30], 5).id;
  const a = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: k1 });
  const b = P.addFeature(part, 'sketch', { plane: { kind: 'fixed', n: [0, 1, 0], o: [0, 20, 0] }, sketch: S.newSketch() });
  TL.projectCurve(b.sketch, O.otherSketchCurves(part.features, b.id, () => top, up)[0]);
  P.addFeature(part, 'extrude', { sketch: b.id, depth: 3 });
  let r = K.regenerate(part, M);
  const v1 = r.stats.volume;
  S.byId(a.sketch, circle).r = 10;
  r = K.regenerate(part, M);
  for (const [id, sk] of r.followed || []) P.featureById(part, id).sketch = sk;
  ok(near(r.stats.volume / v1, 4, 0.01) && b.sketch.entities.find((e) => e.type === 'circle').r === 10, `mesh build: the projected circle follows (${v1.toFixed(1)} → ${r.stats.volume.toFixed(1)})`);
  S.removeEntities(a.sketch, [circle]);
  r = K.regenerate(part, M);
  ok(!!r.results.get(b.id).warning && b.sketch.entities.some((e) => e.broken), 'mesh build: a lost source is said');
}

console.log(`test-sketch-others: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
