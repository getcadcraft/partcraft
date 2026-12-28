#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-loft-tip.mjs — 0.16: a loft that ends in a point, on the Exact Solids engine (krn-build.js, no OpenCascade). Volumes are
 * worked out from the formulas beside each check.
 *   node tools/partcraft-test/test-loft-tip.mjs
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
const { buildExact, freeBuild } = await import(DEV + 'krn-build.js');
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); await e.ready(); return e; } };

let pass = 0, failed = 0;
const ok = (c, m) => { if (c) pass++; else { failed++; console.log('FAIL ' + m); } };
const near = (a, b, r = 1e-4) => Math.abs(a - b) <= r * Math.abs(b);
const top = { kind: 'base', name: 'top' };
const sketch = (part, draw, z = 0) => {
  const s = S.newSketch(); draw(s);
  const plane = z ? { kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [top], d: z }).id } : top;
  return { sketch: P.addFeature(part, 'sketch', { plane, sketch: s }).id };
};
const square = (a) => (s) => S.addRect(s, [-a / 2, -a / 2], [a / 2, a / 2]);
const circle = (r, c = [0, 0]) => (s) => S.addCircle(s, c, r);
// PartCraft is Y-up: the Top plane faces +Y, so a height goes in the second place (x, y as drawn on Top, then the height)
const pt = (x, y, h) => ({ point: { kind: 'fixed', p: [x, h, -y] } });
async function run(label, build) {
  const part = P.newPart('Tip');
  const extra = build(part);
  const f = P.addFeature(part, 'loft', extra);
  let r;
  try { r = await buildExact(part, K, { checkpoints: false }); }
  catch (e) { console.log(label, 'threw', e.message, e.why || ''); failed++; return null; }
  const res = r.results.get(f.id);
  console.log(label, res?.status, res?.message || '', 'V=', r.stats?.volume, 'faces', r.faces?.length, r.faces?.map((x) => x.type).join(), 'bbox', JSON.stringify(r.stats?.box || r.stats?.bbox || null));
  return { r, f, res, part, V: r.stats?.volume };
}
const loft = (sections, more = {}) => ({ sections, ruled: false, op: 'add', ...more });

let x;
x = await run('1 pyramid', (p) => loft([sketch(p, square(40)), pt(0, 0, 30)]));
ok(x && near(x.V, 16000), 'pyramid 16000'); freeBuild?.(x?.r);
x = await run('2 cone', (p) => loft([sketch(p, circle(20)), pt(0, 0, 30)]));
ok(x && near(x.V, Math.PI * 400 * 10), 'cone'); ok(x && x.r.faces.length === 2, 'cone: one side face');
x = await run('2b oblique cone', (p) => loft([sketch(p, circle(20)), pt(10, 5, 30)]));
ok(x && near(x.V, Math.PI * 400 * 10), 'oblique cone');
x = await run('3s straight', (p) => loft([sketch(p, square(40)), sketch(p, square(20), 20), pt(0, 0, 40)], { ruled: true }));
ok(x && near(x.V, 20 * (1600 + 400 + 800) / 3 + 8000 / 3), 'frustum + pyramid 21333.33');
x = await run('3c curved', (p) => loft([sketch(p, square(40)), sketch(p, square(20), 20), pt(0, 0, 40)]));
ok(x && x.res.status === 'ok' && x.V > 8000 && x.V < 40000, 'curved sides solid');
x = await run('3d curved circles', (p) => loft([sketch(p, circle(20)), sketch(p, circle(15), 20), pt(0, 0, 40)]));
ok(x && x.res.status === 'ok', 'curved circles');
x = await run('3e straight circles', (p) => loft([sketch(p, circle(20)), sketch(p, circle(10), 20), pt(0, 0, 40)], { ruled: true }));
ok(x && near(x.V, Math.PI * 20 * (400 + 100 + 200) / 3 + Math.PI * 100 * 20 / 3), 'circles straight');
x = await run('3f straight square circle point', (p) => loft([sketch(p, square(40)), sketch(p, circle(10), 20), pt(0, 0, 40)], { ruled: true }));
ok(x && x.res.status === 'ok', 'square-circle-point straight');
x = await run('3g curved square circle point', (p) => loft([sketch(p, square(40)), sketch(p, circle(10), 20), pt(0, 0, 40)]));
ok(x && x.res.status === 'ok', 'square-circle-point curved');
x = await run('4 point first', (p) => loft([pt(0, 0, 30), sketch(p, square(40))]));
ok(x && near(x.V, 16000), 'point first 16000'); ok(x && x.r.faces.some((q) => q.name === x.f.id + '.end'), 'cap named end');
x = await run('half disc', (p) => loft([sketch(p, (s) => { S.addArc(s, [0, 0], [20, 0], [-20, 0]); S.addLine(s, [-20, 0], [20, 0]); }), pt(0, 0, 30)]));
ok(x && near(x.V, Math.PI * 400 * 5), 'half cone');
x = await run('half disc oblique', (p) => loft([sketch(p, (s) => { S.addArc(s, [0, 0], [20, 0], [-20, 0]); S.addLine(s, [-20, 0], [20, 0]); }), pt(7, 9, 30)]));
ok(x && near(x.V, Math.PI * 400 * 5), 'oblique half cone');
x = await run('square end cond', (p) => loft([sketch(p, square(40)), pt(0, 0, 30)], { startCond: { kind: 'square', strength: 1 } }));
ok(x && x.res.status === 'ok' && x.V > 16100, 'nose: the sides leave the square base upright');
x = await run('curved, not in line', (p) => loft([sketch(p, square(40)), sketch(p, square(30), 20), pt(0, 0, 40)]));
ok(x && x.res.status === 'ok' && x.V > 20 * (1600 + 900 + 1200) / 3 + 900 * 20 / 3, 'curved sides bulge past the straight ones');
x = await run('reference point', (p) => { const a = sketch(p, square(40)); const q = P.addFeature(p, 'point', { mode: 'xyz', p: [0, 30, 0] }); return loft([{ point: { kind: 'ref', feature: q.id } }, a]); });
ok(x && near(x.V, 16000), 'reference point, first: 16000');
// a fillet on a base edge after the loft, on a pyramid and on a cone
for (const [label, draw] of [['square', square(40)], ['circle', circle(20)]]) {
  const part = P.newPart('Fillet'); const a = sketch(part, draw);
  const f = P.addFeature(part, 'loft', loft([a, pt(0, 0, 30)]));
  let r = await buildExact(part, K, { checkpoints: false });
  const e = r.edges.find((q) => q.faces.includes(f.id + '.start'));
  const fl = P.addFeature(part, 'fillet', { edges: [{ faces: [...e.faces], at: e.at }], r: 2 });
  r = await buildExact(part, K, { checkpoints: false });
  console.log('fillet', label, r.results.get(fl.id).status, r.results.get(fl.id).message || '', r.stats?.volume);
  ok(r.results.get(fl.id).status !== 'error' && r.stats.volume < (label === 'square' ? 16000 : 12566), 'fillet on a base edge, ' + label);
}
// Cut and New body against a block 60 x 60 x 40 on Top
for (const op of ['cut', 'new']) {
  const part = P.newPart('Block');
  P.addFeature(part, 'extrude', { sketch: sketch(part, square(60)).sketch, depth: 40 });
  const a = sketch(part, square(40));
  const f = P.addFeature(part, 'loft', loft([a, pt(0, 0, 30)], { op }));
  const r = await buildExact(part, K, { checkpoints: false });
  const res = r.results.get(f.id);
  console.log(op, res.status, res.message || '', r.stats?.volume, r.bodies?.length, r.stats?.bodies);
  ok(res.status !== 'error' && near(r.stats.volume, op === 'cut' ? 60 * 60 * 40 - 16000 : 60 * 60 * 40 + 16000), op);
}
const refused = async (label, build, word) => { const y = await run(label, build); ok(y && y.res.status !== 'ok' && y.res.message.includes(word), label + ': ' + y?.res?.message); };
await refused('between', (p) => loft([sketch(p, square(40)), pt(0, 0, 10), sketch(p, square(20), 20)]), 'first or the last');
await refused('flat', (p) => loft([sketch(p, square(40)), pt(50, 0, 0)]), 'no height');
await refused('rails that miss', (p) => loft([sketch(p, square(40)), pt(0, 0, 30)], { rails: [sketch(p, square(5))] }), 'from the point');
await refused('cond at point', (p) => loft([sketch(p, square(40)), pt(0, 0, 30)], { endCond: { kind: 'square', strength: 1 } }), 'at the point');
await refused('both', (p) => loft([pt(0, 0, -30), pt(0, 0, 30)]), 'one end');
await refused('back', (p) => loft([sketch(p, square(40)), sketch(p, square(20), 20), pt(0, 0, 10)]), 'fold back');
// Cut and New body with the free-form tips (smooth sides, a point off the axis), and a condition with the point first
for (const [label, sections] of [['curved', (p) => [sketch(p, square(40)), sketch(p, square(30), 20), pt(0, 0, 40)]], ['oblique cone', (p) => [sketch(p, circle(20)), pt(10, 5, 30)]], ['point first, tangent-free square', (p) => [pt(0, 0, 30), sketch(p, square(40))]]]) {
  for (const op of ['cut', 'new', 'add']) {
    const part = P.newPart('Block');
    P.addFeature(part, 'extrude', { sketch: sketch(part, square(80)).sketch, depth: 60 });
    const f = P.addFeature(part, 'loft', loft(sections(part), { op }));
    const r = await buildExact(part, K, { checkpoints: false });
    const res = r.results.get(f.id);
    console.log(label, op, res.status, res.message || '', r.stats?.volume);
    ok(res.status !== 'error', label + ' ' + op);
  }
}
x = await run('nose, point first', (p) => loft([pt(0, 0, 30), sketch(p, square(40))], { endCond: { kind: 'square', strength: 1 } }));
ok(x && x.res.status === 'ok' && near(x.V, 25600, 1e-3), 'point first: the condition on the outline end is the same nose');
// STEP of a tip loft: flat faces, a cone, and the free-form tips
const { stepOfBuild } = await import(DEV + 'krn-step.js');
for (const [label, sections] of [['plain smooth loft', (p) => [sketch(p, square(40)), sketch(p, square(30), 20), sketch(p, square(10), 40)]], ['pyramid', (p) => [sketch(p, square(40)), pt(0, 0, 30)]], ['cone', (p) => [sketch(p, circle(20)), pt(0, 0, 30)]], ['oblique cone', (p) => [sketch(p, circle(20)), pt(10, 5, 30)]]]) {
  const part = P.newPart('Step'); P.addFeature(part, 'loft', loft(sections(part)));
  try {
    const out = await stepOfBuild(K, await buildExact(part, K, { checkpoints: false }), { name: 'tip' });
    const text = typeof out === 'string' ? out : out?.step || out?.text || '';
    console.log('step', label, Object.keys(out || {}).join(), text.length, (text.match(/ADVANCED_FACE/g) || []).length);
    ok((text.match(/ADVANCED_FACE/g) || []).length >= 2, 'STEP ' + label);
  } catch (e) { ok(false, 'STEP ' + label + ': ' + e.message); }
}
// a corner of the part (a vertex ref) and a sketch's origin as the point
{
  const part = P.newPart('Corner');
  P.addFeature(part, 'extrude', { sketch: sketch(part, square(20)).sketch, depth: 30 });
  let r = await buildExact(part, K, { checkpoints: false });
  const e = r.edges.find((q) => Math.abs(q.a[1] - 30) < 1e-6 && Math.abs(q.b[1] - 30) < 1e-6);
  const a = sketch(part, square(40));
  const f = P.addFeature(part, 'loft', loft([a, { point: { kind: 'vertex', edge: { faces: [...e.faces], at: e.at }, p: [...e.a] } }], { op: 'new' }));
  r = await buildExact(part, K, { checkpoints: false });
  console.log('vertex', r.results.get(f.id).status, r.results.get(f.id).message || '', r.stats.volume);
  ok(r.results.get(f.id).status === 'ok' && near(r.stats.volume, 20 * 20 * 30 + 16000), 'a corner of the part as the point');
}
x = await run('sketch origin', (p) => { const a = sketch(p, square(20), 0), b = sketch(p, square(40), 30); return loft([b, { point: { kind: 'sketch', sketch: a.sketch, entity: 'O' } }]); });
ok(x && near(x.V, 40 * 40 * 30 / 3), 'the origin of a sketch as the point');
{
  const part = P.newPart('Round'); const a = sketch(part, square(40));
  const f = P.addFeature(part, 'loft', loft([a, pt(0, 0, 30)]));
  const back = P.readPart(JSON.parse(P.toJSON(part)));
  ok(JSON.stringify(back.features.find((q) => q.id === f.id).sections) === JSON.stringify(f.sections), 'a point section round-trips');
}
// ---------------------------------------------------------------- MW.1518: guide curves into the point
{
  const SP = await import(DEV + 'sketch.js');
  const front = { kind: 'base', name: 'front' }, right = { kind: 'base', name: 'right' };
  const on = (part, plane, draw) => { const s = SP.newSketch(); draw(s); return { sketch: P.addFeature(part, 'sketch', { plane, sketch: s }).id }; };
  const polygon = (n, r, turn = 0) => (s) => { const q = Array.from({ length: n }, (_, i) => [r * Math.cos(turn + i * 2 * Math.PI / n), r * Math.sin(turn + i * 2 * Math.PI / n)]); q.forEach((a, i) => SP.addLine(s, a, q[(i + 1) % n])); };
  // an arc from (r, y0) to (0, H) with its center on the line y = y0, and its mirror image
  const arcCx = (r, H) => (r * r - H * H) / (2 * r);
  const arcs = (r, H, sides = [1, -1]) => (s) => { const cx = arcCx(r, H); for (const d of sides) { if (d > 0) SP.addArc(s, [cx, 0], [r, 0], [0, H]); else SP.addArc(s, [-cx, 0], [0, H], [-r, 0]); } };
  const R = 20 * Math.SQRT2, H = 60, cx = arcCx(R, H), rad = R - cx;
  const square45 = polygon(4, R);
  const topEdges = (r) => r.edges || [];
  /** distance from a world point to the nearest drawn edge of the body */
  const distTo = async (build, q) => {
    const E = await K.smlib(); void E;
    let best = 1e9;
    for (const e of topEdges(build.r)) { const pts = e.points || e.pts || []; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], ab = a.map((v, k) => b[k] - v), aq = a.map((v, k) => q[k] - v), u = Math.min(1, Math.max(0, ab.reduce((t, v, k) => t + v * aq[k], 0) / (ab.reduce((t, v) => t + v * v, 0) || 1))); best = Math.min(best, Math.hypot(...a.map((v, k) => q[k] - v - u * ab[k]))); } }
    return best;
  };
  const four = (more = {}) => (p) => loft([on(p, top, square45), pt(0, 0, H)], { rails: [on(p, front, arcs(R, H)), on(p, right, arcs(R, H))], ...more });
  const a = await run('g4 four arcs', four());
  ok(a && a.res.status === 'ok' && a.V > 0 && a.r.faces.length === 5, 'four arcs: one body, five faces ' + a?.res?.message);
  ok(a && a.res.gordon?.guides === 4 && a.res.gordon.dev < 1e-3, 'four arcs: four guides followed, dev ' + a?.res?.gordon?.dev);
  // volume: the section at height y is the square through the four arcs, half diagonal x(y) = cx + sqrt(rad² - y²); the sides bulge
  // no further than the corners' square, so V lies between the pyramid and that integral
  let upper = 0;
  for (let i = 0; i < 600; i++) { const y = (i + 0.5) * H / 600, x = cx + Math.sqrt(rad * rad - y * y); upper += 2 * x * x * H / 600; }
  ok(a && a.V > 2 * R * R * H / 3 && Math.abs(a.V - upper) / upper < 0.02, `four arcs: volume ${a?.V}, the corner squares give ${upper}`);
  const a2 = await run('g4 again', four());
  ok(a2 && Math.abs(a2.V - a.V) < 1e-9 * a.V, 'volume stable between two builds');
  // a point on each arc lies on an edge: the topology's own edge curves
  {
    const { tipGuided, splitAtPoint } = await import(DEV + 'loft-tip.js');
    const { sketchCurves } = await import(DEV + 'gordon.js');
    const W = (f) => (u, v) => f(u, v);
    void W;
    const sk = SP.newSketch(); arcs(R, H)(sk);
    const frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }, frame2 = { o: [0, 0, 0], x: [0, 0, -1], y: [0, 1, 0], n: [1, 0, 0] };
    const apex = [0, H, 0];
    const gs = [frame, frame2].flatMap((fr, k) => splitAtPoint(sketchCurves(sk, fr, { label: 'G' }), apex).map((c, i) => ({ name: `G${k} (curve ${i + 1})`, f: c.f, breaks: c.breaks })));
    ok(gs.length === 4, 'two joined arcs through the point are two guides each');
    const corner = [[R, 0, 0], [0, 0, -R], [-R, 0, 0], [0, 0, R]];
    const ring = corner.map((q, i) => ({ kind: 'line', a: q, b: corner[(i + 1) % 4] }));
    const out = tipGuided(N, [ring], apex, gs, { name: 'g' });
    let worst = 0;
    for (const g of gs) for (const q of [0.13, 0.5, 0.87]) {
      const want = g.f(q);
      let best = 1e9;
      for (const e of out.topo.edges) {
        const c = { deg: e.c.degree, knots: e.c.knots, cvs: Array.from({ length: e.c.cps.length / 3 }, (_, i) => e.c.cps.slice(3 * i, 3 * i + 3)), w: e.c.w || null };
        best = Math.min(best, Math.hypot(...want.map((v, k) => v - N.curve.closestParam(c, want).point[k])));
      }
      worst = Math.max(worst, best);
    }
    console.log('arcs to edges, worst', worst);
    ok(worst < 0.01, 'a point of each arc lies on an edge: ' + worst);
    // one guide short by 1 mm
    const short = gs.map((g, i) => (i === 2 ? { ...g, f: (u) => g.f(u * (1 - 1 / 71)) } : g));
    let why = null; try { tipGuided(N, [ring], apex, short, { name: 'g' }); } catch (e) { why = e; }
    ok(why && (why.code === 'short' || why.code === 'order'), 'short guide: ' + why?.code + ' ' + JSON.stringify(why?.vars));
  }
  // a short guide, through the feature: named
  await refused('short guide', (p) => loft([on(p, top, square45), pt(0, 0, H)], { rails: [on(p, front, arcs(R, H, [1])), on(p, right, (s) => { const c = [cx, 0], a1 = Math.asin((H - 1) / rad); SP.addArc(s, c, [R, 0], [c[0] + rad * Math.cos(a1), rad * Math.sin(a1)]); })] }), 'mm from the point');
  // one guide on a circle: the tip leans along a spline
  const one = await run('g1 circle spline', (p) => loft([sketch(p, circle(20)), pt(8, 0, 40)], { rails: [on(p, front, (s) => SP.addSpline(s, [[20, 0], [22, 14], [16, 30], [8, 40]]))] }));
  ok(one && one.res.status === 'ok' && one.V > 0 && one.r.faces.length === 3, 'one spline guide: ' + one?.res?.message);
  ok(one && one.res.gordon.dev < 0.01, 'one guide followed ' + one?.res?.gordon?.dev);
  const oneSq = await run('g1 square', (p) => loft([on(p, top, square45), pt(0, 0, H)], { rails: [on(p, front, arcs(R, H, [1]))] }));
  ok(oneSq && oneSq.res.status === 'ok' && oneSq.V > 2 * R * R * H / 3, 'one guide on a square ' + oneSq?.res?.message);
  // sixteen
  const sixteen = (n) => (p) => {
    const planes = [];
    const base = sketch(p, polygon(n, 20));
    const rails = Array.from({ length: n }, (_, i) => {
      // a guide as a 3-D sketch is not needed: each stands on a plane turned about the up axis
      const ax = P.addFeature(p, 'axis', { mode: 'planes', planes: [front, right] });
      const pl = P.addFeature(p, 'plane', { mode: 'angle', planes: [front], axis: { kind: 'ref', feature: ax.id }, angle: (360 * i) / n });
      planes.push(pl);
      return on(p, { kind: 'ref', feature: pl.id }, arcs(20, 40, [1]));
    });
    return loft([base, pt(0, 0, 40)], { rails });
  };
  let t0 = Date.now();
  const s16 = await run('g16', sixteen(16));
  console.log('sixteen ms', Date.now() - t0);
  ok(s16 && s16.res.status === 'ok' && s16.res.gordon?.guides === 16 && s16.r.faces.length === 17, 'sixteen guides ' + s16?.res?.message);
  await refused('seventeen', sixteen(17), 'sixteen');
  // two sections and the point, four guides through all, start square and tangent
  const R2 = 14 * Math.SQRT2, y2 = 30;
  const x2 = cx + Math.sqrt(rad * rad - y2 * y2);
  const two = (more = {}) => (p) => loft([on(p, top, square45), sketch(p, polygon(4, x2), y2), pt(0, 0, H)], { rails: [on(p, front, arcs(R, H)), on(p, right, arcs(R, H))], ...more });
  const tw = await run('g2sec', two());
  ok(tw && tw.res.status === 'ok' && tw.r.faces.length === 5 && Math.abs(tw.V - a.V) / a.V < 0.05, 'two sections and the point ' + tw?.res?.message);
  void R2;
  const sq = await run('g2sec square start', two({ startCond: { kind: 'square', strength: 1 } }));
  ok(sq && sq.res.status === 'ok', 'square start, arcs that leave upright ' + sq?.res?.message);   // the arcs' center is on the base: they leave it upright
  // tangent to a boss under the base: its walls go straight up into the loft
  const tg = await run('g2sec tangent', (p) => { P.addFeature(p, 'extrude', { sketch: on(p, top, square45).sketch, depth: 10, reverse: true }); return two({ startCond: { kind: 'tangent', strength: 1 } })(p); });
  ok(tg && tg.res.status === 'ok', 'tangent start ' + tg?.res?.message);
  // guides that cross away from the point
  await refused('cross', (p) => loft([sketch(p, circle(20)), pt(0, 0, 40)], { rails: [on(p, front, (s) => SP.addSpline(s, [[20, 0], [-6, 20], [0, 40]])), on(p, front, (s) => SP.addSpline(s, [[-20, 0], [6, 20], [0, 40]]))] }), 'crosses');
  await refused('ruled with guides', four({ ruled: true }), 'Ruled');
  // the point first
  const pf = await run('g point first', (p) => loft([pt(0, 0, H), on(p, top, square45)], { rails: [on(p, front, arcs(R, H)), on(p, right, arcs(R, H))] }));
  ok(pf && pf.res.status === 'ok' && near(pf.V, a.V, 1e-6), 'point first, same solid ' + pf?.V);
  // save and reopen
  const back = P.readPart(JSON.parse(P.toJSON(a.part)));
  const rb = await buildExact(back, K, { checkpoints: false });
  ok(near(rb.stats.volume, a.V, 1e-9), 'saved, reopened, rebuilt ' + rb.stats.volume);
  const { stepOfBuild: stepOf } = await import(DEV + 'krn-step.js');
  for (const [label, b] of [['four arcs', a], ['circle spline', one]]) {
    try { const out = await stepOf(K, await buildExact(b.part, K, { checkpoints: false }), { name: 'tip' }); const text = typeof out === 'string' ? out : out?.text || out?.step || ''; console.log('step', label, Object.keys(out || {}).join(), JSON.stringify({ ...out, text: undefined, step: undefined }).slice(0, 300), (text.match(/ADVANCED_FACE/g) || []).length, (text.match(/CLOSED_SHELL/g) || []).length); ok((text.match(/ADVANCED_FACE/g) || []).length >= 3 && /MANIFOLD_SOLID_BREP|FACETED_BREP/.test(text), 'STEP ' + label); }
    catch (e) { ok(false, 'STEP ' + label + ' ' + e.message); }
  }
}
console.log(`${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
