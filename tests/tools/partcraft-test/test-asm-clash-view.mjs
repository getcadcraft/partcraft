#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-asm-clash-view.mjs — 0.16 MW.1266 (asm-clash-view.js and interference's keep): the orders of the list, the caps of the
 * drawn overlaps, hidden rows, and the shared volume's mesh from the real check.
 *   node tools/partcraft-test/test-asm-clash-view.mjs
 */
const DEV = '../../public_html/assets/apps/partcraft/dev/';
const C = await import(DEV + 'asm-clash-view.js'), A = await import(DEV + 'assembly.js');
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), V = await import(DEV + 'vec.js');
const { default: Module } = await import('../../public_html/assets/vendor/manifold-3d/current/manifold.js');
const M = await Module(); M.setup();
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };

const list = [
  { a: 'i1', b: 'i2', kind: 'touch', volume: 0 }, { a: 'i3', b: 'i4', kind: 'thread', volume: 5 },
  { a: 'i5', b: 'i6', kind: 'overlap', volume: 2 }, { a: 'i7', b: 'i8', kind: 'thread-depth', volume: 9 }, { a: 'i9', b: 'i10', kind: 'overlap', volume: 2 },
];
const names = { i1: 'Zeta', i3: 'Block10', i5: 'Block2', i7: 'Alpha', i9: 'Block2' };
const name = (id) => names[id] || id;
const ids = (l) => l.map((c) => c.a).join();
ok(ids(C.sortClashes(list)) === 'i7,i3,i5,i9,i1', 'largest shared volume first, equal ones as found, touching last');
ok(ids(C.sortClashes(list, 'name', name)) === 'i7,i5,i9,i3,i1', 'by the two names, numbers in order (Block2 before Block10)');
ok(ids(C.sortClashes(list, 'kind')) === 'i5,i9,i7,i3,i1', 'by kind in the order of CLASH_KINDS');
ok(ids(list) === 'i1,i3,i5,i7,i9', 'the list given is not changed');

const mesh = (tris) => ({ positions: new Float32Array(9), indices: new Uint32Array(tris * 3) });
const many = Array.from({ length: 205 }, (_, k) => ({ a: 'i' + k, b: 'x', kind: 'overlap', volume: 1, mesh: mesh(12) }));
let got = C.overlapMeshes(many);
ok(got.drawn.length === 200 && got.dropped === 5, 'at most 200 rows are drawn and the rest are counted');
got = C.overlapMeshes(many.slice(0, 5), { maxTris: 40 });
ok(got.drawn.length === 3 && got.dropped === 2 && got.tris === 36, 'the triangle cap');
got = C.overlapMeshes([{ ...list[0], mesh: mesh(1) }, { ...list[1], mesh: mesh(1) }, list[2]]);
ok(got.drawn.length === 0 && got.dropped === 1, 'touching and thread fit have no slab; an overlap with no mesh is counted');
const asm = { clashFilter: { hide: ['overlap'], pairs: [['i7', 'i8']] } };
ok(C.overlapMeshes(A.filterClashes(asm, list.map((c) => ({ ...c, mesh: mesh(1) }))).shown).drawn.length === 0, 'a hidden kind or pair draws nothing');

const block = P.newPart('Block');
const sk = S.newSketch();
const pts = [[0, 0], [20, 0], [20, 20], [0, 20]].map(([x, y]) => S.addPoint(sk, x, y));
pts.forEach((p, k) => S.addLine(sk, p, pts[(k + 1) % 4]));
const fs = P.addFeature(block, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
P.addFeature(block, 'extrude', { sketch: fs.id, depth: 20 });
const three = A.newAssembly('Three');
const one = A.insertPart(three, block);
A.insertPart(three, block, { pid: one.part, place: V.translation([15, 0, 0]) });
A.insertPart(three, block, { pid: one.part, place: V.translation([35, 0, 0]) });
const K = await import(DEV + 'kernel.js');
const builds = new Map([[one.part, K.regenerate(three.parts[one.part].part, M)]]);
const world = new Map(three.instances.map((i) => [i.id, i.place]));
const found = A.interference(three, builds, world, M, { touch: true, keep: C.hasSlab });
const over = found.find((c) => c.kind === 'overlap'), touch = found.find((c) => c.kind === 'touch');
ok(found.length === 2 && Math.abs(over.volume - 2000) < 1 && !!touch && !touch.mesh, 'a 5 mm overlap and touching faces; only the overlap keeps a mesh');
const xs = [], zs = [];
for (let k = 0; k < over.mesh.positions.length; k += 3) { xs.push(over.mesh.positions[k]); zs.push(over.mesh.positions[k + 2]); }
ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 5) < 1e-3 && over.mesh.indices.length === 36, 'the mesh is the 5 mm slab (12 triangles)');
ok(!A.interference(three, builds, world, M, {}).some((c) => c.mesh), 'without keep no mesh is made');
const two = A.interference(three, builds, world, M, { keep: C.hasSlab, pairs: new Set([over.a + '|' + over.b]) });
ok(two.length === 1 && !!two[0].mesh, 'one pair can be looked at alone');
console.log(bad ? `${bad} FAILED` : 'all passed');
process.exit(bad ? 1 : 0);
