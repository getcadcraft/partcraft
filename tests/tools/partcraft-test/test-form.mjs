#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// module: run by bin/test-partcraft.mjs
/**
 * test-form.mjs — PartCraft's freeform surfacing: the Form cage and Catmull–Clark subdivision (form.js), its
 * conversion to exact OpenCascade B-spline geometry (form-brep.js), and the surface features of the part history
 * (surface.js: form, patch, surface loft, stitch, thicken, offset / extend / trim surface, curvature, zebra).
 * References are independent of the code under test: closed-form limit points, the subdivision limit itself
 * (limit masks after deeper refinement), Gauss–Legendre volume integrals of the Bézier patches, box/sphere volumes,
 * discrete Gauss–Bonnet, and native OpenCascade 7.9 (cadquery-ocp in the test venv) reading our STEP.
 *   node tools/partcraft-test/test-form.mjs [--verbose]     (or runFormTests() from bin/test-partcraft.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

export async function runFormTests({ ok, section, skip = (m) => console.log('  skip ' + m), oc = null, VERBOSE = process.argv.includes('--verbose') }) {
  const V = await import(DEV + 'vec.js');
  const FM = await import(DEV + 'form.js');
  const FB = await import(DEV + 'form-brep.js');
  const SU = await import(DEV + 'surface.js');
  const P = await import(DEV + 'part.js');
  const B = await import(DEV + 'brep.js');
  const S = await import(DEV + 'sketch.js');
  if (!oc) {
    const { default: init } = await import(path.join(REPO, 'public_html/assets/vendor/replicad-opencascadejs/current/replicad_single.js'));
    oc = await init({ print: () => {}, printErr: () => {} });
  }
  const PI = Math.PI;
  const rel = (a, b, r = 1e-9) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));
  const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re ? re.test(e.message) : true; } };
  const dist = (a, b) => V.len(V.sub(a, b));
  const allOk = (r) => [...r.results.values()].every((x) => x.status === 'ok');
  const euler = (f) => { const s = FM.formStats(f); return s.verts - s.edges + s.faces; };
  /** Largest gap between each patch and the exact limit points sampled inside it, split exact / approximated. */
  const vsLimit = (form, level = null, extra = 3) => {
    const pr = FM.patches(form, { level });
    let ex = 0, ap = 0, nEx = 0;
    for (const s of FM.limitSamples(form, pr.level, extra)) {
      const p = pr.patches[s.face];
      const d = dist(FM.evalPatch(p.b, s.uv[0], s.uv[1]), s.p);
      if (p.exact) { ex = Math.max(ex, d); nEx++; } else ap = Math.max(ap, d);
    }
    return { pr, ex, ap, nEx };
  };
  // volume inside closed Bézier patches: (1/3)∮ p·n dA, 5-point Gauss–Legendre per direction (exact for degree 9)
  const GL = [[-0.9061798459386640, 0.2369268850561891], [-0.5384693101056831, 0.4786286704993665], [0, 0.5688888888888889], [0.5384693101056831, 0.4786286704993665], [0.9061798459386640, 0.2369268850561891]].map(([x, w]) => [(x + 1) / 2, w / 2]);
  const patchVolume = (ps) => {
    let vol = 0;
    for (const { b } of ps) for (const [u, wu] of GL) for (const [v, wv] of GL) {
      const bu = FM.bern(u), bv = FM.bern(v), du = FM.bernD(u), dv = FM.bernD(v);
      const p = [0, 0, 0], su = [0, 0, 0], sv = [0, 0, 0];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 3; k++) { p[k] += bu[i] * bv[j] * b[i][j][k]; su[k] += du[i] * bv[j] * b[i][j][k]; sv[k] += bu[i] * dv[j] * b[i][j][k]; }
      vol += wu * wv * V.dot(p, V.cross(su, sv)) / 3;
    }
    return vol;
  };
  const meshVolume = (m) => { const Pp = m.positions, I = m.indices; let v = 0; for (let t = 0; t < I.length; t += 3) { const q = (i) => [Pp[I[i] * 3], Pp[I[i] * 3 + 1], Pp[I[i] * 3 + 2]]; v += V.dot(q(t), V.cross(q(t + 1), q(t + 2))) / 6; } return v; };

  // =======================================================================================
  section('form: Catmull–Clark subdivision and limit points');
  {
    // the cube ±1: corner limit (n = 3) = (9v + 4Σe + Σf)/24 = (1/2, 1/2, 1/2) by hand (Σe = (1,1,1), Σf = (−1,−1,−1))
    const cube = FM.box(1, 1, 1, 2, 2, 2);
    let m = FM.meshOf(cube), t = FM.topo(m);
    const c0 = cube.verts[0];
    const L0 = FM.limitPoint(m, t, 0);
    ok(L0.every((x, i) => Math.abs(x - c0[i] / 2) < 1e-15), `cube ±1: corner limit point = (±½, ±½, ±½) (Halstead mask, n = 3), got ${L0.map((x) => x.toFixed(15)).join(', ')}`);
    const errs = [];
    let inv = 0;
    for (let k = 1; k <= 7; k++) {
      m = FM.subdivide(m); t = FM.topo(m);
      inv = Math.max(inv, dist(FM.limitPoint(m, t, 0), L0));
      errs.push(dist(m.P[0], L0));
    }
    ok(inv < 1e-14, `the limit mask gives the same corner point after 1…7 subdivisions (largest change ${inv.toExponential(1)})`);
    const ratios = errs.slice(1).map((e, i) => e / errs[i]);
    ok(errs[6] < 3e-6 && ratios.every((r) => Math.abs(r - 1 / 6) < 1e-9), `the corner vertex converges to it: ${errs[6].toExponential(2)} off after 7 levels, error shrinking by exactly 1/6 per level (got ${ratios.map((r) => r.toFixed(9)).join(', ')})`);
    ok(m.F.length === 6 * 4 ** 7 && m.F.every((f) => f.length === 4), `7 levels: ${m.F.length} quads (6·4⁷)`);
    // face centre of the cube (a regular point after one level): same check, mask stable and vertices converging
    let m1 = FM.subdivide(FM.meshOf(cube)); let t1 = FM.topo(m1);
    const fc = m1.P.length - 6;   // face points are appended last
    const Lf = FM.limitPoint(m1, t1, fc);
    let mf = m1, dfc = 0;
    for (let k = 0; k < 5; k++) { mf = FM.subdivide(mf); dfc = Math.max(dfc, dist(FM.limitPoint(mf, FM.topo(mf), fc), Lf)); }
    ok(dfc < 1e-14 && dist(mf.P[fc], Lf) < 1e-3, `face-centre limit point is stable over 5 more levels (${dfc.toExponential(1)}) and the vertex converges to it`);
    // the cube's limit surface stays inside the hull and is symmetric
    const lm = FM.limitMesh(cube, 4);
    let maxc = 0; for (const x of lm.positions) maxc = Math.max(maxc, Math.abs(x));
    ok(maxc < 1 && Math.abs(meshVolume(lm)) > 0, `the cube's limit surface lies inside the cage (|x| ≤ ${maxc.toFixed(4)} < 1)`);
  }

  section('form: primitives');
  {
    const bx = FM.box(2, 2, 2, 100, 100, 100);
    ok(bx.faces.length === 24 && bx.verts.length === 26 && euler(bx) === 2 && FM.formStats(bx).closed, 'box 2×2×2: 24 quads, 26 vertices, closed, Euler characteristic 2');
    const cy = FM.cylinder(8, 2, 50, 100);
    ok(FM.formStats(cy).closed && euler(cy) === 2 && FM.formStats(cy).nonQuads === 2, 'cylinder: closed, two 8-sided caps, χ = 2');
    const to = FM.torus(8, 6, 50, 20);
    ok(FM.formStats(to).closed && euler(to) === 0 && FM.formStats(to).extraordinary === 0, 'torus: closed, χ = 0, no extraordinary vertices');
    const pl = FM.plane(3, 4, 100, 80);
    ok(!FM.formStats(pl).closed && FM.formStats(pl).boundary === 14, 'plane 3×4: open, 14 boundary edges');
    const sp = FM.sphere(2, 50);
    const m = FM.subdivide(FM.meshOf(sp)), t = FM.topo(m);
    let worst = 0; sp.verts.forEach((_, v) => { worst = Math.max(worst, Math.abs(V.len(FM.limitPoint(m, t, v)) - 50)); });
    ok(worst < 1e-9, `quadball (fitted cage): every cage vertex's limit point lies on r = 50 (worst ${worst.toExponential(1)} mm)`);
    // outward orientation: the limit mesh of each closed primitive has positive volume
    ok([bx, cy, to, sp].every((f) => meshVolume(FM.limitMesh(f, 2)) > 0), 'closed primitives face outward (positive enclosed volume)');
    const fc = FM.addFace(FM.addFace(FM.emptyForm(), [[0, 0, 0], [10, 0, 0], [10, 0, 10], [0, 0, 10]]), [[10, 0, 0], [20, 0, 0], [20, 0, 10], [10, 0, 10]]);
    ok(fc.verts.length === 6 && fc.faces.length === 2 && FM.formStats(fc).edges === 7, 'faces added by clicks share the vertices they touch (6 vertices, 7 edges)');
    const fr = FM.addFace(FM.addFace(FM.emptyForm(), [[0, 0, 0], [10, 0, 0], [10, 0, 10]]), [[0, 0, 0], [10, 0, 0], [5, 0, -10]]);
    ok(fr.faces[1][0] === 1 || fr.faces[1].join() !== '0,1,3', 'a face clicked against a neighbour is turned to match its orientation');
  }

  section('form: exact B-spline patches = the limit surface');
  {
    const pl = FM.plane(3, 4, 100, 80); pl.verts[5][1] = 20; pl.verts[7][1] = -10; pl.verts[8][1] = 7;
    let r = vsLimit(pl);
    ok(r.pr.level === 0 && r.pr.approx === 0 && r.ex < 1e-9, `open plane 3×4 (boundary + corner rules), level 0: all ${r.pr.patches.length} patches exact; largest gap to ${r.nEx} limit points ${r.ex.toExponential(1)} mm (< 1e-9)`);
    const to = FM.torus(8, 6, 50, 20);
    r = vsLimit(to);
    ok(r.pr.approx === 0 && r.ex < 1e-9, `torus 8×6: all ${r.pr.patches.length} patches exact (${r.ex.toExponential(1)} mm)`);
    // a sharp crease line across the plane (crease rule, corner rule where it meets the boundary): still exact
    const cr = FM.crease(FM.plane(4, 4, 100, 100), [FM.ek(5, 6), FM.ek(6, 7), FM.ek(7, 8), FM.ek(8, 9)].concat([FM.ek(5, 6)]));
    cr.verts[7][1] = 25; cr.verts[2][1] = -5;
    r = vsLimit(cr);
    ok(r.pr.approx === 0 && r.ex < 1e-9, `a sharp crease across a plane (phantom rows reproduce the crease rule): all patches exact (${r.ex.toExponential(1)} mm)`);
    const rep = FM.patchReport(r.pr);
    ok(rep.gap < 1e-9, `the crease is a C0 seam: patches meet with a ${rep.gap.toExponential(1)} mm gap`);
    // the same patch through OpenCascade: Geom_BSplineSurface poles in the right order
    const T = (o) => o;
    const live = [];
    const pr = FM.patches(to);
    let occGap = 0;
    for (const s of FM.limitSamples(to, pr.level, 2)) {
      if (s.face > 5) continue;
      const surf = FB.bezierSurface(oc, (o) => { live.push(o); return T(o); }, pr.patches[s.face].b);
      const q = surf.Value(s.uv[0], s.uv[1]);
      occGap = Math.max(occGap, dist([q.X(), q.Y(), q.Z()], s.p));
      q.delete();
    }
    for (const o of live) o.delete();
    ok(occGap < 1e-9, `OpenCascade's Geom_BSplineSurface of a torus patch matches the subdivision limit at 25 sample points each (${occGap.toExponential(1)} mm)`);
  }

  section('form: extraordinary points (stated approximation)');
  {
    for (const [name, form, level, size, bound] of [['quadball', FM.sphere(2, 50), null, 100, 0.005], ['quadball at level 2', FM.sphere(2, 50), 2, 100, 0.002], ['box', FM.box(1, 1, 1, 100, 100, 100), null, 100, 0.005], ['cylinder (8-sided caps)', FM.cylinder(8, 2, 50, 100), 2, 100, 0.015]]) {
      const r = vsLimit(form, level);
      const rep = FM.patchReport(r.pr);
      ok(r.ex < 1e-9 && r.ap < bound * size && rep.gap < 1e-9 && rep.degExact < 1e-4 && rep.deg < 3, `${name}, level ${r.pr.level}: ${r.pr.exact} exact patches (${r.ex.toExponential(1)} mm), ${r.pr.approx} around ${r.pr.irregular} extraordinary points within ${(r.ap / size * 100).toFixed(2)} % of the size of the limit surface (bound ${bound * 100} %); watertight (${rep.gap.toExponential(1)} mm); normals across smooth edges within ${rep.deg.toFixed(2)}° (0 between exact patches)`);
    }
    // semi-sharp creases: weight 1 and 2 sit between smooth and sharp (DeRose)
    const edge = FM.ek(0, 1);
    const mid = (w) => {
      const f = w ? FM.crease(FM.box(1, 1, 1, 2, 2, 2), [edge], w) : FM.box(1, 1, 1, 2, 2, 2);
      const lm = FM.limitMesh(f, 5);
      const a = f.verts[0], b = f.verts[1], c = V.mul(V.add(a, b), 0.5);
      let best = Infinity; for (let i = 0; i < lm.positions.length; i += 3) best = Math.min(best, dist([lm.positions[i], lm.positions[i + 1], lm.positions[i + 2]], c));
      return best;
    };
    const d = [0, 1, 2, FM.SHARP].map(mid);
    ok(d[0] > d[1] && d[1] > d[2] && d[2] > d[3], `semi-sharp crease: the surface nears the cage edge as the weight grows (gap ${d.map((x) => x.toFixed(4)).join(' > ')} for weights 0, 1, 2, sharp)`);
    ok(FM.conversionLevel(FM.crease(FM.box(1, 1, 1), [edge], 2.5)) === 3, 'a weight-2.5 crease converts at level 3 (no semi-sharp edge left)');
  }

  section('form: edits');
  {
    const b = FM.box(1, 1, 1, 100, 100, 100);
    const top = b.faces.findIndex((f) => f.every((v) => b.verts[v][1] > 49));
    let e = FM.extrudeFaces(b, [top], 30);
    ok(e.faces.length === 10 && e.verts.length === 12 && euler(e) === 2 && e.faces[top].every((v) => Math.abs(e.verts[v][1] - 80) < 1e-12), 'extrude the top face 30: 4 side walls, the face at y 80, still closed');
    const ring = FM.edgeRing(b, FM.ek(b.faces[top][0], b.faces[top][1]));
    let il = FM.insertEdgeLoop(b, FM.ek(b.faces[top][0], b.faces[top][1]), 0.25);
    ok(ring.length === 4 && il.faces.length === 10 && il.verts.length === 12 && euler(il) === 2 && il.faces.every((f) => f.length === 4), 'insert an edge loop at ¼: a ring of 4 quads split, still all quads, closed');
    {   // 0.16 MW.1106: placing an edge loop by distance or share; the preview is what the cut makes
      const bx = FM.box(1, 1, 1, 40, 30, 20);
      const long = FM.cageEdges(bx).find((x) => Math.abs(dist(bx.verts[x.a], bx.verts[x.b]) - 40) < 1e-9);
      const en = FM.loopEnds(bx, long.key);
      ok(en.length === 40 && dist(en.first, bx.verts[long.a]) === 0 && dist(en.last, bx.verts[long.b]) === 0 && long.a < long.b, 'loopEnds: length 40, the first end is the lower corner number');
      ok(Math.abs(FM.loopShare(bx, long.key, { distance: 12 }) - 0.3) < 1e-12 && Math.abs(FM.loopShare(bx, long.key, { percent: 25 }) - 0.25) < 1e-12 && FM.loopShare(bx, long.key) === 0.5, 'loopShare: 12 on a 40 edge = 0.3, 25 % = 0.25, none = the middle');
      ok(throws(() => FM.loopShare(bx, long.key, { distance: 50 }), /./) && throws(() => FM.loopShare(bx, long.key, { distance: 40 }), /./) && throws(() => FM.loopShare(bx, long.key, { percent: 100 }), /./) && throws(() => FM.loopShare(bx, long.key, { distance: 0 }), /./), 'loopShare: a distance past the edge (or at an end) and 100 % are refused');
      const pv = FM.loopPreview(bx, long.key, 0.25), cut = FM.insertEdgeLoop(bx, long.key, 0.25);
      const near = (p, q) => dist(p, q) < 1e-9;
      ok(pv.lines.length === 1 && pv.lines[0].length === 4 && pv.closed && pv.lines[0].every((p) => cut.verts.slice(bx.verts.length).some((q) => near(p, q))) && cut.verts.length === bx.verts.length + 4, 'loopPreview on a box cage: a closed line of 4 points that are the 4 corners insertEdgeLoop adds');
      ok(pv.lines[0].every((p) => Math.abs(p[0] - en.first[0] + 10 * Math.sign(en.first[0] - en.last[0])) < 1e-9), 't = 0.25 on the 40 edge: every new corner is 10 from the marked end');
      const open = FM.deleteFaces(bx, [bx.faces.findIndex((f) => f.every((v) => bx.verts[v][1] > 14))]);
      const side = FM.cageEdges(open).find((x) => Math.abs(dist(open.verts[x.a], open.verts[x.b]) - 40) < 1e-9 && open.verts[x.a][1] < 0);
      const pOpen = FM.loopPreview(open, side.key, 0.5);
      ok(!pOpen.closed && pOpen.lines[0].length === 4, 'loopPreview on an open box: the line stops where the ring stops (4 points over the bottom and 2 sides, not closed)');
      const sb = FM.setSymmetry(FM.box(2, 1, 1, 40, 30, 20), 'x', 0, 1);
      const xe = FM.cageEdges(sb).filter((x) => Math.abs(dist(sb.verts[x.a], sb.verts[x.b]) - 20) < 1e-9 && Math.abs(sb.verts[x.a][1] - sb.verts[x.b][1]) < 1e-9 && Math.abs(sb.verts[x.a][2] - sb.verts[x.b][2]) < 1e-9);
      for (const e of xe.filter((x) => sb.verts[x.a][1] > 0 && sb.verts[x.a][2] > 0)) {
        const sc = FM.insertEdgeLoop(sb, e.key, 0.25), sp = FM.loopPreview(sb, e.key, 0.25);
        const allIn = sp.lines.flat().every((p) => sc.verts.some((q) => near(p, q)));
        ok(sp.lines.length === 2 && allIn && sc.verts.length === sb.verts.length + 2 * sp.lines[0].length, `symmetry on: the loop (picked edge ${e.key}) is made on both sides; the preview shows both lines and equals the made corners`);
      }
    }
    const b2 = FM.box(2, 2, 2, 100, 100, 100);
    const mids = b2.verts.map((p, i) => [p, i]).filter(([p]) => Math.abs(p[1]) < 1e-9);
    const k0 = FM.ek(mids[0][1], mids.find(([p], j) => j > 0 && dist(p, mids[0][0]) < 50.0001 && dist(p, mids[0][0]) > 49.9999)[1]);
    ok(FM.edgeLoop(b2, k0).length === 8, 'edge loop on a 2×2×2 box: the 8 edges round the middle');
    const ip = FM.insertPoint(b, FM.ek(b.faces[top][0], b.faces[top][1]));
    ok(ip.verts.length === 9 && ip.faces.filter((f) => f.length === 5).length === 2, 'insert a point: the two faces of the edge gain a corner');
    const sd = FM.subdivideFaces(b, [top]);
    ok(sd.faces.length === 9 && sd.faces.filter((f) => f.length === 5).length === 4 && euler(sd) === 2, 'subdivide the top face: 4 quads, the 4 side faces gain a midpoint');
    const open = FM.deleteFaces(b, [top]);
    ok(open.faces.length === 5 && FM.formStats(open).boundary === 4, 'delete a face: an open box with 4 boundary edges');
    const be = FM.cageEdges(open).find((x) => x.boundary);
    const filled = FM.fillHole(open, be.key);
    ok(FM.formStats(filled).closed && euler(filled) === 2 && meshVolume(FM.limitMesh(filled, 2)) > 0, 'fill the hole: closed again, facing outward');
    const ex = FM.extrudeEdges(open, FM.boundaryLoop(open, be.key).map((v, i, a) => FM.ek(v, a[(i + 1) % a.length])), [0, 20, 0]);
    ok(ex.faces.length === 9 && FM.formStats(ex).boundary === 4 && ex.verts.length === 12, 'extrude the 4 open edges up 20: a collar of 4 quads');
    const col = FM.box(1, 3, 1, 100, 300, 100);
    const ct = col.faces.findIndex((f) => f.every((v) => col.verts[v][1] > 149)), cb = col.faces.findIndex((f) => f.every((v) => col.verts[v][1] < -149));
    const tun = FM.bridge(col, { face: ct }, { face: cb });
    ok(tun.faces.length === col.faces.length + 2 && FM.formStats(tun).closed && euler(tun) === 0, 'bridge the top and bottom faces of a column: a tunnel (closed, χ = 0)');
    ok(throws(() => FM.bridge(b, { face: top }, { face: b.faces.findIndex((f) => f.every((v) => b.verts[v][1] < -49)) }), /more than two/), 'bridging along existing edges (a 1×1×1 box top to bottom) is refused');
    const w = FM.weld(b, [b.faces[top][0], b.faces[top][1]]);
    ok(w.verts.length === 7 && w.faces.length === 6 && w.faces.filter((f) => f.length === 3).length === 2, 'weld two corners: the two faces of their edge become triangles');
    const de = FM.deleteEdges(FM.box(2, 1, 1), [FM.ek(...FM.box(2, 1, 1).faces[0].slice(1, 3))]);
    ok(de.faces.length === FM.box(2, 1, 1).faces.length - 1, 'delete an edge between two faces: they merge');
    const cr = FM.crease(b, [FM.ek(0, 1)], 3);
    ok(cr.creases.length === 1 && cr.creases[0][2] === 3 && FM.uncrease(cr, [FM.ek(0, 1)]).creases.length === 0, 'crease weight 3, then uncrease');
    const fl = FM.flatten(FM.plane(3, 3, 90, 90), { verts: [0, 1, 2, 5, 6] }, null);
    ok(true && fl.verts.length === 16, 'flatten keeps the vertex count');
    const bump = FM.plane(3, 3, 90, 90); bump.verts[5][1] = 10; bump.verts[6][1] = 4; bump.verts[0][1] = -3;
    const fb = FM.flatten(bump, { verts: [0, 5, 6, 10] });
    const nrm = FM.bestNormal([0, 5, 6, 10].map((v) => fb.verts[v]).map((p, _, a) => V.sub(p, a[0])));
    const flat = [0, 5, 6, 10].map((v) => V.dot(V.sub(fb.verts[v], fb.verts[0]), nrm));
    ok(flat.every((x) => Math.abs(x) < 1e-9), 'flatten: the picked vertices end on one plane (least squares)');
    // move with soft falloff: the picked vertex moves fully, a near one partly, a far one not at all
    const pl = FM.plane(4, 4, 100, 100);
    const mv = FM.move(pl, { verts: [12] }, [0, 10, 0], { soft: 40 });
    ok(Math.abs(mv.verts[12][1] - 10) < 1e-12 && mv.verts[13][1] > 0 && mv.verts[13][1] < 10 && mv.verts[0][1] === 0 && Math.abs(mv.verts[13][1] - 10 * FM.falloff(25, 40)) < 1e-12, `soft move: the vertex 10, its neighbour 25 away ${mv.verts[13][1].toFixed(4)} = 10·(1 − (25/40)²)², the far corner 0`);
    const rt = FM.rotate(b, { faces: [top] }, [0, 50, 0], [0, 1, 0], 90);
    ok(b.faces[top].every((v) => Math.abs(Math.hypot(rt.verts[v][0], rt.verts[v][2]) - Math.hypot(b.verts[v][0], b.verts[v][2])) < 1e-9), 'rotate a face about its axis keeps its corners on the same circle');
    const sc = FM.scale(b, { faces: [top] }, [0, 50, 0], 0.5);
    ok(b.faces[top].every((v) => Math.abs(Math.abs(sc.verts[v][0]) - 25) < 1e-12), 'scale a face ½ about its centre');
  }

  section('form: symmetry');
  {
    const b = FM.box(2, 2, 2, 100, 100, 100);
    const s = FM.setSymmetry(b, 'x', 0, 1);
    const pt = FM.partners(s);
    ok(s.faces.length === 24 && FM.formStats(s).closed && pt.every((p) => p >= 0), 'symmetry on x = 0: 24 faces, closed, every vertex has a mirror partner');
    const v = s.verts.findIndex((p) => p[0] > 49 && p[1] > 49 && p[2] > 49);
    const m = FM.move(s, { verts: [v] }, [10, 5, 0]);
    const q = m.verts[pt[v]];
    ok(Math.abs(q[0] + m.verts[v][0]) < 1e-12 && Math.abs(q[1] - m.verts[v][1]) < 1e-12, 'moving a vertex moves its partner mirrored');
    const seam = s.verts.findIndex((p, i) => pt[i] === i && p[1] > 49);
    const ms = FM.move(s, { verts: [seam] }, [7, 3, 0]);
    ok(ms.verts[seam][0] === 0 && Math.abs(ms.verts[seam][1] - s.verts[seam][1] - 3) < 1e-12, 'a seam vertex slides in the plane, never off it');
    const fneg = s.faces.findIndex((f) => f.reduce((a, i) => a + s.verts[i][0], 0) < -1 && f.every((i) => s.verts[i][1] > 49));
    const ex = FM.extrudeFaces(s, [fneg], 20);
    const st = FM.formStats(ex);
    ok(ex.faces.length === 30 && st.closed && FM.partners(ex).every((p) => p >= 0), 'extruding a face by the seam on the mirror side extrudes both sides: 24 + 2·3 walls (the wall on the seam would be inside), still closed and symmetric');
  }

  section('form: symmetry about any plane');
  {
    const b = FM.box(2, 2, 2, 100, 100, 100);
    const n = [Math.cos(PI / 6), Math.sin(PI / 6), 0];   // the plane at 30° about Z
    const sd = (p, o = [0, 0, 0], m = n) => V.dot(V.sub(p, o), m);
    const mir = (p, o = [0, 0, 0], m = n) => V.sub(p, V.mul(m, 2 * sd(p, o, m)));
    const mirrored = (f, o, m) => { const pt = FM.partners(f); return pt.every((q, i) => q >= 0 && dist(f.verts[q], mir(f.verts[i], o, m)) < 1e-9); };
    const s = FM.setSymmetryPlane(b, { o: [0, 0, 0], n, side: 1, ref: { kind: 'ref', feature: 'f1' } });
    const pt = FM.partners(s);
    ok(FM.formStats(s).closed && mirrored(s, [0, 0, 0], n), `symmetry about a 30° plane: closed, ${s.faces.length} faces, every corner has its mirror image across that plane`);
    const onPlane = s.verts.map((p, i) => i).filter((i) => pt[i] === i);
    ok(onPlane.length > 0 && onPlane.every((i) => Math.abs(sd(s.verts[i])) < 1e-12) && s.verts.every((p, i) => pt[i] === i || Math.abs(sd(p)) > 1), 'the seam corners are exactly on the plane, no other corner near it');
    ok(s.verts.some((p) => dist(p, [50, 50, 50]) < 1e-12), 'the kept half is as it was (its far corner has not moved)');
    ok(FM.patches(s).patches.length > 0 && FM.formStats(s).boundary === 0, 'the cut cage still converts to patches');
    const v = s.verts.findIndex((p, i) => pt[i] !== i && sd(p) > 20 && p[1] > 40);
    const m = FM.move(s, { verts: [v] }, [3, 4, 5]);
    ok(dist(m.verts[pt[v]], mir(m.verts[v])) < 1e-12 && dist(m.verts[v], V.add(s.verts[v], [3, 4, 5])) < 1e-12, 'moving a corner moves its mirror image across the 30° plane');
    const seam = onPlane.find((i) => s.verts[i][2] > 40);
    const ms = FM.move(s, { verts: [seam] }, [7, 3, 2]);
    ok(Math.abs(sd(ms.verts[seam])) < 1e-12 && dist(ms.verts[seam], s.verts[seam]) > 2, 'a seam corner slides in the slanted plane, never off it');
    // the plane moves and turns: the kept half stays, the seam goes with the plane, the mirror is made again
    const n2 = [Math.cos(0.6), Math.sin(0.6), 0], o2 = V.mul(n2, 3);
    const f = FM.followPlane(s, { o: o2, n: n2 });
    ok(f && f !== s && FM.formStats(f).closed && mirrored(f, o2, n2) && f.verts.some((p) => dist(p, [50, 50, 50]) < 1e-12), 'followPlane: the mirror follows a moved and turned plane, the kept half unmoved');
    ok(FM.followPlane(s, { o: [0, 0, 0], n }) === s && FM.followPlane(s, { o: [0, 0, 0], n: V.mul(n, -1) }) === s, 'an unmoved plane (even one that faces the other way) changes nothing');
    const back = FM.followPlane(FM.followPlane(s, { o: [0, 0, 0], n: n2 }), { o: [0, 0, 0], n });
    ok(back.verts.length === s.verts.length && back.verts.every((p, i) => dist(p, s.verts[i]) < 1e-9), 'turning the plane there and back returns the same cage');
    ok(FM.followPlane(s, { o: V.mul(n, 80), n }) === null, 'a plane moved past the kept half is not followed (null)');
    const off = FM.clearSymmetry(s);
    ok(off.sym === null && off.version === 1 && JSON.stringify(off.verts) === JSON.stringify(s.verts), 'symmetry off leaves the cage as it is');
    // files: the old {axis, at} reads and writes as before; a general plane is version 2
    const old = FM.setSymmetry(b, 'x', 0, 1);
    ok(old.version === 1 && JSON.stringify(old.sym) === '{"axis":"x","at":0,"side":1}', 'an X symmetry is written as before (version 1)');
    const oldRead = FM.readForm(JSON.stringify({ ...old, sym: { axis: 'x', at: 0 } }));
    ok(FM.move(oldRead, { verts: [0] }, [1, 0, 0]).faces.length === 24 && oldRead.sym.side === 1, 'an old file with X symmetry opens and edits as before');
    ok(FM.setSymmetryPlane(b, { o: [0, 0, 0], n: [-1, 0, 0] }).sym.side === -1, 'a plane facing −X keeps the negative side (short form)');
    ok(s.version === 2 && JSON.stringify(FM.readForm(FM.toJSON(s))) === JSON.stringify(s), 'a mirror about a reference plane is version 2 and reads back unchanged');
    ok(throws(() => FM.readForm(JSON.stringify({ ...s, sym: { origin: [0, 0, 0], normal: [2, 0, 0], side: 1 } })), /symmetry/), 'a direction that is not a unit vector is refused');
    // three points, and the refusals
    const pl = FM.planeThrough([0, 0, 0], [0, 0, 10], [10, 10, 0]);
    ok(mirrored(FM.setSymmetryPlane(b, { o: pl.o, n: pl.n }), pl.o, pl.n), 'the plane through three points mirrors the cage');
    ok(throws(() => FM.planeThrough([0, 0, 0], [1, 1, 1], [2, 2, 2]), /one line/), 'three points in a line are refused');
    ok(throws(() => FM.setSymmetryPlane(b, { o: [200, 0, 0], n: [1, 0, 0] }), /kept side/), 'a plane with nothing on the kept side is refused');
    ok(throws(() => FM.setSymmetryPlane(b, { o: [-200, 0, 0], n: [1, 0, 0] }), /does not reach/), 'a plane the cage does not reach is refused');
    ok(throws(() => FM.setSymmetryPlane(b, { o: [0, 0, 0], n: [0, 0, 0] }), /direction/), 'a zero direction is refused');
    // the finished feature follows the reference plane at build time, and the part file says version
    const part = P.newPart('s');
    const rp = P.addFeature(part, 'plane', { mode: 'offset', planes: [{ kind: 'base', name: 'right' }], d: 0 });
    const g = FM.setSymmetryPlane(b, { o: [0, 0, 0], n: [1, 0, 0], ref: { feature: rp.id } });
    P.addFeature(part, 'form', { cage: g, op: 'new' });
    const vol = () => B.regenerateBrep(part, oc).stats.volume;
    const v0 = vol();
    rp.d = 10;
    const v1 = vol();
    ok(v0 > 0 && v1 < v0 * 0.95, `moving the reference plane 10 mm rebuilds the finished form with the mirror there (${v0.toFixed(0)} → ${v1.toFixed(0)} mm³)`);
    ok(FM.usesPlaneSym(part) && P.fileVersion(part) === 244,   // MW.1688: any form raises it
       `a part with such a form says file version ${P.fileVersion(part)}`);
    ok(!FM.usesPlaneSym({ features: [{ type: 'form', cage: old }] }), 'a plain X mirror does not raise the file version');
  }

  section('form: untrusted cages');
  {
    const good = FM.box(1, 1, 1);
    ok(JSON.stringify(FM.readForm(FM.toJSON(good))) === JSON.stringify(good), 'a good cage reads back unchanged');
    const bad = (mut, re, what) => { const j = JSON.parse(FM.toJSON(FM.crease(good, [FM.ek(0, 1)], 4))); mut(j); ok(throws(() => FM.readForm(JSON.stringify(j)), re), what); };
    ok(throws(() => FM.readForm('{no'), /not JSON/), 'not JSON refused');
    bad((j) => { j.format = 'x'; }, /not a PartCraft form/, 'wrong format refused');
    bad((j) => { j.version = 9; }, /newer PartCraft/, 'a newer version refused, saying so');
    bad((j) => { j.verts[0][1] = 2e6; }, /vertex is bad/, 'a coordinate past ±1e6 mm refused');
    bad((j) => { j.verts[0][1] = 'x'; }, /vertex is bad/, 'a non-number coordinate refused');
    bad((j) => { j.faces[0][1] = j.faces[0][0]; }, /face is bad/, 'a face repeating a vertex refused');
    bad((j) => { j.faces[0][1] = 99; }, /face is bad/, 'a face index out of range refused');
    bad((j) => { j.faces.push([...j.faces[0]].reverse()); }, /edge shared by more than two|opposite ways/, 'a third face on an edge refused');
    bad((j) => { j.faces[0].reverse(); }, /opposite ways/, 'a face turned against its neighbours refused');
    bad((j) => { j.creases[0] = [0, 6, 4]; }, /crease is bad/, 'a crease on a non-edge refused');
    bad((j) => { j.creases[0][2] = 11; }, /crease is bad/, 'a crease weight over 10 refused');
    bad((j) => { j.corners = [42]; }, /sharp vertices/, 'a bad sharp vertex refused');
    bad((j) => { j.sym = { axis: 'w', at: 0 }; }, /symmetry/, 'a bad symmetry refused');
    bad((j) => { j.verts = Array(FM.MAX_VERTS + 1).fill([0, 0, 0]); }, /at most/, 'too many vertices refused');
    ok(throws(() => FM.extrudeEdges(good, [FM.ek(0, 1)], [0, 1, 0]), /boundary/), 'extruding a closed edge is refused with the reason');
    ok(throws(() => FM.bridge(FM.box(1, 1, 1), { face: 0 }, { face: 0 }), /share/), 'bridging a face to itself is refused');
  }

  // =======================================================================================
  section('form: Interpolate, cage points moved so the smooth surface passes through where they were (MW.1791)');
  {
    const limits = (f, k = 1) => { let m = FM.meshOf(f); for (let i = 0; i < k; i++) m = FM.subdivide(m); const t = FM.topo(m); return f.verts.map((p, v) => FM.limitPoint(m, t, v)); };
    const left = (r, was, k = 1, ids = null) => { const L = limits(r.form, k); return Math.max(...(ids || was.verts.map((p, v) => v)).map((v) => V.len(V.sub(L[v], was.verts[v])))); };
    const through = (name, was, opts = {}, k = 1) => {
      const snap = JSON.stringify(was), r = FM.interpolate(was, { tol: 1e-9, ...opts });
      ok(r.exact && left(r, was, k, opts.verts) < 1e-8 && JSON.stringify(was) === snap, `${name}: through every place, ${left(r, was, k, opts.verts).toExponential(1)} mm after ${r.rounds} rounds, ${r.moved} moved`);
      return r;
    };
    const pulled = FM.box(2, 2, 2, 100, 100, 100);
    pulled.verts = pulled.verts.map((p, v) => (v % 5 === 0 ? V.mul(p, 1.4) : p));
    const def = FM.interpolate(pulled);
    ok(def.exact && def.error <= 1e-4 * 200 && left(def, pulled) <= def.error + 1e-12, 'a Form box subdivided once with points pulled out, default tolerance: ' + def.error.toExponential(1) + ' mm');
    through('a box cage (valence 3 and 4)', pulled);
    const grid = FM.plane(4, 4); grid.verts[12] = V.add(grid.verts[12], [0, 30, 0]);
    const gr = through('a regular grid with its border', grid);
    ok(gr.form.verts[12][1] > 30, 'the raised middle point goes beyond where the surface must pass');
    ok(FM.interpolate(FM.plane(4, 4)).moved === 0, 'a flat grid: the surface already passes through, nothing moves');
    const fan = FM.sphere(3, 50, false);
    through('a quadball', fan);
    through('a cylinder with caps', FM.cylinder(5, 2));
    const e = FM.ek(pulled.faces[0][0], pulled.faces[0][1]);
    through('a sharp crease', FM.crease(pulled, [e], 10));
    const half = FM.crease(pulled, [e], 2.5);
    const h = through('a half-sharp crease 2.5 (three levels)', half, {}, 3);
    ok(JSON.stringify(h.form.creases) === JSON.stringify(half.creases), 'the crease is kept');
    through('point weights', FM.setWeights(pulled, [0, 5], 3));
    const sym = FM.setSymmetry(pulled, 'x'), sy = through('a mirrored cage', sym), pt = FM.partners(sy.form);
    ok(pt.every((j, i) => j >= 0 && Math.abs(sy.form.verts[j][0] + sy.form.verts[i][0]) < 1e-9) && sy.form.sym.axis === sym.sym.axis, 'the two halves stay mirror images');
    through('a circular cage', FM.setSymmetryCircular(FM.box(2, 2, 2), { origin: [0, 0, 0], axis: [0, 1, 0], count: 4 }));
    const two = through('two picked points', pulled, { verts: [0, 1] });
    ok(two.moved === 2 && two.form.verts.every((p, v) => v < 2 || dist(p, pulled.verts[v]) === 0), 'only the two picked points move');
    const cube = FM.box(1, 1, 1); cube.verts[0] = V.mul(cube.verts[0], 2);
    const no = FM.interpolate(cube);
    // one face a side: the corner pattern +-+- is wiped out by the limit rule, so an eighth of the extra pull is out of reach
    const want = Math.hypot(...FM.box(1, 1, 1).verts[0]) / 8;
    ok(!no.exact && no.form.verts.every((p) => p.every(Number.isFinite)) && Math.abs(no.error - want) < 1e-9 && Math.abs(left(no, cube) - no.error) < 1e-9, `one face a side with a pulled corner: no exact answer, least error ${no.error.toFixed(4)} mm (expected ${want.toFixed(4)})`);
    const sharp = FM.setCorners(pulled, [0], true), c = FM.interpolate(sharp);
    ok(c.exact && dist(c.form.verts[0], sharp.verts[0]) === 0, 'a sharp vertex stays where it is');
  }

  // =======================================================================================
  section('form: Pull, cage points moved so the smooth surface lies on a target');
  {
    const { meshTarget } = await import(DEV + 'form-pull.js');
    const ball = (R) => (p) => { const n = V.norm(p); return { p: V.mul(n, R), n }; };
    const limits = (f) => { const m = FM.subdivide(FM.meshOf(f)), t = FM.topo(m); return f.verts.map((p, v) => FM.limitPoint(m, t, v)); };
    const box = FM.box(2, 2, 2, 100, 100, 100), snapshot = JSON.stringify(box);
    const all = FM.pullTo(box, ball(40));
    ok(all.moved === box.verts.length && all.skipped === 0 && all.worst < 1e-6 * 50 && limits(all.form).every((p) => Math.abs(V.len(p) - 40) < 1e-6 * 50), `a 100 box cage onto an 80 ball: all ${all.moved} points, worst ${all.worst.toExponential(1)} mm`);
    ok(JSON.stringify(box) === snapshot && JSON.stringify({ ...all.form, verts: 0 }) === JSON.stringify({ ...box, verts: 0 }), 'the given cage is untouched and only the points differ (an older reader opens the result)');
    const again = FM.pullTo(all.form, ball(40));
    ok(again.moved === 0 && again.form === all.form, 'a cage already on the target: moved 0, the same cage');
    const top = box.faces.find((f) => f.every((v) => box.verts[v][1] > 49));
    const some = FM.pullTo(box, ball(40), { verts: top });
    ok(some.moved === 4 && some.form.verts.every((p, v) => top.includes(v) || dist(p, box.verts[v]) === 0) && top.every((v) => Math.abs(V.len(limits(some.form)[v]) - 40) < 1e-6 * 50), 'four picked points move onto the ball, every other point stays');
    const gap = FM.pullTo(box, ball(40), { gap: 2 });
    ok(limits(gap.form).every((p) => Math.abs(V.len(p) - 42) < 1e-6 * 50) && gap.worst < 1e-6 * 50, 'gap 2: the surface stands 2 mm off the ball at every cage point');
    const bare = FM.pullTo(box, (p) => V.mul(V.norm(p), 20), { gap: 2 });   // a bare point has no outward side: the gap stands on the side the cage is on
    ok(limits(bare.form).every((p) => Math.abs(V.len(p) - 22) < 1e-4), 'a target that answers a bare point, with a gap');
    const far = FM.pullTo(box, ball(5), { maxDist: 10 });
    ok(far.moved === 0 && far.skipped === box.verts.length && far.form === box, 'no farther than 10 with the cage farther off: nothing moves, all left alone');
    const lim = limits(box).map((p) => Math.abs(V.len(p) - 40));
    const cut = (Math.min(...lim) + Math.max(...lim)) / 2;
    const part = FM.pullTo(box, ball(40), { maxDist: cut });
    ok(part.skipped === lim.filter((d) => d > cut).length && part.skipped > 0 && part.moved === box.verts.length - part.skipped, `a limit in the middle takes only the near points (${part.moved} moved, ${part.skipped} left)`);
    const sym = FM.setSymmetry(FM.box(2, 2, 2, 100, 100, 100), 'x');
    const off = (p) => { const q = V.sub(p, [3, 0, 0]), n = V.norm(q); return { p: V.add([3, 0, 0], V.mul(n, 40)), n }; };   // not symmetric: the kept half decides
    const sy = FM.pullTo(sym, off), pt = FM.partners(sy.form);
    ok(pt.every((j, i) => j >= 0 && Math.abs(sy.form.verts[j][0] + sy.form.verts[i][0]) < 1e-9 && Math.abs(sy.form.verts[j][1] - sy.form.verts[i][1]) < 1e-9) && sy.form.verts.filter((p) => Math.abs(p[0]) < 1e-9).length === sym.verts.filter((p) => Math.abs(p[0]) < 1e-9).length && JSON.stringify(sy.form.faces) === JSON.stringify(sym.faces), 'symmetry: the mirrored half follows the kept half, seam points stay on the plane, faces as before');
    const kept = limits(sy.form);
    ok(sym.verts.every((p, v) => !(p[0] * sym.sym.side > 1) || Math.abs(V.len(V.sub(kept[v], [3, 0, 0])) - 40) < 1e-4), 'the kept half lies on the (off-centre) ball');
    const otherSide = sym.verts.findIndex((p) => p[0] * sym.sym.side < -49);
    const one = FM.pullTo(sym, ball(40), { verts: [otherSide] });
    ok(one.moved === 2 && one.form.verts[otherSide][0] !== sym.verts[otherSide][0], 'a picked point of the mirrored half moves with its partner');
    ok(JSON.stringify(FM.fitTo(box, (p) => V.mul(V.norm(p), 40), 3).verts[0]) !== snapshot && FM.fitTo(box, (p) => V.mul(V.norm(p), 40)).verts.every((p, v) => dist(p, all.form.verts[v]) < 1e-4), 'fitTo gives the points it gave: Pull of every point lands on the same cage');

    // a mesh target: nearest of all triangles against a plain scan, the normal, then a large pull for time
    const sphereMesh = (R, ns) => {
      const positions = [], indices = [];
      for (let i = 0; i <= ns; i++) for (let j = 0; j <= ns; j++) { const th = PI * i / ns, ph = 2 * PI * j / ns; positions.push(R * Math.sin(th) * Math.cos(ph), R * Math.cos(th), -R * Math.sin(th) * Math.sin(ph)); }
      for (let i = 0; i < ns; i++) for (let j = 0; j < ns; j++) { const a = i * (ns + 1) + j, b = a + ns + 1; indices.push(a, b, b + 1, a, b + 1, a + 1); }
      return { positions, indices };
    };
    const small = sphereMesh(40, 16), near = meshTarget([small]);
    const { nearestOnMesh } = await import(DEV + 'analysis-point.js');
    const probes = [[50, 3, 7], [0, 0, 0.5], [-90, 40, 12], [1, 39, 1], [0, 100, 0]];
    ok(probes.every((p) => Math.abs(near(p).d - nearestOnMesh(small, p).d) < 1e-12), 'the box tree finds the same nearest distance as a scan of every triangle');
    ok(V.dot(near([60, 1, 1]).n, [1, 0, 0]) > 0.95 && V.dot(near([20, 1, 1]).n, [1, 0, 0]) > 0.95 && meshTarget([{ positions: [], indices: [] }]) === null, 'the normal points out of the body from outside and from inside; no triangles: no target');
    const two = meshTarget([small, { positions: [0, 60, 0, 0, 60, 1, 1, 60, 0], indices: [0, 1, 2] }]);
    ok(Math.abs(two([0.2, 59, 0.2]).p[1] - 60) < 1e-9, 'of several bodies the nearest wins');
    const big = sphereMesh(40, 317), cage = FM.box(18, 18, 18, 100, 100, 100);
    const t0 = performance.now();
    const many = FM.pullTo(cage, meshTarget([big]));
    const ms = performance.now() - t0;
    ok(big.indices.length / 3 > 200000 && cage.verts.length > 1900 && many.moved === cage.verts.length && many.worst < 1e-4 && ms < 8000, `${cage.verts.length} cage points onto ${big.indices.length / 3} triangles: ${(ms / 1000).toFixed(1)} s, worst ${many.worst.toExponential(1)} mm`);
  }

  // =======================================================================================
  section('form: From edges, a cage on a loop (MW.1689)');
  {
    const FF = await import(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/formfill.js'));
    for (let n = 3; n <= 8; n++) for (let k = 1; k <= 6; k++) {
      const loop = FF.loopRecord(Array.from({ length: n }, (_, i) => [30 * Math.cos(2 * Math.PI * i / n), 30 * Math.sin(2 * Math.PI * i / n), 0]));
      const { cage, hold } = FF.buildCage(loop, [k, k]);
      const border = FF.borderOf(cage);
      ok(loop.sides === n && hold.length === n * (k + 1) && border.size === hold.length && hold.every(([v]) => border.has(v)) && cage.verts.every((p) => Math.abs(p[2]) < 1e-9)
        && cage.faces.filter((f) => f.length !== 4).length === (n !== 4 && k % 2 === 0 ? (n === 4 ? 0 : 1) : 0) && FF.carryHold(cage, hold, cage)?.length === hold.length, `${n} sides, ${k} points: flat cage, border held`);
    }
  }
  section('form → exact solid (OpenCascade)');
  {
    const r = FB.formShape(oc, FM.sphere(2, 50));
    const pv = patchVolume(FM.patches(FM.sphere(2, 50)).patches);
    const lv = meshVolume(FM.limitMesh(FM.sphere(2, 50), 6));
    const sv = 4 / 3 * PI * 50 ** 3;
    ok(r.closed && r.report.valid && r.report.free === 0, `quadball r 50: ${r.report.patches} B-spline faces sewn into one valid closed solid`);
    ok(rel(r.report.volume, pv, 1e-9), `its OCCT volume ${r.report.volume.toFixed(6)} = the Gauss–Legendre volume of the Bézier patches ${pv.toFixed(6)} (1e-9)`);
    ok(Math.abs(r.report.volume - lv) / lv < 1e-4, `and the limit surface's own volume (level-6 limit mesh ${lv.toFixed(2)}) within 0.01 %`);
    ok(Math.abs(r.report.volume - sv) / sv < 0.005, `a sphere of radius 50: ${sv.toFixed(2)}; the quadball is ${((r.report.volume / sv - 1) * 100).toFixed(2)} % (within 0.5 %: the limit surface sags between its fitted points)`);
    ok(/96 B-spline patches at level 1, 72 exact, 24 approximated around 8 extraordinary points/.test(FB.describeReport(r.report)), 'the report says what is exact and what is approximate');
    r.shape.delete();
    const t = FB.formShape(oc, FM.torusFitted(8, 6, 50, 20));
    const tv = patchVolume(FM.patches(FM.torusFitted(8, 6, 50, 20)).patches);
    ok(t.closed && t.report.valid && t.report.approx === 0 && rel(t.report.volume, tv, 1e-9) && Math.abs(t.report.volume - 2 * PI * PI * 50 * 400) / (2 * PI * PI * 50 * 400) < 0.02, `torus 8×6 (all exact): valid solid, volume ${t.report.volume.toFixed(3)} = patch integral; within 2 % of 2π²Rr² (${(t.report.volume / (2 * PI * PI * 50 * 400) * 100 - 100).toFixed(2)} %)`);
    t.shape.delete();
    const o = FB.formShape(oc, FM.plane(2, 2));
    ok(!o.closed && o.report.free === 8, 'an open plane form sews into a shell with 8 free edges (a surface body)');
    o.shape.delete();
  }

  section('form and surface features in the part history');
  {
    // all edges sharp: the cube itself (corner rule, flat bilinear patches) — volume exactly 100³
    const sharpBox = () => { const f = FM.box(1, 1, 1, 100, 100, 100); return FM.crease(f, FM.cageEdges(f).map((e) => e.key)); };
    let part = P.newPart();
    const fm = P.addFeature(part, 'form', { cage: sharpBox(), op: 'new' });
    let r = B.regenerateBrep(part, oc);
    ok(allOk(r) && rel(r.stats.volume, 1e6, 1e-9) && r.faces.length === 6 && r.faces.every((f) => /^f1\.face:\d_0$/.test(f.name)), `a fully creased box form is the box: volume ${r.stats.volume.toFixed(6)} = 100³, 6 faces named f1.face:<cage face>_0`);
    const ed = r.edges.find((x) => x.faces.includes('f1.face:0_0'));
    P.addFeature(part, 'fillet', { edges: [B.edgeRef(ed)], r: 5 });
    r = B.regenerateBrep(part, oc);
    ok(allOk(r) && rel(r.stats.volume, 1e6 - (1 - PI / 4) * 25 * 100, 1e-9), `fillet r 5 on a creased edge of the form: volume = 100³ − (1 − π/4)·25·100 exactly (${r.stats.volume.toFixed(6)})`);
    // STEP of a form body read back by native OCCT
    const PY = path.join(REPO, 'tools/partcraft-test/venv/bin/python');
    const qp = P.newPart('Quadball');
    P.addFeature(qp, 'form', { cage: FM.sphere(2, 50), op: 'new' });
    const qv = B.regenerateBrep(qp, oc);
    const st = B.exportStep(qp, oc).text;
    ok(/B_SPLINE_SURFACE/.test(st) && (st.match(/ADVANCED_FACE/g) || []).length === 96, 'STEP of the quadball form: 96 ADVANCED_FACEs on B-spline surfaces');
    const hasOcp = fs.existsSync(PY) && spawnSync(PY, ['-c', 'import OCP'], { encoding: 'utf8' }).status === 0;
    if (!hasOcp) skip('cadquery-ocp missing: native read of the form STEP skipped');
    else {
      const TMP = path.join(REPO, 'tmp/partcraft-form'); fs.mkdirSync(TMP, { recursive: true });
      const fstep = path.join(TMP, 'form-quadball.step'); fs.writeFileSync(fstep, st);
      const out = execFileSync(PY, ['-c', `
import sys, json
from OCP.STEPControl import STEPControl_Reader
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.GProp import GProp_GProps
from OCP.BRepGProp import BRepGProp
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE, TopAbs_SOLID
from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.TopoDS import TopoDS
r = STEPControl_Reader(); r.ReadFile(sys.argv[1]); r.TransferRoots(); s = r.OneShape()
g = GProp_GProps(); BRepGProp.VolumeProperties_s(s, g)
types = {}
e = TopExp_Explorer(s, TopAbs_FACE)
while e.More():
    t = str(BRepAdaptor_Surface(TopoDS.Face_s(e.Current())).GetType()).split('.')[-1]; types[t] = types.get(t, 0) + 1; e.Next()
n = 0; e = TopExp_Explorer(s, TopAbs_SOLID)
while e.More(): n += 1; e.Next()
print(json.dumps({'valid': BRepCheck_Analyzer(s).IsValid(), 'volume': g.Mass(), 'types': types, 'solids': n}))
`, fstep], { encoding: 'utf8' });
      const j = JSON.parse(out.trim().split('\n').pop());
      ok(j.valid && j.solids === 1 && j.types.GeomAbs_BSplineSurface === 96 && rel(j.volume, qv.stats.volume, 1e-9), `native OpenCascade 7.9 reads the form STEP: a valid solid, 96 B-spline faces, volume ${j.volume.toFixed(6)} (same as ours to 1e-9)`);
    }
    // thicken an open plane form: area × t exactly, each side
    part = P.newPart();
    const pf = P.addFeature(part, 'form', { cage: FM.plane(2, 2, 100, 100), op: 'new' });
    const th = P.addFeature(part, 'thicken', { sheet: pf.id, t: 3, side: 'out', op: 'new' });
    for (const side of ['out', 'in', 'both']) {
      th.side = side;
      r = B.regenerateBrep(part, oc);
      const ys = side === 'out' ? [0, 3] : side === 'in' ? [-3, 0] : [-1.5, 1.5];
      ok(allOk(r) && rel(r.stats.volume, 30000, 1e-9) && Math.abs(r.stats.bbox.min[1] - ys[0]) < 1e-6 && Math.abs(r.stats.bbox.max[1] - ys[1]) < 1e-6, `thicken 3 ${side}: volume = 100 × 100 × 3 = 30000 exactly (${r.stats.volume.toFixed(9)}), y ${ys[0]} … ${ys[1]}`);
    }
    ok(r.faces.filter((f) => /~f2#m$/.test(f.name)).length === 4 && r.faces.filter((f) => /~f2$/.test(f.name)).length === 4 && r.faces.filter((f) => /^f2\.side:/.test(f.name)).length === 8, 'thickened faces are named: 4 offset copies each side (~f2, ~f2#m) and 8 side walls f2.side:<edge>');
    ok(r.sheets.length === 0, 'the thickened surface is used up (no surface body left to show)');
    // patch the boundary of a bumped open form, stitch both into a closed lens: volume = the patch integral
    part = P.newPart();
    const bumped = FM.plane(2, 2, 100, 100); bumped.verts[4][1] = 30;
    const a = P.addFeature(part, 'form', { cage: bumped, op: 'new' });
    const pa = P.addFeature(part, 'patch', { sheet: a.id, cont: 'G0' });
    r = B.regenerateBrep(part, oc);
    ok(allOk(r) && r.sheets.length === 2 && r.results.get(pa.id).patch.g0 < 1e-6 && rel(r.sheets.find((s) => s.feature === pa.id).area, 10000, 1e-6), `patch fills the form's open boundary: 2 surface bodies shown, boundary error ${r.results.get(pa.id).patch.g0.toExponential(1)} mm, the flat patch's area 100² (${r.sheets.find((s) => s.feature === pa.id).area.toFixed(6)})`);
    P.addFeature(part, 'stitch', { sheets: [a.id, pa.id], op: 'new' });
    r = B.regenerateBrep(part, oc);
    const lens = patchVolume(FM.patches(bumped).patches);
    ok(allOk(r) && r.sheets.length === 0 && rel(r.stats.volume, lens, 1e-9), `stitch the form and its patch: a closed solid of volume ${r.stats.volume.toFixed(6)} = the surface integral under the form (${lens.toFixed(6)}); both surfaces used up`);
    // a filling patch through 4 skew boundary edges passes through them
    {
      const live = [];
      const T = (o) => { live.push(o); return o; };
      const pts = [[0, 0, 0], [100, 0, 20], [100, 100, 0], [0, 100, 20]];
      const edges = pts.map((p, i) => T(T(new oc.BRepBuilderAPI_MakeEdge(T(new oc.gp_Pnt(...p)), T(new oc.gp_Pnt(...pts[(i + 1) % 4])))).Edge()));
      const fr = SU.fillShape(oc, [edges[2], edges[0], edges[3], edges[1]], { T });
      let worst = 0;
      for (let i = 0; i < 4; i++) for (let s = 0; s <= 10; s++) {
        const p = V.add(pts[i], V.mul(V.sub(pts[(i + 1) % 4], pts[i]), s / 10));
        const vx = T(T(new oc.BRepBuilderAPI_MakeVertex(T(new oc.gp_Pnt(...p)))).Vertex());
        const d = T(new oc.BRepExtrema_DistShapeShape(vx, fr.shape, 1e-9, undefined, undefined, T(new oc.Message_ProgressRange())));
        worst = Math.max(worst, d.Value());
      }
      ok(fr.g0 < 1e-6 && worst < 1e-6, `a filling patch on 4 skew edges (given out of order) passes through all 44 sample points on them (worst ${worst.toExponential(1)} mm)`);
      for (const o of live) { try { o.delete(); } catch { /* gone */ } }
    }
    // offset, trim and extend
    part = P.newPart();
    const fp = P.addFeature(part, 'form', { cage: FM.plane(2, 2, 100, 100), op: 'new' });
    const of = P.addFeature(part, 'offsetsurf', { sheet: fp.id, d: 5 });
    r = B.regenerateBrep(part, oc);
    const osh = r.sheets.find((s) => s.feature === of.id);
    let ymin = Infinity, ymax = -Infinity; for (let i = 1; i < osh.positions.length; i += 3) { ymin = Math.min(ymin, osh.positions[i]); ymax = Math.max(ymax, osh.positions[i]); }
    ok(allOk(r) && r.sheets.length === 2 && rel(osh.area, 10000, 1e-9) && Math.abs(ymin - 5) < 1e-5 && Math.abs(ymax - 5) < 1e-5, 'offset surface 5: a second surface body at y 5 with the same area');
    const tool = FM.rotate(FM.plane(1, 1, 200, 200), { verts: [0, 1, 2, 3] }, [0, 0, 0], [0, 0, 1], 90);
    tool.verts = tool.verts.map((p) => [p[0] + 20, p[1], p[2]]);
    const tf = P.addFeature(part, 'form', { cage: tool, op: 'new' });
    const tr = P.addFeature(part, 'trimsurf', { sheet: fp.id, tool: tf.id, at: [-40, 0, 0], keep: 'near' });
    r = B.regenerateBrep(part, oc);
    ok(allOk(r) && rel(r.sheets.find((s) => s.feature === tr.id).area, 7000, 1e-9), `trim by a crossing surface at x 20, keeping the side at x −40: area 70 × 100 = 7000 (${r.sheets.find((s) => s.feature === tr.id).area.toFixed(6)})`);
    tr.keep = 'far';
    r = B.regenerateBrep(part, oc);
    ok(allOk(r) && rel(r.sheets.find((s) => s.feature === tr.id).area, 3000, 1e-9), 'keeping the other piece: 30 × 100 = 3000');
    const ex = P.addFeature(part, 'extendsurf', { sheet: tr.id, d: 10, sides: ['umin'] });
    r = B.regenerateBrep(part, oc);
    ok(r.results.get(ex.id).status === 'error' && /one-face surface/.test(r.results.get(ex.id).message), 'extend on a 2-face surface is refused with the reason');
    // extend a one-face flat patch on all sides: a planar B-spline grows by 10 each way
    const ep = P.newPart();
    const ef = P.addFeature(ep, 'form', { cage: FM.plane(1, 1, 100, 100), op: 'new' });
    const ee = P.addFeature(ep, 'extendsurf', { sheet: ef.id, d: 10, sides: ['umin', 'umax', 'vmin', 'vmax'] });
    r = B.regenerateBrep(ep, oc);
    ok(allOk(r) && Math.abs(r.sheets.find((s) => s.feature === ee.id).area - 120 * 120) / 14400 < 1e-6, `extend a one-face flat surface 10 on every side: area 120² (${r.sheets.find((s) => s.feature === ee.id).area.toFixed(4)})`);
    // loft surface through two straight sketch lines 100 apart: the flat 100 × 100 rectangle
    const lp = P.newPart();
    const k1 = S.newSketch(); S.addLine(k1, [0, 0], [100, 0]);
    const k2 = S.newSketch(); S.addLine(k2, [0, 0], [100, 0]);
    const s1 = P.addFeature(lp, 'sketch', { sketch: k1 });
    const s2 = P.addFeature(lp, 'sketch', { sketch: k2, plane: { kind: 'fixed', o: [0, 0, 100], n: [0, 0, 1] } });
    const lf = P.addFeature(lp, 'surfloft', { sketches: [s1.id, s2.id] });
    const lt = P.addFeature(lp, 'thicken', { sheet: lf.id, t: 2, side: 'out', op: 'new' });
    r = B.regenerateBrep(lp, oc);
    ok(allOk(r) && rel(r.stats.volume, 20000, 1e-9), `loft surface through two lines 100 apart, thickened 2: volume 100 × 100 × 2 = 20000 (${r.stats.volume.toFixed(6)})`);
    void lt;
    // stitch that does not close is refused with the count of open edges
    const sp2 = P.newPart();
    const o1 = P.addFeature(sp2, 'form', { cage: FM.plane(1, 1), op: 'new' });
    const so = P.addFeature(sp2, 'stitch', { sheets: [o1.id], op: 'new' });
    r = B.regenerateBrep(sp2, oc);
    ok(r.results.get(so.id).status === 'error' && /4 open edges/.test(r.results.get(so.id).message), 'stitching an open surface alone is refused: "4 open edges left"');
    // file: the features round trip, version 3, refusals, dependencies, the mesh kernel skips them
    const back = P.readPart(P.toJSON(part));
    ok(back.features.map((f) => f.type).join() === 'form,offsetsurf,form,trimsurf,extendsurf' && JSON.parse(P.toJSON(part)).version === 244 && back.features[0].cage.faces.length === 4, 'surface features save and open (file version 3)');
    const tamper = (mut, re, what) => { const j = JSON.parse(P.toJSON(part)); mut(j); ok(throws(() => P.readPart(JSON.stringify(j)), re), what); };
    tamper((j) => { j.features[0].cage.faces[0][0] = 999; }, /Form1: A form face is bad/, 'a tampered cage inside a part is refused, naming the feature');
    tamper((j) => { j.features[0].op = 'melt'; }, /operation is bad/, 'a bad form operation refused');
    tamper((j) => { j.features[1].sheet = 'f99'; }, /its surface is bad/, 'an offset of a missing surface refused');
    tamper((j) => { j.features[3].keep = 'both'; }, /which piece/, 'a bad trim choice refused');
    tamper((j) => { j.features[0].level = 9; }, /level is bad/, 'a form level past 3 refused');
    ok(P.dependsOn(part.features[3]).includes(fp.id) && P.dependsOn(part.features[3]).includes(tf.id), 'trim depends on its surface and its tool');
    const del = JSON.parse(JSON.stringify(part));
    const gone = P.deleteFeatures(del, [fp.id]);
    ok(gone.length === 4 && del.features.length === 1, 'deleting the first form takes its offset, trim and extend with it');
    const K = await import(DEV + 'kernel.js');
    const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
    const M = await Module(); M.setup();
    const km = K.regenerate(part, M);
    ok(km.results.get(fp.id).status === 'ok' && km.sheets?.some((x) => x.feature === fp.id) && !km.mesh && km.results.get(of.id).status === 'skipped', 'MW.1688: the mesh kernel builds an open form as a surface body; the offset surface still needs the exact kernel');
    void fm;
  }

  section('surface analysis: curvature and zebra');
  {
    // a lat-long triangulation of a sphere of radius 50
    const R = 50, nu = 64, nv = 32, pos = [], idx = [];
    pos.push(0, R, 0);
    for (let j = 1; j < nv; j++) for (let i = 0; i < nu; i++) { const th = PI * j / nv, ph = 2 * PI * i / nu; pos.push(R * Math.sin(th) * Math.cos(ph), R * Math.cos(th), R * Math.sin(th) * Math.sin(ph)); }
    pos.push(0, -R, 0);
    const id = (j, i) => 1 + (j - 1) * nu + (i % nu);
    for (let i = 0; i < nu; i++) idx.push(0, id(1, i + 1), id(1, i));
    for (let j = 1; j < nv - 1; j++) for (let i = 0; i < nu; i++) idx.push(id(j, i), id(j, i + 1), id(j + 1, i + 1), id(j, i), id(j + 1, i + 1), id(j + 1, i));
    const last = pos.length / 3 - 1;
    for (let i = 0; i < nu; i++) idx.push(last, id(nv - 1, i), id(nv - 1, i + 1));
    const mesh = { positions: Float64Array.from(pos), indices: Uint32Array.from(idx) };
    ok(meshVolume(mesh) > 0, 'the test sphere mesh faces outward');
    const c = SU.curvature(mesh);
    // discrete Gauss–Bonnet: Σ K·A = 2πχ exactly
    const area = new Float64Array(pos.length / 3);
    for (let t = 0; t < idx.length; t += 3) { const q = (k) => [pos[idx[k] * 3], pos[idx[k] * 3 + 1], pos[idx[k] * 3 + 2]]; const A = V.len(V.cross(V.sub(q(t + 1), q(t)), V.sub(q(t + 2), q(t)))) / 6; for (let k = 0; k < 3; k++) area[idx[t + k]] += A; }
    let tot = 0; for (let i = 0; i < area.length; i++) tot += c.gauss[i] * area[i];
    ok(Math.abs(tot - 4 * PI) < 1e-9, `discrete Gauss–Bonnet on the sphere: Σ K·A = 4π (${tot.toFixed(12)})`);
    const eq = id(nv / 2, 0);
    ok(Math.abs(c.mean[eq] - 1 / R) / (1 / R) < 0.01 && Math.abs(c.gauss[eq] - 1 / R ** 2) / (1 / R ** 2) < 0.01, `at the equator: mean curvature ${c.mean[eq].toFixed(6)} ≈ 1/50, Gaussian ${c.gauss[eq].toExponential(4)} ≈ 1/2500 (within 1 %)`);
    const tl = FM.limitMesh(FM.torus(8, 6, 50, 20), 3);
    const ct = SU.curvature(tl);
    const at = new Float64Array(tl.positions.length / 3);
    for (let t = 0; t < tl.indices.length; t += 3) { const q = (k) => [tl.positions[tl.indices[k] * 3], tl.positions[tl.indices[k] * 3 + 1], tl.positions[tl.indices[k] * 3 + 2]]; const A = V.len(V.cross(V.sub(q(t + 1), q(t)), V.sub(q(t + 2), q(t)))) / 6; for (let k = 0; k < 3; k++) at[tl.indices[t + k]] += A; }
    let tt = 0; for (let i = 0; i < at.length; i++) tt += ct.gauss[i] * at[i];
    ok(Math.abs(tt) < 1e-9, `on a torus form's limit mesh Σ K·A = 0 (genus 1): ${tt.toExponential(1)}`);
    let flips = 0, prev = null;
    for (let k = 0; k <= 3600; k++) { const a = PI * k / 3600; const z = SU.zebra([Math.sin(a / 2), 0, Math.cos(a / 2)], [0, 0, -1], 12); if (prev !== null && z !== prev) flips++; prev = z; }
    ok(flips === 6, `zebra: turning a normal 90° sweeps the reflected ray 180°: ${flips} stripe edges (12 stripes per turn → 6)`);
  }

  section('form: a cage from a closed outline (MW.1257)');
  {
    const L = [[0, 0, 0], [60, 0, 0], [60, 30, 0], [30, 30, 0], [30, 60, 0], [0, 60, 0]];
    const sq = [[0, 0, 0], [50, 0, 0], [50, 50, 0], [0, 50, 0]];
    const disc = Array.from({ length: 720 }, (_, i) => [20 * Math.cos(i * PI / 360), 20 * Math.sin(i * PI / 360), 0]);
    const bytes = (f) => FM.formStats(FM.readForm(JSON.stringify(f)));
    const manifold = (f) => { const m = FM.limitMesh(f, 2), edges = new Map(); const key = (i) => [0, 1, 2].map((k) => m.positions[3 * i + k].toFixed(3)).join(); for (let i = 0; i < m.indices.length; i += 3) for (let k = 0; k < 3; k++) { const a = key(m.indices[i + k]), b = key(m.indices[i + (k + 1) % 3]); if (a !== b) { const e = a < b ? a + '|' + b : b + '|' + a; edges.set(e, (edges.get(e) || 0) + 1); } } return [...edges.values()].every((n) => n === 2); };
    // signed volume of the cage itself, each face fanned: positive when the faces point outward
    const volume = (f) => f.faces.reduce((s, g) => { for (let k = 1; k < g.length - 1; k++) s += V.dot(f.verts[g[0]], V.cross(f.verts[g[k]], f.verts[g[k + 1]])) / 6; return s; }, 0);
    // each cap face's area along +Z (top) counted with its sign: all positive and summing to the outline's area
    const capAreas = (f, z) => f.faces.filter((g) => g.every((v) => Math.abs(f.verts[v][2] - z) < 1e-9)).map((g) => Math.abs(g.reduce((s, v, k) => { const a = f.verts[v], b = f.verts[g[(k + 1) % g.length]]; return s + (a[0] * b[1] - b[0] * a[1]) / 2; }, 0)));
    const s4 = FM.fromOutline(sq, { height: 40, around: 4, normal: [0, 0, 1] });
    ok(s4.verts.length === 8 && s4.faces.length === 6 && rel(volume(s4), 100000), 'a square with 4 points: a box of 6 quads, faces outward');
    const l = FM.fromOutline(L, { height: 40, layers: 2, around: 12, normal: [0, 0, 1] });
    ok(l.verts.length === 36 && FM.formStats(l).closed && l.faces.every((g) => g.length <= 8), 'L, 12 around, 2 layers: a closed cage of 36 points');
    ok(L.every((c) => l.verts.some((p) => dist(p, c) < 1e-9)) && L.every((c) => l.verts.some((p) => dist(p, [c[0], c[1], 40]) < 1e-9)), 'the six corners are cage points on both ends');
    for (const z of [0, 40]) ok(rel(capAreas(l, z).reduce((a, b) => a + b, 0), 2700), `the end at ${z} fills the L and nothing outside it (area 2700)`);
    ok(rel(volume(l), 108000) && manifold(l) && bytes(l).closed, 'the L cage points outward, its limit mesh is closed, it reads back');
    const back = FM.fromOutline([...L].reverse(), { height: 40, around: 12, normal: [0, 0, 1] });
    ok(rel(volume(back), 108000), 'an outline run the other way round still points outward');
    ok(rel(volume(FM.fromOutline(L, { height: -40, around: 12, normal: [0, 0, 1] })), 108000), 'a negative height goes the other way, faces outward');
    const c = FM.fromOutline(disc, { height: 30, around: 8, normal: [0, 0, 1] });
    ok(c.verts.length === 16 && c.faces.length === 10 && c.faces.filter((g) => g.length === 8).length === 2 && c.verts.every((p) => rel(Math.hypot(p[0], p[1]), 20)), 'a circle with 8 around: eight sides and two 8-sided ends on the circle');
    ok(FM.fromOutline(disc, { height: 30, around: 7, normal: [0, 0, 1] }).verts.length === 16, 'an odd count is raised to even');
    ok(FM.fromOutline(L, { height: 5, around: 4, normal: [0, 0, 1] }).verts.length === 12, 'fewer points than corners is raised to the corners');
    const tube = FM.fromOutline(disc, { height: 30, around: 8, closed: false, normal: [0, 0, 1] });
    ok(tube.faces.length === 8 && FM.formStats(tube).boundary === 16, 'closed ends off: a tube open at both ends');
    const sh = FM.fromOutline(L, { height: 40, layers: 2, around: 12, sharp: true, normal: [0, 0, 1] });
    ok(sh.creases.length === 36 && sh.creases.every((x) => x[2] === FM.SHARP) && sh.creases.filter(([a, b]) => Math.abs(sh.verts[a][2] - sh.verts[b][2]) > 1).length === 12, 'sharp: both rims and the six upright edges (two layers each) creased');
    const big = FM.fromOutline(L, { height: 40, around: 128, normal: [0, 0, 1] });
    ok(rel(capAreas(big, 40).reduce((a, b) => a + b, 0), 2700), '128 points around still fills the L exactly');
    const code = (fn, k) => { try { fn(); return false; } catch (e) { return e.message.length > 0 && (k ? new RegExp(k, 'i').test(e.message) : true); } };
    ok(code(() => FM.fromOutline([[0, 0, 0], [10, 10, 0], [10, 0, 0], [0, 10, 0]], { height: 4 }), 'cross'), 'a bow tie is refused');
    ok(code(() => FM.fromOutline([[0, 0, 0], [20, 0, 0], [20, 20, 0], [5, -5, 0], [0, 20, 0]], { height: 4 }), 'cross'), 'a self-crossing outline is refused');
    ok(code(() => FM.fromOutline([[0, 0, 0], [10, 0, 0]], { height: 4 }), 'outline|three'), 'two points are refused');
    ok(code(() => FM.fromOutline(sq, { height: 0 }), 'height'), 'a zero height is refused');
    ok(code(() => FM.fromOutline([[0, 0, 0], [10, 0, 0], [10, 10, 5], [0, 10, 0]], { height: 4, normal: [0, 0, 1] }), 'flat'), 'an outline that is not flat is refused');
    const ch = FM.chainLoops([[[0, 0, 0], [1, 0, 0]], [[1, 1, 0], [1, 0, 0]], [[1, 1, 0], [0, 0, 0]]]);
    ok(ch.loops.length === 1 && !ch.open && ch.loops[0].length === 3, 'edges join into one closed loop whichever way they run');
    ok(FM.chainLoops([[[0, 0, 0], [1, 0, 0]], [[1, 0, 0], [1, 1, 0]]]).open, 'a chain that does not close is called open');
  }
  section('circular symmetry (MW.1428)');
  {
    const code = (fn, re) => { try { fn(); return false; } catch (e) { return new RegExp(re, 'i').test(e.message); } };
    const axis = { origin: [0, 0, 0], axis: [0, 1, 0] };
    const rad = (p) => Math.hypot(p[0], p[2]);
    const moved = (a, b) => b.verts.map((p, i) => (dist(p, a.verts[i]) > 1e-9 ? i : -1)).filter((i) => i >= 0);
    const even = (pts, n) => { const a = pts.map((p) => Math.atan2(p[2], p[0])).sort((x, y) => x - y); return a.length === n && a.every((x, i) => Math.abs(((i ? x - a[i - 1] : x - a[n - 1] + 2 * PI)) - 2 * PI / n) < 1e-9); };
    const closed = (f) => FM.formStats(f).boundary === 0;
    const c6 = FM.setSymmetryCircular(FM.cylinder(8, 2, 50, 100), { ...axis, count: 6 });
    ok(c6.version === 3 && c6.sym.kind === 'circular' && c6.sym.count === 6 && closed(c6), 'a cylinder made circular in 6 sectors: version 3, closed');
    const off = (f, v) => rad(f.verts[v]) > 1 && Math.abs(f.verts[v][1]) < 1e-9;
    const v0 = c6.verts.findIndex((p, v) => off(c6, v));
    const p0 = c6.verts[v0], out = [p0[0] / rad(p0) * 3, 0, p0[2] / rad(p0) * 3];
    const m = FM.move(c6, { verts: [v0] }, out);
    const mv = moved(c6, m), rr = mv.map((v) => rad(m.verts[v]));
    ok(mv.length === 6 && Math.max(...rr) - Math.min(...rr) < 1e-9 && even(mv.map((v) => m.verts[v]), 6), `one point moved out by 3: ${mv.length} moved, same radius, 60° apart`);
    const top = c6.verts.findIndex((p) => rad(p) < 1e-9 && p[1] > 0);
    const s = FM.move(c6, { verts: [top] }, [7, 2, 5]);
    ok(top >= 0 && moved(c6, s).length === 1 && rad(s.verts[top]) < 1e-9 && Math.abs(s.verts[top][1] - c6.verts[top][1] - 2) < 1e-9, 'a point on the axis dragged sideways moves along the axis only');
    // a loop down the side of one sector
    const ring = [...FM.cageEdges(c6)].find((e) => Math.abs(c6.verts[e.a][1]) < 1e-9 && Math.abs(c6.verts[e.b][1]) < 1e-9 && rad(c6.verts[e.a]) > 1 && rad(c6.verts[e.b]) > 1);
    const t6 = FM.setSymmetryCircular(FM.cylinder(8, 2, 50, 100, false), { ...axis, count: 6 });
    const hoop = [...FM.cageEdges(t6)].find((e) => Math.abs(t6.verts[e.a][1]) < 1e-9 && Math.abs(t6.verts[e.b][1]) < 1e-9);
    const lp = FM.insertEdgeLoop(t6, hoop.key, 0.5);
    const added = lp.verts.slice(t6.verts.length).filter((p) => Math.abs(p[1]) < 1e-9);
    ok(added.length === 6 && even(added, 6) && FM.formStats(lp).boundary === FM.formStats(t6).boundary + 12, `insert a loop in one sector: six loops (${added.length} new points at mid height)`);
    const side = c6.faces.findIndex((f) => f.length === 4 && f.every((v) => rad(c6.verts[v]) > 1));
    const ex = FM.extrudeFaces(c6, [side], 10);
    ok(ex.verts.filter((p) => rad(p) > 52).length === 24 && closed(ex), 'pull out one face: six bumps');
    const cr = FM.crease(c6, [ring.key], FM.SHARP);
    ok(cr.creases.length === 6, 'a crease on one edge: six');
    const mir = FM.setSymmetryCircular(FM.cylinder(24, 2, 50, 100), { ...axis, count: 6, mirror: true });
    const q = mir.verts.findIndex((p) => Math.abs(p[1]) < 1e-9 && rad(p) > 1 && (() => { const t = Math.atan2(p[2], p[0]) / (PI / 6); return Math.abs(t - Math.round(t)) > 1e-3; })());
    const mm = q < 0 ? null : FM.move(mir, { verts: [q] }, [mir.verts[q][0] * 0.05, 0, mir.verts[q][2] * 0.05]);
    ok(mm && moved(mir, mm).length === 12 && closed(mm), `mirror inside each sector: twelve images (${mm ? moved(mir, mm).length : 0})`);
    // the limit surface turned by one sector lies on itself
    const fine = FM.limitSamples(m, FM.patches(m).level, 2);
    const turn = V.rotationAbout([0, 0, 0], [0, 1, 0], 60);
    let worst = 0;
    for (let i = 0; i < 200; i++) { const x = V.applyMat(turn, fine[Math.floor(i * fine.length / 200)].p); worst = Math.max(worst, Math.min(...fine.map((o) => dist(o.p, x)))); }
    ok(worst < 1e-6, `200 points of the limit surface turned one sector lie on it (worst ${worst.toExponential(1)})`);
    const e8 = FM.setSectors(m, 8);
    const mv8 = moved(e8, FM.move(e8, { verts: [v0 < e8.verts.length ? e8.verts.findIndex((p) => Math.abs(p[1]) < 1e-9 && rad(p) > 1) : 0] }, [0, 1, 0]));
    ok(e8.sym.count === 8 && mv8.length === 8 && closed(e8), 'count 6 to 8: eight equal sectors');
    const off6 = FM.clearSymmetry(m);
    ok(!off6.sym && off6.version === 1 && JSON.stringify(off6.verts) === JSON.stringify(m.verts) && moved(off6, FM.move(off6, { verts: [v0] }, [1, 0, 0])).length === 1, 'turned off: same vertices, no sym, one point moves alone');
    const back = FM.readForm(FM.toJSON(m));
    ok(back.version === 3 && JSON.stringify(back.sym) === JSON.stringify(m.sym) && JSON.stringify(back.verts) === JSON.stringify(m.verts), 'written and read back');
    ok(code(() => FM.readForm({ ...JSON.parse(FM.toJSON(m)), version: 5 }), 'newer'), 'a newer cage version is refused in words');
    ok(code(() => FM.readForm({ ...JSON.parse(FM.toJSON(m)), sym: { ...m.sym, count: 65 } }), 'symmetry'), 'a bad count in a file is refused');
    const pm = FM.setSymmetry(FM.box(2, 2, 2), 'x', 0, 1);
    ok(Object.keys(JSON.parse(FM.toJSON(pm))).join() === 'format,version,verts,faces,creases,corners,sym' && pm.version === 1 && JSON.stringify(pm.sym) === '{"axis":"x","at":0,"side":1}', 'plane symmetry is written as before (version 1, the same keys)');
    ok(code(() => FM.setSymmetryCircular(FM.cylinder(8, 2), { ...axis, count: 1 }), '2 to 64'), 'one sector is refused');
    ok(code(() => FM.setSymmetryCircular(FM.cylinder(8, 2), { origin: [500, 0, 0], axis: [0, 1, 0], count: 5 }), 'sector|circular'), 'an axis the cage cannot repeat about says why');
    const z5 = (() => { try { return FM.setSymmetryCircular(FM.cylinder(8, 2), { origin: [0, 0, 0], axis: [0, 0, 1], count: 5 }); } catch (e) { return e.message; } })();
    if (VERBOSE) console.log('  note cylinder about Z, 5:', typeof z5 === 'string' ? z5 : z5.faces.length + ' faces');
    for (const n of [2, 3, 5, 12, 64]) { const f = FM.setSymmetryCircular(FM.cylinder(8, 2), { ...axis, count: n }); ok(closed(f) && f.sym.count === n, `cylinder, ${n} sectors: closed`); }
    // the other tools keep the sectors alike, or refuse
    const sub = FM.subdivideFaces(c6, [side]);
    ok(closed(sub) && sub.faces.length > c6.faces.length, 'subdivide a face');
    const del = FM.deleteFaces(c6, [side]);
    ok(FM.formStats(del).boundary === 24, 'delete a face: six holes');
    const hole = FM.topo(FM.meshOf(del)), be = [...hole.E.values()].find((e) => e.f.length === 1);
    ok(closed(FM.fillHole(del, be.key)), 'fill one hole: all six filled');
    ok(closed(FM.insertEdgeLoop(c6, ring.key, 0.5)) && closed(FM.insertEdgeLoop(c6, ring.key, 0.3)), 'loops that run over the caps stay alike in every sector');
    ok(closed(FM.insertPoint(c6, ring.key, 0.3)), 'a point on an edge');
    ok(closed(FM.flatten(c6, { faces: [side] })), 'flatten a face');
    ok(FM.setCorners(c6, [v0]).corners.length === 6, 'six corners');
    ok(FM.weld(c6, [ring.a, ring.b]).verts.length === c6.verts.length - 6, 'weld two points: six welds');
    ok(code(() => FM.deleteEdges(c6, [[...FM.cageEdges(c6)].find((e) => e.a === top || e.b === top).key]), 'axis|sector|merge'), 'merging the faces round the axis is refused');
    const pts = [[60, 0, 0], [70, 0, 0], [70, 0, 5], [60, 0, 5]];
    ok(FM.addFace(c6, pts).faces.length === c6.faces.length + 6, 'a face by clicks: six');
    ok(FM.loopPreview(c6, ring.key, 0.5).lines.length >= 1, 'loop preview');
    const moved2 = FM.followAxis(FM.setSymmetryCircular(FM.cylinder(8, 2), { ...axis, count: 6, ref: { feature: 'a1' } }), { o: [10, 0, 0], d: [0, 1, 0] });
    ok(moved2.sym.origin[0] === 10 && Math.abs(Math.hypot(moved2.verts[top][0] - 10, moved2.verts[top][2])) < 1e-9, 'the cage moves with its reference axis');
  }

  // =======================================================================================
  section('form: weights on cage points (MW.1632)');
  {
    const msg = (fn) => { try { fn(); return ''; } catch (e) { return e.message; } };
    const box = FM.box(2, 2, 2, 100, 100, 100);
    const corner = box.verts.findIndex((p) => p[0] === 50 && p[1] === 50 && p[2] === 50);
    const W = (f, v) => FM.weightOf(f, v);
    const top = (f) => { const m = FM.limitMesh(f, 3); let best = 0; for (let i = 0; i < m.positions.length; i += 3) best = Math.max(best, (m.positions[i] + m.positions[i + 1] + m.positions[i + 2]) / Math.sqrt(3)); return best; };
    const plain = FM.limitMesh(box, 2).positions;
    const one = FM.setWeights(box, [corner], 1);
    ok(!('weights' in one) && one.version === 1 && JSON.stringify(one) === JSON.stringify(box), 'weight 1 writes nothing: the cage is exactly as before');
    ok(JSON.stringify([...FM.limitMesh(one, 2).positions]) === JSON.stringify([...plain]), 'and the sheet is bit for bit the same');
    const heavy = FM.setWeights(box, [corner], 4), light = FM.setWeights(box, [corner], 0.25);
    ok(heavy.version === 4 && JSON.stringify(heavy.weights) === JSON.stringify([[corner, 4]]) && W(heavy, corner) === 4 && W(heavy, 0) === (corner === 0 ? 4 : 1), 'one weighted point: version 4, a sparse list');
    ok(top(heavy) > top(box) + 3 && top(light) < top(box) - 3, `weight 4 bulges toward the corner (${top(heavy).toFixed(2)} against ${top(box).toFixed(2)}), 0.25 flattens (${top(light).toFixed(2)})`);
    ok(JSON.stringify(FM.setWeights(heavy, [corner], 1)) === JSON.stringify(box), 'back to 1: exactly the start cage');
    const all3 = FM.setWeights(box, box.verts.map((p, v) => v), 3);
    const d3 = FM.limitMesh(all3, 2).positions.reduce((a, x, i) => Math.max(a, Math.abs(x - plain[i])), 0);
    ok(all3.weights.length === box.verts.length && d3 < 1e-5, `every point at 3 changes nothing (${d3.toExponential(1)})`);
    // the patches are the limit surface, rational
    for (const [name, f] of [['box', heavy], ['creased box', FM.crease(heavy, [FM.cageEdges(heavy)[0].key], 1.5)], ['cylinder', FM.setWeights(FM.cylinder(8, 2), [3, 9], 0.3)], ['open plane', FM.setWeights(FM.plane(4, 4), [12], 6)]]) {
      const a = vsLimit(f);
      ok(a.ex < 1e-9 && a.nEx > 0 && a.pr.patches[0].b[0][0].length === 4, `${name}: exact patches lie on the limit (${a.ex.toExponential(1)} at ${a.nEx} points)`);
      const rep = FM.patchReport(a.pr);
      ok(rep.gap < 1e-9 && rep.degExact < 1e-4, `${name}: patches meet (gap ${rep.gap.toExponential(1)}, exact pairs ${rep.degExact.toExponential(1)}°)`);
    }
    // normals by the quotient rule against finite differences of the patch
    {
      const pr = FM.patches(heavy, {});
      let worst = 0;
      for (const { b } of pr.patches) {
        const h = 1e-6, u = 0.4, v = 0.6;
        const su = V.sub(FM.evalPatch(b, u + h, v), FM.evalPatch(b, u - h, v)), sv = V.sub(FM.evalPatch(b, u, v + h), FM.evalPatch(b, u, v - h));
        worst = Math.max(worst, dist(V.norm(V.cross(su, sv)), FM.patchNormal(b, u, v)));
      }
      ok(worst < 1e-6, `patch normals by the quotient rule (${worst.toExponential(1)})`);
      const m = FM.refine(heavy, 3), t = FM.topo(m);
      const v = m.P.findIndex((_, i) => t.ve[i].length === 3);
      const n = FM.tangentNormal(m, t, v);
      const near = t.ve[v].map((k) => { const e = t.E.get(k); return e.a === v ? e.b : e.a; }).map((i) => V.sub(FM.limitPoint(m, t, i), FM.limitPoint(m, t, v)));
      ok(n && Math.max(...near.map((d) => Math.abs(V.dot(V.norm(d), n)))) < 0.15, 'the limit normal at an extraordinary point is square to the sheet round it');
    }
    // the edits keep the weights
    const P0 = heavy.verts[corner];
    const at = (f) => f.verts.findIndex((p) => dist(p, P0) < 1e-9);
    const keeps = (f, name) => ok(at(f) >= 0 && W(f, at(f)) === 4, `${name} keeps the weight on the point`);
    const ce = FM.cageEdges(heavy);
    const eAt = ce.find((e) => e.a === corner || e.b === corner);
    const loop = FM.insertEdgeLoop(heavy, eAt.key, 0.5);
    keeps(loop, 'an edge loop beside the point');
    ok(loop.weights.some(([, w]) => w === 2.5), 'new points between a weighted and a plain point take the mean (2.5)');
    keeps(FM.insertPoint(heavy, eAt.key, 0.3), 'a point on an edge');
    const fi = heavy.faces.findIndex((g) => g.includes(corner)), other = heavy.faces.findIndex((g) => !g.includes(corner));
    const sub = FM.subdivideFaces(heavy, [fi]);
    keeps(sub, 'subdivide');
    ok(sub.weights.some(([, w]) => w === 1.75), 'the face centre takes the mean of its corners (1.75)');
    const ex = FM.extrudeFaces(heavy, [fi], 20);
    ok(ex.weights.filter(([, w]) => w === 4).length >= 1, 'an extruded point copies the weight');
    ok(FM.extrudeFaces(heavy, [other], 20).weights.length === 1, 'extruding elsewhere adds no weight');
    ok(FM.extrudeEdges(FM.setWeights(FM.plane(2, 2), [0], 4), [FM.cageEdges(FM.plane(2, 2)).find((e) => e.boundary && (e.a === 0 || e.b === 0)).key], [0, 10, 0]).weights.length === 2, 'an extruded open edge copies the weight');
    const gone = FM.deleteVerts(heavy, [corner]);
    ok(!('weights' in gone) && gone.version === 1, 'deleting the weighted point drops the list and the version');
    keeps(FM.deleteFaces(heavy, [other]), 'deleting a face');
    keeps(FM.fillHole(FM.deleteFaces(heavy, [other]), FM.cageEdges(FM.deleteFaces(heavy, [other])).find((e) => e.boundary).key), 'filling a hole');
    keeps(FM.addFace(heavy, [[200, 0, 0], [210, 0, 0], [210, 10, 0]]), 'a face by clicks');
    keeps(FM.crease(heavy, [eAt.key], 2), 'creasing');
    keeps(FM.setCorners(heavy, [corner]), 'marking it sharp');
    ok(W(FM.flatten(heavy, { faces: [fi] }), corner) === 4 && W(FM.move(heavy, { verts: [corner] }, [1, 2, 3]), corner) === 4 && W(FM.scale(heavy, { verts: [corner] }, [0, 0, 0], 2), corner) === 4, 'move, scale and flatten');
    {
      const nb = eAt.a === corner ? eAt.b : eAt.a;
      const w = FM.weld(heavy, [corner, nb]);
      ok(w.weights.length === 1 && w.weights[0][1] === 2.5, 'weld takes the mean');
      const far = FM.box(1, 1, 1, 20, 20, 20), two = { ...far, verts: [...far.verts, ...far.verts.map((p) => [p[0] + 60, p[1], p[2]])], faces: [...far.faces, ...far.faces.map((g) => g.map((v) => v + 8))] };
      const xp = two.faces.findIndex((g) => g.every((v) => two.verts[v][0] === 10)), xm = two.faces.findIndex((g) => g.every((v) => two.verts[v][0] === 50));
      const br = FM.bridge(FM.setWeights(two, two.faces[xp], 3), { face: xp }, { face: xm }, { segments: 2 });
      ok(br.weights.filter(([, x]) => x === 2).length === 4 && br.weights.filter(([, x]) => x === 3).length === 4, 'bridge: the new row takes the mean of its two ends');
    }
    // symmetry: mirrored points get the same weight
    const mir = FM.setSymmetry(heavy, 'x', 0, 1);
    ok(mir.version === 4 && mir.weights.length === 2 && mir.weights.every(([, w]) => w === 4) && mir.weights.every(([v]) => Math.abs(Math.abs(mir.verts[v][0]) - 50) < 1e-9), 'mirror on: the point and its image are weighted');
    const mset = FM.setWeights(FM.setSymmetry(box, 'x', 0, 1), [corner >= 0 ? FM.setSymmetry(box, 'x', 0, 1).verts.findIndex((p) => p[0] === -50 && p[1] === 50 && p[2] === 50) : 0], 3);
    ok(mset.weights.length === 2, 'setting a point on the mirrored side sets both');
    ok(FM.insertEdgeLoop(mir, FM.cageEdges(mir).find((e) => mir.weights.some(([v]) => v === e.a || v === e.b)).key, 0.4).weights.filter(([, w]) => w === 4).length === 2, 'a loop on a mirrored cage keeps both');
    ok(FM.clearSymmetry(mir).version === 4, 'mirror off keeps version 4');
    const off = FM.setSymmetryPlane(heavy, { o: [0, 0, 0], n: [Math.SQRT1_2, 0, Math.SQRT1_2], side: 1 });
    ok(off.version === 4 && off.weights.length >= 1, 'a slanted mirror plane keeps weights');
    {
      const axis = { origin: [0, 0, 0], axis: [0, 1, 0] };
      const c0 = FM.setSymmetryCircular(FM.cylinder(8, 2, 50, 100), { ...axis, count: 6 });
      const rim = c0.verts.findIndex((p) => Math.abs(p[1] - 50) < 1e-9 && Math.hypot(p[0], p[2]) > 10);
      const c = FM.setWeights(c0, [rim], 3);
      ok(c.version === 4 && c.weights.length === 6, 'circular: all six images are weighted');
      const ring = FM.cageEdges(c).find((e) => (e.a === rim || e.b === rim) && Math.abs(c.verts[e.a][1] - c.verts[e.b][1]) > 1);
      const lp = FM.insertEdgeLoop(c, ring.key, 0.5);
      ok(lp.version === 4 && lp.weights.filter(([, w]) => w === 3).length === 6 && lp.weights.filter(([, w]) => w === 2).length >= 6, 'a loop on a circular cage keeps them alike');
      ok(FM.setSectors(c, 8).weights.length === 8, 'another number of sectors keeps them');
      ok(FM.setSymmetryCircular(FM.setWeights(FM.cylinder(8, 2, 50, 100), FM.cylinder(8, 2, 50, 100).verts.map((p, v) => v), 2), { ...axis, count: 5 }).version === 4, 'making a weighted cage circular keeps weights');
      ok(FM.setWeights(c, [rim], 1).version === 3, 'back to 1: version 3 again');
    }
    // fitting and pulling still converge
    {
      const sphere = (p) => V.mul(V.norm(p), 50);
      const base = FM.setWeights(FM.box(2, 2, 2, 100, 100, 100), [corner], 4);
      for (const w of [base, FM.setWeights(base, [corner], 0.2)]) {
        const f = FM.fitTo(w, sphere);
        const m = FM.subdivide(FM.meshOf(f)), t = FM.topo(m);
        let worst = 0;
        for (let v = 0; v < f.verts.length; v++) worst = Math.max(worst, Math.abs(V.len(FM.limitPoint(m, t, v)) - 50));
        ok(worst < 1e-6 && f.weights.length === 1, `fit to a ball with weight ${W(w, corner)}: limit points on it (${worst.toExponential(1)})`);
        const pl = FM.pullTo(w, sphere, { rounds: 200 });
        ok(pl.worst < 1e-4 && pl.form.weights.length === 1, `pull onto a ball with weight ${W(w, corner)} (${pl.worst.toExponential(1)} left)`);
      }
    }
    // files, refusals, the version
    const back = FM.readForm(FM.toJSON(heavy));
    ok(back.version === 4 && JSON.stringify(back.weights) === JSON.stringify(heavy.weights), 'written and read back');
    for (const bad of [20, 0.05, 0, -1, NaN]) ok(/0\.1.*10/.test(msg(() => FM.setWeights(box, [corner], bad))), `weight ${bad} is refused in words`);
    ok(/point/i.test(msg(() => FM.setWeights(box, [], 2))), 'no point picked is refused in words');
    const file = (weights) => () => FM.readForm({ ...JSON.parse(FM.toJSON(heavy)), weights });
    ok([[[0, 20]], [[999, 2]], [[0, 2], [0, 3]], [[0]], 'x'].every((x) => /weight/i.test(msg(file(x)))), 'damaged weights in a file are refused');
    {
      const part = P.newPart(); P.addFeature(part, 'form', { cage: heavy, op: 'new' });
      const j = JSON.parse(P.toJSON(part));
      ok(j.version === P.fileVersion(part) && j.version === 244 && FM.usesFormWeights(part), `a part with weights (a form) says file version ${j.version}`);
      const rd = P.readPart(P.toJSON(part));
      ok(JSON.stringify(rd.features[0].cage.weights) === JSON.stringify(heavy.weights), 'and opens with them');
      const p2 = P.newPart(); P.addFeature(p2, 'form', { cage: box, op: 'new' });
      ok(JSON.parse(P.toJSON(p2)).version === 244 && !FM.usesFormWeights(p2), 'a part without weights: the version of any finished form (MW.1688)');
    }
    // the exact body: rational B-spline faces, a valid solid, and the volume of the patches
    {
      const res = FB.formShape(oc, heavy);
      const res0 = FB.formShape(oc, box);
      ok(res.closed && res.report.valid && res.report.gap < 1e-9, `exact body from a weighted cage is a valid solid (${res.report.patches} patches)`);
      ok(res.report.volume > res0.report.volume * 1.01, `it holds more than the unweighted one (${res.report.volume.toFixed(1)} against ${res0.report.volume.toFixed(1)})`);
      // volume of the rational patches by quadrature, from the patch points alone
      let vol = 0;
      for (const { b } of FM.patches(heavy, {}).patches) {
        const N = 40, h = 1e-5;
        for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) {
          const u = (i + 0.5) / N, v = (k + 0.5) / N;
          const su = V.mul(V.sub(FM.evalPatch(b, u + h, v), FM.evalPatch(b, u - h, v)), 1 / (2 * h)), sv = V.mul(V.sub(FM.evalPatch(b, u, v + h), FM.evalPatch(b, u, v - h)), 1 / (2 * h));
          vol += V.dot(FM.evalPatch(b, u, v), V.cross(su, sv)) / 3 / (N * N);
        }
      }
      ok(rel(res.report.volume, vol, 2e-3), `volume agrees with quadrature of the patches (${vol.toFixed(1)})`);
      res.shape.delete(); res0.shape.delete();
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const VERBOSE = process.argv.includes('--verbose');
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
  const section = (t) => console.log('\n== ' + t);
  await runFormTests({ ok, section });
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
