#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-midsurface.mjs — MW.1328: Midsurface (midsurface.js) on parts built by the mesh kernel, in Node with manifold-3d and cc-nurbs.
 *   node tools/partcraft-test/test-midsurface.mjs [--verbose]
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
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const K = await import(DEV + 'kernel.js'), P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
const SE = await import(DEV + 'step-exact.js'), MI = await import(DEV + 'meshimport.js'), RD = await import(DEV + 'step/read.js');
const N = await import(DEV + 'nurbs/index.js'), MS = await import(DEV + 'midsurface.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const front = { kind: 'base', name: 'front' };
const build = (part) => K.regenerate(part, M);
const sketchOn = (part, plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }); };
const rect = (part, a, b, depth, extra = {}) => P.addFeature(part, 'extrude', { sketch: sketchOn(part, extra.plane || front, (s) => S.addRect(s, a, b)).id, depth, ...(extra.op ? { op: extra.op } : {}) });
const run = (part, opts = {}) => {
  const r = build(part);
  const bad = [...r.results.values()].filter((x) => x.status !== 'ok' && x.status !== 'warning');
  if (bad.length) throw new Error('fixture did not build: ' + bad.map((x) => x.message).join('; '));
  const an = MS.analyze({ mesh: r.mesh, faces: r.faces }, M, opts);
  return { r, an, out: MS.build(an, M, N, opts) };
};
const kinds = (out) => out.joints.map((j) => j.kind).sort().join('');
const report = (x) => VERBOSE && console.log('    T', x.an.maxT, 'pairs', x.an.pairs.map((p) => `${p.kind} ${+p.t.toFixed(3)} ${+p.area.toFixed(1)} ${p.a}|${p.b}`), 'joints', kinds(x.out), 'open', JSON.stringify(x.out.open), 'area', +x.out.area.toFixed(2), 'surfaces', x.out.surfaces.length);

// an open box 100 x 60 x 40, walls and floor 2 (front sketch: x, y; depth along z)
const openBox = () => {
  const part = P.newPart('Box');
  const ex = rect(part, [0, 0], [100, 60], 40);
  P.addFeature(part, 'shell', { faces: [{ name: ex.id + '.end', at: [50, 30, 40] }], t: 2 });
  return part;
};
section('(a) open box 100 x 60 x 40, 2 mm');
{
  const x = run(openBox()); report(x);
  ok(x.an.pairs.length === 5 && x.an.pairs.every((p) => near(p.t, 2, 1e-3)), '5 pairs, all 2 mm (' + x.an.pairs.length + ')');
  ok(x.out.surfaces.length === 5, 'a body of 5 faces (' + x.out.surfaces.length + ')');
  ok(x.out.joints.length === 8 && x.out.joints.every((j) => j.kind === 'L' && near(j.angle, 90, 1e-3)), '8 joints, all L at 90 (' + kinds(x.out) + ')');
  // by hand: floor 98 x 58 = 5684; two walls 98 x 39 and two 58 x 39 = 12168; together 17852
  const hand = 98 * 58 + 2 * 98 * 39 + 2 * 58 * 39;
  ok(near(x.out.area, hand, hand * 0.005), `area ${x.out.area.toFixed(1)} against ${hand}`);
  const nurbs = x.out.surfaces.reduce((s, f) => s + N.trim.area(f.surface, f.trim), 0);
  ok(near(nurbs, hand, hand * 0.005), 'the surfaces themselves measure ' + nurbs.toFixed(1));
  const loose = run(openBox(), { join: false }); ok(near(loose.out.area, 96 * 56 + 2 * 96 * 38 + 2 * 56 * 38, 60), 'not joined: the overlaps only (' + loose.out.area.toFixed(1) + ')');
  const side = run(openBox(), { position: 0 }); ok(side.out.surfaces.length === 5 && side.out.joints.length === 8, 'position 0: a face side, still joined (' + side.out.area.toFixed(1) + ')');
}
section('(b) a plate with a rib; two crossing ribs');
{
  const t = P.newPart('T');
  rect(t, [0, 0], [100, 60], 2);
  const top = { kind: 'face', feature: t.features.at(-1).id, face: 'end' };
  rect(t, [49, 0], [51, 60], 20, { plane: top, op: 'add' });
  const x = run(t); report(x);
  ok(x.an.pairs.length === 2, 'T: 2 pairs (' + x.an.pairs.length + ')');
  ok(x.out.joints.length === 1 && x.out.joints[0].kind === 'T', 'T: one T joint (' + kinds(x.out) + ')');
  ok(x.out.surfaces.length === 2 && near(x.out.area, 100 * 60 + 60 * 21, 40), 'T: the plate runs through under the rib (' + x.out.area.toFixed(1) + ', ' + x.out.surfaces.length + ' faces)');

  const c = P.newPart('X');
  rect(c, [0, 0], [100, 60], 2);
  const top2 = { kind: 'face', feature: c.features.at(-1).id, face: 'end' };
  rect(c, [49, 0], [51, 60], 20, { plane: top2, op: 'add' });
  rect(c, [0, 29], [100, 31], 20, { plane: top2, op: 'add' });
  const y = run(c); report(y);
  ok(y.an.pairs.length === 3, 'X: 3 pairs (' + y.an.pairs.length + ')');
  ok(y.out.joints.some((j) => j.kind === 'X') && y.out.joints.filter((j) => j.kind === 'T').length === 2, 'X: the ribs cross (X), each stands on the plate (T) (' + kinds(y.out) + ')');
  ok(y.out.surfaces.length === 3 && near(y.out.area, 6000 + 60 * 21 + 100 * 21, 100), 'X: 3 faces, area ' + y.out.area.toFixed(1));

  // a rib that stops short of the plate's edges
  const s = P.newPart('Short rib');
  rect(s, [0, 0], [100, 60], 2);
  rect(s, [49, 10], [51, 50], 20, { plane: { kind: 'face', feature: s.features.at(-1).id, face: 'end' }, op: 'add' });
  const z = run(s); report(z);
  ok(z.out.joints.length === 1 && z.out.joints[0].kind === 'T' && near(z.out.area, 6000 + 40 * 21, 60), 'short rib: T, the hole under it is closed (' + kinds(z.out) + ', ' + z.out.area.toFixed(1) + ')');
}
section('(c) a tube 30 / 26, 80 long');
{
  const part = P.newPart('Tube');
  P.addFeature(part, 'extrude', { sketch: sketchOn(part, front, (s) => { S.addCircle(s, [0, 0], 15); S.addCircle(s, [0, 0], 13); }).id, depth: 80 });
  const x = run(part); report(x);
  ok(x.an.pairs.length === 1 && x.an.pairs[0].kind === 'round', 'one round pair (' + x.an.pairs.length + ')');
  const f = x.out.surfaces[0]?.surface;
  const ring = f ? [0, 0.25, 0.5, 0.75].map((u) => { const [a, b] = N.surface.domainU(f), [c, d] = N.surface.domainV(f); return N.surface.point(f, a + (b - a) * u, (c + d) / 2); }) : [];
  const ring2 = f ? [0, 0.25, 0.5, 0.75].map((v) => { const [a, b] = N.surface.domainU(f), [c, d] = N.surface.domainV(f); return N.surface.point(f, (a + b) / 2, c + (d - c) * v); }) : [];
  ok(ring.concat(ring2).every((p) => near(Math.hypot(p[0], p[1]), 14, 1e-6)), 'a cylinder of radius 14');
  ok(near(x.out.area, 2 * Math.PI * 14 * 80, 1), 'length 80: area ' + x.out.area.toFixed(1));
}
section('(d) a solid block');
{
  const part = P.newPart('Block'); rect(part, [0, 0], [100, 60], 40);
  const x = run(part); report(x);
  ok(x.an.pairs.length === 0 && x.out.surfaces.length === 0 && x.an.maxT === 0, 'no pairs');
}
section('(e) a sheet bracket with two bends, out as STEP and opened again');
{
  const part = P.newPart('Bracket');
  const prof = sketchOn(part, front, (s) => {
    // a U channel as one outline with two bends: outer radius 4, inner 2, thickness 2
    const pts = (a, b) => S.addLine(s, a, b);
    pts([0, 30], [0, 4]); S.addArc(s, [4, 4], [0, 4], [4, 0]);
    pts([4, 0], [56, 0]); S.addArc(s, [56, 4], [56, 0], [60, 4]);
    pts([60, 4], [60, 30]); pts([60, 30], [58, 30]);
    pts([58, 30], [58, 4]); S.addArc(s, [56, 4], [56, 2], [58, 4]);
    pts([56, 2], [4, 2]); S.addArc(s, [4, 4], [2, 4], [4, 2]);
    pts([2, 4], [2, 30]); pts([2, 30], [0, 30]);
  });
  P.addFeature(part, 'extrude', { sketch: prof.id, depth: 40 });
  const r0 = build(part);
  const badf = [...r0.results.values()].filter((z) => z.status !== 'ok');
  if (badf.length) throw new Error('bracket did not build: ' + badf.map((z) => z.message).join('; '));
  const out = SE.stepExact(r0, 'bracket', { segments: 64 });
  fs.mkdirSync(path.join(REPO, 'tmp/mw1328'), { recursive: true });
  fs.writeFileSync(path.join(REPO, 'tmp/mw1328/bracket.step'), out.text);
  const fixed = MI.repairMesh(MI.meshFromStep(RD.readStep(new TextEncoder().encode(out.text))));
  const imp = P.newPart('Imported');
  P.addFeature(imp, 'import', { file: 'bracket.step', mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', report: fixed.report });
  const x = run(imp); report(x);
  const flat = x.an.pairs.filter((p) => p.kind === 'flat'), round = x.an.pairs.filter((p) => p.kind === 'round');
  ok(flat.length === 3 && round.length === 2, `3 flat walls and 2 bends (${flat.length}, ${round.length})`);
  ok(x.out.surfaces.length === 5 && x.out.open.length === 0, 'joined, nothing left open (' + x.out.surfaces.length + ', ' + x.out.open.length + ')');
  // the middle line: 26 + quarter circle r3 + 52 + quarter r3 + 26, times 40
  const hand = (26 + 52 + 26 + Math.PI * 3) * 40;
  ok(near(x.out.area, hand, hand * 0.005), `area ${x.out.area.toFixed(1)} against ${hand.toFixed(1)}`);
}
section('a cup (tube with a floor) and a conical shell');
{
  const part = P.newPart('Cup');
  const ex = P.addFeature(part, 'extrude', { sketch: sketchOn(part, front, (s) => S.addCircle(s, [0, 0], 15)).id, depth: 40 });
  P.addFeature(part, 'shell', { faces: [{ name: ex.id + '.end', at: [0, 0, 40] }], t: 2 });
  const x = run(part); report(x);
  const hand = Math.PI * 14 * 14 + 2 * Math.PI * 14 * 39;
  ok(x.an.pairs.length === 2 && x.out.open.length === 0 && near(x.out.area, hand, hand * 0.005), `cup: floor and wall joined at radius 14 (${x.an.pairs.length} pairs, area ${x.out.area.toFixed(1)} against ${hand.toFixed(1)})`);
  const c = P.newPart('Cone');
  const sk = sketchOn(c, front, (s) => { S.addLine(s, [20, 0], [22, 0]); S.addLine(s, [22, 0], [12, 30]); S.addLine(s, [12, 30], [10, 30]); S.addLine(s, [10, 30], [20, 0]); S.addLine(s, [0, -5], [0, 35], { construction: true }); });
  P.addFeature(c, 'revolve', { sketch: sk.id, angle: 360 });
  const r = build(c);
  if ([...r.results.values()].every((z) => z.status === 'ok')) {
    const y = run(c); report(y);
    const slant = Math.hypot(10, 30), mean = 2 * Math.PI * 16 * slant;
    ok(y.an.pairs.length === 1 && y.an.pairs[0].kind === 'round' && near(y.out.area, mean, mean * 0.02), `cone: one round pair, area ${y.out.area.toFixed(1)} against ${mean.toFixed(1)}`);
  } else ok(false, 'cone fixture did not build: ' + [...r.results.values()].map((z) => z.message).join(' '));
}
section('CSV, the kept record and the words');
{
  const x = run(openBox());
  const csv = MS.jointsCsv(x.out.joints, ['Joint', 'Angle', 'A', 'B', 'X', 'Y', 'Z'], (n) => '=Wall ' + n);
  ok(csv.split('\r\n').length === 10 && csv.includes('L,90,"\'=Wall '), 'CSV: a head and 8 lines, a formula-like name defused');
  const part = openBox(); await import(DEV + 'midsurface-ui.js').catch((e) => VERBOSE && console.log(e.message));
  if (P.studyKeys().includes('midsurface')) {
    part.studies = { midsurface: { maxT: 'x', position: 7, pairs: [['a', 'b'], ['c'], 3], items: ['s1', '../x'], extra: 1 } };
    const back = P.readPart(P.toJSON(part)).studies.midsurface;
    ok(back.position === 1 && back.maxT === 0 && back.pairs.length === 1 && back.items.join() === 's1' && !('extra' in back), 'the record read from a file is cleaned');
  } else console.log('  (the record reader needs the page; checked in the browser)');
  const en = JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8'));
  const used = [...new Set([...fs.readFileSync(DEV + 'midsurface-ui.js', 'utf8').matchAll(/'(midsurface\.[a-z_]+)'/g)].map((m) => m[1]))];
  const has = (k) => typeof en[k] === 'string';
  ok(used.length > 30 && used.every(has), 'every word the panel uses is in en.json: ' + used.filter((k) => !has(k)).join(' '));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
