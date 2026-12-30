#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-plate-read.mjs — a plate read back as sketch, Extrude, Holes and patterns (MW.1524, dev/plate-read.js): outline pieces,
 * hole kinds, grouping (gaps, partial arcs), rounding, scan noise at three levels, refusals.  node tools/partcraft-test/test-plate-read.mjs [--only=a,b]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { plate, briefPlate, roundedRect, gridAt, ringAt, dense, noisy, thin, flip } from './plate-fixtures.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;
const I = await import(DEV + 'i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL('lang/en.json', DEV), 'utf8')) });
const { default: Module } = await import(pathToFileURL(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href);
const M = await Module(); M.setup();
const P = await import(DEV + 'part.js'), K = await import(DEV + 'kernel.js'), X = await import(DEV + 'export.js'), MI = await import(DEV + 'meshimport.js');
const R = await import(DEV + 'plate-read.js');
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
let pass = 0, failed = 0;
const ok = (c, msg) => { if (c) pass++; else { failed++; console.log('FAIL', msg); } };
const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;
const group = async (name, run) => { if (only && !only.includes(name)) return; const t0 = Date.now(); try { await run(); } catch (e) { failed++; console.log('FAIL', name, e.stack); } console.log(name, ((Date.now() - t0) / 1000).toFixed(1) + ' s'); };

const regen = (part) => { const r = K.regenerate(part, M); const bad = [...r.results.entries()].filter(([, v]) => v.status !== 'ok').map(([k, v]) => k + ' ' + v.message); return { r, bad }; };
const meshOf = (part) => { const { r, bad } = regen(part); if (bad.length) throw new Error(bad.join('; ')); return { positions: Float64Array.from(r.mesh.positions), indices: Uint32Array.from(r.mesh.indices) }; };
const stl = (mesh) => { const m = MI.readStl(X.stlBinary(mesh, 'p')); return { positions: m.positions, indices: m.indices }; };
const welded = (m) => noisy(m, 0);
const count = (read, type) => (read.loops[0].pieces || []).filter((p) => p.type === type).length;
const said = (read) => read.ok ? JSON.stringify({ T: read.thickness, size: read.size, loops: read.loops.map((l) => (l.circle ? 'circle' : l.pieces.map((p) => p.type[0]).join(''))), groups: read.groups.map((g) => g.type + ':' + g.holes.length + ':' + g.holes[0].kind + ':' + g.holes[0].d) }) : read.why + ' ' + JSON.stringify(read.vars);

/** Build what was read into a new part and rebuild it; the volume and the distances against the file. */
function build(read, label) {
  const part = P.newPart(label); part.resolution = 256;
  const made = R.buildPlate(P, part, read);
  const { r, bad } = regen(part);
  ok(!bad.length, label + ': rebuilds (' + bad.join('; ') + ')');
  const check = R.checkPlate(read, { positions: r.mesh.positions, indices: r.mesh.indices }, r.stats.volume);
  return { part, made, check, volume: r.stats.volume };
}

function expectBrief(read, label, { sizeTol = 1e-6 } = {}) {
  ok(read.ok, label + ': read (' + said(read) + ')');
  if (!read.ok) return;
  ok(near(read.thickness, 6, sizeTol) && near(read.size[0], 120, sizeTol) && near(read.size[1], 80, sizeTol), label + ': 120 x 80 x 6 (' + said(read) + ')');
  ok(count(read, 'line') === 4 && count(read, 'arc') === 4, label + ': 4 lines 4 arcs (' + said(read) + ')');
  ok(read.loops[0].pieces.filter((p) => p.type === 'arc').every((p) => near(p.r, 10, Math.max(sizeTol, 0.051))), label + ': corners r10 ' + read.loops[0].pieces.filter((p) => p.type === 'arc').map((p) => p.r.toFixed(3)));
  ok(read.loops.length === 2 && (read.loops[1].pieces || []).length === 4, label + ': the slot (' + said(read) + ')');
  const g = read.groups.find((x) => x.type === 'grid'), c = read.groups.find((x) => x.type === 'circle');
  ok(read.groups.length === 2 && g && c, label + ': a grid and a circle (' + said(read) + ')');
  if (g && c) {
    ok(g.holes.length === 12 && g.nx * g.ny === 12 && near(g.dx, 25, sizeTol + 0.01) && near(g.dy, 25, sizeTol + 0.01) && near(g.holes[0].d, 5, 0.051), label + ': 4 x 3 at 25, d5');
    ok(c.holes.length === 6 && c.angle === 360 && near(c.r, 25, sizeTol + 0.02) && c.holes[0].kind === 'cbore' && near(c.holes[0].d, 6.6, 0.051) && near(c.holes[0].cboreD, 11, 0.051) && near(c.holes[0].cboreDepth, 3, sizeTol + 0.02), label + ': six counterbored on 50 (' + JSON.stringify([c.r, c.holes[0]]) + ')');
  }
}

const brief = briefPlate(P), briefMesh = meshOf(brief);

await group('brief', async () => {
  const read = R.readPlate(stl(briefMesh));
  expectBrief(read, 'STL', { sizeTol: 0.001 });
  if (!read.ok) return;
  const b = build(read, 'Built');
  console.log('  STL distance max', b.check.max.toFixed(4), 'mean', b.check.mean.toFixed(4), 'volume', b.check.volumeDiff?.toFixed(5), 'dof', b.made.dof, 'conflicts', b.made.conflicts);
  ok(b.check.ok && b.check.max < 0.05, 'STL: distance');
  ok(b.made.holes.length === 2 && b.made.patterns.length === 2 && b.made.patterns.map((f) => f.type).sort().join() === 'cpattern,lpattern', 'STL: two holes, two patterns');
  ok(b.made.conflicts === 0 && b.made.dof === 0, 'STL: the outline sketch is fully defined (' + b.made.dof + ')');
  // editable: the grid step to 30 and the corner radius to 12
  const lp = b.made.patterns.find((f) => f.type === 'lpattern');
  lp.spacing = Math.sign(lp.spacing) * 28;
  const rad = b.made.sketch.sketch.constraints.filter((k) => k.type === 'radius');
  const corner = rad.find((k) => Math.abs(k.value - 10) < 0.01);
  corner.value = 12;
  const { solveSketch } = await import(DEV + 'solver.js');
  const s = solveSketch(b.made.sketch.sketch);
  ok(s.ok, 'STL: the sketch solves with radius 12');
  const after = regen(b.part);
  ok(!after.bad.length && after.r.stats.volume < b.volume, 'STL: rebuilds with 28 and r12 (' + after.bad.join('; ') + ' ' + after.r.stats?.volume + ')');
  const again = R.readPlate(stl({ positions: after.r.mesh.positions, indices: after.r.mesh.indices }));
  ok(again.ok && near(again.size[0], 120, 0.01) && again.loops[0].pieces.filter((p) => p.type === 'arc').every((p) => near(p.r, 12, 0.02)), 'STL: read again, r12 (' + said(again) + ')');
  ok(again.ok && again.groups.some((g) => g.type === 'grid' && near(g.dx, 28, 0.02) || near(g.dy || 0, 28, 0.02)), 'STL: read again, a step of 28 (' + said(again) + ')');
});

await group('noise', async () => {
  const coarse = briefPlate(P); coarse.resolution = 48;
  const d = dense(flip(welded(stl(meshOf(coarse)))), 2.2);
  console.log('  dense triangles', d.indices.length / 3);
  for (const sigma of [0.02, 0.05, 0.1]) {
    let m = noisy(d, sigma);
    if (sigma === 0.05) m = thin(m, 0.3, 6);
    const read = R.readPlate(m), label = 'noise ' + sigma;
    console.log('  ', label, said(read));
    expectBrief(read, label, { sizeTol: sigma < 0.1 ? 0.101 : 0.2 });
    if (!read.ok) continue;
    const b = build(read, label);
    console.log('   distance max', b.check.max.toFixed(3), 'mean', b.check.mean.toFixed(3), 'noise read', read.noise.toFixed(3), 'closed', read.closed, 'coverage', read.coverage.join(' '), 'dof', b.made.dof);
    ok(b.check.ok, label + ': passes the distance gate');
  }
});

await group('shapes', async () => {
  // an L-shaped outline with one hole
  const pts = [[0, 0], [80, 0], [80, 30], [30, 30], [30, 60], [0, 60]];
  const L = [...pts.map(([x, y], i) => ({ id: 'p' + i, type: 'point', x, y })), ...pts.map((_, i) => ({ id: 'l' + i, type: 'line', p1: 'p' + i, p2: 'p' + ((i + 1) % 6) }))];
  let read = R.readPlate(stl(meshOf(plate(P, { outline: L, thickness: 5, holes: [{ at: [[15, 15]], d: 8 }] }))));
  ok(read.ok && count(read, 'line') === 6 && read.groups.length === 1 && read.groups[0].type === 'single' && read.holes[0].d === 8, 'L: ' + said(read));
  if (read.ok) { const b = build(read, 'L'); ok(b.check.ok && b.made.patterns.length === 0 && b.made.dof === 0, 'L: built, dof ' + b.made.dof + ' max ' + b.check.max); }
  // hole kinds: blind, countersunk, blind counterbored; a grid with one gap (skip); a row; a partial arc; a rotated plate
  read = R.readPlate(stl(meshOf(plate(P, { outline: roundedRect(100, 70, 0), thickness: 8, holes: [{ at: [[-35, 20]], d: 6, through: false, depth: 5 }, { at: [[35, 20]], d: 5, kind: 'csink', csinkD: 9, csinkAngle: 90 }, { at: [[0, -20]], d: 4, kind: 'cbore', cboreD: 8, cboreDepth: 2, through: false, depth: 6 }] }))));
  ok(read.ok, 'kinds: ' + said(read));
  if (read.ok) {
    const h = (k, th) => read.holes.find((q) => q.kind === k && q.through === th);
    ok(h('simple', false) && near(h('simple', false).depth, 5, 0.02) && h('simple', false).d === 6, 'blind 6 deep 5 ' + JSON.stringify(read.holes));
    ok(h('csink', true) && h('csink', true).csinkAngle === 90 && near(h('csink', true).csinkD, 9, 0.11), 'countersunk 9 at 90 ' + JSON.stringify(h('csink', true)));
    ok(h('cbore', false) && near(h('cbore', false).cboreDepth, 2, 0.02) && near(h('cbore', false).depth, 6, 0.02) && h('cbore', false).cboreD === 8, 'blind counterbored ' + JSON.stringify(h('cbore', false)));
    const b = build(read, 'kinds'); ok(b.check.ok, 'kinds: distance ' + b.check.max + ' ' + b.check.volumeDiff);
  }
  const gaps = gridAt(5, 3, 15).filter((_, i) => i !== 0);
  read = R.readPlate(stl(meshOf(plate(P, { outline: roundedRect(100, 70, 0), thickness: 4, holes: [{ at: gaps, d: 4 }] }))));
  ok(read.ok && read.groups.length === 1 && read.groups[0].type === 'grid' && read.groups[0].holes.length === 14, 'grid with a gap: ' + said(read));
  if (read.ok) { const b = build(read, 'gap'); ok(b.check.ok && b.made.patterns[0].skip?.length === 1, 'gap: built with one left out ' + b.check.max + ' ' + b.check.volumeDiff); }
  read = R.readPlate(stl(meshOf(plate(P, { outline: roundedRect(100, 70, 0), thickness: 4, holes: [{ at: [[-30, -20], [-10, -20], [10, -20], [30, -20]], d: 4 }, { at: ringAt(5, 30, 0, 150).map(([x, y]) => [x, y + 5]), d: 3 }, { at: [[-40, 20], [40, 25]], d: 7 }] }))));
  ok(read.ok, 'row and arc: ' + said(read));
  if (read.ok) {
    const row = read.groups.find((g) => g.type === 'row'), arc = read.groups.find((g) => g.type === 'circle');
    ok(row && row.holes.length === 4 && near(row.step, 20, 0.02), 'row of 4 at 20');
    ok(arc && arc.holes.length === 5 && near(arc.angle, 120, 0.5) && near(arc.r, 15, 0.02), 'partial arc of 5 ' + JSON.stringify(arc && [arc.angle, arc.r]));
    ok(read.groups.filter((g) => g.type === 'single').length === 2, 'two stay single');
    const b = build(read, 'row'); ok(b.check.ok, 'row and arc: distance ' + b.check.max + ' ' + b.check.volumeDiff);
  }
  // turned in the plane and tilted in space: the sketch lies on the plate's own plane
  const m = meshOf(plate(P, { outline: roundedRect(60, 40, 5), thickness: 4, holes: [{ at: [[-20, -10], [0, -10], [20, -10]], d: 4 }] }));
  const q = m.positions.slice();
  for (let i = 0; i < q.length; i += 3) { let [x, y, z] = [q[i], q[i + 1], q[i + 2]], c = Math.cos(0.3), s = Math.sin(0.3); [x, z] = [x * c + z * s, -x * s + z * c]; c = Math.cos(0.5); s = Math.sin(0.5); [y, z] = [y * c - z * s, y * s + z * c]; q.set([x + 7, y + 3, z - 2], i); }
  read = R.readPlate(stl({ positions: q, indices: m.indices }));
  ok(read.ok && near(read.thickness, 4, 0.01) && near(Math.max(...read.size), 60, 0.02) && read.groups[0]?.type === 'row', 'tilted: ' + said(read));
  if (read.ok) { const b = build(read, 'tilted'); ok(b.check.ok, 'tilted: distance ' + b.check.max + ' ' + b.check.volumeDiff); }
});

await group('under', async () => {
  // holes that open on the bottom face: counterbored, blind, countersunk
  const read = R.readPlate(stl(meshOf(plate(P, { outline: roundedRect(100, 60, 0), thickness: 8, holes: [{ face: 'start', at: [[-30, 10]], d: 5, kind: 'cbore', cboreD: 9, cboreDepth: 3 }, { face: 'start', at: [[0, -15]], d: 6, through: false, depth: 4 }, { face: 'start', at: [[30, 12]], d: 4, kind: 'csink', csinkD: 8, csinkAngle: 82 }] }))));
  ok(read.ok && read.holes.length === 3, 'under: ' + said(read));
  if (read.ok) { const b = build(read, 'under'); ok(b.check.ok && b.check.max < 0.05, 'under: distance ' + b.check.max + ' ' + b.check.volumeDiff + ' ' + JSON.stringify(read.holes.map((h) => [h.kind, h.side, h.depth, h.cboreDepth, h.csinkAngle]))); }
});

await group('exact', async () => {
  // the same features on the exact kernel
  const read = R.readPlate(stl(briefMesh)), b = build(read, 'for exact');
  const { openKernels } = await import('../partcraft-cli/kernels.mjs');
  const exact = await (await openKernels(DEV, path.join(REPO, 'public_html/assets/vendor'))).open('exact');
  const text = await exact.step(b.part);
  ok(!!text && (text.match(/CYLINDRICAL_SURFACE/g) || []).length >= 24, 'exact kernel builds it: ' + (text || '').length + ' bytes, ' + ((text || '').match(/CYLINDRICAL_SURFACE/g) || []).length + ' cylinders');
});

await group('refusals', async () => {
  const prism = (pts, depth, plane = 'front') => { const part = P.newPart('x'); const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: plane }, sketch: { entities: [...pts.map(([x, y], i) => ({ id: 'p' + i, type: 'point', x, y })), ...pts.map((_, i) => ({ id: 'l' + i, type: 'line', p1: 'p' + i, p2: 'p' + ((i + 1) % pts.length) }))], constraints: [] } }); P.addFeature(part, 'extrude', { sketch: sk.id, depth }); return stl(meshOf(part)); };
  const bent = R.readPlate(prism([[0, 0], [60, 0], [60, 3], [3, 3], [3, 30], [0, 30]], 40));
  ok(!bent.ok && bent.why === 'not_flat', 'bent bracket: ' + said(bent));
  const step = R.readPlate(prism([[0, 0], [60, 0], [60, 10], [30, 10], [30, 5], [0, 5]], 40));
  ok(!step.ok && step.why === 'steps', 'stepped block: ' + said(step));
  const cube = R.readPlate(prism([[0, 0], [30, 0], [30, 30], [0, 30]], 30));
  ok(!cube.ok && cube.why === 'too_thick', 'a cube: ' + said(cube));
  const taper = R.readPlate(prism([[0, 0], [60, 0], [55, 8], [5, 8]], 40));
  ok(!taper.ok, 'tapered sides: ' + said(taper));
  const open = stl(briefMesh); const half = { positions: open.positions, indices: open.indices.slice(0, 300) };
  const o = R.readPlate(half);
  ok(!o.ok, 'a few triangles: ' + said(o));
});

console.log(`test-plate-read: ${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
