/* SPDX-License-Identifier: Apache-2.0 */
/**
 * object-fit.js: Fit against the object (Check for 3D printing): the part's own solid(s) checked against one reference body, the
 * thing the part is made to hold. DOM-free; both as meshes { positions, indices } in part coordinates (Y up, mm).
 *
 *   objectFit(M, own, object, { play = 0.3, playMax = 1, dir? }) → {
 *     verdict: 'nofit' | 'tight' | 'loose' | 'fits', play, playMax, estimated (the object is not a closed mesh), rests (bool: it lies on a floor),
 *     overlap: { volume (mm³), places: [{ at, on, normal, depth, volume, lo, hi }] deepest first },
 *     gap: { distance, at (on the object), on (on the part), normal (the part's, there) } | null,
 *     tight: [{ at, on, normal, gap, lo, hi }] closest first,
 *     held: { near (share of the object's surface nearer than play), mid (share from play to playMax) },
 *     sides: { '+x' | '-x' | '+y' | '-y' | '+z' | '-z': { play, at } | null (no wall that side) },
 *     entry: { name, dir, free, distance, at, dirs: [{ name, dir, free, distance, at }] },
 *     paint: { overlap: Float32Array | null, tight: Float32Array | null }   (triangle soups for the view), triangles }
 *
 * `own` is a mesh or a list of meshes. The object's lowest flat contact with a floor of the part (it lies on it) is not counted as
 * tight: that is where it rests. A way out is found by rays: the first distance at which the moved object would enter the part.
 * Throws { code: 'empty' } or { code: 'too_big', triangles } (MAX_TRIS).
 */
import { BoxTree } from './bvh.js';
import { pointTri, segSeg } from './measure.js';

export const PLAY_DEFAULT = 0.3, PLAY_MAX_DEFAULT = 1;
export const MAX_TRIS = 600000;          // part and object together
const SAMPLES = 5000;                   // surface samples per side
const REST_TOL = 0.011, DEPTH_TOL = 0.005, VOL_TOL = 0.01, PLACES = 12;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const AXES = [['+y', [0, 1, 0]], ['+x', [1, 0, 0]], ['-x', [-1, 0, 0]], ['+z', [0, 0, 1]], ['-z', [0, 0, -1]], ['-y', [0, -1, 0]]];

/** A mesh made ready for questions: triangles with unit normals and areas, and a box tree over them. */
function prep(mesh) {
  const P = mesh.positions, I = mesh.indices, n = I.length / 3;
  const tris = [], normals = [], areas = [], boxes = new Float64Array(n * 6), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < n; k++) {
    const t = [0, 1, 2].map((j) => { const v = 3 * I[3 * k + j]; return [P[v], P[v + 1], P[v + 2]]; });
    const a = sub(t[1], t[0]), b = sub(t[2], t[0]);
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = len(c);
    tris.push(t); areas.push(l / 2); normals.push(l > 0 ? [c[0] / l, c[1] / l, c[2] / l] : [0, 0, 0]);
    for (let d = 0; d < 3; d++) {
      const mn = Math.min(t[0][d], t[1][d], t[2][d]), mx = Math.max(t[0][d], t[1][d], t[2][d]);
      boxes[6 * k + d] = mn; boxes[6 * k + 3 + d] = mx; lo[d] = Math.min(lo[d], mn); hi[d] = Math.max(hi[d], mx);
    }
  }
  return { tris, normals, areas, tree: new BoxTree(boxes), lo, hi, n };
}

/** The surface as points with areas: each triangle halved along its longest side until the pieces are small, their middles
 *  (very fine meshes are thinned evenly). */
function samples(S, max = SAMPLES) {
  const total = S.areas.reduce((a, b) => a + b, 0), small = total / max || 1, long2 = 32 * small, out = [];
  const stride = Math.max(1, Math.ceil(S.n / max));
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  for (let i = 0; i < S.n; i += stride) {
    if (!(S.areas[i] > 0)) continue;
    const stack = [[S.tris[i][0], S.tris[i][1], S.tris[i][2], S.areas[i] * stride, 0]];
    while (stack.length) {
      const [a, b, c, area, depth] = stack.pop();
      const ab = d2(a, b), bc = d2(b, c), ca = d2(c, a), longest = Math.max(ab, bc, ca);
      if (stride === 1 && depth < 16 && (area > small * 1.5 || (longest > long2 && area > small / 8))) {
        const [p, q, r] = longest === ab ? [a, b, c] : longest === bc ? [b, c, a] : [c, a, b];
        const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
        stack.push([p, m, r, area / 2, depth + 1], [m, q, r, area / 2, depth + 1]);
      } else out.push({ p: [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], area, n: S.normals[i], tri: [a, b, c] });
    }
  }
  return out;
}

/** The nearest point of S to p within max: { d, q, i } | null. `skip` = a Set of triangle indices left out. */
function nearest(S, p, max, skip = null) {
  let best = max * max, q = null, at = -1;
  S.tree.walk((lo, hi) => {
    let s = 0;
    for (let d = 0; d < 3; d++) { const v = p[d] < lo[d] ? lo[d] - p[d] : p[d] > hi[d] ? p[d] - hi[d] : 0; s += v * v; }
    return s <= best;
  }, (i) => {
    if (skip?.has(i) || !(S.areas[i] > 0)) return false;
    const c = pointTri(p, S.tris[i]), v = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
    if (v <= best) { best = v; q = c; at = i; }
    return false;
  });
  return q ? { d: Math.sqrt(best), q, i: at } : null;
}

/** Where the line o + t·d crosses triangle i: t, or null. */
function cross(S, i, o, d) {
  const [a, b, c] = S.tris[i], e1 = sub(b, a), e2 = sub(c, a);
  const px = d[1] * e2[2] - d[2] * e2[1], py = d[2] * e2[0] - d[0] * e2[2], pz = d[0] * e2[1] - d[1] * e2[0];
  const det = e1[0] * px + e1[1] * py + e1[2] * pz;
  if (Math.abs(det) < 1e-12) return null;
  const s = sub(o, a), u = (s[0] * px + s[1] * py + s[2] * pz) / det;
  if (u < -1e-9 || u > 1 + 1e-9) return null;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = dot(d, q) / det;
  if (v < -1e-9 || u + v > 1 + 1e-9) return null;
  return dot(e2, q) / det;
}

/** The first distance t ∈ [-1e-4, max] at which a point going along d goes INTO the body S (meets a face from outside), or null. */
function enters(S, p, d, max = Infinity) {
  const best = { t: max }, o = add(p, d, -1e-4);
  let hit = null;
  S.tree.ray(o, d, (i) => {
    if (dot(d, S.normals[i]) > -0.02) return false;
    const t = cross(S, i, o, d);
    if (t !== null && t >= 0 && t - 1e-4 <= best.t) { best.t = t - 1e-4; hit = i; }
    return false;
  }, max === Infinity ? Infinity : max + 1);
  return hit === null ? null : { t: Math.max(0, best.t), i: hit };
}

const SKEW = [0.57346, 0.62317, 0.53103];
/** Is p inside the closed body S? (crossings of a skew ray) */
function inside(S, p) {
  for (let d = 0; d < 3; d++) if (p[d] < S.lo[d] || p[d] > S.hi[d]) return false;
  let n = 0;
  S.tree.ray(p, SKEW, (i) => { const t = cross(S, i, p, SKEW); if (t !== null && t > 1e-9) n++; return false; });
  return n % 2 === 1;
}

/** Corners at the same place (within 1e-4 mm) made one: { of: Int32Array (corner → number), verts: [x, y, z, …] }. Kept per mesh. */
const welds = new WeakMap();
function weld(mesh) {
  let w = welds.get(mesh);
  if (w) return w;
  const P = mesh.positions, n = P.length / 3, of = new Int32Array(n), head = new Map(), next = [], q = [], verts = [];
  for (let i = 0; i < n; i++) {
    const x = Math.round(P[3 * i] * 1e4), y = Math.round(P[3 * i + 1] * 1e4), z = Math.round(P[3 * i + 2] * 1e4);
    const h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0;
    let k = head.get(h) ?? -1;
    while (k >= 0 && (q[3 * k] !== x || q[3 * k + 1] !== y || q[3 * k + 2] !== z)) k = next[k];
    if (k < 0) { k = next.length; next.push(head.get(h) ?? -1); head.set(h, k); q.push(x, y, z); verts.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); }
    of[i] = k;
  }
  welds.set(mesh, (w = { of, verts, count: next.length }));
  return w;
}

/** Every edge met once each way (corners welded at 1e-4 mm)? */
export function isClosed(mesh) {
  const I = mesh.indices, { of, count } = weld(mesh), edges = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const v0 = of[I[t]], v1 = of[I[t + 1]], v2 = of[I[t + 2]];
    if (v0 === v1 || v1 === v2 || v0 === v2) continue;
    for (let k = 0; k < 3; k++) { const a = k === 0 ? v0 : k === 1 ? v1 : v2, b = k === 0 ? v1 : k === 1 ? v2 : v0, key = a < b ? a * count + b : b * count + a; edges.set(key, (edges.get(key) || 0) + (a < b ? 1 : -1)); }
  }
  for (const n of edges.values()) if (n !== 0) return false;
  return edges.size > 0;
}

function solidOf(M, mesh) {
  let man = null;
  try {
    const I = mesh.indices, { of, verts } = weld(mesh), idx = [];
    for (let t = 0; t < I.length; t += 3) { const a = of[I[t]], b = of[I[t + 1]], c = of[I[t + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
    const m = new M.Mesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: new Uint32Array(idx) });
    m.merge();
    man = new M.Manifold(m);
    if (man.status() !== 'NoError' || man.isEmpty()) { man.delete?.(); return null; }
    return man;
  } catch { man?.delete?.(); return null; }
}
const meshOfSolid = (man) => {
  const g = man.getMesh(), np = g.numProp, nv = g.vertProperties.length / np, positions = new Float64Array(nv * 3);
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = g.vertProperties[i * np + k];
  return { positions, indices: new Uint32Array(g.triVerts) };
};
function join(list) {
  if (list.length === 1) return list[0];
  const positions = [], indices = [];
  for (const m of list) { const base = positions.length / 3; for (const v of m.positions) positions.push(v); for (const i of m.indices) indices.push(base + i); }
  return { positions, indices };
}
const boxOf = (pts) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d], p[d]); hi[d] = Math.max(hi[d], p[d]); }
  return { lo, hi };
};
/** Points into places: those in the same or a neighbouring cell of side `size` belong together. */
function cluster(items, size) {
  const cells = new Map(), key = (c) => c.join(',');
  for (const it of items) { const c = it.at.map((v) => Math.floor(v / size)); const k = key(c); (cells.get(k) || cells.set(k, { c, list: [] }).get(k)).list.push(it); }
  const out = [], seen = new Set();
  for (const [k, cell] of cells) {
    if (seen.has(k)) continue;
    seen.add(k);
    const stack = [cell], list = [];
    while (stack.length) {
      const q = stack.pop();
      for (const x of q.list) list.push(x);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const nk = key([q.c[0] + a, q.c[1] + b, q.c[2] + c]);
        if (!seen.has(nk) && cells.has(nk)) { seen.add(nk); stack.push(cells.get(nk)); }
      }
    }
    out.push(list);
  }
  return out;
}

/** The exact smallest distance between the two surfaces, starting from a known one. */
function closest(O, S, start, skip, fine = null) {
  let best = start;   // { d, at, on, i }
  const take = (p, q, i) => { const d = len(sub(p, q)); if (d < best.d - 1e-12) best = { d, at: p.slice(), on: q.slice(), i }; };
  if (fine) {   // a very fine object (a scan): its corners against the part, and the part's corners against it
    for (let k = 0; k < fine.object.count; k++) {
      const p = [fine.object.verts[3 * k], fine.object.verts[3 * k + 1], fine.object.verts[3 * k + 2]], n = nearest(S, p, best.d, skip);
      if (n) take(p, n.q, n.i);
    }
    for (let k = 0; k < fine.part.count; k++) {
      const p = [fine.part.verts[3 * k], fine.part.verts[3 * k + 1], fine.part.verts[3 * k + 2]], m = nearest(O, p, best.d);
      if (!m) continue;
      const own = nearest(S, p, 1e-3, skip);
      if (own) take(m.q, p, own.i);
    }
    return best;
  }
  for (let k = 0; k < O.n && best.d > 1e-6; k++) {
    const a = O.tris[k], r = best.d;
    const lo = [0, 1, 2].map((d) => Math.min(a[0][d], a[1][d], a[2][d]) - r), hi = [0, 1, 2].map((d) => Math.max(a[0][d], a[1][d], a[2][d]) + r);
    if ([0, 1, 2].some((d) => hi[d] < S.lo[d] || lo[d] > S.hi[d])) continue;
    S.tree.box(lo, hi, (j) => {
      if (skip?.has(j) || !(S.areas[j] > 0)) return false;
      const b = S.tris[j];
      for (let v = 0; v < 3; v++) { take(a[v], pointTri(a[v], b), j); take(pointTri(b[v], a), b[v], j); }
      for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) { const [p, q] = segSeg([a[u], a[(u + 1) % 3]], [b[v], b[(v + 1) % 3]]); take(p, q, j); }
      return false;
    });
  }
  return best;
}

export function objectFit(M, own, object, { play = PLAY_DEFAULT, playMax = PLAY_MAX_DEFAULT, dir = null } = {}) {
  const parts = (Array.isArray(own) ? own : [own]).filter((m) => m?.indices?.length);
  if (!parts.length || !object?.indices?.length) throw Object.assign(new Error('empty'), { code: 'empty' });
  const ownMesh = join(parts), triangles = (ownMesh.indices.length + object.indices.length) / 3;
  if (triangles > MAX_TRIS) throw Object.assign(new Error('too_big'), { code: 'too_big', triangles });
  play = Math.max(0, Number(play) || 0); playMax = Math.max(play, Number(playMax) || 0);
  const eps = Math.max(0.005, play * 0.02);   // the facets of two round things need not line up
  const S = prep(ownMesh), O = prep(object), closed = isClosed(object);
  const os = samples(O), ss = samples(S);
  const diag = len(sub(O.hi, O.lo)) || 1, far = Math.max(diag, len(sub(S.hi, S.lo))) * 4 + len(sub(S.lo, O.lo));
  const reach = Math.max(playMax * 1.5, 2);

  // ---- where it lies on a floor
  const floor = new Set();
  let rests = false;
  const y0 = O.lo[1];
  for (let j = 0; j < S.n; j++) {
    const t = S.tris[j];
    if (S.normals[j][1] > 0.999 && Math.abs(t[0][1] - y0) < REST_TOL) floor.add(j);   // the whole floor it lies on
  }
  if (floor.size) rests = os.some((s) => s.n[1] < -0.99 && Math.abs(s.p[1] - y0) < REST_TOL && S.tree.box([s.p[0], y0 - REST_TOL, s.p[2]], [s.p[0], y0 + REST_TOL, s.p[2]], (j) => floor.has(j) && len(sub(pointTri(s.p, S.tris[j]), s.p)) < REST_TOL));
  const skip = rests ? floor : null;

  // ---- the object's surface against the part
  let area = 0, near = 0, mid = 0, seed = { d: far, at: null, on: null, i: -1 };
  const deep = [], tightPts = [];
  for (const s of os) {
    area += s.area;
    const all = nearest(S, s.p, reach), isIn = inside(S, s.p);
    const depth = isIn ? (nearest(S, s.p, far)?.d || 0) : 0;
    s.depth = depth > DEPTH_TOL ? depth : 0;
    if (s.depth) deep.push(s);
    const d = isIn ? 0 : all ? all.d : Infinity;
    if (d < play - eps) near += s.area; else if (d <= playMax) mid += s.area;
    const g = skip ? nearest(S, s.p, reach, skip) : all;
    if (g) {
      if (g.d < seed.d) seed = { d: g.d, at: s.p, on: g.q, i: g.i };
      if (!isIn && g.d < play - eps) tightPts.push({ at: s.p, on: g.q, normal: S.normals[g.i], gap: g.d });
    }
  }

  // ---- overlap
  let volume = 0, places = [], paintOverlap = [];
  let ms = null, mo = null, hit = null;
  try {
    ms = closed ? solidOf(M, ownMesh) : null;
    mo = ms ? solidOf(M, object) : null;
    if (ms && mo) {
      hit = ms.intersect(mo);
      if (!hit.isEmpty()) {
        const pieces = hit.decompose();
        for (const piece of pieces) {
          const v = Math.abs(piece.volume());
          if (v > VOL_TOL) {
            const mesh = meshOfSolid(piece), P = prep(mesh);
            let top = { d: 0, p: null, q: null, i: -1 };
            for (const s of samples(P, 1500)) { const n = nearest(O, s.p, far); if (n && n.d > top.d) top = { d: n.d, p: s.p, q: n.q, i: n.i }; }
            if (top.d > DEPTH_TOL) {
              const wall = nearest(S, top.p, far);
              volume += v;
              places.push({ at: top.p, on: wall ? wall.q : top.p, normal: wall ? S.normals[wall.i] : [0, 1, 0], depth: top.d, volume: v, lo: P.lo, hi: P.hi });
              for (const t of P.tris) for (const p of t) paintOverlap.push(p[0], p[1], p[2]);
            }
          }
          piece.delete?.();
        }
      }
    }
  } finally { hit?.delete?.(); ms?.delete?.(); mo?.delete?.(); }
  const estimated = !closed || !ms || !mo;
  if (estimated && deep.length) {
    for (const list of cluster(deep.map((s) => ({ at: s.p, s })), Math.max(2, diag / 20))) {
      const v = list.reduce((a, x) => a + x.s.area * x.s.depth, 0), top = list.reduce((a, x) => (x.s.depth > a.s.depth ? x : a)), wall = nearest(S, top.at, far);
      if (v <= VOL_TOL) continue;
      volume += v;
      places.push({ at: top.at, on: wall ? wall.q : top.at, normal: wall ? S.normals[wall.i] : [0, 1, 0], depth: top.s.depth, volume: v, ...boxOf(list.map((x) => x.at)) });
      for (const x of list) for (const p of x.s.tri) paintOverlap.push(p[0], p[1], p[2]);
    }
  }
  places.sort((a, b) => b.depth - a.depth);
  const overlapping = volume > VOL_TOL && places.length > 0;

  // ---- the smallest gap
  let gap = null;
  if (overlapping) gap = { distance: 0, at: places[0].at, on: places[0].on, normal: places[0].normal };
  else {
    if (!seed.at) for (const s of os) { const g = nearest(S, s.p, far, skip); if (g && g.d < seed.d) seed = { d: g.d, at: s.p, on: g.q, i: g.i }; }
    if (seed.at) { const c = closest(O, S, seed, skip, O.n + S.n > 40000 ? { object: weld(object), part: weld(ownMesh) } : null); gap = { distance: c.d, at: c.at, on: c.on, normal: S.normals[c.i] }; }
  }

  // ---- the play on each side
  const sides = {}, sideMax = Math.max(10, playMax * 5);
  for (const [name, a] of AXES) {
    let best = null;
    for (const s of os) {
      if (dot(s.n, a) < 0.7) continue;
      if (s.depth) {
        const w = nearest(S, s.p, far);
        if (w && dot(a, S.normals[w.i]) < -0.7 && (!best || -s.depth < best.play)) best = { play: -s.depth, at: s.p };
        continue;
      }
      const e = enters(S, s.p, a, best ? Math.max(0, best.play) : sideMax);
      if (e && (!best || e.t < best.play)) best = { play: e.t, at: s.p };
    }
    sides[name] = best;
  }

  // ---- the way out
  const open = [0, 0, 0];
  let openArea = 0;
  for (const s of os) if (!enters(S, s.p, s.n)) { openArea += s.area; for (let d = 0; d < 3; d++) open[d] += s.n[d] * s.area; }
  const cand = dir ? [['typed', dir.map((v) => v / (len(dir) || 1))]] : AXES.slice();
  if (!dir && openArea > 0 && len(open) > openArea * 0.3) {
    const u = open.map((v) => v / len(open));
    if (!AXES.some(([, a]) => dot(a, u) > 0.996)) cand.push(['open', u]);
  }
  // the object's corners and the part's too: a sharp lip can pass between two samples
  const corners = (mesh) => { const { verts, count } = weld(mesh), step = Math.max(1, Math.ceil(count / SAMPLES)), out = []; for (let k = 0; k < count; k += step) out.push([verts[3 * k], verts[3 * k + 1], verts[3 * k + 2]]); return out; };
  const op = os.map((s) => s.p).concat(corners(object)), sp = ss.map((s) => s.p).concat(corners(ownMesh));
  const dirs = cand.map(([name, d]) => {
    let stop = null;
    const back = [-d[0], -d[1], -d[2]];
    const note = (t, at) => { if (!stop || t < stop.t) stop = { t, at }; };
    for (const s of deep) {   // already in the part's material: it must come out of it right away, not drag through it
      let out = Infinity;
      S.tree.ray(s.p, d, (i) => { const t = cross(S, i, s.p, d); if (t !== null && t > 1e-6 && t < out) out = t; return false; });
      if (out > 3 * s.depth + 0.5) { note(0, s.p); break; }
    }
    for (const p of op) { const e = enters(S, p, d, stop ? stop.t : Infinity); if (e) note(e.t, add(p, d, e.t)); }
    for (const p of sp) {
      if (rests && Math.abs(d[1]) < 0.99 && p[1] < y0 + REST_TOL) continue;   // the floor it lies on only brushes its lower edge
      const e = enters(O, p, back, stop ? stop.t : Infinity);
      if (e) note(e.t, p);
    }
    return { name, dir: d, free: !stop, distance: stop ? stop.t : null, at: stop ? stop.at : null };
  });
  const rank = (x) => (x.name === '+y' ? 0 : x.name === 'open' ? 1 : 2);
  const freeDirs = dirs.filter((x) => x.free).sort((a, b) => rank(a) - rank(b));
  const chosen = freeDirs[0] || dirs.reduce((a, b) => (b.distance > a.distance ? b : a));

  // ---- the places too close, and the colors
  const tight = cluster(tightPts, Math.max(2, diag / 20)).map((list) => {
    const top = list.reduce((a, x) => (x.gap < a.gap ? x : a));
    return { ...top, ...boxOf(list.map((x) => x.at)) };
  }).sort((a, b) => a.gap - b.gap);
  if (gap && !overlapping && gap.distance < play - eps && (!tight.length || gap.distance < tight[0].gap - 1e-6)) tight.unshift({ at: gap.at, on: gap.on, normal: gap.normal, gap: gap.distance, lo: gap.at, hi: gap.at });
  const paintTight = [];
  if (play > 0) {
    for (const s of ss) {
      const g = nearest(O, s.p, play - eps);
      if (g && (!skip || s.n[1] < 0.999 || Math.abs(s.p[1] - y0) > REST_TOL) && !(closed && inside(O, s.p))) for (const p of s.tri) paintTight.push(p[0], p[1], p[2]);
    }
  }

  const verdict = overlapping ? 'nofit' : gap && gap.distance < play - eps ? 'tight' : !gap || gap.distance > playMax + eps ? 'loose' : 'fits';
  return {
    verdict, play, playMax, estimated, rests,
    overlap: { volume: overlapping ? volume : 0, places: overlapping ? places.slice(0, PLACES) : [] },
    gap, tight: tight.slice(0, PLACES),
    held: { near: area ? near / area : 0, mid: area ? mid / area : 0 },
    sides,
    entry: { ...chosen, dirs },
    paint: { overlap: overlapping ? new Float32Array(paintOverlap) : null, tight: paintTight.length ? new Float32Array(paintTight) : null },
    triangles,
  };
}
