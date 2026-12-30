#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-asm-inplace.mjs — ORS4.31: joints made where the parts sit, identical parts, color by part, bought parts.
 *   node tools/partcraft-test/test-asm-inplace.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const [A, K, V, I, B, F, I18N] = await Promise.all(['assembly.js', 'kernel.js', 'vec.js', 'asm-inplace.js', 'bom.js'].map((f) => import(DEV + f)).concat([import(path.join(HERE, 'fixtures.mjs')), import(DEV + 'i18n.js')]));
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const fl = F.flange();
const bottom = { kind: 'face', feature: fl.ids.revolve, face: 'side', entity: fl.lines[0] };
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-5);
const setup = (place) => {
  const asm = A.newAssembly('InPlace');
  const i1 = A.insertPart(asm, fl.part);
  const i2 = A.insertPart(asm, fl.part, { pid: i1.part, place });
  const builds = new Map([[i1.part, K.regenerate(asm.parts[i1.part].part, M)]]);
  return { asm, builds, i1, i2 };
};
// a pose a joint can make: take one the joint itself produces with known values, then fit it back
for (const [type, values] of [['rigid', { angle: 37, offset: 12 }], ['revolute', { angle: -140, offset: 5 }], ['slider', { angle: 20, offset: -7 }], ['cylindrical', { angle: 91, offset: 3 }], ['planar', { angle: 15, dx: 4, dy: -9 }], ['pinslot', { angle: 60, slide: 11, slotDir: 30 }], ['rigid', { angle: 0, offset: 0, ox: 8, oy: -3 }]]) {
  const s = setup(V.translation([300, 0, 0]));
  const ends = [{ inst: s.i1.id, plane: bottom }, { inst: s.i2.id, plane: bottom }];
  const chain = A.jointChain(s.asm, s.builds, { type, a: ends[0], b: ends[1], angle: 0, offset: 0, ...values })();
  s.i2.place = V.matMul(s.i1.place, chain);
  const world = A.solve ? null : null;
  const got = I.fitJoint(s.asm, s.builds, new Map(), type, ...ends);
  const back = got && A.jointChain(s.asm, s.builds, { type, a: ends[0], b: ends[1], ...got })();
  ok(back && same(back, chain), `${type} ${JSON.stringify(values)} → ${JSON.stringify(got)}`);
}
{
  const s = setup(V.translation([300, 40, 17]));
  const ends = [{ inst: s.i1.id, plane: bottom }, { inst: s.i2.id, plane: bottom }];
  ok(I.fitJoint(s.asm, s.builds, new Map(), 'rigid', ...ends) === null, 'two faces pointing the same way cannot be joined as they sit (B faces A)');
}
{
  const asm = A.newAssembly('Same');
  const i1 = A.insertPart(asm, fl.part), i2 = A.insertPart(asm, structuredClone(fl.part)), other = F.flange({ d: 200 });
  const builds = new Map(Object.entries(asm.parts).map(([id, p]) => [id, K.regenerate(p.part, M)]));
  const g = I.identicalParts(asm, builds);
  ok(g.length === 1 && g[0].ids.length === 2 && g[0].same === 'history', 'two inserted copies of one file are found as the same: ' + JSON.stringify(g));
  const colors = I.partColors(asm);
  ok(colors.size === 2 && new Set(colors.values()).size === 2 && [...colors.values()].every((c) => /^#[0-9a-f]{6}$/.test(c)), 'one color per part ' + [...colors.values()]);
  void other; void i1; void i2;
  const pid = Object.keys(asm.parts)[0];
  asm.parts[pid].bought = true;
  const rows = B.bomRows(asm, builds), csv = B.bomCsv(rows);
  ok(/,Bought\r?$/m.test(csv.split('\n')[0]) && rows.filter((r) => r.bought).length === 1 && B.readPartProps({ bought: true }).bought === true, 'bought mark in the list and CSV: ' + csv.split('\n')[0]);
}
// ---- 0.16 MW.1592: Flush, Faces level, Center the faces
{
  const P = await import(DEV + 'part.js');
  const box = (w, d, h) => {
    const part = P.newPart('Box'), b = F.blockSketch(w, d);
    const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b.sk });
    const ex = P.addFeature(part, 'extrude', { sketch: sk.id, depth: h, op: 'add' });
    return { part, sk: sk.id, ex: ex.id, dw: b.dw };
  };
  const bx1 = box(60, 40, 10), bx2 = box(30, 30, 20);
  const asm = A.newAssembly('Flush');
  const i1 = A.insertPart(asm, bx1.part);
  const tilt = V.matMul(V.translation([12, 40, 0]), V.rotationAbout([0, 0, 0], [1, 0, 0], 10));
  const i2 = A.insertPart(asm, bx2.part, { place: tilt });
  const build = () => new Map(Object.entries(asm.parts).map(([id, p]) => [id, K.regenerate(p.part, M)]));
  let builds = build();
  const top = { inst: i1.id, plane: { kind: 'face', feature: bx1.ex, face: 'end' } }, under = { inst: i2.id, plane: { kind: 'face', feature: bx2.ex, face: 'start' } };
  const mid = (i) => { const b = builds.get(i.part).stats.bbox; return [0, 1, 2].map((k) => (b.min[k] + b.max[k]) / 2); };
  const world = () => A.placeAll(asm, builds).world;
  const FA = () => A.mateFrame(top, builds.get(i1.part), asm.parts[i1.part].part), FB = () => A.mateFrame(under, builds.get(i2.part), asm.parts[i2.part].part);
  const nA = () => { const f = FA(); return [f[8], f[9], f[10]]; };
  const lateral = (p) => { const n = nA(), c = V.applyMat(i1.place, [FA()[12], FA()[13], FA()[14]]), d = V.sub(p, c); return V.sub(d, V.mul(n, V.dot(d, n))); };
  const centreBefore = V.applyMat(i2.place, mid(i2)), before = lateral(centreBefore);
  const faceWorld = (w, i, F) => V.matMul(w.get(i.id) || i.place, F);
  for (const level of [false, true]) {
    const fit = I.flushFit(asm, builds, new Map(), top, under, { level });
    ok(fit && fit.mover === i2.id, 'flush fit found, the second part moves (level ' + level + ')');
    const j = A.addJoint(asm, 'planar', top, under, { ...fit, level });
    const w = world(), a = faceWorld(w, i1, FA()), b = faceWorld(w, i2, FB());
    const n = [a[8], a[9], a[10]], nb = [b[8], b[9], b[10]];
    ok(Math.abs(V.dot(n, nb) - (level ? 1 : -1)) < 1e-9, (level ? 'faces point the same way' : 'faces oppose') + ' ' + V.dot(n, nb));
    ok(Math.abs(V.dot(V.sub([b[12], b[13], b[14]], [a[12], a[13], a[14]]), n)) < 1e-6, 'the faces are on one plane');
    const after = lateral(V.applyMat(w.get(i2.id), mid(i2)));
    ok(V.len(V.sub(after, before)) < 1e-6, 'sideways shift of the part is 0: ' + V.len(V.sub(after, before)));
    ok(A.fileVersion(asm) === (level ? 40 : 3), 'version only when used: ' + A.fileVersion(asm));
    if (!level) asm.joints.pop(); else asm.joints.pop();
    void j;
  }
  // parallel, and already touching
  for (const [name, y] of [['parallel', 40], ['already touching', 10]]) {
    i2.place = V.translation([12, y, 3]);
    const at0 = V.applyMat(i2.place, mid(i2));
    const fit = I.flushFit(asm, builds, new Map(), top, under);
    const j = A.addJoint(asm, 'planar', top, under, fit);
    const at1 = V.applyMat(world().get(i2.id), mid(i2));
    ok(Math.abs(at1[0] - at0[0]) < 1e-9 && Math.abs(at1[2] - at0[2]) < 1e-9 && Math.abs(at1[1] - 20) < 1e-9, name + ': moved straight down onto the face ' + at1);
    asm.joints.pop(); void j;
  }
  // Center the faces, and it follows the face
  i2.place = tilt;
  const j = A.addJoint(asm, 'planar', top, under, I.flushFit(asm, builds, new Map(), top, under));
  const freeAt = V.applyMat(world().get(i2.id), mid(i2));
  j.a.center = true; j.b.center = true; j.dx = 0; j.dy = 0;
  ok(JSON.stringify(A.dofOf(j)) === '["angle"]' && A.fileVersion(asm) === 40, 'centred: only the turn is free, version 40');
  const faces = () => { const w = world(); return [faceWorld(w, i1, A.mateFrame(j.a, builds.get(i1.part), asm.parts[i1.part].part)), faceWorld(w, i2, A.mateFrame(j.b, builds.get(i2.part), asm.parts[i2.part].part))].map((m) => [m[12], m[13], m[14]]); };
  const coincide = (label, want) => { const [a, b] = faces(); ok(V.len(V.sub(a, b)) < 1e-4 && V.len(V.sub(a, want)) < 1e-4, label + ' ' + a.map((v) => v.toFixed(3)) + ' / ' + b.map((v) => v.toFixed(3))); };
  coincide('the face middles coincide', [30, 10, -20]);
  const sk = asm.parts[i1.part].part.features.find((f) => f.id === bx1.sk).sketch;
  sk.constraints.find((c) => c.id === bx1.dw).value = 90;
  builds = build();
  coincide('after the face grows to one side the part follows', [45, 10, -20]);
  j.dx = 7; coincide('a slide value does not move a centred joint', [45, 10, -20]); j.dx = 0;
  // untick keeps it where it is
  const w0 = world().get(i2.id);
  delete j.a.center; delete j.b.center;
  const back = I.fitJoint(asm, builds, world(), 'planar', j.a, j.b);
  j.a.center = true; j.b.center = true;
  const wNow = world(); delete j.a.center; delete j.b.center;
  const kept = I.fitJoint(asm, builds, wNow, 'planar', j.a, j.b);
  Object.assign(j, kept);
  ok(V.len(V.sub([...world().get(i2.id)], [...w0])) < 1e-4 && back !== undefined, 'untick keeps the part in place');
  ok(A.fileVersion(asm) === 3, 'version back to 3 without the flags');
  // saved and opened again
  j.a.center = true; j.b.center = true; j.level = true; j.dx = 0; j.dy = 0;
  const re = A.readAssembly(JSON.parse(A.toJSON(asm))), jr = re.joints[0];
  ok(jr.level === true && jr.a.center === true && jr.b.center === true, 'save and reopen keeps level and center');
  delete j.level;
  // text view
  const T = await import(DEV + 'asm-text.js');
  const text = T.asmToText(asm, { world: world() });
  ok(/^joint planar .* center to .* center /m.test(text), 'text shows center: ' + text);
  const bare = structuredClone(asm); bare.joints = [];
  const r = T.textToAsm(text, bare, { world: A.placeAll(bare, builds).world, builds });
  ok(r.asm && r.asm.joints.length === 1 && r.asm.joints[0].a.center && V.len(V.sub([...A.placeAll(r.asm, builds).world.get(i2.id)], [...world().get(i2.id)])) < 1e-6, 'pasting the joint line into the assembly without it gives the same places ' + JSON.stringify(r.errors));
  const lv = T.textToAsm(text.replace(/^(joint planar .*)$/m, '$1 level'), asm, { world: world(), builds });
  ok(lv.asm?.joints[0].level === true, 'level typed into the line ' + JSON.stringify(lv.errors));
  const un = T.textToAsm(text.replace(/ center /g, ' '), asm, { world: world(), builds });
  ok(un.asm && !un.asm.joints[0].a.center && !un.asm.joints[0].b.center, 'center removed in the text ' + JSON.stringify(un.errors));
  void freeAt;
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
