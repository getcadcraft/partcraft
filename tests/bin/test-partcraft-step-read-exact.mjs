#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-step-read-exact.mjs — 2026-12-22 (s-3233): STEP read with exact surfaces. An assembly's solids stand where the file places
 * them (as the triangle reader has them), an edge written as a TRIMMED_CURVE keeps its exact model,
 * and a drilled box written by PartCraft comes back exact (the round trip is in tools/partcraft-test/test-krn-holes.mjs).
 *   node bin/test-partcraft-step-read-exact.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/')).href;
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what); } };
await import(pathToFileURL(path.join(ROOT, 'tools/partcraft-test/fixtures.mjs')).href);
const N = await import(DEV + 'nurbs/index.js'), R = await import(DEV + 'step/read.js'), X = await import(DEV + 'convert/exact.js');
const STEEL = 'tools/shell-test/fixtures-steel-files/step/';
const read = (f) => new Uint8Array(fs.readFileSync(path.join(ROOT, f)));
const exact = (bytes) => X.exactFromEngine({ name: 'a.step', size: bytes.length, bytes: async () => bytes });
const box = (list) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const P of list) for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); }
  return [...lo, ...hi];
};
const shape = (doc, b) => N.solid.sew(N.solid.facesOf(doc, b.id), { brep: N.solid.topologyOf(doc, b.id) }).positions;

console.log('assemblies: every placed solid, where the file has it');
for (const f of ['fixtures/step/assembly.step', STEEL + 'assembly.stp', STEEL + 'assembly_two_level.stp', STEEL + 'mapped_items.stp']) {
  const tri = R.readStep(read(f)), r = await exact(read(f)), so = N.solid.solids(r.doc);
  const a = box(tri.solids.map((s) => s.positions)), b = box(so.map((s) => shape(r.doc, s)));
  ok(so.length === tri.solids.length, `${f}: ${so.length} exact solids, ${tri.solids.length} placed`);
  ok(a.every((v, i) => Math.abs(v - b[i]) < 0.1), `${f}: the same box ${b.map((v) => v.toFixed(1)).join(' ')}`);
  ok(so.every((s) => !N.solid.exactWhy(r.doc, s.id)), `${f}: every one exact`);
}

console.log('an edge under a TRIMMED_CURVE');
{
  const r = await exact(read(STEEL + 'plate_rounded_trimmed.stp')), so = N.solid.solids(r.doc);
  ok(so.length === 1 && !!N.solid.topologyOf(r.doc, so[0].id), 'TRIMMED_CURVE edges: the plate has an exact model');
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
