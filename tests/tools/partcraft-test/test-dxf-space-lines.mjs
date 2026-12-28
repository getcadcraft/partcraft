// MW.1693: what the picture of Open DXF with Keep heights draws (DOM-free).  node tools/partcraft-test/test-dxf-space-lines.mjs
import assert from 'node:assert/strict';
import * as F from './dxf-sketch3d-file.mjs';
const D = '../../public_html/assets/apps/partcraft/dev/';
const X = await import(D + 'dxf-sketch.js');
const SP = await import(D + 'dxf-space.js');
const L = await import(D + 'dxf-space-lines.js');
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok ' + name); };
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`);
const model = (text) => X.dxfModelOf(new TextEncoder().encode(text)).model;
const sketch = (ents, opts = {}) => { const r = SP.importSketch3d(model(F.dxf(4, ents)), opts); return { ...r, lines: L.sketchLines(r.sketch) }; };
const curves = (ents, opts = {}) => { const r = SP.importCurves(model(F.dxf(4, ents)), opts); return { ...r, lines: L.curveLines(r.curves) }; };
const total = (r) => r.report.made.line + r.report.made.arc + r.report.made.circle + r.report.made.spline;

test('one drawn line for each thing the summary counts, and the same height range', () => {
  const s = sketch(F.MAIN);
  assert.equal(s.lines.length, total(s)); assert.equal(s.lines.length, 18);
  const b = L.boundsOf(s.lines);
  near(b.min[2], s.report.heights.min); near(b.max[2], s.report.heights.max); near(b.max[2], 40);
  const c = curves(F.MAIN);
  assert.equal(c.lines.length, c.report.total);
  const cb = L.boundsOf(c.lines);
  near(cb.min[2], c.report.heights.min, 0.002); near(cb.max[2], c.report.heights.max, 0.002);
  for (const k of [0, 1, 2]) { near(cb.min[k], b.min[k], 0.05); near(cb.max[k], b.max[k], 0.05); }
});

test('an arc is on its circle, looks round, and its top is exact even above its ends', () => {
  const s = sketch([...F.ARC('A', [0, 0, 0], 100, 30, 150, [0, -1, 0]), ...F.LINE('L', [0, 0, 0], [1, 0, 0])]);
  const arc = s.lines.find((l) => l.kind === 'arc');
  assert.ok(arc.pts.length >= 30);
  for (const p of arc.pts) near(Math.hypot(...p), 100, 1e-9);
  const b = L.boundsOf([arc]);
  near(b.max[2], 100); near(s.report.heights.max, 100);   // the ends are at 50: the crown counts
  const whole = sketch([...F.CIRCLE('C', [1, 2, 3], 7), ...F.LINE('L', [0, 0, 0], [0, 0, 9])]);
  const c = L.boundsOf(whole.lines.filter((l) => l.kind === 'circle'));
  near(c.min[0], -6); near(c.max[0], 8); near(c.min[1], -5); near(c.max[1], 9);
});

test('a spline is sampled on the curve, not drawn as its control polygon', () => {
  const spline = [[0, 'SPLINE'], [8, 'S'], [70, 8], [71, 3], [72, 8], [73, 4], ...[0, 0, 0, 0, 1, 1, 1, 1].map((k) => [40, k]),
    ...[[0, 0, 0], [0, 100, 30], [100, 100, 30], [100, 0, 0]].flatMap(([x, y, z]) => [[10, x], [20, y], [30, z]])];
  for (const r of [sketch(spline), curves(spline)]) {
    assert.equal(r.lines.length, 1);
    const b = L.boundsOf(r.lines);
    near(b.max[1], 75, 0.05); near(b.max[2], 22.5, 0.02);
    near(r.report.heights.max, 22.5, 0.02);
    assert.ok(r.lines[0].pts.length > 12);
  }
});

test('an unticked layer leaves; loose curves and the first curves of a file over the limit', () => {
  const all = sketch(F.MAIN), less = sketch(F.MAIN, { layers: ['BASE', 'TOP', 'POSTS', 'ARC', 'PATH'] });
  assert.equal(all.lines.length - less.lines.length, 1);
  const many = Array.from({ length: 1500 }, (_, i) => F.LINE('L', [i * 3, 0, i], [i * 3 + 1, 0, i])).flat();
  const c = SP.importCurves(model(F.dxf(4, many)), {});
  assert.ok(c.report.over); assert.equal(c.curves.length, 0);
  const first = L.curveLines(SP.firstCurves(model(F.dxf(4, many)), {}, SP.MAX_SPACE_CURVES));
  assert.equal(first.length, SP.MAX_SPACE_CURVES);
  near(L.boundsOf(first).max[2], 999);
  assert.equal(L.boundsOf([]), null);
});
console.log(n + ' tests passed');
