#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// module: node
/**
 * test-kicad-asm.mjs — MW.1644: a circuit board as an assembly. The board's true arcs, circles and slots on the exact kernel, models stored
 * once and placed per reference (rigid matrices against modelPoint), a scaled model baked into mesh and topology, boxes as parts.
 *   node tools/partcraft-test/test-kicad-asm.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = pathToFileURL(path.resolve(HERE, '../../public_html/assets/apps/partcraft/dev') + '/').href;
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x === undefined ? '' : ' — ' + JSON.stringify(x))); } };
await import('./fixtures.mjs');
const P = await import(DEV + 'part.js'), A = await import(DEV + 'assembly.js'), K0 = await import(DEV + 'kicad.js'), KM = await import(DEV + 'kicad-models.js');
const BA = await import(DEV + 'kicad-asm.js'), MI = await import(DEV + 'meshimport.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const { boxStep, cylinderStep } = await import('./kicad-step-fixture.mjs');
const { asmBoard, asmFiles } = await import('./kicad-asm-fixture.mjs');
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { throw new Error('smlib is not used by these parts'); } };
const exact = async (part) => { try { return await buildExact(part, K, { checkpoints: false }); } catch (e) { if (e && e.why) return { krn: { fallback: { why: e.why, vars: e.vars } }, bodies: [] }; throw e; } };
const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;

console.log('the board: true curves');
const board = K0.readBoard(asmBoard);
ok(board.outline.length === 1 && board.outline[0].filter((g) => g.type === 'arc').length === 4, 'the rounded outline keeps its four arcs', board.outline[0]?.map((g) => g.type));
ok(board.holes.filter((h) => h.slot).length === 1 && board.holes.find((h) => h.slot).len === 4, 'the oval drill is a slot of its length');
ok(!board.notes.some((n) => /round hole/i.test(n)), 'no note about a slot made round');
const bp = K0.boardPart(board, { components: false });
const r = await exact(bp);
const area = 40 * 30 - (4 - Math.PI) * 25 - Math.PI * 2.25 - (2 * 2 + Math.PI);
ok(!r.krn.fallback && r.krn.method === 'exact' && near(r.bodies[0].volume, area * 1.6, 1e-9 * area), 'exact volume of the board', r.krn.fallback || [r.bodies[0]?.volume, area * 1.6]);
ok(r.faces.filter((f) => f.r !== undefined && near(f.r, 5)).length === 4, 'four corner faces of radius 5', r.faces.map((f) => f.r));
ok(r.faces.filter((f) => f.r !== undefined && near(f.r, 1.5)).length === 1, 'the drill wall is a cylinder of radius 1.5');

console.log('models stored once, placed per reference');
const got = await KM.loadModels(board, asmFiles(), { unplaced: true });
ok(got.placed.length === 6 && got.boxes.length === 1, 'six references from models, one box', [got.placed, got.boxes]);
ok(got.defs.size === 3, 'three model parts: the pin, the pin scaled, the box', [...got.defs.keys()]);
const pinDef = [...got.defs.values()].find((d) => d.file === 'pin.step' && d.topo);
ok(!!pinDef, 'the pin keeps its exact solid');
const asm = A.newAssembly('b');
const made = BA.fillBoardAssembly(asm, board, got);
const names = asm.instances.map((i) => i.name);
ok(names.join() === 'Board,P1,P2,P3,P4,S1,J1,X1', 'the tree: Board and one component per reference', names);
const pinPid = asm.instances.find((i) => i.name === 'P1').part;
ok(asm.instances.filter((i) => i.part === pinPid).length === 4, 'a model used four times is one part with four instances');
ok(asm.instances.find((i) => i.name === 'S1').part !== pinPid, 'a scaled model is a part of its own');
ok(A.readAssembly(A.toJSON(asm)).instances.length === 8, 'it reads back as an assembly');

// the placement of each instance puts the part's points where modelPoint puts the file's
const up = ([x, y, z]) => [x, z, -y];
const apply = (m, p) => [0, 1, 2].map((k) => m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]);
for (const inst of asm.instances.slice(1, -1)) {
  const p = board.parts.find((x) => x.ref === inst.name), m = p.models[0];
  const q = [0.7, -0.4, 2.3], want = up(K0.modelPoint(p, m, board.thickness, q));
  const have = apply(inst.place, up(q.map((v, i) => v * m.scale[i])));
  ok(want.every((v, k) => near(v, have[k])), 'placement of ' + inst.name, { want, have });
  const det = inst.place[0] * (inst.place[5] * inst.place[10] - inst.place[6] * inst.place[9]) - inst.place[4] * (inst.place[1] * inst.place[10] - inst.place[2] * inst.place[9]) + inst.place[8] * (inst.place[1] * inst.place[6] - inst.place[2] * inst.place[5]);
  ok(near(det, 1), 'rigid: ' + inst.name, det);
}

console.log('the parts build exact');
const pin = await exact(asm.parts[pinPid].part);
ok(!pin.krn.fallback && near(pin.bodies[0].volume, Math.PI * 0.25 * 3, 1e-9), 'the pin: an exact cylinder', pin.krn.fallback || pin.bodies[0]?.volume);
const big = await exact(asm.parts[asm.instances.find((i) => i.name === 'S1').part].part);
ok(!big.krn.fallback && near(big.bodies[0].volume, Math.PI * 0.25 * 3 * 8, 1e-8), 'the pin at scale 2: eight times the volume, still exact', big.krn.fallback || big.bodies[0]?.volume);
const xp = await exact(asm.parts[asm.instances.find((i) => i.name === 'X1').part].part);
ok(!xp.krn.fallback && xp.bodies.length === 1, 'the box of a part with no model', xp.krn.fallback);
ok(made.models === 6 && made.boxes === 1 && !made.faceted, 'counts', made);
const many = { ...board, holes: Array.from({ length: BA.EXACT_DRILL_LIMIT + 1 }, (_, i) => ({ x: 1 + i * 0.001, y: -10, d: 0.3 })), parts: [] };
const asm2 = A.newAssembly('many');
ok(BA.fillBoardAssembly(asm2, many).faceted && asm2.parts[asm2.instances[0].part].part.kernel === 'mesh', 'above the drill limit the Board is built as triangles');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
