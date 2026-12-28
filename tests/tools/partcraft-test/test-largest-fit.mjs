#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-largest-fit.mjs — MW.1712: an oversized fillet or chamfer is refused with a code, the largest size that fits is found and
 * builds a true result, and a chamfer saved before the rule builds as it did. Mesh kernel (manifold in Node).
 *   node tools/partcraft-test/test-largest-fit.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const I18 = await import(DEV + 'i18n.js');
I18.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), B = await import(DEV + 'brep.js'), K = await import(DEV + 'kernel.js'), L = await import(DEV + 'largest-fit.js'), V = await import(DEV + 'vec.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
let bad = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;
const build = async (copy, upTo) => K.regenerate(copy, M, { checkpoints: false, upTo });
const regen = (p) => K.regenerate(p, M, { checkpoints: false });
/** A w x d rectangle on the top plane, extruded h. */
const block = (w = 60, d = 40, h = 20) => {
  const part = P.newPart('Block'), sk = S.newSketch(); S.addRect(sk, [0, 0], [w, d]);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, depth: h });
  return part;
};
const lineEdges = (r) => r.edges.filter((e) => e.type === 'line');
const len = (e) => V.len(V.sub(e.b, e.a));
const topLong = (r) => lineEdges(r).find((e) => near(len(e), 60) && near(e.a[1], 20) && near(e.b[1], 20));
const vertical = (r) => lineEdges(r).find((e) => near(Math.abs(e.b[1] - e.a[1]), 20));
const fit = async (part, f, extra = {}) => { const cur = regen(part); return L.largestThatFits({ part, featureId: f.id, build, current: cur, info: cur.results.get(f.id).info, ...extra }); };
const verify = async (part, f, values) => { const c = structuredClone(part); const g = c.features.find((x) => x.id === f.id); Object.assign(g, values); const r = regen(c); return L.builtTrue(c, g, r); };

// (a) a straight chamfer of 61 on a long top edge
for (const [mode, more] of [['equal', {}], ['two', { mode: 'two', d2: 30 }], ['angle', { mode: 'angle', angle: 30 }]]) {
  const part = block(), r0 = regen(part);
  const f = P.addFeature(part, 'chamfer', { edges: [B.edgeRef(topLong(r0))], d: 61, ...more });
  const r = regen(part), st = r.results.get(f.id);
  ok(st.status === 'error' && st.info?.code === 'chamfer_no_fit' && st.info.max > 0 && /only \d+ mm wide/.test(st.message), `(a/d) ${mode}: 61 refused: ${st.message} ${JSON.stringify(st.info)}`);
  const g = await fit(part, f);
  ok(g.values && g.trials <= 14 && await verify(part, f, g.values), `${mode}: largest ${JSON.stringify(g.values)} in ${g.trials} trial(s), builds true`);
  if (mode === 'equal') ok(near(g.value, 20), `equal: the largest is the 20 mm face: ${g.value}`);
  if (mode === 'two') ok(near(g.values.d / g.values.d2, 61 / 30, 1e-4), `two distances keep their ratio: ${g.values.d} / ${g.values.d2}`);
  ok(!(await verify(part, f, { d: g.value + 0.05 })), `${mode}: 0.05 mm more does not build`);
}
{ // opposite chamfers on one face share its width
  const part = block(60, 40, 60), r0 = regen(part);
  const tops = lineEdges(r0).filter((e) => near(len(e), 60) && near(e.a[1], 60) && near(e.b[1], 60));
  const f = P.addFeature(part, 'chamfer', { edges: tops.map(B.edgeRef), d: 25 });
  const st = regen(part).results.get(f.id);
  const g = await fit(part, f);
  ok(tops.length === 2 && st.status === 'error' && /on both edges/.test(st.message) && near(g.value, 20), `two chamfers sharing the 40 mm face: ${st.message} → ${g.value}`);
}
// (b) fillet 25 on the 20 mm vertical edge
{ const part = block(60, 40, 20), r0 = regen(part);
  const f = P.addFeature(part, 'fillet', { edges: [B.edgeRef(vertical(r0))], r: 45 });
  const st = regen(part).results.get(f.id);
  const g = await fit(part, f);
  ok(st.status === 'error' && st.info?.code === 'round_no_fit' && g.value === 40 && await verify(part, f, g.values), `(b) 45 on a corner of the 60 x 40 block refused, largest ${g.value} (${g.trials} trials)`); }
{ const part = block(60, 40, 20), r0 = regen(part);
  const f = P.addFeature(part, 'fillet', { edges: [B.edgeRef(topLong(r0))], r: 25 });
  const g = await fit(part, f);
  ok(g.value === 20 && await verify(part, f, g.values), `(b) 25 on a top edge: largest 20: ${g.value}`); }
{ const part = block(), r0 = regen(part);
  const f = P.addFeature(part, 'fillet', { edges: [B.edgeRef(vertical(r0))], by: 'width', w: 100, r: 1 });
  const g = await fit(part, f);
  ok(g.values?.w > 0 && await verify(part, f, g.values), `by width: the width is what changes: ${JSON.stringify(g.values)}, ${g.trials} trials`); }
// (c) a rim between a cylinder and a plate with a second rim sharing the room
{ const part = P.newPart('Boss'), sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 100]);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 });
  const sk2 = S.newSketch(); S.addCircle(sk2, [50, 50], 25);
  const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk2 }); P.addFeature(part, 'extrude', { sketch: s2.id, depth: 30, op: 'add' });
  const r0 = regen(part);
  const rims = r0.edges.filter((e) => e.type === 'circle').sort((a, b) => (a.at[1] - b.at[1]));
  const at10 = rims.find((e) => near(e.at[1], 10, 1e-3)), at30 = rims.find((e) => near(e.at[1], 30, 1e-3));
  ok(!!at10 && !!at30, `boss: two rims (${rims.map((e) => e.at[1].toFixed(1))})`);
  if (at10 && at30) {
    const f = P.addFeature(part, 'fillet', { edges: [at10, at30].map(B.edgeRef), r: 12 });
    const st = regen(part).results.get(f.id);
    const g = await fit(part, f);
    ok(st.status === 'error' && st.info?.code === 'rim_shared' && g.values && g.trials <= 14 && await verify(part, f, g.values), `(c) ${st.info?.code}: ${st.message} → ${JSON.stringify(g.values)} in ${g.trials} trials, ${g.ms} ms`);
  }
}
// (d) corner chamfer
{ const C = await import(DEV + 'corner-cut.js'); const part = block(), r0 = regen(part);
  const v = C.cornerPoints(r0.edges)[0];
  const f = P.addFeature(part, 'chamfer', { mode: 'corner', edges: [], corners: [C.cornerRef(v)], d: 50 });
  const st = regen(part).results.get(f.id), g = await fit(part, f);
  ok(st.status === 'error' && st.info?.code === 'chamfer_no_fit' && g.value === 20 && await verify(part, f, g.values), `(d) corner 50 refused, largest ${g.value}, ${g.trials} trials`); }
// (f) a part saved before the rule
{ const part = block(), r0 = regen(part);
  const f = P.addFeature(part, 'chamfer', { edges: [B.edgeRef(topLong(r0))], d: 41 });
  const old = JSON.parse(JSON.stringify(part)); delete old.features.at(-1).room; old.version = 3;
  const back = P.readPart(old), g = back.features.at(-1), r = regen(back).results.get(g.id);
  ok(g.asSaved && r.status === 'ok' && /built as before/.test(r.warning || ''), `(f) saved before the rule: ${r.status}: ${r.warning}`);
  const again = P.readPart(JSON.stringify(back));
  ok(regen(again).results.get(g.id).status === 'ok', '(f) saved again and reopened: still builds as before');
  g.d = 42;
  ok(regen(back).results.get(g.id).status === 'error', '(f) a changed size follows the rule');
  const fresh = P.readPart(JSON.stringify(part));
  ok(regen(fresh).results.get(f.id).status === 'error', '(f) a chamfer made under the rule stays refused after reopening'); }
// stop, nothing fits
{ const part = block(), r0 = regen(part);
  const f = P.addFeature(part, 'chamfer', { edges: [B.edgeRef(topLong(r0))], d: 61 });
  let n = 0; const s = await L.largestThatFits({ part, featureId: f.id, build, stopped: () => ++n > 0 });
  ok(s.reason === 'stopped' && s.trials === 0, 'stop is honoured');
  ok(part.features.at(-1).d === 61, 'the live part is not touched by the search'); }
// (e) Exact Solids: the same refusals, with codes, and the search on that engine
{ await import('./fixtures.mjs');
  const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
  const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js'), { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js'), { buildExact } = await import(DEV + 'krn-build.js');
  const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
  const { modulePath } = await import(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs'));
  const KK = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(modulePath).then((m) => m.default()) })); if (!e.loaded) await e.ready(); return e; } };
  const ex = async (copy, upTo) => buildExact(copy, KK, { checkpoints: false, upTo });
  const exactCase = async (label, make) => {
    const part = make.part, f = P.addFeature(part, make.type, { edges: make.edges, ...make.f });
    const cur = await ex(part), st = cur.results.get(f.id);
    ok(st.status === 'error' && L.SIZE_CODES.has(st.info?.code) && !cur.krn?.fallback, `(e) ${label}: refused on the exact engine (${st.status} ${st.info?.code}, fallback ${JSON.stringify(cur.krn?.fallback?.why || null)}): ${st.message}`);
    const g = await L.largestThatFits({ part, featureId: f.id, build: ex, current: cur, info: st.info });
    const c = structuredClone(part), h = c.features.find((x) => x.id === f.id); Object.assign(h, g.values || {});
    const after = await ex(c);
    ok(g.values && g.trials <= 14 && L.builtTrue(c, h, after) && !after.krn?.fallback, `(e) ${label}: largest ${JSON.stringify(g.values)} in ${g.trials} trial(s), ${g.ms} ms, exact`);
  };
  const r0 = regen(block());
  await exactCase('chamfer 61', { part: block(), type: 'chamfer', edges: [B.edgeRef(topLong(r0))], f: { d: 61 } });
  await exactCase('chamfer two distances', { part: block(), type: 'chamfer', edges: [B.edgeRef(topLong(r0))], f: { d: 61, mode: 'two', d2: 30 } });
  await exactCase('fillet 25 on a top edge', { part: block(), type: 'fillet', edges: [B.edgeRef(topLong(r0))], f: { r: 25 } });
  // MW.1766 on the exact engine: the two face features are handed to the mesh kernel there, a shell it refuses too
  const stepped = () => { const part = P.newPart('Step'), sk = S.newSketch(), pts = [[0, 0], [40, 0], [40, 10], [20, 10], [20, 20], [0, 20]]; for (let i = 0; i < pts.length; i++) S.addLine(sk, pts[i], pts[(i + 1) % pts.length]); const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, depth: 30 }); return part; };
  // as the app's worker does: a step the exact engine does not take builds the part on the mesh kernel, marked as a fallback
  const app = async (copy, upTo) => { try { return await ex(copy, upTo); } catch (e) { if (e.name !== 'Fallback' && !/krn fallback/.test(e.message)) throw e; return { ...K.regenerate(copy, M, { checkpoints: false, upTo }), krn: { fallback: { why: e.why } } }; } };
  const flatAt = (part, y) => regen(part).faces.find((x) => x.type === 'plane' && x.n?.[1] > 0.9 && Math.abs((x.at || x.o)[1] - y) < 1e-6);
  for (const [label, make, type, more] of [['shell 25', () => block(40, 30, 20), 'shell', (p) => ({ faces: [B.faceRef(flatAt(p, 20))], t: 25 })], ['offset face -15', stepped, 'offsetface', (p) => ({ faces: [B.faceRef(flatAt(p, 10))], distance: -15 })], ['move face -15', stepped, 'moveface', (p) => ({ faces: [B.faceRef(flatAt(p, 10))], dir: 'normal', distance: -15 })]]) {
    const part = make(), f = P.addFeature(part, type, more(part)), cur = await app(part), st = cur.results.get(f.id);
    ok(st.status === 'error' && L.SIZE_CODES.has(st.info?.code), `(1766 exact) ${label}: ${st.status} ${st.info?.code} ${JSON.stringify(cur.krn?.fallback?.why || null)}: ${st.message}`);
    const g = await L.largestThatFits({ part, featureId: f.id, build: app, current: cur, info: st.info });
    const c = structuredClone(part), h = c.features.find((x) => x.id === f.id); Object.assign(h, g.values || {});
    ok(g.values && L.builtTrue(c, h, await app(c)), `(1766 exact) ${label}: ${JSON.stringify(g.values || g.reason)} in ${g.trials} trial(s), ${g.ms} ms`);
    if (type === 'shell') ok(g.value > 14.7 && g.value < 15, `(1766 exact) the wall stays under half the 30 mm width: ${g.value}`);
  }
  // a chamfer saved before the rule, on the exact engine
  const old = block(), f = P.addFeature(old, 'chamfer', { edges: [B.edgeRef(topLong(r0))], d: 41 });
  delete f.room; f.asSaved = L.chamferSizes(f);
  const r = await ex(old);
  ok(r.results.get(f.id).status === 'ok' && /built as before/.test(r.results.get(f.id).warning || ''), `(e/f) exact, saved before the rule: ${r.results.get(f.id).status}: ${r.results.get(f.id).warning || r.results.get(f.id).message}`);
}
// MW.1766: Shell, Offset face and Move face offer a size that fits
{
  const step = () => {   // 40 x 20 x 30 with a 10 mm step in the right half
    const part = P.newPart('Step'), sk = S.newSketch(), pts = [[0, 0], [40, 0], [40, 10], [20, 10], [20, 20], [0, 20]];
    for (let i = 0; i < pts.length; i++) S.addLine(sk, pts[i], pts[(i + 1) % pts.length]);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth: 30 });
    return part;
  };
  const stepFace = (r) => r.faces.find((f) => f.type === 'plane' && f.n?.[1] > 0.9 && Math.abs((f.at || f.o)[1] - 10) < 1e-6);
  const topFace = (r) => r.faces.find((f) => f.type === 'plane' && f.n?.[1] > 0.9 && Math.abs((f.at || f.o)[1] - 20) < 1e-6);
  const run = async (label, make, type, extra, code, want) => {
    const part = make(), f = P.addFeature(part, type, extra(regen(part))), st = regen(part).results.get(f.id);
    ok(st.status === 'error' && st.info?.code === code, `(1766) ${label}: refused with ${st.info?.code}: ${st.message}`);
    const k = L.sizeKeys(f)[0], g = await fit(part, f);
    ok(g.values && g.trials <= 14 && want(g.value) && await verify(part, f, g.values), `(1766) ${label}: ${JSON.stringify(g.values || g.reason)} in ${g.trials} trials, ${g.ms} ms`);
    ok(part.features.at(-1)[k] === f[k], label + ': the live part is not touched');
  };
  await run('Shell 12 of a 40 x 20 x 30 box', () => block(40, 30, 20), 'shell', (r) => ({ faces: [B.faceRef(topFace(r))], t: 12 }), 'shell_no_fit', (v) => v > 9.7 && v < 10);
  await run('Offset face -15 of the step', step, 'offsetface', (r) => ({ faces: [B.faceRef(stepFace(r))], distance: -15 }), 'offset_no_fit', (v) => v < -9.7 && v > -10);
  await run('Move face -15 out of the face', step, 'moveface', (r) => ({ faces: [B.faceRef(stepFace(r))], dir: 'normal', distance: -15 }), 'move_no_fit', (v) => v < -9.7 && v > -10);
  await run('Move face -15 along Y', step, 'moveface', (r) => ({ faces: [B.faceRef(stepFace(r))], dir: 'y', distance: -15 }), 'move_no_fit', (v) => v < -9.7 && v > -10);
  { // By X, Y, Z says nothing new, and a refusal that is not about size has no code
    const part = step(), f = P.addFeature(part, 'moveface', { faces: [B.faceRef(stepFace(regen(part)))], dir: { v: [0, -15, 0] }, distance: 1 }), st = regen(part).results.get(f.id);
    ok(st.status === 'error' && !st.info?.code && !L.sizeKeys(f).length, `(1766) By X, Y, Z: no code, no search: ${st.message}`);
    const part2 = step(), g = P.addFeature(part2, 'shell', { faces: [], t: 2 });
    ok(!regen(part2).results.get(g.id).info?.code, '(1766) a shell with no face picked has no code');
  }
}
console.log(bad ? `FAILED ${bad}` : 'all ok');
process.exit(bad ? 1 : 0);
