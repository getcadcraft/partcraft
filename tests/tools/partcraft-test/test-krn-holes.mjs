#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// module: node
/**
 * test-krn-holes.mjs — 2026-12-22 (s-3208, s-3214, s-3232): small holes and pins stay exact in Exact Solids (krn-build.js, in Node).
 * A plain extrude; through holes of 13 diameters in a 40 × 30 × 10 box, drawn three ways (a ring in the profile, an extruded cut, a Hole
 * feature); pins of 8 diameters 10 long. Every one must be built exact, with no fallback, at the hand volume.
 *   node tools/partcraft-test/test-krn-holes.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (n) => console.log('\n== ' + n);
await import('./fixtures.mjs');
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const { stepOfBuild } = await import(DEV + 'krn-step.js');
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { throw new Error('smlib is not used by these parts'); } };

const top = { kind: 'base', name: 'top' };
const xb = async (part) => { try { return await buildExact(part, K, { checkpoints: false }); } catch (e) { if (e && e.why) return { krn: { fallback: { feature: e.feature, why: e.why, vars: e.vars } }, bodies: [], results: new Map() }; throw e; } };
const check = async (part, want, label) => {
  const r = await xb(part), v = r.bodies[0]?.volume;
  ok(!r.krn.fallback && r.krn.method === 'exact' && r.bodies.length === 1 && Math.abs(v - want) <= 1e-9 * want, `${label}: ${JSON.stringify(r.krn.fallback || r.krn.method)} volume ${v} vs ${want}`);
};
const rect = () => { const sk = S.newSketch(); S.addRect(sk, [-20, -15], [20, 15]); return sk; };
const circle = (r, at = [0, 0]) => { const sk = S.newSketch(); S.addCircle(sk, at, r); return sk; };
const extrude = (part, sk, depth, more = {}, plane = top) => { const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...more }); };

section('a plain extrude');
{ const p = P.newPart('Plain'); extrude(p, rect(), 10); await check(p, 12000, '40 × 30 × 10'); }

const HOLES = [0.3, 0.5, 0.6, 1, 1.3, 1.4, 1.5, 1.6, 1.7, 2, 3, 5, 10];
for (const d of HOLES) {
  section('hole ' + d);
  const want = 12000 - Math.PI * d * d / 4 * 10;
  { const p = P.newPart('Ring'); const sk = rect(); S.addCircle(sk, [0, 0], d / 2); extrude(p, sk, 10); await check(p, want, `ring ${d}`); }
  { const p = P.newPart('Cut'); const b = extrude(p, rect(), 10); extrude(p, circle(d / 2), 10, { op: 'cut' }, { kind: 'face', feature: b.id, face: 'end' }); await check(p, want, `cut ${d}`); }
  { const p = P.newPart('Hole'); const b = extrude(p, rect(), 10); const sk = S.newSketch(); S.addPoint(sk, 0, 0); const s = P.addFeature(p, 'sketch', { plane: { kind: 'face', feature: b.id, face: 'end' }, sketch: sk }); P.addFeature(p, 'hole', { sketch: s.id, d, through: true }); await check(p, want, `Hole ${d}`); }
}
for (const d of [0.5, 1, 1.5, 1.6, 2, 3, 5, 10]) {
  section('pin ' + d);
  const p = P.newPart('Pin'); extrude(p, circle(d / 2), 10);
  await check(p, Math.PI * d * d / 4 * 10, `pin ${d} × 10`);
}
section('STEP out and in again (s-3208: a drilled box must come back exact)');
for (const d of [0.3, 1.5, 10]) {
  const p = P.newPart('Box'), sk = rect(); S.addCircle(sk, [0, 0], d / 2); extrude(p, sk, 10);
  const st = await stepOfBuild(K, await buildExact(p, K, { mesh: false }), { name: 'Box' }), doc = N.step.readStep(st.text), so = N.solid.solids(doc);
  const m = so.length === 1 ? N.solid.measureAny(doc, so[0].id) : null, want = 12000 - Math.PI * d * d / 4 * 10;
  ok(st.ok && m?.method === 'exact' && Math.abs(m.volume - want) <= 1e-9 * want, `STEP ${d}: ${so.length} solid, ${m?.method} ${m?.volume} vs ${want}`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
