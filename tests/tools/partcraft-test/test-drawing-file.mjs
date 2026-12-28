#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// 0.16 MW.1433: a drawing file of its own for an assembly (drawing-file.js): the file holds no part and no assembly data, draws what
// the drawing inside the assembly draws, sees a change, opens from its snapshot without the assembly.
// Run: node tools/partcraft-test/test-drawing-file.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), A = await import(DEV + 'assembly.js');
const { regenerate } = await import(DEV + 'kernel.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const SH = await import(DEV + 'asm-sheet.js'), DF = await import(DEV + 'drawing-file.js'), D = await import(DEV + 'drawing.js');
const M = await Module(); M.setup();
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };

const block = (name, w, h, d) => {
  const part = P.newPart(name);
  const sk = S.newSketch(); S.addRect(sk, [-w / 2, -h / 2], [w / 2, h / 2]);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: d });
  return part;
};
const asm = A.newAssembly('Gear');
const at = (x) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1];
const i1 = A.insertPart(asm, block('Base', 60, 40, 10), { place: at(0) });
const i2 = A.insertPart(asm, block('Pin', 10, 10, 30), { place: at(60) });
const i3 = A.insertPart(asm, block('Cap', 20, 20, 6), { place: at(110) });
const buildsOf = (a) => new Map(Object.entries(a.parts).map(([pid, p]) => [pid, regenerate(P.readPart(P.toJSON(p.part)), M, { checkpoints: false })]));
const builds = buildsOf(asm), world = A.placeAll(asm, builds).world;
const drawing = SH.asmDrawingNew(asm, builds, world, M);
{ // a balloon on every part, as Auto balloons places them
  const scene = SH.asmScene(asm, builds, world), data = SH.asmViewData(scene, drawing, M), info = SH.asmInfo(scene, asm, builds, drawing);
  const sheet = D.composeSheet(data, { name: asm.name, drawing, sheetId: 's1', asm: info });
  const { addItem } = await import(DEV + 'drawing-items.js');
  for (const b of SH.autoBalloons(scene, info, drawing, sheet, 'front').made) addItem(drawing, b);
}
asm.drawing = drawing;

const draw = (a, b, w, d) => {
  const scene = SH.asmScene(a, b, w), data = SH.asmViewData(scene, d, M), info = SH.asmInfo(scene, a, b, d);
  return { scene, data, info, sheet: D.composeSheet(data, { name: a.name, drawing: d, sheetId: 's1', asm: info, date: new Date('2026-01-01') }) };
};
const inside = draw(asm, builds, world, drawing);
const balloons = (s) => s.items.filter((x) => x.kind === 'balloon');

const made = DF.sheetsOfAsm(asm, 'Drawing 1');
const doc = { name: 'Gear drawing', link: { path: 'Gear.partcraft-asm.json', name: 'Gear', stamp: { hash: DF.stampOf(asm) } }, sheets: made.sheets, at: 0, settings: { redraw: 'auto' }, snapshot: [DF.freeze(asm, inside.data, inside.info, inside.scene)] };
const text = DF.toJSON(doc);

test('the file holds a link, one drawing, a snapshot, and none of the assembly or its parts', () => {
  const j = JSON.parse(text);
  assert.equal(j.kind, 'drawing');
  assert.equal(j.format, 'partcraft-drawing');
  assert.equal(j.sheets.length, 1);
  assert.equal(j.link.path, 'Gear.partcraft-asm.json');
  assert.ok(j.snapshot[0].data.views.front.visible.length > 0);
  const keys = new Set();
  const walk = (v) => { if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (!Array.isArray(v)) keys.add(k); walk(x); } };
  walk(j);
  for (const k of ['parts', 'instances', 'joints', 'features', 'sketch', 'mates', 'couplings']) assert.ok(!keys.has(k), 'the file has a "' + k + '" key');
  assert.ok(DF.isDrawingText(text));
});
test('a drawing file is refused as a part and as an assembly, in words', () => {
  for (const read of [(x) => P.readPart(x), (x) => A.readAssembly(x)]) assert.throws(() => read(text), /drawing file/);
});
test('read back with the assembly beside it: the same views, balloons and three parts list rows', () => {
  const back = DF.readDoc(text);
  const a = A.readAssembly(A.toJSON(asm));
  Object.assign(a, DF.asmDrawings(back.sheets, back.at));
  assert.equal(DF.stampOf(a), back.link.stamp.hash);
  const b = buildsOf(a), got = draw(a, b, A.placeAll(a, b).world, a.drawing);
  assert.deepEqual(got.data.views.front.visible, inside.data.views.front.visible);
  assert.equal(got.info.rows.length, 3);
  assert.deepEqual(got.info.rows.map((r) => [r.item, r.qty, r.name]), inside.info.rows.map((r) => [r.item, r.qty, r.name]));
  assert.deepEqual(got.sheet.strokes, inside.sheet.strokes);
  assert.deepEqual(got.sheet.texts, inside.sheet.texts);
});
test('the stamp does not change with the assembly\'s own drawings', () => {
  const a = A.readAssembly(A.toJSON(asm)); delete a.drawing;
  assert.equal(DF.stampOf(a), doc.link.stamp.hash);
});
test('a fourth instance: the stamp differs; redrawn there are four, the quantity is raised and the three balloons stay', () => {
  const a = A.readAssembly(A.toJSON(asm));
  A.insertPart(a, null, { pid: i2.part, place: at(150) });
  assert.notEqual(DF.stampOf(a), doc.link.stamp.hash);
  Object.assign(a, DF.asmDrawings(doc.sheets, 0));
  const b = buildsOf(a), got = draw(a, b, A.placeAll(a, b).world, a.drawing);
  assert.equal(got.scene.instances.length, 4);
  assert.equal(got.info.rows.find((r) => r.name === 'Pin').qty, '2');
  assert.equal(balloons(got.sheet).length, 3);
  assert.ok(balloons(got.sheet).every((x) => !x.lost));
});
test('without the assembly: composed from the snapshot, the same drawn lines, marked out of date', () => {
  const back = DF.readDoc(text), d = back.sheets[0].drawing, snap = back.snapshot[0];
  const sheet = D.composeSheet(DF.frozenData(snap), { name: 'Gear', drawing: d, sheetId: 's1', asm: DF.frozenInfo(snap, d), date: new Date('2026-01-01') });
  const close = (a, b) => { assert.equal(a.length, b.length); a.forEach((x, k) => x.segs.forEach((g, i) => g.forEach((v, j) => assert.ok(Math.abs(v - b[k].segs[i][j]) < 1e-5)))); };
  close(sheet.strokes, inside.sheet.strokes);
  assert.deepEqual(sheet.texts.map((x) => x.text), inside.sheet.texts.map((x) => x.text));
  assert.equal(balloons(sheet).length, 3);
  assert.ok(balloons(sheet).every((x) => !x.lost));
  DF.outOfDateMark(sheet, 'Out of date'); DF.outOfDateMark(sheet, 'Out of date');
  assert.equal(sheet.texts.filter((x) => x.outOfDate).length, 1);
  assert.ok(D.toPdf(sheet).bytes || D.toPdf(sheet));
});
test('relinked to an assembly without the pin: its balloon is listed as finding no part', () => {
  const a = A.readAssembly(A.toJSON(asm)); A.removeInstance(a, i2.id);
  const lost = DF.lostBalloons(doc.sheets, a);
  assert.deepEqual(lost.map((x) => x.inst), [i2.id]);
});
test('a template keeps sheets, places and columns, and no link or balloons', () => {
  const tpl = DF.readTemplate(JSON.parse(JSON.stringify(DF.templateOf(doc, 'House'))));
  assert.equal(tpl.name, 'House');
  assert.ok(!JSON.stringify(tpl).includes('partcraft-asm'));
  assert.equal(tpl.sheets[0].drawing.items?.filter((q) => q.kind === 'balloon').length || 0, 0);
  assert.deepEqual(tpl.sheets[0].balloonViews, ['front']);
  assert.deepEqual(tpl.sheets[0].drawing.layout, DF.readDoc(text).sheets[0].drawing.layout);
  assert.deepEqual(tpl.sheets[0].drawing.partsList.cols, drawing.partsList.cols);
});
test('moving sheets out and back gives the same drawings', () => {
  const a = A.readAssembly(A.toJSON(asm));
  const out = DF.sheetsOfAsm(a, 'Drawing 1');
  delete a.drawing;
  Object.assign(a, DF.asmDrawings(out.sheets, out.at));
  assert.deepEqual(a.drawing, A.readAssembly(A.toJSON(asm)).drawing);
  const two = DF.asmDrawings([{ name: 'A', drawing: a.drawing }, { name: 'B', drawing: a.drawing }], 1);
  assert.equal(two.drawingSet.at, 1);
  assert.equal(DF.sheetsOfAsm(two, 'x').sheets.length, 2);
});
test('damaged and newer files are refused', () => {
  for (const bad of ['{', '{"format":"partcraft-drawing","kind":"drawing","version":99}', JSON.stringify({ ...JSON.parse(text), link: { path: 'x' } }), JSON.stringify({ ...JSON.parse(text), sheets: [] })]) assert.throws(() => DF.readDoc(bad));
  const j = JSON.parse(text); j.snapshot = [{ data: { views: { front: {} } } }];
  assert.equal(DF.readDoc(JSON.stringify(j)).snapshot[0], null);
});
console.log(n + ' passed');
