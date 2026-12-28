#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-thread-find.mjs — 0.16 MW.1427: Find threads and Make plain. Parts made by our own Thread feature (modelled), written as
 * exact STEP and as a mesh (STL), opened again as import features, then searched and made plain.
 *   node tools/partcraft-test/test-thread-find.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const F = await import(path.join(HERE, 'fixtures.mjs'));
const P = await import(DEV + 'part.js'), K = await import(DEV + 'kernel.js'), S = await import(DEV + 'sketch.js');
const MI = await import(DEV + 'meshimport.js'), TF = await import(DEV + 'thread-find.js');
const SE = await import(DEV + 'step-exact.js'), RD = await import(DEV + 'step/read.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
let pass = 0, fail = 0;
const verbose = process.argv.includes('--verbose');
const ok = (c, m) => { if (c) pass++; else fail++; if (!c || verbose) console.log((c ? '  ok   ' : '  FAIL ') + m); };
// MW.1754: an Rp bore and a G bore of one size are the same shape: G is named, Rp is left out
{ const n = TF.nameThread({ kind: 'inside', flank: 27.5, taper: 0, pitch: 25.4 / 14, major: 20.955 }); ok(n?.form === 'g' && n.size === 'G 1/2', `an Rp 1/2 bore is named G 1/2 (${n?.size})`); }
const build = (part) => K.regenerate(part, M, { checkpoints: false });
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',') || ['cases', 'none', 'twelve', 'plain'];
const why = (r) => [...r.results].filter(([, x]) => x.status !== 'ok' || x.warning).map(([k, x]) => `${k}: ${x.message || x.warning}`).join('; ');

/** A disc of radius R (with a bore of radius `bore`), `h` high, standing on the top plane; `at` its center. */
function rod(part, R, h, { bore = 0, at = [0, 0], op = null, base = null } = {}) {
  const sk = S.newSketch(); S.addCircle(sk, at, R); if (bore) S.addCircle(sk, at, bore);
  const s = P.addFeature(part, 'sketch', { plane: base ? { kind: 'face', feature: base.id, face: 'end' } : { kind: 'base', name: 'top' }, sketch: sk });
  return P.addFeature(part, 'extrude', { sketch: s.id, depth: h, ...(op ? { op } : {}) });
}
function threadOn(part, r, props, pick = (list) => list[0]) {
  const faces = build(part).faces.filter((f) => f.type === 'cylinder' && Math.abs(f.r - r) < 1e-3);
  const face = pick(faces);
  return P.addFeature(part, 'thread', { faces: [{ name: face.name, at: face.at }], modelled: true, ...props });
}
function bolt(props = { size: 'M8' }, r = 4, h = 20) { const p = P.newPart('Bolt'); rod(p, r, h); const th = threadOn(p, r, props); return { part: p, th }; }
function nut(props = { size: 'M8' }, bore = 3.3235, h = 8) { const p = P.newPart('Nut'); rod(p, 7, h, { bore }); const th = threadOn(p, bore, props); return { part: p, th }; }

/** The part opened again from our own STEP or mesh (STL) file. */
function opened(src, how) {
  const r = build(src);
  let fixed;
  if (how === 'step') fixed = MI.repairMesh(MI.meshFromStep(RD.readStep(new TextEncoder().encode(SE.stepExact(r, 'p', { segments: 64 }).text))));
  else fixed = MI.repairMesh({ positions: Float32Array.from(r.mesh.positions), indices: Uint32Array.from(r.mesh.indices) });
  const part = P.newPart('Opened');
  const imp = P.addFeature(part, 'import', { file: 'p.' + how, mesh: MI.encodeMesh(fixed), units: 'mm', up: how === 'step' ? 'z' : 'y', op: 'add', report: fixed.report });
  return { part, imp, src: r };
}
const find = (part) => { const r = build(part); return { r, ...TF.findThreads(r.mesh, r.faces) }; };
const show = (x) => `${x.kind} ${x.form || '-'} ${x.size || '-'} maj ${x.major.toFixed(3)} min ${x.minor.toFixed(3)} P ${x.pitch.toFixed(4)} x${x.starts} ${x.hand} L ${x.length.toFixed(2)} taper ${x.taper.toFixed(4)} flank ${x.flank.toFixed(1)} ${x.sure} ${x.why} pt ${x.perTurn}`;

const CASES = [
  ['M8 bolt', () => bolt({ size: 'M8' }, 4, 12), { kind: 'outside', size: 'M8', hand: 'right', starts: 1, length: 12 }],
  ['M8 nut', () => nut(), { kind: 'inside', size: 'M8', hand: 'right', starts: 1, length: 8 }],
  ['M8 left-hand bolt', () => bolt({ size: 'M8', hand: 'left' }, 4, 12), { kind: 'outside', size: 'M8', hand: 'left', starts: 1, length: 12 }],
  ['Tr16x4 two starts', () => bolt({ form: 'tr', size: 'Tr16x4', starts: 2 }, 8, 30), { kind: 'outside', form: 'tr', size: 'Tr16x4', hand: 'right', starts: 2, length: 30 }],
  ['R 1/2 taper pipe', () => bolt({ form: 'r', size: 'R 1/2' }, 10.4775, 16), { kind: 'outside', form: 'r', size: 'R 1/2', hand: 'right', starts: 1, length: 16, taper: true }],
];

for (const [name, make, want] of only.includes('cases') ? CASES : CASES.filter((c) => only.includes(c[0]))) {
  const t0 = performance.now();
  const src = make(), r = build(src.part);
  ok(r.results.get(src.th.id).status === 'ok', `${name}: the source builds ${why(r)}`);
  for (const how of ['step', 'stl']) {
    let got;
    try { got = find(opened(src.part, how).part); } catch (e) { ok(false, `${name} ${how}: ${e.stack}`); continue; }
    const t = got.threads[0];
    ok(got.threads.length === 1, `${name} ${how}: one thread (${got.threads.length}, left out ${got.out.map((x) => x.why)})${t ? ': ' + got.threads.map(show).join(' | ') : ''}`);
    if (!t) continue;
    ok(t.kind === want.kind && t.size === want.size && t.hand === want.hand && t.starts === want.starts && Math.abs(t.length - want.length) < t.pitch && (!want.form || t.form === want.form) && (!!want.taper === (t.taper !== 0)),
      `${name} ${how}: ${show(t)}`);
    if (verbose) console.log('  time ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s');
  }
}

// ---- no thread: ring grooves, a knurled knob, a coil spring
if (only.includes('none')) {
  const rings = P.newPart('Rings');
  let top = rod(rings, 8, 5);
  for (const [r, h] of [[6.5, 3], [8, 5], [6.5, 3], [8, 5], [6.5, 3], [8, 5]]) top = rod(rings, r, h, { base: top });
  const knurl = P.newPart('Knob'); rod(knurl, 12, 14);
  const knFace = build(knurl).faces.find((f) => f.type === 'cylinder');
  P.addFeature(knurl, 'knurl', { faces: [{ name: knFace.name, at: knFace.at }], pattern: 'diamond' });
  const spring = P.newPart('Spring'); P.addFeature(spring, 'coil', {});
  for (const [name, part] of [['ring grooves', rings], ['knurled knob', knurl], ['coil spring', spring]]) {
    const r = build(part);
    ok(r.mesh?.indices.length > 0 && [...r.results.values()].every((x) => x.status === 'ok'), `${name}: the source builds ${why(r)}`);
    for (const how of ['step', 'stl']) {
      try {
        const got = find(opened(part, how).part);
        ok(got.threads.length === 0 && got.out.length >= 1, `${name} ${how}: no thread, left out: ${got.out.map((x) => x.why)} ${got.threads.map(show).join(' | ')}`);
      } catch (e) { ok(false, `${name} ${how}: ${e.message}`); }
    }
  }
}

// ---- twelve threads
if (only.includes('twelve')) {
  const p = P.newPart('Twelve'); const b = F.blockSketch(80, 60);
  const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b.sk });
  const e1 = P.addFeature(p, 'extrude', { sketch: s1.id, depth: 10 });
  const sk = S.newSketch(); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) S.addPoint(sk, 10 + 20 * i, 10 + 20 * j);
  const s2 = P.addFeature(p, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: sk });
  P.addFeature(p, 'hole', { sketch: s2.id, kind: 'tapped', d: 8, size: 'M8', threadDepth: null, through: true, csinkD: 12, csinkAngle: 90, modelled: true });
  const o = opened(p, 'stl');
  const r = build(o.part), t0 = performance.now(), got = TF.findThreads(r.mesh, r.faces), ms = performance.now() - t0;
  ok(got.threads.length === 12 && got.threads.every((t) => t.size === 'M8' && t.kind === 'inside'), `twelve threads: ${got.threads.length} in ${ms.toFixed(0)} ms, ${r.mesh.indices.length / 3} triangles, sizes ${[...new Set(got.threads.map((t) => t.size))]} ${[...new Set(got.threads.map((t) => t.kind + t.sure + t.why))]}`);
  console.log(`  note twelve threads: ${ms.toFixed(0)} ms, ${r.mesh.indices.length / 3} triangles (Node, this server)`);
}

// ---- lane B: make plain, with the thread note
if (only.includes('plain')) {
  const PT = await import(DEV + 'plain-thread.js'), ET = await import(DEV + 'export-threads.js');
  const apply = (part, row) => {
    const pl = P.addFeature(part, 'plainthread', PT.plainFromRow(row));
    const note = PT.noteFromRow(row, pl.id);
    const th = note ? P.addFeature(part, 'thread', note) : null;
    return { pl, th };
  };
  const cyl = (d, len) => Math.PI * d * d / 4 * len;
  for (const [name, make, size] of [['M8 bolt', () => bolt({ size: 'M8' }, 4, 12), 'M8'], ['M8 nut', () => nut(), 'M8'], ['R 1/2', () => bolt({ form: 'r', size: 'R 1/2' }, 10.4775, 16), 'R 1/2']]) {
    const src = make();
    const o = opened(src.part, 'step'), before = find(o.part), t = before.threads[0];
    if (!t) { ok(false, `${name}: not found`); continue; }
    const { pl, th } = apply(o.part, t), after = build(o.part);
    ok([...after.results.values()].every((x) => x.status === 'ok'), `${name}: builds ${why(after)}`);
    const tri0 = before.r.mesh.indices.length / 3, tri1 = after.mesh.indices.length / 3, list = after.threads.get(th.id)?.list || [];
    ok(tri1 < 0.2 * tri0, `${name}: triangles ${tri0} -> ${tri1}`);
    ok(list.length === 1 && list[0].name.startsWith(name.startsWith('R') ? 'R 1/2' : 'M8') && !list[0].modelled && Math.abs(list[0].depth - t.length) < 0.01, `${name}: thread note ${JSON.stringify(list.map((x) => [x.name, x.depth, x.external, x.hand]))}`);
    if (name === 'M8 bolt') {
      const v = after.stats.volume, f = after.faces.filter((x) => x.type === 'cylinder');
      ok(f.length >= 1 && f.every((x) => Math.abs(x.r - 4) < 1e-6) && v > cyl(6.647, 12) && v < cyl(8, 12) + 0.01, `bolt: shank diameter ${f.map((x) => 2 * x.r)}, volume ${v.toFixed(2)} between ${cyl(6.647, 12).toFixed(1)} and ${cyl(8, 12).toFixed(1)}`);
      const cut = await ET.buildThreaded({ part: o.part, regen: after, clearance: 0.1, build });
      ok(cut.cut === 1 && !cut.refused.length && cut.regen.mesh.indices.length / 3 > 4 * tri1, `bolt: export cuts the thread again (${cut.regen.mesh.indices.length / 3} triangles)`);
      const text = P.toJSON(o.part), again = P.readPart(JSON.parse(text)), r2 = build(again);
      ok(Math.abs(r2.stats.volume - v) < 1e-6 && again.features.length === 3, 'bolt: saved and opened again the same');
      pl.suppressed = true;
      ok(build(o.part).results.get(th.id).status !== 'ok', 'bolt: with the step suppressed the note has no face, and says so');
    }
    if (name === 'M8 nut') {
      const f = after.faces.filter((x) => x.type === 'cylinder' && x.r < 5);
      ok(f.length >= 1 && f.every((x) => Math.abs(2 * x.r - 6.8) < 0.01), `nut: tap drill hole ${f.map((x) => 2 * x.r)}`);
    }
    if (name === 'R 1/2') ok(after.faces.some((x) => x.type === 'cone' && x.name === pl.id + '.plain'), `taper: a cone face ${after.faces.map((x) => x.type)}`);
  }
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
