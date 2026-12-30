#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-geom-check.mjs — 0.14 MW.228: geom-check.js (Check geometry) on made meshes; also writes the STL fixtures of the browser run
 * (fixtures/gc-*.stl). Cases: a clean box and a box with a boss; two cubes through each other; a loose small shell; a box with a
 * triangle missing and one flipped (read as a file: repaired, the report kept); an open box (a side missing: the rim); an OPEN mesh
 * and a flipped face fed straight in; a fold; a sliver; an inside-out shell; timing of the quick part on 500 000 triangles.
 *   node tools/partcraft-test/test-geom-check.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.join(HERE, '../../public_html/assets/apps/partcraft/dev/');
const G = await import(DEV + 'geom-check.js');
const MI = await import(DEV + 'meshimport.js');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));

// a box as 12 triangles, outward, corners x0..x1 etc.
function box(x0, y0, z0, x1, y1, z1) {
  const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const f = [[0, 3, 2], [0, 2, 1], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return f.map((t) => t.map((i) => c[i]));
}
const mesh = (tris) => { const P = new Float64Array(tris.length * 9), I = new Uint32Array(tris.length * 3); tris.forEach((t, i) => t.forEach((p, k) => { P.set(p, i * 9 + k * 3); I[i * 3 + k] = i * 3 + k; })); return { positions: P, indices: I }; };
const kinds = (r) => Object.fromEntries(r.faults.map((f) => [f.kind, f.count]));
const stl = (tris) => { const b = Buffer.alloc(84 + 50 * tris.length); b.write('gc fixture', 0); b.writeUInt32LE(tris.length, 80); tris.forEach((t, i) => { const o = 84 + 50 * i; for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) b.writeFloatLE(t[j][a], o + 12 + 12 * j + 4 * a); }); return b; };
const FX = path.join(HERE, 'fixtures');
const save = (n, tris) => fs.writeFileSync(path.join(FX, n), stl(tris));

// 1 clean box, 10 × 20 × 30
let r = G.checkBody(mesh(box(0, 0, 0, 10, 20, 30)));
ok(r.closed && r.faults.length === 0 && near(r.volume, 6000), 'clean box: closed, no faults, volume 6000 (' + r.volume + ')');
// the same with shared points (indexed)
{ const P = [0, 0, 0, 10, 0, 0, 10, 20, 0, 0, 20, 0, 0, 0, 30, 10, 0, 30, 10, 20, 30, 0, 20, 30], I = [0, 3, 2, 0, 2, 1, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
  r = G.checkBody({ positions: Float64Array.from(P), indices: Uint32Array.from(I) }, { welded: true });
  ok(r.closed && !r.faults.length && near(r.volume, 6000), 'indexed box (welded: true) clean'); }

// 2 two cubes through each other as one shell: cube A 0..10, cube B 5..15 (offset in all axes), faces of both in one mesh
const cross = [...box(0, 0, 0, 10, 10, 10), ...box(5, 5, 5, 15, 15, 15)];
r = G.checkBody(mesh(cross));
ok(kinds(r).selfcross > 0 && r.faults.find((f) => f.kind === 'selfcross').tris.length > 0, 'two cubes through each other: crossing faces ' + kinds(r).selfcross);
ok(kinds(r).loose === 1, 'those two cubes are two pieces: loose 1 (they are not joined by an edge)');
save('gc-crossing-cubes.stl', cross);

// 3 a loose small shell inside a box
const loose = [...box(0, 0, 0, 20, 20, 20), ...box(8, 8, 8, 10, 10, 10)];
r = G.checkBody(mesh(loose));
ok(kinds(r).loose === 1 && !kinds(r).selfcross, 'loose small shell: loose 1, no crossing (' + JSON.stringify(kinds(r)) + ')');
ok(near(r.volume, 8000 + 8) , 'volume adds the small shell (' + r.volume + '): a shell inside a solid reads as inverted only when turned in');
save('gc-loose-shell.stl', loose);

// 4 box with a triangle removed and one flipped: as a file it is repaired and the report is kept
const damaged = box(0, 0, 0, 10, 10, 10).slice(); damaged.splice(3, 1); damaged[7] = [damaged[7][0], damaged[7][2], damaged[7][1]];
save('gc-hole-flip.stl', damaged);
{
  const rd = await MI.readMeshFile(new Uint8Array(fs.readFileSync(path.join(FX, 'gc-hole-flip.stl'))), 'gc-hole-flip.stl');
  const fixed = MI.repairMesh(rd);
  ok(fixed.report.closed && fixed.report.holesFilled === 1 && fixed.report.flipped === 1, 'file with a hole and a flipped face opens closed: holes filled 1, flipped 1 (' + JSON.stringify([fixed.report.holesFilled, fixed.report.flipped]) + ')');
  r = G.checkBody(fixed, { welded: true });
  ok(r.closed && !r.faults.length && near(r.volume, 1000), 'and checks clean after the repair, volume 1000 (' + r.volume + ')');
  const direct = G.checkBody(mesh(damaged));
  ok(!direct.closed && kinds(direct).open === 3 && kinds(direct).flipped > 0, 'the same mesh fed straight in: open + flipped reported (' + JSON.stringify(kinds(direct)) + ')');
  ok(direct.faults.find((f) => f.kind === 'open').loops.length === 1, 'one rim (loop) around the missing triangle');
}

// 5 a box that cannot be closed. One whole flat side missing is filled by the repair (a flat rim is a hole it closes), so two sides
// that meet are left out: the rim bends and is too wide to fill
const openBox = box(0, 0, 0, 10, 10, 10).filter((t, i) => i > 1 && i !== 4 && i !== 5);   // bottom and front gone
save('gc-open-box.stl', openBox);
{
  const rd = await MI.readMeshFile(new Uint8Array(fs.readFileSync(path.join(FX, 'gc-open-box.stl'))), 'gc-open-box.stl');
  const fixed = MI.repairMesh(rd);
  ok(!fixed.report.closed, 'open box stays open after repair (holes left ' + fixed.report.holesLeft + ', filled ' + fixed.report.holesFilled + ')');
  r = G.checkBody(fixed, { welded: true });
  const o = r.faults.find((f) => f.kind === 'open');
  ok(o && o.loops.length === 1 && near(o.loops[0].length, 60, 1e-4) && o.loops[0].edges.length === o.loops[0].count, 'its opening: one rim 60 long, edges to paint ' + (o && o.loops[0].length));
}

// 6 an open mesh and a flipped face fed to checkBody (the app cannot hold such a body)
{ const flip = box(0, 0, 0, 10, 10, 10); flip[2] = [flip[2][0], flip[2][2], flip[2][1]];
  r = G.checkBody(mesh(flip)); ok(r.closed && kinds(r).flipped > 0 && r.volume === null, 'flipped face: reported, closed but no volume claimed (' + JSON.stringify(kinds(r)) + ')');
  const allFlip = box(0, 0, 0, 10, 10, 10).map((t) => [t[0], t[2], t[1]]);
  r = G.checkBody(mesh(allFlip)); ok(kinds(r).inverted === 1, 'a box turned inside out: inverted 1'); }

// 7 non-manifold: a fin of a third face on an edge
{ const t = box(0, 0, 0, 10, 10, 10); t.push([[0, 0, 0], [10, 0, 0], [5, -5, -5]]);
  r = G.checkBody(mesh(t)); ok(kinds(r).nonmanifold >= 1, 'a face added on a shared edge: nonmanifold ' + kinds(r).nonmanifold); }

// 8 sliver and folded faces
{ const t = box(0, 0, 0, 10, 10, 10); t.push([[20, 0, 0], [30, 0, 0], [25, 0, 0]]);
  r = G.checkBody(mesh(t), { minSize: 0.01 }); ok(kinds(r).sliver === 1 && r.faults.find((f) => f.kind === 'sliver').worst === 0, 'a face of no area: sliver 1');
  // a fold: two triangles sharing an edge, laid back on each other
  const fold = mesh([[[0, 0, 0], [10, 0, 0], [0, 10, 0]], [[10, 0, 0], [0, 0, 0], [0, 10, 0.05]]]);
  r = G.checkBody(fold); ok(kinds(r).fold === 1, 'faces folded back on a neighbour (under 1°): fold 1 (' + JSON.stringify(kinds(r)) + ')'); }

// 9 box with a boss (a clean body with a feature): volume right
{ const b = [...box(0, 0, 0, 20, 20, 10)]; // not welded to a boss at the top: build as one shell with a real union is out of scope here
  r = G.checkBody(mesh(b)); ok(near(r.volume, 4000), 'plain block volume 4000'); }

// 10 timing of the quick part on 500 000 triangles (an indexed grid-shaped closed surface: a torus-like sheet closed by wrapping)
{ const n = 500, m = 500, nv = n * m, P = new Float64Array(nv * 3), I = new Uint32Array(n * m * 6);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const u = i / n * 2 * Math.PI, v = j / m * 2 * Math.PI, R = 10 + 3 * Math.cos(v); P.set([R * Math.cos(u), R * Math.sin(u), 3 * Math.sin(v)], (i * m + j) * 3); }
  let k = 0; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = ((i + 1) % n) * m + j, c = ((i + 1) % n) * m + (j + 1) % m, d = i * m + (j + 1) % m; I.set([a, b, c, a, c, d], k); k += 6; }
  const body = { positions: P, indices: I };
  G.checkBody({ positions: P.subarray(0, 300), indices: Uint32Array.of(0, 1, 2) }, { quick: true, welded: true });
  const t0 = performance.now(); r = G.checkBody(body, { quick: true, welded: true }); const ms = performance.now() - t0;
  console.log('     quick part, ' + I.length / 3 + ' triangles: ' + ms.toFixed(0) + ' ms (limit set in geom-check.js: ' + G.QUICK_MAX_TRIS + ' triangles)');
  ok(r.closed && !r.faults.length, 'the 500 000 triangle torus is closed and clean');
  ok(ms < 5000, 'quick part finishes (' + ms.toFixed(0) + ' ms)');
}


// 11. (0.16 MW.1141) groupByTag: every triangle of a fault is counted by its tag, not only the first LIST_MAX
{
  const n = 2600, P = new Float64Array(n * 9), I = new Uint32Array(n * 3);
  for (let i = 0; i < n; i++) { P.set([i * 10, 0, 0, i * 10 + 1e-5, 0, 0, i * 10, 1e-5, 0], i * 9); I.set([i * 3, i * 3 + 1, i * 3 + 2], i * 3); }
  const r = G.checkBody({ positions: P, indices: I }, { quick: false, welded: true, minSize: 0.01 });
  const sl = r.faults.find((f) => f.kind === 'sliver');
  ok(sl && sl.count === n && sl.tris.length === G.LIST_MAX, 'sliver: count ' + (sl && sl.count) + ' listed ' + (sl && sl.tris.length) + ' (LIST_MAX unchanged)');
  const groups = G.groupByTag(sl, (t) => (t % 4 === 3 ? -1 : t % 4));
  ok(groups.length === 4 && groups.reduce((a, g) => a + g.count, 0) === n, 'groups count every triangle: ' + groups.map((g) => g.tag + ':' + g.count).join(' '));
  ok(groups[groups.length - 1].tag === null && groups[groups.length - 1].count === n / 4, 'untagged triangles are one group, last');
  ok(groups.every((g) => g.tris.length <= G.LIST_MAX) && groups.every((g) => g.tris.every((t) => (g.tag === null ? t % 4 === 3 : t % 4 === g.tag))), 'each group lists only its own triangles');
  ok(!('allTris' in JSON.parse(JSON.stringify(sl))), 'the full set is not part of the plain fault');
}

// 12. (0.16 MW.1374) surfaces: the gaps between their free edges, on made surfaces and made meshes / edge chains
{
  const N = await import(DEV + 'nurbs/index.js'), J = await import(DEV + 'geom-join.js');
  const plane = (a, b, c, d) => ({ degU: 1, degV: 1, knotsU: [0, 0, 1, 1], knotsV: [0, 0, 1, 1], cvs: [[a, d], [b, c]], w: null });
  const flat = (x0, x1) => plane([x0, 0, 0], [x1, 0, 0], [x1, 50, 0], [x0, 50, 0]);
  const docOf = (list) => { let d = N.doc.newDoc(); for (const x of list) d = N.doc.add(d, 'surface', x).doc; return d; };
  const run = (d) => G.checkSurfaces(J.surfaceEntries(N, d));
  const close = (a, b, e) => Math.abs(a - b) <= e;

  let d = docOf([flat(0, 30), flat(30.2, 60)]), r = run(d), g = r.gaps[0];
  ok(r.gaps.length === 1 && g.kind === 'gap' && close(g.widest, 0.2, 1e-3) && close(g.mean, 0.2, 1e-3) && close(g.length, 50, 0.1), 'two patches 0.2 apart: one gap, widest ' + g?.widest.toFixed(3) + ' mean ' + g?.mean.toFixed(3) + ' length ' + g?.length.toFixed(1));
  ok(r.free.length === 6 && !r.closes, 'the other six edges are free');
  let j = J.joinSurfaces(N, d, r.gaps, { dist: 0.2003, all: r.gaps, links: r.links });
  ok(j.ok && j.merged === 1 && j.doc.items.length === 1 && run(j.doc).gaps.length === 0, 'Join: no gap left and one surface');
  ok(d.items.length === 2, 'the set given is not changed');
  const wide = J.joinSurfaces(N, docOf([flat(0, 30), flat(31, 60)]), r.gaps, { dist: 1 });
  ok(!wide.ok && wide.why === 'limit' && wide.limit < 1, 'a join over the limit is refused (' + wide.limit?.toFixed(3) + ')');

  r = run(docOf([flat(0, 30), flat(30, 60)]));
  ok(r.gaps.length === 0 && r.joined === 1, 'touching patches: no gap, counted as joined');
  r = run(docOf([flat(0, 30), plane([30, 0, 0], [60, 0, 0], [60, 50, 0], [30.5, 50, 0])]));
  ok(r.gaps.length === 1 && close(r.gaps[0].widest, 0.5, 0.01) && close(r.gaps[0].mean, 0.25, 0.01), 'wedge 0 to 0.5: widest ' + r.widest.toFixed(3) + ' mean ' + r.gaps[0]?.mean.toFixed(3));
  r = run(docOf([flat(0, 30), flat(100, 130)]));
  ok(r.gaps.length === 0 && r.free.length === 8 && !r.closes, 'a patch far from the rest: free edges, no gap');
  r = run(docOf([flat(0, 30), plane([29.8, 0, 0], [60, 0, 0], [60, 50, 0], [29.8, 50, 0])]));
  ok(r.gaps.length === 1 && r.gaps[0].kind === 'alongside' && close(r.gaps[0].widest, 0.2, 0.01), 'a patch past the edge of another: alongside, overlap ' + r.gaps[0]?.widest.toFixed(3));

  // six patches of a box, each edge 0.1 from its neighbour
  const a = 0.1 * Math.SQRT1_2, L = 40 - a;
  const box6 = [plane([a, a, 0], [L, a, 0], [L, L, 0], [a, L, 0]), plane([a, a, 40], [L, a, 40], [L, L, 40], [a, L, 40]), plane([a, 0, a], [L, 0, a], [L, 0, L], [a, 0, L]),
    plane([a, 40, a], [L, 40, a], [L, 40, L], [a, 40, L]), plane([0, a, a], [0, L, a], [0, L, L], [0, a, L]), plane([40, a, a], [40, L, a], [40, L, L], [40, a, L])];
  d = docOf(box6); r = run(d);
  ok(r.gaps.length === 12 && !r.free.length && close(r.widest, 0.1, 2e-3) && r.closes, 'box of six patches with 0.1 gaps: 12 gaps, would close (' + r.gaps.length + ', ' + r.widest.toFixed(3) + ')');
  j = J.joinSurfaces(N, d, r.gaps, { dist: r.widest * 1.001, all: r.gaps, links: r.links });
  const after = j.ok && run(j.doc);
  ok(j.ok && j.solids === 1 && N.solid.solids(j.doc).length === 1 && !after.gaps.length && !after.free.length && after.closes, 'Join all: one solid, no gap, closes');
  r = run(docOf(box6.slice(0, 5)));
  ok(!r.closes && r.free.length === 4, 'the box with a side left out: four free edges');

  // a surface that crosses itself (a ruled loft along a figure of eight)
  const eight = [[0, 0], [20, 20], [20, 0], [0, 20]], knots = [0, 0, 1 / 3, 2 / 3, 1, 1];
  r = run(docOf([{ degU: 1, degV: 1, knotsU: knots, knotsV: [0, 0, 1, 1], cvs: eight.map(([x, y]) => [[x, y, 0], [x, y, 10]]), w: null }]));
  ok(r.surfaces[0].faults.some((f) => f.kind === 'selfcross' && f.count > 0 && f.tris.length), 'a surface through itself: listed as crossing');

  // a tube not quite closed: two sides of one rim, far apart along it, near in space
  const n = 40, R = 10, span = 2 * Math.PI - 0.02, ring = [];
  for (let i = 0; i <= n; i++) ring.push([R * Math.cos(span * i / n), R * Math.sin(span * i / n)]);
  const tube = { degU: 1, degV: 1, knotsU: [0, ...ring.map((_, i) => i / n), 1], knotsV: [0, 0, 1, 1], cvs: ring.map(([x, y]) => [[x, y, 0], [x, y, 30]]), w: null };
  r = run(docOf([tube]));
  ok(r.gaps.length === 1 && r.gaps[0].a === r.gaps[0].b && close(r.gaps[0].widest, 0.2, 0.01), 'a tube not quite closed: one gap of the surface with itself, ' + r.widest.toFixed(3));

  // made edge chains without a mesh to read them from: two rims 0.3 apart
  const sq = (x0) => ({ id: 's' + x0, name: 's' + x0, positions: new Float64Array([x0, 0, 0, x0 + 20, 0, 0, x0 + 20, 20, 0, x0, 20, 0]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
  r = G.checkSurfaces([sq(0), sq(20.3)]);
  ok(r.gaps.length === 1 && close(r.gaps[0].widest, 0.3, 1e-3) && close(r.gaps[0].length, 20, 0.1), 'from the mesh rims alone: one gap of 0.3');
  ok(G.checkSurfaces([sq(0), sq(20.3)], { search: 0.1 }).gaps.length === 0, 'a search distance under the gap: two free edges instead');
}

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
