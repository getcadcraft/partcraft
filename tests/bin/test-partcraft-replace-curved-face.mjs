#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-replace-curved-face.mjs — MW.2073: Offset face with "Move to" set (Replace face) takes a curved face and puts a flat one in
 * its place: a crowned top, the round end of a pin, a rounded edge, on parts modelled here and on an opened STEP file. It used to be
 * refused ("A round wall cannot be moved onto a plane"). Volumes are hand arithmetic. The flat face keeps the name, follows the plane,
 * carries later steps and never takes the name of another face; what is refused is said in words and the part stays as it was.
 *   node bin/test-partcraft-replace-curved-face.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/')).href;
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what); } };
await import(pathToFileURL(path.join(ROOT, 'tools/partcraft-test/fixtures.mjs')).href);
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), SH = await import(DEV + 'shape.js'), B = await import(DEV + 'brep.js');
const { regenerate, faceRefAt } = await import(DEV + 'kernel.js');
const M = await (await import(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)).default(); M.setup();
const build = (part) => regenerate(part, M, { checkpoints: false });
const top = { kind: 'base', name: 'top' }, front = { kind: 'base', name: 'front' };
const at = (y, n = [0, 1, 0]) => ({ kind: 'fixed', o: [0, y, 0], n });
const near = (a, b, tol = 1e-5) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const sketch = (part, draw, plane) => { const sk = S.newSketch(), more = draw(sk); return { id: P.addFeature(part, 'sketch', { plane, sketch: sk }).id, more }; };
const extrude = (part, draw, depth, more = {}, plane = front) => P.addFeature(part, 'extrude', { sketch: sketch(part, draw, plane).id, depth, ...more });
const path2 = (sk, pts) => pts.slice(1).forEach((p, i) => S.addLine(sk, pts[i], p));
/** A block with a crowned top: 40 wide, 30 deep, 20 high at the sides and 25 in the middle; `lean` makes its foot wider than its top. */
const crown = (part, { x = 0, lean = 0 } = {}) => extrude(part, (sk) => { path2(sk, [[x - 20, 20], [x - 20 - lean, 0], [x + 20 + lean, 0], [x + 20, 20]]); S.addArc(sk, [x, 25 - 42.5], [x + 20, 20], [x - 20, 20]); }, 30);
const round = (r) => r.faces.filter((f) => f.type !== 'plane').sort((a, b) => b.area - a.area)[0];
const replace = (part, faces, to) => P.addFeature(part, 'offsetface', { faces: faces.map((f) => B.faceRef(f)), distance: 5, to });
const words = (r, f) => { const s = r.results.get(f.id); return `${s.status}: ${s.message || ''}`; };
const names = (r) => r.faces.map((f) => f.name).sort().join(' ');
/** Every side of a triangle is met once by its neighbour, the other way round. */
const closed = ({ indices: I }) => { const e = new Set(); for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const key = I[i + k] + ':' + I[i + (k + 1) % 3]; if (e.has(key)) return false; e.add(key); } return [...e].every((k) => e.has(k.split(':').reverse().join(':'))); };
/** The step builds, the picked faces are flat under their own names, no other face lost its name, and the part has this volume. */
function flat(part, step, before, volume, what, tol) {
  const r = build(part), mine = r.faces.filter((f) => step.faces.some((x) => x.name === f.name));
  ok(r.results.get(step.id).status === 'ok' && near(r.stats.volume, volume, tol) && mine.length > 0 && mine.every((f) => f.type === 'plane') && names(r) === names(before) && closed(r.mesh), `${what}: ${volume.toFixed(1)} mm3 (${r.stats.volume.toFixed(1)}, ${words(r, step)})`);
  return r;
}
function refused(part, step, before, say, what) {
  const r = build(part), s = r.results.get(step.id);
  ok(s.status === 'error' && say.test(s.message) && r.stats.volume === before.stats.volume && names(r) === names(before), `${what}: ${words(r, step)}`);
}

console.log('\nA crowned top onto a reference plane');
{
  const part = P.newPart('Crown'), e = crown(part), plane = P.addFeature(part, 'plane', { mode: 'offset', planes: [top], d: 22 }), r0 = build(part), face = round(r0);
  const step = replace(part, [face], { kind: 'ref', feature: plane.id });
  let r = flat(part, step, r0, 40 * 22 * 30, 'the plane at 22');
  const f = r.faces.find((x) => x.name === face.name);
  ok(f && near(f.area, 1200) && near(Math.abs(f.n[1]), 1) && r.edges.filter((x) => x.type !== 'line').length === 0 && r.mesh.indices.length === 36, 'six plain faces and straight edges are left');
  for (const d of [20, 12, 31]) { plane.d = d; flat(part, step, r0, 40 * d * 30, `the plane moved to ${d}`); }
  // a peg sketched on the new flat face goes with it
  extrude(part, (sk) => S.addRect(sk, [-2, -2], [2, 2]), 5, { op: 'add' }, faceRefAt(build(part), e.id, [0, 1, 0], [0, 31, 15]));
  plane.d = 24; r = build(part); const high = Math.max(...r.mesh.positions.filter((_, i) => i % 3 === 1));
  ok([...r.results.values()].every((x) => x.status === 'ok') && near(r.stats.volume, 40 * 24 * 30 + 80) && near(high, 29), `a peg on the flat face stands on it when the plane moves: ${r.stats.volume.toFixed(1)}, ${high}`);
  ok(near(build(P.readPart(JSON.parse(P.toJSON(part)))).stats.volume, 40 * 24 * 30 + 80), 'saved and opened again');
}
{
  const part = P.newPart('Tilt'); crown(part); const r0 = build(part), step = replace(part, [round(r0)], at(22, [0.2, 1, 0]));
  flat(part, step, r0, 40 * 22 * 30, 'a tilted plane');
  step.to = at(-1); refused(part, step, r0, /inside out|no height/, 'a plane under the part');
  step.to = { kind: 'fixed', o: [20, 0, 0], n: [1, 0, 0] }; refused(part, step, r0, /80/, 'a plane square to it');
  delete step.to; refused(part, step, r0, /Offset face takes flat faces/, 'a distance');
}
{
  const part = P.newPart('Lean'); crown(part, { lean: 10 }); const r0 = build(part);
  flat(part, replace(part, [round(r0)], at(26)), r0, (60 + 34) / 2 * 26 * 30, 'walls that lean are run on along their slope');
}

console.log('\nBeside other faces');
{
  // two posts on one foot, drawn in one sketch: the crowned one is made level with the flat one, which is 28 high
  const part = P.newPart('Posts'), e = extrude(part, (sk) => { path2(sk, [[-20, 20], [-20, 0], [60, 0], [60, 28], [40, 28], [40, 10], [20, 10], [20, 20]]); S.addArc(sk, [0, 25 - 42.5], [20, 20], [-20, 20]); }, 30);
  const r0 = build(part), post = r0.faces.find((f) => f.type === 'plane' && f.n[1] > 0.99 && near(f.o[1], 28)), face = round(r0);
  const r = flat(part, replace(part, [face], { kind: 'face', face: 'named', feature: e.id, name: post.name }), r0, (40 * 28 + 20 * 10 + 20 * 28) * 30, 'onto the flat top of the post beside it');
  ok(near(r.faces.find((f) => f.name === post.name)?.area, 600) && near(r.faces.find((f) => f.name === face.name)?.area, 1200), 'both tops keep their own names and sizes');
}
{
  const part = P.newPart('Drilled'); crown(part); extrude(part, (sk) => S.addCircle(sk, [0, -15], 4), 60, { op: 'cut', reverse: true }, top);
  const r0 = build(part), hole = 64 * Math.sin(Math.PI / 32) / 2 * 16;
  flat(part, replace(part, [round(r0)], at(21)), r0, (1200 - hole) * 21, 'a hole drilled through the crown');
}
{
  const part = P.newPart('Slotted'); crown(part); extrude(part, (sk) => S.addRect(sk, [-3, 10], [3, 40]), 30, { op: 'cut', reverse: true });
  const r0 = build(part), both = r0.faces.filter((f) => f.type === 'cylinder'), step = replace(part, [both[0]], at(20));
  refused(part, step, r0, /several pieces/, 'one of two pieces');
  step.faces = both.map((f) => B.faceRef(f)); flat(part, step, r0, (40 * 20 - 6 * 10) * 30, 'both pieces');
}
{
  // a hole across the block, 6 wide with its middle 12 up: a top at 12 would run exactly through two corners of its outline
  for (const crowned of [true, false]) {
    const part = P.newPart('Across'); if (crowned) crown(part); else extrude(part, (sk) => S.addRect(sk, [-20, 0], [20, 20]), 30);
    extrude(part, (sk) => S.addCircle(sk, [0, 12], 3), 30, { op: 'cut', reverse: true });
    const r0 = build(part), face = crowned ? round(r0) : r0.faces.find((f) => f.type === 'plane' && f.n[1] > 0.99);
    refused(part, replace(part, [face], at(12)), r0, /inside out|no height/, `a ${crowned ? 'crowned' : 'flat'} top onto the middle of a hole across the part`);
  }
}

{
  // what the new top would go clean past, without cutting it: a closed hollow from 8 to 12, a small body of its own from 30 to 40, a pocket from below up to 15
  const box = (part, y0, y1, op, z = 12) => { const p = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: z }); extrude(part, (sk) => S.addRect(sk, [-3, y0], [3, y1]), 6, { op }, { kind: 'ref', feature: p.id }); };
  for (const [what, y0, y1, op, good, volume, bad] of [['a closed hollow', 8, 12, 'cut', 17, 1200 * 17 - 144, [6, 12]], ['a body of its own', 30, 40, 'add', 28, 1200 * 28 + 360, [45, 30]], ['a pocket from below', 0, 15, 'cut', 16, 1200 * 16 - 540, [15, 12]]]) {
    const part = P.newPart('Past'); crown(part); box(part, y0, y1, op);
    const r0 = build(part), step = replace(part, [round(r0)], at(good));
    flat(part, step, r0, volume, `${what} from ${y0} to ${y1}, the top at ${good}`);
    for (const y of bad) { step.to = at(y); refused(part, step, r0, /cut through itself or touch itself|inside out/, `the top at ${y}`); }
  }
}

console.log('\nOther curved faces');
{
  const part = P.newPart('Pin'), sk = sketch(part, (s) => { path2(s, [[0, 0], [10, 0], [10, 20]]); S.addArc(s, [0, 20], [10, 20], [0, 30]); S.addLine(s, [0, 30], [0, 0]); return S.addLine(s, [0, 0], [0, 40], { construction: true }).id; }, front);
  P.addFeature(part, 'revolve', { sketch: sk.id, axis: sk.more, angle: 360 });
  const r0 = build(part), ball = r0.faces.find((f) => f.type === 'sphere'), disc = 64 * Math.sin(Math.PI / 32) / 2 * 100;
  for (const y of [25, 8]) { flat(part, replace(part, [ball], at(y)), r0, disc * y, `the round end of a pin cut off at ${y}`); part.features.pop(); }
  const r = build(part), wall = r.faces.find((f) => f.type === 'cylinder');
  refused(part, replace(part, [wall], at(25)), r0, /round wall cannot be moved onto a plane/, 'the wall of the pin');
}
{
  const part = P.newPart('Rounded'), b = P.addFeature(part, 'shape', { ...SH.SHAPE_DEFAULTS.shape('box'), kind: 'box', plane: top, length: 40, width: 30, height: 20 });
  const edge = build(part).edges.find((x) => x.faces.includes(`${b.id}.end`) && Math.abs(x.a[0] - x.b[0]) < 1e-6 && x.a[0] > 0);
  P.addFeature(part, 'fillet', { edges: [B.edgeRef(edge)], r: 6 });
  const r0 = build(part), step = replace(part, [round(r0)], { kind: 'fixed', o: [20, 14, 0], n: [1, 1, 0] });
  const size = 20 - round(r0).axis.o[0];
  step.to.o = [20, 20 - size, 0]; flat(part, step, r0, 24000 - size * size / 2 * 30, `a ${size} mm rounded edge becomes a chamfer`);
  step.to = at(20); flat(part, step, r0, 24000, 'the rounded edge is filled up to the sharp corner');
}

console.log('\nAn opened STEP file');
{
  const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js'), MI = await import(DEV + 'meshimport.js'), SR = await import(DEV + 'step/read.js');
  const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js'), { buildExact } = await import(DEV + 'krn-build.js'), { stepOfBuild } = await import(DEV + 'krn-step.js');
  const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
  const K = { N, reg, async smlib() { throw new Error('smlib is not used by these parts'); } };
  const src = P.newPart('Crown'); crown(src); extrude(src, (sk) => S.addCircle(sk, [-10, -15], 4), 60, { op: 'cut', reverse: true }, top);
  const { text } = await stepOfBuild(K, await buildExact(src, K, { checkpoints: false }), { name: 'Crown' });
  const part = P.newPart('Opened'); P.addFeature(part, 'import', { file: 'crown.step', mesh: MI.encodeMesh(MI.repairMesh(MI.meshFromStep(SR.readStep(new TextEncoder().encode(text))))), units: 'mm', up: 'z', op: 'add' });
  const r0 = build(part), hole = r0.faces.filter((f) => f.type === 'cylinder').sort((a, b) => a.area - b.area)[0], foot = r0.faces.find((f) => f.type === 'plane' && f.n[1] < -0.99).area, step = replace(part, [round(r0)], at(20));
  let r = flat(part, step, r0, foot * 20, 'its crowned, drilled top onto 20', 1e-4);
  ok(r.faces.find((f) => f.name === hole.name)?.type === 'cylinder', 'the hole is still a round wall');
  step.to = at(28); flat(part, step, r0, foot * 28, 'and onto 28', 1e-4);
}

console.log('\nPicking it on the screen');
{
  const { mountPick } = await import(DEV + 'pick-ui.js');
  const part = P.newPart('Pick'); crown(part); const r0 = build(part), step = P.addFeature(part, 'offsetface', { faces: [] }), said = [];
  const ST = { part, regen: r0, mode: 'pick', editing: step.id, multi: [], view: { setMarks() {}, setHighlight() {} } };
  const nothing = () => {}, UI = mountPick({ ST, status: (s) => said.push(s), exact: {}, named: () => true, exactWhy: String, rebuild: nothing, commit: (_, fn) => fn(), renderAll: nothing, focusStage: nothing, notInDesign: () => false, FACE_PICKERS: new Set(['offsetface']), PICKERS: new Set(['offsetface']), PICK_ON_MESH: new Set(['offsetface']) });
  const hit = { kind: 'face', face: r0.faces.indexOf(round(r0)), point: [0, 25, 15] };
  UI.pickRef(hit); ok(step.faces.length === 0 && /Move to/.test(said.at(-1)), 'without a plane the click is refused and says what to do: ' + said.at(-1));
  step.to = at(20); UI.pickRef(hit); ok(step.faces.length === 1 && step.faces[0].name === round(r0).name, 'with a plane under Move to the click takes the curved face');
  flat(part, step, r0, 24000, 'and the step builds');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
