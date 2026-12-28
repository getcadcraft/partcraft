#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-loft-match.mjs — MW.1770: matching points of a loft. The rule (loft-match.js) on its own, then built on the Exact Solids
 * engine. Volumes are worked out from the formulas beside each check.
 *   node tools/partcraft-test/test-loft-match.mjs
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
const M = await import(DEV + 'loft-match.js');
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); await e.ready?.(); return e; } };

let pass = 0, failed = 0;
const ok = (c, m) => { if (c) pass++; else { failed++; console.log('FAIL ' + m); } };
const near = (a, b, r = 1e-6) => Math.abs(a - b) <= r * Math.abs(b);
const code = (fn) => { try { fn(); } catch (e) { return e.code; } return ''; };

// ---------------------------------------------------------------- the rule
const poly = (pts) => pts.map((a, i) => ({ kind: 'line', a, b: pts[(i + 1) % pts.length] }));
const square = (z, h = 10) => poly([[h, h, z], [-h, h, z], [-h, -h, z], [h, -h, z]]);
const tri = (z) => poly([[10, 0, z], [-5, 8.66, z], [-5, -8.66, z]]);
const circ = (z, r = 8) => [{ kind: 'circle', c: [0, 0, z], x: [1, 0, 0], y: [0, 1, 0], r }];
const run = (rings, lines) => M.matchLoops(N, { rings, drawn: rings, lines, names: rings.map((_, i) => 'S' + (i + 1)) });
const C = (i) => ({ corner: i }), E = (i, t) => ({ side: i, t });
{
  const m = run([square(0), square(5)], [[C(0), C(1)]]);
  ok(m.rings[0].length === 4 && JSON.stringify(m.rings[1][0].a) === '[-10,10,5]', 'the loop starts at the line\'s point');
  ok(m.from.join() === '0,1,2,3', 'from ' + m.from);
  let e;
  try { run([tri(0), square(5)], [[C(0), C(0)], [C(1), C(1)], [C(2), C(2)]]); } catch (x) { e = x; }
  ok(e?.code === 'counts' && e.vars.a === 3 && e.vars.b === 1 && e.vars.section === 'S2' && e.vars.n === 2 && e.vars.m === 1, 'counts ' + JSON.stringify(e?.vars));
  const s = run([tri(0), square(5)], [[C(0), C(0)], [C(1), C(1)], [C(2), C(2)], [E(2, 0.5), C(3)]]);
  ok(s.rings[0].length === 4 && s.rings[1].length === 4, 'a point on a side splits it');
  ok(Math.abs(s.rings[0][2].b[0] - 2.5) < 1e-9 && Math.abs(s.rings[0][2].b[1] + 4.33) < 1e-9 && s.from.join() === '0,1,2,2', 'split at the middle ' + s.rings[0][2].b + ' ' + s.from);
  ok(code(() => run([square(0), square(5)], [[C(0), C(0)], [C(1), C(2)], [C(2), C(1)]])) === 'order', 'crossing lines');
  ok(code(() => run([square(0), square(5)], [[C(0), C(0)], [C(1), C(0)]])) === 'shared', 'two lines on one point');
  ok(code(() => run([square(0), square(5)], [[C(0), C(4)]])) === 'lost' && code(() => run([square(0), square(5)], [[C(0), null]])) === 'lost', 'lost corner');
  ok(code(() => run([circ(0), square(5)], [[C(0), C(0)]])) === 'lost', 'a circle has no corner');
  const c = run([circ(0), square(5)], [[E(0, 0.125), C(0)]]);
  ok(c.rings[0].length === 4 && c.rings[0].every((g) => g.kind === 'arc' && Math.abs(g.t1 - g.t0 - Math.PI / 2) < 1e-9), 'circle cut in as many arcs');
  const p = M.pointOnSide(N, c.rings[0][0], 0);
  ok(Math.hypot(p[0] - 8 * Math.SQRT1_2, p[1] - 8 * Math.SQRT1_2) < 1e-9, 'circle starts at the point');
  const two = run([circ(0), circ(5)], [[E(0, 0), E(0, 0.25)], [E(0, 0.5), E(0, 0.75)]]);
  ok(two.rings[0].length === 2 && two.rings[1].length === 2, 'two circles, two lines');
  const one = run([circ(0), circ(5)], [[E(0, 0), E(0, 0.25)]]);
  ok(one.rings[1][0].kind === 'circle' && Math.abs(one.rings[1][0].x[1] - 1) < 1e-9, 'a lone line turns a circle');
  // the loop as built may run the other way: the point is found again
  const back = square(5).slice().reverse().map((g) => ({ kind: 'line', a: g.b, b: g.a }));
  const r = M.matchLoops(N, { rings: [square(0), back], drawn: [square(0), square(5)], lines: [[C(0), C(1)]], names: ['a', 'b'] });
  ok(JSON.stringify(r.rings[1][0].a) === '[-10,10,5]', 'reversed loop ' + r.rings[1][0].a);
  const f = { sections: [{ sketch: 'a' }, { sketch: 'b' }], match: [[C(0), C(1)]] }, was = M.sectionKeys(f);
  f.sections = [{ sketch: 'c' }, f.sections[1], f.sections[0]];
  M.keepLines(f, was);
  ok(JSON.stringify(f.match) === JSON.stringify([[null, C(1), C(0)]]), 'lines follow their sections ' + JSON.stringify(f.match));
}

// ---------------------------------------------------------------- built
const top = { kind: 'base', name: 'top' };
const offset = (part, d) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [top], d }).id });
const sketchOn = (part, plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }).id; };
const ngon = (n, r, turn = 0) => (s) => {
  const ids = Array.from({ length: n }, (_, i) => { const a = turn + (2 * Math.PI * i) / n; return S.addPoint(s, r * Math.cos(a), r * Math.sin(a)); });
  ids.forEach((id, i) => S.addLine(s, id, ids[(i + 1) % n]));
};
const circle = (r) => (s) => S.addCircle(s, [0, 0], r);
function lofted(draws, extra = {}, h = 30) {
  const part = P.newPart('Match');
  const ids = draws.map((d, i) => sketchOn(part, i ? offset(part, (h * i) / (draws.length - 1)) : top, d));
  const f = P.addFeature(part, 'loft', { sections: ids.map((id) => ({ sketch: id })), op: 'add', ruled: true, ...extra });
  return { part, id: f.id, sketches: ids };
}
async function build({ part, id }) {
  const r = await buildExact(part, K, { checkpoints: false });
  const res = r.results.get(id) || {};
  return { r, res, V: r.stats?.volume, faces: r.faces?.length };
}
{
  // a ruled loft of a square (side a = 10√2) on itself turned by θ: the middle outline is a square of side a·cos(θ/2), so the
  // volume by Simpson's rule is h/6 · (a² + 4a²cos²(θ/2) + a²)
  const vol = (deg) => (30 / 6) * 200 * (2 + 4 * Math.cos((deg * Math.PI) / 360) ** 2);
  const a = lofted([ngon(4, 10), ngon(4, 10, Math.PI / 6)]);
  const b0 = await build(a);
  ok(b0.res.status === 'ok' && near(b0.V, vol(30), 1e-4), 'turned 30°, no line: ' + b0.res.status + ' ' + b0.V + ' ' + vol(30));
  a.part.features.at(-1).match = [[C(0), C(3)]];   // the corner 60° back instead
  const b1 = await build(a);
  ok(b1.res.status === 'ok' && near(b1.V, vol(60), 1e-4), 'one line turns it 60° the other way: ' + b1.res.status + ' ' + b1.res.message + ' ' + b1.V + ' ' + vol(60));
  // the same, 45°: two ways of the same size
  const sq = lofted([ngon(4, 10), ngon(4, 10, Math.PI / 4)], { match: [[C(0), C(0)]] });
  const s1 = await build(sq);
  sq.part.features.at(-1).match = [[C(0), C(3)]];
  const s2 = await build(sq);
  ok(s1.res.status === 'ok' && s2.res.status === 'ok' && near(s1.V, vol(45), 1e-4) && near(s2.V, vol(45), 1e-4), '45°: ' + s1.V + ' ' + s2.V);
}
{
  const t = lofted([ngon(3, 10), ngon(4, 10)], { ruled: false, startCond: { kind: 'square', strength: 1 } });
  const r0 = await build(t);
  ok(r0.res.status === 'error' && /sides|3, 4/.test(r0.res.message || ''), 'triangle to square without lines: ' + r0.res.message);
  t.part.features.at(-1).match = [[C(0), C(0)], [C(1), C(1)], [C(2), C(2)]];
  const r1 = await build(t);
  ok(r1.res.status === 'error' && /matching lines 3 and 1/i.test(r1.res.message || ''), 'three lines: ' + r1.res.message);
  t.part.features.at(-1).match.push([E(2, 0.5), C(3)]);
  const r2 = await build(t);
  ok(r2.res.status === 'ok' && r2.V > 0, 'with the mid-side point: ' + r2.res.status + ' ' + r2.res.message + ' V=' + r2.V);
  t.part.features.at(-1).startCond = undefined;
  const r3 = await build(t);
  ok(r3.res.status === 'ok' && !r3.res.warning && r3.faces === 6, 'plain path too: ' + r3.res.message + r3.res.warning + ' faces ' + r3.faces);
}
{
  const c = lofted([circle(10), ngon(6, 10)], { match: [[E(0, 0), C(0)], [E(0, 0.5), C(3)]] });
  const r = await build(c);
  // between the hexagon (3·√3/2·r²) and the circle (πr²)
  ok(r.res.status === 'ok' && r.V > 30 * 259.8 && r.V < 30 * 314.2 && r.faces === 8, 'circle to hexagon: ' + r.res.status + ' ' + r.res.message + ' ' + r.V + ' ' + r.faces);
  c.part.features.at(-1).match = [[E(0, 0), C(0)], [E(0, 0.5), C(2)], [E(0, 0.75), C(4)]];
  const g = await build(c);
  ok(g.res.status === 'ok', 'circle to hexagon, three lines: ' + g.res.message);
}
{
  const x = lofted([ngon(4, 10), ngon(4, 10)], { match: [[C(0), C(0)], [C(1), C(2)], [C(2), C(1)]] });
  const r = await build(x);
  ok(r.res.status === 'error' && /cross/.test(r.res.message || ''), 'crossing lines: ' + r.res.message);
  x.part.features.at(-1).match = [[C(0), C(7)]];
  const g = await build(x);
  ok(g.res.status === 'error' && /no point on Sketch/.test(g.res.message || ''), 'lost corner: ' + g.res.message);
}
{
  // a ring of three squares round the Y axis is built with a line as well
  const part = P.newPart('Ring');
  const ids = [0, 1, 2].map((i) => sketchOn(part, offset(part, i * 20), ngon(4, 10, i * 0.2)));
  const f = P.addFeature(part, 'loft', { sections: ids.map((id) => ({ sketch: id })), op: 'add', ruled: false, match: [[C(0), C(0), C(0)]] });
  const r = await build({ part, id: f.id });
  ok(r.res.status === 'ok' && r.V > 0, 'three sections smooth: ' + r.res.message);
}
{
  // into a point
  const part = P.newPart('Tip');
  const a = sketchOn(part, top, ngon(4, 10)), b = sketchOn(part, offset(part, 10), ngon(4, 8));
  const f = P.addFeature(part, 'loft', { sections: [{ sketch: a }, { sketch: b }, { point: { kind: 'fixed', p: [0, 25, 0] } }], op: 'add', ruled: true, match: [[C(0), C(0), null]] });
  const r = await build({ part, id: f.id });
  ok(r.res.status === 'ok' && r.V > 0, 'into a point with a line: ' + r.res.message);
}
{
  // the file: the lines are kept and it says the newer version; without lines the old one
  const x = lofted([ngon(4, 10), ngon(4, 10)], { match: [[C(0), C(1)]] });
  const v = P.fileVersion(x.part), back = P.readPart(JSON.parse(JSON.stringify({ ...x.part, version: v })));
  ok(v === P.VERSION || v > 263, 'version ' + v);
  ok(JSON.stringify(back.features.at(-1).match) === JSON.stringify([[C(0), C(1)]]), 'read back ' + JSON.stringify(back.features.at(-1).match));
  delete x.part.features.at(-1).match;
  ok(P.fileVersion(x.part) < v, 'no lines, old version ' + P.fileVersion(x.part));
}
{
  // a guide straight up one corner: a matching line may share that corner; one that goes elsewhere from it is refused
  const front = { kind: 'base', name: 'front' };
  const make = (match) => {
    const x = lofted([ngon(4, 10), ngon(4, 10)], { ruled: false, match });
    const rail = sketchOn(x.part, front, (s) => S.addLine(s, [10, 0], [10, 30]));
    x.part.features.splice(x.part.features.findIndex((g) => g.id === x.id), 0, ...x.part.features.splice(x.part.features.findIndex((g) => g.id === rail), 1));
    x.part.features.find((g) => g.id === x.id).rails = [{ sketch: rail }];
    return x;
  };
  const a = await build(make([[C(0), C(0)]]));
  ok(a.res.status === 'ok' && near(a.V, 6000, 1e-6), 'guide and line share a corner: ' + a.res.message + ' ' + a.V);
  const b = await build(make([[C(0), C(1)]]));
  ok(b.res.status === 'error' && /goes against the matching points/.test(b.res.message || ''), 'guide against a line: ' + b.res.message);
}
console.log(`${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
