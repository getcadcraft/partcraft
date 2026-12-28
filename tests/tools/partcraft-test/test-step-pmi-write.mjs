#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-step-pmi-write.mjs — MW.1365: datums, tolerance frames, fits and dimensions written into STEP AP242 as data tied to faces.
 * A block with a hole is annotated, built with the shipped mesh kernel, written by step-exact.js and part-pmi-out.js, then read with
 * step/pmi.js and put back on a part with part-pmi.js; every field is compared with what was annotated.
 *   node tools/partcraft-test/test-step-pmi-write.mjs [--verbose] [--keep]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const VERBOSE = process.argv.includes('--verbose'), KEEP = process.argv.includes('--keep');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };

const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
const SE = await import(DEV + 'step-exact.js'), A = await import(DEV + 'part-annotations.js'), TR = await import(DEV + 'topo-refs.js');
const OUT = await import(DEV + 'part-pmi-out.js'), PMI = await import(DEV + 'part-pmi.js');
const { readStepPmi } = await import(DEV + 'step/pmi.js');
const { readStep } = await import(DEV + 'step/read.js');
const W = await import(DEV + 'step/pmi-write.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

// a 60 x 40 x 20 block with a 10 mm hole, its axis 25 mm from one side
const part = P.newPart('Block');
const sk = S.newSketch();
S.addRect(sk, [0, 0], [60, 40]);
S.addCircle(sk, [25, 20], 5);
const sf = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
P.addFeature(part, 'extrude', { sketch: sf.id, depth: 20 });
const regen = K.regenerate(part, M);
const tbl = TR.tables(regen);
const flat = (ax, sign) => tbl.faces.find((f) => f.type === 'plane' && Math.sign(Math.round(f.n[ax])) === sign);
const bottom = flat(1, -1), top = flat(1, 1), sideB = flat(0, -1), sideB2 = flat(0, 1), endC = flat(2, -1), endC2 = flat(2, 1);
const hole = tbl.faces.find((f) => f.type === 'cylinder');
ok(bottom && top && sideB && endC && endC2 && hole, 'the block has its faces');
const ref = (f) => ({ kind: 'face', ref: TR.refOf('face', f) });
const on = (f) => ({ on: ref(f), at: [...f.at] });
const made = (a) => { ok(!a.error, 'annotation: ' + (a.error || a.kind)); return a; };
made(A.addAnnotation(part, { kind: 'datum', ...on(bottom), letter: 'A' }));
made(A.addAnnotation(part, { kind: 'datum', ...on(sideB), letter: 'B' }));
made(A.addAnnotation(part, { kind: 'datum', ...on(endC), letter: 'C' }));
made(A.addAnnotation(part, { kind: 'fcf', ...on(top), char: 'flatness', tol: 0.05, datums: [] }));
made(A.addAnnotation(part, { kind: 'fcf', ...on(hole), char: 'position', tol: 0.1, dia: true, mod: 'M', datums: [{ letter: 'A', mod: '' }, { letter: 'B', mod: '' }, { letter: 'C', mod: '' }] }));
made(A.addAnnotation(part, { kind: 'fcf', ...on(sideB2), char: 'perpendicularity', tol: 0.02, datums: [{ letter: 'A', mod: '' }] }));
made(A.addDimension(part, regen, { mode: 'diameter', refs: [ref(hole)], fit: 'H7' }));
const basic = made(A.addDimension(part, regen, { mode: 'distance', refs: [ref(sideB), ref(hole)], basic: true }));
ok(Math.abs(basic.val - 25) < 1e-6, 'a flat face to the axis of a hole is 25');
const vertical = tbl.edges.find((e) => e.type === 'line' && Math.abs(e.a[1] - e.b[1]) > 19);
const len = made(A.addDimension(part, regen, { mode: 'length', refs: [{ kind: 'edge', ref: TR.refOf('edge', vertical) }], ref: true }));
ok(Math.abs(len.val - 20) < 1e-6, 'the reference length is 20');
made(A.addDimension(part, regen, { mode: 'distance', refs: [ref(endC), ref(endC2)], plus: 0.1, minus: -0.2 }));
ok(A.addDimension(part, regen, { mode: 'diameter', refs: [ref(hole)], fit: 'Q7' }).error, 'Q7 is not a fit class');
ok(A.addDimension(part, regen, { mode: 'diameter', refs: [ref(hole)], basic: true, plus: 0.1 }).error, 'a basic size takes no tolerance');

const out = SE.stepExact(regen, 'Block', { date: new Date(0) });
ok(out.faceIds.size === tbl.faces.length, 'every face of the part has its ADVANCED_FACE (' + out.faceIds.size + '/' + tbl.faces.length + ')');
for (const [i, ns] of out.faceIds) for (const n of ns) ok(new RegExp('^#' + n + '=ADVANCED_FACE\\(', 'm').test(out.text), 'face ' + i + ' → #' + n);

const check = (label, got, plain = out.text, rg = regen) => {
  const tbl = TR.tables(rg);
  console.log('-- ' + label);
  ok(!got.why, 'written: ' + (got.why || 'ok'));
  ok(got.leftOut.length === 0, 'nothing left out: ' + JSON.stringify(got.leftOut));
  ok(got.counts.datums === 3 && got.counts.tolerances === 3 && got.counts.dimensions === 4, 'counts ' + JSON.stringify(got.counts));
  const cut = plain.lastIndexOf('ENDSEC;');
  ok(got.text.startsWith(plain.slice(0, cut)) && got.text.endsWith(plain.slice(cut)), 'everything before the first new record is the file without the tick');
  // every new record is reached: each one is referenced by another or is one of the kinds that only point outward
  const added = got.text.slice(cut, got.text.lastIndexOf('ENDSEC;')).trim().split('\n');
  const used = new Set();
  for (const l of added) for (const m of l.slice(l.indexOf('=')).matchAll(/#(\d+)/g)) used.add(+m[1]);
  const all = new Set([...got.text.matchAll(/^#(\d+)=/gm)].map((m) => +m[1]));
  ok([...used].every((n) => all.has(n)), 'no reference points nowhere');
  const roots = /=(GEOMETRIC_ITEM_SPECIFIC_USAGE|SHAPE_ASPECT_RELATIONSHIP|TOLERANCE_ZONE|DIMENSIONAL_CHARACTERISTIC_REPRESENTATION|PLUS_MINUS_TOLERANCE|FLATNESS_TOLERANCE|PERPENDICULARITY_TOLERANCE|\(GEOMETRIC_TOLERANCE)\(/;
  const orphan = added.filter((l) => !used.has(+l.slice(1, l.indexOf('='))) && !roots.test(l));
  ok(orphan.length === 0, 'no record is unreferenced: ' + orphan.join(' '));
  const n = (re) => added.filter((l) => re.test(l)).length;
  ok(n(/=DATUM\(/) === 3 && n(/=DATUM_FEATURE\(/) === 3 && n(/=DATUM_SYSTEM\(/) === 2 && n(/TOLERANCE\(/) >= 3 && n(/=LIMITS_AND_FITS\(/) === 1 && n(/'theoretical'/) === 1 && n(/'auxiliary'/) === 1, 'record kinds');

  const bytes = new TextEncoder().encode(got.text);
  const pmi = readStepPmi(bytes);
  ok(pmi.datums.map((d) => d.letter).sort().join('') === 'ABC' && pmi.tolerances.length === 3 && pmi.dims.length === 4, 'the reader finds ' + pmi.datums.length + ' datums, ' + pmi.tolerances.length + ' frames, ' + pmi.dims.length + ' dimensions');
  ok(pmi.unread.length === 0, 'nothing unread: ' + JSON.stringify(pmi.unread));
  const solids = readStep(bytes).solids;
  const back = P.newPart('Back');
  const res = PMI.applyPmi(back, rg, pmi, solids, { up: 'z', scale: 1 });
  ok(res.datum === 3 && res.fcf === 3 && res.dim === 4 && res.note === 0, 'put back: ' + JSON.stringify(res));
  const face = (x) => TR.find('face', tbl, x).name;
  const of = (p, kind) => p.annotations.filter((a) => a.kind === kind);
  const datum = (p) => of(p, 'datum').map((a) => a.letter + '@' + face(a.on.ref)).sort().join();
  ok(datum(back) === datum(part), 'datums on the same faces ' + datum(back));
  const fcf = (p) => of(p, 'fcf').map((a) => [a.char, a.tol, !!a.dia, a.mod || '', (a.datums || []).map((d) => d.letter + (d.mod || '')).join('|'), face(a.on.ref)].join(',')).sort().join(' ; ');
  ok(fcf(back) === fcf(part), 'frames ' + fcf(back) + '  vs  ' + fcf(part));
  const dim = (p) => of(p, 'dim').map((a) => [+a.val.toFixed(6), a.fit || '', a.basic ? 'basic' : '', a.ref ? 'ref' : '', a.plus ?? '', a.minus ?? '', a.upper ?? '', a.lower ?? ''].join(',')).sort().join(' ; ');
  ok(dim(back) === dim(part), 'dimensions ' + dim(back) + '  vs  ' + dim(part));
  const faces = (p) => of(p, 'dim').filter((a) => a.mode !== 'length').map((a) => a.mode + ':' + a.refs.map((r) => face(r.ref)).join('+')).sort().join();
  ok(of(back, 'dim').length === 4 && faces(part).split(',').every((x) => faces(back).includes(x)), 'dimensions on the same faces ' + faces(back));
};

const byMap = OUT.writePmi(out.text, { part, regen, faceIds: out.faceIds, edgeIds: out.edgeIds });
check("the app's writer (faces by the writer's own numbers)", byMap);
const byPlace = OUT.writePmi(out.text, { part, regen });
check('faces found by where they lie (the path of the add-on and exact-kernel writers)', byPlace);
console.log('\n-- the Exact Solids add-on\'s own writer (kernel STEP, faces found by where they lie)');
{
  const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
  const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
  const { buildExact, freeBuild } = await import(DEV + 'krn-build.js');
  const { stepOfBuild } = await import(DEV + 'krn-step.js');
  const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
  const ctx = { N, reg, manifold: async () => M };
  const built = await buildExact(part, ctx, { checkpoints: false });
  const s = await stepOfBuild(ctx, built, { name: 'Block' });
  ok(s.ok, 'the kernel writes the block: ' + (s.why || 'ok'));
  const rg = { mesh: built.mesh, faces: built.faces, edges: built.edges };
  check('kernel file', OUT.writePmi(s.text, { part, regen: rg }), s.text, rg);
  freeBuild(ctx, built);
}
if (KEEP) { fs.mkdirSync(path.join(REPO, 'tmp/partcraft-test/step-pmi-write'), { recursive: true }); fs.writeFileSync(path.join(REPO, 'tmp/partcraft-test/step-pmi-write/block.step'), byMap.text); }

console.log('-- what cannot be written is named');
const bad = { ...part, annotations: [...part.annotations, { id: 'n1', kind: 'size', on: ref(top), at: [...top.at], text: 'break edges' }, { id: 'l1', kind: 'datum', letter: 'D', on: ref(top), at: [...top.at], lost: true }] };
const r2 = OUT.writePmi(out.text, { part: bad, regen, faceIds: out.faceIds, edgeIds: out.edgeIds });
ok(r2.leftOut.map((x) => x.id + ':' + x.why).join() === 'l1:lost,n1:note_text', 'left out: ' + JSON.stringify(r2.leftOut));
const ap214 = SE.stepExact(regen, 'Block', { schema: 'AP214' });
ok(OUT.writePmi(ap214.text, { part, regen }).why === 'schema', 'an AP214 file takes none');
ok(W.sizeFromText('⌀10 H7').fit === 'H7' && W.sizeFromText('R5').type === 'radius' && W.sizeFromText('hello') === null, 'size notes');
ok(W.str("a'b\\é") === "'a''b\\\\\\X2\\00E9\\X0\\'", 'strings are escaped');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
