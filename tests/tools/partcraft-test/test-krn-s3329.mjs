#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: heavy
// time-limit: 900
/**
 * test-krn-s3329.mjs — the solid modelling stress test of suggestion s-3329, as regression checks on both kernels:
 *   Exact Solids   a hole touching a wall, two touching holes (through, blind, in one sketch), a slot tangent to a disc: built exactly,
 *                  no drop to the mesh kernel, a warning on the cut; their STEP files are exact.
 *                  A swept solid (circle along line, arc, line) goes out as an exact STEP file.
 *                  A sweep that runs through itself (loop, tight arc, spline, as a cut) ends in seconds with a message that says where.
 *                  Every edge of a cube, a bar and a plate rounded at half its thickness: a ball, a cylinder with two half balls, a
 *                  plate with round rims, built exactly (no drop to the mesh kernel), the volume by arithmetic, an exact STEP file.
 *   Mesh kernel    a corner where three rounds meet is a ball, not a miter (box corner, every edge of a box, a plate / a bar / a cube
 *                  rounded at half its thickness, a corner with faces at 45 degrees, the inside corners of a pocket); two rounds
 *                  meeting keep the miter and its warning.
 *                  A shell of a plate with holes: seconds, not minutes; the volume by arithmetic; faces named. Other bodies: by arithmetic.
 *   node tools/partcraft-test/test-krn-s3329.mjs [--verbose]
 * The live SMLib module is read as tools/kernel-smlib/engine-node.mjs gives it (SMLIB_MODULE names another).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEVDIR = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const DEV = pathToFileURL(DEVDIR).href;
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { failN++; console.log('  FAIL ' + m); } };
const PI = Math.PI;

await import('./fixtures.mjs');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEVDIR, 'lang/en.json'), 'utf8')) });
const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js');
const N = await import(DEV + 'nurbs/index.js'), KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
const { buildExact } = await import(DEV + 'krn-build.js');
const { stepOfBuild } = await import(DEV + 'krn-step.js');
const MK = await import(DEV + 'kernel.js');
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const { default: Module } = await import(pathToFileURL(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href);
const M = await Module(); M.setup();
const mk = () => { const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N)); return { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); if (!e.loaded) await e.ready(); return e; } }; };

const top = { kind: 'base', name: 'top' }, front = { kind: 'base', name: 'front' };
const sk = (p, plane, draw) => { const s = S.newSketch(); draw(s); return P.addFeature(p, 'sketch', { plane, sketch: s }); };
const ext = (p, draw, depth, more = {}) => P.addFeature(p, 'extrude', { sketch: sk(p, top, draw).id, depth, ...more });
const E = (a, c) => ({ faces: [a, c].sort() });
const rel = (a, b) => Math.abs(a - b) / Math.abs(b);
const kindsOf = (r) => { const k = {}; for (const f of r.faces) k[f.type || 'none'] = (k[f.type || 'none'] || 0) + 1; return k; };

// ── Exact Solids: solids that touch without crossing ─────────────────────────────────────────────────────────────────────────────
console.log('Exact Solids: touching solids');
const TOUCH = [
  ['a hole touching a wall', (p) => { ext(p, (s) => S.addRect(s, [0, 0], [40, 20]), 10); ext(p, (s) => S.addCircle(s, [5, 10], 5), 10, { op: 'cut', reverse: true }); }, 8000 - 250 * PI],
  ['a Hole step touching a wall', (p) => { const b = ext(p, (s) => S.addRect(s, [0, 0], [40, 20]), 10); const h = sk(p, { kind: 'face', feature: b.id, face: 'end' }, (s) => S.addPoint(s, 5, 10)); P.addFeature(p, 'hole', { sketch: h.id, kind: 'simple', d: 10, through: true }); }, 8000 - 250 * PI],
  ['two touching holes, one after the other', (p) => { ext(p, (s) => S.addRect(s, [0, 0], [40, 20]), 10); ext(p, (s) => S.addCircle(s, [12, 10], 4), 10, { op: 'cut', reverse: true }); ext(p, (s) => S.addCircle(s, [20, 10], 4), 10, { op: 'cut', reverse: true }); }, 8000 - 320 * PI],
  ['two touching holes in one sketch', (p) => { ext(p, (s) => S.addRect(s, [0, 0], [40, 20]), 10); ext(p, (s) => { S.addCircle(s, [12, 10], 4); S.addCircle(s, [20, 10], 4); }, 10, { op: 'cut', reverse: true }); }, 8000 - 320 * PI],
  ['two touching blind holes', (p) => { ext(p, (s) => S.addRect(s, [0, 0], [40, 20]), 10); ext(p, (s) => S.addCircle(s, [12, 10], 4), 5, { op: 'cut', reverse: true }); ext(p, (s) => S.addCircle(s, [20, 10], 4), 5, { op: 'cut', reverse: true }); }, 8000 - 160 * PI],
  ['a slot tangent to a disc, half deep', (p) => { ext(p, (s) => S.addCircle(s, [0, 0], 10), 10); ext(p, (s) => S.addCircle(s, [5, 0], 5), 5, { op: 'cut', reverse: true }); }, 875 * PI],
];
for (const [label, make, want] of TOUCH) {
  const K = mk(), part = P.newPart('T'); make(part);
  try {
    const r = await buildExact(part, K, { checkpoints: false });
    const v = r.bodies.reduce((a, b) => a + b.volume, 0), res = [...r.results.values()];
    ok(!r.krn.fallback && res.every((x) => x.status === 'ok'), `${label}: built by Exact Solids, no drop to the mesh kernel (engine ${r.krn.engine}${r.krn.fallback ? ', fallback ' + JSON.stringify(r.krn.fallback) : ''})`);
    ok(rel(v, want) < 1e-9, `${label}: volume ${v} = ${want} by arithmetic (rel ${rel(v, want).toExponential(1)})`);
    ok(res.some((x) => /no thickness/.test(x.warning || '')), `${label}: the cut says the wall has no thickness there`);
    const st = await stepOfBuild(K, r, { name: 'touch' });
    ok(st.ok && st.method === 'exact' && !st.fitted, `${label}: the STEP file is exact (${st.ok ? st.method : JSON.stringify(st).slice(0, 120)})`);
  } catch (e) { ok(false, `${label}: threw ${e.why || e.code || ''} ${e.message}`); }
}

// ── Exact Solids: a swept solid as an exact STEP file ───────────────────────────────────────────────────────────────────────────
console.log('Exact Solids: STEP of a swept solid');
const sweepOf = (p, profile, path, more = {}) => { const pr = sk(p, top, profile), pa = sk(p, front, path); return P.addFeature(p, 'sweep', { sketch: pr.id, path: [{ sketch: pa.id }], op: 'add', orient: 'corrected', binormal: null, guide: null, scale: 1, ...more }); };
{
  const K = mk(), part = P.newPart('Sweep');
  sweepOf(part, (s) => S.addCircle(s, [0, 0], 3), (s) => { S.addLine(s, [0, 0], [0, 20]); S.addArc(s, [10, 20], [10, 30], [0, 20]); S.addLine(s, [10, 30], [30, 30]); });
  try {
    const r = await buildExact(part, K, { checkpoints: false });
    const v = r.bodies.reduce((a, b) => a + b.volume, 0), want = 9 * PI * (40 + 5 * PI);
    ok(!r.krn.fallback && rel(v, want) < 1e-8, `circle along line, arc, line: built exactly, volume ${v} = ${want} (rel ${rel(v, want).toExponential(1)})`);
    const st = await stepOfBuild(K, r, { name: 'sweep' });
    ok(st.ok && st.method === 'exact' && !st.fitted, `its STEP file is exact, nothing fitted (${st.ok ? st.method + ', ' + st.text.length + ' bytes' : JSON.stringify(st).slice(0, 160)})`);
    ok(st.ok && /TOROIDAL_SURFACE/.test(st.text) && /CYLINDRICAL_SURFACE/.test(st.text) && st.text.length < 20000, 'the file holds the bend as a torus and the straights as cylinders, in a few KB');
  } catch (e) { ok(false, `sweep: threw ${e.why || e.code || ''} ${e.message}`); }
}

// ── Exact Solids: a sweep that runs through itself always ends, with a message ──────────────────────────────────────────────────
console.log('Exact Solids: sweeps that run through themselves');
const circle3 = (s) => S.addCircle(s, [0, 0], 3);
const CROSS = [
  ['a loop back across the first stretch', (p) => sweepOf(p, circle3, (s) => { S.addLine(s, [0, 0], [0, 40]); S.addArc(s, [10, 40], [10, 30], [0, 40]); S.addLine(s, [10, 30], [-20, 30]); }), /run into each other/],
  ['an arc tighter than the profile', (p) => sweepOf(p, circle3, (s) => { S.addLine(s, [0, 0], [0, 20]); S.addArc(s, [2, 20], [2, 22], [0, 20]); S.addLine(s, [2, 22], [30, 22]); }), /runs into itself/],
  ['a spline that crosses itself', (p) => sweepOf(p, circle3, (s) => S.addSpline(s, [[0, 0], [0, 30], [25, 40], [30, 20], [10, 15], [-15, 25]])), /run into each other/],
  ['a square profile on that spline', (p) => sweepOf(p, (s) => S.addRect(s, [-3, -3], [3, 3]), (s) => S.addSpline(s, [[0, 0], [0, 30], [25, 40], [30, 20], [10, 15], [-15, 25]])), /run into each other/],
  ['a spline bent tighter than the profile', (p) => sweepOf(p, (s) => S.addCircle(s, [0, 0], 6), (s) => S.addSpline(s, [[0, 0], [0, 30], [4, 34], [8, 30], [8, 0]])), /runs into itself/],
  ['a knot of a spline, wide profile', (p) => sweepOf(p, (s) => S.addCircle(s, [0, 0], 5), (s) => S.addSpline(s, [[0, 0], [30, 30], [0, 40], [-20, 20], [20, 0], [40, 20], [10, 45], [-10, 10], [30, -5]])), /run into each other/],
  ['the crossing spline as a cut from a block', (p) => { ext(p, (s) => S.addRect(s, [-30, -30], [50, 50]), 60); sweepOf(p, circle3, (s) => S.addSpline(s, [[0, 0], [0, 30], [25, 40], [30, 20], [10, 15], [-15, 25]]), { op: 'cut' }); }, /run into each other/],
];
for (const [label, make, says] of CROSS) {
  const K = mk(), part = P.newPart('X'); make(part); const t0 = Date.now();
  try {
    const r = await Promise.race([buildExact(part, K, { checkpoints: false }), new Promise((_, no) => setTimeout(() => no(new Error('no answer in 60 s')), 60000))]);
    const last = [...r.results.values()].pop(), ms = Date.now() - t0;
    ok(last.status === 'error' && says.test(last.message || '') && / mm along the path at \(/.test(last.message), `${label}: refused with the place (${ms} ms): ${last.status === 'error' ? last.message : 'status ' + last.status}`);
    ok(ms < 30000, `${label}: answered in ${ms} ms`);
  } catch (e) { ok(false, `${label}: ${e.message}`); }
}

// ── Exact Solids: every edge rounded at half the thickness (the shrunk solid is a point, a line, a flat polygon) ────────────────
console.log('Exact Solids: every edge of a cube, a bar and a plate rounded at half its thickness');
{
  const ballBox = (w, d, h, r) => (w - 2 * r) * (d - 2 * r) * (h - 2 * r) + 2 * r * ((w - 2 * r) * (d - 2 * r) + (w - 2 * r) * (h - 2 * r) + (d - 2 * r) * (h - 2 * r)) + PI * r * r * ((w - 2 * r) + (d - 2 * r) + (h - 2 * r)) + 4 / 3 * PI * r * r * r;
  const ROUND = [
    ['a cube 10 at r 5 (one ball)', 10, 10, 10, 5, { sphere: 1 }, 4 / 3 * PI * 125, ['SPHERICAL_SURFACE']],
    ['a bar 40 x 4 x 4 at r 2 (a cylinder and two half balls)', 40, 4, 4, 2, { cylinder: 1, sphere: 2 }, PI * 4 * 36 + 4 / 3 * PI * 8, ['CYLINDRICAL_SURFACE', 'SPHERICAL_SURFACE']],
    ['a plate 40 x 30 x 4 at r 2', 40, 30, 4, 2, { plane: 2, cylinder: 4, sphere: 4 }, 2 * 2 * 36 * 26 + PI * 4 * (36 + 26) + 4 / 3 * PI * 8, ['PLANE', 'CYLINDRICAL_SURFACE', 'SPHERICAL_SURFACE']],
  ];
  for (const [label, w, d, h, r, wantKinds, want, surfaces] of ROUND) {
    const K = mk(), part = P.newPart('RA'); ext(part, (s) => S.addRect(s, [0, 0], [w, d]), h);
    try {
      const r0 = await buildExact(part, K, { checkpoints: false });
      const f = P.addFeature(part, 'fillet', { edges: r0.edges.map((e) => ({ faces: [...e.faces], at: [...e.at] })), r });
      const out = await buildExact(part, K, { checkpoints: false });
      const st = out.results.get(f.id), v = out.bodies.reduce((a, b) => a + b.volume, 0), k = kindsOf(out);
      ok(r0.edges.length === 12 && f.edges.length === 12, `${label}: all 12 edges of the box are picked (${r0.edges.length})`);
      ok(!out.krn.fallback && out.krn.engine === 'smlib' && st.status === 'ok' && !st.warning && out.bodies.length === 1, `${label}: built by Exact Solids, no drop to the mesh kernel (engine ${out.krn.engine}, ${st.status}${st.warning ? ': ' + st.warning : ''}${st.message ? ': ' + st.message : ''}${out.krn.fallback ? ', fallback ' + JSON.stringify(out.krn.fallback) : ''})`);
      ok(out.krn.method === 'exact' && out.stats.measured?.method === 'exact', `${label}: measured exactly (${out.krn.method}, by ${out.stats.measured?.by})`);
      ok(JSON.stringify(Object.entries(k).sort()) === JSON.stringify(Object.entries(wantKinds).sort()) && out.faces.every((x) => x.area > 1e-9), `${label}: faces ${JSON.stringify(k)} = ${JSON.stringify(wantKinds)}, none without area`);
      ok(rel(v, want) < 1e-9 && rel(want, ballBox(w, d, h, r)) < 1e-12, `${label}: volume ${v} = ${want} by arithmetic (rel ${rel(v, want).toExponential(1)})`);
      const step = await stepOfBuild(K, out, { name: 'round-all' });
      const kindsIn = step.ok ? [...new Set(step.text.match(/\b(PLANE|[A-Z_]+_SURFACE)(?=\()/g) || [])].sort() : [];
      ok(step.ok && step.method === 'exact' && !step.fitted, `${label}: the STEP file is exact, nothing fitted (${step.ok ? step.method + ', ' + step.text.length + ' bytes' : JSON.stringify(step).slice(0, 160)})`);
      ok(JSON.stringify(kindsIn) === JSON.stringify([...surfaces].sort()), `${label}: the STEP file holds ${surfaces.join(', ')} and no other surface (${kindsIn.join(', ')})`);
    } catch (e) { ok(false, `${label}: threw ${e.why || e.code || ''} ${e.message}`); }
  }
}

// ── Mesh kernel: a corner where three rounds meet ────────────────────────────────────────────────────────────────────────────────
console.log('Mesh kernel: corners where three rounds meet');
const box = (p, w, d, h) => { const sx = S.newSketch(); const rc = S.addRect(sx, [0, 0], [w, d]); const s = P.addFeature(p, 'sketch', { plane: top, sketch: sx }); const e = P.addFeature(p, 'extrude', { sketch: s.id, depth: h }); return { e, rc }; };
const boxEdges = (p, e) => { const r0 = MK.regenerate(p, M); const fs0 = r0.faces.filter((f) => f.name.startsWith(e.id + '.')); const out = []; for (let i = 0; i < fs0.length; i++) for (let j = i + 1; j < fs0.length; j++) if (Math.abs(fs0[i].n[0] * fs0[j].n[0] + fs0[i].n[1] * fs0[j].n[1] + fs0[i].n[2] * fs0[j].n[2]) < 0.5) out.push(E(fs0[i].name, fs0[j].name)); return { edges: out, faces: fs0 }; };
const kinds = (r) => { const k = {}; for (const f of r.faces) k[f.type || 'none'] = (k[f.type || 'none'] || 0) + 1; return k; };
const roundedBox = (w, d, h, r) => (w - 2 * r) * (d - 2 * r) * (h - 2 * r) + 2 * r * ((w - 2 * r) * (d - 2 * r) + (w - 2 * r) * (h - 2 * r) + (d - 2 * r) * (h - 2 * r)) + PI * r * r * ((w - 2 * r) + (d - 2 * r) + (h - 2 * r)) + 4 / 3 * PI * r * r * r;
for (const [label, w, d, h, r, want] of [['every edge of a box', 40, 30, 20, 5, { plane: 6, cylinder: 12, sphere: 8 }], ['a plate at half its thickness', 40, 30, 4, 2, { plane: 2, cylinder: 4, sphere: 4 }], ['a bar at half its thickness', 40, 4, 4, 2, { cylinder: 1, sphere: 2 }], ['a cube at half its size', 10, 10, 10, 5, { sphere: 1 }]]) {
  for (const res of [64, 200]) {
    const part = P.newPart('R'); part.resolution = res; const { e } = box(part, w, d, h); const { edges } = boxEdges(part, e);
    const f = P.addFeature(part, 'fillet', { edges, r });
    const out = MK.regenerate(part, M), st = out.results.get(f.id), v = out.stats.volume, exact = roundedBox(w, d, h, r);
    ok(st.status === 'ok' && !st.warning, `${label}, ${res} segments: rounded, no "mitered" warning (${st.status}${st.warning ? ': ' + st.warning : ''}${st.message ? ': ' + st.message : ''})`);
    ok(JSON.stringify(kinds(out)) === JSON.stringify(kinds({ faces: Object.entries(want).flatMap(([k, n]) => Array(n).fill({ type: k })) })) || Object.entries(want).every(([k, n]) => kinds(out)[k] === n) && Object.keys(kinds(out)).length === Object.keys(want).length, `${label}, ${res} segments: faces ${JSON.stringify(kinds(out))} = ${JSON.stringify(want)}`);
    ok(out.faces.every((x) => x.area > 1e-9), `${label}, ${res} segments: no face without area`);
    ok(v <= exact * (1 + 1e-9) && rel(v, exact) < (res === 64 ? 7e-3 : 7e-4), `${label}, ${res} segments: volume ${v.toFixed(3)} against ${exact.toFixed(3)} for true rounds and balls (rel ${rel(v, exact).toExponential(1)}; a miter would be larger)`);
  }
}
{   // one corner of a box: no point of the result is farther from the ball's centre than the radius
  const part = P.newPart('C'); const { e } = box(part, 40, 30, 20, 5); const { faces } = boxEdges(part, e);
  const dotn = (a, b) => a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2];
  const A = faces.find((x) => x.name === e.id + '.end'), sides = faces.filter((x) => Math.abs(dotn(x, A)) < 0.5);
  const Bf = sides[0], Cf = sides.find((x) => Math.abs(dotn(x, Bf)) < 0.5), planes = [A, Bf, Cf];
  const three = [E(A.name, Bf.name), E(A.name, Cf.name), E(Bf.name, Cf.name)];
  // the box's faces are square to each other: the corner is where the three planes meet, the ball's centre r inside each
  const corner = [0, 0, 0]; for (const fc of planes) { const d = fc.n[0] * fc.at[0] + fc.n[1] * fc.at[1] + fc.n[2] * fc.at[2]; for (let k = 0; k < 3; k++) corner[k] += fc.n[k] * d; }
  const c = corner.map((x, k) => x - 5 * (A.n[k] + Bf.n[k] + Cf.n[k]));
  const f = P.addFeature(part, 'fillet', { edges: three, r: 5 });
  const out = MK.regenerate(part, M), st = out.results.get(f.id);
  let far = 0; const pos = out.mesh.positions;
  for (let i = 0; i < pos.length; i += 3) { const q = [pos[i] - c[0], pos[i + 1] - c[1], pos[i + 2] - c[2]]; if (planes.every((fc, k) => (q[0] * fc.n[0] + q[1] * fc.n[1] + q[2] * fc.n[2]) > 1e-6)) far = Math.max(far, Math.hypot(...q)); }
  ok(st.status === 'ok' && !st.warning && kinds(out).sphere === 1 && kinds(out).cylinder === 3, `one corner of a box: three rounds and one ball (${JSON.stringify(kinds(out))}${st.warning ? ', ' + st.warning : ''})`);
  ok(far > 4.99 && far < 5.0001, `one corner of a box: the corner's farthest point is ${far.toFixed(5)} from the ball's centre (radius 5; a miter reaches 6.1237)`);
  // two rounds only: still a miter, and it says so
  const p2 = P.newPart('C2'); const b2 = box(p2, 40, 30, 20, 5); const f2 = P.addFeature(p2, 'fillet', { edges: three.slice(0, 2).map((ed) => E(...ed.faces.map((nm) => nm.replace(e.id + '.', b2.e.id + '.')))), r: 5 });
  const o2 = MK.regenerate(p2, M), s2 = o2.results.get(f2.id);
  ok(s2.status === 'ok' && /mitered/.test(s2.warning || '') && !kinds(o2).sphere, `two rounds meeting at a corner keep the miter and its warning (${s2.status}: ${s2.warning || 'no warning'})`);
}
{   // faces at 45 degrees: a triangle's corner
  for (const res of [64, 256]) {
    const part = P.newPart('Tri'); part.resolution = res; const sx = S.newSketch(); const l1 = S.addLine(sx, [0, 0], [40, 0]), l2 = S.addLine(sx, [40, 0], [10, 30]); S.addLine(sx, [10, 30], [0, 0]);
    const s = P.addFeature(part, 'sketch', { plane: top, sketch: sx }), e = P.addFeature(part, 'extrude', { sketch: s.id, depth: 15 });
    const id = (l) => (typeof l === 'string' ? l : l.id), side = (l) => `${e.id}.side:${id(l)}`, tp = `${e.id}.end`;
    const f = P.addFeature(part, 'fillet', { edges: [E(tp, side(l1)), E(tp, side(l2)), E(side(l1), side(l2))], r: 3 });
    const out = MK.regenerate(part, M), st = out.results.get(f.id), k = kinds(out);
    ok(st.status === 'ok' && !st.warning && k.plane === 5 && k.cylinder === 3 && k.sphere === 1 && out.faces.every((x) => x.area > 1e-9), `a corner with faces at 45 degrees, ${res} segments: three rounds and one ball, nothing else (${JSON.stringify(k)}${st.message ? ', ' + st.message : ''})`);
  }
}
{   // the inside corners of a pocket: floor and walls rounded, four balls
  for (const res of [64, 256]) {
    const part = P.newPart('Pocket'); part.resolution = res; const { e } = box(part, 40, 30, 20, 0);
    const sx = S.newSketch(); S.addRect(sx, [10, 10], [30, 20]); const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e.id, face: 'end' }, sketch: sx });
    const c = P.addFeature(part, 'extrude', { sketch: s2.id, depth: 8, op: 'cut' });
    const r0 = MK.regenerate(part, M), mine = r0.faces.filter((x) => x.name.startsWith(c.id + '.'));
    const ed = []; for (let i = 0; i < mine.length; i++) for (let j = i + 1; j < mine.length; j++) if (Math.abs(mine[i].n[0] * mine[j].n[0] + mine[i].n[1] * mine[j].n[1] + mine[i].n[2] * mine[j].n[2]) < 0.5) ed.push(E(mine[i].name, mine[j].name));
    const f = P.addFeature(part, 'fillet', { edges: ed, r: 1.5 });
    const out = MK.regenerate(part, M), st = out.results.get(f.id), k = kinds(out), r = 1.5;
    // what the rounds put back: along 8 edges r²(1 − π/4) each, less the corners' overlap; by arithmetic for a box pocket 20 x 10 x 8
    const want = 24000 - 20 * 10 * 8 + (1 - PI / 4) * r * r * (2 * (20 - 2 * r) + 2 * (10 - 2 * r) + 4 * (8 - r)) + 4 * (r * r * r - (PI * r * r * r / 4) * 2 + PI * r * r * r / 4 * 2 - (4 / 3 * PI * r * r * r) / 8 - 0) * 0 + 4 * (r * r * r * (1 - PI / 6) - 0);
    ok(ed.length === 8 && st.status === 'ok' && !st.warning && k.sphere === 4 && k.cylinder === 8 && out.faces.every((x) => x.area > 1e-9), `a pocket's floor and walls rounded, ${res} segments: eight rounds and four balls (${ed.length} edges, ${JSON.stringify(k)}${st.message ? ', ' + st.message : ''}${st.warning ? ', ' + st.warning : ''})`);
    ok(rel(out.stats.volume, want) < (res === 64 ? 2e-4 : 2e-5), `a pocket's floor and walls rounded, ${res} segments: volume ${out.stats.volume.toFixed(3)} against ${want.toFixed(3)} by arithmetic (rel ${rel(out.stats.volume, want).toExponential(1)})`);
  }
}

// ── Mesh kernel: Shell ───────────────────────────────────────────────────────────────────────────────────────────────────────────
console.log('Mesh kernel: Shell');
const ngon = (r, n) => n / 2 * r * r * Math.sin(2 * PI / n);   // the area of the circle as the kernel draws it
for (const [nx, ny, limit] of [[2, 2, 5000], [4, 3, 10000], [6, 4, 20000]]) {
  const part = P.newPart('Plate'); const sx = S.newSketch(); S.addRect(sx, [0, 0], [nx * 20, ny * 20]); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) S.addCircle(sx, [10 + i * 20, 10 + j * 20], 4);
  const s = P.addFeature(part, 'sketch', { plane: top, sketch: sx }), e = P.addFeature(part, 'extrude', { sketch: s.id, depth: 10 });
  const r0 = MK.regenerate(part, M), fc = r0.faces.find((x) => x.name === `${e.id}.end`);
  const sh = P.addFeature(part, 'shell', { t: 2, faces: [{ name: fc.name, at: [...fc.at] }] });
  const t0 = Date.now(), out = MK.regenerate(part, M), ms = Date.now() - t0, st = out.results.get(sh.id), n = nx * ny;
  const want = (nx * 20 * ny * 20 - n * ngon(4, 64)) * 10 - ((nx * 20 - 4) * (ny * 20 - 4) - n * ngon(6, 64)) * 8;
  ok(st.status === 'ok' && ms < limit, `a plate with ${n} holes, shelled open at the top: ${ms} ms (limit ${limit}; it was minutes) (${st.status}${st.message ? ': ' + st.message : ''})`);
  ok(rel(out.stats.volume, want) < 1e-6, `a plate with ${n} holes: volume ${out.stats.volume.toFixed(3)} = ${want.toFixed(3)} by arithmetic (rel ${rel(out.stats.volume, want).toExponential(1)})`);
  const k = kinds(out);
  ok(k.cylinder === 2 * n && k.plane === 11 + n && out.faces.every((x) => x.name), `a plate with ${n} holes: each hole's wall and its moved wall are one face each, the top is a rim and a ring round each hole, all named (${JSON.stringify(k)})`);
}
{
  const part = P.newPart('Box'); const { e } = box(part, 40, 30, 20, 0); const r0 = MK.regenerate(part, M), fc = r0.faces.find((x) => x.name === `${e.id}.end`);
  const sh = P.addFeature(part, 'shell', { t: 2, faces: [{ name: fc.name, at: [...fc.at] }] });
  const out = MK.regenerate(part, M);
  ok(out.results.get(sh.id).status === 'ok' && rel(out.stats.volume, 24000 - 36 * 26 * 18) < 1e-9, `a box shelled open at the top: volume ${out.stats.volume} = ${24000 - 36 * 26 * 18}`);
  const p2 = P.newPart('L'); const sx = S.newSketch(); const pts = [[0, 0], [40, 0], [40, 15], [15, 15], [15, 40], [0, 40]]; pts.forEach((q, i) => S.addLine(sx, q, pts[(i + 1) % pts.length]));
  const s = P.addFeature(p2, 'sketch', { plane: top, sketch: sx }), e2 = P.addFeature(p2, 'extrude', { sketch: s.id, depth: 12 });
  const r2 = MK.regenerate(p2, M), f2 = r2.faces.find((x) => x.name === `${e2.id}.end`);
  const sh2 = P.addFeature(p2, 'shell', { t: 2, faces: [{ name: f2.name, at: [...f2.at] }] });
  const o2 = MK.regenerate(p2, M);
  // the hollow of an L: its outline moved in by 2, 10 deep; at the L's inside corner the hollow keeps 2 away from the corner's edge (an arc)
  const hollow = (36 * 11 + 11 * 25 + 4 - PI) * 10;
  ok(o2.results.get(sh2.id).status === 'ok' && rel(o2.stats.volume, 11700 - hollow) < 1e-3 && kinds(o2).plane === Object.values(kinds(o2)).reduce((a, b) => a + b, 0), `an L shelled open at the top: volume ${o2.stats.volume.toFixed(3)} against ${(11700 - hollow).toFixed(3)} by arithmetic (rel ${rel(o2.stats.volume, 11700 - hollow).toExponential(1)})`);
  const p3 = P.newPart('Cyl'); const c3 = ext(p3, (sq) => S.addCircle(sq, [0, 0], 15), 25); const r3 = MK.regenerate(p3, M), f3 = r3.faces.find((x) => x.name === `${c3.id}.end`);
  const sh3 = P.addFeature(p3, 'shell', { t: 2, faces: [{ name: f3.name, at: [...f3.at] }] });
  const o3 = MK.regenerate(p3, M), want3 = ngon(15, 64) * 25 - ngon(13, 64) * 23, k3 = kinds(o3);
  ok(o3.results.get(sh3.id).status === 'ok' && rel(o3.stats.volume, want3) < 1e-6 && k3.cylinder === 2 && k3.plane === 3, `a cylinder shelled open at the top: volume ${o3.stats.volume.toFixed(4)} = ${want3.toFixed(4)}, two cylinder faces (${JSON.stringify(k3)})`);
}

console.log(`${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
