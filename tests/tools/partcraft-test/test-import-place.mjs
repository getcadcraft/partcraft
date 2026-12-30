#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-import-place.mjs — MW.1648, an imported mesh put where it belongs (import-place.js): the sums behind Place a scan (typed
 * move and turn, three point pairs, a flat area onto a plane), the move applied alike by every reader of an import step's mesh,
 * and the part file (version only for a moved mesh; a damaged placement refused; an older file unchanged).
 *   node tools/partcraft-test/test-import-place.mjs [--verbose]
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
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const nearV = (a, b, e = 1e-9) => a.length === b.length && [...a].every((x, i) => near(x, b[i], e));

const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const P = await import(DEV + 'part.js');
const K = await import(DEV + 'kernel.js');
const MI = await import(DEV + 'meshimport.js');
const IP = await import(DEV + 'import-place.js');
const RI = await import(DEV + 'refimport.js');
const PR = await import(DEV + 'plate-read.js');
const TD = await import(DEV + '3dm-text.js');
const SN = await import(DEV + 'step-face-names.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

// a 40 × 30 × 20 block in file axes (Z up)
const g = M.Manifold.cube([40, 30, 20]).getMesh();
const box = { positions: Float32Array.from(g.vertProperties), indices: Uint32Array.from(g.triVerts) };
const enc = MI.encodeMesh(MI.repairMesh({ positions: box.positions, indices: box.indices, notes: [] }));
const place = IP.fromTyped({ move: [12, -7, 5], angles: [10, 25, -40] }, [3, 4, 5]);

section('the sums');
ok(IP.cleanPlace(place) && IP.cleanPlace({ r: [2, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] }) === null && IP.cleanPlace({ r: [-1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] }) === null
  && IP.cleanPlace({ r: IP.IDENTITY, t: [0, NaN, 0] }) === null && IP.cleanPlace({ r: IP.IDENTITY, t: [1e9, 0, 0] }) === null && IP.cleanPlace([1]) === null, 'a stretch, a mirror and bad numbers are refused');
const typed = IP.typedOf(place, [3, 4, 5]);
ok(nearV(typed.move, [12, -7, 5], 1e-8) && nearV(typed.angles, [10, 25, -40], 1e-8), 'typed move and turn read back the same about their pivot');
ok(nearV(IP.point(IP.fromTyped({ move: [0, 0, 10], angles: [0, 0, 0] }), [1, 2, 3]), [1, 2, 13], 0), 'move z 10 raises it by 10');
ok(nearV(IP.fromAngles([0, 0, 90]), [0, -1, 0, 1, 0, 0, 0, 0, 1], 0), 'a quarter turn is exact');
for (const a of [[0, 90, 0], [30, -90, 0]]) { const r = IP.fromAngles(a); ok(nearV(IP.fromAngles(IP.anglesOf(r)), r, 1e-7), `gimbal lock ${a} reads back`); }
ok(nearV(IP.point(IP.compose(place, IP.inverse(place)), [5, 6, 7]), [5, 6, 7], 1e-9), 'a placement and its inverse cancel');
ok(nearV(IP.matrix4(place).slice(12, 15), place.t, 0) && near(IP.matrix4(place)[1], place.r[3], 0), 'the 4×4 is column by column');

section('three point pairs');
const from = [[0, 0, 0], [40, 0, 0], [0, 30, 0]], to = from.map((p) => IP.point(place, p));
const three = IP.threePoint(from, to);
ok(three.ok && nearV(three.place.r, place.r, 1e-9) && nearV(three.place.t, place.t, 1e-8) && three.left.every((d) => d < 1e-8), 'exact pairs give the move back, nothing left');
const noisy = IP.threePoint(from, [to[0], [to[1][0] + 0.3, to[1][1], to[1][2]], to[2]]);
ok(noisy.ok && noisy.left.every((d) => d < 0.3) && noisy.left.some((d) => d > 0.05) && IP.cleanPlace(noisy.place), 'pairs that do not agree: least squares, leftovers shown, still a rotation');
ok(IP.threePoint([[0, 0, 0], [1, 1, 1], [3, 3, 3]], to).why === 'from_line' && IP.threePoint(from, [[0, 0, 0], [0, 0, 0], [0, 0, 1]]).why === 'to_line', 'points on one line are refused, on the side they are');

section('a flat area onto a plane');
// a 20×20 top face of noisy triangles (±0.05 mm) with a side hanging from one edge
const N = 10, pos = [], idx = [];
const h = (i, j) => 20 + 0.02 * Math.sin(i * 12.9 + j * 78.2);
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) pos.push(i * 2, h(i, j), -j * 2);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 2, d = a + N + 1; idx.push(a, b, c, a, c, d); }
const base = pos.length / 3;
for (let i = 0; i <= N; i++) pos.push(i * 2, 0, 0);
for (let i = 0; i < N; i++) idx.push(base + i, base + i + 1, i + 1, base + i, i + 1, i);
const scan = { positions: Float64Array.from(pos), indices: Uint32Array.from(idx) };
const area = IP.flatRegion(scan.positions, scan.indices, 3, 3);
ok(area && area.tris.length === N * N * 2 && area.n[1] > 0.99 && area.max < 0.12 && near(area.area, 400, 1), `the noisy top is one area (${area?.tris.length} triangles), the side is not in it`);
ok(IP.flatRegion(scan.positions, scan.indices, 3, 0.01).tris.length < 20, 'a tiny angle keeps only a small area');
const lay = IP.ontoPlane(area, { o: [100, 50, 100], n: [1, 0, 0] });
ok(near(IP.point(lay, area.o)[0], 100, 1e-9) && nearV(IP.direction(lay, area.n), [1, 0, 0], 1e-9), 'the area lies on the plane, facing as the face does');
ok(nearV(IP.direction(IP.ontoPlane(area, { o: [0, 0, 0], n: [1, 0, 0] }, { flip: true }), area.n), [-1, 0, 0], 1e-9), 'Flip takes the other side');
const down = IP.ontoPlane(area, { o: [0, 5, 0], n: [0, -1, 0] }, { toward: 'plane' });
ok(nearV(IP.direction(down, area.n), [0, 1, 0], 1e-9) && near(IP.point(down, area.o)[1], 5) && near(IP.point(down, area.o)[0], area.o[0], 1e-9) && near(IP.point(down, area.o)[2], area.o[2], 1e-9), 'a plane has no outside: the smaller turn, and it stays put within the plane');
ok(nearV(IP.turn(IP.turnOnto([0, 0, 1], [0, 0, -1]), [0, 0, 1]), [0, 0, -1], 1e-9), 'opposite directions turn half round');

section('every reader moves the mesh alike');
for (const [units, up] of [['mm', 'z'], ['cm', 'y'], ['in', 'z']]) {
  const scale = MI.UNITS[units];
  const mk = (extra = {}) => { const part = P.newPart('t'); const f = P.addFeature(part, 'import', { file: 'b.stl', mesh: enc, units, up, op: 'add', ...extra }); return { part, f }; };
  const src = MI.decodeMesh(enc), P0 = src.positions;
  const expect = [];
  for (let i = 0; i < P0.length; i += 3) { const [x, y, z] = [P0[i] * scale, P0[i + 1] * scale, P0[i + 2] * scale]; expect.push(IP.point(place, up === 'z' ? [x, z, -y] : [x, y, z])); }
  const lo = [0, 1, 2].map((k) => Math.min(...expect.map((q) => q[k]))), hi = [0, 1, 2].map((k) => Math.max(...expect.map((q) => q[k])));
  const tol = 1e-3 * scale;
  const solid = mk({ place });
  const r = K.regenerate(solid.part, M, {});
  ok(!r.results.get(solid.f.id)?.message && nearV(r.stats.bbox.min, lo, tol) && nearV(r.stats.bbox.max, hi, tol) && near(r.stats.volume, 24000 * scale ** 3, 24000 * scale ** 3 * 1e-4), `${units} ${up}: the built solid is moved, its volume the same`);
  const names = r.mesh ? [...r.faces || []].filter((q) => q.type === 'plane') : [];
  ok(names.length >= 6, `${units} ${up}: its flat faces are still named`);
  const ref = mk({ place, reference: true });
  const [body] = RI.referenceImports(ref.part);
  ok(body && nearV(body.bbox.min, lo, tol) && nearV(body.bbox.max, hi, tol), `${units} ${up}: the reference body shown is at the same place`);
  const sc = PR.plateSource(ref.part);
  ok(sc.ok && [0, 1, 2].every((k) => near(sc.mesh.positions[k], expect[0][k], tol)), `${units} ${up}: Mesh to solid reads it there`);
  ref.f.place = undefined;
  const moved = RI.referenceImports(ref.part)[0];
  ok(moved.bbox.min.some((v, k) => Math.abs(v - lo[k]) > 1), `${units} ${up}: clearing the placement is seen (the cache follows)`);
  const three3 = mk({ place, userText: [{ obj: 0, key: 'k', value: 'v' }], userParts: [{ obj: 0, name: 'a', layer: '', tris: enc.nt }] });
  const apart = TD.apartObjects(three3.part, MI, 't');
  const q = apart.parts[0].positions;
  ok(apart && (() => { const got = [q[0], q[2], -q[1]]; return nearV(got, expect[MI.decodeMesh(enc).indices[0]], tol); })(), `${units} ${up}: a .3dm saved apart carries the moved points (Z up)`);
}
{
  // a face name the file gave: it follows the face
  const part = P.newPart('t');
  const f = P.addFeature(part, 'import', { file: 'b.step', mesh: enc, units: 'mm', up: 'z', op: 'add', faceNames: [{ n: 'TOP', p: [20, 15, 20], d: [0, 0, 1] }] , place });
  const r = K.regenerate(part, M, {});
  const names = SN.fileNames(part, r);
  ok([...names.values()].includes('TOP') && f, 'a face name from the file is found on the moved face');
}
{
  // a sketch on a flat face of the moved body follows it
  const part = P.newPart('t');
  const imp = P.addFeature(part, 'import', { file: 'b.stl', mesh: enc, units: 'mm', up: 'z', op: 'add' });
  const r0 = K.regenerate(part, M, {});
  const top = r0.candidates?.get(imp.id)?.find((c) => c.frame.n[1] > 0.99);
  if (top) {
    const sk = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: imp.id, face: 'flat', entity: top.ref.entity } });
    const a = K.regenerate(part, M, {});
    imp.place = { r: IP.IDENTITY.slice(), t: [0, 10, 0] };
    const b = K.regenerate(part, M, {});
    const fa = a.frames?.get(sk.id), fb = b.frames?.get(sk.id);
    ok(fa && fb && near(fb.o[1] - fa.o[1], 10, 1e-6), 'a sketch on a face of the placed body moves with it');
  } else ok(false, 'no top face offered');
}

section('the part file');
const mkRef = (extra) => { const part = P.newPart('t'); P.addFeature(part, 'import', { file: 'b.stl', mesh: enc, units: 'mm', up: 'z', op: 'add', reference: true, ...extra }); return part; };
const plain = mkRef({}), placed = mkRef({ place });
ok(P.fileVersion(plain) < 238 && P.fileVersion(placed) >= 238 && P.fileVersion(mkRef({ place: IP.noPlace() })) === P.fileVersion(plain), 'only a moved mesh raises the file version');
const file = (part) => JSON.parse(JSON.stringify({ ...part, format: P.FORMAT, version: P.fileVersion(part) }));
const back = P.readPart(file(placed));
ok(nearV(back.features[0].place.r, place.r, 1e-12) && nearV(back.features[0].place.t, place.t, 1e-12), 'saved and opened: the placement is kept');
ok(P.readPart(file(plain)).features[0].place === undefined, 'an older file without a placement opens unchanged');
const bad = file(placed); bad.features[0].place = { r: [1, 0, 0, 0, 1, 0, 0, 0, 2], t: [0, 0, 0] };
let said = ''; try { P.readPart(bad); } catch (e) { said = e.message; }
ok(/position that cannot be read/.test(said), 'a placement that is not a rotation is refused in words');

{
  // the part as a script (.pcscript) and back
  const SC = await import(DEV + 'script.js');
  const got = SC.scriptToPart(SC.partToScript(placed).text).part.features[0];
  ok(got.place && nearV(got.place.r, place.r, 1e-6) && nearV(got.place.t, place.t, 1e-6) && got.reference === true, 'the text form carries the placement');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
