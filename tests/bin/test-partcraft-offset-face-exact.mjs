#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-offset-face-exact.mjs — Exact Solids builds Offset face and Move face of flat faces, and Offset face of the round wall
 * of a hole or a boss, so the part stays exact: with "keep it exact" on, the step used to be left out ("not built on the exact kernel
 * yet"), and a saved part with one opened on the default kernel. Volumes are hand arithmetic. What is still the default kernel's is
 * handed over as before, a distance too large is refused in the words of the default kernel, and a refused step changes nothing.
 *   node bin/test-partcraft-offset-face-exact.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/')).href;
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what); } };
await import(pathToFileURL(path.join(ROOT, 'tools/partcraft-test/fixtures.mjs')).href);
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), SH = await import(DEV + 'shape.js'), B = await import(DEV + 'brep.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { buildExact, Fallback } = await import(DEV + 'krn-build.js');
const { regenerate } = await import(DEV + 'kernel.js');
const M = await (await import(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)).default(); M.setup();
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { throw new Error('smlib is not used by these parts'); } };
const top = { kind: 'base', name: 'top' }, front = { kind: 'base', name: 'front' };
const onTop = (f) => ({ kind: 'face', feature: f.id, face: 'end' });

const mesher = async () => (p) => regenerate(p, M, { checkpoints: false });
/** The exact build; a part handed to the default kernel says why in `fell`. */
const build = async (part, opts = {}) => { try { return await buildExact(part, K, { checkpoints: false, ...opts }); } catch (e) { if (e instanceof Fallback) return { fell: `${e.why}: ${e.vars?.label || ''}`, results: new Map(), faces: [], bodies: [], stats: {} }; throw e; } };
const sketch = (part, draw, plane = top) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }).id; };
const extrude = (part, draw, depth, more = {}, plane = top) => P.addFeature(part, 'extrude', { sketch: sketch(part, draw, plane), depth, ...more });
const rect = (a, b) => (sk) => S.addRect(sk, a, b), circle = (c, r) => (sk) => S.addCircle(sk, c, r);
/** The Box of the ready shapes, 40 x 30 x 20. */
const box = () => { const part = P.newPart('Box'), b = P.addFeature(part, 'shape', { ...SH.SHAPE_DEFAULTS.shape('box'), kind: 'box', plane: top, length: 40, width: 30, height: 20 }); return { part, top: { name: `${b.id}.end` } }; };
/** A plate 60 x 40 x 10 with a hole of 10 mm at one end and a boss of 20 mm, 12 high, at the other. */
const plate = () => { const part = P.newPart('Plate'), a = extrude(part, (sk) => { S.addRect(sk, [0, 0], [60, 40]); S.addCircle(sk, [15, 20], 5); }, 10), b = extrude(part, circle([42, 20], 10), 12, { op: 'add' }, onTop(a)); return { part, a, b }; };
const wall = async (part, r) => B.faceRef((await build(part)).faces.find((f) => f.type === 'cylinder' && Math.abs(f.r - r) < 1e-9));
const near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
/** The step is built by the exact kernel and the part has this volume. */
async function exactly(part, step, volume, what) {
  const r = await build(part), s = r.results.get(step.id);
  ok(!r.fell && s?.status === 'ok' && r.krn?.method === 'exact' && !r.krn.fallback && near(r.stats.volume, volume), `${what}: exact, ${volume.toFixed(3)} mm3 (${r.fell || s?.message || r.stats.volume})`);
  return r;
}
/** The step is refused in the words of the default kernel, and the part is what it was. */
async function refused(part, step, volume, what) {
  const r = await build(part), s = r.results.get(step.id), m = regenerate(part, M, { checkpoints: false }).results.get(step.id);
  ok(!r.fell && s?.status === 'error' && s.message === m.message && near(r.stats.volume, volume), `${what}: refused with the same words, the part unchanged (${r.fell || s?.message})`);
}

console.log('\nThe top face of a Box, with "keep it exact" on');
{
  const { part, top: face } = box(); part.meshOk = false;
  const off = P.addFeature(part, 'offsetface', { faces: [face], distance: 5 });
  let r = await exactly(part, off, 30000, 'Offset face by 5');
  ok(r.faces.length === 6 && near(r.faces.find((f) => f.name === face.name).o[1], 25) && r.results.get(off.id)?.info?.offsetFace?.checked === true, 'six faces, the picked one keeps its name and stands at 25');
  const back = P.readPart(P.toJSON(part));
  await exactly(back, back.features.at(-1), 30000, 'the saved part opened again');
  off.distance = -20; await refused(part, off, 24000, 'Offset face by -20');
}
{
  const { part, top: face } = box(); part.meshOk = false;
  const mv = P.addFeature(part, 'moveface', { faces: [face], dir: 'normal', distance: 10 });
  await exactly(part, mv, 36000, 'Move face straight out by 10');
  mv.dir = 'x'; let r = await exactly(part, mv, 24000, 'Move face by 10 along X');
  ok(r.results.get(mv.id)?.info?.movedFace?.beside.filter((b) => b.did === 'leaned').length === 2, 'two walls lean, two get longer');
  delete mv.distance; mv.dir = { v: [3, 4, 5] }; await exactly(part, mv, 28800, 'Move face by X 3, Y 4, Z 5');
  mv.dir = 'normal'; mv.distance = -25; await refused(part, mv, 24000, 'Move face by -25');
}

console.log('\nThe wall of a hole and of a boss');
{
  const { part, a, b } = plate(), base = 24000 - 250 * Math.PI + 1200 * Math.PI, hole = await wall(part, 5), boss = await wall(part, 10);
  part.meshOk = false;
  const off = P.addFeature(part, 'offsetface', { faces: [hole], distance: 1 });
  const r = await exactly(part, off, base + 90 * Math.PI, 'a hole of 10 made 8'), was = r.results.get(off.id)?.info?.offsetFace;
  ok(was?.round === 'hole' && near(was.d0, 10) && near(was.d, 8), 'the step says a hole, 10 to 8');
  off.distance = 6; await refused(part, off, base, 'a hole closed up');
  off.distance = -10.5; await refused(part, off, base, 'a hole past the edge of the plate');
  off.faces = [boss]; off.distance = 2; await exactly(part, off, base + 12 * 44 * Math.PI, 'a boss of 20 made 24');
  off.faces = [{ name: `${a.id}.end` }, { name: `${b.id}.end` }, hole, boss]; off.distance = 1;
  await exactly(part, off, 60 * 40 * 11 - 16 * 11 * Math.PI + 121 * 12 * Math.PI, 'plate top, boss top, hole and boss together');
  // later steps on the face: a sketch on the moved plate top goes with it
  off.faces = [{ name: `${a.id}.end` }]; off.distance = 3;
  const peg = extrude(part, rect([2, 2], [6, 6]), 4, { op: 'add' }, onTop(a));
  const s = await exactly(part, peg, 60 * 40 * 13 - 25 * 13 * Math.PI + 900 * Math.PI + 64, 'a peg on the offset plate top');
  ok(s.bodies.length === 1 && s.faces.some((f) => f.name === `${peg.id}.end` && near(f.o[1], 17)), 'the peg stands on it, one body');
}

console.log('\nFaces that would meet or cut through the part');
{
  const part = P.newPart('U'), pts = [[0, 0], [50, 0], [50, 30], [10, 30], [10, 20], [40, 20], [40, 10], [0, 10]];
  extrude(part, (sk) => pts.forEach((p, i) => S.addLine(sk, p, pts[(i + 1) % pts.length])), 25, {}, front);
  const low = (await build(part)).faces.find((f) => f.type === 'plane' && f.n[1] > 0.99 && near(f.o[1], 10));   // the top of the lower arm; the upper arm's underside is at 20
  const off = P.addFeature(part, 'offsetface', { faces: [B.faceRef(low)], distance: 6 });
  await exactly(part, off, (50 * 10 + 10 * 20 + 30 * 10 + 40 * 6) * 25, 'the gap of a U narrowed by 6 of 10');
  for (const d of [10, 12]) { off.distance = d; await refused(part, off, 1000 * 25, `the gap closed by ${d}`); }
}

console.log('\nSeveral bodies');
{
  const part = P.newPart('Three'), ex = [extrude(part, rect([0, 0], [40, 30]), 20), extrude(part, rect([60, 0], [90, 20]), 10, { op: 'new' }), extrude(part, rect([110, 0], [130, 20]), 15, { op: 'new' })];
  part.meshOk = false;
  const tops = (await build(part)).faces.filter((f) => ex.some((e) => f.name === `${e.id}.end`)).map((f) => B.faceRef(f));
  const off = P.addFeature(part, 'offsetface', { faces: tops, distance: 5 });
  const r = await exactly(part, off, 47000, 'Offset face on three bodies');
  ok(r.bodies.length === 3 && r.results.get(off.id)?.info?.offsetFace?.bodies?.length === 3, 'three bodies, all three named in the step');
  off.distance = -12; const no = await build(part), s = no.results.get(off.id);
  ok(!no.fell && s?.status === 'error' && /on the body/.test(s.message) && near(no.stats.volume, 36000), `one body too thin: refused by name, no body changed (${no.fell || s?.message})`);
}

console.log('\nA later step takes a body to the default kernel: what was built exactly before goes with it');
{
  const part = P.newPart('Two'), a = extrude(part, rect([0, 0], [60, 40]), 10), c = extrude(part, rect([80, 0], [100, 20]), 15, { op: 'new' }), faces = [{ name: `${a.id}.end` }, { name: `${c.id}.end` }];
  P.addFeature(part, 'offsetface', { faces, distance: 5 });
  const turn = P.addFeature(part, 'moveface', { faces: [faces[1]], turn: { axis: 'x', angle: 5 } });
  let r = await build(part, { mesher });
  ok(!r.fell && [...r.results.values()].every((x) => x.status === 'ok') && r.krn.fallback?.partial === true && r.krn.fallback.bodies.join() === c.id && near(r.bodies.find((b) => b.id === a.id).volume, 36000), `Offset face on two bodies, then Turn on one: the other stays exact (${r.fell || JSON.stringify(r.krn.fallback)})`);
  turn.faces = faces; extrude(part, rect([150, 0], [160, 10]), 10, { op: 'new' }); r = await build(part, { mesher });
  ok(!r.fell && r.bodies.length === 3 && [...r.results.values()].every((x) => x.status === 'ok'), `then Turn on both: every step builds (${r.fell || [...r.results.values()].map((x) => x.message || x.status)})`);
}
{
  // a move that keeps the volume, the box and the names of a body is still one of its steps
  const part = P.newPart('Lean'), a = extrude(part, rect([0, 0], [60, 40]), 10), b = extrude(part, rect([20, 10], [40, 30]), 10, {}, onTop(a)); extrude(part, rect([80, 0], [100, 20]), 15, { op: 'new' });
  const top2 = { name: `${b.id}.end` }, mv = P.addFeature(part, 'moveface', { faces: [top2], dir: 'x', distance: 6 });
  P.addFeature(part, 'moveface', { faces: [top2], turn: { axis: 'z', angle: 3 } });
  const r = await build(part, { mesher }), end = r.faces.find((f) => f.name === top2.name);
  ok(!r.fell && r.results.get(mv.id)?.made?.[0]?.id === a.id && Math.abs(end.at[0] - 36) < 1e-6, `a sideways move is not lost: the face stands 6 mm along (${r.fell || JSON.stringify(end.at)})`);
}

console.log('\nA wall carried along by the faces around it: a later sketch on it goes with it');
{
  // a block with a step: both upright walls of the high part go up 5, the flat top between them goes along, and a boss is drawn on that top.
  // The outline is then (0,5) (60,0) (60,10) (20,15) (20,35) (0,35): 1050 mm2
  const part = P.newPart('Step'), pts = [[0, 0], [60, 0], [60, 10], [20, 10], [20, 30], [0, 30]];
  extrude(part, (sk) => pts.forEach((p, i) => S.addLine(sk, p, pts[(i + 1) % pts.length])), 30, {}, front);
  const all = (await build(part)).faces.filter((f) => f.type === 'plane'), at = (n, k, v) => all.find((f) => f.n[k] * n > 0.99 && near(f.o[k], v)), high = at(1, 1, 30), [, id, entity] = /^(f\d+)\.side:(.+)$/.exec(high.name);
  P.addFeature(part, 'moveface', { faces: [B.faceRef(at(1, 0, 20)), B.faceRef(at(-1, 0, 0))], dir: 'y', distance: 5 });
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: id, face: 'side', entity }, sketch: S.newSketch() }), fr = (await build(part)).frames.get(s.id), d = [10 - fr.o[0], 0, high.at[2] - fr.o[2]];
  S.addCircle(s.sketch, [d[0] * fr.x[0] + d[2] * fr.x[2], d[0] * fr.y[0] + d[2] * fr.y[2]], 4);
  await exactly(part, P.addFeature(part, 'extrude', { sketch: s.id, depth: 8, op: 'add' }), 1050 * 30 + 128 * Math.PI, 'a boss of 8 mm on the carried top stands 8 mm out of it');
}

console.log('\nAn opened STEP file whose numbers are rounded to nine places: no step the default kernel builds is refused');
{
  const { stepOfBuild } = await import(DEV + 'krn-step.js'), { stepTopos } = await import(DEV + 'import-topo.js'), { readStep } = await import(DEV + 'step/read.js'), MI = await import(DEV + 'meshimport.js');
  const made = P.newPart('File'), pts = [[0, 0], [61.234567891, 3.1], [55.3, 41.7], [7.7, 38.123]], a = extrude(made, (sk) => pts.forEach((p, i) => S.addLine(sk, p, pts[(i + 1) % pts.length])), 11.1);
  extrude(made, circle([20, 20], 5.123456789), 11.1, { op: 'cut' }, onTop(a)); extrude(made, circle([42, 20], 7), 6, { op: 'add' }, onTop(a));
  // the file turned about two axes, so that no number in it is round, and written with nine decimals
  const [c, s, c2, s2] = [Math.cos(0.37), Math.sin(0.37), Math.cos(1.1), Math.sin(1.1)], turned = ([x, y, z]) => { const v = s * x + c * y; return [c * x - s * y, c2 * v - s2 * z, s2 * v + c2 * z]; };
  const text = (await stepOfBuild(K, await buildExact(made, K, { mesh: false }), { name: 'File' })).text.replace(/(CARTESIAN_POINT|DIRECTION)\s*\(\s*'([^']*)'\s*,\s*\(([^)]*)\)\s*\)/g, (m, kind, name, nums) => { const v = nums.split(',').map(Number); return v.length === 3 ? `${kind}('${name}',(${turned(v).map((x) => x.toFixed(9)).join(',')}))` : m; });
  const read = MI.repairMesh(MI.meshFromStep(readStep(new TextEncoder().encode(text)))), topo = stepTopos(text, read.positions), mesh = MI.encodeMesh(read), part = P.newPart('Opened');
  P.addFeature(part, 'import', { file: 'plate.step', mesh, topo, topoKey: P.meshKey(mesh), units: 'mm', up: 'y', op: 'add' });
  const flat = (await build(part)).faces.filter((f) => f.type === 'plane'), said = [];
  let good = 0;
  for (const f of flat) for (const distance of [3, -2]) { const off = P.addFeature(part, 'offsetface', { faces: [B.faceRef(f)], distance }), r = await build(part), x = r.results.get(off.id); if (r.fell || x.status === 'ok') good++; else said.push(`${f.name} by ${distance}: ${x.message}`); part.features.pop(); }
  ok(flat.length === 7 && good === 14, `each of the 7 flat faces, by 3 and by -2 (${said.join(' | ') || good})`);
}

console.log('\nWhat is still built by the default kernel');
for (const [what, set] of [
  ['Turn', (f) => { f.turn = { axis: 'x', angle: 5 }; delete f.dir; delete f.distance; }],
  ['a wall with a hole in it that would lean', (f) => { f.dir = 'x'; f.distance = 4; }],
]) {
  const { part, top: face } = box(), hole = extrude(part, circle([0, 10], 4), 60, { op: 'cut', end: 'through' }, { kind: 'base', name: 'right' });
  const mv = P.addFeature(part, 'moveface', { faces: [face], dir: 'normal', distance: 2 }); set(mv);
  const r = await build(part);
  ok(!!hole && /^feature_type: This kind of Move face$/.test(r.fell || ''), `${what}: handed over (${r.fell || r.results.get(mv.id)?.status})`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
