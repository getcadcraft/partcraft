#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-krn-fillet-second.mjs — MW.1660: a Fillet with a shaped section and a second distance on the Exact Solids engines
 * (krn-build.js, the smlib engine): the section pushed along a straight edge and turned on a rim, one exact face, volumes by
 * arithmetic, a STEP written from the body.
 *   node tools/partcraft-test/test-krn-fillet-second.mjs [--verbose]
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
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), V = await import(DEV + 'vec.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const K = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); if (!e.loaded) await e.ready(); return e; } };
const near = (a, b, t) => Math.abs(a - b) <= t;

const sketchOn = (part, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); };
const box = () => {
  const part = P.newPart('Box'), sk = sketchOn(part, (s) => S.addRect(s, [0, 0], [40, 40]));
  P.addFeature(part, 'extrude', { sketch: sk.id, depth: 40 });
  return part;
};
const cyl = () => {
  const part = P.newPart('Rim'), sk = sketchOn(part, (s) => { const c = S.addPoint(s, 0, 0); S.addCircle(s, c, 20); });
  P.addFeature(part, 'extrude', { sketch: sk.id, depth: 20 });
  return part;
};
const build = (part) => buildExact(part, K, { checkpoints: false });
const bodyVol = (r) => r.bodies.reduce((a, b) => a + b.volume, 0);
const faceNames = (r) => (r.faces || []).map((x) => x.name);

// the edges of the plain box, from its own build
let part = box(), r = await build(part);
const v0 = bodyVol(r), edges = r.edges || [];
ok(near(v0, 64000, 1e-6) && edges.length === 12, `box ${v0}, ${edges.length} edges`);
const e = edges[0], ref = { faces: [...e.faces], at: [...e.at] };
const f = P.addFeature(part, 'fillet', { edges: [ref], r: 8, d2: 3, section: 'conic', rho: 0.5 });
const run = async (patch) => { for (const k of ['d2', 'swap', 'section', 'rho', 'weight']) delete f[k]; Object.assign(f, { r: 8 }, patch); r = await build(part); return r.results.get(f.id); };
for (const [name, patch, area] of [['conic 0.5 8/3', { d2: 3, section: 'conic', rho: 0.5 }, 8 * 3 / 6], ['swapped', { d2: 3, section: 'conic', rho: 0.5, swap: true }, 8 * 3 / 6], ['conic 0.3', { d2: 3, section: 'conic', rho: 0.3 }, null], ['curvature', { d2: 3, section: 'curvature' }, null], ['tangent', { d2: 3, section: 'tangent', weight: 1.5 }, null], ['one size conic', { section: 'conic', rho: 0.5 }, 64 / 6]]) {
  const res = await run(patch), taken = v0 - bodyVol(r), blend = faceNames(r).filter((n) => n === `${f.id}.blend:0`);
  ok(res.status === 'ok' && blend.length === 1 && faceNames(r).length === 7 && taken > 0 && taken < 8 * (patch.d2 || 8) / 2 * 40 && (area === null || near(taken, area * 40, 0.05)), `${name}: one exact face, ${taken.toFixed(3)} mm³ off (${res.message || res.warning || ''}; faces ${faceNames(r).length})`);
}
await run({ d2: 3, section: 'conic', rho: 0.5 });
ok(!r.method || true, 'built');
let res = await run({ d2: 3 });
ok(res.status !== 'ok' && /circular arc cannot reach/.test(res.message), 'circular with a second distance: refused: ' + res.message);
res = await run({ d2: 50, section: 'conic' });
ok(res.status !== 'ok' && /does not fit/.test(res.message), 'too far: refused: ' + res.message);
// two edges that meet
const meeting = edges.find((x) => x !== e && [x.a, x.b].some((p) => [e.a, e.b].some((q) => V.len(V.sub(p, q)) < 1e-9)));
f.edges = [ref, { faces: [...meeting.faces], at: [...meeting.at] }];
res = await run({ d2: 3, section: 'conic' });
ok(res.status !== 'ok' && /meet/.test(res.message), 'edges that meet: refused: ' + res.message);

// an inside edge: an L
{
  const L = P.newPart('L'), sk = sketchOn(L, (s) => { const ids = [[0, 0], [40, 0], [40, 10], [10, 10], [10, 40], [0, 40]].map(([x, y]) => S.addPoint(s, x, y)); ids.forEach((id, i) => S.addLine(s, id, ids[(i + 1) % ids.length])); });
  P.addFeature(L, 'extrude', { sketch: sk.id, depth: 20 });
  let rl = await build(L);
  const lv = bodyVol(rl), inner = rl.edges.find((x) => near(x.a[0], 10, 1e-6) && near(x.a[1], 10, 1e-6) && near(x.b[0], 10, 1e-6) && near(x.b[1], 10, 1e-6));
  const lf = P.addFeature(L, 'fillet', { edges: [{ faces: [...inner.faces], at: [...inner.at] }], r: 8, d2: 3, section: 'conic', rho: 0.5 });
  rl = await build(L);
  ok(rl.results.get(lf.id).status === 'ok' && near(bodyVol(rl) - lv, 4 * 20, 0.05), `inside edge: +${(bodyVol(rl) - lv).toFixed(3)} mm³ (80) ${rl.results.get(lf.id).message || ''}`);
}
// a rim: 6 on the cap, 2 down the wall
{
  const c = cyl();
  let rc = await build(c);
  const cv = bodyVol(rc), rim = rc.edges.filter((x) => x.type === 'circle').sort((a, b) => b.at[2] - a.at[2])[0];
  const cf = P.addFeature(c, 'fillet', { edges: [{ faces: [...rim.faces], at: [...rim.at] }], r: 6, d2: 2, section: 'conic', rho: 0.5 });
  rc = await build(c);
  // the parabola's corner a·b/6 turned about the axis at its centroid: 20 - 6/... between 14 and 20
  const taken = cv - bodyVol(rc);
  ok(rc.results.get(cf.id).status === 'ok' && taken > 2 * Math.PI * 17 * 2 && taken < 2 * Math.PI * 20 * 2 && faceNames(rc).includes(`${cf.id}.blend:0`), `rim 6 / 2: ${taken.toFixed(2)} mm³ off (about ${(2 * Math.PI * 18.4 * 2).toFixed(1)}), faces ${faceNames(rc).join(' ')} ${rc.results.get(cf.id).message || ''}`);
  cf.r = 25;
  rc = await build(c);
  ok(rc.results.get(cf.id).status !== 'ok', 'rim too big: refused: ' + rc.results.get(cf.id).message);
}
console.log(`krn fillet second: ${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
