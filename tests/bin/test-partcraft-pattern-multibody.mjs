#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-pattern-multibody.mjs — Exact Solids: a pattern or mirror of an added feature and a cut, in a part that has two or
 * more bodies already. Each copy adds or cuts as its own feature does: the copy of a boss's hole is a hole (it was added as
 * material, so the copies had none), and with the cut listed first the boss's copy is added once (it was added to every body).
 * Volumes are hand arithmetic, body by body; the mesh kernel is built beside each part (its circles are facets, hence 0.5%).
 *   node bin/test-partcraft-pattern-multibody.mjs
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
const { regenerate } = await import(DEV + 'kernel.js');
const M = await (await import(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)).default(); M.setup();
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { throw new Error('smlib is not used by these parts'); } };
const front = { kind: 'base', name: 'front' };

const sketchOn = (part, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane: front, sketch: sk }); };
/** The box [x0, x1] × [0, 10], `depth` deep, added to a part. */
const block = (part, x0, x1 = x0 + 10, depth = 10) => P.addFeature(part, 'extrude', { sketch: sketchOn(part, (sk) => S.addRect(sk, [x0, 0], [x1, 10])).id, depth });
/** A hole 4 mm across and `depth` deep into such a box, at x. */
const hole = (part, x, depth = 10) => P.addFeature(part, 'extrude', { sketch: sketchOn(part, (sk) => S.addCircle(sk, [x, 5], 2)).id, depth, op: 'cut', reverse: true });
const H = 40 * Math.PI;   // what such a hole takes from 10 mm
const sum = (L) => L.reduce((a, v) => a + v, 0);
/** The part is exact, every step is ok, and the bodies have these volumes (in any order). */
const check = async (part, volumes, label) => {
  const mesh = regenerate(part, M).stats;
  ok(Math.abs(mesh.volume - sum(volumes)) <= 5e-3 * sum(volumes), `${label}, mesh kernel: ${mesh.volume.toFixed(1)} mm3; expected about ${sum(volumes).toFixed(1)}`);
  let r;
  try { r = await buildExact(part, K, { checkpoints: false }); } catch (e) { if (!e?.why) throw e; ok(false, `${label}: left the exact kernel (${e.why})`); return; }
  const got = r.bodies.map((b) => b.volume).sort((a, b) => a - b), want = [...volumes].sort((a, b) => a - b), bad = [...r.results.values()].filter((x) => x.status !== 'ok').map((x) => x.message).join('; ');
  ok(!bad && r.krn.method === 'exact' && got.length === want.length && got.every((v, i) => Math.abs(v - want[i]) <= 1e-8 * want[i]),
    `${label}: ${got.map((v) => v.toFixed(3)).join(' + ')} mm3; expected ${want.map((v) => v.toFixed(3)).join(' + ')} ${bad}`);
};
const along = (part, seeds, count, spacing) => P.addFeature(part, 'lpattern', { seeds: seeds.map((s) => s.id), dir: { kind: 'world', axis: 'x' }, count, spacing });

// a box with a hole in it, and a second box far off: the box and its hole patterned as two features
for (const [spacing, copies, label] of [[30, [1000 - H, 1000 - H, 1000 - H], 'clear copies'], [10, [3000 - 3 * H], 'copies face to face'], [9, [2800 - 3 * H], 'copies overlapping']]) {
  const part = P.newPart('Holed'), a = block(part, 0), h = hole(part, 5);
  block(part, 200);
  along(part, [a, h], 3, spacing);
  await check(part, [...copies, 1000], `box and hole, ${label}`);
}
{ // a plate with a boss and a hole through both, a second body far off: the copies of the boss join the plate, each with its hole
  const part = P.newPart('Bossed'); block(part, 0, 50);
  block(part, 100);
  const a = block(part, 0, 10, 15), h = hole(part, 5, 15);
  along(part, [a, h], 3, 20);
  await check(part, [5000 + 3 * (500 - 1.5 * H), 1000], 'boss and hole on a plate');
}
{ // the cut listed first: a hole in the plate and a boss beside it, patterned together; the boss's copy is added once
  const part = P.newPart('Cut first'); block(part, 0, 50);
  block(part, 100);
  const h = hole(part, 15), a = block(part, 0, 10, 15);
  along(part, [h, a], 2, 20);
  await check(part, [5000 + 2 * (500 - H), 1000], 'a hole, then a boss beside it');
}
{ // a hole copy goes through every body it reaches: the second body lies across the place of the copy
  const part = P.newPart('Both cut'), a = block(part, 0), h = hole(part, 5, 30);
  P.addFeature(part, 'extrude', { sketch: P.addFeature(part, 'sketch', { plane: { kind: 'fixed', o: [0, 0, 20], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }, sketch: (() => { const sk = S.newSketch(); S.addRect(sk, [30, 0], [40, 10]); return sk; })() }).id, depth: 5 });
  along(part, [a, h], 2, 30);
  await check(part, [1000 - H, 1000 - H, 500 - H / 2], 'a hole copy through two bodies');
}
{ // a mirror of the box and its hole
  const part = P.newPart('Mirrored'), a = block(part, 0), h = hole(part, 5);
  block(part, 200);
  P.addFeature(part, 'mirror', { seeds: [a.id, h.id], plane: { kind: 'fixed', o: [20, 0, 0], n: [1, 0, 0] } });
  await check(part, [1000 - H, 1000 - H, 1000], 'mirror of box and hole');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
