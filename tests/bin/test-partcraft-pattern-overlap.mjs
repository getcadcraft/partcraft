#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-pattern-overlap.mjs — Exact Solids: a copy that is clear of the part's one body but runs into (or touches) another
 * copy of the same step is one body with it, not a second body lying through it. A 10 mm box patterned 9 mm apart, 3 times, is one
 * body of 2,800 mm3 (it was two bodies and 2,900). Linear, circular and path patterns and a mirror, and a boss patterned with its
 * hole (a copy of a cut is cut, never a body). Volumes are hand arithmetic; the circular ring is checked against the mesh kernel,
 * which unions everything.
 *   node bin/test-partcraft-pattern-overlap.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = pathToFileURL(path.join(ROOT, 'public_html/assets/apps/partcraft/dev/')).href;
let passed = 0, failed = 0;
const ok = (c, what) => { if (c) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what); } };
await import(pathToFileURL(path.join(ROOT, 'tools/partcraft-test/fixtures.mjs')).href);
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), SH = await import(DEV + 'shape.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const { regenerate } = await import(DEV + 'kernel.js');
const M = await (await import(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)).default(); M.setup();
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { throw new Error('smlib is not used by these parts'); } };
const top = { kind: 'base', name: 'top' }, front = { kind: 'base', name: 'front' };

/** A part that is one ready-shape box, 10 mm each way. */
const cube = () => { const part = P.newPart('Cube'); const box = P.addFeature(part, 'shape', { ...SH.SHAPE_DEFAULTS.shape('box'), kind: 'box', plane: top, length: 10, width: 10, height: 10 }); return { part, box }; };
const sketchOn = (part, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane: front, sketch: sk }); };
/** The box [x0, x1] × [0, 10], `depth` deep, added to a part. */
const block = (part, x0, x1 = x0 + 10, depth = 10) => P.addFeature(part, 'extrude', { sketch: sketchOn(part, (sk) => S.addRect(sk, [x0, 0], [x1, 10])).id, depth });
/** A hole 4 mm across and 10 deep into such a box, at x. */
const hole = (part, x) => P.addFeature(part, 'extrude', { sketch: sketchOn(part, (sk) => S.addCircle(sk, [x, 5], 2)).id, depth: 10, op: 'cut', reverse: true });
const check = async (part, bodies, volume, label) => {
  let r;
  try { r = await buildExact(part, K, { checkpoints: false }); } catch (e) { if (!e?.why) throw e; ok(false, `${label}: left the exact kernel (${e.why})`); return; }
  const v = r.bodies.reduce((n, b) => n + b.volume, 0), bad = [...r.results.values()].filter((x) => x.status !== 'ok').map((x) => x.message).join('; ');
  ok(!bad && r.krn.method === 'exact' && r.bodies.length === bodies && Math.abs(v - volume) <= 1e-8 * volume, `${label}: ${r.bodies.length} bodies, ${v.toFixed(3)} mm3; expected ${bodies} and ${volume} ${bad}`);
};
const linear = async (more, bodies, volume, label) => {
  const { part, box } = cube();
  P.addFeature(part, 'lpattern', { seeds: [box.id], dir: { kind: 'world', axis: 'x' }, ...more });
  await check(part, bodies, volume, `linear pattern, ${label}`);
};

await linear({ count: 2, spacing: 9 }, 1, 1900, 'spacing 9, count 2');
await linear({ count: 3, spacing: 9 }, 1, 2800, 'spacing 9, count 3');
await linear({ count: 6, spacing: 9 }, 1, 5500, 'spacing 9, count 6');
await linear({ count: 3, spacing: 10 }, 1, 3000, 'faces touching, count 3');
await linear({ count: 3, spacing: 20 }, 3, 3000, 'copies clear of each other stay bodies of their own');
await linear({ count: 3, spacing: 9, both: true }, 1, 4600, 'both sides');
await linear({ count: 3, spacing: 9, count2: 3, dir2: { kind: 'world', axis: 'z' }, spacing2: 9 }, 1, 28 * 28 * 10, 'two directions');
await linear({ count: 4, spacing: 9, skip: [1] }, 2, 2900, 'copy 1 skipped: copies 2 and 3 are one body, clear of the box');

{ // 12 boxes round an axis 15 mm off the box: each runs into the next
  const { part, box } = cube();
  P.addFeature(part, 'cpattern', { seeds: [box.id], axis: { kind: 'fixed', o: [15, 0, 0], d: [0, 1, 0] }, count: 12, angle: 360 });
  const mesh = regenerate(part, M).stats;
  ok(mesh.bodies === 1, `circular pattern, mesh kernel: one ring (${mesh.bodies})`);
  await check(part, 1, +mesh.volume.toFixed(6), 'circular pattern');
}
{ // blocks at x 0..10 and 8..18 mirrored about x = 17: the far image is clear of the body but runs into the near one
  const part = P.newPart('Mirrored'), a = block(part, 0), b = block(part, 8);
  P.addFeature(part, 'mirror', { seeds: [a.id, b.id], plane: { kind: 'fixed', o: [17, 0, 0], n: [1, 0, 0] } });
  await check(part, 1, 3400, 'mirror of two features');
}
{ // along a straight line, 9 mm from copy to copy
  const part = P.newPart('Path'), a = block(part, 0);
  const line = sketchOn(part, (sk) => S.addLine(sk, [0, 0], [100, 0]));
  P.addFeature(part, 'pathpattern', { seeds: [a.id], path: [{ sketch: line.id }], count: 3, spacing: 'distance', d: 9, orient: 'fixed' });
  await check(part, 1, 2800, 'path pattern');
}

// a box with a hole in it, patterned as two features: every copy has its hole
for (const [spacing, bodies, width, label] of [[30, 3, 30, 'clear copies'], [10, 1, 30, 'copies face to face'], [9, 1, 28, 'copies overlapping']]) {
  const part = P.newPart('Holed'), a = block(part, 0), h = hole(part, 5);
  P.addFeature(part, 'lpattern', { seeds: [a.id, h.id], dir: { kind: 'world', axis: 'x' }, count: 3, spacing });
  await check(part, bodies, +(100 * width - 120 * Math.PI).toFixed(6), `box and hole, ${label}`);
}
{ // a 40 mm bar with a hole near its end; the hole's copy lands past the end, on nothing
  const part = P.newPart('Past the end'); block(part, 0, 40);
  const a = block(part, 0, 10, 15), h = hole(part, 35);
  P.addFeature(part, 'lpattern', { seeds: [a.id, h.id], dir: { kind: 'world', axis: 'x' }, count: 2, spacing: 10 });
  await check(part, 1, +(5000 - 40 * Math.PI).toFixed(6), 'a hole copy that reaches nothing is no body');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
