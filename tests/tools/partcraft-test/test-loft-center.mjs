#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-loft-center.mjs — 0.16 MW.1519: a loft whose sections follow a centerline, on the Exact Solids engine. Volumes are
 * worked out from the formulas beside each check (a disc carried round a bend: area × the length of the path of its centre).
 *   node tools/partcraft-test/test-loft-center.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;

await import('./fixtures.mjs');
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const C = await import(DEV + 'loft-center.js');
const S3 = await import(DEV + 'sketch3d.js');
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); await e.ready(); return e; } };

let pass = 0, failed = 0;
const ok = (c, m) => { if (c) pass++; else { failed++; console.log('FAIL ' + m); } };
const near = (a, b, r) => Math.abs(a - b) <= r * Math.abs(b);
const PI = Math.PI;

// ---------------------------------------------------------------- the pure functions
const line = (a, b) => ({ kind: 'line', a, b });
// a quarter circle of radius 80 in the X-Y plane: starts at the origin going up (+Y), ends at (80, 80) going +X
const quarter = { kind: 'arc', a: [0, 0, 0], c: [80, 0, 0], n: [0, 0, -1], r: 80, sweep: PI / 2 };
{
  const path1 = C.centerPath([quarter]);
  ok(near(path1.length, 40 * PI, 1e-9), 'arc length');
  const f = path1.at(path1.length);
  ok(Math.hypot(f.p[0] - 80, f.p[1] - 80) < 1e-9 && Math.abs(f.t[0] - 1) < 1e-9, 'end frame ' + f.p);
  const planes = [{ o: [0, 0, 0], n: [0, 1, 0], c: [0, 0, 0], r: 10, name: 'a' }, { o: [80, 0, 0], n: [1, 0, 0], c: [80, 80, 0], r: 10, name: 'b' }];
  const st = C.centerStations(path1, planes);
  ok(Math.abs(st.at[0]) < 1e-6 && Math.abs(st.at[1] - path1.length) < 1e-6 && !st.reversed, 'stations at the two ends ' + st.at);
  ok(C.centerStations(path1, planes.slice().reverse()).reversed, 'sections listed against the curve walk it backwards');
  let code = '';
  try { C.centerStations(path1, [planes[0], { ...planes[1], c: [80, 200, 0] }]); } catch (e) { code = e.code; }
  ok(code === 'miss', 'miss');
  try { C.centerPath([line([0, 0, 0], [10, 0, 0]), line([10, 0, 0], [10, 10, 0])]); } catch (e) { code = e.code; ok(e.vars.at === '10, 0, 0' && e.vars.angle === 90, 'corner place ' + JSON.stringify(e.vars)); }
  ok(code === 'corner', 'corner');
  const local = C.sectionLocal(N, [N.curve.polyline([[0, 80, 0], [3, 80, 4]])], { p: [0, 80, 0], u: [1, 0, 0], v: [0, 0, 1], t: [0, 1, 0] });
  ok(Math.hypot(local[0].cvs[1][0] - 3, local[0].cvs[1][1] - 4, local[0].cvs[1][2]) < 1e-12, 'local coordinates');
}

// ---------------------------------------------------------------- built parts
const top = { kind: 'base', name: 'top' }, front = { kind: 'base', name: 'front' }, right = { kind: 'base', name: 'right' };
// PartCraft is Y-up: Top faces +Y (x, y drawn there lie along +X, -Z); Front faces +Z (x, y); Right faces +X (x along -Z, y up)
const offset = (part, base, d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [base], d }).id });
const sketchOn = (part, plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }).id; };
const circle = (r, c = [0, 0]) => (s) => S.addCircle(s, c, r);
const square = (a, c = [0, 0]) => (s) => S.addRect(s, [c[0] - a / 2, c[1] - a / 2], [c[0] + a / 2, c[1] + a / 2]);
async function run(label, make) {
  const part = P.newPart('Center');
  const more = make(part);
  const f = P.addFeature(part, 'loft', { ruled: false, op: 'add', ...more });
  let r;
  try { r = await buildExact(part, K, { checkpoints: false }); }
  catch (e) { console.log(label, 'threw', e.stack); failed++; return null; }
  const res = r.results.get(f.id);
  console.log(label, res?.status, res?.message || '', 'V=', r.stats?.volume, 'faces', r.faces?.length, res?.loft ? 'copies ' + res.loft.copies : '');
  return { r, f, res, part, V: r.stats?.volume };
}
// (a) two 20 mm circles, joined by a quarter circle of radius 80 drawn on Front
const ends = (part) => [{ sketch: sketchOn(part, top, circle(10)) }, { sketch: sketchOn(part, offset(part, right, 80), circle(10, [0, 80])) }];
const arcLine = (part) => sketchOn(part, front, (s) => S.addArc(s, [80, 0], [80, 80], [0, 0]));
let x = await run('a bent bar', (p) => ({ sections: ends(p), centerline: [{ sketch: arcLine(p) }] }));
const barV = PI * 100 * 40 * PI;
ok(x && x.res.status === 'ok' && near(x.V, barV, 0.005), `a volume ${x?.V} wanted ${barV}`);
let y = await run('a without', (p) => ({ sections: ends(p) }));
ok(y && y.res.status === 'ok' && Math.abs(y.V - x.V) > 100, 'without the centerline it is a straight slanted bar ' + y?.V);
// the loop in the middle of the bend is a circle of 20 mm square to the arc
if (x?.res.loft) {
  const mid = [80 - 80 * Math.SQRT1_2, 80 * Math.SQRT1_2, 0], t = [Math.SQRT1_2, Math.SQRT1_2, 0];
  const loops = x.res.loft.loops, d = (p) => (p[0] - mid[0]) * t[0] + (p[1] - mid[1]) * t[1] + p[2] * t[2];
  const best = loops.reduce((a, l) => (Math.abs(d(l[0])) < Math.abs(d(a[0])) ? l : a));
  const radii = best.map((p) => Math.hypot(p[0] - (best.reduce((s, q) => s + q[0], 0) / best.length), p[1] - (best.reduce((s, q) => s + q[1], 0) / best.length), p[2]));
  ok(radii.every((r) => Math.abs(r - 10) < 0.05), 'loops are 20 mm circles ' + Math.max(...radii) + ' ' + Math.min(...radii));
}
// the card's 80 away, 60 up: an arc leaving upward that reaches (80, 60), its far section tilted to the curve
x = await run('a2 80 away 60 up', (p) => ({ sections: [{ sketch: sketchOn(p, top, circle(10)) }, { sketch: sketchOn(p, offset(p, right, 80), circle(10, [0, 60])) }], centerline: [{ sketch: sketchOn(p, front, (s) => S.addArc(s, [62.5, 0], [80, 60], [0, 0])) }] }));
ok(x && x.res.status === 'ok' && x.V > 0.9 * PI * 100 * 115, 'a2 ' + x?.res.message);
// (b) a spline centerline through three points
const spline = (part) => sketchOn(part, front, (s) => S.addSpline(s, [[0, 0], [15, 50], [80, 80]]));
x = await run('b spline', (p) => ({ sections: ends(p), centerline: [{ sketch: spline(p) }] }));
ok(x && x.res.status === 'ok' && x.V > barV * 0.8 && x.V < barV * 1.2, 'b ' + x?.res.message);
// (c) line, arc, line: up 30, round a quarter of radius 30, then 30 along +X
const lal = (part) => sketchOn(part, front, (s) => { S.addLine(s, [0, 0], [0, 30]); S.addArc(s, [30, 30], [30, 60], [0, 30]); S.addLine(s, [30, 60], [60, 60]); });
x = await run('c line arc line', (p) => ({ sections: [{ sketch: sketchOn(p, top, circle(10)) }, { sketch: sketchOn(p, offset(p, right, 60), circle(10, [0, 60])) }], centerline: [{ sketch: lal(p) }] }));
const cV = PI * 100 * (60 + 15 * PI);
ok(x && x.res.status === 'ok' && near(x.V, cV, 0.001), `c volume ${x?.V} wanted ${cV}`);
if (x?.res.loft) {
  const straight = x.res.loft.loops.filter((l) => l.every((p) => p[1] <= 30 + 1e-6));
  ok(straight.length >= 2 && straight.every((l) => l.every((p) => Math.abs(Math.hypot(p[0], p[2]) - 10) < 1e-3)), 'c straight where the line is');
}
// (d) a square and a circle along an S-shaped spline, Tangent at the start, on a square boss
const sCurve = (part) => sketchOn(part, front, (s) => S.addSpline(s, [[0, 10], [0, 30], [20, 55], [40, 80], [40, 100]]));
x = await run('d square to circle, S, tangent', (p) => {
  const boss = sketchOn(p, top, square(20));
  P.addFeature(p, 'extrude', { sketch: boss, depth: 10 });
  return { sections: [{ sketch: sketchOn(p, offset(p, top, 10), square(20)) }, { sketch: sketchOn(p, offset(p, top, 100), circle(8, [40, 0])) }], centerline: [{ sketch: sCurve(p) }], startCond: { kind: 'tangent', strength: 1 } };
});
ok(x && x.res.status === 'ok' && x.V > 4000, 'd ' + x?.res.message);
x = await run('d2 square end at the start', (p) => ({ sections: [{ sketch: sketchOn(p, offset(p, top, 10), square(20)) }, { sketch: sketchOn(p, offset(p, top, 100), circle(8, [40, 0])) }], centerline: [{ sketch: sCurve(p) }], startCond: { kind: 'square', strength: 1 } }));
ok(x && x.res.status === 'ok', 'd2 ' + x?.res.message);
// (e) with two guide curves: the bent bar widening from 20 to 30, guided on its outer and inner lines
const big = (part) => [{ sketch: sketchOn(part, top, circle(10)) }, { sketch: sketchOn(part, offset(part, right, 80), circle(15, [0, 80])) }];
const guide = (part, r0, r1) => sketchOn(part, front, (s) => {
  // the point at angle a of the bend, the loop's radius going evenly from r0 to r1 toward the outside (+) or the inside (-)
  const pts = [0, 0.25, 0.5, 0.75, 1].map((k) => { const a = (PI / 2) * k, R = 80 + r0 + (r1 - r0) * k; return [80 - R * Math.cos(a), R * Math.sin(a)]; });
  S.addSpline(s, pts);
});
x = await run('e two guides', (p) => ({ sections: big(p), centerline: [{ sketch: arcLine(p) }], rails: [{ sketch: guide(p, 10, 15) }, { sketch: guide(p, -10, -15) }] }));
ok(x && x.res.status === 'ok' && x.res.gordon && x.res.gordon.dev < 0.01, 'e ' + x?.res.message + ' dev ' + x?.res.gordon?.dev);
// (f) the refusals, each in words naming the place
const refused = async (label, make, words) => { const z = await run(label, make); ok(z && z.res.status === 'error' && words.every((w) => z.res.message.includes(w)), label + ': ' + z?.res.message); };
await refused('corner', (p) => ({ sections: ends(p), centerline: [{ sketch: sketchOn(p, front, (s) => { S.addLine(s, [0, 0], [0, 80]); S.addLine(s, [0, 80], [80, 80]); }) }] }), ['corner of 90', '0, 80, 0']);
await refused('miss', (p) => ({ sections: ends(p), centerline: [{ sketch: sketchOn(p, front, (s) => S.addLine(s, [0, 0], [0, 80])) }] }), ['does not cross', '80, 80, 0']);
await refused('tight', (p) => ({ sections: [{ sketch: sketchOn(p, top, circle(10)) }, { sketch: sketchOn(p, offset(p, right, 5), circle(10, [0, 5])) }], centerline: [{ sketch: sketchOn(p, front, (s) => S.addArc(s, [5, 0], [5, 5], [0, 0])) }] }), ['too sharply', '5 mm']);
await refused('point', (p) => ({ sections: [{ sketch: sketchOn(p, top, circle(10)) }, { point: { kind: 'fixed', p: [80, 80, 0] } }], centerline: [{ sketch: arcLine(p) }] }), ['point']);
await refused('ruled', (p) => ({ sections: ends(p), centerline: [{ sketch: arcLine(p) }], ruled: true }), ['Ruled']);
// (g) the file: the marker, the same volume after reading it back
x = await run('g', (p) => ({ sections: ends(p), centerline: [{ sketch: arcLine(p) }] }));
const text = P.toJSON(x.part);
ok(JSON.parse(text).version === 212, 'file version ' + JSON.parse(text).version);
const back = P.readPart(JSON.parse(text));
const loftBack = back.features.find((f) => f.type === 'loft');
ok(loftBack.centerline?.length === 1, 'centerline read back');
const r2 = await buildExact(back, K, { checkpoints: false });
ok(near(r2.stats.volume, x.V, 1e-9), 'same volume after reopening ' + r2.stats.volume);

// a 3D sketch as the centerline: the same quarter circle, drawn in space
x = await run('h 3D sketch arc', (p) => { const sk = S3.newSketch3d(); const c = S3.addPoint(sk, [80, 0, 0]), a = S3.addPoint(sk, [80, 80, 0]), b = S3.addPoint(sk, [0, 0, 0]); S3.addArc(sk, c, a, b, [0, 0, 1]); const id = P.addFeature(p, 'sketch3d', { sketch3d: sk }).id; return { sections: ends(p), centerline: [{ sketch: id }] }; });
ok(x && x.res.status === 'ok' && near(x.V, barV, 0.005), 'h 3D sketch ' + x?.res.message + ' ' + x?.V);
// three sections: the middle one sits on the arc where its plane crosses it; a square end at the last section; Cut and New body
const three = (p) => [{ sketch: sketchOn(p, top, circle(10)) }, { sketch: sketchOn(p, offset(p, right, 80 - 80 * Math.SQRT1_2), circle(16, [0, 80 * Math.SQRT1_2])) }, { sketch: sketchOn(p, offset(p, right, 80), circle(10, [0, 80])) }];
x = await run('i three sections', (p) => ({ sections: three(p), centerline: [{ sketch: arcLine(p) }], endCond: { kind: 'square', strength: 1 } }));
ok(x && x.res.status === 'ok' && x.V > barV * 1.2, 'i three ' + x?.res.message);
x = await run('j squares, turned a quarter at the far end', (p) => ({ sections: [{ sketch: sketchOn(p, top, square(20)) }, { sketch: sketchOn(p, offset(p, right, 80), square(20, [0, 80])) }], centerline: [{ sketch: arcLine(p) }] }));
ok(x && x.res.status === 'ok' && near(x.V, 400 * 40 * PI, 0.005), 'j bent square bar, no twist ' + x?.V);
x = await run('k as a new body', (p) => { P.addFeature(p, 'extrude', { sketch: sketchOn(p, top, square(30, [-60, 0])), depth: 10 }); return { sections: ends(p), centerline: [{ sketch: arcLine(p) }], op: 'new' }; });
ok(x && x.res.status === 'ok' && near(x.V, barV + 9000, 0.005), 'k new body ' + x?.res.message + ' ' + x?.V);
await refused('closed', (p) => ({ sections: ends(p), centerline: [{ sketch: sketchOn(p, front, circle(40, [40, 40])) }] }), ['closed loop']);

// MW.1770: matching points along a centerline: a square and a triangle, refused without lines, built with them
{
  const tri = (c = [0, 0]) => (s) => { const ids = [0, 1, 2].map((i) => { const a = (2 * PI * i) / 3; return S.addPoint(s, c[0] + 10 * Math.cos(a), c[1] + 10 * Math.sin(a)); }); ids.forEach((id, i) => S.addLine(s, id, ids[(i + 1) % 3])); };
  const make = (match) => (p) => ({ sections: [{ sketch: sketchOn(p, top, tri()) }, { sketch: sketchOn(p, offset(p, right, 80), square(20, [0, 80])) }], centerline: [{ sketch: arcLine(p) }], ...(match ? { match } : {}) });
  const none = await run('m none', make(null));
  ok(none && none.res.status === 'error', 'MW.1770 refused without lines: ' + none?.res.message);
  const C_ = (i) => ({ corner: i });
  const three = await run('m three', make([[C_(0), C_(0)], [C_(1), C_(1)], [C_(2), C_(2)]]));
  ok(three && three.res.status === 'error' && /matching lines/i.test(three.res.message), 'MW.1770 three lines: ' + three?.res.message);
  // the fourth line takes the square's last corner to the middle of one side of the triangle
  let good = null;
  for (let c = 1; c < 3 && !good; c++) {
    const z = await run('m four', make([[C_(0), C_(c === 1 ? 0 : 1)], [C_(1), C_(c === 1 ? 1 : 2)], [C_(2), C_(c === 1 ? 2 : 3)], [{ side: 2, t: 0.5 }, C_(c === 1 ? 3 : 0)]]));
    if (z?.res.status === 'ok') good = z;
  }
  ok(good && good.V > 0, 'MW.1770 built with four lines');
  const circ = await run('m circle to square, centerline', (p) => ({ sections: ends(p), centerline: [{ sketch: arcLine(p) }], match: [[{ side: 0, t: 0 }, { side: 0, t: 0.75 }]] }));
  ok(circ && circ.res.status === 'ok' && near(circ.V, barV, 0.02), 'MW.1770 two circles with a line, level with each other: ' + circ?.res.message + ' ' + circ?.V);
}
// MW.1771: the bent bar with an opening beside the centerline is a bent tube
{
  const z = await run('MW.1771 bent tube', (p) => ({ sections: [{ sketch: sketchOn(p, top, (s) => { circle(10)(s); circle(3, [0, 5])(s); }) }, { sketch: sketchOn(p, offset(p, right, 80), (s) => { circle(10, [0, 80])(s); circle(3, [5, 80])(s); }) }], centerline: [{ sketch: arcLine(p) }] }));
  ok(z && z.res.status === 'ok' && near(z.V, barV * (100 - 9) / 100, 0.005), `MW.1771 bent tube ${z?.V} wanted ${barV * 0.91} ${z?.res.message || ''}`);
}
console.log(`${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
