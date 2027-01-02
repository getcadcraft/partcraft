#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-s3d-meet.mjs — ORS4.25: intersection curves of the 3D sketch (face-meet.js, sketch3d.js): where a face of the model
 * meets a plane or another face, as a path that follows the model. Expected places are hand arithmetic on plates, bosses and pipes;
 * for curves with no closed form every point is put into the equations of both surfaces. Then the step on both engines: it follows a
 * changed size, keeps its shape with a warning when a face is gone, says when the number of pieces changed, goes through a file, and
 * carries a pipe and a sweep.
 *   node bin/test-partcraft-s3d-meet.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/')).href;
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL('lang/en.json', DEV), 'utf8')) });
const P = await import(DEV + 'part.js'), SK = await import(DEV + 'sketch.js'), SH = await import(DEV + 'shape.js'), B = await import(DEV + 'brep.js');
const S = await import(DEV + 'sketch3d.js'), F = await import(DEV + 'face-meet.js'), C = await import(DEV + 'nurbs/curve.js');
const R = await import(DEV + 'path-runs.js'), L = await import(DEV + 'loft-section3.js');
const { regenerate } = await import(DEV + 'kernel.js'), { buildExact, Fallback } = await import(DEV + 'krn-build.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js'), { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const M = await (await import(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)).default(); M.setup();
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { throw new Error('smlib is not used by these parts'); } };

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((v, i) => v - b[i]);
const mesh = (part) => regenerate(part, M, { checkpoints: false });
const exact = async (part) => { try { return await buildExact(part, K, { checkpoints: false }); } catch (e) { if (e instanceof Fallback) return { fell: `${e.why}: ${e.vars?.label || ''} ${e.vars?.error || ''}`, results: new Map(), faces: [], stats: {} }; throw e; } };
const top = { kind: 'base', name: 'top' }, front = { kind: 'base', name: 'front' };
const sketch = (part, draw, plane = top) => { const sk = SK.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }).id; };
const extrude = (part, draw, depth, more = {}, plane = top) => P.addFeature(part, 'extrude', { sketch: sketch(part, draw, plane), depth, ...more });
/** A flat side of the tests: z = d (the plate of the tests lies at z from -40 to 0, its top at y = 10). */
const atZ = (d) => F.planeSide({ o: [0, 0, d], n: [0, 0, 1] });
const why = (fn) => { try { fn(); return 'made'; } catch (e) { return e.why || e.message; } };
/** Points along a piece. */
const along = (curve, n = 40) => S.curvePoints(S.meetNurbs({ curve }), n);

/** A plate 60 x 40 x 10 with a hole of 10 mm at (15, 20) and a boss of 20 mm, 12 high, at (42, 20). */
function plate(holeR = 5) {
  const part = P.newPart('Plate');
  const a = extrude(part, (sk) => { SK.addRect(sk, [0, 0], [60, 40]); if (holeR) SK.addCircle(sk, [15, 20], holeR); }, 10);
  const b = extrude(part, (sk) => SK.addCircle(sk, [42, 20], 10), 12, { op: 'add' }, { kind: 'face', feature: a.id, face: 'end' });
  return { part, a, b };
}
const pick = (r, test) => r.faces.findIndex(test);
const isTop = (f) => f.type === 'plane' && f.n[1] > 0.9 && Math.abs(f.o[1] - 10) < 1e-9, round = (r) => (f) => f.type === 'cylinder' && Math.abs(f.r - r) < 1e-9;

// ---------------------------------------------------------------- the curves, by hand
{
  const r = mesh(plate().part), side = (test) => F.faceIn(r, pick(r, test));
  const cut = F.meet(side(isTop), atZ(-20)).map((p) => p.curve), xs = cut.map((c) => [c.a[0], c.b[0]].sort((x, y) => x - y)).sort((x, y) => x[0] - y[0]);
  ok(cut.length === 3 && cut.every((c) => c.kind === 'line' && [c.a, c.b].every((p) => Math.abs(p[1] - 10) < 1e-9 && Math.abs(p[2] + 20) < 1e-9)), 'the top and a plane through the hole and the boss: three lines at y 10, z -20');
  ok(JSON.stringify(xs.map((x) => x.map((v) => +v.toFixed(6)))) === '[[0,10],[20,32],[52,60]]', 'they stop at the hole and at the boss: ' + JSON.stringify(xs));
  const walls = F.meet(side(round(10)), atZ(-20)).map((p) => p.curve);
  ok(walls.length === 2 && walls.every((c) => c.kind === 'line' && Math.abs(Math.abs(c.a[1] - c.b[1]) - 12) < 1e-9 && Math.abs(Math.abs(c.a[0] - 42) - 10) < 1e-9), 'the boss and a plane on its axis: two lines 12 long');
  const ring = F.meet(side(round(10)), F.planeSide({ o: [0, 15, 0], n: [0, 1, 0] })).map((p) => p.curve);
  ok(ring.length === 1 && ring[0].kind === 'circle' && Math.abs(ring[0].r - 10) < 1e-9 && dist(ring[0].c, [42, 15, -20]) < 1e-9, 'the boss and a plane square to it: a circle of radius 10');
  const edge = F.meet(side(isTop), side(round(10))).map((p) => p.curve);
  ok(edge.length === 1 && edge[0].kind === 'circle' && dist(edge[0].c, [42, 10, -20]) < 1e-9, 'two faces of one body meet in their shared edge');
  // a plane leaning 45 degrees: an ellipse, half axes 10 and 10·√2, circumference by the trapezoid rule on its own parameters
  const q = Math.SQRT1_2, lean = F.meet(side(round(10)), F.planeSide({ o: [42, 16, -20], n: [q * 0.5, Math.sqrt(1 - q * q * 0.25), 0] }));
  ok(lean.length === 1 && S.meetClosed(lean[0]), 'the boss and a leaning plane: one closed curve');
  const t = Math.tan(Math.acos(Math.sqrt(1 - q * q * 0.25))), long = 10 * Math.hypot(1, t), n = 2000;
  let around = 0; for (let i = 0; i < n; i++) { const w = (2 * Math.PI * i) / n; around += Math.hypot(long * Math.sin(w), 10 * Math.cos(w)) * ((2 * Math.PI) / n); }
  ok(Math.abs(S.meetLength(lean[0]) - around) < 1e-5, `an ellipse of the right length: ${S.meetLength(lean[0])} and ${around}`);
  ok(why(() => F.meet(side(isTop), F.planeSide({ o: [5, 10, -5], n: [0, 1, 0] }))) === 'same', 'the plane the face lies in is refused');
  ok(why(() => F.meet(side(round(5)), side(round(10)))) === 'apart', 'the hole and the boss do not meet');
  ok(why(() => F.meet(side(round(10)), F.planeSide({ o: [52, 0, 0], n: [1, 0, 0] }))) === 'touch', 'a plane along the boss only touches it');
  ok(why(() => F.meet(atZ(0), F.planeSide({ o: [0, 0, 0], n: [1, 0, 0] }))) === 'planes', 'two planes are refused');
}
// two pipes, radius 8 along y and radius 5 along z, joined into one body and as two bodies (only the exact engine keeps two)
for (const [op, build] of [['add', mesh], ['add', exact], ['new', exact]]) {
  const part = P.newPart('Pipes');
  extrude(part, (sk) => SK.addCircle(sk, [0, 0], 8), 40);
  extrude(part, (sk) => SK.addCircle(sk, [0, 20], 5), 30, { op }, front);
  const r = await build(part), m = F.meet(F.faceIn(r, pick(r, round(8))), F.faceIn(r, pick(r, round(5))));
  const off = Math.max(...m.flatMap((p) => along(p.curve).map((v) => Math.max(Math.abs(Math.hypot(v[0], v[2]) - 8), Math.abs(Math.hypot(v[0], v[1] - 20) - 5)))));
  ok(m.length === 1 && S.meetClosed(m[0]) && off < 1e-5, `two pipes (${op}, ${build.name}): ${m.length} closed curve within ${off.toExponential(1)} mm of both walls`);
}

// ---------------------------------------------------------------- a path over neighbouring faces, one of them a fillet
/**
 * A bar 40 x 30 x 20 with one long upper edge rounded by 6, a plane across its middle, and a 3D sketch of where the plane meets the
 * top, the round and the side. `drawn`: the round is in the bar's outline; else it is a Fillet step (in Node only the mesh engine has it).
 */
function across(drawn) {
  const part = P.newPart('Bar'), right = { kind: 'base', name: 'right' };
  let cut = right, d = 0;
  if (drawn) {
    extrude(part, (sk) => { SK.addLine(sk, [-15, 0], [15, 0]); SK.addLine(sk, [15, 0], [15, 14]); SK.addArc(sk, [9, 14], [15, 14], [9, 20]); SK.addLine(sk, [9, 20], [-15, 20]); SK.addLine(sk, [-15, 20], [-15, 0]); }, 40, {}, right);
    const x = mesh(part).faces.map((f) => f.at[0]); d = (Math.min(...x) + Math.max(...x)) / 2;
    cut = { kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [right], d }).id };
  } else {
    P.addFeature(part, 'shape', { ...SH.SHAPE_DEFAULTS.shape('box'), kind: 'box', plane: top, length: 40, width: 30, height: 20 });
    P.addFeature(part, 'fillet', { edges: [B.edgeRef(mesh(part).edges.find((e) => Math.abs(e.at[1] - 20) < 1e-9 && Math.abs(e.at[0]) < 1e-9 && e.at[2] > 1))], r: 6 });
  }
  const r = mesh(part), sk = S.newSketch3d(), bend = pick(r, (f) => f.type === 'cylinder'), side = Math.sign(r.faces[bend].at[2]);
  const faces = [pick(r, (f) => f.type === 'plane' && f.n[1] > 0.9), bend, pick(r, (f) => f.type === 'plane' && f.n[2] * side > 0.9)];
  for (const i of faces) S.addMeets(sk, [cut, B.faceRef(r.faces[i])], F.meet(F.planeSide({ o: [d, 0, 0], n: [1, 0, 0] }), F.faceIn(r, i)));
  return { part, d, sk, r, s3: P.addFeature(part, 'sketch3d', { sketch3d: sk }) };
}
for (const drawn of [false, true]) {
  const x = across(drawn), what = drawn ? 'a drawn round' : 'a fillet', k = x.sk.meets.map((m) => m.curve.kind).join();
  ok(k === 'line,arc,line' && x.sk.meets.map((m) => m.id).join() === 'X1,X2,X3', `${what}: over the top, the round and the side: ${k}`);
  const ends = S.pathSegments(x.sk).flatMap((s) => [s.a, s.b]), lone = ends.filter((p, i) => !ends.some((q, j) => i !== j && dist(p, q) < 1e-6));
  ok(lone.length === 2 && lone.every((p) => Math.abs(p[0] - x.d) < 1e-9) && lone.map((p) => p[1]).sort((p, q) => p - q).every((y, i) => Math.abs(y - 20 * i) < 1e-9), `${what}: joined end to end, from the back of the top to the foot: ${JSON.stringify(lone)}`);
  const len = x.sk.meets.reduce((s, m) => s + S.meetLength(m), 0), want = 24 + 3 * Math.PI + 14;
  ok(Math.abs(len - want) < 1e-6, `${what}: 24 + a quarter turn of 6 + 14: ${len} and ${want}`);
  ok(R.polylines3d(x.sk).length === 3, 'the view draws three curves');
  const body = 40 * (30 * 20 - (1 - Math.PI / 4) * 36), pipe = P.addFeature(x.part, 'pipe', { path: [{ sketch: x.s3.id }], d: 4, wall: 0, bend: 0 });
  {
    const r = mesh(x.part), s = r.results.get(pipe.id), q = r.results.get(x.s3.id);
    ok(!r.fell && s?.status === 'ok' && q?.status === 'ok' && !q.warning, `${what}: a pipe along it: ${r.fell || s?.message || s?.status} ${q?.warning || ''}`);
    // half of the pipe's round section stands out of a flat face; on the round, radius 6 and pipe radius 2, the outer half is the longer one (Pappus: 4r/3π outside the center line)
    const add = (r.stats?.volume || 0) - body, by = 2 * Math.PI * (24 + 14 + (Math.PI / 2) * (6 + 8 / (3 * Math.PI)));
    ok(Math.abs(add - by) < by * 0.02, `${what}: the half of it outside the bar is added: ${add.toFixed(2)} and by hand about ${by.toFixed(2)}`);
  }
}
{ // the exact engine makes the same three pieces (its sweeps need a solid kernel that Node does not have here)
  const x = across(true), r = await exact(x.part), q = r.results.get(x.s3.id), a = S.pathSegments(x.sk), b = q?.sketch3d ? S.pathSegments(q.sketch3d) : [];
  ok(!r.fell && q?.status === 'ok' && !q.warning && b.length === 3 && b.every((s, i) => dist(s.a, a[i].a) < 1e-6 && dist(s.b, a[i].b) < 1e-6 && !!s.arc === !!a[i].arc), `the same path on the exact engine: ${r.fell || q?.warning || q?.message || JSON.stringify(b.map((s) => [s.a, s.b]))}`);
}
{ // a sweep of a drawn profile from the path's start
  const x = across(true), p = S.pathSegments(x.sk).flatMap((s) => [s.a, s.b]).find((q) => Math.abs(q[2]) > 14.9 && Math.abs(q[1] - 20) < 1e-9);
  const at = { kind: 'ref', feature: P.addFeature(x.part, 'plane', { mode: 'offset', planes: [front], d: p[2] }).id };
  const prof = sketch(x.part, (sk) => SK.addCircle(sk, [p[0], p[1]], 1.5), at), sw = P.addFeature(x.part, 'sweep', { sketch: prof, path: [{ sketch: x.s3.id }] });
  const s = mesh(x.part).results.get(sw.id);
  ok(s?.status === 'ok', `a sweep along it: ${s?.message || s?.status}`);
}

// ---------------------------------------------------------------- the step follows the model
for (const [name, build] of [['mesh', async (p) => mesh(p)], ['exact', exact]]) {
  const { part, a } = plate(), r0 = mesh(part), i = pick(r0, isTop);
  const cut = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: -20 }), ref = { kind: 'ref', feature: cut.id }, sk = S.newSketch3d();
  const plane = mesh(part).results.get(cut.id);
  ok(plane?.status === 'ok', 'the reference plane is there');
  S.addMeets(sk, [ref, B.faceRef(r0.faces[i])], F.meet(atZ(-20), F.faceIn(r0, i)));
  const s3 = P.addFeature(part, 'sketch3d', { sketch3d: sk }), read = async () => { const r = await build(part), s = r.results.get(s3.id); return { fell: r.fell, s, xs: (s?.sketch3d?.meets || []).map((m) => [m.curve.a, m.curve.b].map((p) => +p[0].toFixed(5)).sort((x, y) => x - y)).sort((x, y) => x[0] - y[0]) }; };
  let q = await read();
  ok(!q.fell && q.s?.status === 'ok' && !q.s.warning && JSON.stringify(q.xs) === '[[0,10],[20,32],[52,60]]', `${name}: as picked: ${JSON.stringify(q.xs)} ${q.fell || q.s?.warning || q.s?.message || ''}`);
  ok(P.fileVersion(part) === 284, 'the part file version is 284: ' + P.fileVersion(part));
  const first = part.features.find((f) => f.id === a.sketch).sketch, hole = first.entities.find((e) => e.type === 'circle'), keep = hole.r;
  hole.r = 3; q = await read();
  ok(!q.s?.warning && JSON.stringify(q.xs) === '[[0,12],[18,32],[52,60]]', `${name}: a smaller hole moves the ends: ${JSON.stringify(q.xs)}`);
  cut.d = -36; q = await read();   // past the hole and the boss: one line over the whole plate
  ok(q.xs.some((x) => x[0] === 0 && x[1] === 60) && /could not be made again.*: 2\./.test(q.s?.warning || '') && /more or fewer pieces.*: 3\./.test(q.s?.warning || ''), `${name}: one piece left of three is said: ${q.s?.warning}`);
  hole.r = keep; cut.d = -20; q = await read();
  ok(!q.s?.warning && JSON.stringify(q.xs) === '[[0,10],[20,32],[52,60]]', `${name}: put back, all three are there again: ${JSON.stringify(q.xs)}`);
  cut.d = -80; q = await read();
  ok(q.s?.status === 'ok' && JSON.stringify(q.xs) === '[[0,10],[20,32],[52,60]]' && /: 3\. They keep their last shape/.test(q.s?.warning || ''), `${name}: a plane beside the plate: the curves keep their shape, with a warning: ${q.s?.warning}`);
}

for (const build of [mesh, exact]) { // the face itself goes: the wall of the hole, when the hole is taken out of the plate
  const { part, a } = plate(), r0 = mesh(part), i = pick(r0, round(5)), sk = S.newSketch3d(), lean = { kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: -20 }).id };
  S.addMeets(sk, [lean, B.faceRef(r0.faces[i])], F.meet(atZ(-20), F.faceIn(r0, i)));
  const s3 = P.addFeature(part, 'sketch3d', { sketch3d: sk }), flat = part.features.find((f) => f.id === a.sketch).sketch;
  ok(sk.meets.length === 2, 'the hole and a plane on its axis: two lines');
  flat.entities = flat.entities.filter((e) => e.type !== 'circle');
  const r = await build(part), q = r.results.get(s3.id);
  ok(!r.fell && q?.status === 'ok' && JSON.stringify(q.sketch3d.meets) === JSON.stringify(sk.meets) && /: 2\. They keep their last shape/.test(q.warning || ''), `${build.name}: the hole is gone, the curves stay with a warning: ${r.fell || q?.warning || q?.message}`);
}

// ---------------------------------------------------------------- the file, and what the sketch says about its curves
for (const drawn of [false, true]) {
  const x = across(drawn), text = P.toJSON(x.part), file = JSON.parse(text), back = P.readPart(JSON.parse(text)), g = back.features.find((f) => f.id === x.s3.id);
  ok(file.version === 284 && JSON.stringify(g?.sketch3d.meets) === JSON.stringify(x.sk.meets), 'read back as it was written');
  ok([...S.deps3d(x.sk, P.nameFeatures)].length === 2, 'the step needs the two it is made from: ' + [...S.deps3d(x.sk, P.nameFeatures)]);
  const env = { readPlane: (p) => p, goodName: (n) => typeof n === 'string' && P.nameFeatures(n).length > 0 }, read = (s) => S.readSketch3d(s, env);
  const bad = (change) => { const s = S.clone3d(x.sk); change(s.meets); return read(s) === null; };
  ok(read(S.clone3d(x.sk)) !== null, 'a good sketch is read');
  ok(bad((m) => { m[0].of = [front, top]; }) && bad((m) => { m[1].curve.n = [0, 0, 3]; }) && bad((m) => { m[2].id = 'X1'; }) && bad((m) => { m[0].curve = { kind: 'nurbs', deg: 3, knots: [0, 1], cvs: [[0, 0, 0]], w: null }; }) && bad((m) => { m[0].n = -1; }), 'damaged curves are refused');
  ok(S.addMeets(x.sk, x.sk.meets[0].of, [{ curve: x.sk.meets[0].curve, at: x.sk.meets[0].at }]).length === 0 && x.sk.meets.length === 3, 'the same piece is not added twice');
  S.remove(x.sk, ['X2']);
  ok(x.sk.meets.map((m) => m.id).join() === 'X1,X3' && S.kindOf(x.sk, 'X1') === 'meet' && S.byId(x.sk, 'X2') === undefined, 'one is deleted alone');
  x.sk.meets[0].construction = true;
  ok(S.pathSegments(x.sk).length === 1, 'a construction curve is no path');
  S.remove(x.sk, ['X1', 'X3']);
  ok(!('meets' in x.sk), 'the last one takes the list with it');
}
{ // a curve with no closed form as a path: the boss cut by a leaning plane that leaves it through its top
  const { part } = plate(), r = mesh(part), i = pick(r, round(10)), n = [0.6, 0.8, 0], sk = S.newSketch3d();
  const m = F.meet(F.planeSide({ o: [42, 20, -20], n }), F.faceIn(r, i)), pts = m.flatMap((p) => along(p.curve));
  ok(m.length === 1 && m[0].curve.kind === 'nurbs' && !S.meetClosed(m[0]) && pts.every((p) => Math.abs(Math.hypot(p[0] - 42, p[2] + 20) - 10) < 1e-5 && Math.abs(dot(sub(p, [42, 20, -20]), n)) < 1e-5), 'one open piece, on the boss and on the plane');
  // the plane passes y = 22, the boss's top, where 0.6 x = -0.8 · 2: at x = 42 - 8/3, so at z = -20 ± √(100 - 64/9)
  const ends = [pts[0], pts.at(-1)].sort((p, q) => p[2] - q[2]), z = Math.sqrt(100 - 64 / 9);
  ok(dist(ends[0], [42 - 8 / 3, 22, -20 - z]) < 1e-5 && dist(ends[1], [42 - 8 / 3, 22, -20 + z]) < 1e-5, 'its ends are where the plane crosses the rim: ' + JSON.stringify(ends));
  const pl = P.addFeature(part, 'plane', { mode: '3pt', points: [[42, 20, -20], [42, 20, -10], [50, 14, -20]].map((p) => ({ kind: 'fixed', p })) });
  S.addMeets(sk, [{ kind: 'ref', feature: pl.id }, B.faceRef(r.faces[i])], m);
  const s3 = P.addFeature(part, 'sketch3d', { sketch3d: sk });
  P.addFeature(part, 'pipe', { path: [{ sketch: s3.id }], d: 2, wall: 0, bend: 0 });
  ok(!mesh(part).results.get(s3.id).warning && P.readPart(JSON.parse(P.toJSON(part))).features.find((f) => f.id === s3.id).sketch3d.meets[0].curve.cvs.length === sk.meets[0].curve.cvs.length, 'made again, and read back from a file');
  const got = [...mesh(part).results.values()].at(-1);
  ok(got.status === 'ok', 'a pipe along it: ' + (got.message || got.status));
}
{ // a loop with an intersection curve is refused as a loft section, in words
  const r = mesh(plate().part), i = pick(r, round(10)), sk = S.newSketch3d();
  const [id] = S.addMeets(sk, [top, B.faceRef(r.faces[i])], F.meet(F.planeSide({ o: [0, 15, 0], n: [0, 1, 0] }), F.faceIn(r, i)));
  let said = ''; try { const got = L.sectionOf3(sk, [id]); said = JSON.stringify(got.refusal || got); } catch (e) { said = 'threw ' + e.message; }
  ok(/meet/.test(said) && !/threw/.test(said), 'no loft section: ' + said);
}

console.log(`test-partcraft-s3d-meet: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
