#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-asm-extrude-part.mjs — MW.1450: "New part" as an Extrude's result in a part of an assembly (asm-extrude-part.js takeOut).
 *   node tools/partcraft-test/test-asm-extrude-part.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
await import('./fixtures.mjs');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), X = await import(DEV + 'asm-extrude-part.js'), K = await import(DEV + 'kernel.js');
const { solveSketch } = await import(DEV + 'solver.js');
const { listBodies } = await import(DEV + 'body-shells.js');
const { buildExact, freeBuild } = await import(DEV + 'krn-build.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const KK = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); if (!e.loaded) await e.ready(); return e; } };
const build = async (part) => { const r = await buildExact(part, KK, { checkpoints: false }); return r; };
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;
const sum = (r, part) => listBodies(part, r).reduce((a, b) => a + b.volume, 0);
const box = (b) => [0, 1, 2].map((k) => b.bbox.max[k] - b.bbox.min[k]);

const square = (at, to) => { const k = S.newSketch(); S.addRect(k, at, to); solveSketch(k); return k; };
function plate() {
  const part = P.newPart('Plate');
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: square([0, 0], [100, 60]) });
  const e = P.addFeature(part, 'extrude', { sketch: sk.id, depth: 10 });
  return { part, e };
}
const topFace = (e) => ({ kind: 'face', feature: e.id, face: 'end' });
function boss(part, base, at, depth, props = {}) {
  const sk = P.addFeature(part, 'sketch', { plane: topFace(base), sketch: square(at, [at[0] + 20, at[1] + 20]) });
  const e = P.addFeature(part, 'extrude', { sketch: sk.id, depth, op: 'new', ...props });
  e.toPart = true;
  return { sk, e };
}
const name = (i) => 'Part ' + (i + 2);

console.log('== the plate and a 20 × 20 × 30 extrude as New part');
{
  const { part, e } = plate();
  const base = await build(part), v0 = sum(base, part);
  const { e: b } = boss(part, e, [10, 10], 30);
  const r = await build(part);
  const taken = listBodies(part, r).find((x) => near(x.volume, 12000, 0.1));
  ok(taken, 'built as a body of its own, like New body');
  const got = X.takeOut(part, r, { name });
  ok(got.made.length === 1 && got.refused.length === 0, 'one part made: ' + JSON.stringify(got.refused));
  ok(got.rest.features.length === 2, 'the plate has its own two steps again: ' + got.rest.features.length);
  const rr = await build(got.rest);
  ok(near(sum(rr, got.rest), v0), `the plate is the same volume: ${sum(rr, got.rest)} / ${v0}`);
  const m = got.made[0];
  ok(m.kept === 'history' && m.part.features.map((f) => f.type).join() === 'sketch,extrude', 'the new part keeps the sketch and the extrude: ' + m.kept);
  ok(m.part.features[0].plane.kind === 'fixed' && m.part.features[1].op === 'add' && !m.part.features[1].toPart, 'on a fixed plane, an Add');
  const mr = await build(m.part), mb = listBodies(m.part, mr)[0];
  ok(near(mb.volume, taken.volume) && mb.bbox.min.every((x, k) => near(x, taken.bbox.min[k])) && mb.bbox.max.every((x, k) => near(x, taken.bbox.max[k])), `the same solid at the same place: ${mb.volume} ${JSON.stringify(mb.bbox)} / ${JSON.stringify(taken.bbox)}`);
  ok(near(box(mb)[0], 20) && near(box(mb)[2], 20) && near(box(mb)[1], 30) && near(mb.bbox.min[1], 10), 'box 20 × 30 (up) × 20, foot on the top face');
  m.part.features[1].depth = 50;
  const m5 = await build(m.part);
  ok(near(sum(m5, m.part), 20000), 'the depth can be changed to 50');
  ok(!('toPart' in JSON.parse(P.toJSON(part)).features.at(-1)) && !/toPart/.test(P.toJSON(part)) && P.readPart(P.toJSON(part)).features.at(-1).op === 'new', 'a part file holds New body, never the choice');
  for (const x of [base, r, rr, mr, m5]) freeBuild(KK, x);
}
console.log('== two extrudes give two parts');
{
  const { part, e } = plate();
  boss(part, e, [5, 5], 30); boss(part, e, [50, 20], 12);
  const r = await build(part), got = X.takeOut(part, r, { name });
  ok(got.made.length === 2 && got.made[0].name !== got.made[1].name && got.rest.features.length === 2, 'two parts: ' + got.made.map((x) => x.name));
  freeBuild(KK, r);
}
console.log('== a later step that needs the body');
for (const [what, add] of [
  ['a fillet on it', (part, b) => P.addFeature(part, 'fillet', { r: 2, edges: [{ faces: [b.e.id + '.end', b.e.id + '.side:l1'], at: [0, 0, 0] }] })],
  ['a cut through it', (part, b, e) => { const sk = P.addFeature(part, 'sketch', { plane: topFace(e), sketch: square([15, 15], [20, 20]) }); P.addFeature(part, 'extrude', { sketch: sk.id, op: 'cut', depth: 20, reverse: true }); }],
]) {
  const { part, e } = plate();
  const b = boss(part, e, [10, 10], 30);
  add(part, b, e);
  const r = await build(part), got = X.takeOut(part, r, { name });
  ok(got.made.length === 0 && got.refused.length === 1 && got.rest.features.length === part.features.length && got.rest.features.every((f) => !f.toPart), `${what}: refused, the extrude stays as New body (${JSON.stringify(got.refused)})`);
  freeBuild(KK, r);
}
console.log('== through all becomes a depth; no such extrude');
{
  const { part, e } = plate();
  const sk = P.addFeature(part, 'sketch', { plane: topFace(e), sketch: square([10, 10], [30, 30]) });
  const x = P.addFeature(part, 'extrude', { sketch: sk.id, depth: 7, op: 'new' }); x.toPart = true; x.suppressed = true;
  const r = await build(part), got = X.takeOut(part, r, { name });
  ok(got.made.length === 0 && got.rest.features.length === 4, 'a step that is switched off takes nothing out');
  freeBuild(KK, r);
  const plain = plate(), pr = await build(plain.part), pg = X.takeOut(plain.part, pr, { name });
  ok(pg.made.length === 0 && JSON.stringify(pg.rest) === JSON.stringify(plain.part), 'a part with no such extrude comes back untouched');
  freeBuild(KK, pr);
}
console.log('== an end that leans on something else becomes a depth; parameters go along');
{
  const { part, e } = plate();
  const { e: b } = boss(part, e, [10, 10], 7, { end: 'upto', upto: { kind: 'fixed', o: [0, 40, 0], n: [0, 1, 0] } });
  const r = await build(part), got = X.takeOut(part, r, { name });
  const x = got.made[0]?.part.features[1];
  ok(x && got.made[0].kept === 'history' && x.end === 'blind' && near(x.depth, 30) && !x.upto, 'up to a plane → 30 deep: ' + JSON.stringify([got.refused, x && [x.end, x.depth]]));
  if (x) { const mr = await build(got.made[0].part); ok(near(sum(mr, got.made[0].part), 12000), 'same solid'); freeBuild(KK, mr); }
  freeBuild(KK, r);
  b.end = 'blind'; b.upto = null; b.depth = 30;
  part.params = { vars: [{ name: 'base', expr: '15' }, { name: 'h', expr: 'base*2' }, { name: 'other', expr: '1' }], links: [{ target: b.id + '.depth', expr: 'h' }, { target: e.id + '.depth', expr: 'other*10' }] };
  const r2 = await build(part), g2 = X.takeOut(part, r2, { name });
  const np = g2.made[0]?.part;
  ok(np?.params && np.params.vars.map((v) => v.name).join() === 'base,h' && np.params.links.length === 1, 'the parameters it reads come with their values: ' + JSON.stringify(np?.params));
  ok(g2.rest.params.links.length === 1, 'the plate keeps only its own link');
  if (np) ok(P.readPart(P.toJSON(np)).params.vars.length === 2, 'the new part opens again');
  freeBuild(KK, r2);
}
console.log('== a sketch that cannot stand by itself: a fixed body');
{
  const { part, e } = plate();
  const axis = S.newSketch(); S.addLine(axis, [0, 0], [0, 10]);
  const { e: b } = boss(part, e, [10, 10], 30);
  const at = part.features.findIndex((f) => f.id === b.sketch);
  const lf = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: axis });
  part.features.splice(at, 0, ...part.features.splice(part.features.indexOf(lf), 1));
  b.dir = { kind: 'line', sketch: lf.id, entity: axis.entities.find((x) => x.type === 'line').id };
  const r = await build(part), got = X.takeOut(part, r, { name });
  const m = got.made[0];
  ok(m?.kept === 'body' && m.part.features.length === 1 && m.part.features[0].type === 'import' && m.part.features[0].fixed, 'one fixed body: ' + JSON.stringify([got.refused, m?.kept, [...r.results].filter(([, x]) => x.status !== 'ok')]));
  const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')); const M = await Module(); M.setup();
  if (m) { const mr = K.regenerate(m.part, M); ok(near(sum(mr, m.part), 12000, 0.1), 'the same volume (the default kernel): ' + sum(mr, m.part)); ok(P.readPart(P.toJSON(m.part)).features.length === 1, 'it opens again'); }
  ok(got.rest.features.some((f) => f.id === b.sketch), 'its sketch stays in the plate');
  freeBuild(KK, r);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
