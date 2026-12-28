#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-loft-ring.mjs — MW.1662, on the Exact Solids engine: a loft end with Curvature to the faces, a closed loft, and a sweep
 * whose profile is carried to the start of the path. Volumes are worked out from the formulas beside each check.
 *   node tools/partcraft-test/test-loft-ring.mjs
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
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); await e.ready(); return e; } };

let pass = 0, failed = 0;
const ok = (c, m) => { if (c) pass++; else { failed++; console.log('FAIL ' + m); } };
const near = (a, b, r) => Math.abs(a - b) <= r * Math.abs(b);
const PI = Math.PI;
const top = { kind: 'base', name: 'top' }, front = { kind: 'base', name: 'front' }, right = { kind: 'base', name: 'right' };
const offset = (part, base, d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [base], d }).id });
const sketchOn = (part, plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }).id; };
const circle = (r, c = [0, 0]) => (s) => S.addCircle(s, c, r);
const rect = (a, b, c = [0, 0]) => (s) => S.addRect(s, [c[0] - a / 2, c[1] - b / 2], [c[0] + a / 2, c[1] + b / 2]);
async function build(label, part, id, say = true) {
  let r;
  try { r = await buildExact(part, K, { checkpoints: false }); }
  catch (e) { console.log(label, 'threw', e.stack); failed++; return { res: {}, V: NaN }; }
  const res = r.results.get(id);
  if (say) console.log(label, res?.status, res?.message || '', 'V=', r.stats?.volume, 'faces', r.faces?.length, res?.loftEnds ? JSON.stringify(res.loftEnds) : '');
  return { r, res: res || {}, V: r.stats?.volume, part };
}
const only = process.argv[2] || '';

// ---------------------------------------------------------------- curvature ends
function necked(cond, make) {
  const part = P.newPart('Neck');
  const up = make(part);
  const big = sketchOn(part, offset(part, top, up.y + 20), circle(up.to || 20));
  const f = P.addFeature(part, 'loft', { ruled: false, op: 'add', sections: [{ sketch: up.sketch }, { sketch: big }], ...(cond ? { startCond: cond } : {}) });
  return { part, id: f.id };
}
const cylinderNeck = (part) => {
  P.addFeature(part, 'extrude', { sketch: sketchOn(part, top, circle(10)), op: 'add', end: 'blind', depth: 10 });
  return { sketch: sketchOn(part, offset(part, top, 10), circle(10)), y: 10 };
};
const flatNeck = (part) => {
  P.addFeature(part, 'extrude', { sketch: sketchOn(part, top, rect(16, 16)), op: 'add', end: 'blind', depth: 10 });
  return { sketch: sketchOn(part, offset(part, top, 10), rect(16, 16)), y: 10 };
};
// a neck that bends: the lower zone of a ball of radius 20, cut level at height 8 (rim radius = sqrt(400 - 64))
const ballNeck = (part) => {
  const R = 20, h = 8, r = Math.sqrt(R * R - h * h);
  let axis;
  const s = sketchOn(part, front, (sk) => {
    S.addLine(sk, [0, 0], [R, 0]); S.addArc(sk, [0, 0], [R, 0], [r, h]); S.addLine(sk, [r, h], [0, h]); S.addLine(sk, [0, h], [0, 0]);
    axis = S.addLine(sk, [0, -5], [0, 25], { construction: true });
  });
  P.addFeature(part, 'revolve', { sketch: s, op: 'add', angle: 360, axis: axis?.id ?? axis });
  return { sketch: sketchOn(part, offset(part, top, h), circle(r)), y: h, to: 26 };
};
if (!only || only === 'ends') for (const [name, make] of [['cylinder neck', cylinderNeck], ['flat neck', flatNeck], ['ball neck', ballNeck]]) {
  const got = {};
  for (const [label, cond] of [['free', null], ['tangent', { kind: 'tangent', strength: 1 }], ['curvature', { kind: 'curvature', strength: 1 }], ['half', { kind: 'curvature', strength: 0.5 }], ['double', { kind: 'curvature', strength: 2 }]]) {
    const x = necked(cond, make);
    got[label] = await build(`${name}, ${label}`, x.part, x.id);
  }
  for (const k of ['curvature', 'half', 'double']) {
    const e = got[k].res.loftEnds?.start;
    ok(got[k].res.status === 'ok' && e && e.angle < 0.1 && e.dk < 0.001, `${name} ${k}: ${got[k].res.status} ${got[k].res.message || ''} ${JSON.stringify(e)}`);
    ok(got[k].V > got.free.V * 0.45 && got[k].V < got.free.V * 2.5, `${name} ${k}: volume ${got[k].V} near the free loft ${got.free.V}`);
  }
  ok(Math.abs(got.half.V - got.double.V) > 1, `${name}: strength changes the shape`);
}

// ---------------------------------------------------------------- closed loft
// four sections 90 degrees apart about the Y axis, on the planes Front and Right, 40 mm out
function ring(draws, more = {}) {
  const part = P.newPart('Ring');
  // where each sits: [plane, sketch x of its middle] so that the middle is at (40,0,0), (0,0,-40), (-40,0,0), (0,0,40)
  const places = [[front, 40], [right, 40], [front, -40], [right, -40]];
  const ids = draws.map((d, i) => sketchOn(part, places[i][0], d([places[i][1], 0])));
  const f = P.addFeature(part, 'loft', { ruled: false, op: 'add', sections: ids.map((sketch) => ({ sketch })), closed: true, ...more });
  return { part, id: f.id, ids };
}
const O = (r) => (c) => circle(r, c);
const torus = 2 * PI * PI * 40 * 100;
if (!only || only === 'ring') {
  let x = ring([O(10), O(10), O(10), O(10)]);
  let a = await build('ring of four circles', x.part, x.id);
  ok(a.res.status === 'ok' && near(a.V, torus, 0.01), `torus volume ${a.V} wanted ${torus}`);
  x = ring([O(8), O(12), (c) => rect(18, 14, c), O(9)]);
  a = await build('ring of different sections', x.part, x.id);
  ok(a.res.status === 'ok' && a.V > 2 * PI * 40 * 150 && a.V < 2 * PI * 40 * 500, `different sections ${a.res.status} ${a.res.message || ''} ${a.V}`);
  const va = a.V;
  x.part.features.find((f) => f.id === x.id).sections.splice(1, 2, { sketch: x.ids[2] }, { sketch: x.ids[1] });
  const b = await build('ring reordered', x.part, x.id);
  ok(b.res.status !== 'ok' || Math.abs(b.V - va) > 1, 'the ring follows the list order');
  // straight sides: between two circles 90 degrees apart the band is area × chord (40√2) × cos 45
  x = ring([O(10), O(10), O(10), O(10)], { ruled: true });
  a = await build('ruled ring', x.part, x.id);
  ok(a.res.status === 'ok' && near(a.V, 4 * PI * 100 * 40, 0.01), `ruled ring ${a.V} wanted ${4 * PI * 100 * 40}`);
  x = ring([O(10), O(10)]);
  a = await build('two sections', x.part, x.id);
  ok(a.res.status !== 'ok' && /three or more/.test(a.res.message || ''), 'two sections refused: ' + a.res.message);
  const guide = (draw, label) => {
    const y = ring([O(10), O(10), O(10), O(10)]);
    const g = sketchOn(y.part, top, draw);
    const lid = y.part.features.splice(y.part.features.findIndex((f) => f.id === y.id), 1)[0];
    lid.rails = [{ sketch: g }]; y.part.features.push(lid);
    return build(label, y.part, y.id);
  };
  a = await guide((s) => S.addArc(s, [0, 0], [50, 0], [0, 50]), 'open guide');
  ok(a.res.status !== 'ok' && /closed/.test(a.res.message || ''), 'open guide refused: ' + a.res.message);
  a = await guide(circle(50), 'closed guide');
  ok(a.res.status === 'ok' && near(a.V, torus, 0.02) && a.res.gordon?.dev < 0.01, `guided ring ${a.res.status} ${a.res.message || ''} ${a.V} dev ${a.res.gordon?.dev}`);

  // the file
  x = ring([O(10), O(10), O(10), O(10)]);
  const text = P.toJSON(x.part), back = P.readPart(text);
  ok(back.features.find((f) => f.id === x.id).closed === true && JSON.parse(text).version === P.VERSION, 'closed kept in the file, newest version');
  a = await build('ring reopened', back, x.id);
  ok(a.res.status === 'ok' && near(a.V, torus, 0.01), 'reopened ring ' + a.V);
  const n = necked({ kind: 'curvature', strength: 1.5 }, cylinderNeck), t2 = P.readPart(P.toJSON(n.part));
  ok(t2.features.find((f) => f.id === n.id).startCond?.kind === 'curvature', 'curvature end kept in the file');
  let msg = '';
  try { P.readPart(P.toJSON(n.part).replace('"curvature"', '"bendy"')); } catch (e) { msg = e.message; }
  ok(msg, 'an unknown end kind is refused: ' + msg);
}

// ---------------------------------------------------------------- sweep: profile at the start of the path
if (!only || only === 'sweep') {
  const line = (s, p, q) => S.addLine(s, p, q);
  const paths = {
    line: (s) => line(s, [50, 10], [80, 50]),
    arc: (s) => S.addArc(s, [80, 10], [50, 10], [80, 40]),
    spline: (s) => S.addSpline(s, [[50, 10], [60, 30], [75, 35], [90, 55]]),
    circle: (s) => S.addCircle(s, [60, 40], 25),
  };
  const swept = { sketch: null, op: 'add', orient: 'frenet', scale: 1, profileAt: 'start' };
  for (const [name, draw] of Object.entries(paths)) {
    const part = P.newPart('Sweep');
    const prof = sketchOn(part, top, circle(3)), way = sketchOn(part, front, draw);
    const f = P.addFeature(part, 'sweep', { ...swept, sketch: prof, path: [{ sketch: way }] });
    const got = await build(`sweep along a ${name}`, part, f.id);
    // a disc carried square to the path: area × length (the path does not bend tighter than the disc)
    const L = { line: 50, arc: null, circle: 2 * PI * 25, spline: null }[name];
    if (L) ok(got.res.status === 'ok' && near(got.V, PI * 9 * L, 0.001), `${name}: ${got.res.status} ${got.res.message || ''} ${got.V} wanted ${PI * 9 * L}`);
    else ok(got.res.status === 'ok' && got.V > PI * 9 * 30, `${name}: ${got.res.status} ${got.res.message || ''} ${got.V}`);
    delete f.profileAt;
    const was = await build(`sweep ${name}, where drawn`, part, f.id, false);
    ok(was.res.status !== 'ok', `${name}: where drawn it still asks for the profile on the path`);
  }
  const part = P.newPart('Two');
  const prof = sketchOn(part, top, circle(3)), one = sketchOn(part, front, paths.line), two = sketchOn(part, front, (s) => line(s, [-50, 10], [-50, 30]));
  P.addFeature(part, 'sweep', { ...swept, sketch: prof, path: [{ sketch: one }] });
  const g = P.addFeature(part, 'sweep', { ...swept, sketch: prof, path: [{ sketch: two }], profileTurn: 30 });
  const got = await build('one profile, two paths', part, g.id);
  ok(got.res.status === 'ok' && near(got.V, PI * 9 * 70, 0.002), `two sweeps ${got.V}`);
  const back = P.readPart(P.toJSON(part)).features.find((f) => f.id === g.id);
  ok(back.profileAt === 'start' && back.profileTurn === 30, 'profile position kept in the file');
}
// MW.1770: matching points round a ring
{
  const sq = (turn) => (c) => (s) => { const ids = [0, 1, 2, 3].map((i) => { const a = turn + (Math.PI * i) / 2 + Math.PI / 4; return S.addPoint(s, c[0] + 10 * Math.cos(a), c[1] + 10 * Math.sin(a)); }); ids.forEach((id, i) => S.addLine(s, id, ids[(i + 1) % 4])); };
  const squares = [0, 1, 2, 3].map(() => (c) => rect(20, 20, c));
  const plain = ring(squares), a = await build('ring of squares', plain.part, plain.id);
  const lined = ring(squares, { match: [[0, 0, 0, 0].map((i) => ({ corner: i }))] }), b = await build('ring of squares, one line', lined.part, lined.id);
  ok(a.res.status === 'ok' && b.res.status === 'ok' && b.V > 0, 'MW.1770 ring builds with a line: ' + b.res.message);
  const bad = ring(squares, { match: [[0, 0, 0, 0].map((i) => ({ corner: i })), [1, 2, 1, 1].map((i) => ({ corner: i })), [2, 1, 2, 2].map((i) => ({ corner: i }))] }), c = await build('ring, crossing', bad.part, bad.id);
  ok(c.res.status === 'error' && /cross/.test(c.res.message || ''), 'MW.1770 ring refuses crossing lines: ' + c.res.message);
}
// MW.1771: a ring of circles with a round opening is a hollow ring
{
  const x = ring([0, 1, 2, 3].map(() => (c) => (s) => { circle(10, c)(s); circle(6, c)(s); }));
  const a = await build('ring with an opening', x.part, x.id);
  ok(a.res.status === 'ok' && near(a.V, 2 * PI * PI * 40 * (100 - 36), 0.01), `MW.1771 hollow ring ${a.res.status} ${a.res.message || ''} ${a.V}`);
}
console.log(`${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
