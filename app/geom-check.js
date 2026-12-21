/* SPDX-License-Identifier: Apache-2.0 */
/**
 * geom-check.js — what is wrong with one body? No DOM, no three.js. (0.14, MW.228)
 *
 *   checkBody({ positions, indices }, opts) → { triangles, vertices, closed, volume, size, faults: [fault], skipped: [] }
 *     fault = { kind, count, tris: [triangle index, …] | edges: [[x0,y0,z0,x1,y1,z1], …], worst? }
 *       counts are exact; tris / edges are the first LIST_MAX places (a click paints these)
 *     kinds, in the order listed:
 *       selfcross   pairs of faces that pass through each other (the print check's triTri, our own broad phase)
 *       fold        neighbour faces laid back over each other (angle between them under 1 degree, turned back)
 *       sliver      faces of no area, or so thin they are a line; worst = the smallest area
 *       loose       pieces (shells) not joined to the largest one; tris = every face of those pieces; count = pieces
 *       inverted    a closed piece turned inside out (negative volume and not a hollow inside another piece),
 *       open        edges with one face (edges = the edges; loops = the rims, each { edges, length })
 *       nonmanifold edges with more than two faces (as many faces one way as the other is not counted: parts meeting)
 *       flipped     edges whose two faces run the same way (a face turned the wrong way round)
 *   opts: tol (weld distance, default 1e-4 of the size · 0.01 floor 1e-9), minSize (smallest feature, mm; faces with less than
 *     minSize² area are slivers; default tol·10), quick (closed, right way out, loose pieces only: one pass, no pair tests),
 *     welded (the points are already shared: skip the welding), maxTests (pair-test budget, default 4e6)
 *
 * The app's own kernel only makes closed, consistent bodies, so open / nonmanifold / flipped / inverted read "none" on them;
 * they are tested here on made meshes all the same.
 */
import { BoxTree } from './bvh.js';
import { triTri } from './print3d.js';

export const LIST_MAX = 2000;            // places kept per fault for painting
export const QUICK_MAX_TRIS = 45000;     // the quick part is left off above this: measured 540 ms for 500 000 triangles (about 1.1 µs each), so 50 ms is about 45 000
export const FOLD_ANGLE = 1;             // degrees

const KINDS = ['selfcross', 'fold', 'sliver', 'loose', 'inverted', 'open', 'nonmanifold', 'flipped'];
export const FAULT_KINDS = KINDS;

export function checkBody(mesh, opts = {}) {
  const { quick = false, welded = false, maxTests = 4e6 } = opts;
  const P0 = mesh.positions, I0 = mesh.indices, nt = I0.length / 3;
  const out = { triangles: nt, vertices: P0.length / 3, closed: false, volume: null, size: [0, 0, 0], faults: [], skipped: [] };
  if (!nt) return out;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P0.length; i += 3) for (let k = 0; k < 3; k++) { const x = P0[i + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
  out.size = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  const diag = Math.hypot(...out.size) || 1;
  const tol = opts.tol != null ? opts.tol : Math.max(1e-9, diag * 1e-7);
  const minSize = opts.minSize != null ? opts.minSize : tol * 10;

  // points shared (a triangle soup: STL, a body with repeated corners): equal within tol become one
  let P = P0, I = I0;
  if (!welded) { const w = weldIndex(P0, I0, tol); P = w.P; I = w.I; }
  const nv = P.length / 3;

  // ---- edges: each undirected edge → uses a→b, uses b→a, first triangle. Open-addressing table on typed arrays.
  let cap = 16; while (cap < nt * 6) cap <<= 1;
  const keys = new Float64Array(cap).fill(-1), fw = new Int32Array(cap), bw = new Int32Array(cap), first = new Int32Array(cap), second = new Int32Array(cap).fill(-1);
  const mask = cap - 1;
  const degenerateIdx = new Uint8Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    if (a === b || b === c || a === c) { degenerateIdx[t] = 1; continue; }
    for (let k = 0; k < 3; k++) {
      const u = I[t * 3 + k], v = I[t * 3 + (k + 1) % 3];
      const lo_ = u < v ? u : v, hi_ = u < v ? v : u, key = lo_ * nv + hi_;
      let h = (Math.imul(lo_, 73856093) ^ Math.imul(hi_, 19349663)) & mask;
      while (keys[h] !== -1 && keys[h] !== key) h = (h + 1) & mask;
      if (keys[h] === -1) { keys[h] = key; first[h] = t; }
      else if (second[h] < 0) second[h] = t;
      if (u < v) fw[h]++; else bw[h]++;
    }
  }
  // shells through shared edges (union-find over triangles)
  const parent = new Int32Array(nt); for (let t = 0; t < nt; t++) parent[t] = t;
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b; };
  const openE = [], nonman = [], flipE = [];       // edge slots
  for (let h = 0; h < cap; h++) {
    if (keys[h] === -1) continue;
    const n = fw[h] + bw[h];
    if (second[h] >= 0) join(first[h], second[h]);
    if (n === 1) openE.push(h);
    else if (n > 2 && fw[h] !== bw[h]) nonman.push(h);
    else if (n === 2 && fw[h] !== bw[h]) flipE.push(h);   // n > 2 with as many faces each way: parts meeting face to face, not a fault
  }
  const edgeOf = (h) => {
    const key = keys[h]; const v = key % nv, u = (key - v) / nv;
    return [P[u * 3], P[u * 3 + 1], P[u * 3 + 2], P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  };

  // shells, volume
  const shellId = new Int32Array(nt), roots = new Map();
  for (let t = 0; t < nt; t++) { const r = find(t); if (!roots.has(r)) roots.set(r, roots.size); shellId[t] = roots.get(r); }
  const ns = roots.size, vol = new Float64Array(ns), count = new Int32Array(ns), badShell = new Uint8Array(ns);
  const areaOf = new Float64Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2], cx = P[c * 3], cy = P[c * 3 + 1], cz = P[c * 3 + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    areaOf[t] = Math.hypot(nx, ny, nz) / 2;
    const s = shellId[t];
    count[s]++;
    vol[s] += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  for (const h of openE) badShell[shellId[first[h]]] = 1;
  for (const h of nonman) badShell[shellId[first[h]]] = 1;
  for (const h of flipE) badShell[shellId[first[h]]] = 1;
  out.closed = !openE.length && !nonman.length;
  let largest = 0; for (let s = 1; s < ns; s++) if (count[s] > count[largest]) largest = s;

  const trisOf = (pred) => { const r = []; let n = 0, all = null; for (let t = 0; t < nt; t++) if (pred(t)) { n++; if (r.length < LIST_MAX) r.push(t); else (all || (all = r.slice())).push(t); } if (all) r.all = all; return [n, r]; };
  // 0.16 MW.1141: the full triangle set of a fault stays on it (not listed, not copied) so groupByTag counts every one, not the first LIST_MAX
  const add = (kind, n, extra) => {
    if (!n) return;
    const f = { kind, count: n, ...extra };
    if (f.tris && f.tris.all) { Object.defineProperty(f, 'allTris', { value: f.tris.all, enumerable: false }); f.tris = f.tris.slice(0, LIST_MAX); }
    out.faults.push(f);
  };
  const listEdges = (hs) => hs.slice(0, LIST_MAX).map(edgeOf);

  // inverted: a closed piece with negative volume that is not a hollow inside another piece
  const invShells = [];
  for (let s = 0; s < ns; s++) if (!badShell[s] && vol[s] < -1e-12 * diag * diag * diag) invShells.push(s);
  const hollow = (invShells.length && !quick && ns > 1) ? hollowShells(P, I, nt, shellId, invShells) : new Set();
  // loose pieces (0.16 MW.1086: a hollow is a cavity of the body, not a loose piece). A right-way-out piece inside another stays loose here:
  // geom-heal.js reads it as a hollow wound the wrong way and turns it.
  if (ns > 1) {
    const [, tl] = trisOf((t) => shellId[t] !== largest && !hollow.has(shellId[t]));
    let nl = 0; for (let s = 0; s < ns; s++) if (s !== largest && !hollow.has(s)) nl++;
    if (nl) add('loose', nl, { tris: tl, pieces: nl });
  }
  if (invShells.length) {
    const real = invShells.filter((s) => !hollow.has(s));
    if (real.length) { const set = new Set(real); const [, tl] = trisOf((t) => set.has(shellId[t])); add('inverted', real.length, { tris: tl }); }
  }
  // open / nonmanifold / flipped
  if (openE.length) add('open', openE.length, { edges: listEdges(openE), loops: openLoops(openE, keys, nv, P, LIST_MAX) });
  add('nonmanifold', nonman.length, { edges: listEdges(nonman) });
  add('flipped', flipE.length, { edges: listEdges(flipE), tris: [...new Set(flipE.slice(0, LIST_MAX).flatMap((h) => [first[h], second[h]]).filter((t) => t >= 0))] });

  // volume: the sum of the pieces when the body is closed and consistent (a hollow subtracts)
  if (out.closed && !flipE.length) { let v = 0; for (let s = 0; s < ns; s++) v += vol[s]; out.volume = v; }

  if (!quick) {
    // slivers: no area (a collapsed corner too), or an area under minSize²
    const [ns2, ts] = trisOf((t) => degenerateIdx[t] || areaOf[t] < minSize * minSize);
    let worst = Infinity; if (ns2) for (let t = 0; t < nt; t++) if (degenerateIdx[t] || areaOf[t] < minSize * minSize) worst = Math.min(worst, degenerateIdx[t] ? 0 : areaOf[t]);
    add('sliver', ns2, { tris: ts, worst: ns2 ? worst : null, minSize });
    // folds: neighbours that agree about the edge (a→b, b→a) but whose normals point back at each other
    const cosFold = -Math.cos(FOLD_ANGLE * Math.PI / 180);
    const normal = (t) => {
      const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
      return [x / l, y / l, z / l];
    };
    const foldTris = new Set(); let foldN = 0;
    for (let h = 0; h < cap; h++) {
      if (keys[h] === -1 || fw[h] !== 1 || bw[h] !== 1 || second[h] < 0) continue;
      const a = first[h], b = second[h];
      if (degenerateIdx[a] || degenerateIdx[b] || areaOf[a] < minSize * minSize || areaOf[b] < minSize * minSize) continue;
      const na = normal(a), nb = normal(b);
      if (na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2] < cosFold) { foldN++; if (foldTris.size < LIST_MAX) { foldTris.add(a); foldTris.add(b); } }
    }
    add('fold', foldN, { tris: [...foldTris] });
    // crossing pairs
    const cr = crossings(P, I, nt, degenerateIdx, diag, maxTests);
    if (!cr.checked) out.skipped.push('selfcross');
    add('selfcross', cr.pairs, { tris: cr.tris });
  }
  // order as listed
  out.faults.sort((x, y) => KINDS.indexOf(x.kind) - KINDS.indexOf(y.kind));
  return out;
}

/**
 * Group a fault's triangles by a tag per triangle (0.16 MW.1141). tagOf(t) → any value (a face number, a string) or null/undefined/-1
 * for a triangle with no tag; those go in one group with tag null. Counts every triangle of the fault (allTris when the fault kept the
 * full set; otherwise its tris). Returns [{ tag, count, tris }] biggest first, the untagged group last; tris is the first LIST_MAX of the group.
 */
export function groupByTag(fault, tagOf) {
  const all = fault.allTris || fault.tris || [], by = new Map();
  for (const t of all) {
    let g = tagOf(t); if (g === undefined || g === -1) g = null;
    let e = by.get(g); if (!e) by.set(g, e = { tag: g, count: 0, tris: [] });
    e.count++; if (e.tris.length < LIST_MAX) e.tris.push(t);
  }
  return [...by.values()].sort((a, b) => (a.tag === null) - (b.tag === null) || b.count - a.count);
}

/** Points equal within tol become one. Returns { P, I } with the triangle order kept (no triangle is dropped). */
export function weldIndex(P, I, tol) {
  const n = P.length / 3, cs = Math.max(tol * 4, 1e-12), cell = new Map(), remap = new Int32Array(n), out = [];
  const hash = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0;
  let nv = 0;
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], cx = Math.floor(x / cs), cy = Math.floor(y / cs), cz = Math.floor(z / cs);
    let found = -1;
    for (let dx = -1; dx <= 1 && found < 0; dx++) for (let dy = -1; dy <= 1 && found < 0; dy++) for (let dz = -1; dz <= 1 && found < 0; dz++) {
      const l = cell.get(hash(cx + dx, cy + dy, cz + dz));
      if (!l) continue;
      for (const j of l) if (Math.abs(out[j * 3] - x) <= tol && Math.abs(out[j * 3 + 1] - y) <= tol && Math.abs(out[j * 3 + 2] - z) <= tol) { found = j; break; }
    }
    if (found < 0) { found = nv++; out.push(x, y, z); const h = hash(cx, cy, cz), l = cell.get(h); if (l) l.push(found); else cell.set(h, [found]); }
    remap[i] = found;
  }
  const J = new Uint32Array(I.length);
  for (let k = 0; k < I.length; k++) J[k] = remap[I[k]];
  return { P: Float64Array.from(out), I: J };
}

/** Free edges chained into rims: [{ edges: [[x0..z1]…], length }]. */
function openLoops(slots, keys, nv, P, max) {
  const adj = new Map(), seg = [];
  for (const h of slots) {
    const key = keys[h], v = key % nv, u = (key - v) / nv, id = seg.length;
    seg.push([u, v]);
    for (const p of [u, v]) { const l = adj.get(p); if (l) l.push(id); else adj.set(p, [id]); }
  }
  const used = new Uint8Array(seg.length), loops = [];
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let s = 0; s < seg.length; s++) {
    if (used[s]) continue;
    const stack = [s]; used[s] = 1; const members = [];
    while (stack.length) {
      const e = stack.pop(); members.push(e);
      for (const p of seg[e]) for (const o of adj.get(p)) if (!used[o]) { used[o] = 1; stack.push(o); }
    }
    let length = 0; const edges = [];
    for (const e of members) { const a = pt(seg[e][0]), b = pt(seg[e][1]); length += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (edges.length < max) edges.push([...a, ...b]); }
    loops.push({ edges, count: members.length, length });
  }
  loops.sort((a, b) => b.length - a.length);
  return loops;
}

/** Of the inside-out shells, those that are hollows in another shell (a ray from a point of it meets the others an odd number of times). */
function hollowShells(P, I, nt, shellId, shells) {
  const set = new Set(), tested = shells.slice(0, 50);
  for (const s of tested) {
    let t0 = -1; for (let t = 0; t < nt; t++) if (shellId[t] === s) { t0 = t; break; }
    if (t0 < 0) continue;
    const o = [P[I[t0 * 3] * 3], P[I[t0 * 3] * 3 + 1], P[I[t0 * 3] * 3 + 2]], d = [0.000123, 0.000457, 1];
    let hits = 0;
    for (let t = 0; t < nt; t++) {
      if (shellId[t] === s) continue;
      const h = rayHit(o, d, pt3(P, I[t * 3]), pt3(P, I[t * 3 + 1]), pt3(P, I[t * 3 + 2]));
      if (h > 1e-9) hits++;
    }
    if (hits % 2 === 1) set.add(s);
  }
  return set;
}
const pt3 = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
function rayHit(o, d, a, b, c) {
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const dt = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const e1 = sub(b, a), e2 = sub(c, a), h = cr(d, e2), det = dt(e1, h);
  if (Math.abs(det) < 1e-18) return -1;
  const f = 1 / det, s = sub(o, a), u = f * dt(s, h);
  if (u < 0 || u > 1) return -1;
  const q = cr(s, e1), v = f * dt(d, q);
  if (v < 0 || u + v > 1) return -1;
  return f * dt(e2, q);
}

/** Pairs of faces that cross (not neighbours: pairs sharing a corner are left out). Broad phase: BoxTree. */
function crossings(P, I, nt, skip, diag, maxTests) {
  const eps = diag * 1e-9, boxes = new Float64Array(nt * 6);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = P[I[t * 3] * 3 + k], b = P[I[t * 3 + 1] * 3 + k], c = P[I[t * 3 + 2] * 3 + k];
    boxes[t * 6 + k] = Math.min(a, b, c) - eps; boxes[t * 6 + 3 + k] = Math.max(a, b, c) + eps;
  }
  const tree = new BoxTree(boxes), res = { pairs: 0, tris: [], checked: true };
  const seen = new Set(), V = (t, k) => pt3(P, I[t * 3 + k]);
  let tests = 0;
  const shares = (a, b) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (I[a * 3 + i] === I[b * 3 + j]) return true; return false; };
  for (let a = 0; a < nt && res.checked; a++) {
    if (skip[a]) continue;
    tree.box([boxes[a * 6], boxes[a * 6 + 1], boxes[a * 6 + 2]], [boxes[a * 6 + 3], boxes[a * 6 + 4], boxes[a * 6 + 5]], (b) => {
      if (b <= a || skip[b] || shares(a, b)) return false;
      if (++tests > maxTests) { res.checked = false; return true; }
      if (triTri(V(a, 0), V(a, 1), V(a, 2), V(b, 0), V(b, 1), V(b, 2), eps * 10)) {
        res.pairs++;
        if (seen.size < LIST_MAX) { seen.add(a); seen.add(b); }
      }
      return false;
    });
  }
  res.tris = [...seen];
  return res;
}

/** The faults as one plain line list for the panel / a copy: [{ kind, count }] */
export function summary(rep) {
  return rep.faults.map((f) => ({ kind: f.kind, count: f.count }));
}
