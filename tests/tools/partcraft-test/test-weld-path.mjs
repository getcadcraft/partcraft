#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-weld-path.mjs — 0.16 MW.1690: weld beads along a path (weld-path.js), on both engines, and Along picked edges and a
 * path on a sheet metal part (weld-mesh.js). Volumes are checked against arithmetic.
 *   node tools/partcraft-test/test-weld-path.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;

let passed = 0, failed = 0;
const ok = (c, m) => { if (c) passed++; else failed++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
await import('./fixtures.mjs');
const S = await import(DEV + 'sketch.js');
const S3 = await import(DEV + 'sketch3d.js');
const P = await import(DEV + 'part.js');
const BD = await import(DEV + 'bodies.js');
const V = await import(DEV + 'vec.js');
const N = await import(DEV + 'nurbs/index.js');
const KRN = await import(DEV + 'kernel/index.js');
const MK = await import(DEV + 'kernel.js');
const B = await import(DEV + 'brep.js');
const U = await import(DEV + 'sheet-unfold.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const K = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); if (!e.loaded) await e.ready(); return e; } };
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const near = (a, b, r = 0.02) => Math.abs(a - b) <= r * Math.max(1e-9, Math.abs(b));
const front = { kind: 'base', name: 'front' };
const sketch = (part, plane, draw) => { const sk = S.newSketch(); draw(sk); return P.addFeature(part, 'sketch', { plane, sketch: sk }); };
const rect = (part, a, b, depth) => { const s = sketch(part, front, (sk) => S.addRect(sk, a, b)); return P.addFeature(part, 'extrude', { sketch: s.id, depth }); };
const plate = () => { const part = P.newPart('Path'); rect(part, [0, 0], [200, 100], 10); const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 20 }); return { part, plane: { kind: 'ref', feature: at.id } }; };
const along = (part, sketches, extra = {}) => P.addFeature(part, 'weld', { ...BD.BODY_DEFAULTS.weld(), ...structuredClone(BD.WELD_ALONG_DEFAULTS), along: sketches.map((s) => ({ sketch: s.id })), ...extra });
const exact = (part) => buildExact(part, K, { checkpoints: false });
const mesh = (part) => MK.regenerate(part, M, { checkpoints: false });
const beadsOf = (r, f) => (r.bodies || []).filter((b) => b.id.split(':')[0] === f.id);
const vol = (list) => list.reduce((a, b) => a + b.volume, 0);
const bad = (r) => [...r.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => `${k}: ${x.message}`).join('; ');
/** The box of one body's triangles. */
const boxOf = (r, id) => { const m = r.mesh, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < m.triFace.length; k++) if (r.faceBody[m.triFace[k]] === id) for (let j = 0; j < 3; j++) { const v = m.indices[3 * k + j]; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], m.positions[3 * v + a]); hi[a] = Math.max(hi[a], m.positions[3 * v + a]); } } return { lo, hi }; };

for (const [name, build] of [['exact', exact], ['mesh', mesh]]) {
  console.log(`--- ${name} engine`);
  {
    const { part, plane } = plate();
    const s = sketch(part, plane, (sk) => S.addLine(sk, [20, 50], [170, 50]));
    const f = along(part, [s]); const r = await build(part), w = r.results.get(f.id).weld, b = beadsOf(r, f);
    ok(!bad(r) && b.length === 1, `one bead on a line 10 mm above the plate, a part with one body ${bad(r)}`);
    ok(near(vol(b), Math.PI * 9 * 150), `volume = section x 150 within 2 % (${vol(b).toFixed(1)} against ${(Math.PI * 9 * 150).toFixed(1)})`);
    ok(w.joints.length === 1 && w.joints[0].kind === 'path' && Math.abs(w.total - 150) < 1e-6, `listed as a path, 150 mm (${w.total})`);
    const bx = boxOf(r, b[0].id);
    ok(bx.lo[2] > 10 + 6, `clear of the plate (lowest z ${bx.lo[2].toFixed(2)})`);
    // triangle, turned
    Object.assign(f, { alongShape: 'triangle', leg: 6, alongTurn: 0 });
    const r0 = await build(part), x0 = boxOf(r0, beadsOf(r0, f)[0].id);
    f.alongTurn = 90;
    const r9 = await build(part), x9 = boxOf(r9, beadsOf(r9, f)[0].id);
    ok(!bad(r0) && !bad(r9) && near(vol(beadsOf(r0, f)), 18 * 150) && near(vol(beadsOf(r9, f)), 18 * 150), `triangle leg 6: section 18 x 150 at Turn 0 and 90 ${bad(r0)}${bad(r9)}`);
    ok(Math.abs(x0.lo[1] - x9.lo[1]) > 5 || Math.abs(x0.hi[1] - x9.hi[1]) > 5, `the section turns about the path (y ${x0.lo[1].toFixed(1)}..${x0.hi[1].toFixed(1)} then ${x9.lo[1].toFixed(1)}..${x9.hi[1].toFixed(1)})`);
    Object.assign(f, { alongShape: 'round', tacks: false, stitch: true, stitchLength: 20, stitchPitch: 50, stitchSides: 'chain' });
    const ri = await build(part), wi = ri.results.get(f.id).weld;
    ok(!bad(ri) && beadsOf(ri, f).length === 3 && Math.abs(wi.total - 60) < 1e-6, `intermittent 20 on, 30 off on 150: ${beadsOf(ri, f).length} beads, ${wi.total} mm`);
  }
  {
    const { part, plane } = plate();
    const s1 = sketch(part, plane, (sk) => S.addArc(sk, [60, 50], [90, 50], [30, 50]));
    const s2 = sketch(part, plane, (sk) => S.addSpline(sk, [[100, 20], [130, 50], [150, 30], [180, 60]]));
    const k = S3.newSketch3d(), q = [[20, 80, 30], [80, 80, 30], [80, 80, 60], [130, 90, 60]].map((x) => S3.addPoint(k, x));
    S3.addLine(k, q[0], q[1]); S3.addLine(k, q[1], q[2]); S3.addLine(k, q[2], q[3]);
    const s3 = P.addFeature(part, 'sketch3d', { sketch3d: k });
    const f = along(part, [s1, s2, s3]); const r = await build(part), w = r.results.get(f.id).weld, b = beadsOf(r, f);
    const len3 = 60 + 30 + Math.hypot(50, 10);
    ok(!bad(r) && b.length === 3, `an arc, a spline and three joined lines in space: three beads ${bad(r)} (${b.length})`);
    const j = w.joints.map((x) => x.length);
    ok(near(j[0], Math.PI * 30, 1e-6) && near(j[2], len3, 1e-6), `the arc is ${j[0].toFixed(3)} mm, the joined lines one bead of the summed length ${j[2].toFixed(3)}`);
    ok(b.length === 3 && near(vol(b), Math.PI * 9 * w.total, 0.02), `volumes = section x length (${vol(b).toFixed(0)} against ${(Math.PI * 9 * w.total).toFixed(0)})`);
    f.off = [w.joints[0].key];
    const r2 = await build(part);
    ok(beadsOf(r2, f).length === 2, 'an unticked path is not welded');
  }
  {
    // a circle tighter than the section is refused alone, a branch too
    const { part, plane } = plate();
    const t = sketch(part, plane, (sk) => S.addCircle(sk, [30, 30], 2));
    const good = sketch(part, plane, (sk) => S.addLine(sk, [50, 30], [90, 30]));
    const fork = sketch(part, plane, (sk) => { const a = S.addLine(sk, [100, 30], [120, 30]); S.addLine(sk, a.p2, [140, 40]); S.addLine(sk, a.p2, [140, 20]); });
    const f = along(part, [t, good, fork]); const r = await build(part), res = r.results.get(f.id);
    ok(res.status === 'ok' && beadsOf(r, f).length === 1 && res.weld.joints.filter((x) => x.refused === 'tight').length === 1 && res.weld.joints.filter((x) => x.refused === 'branch').length === 3, `a tight circle and a branch are refused in words, the line is welded: ${res.warning}`);
    ok(/too tightly/.test(res.warning) && /three or more/.test(res.warning), 'the step says why');
    // a closed path
    const c = sketch(part, plane, (sk) => S.addCircle(sk, [100, 60], 25));
    f.along = [{ sketch: c.id }]; part.features.splice(part.features.indexOf(f), 1); part.features.push(f);
    const r2 = await build(part), w2 = r2.results.get(f.id).weld;
    ok(!bad(r2) && near(vol(beadsOf(r2, f)), Math.PI * 9 * 2 * Math.PI * 25), `a circle: a ring of bead, ${w2.total.toFixed(2)} mm ${bad(r2)}`);
    // a deleted sketch: the step still builds, says so, and keeps the other path
    f.along = [{ sketch: c.id }, { sketch: good.id }];
    P.deleteFeatures(part, [c.id]);
    ok(part.features.includes(f), 'deleting a picked sketch leaves the Weld step');
    const r3 = await build(part), res3 = r3.results.get(f.id);
    ok(res3.status === 'ok' && beadsOf(r3, f).length === 1 && /sketch or the curve is gone/.test(res3.warning || ''), `a deleted sketch is said, the other path is welded: ${res3.status} ${res3.message || res3.warning}`);
  }
}

console.log('--- the file');
{
  const { part, plane } = plate();
  const s = sketch(part, plane, (sk) => S.addLine(sk, [20, 50], [170, 50]));
  const f = along(part, [s], { alongShape: 'triangle', alongTurn: 45 });
  const j = JSON.parse(P.toJSON(part)), back = P.readPart(structuredClone(j)).features.at(-1);
  ok(j.version === 245 && back.alongShape === 'triangle' && back.alongTurn === 45 && back.along[0].sketch === s.id && [...P.dependsOn(back)].includes(s.id), `saved and read back, version ${j.version}`);
  let refused = false; const k = structuredClone(j); k.features.at(-1).alongShape = 'star'; try { P.readPart(k); } catch { refused = true; }
  ok(refused, 'a damaged section is refused');
  f.alongShape = 'round';
}

console.log('--- sheet metal (mesh engine)');
{
  const part = P.newPart('Box');
  const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 60]);
  const lines = sk.entities.filter((e) => e.type === 'line').map((e) => e.id);
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  const base = P.addFeature(part, 'sheetbase', { sketch: s.id, t: 2, r: 2, k: 0.44 });
  const flange = (i, at) => P.addFeature(part, 'sheetflange', { edge: { faces: [`${base.id}.end`, `${base.id}.side:${lines[i]}`], at }, angle: 90, length: 20 });
  const a = flange(2, [50, 60, 2]), c = flange(1, [100, 30, 2]);
  P.addFeature(part, 'sheetcorner', { flanges: [a.id, c.id], corner: 'miter', gap: 0 });
  let r = mesh(part);
  ok(!bad(r), `the box builds: ${bad(r)}`);
  const flat0 = U.flatFromRegen(part, r), vol0 = r.stats.volume;
  // the straight edges near the corner, running up
  const up = r.edges.filter((e) => e.type === 'line' && Math.abs(e.a[0] - e.b[0]) < 1e-3 && Math.abs(e.a[1] - e.b[1]) < 1e-3 && e.at[0] > 95 && e.at[1] > 55);
  ok(up.length > 0, `upright edges at the corner: ${up.map((e) => e.at.map((v) => v.toFixed(2)).join(',')).join(' | ')}`);
  const f = P.addFeature(part, 'weld', { ...BD.BODY_DEFAULTS.weld(), ...structuredClone(BD.WELD_PICK_DEFAULTS), leg: 2 });
  let got = null;
  for (const e of up) {
    f.picks = [{ body: 'x', edge: B.edgeRef(e) }];
    r = mesh(part);
    const w = r.results.get(f.id).weld, n = beadsOf(r, f).length;
    if (n && w.joints[0].kind === 'fillet' && w.joints[0].length > 10 && !got) got = e;
  }
  ok(!!got, 'a picked corner edge gives a fillet bead');
  if (got) { f.picks = [{ body: 'x', edge: B.edgeRef(got) }]; const w = mesh(part).results.get(f.id).weld; console.log('    bodies', w.joints[0].bodies.join(' '), part.features.map((g) => g.id + ':' + g.type).join(' ')); }
  if (got) {
    f.picks = [{ body: 'x', edge: B.edgeRef(got) }]; r = mesh(part);
    ok(!bad(r) && Math.abs(r.stats.volume - vol0) < 1e-6, `every sheet step still builds and the sheet is as before ${bad(r)}`);
    const bx = boxOf(r, beadsOf(r, f)[0].id);
    ok(Math.abs(bx.lo[0] - 100) < 0.01 && Math.abs(bx.hi[0] - 102) < 0.01 && Math.abs(bx.hi[1] - 62) < 0.01 && Math.abs(bx.hi[2] - bx.lo[2] - 20) < 0.01, `the bead lies against both walls (x 102 and y 62), 20 mm up: ${bx.lo.map((v) => v.toFixed(2))} .. ${bx.hi.map((v) => v.toFixed(2))}`);
  }
  const flat1 = U.flatFromRegen(part, r);
  ok(JSON.stringify(flat0.segs) === JSON.stringify(flat1.segs), 'the flat pattern has the same outline with the weld');
  const ks = sketch(part, { kind: 'base', name: 'front' }, (k) => S.addLine(k, [10, 30], [80, 30]));
  part.features.splice(part.features.indexOf(f), 1); part.features.push(f);
  Object.assign(f, structuredClone(BD.WELD_ALONG_DEFAULTS), { along: [{ sketch: ks.id }] }); delete f.picked; delete f.picks;
  r = mesh(part);
  ok(!bad(r) && beadsOf(r, f).length === 1 && near(vol(beadsOf(r, f)), Math.PI * 9 * 70), `a path bead across the base of the box ${bad(r)}`);
  ok(JSON.stringify(flat0.segs) === JSON.stringify(U.flatFromRegen(part, r).segs), 'and the flat pattern is still the same');
  // the exact kernel hands the whole part to the mesh engine
  let fell = null; try { const x = await exact(part); fell = x.krn?.fallback?.feature; } catch (e) { fell = e.feature || e.why || e.message; }
  ok(!!fell, `with Exact Solids the part falls back to the default engine (${fell})`);
  delete f.along; delete f.alongShape; delete f.alongD; delete f.alongTurn;
  r = mesh(part);
  ok(r.results.get(f.id).status !== 'ok' && /solid bodies/.test(r.results.get(f.id).message || ''), `another mode says it is for solid bodies: ${r.results.get(f.id).message}`);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
