#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-mirror-faces.mjs — MW.1582: Mirror of picked faces inside the same body (pattern-faces.js mirrorFaces) on the mesh kernel,
 * in Node with manifold-3d. Solids are built, written as STEP by our exact export and opened again (a body with no history).
 *   node tools/partcraft-test/test-mirror-faces.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (t) => console.log('\n== ' + t);
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
const SE = await import(DEV + 'step-exact.js'), MI = await import(DEV + 'meshimport.js'), RD = await import(DEV + 'step/read.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const front = { kind: 'base', name: 'front' };
const build = (part) => K.regenerate(part, M);
const sketchOn = (part, plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }); };
const extrude = (part, draw, depth, props = {}) => { const a = sketchOn(part, props.plane || front, draw); return P.addFeature(part, 'extrude', { sketch: a.id, depth, ...props, plane: undefined }); };
const plate = (w = 100, h = 60, d = 8) => { const part = P.newPart('Plate'); extrude(part, (s) => S.addRect(s, [0, 0], [w, h]), d); return part; };
const hole = (part, pt, props) => { const k = sketchOn(part, front, (s) => S.addPoint(s, pt[0], pt[1])); return P.addFeature(part, 'hole', { sketch: k.id, reverse: true, ...props }); };
const asImport = (part) => {
  const r = build(part);
  const bad = [...r.results.values()].find((x) => x.status !== 'ok');
  if (bad) throw new Error('setup: ' + bad.message);
  const out = SE.stepExact(r, 'x', { segments: 64 });
  const fixed = MI.repairMesh(MI.meshFromStep(RD.readStep(new TextEncoder().encode(out.text))));
  const imp = P.newPart('Imported');
  P.addFeature(imp, 'import', { file: 'x.step', mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', report: fixed.report });
  return imp;
};
const cyl = (r) => r.faces.filter((f) => f.type === 'cylinder');
const ref = (f) => ({ name: f.name, at: f.at.map((v) => +v.toFixed(6)) });
const faceAt = (r, pred) => { const f = r.faces.filter(pred); if (f.length !== 1) throw new Error('setup: ' + f.length + ' faces match ' + pred); return ref(f[0]); };
const pattern = (part, type, props) => {
  const d = P.addFeature(part, type, { seeds: [], ...props });
  const r = build(part);
  return { d, r, res: r.results.get(d.id) };
};
const world = (axis) => ({ kind: 'world', axis });
const grid = (faces, count, spacing, extra = {}) => ({ faces, dir: world('x'), count, spacing, ...extra });
const closed = (mesh) => {
  const e = new Map(); const I = mesh.indices;
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const key = I[i + k] + ':' + I[i + (k + 1) % 3]; e.set(key, (e.get(key) || 0) + 1); }
  for (const [key, n] of e) { const [a, b] = key.split(':'); if (n !== 1 || e.get(b + ':' + a) !== 1) return false; }
  return true;
};

const WORDS = await import(DEV + 'mirror-faces-words.js');
const W = WORDS.MIRROR_FACES_WORDS;
// the middle plane x = 50 of a 100 x 60 x 8 plate, as a reference plane
const midPlane = (part) => ({ kind: 'ref', feature: P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'right' }], d: 50 }).id });
const mirror = (part, faces, plane, extra = {}) => { const d = P.addFeature(part, 'mirror', { seeds: [], faces, plane: plane || midPlane(part), ...extra }); const r = build(part); return { d, r, res: r.results.get(d.id) }; };
const good = (r, res, want, label) => {
  ok(res.status === 'ok' && !res.warning, `${label}: builds (${res.message || res.warning || 'ok'})`);
  ok(near(r.stats.volume, want, want * 1e-3), `${label}: volume ${r.stats.volume.toFixed(3)} = ${want.toFixed(3)}`);
  ok(r.stats.bodies === 1 && closed(r.mesh), `${label}: one closed solid`);
};
const refused = (r, res, words, before, label) => ok(res.status === 'error' && res.message === words && near(r.stats.volume, before, 0.01), `${label}: refused (${res.message || 'built'}), nothing changed`);

section('a) an off-center counterbored through hole on an opened STEP block');
const cbPlate = () => { const part = plate(100, 60, 12); hole(part, [15, 20], { kind: 'cbore', d: 6, through: true, cboreD: 11, cboreDepth: 4 }); return asImport(part); };
{
  const imp = cbPlate(), r0 = build(imp), cut = 72000 - r0.stats.volume;
  ok(near(cut, Math.PI * (9 * 8 + 30.25 * 4), cut * 0.01), `the block with its hole (${cut.toFixed(2)} mm3 cut)`);
  const floor = faceAt(r0, (f) => f.type === 'plane' && near(f.area, Math.PI * (30.25 - 9), 1));
  const { r, res, d } = mirror(imp, [floor]);
  good(r, res, 72000 - 2 * cut, 'counterbore, one click on the floor');
  ok(res.pattern?.faces === 3 && r.stats.genus === 2, `3 faces mirrored, genus 2 (${res.pattern?.faces}, ${r.stats.genus})`);
  const walls = cyl(r);
  const xs = [...new Set(walls.map((f) => +f.axis.o[0].toFixed(4)))].sort((a, b) => a - b);
  ok(walls.length === 4 && xs.length === 2 && near(xs[0] + xs[1], 100, 1e-3) && walls.some((f) => f.name.includes(`@${d.id}#m`)), `hole axes at ${xs.join(' and ')}: equal about the plane; the copy names its own faces`);
  d.faces = [...walls.filter((f) => !f.name.includes('@') && near(f.axis.o[0], 15, 1e-3)).map(ref), floor]; d.whole = false;
  good(build(imp), build(imp).results.get(d.id), 72000 - 2 * cut, 'wall, counterbore and floor picked, Whole feature off');
  delete d.whole; d.faces = [floor];
  const re = P.readPart(JSON.parse(P.toJSON(imp)));
  ok(P.fileVersion(imp) === 224 && re.features.at(-1).faces.length === 1 && re.features.at(-1).seeds.length === 0 && near(build(re).stats.volume, r.stats.volume, 1e-6), `saved and opened again (version ${P.fileVersion(imp)})`);
  d.plane = { kind: 'base', name: 'top' };
  const t0 = build(imp);
  ok(t0.results.get(d.id).status === 'error', `another plane that puts the copy off the block: refused (${t0.results.get(d.id).message})`);
  d.plane = { kind: 'fixed', o: [50, 30, 0], n: [0, 1, 0] };
  const t1 = build(imp);
  good(t1, t1.results.get(d.id), 72000 - 2 * cut, 'edited to the other middle plane');
  ok(cyl(t1).some((f) => near(f.axis.o[1], 40, 1e-3) && near(f.axis.o[0], 15, 1e-3)), 'the copy moved to y = 40');
  d.plane = { kind: 'fixed', o: [15, 0, 0], n: [1, 0, 0] };
  const t2 = build(imp);
  refused(t2, t2.results.get(d.id), W['mirror.faces.err.overlap'], 72000 - cut, 'a plane through the hole');
  d.plane = { kind: 'fixed', o: [80, 0, 0], n: [1, 0, 0] };
  const t3 = build(imp);
  refused(t3, t3.results.get(d.id), W['mirror.faces.err.miss'], 72000 - cut, 'a copy outside the block');
  d.plane = { kind: 'fixed', o: [58, 0, 0], n: [1, 0, 0] };
  const t4 = build(imp);
  refused(t4, t4.results.get(d.id), W['mirror.faces.err.partly'], 72000 - cut, 'a copy half off the edge');
  d.plane = { kind: 'fixed', o: [50, 0, 0], n: [1, 0, 0] };
  d.faces = [floor, faceAt(build(imp), (f) => f.type === 'plane' && f.n && f.n[0] < -0.9 && near(f.at[0], 0, 0.01))]; d.whole = false;
  const t5 = build(imp).results.get(d.id);
  ok(t5.status === 'error' && /mirrored|joined/.test(t5.message), `faces that are not one feature: ${t5.message}`);
  d.faces = [];
  ok(build(imp).results.get(d.id).message === W['mirror.faces.err.none'], 'no face picked: says so');
}

section('b) a blind pocket with a floor, and a flat face as the plane');
{
  const part = plate(); const k = sketchOn(part, front, (s) => S.addRect(s, [5, 5], [17, 17]));
  const ex = P.addFeature(part, 'extrude', { sketch: k.id, depth: 5, op: 'cut' });
  if (near(build(part).stats.volume, 48000, 1)) ex.reverse = true;
  const imp = asImport(part), ri = build(imp), pocket = 48000 - ri.stats.volume;
  const floor = faceAt(ri, (f) => f.type === 'plane' && near(f.area, 144, 0.1) && f.at[2] > 0.5 && f.at[2] < 7.5);
  const a = mirror(imp, [floor]);
  good(a.r, a.res, 48000 - 2 * pocket, 'pocket across the reference plane');
  ok(a.res.pattern?.faces === 5 && a.r.stats.faces === 16, `5 faces taken (${a.res.pattern?.faces}, ${a.r.stats.faces} faces)`);
  // a wall 45..50 standing on the plate: its x = 50 face is the plane
  const p2 = P.readPart(JSON.parse(P.toJSON(part)));
  const top = sketchOn(p2, { kind: 'fixed', o: [0, 0, 8], n: [0, 0, 1] }, (s) => S.addRect(s, [45, 20], [50, 40]));
  const wx = P.addFeature(p2, 'extrude', { sketch: top.id, depth: 10, op: 'add' });
  const before = build(p2);
  const face = K.faceRefAt(before, wx.id, [1, 0, 0], [50, 30, 13]);
  const fl = faceAt(before, (f) => f.type === 'plane' && near(f.area, 144, 0.1) && f.at[2] > 0.5 && f.at[2] < 7.5);
  const b = mirror(p2, [fl], face);
  ok(face.kind === 'face', `the plane is a face reference (${face.kind})`);
  good(b.r, b.res, before.stats.volume - pocket, 'pocket across a flat face, part with history');
  ok(P.readPart(JSON.parse(P.toJSON(p2))).features.at(-1).plane.kind === 'face', 'the face plane round-trips');
}

section('c) a round boss');
{
  const part = plate();
  const k = sketchOn(part, front, (s) => S.addCircle(s, [20, 30], 6));
  P.addFeature(part, 'extrude', { sketch: k.id, depth: 14, op: 'add' });
  const imp = asImport(part), ri = build(imp), boss = ri.stats.volume - 48000;
  const side = faceAt(ri, (f) => f.type === 'cylinder');
  const { r, res } = mirror(imp, [side]);
  good(r, res, 48000 + 2 * boss, 'boss');
  ok(cyl(r).length === 2 && near(cyl(r)[0].axis.o[0] + cyl(r)[1].axis.o[0], 100, 1e-3), 'two bosses, equal about the plane');
  const h = mirror(asImport(part), [side], { kind: 'fixed', o: [0, 0, 4], n: [0, 0, 1] });
  good(h.r, h.res, 48000 + 2 * boss, 'boss mirrored to the far face (outside the old bounds, its foot on the bottom face)');
}

section('d) a rib between a floor and a wall');
{
  const part = P.newPart('L');
  extrude(part, (s) => S.addRect(s, [0, 0], [100, 5]), 40);
  const k = sketchOn(part, front, (s) => S.addRect(s, [0, 5], [100, 30]));
  P.addFeature(part, 'extrude', { sketch: k.id, depth: 5, op: 'add' });
  const base = build(part).stats.volume;
  const kr = sketchOn(part, { kind: 'base', name: 'right' }, () => {});
  const fr = build(part).frames.get(kr.id);
  const to2 = (p) => { const d = [p[0] - fr.o[0], p[1] - fr.o[1], p[2] - fr.o[2]]; return [d[0] * fr.x[0] + d[1] * fr.x[1] + d[2] * fr.x[2], d[0] * fr.y[0] + d[1] * fr.y[1] + d[2] * fr.y[2]]; };
  const pts = [[0, 5, 5], [0, 17, 5], [0, 5, 17]].map(to2);
  for (let i = 0; i < 3; i++) S.addLine(kr.sketch, pts[i], pts[(i + 1) % 3]);
  P.addFeature(part, 'extrude', { sketch: kr.id, depth: 4, op: 'add' });
  // the rib sits at x 0..4: move it in from the end
  let r0 = build(part);
  const moved = P.addFeature(part, 'lpattern', { seeds: [part.features.at(-1).id], dir: world('x'), count: 2, spacing: 12 });
  r0 = build(part);
  const imp = asImport(part), ri = build(imp), rib = (ri.stats.volume - base) / 2;
  const slopes = ri.faces.filter((f) => f.type === 'plane' && f.n && Math.abs(Math.abs(f.n[1]) - Math.SQRT1_2) < 0.01).sort((a, b) => a.at[0] - b.at[0]);
  ok(near(rib, 4 * 72, 0.01) && slopes.length === 2 && r0.results.get(moved.id).status === 'ok', `two ribs near one end (${rib.toFixed(2)} mm3 each)`);
  const { r, res } = mirror(imp, [ref(slopes[1])]);
  good(r, res, base + 3 * rib, 'rib');
  const p3 = asImport(part), r3 = build(p3);
  const bad = mirror(p3, [ref(r3.faces.filter((f) => f.type === 'plane' && f.n && Math.abs(Math.abs(f.n[1]) - Math.SQRT1_2) < 0.01)[0])], { kind: 'fixed', o: [0, 11, 0], n: [0, 1, 0] });
  ok(bad.res.status === 'error', `a rib mirrored off the floor is refused (${bad.res.message})`);
}

section('e) an old Mirror of features and of the body');
{
  const part = plate(); const h = hole(part, [10, 10], { kind: 'simple', d: 6, through: true });
  const d = P.addFeature(part, 'mirror', { seeds: [h.id], plane: midPlane(part) });
  const r = build(part);
  ok(r.results.get(d.id).status === 'ok' && cyl(r).length === 2, 'the hole feature mirrored');
  const re = P.readPart(JSON.parse(P.toJSON(part)));
  ok(re.features.at(-1).faces === undefined && P.fileVersion(part) < P.VERSION, `no faces field, no new file version (${P.fileVersion(part)})`);
  d.seeds = 'body'; d.plane = { kind: 'base', name: 'right' };
  ok(near(build(part).stats.volume, 2 * (48000 - Math.PI * 9 * 8), 40), 'the body mirrored');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
