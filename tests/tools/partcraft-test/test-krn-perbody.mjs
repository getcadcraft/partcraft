#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// module: node
/**
 * test-krn-perbody.mjs — 2026-12-22 (s-3216): a step the exact kernel cannot build takes only its own body to the mesh kernel; a whole
 * exact part is not turned to triangles when the person said no (part.meshOk false); a cut that removes nothing warns on both kernels.
 *   node tools/partcraft-test/test-krn-perbody.mjs [--verbose]
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (n) => console.log('\n== ' + n);
await import('./fixtures.mjs');
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), MK = await import(DEV + 'kernel.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { buildExact, Fallback } = await import(DEV + 'krn-build.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const K = { N, reg, async smlib() { throw new Error('smlib is not used by these parts'); } };
const mesher = async () => (p) => MK.regenerate(p, M, { checkpoints: false });

const top = { kind: 'base', name: 'top' };
const rect = (a = [-20, -15], b = [20, 15]) => { const sk = S.newSketch(); S.addRect(sk, a, b); return sk; };
const circle = (r, at = [0, 0]) => { const sk = S.newSketch(); S.addCircle(sk, at, r); return sk; };
const extrude = (part, sk, depth, more = {}, plane = top) => { const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...more }); };
const build = async (part, opts = {}) => { try { return await buildExact(part, K, { checkpoints: false, mesher, ...opts }); } catch (e) { if (e instanceof Fallback) return { krn: { fallback: { feature: e.feature, why: e.why } }, bodies: [], results: new Map() }; throw e; } };
const onTop = (f) => ({ kind: 'face', feature: f.id, face: 'end' });
const pinFace = (part, id) => MK.regenerate({ ...part, features: part.features.map((x) => (x.op === 'new' ? { ...x, op: 'add' } : x)) }, M, { checkpoints: false }).faces.find((f) => f.type === 'cylinder' && f.name.startsWith(id + '.')).name;

section('a thread on one body of two: that body goes to the mesh kernel, the other stays exact');
{
  const p = P.newPart('Two'); const slab = extrude(p, rect(), 10);
  const pin = extrude(p, circle(5, [60, 0]), 20, { op: 'new' });
  const th = P.addFeature(p, 'thread', { faces: [{ name: pinFace(p, pin.id) }] });
  const r = await build(p), fb = r.krn.fallback;
  ok(fb?.partial === true && fb.feature === th.id && fb.exact === 1 && fb.bodies.length === 1, 'partial fallback: ' + JSON.stringify(fb));
  ok(r.bodies.length === 2, 'two bodies: ' + r.bodies.map((b) => b.id + ' ' + b.volume).join(', '));
  const box = r.bodies.find((b) => Math.abs(b.volume - 12000) <= 1e-6);
  ok(!!box, 'the box is exact at 12000');
  ok(r.results.get(th.id)?.status === 'ok' && r.stats?.method === 'approximate' && r.faces.length > 6 && r.faceBody.length === r.faces.length, 'thread built, faces of both bodies listed');
  ok(Math.max(...r.mesh.triFace) === r.faces.length - 1 && r.mesh.positions.length > 0, 'one display mesh');
  // a cut on the exact body after it is still exact there
  const cut = extrude(p, circle(3), 10, { op: 'cut' }, onTop(slab)), r2 = await build(p);
  ok(r2.krn.fallback?.partial === true && r2.results.get(cut.id)?.status === 'ok' && !r2.results.get(cut.id).warning && r2.bodies.some((b) => Math.abs(b.volume - (12000 - Math.PI * 90)) <= 1e-6), 'a later cut: ' + JSON.stringify([r2.krn.fallback, r2.results.get(cut.id), r2.bodies.map((b) => b.volume)]));
}

section('a ready shape the exact kernel does not build, standing clear of the plate: the plate stays exact');
{
  const p = P.newPart('Shape'); extrude(p, rect(), 10);
  const sh = P.addFeature(p, 'shape', { kind: 'wedge', op: 'add', at: [80, 0], angle: 0, reverse: false, plane: top });
  const r = await build(p);
  ok(r.krn.fallback?.partial && r.krn.fallback.feature === sh.id && r.bodies.length === 2 && r.bodies.some((b) => Math.abs(b.volume - 12000) <= 1e-6), 'new body: ' + JSON.stringify([r.krn.fallback, r.results.get(sh.id), r.bodies.map((b) => b.volume)]));
}

section('one body only: the whole part, as before; kept exact when the person said no');
{
  const p = P.newPart('One'); const b = extrude(p, circle(5), 20);
  const th = P.addFeature(p, 'thread', { faces: [{ name: pinFace(p, b.id) }] });
  const r = await build(p);
  ok(r.krn.fallback && !r.krn.fallback.partial && r.krn.fallback.feature === th.id, 'meshOk absent: whole fallback (old files unchanged)');
  p.meshOk = false;
  const r2 = await build(p), want = Math.PI * 25 * 20;
  ok(!r2.krn.fallback && r2.krn.method === 'exact' && r2.krn.held?.[0]?.feature === th.id && r2.results.get(th.id)?.status === 'skipped' && Math.abs(r2.stats.volume - want) <= 1e-6, 'meshOk false: thread left out, exact: ' + JSON.stringify([r2.krn, r2.stats?.volume]));
  const back = P.readPart(P.toJSON(p));
  ok(back.meshOk === false, 'the answer is saved with the part');
  p.meshOk = true;
  ok((await build(p)).krn.fallback?.feature === th.id, 'meshOk true: the mesh kernel');
  delete p.meshOk;
  ok(!('meshOk' in P.readPart(P.toJSON(p))), 'no key when never asked');
}

section('a cut that removes nothing warns (exact and mesh)');
{
  const mk = (more) => { const p = P.newPart('Miss'); const b = extrude(p, rect(), 10); const f = extrude(p, circle(3, [200, 0]), 10, { op: 'cut', ...more }, onTop(b)); return { p, f }; };
  for (const [more, label] of [[{}, 'blind'], [{ end: 'through' }, 'through all']]) {
    const { p, f } = mk(more);
    const a = (await build(p)).results.get(f.id), b = MK.regenerate(p, M, { checkpoints: false }).results.get(f.id);
    ok(/removes nothing|nothing to cut/.test(a?.warning || a?.message || ''), `exact ${label}: ${JSON.stringify(a)}`);
    ok(/removes nothing|nothing to cut/.test(b?.warning || b?.message || ''), `mesh ${label}: ${JSON.stringify(b)}`);
  }
  const p = P.newPart('Hit'); const slab = extrude(p, rect(), 10); const f = extrude(p, circle(3), 10, { op: 'cut' }, onTop(slab));
  const a = (await build(p)).results.get(f.id), b = MK.regenerate(p, M, { checkpoints: false }).results.get(f.id);
  ok(!a.warning && !b.warning, 'a cut that hits has no warning: ' + JSON.stringify([a, b]));
  const again = extrude(p, circle(3), 10, { op: 'cut' }, onTop(slab));
  ok(/removes nothing/.test((await build(p)).results.get(again.id).warning || '') && /removes nothing/.test(MK.regenerate(p, M, { checkpoints: false }).results.get(again.id).warning || ''), 'the same cut again warns');
}
section('MW.1494: Offset face, Move face and Merge faces with faces on three bodies');
{
  const B = await import(DEV + 'brep.js');
  const make = () => {
    const p = P.newPart('Three'); const a = extrude(p, rect([0, 0], [40, 30]), 20);
    const b = extrude(p, rect([60, 0], [90, 20]), 10, { op: 'new' }), c = extrude(p, rect([110, 0], [130, 20]), 15, { op: 'new' });
    return { p, ex: [a, b, c] };
  };
  const facesOf = (p) => MK.regenerate({ ...p, features: p.features.map((x) => (x.op === 'new' ? { ...x, op: 'add' } : x)) }, M, { checkpoints: false }).faces;
  const vols = (r) => r.bodies.map((b) => Math.round(b.volume)).sort((x, y) => y - x);
  for (const [what, step, want] of [
    ['Move face', (tops) => ({ type: 'moveface', o: { faces: tops, dir: 'y', distance: 5 } }), [30000, 9000, 8000]],
    ['Offset face', (tops) => ({ type: 'offsetface', o: { faces: tops, distance: 5 } }), [30000, 9000, 8000]],
    ['Turn', (tops) => ({ type: 'moveface', o: { faces: tops, turn: { axis: 'x', angle: 5 } } }), null],
  ]) {
    const { p, ex } = make(), F = facesOf(p), tops = ex.map((e) => B.faceRef(F.find((f) => f.name === `${e.id}.end`)));
    const s = step(tops), mf = P.addFeature(p, s.type, s.o);
    // alone it leaves nothing exact, so the whole part goes to the default kernel; a later New body keeps it in Exact Solids
    const d = extrude(p, rect([150, 0], [160, 10]), 10, { op: 'new' });
    const r = await build(p);
    ok(r.results.get(mf.id)?.status === 'ok' && r.results.get(d.id)?.status === 'ok' && r.bodies.length === 4, `${what}: ${JSON.stringify([r.krn.fallback, r.results.get(mf.id), r.results.get(d.id)?.status, r.bodies.length])}`);
    if (want) ok(JSON.stringify(vols(r).filter((v) => v !== 1000)) === JSON.stringify(want), `${what} volumes: ${vols(r)}`);
    else ok(r.results.get(mf.id)?.info?.turnedFaces?.bodies?.length === 3, 'Turn says three bodies');
    if (what === 'Move face') {
      mf.distance = -12; const r2 = await build(p);
      ok(r2.results.get(mf.id)?.status === 'error' && /on the body/.test(r2.results.get(mf.id).message), 'a refusal names face and body: ' + r2.results.get(mf.id)?.message);
      mf.distance = 5;
      const again = P.addFeature(p, 'offsetface', { faces: tops, distance: 1 }), r3 = await build(p);
      ok(r3.results.get(again.id)?.status === 'ok' && r3.bodies.length === 4, 'a second step over the same bodies: ' + JSON.stringify([r3.krn.fallback, r3.results.get(again.id), r3.bodies.length]));
    }
  }
}

section('MW.1494: Merge faces on two bodies with seams');
{
  const p = P.newPart('Seams'); extrude(p, rect([0, 0], [40, 30]), 20); extrude(p, rect([40, 0], [50, 30]), 20);
  extrude(p, rect([70, 0], [90, 30]), 10, { op: 'new' }); extrude(p, rect([90, 0], [100, 30]), 10);
  const before = await build(p);
  const mg = P.addFeature(p, 'mergefaces', { faces: [], all: true }), d = extrude(p, rect([150, 0], [160, 10]), 10, { op: 'new' });
  const r = await build(p), info = r.results.get(mg.id)?.info?.mergedFaces;
  ok(before.bodies.length === 2 && r.results.get(mg.id)?.status === 'ok' && r.results.get(d.id)?.status === 'ok' && r.bodies.length === 3 && info?.groups > 0, 'merge all: ' + JSON.stringify([before.bodies.length, r.krn.fallback, r.results.get(mg.id), r.bodies.map((b) => b.volume)]));
}

section('MW.1625: three bodies wrapped round one axis together, each staying a body');
{
  const { triangleColors } = await import(DEV + 'face-colors.js');
  const p = P.newPart('Wrap');
  const plate = extrude(p, rect([-60, -20], [60, 20]), 2);
  const sk = S.newSketch(); S.addRect(sk, [-40, -5], [-32, 5]); S.addRect(sk, [10, -5], [18, 5]);
  const sg = P.addFeature(p, 'sketch', { plane: onTop(plate), sketch: sk });
  const letters = P.addFeature(p, 'extrude', { sketch: sg.id, depth: 1.5, op: 'new' });
  const strip = extrude(p, rect([-60, 25], [60, 30]), 25, { op: 'new' });
  const flat = await build(p), ids = flat.bodies.map((b) => b.id);
  ok(ids.length >= 3 && !flat.krn.fallback, 'flat part: ' + ids.join(','));
  p.bodyInfo = { [plate.id]: { name: 'Plate' }, [strip.id]: { name: 'Frame strip' } };
  p.faceColors = [{ name: flat.faces.find((f) => f.name.startsWith(plate.id + '.') && f.at[1] > 1.9).name, at: flat.faces.find((f) => f.name.startsWith(plate.id + '.') && f.at[1] > 1.9).at, color: '#f2f2f0' }];
  p.featureColors = { [letters.id]: '#c62828' };
  const plain = JSON.parse(P.toJSON(p)).version;
  const d = P.addFeature(p, 'deform', { kind: 'bend', dir: { kind: 'world', axis: 'x' }, lo: 0, hi: 120, by: 'radius', radius: 40, amount: 0, turn: -90, symmetric: false, bodies: ids });
  const r = await build(p), res = r.results.get(d.id);
  ok(res?.status === 'ok' && r.bodies.length === ids.length && ids.every((id) => r.bodies.some((b) => b.id === id)), 'all stay bodies with their ids: ' + JSON.stringify([res, r.krn.fallback, r.bodies.map((b) => b.id)]));
  ok(r.faceBody.length === r.faces.length && r.solids.length === 0, 'a result of mesh bodies only');
  const P3 = r.mesh.positions, I = r.mesh.indices, radiusOf = (v) => Math.hypot(P3[v * 3] - -60, P3[v * 3 + 1] - 40);
  const radii = (id) => { let lo = Infinity, hi = -Infinity; for (let t = 0; t < r.mesh.triFace.length; t++) if (r.faceBody[r.mesh.triFace[t]] === id) for (let k = 0; k < 3; k++) { const v = radiusOf(I[t * 3 + k]); lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; };
  const near = (a, b) => Math.abs(a - b) < 2e-3;
  ok(near(radii(plate.id)[1], 40) && near(radii(plate.id)[0], 38), 'plate between radius 38 and 40: ' + radii(plate.id));
  ok(near(radii(letters.id)[1], 38) && near(radii(letters.id)[0], 36.5), 'letters sit on the plate, 1.5 high: ' + radii(letters.id));
  // no gap and nothing sunk in: the two solids share no volume, and their touching faces lie on the same flat strips
  const solidOf = (id) => { const tris = []; for (let t = 0; t < r.mesh.triFace.length; t++) if (r.faceBody[r.mesh.triFace[t]] === id) tris.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]);
    const m = new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(P3), triVerts: Uint32Array.from(tris) }); m.merge(); return new M.Manifold(m); };
  const A = solidOf(plate.id), B = solidOf(letters.id), X = A.intersect(B);
  ok(Math.abs(X.volume()) < 1e-3, 'no interference: ' + X.volume());
  const col = triangleColors(p.faceColors, r.faces, r.mesh, p.featureColors);
  const colorsOf = (id) => new Set(col.filter((c, t) => r.faceBody[r.mesh.triFace[t]] === id));
  ok(colorsOf(plate.id).has('#f2f2f0') && [...colorsOf(letters.id)].join() === '#c62828', 'colors kept: ' + [...colorsOf(plate.id)] + ' / ' + [...colorsOf(letters.id)]);
  const j = JSON.parse(P.toJSON(p)), back = P.readPart(j);
  ok(j.version > plain && j.version === 234 && back.features.find((f) => f.id === d.id).bodies.join() === ids.join(), 'version only when used: ' + plain + ' -> ' + j.version);
  // the start is shared: the strip alone and the letters alone would start elsewhere
  d.bodies = [letters.id];
  const one = await build(p);
  ok(one.results.get(d.id)?.status === 'ok' && one.solids.length === ids.length - ids.filter((x) => x.startsWith(letters.id)).length + ids.filter((x) => x.startsWith(letters.id)).length - 1, 'only the letters bend, the others stay exact: ' + one.solids.length);
  d.bodies = ids; d.radius = 20;
  const bad = await build(p);
  ok(bad.results.get(d.id)?.status === 'error' && /Frame strip/.test(bad.results.get(d.id).message) && bad.solids.length === ids.length, 'a radius too small names the body, nothing changes: ' + bad.results.get(d.id)?.message);
  d.radius = 40;
  const after = P.addFeature(p, 'offsetface', { faces: [{ name: p.faceColors[0].name }], d: 1 });
  const ra = await build(p);
  ok(ra.results.get(after.id)?.status === 'error' && ra.results.get(d.id)?.status === 'ok', 'a later step on a wrapped body says so: ' + ra.results.get(after.id)?.message);
  P.removeFeature?.(p, after.id); p.features = p.features.filter((f) => f.id !== after.id);
  const std = MK.regenerate({ ...p, features: p.features.map((x) => (x.op === 'new' ? { ...x, op: 'add' } : x)) }, M, { checkpoints: false });
  ok(std.results.get(d.id)?.status === 'error', 'standard kernel: ' + std.results.get(d.id)?.message);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
