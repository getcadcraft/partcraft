#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-offset-round-faces.mjs — ORS4.27: Offset face takes a cone, a ball or a ring that goes all the way round (the sink of a
 * hole, a chamfer round a post, a dome, a groove round a shaft), on a part modeled here and on an opened STEP file. Before, every one
 * was refused. Volumes are hand arithmetic; the part is drawn with 64 facets a turn, so a change is a little under the exact one.
 *   node bin/test-partcraft-offset-round-faces.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/')).href;
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what); } };
await import(pathToFileURL(path.join(ROOT, 'tools/partcraft-test/fixtures.mjs')).href);
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), SH = await import(DEV + 'shape.js'), B = await import(DEV + 'brep.js');
const { regenerate } = await import(DEV + 'kernel.js');
const M = await (await import(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)).default(); M.setup();

const PI = Math.PI, frustum = (a, b, h) => PI * h / 3 * (a * a + a * b + b * b), cap = (r, h) => PI * h * h * (3 * r - h) / 3;
const build = (part) => regenerate(part, M, { checkpoints: false });
const onEnd = (f) => ({ kind: 'face', feature: f.id, face: 'end' });
const shape = (part, kind, props) => P.addFeature(part, 'shape', { ...SH.SHAPE_DEFAULTS.shape(kind), kind, ...props });
const made = (...shapes) => { const part = P.newPart('Part'); for (const [kind, props] of shapes) shape(part, kind, typeof props === 'function' ? props(part) : props); return part; };
const of = (r, type, n = 0) => r.faces.filter((f) => f.type === type)[n];
const sizeOf = (f) => f.surf || f;
const offset = (part, r, faces, distance) => P.addFeature(part, 'offsetface', { faces: faces.map((f) => B.faceRef(f)), distance });
/** Every edge is used once each way: the body is closed. */
const closed = ({ indices: I }) => { const e = new Set(); for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) e.add(I[t + k] + ':' + I[t + (k + 1) % 3]); return e.size === I.length && [...e].every((x) => e.has(x.split(':').reverse().join(':'))); };
/** The face of this type is offset: the part's volume changes as the hand arithmetic says (within 1.5 %: facets), and no face is lost or renamed. */
function moves(what, part, type, distance, change, more = () => true) {
  const r0 = build(part), f = of(r0, type);
  if (!f) { ok(false, `${what}: no ${type} face to pick`); return null; }
  const o = offset(part, r0, [f], distance), r = build(part), x = r.results.get(o.id), by = r.stats.volume - r0.stats.volume, names = (q) => q.faces.map((g) => g.name + g.type).sort().join();
  const now = r.faces.find((g) => g.name === f.name && g.type === type);
  ok(x.status === 'ok' && !x.warning && Math.abs(by / change - 1) < 0.015 && names(r) === names(r0) && closed(r.mesh) && !!now && more(sizeOf(now), r, x), `${what}, by ${distance}: ${change.toFixed(1)} mm3 (${x.message || x.warning || by.toFixed(1)})`);
  return { part, o, r, r0 };
}
/** The step is refused with these words and the part is what it was. */
function refused(what, part, pick, distance, words) {
  const r0 = build(part), o = offset(part, r0, [].concat(pick(r0)), distance), r = build(part), x = r.results.get(o.id);
  ok(x.status === 'error' && words.test(x.message) && r.stats.volume === r0.stats.volume, `${what}: ${x.status} ${x.message || ''}`);
  part.features.pop();
  return x;
}
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const box = ['box', { length: 40, width: 40, height: 10 }], r5 = Math.hypot(1, 0.5);   // r5: how much wider a cone of slope 1/2 gets for 1 mm square to itself

console.log('\nA cone');
const post = () => made(['cone', { diameter: 20, diameter2: 10, height: 10 }]);
moves('a post 20 mm wide at the foot and 10 at the top', post(), 'cone', 1, frustum(10 + r5, 5 + r5, 10) - frustum(10, 5, 10), (s, r, x) => near(s.k, 0.5) && near(x.info.offsetFace.walls[0].d, 20 + 2 * r5) && x.info.offsetFace.checked);
moves('the same', post(), 'cone', -2, frustum(10 - 2 * r5, 5 - 2 * r5, 10) - frustum(10, 5, 10));
moves('a pointed cone', made(['cone', { diameter: 20, diameter2: 0, height: 10 }]), 'cone', 1, (PI / 3) * ((10 + Math.SQRT2) ** 3 - 1000), (s) => near(s.o[1], 10 + Math.SQRT2));
moves('a tapered hole through a plate', made(box, ['cone', { diameter: 10, diameter2: 20, height: 10, op: 'cut', reverse: true }]), 'cone', 1, frustum(5, 10, 10) - frustum(5 - r5, 10 - r5, 10));
{
  const part = made(box), sk = S.newSketch(); S.addPoint(sk, 0, 0);
  const at = P.addFeature(part, 'sketch', { plane: onEnd(part.features[0]), sketch: sk });
  P.addFeature(part, 'hole', { sketch: at.id, kind: 'csink', d: 6, through: true, csinkD: 12, csinkAngle: 90 });
  const sunk = (c) => frustum(3 + c, 3, c) - PI * 9 * c, c = 3 + Math.SQRT2;   // c: how deep the sink goes; the hole under it gets shorter
  const m = moves('the sink of a 6 mm hole, 12 mm wide', part, 'cone', -1, sunk(3) - sunk(c), (s, r, x) => near(x.info.offsetFace.walls[0].d, 2 * (3 + c), 1e-5) && near(of(r, 'cylinder').r, 3, 1e-9));
  const rims = m.r.edges.filter((e) => e.type === 'circle').map((e) => `${e.circ.r.toFixed(3)} at ${e.circ.c[1].toFixed(3)}`).sort();
  ok(rims.join() === `3.000 at 0.000,3.000 at ${(10 - c).toFixed(3)},${(3 + c).toFixed(3)} at 10.000`, 'its three circles: ' + rims.join(', '));
  m.o.distance = 1; const less = build(part).results.get(m.o.id); ok(near(less.info?.offsetFace?.walls[0].d, 12 - 2 * Math.SQRT2, 1e-5), 'by 1 instead: 9.17 mm wide, as the Help says');
}
{
  const part = made(['cylinder', { diameter: 20, height: 20 }]), rim = build(part).edges.find((e) => e.type === 'circle' && e.circ.c[1] > 1);
  P.addFeature(part, 'chamfer', { edges: [B.edgeRef(rim)], d: 2 });
  const cut = (c) => PI * 100 * c - frustum(10, 10 - c, c);
  const m = moves('a 2 mm chamfer round a post', part, 'cone', -1, cut(2) - cut(2 + Math.SQRT2));
  m.o.distance = 1; ok(near((build(part).stats.volume - m.r0.stats.volume) / (cut(2) - cut(2 - Math.SQRT2)), 1, 0.01), 'the distance edited to 1: a smaller chamfer');
  const back = P.readPart(P.toJSON(part)); ok(near(build(back).stats.volume, build(part).stats.volume, 1e-9), 'saved and opened again: the same part');
  m.o.distance = -1;
  const sk = S.newSketch(); S.addCircle(sk, [0, 0], 3);
  const s = P.addFeature(part, 'sketch', { plane: onEnd(part.features[0]), sketch: sk }), v = build(part).stats.volume; P.addFeature(part, 'extrude', { sketch: s.id, depth: 5, op: 'add' });
  const r = build(part); ok([...r.results.values()].every((x) => x.status === 'ok') && near((r.stats.volume - v) / (45 * PI), 1, 0.01), 'a later pin on the top builds');
}

console.log('\nA ball');
moves('a whole ball of 20 mm', made(['sphere', { diameter: 20 }]), 'sphere', 2, 4 / 3 * PI * (1728 - 1000), (s) => near(s.r, 12));
moves('a dome 20 mm wide and 5 high', made(['dome', { diameter: 20, height: 5 }]), 'sphere', 1, cap(13.5, 6) - cap(12.5, 5), (s) => near(s.r, 13.5));
moves('a hollow for a ball in a plate', made(box, ['sphere', { diameter: 16, op: 'cut' }]), 'sphere', -1, -2 / 3 * PI * (729 - 512));
{
  const inside = (R) => 4 / 3 * PI * R ** 3 + PI * 25 * (20 - Math.sqrt(R * R - 25)) - cap(R, R - Math.sqrt(R * R - 25));   // the ball, and the pin above it
  moves('a ball of 16 mm on the end of a 10 mm pin', made(['cylinder', { diameter: 10, height: 20 }], ['sphere', { diameter: 16 }]), 'sphere', -2, inside(6) - inside(8), (s, r) => near(of(r, 'cylinder').r, 5, 1e-9));
  // a crown drawn as an arc of two facets, which gets far steeper: cut into more facets, or the volume would be off by several per cent
  const R = 50, h = Math.sqrt(R * R - 25), part = P.newPart('Crown'), sk = S.newSketch();
  S.addLine(sk, [0, -5], [0, 50], { construction: true });
  S.addLine(sk, [0, 0], [30, 0]); S.addLine(sk, [30, 0], [30, 10]); S.addLine(sk, [30, 10], [5, 10]); S.addArc(sk, [0, 10 - h], [5, 10], [0, 10 - h + R]); S.addLine(sk, [0, 10 - h + R], [0, 0]);
  P.addFeature(part, 'revolve', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }).id });
  moves('a crown 10 mm wide and a quarter high on a disc', part, 'sphere', 5, cap(R + 5, R + 5 - h) - cap(R, R - h));
}

console.log('\nA ring');
moves('a whole ring', made(['torus', { diameter: 30, diameter2: 6 }]), 'torus', 1, 2 * PI * PI * 15 * (16 - 9), (s) => near(s.r, 4) && near(s.R, 15));
moves('half a ring standing on a plate', made(['cylinder', { diameter: 60, height: 10 }], (() => ['torus', (p) => ({ diameter: 40, diameter2: 6, plane: onEnd(p.features[0]) })])()), 'torus', 1, PI * PI * 20 * (16 - 9));
moves('a round groove in a plate', made(['cylinder', { diameter: 60, height: 10 }], ['torus', (p) => ({ diameter: 40, diameter2: 6, op: 'cut', plane: onEnd(p.features[0]) })]), 'torus', 1, PI * PI * 20 * (9 - 4));

console.log('\nAn opened STEP file');
{
  const MI = await import(DEV + 'meshimport.js'), SR = await import(DEV + 'step/read.js');
  const open = (file) => { const mesh = MI.encodeMesh(MI.repairMesh(MI.meshFromStep(SR.readStep(new Uint8Array(fs.readFileSync(path.join(ROOT, 'fixtures/step', file))))))), part = P.newPart('Opened'); P.addFeature(part, 'import', { file, mesh, units: 'mm', up: 'z', op: 'add' }); return part; };
  const q = Math.hypot(1, 0.4);
  moves('a cone 40 mm wide at the foot, 30 high, 16 at the top', open('frustum.step'), 'cone', 1, frustum(20 + q, 8 + q, 30) - frustum(20, 8, 30));
  moves('a ball of 40 mm', open('sphere.step'), 'sphere', -1, 4 / 3 * PI * (19 ** 3 - 8000), (s) => near(s.r, 19));
}

console.log('\nSeveral faces in one step');
{
  const plate = () => { const part = made(box, ['cone', { diameter: 10, diameter2: 20, height: 10, op: 'cut', reverse: true, at: [-8, 0] }]), sk = S.newSketch(); S.addCircle(sk, [12, 0], 3); P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: onEnd(part.features[0]), sketch: sk }).id, depth: 10, op: 'cut', end: 'through' }); return part; };
  const part = plate(), r0 = build(part), side = r0.faces.find((f) => f.type === 'plane' && f.n[2] > 0.9), o = offset(part, r0, [of(r0, 'cone'), of(r0, 'cylinder'), side], 1), r = build(part), x = r.results.get(o.id), walls = x.info?.offsetFace?.walls || [];
  ok(x.status === 'ok' && walls.length === 2 && near(walls.find((w) => !w.type)?.d, 4) && near((r.stats.volume - r0.stats.volume) / (400 + PI * 50 + frustum(5, 10, 10) - frustum(5 - r5, 10 - r5, 10)), 1, 0.01), `a tapered hole, a round hole and a flat side: ${x.message || 'all by 1'}`);
  o.distance = 3.5; const bad = build(part); ok(bad.results.get(o.id).status === 'error' && bad.stats.volume === r0.stats.volume && bad.faces.length === r0.faces.length && near(sizeOf(of(bad, 'cone')).k, 0.5), 'one of them refused: none moves');
  const HM = await import(DEV + 'handle-math.js'), one = made(['cone', { diameter: 20, diameter2: 10, height: 10 }]), q = offset(one, build(one), [of(build(one), 'cone')], 1), rc = build(one);
  const h = HM.offsetfaceHandle(q, rc.results.get(q.id).info?.offsetFace, null), c = sizeOf(of(rc, 'cone')), at = h && h.base.map((v, k) => v - c.o[k]);
  ok(!!h && near(Math.hypot(at[0], at[2]), 0.5 * Math.abs(at[1]), 1e-5) && near(h.dir[1], 0.5 / r5, 1e-6) && h.dir[0] * at[0] + h.dir[2] * at[2] > 0, 'the arrow of a step on a cone stands on the cone, square to it');
}

console.log('\nWhat is refused, in words');
const thin = made(box, ['cone', { diameter: 10, diameter2: 20, height: 10, op: 'cut', reverse: true }]), cone = (r) => of(r, 'cone');
ok(refused('a tapered hole past the sides of the plate', thin, cone, -9.5, /cut through itself/).info?.code === 'offset_no_fit', 'and "Use the largest that fits" is offered');
refused('a post pared down to nothing', post(), cone, -5, /leaves nothing/);
refused('a dome sunk under its own foot', made(['dome', { diameter: 20, height: 5 }]), (r) => of(r, 'sphere'), -5, /no longer meets the face beside it/);
refused('a quarter of a cone', made(['cone', { diameter: 40, diameter2: 20, height: 30, sweep: 90 }]), cone, 1, /goes all the way round/);
refused('a ball grown over a small body beside it', made(['sphere', { diameter: 20 }], ['box', { length: 2, width: 2, height: 2, at: [14, 0] }]), (r) => of(r, 'sphere'), 8, /cut through itself/);
{
  const part = made(['cone', { diameter: 40, diameter2: 20, height: 30 }]), sk = S.newSketch(); S.addCircle(sk, [0, 15], 3);
  P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }).id, depth: 60, op: 'cut', end: 'through' });
  refused('a cone with a hole across it', part, cone, 1, /Something else cuts into/);
}
const OT = await import(DEV + 'offsetturn-mesh.js').catch(() => ({ takesRound: () => null }));
{
  const part = made(['cylinder', { diameter: 20, height: 20 }]), rim = build(part).edges.find((e) => e.type === 'circle' && e.circ.c[1] > 1);
  P.addFeature(part, 'fillet', { edges: [B.edgeRef(rim)], radius: 2 });
  refused('the round of an edge', part, (r) => of(r, 'torus'), 0.5, /runs smoothly into .*Fillet step/);
  const takes = (r, type) => OT.takesRound(r.faces, r.mesh, r.faces.indexOf(of(r, type))), rounded = build(part), cube = made(['box', { length: 30, width: 30, height: 30 }]);
  P.addFeature(cube, 'fillet', { edges: build(cube).edges.map((e) => B.edgeRef(e)), radius: 3 });
  const c = build(cube), plate = build(thin);
  ok(takes(plate, 'cone') === true && takes(build(made(['cylinder', { diameter: 20, height: 20 }])), 'cylinder') === true && takes(rounded, 'torus') === false && takes(c, 'sphere') === false && takes(c, 'cylinder') === false, 'the screen offers the step on a cone and on the wall of a post, not on a rounded edge or corner');
}

console.log('\nExact Solids');
{
  const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js'), { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js'), { buildExact, Fallback } = await import(DEV + 'krn-build.js');
  const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
  const K = { N, reg, async smlib() { throw new Error('smlib is not used by these parts'); } }, part = post(), r0 = await buildExact(part, K, { checkpoints: false });
  offset(part, r0, [of(r0, 'cone')], 1);
  const fell = await buildExact(part, K, { checkpoints: false }).then((r) => [...r.results.values()].map((x) => x.message).join(), (e) => (e instanceof Fallback ? `${e.why}: ${e.vars?.label}` : e.message));
  ok(OT.takesRound(r0.faces, r0.mesh, r0.faces.indexOf(of(r0, 'cone'))) === true && fell === 'feature_type: This kind of Offset face', `the step is offered and handed to the default kernel, never called exact (${fell})`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
