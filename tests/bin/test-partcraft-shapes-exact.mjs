#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-shapes-exact.mjs — 2026-12-22 (s-3215): the ready shapes Box, Cylinder, Cone, Sphere and Torus are built exact when they
 * are the first thing in a part (whatever Operation says) and when they are added to or cut from a part, at the hand volume.
 *   node bin/test-partcraft-shapes-exact.mjs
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
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { throw new Error('smlib is not used by these parts'); } };
const PI = Math.PI, top = { kind: 'base', name: 'top' };
const DIMS = {
  box: [{ length: 40, width: 30, height: 10 }, 12000],
  cylinder: [{ diameter: 20, height: 10 }, PI * 100 * 10],
  sphere: [{ diameter: 20 }, 4 / 3 * PI * 1000],
  cone: [{ diameter: 20, diameter2: 10, height: 15 }, PI * 15 / 3 * (100 + 50 + 25)],
  torus: [{ diameter: 30, diameter2: 8 }, 2 * PI * PI * 15 * 16],
};
const shape = (part, kind, more) => P.addFeature(part, 'shape', { ...SH.SHAPE_DEFAULTS.shape(kind), kind, plane: top, ...DIMS[kind][0], ...more });
const build = async (part) => { try { return await buildExact(part, K, { checkpoints: false }); } catch (e) { if (e && e.why) return { krn: { fallback: { feature: e.feature, why: e.why } }, bodies: [] }; throw e; } };
const check = async (part, want, label) => {
  const r = await build(part), v = r.bodies.reduce((n, b) => n + b.volume, 0);
  ok(!r.krn.fallback && r.krn.method === 'exact' && Math.abs(v - want) <= 1e-9 * want, `${label}: ${JSON.stringify(r.krn.fallback || r.krn.method)} ${v} vs ${want}`);
};
for (const kind of Object.keys(DIMS)) for (const op of ['add', 'new']) { const p = P.newPart(kind); shape(p, kind, { op }); await check(p, DIMS[kind][1], `${kind} alone, ${op}`); }
const plate = () => { const p = P.newPart('Plate'), sk = S.newSketch(); S.addRect(sk, [-40, -30], [40, 30]); const s = P.addFeature(p, 'sketch', { plane: top, sketch: sk }); P.addFeature(p, 'extrude', { sketch: s.id, depth: 10 }); return p; };
const onTop = (p) => ({ kind: 'face', feature: p.features[1].id, face: 'end' });
{ const p = plate(); shape(p, 'cylinder', { op: 'add', plane: onTop(p) }); await check(p, 48000 + PI * 1000, 'a cylinder added on a plate'); }
{ const p = plate(); shape(p, 'cylinder', { op: 'cut', plane: onTop(p) }); await check(p, 48000 - PI * 1000, 'a cylinder cut into a plate'); }
{ const p = plate(); shape(p, 'box', { op: 'add', plane: onTop(p), length: 20, width: 10, height: 5 }); await check(p, 49000, 'a box added on a plate'); }
{ const p = plate(); shape(p, 'box', { op: 'cut', plane: onTop(p), length: 20, width: 10, height: 5 }); await check(p, 47000, 'a box cut into a plate'); }
{ const p = plate(); shape(p, 'cone', { op: 'add', plane: onTop(p) }); await check(p, 48000 + DIMS.cone[1], 'a cone added on a plate'); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
