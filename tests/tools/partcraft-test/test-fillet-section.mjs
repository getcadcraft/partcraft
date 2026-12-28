#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-fillet-section.mjs — the Fillet's cross section: circular, conic (rho) or curvature (fillet-section.js, kernel.js).
 * Mesh kernel only. The points of each section, real rebuilds measured on the built mesh, a rim, the refusals in words,
 * the file and script round trips, the change to a chamfer.
 *   node tools/partcraft-test/test-fillet-section.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

export async function runFilletSectionTests({ ok, section, M = null }) {
  const I18N = await import(DEV + 'i18n.js');
  I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
  const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), K = await import(DEV + 'kernel.js');
  const F = await import(DEV + 'fillet-section.js'), SC = await import(DEV + 'script.js'), EC = await import(DEV + 'edge-convert.js');
  if (!M) { const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')); M = await Module(); M.setup(); }
  const near = (a, b, t = 1e-9) => Math.abs(a - b) <= t;

  section('Fillet section: the points (square corner, 8 mm)');
  const tA = [8, 0], X = [0, 0], tB = [0, 8];
  const mid = (sec, rho) => F.sectionPoint(F.sectionCurve(tA, X, tB, sec, rho), 0.5);
  for (const [sec, rho] of [['conic', 0.05], ['conic', 0.3], ['conic', 0.5], ['conic', 0.95], ['curvature', 0.5]]) {
    const pts = F.sectionPoints(tA, X, tB, sec, rho, 64);
    ok(pts.length === 63 && pts.every(([x, y]) => x > 0 && y > 0 && x < 8 && y < 8 && x + y <= 8 + 1e-12), `${sec} ${rho}: every point lies inside the triangle of the chord and the two face lines`);
    const c = F.sectionCurve(tA, X, tB, sec, rho), a = F.sectionPoint(c, 0), b = F.sectionPoint(c, 1);
    ok(near(a[0], 8) && near(a[1], 0) && near(b[0], 0) && near(b[1], 8), `${sec} ${rho}: the ends are the touch points`);
    const p1 = F.sectionPoint(c, 1e-5), p2 = F.sectionPoint(c, 1 - 1e-5);
    ok(p1[1] / (8 - p1[0]) < 1e-2 && p2[0] / (8 - p2[1]) < 1e-2, `${sec} ${rho}: it leaves both faces tangentially`);
  }
  for (const rho of [0.1, 0.3, 0.7, 0.9]) ok(near(Math.hypot(...mid('conic', rho)), (1 - rho) * 4 * Math.SQRT2, 1e-12), `conic ${rho}: the middle is (1 − rho) of the way from the corner to the chord`);
  const arcMid = 8 * (Math.SQRT2 - 1);
  ok(near(Math.hypot(...mid('conic', Math.SQRT2 - 1)), arcMid, 1e-12), 'conic √2 − 1 passes through the middle of the arc');
  ok(F.sectionPoints(tA, X, tB, 'conic', Math.SQRT2 - 1, 32).every((p) => near(Math.hypot(p[0] - 8, p[1] - 8), 8, 1e-12)), 'conic √2 − 1 on a square corner is the circle itself');
  ok(Math.hypot(...mid('conic', 0.3)) > arcMid && Math.hypot(...mid('conic', 0.7)) < arcMid, 'rho 0.3 is flatter than the arc (farther from the corner), 0.7 is fuller (nearer)');
  // curvature: zero at both ends (second difference square to the face vanishes)
  const cv = F.sectionCurve(tA, X, tB, 'curvature'), h = 1e-3;
  const bend = (u, k) => (F.sectionPoint(cv, u + h)[k] - 2 * F.sectionPoint(cv, u)[k] + F.sectionPoint(cv, u - h)[k]) / (h * h);
  ok(Math.abs(bend(h, 1)) < 0.5 && Math.abs(bend(1 - h, 0)) < 0.5, `curvature: no bend square to the faces at the joins (${bend(h, 1).toFixed(3)})`);
  ok(F.rhoOf({}) === 0.5 && F.rhoOf({ rho: 2 }) === 0.95 && F.rhoOf({ rho: 0 }) === 0.05 && F.sectionOf({ section: 'x' }) === 'circular', 'rho is held to 0.05 … 0.95 (0.5 when absent); an unknown section is circular');

  section('Fillet section: real rebuilds, mesh kernel');
  const prism = (pts, depth = 40) => {
    const part = P.newPart('Section'), sk = S.newSketch();
    const ids = pts.map(([x, y]) => S.addPoint(sk, x, y));
    ids.forEach((id, i) => S.addLine(sk, id, ids[(i + 1) % ids.length]));
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, depth });
    return part;
  };
  const ref = (e) => ({ faces: [...e.faces], at: [...e.at] });
  const box = prism([[0, 0], [40, 0], [40, 40], [0, 40]]);
  let r = K.regenerate(box, M);
  const v0 = r.stats.volume;
  const up = r.edges.filter((e) => e.type === 'line' && near(Math.abs(e.b[1] - e.a[1]), 40, 1e-6))[0];
  const corner = [up.a[0], up.a[2]];
  const f = P.addFeature(box, 'fillet', { edges: [ref(up)], r: 8 });
  /** The built round: distance from the old corner to its nearest point, and its extent from the corner along the two faces. */
  const measure = () => {
    r = K.regenerate(box, M);
    const res = r.results.get(f.id);
    if (res.status !== 'ok') return { res };
    const fi = r.faces.findIndex((x) => x.name === `${f.id}.blend:0`), pos = r.mesh.positions, idx = r.mesh.indices;
    let nearest = Infinity, far = 0, count = 0;
    for (let i = 0; i < idx.length / 3; i++) if (r.mesh.triFace[i] === fi) for (let q = 0; q < 3; q++) {
      const v = idx[i * 3 + q], dx = Math.abs(pos[v * 3] - corner[0]), dz = Math.abs(pos[v * 3 + 2] - corner[1]);
      count++; nearest = Math.min(nearest, Math.hypot(dx, dz)); far = Math.max(far, dx, dz);
    }
    const unnamed = [...r.mesh.triFace].filter((x) => x < 0).length;
    return { res, face: r.faces[fi], nearest, far, count, unnamed, taken: v0 - r.stats.volume };
  };
  const circ = measure();
  ok(circ.res.status === 'ok' && circ.face.type === 'cylinder' && near(circ.far, 8, 1e-4) && near(circ.nearest, arcMid, 0.02), `circular: a cylinder, 8 mm along both faces, middle ${circ.nearest.toFixed(4)} from the old corner`);
  const got = {};
  for (const [key, patch] of [['c03', { section: 'conic', rho: 0.3 }], ['c07', { section: 'conic', rho: 0.7 }], ['c95', { section: 'conic', rho: 0.95 }], ['c05', { section: 'conic', rho: 0.05 }], ['g2', { section: 'curvature' }]]) {
    delete f.rho; Object.assign(f, patch);
    const m = (got[key] = measure());
    ok(m.res.status === 'ok' && m.face?.type === 'other' && near(m.far, 8, 1e-4) && m.unnamed === 0, `${key}: built, face 'other' (no radius), 8 mm along both faces, ${m.unnamed} unnamed triangles (${m.res.message || ''})`);
  }
  ok(near(got.c03.nearest, 0.7 * 4 * Math.SQRT2, 0.02) && near(got.c07.nearest, 0.3 * 4 * Math.SQRT2, 0.02), `rho moves the middle: 0.3 → ${got.c03.nearest?.toFixed(4)}, 0.7 → ${got.c07.nearest?.toFixed(4)} mm from the old corner`);
  ok(got.c03.taken > circ.taken && got.c07.taken < circ.taken, `flatter takes more off: ${got.c03.taken.toFixed(1)} > ${circ.taken.toFixed(1)} > ${got.c07.taken.toFixed(1)} mm³`);
  // the parabola: area between the two faces and the curve = a² / 6
  Object.assign(f, { section: 'conic', rho: 0.5 });
  const par = measure();
  ok(near(par.taken, (64 / 6) * 40, 1), `rho 0.5 (a parabola) takes a²/6 × length: ${par.taken.toFixed(3)} mm³`);
  delete f.rho; f.section = 'curvature';

  section('Fillet section: Tangent with a weight (MW.1525)');
  {
    const P0 = [10, 0], C = [0, 0], P1 = [0, 10], centre = [10, 10];
    const at = (w, u) => F.sectionPoint(F.sectionCurve(P0, C, P1, 'tangent', w), u);
    for (const [w, d] of [[0.5, 5.61], [1, 4.142], [1.5, 2.68]]) ok(near(Math.hypot(...at(w, 0.5)), d, 0.005), `weight ${w}: the middle is ${Math.hypot(...at(w, 0.5)).toFixed(4)} mm from the corner (${d})`);
    const worst = (turn) => {   // weight 1 against the arc, radius 10, for a round turning through `turn`
      const t = turn * Math.PI / 180, a = [10 * Math.tan(t / 2), 0], b = [10 * Math.tan(t / 2) * -Math.cos(t), 10 * Math.tan(t / 2) * Math.sin(t)], o = [a[0], 10];
      const c = F.sectionCurve(a, C, b, 'tangent', 1);
      let w = 0; for (let i = 0; i <= 200; i++) w = Math.max(w, Math.abs(Math.hypot(...F.sectionPoint(c, i / 200).map((x, k) => x - o[k])) - 10));
      return w;
    };
    for (const turn of [10, 45, 90, 100, 101, 135, 160, 175]) ok(worst(turn) < 0.01, `weight 1, turning ${turn}°: within ${worst(turn).toExponential(1)} mm of the arc (0.1 % of 10 mm)`);
    for (const w of [0.2, 0.5, 1, 1.5, 3]) {
      const a = at(w, 1e-6), b = at(w, 1 - 1e-6);
      ok(a[1] / (10 - a[0]) < 1e-3 && b[0] / (10 - b[1]) < 1e-3, `weight ${w}: leaves both faces tangentially`);
    }
    const sq = F.tangentHandle(Math.PI / 2, 3), wedge = F.tangentHandle(2 * Math.PI / 3, 3);
    ok(sq.h === 0.98 && near(sq.maxWeight, 0.98 / ((4 / 3) * Math.tan(Math.PI / 8)), 1e-12) && wedge.h === 0.98 && near(wedge.maxWeight, 1.96, 1e-9), `h is held at 0.98: a square corner takes weight ${sq.maxWeight.toFixed(3)}, a 60° edge ${wedge.maxWeight.toFixed(3)}`);
    ok(F.weightOf({}) === 1 && F.weightOf({ weight: 9 }) === 3 && F.weightOf({ weight: 0 }) === 0.2, 'weight is held to 0.2 … 3 (1 when absent)');
    void centre;
  }
  Object.assign(f, { section: 'tangent', weight: 1 }); delete f.rho;
  const t1 = measure();
  f.weight = 0.5; const t05 = measure(); f.weight = 1.5; const t15 = measure();
  ok(t1.res.status === 'ok' && near(t1.nearest, arcMid, 0.02) && near(t05.nearest, 5.606 * 0.8, 0.02) && near(t15.nearest, 2.678 * 0.8, 0.02) && near(t15.far, 8, 1e-4) && !t15.unnamed && !t15.res.weightHeld,
    `built, 8 mm: middle ${t05.nearest?.toFixed(4)} / ${t1.nearest?.toFixed(4)} / ${t15.nearest?.toFixed(4)} at weight 0.5 / 1 / 1.5`);
  f.weight = 3; const t3 = measure();
  ok(t3.res.status === 'ok' && near(t3.res.weightHeld, 0.98 / ((4 / 3) * Math.tan(Math.PI / 8)), 1e-6), `weight 3: held back, the corner takes ${t3.res.weightHeld?.toFixed(3)}`);
  {
    f.weight = 1.5; r = K.regenerate(box, M);
    const file15 = P.toJSON(box), j = JSON.parse(file15);
    ok(j.version === 214 && P.VERSION >= 214, `the file says version ${j.version}, so an older PartCraft refuses it`);
    const bk = P.readPart(j).features.find((x) => x.id === f.id);
    ok(bk.section === 'tangent' && bk.weight === 1.5 && near(K.regenerate(P.readPart(j), M).stats.volume, r.stats.volume, 1e-6), 'saved and reopened: the same section, weight and volume');
    const tx = SC.partToScript(box).text, m2 = SC.scriptToPart(tx), g3 = (m2.part || m2).features.find((x) => x.type === 'fillet');
    ok(g3.section === 'tangent' && g3.weight === 1.5, 'the part script keeps section and weight');
    const PP1 = await import(DEV + 'params-part.js');
    ok(PP1.partAdapter.targets(box).get(f.id + '.weight')?.max === 3, 'a parameter or a typed value can set the weight');
    const c1 = EC.convertEdgeBreak(bk), o1 = c1.next || c1.feature || c1;
    ok(o1.weight === undefined, 'turned into a chamfer it keeps no weight');
  }
  { // sized by width: the width is still the distance between the two touch lines
    const w = 8 * Math.SQRT2;
    Object.assign(f, { by: 'width', w, section: 'tangent', weight: 1.5 });
    const m = measure();
    ok(m.res.status === 'ok' && near(m.far, 8, 1e-4) && near(m.nearest, 2.678 * 0.8, 0.02), `Width ${w.toFixed(3)} with Tangent 1.5: ${m.far.toFixed(4)} mm along each face, middle ${m.nearest.toFixed(4)}`);
    delete f.by; delete f.w;
  }
  delete f.weight; delete f.section;

  section('Fillet section: a rim, an inside corner, the refusals');
  const cyl = P.newPart('Rim');
  {
    const sk = S.newSketch(), c = S.addPoint(sk, 0, 0);
    S.addCircle(sk, c, 20);
    const s = P.addFeature(cyl, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(cyl, 'extrude', { sketch: s.id, depth: 20 });
  }
  r = K.regenerate(cyl, M);
  const cv0 = r.stats.volume, rimEdge = r.edges.find((e) => e.type === 'circle' && e.at[1] > 10);
  const rf = P.addFeature(cyl, 'fillet', { edges: [ref(rimEdge)], r: 4 });
  const took = {};
  for (const [key, patch] of [['circular', {}], ['conic', { section: 'conic', rho: 0.3 }], ['curvature', { section: 'curvature' }]]) {
    delete rf.rho; Object.assign(rf, patch);
    r = K.regenerate(cyl, M);
    const res = r.results.get(rf.id), face = r.faces.find((x) => x.name === `${rf.id}.blend:0`), unnamed = [...r.mesh.triFace].filter((x) => x < 0).length;
    took[key] = cv0 - r.stats.volume;
    ok(res.status === 'ok' && face?.type === (key === 'circular' ? 'torus' : 'other') && unnamed === 0, `rim ${key}: built (${res.message || ''}), face ${face?.type}, ${unnamed} unnamed, ${took[key].toFixed(2)} mm³ off`);
  }
  ok(took.conic > took.circular, 'rim: conic 0.3 takes more off than the arc');

  const step = prism([[0, 0], [40, 0], [40, 10], [10, 10], [10, 40], [0, 40]], 20);
  r = K.regenerate(step, M);
  const sv = r.stats.volume, inner = r.edges.find((e) => e.type === 'line' && near(Math.abs(e.b[1] - e.a[1]), 20, 1e-6) && near(Math.abs(e.a[0]), 10, 1e-6) && near(Math.abs(e.a[2]), 10, 1e-6));
  const sf = P.addFeature(step, 'fillet', { edges: [ref(inner)], r: 6, section: 'conic', rho: 0.3 });
  r = K.regenerate(step, M);
  ok(r.results.get(sf.id).status === 'ok' && r.stats.volume > sv && r.faces.find((x) => x.name === `${sf.id}.blend:0`)?.type === 'other', `an inside corner is filled: +${(r.stats.volume - sv).toFixed(2)} mm³`);

  // three edges at one corner
  const tri = prism([[0, 0], [40, 0], [40, 40], [0, 40]]);
  r = K.regenerate(tri, M);
  const tv = r.stats.volume, p0 = r.edges.find((e) => e.type === 'line').a;
  const three = r.edges.filter((e) => e.type === 'line' && [e.a, e.b].some((p) => Math.hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]) < 1e-6));
  // MW.1660: corners are mitred for a shaped section too (they were refused)
  const tf = P.addFeature(tri, 'fillet', { edges: three.map(ref), r: 5 });
  r = K.regenerate(tri, M);
  const circTaken = tv - r.stats.volume;
  /** Every edge of the built mesh is used by two triangles, once in each direction. */
  const closed = (rr) => {
    const pos = rr.mesh.positions, idx = rr.mesh.indices, key = (i) => [0, 1, 2].map((k) => pos[i * 3 + k].toFixed(3)).join(','), uses = new Map();
    for (let t = 0; t < idx.length / 3; t++) for (let q = 0; q < 3; q++) {
      const a = key(idx[t * 3 + q]), b = key(idx[t * 3 + (q + 1) % 3]);
      if (a === b) continue;
      const k = a < b ? a + '|' + b : b + '|' + a;
      uses.set(k, (uses.get(k) || 0) + (a < b ? 1 : -1));
    }
    return [...uses.values()].every((v) => v === 0);
  };
  for (const [name, patch] of [['conic 0.3', { section: 'conic', rho: 0.3 }], ['curvature', { section: 'curvature' }], ['tangent', { section: 'tangent', weight: 1.5 }], ['conic 8 / 3', { section: 'conic', rho: 0.5, r: 8, d2: 3 }], ['curvature 8 / 3 swapped', { section: 'curvature', r: 8, d2: 3, swap: true }]]) {
    for (const k of ['section', 'rho', 'weight', 'd2', 'swap']) delete tf[k];
    Object.assign(tf, { r: 5 }, patch);
    r = K.regenerate(tri, M);
    const res = r.results.get(tf.id), taken = tv - r.stats.volume;
    ok(three.length === 3 && res.status === 'ok' && /mitered/i.test(res.warning || '') && closed(r) && taken > 0 && taken < (patch.d2 ? 8 * 3 / 2 * 40 * 3 : 5 * 5 / 2 * 40 * 3), `three edges at a corner, ${name}: built, mitred and said, closed, ${taken.toFixed(1)} mm³ off (circular r5 ${circTaken.toFixed(1)}; ${res.message || res.warning || ''})`);
  }
  for (const k of ['rho', 'weight', 'd2', 'swap']) delete tf[k];
  Object.assign(tf, { section: 'circular', r: 5 });
  r = K.regenerate(tri, M);
  ok(r.results.get(tf.id).status === 'ok', 'circular still builds there');

  section('Fillet second distance (MW.1660)');
  {
    delete f.rho; delete f.weight; delete f.section; f.r = 8;
    /** The blend face's largest distance from the old corner along each of the two faces. */
    const reach = () => {
      r = K.regenerate(box, M);
      const res = r.results.get(f.id);
      if (res.status !== 'ok') return { res, x: NaN, z: NaN };
      const fi = r.faces.findIndex((q) => q.name === `${f.id}.blend:0`), pos = r.mesh.positions, idx = r.mesh.indices;
      let x = 0, z = 0;
      for (let i = 0; i < idx.length / 3; i++) if (r.mesh.triFace[i] === fi) for (let q = 0; q < 3; q++) {
        const v = idx[i * 3 + q];
        x = Math.max(x, Math.abs(pos[v * 3] - corner[0])); z = Math.max(z, Math.abs(pos[v * 3 + 2] - corner[1]));
      }
      return { res, x, z, taken: v0 - r.stats.volume, face: r.faces[fi], closed: closed(r), unnamed: [...r.mesh.triFace].filter((q) => q < 0).length };
    };
    const got = {};
    for (const [name, patch] of [['conic 0.3', { section: 'conic', rho: 0.3 }], ['conic 0.5', { section: 'conic', rho: 0.5 }], ['conic 0.7', { section: 'conic', rho: 0.7 }], ['curvature', { section: 'curvature' }], ['tangent', { section: 'tangent', weight: 1 }]]) {
      delete f.rho; delete f.weight; delete f.swap; Object.assign(f, patch, { d2: 3 });
      const a = reach(); f.swap = true; const b = reach();
      got[name] = a;
      const lo = (m) => Math.min(m.x, m.z), hi = (m) => Math.max(m.x, m.z);
      ok(a.res.status === 'ok' && near(hi(a), 8, 1e-4) && near(lo(a), 3, 1e-4) && a.face.type === 'other' && !a.unnamed && a.closed, `${name}: 8 mm on one face, 3 on the other (${a.x.toFixed(4)}, ${a.z.toFixed(4)}) ${a.res.message || ''}`);
      ok(b.res.status === 'ok' && near(a.x, b.z, 1e-4) && near(a.z, b.x, 1e-4) && near(a.taken, b.taken, 0.5), `${name}: Swap sides exchanges them (${b.x.toFixed(4)}, ${b.z.toFixed(4)})`);
      ok(a.taken > 0 && a.taken < 8 * 3 / 2 * 40, `${name}: between the chamfer 8 x 3 (480 mm³) and the sharp body: ${a.taken.toFixed(2)}`);
      delete f.swap;
    }
    ok(near(got['conic 0.5'].taken, 8 * 3 / 6 * 40, 1), `a parabola takes a·b/6 x length: ${got['conic 0.5'].taken.toFixed(3)} (160)`);

    // an inside edge
    Object.assign(sf, { r: 8, d2: 3, section: 'conic', rho: 0.5 });
    r = K.regenerate(step, M);
    ok(r.results.get(sf.id).status === 'ok' && near(r.stats.volume - sv, 8 * 3 / 6 * 20, 1) && closed(r), `inside edge 8 / 3: +${(r.stats.volume - sv).toFixed(2)} mm³ (80) ${r.results.get(sf.id).message || ''}`);

    // a cylinder's rim: 6 on the cap, 2 down the wall
    delete rf.rho; Object.assign(rf, { r: 6, d2: 2, section: 'conic', rho: 0.5 });
    const rim = () => {
      r = K.regenerate(cyl, M);
      const res = r.results.get(rf.id), fi = r.faces.findIndex((q) => q.name === `${rf.id}.blend:0`), pos = r.mesh.positions, idx = r.mesh.indices;
      let inner = 99, low = 99, high = -99;
      for (let i = 0; i < idx.length / 3; i++) if (r.mesh.triFace[i] === fi) for (let q = 0; q < 3; q++) {
        const v = idx[i * 3 + q];
        inner = Math.min(inner, Math.hypot(pos[v * 3], pos[v * 3 + 2])); low = Math.min(low, pos[v * 3 + 1]); high = Math.max(high, pos[v * 3 + 1]);
      }
      return { res, cap: 20 - inner, wall: high - low, closed: closed(r) };
    };
    let m = rim();
    ok(m.res.status === 'ok' && near(m.cap, 6, 0.02) && near(m.wall, 2, 1e-4) && m.closed, `rim 6 / 2: ${m.cap.toFixed(4)} mm in on the cap, ${m.wall.toFixed(4)} mm down the wall ${m.res.message || ''}`);
    rf.swap = true; m = rim();
    ok(m.res.status === 'ok' && near(m.cap, 2, 0.02) && near(m.wall, 6, 1e-4), `rim swapped: ${m.cap.toFixed(4)} / ${m.wall.toFixed(4)}`);
    Object.assign(rf, { r: 30, d2: 2 }); delete rf.swap; r = K.regenerate(cyl, M);
    ok(r.results.get(rf.id).status !== 'ok' && /30 mm does not fit/.test(r.results.get(rf.id).message), 'rim too big is refused with its own distance: ' + r.results.get(rf.id).message);
    Object.assign(rf, { r: 2, d2: 25 }); r = K.regenerate(cyl, M);
    ok(r.results.get(rf.id).status !== 'ok' && /25 mm does not fit/.test(r.results.get(rf.id).message), 'the wall distance is checked against the wall: ' + r.results.get(rf.id).message);

    // refusals, each in words
    const say = (patch) => {
      for (const k of ['rho', 'weight', 'section', 'swap', 'keep', 'by', 'w', 'r2']) delete f[k];
      Object.assign(f, { r: 8, d2: 3, section: 'conic', rho: 0.5 }, patch);
      r = K.regenerate(box, M);
      return r.results.get(f.id).status === 'ok' ? 'ok' : r.results.get(f.id).message;
    };
    ok(/circular arc cannot reach/.test(say({ section: 'circular' })), 'refused with Circular');
    ok(/Size by Width/.test(say({ by: 'width', w: 8 })), 'refused with Size by Width');
    ok(/Keep the far edge/.test(say({ keep: true })), 'refused with Keep the far edge');
    ok(/changes along the edge/.test(say({ r2: 4 })), 'refused with a second radius along the edge');
    ok(/second distance/i.test(say({ d2: 0 })), 'refused at zero');
    ok(/A 50 mm distance does not fit/.test(say({ d2: 50 })), 'a distance wider than the face is refused: ' + say({ d2: 50 }));
    for (const k of ['by', 'w', 'r2']) delete f[k];
    const fl = P.addFeature(tri, 'fillet', { edges: [], r: 1, full: [{ name: 'f2.start' }], d2: 3 });
    r = K.regenerate(tri, M);
    ok(/Full round/.test(r.results.get(fl.id).message || ''), 'refused on a Full round: ' + r.results.get(fl.id).message);

    // the file, the script, a parameter, a change to a chamfer
    say({ swap: true, section: 'conic', rho: 0.3 });
    const vv = K.regenerate(box, M).stats.volume, j2 = JSON.parse(P.toJSON(box)), bk = P.readPart(j2).features.find((x) => x.id === f.id);
    ok(bk.d2 === 3 && bk.swap === true && near(K.regenerate(P.readPart(j2), M).stats.volume, vv, 1e-6), 'saved and reopened: the same second distance, side and body');
    const tx = SC.partToScript(box).text, mk = SC.scriptToPart(tx), g4 = (mk.part || mk).features.find((x) => x.type === 'fillet');
    ok(g4.d2 === 3 && g4.swap === true, 'the part script keeps d2 and swap');
    const PP2 = await import(DEV + 'params-part.js');
    ok(!!PP2.partAdapter.targets(box).get(f.id + '.d2'), 'a parameter can drive the second distance');
    const c2 = EC.convertEdgeBreak(bk), o2 = c2.next || c2.feature || c2;
    ok(o2.type === 'chamfer' && o2.mode === 'two' && o2.d === 8 && o2.d2 === 3 && o2.flip === true && o2.swap === undefined, 'turned into a chamfer it keeps both distances and the side');
    for (const k of ['d2', 'swap', 'rho', 'section']) delete f[k];
    Object.assign(sf, { r: 6 }); delete sf.d2; delete rf.d2; Object.assign(rf, { r: 4 });
  }

  // a pocket's floor corner: three inside edges
  {
    const pk = prism([[0, 0], [40, 0], [40, 40], [0, 40]]);
    const sk = S.newSketch(), ids = [[10, 10], [30, 10], [30, 30], [10, 30]].map(([x, y]) => S.addPoint(sk, x, y));
    ids.forEach((id, i) => S.addLine(sk, id, ids[(i + 1) % ids.length]));
    const s2 = P.addFeature(pk, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(pk, 'extrude', { sketch: s2.id, depth: 20, op: 'cut', reverse: true });
    r = K.regenerate(pk, M);
    const pv = r.stats.volume;
    const at = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-6;
    const lines = r.edges.filter((e) => e.type === 'line'), inner = lines.flatMap((e) => [e.a, e.b]).filter((p) => near(p[1], 20, 1e-6));
    const corner3 = inner.length ? lines.filter((e) => at(e.a, inner[0]) || at(e.b, inner[0])) : [];
    const pf = P.addFeature(pk, 'fillet', { edges: corner3.map(ref), r: 5, d2: 2, section: 'conic', rho: 0.5 });
    r = K.regenerate(pk, M);
    ok(corner3.length === 3 && r.results.get(pf.id).status === 'ok' && closed(r) && r.stats.volume > pv && r.stats.volume - pv < 5 * 2 / 2 * 20 * 3, `inside corner of three edges 5 / 2: closed, +${(r.stats.volume - pv).toFixed(2)} mm³ (${corner3.length} edges; ${r.results.get(pf.id).message || ''})`);
  }

  // a cone wall: no rim round is built there at all (not with one size either)
  {
    const cn = P.newPart('Cone');
    const sk = S.newSketch(), c = S.addPoint(sk, 0, 0);
    S.addCircle(sk, c, 20);
    const s = P.addFeature(cn, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
    P.addFeature(cn, 'extrude', { sketch: s.id, depth: 20, taper: 10 });
    r = K.regenerate(cn, M);
    const e = r.edges.find((q) => q.type === 'circle' && q.at[1] > 10);
    const cfl = P.addFeature(cn, 'fillet', { edges: [ref(e)], r: 4, d2: 2, section: 'conic' });
    r = K.regenerate(cn, M);
    ok(r.results.get(cfl.id).status !== 'ok' && !!r.results.get(cfl.id).message, 'cone rim: refused in words: ' + r.results.get(cfl.id).message);
  }
  const msg = (patch) => { Object.assign(f, patch); r = K.regenerate(box, M); return r.results.get(f.id).message || ''; };
  ok(/Keep the far edge builds a circular round only/.test(msg({ section: 'conic', keep: true })), 'refused with Keep the far edge');
  delete f.keep;
  const full = P.addFeature(tri, 'fillet', { edges: [], r: 1, full: [{ name: 'f2.start' }], section: 'conic' });
  r = K.regenerate(tri, M);
  ok(/Full round has a circular section/.test(r.results.get(full.id).message || ''), 'refused on a Full round: ' + r.results.get(full.id).message);

  section('Fillet section: the file, the script, a change to a chamfer');
  Object.assign(f, { section: 'conic', rho: 0.7 });
  const file = P.serialize ? P.serialize(box) : JSON.stringify(box);
  const back = P.readPart(JSON.parse(file));
  const g = back.features.find((x) => x.id === f.id);
  ok(g.section === 'conic' && g.rho === 0.7, 'the file keeps section and rho');
  const vol = K.regenerate(back, M).stats.volume;
  ok(near(vol, K.regenerate(box, M).stats.volume, 1e-6), 'the reopened part rebuilds the same');
  const plain = JSON.parse(file); delete plain.features.find((x) => x.id === f.id).section; delete plain.features.find((x) => x.id === f.id).rho;
  const g0 = P.readPart(plain).features.find((x) => x.id === f.id);
  ok(g0.section === undefined && g0.rho === undefined, 'a file without them is circular, and gets no new field');
  const odd = JSON.parse(file); Object.assign(odd.features.find((x) => x.id === f.id), { section: 'conic', rho: 7 });
  ok(P.readPart(odd).features.find((x) => x.id === f.id).rho === 0.95, 'rho is held to its range on reading');
  const text = SC.partToScript(box).text;
  ok(/section\s+"?conic/.test(text) && /rho\s+0\.7/.test(text), 'the part script says section and rho');
  const made = SC.scriptToPart(text);
  const g2 = (made.part || made).features.find((x) => x.type === 'fillet');
  ok(g2.section === 'conic' && g2.rho === 0.7, 'and reads them back');
  const PP = await import(DEV + 'params-part.js');
  const tg = PP.partAdapter.targets(box).get(f.id + '.rho');
  ok(!!tg && tg.min === 0.05 && tg.max === 0.95, 'a parameter or a typed value can set rho (it is a feature number)');
  const conv = EC.convertEdgeBreak(g);
  const out = conv.next || conv.feature || conv;
  ok(out.type === 'chamfer' && out.section === undefined && out.rho === undefined, 'turned into a chamfer it keeps neither');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let fails = 0, n = 0;
  const verbose = process.argv.includes('--verbose');
  await runFilletSectionTests({ ok: (c, m) => { n++; if (!c) { fails++; console.log('  FAIL ' + m); } else if (verbose) console.log('  ok ' + m); }, section: (s) => console.log('== ' + s) });
  console.log(`${n - fails}/${n} passed`);
  process.exit(fails ? 1 : 0);
}
