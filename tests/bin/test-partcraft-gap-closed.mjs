#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-gap-closed.mjs — Exact Solids: two solids a hair apart are joined into one by the engine's tolerance, and the
 * feature that added the second one says so. Nothing else is said: not for solids that touch, overlap or stay apart, and the solids
 * themselves are as before. Volumes are hand arithmetic.
 *   node bin/test-partcraft-gap-closed.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/')).href;
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what); } };
await import(pathToFileURL(path.join(ROOT, 'tools/partcraft-test/fixtures.mjs')).href);
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { throw new Error('smlib is not used by these parts'); } };
const front = { kind: 'base', name: 'front' };

/** The box [x0, x0 + 50] × [0, 50], 30 deep, added to a part (`more` goes to the extrude). */
const block = (part, x0, more = {}) => {
  const sk = S.newSketch(); S.addRect(sk, [x0, 0], [x0 + 50, 50]);
  return P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: front, sketch: sk }).id, depth: 30, ...more });
};
const build = async (part) => buildExact(part, K, { checkpoints: false });
const said = (r, f) => r.results.get(f.id)?.warning || '';
const volume = (r) => r.bodies.reduce((n, b) => n + b.volume, 0);
const close = (v, want) => Math.abs(v - want) <= 1e-8 * want;

{ // the fault: a gap of 1e-7 mm is closed without a word
  const part = P.newPart('Gap'), a = block(part, 0), b = block(part, 50 + 1e-7), r = await build(part);
  ok(r.krn.method === 'exact' && r.bodies.length === 1 && close(volume(r), 150000), `a gap of 1e-7 mm: one body of 150,000 mm3, as before (${r.bodies.length}, ${volume(r)})`);
  ok(said(r, b) === 'Joined across a gap of 1e-7 mm: solids this close count as touching.', `a gap of 1e-7 mm is said on the feature that was added: ${JSON.stringify(said(r, b))}`);
  ok(said(r, a) === '', 'the first block says nothing');
}
{ // the same with the second block on the other side
  const part = P.newPart('Other'); block(part, 0); const b = block(part, -50 - 1e-7), r = await build(part);
  ok(r.bodies.length === 1 && said(r, b).startsWith('Joined across a gap of 1e-7 mm'), `a gap on the low side is said too: ${JSON.stringify(said(r, b))}`);
}
{ // in a part of several bodies: the block added joins the body it is a hair from
  const part = P.newPart('Several'); block(part, 200); block(part, 0, { op: 'new' }); const c = block(part, 50 + 1e-7), r = await build(part);
  ok(r.bodies.length === 2 && close(volume(r), 225000), `several bodies: two bodies of 225,000 mm3 (${r.bodies.length}, ${volume(r)})`);
  ok(said(r, c).startsWith('Joined across a gap of 1e-7 mm'), `several bodies: said on the block that joined: ${JSON.stringify(said(r, c))}`);
}
for (const [x, bodies, what] of [[50, 1, 'faces that touch'], [40, 1, 'blocks that overlap'], [50 + 1e-4, 2, 'blocks 0.0001 mm apart'], [80, 2, 'blocks well apart']]) {
  const part = P.newPart('Quiet'); block(part, 0); const b = block(part, x), r = await build(part);
  ok(r.bodies.length === bodies && said(r, b) === '', `${what}: ${r.bodies.length} of ${bodies} bodies and nothing said ${JSON.stringify(said(r, b))}`);
}
// the engine's tolerance grows with the size of the parts: large blocks close wider gaps, and those are said too
for (const [s, gap, shown] of [[1000, 2e-6, '0.000002'], [5000, 1e-5, '0.00001']]) {
  const part = P.newPart('Large'), slab = (x0) => { const sk = S.newSketch(); S.addRect(sk, [x0, 0], [x0 + s, s]); return P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: front, sketch: sk }).id, depth: s * 0.6 }); };
  slab(0); const b = slab(s + gap), r = await build(part);
  ok(r.bodies.length === 1 && said(r, b) === `Joined across a gap of ${shown} mm: solids this close count as touching.`, `${s} mm blocks ${shown} mm apart: joined and said (${r.bodies.length}, ${JSON.stringify(said(r, b))})`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
