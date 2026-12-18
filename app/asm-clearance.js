/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-clearance.js — 0.14 MW.174: which parts of an assembly come closer than a gap. DOM-free.
 *
 * The distance is the one the motion study reads (manifold-3d minGap on the parts as placed); the two closest points are found with
 * the Measure tool's point / triangle and segment / segment tests over the facets that are near each other. Pairs that overlap or
 * touch are the Clash check's (assembly.js interference): they are returned apart, never as a gap.
 *
 *   checkClearance(asm, builds, world, M, { gap, pairs?: [{ a, b, gap }], boxCheck = true })
 *       → { rows: [{ a, b, distance, pointA, pointB, gap }] tightest first, touching: [{ a, b, volume, kind }], checked (pairs looked at),
 *           skipped: [instance ids with no solid] }
 *     Without `pairs` every pair is looked at against `gap`; with them only those, each against its own gap. boxCheck false measures
 *     pairs whose boxes are further apart than the gap too (the test that it changes nothing).
 *   viewClearance(asm, result) → { rows, touching, hidden (count) } behind the assembly's clash filters (a hidden pair, a hidden kind)
 *   closestPoints(buildA, WA, buildB, WB, d) → { distance, pointA, pointB } | null   (d = the distance expected, from minGap)
 *   clashPoints(asm, builds, world, M, list) → the Clash results, each with `at` [x, y, z]
 *   csvText(rows, instName) → the file text; row = { a, b, kind, value, at }
 */
import * as A from './assembly.js';
import * as V from './vec.js';
import { pointTri, segSeg } from './measure.js';
import { BoxTree } from './bvh.js';
import { csvCell } from './util.js';
import { t } from './i18n.js';
export { DEFAULT_GAP, MAX_GAP, MAX_CHOSEN, goodGap, clearanceOf, setGap, setPair, removePair, readClearance } from './asm-clearance-read.js';

export const TOUCH_TOL = 1e-3;   // the Clash check's: faces nearer than this touch
const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);

// ---------------------------------------------------------------- closest points

/** The facets of a build, in world coordinates: [[p, q, r] …] with a box each. */
function facets(build, W) {
  const { positions: P, indices: I } = build.mesh;
  const pts = new Array(P.length / 3);
  const at = (v) => pts[v] || (pts[v] = V.applyMat(W, [Math.fround(P[3 * v]), Math.fround(P[3 * v + 1]), Math.fround(P[3 * v + 2])]));   // fround: what the solid was made from
  const tris = [], boxes = new Float64Array(I.length * 2);
  for (let k = 0; k < I.length / 3; k++) {
    const tri = [at(I[3 * k]), at(I[3 * k + 1]), at(I[3 * k + 2])];
    tris.push(tri);
    for (let c = 0; c < 3; c++) { boxes[6 * k + c] = Math.min(tri[0][c], tri[1][c], tri[2][c]); boxes[6 * k + 3 + c] = Math.max(tri[0][c], tri[1][c], tri[2][c]); }
  }
  return { tris, boxes };
}

export function closestPoints(buildA, WA, buildB, WB, d = 0) {
  if (!buildA?.mesh || !buildB?.mesh) return null;
  const A1 = facets(buildA, WA), B1 = facets(buildB, WB);
  const slack = 1e-5 + d * 1e-6, treeB = new BoxTree(B1.boxes);
  if (!treeB.min || !A1.tris.length) return null;
  let best = Infinity, pa = null, pb = null;
  const take = (p, q) => { const x = p[0] - q[0], y = p[1] - q[1], z = p[2] - q[2], v = x * x + y * y + z * z; if (v < best) { best = v; pa = p; pb = q; } };
  const done = () => best <= (d + 1e-7) * (d + 1e-7);
  // first within the distance expected; were nothing that near (rounding), look wider
  for (let reach = d + slack; !pa && reach < 1e9; reach = reach * 4 + 0.01) {
    for (let i = 0; i < A1.tris.length && !done(); i++) {
      const o = 6 * i, lo = [A1.boxes[o] - reach, A1.boxes[o + 1] - reach, A1.boxes[o + 2] - reach], hi = [A1.boxes[o + 3] + reach, A1.boxes[o + 4] + reach, A1.boxes[o + 5] + reach];
      if ([0, 1, 2].some((c) => hi[c] < treeB.min[c] || lo[c] > treeB.max[c])) continue;
      const ta = A1.tris[i];
      treeB.box(lo, hi, (j) => {
        const tb = B1.tris[j];
        for (let k = 0; k < 3; k++) { take(ta[k], pointTri(ta[k], tb)); take(pointTri(tb[k], ta), tb[k]); }
        for (let k = 0; k < 3; k++) for (let m = 0; m < 3; m++) { const [p, q] = segSeg([ta[k], ta[(k + 1) % 3]], [tb[m], tb[(m + 1) % 3]]); take(p, q); }
        return done();
      });
    }
  }
  return pa ? { distance: Math.sqrt(best), pointA: pa.slice(), pointB: pb.slice() } : null;
}

// ---------------------------------------------------------------- solids

/** Runs fn(solids: Map(instance id → placed manifold), keep) and deletes every solid afterwards. */
function withSolids(asm, builds, world, M, ids, fn) {
  const live = [];
  const T = (m) => { live.push(m); return m; };
  const solids = new Map();
  try {
    for (const i of asm.instances) {
      const b = builds.get(i.part);
      if (!ids.has(i.id) || !b?.mesh || !world.get(i.id)) continue;
      const mesh = new M.Mesh({ numProp: 3, vertProperties: new Float32Array(b.mesh.positions), triVerts: new Uint32Array(b.mesh.indices) });
      mesh.merge();
      solids.set(i.id, T(T(new M.Manifold(mesh)).transform(world.get(i.id))));
    }
    return fn(solids, T);
  } finally {
    for (const m of live) { try { m.delete(); } catch { /* gone */ } }
  }
}
const boxGap = (a, b) => Math.hypot(...[0, 1, 2].map((k) => Math.max(0, a.min[k] - b.max[k], b.min[k] - a.max[k])));

/**
 * The same test for one pair at many poses (the robot export's collision sampling): one solid per mesh, moved for each look.
 * meets() is true when the two overlap or are within TOUCH_TOL.
 */
export function meetTester(M, meshes) {   // Map(key → { positions, indices })
  const base = new Map();
  const solid = (key) => {
    let s = base.get(key);
    if (!s) {
      const m = meshes.get(key);
      const mesh = new M.Mesh({ numProp: 3, vertProperties: new Float32Array(m.positions), triVerts: new Uint32Array(m.indices) });
      mesh.merge();
      const man = new M.Manifold(mesh);
      s = { man, box: man.boundingBox() };
      base.set(key, s);
    }
    return s;
  };
  const boxAt = (key, W) => {
    const b = solid(key).box, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let c = 0; c < 8; c++) {
      const p = V.applyMat(W, [c & 1 ? b.max[0] : b.min[0], c & 2 ? b.max[1] : b.min[1], c & 4 ? b.max[2] : b.min[2]]);
      for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
    }
    return { min, max };
  };
  return {
    meets(a, Wa, b, Wb) {
      if (boxGap(boxAt(a, Wa), boxAt(b, Wb)) > TOUCH_TOL) return false;
      const x = solid(a).man.transform(Wa), y = solid(b).man.transform(Wb);
      try { return !(x.minGap(y, 2 * TOUCH_TOL) > TOUCH_TOL); } finally { x.delete(); y.delete(); }
    },
    free() { for (const s of base.values()) { try { s.man.delete(); } catch { /* gone */ } } base.clear(); },
  };
}

// ---------------------------------------------------------------- the check

export function checkClearance(asm, builds, world, M, { gap, pairs = null, boxCheck = true, only = null } = {}) {   // only: Set of instance ids (a contact set, 0.14 MW.448)
  const want = [];
  if (pairs) for (const p of pairs) want.push([p.a, p.b, p.gap]);
  else for (let x = 0; x < asm.instances.length; x++) for (let y = x + 1; y < asm.instances.length; y++) if (!only || (only.has(asm.instances[x].id) && only.has(asm.instances[y].id))) want.push([asm.instances[x].id, asm.instances[y].id, gap]);
  const ids = new Set(want.flatMap(([a, b]) => [a, b]));
  const byId = new Map(asm.instances.map((i) => [i.id, i]));
  const solid = (id) => !!(builds.get(byId.get(id)?.part)?.mesh && world.get(id));
  const skipped = [...ids].filter((id) => !solid(id));
  const asked = new Set(want.map(([a, b]) => pairKey(a, b)));
  const touching = A.interference({ ...asm, instances: asm.instances.filter((i) => ids.has(i.id) && solid(i.id)) }, builds, world, M, { touch: true, touchTol: TOUCH_TOL })
    .filter((c) => asked.has(pairKey(c.a, c.b)));
  const clash = new Set(touching.map((c) => pairKey(c.a, c.b)));
  const rows = [];
  let checked = 0;
  withSolids(asm, builds, world, M, ids, (solids) => {
    const boxes = new Map();
    const box = (id) => boxes.get(id) || boxes.set(id, solids.get(id).boundingBox()).get(id);
    for (const [a, b, g] of want) {
      const A1 = solids.get(a), B1 = solids.get(b);
      if (!A1 || !B1) continue;
      checked++;
      if (clash.has(pairKey(a, b)) || (boxCheck && boxGap(box(a), box(b)) >= g)) continue;
      const d = A1.minGap(B1, g);   // answers g when nothing is nearer
      if (!(d > TOUCH_TOL && d < g - 1e-9)) continue;
      const c = closestPoints(builds.get(byId.get(a).part), world.get(a), builds.get(byId.get(b).part), world.get(b), d);
      rows.push({ a, b, distance: d, pointA: c?.pointA || null, pointB: c?.pointB || null, gap: g });
    }
  });
  rows.sort((p, q) => p.distance - q.distance);
  return { rows, touching, checked, skipped };
}

export function viewClearance(asm, result) {
  const hiddenPairs = new Set((asm.clashFilter?.pairs || []).map(([a, b]) => pairKey(a, b)));
  const rows = result.rows.filter((r) => !hiddenPairs.has(pairKey(r.a, r.b)));
  const clashes = A.filterClashes(asm, result.touching);
  return { rows, touching: clashes.shown, hidden: result.rows.length - rows.length + clashes.hidden.length };
}

// ---------------------------------------------------------------- files

/** Where each Clash result is: the middle of the box around the shared volume; for touching faces a point where they touch. */
export function clashPoints(asm, builds, world, M, list) {
  const byId = new Map(asm.instances.map((i) => [i.id, i]));
  return withSolids(asm, builds, world, M, new Set(list.flatMap((c) => [c.a, c.b])), (solids, T) => list.map((c) => {
    const A1 = solids.get(c.a), B1 = solids.get(c.b);
    if (!A1 || !B1) return { ...c, at: null };
    if (c.kind === 'touch') {
      const p = closestPoints(builds.get(byId.get(c.a).part), world.get(c.a), builds.get(byId.get(c.b).part), world.get(c.b), A1.minGap(B1, 2 * TOUCH_TOL));
      return { ...c, at: p ? p.pointA : null };
    }
    const bx = T(A1.intersect(B1)).boundingBox();
    return { ...c, at: [0, 1, 2].map((k) => (bx.min[k] + bx.max[k]) / 2) };
  }));
}

// a plain number whatever the language (a point for the decimal mark); never through csvCell, which would quote a minus sign as a formula
const n6 = (v) => (Number.isFinite(v) ? String(Number(v.toFixed(6)) || 0) : '');

export function csvText(rows, instName = (id) => id) {
  const head = ['a', 'b', 'kind', 'value', 'x', 'y', 'z'].map((k) => csvCell(t('asm.clear.csv.' + k)));
  const lines = [head.join(',')];
  for (const r of rows) {
    lines.push([csvCell(instName(r.a)), csvCell(instName(r.b)), csvCell(r.kind === 'clearance' ? t('asm.clear.csv.kind_clearance') : t('asm.clash.kind.' + r.kind)),
      n6(r.value), ...[0, 1, 2].map((k) => n6(r.at?.[k]))].join(','));
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}
