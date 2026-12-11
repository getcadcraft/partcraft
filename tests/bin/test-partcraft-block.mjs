#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-block.mjs — 0.14 MW.334: sketch blocks (sketch-block.js): make, insert (placed and turned), a dimension to an instance's base point,
 * profile finding through instances, derived ids through a block edit, explode, the part file round trip, the one-block file.
 *   node bin/test-partcraft-block.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'public_html/assets/apps/partcraft/dev/');
const S = await import(DEV + 'sketch.js');
const B = await import(DEV + 'sketch-block.js');
const V = await import(DEV + 'solver.js');
const P = await import(DEV + 'part.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, m + ` (${a} vs ${b})`);

function slot(sk, len = 20) {
  const l1 = S.addLine(sk, [0, 5], [len, 5]), l2 = S.addLine(sk, [0, -5], [len, -5]);
  const a1 = S.addArc(sk, [len, 0], [len, -5], [len, 5]), a2 = S.addArc(sk, [0, 0], [0, 5], [0, -5]);
  return [l1, l2, a1, a2].map((e) => (typeof e === 'string' ? e : e.id));
}
const blocks = [];
const sk = S.newSketch();
const ids = slot(sk);
const before = S.profile(sk);
ok(!before.error && before.loops.length === 1, 'the slot alone is one closed loop: ' + (before.error || ''));
const made = B.makeBlock(sk, blocks, ids, 'Slot', [0, 0], S.removeEntities);
ok(!made.error && blocks.length === 1 && sk.blocks.length === 1, 'make block: one definition, one instance ' + (made.error || ''));
ok(!sk.entities.some((e) => e.type === 'line'), 'the selection is replaced by the instance');
ok(sk.blockDefs && sk.blockDefs[0].name === 'Slot', 'the sketch carries the definition it uses');
B.insertBlock(sk, blocks, 'B1', [0, 40], 90);
B.insertBlock(sk, blocks, 'B1', [0, -40], 0);
ok(sk.blocks.length === 3, 'three instances');
const pr = S.profile(sk);
ok(!pr.error && pr.loops.length === 3, 'profile finds three slots: ' + (pr.error || pr.loops.length));
near(Math.abs(S.loopArea(pr.loops[0])), Math.abs(S.loopArea(S.profile(S.clone(sk)).loops[0])), 1e-9, 'repeatable');
{ // the turned one: the loop's box is 10 wide and 30 tall
  const turned = pr.loops.find((l) => Math.min(...l.map((p) => p[1])) > 20);
  const xs = turned.map((p) => p[0]), ys = turned.map((p) => p[1]);
  near(Math.max(...xs) - Math.min(...xs), 10, 1e-6, 'turned slot is 10 wide');
  near(Math.max(...ys) - Math.min(...ys), 30, 1e-6, 'turned slot is 30 tall');
}
{ // a dimension to the base point moves the whole instance
  const inst = sk.blocks[1];
  S.addConstraint(sk, 'hdistance', ['O', inst.at], 25);
  const r = V.solveSketch(sk);
  ok(r && r.ok !== false, 'the sketch solves with a dimension to an instance point');
  const at = S.pointXY(sk, inst.at);
  near(at[0], 25, 1e-6, 'base point moved to the typed value');
  const d = B.derived(sk).find((e) => e.id === `${inst.id}:${B.defOf(sk, 'B1').entities.find((x) => x.type === 'point').id}`);
  ok(!!d, 'derived point has a stable id ' + inst.id + ':…');
}
{ // edit the block: longer slot; derived ids stay and every instance follows
  const def = blocks[0];
  const ed = B.definitionSketch(def);
  const pts = ed.entities.filter((e) => e.type === 'point' && e.x > 10);
  for (const p of pts) p.x += 10;
  const idsBefore = B.derived(sk).map((e) => e.id).sort().join();
  const res = B.writeBack(blocks, 'B1', ed, [sk]);
  ok(!res.error && res.lost === 0, 'write back loses nothing');
  ok(B.derived(sk).map((e) => e.id).sort().join() === idsBefore, 'derived ids are stable through a block edit');
  const p2 = S.profile(sk);
  const w = p2.loops.map((l) => Math.max(...l.map((p) => p[0])) - Math.min(...l.map((p) => p[0]))).sort((a, b) => a - b);
  ok(w.length === 3 && Math.abs(w[2] - 40) < 1e-6 && Math.abs(w[1] - 40) < 1e-6 && Math.abs(w[0] - 10) < 1e-6, 'all three slots are longer: ' + w.map((x) => +x.toFixed(2)));
  ok(B.counts([sk]).B1 === 3, 'the list counts three instances');
}
{ // explode
  const a = sk.blocks.length;
  const ex = B.explode(sk, sk.blocks[2].id);
  ok(!ex.error && sk.blocks.length === a - 1, 'explode drops the count');
  ok(sk.entities.filter((e) => e.type === 'line').length === 2 && sk.entities.filter((e) => e.type === 'arc').length === 2, 'explode leaves loose lines and arcs');
  ok(!S.profile(sk).error, 'profile still closed after explode');
}
{ // file round trip
  const part = P.newPart('T');
  part.features.push({ id: 'f1', type: 'sketch', name: 'Sketch', plane: part.features[0]?.plane, sketch: sk });
  const txt = JSON.stringify({ ...part, sketchBlocks: blocks });
  const jb = JSON.parse(txt);
  const rb = B.readBlocks(jb.sketchBlocks);
  const sk2 = S.readSketch(JSON.parse(JSON.stringify(sk)));
  B.readInstances(sk2, JSON.parse(JSON.stringify(sk)).blocks, rb);
  ok(sk2.blocks.length === sk.blocks.length && sk2.blockDefs.length === 1, 'instances read back');
  ok(JSON.stringify(S.profile(sk2).loops) === JSON.stringify(S.profile(sk).loops), 'same profile after a round trip');
  let bad = false; try { B.readInstances(S.readSketch(JSON.parse(JSON.stringify(sk))), [{ id: 'k9', block: 'nope', at: 'p1' }], rb); } catch { bad = true; }
  ok(bad, 'an instance of a block that is not there is refused');
}
{ // one block as a file
  const f = JSON.parse(JSON.stringify(B.blockToFile(blocks[0])));
  ok(f.format === 'partcraft-sketch-block' && f.app === 'PartCraft', 'block file is versioned and names the app');
  const d = B.blockFromFile(f);
  ok(d.name === 'Slot' && d.entities.length === blocks[0].entities.length, 'block file reads back');
  let bad = false; try { B.blockFromFile({ format: 'x' }); } catch { bad = true; }
  ok(bad, 'another file is refused');
}
{ // rigid: scale changes size only
  const s3 = S.newSketch(), b3 = [];
  const i3 = slot(s3);
  B.makeBlock(s3, b3, i3, 'S', [0, 0], S.removeEntities);
  s3.blocks[0].scale = 2;
  const l = S.profile(s3).loops[0];
  near(Math.max(...l.map((p) => p[0])) - Math.min(...l.map((p) => p[0])), 60, 1e-6, 'scale 2 doubles the slot');
}
console.log(`partcraft block: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
