#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-mw160-named-views.mjs — views saved by name (0.14 MW.160): the store (unique names, order, delete), validation on open and
 * the dropped-list note, ids of bodies that are gone, an older file written back unchanged, undo against a change that is no undo
 * step, and the camera blend turning the short way round. Parts and assemblies.
 *   node tools/partcraft-test/test-mw160-named-views.mjs [--verbose]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
await import('./fixtures.mjs');   // the English words
const [P, S, A, V, B, VC] = await Promise.all(['part.js', 'sketch.js', 'assembly.js', 'named-views.js', 'bodies.js', 'viewcube.js'].map((f) => import(DEV + f)));
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

const cam = (eye = [0, 0, 100], target = [0, 0, 0], up = [0, 1, 0], half = 50) => ({ eye, target, up, half, lens: 'parallel' });
const none = { bodies: [], sketches: [], planes: false };
const word = (n) => 'View ' + n;

// ---- the store
const doc = {};
ok(V.defaultName(doc, word) === 'View 1', 'the first name offered is View 1');
const a = V.addView(doc, { name: 'View 1', cam: cam(), hide: none });
const b = V.addView(doc, { name: V.defaultName(doc, word), cam: cam(), hide: none });
ok(a.id === 'v1' && b.id === 'v2' && b.name === 'View 2', 'ids and default names count up');
const c = V.addView(doc, { name: 'view 1', cam: cam(), hide: none });
ok(c.name === 'view 1 2', 'a taken name gets a number (case does not count): ' + c.name);
ok(V.renameView(doc, b.id, 'View 1') && b.name === 'View 1 3', 'a rename to a taken name gets a number: ' + b.name);
ok(!V.renameView(doc, b.id, '   '), 'an empty name changes nothing');
ok(V.addView(doc, { name: 'x'.repeat(200), cam: cam(), hide: none }).name.length === V.NAME_MAX, 'a name is cut at 80 characters');
ok(!V.moveView(doc, 'v1', -1) && V.moveView(doc, 'v1', 1) && doc.savedViews[1].id === 'v1', 'move down; the top does not move up');
ok(V.updateView(doc, 'v1', { cam: cam([10, 0, 0]), hide: { bodies: ['f2'], sketches: [], planes: true } }) && V.findView(doc, 'v1').cam.eye[0] === 10 && V.findView(doc, 'v1').hide.planes === true, 'update replaces camera and hidden set');
ok(!V.updateView(doc, 'v1', { cam: cam([0, 0, 0]), hide: none }), 'a camera with the eye on the target is refused');
for (const v of [...doc.savedViews]) V.removeView(doc, v.id);
ok(!('savedViews' in doc), 'removing the last view removes the key');
for (let i = 0; i < V.MAX_VIEWS; i++) V.addView(doc, { name: 'n' + i, cam: cam(), hide: none });
ok(doc.savedViews.length === 100 && V.addView(doc, { name: 'one more', cam: cam(), hide: none }) === null, 'at most 100 views');

// ---- cleaning
const k = { savedViews: [{ id: 'v1', name: 'a', cam: cam(), hide: { bodies: ['f2', 'f9'], sketches: ['f1', 'f8'], planes: false } }] };
V.cleanViews(k, { body: (id) => id === 'f2', sketch: (id) => id === 'f1' });
ok(k.savedViews.length === 1 && k.savedViews[0].hide.bodies.join() === 'f2' && k.savedViews[0].hide.sketches.join() === 'f1', 'ids that are gone are dropped, the view stays');

// ---- the part file
function plate() {
  const part = P.newPart('Plate');
  const sk = S.newSketch(); S.addRect(sk, [0, 0], [40, 20]);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s1.id, depth: 5 });
  return part;
}
const old = P.toJSON(plate());
ok(!old.includes('savedViews'), 'a part with no views writes no new key');
const read = P.readPart(old);
ok(!('savedViews' in read) && P.toJSON(read) === P.toJSON(P.readPart(P.toJSON(read))), 'an older file reads and writes the same');
const part = plate(), ext = part.features[1].id;
V.addView(part, { name: 'Underside', cam: cam([1.25, -3.000000000000001, 7], [0.1, 0.2, 0.3]), hide: { bodies: [ext, 'f999'], sketches: [], planes: true } });
const back = P.readPart(P.toJSON(part));
ok(back.savedViews?.length === 1 && back.savedViews[0].name === 'Underside' && back.savedViews[0].cam.eye[1] === -3.000000000000001, 'a view goes through the file with every digit');
ok(back.savedViews[0].hide.bodies.join() === ext && back.savedViews[0].hide.planes === true, 'a hidden body whose feature is gone is dropped on open');
ok(P.lastFolderNotes().length === 0, 'a good list says nothing');

const bad = (mutate, why) => {
  const j = JSON.parse(P.toJSON(part));
  mutate(j);
  const r = P.readPart(JSON.stringify(j));
  ok(!r.savedViews && r.features.length === 2 && P.lastFolderNotes().some((n) => n.key === 'namedviews.open.dropped'), 'dropped with a line, the part opens: ' + why);
};
bad((j) => { j.savedViews = 'no'; }, 'not a list');
bad((j) => { j.savedViews = Array.from({ length: 101 }, (_, i) => ({ ...j.savedViews[0], id: 'v' + (i + 1), name: 'n' + i })); }, 'over 100');
bad((j) => { j.savedViews[0].name = 'x'.repeat(81); }, 'name over 80');
bad((j) => { j.savedViews[0].cam.eye[0] = null; }, 'a number that is not finite');
bad((j) => { j.savedViews[0].cam.half = 0; }, 'no size');
bad((j) => { j.savedViews[0].cam.up = [0, 0, 0]; }, 'no up');
bad((j) => { delete j.savedViews[0].hide; }, 'no hidden set');
bad((j) => { j.savedViews.push({ ...j.savedViews[0] }); }, 'the same id twice');

// ---- undo: Save view is a step; going to a view (History.adopt) is not
const h = new P.History(), p2 = plate(), body = p2.features[1].id;
h.push(p2, 'Save view');
V.addView(p2, { name: 'one', cam: cam(), hide: none });
h.adopt(p2, () => B.setBodiesHidden(p2, [body], true));
ok(h.undoStack.length === 1, 'adopt adds no step');
h.undo(p2);
ok(!p2.savedViews && B.isBodyHidden(p2, body), 'undo removes the saved view and leaves what going to a view hid');
h.redo(p2);
ok(p2.savedViews?.length === 1 && B.isBodyHidden(p2, body), 'redo brings it back');

// ---- the assembly
const asm = A.newAssembly('Asm');
A.insertPart(asm, plate()); A.insertPart(asm, plate());
const [i1, i2] = asm.instances.map((i) => i.id);
ok(!A.toJSON(asm).includes('savedViews'), 'an assembly with no views writes no new key');
V.addView(asm, { name: 'Open', cam: cam(), hide: { bodies: [i2, 'i999'], sketches: [], planes: false } });
let ra = A.readAssembly(A.toJSON(asm));
ok(ra.savedViews?.[0].hide.bodies.join() === i2 && !A.lastSavedViewsDropped() && Array.isArray(ra.views), 'an assembly keeps its views beside its exploded views; an instance that is gone is dropped');
const ja = JSON.parse(A.toJSON(asm)); ja.savedViews = [{ id: 'v1' }];
ra = A.readAssembly(JSON.stringify(ja));
ok(!ra.savedViews && ra.instances.length === 2 && A.lastSavedViewsDropped() && i1, 'a broken list in an assembly is dropped and said');

// ---- the camera blend: the short way round
const at = (deg) => { const r = deg * Math.PI / 180; return cam([100 * Math.sin(r), 0, 100 * Math.cos(r)]); };
const from = V.camFrame(at(170)), to = V.camFrame(at(-170));
const mid = V.blendFrame(from, to, 0.5);
ok(near(mid.dir[0], 0, 1e-9) && near(mid.dir[2], 1, 1e-9), 'from 170° to -170° passes 180° (20° of turn), not 0°: dir ' + mid.dir.map((x) => x.toFixed(3)));
ok(near(VC.viewAngle(from, mid), 10 * Math.PI / 180, 1e-9), 'half-way is half the turn');
const f2 = V.camFrame(cam([0, 0, 100], [10, 20, 0], [0, 1, 0], 200)), f1 = V.camFrame(cam([0, 0, 100], [0, 0, 0], [0, 1, 0], 50));
const m2 = V.blendFrame(f1, f2, 0.5);
ok(near(m2.half, 100) && V.blendFrame(f1, f2, 0).half === 50 && V.blendFrame(f1, f2, 1).half === 200 && V.blendFrame(f1, f2, 1).target[1] === 20, 'zoom changes by factor, ends land exactly');

// ---- 0.16 MW.1132: sketches in a view, the file, merge
const SH = await import(DEV + 'sketch-hide.js');
{
  const pt = plate();
  const sk2 = P.addFeature(pt, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: S.newSketch() });
  ok(SH.hiddenSketchIds(pt.features).length === 0, 'no sketch is hidden at first');
  ok(SH.setSketchesHidden(pt.features, [sk2.id], true) === 1 && SH.hiddenSketchIds(pt.features).join() === sk2.id, 'a sketch is hidden by its id');
  ok(SH.setSketchesHidden(pt.features, [sk2.id], true) === 0, 'hiding twice changes nothing');
  const sav = P.readPart(P.toJSON(pt));
  ok(SH.hiddenSketchIds(sav.features).join() === sk2.id, 'the hidden flag goes through the file');
  const keyed = JSON.parse(P.toJSON(plate()));
  ok(!JSON.stringify(keyed).includes('"hidden"'), 'a part with nothing hidden writes no hidden key');
  V.addView(pt, { name: 'Clean', cam: cam(), hide: { bodies: [], sketches: [sk2.id, 'f77'], planes: false } });
  const rd = P.readPart(P.toJSON(pt));
  ok(rd.savedViews[0].hide.sketches.join() === sk2.id, 'a view keeps the sketch ids; one that is gone is dropped on open');
  SH.setSketchesHidden(pt.features, [sk2.id], false);
  ok(SH.hiddenSketchIds(pt.features).length === 0 && !('hidden' in pt.features.find((f) => f.id === sk2.id)), 'showing removes the key');
  // a folder: bodies made of the folder's steps only
  ok(SH.folderBodies(['f1', 'f2'], ['f2', 'f3', 'f1+f2', 'f2+f3']).join() === 'f2,f1+f2', 'a folder owns the bodies built from its steps only');
  const part2 = plate();
  SH.setSketchesHidden(part2.features, [part2.features[0].id], true);
  ok(SH.folderHidden(part2, [part2.features[0].id], []) === true, 'a folder of one hidden sketch is hidden');
  ok(SH.folderHidden(part2, [], []) === false, 'an empty folder is not hidden');
}
{
  const src = plate();
  V.addView(src, { name: 'Clean', cam: cam([5, 5, 50]), hide: { bodies: [src.features[1].id, 'f40'], sketches: ['f1'], planes: true } });
  V.addView(src, { name: 'Top', cam: cam([0, 0, 90], [1, 2, 3]), hide: none });
  const file = JSON.parse(JSON.stringify(V.viewsFile(src)));
  ok(file.format === 'partcraft-views' && file.version === 1 && file.views.length === 2 && typeof file.print === 'string', 'the file has format, version and the views');
  const rd = V.readViewsFile(file);
  ok(rd.ok && rd.views.length === 2 && rd.views[0].cam.eye[0] === 5 && rd.views[1].cam.target.join() === '1,2,3', 'the file reads back with the cameras');
  // into another part: names clash, hidden lists dropped (not the same part)
  const other = P.newPart('Other'); const sk = S.newSketch(); S.addRect(sk, [0, 0], [10, 10]); P.addFeature(other, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  V.addView(other, { name: 'Clean', cam: cam(), hide: none });
  const m = V.mergeViews(other, rd.views, { body: () => true, sketch: () => true, same: rd.print === V.docPrint(other) });
  ok(m.added.length === 2 && V.listViews(other).map((v) => v.name).join() === 'Clean,Clean 2,Top', 'merged with " 2" for a clash: ' + V.listViews(other).map((v) => v.name));
  ok(m.dropped === true && V.listViews(other).every((v) => !v.hide.bodies.length && !v.hide.sketches.length) && V.findView(other, m.added[0]).hide.planes === true, 'another part: hidden lists dropped, camera and planes kept');
  ok(V.findView(other, m.added[0]).cam.eye.join() === '5,5,50', 'the camera comes as saved');
  V.removeMany(other, m.added);
  ok(V.listViews(other).length === 1, 'taking the added views away leaves the old one');
  // the same part: hidden ids kept when they exist, left out and counted when not
  ok(rd.print === V.docPrint(src), 'the part reads its own print');
  const again = plate(); again.features = src.features; 
  const m2 = V.mergeViews(again, rd.views, { body: (id) => id === src.features[1].id, sketch: (id) => id === 'f1', same: true });
  ok(m2.left === 1 && !m2.dropped && V.listViews(again)[0].hide.bodies.join() === src.features[1].id, 'same part: ids it has stay, the one it lacks is counted');
  // full list
  const full = {}; for (let i = 0; i < V.MAX_VIEWS - 1; i++) V.addView(full, { name: 'n' + i, cam: cam(), hide: none });
  const m3 = V.mergeViews(full, rd.views, {});
  ok(m3.added.length === 1 && m3.full === 1 && V.listViews(full).length === 100, 'the list stops at 100; the rest is counted');
  // hostile files
  const hostile = (o, why) => ok(V.readViewsFile(o).ok === false, 'refused: ' + why);
  hostile(null, 'null'); hostile([], 'an array'); hostile({ format: 'other', version: 1, views: [] }, 'wrong format');
  hostile({ format: 'partcraft-views', version: 2, views: [] }, 'wrong version'); hostile({ format: 'partcraft-views', version: 1 }, 'no views');
  hostile({ format: 'partcraft-views', version: 1, views: Array.from({ length: 10000 }, (_, i) => ({ id: 'v' + (i + 1) })) }, '10,000 views');
  const mk = (mut) => { const f = JSON.parse(JSON.stringify(file)); mut(f); return f; };
  hostile(mk((f) => { f.views[0].name = 'x'.repeat(5000); }), 'a name of 5,000 characters');
  hostile(mk((f) => { f.views[0].cam.eye[0] = NaN; }), 'a camera with NaN (in memory)');
  hostile(mk((f) => { f.views[0].cam.eye[0] = null; }), 'a camera with null (as JSON turns NaN)');
  hostile(mk((f) => { f.views[1].hide = 5; }), 'one bad view refuses the whole file');
  ok(V.readViewsFile(mk((f) => { f.print = 'x'.repeat(500); })).print === '', 'a long print is ignored');
  // an older document with no views writes no key
  ok(!P.toJSON(plate()).includes('savedViews'), 'an older part is unchanged');
}

// ---- MW.1272: an export holds what a saved view shows
{
  const part = P.newPart('Two');
  const sketchOf = (draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); };
  P.addFeature(part, 'extrude', { sketch: sketchOf((sk) => S.addRect(sk, [0, 0], [20, 20])).id, depth: 10 });
  P.addFeature(part, 'extrude', { sketch: sketchOf((sk) => S.addRect(sk, [40, 0], [50, 10])).id, depth: 10, op: 'new' });
  const regen = await (await (await import('./mw1272-bodies.mjs')).exactBuilder())(part), [one, two] = regen.bodies.map((b) => b.id);
  const view = V.addView(part, { name: 'Inside', cam: cam(), hide: { bodies: [one], sketches: [], planes: false } });
  const all = B.exportBodies(part, regen);
  const out = B.exportBodies(part, regen, { savedView: view.id });
  ok(all.kept.length === 2 && out.kept.length === 1 && out.kept[0].id === two && out.skip.join() === one, 'savedView: that view\'s hidden body stays out');
  ok(out.mesh.indices.length < all.mesh.indices.length && part.exportVisibleOnly === undefined && part.exportSavedView === undefined, 'and nothing on the part changes');
  part.exportSavedView = view.id;
  ok(B.exportBodies(part, regen).kept.length === 1, 'the choice beside the tick is followed by every export');
  ok(B.exportBodies(part, regen, { hidden: false }).kept.length === 2, 'mass and drawings still take every body');
  ok(P.readPart(P.toJSON(part)).exportSavedView === view.id, 'the choice is kept in the file');
  V.removeView(part, view.id);
  ok(part.exportSavedView === undefined && B.exportBodies(part, regen).kept.length === 2, 'a deleted view: the choice goes, every body leaves');
}

// ---- MW.1385: show one view in every open part: the name match and the answer count
{
  const d = {};
  const a = V.addView(d, { name: 'Front work', cam: cam(), hide: {} });
  V.addView(d, { name: 'Inside', cam: cam(), hide: {} });
  ok(V.findViewByName(d, 'Front work') === a && V.findViewByName(d, '  FRONT WORK ') === a, 'a view is found by name, spaces and capitals apart');
  ok(V.findViewByName(d, 'Front') === null && V.findViewByName(d, '') === null && V.findViewByName({}, 'Front work') === null, 'no part of a name, no empty name, no list: nothing');
  ok(JSON.stringify(V.countAnswers(['shown', 'camera', 'busy', 'camera', 'x', undefined])) === JSON.stringify({ own: 1, camera: 2, busy: 1 }), 'answers are counted; unknown ones are not');
  ok(JSON.stringify(V.countAnswers([])) === JSON.stringify({ own: 0, camera: 0, busy: 0 }), 'no other part');
}

// ---- MW.1479: the placed copies an assembly's export holds
{
  const O = await import(DEV + 'asm-out.js');
  const box = (n) => { const part = P.newPart(n), sk = S.newSketch(); S.addRect(sk, [0, 0], [10, 10]); const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s1.id, depth: 5 }); return part; };
  const asm = A.newAssembly('Set');
  const b1 = A.insertPart(asm, box('Box')), pin = A.insertPart(asm, box('Pin')), cover = A.insertPart(asm, box('Cover'));
  ok(O.exportCopies(asm) === asm, 'All: the assembly itself');
  const view = V.addView(asm, { name: 'Inside', cam: cam(), hide: { bodies: [cover.id], sketches: [], planes: false } });
  ok(O.exportCopies(asm) === asm, 'a saved view that is not chosen changes nothing');
  asm.exportSavedView = view.id; b1.hidden = true;
  const before = A.toJSON(asm), held = O.exportCopies(asm);
  ok(held.instances.map((i) => i.id).join() === [b1.id, pin.id].join(), 'the view\'s hidden copy stays out');
  ok(Object.keys(held.parts).length === 2 && !held.parts[cover.part], 'and its part definition');
  ok(held.instances.every((i) => !i.hidden) && b1.hidden === true && A.toJSON(asm) === before, 'what the screen hides does not count; the assembly is not changed');
  ok(O.exportCopies(asm, view.id).instances.length === 2 && O.asmExportView(asm, 'v99') === null, 'asked by id; an unknown one is All');
  ok(O.findExportView(asm, 'inside').id === view.id && O.findExportView(asm, view.id).id === view.id, 'found by name or id');
  let said = ''; try { O.findExportView(asm, 'Outside'); } catch (e) { said = e.message; }
  ok(said.includes('"Outside"') && said.includes('"Inside"'), 'an unknown name is refused naming the views: ' + said);
  const read = A.fromJSON ? A.fromJSON(A.toJSON(asm)) : A.readAssembly(JSON.parse(A.toJSON(asm)));
  ok((read.asm || read).exportSavedView === view.id, 'the choice is kept in the file');
  V.removeView(asm, view.id);
  ok(asm.exportSavedView === undefined && O.exportCopies(asm).instances.length === 3, 'a deleted view: All again');
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
