#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-loft-openings.mjs — MW.1771: sections with openings, on the Exact Solids engine.
 *   node tools/partcraft-test/test-loft-openings.mjs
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

const L = await import(DEV + 'loft-openings.js');
// ---------------------------------------------------------------- the pure part
const box = (x, y, a) => [[x - a, y - a], [x + a, y - a], [x + a, y + a], [x - a, y + a]];
ok(L.nestLoops([box(0, 0, 1), box(0, 0, 10)]).outer === 1, 'the loop that holds the others is outside');
ok(L.nestLoops([box(0, 0, 10), box(20, 0, 1)]).code === 'apart', 'two outlines apart');
ok(L.nestLoops([box(0, 0, 10), box(0, 0, 5), box(0, 0, 1)]).code === 'island', 'an island');
ok(L.nestLoops([box(0, 0, 10), box(10, 0, 2)]).code === 'cross', 'a loop over the outline');
ok(L.nestLoops([box(0, 0, 10), box(8, 0, 2)]).code === 'cross', 'a hole that touches the outline');
ok(L.nestLoops([box(0, 0, 10), box(-2, 0, 2), box(2, 0, 2)]).code === 'cross', 'two holes that touch');
ok(!L.nestLoops([box(0, 0, 10), box(-3, 0, 2), box(3, 0, 2)]).code, 'two holes clear of each other');
const two = [{ centre: [0, 0], holes: [[-5, 0], [5, 0]] }, { centre: [100, 0], holes: [[106, 0], [94, 0]] }];
ok(JSON.stringify(L.autoPairing(two)) === '[[0,1],[1,0]]', 'paired by place about the outline centre');
ok(JSON.stringify(L.pairingFor([[0, 0], [1, 1]], two)) === '[[0,0],[1,1]]', 'a saved choice is kept');
ok(JSON.stringify(L.pairingFor([[0, 0], [1, 0]], two)) === '[[0,1],[1,0]]', 'a choice that no longer fits is dropped');

// ---------------------------------------------------------------- solids
const holes = (...cs) => (draw) => (s) => { draw(s); for (const h of cs) h(s); };
function loft(sections, extra = {}) {
  const part = P.newPart('Open');
  const ids = sections.map(([y, draw]) => sketchOn(part, y ? offset(part, top, y) : top, draw));
  const f = P.addFeature(part, 'loft', { ruled: false, op: 'add', sections: ids.map((sketch) => ({ sketch })), ...extra });
  return { part, id: f.id, ids };
}
const both = (...d) => (s) => { for (const x of d) x(s); };
const V = async (label, l) => build(label, l.part, l.id);

// (a) square with a round hole to a larger circle with a round hole, three sections
const A = [[0, [rect(40, 40), circle(8)]], [20, [circle(26), circle(9)]], [40, [circle(30), circle(11)]]];
for (const ruled of [false, true]) {
  const whole = await V('outer only', loft(A.map(([y, [o]]) => [y, o]), { ruled }));
  const inner = await V('inner only', loft(A.map(([y, [, h]]) => [y, h]), { ruled }));
  const l = loft(A.map(([y, d]) => [y, both(...d)]), { ruled }), got = await V(`a ruled=${ruled}`, l);
  ok(got.res.status === 'ok' && near(got.V, whole.V - inner.V, 0.01), `hollow volume ${got.V} against ${whole.V - inner.V} ${got.res.message || ''}`);
  const names = got.r.faces.map((f) => f.name);
  const hole = got.part.features.find((f) => f.id === l.ids[0]).sketch.entities.filter((e) => e.type === 'circle')[0].id;
  ok(names.includes(`${l.id}.side:${hole}`), 'the opening face is named by its curve: ' + names.join(' '));
  ok(names.includes(`${l.id}.start`) && names.includes(`${l.id}.end`) && new Set(names).size === names.length, 'caps kept, names unique');
}
// (b) two openings, the second section drawn in the other order
const hl = circle(4, [-9, 0]), hr = circle(4, [9, 0]);
const B = loft([[0, both(rect(40, 30), hl, hr)], [25, both(rect(40, 30), hr, hl)]]);
const b = await V('b paired', B);
ok(b.res.status === 'ok' && near(b.V, 25 * (1200 - 2 * PI * 16), 0.01), 'two straight openings ' + b.V);
B.part.features.find((f) => f.id === B.id).holes = [[0, 0], [1, 1]];
const crossed = await V('b crossed', B);
ok(crossed.res.status === 'error' && /opening/.test(crossed.res.message || ''), 'crossed openings refused: ' + crossed.res.message);
// (c) one section without
const c = await V('c', loft([[0, both(rect(40, 30), hl)], [25, rect(40, 30)]]));
ok(c.res.status === 'error' && /Sketch ?2/.test(c.res.message) && /\(0\)/.test(c.res.message) && /\(1\)/.test(c.res.message), 'unequal counts: ' + c.res.message);
// the opening is in one arm of an L at one end and in the other arm at the other: the straight opening crosses the notch, outside the wall
const poly = (pts) => (s) => { for (let i = 0; i < pts.length; i++) S.addLine(s, pts[i], pts[(i + 1) % pts.length]); };
const ell = poly([[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]]);
const br = await V('break through', loft([[0, both(ell, circle(3, [25, 5]))], [30, both(ell, circle(3, [5, 25]))]], { ruled: true }));
ok(br.res.status === 'error' && /opening/.test(br.res.message), 'break-through refused: ' + br.res.status + ' ' + br.res.message);
const isle = await V('island', loft([[0, both(circle(20), circle(10), circle(3))], [20, both(circle(20), circle(10), circle(3))]]));
ok(isle.res.status === 'error' && /opening/.test(isle.res.message), 'island refused: ' + isle.res.message);
// a point with openings
const pt = loft([[0, both(circle(20), circle(5))]]);
const point = P.addFeature(pt.part, 'point', { mode: 'coords', at: [0, 0, 30] });
if (point) {
  const f = pt.part.features.find((x) => x.id === pt.id);
  pt.part.features.splice(pt.part.features.indexOf(point), 1); pt.part.features.splice(pt.part.features.indexOf(f), 0, point);
  f.sections.push({ point: { feature: point.id } });
  const p = await V('point', pt);
  ok(p.res.status === 'error' && /opening/.test(p.res.message), 'a point with openings refused: ' + p.res.message);
}
// (d) closed ring of four with an opening
const PI2 = PI * PI;
{
  const part = P.newPart('Ring');
  const planes = [front, right, front, right], xs = [[1, 0], [1, 0], [-1, 0], [-1, 0]];
  const ids = planes.map((pl, i) => sketchOn(part, pl, both(circle(8, [30 * xs[i][0], 0]), circle(4, [30 * xs[i][0], 0]))));
  const f = P.addFeature(part, 'loft', { ruled: false, op: 'add', closed: true, sections: ids.map((sketch) => ({ sketch })) });
  const d = await build('d ring', part, f.id);
  ok(d.res.status === 'ok' && near(d.V, 2 * PI2 * 30 * (64 - 16), 0.02), `hollow ring ${d.V} against ${2 * PI2 * 30 * 48} ${d.res.message || ''}`);
}
// (e) along a centerline: a quarter circle, the opening off the middle
{
  const part = P.newPart('Line');
  const s0 = sketchOn(part, top, both(circle(8), circle(2, [0, 4])));
  const s1 = sketchOn(part, offset(part, right, 30), both(circle(8, [0, 30]), circle(2, [4, 30])));
  const line = sketchOn(part, front, (s) => S.addArc(s, [30, 0], [30, 30], [0, 0]));
  const f = P.addFeature(part, 'loft', { ruled: false, op: 'add', sections: [{ sketch: s0 }, { sketch: s1 }], centerline: [{ sketch: line }] });
  const e = await build('e centerline', part, f.id);
  ok(e.res.status === 'ok' && near(e.V, (PI / 2) * 30 * PI * (64 - 4), 0.06), `hollow bend ${e.V} against ${(PI / 2) * 30 * PI * 60} ${e.res.message || ''}`);
}
// an end condition shapes the outside; the opening is lofted plain
const sq = await V('square ends', loft([[0, both(circle(20), circle(5))], [30, both(circle(12), circle(5))]], { startCond: { kind: 'square', strength: 1 } }));
ok(sq.res.status === 'ok', 'end condition with an opening ' + sq.res.message);
// cut: the openings are material that stays
{
  const part = P.newPart('Cut');
  P.addFeature(part, 'extrude', { sketch: sketchOn(part, top, rect(60, 60)), op: 'add', end: 'blind', depth: 20 });
  const ids = [sketchOn(part, top, both(circle(20), circle(8))), sketchOn(part, offset(part, top, 20), both(circle(20), circle(8)))];
  const f = P.addFeature(part, 'loft', { ruled: false, op: 'cut', sections: ids.map((sketch) => ({ sketch })) });
  const k = await build('cut', part, f.id);
  ok(k.res.status === 'ok' && near(k.V, 72000 - 20 * PI * (400 - 64), 0.01), `cut keeps the core ${k.V} ${k.res.message || ''}`);
}
// the file
{
  const l = loft(A.map(([y, d]) => [y, both(...d)])), text = P.toJSON(l.part);
  ok(JSON.parse(text).version === P.fileVersion(l.part) && JSON.parse(text).version === 265, 'a loft with openings is version 265: ' + JSON.parse(text).version);
  const back = P.readPart(text), got = await build('reopened', back, l.id);
  ok(got.res.status === 'ok', 'reopened');
  const one = loft(A.map(([y, [o]]) => [y, o]));
  ok(JSON.parse(P.toJSON(one.part)).version < 265, 'a one-loop loft keeps its old version: ' + JSON.parse(P.toJSON(one.part)).version);
  B.part.features.find((f) => f.id === B.id).holes = [[0, 1], [1, 0]];
  ok(JSON.stringify(P.readPart(P.toJSON(B.part)).features.find((f) => f.id === B.id).holes) === '[[0,1],[1,0]]', 'the choice is saved');
}
console.log(`test-loft-openings: ${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
