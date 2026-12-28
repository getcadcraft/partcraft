#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-print-step.mjs — MW.1603: the print check's STEP is turned as its STL is (partcraft/dev/print-step.js), with each of the
 * three STEP writers (mesh kernel's step-exact.js, Exact Solids, the developer kernel), and the passes after the writer
 * (face names, face colors, tolerance data) land on the same faces.
 *   node tools/partcraft-test/test-print-step.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, bad = 0, skipped = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (c) pass++; else bad++; };
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), TR = await import(DEV + 'topo-refs.js');
const SE = await import(DEV + 'step-exact.js'), PS = await import(DEV + 'print-step.js'), PO = await import(DEV + 'print-orient.js'), PB = await import(DEV + 'print-bodies.js');
const FN = await import(DEV + 'step-face-names.js'), A = await import(DEV + 'part-annotations.js'), OUT = await import(DEV + 'part-pmi-out.js'), BD = await import(DEV + 'bodies.js');
const { readStep } = await import(DEV + 'step/read.js');
await import('./fixtures.mjs');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const rect = (a, b) => { const sk = S.newSketch(); S.addRect(sk, a, b); return sk; };
const circle = (r, at) => { const sk = S.newSketch(); S.addCircle(sk, at, r); return sk; };
const extrude = (part, sk, depth, more = {}) => { const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...more }); };
const block = () => {
  const p = P.newPart('Block'); extrude(p, rect([-20, -30], [20, 30]), 30);
  extrude(p, circle(6, [5, 8]), 30, { op: 'cut', reverse: true });
  return p;
};
const boxOf = (lists) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const P2 of lists) for (let i = 0; i < P2.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], P2[i]); hi[k] = Math.max(hi[k], P2[i]); } return { lo, hi }; };
/** The STL's own points (export.js writes (x, y, z) Y up as (x, −z, y)). */
const stlBox = (mesh) => { const q = new Float64Array(mesh.positions.length); for (let i = 0; i < q.length; i += 3) { q[i] = mesh.positions[i]; q[i + 1] = -mesh.positions[i + 2]; q[i + 2] = mesh.positions[i + 1]; } return boxOf([q]); };
const stepBox = (text) => boxOf(readStep(new TextEncoder().encode(text)).solids.map((s) => s.positions));
const sameBox = (a, b, e = 0.01) => ['lo', 'hi'].every((k) => [0, 1, 2].every((i) => Math.abs(a[k][i] - b[k][i]) <= e));
const fmt = (b) => b.lo.map((v) => +v.toFixed(3)) + ' … ' + b.hi.map((v) => +v.toFixed(3));
/** The face of the file a point of the file lies on, by name. */
const facesOf = (text) => readStep(new TextEncoder().encode(text)).solids.flatMap((s) => { const out = []; for (let t = 0; t * 3 < s.indices.length; t++) out.push({ name: s.faceNames?.[s.triFace[t]] || '', id: s.faceIds[s.triFace[t]], v: [0, 1, 2].map((k) => { const i = s.indices[t * 3 + k] * 3; return [s.positions[i], s.positions[i + 1], s.positions[i + 2]]; }) }); return out; });
const centreZ = (tris) => tris.reduce((a, t) => a + (t.v[0][2] + t.v[1][2] + t.v[2][2]) / 3, 0) / tris.length;

const part = block();
const regen = K.regenerate(part, M, { checkpoints: false });
const down = [1, 0, 0];
const move = PS.printStepMotions(part, regen, { down });
const stl = PO.turnedForFile(regen.mesh, down);
ok(sameBox(stlBox(move.placed.mesh), stlBox(stl), 1e-6) && Math.abs(stlBox(stl).lo[2]) < 1e-6, 'placed mesh is the STL\'s, on Z 0: ' + fmt(stlBox(stl)));
ok(PS.printStepMotions(part, regen, { down: null }) === null, 'no print face chosen: as drawn');
const names = FN.faceNames(part, regen);
const tbl = TR.tables(regen);
const xFace = tbl.faces.find((f) => f.type === 'plane' && f.n && f.n[0] > 0.99);
ok(!!xFace, 'the side face +X exists');
const labels = names.labels.slice(); labels[xFace.index] = 'Grip face';
ok(!A.addAnnotation(part, { kind: 'datum', letter: 'A', on: { kind: 'face', ref: TR.refOf('face', xFace) }, at: [...xFace.at] }).error, 'a datum on that face');

// ---- the mesh kernel's writer
const plain = SE.stepExact(regen, 'Block', { date: new Date(0) });
const out = SE.stepExact(regen, 'Block', { date: new Date(0), faceNames: labels, map: move.map(0) });
ok(out.counts.cylinder === 1 && out.counts.faceted === 0 && /CYLINDRICAL_SURFACE/.test(out.text), 'turned: the hole is still a true cylinder');
ok(sameBox(stepBox(out.text), stlBox(stl)), 'mesh kernel: STEP box = STL box ' + fmt(stepBox(out.text)));
ok(SE.stepExact(regen, 'Block', { date: new Date(0) }).text === plain.text, 'without a motion the file is unchanged');
const onBed = (text, name) => { const tris = facesOf(text).filter((t) => t.name === name); return tris.length > 0 && Math.abs(centreZ(tris)) < 1e-6; };
ok(onBed(out.text, 'Grip face'), 'the named face +X lies on the bed (Z 0)');
const colored = FN.colorByPlace(out.text, move.placed, labels.map((n) => (n === 'Grip face' ? '#ff0000' : null)));
const styled = +/STYLED_ITEM\('color',\(#\d+\),#(\d+)\)/.exec(colored.text)?.[1];
ok(colored.colored === 1 && facesOf(out.text).some((t) => t.id === styled && t.name === 'Grip face'), 'the color is on the named face');
const pmi = OUT.writePmi(out.text, { part, regen, at: move.placed });
ok(pmi.counts?.datums === 1 && !pmi.leftOut.length, 'the datum is written when its face is found by place (turned): ' + JSON.stringify(pmi.leftOut || pmi.why));
ok(new RegExp('#' + styled + '\\b').test(pmi.text.slice(pmi.text.indexOf('DATUM') - 2000)), 'the datum points at that face');

// ---- two bodies, a way each
// the mesh kernel keeps one solid, so two bodies for its writer: two rebuilds side by side in one mesh (as an import of two solids gives)
const pinPart = P.newPart('Pin'); extrude(pinPart, rect([50, -2], [54, 2]), 50);
const join = (a, b, idA, idB) => {
  const nv = a.mesh.positions.length / 3, nf = a.faces.length;
  return { mesh: { positions: Float64Array.from([...a.mesh.positions, ...b.mesh.positions]), indices: Uint32Array.from([...a.mesh.indices, ...[...b.mesh.indices].map((i) => i + nv)]), triFace: Int32Array.from([...a.mesh.triFace, ...[...b.mesh.triFace].map((i) => i + nf)]) },
    faces: [...a.faces, ...b.faces], faceBody: [...a.faces.map(() => idA), ...b.faces.map(() => idB)], bodies: [{ id: idA }, { id: idB }] };
};
const r2 = join(regen, K.regenerate(pinPart, M, { checkpoints: false }), 'f2', 'f6');
const two = block(); const ids = ['f2', 'f6'];
two.print = { bodies: { [ids[0]]: { down }, [ids[1]]: { down: [0, 0, -1] } } };
const m2 = PS.printStepMotions(two, r2, {});
const laid = PB.arrangeBodies(r2.mesh, r2.faceBody, { ways: PB.bodyWays(two) });
const o2 = SE.stepExact(r2, 'Two', { mapOf: (f) => m2.map(f) });
ok(m2.motions && sameBox(stepBox(o2.text), stlBox(laid.mesh)) && Math.abs(stepBox(o2.text).lo[2]) < 1e-6, 'two bodies: placed as the 3MF places them ' + fmt(stepBox(o2.text)));
const solids2 = readStep(new TextEncoder().encode(o2.text)).solids;
ok(solids2.length === 2 && solids2.every((s) => Math.abs(boxOf([s.positions]).lo[2]) < 1e-6), 'each of the two solids stands on Z 0');

// ---- a reference body below the rest is left out before the print is set down
const ref = block();
const small = P.newPart('s'); extrude(small, rect([60, -5], [70, 5]), 10);
const r3 = join(regen, K.regenerate(small, M, { checkpoints: false }), 'f2', 'f6');
ref.bodyInfo = { f6: { ref: true } };
if (BD.exportBodies(ref, r3, {}).skip.length) {
  const kept = BD.exportRegen(ref, r3, { includeReference: false });
  const t3 = PO.turnedForFile(r3.mesh, [-1, 0, 0], kept.mesh);
  ok(Math.abs(stlBox(PS.printStepMotions(ref, kept, { down: [-1, 0, 0] }).placed.mesh).lo[2]) < 1e-6 && Math.abs(stlBox(BD.exportBodies(ref, { ...r3, mesh: t3 }, { includeReference: false }).mesh).lo[2]) < 1e-5, 'a reference body left out: the print is on Z 0, STEP and STL alike');
} else { skipped++; console.log('skip reference body (setter not found)'); }

// ---- Exact Solids
{
  const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
  const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
  const { buildExact, freeBuild } = await import(DEV + 'krn-build.js');
  const { stepOfBuild } = await import(DEV + 'krn-step.js');
  const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
  const ctx = { N, reg, manifold: async () => M };
  const built = await buildExact(part, ctx, { checkpoints: false });
  const rg = { mesh: built.mesh, faces: built.faces, edges: built.edges, bodies: built.bodies, faceBody: built.faceBody };
  const mv = PS.printStepMotions(part, rg, { down });
  const s = await stepOfBuild(ctx, built, { name: 'Block', motion: mv.motion });
  ok(s.ok && sameBox(stepBox(s.text), stlBox(mv.placed.mesh)) && /CYLINDRICAL_SURFACE/.test(s.text), 'Exact Solids: STEP box = STL box ' + fmt(stepBox(s.text)));
  const plainK = await stepOfBuild(ctx, built, { name: 'Block' });
  ok(plainK.ok && !sameBox(stepBox(plainK.text), stepBox(s.text)), 'Exact Solids without a motion: as drawn');
  freeBuild(ctx, built);
  extrude(two, rect([50, -2], [54, 2]), 50, { op: 'new' }); delete two.print;
  const b2 = await buildExact(two, ctx, { checkpoints: false });
  const rg2 = { mesh: b2.mesh, faces: b2.faces, edges: b2.edges, bodies: b2.bodies, faceBody: b2.faceBody };
  two.print = { bodies: { [b2.bodies[0].id]: { down }, [b2.bodies[1].id]: { down: [0, 0, -1] } } };
  const k2 = PS.printStepMotions(two, rg2, {});
  const s2 = await stepOfBuild(ctx, b2, { name: 'Two', motions: k2.motions });
  ok(s2.ok && sameBox(stepBox(s2.text), stlBox(k2.placed.mesh)), 'Exact Solids, two bodies with a way each ' + (s2.ok ? fmt(stepBox(s2.text)) : s2.why));
  freeBuild(ctx, b2);
}

// ---- the developer kernel
{
  const OCCT = path.join(REPO, 'public_html/assets/vendor/replicad-opencascadejs/current/replicad_single.js');
  let oc = null, B = null;
  try { if (fs.existsSync(OCCT)) { const { default: init } = await import(OCCT); oc = await init({ print: () => {}, printErr: () => {} }); B = await import(DEV + 'brep.js'); } } catch (e) { console.log(e.message); }
  if (!oc) { skipped++; console.log('skip developer kernel (not found)'); }
  else {
    const rg = B.regenerateBrep(part, oc);
    const mv = PS.printStepMotions(part, rg, { down });
    const t = B.exportStep(part, oc, { lay: { motion: mv.motion } }).text;
    ok(sameBox(stepBox(t), stlBox(mv.placed.mesh)) && /CYLINDRICAL_SURFACE/.test(t), 'developer kernel: STEP box = STL box ' + fmt(stepBox(t)));
    const rg2 = B.regenerateBrep(two, oc);
    const bi = rg2.bodies.map((b) => b.id);
    two.print = { bodies: { [bi[0]]: { down }, [bi[1]]: { down: [0, 0, -1] } } };
    const k2 = PS.printStepMotions(two, rg2, {});
    const t2 = B.exportStep(two, oc, { lay: { bodies: bi, motions: k2.motions } }).text;
    ok(sameBox(stepBox(t2), stlBox(k2.placed.mesh)) && readStep(new TextEncoder().encode(t2)).solids.length === 2, 'developer kernel, two bodies with a way each ' + fmt(stepBox(t2)));
    const t3 = B.exportStep(two, oc, { lay: { bodies: [bi[0]] } }).text;
    ok(readStep(new TextEncoder().encode(t3)).solids.length === 1, 'developer kernel: a body left out of the file');
  }
}
console.log(`\n${pass} passed, ${bad} failed, ${skipped} skipped`);
process.exit(bad ? 1 : 0);
