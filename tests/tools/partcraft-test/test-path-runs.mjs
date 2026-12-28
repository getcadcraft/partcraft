#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-path-runs.mjs — MW.1571: the runs of sketch curves a click means (path-runs.js) and the path items they make.
 *   node tools/partcraft-test/test-path-runs.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = pathToFileURL(path.join(HERE, '../../public_html/assets/apps/partcraft/dev/')).href;
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' ' + JSON.stringify(a));

await import('./fixtures.mjs');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL('lang/en.json', DEV), 'utf8')) });
const S = await import(DEV + 'sketch.js'), S3 = await import(DEV + 'sketch3d.js'), R = await import(DEV + 'path-runs.js');

console.log('== a line, a tangent arc, a tangent line, a corner, two lines and a circle');
const sk = S.newSketch();
const l1 = S.addLine(sk, [0, 0], [40, 0]);
const a1 = S.addArc(sk, [40, 10], l1.p2, [50, 10]);
const l2 = S.addLine(sk, a1.e, [50, 40]);
const l3 = S.addLine(sk, l2.p2, [80, 40]);
const l4 = S.addLine(sk, l3.p2, [80, 70]);
const ci = S.addCircle(sk, [120, 0], 5);
const path3 = [l1.id, a1.id, l2.id], all5 = [...path3, l3.id, l4.id];
eq(R.tangentRun(sk, l1.id).ids, path3, 'the tangent run of the first line');
eq(R.tangentRun(sk, a1.id).ids, path3, 'the same run from the arc');
eq(R.tangentRun(sk, l2.id).ids, path3, 'the same run from the third curve, in the same order');
eq(R.tangentRun(sk, l3.id).ids, [l3.id], 'a line between two corners stands alone');
eq(R.wholeChain(sk, l1.id).ids, all5, 'the whole chain goes past the corners, without the circle');
eq(R.tangentRun(sk, ci.id), { ids: [ci.id], closed: true, branch: [] }, 'a circle is its own closed run');

console.log('== the 2 degree limit');
for (const [deg, n] of [[1.9, 2], [2.1, 1]]) {
  const k = S.newSketch(), a = S.addLine(k, [0, 0], [10, 0]), r = deg * Math.PI / 180;
  S.addLine(k, a.p2, [10 + 10 * Math.cos(r), 10 * Math.sin(r)]);
  ok(R.tangentRun(k, a.id).ids.length === n, `a turn of ${deg} degrees gives ${n}`);
}

console.log('== a branch, a closed run, construction apart');
{
  const k = S.newSketch(), a = S.addLine(k, [0, 0], [10, 0]), b = S.addLine(k, a.p2, [20, 0]);
  S.addLine(k, a.p2, [10, 10]);
  const w = R.wholeChain(k, a.id);
  eq(w.ids, [a.id], 'three ends at a point stop the chain');
  eq(w.branch, [[10, 0]], 'and the point is reported');
  eq(R.tangentRun(k, b.id).ids, [b.id], 'the tangent run stops there too');
  const c = S.newSketch(), s = S.addLine(c, [0, 0], [10, 0]), t1 = S.addArc(c, [10, 5], s.p2, [10, 10]), u = S.addLine(c, t1.e, [0, 10]);
  S.addArc(c, [0, 5], u.p2, s.p1);
  const run = R.tangentRun(c, s.id);
  ok(run.closed && run.ids.length === 4 && new Set(run.ids).size === 4, 'a closed run comes back once round');
  const d = S.newSketch(), m = S.addLine(d, [0, 0], [10, 0]), n = S.addLine(d, m.p2, [20, 0], { construction: true });
  eq(R.wholeChain(d, m.id).ids, [m.id], 'construction curves are kept apart');
  eq(R.wholeChain(d, n.id).ids, [n.id], 'and the other way round');
}

console.log('== a spline tangent to a line, by the true end tangent');
{
  const k = S.newSketch(), a = S.addLine(k, [0, 0], [10, 0]);
  const b = S.addSpline(k, [a.p2, [20, 0], [30, 10], [30, 20]], { kind: 'control' });
  eq(R.tangentRun(k, a.id).ids, [a.id, b.id], 'the spline starting along the line');
}

console.log('== a 3D sketch: a line, an arc and a spline');
{
  const k = S3.newSketch3d(), P = (x, y, z) => S3.addPoint(k, [x, y, z]);
  const p0 = P(0, 0, 0), p1 = P(40, 0, 0), c = P(40, 10, 0), p2 = P(50, 10, 0);
  const line = S3.addLine(k, p0, p1), arc = S3.addArc(k, c, p1, p2, [0, 0, 1]);
  const spl = S3.addSpline(k, [p2, P(50, 25, 0), P(50, 40, 10), P(50, 50, 30)]);
  const corner = S3.addLine(k, k.splines[0].pts[3], P(90, 50, 30));
  eq(R.tangentRun(k, line).ids, [line, arc, spl], 'the tangent run in space');
  eq(R.wholeChain(k, arc).ids, [line, arc, spl, corner], 'the whole chain in space');
  ok(R.polylines3d(k).length === 4 && R.polylines3d(k).every((q) => q.pts.length >= 2), 'every curve has a polyline for the view');
}

console.log('== path items');
{
  let items = R.withCurves([], 'f1', sk, [l2.id, l1.id, a1.id]);
  eq(items, [{ sketch: 'f1', entities: path3 }], 'ids in the order of the run');
  eq(R.picked(items, 'f1', sk), { there: true, whole: false, ids: path3, total: 6, gone: 0 }, '3 of 6');
  items = R.withCurves(items, 'f1', sk, [l3.id, l4.id, ci.id]);
  eq(items, [{ sketch: 'f1' }], 'all curves is the whole sketch');
  items = R.withCurves(items, 'f1', sk, [], [ci.id]);
  eq(items, [{ sketch: 'f1', entities: all5 }], 'taking one out of the whole sketch lists the rest');
  eq(R.withCurves(items, 'f1', sk, [], all5), [], 'none left: no item, never an empty list');
  eq(R.withCurves([{ edge: 1 }, { sketch: 'f1', entities: [l1.id] }, { sketch: 'f2' }], 'f1', sk, [a1.id]), [{ edge: 1 }, { sketch: 'f1', entities: [l1.id, a1.id] }, { sketch: 'f2' }], 'the other items stay where they are');
  eq(R.withCurves([{ sketch: 'f1', entities: [l1.id] }, { sketch: 'f1', entities: [a1.id] }], 'f1', sk, [l2.id]), [{ sketch: 'f1', entities: path3 }], 'two items of one sketch are merged');
  eq(R.picked([{ sketch: 'f1', entities: [l1.id, 'l999'] }], 'f1', sk).gone, 1, 'a deleted curve is counted');
  const D = R.describe(sk), of = (ids) => D.filter((c) => ids.includes(c.id));
  eq(R.checkPath(of(path3)), { branch: null, parts: 1, gap: null }, 'one path');
  eq(R.checkPath(of([l1.id, l4.id])).parts, 2, 'a gap');
  eq(R.checkPath(of([l1.id, l2.id])).gap, [[40, 0], [50, 10]], 'and where it is');
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
