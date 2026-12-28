#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-build-step.mjs — 0.16 MW.1349: the engines report each step as they start it (kernel.js and krn-build.js `step`), so Stop can
 * name it. One report per built step, in history order, none for a step past the rollback bar.
 *   node tools/partcraft-test/test-build-step.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
await import('./fixtures.mjs');
const S = await import(DEV + 'sketch.js');
const P = await import(DEV + 'part.js');
const K = await import(DEV + 'kernel.js');
const N = await import(DEV + 'nurbs/index.js');
const KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { buildExact, clearCheckpoints } = await import(DEV + 'krn-build.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m); };

const part = P.newPart('Steps');
const s = S.newSketch(); S.addRect(s, [0, 0], [40, 30]);
const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s });
P.addFeature(part, 'extrude', { sketch: sk.id, depth: 10 });
P.addFeature(part, 'extrude', { sketch: sk.id, depth: 20 });
const ids = part.features.map((f) => f.id);
const want = (k) => JSON.stringify(ids.slice(0, k).map((id, i) => [id, i + 1, k]));
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
for (const [name, build] of [['mesh kernel', (o) => K.regenerate(part, M, { ...o, checkpoints: false })], ['Exact Solids engine', async (o) => { clearCheckpoints(); return buildExact(part, { N, reg }, { ...o, checkpoints: false }); }]]) {
  for (const upTo of [null, 2]) {
    const got = [];
    await build({ step: (id, n, count) => got.push([id, n, count]), ...(upTo ? { upTo } : {}) });
    ok(JSON.stringify(got) === want(upTo || ids.length), `${name}: every built step, in order${upTo ? ', up to step ' + upTo : ''} (${got.length})`);
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
