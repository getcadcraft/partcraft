#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test.mjs — cc-step (lib/step/, 0.7 D7.26, session part-08): STEP files to triangles.
 *   - every fixture in fixtures/step/ (written by OpenCascade, a black box: tools/step-test/make-fixtures.mjs) read, welded and
 *     repaired by PartCraft's meshimport.js: a closed solid whose volume is OpenCascade's to 0.5 %, the solid and instance
 *     counts, the bounding box inside OpenCascade's (its box is loose on curved faces), the schema (AP203 / AP214 / AP242) and the unit (inches);
 *   - PartCraft's own faceted STEP (export.js stepFaceted) of a part read back: the same volume;
 *   - ModelCraft's importer (io/step-import.js): closed meshes in metres, OpenCascade's volume, each placed part its own mesh;
 *   - BimCraft's (step-ifc.js): an IFC4 model, one proxy per placed solid, that BimCraft's own IFC reader draws in full;
 *   - untrusted: every fixture cut off at 40 lengths and 60 files with flipped bytes: each read what it could or said why with a
 *     step.err.* code (nothing else thrown); not STEP, empty, no DATA section;
 *   - the copies (tools/step/sync.mjs --check).
 *   node tools/step-test/test.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (t) => console.log('\n== ' + t);

const { readStep, schemaOf } = await import(path.join(REPO, 'lib/step/read.js'));
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const MI = await import(DEV + 'meshimport.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const FIX = path.join(REPO, 'fixtures/step');
const facts = JSON.parse(fs.readFileSync(path.join(FIX, 'facts.json'), 'utf8'));

/** All solids of a read, welded and repaired, with manifold's volume. */
function solidOf(r) {
  const pos = MI.meshFromStep(r);   // what PartCraft does with a STEP when there is no exact kernel
  const rep = MI.repairMesh(pos);
  let volume = NaN;
  try { const m = new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(rep.positions), triVerts: rep.indices })); volume = m.volume(); m.delete(); } catch { /* not a solid */ }
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < rep.positions.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], rep.positions[i + k]); hi[k] = Math.max(hi[k], rep.positions[i + k]); }
  return { rep, volume, bbox: [lo, hi] };
}

// MW.1626: the progress callback — faces done of the total, rising to the total
{
  const seen = [];
  const r = readStep(fs.readFileSync(path.join(FIX, 'rounded.step')), { onProgress: (d, t) => seen.push([d, t]) });
  ok(seen.length > 0 && seen.every(([d, t], i) => t === r.counts.faces && d <= t && (!i || d >= seen[i - 1][0])) && seen.at(-1)[0] === r.counts.faces, `onProgress: ${seen.length} calls up to ${r.counts.faces} faces`);
}

section('cc-step: OpenCascade\'s files (fixtures/step)');
for (const [file, x] of Object.entries(facts)) {
  const t0 = performance.now();
  const r = readStep(fs.readFileSync(path.join(FIX, file)));
  const ms = performance.now() - t0;
  const s = solidOf(r);
  const err = Math.abs(s.volume - x.volume) / x.volume;
  // OpenCascade's box (BRepBndLib.Add, no triangulation) grows by control points on curved faces: ours must lie inside it.
  const boxOff = Math.max(...[0, 1, 2].flatMap((k) => [x.bbox[0][k] - s.bbox[0][k], s.bbox[1][k] - x.bbox[1][k]]));
  const schemaWant = x.schema === 'AP203' ? 'AP203' : x.schema.startsWith('AP242') ? 'AP242' : 'AP214';
  ok(s.rep.report.closed && err < 5e-3 && r.counts.solids === x.solids && r.counts.instances === x.instances && boxOff <= 4 * r.tol + 1e-6 && r.schema === schemaWant && !r.notes.length,
    `${file}: closed, volume ${s.volume.toFixed(2)} (${x.volume}, ${(err * 100).toFixed(3)} %), ${r.counts.solids} solid(s), ${r.counts.instances} placed, box within ${boxOff.toExponential(1)}, ${r.schema}, ${r.counts.triangles} triangles, ${ms.toFixed(0)} ms — ${x.note}`);
}
{
  const r = readStep(fs.readFileSync(path.join(FIX, 'box-inch.step')));
  ok(r.unitMm === 25.4, 'box-inch.step: the file\'s length unit is the inch (25.4 mm); read in millimetres');
  ok(schemaOf("AP242_MANAGED_MODEL_BASED_3D_ENGINEERING_MIM_LF { 1 0 10303 442 1 1 4 }") === 'AP242' && schemaOf('CONFIG_CONTROL_DESIGN') === 'AP203' && schemaOf('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }') === 'AP214' && schemaOf('IFC4') === 'other', 'schemas from FILE_SCHEMA');
}

section('cc-step: PartCraft\'s own faceted STEP');
{
  const X = await import(DEV + 'export.js');
  const body = M.Manifold.cube([40, 30, 20]).subtract(M.Manifold.cylinder(30, 6, 6, 32).translate([20, 15, -5]));
  const g = body.getMesh();
  const mesh = { positions: Float32Array.from(g.vertProperties), indices: Uint32Array.from(g.triVerts) };
  const s = X.stepFaceted(mesh, 'Holed block', { schema: 'AP242' });
  const r = readStep(new TextEncoder().encode(s.text));
  const so = solidOf(r);
  ok(so.rep.report.closed && Math.abs(so.volume - body.volume()) / body.volume() < 1e-6, `stepFaceted (AP242, ${s.counts.faces} faces) read back: closed, the same volume (${so.volume.toFixed(3)})`);
}

section('cc-step in ModelCraft (io/step-import.js)');
{
  const MC = path.join(REPO, 'public_html/assets/apps/modelcraft/dev/');
  const MI18N = await import(MC + 'i18n.js');
  MI18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(MC + 'lang/en.json', 'utf8')) });
  const { Model } = await import(MC + 'model.js');
  const SI = await import(MC + 'io/step-import.js');
  for (const file of ['plate.step', 'rounded.step', 'torus.step', 'vase.step', 'assembly.step', 'box-inch.step']) {
    const model = new Model();
    const read = SI.readStepFile(fs.readFileSync(path.join(FIX, file)));
    const r = model.change('x', (m) => SI.importStep(m, read, file));
    const infos = [...model.defs.values()].filter((d) => d.mesh).map((d) => d.mesh.info());
    const vol = infos.reduce((a, i) => a + (i.volume || 0), 0) * 1e9;   // m³ → mm³
    const want = facts[file].volume;
    const sharp = [   // FL_SHARP (mesh.js) = 8
    ...model.defs.values()].filter((d) => d.mesh).reduce((a, d) => { let n = 0; for (let h = 0; h < d.mesh.nh; h++) if (d.mesh.hTw[h] > h && (d.mesh.hFl[h] & 8)) n++; return a + n; }, 0);
    ok(infos.length === facts[file].instances && infos.every((i) => i.closed) && Math.abs(vol - want) / want < 5e-3 && r.report.solids === infos.length,
      `${file}: ${infos.length} closed mesh(es) in metres, ${vol.toFixed(1)} mm³ (${want}), ${r.report.faces} faces, ${sharp} sharp edges`);
  }
}

section('cc-step in BimCraft (step-ifc.js: STEP → IFC4 → IfcModel)');
{
  const BC = path.join(REPO, 'public_html/assets/apps/bimcraft/dev/');
  const { stepToIfc } = await import(BC + 'step-ifc.js');
  const { IfcModel } = await import(BC + 'ifc-model.js');
  const WebIFC = await import(fs.existsSync(BC + 'ifc/api.js') ? BC + 'ifc/api.js' : path.join(REPO, 'lib/ifc/api.js'));
  const quiet = async (fn) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(); } finally { console.log = l; console.warn = w; } };
  const ifcm = await quiet(() => IfcModel.create(WebIFC, null));
  for (const file of ['plate.step', 'assembly.step', 'box-inch.step']) {
    const { text, read } = stepToIfc(fs.readFileSync(path.join(FIX, file)), { name: file.replace(/\.step$/, '') });
    const want = read.solids.reduce((n, s) => n + s.indices.length / 3, 0);
    const info = await quiet(() => ifcm.load(new TextEncoder().encode(text)));
    const proxies = (text.match(/IFCBUILDINGELEMENTPROXY\(/g) || []).length;
    ok(info.schema === 'IFC4' && info.storeys.length === 1 && info.triangles === want && proxies === facts[file].instances,
      `${file}: an IFC4 model with ${proxies} proxy element(s) on one storey; BimCraft's reader draws all ${info.triangles} triangles (${want})`);
  }
  ifcm.close();
}

section('cc-step: wide, low walls come in flat, in every app\'s copy (FX.545)');
{
  // fixtures/step/fx545-*.step: written by OpenCascade (tools/partcraft-test/venv, BRepPrimAPI_MakeCylinder / a cut), its own area
  // and volume (BRepGProp) below. Before FX.545 the wall folded over itself: the r100 x h3 disc came in at 1.35 times its area,
  // the washer at 2.6 times; and the same disc written in metres came in at a 63 times coarser tolerance (its pcurve points).
  const WALLS = [
    ['fx545-disc-r30-h4.step', 6408.849, 11309.7336],
    ['fx545-disc-r100-h3.step', 64716.8087, 94247.7796],
    ['fx545-disc-r100-h3-metres.step', 64716.8087, 94247.7796],
    ['fx545-washer-r60-r50-h2.step', 8293.8046, 6911.5038],
  ];
  const areaOf = (r) => { let A = 0; for (const s of r.solids) { const P = s.positions, I = s.indices; for (let t = 0; t < I.length; t += 3) { const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2]; const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]; A += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } } return A; };
  const copies = [['lib/step', readStep]];
  for (const [app, rel] of [['partcraft', 'step/read.js'], ['modelcraft', 'io/step/read.js'], ['bimcraft', 'step/read.js']]) copies.push([app, (await import(path.join(REPO, 'public_html/assets/apps', app, 'dev', rel))).readStep]);
  for (const [file, area, volume] of WALLS) {
    const rows = copies.map(([who, read]) => { const r = read(fs.readFileSync(path.join(FIX, file))); const s = solidOf(r); return { who, r, a: areaOf(r), v: s.volume, closed: s.rep.report.closed }; });
    const worst = Math.max(...rows.map((x) => Math.max(Math.abs(x.a - area) / area, Math.abs(x.v - volume) / volume)));
    ok(rows.every((x) => x.closed && x.r.counts.triangles === rows[0].r.counts.triangles) && worst < 3e-3,
      `${file}: closed, area ${rows[0].a.toFixed(1)} (${area}), volume ${rows[0].v.toFixed(1)} (${volume}), within ${(worst * 100).toFixed(2)} %, ${rows[0].r.counts.triangles} triangles in ${rows.map((x) => x.who).join(', ')}`);
  }
  const mm = readStep(fs.readFileSync(path.join(FIX, 'fx545-disc-r100-h3.step'))), m = readStep(fs.readFileSync(path.join(FIX, 'fx545-disc-r100-h3-metres.step')));
  ok(m.unitMm === 1000 && Math.abs(m.tol - mm.tol) < 1e-6 && m.counts.triangles === mm.counts.triangles, `the disc in metres: the same tolerance (${m.tol.toFixed(4)} mm) and triangles (${m.counts.triangles}) as in millimetres`);
}

section('cc-step: a B-spline face with a pole row of constant u is turned the file\'s way (FX.622)');
{
  // geom.js hands such a surface to the tessellator with u and v swapped, which turns S.at's Su × Sv round. A bilinear patch whose
  // u = 0 row is one point (the apex): the file's normal is (A − apex) × (B − A), whatever the swap.
  const G = await import(path.join(REPO, 'lib/step/geom.js'));
  const T = await import(path.join(REPO, 'lib/step/tess.js'));
  const apex = [0, 0, 10], A = [10, 0, 0], B = [0, 10, 0];
  const S = G.bsplineSurface(1, 1, [[apex, apex], [A, B]], [0, 0, 1, 1], [0, 0, 1, 1]);
  const sub = (a, b) => a.map((x, k) => x - b[k]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const fileN = cross(sub(A, apex), sub(B, A));
  const lerp = (p, q, t) => p.map((x, k) => x + (q[k] - x) * t), edge = (p, q) => [0, 0.25, 0.5, 0.75].map((t) => lerp(p, q, t));
  const loop = [...edge(apex, A), ...edge(A, B), ...edge(B, apex)];
  const turn = (same) => { const r = T.faceTriangles(S, [{ pts: loop, outer: true, dir: 1 }], { sameSense: same, tol: 0.01 }); let pos = 0, neg = 0; for (const [a, b, c] of r.tris) { const d = dot(cross(sub(r.pos[b], r.pos[a]), sub(r.pos[c], r.pos[a])), fileN); if (d > 1e-12) pos++; else if (d < -1e-12) neg++; } return { pos, neg, n: r.tris.length }; };
  const t = turn(true), f = turn(false);
  ok(S.swapped && t.n > 0 && t.neg === 0 && t.pos > 0.9 * t.n && f.pos === 0 && f.neg > 0.9 * f.n,
    `swapped patch: same_sense .T. gives ${t.pos}/${t.n} triangles along the file's normal and ${t.neg} against it, .F. ${f.neg}/${f.n} against and ${f.pos} along (the rest have no area at the apex)`);
  // the real part (MIT, tmp/ors4-sw/samples, never committed): OpenCascade's volume 96.239 mm3, our .sldprt read 96.2
  const din = path.join(REPO, 'tmp/ors4-sw/samples/yann-ygn__solidworks-parts/DIN6798A__M8.STEP');
  if (!fs.existsSync(din)) console.log('  skip DIN6798A__M8.STEP (tmp/ors4-sw/samples not here)');
  else {
    const r = readStep(fs.readFileSync(din)), s = r.solids[0], P = s.positions, I = s.indices;
    const id = new Map(), w = [];
    for (let i = 0; i < P.length / 3; i++) { const k = [P[3 * i], P[3 * i + 1], P[3 * i + 2]].map((x) => Math.round(x * 1e4)).join(','); if (!id.has(k)) id.set(k, id.size); w.push(id.get(k)); }
    const seen = new Set(); let twice = 0, vol = 0;
    for (let t3 = 0; t3 < I.length; t3 += 3) {
      const [a, b, c] = [I[t3], I[t3 + 1], I[t3 + 2]];
      vol += (P[3 * a] * (P[3 * b + 1] * P[3 * c + 2] - P[3 * b + 2] * P[3 * c + 1]) - P[3 * a + 1] * (P[3 * b] * P[3 * c + 2] - P[3 * b + 2] * P[3 * c]) + P[3 * a + 2] * (P[3 * b] * P[3 * c + 1] - P[3 * b + 1] * P[3 * c])) / 6;
      for (const [x, y] of [[w[a], w[b]], [w[b], w[c]], [w[c], w[a]]]) { if (x === y) continue; const k = x * 1e7 + y; if (seen.has(k)) twice++; else seen.add(k); }
    }
    const sol = solidOf(r);
    ok(twice === 0 && Math.abs(vol - 96.2) / 96.2 < 1e-3 && Math.abs(sol.volume - 96.2) / 96.2 < 1e-3 && sol.rep.report.closed,
      `DIN6798A__M8.STEP: ${twice} directed edges used twice after welding (was 692), volume ${vol.toFixed(3)} mm3 (repaired ${sol.volume.toFixed(3)}; 96.2, was 88.9), ${r.counts.triangles} triangles`);
  }
}

section('cc-step: untrusted files');
{
  let n = 0, codes = 0, other = 0, partial = 0;
  for (const file of Object.keys(facts)) {
    const b = fs.readFileSync(path.join(FIX, file));
    for (let i = 1; i <= 40; i++) {
      const cut = b.subarray(0, Math.floor(b.length * i / 41));
      n++;
      try { const r = readStep(cut); if (r.solids.length) partial++; }
      catch (e) { if (e && /^step\.err\./.test(e.code || '')) codes++; else { other++; if (other < 4) console.log('    unexpected:', file, cut.length, e && e.stack ? e.stack.split('\n').slice(0, 2).join(' ') : e); } }
    }
  }
  ok(other === 0 && codes > 0, `${n} cut-off files: ${partial} read in part, ${codes} refused with a reason, nothing else thrown`);
  let seed = 11, other2 = 0;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const files = Object.keys(facts);
  for (let k = 0; k < 60; k++) {
    const b = Uint8Array.from(fs.readFileSync(path.join(FIX, files[k % files.length])));
    for (let j = 0; j < 12; j++) b[Math.floor(rnd() * b.length)] = Math.floor(rnd() * 256);
    try { readStep(b); } catch (e) { if (!/^step\.err\./.test(e.code || '')) { other2++; if (other2 < 4) console.log('    unexpected:', e && e.stack ? e.stack.split('\n').slice(0, 2).join(' ') : e); } }
  }
  ok(other2 === 0, '60 files with flipped bytes: read or refused with a reason, nothing else thrown');
  const code = (b) => { try { readStep(b); return 'read'; } catch (e) { return e.code || e.message; } };
  ok(code(new TextEncoder().encode('hello')) === 'step.err.not_step' && code(new Uint8Array(0)) === 'step.err.not_step' && code(new TextEncoder().encode('ISO-10303-21;\nHEADER;\nENDSEC;\nEND-ISO-10303-21;')) === 'step.err.bad_file'
    && code(new TextEncoder().encode("ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN'));\nENDSEC;\nDATA;\n#1=CARTESIAN_POINT('',(0.,0.,0.));\nENDSEC;\nEND-ISO-10303-21;")) === 'step.err.no_solids',
    'not STEP / empty / no DATA section / no solid in it: each its own reason');
}

section('cc-step: wire edges, only when asked (0.14 cvt-solidedge)');
{
  // a made-up file: one edge-based wireframe of two straight edges (0,0,0)-(10,0,0)-(10,5,0), in millimetres, no solid
  const wire = ['ISO-10303-21;', 'HEADER;', "FILE_DESCRIPTION((''),'2;1');", "FILE_NAME('w','2026-12-09T00:00:00',(''),(''),'','','');", "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));", 'ENDSEC;', 'DATA;',
    '#1 = ( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) );', '#2 = ( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) );', '#3 = ( NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT() );',
    "#4 = UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(0.00001),#1,'distance_accuracy_value','');",
    "#5 = ( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#4)) GLOBAL_UNIT_ASSIGNED_CONTEXT((#1,#2,#3)) REPRESENTATION_CONTEXT('Context','3D') );",
    "#10 = CARTESIAN_POINT('',(0.,0.,0.));", "#11 = CARTESIAN_POINT('',(10.,0.,0.));", "#12 = CARTESIAN_POINT('',(10.,5.,0.));",
    "#13 = VERTEX_POINT('',#10);", "#14 = VERTEX_POINT('',#11);", "#15 = VERTEX_POINT('',#12);",
    "#16 = DIRECTION('',(1.,0.,0.));", "#17 = VECTOR('',#16,1.);", "#18 = LINE('',#10,#17);",
    "#19 = DIRECTION('',(0.,1.,0.));", "#20 = VECTOR('',#19,1.);", "#21 = LINE('',#11,#20);",
    "#22 = EDGE_CURVE('',#13,#14,#18,.T.);", "#23 = EDGE_CURVE('',#14,#15,#21,.T.);",
    "#24 = CONNECTED_EDGE_SET('',(#22,#23));", "#25 = EDGE_BASED_WIREFRAME_MODEL('',(#24));",
    "#26 = EDGE_BASED_WIREFRAME_SHAPE_REPRESENTATION('',(#25),#5);", 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n');
  const bytes = new TextEncoder().encode(wire);
  let code = '';
  try { readStep(bytes); } catch (e) { code = e.code; }
  ok(code === 'step.err.no_solids', 'without { wires: true } a wire-only file is refused as before: ' + code);
  const r = readStep(bytes, { wires: true });
  const ends = r.wires.map((w) => [...w.points.slice(0, 3), ...w.points.slice(-3)].map((v) => Math.round(v * 1e6) / 1e6).join(','));
  ok(r.solids.length === 0 && r.wires.length === 2 && r.counts.wires === 2, 'with it: no solid, two wires');
  ok(ends[0] === '0,0,0,10,0,0' && ends[1] === '10,0,0,10,5,0', 'each wire runs from its start vertex to its end vertex, in mm: ' + ends.join(' | '));
  const { Model } = await import(path.join(REPO, 'public_html/assets/apps/modelcraft/dev/model.js'));
  const SI2 = await import(path.join(REPO, 'public_html/assets/apps/modelcraft/dev/io/step-import.js'));
  const m = new Model();
  const x = m.change('import', (mm) => SI2.importStep(mm, SI2.readStepFile(bytes, { wires: true }), 'wire'), [m.root.id]);
  ok(x.report.curves === 2 && x.report.solids === 0 && x.def.edges.size === 2 && x.def.faces.size === 0, `ModelCraft draws them as edges that bound no face: ${x.def.edges.size} edges, ${x.def.faces.size} faces`);
}

section('cc-step: PMI (lib/step/pmi.js) on the faces of the part (MW.952)');
{
  const { readStepPmi, hasPmi } = await import(path.join(REPO, 'lib/step/pmi.js'));
  // our own small file: a cube face with a flatness frame, a datum, a toleranced diameter and a drawn polyline
  const text = `ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('AP242_MANAGED_MODEL_BASED_3D_ENGINEERING_MIM_LF'));\nENDSEC;\nDATA;
#1=(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.));
#2=ADVANCED_FACE('',(),$,.T.);
#3=ADVANCED_FACE('',(),$,.T.);
#4=ADVANCED_FACE('',(),$,.T.);
#10=SHAPE_ASPECT('','',$,.T.);
#11=GEOMETRIC_ITEM_SPECIFIC_USAGE('','',#10,$,#2);
#12=(LENGTH_MEASURE_WITH_UNIT()MEASURE_REPRESENTATION_ITEM()MEASURE_WITH_UNIT(LENGTH_MEASURE(0.05),#1)REPRESENTATION_ITEM(''));
#13=FLATNESS_TOLERANCE('F1','',#12,#10);
#20=DATUM_FEATURE('',$,$,.T.);
#21=DATUM('',$,$,.F.,'A');
#22=SHAPE_ASPECT_RELATIONSHIP('',$,#20,#21);
#23=ITEM_IDENTIFIED_REPRESENTATION_USAGE('',$,#20,$,SET_REPRESENTATION_ITEM((#3)));
#24=DATUM_REFERENCE_COMPARTMENT('',$,$,.F.,#21,$);
#25=DATUM_SYSTEM('',$,$,.F.,(#24));
#26=(GEOMETRIC_TOLERANCE('P','',#12,#30)GEOMETRIC_TOLERANCE_WITH_DATUM_REFERENCE((#25))GEOMETRIC_TOLERANCE_WITH_MODIFIERS((.MAXIMUM_MATERIAL_REQUIREMENT.))POSITION_TOLERANCE());
#27=TOLERANCE_ZONE('','',$,$,(#26),#28);
#28=TOLERANCE_ZONE_FORM('cylindrical or circular');
#30=COMPOSITE_SHAPE_ASPECT('','',$,.T.);
#31=SHAPE_ASPECT_RELATIONSHIP('',$,#30,#32);
#32=SHAPE_ASPECT('','',$,.T.);
#33=GEOMETRIC_ITEM_SPECIFIC_USAGE('','',#32,$,#4);
#40=DIMENSIONAL_SIZE(#30,'diameter');
#41=(LENGTH_MEASURE_WITH_UNIT()MEASURE_REPRESENTATION_ITEM()MEASURE_WITH_UNIT(LENGTH_MEASURE(12.),#1)REPRESENTATION_ITEM('nominal value'));
#42=SHAPE_DIMENSION_REPRESENTATION('',(#41),$);
#43=DIMENSIONAL_CHARACTERISTIC_REPRESENTATION(#40,#42);
#44=(LENGTH_MEASURE_WITH_UNIT()MEASURE_WITH_UNIT(LENGTH_MEASURE(-0.1),#1));
#45=(LENGTH_MEASURE_WITH_UNIT()MEASURE_WITH_UNIT(LENGTH_MEASURE(0.2),#1));
#46=TOLERANCE_VALUE(#44,#45);
#47=PLUS_MINUS_TOLERANCE(#46,#40);
#50=CARTESIAN_POINT('',(0.,0.,0.));
#51=CARTESIAN_POINT('',(5.,0.,0.));
#52=POLYLINE('',(#50,#51));
#53=GEOMETRIC_CURVE_SET('',(#52));
#54=ANNOTATION_CURVE_OCCURRENCE('note 1',(),#53);
#55=DRAUGHTING_CALLOUT('note 1',(#54));
ENDSEC;\nEND-ISO-10303-21;\n`;
  const p = readStepPmi(new TextEncoder().encode(text));
  ok(hasPmi(p) && p.tolerances.length === 2 && p.dims.length === 1 && p.datums.length === 1, `read: ${p.tolerances.length} frames, ${p.dims.length} dimension, ${p.datums.length} datum`);
  const f = p.tolerances.find((t) => t.char === 'flatness'), q = p.tolerances.find((t) => t.char === 'position');
  ok(f && f.tol === 0.05 && f.faces.join() === '2', 'flatness 0.05 on its face');
  ok(q && q.dia && q.mod === 'M' && q.datums.map((d) => d.letter).join() === 'A' && q.faces.join() === '4', 'position: cylindrical zone, MMC, datum A, the faces of a composite aspect');
  ok(p.datums[0].letter === 'A' && p.datums[0].faces.join() === '3', 'datum A on its face (a wrapped set of items)');
  const d = p.dims[0];
  ok(d.type === 'diameter' && d.value === 12 && d.plus === 0.2 && d.minus === -0.1, 'diameter 12 +0.2 −0.1');
  ok(p.drawn.length === 1 && p.drawn[0].strokes.join() === '0,0,0,5,0,0', 'the drawn callout as lines, once');
  ok(!hasPmi(readStepPmi(fs.readFileSync(path.join(FIX, 'box-inch.step')))), 'a file without PMI: nothing');
  ok(!hasPmi(readStepPmi(new TextEncoder().encode('not a STEP file'))), 'not STEP: nothing, no error');
  let threw = 0;
  // (from inside the data section: lib/ifc/step.js itself does not return on a file cut right after the word DATA)
  for (let cut = text.indexOf('#1=') + 3; cut < text.length; cut += 137) try { readStepPmi(new TextEncoder().encode(text.slice(0, cut))); } catch { threw++; }
  ok(threw === 0, 'cut off anywhere: no error');

  // public test models with PMI (NIST, US government work): testfiles/step-pmi, outside git
  const DIR = path.resolve(REPO, '../testfiles/step-pmi');
  if (!fs.existsSync(DIR)) console.log('  (skipped: no testfiles/step-pmi here)');
  else {
    const P = await import(DEV + 'part.js'), K = await import(DEV + 'kernel.js'), PM = await import(DEV + 'part-pmi.js');
    for (const [file, want] of [['nist_ftc_11_asme1_ap242-e2.stp', { flat: 0.3, dia: 32, pm: 0.3, n: 12 }], ['nist_ctc_03_asme1_ap242-e2.stp', { flat: 0.127, dia: 38.1, pm: 0.127, n: 28 }]]) {
      const bytes = fs.readFileSync(path.join(DIR, file)), st = readStep(bytes), fixed = MI.repairMesh(MI.meshFromStep(st));
      const part = P.newPart();
      P.addFeature(part, 'import', { file, mesh: MI.encodeMesh(fixed), units: 'mm', up: 'z', op: 'add', report: fixed.report });
      const regen = K.regenerate(part, M, { checkpoints: false });
      const made = PM.applyPmi(part, regen, readStepPmi(bytes), st.solids, { source: 'STEP AP242' });
      const faceOf = (ref) => regen.faces.find((x) => x.name === ref.name)?.type;
      const fl = part.annotations.find((a) => a.char === 'flatness'), dia = part.annotations.find((a) => a.kind === 'dim' && a.mode === 'diameter' && Math.abs(a.val - want.dia) < 0.01);
      ok(fl && fl.tol === want.flat && faceOf(fl.on.ref) === 'plane', `${file}: flatness ${want.flat} on a flat face`);
      ok(dia && dia.plus === want.pm && Math.abs(dia.minus) === want.pm && faceOf(dia.refs[0].ref) === 'cylinder', `${file}: diameter ${want.dia} ±${want.pm} on a round face`);
      ok(part.annotations.length === want.n && !made.left.some((x) => x.code === 'no_face' || x.code === 'refused'), `${file}: ${part.annotations.length} annotations, none without its face (${JSON.stringify(made.left)})`);
      const back = P.readPart(P.toJSON(part));
      ok(back.annotations.length === want.n && back.pmi.drawn.length === made.drawn, `${file}: saved and read back (${made.drawn} drawn callouts)`);
    }
  }
}

section('cc-step: the copies');
{
  let okSync = true;
  try { execFileSync(process.execPath, [path.join(REPO, 'tools/step/sync.mjs'), '--check'], { encoding: 'utf8' }); } catch { okSync = false; }
  ok(okSync, 'tools/step/sync.mjs --check: PartCraft, ModelCraft and BimCraft hold the library as it is');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
