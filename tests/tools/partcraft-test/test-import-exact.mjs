#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// module: node
/**
 * test-import-exact.mjs — FX.1391: a STEP file's analytic solids become an exact part body (import-topo.js → the 'import' feature →
 * krn-build.js), take a further exact step, survive a save, and are dropped when the triangles are replaced.
 *   node tools/partcraft-test/test-import-exact.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = pathToFileURL(path.resolve(HERE, '../../public_html/assets/apps/partcraft/dev') + '/').href;
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x === undefined ? '' : ' — ' + JSON.stringify(x))); } };
await import('./fixtures.mjs');
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), MI = await import(DEV + 'meshimport.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const { stepTopos } = await import(DEV + 'import-topo.js');
const { readStep } = await import(DEV + 'step/read.js');
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { throw new Error('smlib is not used by these parts'); } };
const build = async (part) => { try { return await buildExact(part, K, { checkpoints: false }); } catch (e) { if (e && e.why) return { krn: { fallback: { why: e.why, vars: e.vars } }, bodies: [] }; throw e; } };
const top = { kind: 'base', name: 'top' };

/** What the Import STEP dialog puts on a part. */
const imported = (file, more = {}) => {
  const text = fs.readFileSync(path.join(HERE, 'fixtures', file), 'utf8');
  const fixed = MI.repairMesh(MI.meshFromStep(readStep(new TextEncoder().encode(text))));
  const mesh = MI.encodeMesh(fixed), topo = stepTopos(text, fixed.positions);
  const part = P.newPart('Imported');
  P.addFeature(part, 'import', { file, mesh, ...(topo ? { topo, topoKey: P.meshKey(mesh) } : {}), units: 'mm', up: 'z', op: 'add', ...more });
  return { part, topo, mesh };
};

console.log('a box with a hole from a STEP file');
const a = imported('block-hole.step');
ok(!!a.topo, 'the file gives exact solids');
const r = await build(a.part), body = r.bodies[0];
ok(!r.krn.fallback && r.krn.method === 'exact' && r.bodies.length === 1, 'built exact', r.krn.fallback || r.krn.method);
const meshBox = (f) => { const p = MI.decodeMesh(f).positions, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p[i]); hi[i % 3] = Math.max(hi[i % 3], p[i]); } return { lo, hi }; };
const mb = meshBox(a.mesh), size = mb.hi.map((v, k) => v - mb.lo[k]);
ok(body && body.volume > 0 && body.volume <= size[0] * size[1] * size[2], 'it has a volume inside its box', body?.volume);

console.log('a further step on it');
const v0 = body?.volume;
{
  const sk = S.newSketch(); S.addRect(sk, [mb.lo[0] - 1, -(mb.hi[1] + 1)], [mb.lo[0] + size[0] / 4, -(mb.lo[1] - 1)]);
  const s = P.addFeature(a.part, 'sketch', { plane: top, sketch: sk });
  P.addFeature(a.part, 'extrude', { sketch: s.id, op: 'cut', through: true, depth: 1000, reverse: true });
  const r2 = await build(a.part), v1 = r2.bodies[0]?.volume;
  ok(!r2.krn.fallback && r2.krn.method === 'exact', 'a cut through the imported body stays exact', r2.krn.fallback || r2.krn.method);
  ok(v1 > 0 && v1 < v0, 'and takes material off', [v0, v1]);
  a.part.features.splice(1);
}

console.log('saved and opened again');
const save = (p) => P.readPart(JSON.stringify(P.writePart ? P.writePart(p) : p));
const back = save(a.part);
const fb = back.features[0];
ok(Array.isArray(fb.topo) && fb.topoKey === P.meshKey(fb.mesh), 'the exact solids are kept in the file');
const r3 = await build(back);
ok(!r3.krn.fallback && Math.abs(r3.bodies[0].volume - v0) < 1e-9 * v0, 'the same body', r3.krn.fallback || r3.bodies[0]?.volume);

console.log('units, and triangles that were replaced');
const i = imported('block-hole.step', { units: 'cm' });
const r4 = await build(i.part);
ok(!r4.krn.fallback && Math.abs(r4.bodies[0].volume - 1000 * v0) < 1e-6 * v0 * 1000, 'read as centimeters it is 1000 times the volume', r4.krn.fallback || r4.bodies[0]?.volume);
const c = imported('block-hole.step');
c.part.features[0].topoKey = 'other';
const r5 = await build(c.part);
ok(!!r5.krn.fallback, 'exact solids of other triangles are not used', r5.krn);
ok(!save(c.part).features[0].topo, 'and are not kept by a save');
ok(stepTopos(fs.readFileSync(path.join(HERE, 'fixtures/block-hole.step'), 'utf8'), Float64Array.from([0, 0, 0, 1, 1, 1])) === null, 'solids placed elsewhere than the triangles are refused');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
