#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-pattern-faces.mjs — MW.1329: linear and circular patterns that repeat picked faces (pattern-faces.js) on the mesh kernel,
 * in Node with manifold-3d. Solids are built, written as STEP by our exact export and opened again (a body with no history).
 *   node tools/partcraft-test/test-pattern-faces.mjs [--verbose]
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

section('a) a through hole on an opened STEP plate, Linear 5 x 3');
let holeArea, holeImport;
{
  const part = plate(); hole(part, [10, 10], { kind: 'simple', d: 6, through: true });
  holeImport = asImport(part);
  const r0 = build(holeImport);
  holeArea = (100 * 60 * 8 - r0.stats.volume) / 8;
  const wall = faceAt(r0, (f) => f.type === 'cylinder');
  const imp = asImport(part);
  const { r, res, d } = pattern(imp, 'lpattern', grid([wall], 5, 20, { count2: 3, spacing2: 20, dir2: world('y') }));
  ok(res.status === 'ok' && !res.warning, `builds (${res.message || res.warning || 'ok'})`);
  ok(near(r.stats.volume, 48000 - 15 * holeArea * 8, 48000 * 1e-6), `volume ${r.stats.volume.toFixed(3)} = plate minus 15 holes`);
  ok(near(r.stats.volume, 48000 - 15 * Math.PI * 9 * 8, 0.001 * r.stats.volume), 'within 0.1 percent of 15 true cylinders');
  ok(cyl(r).length === 15 && r.stats.genus === 15 && closed(r.mesh), `15 round walls, genus 15, closed (${cyl(r).length}, ${r.stats.genus})`);
  ok(res.pattern?.faces === 1 && res.pattern?.made === 14, 'one face repeated, 14 copies');
  ok(new Set(cyl(r).map((f) => f.name)).size === 15 && cyl(r).some((f) => f.name.includes(`@${d.id}#1`)), 'each copy names its own faces');
  // g) edit, suppress
  d.count = 3; ok(cyl(build(imp)).length === 9, 'count edited to 3: 9 holes');
  d.suppressed = true; ok(near(build(imp).stats.volume, 48000 - holeArea * 8, 0.01), 'suppressed: one hole again');
  delete d.suppressed; d.count = 5; d.skip = [1, 2]; ok(cyl(build(imp)).length === 13, 'skip 1 and 2: 13 holes');
  delete d.skip; d.layers = 2; d.layerSpacing = 8; const rl = build(imp);
  ok(rl.results.get(d.id).warning && cyl(rl).length === 15, `a second layer above the plate leaves the body: named and skipped (${rl.results.get(d.id).warning})`);
  delete d.layers; delete d.layerSpacing;
  const re = P.readPart(JSON.parse(JSON.stringify(P.toJSON(imp))));
  ok(re.features.at(-1).faces.length === 1 && near(build(re).stats.volume, r.stats.volume, 1e-6), `saved and opened again (version ${P.fileVersion(imp)})`);
}

section('b) Circular 6 round the plate centre: copies that leave the plate are named');
{
  const imp = P.readPart(JSON.parse(JSON.stringify(P.toJSON(holeImport))));
  const wall = faceAt(build(imp), (f) => f.type === 'cylinder');
  const { r, res, d } = pattern(imp, 'cpattern', { faces: [wall], axis: { kind: 'fixed', o: [50, 30, 0], d: [0, 0, 1] }, count: 6, angle: 360 });
  ok(res.status === 'ok' && /Copies 1, 4 of 5/.test(res.warning || ''), `named: ${res.warning || res.message}`);
  ok(cyl(r).length === 4 && near(r.stats.volume, 48000 - 4 * holeArea * 8, 0.01), `4 holes (${cyl(r).length})`);
  d.axis = { kind: 'fixed', o: [500, 30, 0], d: [0, 0, 1] };
  const none = build(imp);
  ok(none.results.get(d.id).status === 'error' && near(none.stats.volume, 48000 - holeArea * 8, 0.01), `every copy outside: refused, nothing changed (${none.results.get(d.id).message})`);
}

section('c) a blind pocket: Whole feature from one click on the floor');
{
  const part = plate(); const k = sketchOn(part, { kind: 'base', name: 'front' }, (s) => S.addRect(s, [5, 5], [17, 17]));
  P.addFeature(part, 'extrude', { sketch: k.id, depth: 5, op: 'cut' });
  let r0 = build(part);
  if (near(r0.stats.volume, 48000, 1)) { part.features.at(-1).reverse = true; r0 = build(part); }
  const imp = asImport(part);
  const ri = build(imp);
  const pocket = 48000 - ri.stats.volume;
  ok(near(pocket, 12 * 12 * 5, 0.01) && ri.stats.faces === 11, `the pocket plate (${pocket.toFixed(2)}, ${ri.stats.faces} faces)`);
  const floor = faceAt(ri, (f) => f.type === 'plane' && near(f.area, 144, 0.1) && f.at[2] > 0.5 && f.at[2] < 7.5);
  const { r, res, d } = pattern(imp, 'lpattern', grid([floor], 4, 20));
  ok(res.status === 'ok' && res.pattern?.faces === 5 && res.pattern?.made === 3, `5 faces taken, 3 copies (${res.message || JSON.stringify(res.pattern)})`);
  ok(near(r.stats.volume, 48000 - 4 * pocket, 0.01) && r.stats.faces === 6 + 4 * 5 && closed(r.mesh), `4 pockets of 5 faces (${r.stats.volume.toFixed(2)}, ${r.stats.faces})`);
  d.whole = false;
  const r2 = build(imp).results.get(d.id);
  ok(r2.status === 'error' && /cannot be repeated/.test(r2.message), `the floor alone is refused with Defeature's reason (${r2.message})`);
  delete d.whole;
  const wall = faceAt(ri, (f) => f.type === 'plane' && near(f.area, 60, 0.1) && near(f.at[0], 5, 0.01));
  d.faces = [wall];
  ok(build(imp).results.get(d.id).pattern?.faces === 5, 'a click on a wall takes the same 5 faces');
  d.faces = [floor, faceAt(ri, (f) => f.type === 'plane' && f.n && f.n[0] < -0.9 && near(f.at[0], 0, 0.01))]; d.whole = false;
  ok(build(imp).results.get(d.id).status === 'error', 'faces that are not one feature are refused');
}

section('d) a round boss, Circular 4');
{
  const part = plate(100, 100, 8);
  const k = sketchOn(part, { kind: 'base', name: 'front' }, (s) => S.addCircle(s, [75, 50], 6));
  P.addFeature(part, 'extrude', { sketch: k.id, depth: 14, op: 'add' });
  const imp = asImport(part);
  const ri = build(imp);
  const boss = ri.stats.volume - 80000;
  ok(near(boss, Math.PI * 36 * 6, 3), `the boss plate (${boss.toFixed(2)})`);
  const side = faceAt(ri, (f) => f.type === 'cylinder');
  const { r, res } = pattern(imp, 'cpattern', { faces: [side], axis: { kind: 'fixed', o: [50, 50, 0], d: [0, 0, 1] }, count: 4, angle: 360 });
  ok(res.status === 'ok' && res.pattern?.faces === 2 && res.pattern?.made === 3 && !res.warning, `2 faces, 3 copies (${res.message || res.warning || JSON.stringify(res.pattern)})`);
  ok(near(r.stats.volume, 80000 + 4 * boss, 0.01) && cyl(r).length === 4 && r.stats.bodies === 1 && closed(r.mesh), `four bosses (${r.stats.volume.toFixed(2)})`);
}

section('e) a rib between a floor and a wall, Linear 4');
{
  // an L: floor 100 x 40 x 5 and a wall 100 x 5 x 30 at the back, with a triangular rib 4 wide
  const part = P.newPart('L');
  extrude(part, (s) => S.addRect(s, [-20, 0], [100, 5]), 40);
  const k = sketchOn(part, front, (s) => S.addRect(s, [-20, 5], [100, 30]));
  P.addFeature(part, 'extrude', { sketch: k.id, depth: 5, op: 'add' });
  const base = build(part).stats.volume;
  const kr = sketchOn(part, { kind: 'base', name: 'right' }, (s) => {});
  const fr = build(part).frames.get(kr.id);
  const to2 = (p) => { const d = [p[0] - fr.o[0], p[1] - fr.o[1], p[2] - fr.o[2]]; return [d[0] * fr.x[0] + d[1] * fr.x[1] + d[2] * fr.x[2], d[0] * fr.y[0] + d[1] * fr.y[1] + d[2] * fr.y[2]]; };
  const pts = [[0, 5, 5], [0, 17, 5], [0, 5, 17]].map(to2);
  for (let i = 0; i < 3; i++) S.addLine(kr.sketch, pts[i], pts[(i + 1) % 3]);
  const ex = P.addFeature(part, 'extrude', { sketch: kr.id, depth: 4, op: 'add' });
  let r0 = build(part);
  ok(r0.results.get(ex.id).status === 'ok', `rib sketch builds (${r0.results.get(ex.id).message || 'ok'})`);
  const imp = asImport(part);
  const ri = build(imp);
  const rib = ri.stats.volume - base;
  ok(near(rib, 4 * 72, 0.01), `the rib plate (rib ${rib.toFixed(2)} mm3, ${ri.stats.faces} faces)`);
  const slope = faceAt(ri, (f) => f.type === 'plane' && f.n && Math.abs(Math.abs(f.n[1]) - Math.SQRT1_2) < 0.01);
  const { r, res, d } = pattern(imp, 'lpattern', grid([slope], 4, 20));
  ok(res.status === 'ok' && res.pattern?.made === 3 && !res.warning, `Linear 4 (${res.message || res.warning || JSON.stringify(res.pattern)})`);
  ok(near(r.stats.volume, base + 4 * rib, 0.01) && r.stats.bodies === 1 && closed(r.mesh), `four ribs (${r.stats.volume.toFixed(2)} = ${(base + 4 * rib).toFixed(2)})`);
  d.dir = world('y'); d.count = 2; d.spacing = 10;
  const up = build(imp).results.get(d.id);
  ok(up.status === 'error', `a rib lifted off the floor is refused (${up.message})`);
}

section('f) a part with history: faces work, features are unchanged');
{
  const part = plate(); const h = hole(part, [10, 10], { kind: 'simple', d: 6, through: true });
  const r0 = build(part);
  const wall = faceAt(r0, (f) => f.type === 'cylinder');
  const { r, res, d } = pattern(part, 'lpattern', grid([wall], 3, 20));
  ok(res.status === 'ok' && cyl(r).length === 3, `faces on a part with history (${res.message || cyl(r).length})`);
  delete d.faces; d.seeds = [h.id];
  ok(cyl(build(part)).length === 3, 'the same pattern on the hole feature');
  ok(P.fileVersion(part) < P.VERSION, `a feature pattern does not ask for the new file version (${P.fileVersion(part)} < ${P.VERSION})`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
