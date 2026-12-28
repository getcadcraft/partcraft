#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-reblend.mjs — MW.1353: Replace a round (reblend.js, reblend-mesh.js) on the mesh kernel, in Node with manifold-3d.
 *   node tools/partcraft-test/test-reblend.mjs [--verbose]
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
const SE = await import(DEV + 'step-exact.js'), MI = await import(DEV + 'meshimport.js'), RD = await import(DEV + 'step/read.js'), KB = await import(DEV + 'krn-build.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const front = { kind: 'base', name: 'front' };
const build = (part) => K.regenerate(part, M);
const closed = (mesh) => {
  const e = new Map(); const I = mesh.indices;
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const key = I[i + k] + ':' + I[i + (k + 1) % 3]; e.set(key, (e.get(key) || 0) + 1); }
  for (const [key, n] of e) { const [a, b] = key.split(':'); if (n !== 1 || e.get(b + ':' + a) !== 1) return false; }
  return true;
};
const sketchOn = (part, plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(part, 'sketch', { plane, sketch: s }); };
const plate = () => {
  const part = P.newPart('Plate');
  const a = sketchOn(part, front, (s) => S.addRect(s, [0, 0], [100, 60]));
  const ex = P.addFeature(part, 'extrude', { sketch: a.id, depth: 10 });
  return { part, ex };
};
const hole = (part, pt, props) => { const k = sketchOn(part, front, (s) => S.addPoint(s, pt[0], pt[1])); return P.addFeature(part, 'hole', { sketch: k.id, reverse: true, ...props }); };
const asImport = (r, name = 'x') => {
  const out = SE.stepExact(r, name, { segments: 64 });
  const fixed = MI.repairMesh(MI.meshFromStep(RD.readStep(new TextEncoder().encode(out.text))));
  const part = P.newPart('Imported');
  P.addFeature(part, 'import', { file: name + '.step', mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', report: fixed.report });
  return part;
};
const RB = await import(DEV + 'reblend.js');
const block = () => {
  const part = P.newPart('Block');
  const a = sketchOn(part, front, (s) => S.addRect(s, [0, 0], [60, 40]));
  P.addFeature(part, 'extrude', { sketch: a.id, depth: 20 });
  return part;
};
const upright = (part, x, y) => { const r = build(part); const e = r.edges.find((q) => q.type === 'line' && Math.abs(q.a[0] - x) < 1e-6 && Math.abs(q.b[0] - x) < 1e-6 && Math.abs(q.a[1] - y) < 1e-6 && Math.abs(q.b[1] - y) < 1e-6); return { faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) }; };
const CORNERS = [[0, 0], [60, 0], [60, 40], [0, 40]];
/** The block with its upright edges done as `spec` says: [['fillet', 3], ['chamfer', 2], …] per corner. */
const want = (spec) => {
  const part = block();
  const refs = CORNERS.map(([x, y]) => upright(part, x, y));
  const groups = new Map();
  spec.forEach(([k, v], i) => { const key = k + ' ' + v; if (!groups.has(key)) groups.set(key, { k, v, edges: [] }); groups.get(key).edges.push(refs[i]); });
  for (const { k, v, edges } of groups.values()) P.addFeature(part, k, k === 'fillet' ? { edges, r: v } : { edges, d: v });
  return build(part).stats.volume;
};
const R3 = [['fillet', 3], ['fillet', 3], ['fillet', 3], ['fillet', 3]];
const rounded = () => { const part = block(); P.addFeature(part, 'fillet', { edges: CORNERS.map(([x, y]) => upright(part, x, y)), r: 3 }); return part; };
const near01 = (a, b) => Math.abs(a - b) <= Math.abs(b) * 1e-3;
const roundAt = (r, x, y) => r.faces.reduce((best, f, i) => (f.type === 'cylinder' && (best < 0 || Math.hypot(f.at[0] - x, f.at[1] - y) < Math.hypot(r.faces[best].at[0] - x, r.faces[best].at[1] - y)) ? i : best), -1);
const ref = (r, i) => ({ name: r.faces[i].name, at: r.faces[i].at.map((v) => +v.toFixed(6)) });
const add = (part, faces, kind, size) => { const d = P.addFeature(part, 'reblend', { faces, kind, size }); const r = build(part); return { d, r, res: r.results.get(d.id) }; };
const spec = (i, k, v) => R3.map((x, j) => (j === i ? [k, v] : x));

section('An opened STEP block with 3 mm rounds');
const src = build(rounded());
const stepOf = () => asImport(src, 'block');
{
  const imp = stepOf(); let r = build(imp);
  ok(r.faces.filter((f) => f.type === 'cylinder').length === 4, 'four round faces after opening');
  const i = roundAt(r, 0, 0), found = RB.blendAt(r, i);
  ok(found.kind === 'fillet' && Math.abs(found.size - 3) < 1e-3, `the page's probe says fillet 3 (${JSON.stringify(found)})`);
  const flat = r.faces.findIndex((f) => f.type === 'plane');
  ok(r.faces.every((f, k) => f.type !== 'plane' || !RB.blendAt(r, k).kind), 'no flat face of the block is taken for a chamfer ' + flat);
  const side = r.edges.findIndex((e) => e.faces.includes(r.faces[i].name) && e.type === 'line');
  const beside = RB.blendBesideEdge(r, side);
  ok(beside?.face === i && beside.found.kind === 'fillet', 'a side edge of the round means that round face');
  const a = add(imp, [ref(r, i)], 'fillet', 6);
  ok(a.res.status === 'ok', `radius 6 builds (${a.res.message || ''})`);
  ok(near01(a.r.stats.volume, want(spec(0, 'fillet', 6))) && closed(a.r.mesh), `one corner 6: volume ${a.r.stats.volume.toFixed(3)} (built ${want(spec(0, 'fillet', 6)).toFixed(3)})`);
  ok(a.res.info.picks[0].was === 'fillet' && Math.abs(a.res.info.picks[0].size - 3) < 1e-3 && a.res.info.picks[0].now === 6, 'it reports fillet 3 → 6');
  r = a.r;
  const b = add(imp, [ref(r, roundAt(r, 60, 0))], 'chamfer', 2);
  const w2 = want([['fillet', 6], ['chamfer', 2], ['fillet', 3], ['fillet', 3]]);
  ok(b.res.status === 'ok' && near01(b.r.stats.volume, w2) && closed(b.r.mesh), `another corner a 2 mm chamfer: ${b.r.stats.volume.toFixed(3)} (built ${w2.toFixed(3)}) ${b.res.message || ''}`);
  const bevel = b.r.faces.findIndex((f) => f.name.includes('bevel')), fc = RB.blendAt(b.r, bevel);
  ok(fc.kind === 'chamfer' && Math.abs(fc.size - 2) < 1e-3, `the new chamfer is found as chamfer 2 (${JSON.stringify(fc)})`);
  b.d.size = 4; let e = build(imp);
  ok(e.results.get(b.d.id).status === 'ok' && near01(e.stats.volume, want([['fillet', 6], ['chamfer', 4], ['fillet', 3], ['fillet', 3]])), 'the size edited later to 4');
  const text = P.toJSON(imp), again = P.readPart(text), e2 = build(again);
  ok(JSON.parse(text).version === 198 && near(e2.stats.volume, e.stats.volume, 1e-6), 'saved and opened again: the same body');
}
{
  const imp = stepOf(), r = build(imp);
  const two = add(imp, [ref(r, roundAt(r, 60, 40)), ref(r, roundAt(r, 0, 40))], 'fillet', 1.5);
  const w = want([['fillet', 3], ['fillet', 3], ['fillet', 1.5], ['fillet', 1.5]]);
  ok(two.res.status === 'ok' && near01(two.r.stats.volume, w) && closed(two.r.mesh), `two at once to 1.5: ${two.r.stats.volume.toFixed(3)} (built ${w.toFixed(3)}) ${two.res.message || ''}`);
}
{
  // a chamfer on an opened file is found by its shape and can become a round
  const imp = asImport(build((() => { const p = block(); P.addFeature(p, 'chamfer', { edges: [upright(p, 0, 0)], d: 3 }); return p; })()), 'ch');
  const r = build(imp);
  const i = r.faces.findIndex((f, k) => f.type === 'plane' && RB.blendAt(r, k).kind === 'chamfer');
  ok(i >= 0 && Math.abs(RB.blendAt(r, i).size - 3) < 1e-3, `the opened chamfer is found: ${i >= 0 && JSON.stringify(RB.blendAt(r, i))}`);
  const a = add(imp, [ref(r, i)], 'fillet', 5);
  const p2 = block(); P.addFeature(p2, 'fillet', { edges: [upright(p2, 0, 0)], r: 5 });
  ok(a.res.status === 'ok' && near01(a.r.stats.volume, build(p2).stats.volume), `chamfer → fillet 5: ${a.r.stats.volume.toFixed(3)} ${a.res.message || ''}`);
}

section('A built part: one Fillet step over four edges');
{
  const part = rounded(), r = build(part), step = part.features.at(-1), before = JSON.stringify(step);
  const a = add(part, [ref(r, roundAt(r, 0, 0))], 'fillet', 1);
  const w = want(spec(0, 'fillet', 1));
  ok(a.res.status === 'ok' && near01(a.r.stats.volume, w) && closed(a.r.mesh), `one edge to 1: ${a.r.stats.volume.toFixed(3)} (built ${w.toFixed(3)}) ${a.res.message || ''}`);
  ok(JSON.stringify(step) === before, 'the Fillet step is unchanged');
  ok(a.r.faces.some((f) => f.name === a.d.id + '.blend:0'), 'the new round is a face of this step');
  const next = add(part, [ref(a.r, a.r.faces.findIndex((f) => f.name === a.d.id + '.blend:0'))], 'fillet', 2);
  ok(next.res.status === 'ok' && near01(next.r.stats.volume, want(spec(0, 'fillet', 2))), 'a later step can use that face: now 2');
}

section('Refusals: the step fails as a whole and nothing changes');
{
  const imp = stepOf(), r = build(imp), v = r.stats.volume;
  const big = add(imp, [ref(r, roundAt(r, 0, 0))], 'fillet', 50);
  ok(big.res.status === 'error' && near(big.r.stats.volume, v, 1e-6), `radius 50 refused: "${big.res.message}"`);
  big.d.size = 6; ok(build(imp).results.get(big.d.id).status === 'ok', 'a size that fits builds again');
  big.d.faces = [ref(r, r.faces.findIndex((f) => f.type === 'plane'))]; const fl = build(imp);
  ok(fl.results.get(big.d.id).status === 'error' && near(fl.stats.volume, v, 1e-6), `a flat face of the block refused: "${fl.results.get(big.d.id).message}"`);
}
{
  const file = path.join(REPO, 'fixtures/step/rounded.step');
  if (fs.existsSync(file)) {
    const fixed = MI.repairMesh(MI.meshFromStep(RD.readStep(new Uint8Array(fs.readFileSync(file)))));
    const part = P.newPart('R'); P.addFeature(part, 'import', { file: 'r.step', mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', report: fixed.report });
    const r0 = build(part), i = r0.faces.findIndex((f) => f.type === 'cylinder');
    const a = add(part, [ref(r0, i)], 'fillet', 1);
    ok(a.res.status === 'error' && near(a.r.stats.volume, r0.stats.volume, 1e-6), `a round meeting other rounds refused: "${a.res.message}"`);
  } else ok(false, 'fixtures/step/rounded.step missing');
}

section('File: tampered values');
{
  const part = rounded(), r = build(part);
  add(part, [ref(r, roundAt(r, 0, 0))], 'fillet', 1);
  const j = JSON.parse(P.toJSON(part));
  const tryOpen = (edit) => { const c = JSON.parse(JSON.stringify(j)); edit(c.features.at(-1)); try { P.readPart(JSON.stringify(c)); return ''; } catch (e) { return e.message; } };
  ok(/bad kind or size/.test(tryOpen((f) => { f.size = -1; })), 'a negative size is refused');
  ok(tryOpen((f) => { f.kind = 'bevel'; }).length > 0, 'an unknown kind is refused');
  ok(tryOpen((f) => { f.faces = [{ name: 'f99.zz' }]; }).length > 0, 'a face of a feature the file does not have is refused');
  ok(j.version === 198, `file version ${j.version}`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
