#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-ref-face-edge.mjs — 0.16 MW.1548: reference planes, axes and points from picked faces and edges, on the mesh kernel
 * and on the Exact Solids build. The block: 60 × 40 × 20, a hole of 10 along Z at (20, 15), the edge at (60, 40) filleted at 8.
 * Every number below is worked out from those sizes, not from either kernel.
 *   node tools/partcraft-test/test-ref-face-edge.mjs [--verbose]
 */
import { block, builders, S, P, B, V } from './mw1548-block.mjs';

const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, t = 1e-6) => !!a && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= t);
const front = { kind: 'base', name: 'front' }, top = { kind: 'base', name: 'top' }, right = { kind: 'base', name: 'right' };

for (const kernel of ['default', 'exact']) {
  console.log('\n== ' + kernel);
  const build = builders[kernel];
  const { part, extrude } = await block(build);
  const r0 = await build(part);
  const want = (list, what) => { const x = list.find(what); if (!x) throw new Error('not found: ' + what); return x; };
  const faces = {
    top: B.faceRef(want(r0.faces, (f) => f.type === 'plane' && f.n[2] > 0.99)),
    side: B.faceRef(want(r0.faces, (f) => f.type === 'plane' && f.n[0] < -0.99)),
    hole: B.faceRef(want(r0.faces, (f) => f.type === 'cylinder' && Math.abs(f.r - 5) < 1e-6)),
    fillet: B.faceRef(want(r0.faces, (f) => f.type === 'cylinder' && Math.abs(f.r - 8) < 1e-6)),
  };
  const z = (e, h) => Math.abs(e.a[2] - h) < 1e-6 && Math.abs(e.b[2] - h) < 1e-6;
  const edges = {
    topX: B.edgeRef(want(r0.edges, (e) => e.type === 'line' && z(e, 20) && Math.abs(e.a[1]) < 1e-6 && Math.abs(e.b[1]) < 1e-6)),
    topY: B.edgeRef(want(r0.edges, (e) => e.type === 'line' && z(e, 20) && Math.abs(e.a[0]) < 1e-6 && Math.abs(e.b[0]) < 1e-6)),
    hole: B.edgeRef(want(r0.edges, (e) => e.type === 'circle' && z(e, 20) && Math.abs(e.circ.r - 5) < 1e-6)),
    arc: B.edgeRef(want(r0.edges, (e) => e.type === 'circle' && z(e, 20) && Math.abs(e.circ.r - 8) < 1e-6)),
  };
  /** Adds one reference feature, builds, returns { g, msg, status }; the feature is taken out again. */
  const ref = async (type, props) => {
    const p = P.readPart(P.toJSON(part)), f = P.addFeature(p, type, props);
    const back = P.readPart(P.toJSON(p));   // the file format takes what was written
    const r = await build(back), res = r.results.get(f.id);
    return { g: r.refGeom.get(f.id), msg: res.message || res.warning || '', status: res.status };
  };
  const fx = (...p) => ({ kind: 'fixed', p });
  const vtx = (edge, p) => ({ kind: 'vertex', edge, p });

  // axis
  let x = await ref('axis', { mode: 'edge', edge: edges.topX });
  ok(x.status === 'ok' && near(x.g.d, [1, 0, 0]) && near(x.g.o.slice(1), [0, 20]), `axis along the top edge: ${x.g?.d} through ${x.g?.o} ${x.msg}`);
  x = await ref('axis', { mode: 'edge', edge: edges.hole });
  ok(x.status === 'ok' && near(x.g.d, [0, 0, 1]) && near(x.g.o, [20, 15, 20]), `axis of the circular edge: ${x.g?.d} ${x.g?.o} ${x.msg}`);
  x = await ref('axis', { mode: 'cyl', face: faces.hole });
  ok(x.status === 'ok' && near(x.g.d, [0, 0, 1]) && near(x.g.o, [20, 15, 10]), `axis of the hole wall: ${x.g?.d} ${x.g?.o} ${x.msg}`);
  x = await ref('axis', { mode: 'cyl', face: faces.fillet });
  ok(x.status === 'ok' && near(x.g.d, [0, 0, 1]) && near(x.g.o, [52, 32, 10]), `axis of the fillet: ${x.g?.d} ${x.g?.o} ${x.msg}`);
  x = await ref('axis', { mode: 'cyl', face: faces.top });
  ok(x.status === 'failed' || x.status === 'error' ? /not a cylinder/.test(x.msg) : false, `a flat face has no axis: ${x.status} ${x.msg}`);
  x = await ref('axis', { mode: 'par', edge: edges.topX, points: [fx(1, 2, 3)] });
  ok(x.status === 'ok' && near(x.g.d.map(Math.abs), [1, 0, 0]) && near(x.g.o, [1, 2, 3]), `axis parallel to an edge: ${x.g?.d} ${x.msg}`);
  x = await ref('axis', { mode: '2pt', points: [vtx(edges.topX, [0, 0, 20]), vtx(edges.topX, [60, 0, 20])] });
  ok(x.status === 'ok' && near(x.g.d, [1, 0, 0]), `axis through two corners ${x.msg}`);
  x = await ref('axis', { mode: 'normal', planes: [{ kind: 'face', feature: extrude.id, face: 'end' }], points: [fx(5, 6, 7)] });
  ok(x.status === 'ok' && near(x.g.d, [0, 0, 1]), `axis square to the top face ${x.msg}`);
  x = await ref('axis', { mode: 'planes', planes: [right, front] });
  ok(x.status === 'ok', `axis where two planes meet ${x.msg}`);
  x = await ref('axis', { mode: 'planes', planes: [{ kind: 'face', feature: extrude.id, face: 'named', name: faces.top.name }, right] });
  ok(x.status === 'ok' && near(x.g.d, [0, 1, 0]) && Math.abs(x.g.o[2] - 20) < 1e-6, `a named flat face in a plane slot: ${x.g?.d} ${x.g?.o} ${x.msg}`);

  // plane square to an edge at a point
  for (const [name, edge] of [['hole circle', edges.hole], ['fillet arc', edges.arc]]) {
    const c = name === 'hole circle' ? [20, 15, 20] : [52, 32, 20], rad = name === 'hole circle' ? 5 : 8;
    const p = [c[0] + rad * Math.cos(0.7), c[1] + rad * Math.sin(0.7), 20];
    x = await ref('plane', { mode: 'normal', edge, points: [fx(p[0] + 0.3 * Math.cos(0.7), p[1] + 0.3 * Math.sin(0.7), 24)] });
    const dot = x.g ? V.dot(x.g.frame.n, V.norm(V.sub(x.g.center, c))) : NaN;
    ok(x.status === 'ok' && Math.abs(dot) < 1e-6 && near(x.g.center, p) && Math.abs(x.g.frame.n[2]) < 1e-9, `square to the ${name}: normal · radius ${dot}, through ${x.g?.center} ${x.msg}`);
    ok(x.g && near(x.g.frame.n, [-Math.sin(0.7), Math.cos(0.7), 0]), `its normal is the tangent, the same in both kernels: ${x.g?.frame.n}`);
  }
  x = await ref('plane', { mode: 'normal', edge: edges.topX, points: [fx(12, 3, 30)] });
  ok(x.status === 'ok' && near(x.g.frame.n, [1, 0, 0]) && near(x.g.center, [12, 0, 20]), `square to a straight edge: ${x.g?.frame.n} at ${x.g?.center} ${x.msg}`);
  x = await ref('plane', { mode: 'edgept', edge: edges.topX, points: [fx(0, 40, 0)] });
  ok(x.status === 'ok' && near(x.g.frame.n.map(Math.abs), [0, 1 / Math.sqrt(5), 2 / Math.sqrt(5)]), `through an edge and a point: ${x.g?.frame.n} ${x.msg}`);
  x = await ref('plane', { mode: 'midnormal', edge: edges.topX });
  ok(x.status === 'ok' && near(x.g.frame.n, [1, 0, 0]) && near(x.g.center, [30, 0, 20]), `square to an edge at its middle: ${x.g?.center} ${x.msg}`);
  x = await ref('plane', { mode: 'midnormal', edge: edges.hole });
  ok(x.status === 'ok' && Math.abs(V.dot(x.g.frame.n, V.norm(V.sub(x.g.center, [20, 15, 20])))) < 1e-6, `square to a circle half way round it ${x.msg}`);
  x = await ref('plane', { mode: 'angle', planes: [{ kind: 'face', feature: extrude.id, face: 'end' }], axis: { kind: 'world', axis: 'x' }, angle: 30 });
  ok(x.status === 'ok', `at an angle from a face ${x.msg}`);
  x = await ref('plane', { mode: '3pt', points: [vtx(edges.topX, [0, 0, 20]), vtx(edges.topX, [60, 0, 20]), vtx(edges.topY, [0, 40, 20])] });
  ok(x.status === 'ok' && near(x.g.frame.n.map(Math.abs), [0, 0, 1]), `through three corners ${x.msg}`);
  x = await ref('plane', { mode: 'offset', planes: [{ kind: 'face', feature: extrude.id, face: 'named', name: faces.side.name }], d: 2 });
  ok(x.status === 'ok' && near(x.g.frame.n, [-1, 0, 0]) && Math.abs(x.g.frame.o[0] + 2) < 1e-6, `offset from a named flat face ${x.g?.frame.o} ${x.msg}`);
  x = await ref('plane', { mode: 'mid', planes: [{ kind: 'face', feature: extrude.id, face: 'end' }, { kind: 'face', feature: extrude.id, face: 'start' }] });
  ok(x.status === 'ok' && Math.abs(x.g.center[2] - 10) < 1e-6, `midplane of two faces ${x.msg}`);

  // tangent: flat face, hole wall, fillet
  x = await ref('plane', { mode: 'tangent', face: faces.top, points: [fx(10, 30, 45)] });
  ok(x.status === 'ok' && near(x.g.frame.n, [0, 0, 1]) && near(x.g.center, [10, 30, 20]) && Math.abs(x.g.dist - 25) < 1e-6, `tangent to the top face ${x.g?.center} ${x.g?.dist} ${x.msg}`);
  x = await ref('plane', { mode: 'tangent', face: faces.fillet, points: [fx(62, 42, 8)] });
  const t45 = 52 + 8 * Math.SQRT1_2;
  ok(x.status === 'ok' && near(x.g.frame.n, [Math.SQRT1_2, Math.SQRT1_2, 0]) && near(x.g.center, [t45, t45 - 20, 8]), `tangent to the fillet ${x.g?.center} ${x.msg}`);

  // points
  x = await ref('point', { mode: 'center', edge: edges.hole });
  ok(x.status === 'ok' && near(x.g.p, [20, 15, 20]), `center of the hole edge ${x.g?.p} ${x.msg}`);
  x = await ref('point', { mode: 'mid', edge: edges.topX });
  ok(x.status === 'ok' && near(x.g.p, [30, 0, 20]), `middle of an edge ${x.g?.p} ${x.msg}`);
  x = await ref('point', { mode: 'mid', edge: edges.arc });
  ok(x.status === 'ok' && near(x.g.p, [52 + 8 * Math.SQRT1_2, 32 + 8 * Math.SQRT1_2, 20]), `middle of an arc ${x.g?.p} ${x.msg}`);
  x = await ref('point', { mode: 'at', points: [vtx(edges.topX, [60, 0, 20])] });
  ok(x.status === 'ok' && near(x.g.p, [60, 0, 20]), `at a corner ${x.msg}`);
  x = await ref('point', { mode: 'share', edge: edges.topX, along: 0.25 });
  ok(x.status === 'ok' && near(x.g.p, [15, 0, 20]), `a quarter along an edge ${x.g?.p} ${x.msg}`);
  x = await ref('point', { mode: 'share', edge: edges.arc, along: 2, byLength: true });
  ok(x.status === 'ok' && Math.abs(V.len(V.sub(x.g.p, [52, 32, 20])) - 8) < 1e-9 && near(x.g.p, [52 + 8 * Math.cos(0.25), 32 + 8 * Math.sin(0.25), 20]), `2 mm along the arc ${x.g?.p} ${x.msg}`);
  x = await ref('point', { mode: 'edges', edge: edges.topX, edge2: edges.topY });
  ok(x.status === 'ok' && near(x.g.p, [0, 0, 20]), `where two edges meet ${x.g?.p} ${x.msg}`);
  x = await ref('point', { mode: 'meet', edge: edges.hole, planes: [{ kind: 'fixed', o: [20, 0, 0], x: [0, 1, 0], y: [0, 0, 1], n: [1, 0, 0] }] });
  ok(x.status === 'ok' && Math.abs(x.g.p[0] - 20) < 1e-9 && Math.abs(Math.abs(x.g.p[1] - 15) - 5) < 1e-9, `the hole edge crosses a plane ${x.g?.p} ${x.msg}`);
  x = await ref('point', { mode: 'meet', edge: edges.topX, face: faces.side });
  ok(x.status === 'ok' && near(x.g.p, [0, 0, 20]), `an edge meets a face ${x.g?.p} ${x.msg}`);
  x = await ref('point', { mode: 'meet', edge: edges.topX, face: faces.hole });
  ok(x.status !== 'ok' && /misses/.test(x.msg), `a line that misses the hole says so: ${x.msg}`);
  x = await ref('point', { mode: 'meet', axis: { kind: 'fixed', o: [0, 15, 10], d: [1, 0, 0] }, face: faces.hole });
  ok(x.status === 'ok' && Math.abs(Math.abs(x.g.p[0] - 20) - 5) < 1e-9, `an axis meets the hole wall ${x.g?.p} ${x.msg}`);
  x = await ref('point', { mode: 'planes3', planes: [right, top, { kind: 'face', feature: extrude.id, face: 'end' }] });
  ok(x.status === 'ok' && near(x.g.p, [0, 0, 20]), `three planes meet ${x.g?.p} ${x.msg}`);

  // lost picks say which
  x = await ref('axis', { mode: 'cyl', face: { name: faces.hole.name + 'x', at: [0, 0, 0] } });
  ok(x.status !== 'ok' && /gone/.test(x.msg), `a lost face: ${x.msg}`);
  x = await ref('axis', { mode: 'edge', edge: { faces: ['f2.end', 'f2.nothing'], at: [0, 0, 0] } });
  ok(x.status !== 'ok' && /gone/.test(x.msg), `a lost edge: ${x.msg}`);

  // the block made 30 high: what was picked follows
  {
    const p = P.readPart(P.toJSON(part));
    const a = P.addFeature(p, 'axis', { mode: 'edge', edge: edges.topX }), h = P.addFeature(p, 'axis', { mode: 'cyl', face: faces.fillet });
    const n = P.addFeature(p, 'plane', { mode: 'normal', edge: edges.hole, points: [fx(25, 15, 20)] });
    const rv = P.addFeature(p, 'sketch', { plane: { kind: 'ref', feature: n.id }, sketch: (() => { const s = S.newSketch(); S.addCircle(s, [0, 0], 2); return s; })() });
    p.features.find((f) => f.id === extrude.id).depth = 30;
    const r = await build(p);
    ok(Math.abs(r.refGeom.get(a.id).o[2] - 30) < 1e-6 && Math.abs(r.refGeom.get(n.id).center[2] - 30) < 1e-6 && near(r.refGeom.get(h.id).o, [52, 32, 15]) && r.results.get(rv.id).status === 'ok', `height 30: axes, plane and the sketch on it follow (${r.refGeom.get(a.id)?.o} ${r.refGeom.get(h.id)?.o} ${[...r.results.values()].map((q) => q.message).filter(Boolean)})`);
  }
  // a free-form edge: the ellipse where a slanted cut meets a cylinder of radius 8 (z = 14 + y / 2), and (mesh kernel) a spline
  {
    const p = P.newPart('Slant'), sk = S.newSketch(), tri = S.newSketch();
    S.addCircle(sk, [0, 0], 8);
    const s1 = P.addFeature(p, 'sketch', { plane: front, sketch: sk });
    P.addFeature(p, 'extrude', { sketch: s1.id, depth: 20 });
    const a = S.addLine(tri, [-8, -12], [-20, 12]), b = S.addLine(tri, a.p2, [-30, -12]);
    S.addLine(tri, b.p2, a.p1);
    const s2 = P.addFeature(p, 'sketch', { plane: right, sketch: tri });
    P.addFeature(p, 'extrude', { sketch: s2.id, depth: 40, end: 'mid', op: 'cut' });
    const r1 = await build(p), e = r1.edges.find((x) => x.type === 'curve');
    ok(!!e, `a free-form edge: ${r1.edges.map((x) => x.type)} ${[...r1.results.values()].map((q) => q.message).filter(Boolean)}`);
    if (e) {
      const ref2 = B.edgeRef(e), pick = [20, 3, 30];
      const n = P.addFeature(p, 'plane', { mode: 'normal', edge: ref2, points: [fx(...pick)] });
      const x = P.addFeature(p, 'axis', { mode: 'edge', edge: ref2 });
      const r2 = await build(p), g = r2.refGeom.get(n.id);
      const onIt = g ? [Math.hypot(g.center[0], g.center[1]) - 8, g.center[2] - 14 - g.center[1] / 2] : [NaN, NaN];
      // the ellipse's own direction at that point: along (−y, x, x / 2)
      const c = g?.center || [0, 0, 0], tan = V.norm([-c[1], c[0], c[0] / 2]), lean = g ? V.len(V.cross(tan, g.frame.n)) : NaN;
      const tol = kernel === 'exact' ? 1e-6 : 0.06;
      ok(r2.results.get(n.id).status === 'ok' && onIt.every((v) => Math.abs(v) < tol) && lean < tol && !!g.approx === (kernel === 'default'), `square to an ellipse: off ${onIt}, lean ${lean}, approx ${g?.approx} ${r2.results.get(n.id).message || ''}`);
      ok(/plane square to the edge/.test(r2.results.get(x.id).message || ''), `a free curve has no axis: ${r2.results.get(x.id).message}`);
    }
  }
  if (kernel === 'default') {
    const p = P.newPart('Curve'), sk = S.newSketch();
    const a = S.addSpline(sk, [[0, 20], [10, 27], [20, 22], [30, 20]]);
    const l1 = S.addLine(sk, a.pts[3], [30, 0]), l2 = S.addLine(sk, l1.p2, [0, 0]);
    S.addLine(sk, l2.p2, a.pts[0]);
    const sf = P.addFeature(p, 'sketch', { plane: front, sketch: sk });
    P.addFeature(p, 'extrude', { sketch: sf.id, depth: 10 });
    const r1 = await build(p), e = r1.edges.find((x) => x.type === 'curve' && Math.abs(x.a[2] - 10) < 1e-6 && Math.abs(x.b[2] - 10) < 1e-6);
    ok(!!e, `a spline edge: ${r1.edges.map((x) => x.type)}`);
    if (e) {
      const n = P.addFeature(p, 'plane', { mode: 'normal', edge: B.edgeRef(e), points: [fx(10, 30, 10)] });
      const m = P.addFeature(p, 'point', { mode: 'mid', edge: B.edgeRef(e) });
      const r2 = await build(p), g = r2.refGeom.get(n.id);
      const off = g ? V.dot(g.frame.n, V.sub([10, 30, 10], g.center)) : NaN;
      ok(g && Math.abs(off) < 0.2 && g.approx && V.len(V.sub(g.center, [10, 27, 10])) < 1, `square to a spline: off ${off}, at ${g?.center} ${r2.results.get(n.id).message || ''}`);
      ok(r2.results.get(m.id).status === 'ok' && r2.refGeom.get(m.id).p[1] > 19, `middle of a spline edge ${r2.refGeom.get(m.id)?.p}`);
    }
  }
  for (const shape of ['cone', 'ball']) {
    const p = P.newPart(shape), sk = S.newSketch();
    if (shape === 'ball') { const a = S.addArc(sk, [0, 0], [20, 0], [-20, 0]); S.addLine(sk, a.e, a.s); }
    else { const a = S.addLine(sk, [0, 0], [30, 0]), b = S.addLine(sk, a.p2, [30, 10]), c = S.addLine(sk, b.p2, [0, 20]); S.addLine(sk, c.p2, a.p1); }
    const sf = P.addFeature(p, 'sketch', { plane: front, sketch: sk });
    P.addFeature(p, 'revolve', { sketch: sf.id, axis: { kind: 'world', axis: 'x' }, angle: 360 });
    const r1 = await build(p), face = r1.faces.find((q) => q.type === (shape === 'ball' ? 'sphere' : 'cone'));
    ok(!!face, `${shape} face: ${r1.faces.map((q) => q.type)}`);
    if (!face) continue;
    const at = shape === 'ball' ? [0, 30, 0] : [15, 25, 0];
    const t = P.addFeature(p, 'plane', { mode: 'tangent', face: B.faceRef(face), points: [fx(...at)] });
    const r2 = await build(p), g = r2.refGeom.get(t.id);
    // the cone's side runs from (30, 10) to (0, 20): its outward normal is (1, 3) / √10, the foot of (15, 25) on it is (12, 16)
    const want = shape === 'ball' ? { n: [0, 1, 0], p: [0, 20, 0] } : { n: [1 / Math.sqrt(10), 3 / Math.sqrt(10), 0], p: [0, 0, 0] };
    if (shape === 'cone') { const d = ((15 - 30) * -3 + (25 - 10) * 1) / 10; want.p = [30 - 3 * d, 10 + d, 0]; }
    ok(r2.results.get(t.id).status === 'ok' && near(g.frame.n, want.n) && near(g.center, want.p), `tangent to the ${shape}: ${g?.frame.n} at ${g?.center}, want ${want.n} at ${want.p} ${r2.results.get(t.id).message || ''}`);
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
