#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-step-sketch.mjs — the loose curves of a STEP file as sketch curves (step/read.js { curves: true }, step-sketch.js,
 * sketch-svg.js addSvg). The files are written by step-sketch-fixture.mjs.
 *   node tools/partcraft-test/test-step-sketch.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { plate, splines, writer } from './step-sketch-fixture.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const { readStep } = await import(DEV + 'step/read.js');
const ST = await import(DEV + 'step-sketch.js');
const SV = await import(DEV + 'sketch-svg.js');
const S = await import(DEV + 'sketch.js');
const SP = await import(DEV + 'sketch-spline.js');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const enc = (s) => new TextEncoder().encode(s);
const read = (s) => readStep(enc(s), { curves: true });
const insert = (text, at = [0, 0]) => {
  const r = read(text);
  const plane = ST.planeOf(r.curves), data = ST.toSketch(r.curves, plane), sk = S.newSketch();
  const made = SV.addSvg(sk, data, at);
  return { r, plane, data, sk, made };
};
const of = (sk, type) => sk.entities.filter((e) => e.type === type);
const radii = (sk) => of(sk, 'arc').map((e) => S.arcAngles(sk, e).r);

const checkPlate = (name, text, extra = {}) => {
  const x = insert(text);
  ok(of(x.sk, 'line').length === 4 && of(x.sk, 'arc').length === 4 && of(x.sk, 'circle').length === 1, `${name}: 4 lines, 4 arcs, 1 circle (got ${JSON.stringify(x.made.made)})`);
  ok(radii(x.sk).every((r) => near(r, 5, 1e-9)) && near(of(x.sk, 'circle')[0]?.r, 5), `${name}: radii 5 (${radii(x.sk)})`);
  ok(x.made.loops === 2, `${name}: 2 closed loops (${x.made.loops})`);
  if (!extra.turned) ok(near(x.data.size.w, 60) && near(x.data.size.h, 40), `${name}: 60 x 40 (${x.data.size.w} x ${x.data.size.h})`);
  ok(x.plane.outside === (extra.outside || 0), `${name}: outside ${x.plane.outside}`);
  // every arc sweeps a quarter turn, counter-clockwise from s to e
  const sweeps = of(x.sk, 'arc').map((e) => S.arcAngles(x.sk, e).sweep);
  ok(sweeps.every((d) => near(d, Math.PI / 2, 1e-9)), `${name}: quarter arcs ${sweeps}`);
  return x;
};

console.log('== 1. plate outline and circle');
const p1 = checkPlate('radians', plate());
ok(near(p1.data.anchor[0], 5) && near(p1.data.anchor[1], 0), 'anchor is the first curve\'s start ' + p1.data.anchor);
// placed at the click: the first curve's start lands there
{ const x = insert(plate(), [100, 200]); const l = of(x.sk, 'line')[0], a = S.pointXY(x.sk, l.p1); ok(near(a[0], 100) && near(a[1], 200), 'placed: first start at the click ' + a); }
checkPlate('degrees', plate({ degrees: true }));
checkPlate('inches', plate({ inch: true }));

console.log('== 2. tilted plane');
{
  // turned 30° about X, then 40° about Z, then moved
  const rx = (p, a) => [p[0], p[1] * Math.cos(a) - p[2] * Math.sin(a), p[1] * Math.sin(a) + p[2] * Math.cos(a)];
  const rz = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
  const rot = (p) => rz(rx(p, Math.PI / 6), 0.7);
  const x = checkPlate('tilted', plate({ map: (p) => rot(p).map((v, i) => v + [11, -7, 23][i]), z: rot([0, 0, 1]), x: rot([1, 0, 0]) }), { turned: true });
  ok(Math.abs(x.plane.n[2] - Math.cos(Math.PI / 6)) < 1e-9, 'the normal is the file\'s ' + x.plane.n);
  const lens = of(x.sk, 'line').map((e) => { const a = S.pointXY(x.sk, e.p1), b = S.pointXY(x.sk, e.p2); return Math.hypot(b[0] - a[0], b[1] - a[1]); }).sort((a, b) => a - b);
  ok(near(lens[0], 30, 1e-8) && near(lens[1], 30, 1e-8) && near(lens[2], 50, 1e-8) && near(lens[3], 50, 1e-8), 'sizes unchanged ' + lens);
  // a vertical plane (XZ)
  checkPlate('upright', plate({ map: (p) => [p[0], 0, p[1]], z: [0, -1, 0], x: [1, 0, 0] }));
}

console.log('== 3. two planes');
{
  const x = checkPlate('two planes', plate({ extra: (w) => [w.line([0, 0, 10], [10, 0, 10]), w.line([10, 0, 10], [10, 10, 10]), w.circle([0, 0, 30], 2, [1, 0, 0], [0, 1, 0])] }), { outside: 3 });
  ok(x.data.outside === 3, 'counted as outside');
}

console.log('== 4. splines and an ellipse');
{
  const x = insert(splines());
  const sp = of(x.sk, 'spline');
  ok(x.r.curves.map((c) => c.type).join() === 'spline,spline,spline,ellipse', 'read ' + x.r.curves.map((c) => c.type));
  ok(sp.length === 3 + 4, 'three splines and the ellipse in four pieces (' + sp.length + ')');
  // placed at (0, 0) with the first start at the file's origin, so sketch coordinates are the file's
  const curveOf = (e) => S.splineCurve(x.sk, e);
  const dist = (c, q) => { const u = SP.closestParam(c, q), p = SP.pointAt(c, u); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  // against the reader's own evaluator (another implementation): every sample of the file's curve lies on the sketch's
  const G = await import(DEV + 'step/geom.js');
  for (const [i, q] of x.r.curves.slice(0, 3).entries()) {
    const c = G.bsplineCurve(q.deg, q.poles, q.knots, q.w);
    let worst = 0;
    for (let k = 0; k <= 50; k++) { const p = c.at(q.t0 + (q.t1 - q.t0) * k / 50); worst = Math.max(worst, dist(curveOf(sp[i]), [p[0], p[1]])); }
    ok(worst < 1e-6, `spline ${i + 1} lies on the file's curve (${worst})`);
  }
  ok(sp[0].pts.length === 5 && !sp[0].w && sp[0].knots, 'first: 5 poles, its own knots');
  ok(sp[1].pts.length === 3 && sp[1].deg === 2 && sp[1].w && near(sp[1].w[1] / sp[1].w[0], 0.5), 'second: degree 2, weights 1, 0.5, 1');
  ok(sp[2].pts.length === 4 && sp[2].deg === 2, 'the unclamped one: 4 poles, degree 2');
  let worst = 0;
  const c = Math.SQRT1_2;
  for (const e of sp.slice(3)) for (const p of SP.tessellate(curveOf(e), 16)) { const d = [p[0] - 60, p[1] - 20]; worst = Math.max(worst, Math.abs(Math.hypot((d[0] * c + d[1] * c) / 12, (-d[0] * c + d[1] * c) / 6) - 1)); }
  ok(worst < 1e-9, 'the ellipse is exact ' + worst);
}

console.log('== 5. polyline, edge wireframe, open ends, unknown kinds');
{
  const w = writer();
  const p = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]].map((q) => w.pt(q));
  const r = read(w.file([w.add(`POLYLINE('',(${p.join(',')}))`), w.add(`CLOTHOID('',$,1.)`)]));
  ok(r.curves.length === 3 && r.curves.every((q) => q.type === 'line'), 'a polyline is three lines');
  ok(r.notes.some((n) => n.key === 'step.note.loose_curve' && n.vars.type === 'CLOTHOID'), 'an unknown kind is noted ' + JSON.stringify(r.notes));
}
{
  const w = writer();
  const v = (q) => w.add(`VERTEX_POINT('',${w.pt(q)})`);
  const a = v([5, 0, 0]), b = v([-5, 0, 0]);
  const c = w.circle([0, 0, 0], 5);
  const e1 = w.add(`EDGE_CURVE('',${a},${b},${c},.T.)`), e2 = w.add(`EDGE_CURVE('',${a},${b},${w.add(`LINE('',${w.pt([5, 0, 0])},${w.add(`VECTOR('',${w.dir([-1, 0, 0])},1.)`)})`)},.T.)`);
  const set = w.add(`CONNECTED_EDGE_SET('',(${e1},${e2}))`);
  const text = w.file([]).replace(/#\d+=GEOMETRIC_CURVE_SET[^\n]*\n/, '').replace('ENDSEC;\nEND-', `#900=EDGE_BASED_WIREFRAME_MODEL('',(${set}));\nENDSEC;\nEND-`);
  const x = insert(text);
  ok(of(x.sk, 'arc').length === 1 && of(x.sk, 'line').length === 1 && x.made.loops === 1, 'edge wireframe: a half disc, one loop ' + JSON.stringify(x.made));
  ok(near(x.data.size.w, 10) && near(x.data.size.h, 5), 'the upper half (same sense) ' + JSON.stringify(x.data.size));
}

console.log('== 5b. a trimmed spline, and surfaces in a geometric set');
{
  const w = writer();
  const P = [[0, 0, 0], [10, 20, 0], [20, -5, 0], [30, 10, 0], [40, 0, 0]];
  const b = w.add(`B_SPLINE_CURVE_WITH_KNOTS('',3,(${P.map((p) => w.pt(p)).join(',')}),.UNSPECIFIED.,.F.,.F.,(4,1,4),(0.,0.3,1.),.UNSPECIFIED.)`);
  const tc = w.add(`TRIMMED_CURVE('',${b},(PARAMETER_VALUE(0.2)),(PARAMETER_VALUE(0.8)),.T.,.PARAMETER.)`);
  const plane = w.add(`PLANE('',${w.axis([0, 0, 0])})`);
  const x = insert(w.file([tc, plane]));
  ok(!x.r.notes.some((n) => n.key === 'step.note.loose_curve'), 'a surface in the set is not reported as a curve ' + JSON.stringify(x.r.notes));
  const whole = SP.controlCurve(P.map((p) => [p[0], p[1]]), { knots: [0, 0, 0, 0, 0.3, 1, 1, 1, 1] });
  const e = of(x.sk, 'spline')[0], c = S.splineCurve(x.sk, e);
  const from = SP.pointAt(whole, 0.2);
  let worst = 0;
  for (const p of SP.tessellate(c, 16)) { const q = [p[0] + from[0], p[1] + from[1]];; const u = SP.closestParam(whole, q), r = SP.pointAt(whole, u); worst = Math.max(worst, Math.hypot(r[0] - q[0], r[1] - q[1])); }
  ok(of(x.sk, 'spline').length === 1 && worst < 1e-6, 'the trimmed piece lies on the whole curve ' + worst);
  const end = S.pointXY(x.sk, e.pts[e.pts.length - 1]), want = SP.pointAt(whole, 0.8);
  ok(near(end[0] + from[0], want[0], 1e-9) && near(end[1] + from[1], want[1], 1e-9), 'and ends at the trim');
}

console.log('== 6. refusals');
{
  const solid = read(writer().file([], { solidsOnly: true }));
  ok(solid.curves.length === 0 && solid.counts.solids === 1, 'solids and no loose curve: counted, not an error');
  const empty = read(writer().file([]));
  ok(empty.curves.length === 0 && empty.counts.solids === 0, 'nothing at all reads as nothing');
  let code = '';
  try { read('hello'); } catch (e) { code = e.code; }
  ok(code === 'step.err.not_step', 'not a STEP file: ' + code);
  // the reader without the option is as before
  let none = '';
  try { readStep(enc(plate())); } catch (e) { none = e.code; }
  ok(none === 'step.err.no_solids', 'without { curves } a curve file is refused as before: ' + none);
}

console.log('== 7. extrude, save and reopen');
{
  const P = await import(DEV + 'part.js'), K = await import(DEV + 'kernel.js');
  const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
  const M = await Module(); M.setup();
  const x = insert(plate());
  const part = P.newPart('plate');
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: x.sk });
  P.addFeature(part, 'extrude', { sketch: s1.id, depth: 5 });
  const b = K.regenerate(part, M);
  ok(b.stats && near(b.stats.volume, 11500, 1e-6 * 11500), 'plate with a hole: volume ' + b.stats?.volume + ' (exact 11500)');
  const sp = insert(splines());
  const q = P.newPart('s');
  P.addFeature(q, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sp.sk });
  const again = P.readPart(JSON.parse(P.toJSON(q)));
  const got = (again.part || again).features[0].sketch.entities.filter((e) => e.type === 'spline');
  ok(JSON.stringify(got) === JSON.stringify(of(sp.sk, 'spline')), 'splines (poles, degree, weights, knots) survive save and reopen');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
