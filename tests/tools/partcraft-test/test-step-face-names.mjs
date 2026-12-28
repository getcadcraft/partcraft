#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-step-face-names.mjs — MW.1378: STEP export with "Name the faces". A block with a hole and a fillet (and parts with a pocket
 * and coplanar faces), built with the shipped mesh kernel, written by step-exact.js and the faceted writer, names compared with
 * topo-refs.js, and read back with step/read.js.
 *   node tools/partcraft-test/test-step-face-names.mjs [--verbose]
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

const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
const SE = await import(DEV + 'step-exact.js'), X = await import(DEV + 'export.js'), TR = await import(DEV + 'topo-refs.js');
const F = await import(DEV + 'step-face-names.js');
const { readStep } = await import(DEV + 'step/read.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const block = (depth, fillet = true, extra = () => {}) => {
  const part = P.newPart('Block');
  const sk = S.newSketch();
  S.addRect(sk, [0, 0], [60, 40]);
  S.addCircle(sk, [25, 20], 5);
  const sf = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: sf.id, depth });
  extra(part);
  let regen = K.regenerate(part, M);
  if (fillet) {
    const e = regen.edges.find((x) => x.type === 'line' && Math.abs(x.a[1] - x.b[1]) > depth - 1);
    P.addFeature(part, 'fillet', { edges: [{ faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) }], r: 3 });
    regen = K.regenerate(part, M);
  }
  return { part, regen };
};
const date = new Date(0);
const namesIn = (text, kind = 'ADVANCED_FACE') => [...text.matchAll(new RegExp('=' + kind + "\\('((?:[^']|'')*)'", 'g'))].map((m) => m[1].replace(/''/g, "'"));
const uniq = (a) => [...new Set(a)].sort();

const a = block(20), N = F.faceNames(a.part, a.regen);
const plain = SE.stepExact(a.regen, 'Block', { date }), named = SE.stepExact(a.regen, 'Block', { date, faceNames: N.labels });
const tbl = TR.tables(a.regen);
const got = namesIn(named.text);
ok(got.length === tbl.faces.length, 'one ADVANCED_FACE per face (' + got.length + '/' + tbl.faces.length + ')');
ok(uniq(got).length === got.length, 'all names differ: ' + got.join(' '));
ok(JSON.stringify(uniq(got)) === JSON.stringify(uniq(tbl.faces.map((f) => f.name))), 'each equals the name topo-refs gives: ' + uniq(got).join(' ') + ' | ' + uniq(tbl.faces.map((f) => f.name)).join(' '));
ok(N.numbered === 0, 'no face needed a number (' + N.numbered + ')');
ok(SE.stepExact(a.regen, 'Block', { date, faceNames: null }).text === plain.text, 'tick off: the file is as today');

// an early dimension changes
const b = block(25), Nb = F.faceNames(b.part, b.regen), nb = namesIn(SE.stepExact(b.regen, 'Block', { date, faceNames: Nb.labels }).text);
ok(JSON.stringify(uniq(nb)) === JSON.stringify(uniq(got)), 'a deeper block: every face has the same name ' + uniq(nb).join(' '));
// the fillet deleted
const c = block(20, false), nc = namesIn(SE.stepExact(c.regen, 'Block', { date, faceNames: F.faceNames(c.part, c.regen).labels }).text);
const gone = uniq(got).filter((n) => !nc.includes(n));
ok(gone.length === 1 && /^f\d+\./.test(gone[0]) && nc.every((n) => got.includes(n)), 'without the fillet its name is gone, the others unchanged: ' + gone.join(' '));

// AP203 keeps them
const n203 = namesIn(SE.stepExact(a.regen, 'Block', { date, faceNames: N.labels, schema: 'AP203' }).text);
ok(JSON.stringify(uniq(n203)) === JSON.stringify(uniq(got)), 'AP203 carries the names');

// the faceted writer
const off = X.stepFaceted(a.regen.mesh, 'Block', { date }).text, on = X.stepFaceted(a.regen.mesh, 'Block', { date, faceNames: N.labels }).text;
ok(X.stepFaceted(a.regen.mesh, 'Block', { date, faceNames: null }).text === off, 'faceted, tick off: unchanged');
const fn = namesIn(on, 'FACE_SURFACE');
ok(JSON.stringify(uniq(fn)) === JSON.stringify(uniq(got)), 'faceted: the same names, facets of a curved face sharing one (' + fn.length + ' faces, ' + uniq(fn).length + ' names)');
ok(namesIn(on.replace(/AP242/g, 'x'), 'FACE_SURFACE').length === fn.length && fn.every((n) => n !== ''), 'faceted: every face is named');

// CSV
const csv = F.nameList(a.part, a.regen, N, { used: F.facesIn(a.regen.mesh) }).trim().split('\r\n');
ok(csv[0] === 'name,kind,area_mm2,center_x,center_y,center_z,feature', 'CSV heading');
ok(JSON.stringify(uniq(csv.slice(1).map((l) => l.split(',')[0]))) === JSON.stringify(uniq(got)), 'the CSV lists the same names');
ok(csv.length - 1 === uniq(got).length, 'one row per name');

// read back with our reader: the names are kept
const r = readStep(new TextEncoder().encode(named.text));
ok(Array.isArray(r.solids[0].faceNames) && JSON.stringify(uniq(r.solids[0].faceNames)) === JSON.stringify(uniq(got)), 'our reader keeps the names: ' + JSON.stringify(uniq(r.solids[0].faceNames || [])));

// two coplanar faces of different names are two faces in both writers
{
  const rg = a.regen, tri = rg.mesh.triFace, top = TR.tables(rg).faces.find((f) => f.type === 'plane' && f.n[1] > 0.9).index;
  // the top face's triangles given to two faces: the flat region is one plane, the names keep it two
  const two = { ...rg, faces: [...rg.faces, { ...rg.faces[top], name: 'f9.second' }], mesh: { ...rg.mesh, triFace: Int32Array.from(tri) } };
  let k = 0;
  for (let t = 0; t < tri.length; t++) if (tri[t] === top && k++ % 2) two.mesh.triFace[t] = rg.faces.length;
  const labels = F.faceNames(a.part, two).labels;
  const fc = namesIn(X.stepFaceted(two.mesh, 'Block', { date, faceNames: labels }).text, 'FACE_SURFACE');
  ok(fc.includes(labels[top]) && fc.includes('f9.second'), 'faceted: two coplanar faces stay two');
  const ex = namesIn(SE.stepExact(two, 'Block', { date, faceNames: labels }).text);
  ok(ex.includes(labels[top]) && ex.includes('f9.second'), 'exact: two coplanar faces stay two (' + ex.join(' ') + ')');
}

// one name on two cylinder faces that touch is one face; on two that do not, two
{
  const rg = a.regen, n = F.faceNames(a.part, rg);
  ok(n.labels.every((x, i) => x === rg.faces[i].name), 'the block: every label is the face\'s own name');
}

// look-alike names on separate surfaces are numbered in the order of their centers
{
  const face = (name, at, n) => ({ name, at, n, o: at, type: 'plane', area: 1 });
  const fake = { faces: [face('f2.side', [10, 0, 0], [1, 0, 0]), face('f2.side', [-10, 0, 0], [-1, 0, 0]), face('f2.side', [-10, 5, 0], [-1, 0, 0]), face('é'.repeat(3), [0, 1, 0], [0, 1, 0]), face('___', [0, 2, 0], [0, 1, 0]), face('x'.repeat(300), [0, 3, 0], [0, 1, 0]), face('x'.repeat(299) + 'y', [0, 4, 0], [0, 1, 0])] };
  const n = F.faceNames({ features: [] }, fake);
  ok(n.labels[1] === 'f2.side' && n.labels[2] === 'f2.side~2' && n.labels[0] === 'f2.side~3', 'separate faces of one name are numbered by center: ' + n.labels.slice(0, 3).join(' '));
  ok(n.labels[3] !== n.labels[4] && /^___/.test(n.labels[3]) && /^___/.test(n.labels[4]), 'two names that read alike in ASCII stay apart: ' + n.labels[3] + ' ' + n.labels[4]);
  ok(n.labels[5].length === 255 && n.labels[6].length === 255 && n.labels[5] !== n.labels[6], 'long names are cut with a hash and stay unique');
}

// the person's own name: a kept selection of one face, or a named spot
{
  const t = TR.tables(a.regen), top = t.faces.find((f) => f.type === 'plane' && f.n[1] > 0.9), hole = t.faces.find((f) => f.type === 'cylinder' && f.r === 5);
  const part = { ...a.part, selSets: [{ id: 's1', name: 'Seal face', items: [{ k: 'f', ref: TR.refOf('face', top) }] }, { id: 's2', name: 'Selection 2', items: [{ k: 'f', ref: TR.refOf('face', hole) }] }] };
  const n = F.faceNames(part, a.regen, { isDefault: (s) => /^Selection \d+$/.test(s) });
  ok(n.labels[top.index] === 'Seal face' && n.labels[hole.index] === hole.name, 'own name used; a default name is not: ' + n.labels[top.index] + ', ' + n.labels[hole.index]);
}

// a pocket and a row of holes: how often a number is needed
{
  const p = P.newPart('Pocket');
  const s1 = S.newSketch(); S.addRect(s1, [0, 0], [80, 40]);
  const k1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s1 });
  const ex = P.addFeature(p, 'extrude', { sketch: k1.id, depth: 10 });
  const s2 = S.newSketch(); S.addRect(s2, [10, 10], [30, 30]); for (const x of [45, 55, 65]) S.addCircle(s2, [x, 20], 3);
  const k2 = P.addFeature(p, 'sketch', { plane: { kind: 'face', feature: ex.id, face: 'end' }, sketch: s2 });
  P.addFeature(p, 'extrude', { sketch: k2.id, op: 'cut', depth: 5 });
  const rg = K.regenerate(p, M), n = F.faceNames(p, rg), list = namesIn(SE.stepExact(rg, 'Pocket', { date, faceNames: n.labels }).text);
  ok(list.length && uniq(list).length === list.length, 'pocket and holes: all names differ (' + list.length + ' faces, ' + n.numbered + ' numbered)');
  console.log('  numbered on the pocket part: ' + n.numbered + ' of ' + rg.faces.length + '; on the block: ' + N.numbered + ' of ' + a.regen.faces.length);
}

// reading back: the STEP written here, opened as facets (meshimport + the mesh kernel) and as STEP text
{
  const MI = await import(DEV + 'meshimport.js');
  const imported = (text, asFacets) => {
    const r = readStep(new TextEncoder().encode(text)), read = MI.meshFromStep(r), fixed = MI.repairMesh(read, { gap: null });
    const p = P.newPart('In');
    if (asFacets) P.addFeature(p, 'import', { file: 'a.step', mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', report: fixed.report, faceNames: F.fileFaces(r.solids) });
    else P.addFeature(p, 'import', { file: 'a.step', mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', report: fixed.report, faceNames: F.fileFaces(r.solids) });
    const again = P.readPart(JSON.parse(JSON.stringify(P.writePart ? P.writePart(p) : p)));
    const q = again.part || again, rg = K.regenerate(q, M);
    return { part: q, regen: rg, names: F.fileNames(q, rg), entries: q.features[0].faceNames };
  };
  const want = JSON.stringify(uniq(got));
  for (const [label, text] of [['exact file', named.text], ['faceted file', on]]) {
    const i = imported(text, true), seen = uniq([...i.names.values()]);
    ok(i.entries && i.entries.length > 0, label + ': the names are kept with the part (' + i.entries?.length + ' entries)');
    ok(JSON.stringify(seen) === want, label + ': every name is on a face of the opened body: ' + seen.join(' ') + ' (' + i.regen.faces.length + ' faces)');
    ok(i.names.size === uniq(got).length, label + ': faces of one name are one face (' + i.names.size + ' named faces for ' + uniq(got).length + ' names)');
  }
  // the exact kernel keeps the STEP text: the names come from it
  const p = { features: [{ id: 'f1', type: 'import', step: named.text, up: 'z' }] };
  const seen = uniq([...F.fileNames(p, { mesh: a.regen.mesh }).values()]);
  ok(JSON.stringify(seen) === want, 'from the STEP text kept with the part: ' + seen.join(' '));
  // nameByPlace, the path for the Exact Solids and OpenCascade writers
  const np = F.nameByPlace(plain.text.replace(/ADVANCED_FACE\('[^']*'/g, "ADVANCED_FACE(''"), a.regen, N.labels);
  ok(JSON.stringify(uniq(namesIn(np.text))) === want && np.named === got.length, 'names found by where the faces lie: ' + np.named + ' ' + uniq(namesIn(np.text)).join(' '));
}

// the assistants' part_export (and the headless command line through it)
{
  const AG = await import(DEV + 'agents.js');
  const x = await AG.exportBytes(a.regen, 'step', 'Block', a.part, { faceNames: true, faceList: true }), y = await AG.exportBytes(a.regen, 'step', 'Block', a.part, {});
  ok(JSON.stringify(uniq(namesIn(new TextDecoder().decode(x.bytes)))) === JSON.stringify(uniq(got)) && x.list.split('\r\n').length === uniq(got).length + 2, 'part_export with faceNames and faceList');
  ok(!y.list && namesIn(new TextDecoder().decode(y.bytes)).join() === namesIn(plain.text).join(), 'part_export without them: as before');
}

console.log(`step face names: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
