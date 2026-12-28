#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-krn-smlib-second.mjs — Exact Solids: what the NURBS kernel refuses or crashes on is built a second time on the smlib engine
 * (krn-build.js buildExact), with smlib's own extrude and revolve (nativeSmlib): volumes by arithmetic, the faces keep the
 * topology's names.
 *   node tools/partcraft-test/test-krn-smlib-second.mjs [--verbose]
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { failN++; console.log('  FAIL ' + m); } };

await import('./fixtures.mjs');
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); if (!e.loaded) await e.ready(); return e; } };

const top = { kind: 'base', name: 'top' };
const sketch = (p, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(p, 'sketch', { plane: top, sketch: s }); };
const extrude = (p, draw, depth, more = {}) => P.addFeature(p, 'extrude', { sketch: sketch(p, draw).id, depth, ...more });
const CASES = [
  // 2026-12-26 (s-3329): cc-nurbs builds solids that touch without crossing itself now (lib/nurbs/exact.js: a touch cuts nothing), so
  // the three touching cases no longer reach smlib: they are built exactly by the first kernel ('nurbs'), with the step's warning on a cut
  ['a cylinder cut inscribed in a square', (p) => { extrude(p, (s) => S.addRect(s, [0, 0], [20, 20]), 10); extrude(p, (s) => S.addCircle(s, [10, 10], 10), 10, { op: 'cut', reverse: true }); }, 4000 - 1000 * Math.PI, 'nurbs'],   // four corners that touch along lines: one body whose walls have no thickness there, said on the step
  ['a boss that touches the block’s side', (p) => { extrude(p, (s) => S.addRect(s, [0, 0], [20, 20]), 10); extrude(p, (s) => S.addCircle(s, [10, 5], 5), 15); }, 4000 + 125 * Math.PI, 'nurbs'],
  ['two blocks overlapping by a sliver', (p) => { extrude(p, (s) => S.addRect(s, [0, 0], [10, 10]), 10); extrude(p, (s) => S.addRect(s, [9.999999, 0], [20, 10]), 10); }, 2000],
  ['a slot tangent to a disc, half deep', (p) => { extrude(p, (s) => S.addCircle(s, [0, 0], 10), 10); extrude(p, (s) => S.addCircle(s, [5, 0], 5), 5, { op: 'cut', reverse: true }); }, 875 * Math.PI, 'nurbs'],
];
for (const [label, make, want, engine = 'smlib'] of CASES) {
  const part = P.newPart('Second'); make(part);
  let r;
  try { r = await buildExact(part, K, { checkpoints: false }); } catch (e) {
    // smlib cannot make it either (pieces that only touch): the first kernel's own reason is kept, and the history is not tried there again
    ok(want === null && e.why === 'tangent' && !!K.smlibLost, `${label}: ${e.why || e.code || e.message}`); continue;
  }
  if (want === null) { ok(false, `${label}: expected the refusal, built on ${r.krn.engine}`); continue; }
  const v = r.bodies.reduce((a, b) => a + b.volume, 0), names = (r.faces || []).map((f) => f.name);
  ok(!r.krn.fallback && r.krn.engine === engine && [...r.results.values()].every((x) => x.status === 'ok'), `${label}: built on the ${engine} engine (${r.krn.engine})`);
  if (engine === 'nurbs' && /cut|slot/.test(label)) ok([...r.results.values()].some((x) => /no thickness/.test(x.warning || '')), `${label}: the step says the wall has no thickness where they touch`);
  ok(Math.abs(v - want) <= 1e-6 * want, `${label}: volume ${v} against ${want}`);
  ok(names.length > 0 && names.every((n) => /^f\d+\./.test(n)), `${label}: every face keeps a feature's name (${names.join(' ')})`);
}
console.log(`krn smlib second try: ${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
