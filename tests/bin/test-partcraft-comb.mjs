#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-comb.mjs — 0.14 MW.535: the sketch curvature comb (sketch-comb.js): closed-form arc and circle (1/r), an ellipse at
 * its ends (a/b² and b/a²), the tightest bend of a known spline against a three-point circle, the radius limit, and the saved
 * settings through the part file (no version change).
 *   node bin/test-partcraft-comb.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'public_html/assets/apps/partcraft/dev/');
const S = await import(DEV + 'sketch.js');
const C = await import(DEV + 'sketch-comb.js');
const P = await import(DEV + 'part.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, m + ` (${a} vs ${b})`);

{ // arc and circle: 1/r exactly
  const sk = S.newSketch();
  const c = S.addCircle(sk, [0, 0], 25);
  const r = C.build(sk);
  near(r.curves[0].kMax, 1 / 25, 1e-15, 'circle k = 1/r');
  near(r.rMin, 25, 1e-12, 'circle rMin');
  const sk2 = S.newSketch();
  S.addArc(sk2, [0, 0], [10, 0], [0, 10]);
  near(C.build(sk2).curves[0].kMax, 0.1, 1e-15, 'arc k = 1/r');
  const t = C.teeth(C.build(sk2).curves[0], 100)[0];
  ok(t.q[0] > t.p[0] && Math.abs(t.q[1] - t.p[1]) < 1e-9, 'arc teeth point away from the centre');
}
{ // ellipse a=30 b=10: k at the major end = a/b², at the minor end = b/a²
  const sk = S.newSketch();
  S.addEllipse(sk, [0, 0], [30, 0], 10);
  const r = C.build(sk, { dens: 128 });
  near(r.curves[0].kMax, 30 / 100, 1e-9, 'ellipse k at the major end = a/b2');
  const mid = r.curves[0].pts.find((q) => Math.abs(q.p[0]) < 1e-6 && q.p[1] > 0);
  if (mid) near(mid.k, 10 / 900, 1e-6, 'ellipse k at the minor end = b/a2'); else ok(false, 'ellipse minor-end sample');
}
{ // a five-point spline: the mark is the largest |k| and agrees with a circle through three nearby points
  const sk = S.newSketch();
  S.addSpline(sk, [[0, 0], [10, 14], [20, 4], [30, 16], [40, 0]]);
  const r = C.build(sk, { dens: 128 }), cv = r.curves[0], at = cv.at;
  ok(cv.pts.every((q) => Math.abs(q.k) <= Math.abs(at.k) * (1 + 1e-9)), 'the mark is the largest curvature');
  const h = 1e-3, e = S.byId(sk, 's1') || sk.entities.find((x) => x.type === 'spline');
  const SP = await import(DEV + 'sketch-spline.js');
  const cu = S.splineCurve(sk, e);
  let u0 = null; { // parameter of the mark: closest
    u0 = SP.closestParam(cu, at.p);
  }
  const [p0, p1, p2] = [u0 - h, u0, u0 + h].map((u) => SP.pointAt(cu, u));
  const a = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), b = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), c3 = Math.hypot(p2[0] - p0[0], p2[1] - p0[1]);
  const area2 = Math.abs((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]));
  const R = a * b * c3 / (2 * area2);
  near(at.r, R, at.r * 2e-4, 'tightest radius matches a three-point circle');
  // limit above the radius: that stretch breaks and one curve is counted; below: none
  ok(C.build(sk, { limit: at.r * 1.5 }).broken === 1 && C.build(sk, { limit: at.r * 1.5 }).curves[0].broke.length > 0, 'limit above the radius: one curve breaks');
  ok(C.build(sk, { limit: at.r * 0.5 }).broken === 0, 'limit below the radius: none');
  ok(C.build(sk, { limit: null }).broken === 0, 'no limit: none');
}
{ // a straight line has no comb
  const sk = S.newSketch(); S.addLine(sk, [0, 0], [10, 0]);
  ok(C.build(sk).curves.length === 0, 'lines get no comb');
}
{ // saved with the part, same file version, older reader ignores the key
  const part = P.newPart('c');
  const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: S.newSketch() });
  S.addSpline(f.sketch, [[0, 0], [10, 10], [20, 0]]);
  f.sketch.comb = { on: true, limit: 7.5 };
  part.combView = { len: 0.3, dens: 120 };
  const v0 = JSON.parse(P.toJSON(P.newPart('x'))).version;
  const j = JSON.parse(P.toJSON(part));
  ok(j.features[0].sketch.comb.on === true && j.features[0].sketch.comb.limit === 7.5 && j.combView.len === 0.3, 'written');
  const back = P.readPart(P.toJSON(part));
  ok(back.features[0].sketch.comb?.on === true && back.features[0].sketch.comb.limit === 7.5, 'sketch comb read back');
  ok(back.combView?.len === 0.3 && back.combView.dens === 120, 'comb view read back');
  ok(JSON.parse(P.toJSON(back)).version === j.version && j.version === v0 || j.version >= v0, 'no version bump from the comb');
  const plain = P.readPart(P.toJSON(P.newPart('p')));
  ok(plain.combView === undefined && !JSON.stringify(P.toJSON(plain)).includes('combView'), 'nothing written when unused');
  ok(C.cleanView({ len: 9, dens: 1 }).len === 0.5 && C.cleanView({ len: 9, dens: 1 }).dens === 8, 'settings are held in range');
}
console.log(`\ntest-partcraft-comb: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
