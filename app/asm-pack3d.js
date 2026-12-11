/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-pack3d.js — 0.14 MW.442: parts arranged in three dimensions in a box, with a gap. No DOM, no words (codes only).
 *
 * Our own method, in two steps:
 *   1. Boxes. Pieces sorted by volume (largest first), each put at the lowest, then nearest free corner (a list of corner points that
 *      grows as boxes are placed; the point slides down, then back, then left until a box or the wall stops it). Every turning the mode
 *      allows is tried at the first corner where one fits; the turning with the lowest top wins.
 *   2. Shapes. A part that is not a plain block is slid toward the floor, the back and the left wall one cell at a time while a cell
 *      test of the real surface (cells of the part's own size scale, the separation counted in whole cells plus a safety cell) says
 *      the gap is still kept, so an L can nest into the corner of another one closer than their boxes. A step never jumps, so a part
 *      never crosses a wall into a hollow.
 *   Two parts are in order when their boxes are a gap apart along one axis, or (boxes close) when the cell test passes.
 *
 *   packVolume(pieces, opts) → { placed, notFitted, height, filled, box, ... }   deterministic for the same input (unless the time limit hits)
 *   Packer  — the same, one piece at a time (fill, hand changes)
 *   checkAll(placed, opts) → [indexes of parts that break the gap or leave the box]
 *   pieces: [{ id, copy, mesh: { positions, indices } }]  meshes in print axes (Z up, mm); see zUpMesh for a part's own axes (Y up)
 *   opts: { box: [w, d, h], gap, wallGap, turn: 'none' | 'up' | 'all', tighten, timeMs, now, onProgress(done, total, placedSoFar) }
 *   notFitted reasons: 'toobig' (never fits the empty box) · 'full' (no room left) · 'time' (time limit)
 */
const EPS = 1e-7;
const ROT = (() => {   // all 24 quarter-turn matrices (row major), in a fixed order; the first is the identity
  const out = [], perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const p of perms) for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
    const m = [0, 0, 0, 0, 0, 0, 0, 0, 0]; m[p[0]] = sx; m[3 + p[1]] = sy; m[6 + p[2]] = sz;
    const det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    if (det > 0) out.push(m);
  }
  out.sort((a, b) => (b[0] + b[4] + b[8]) - (a[0] + a[4] + a[8]));   // identity first
  return out;
})();
const UP = [0, 1, 2, 3].map((q) => { const c = [1, 0, -1, 0][q], s = [0, 1, 0, -1][q]; return [c, -s, 0, s, c, 0, 0, 0, 1]; });
export const TURN_MODES = ['none', 'up', 'all'];
export const rotationsFor = (turn) => (turn === 'all' ? ROT : turn === 'up' ? UP : [UP[0]]);

/** A part's mesh in its own axes (Y up) → print axes (Z up): (x, y, z) → (x, −z, y). */
export function zUpMesh(mesh) {
  const P = mesh.positions, o = new Float64Array(P.length);
  for (let i = 0; i < P.length; i += 3) { o[i] = P[i]; o[i + 1] = -P[i + 2]; o[i + 2] = P[i + 1]; }
  return { positions: o, indices: mesh.indices };
}

/** The mesh turned by a 3x3 and moved so its box starts at 0,0,0: { positions (Float64), indices, size [w, d, h], volume }. */
export function orient(mesh, R) {
  const P = mesh.positions, n = P.length / 3, o = new Float64Array(P.length), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) {
    const v = R[r * 3] * P[i * 3] + R[r * 3 + 1] * P[i * 3 + 1] + R[r * 3 + 2] * P[i * 3 + 2];
    o[i * 3 + r] = v; if (v < lo[r]) lo[r] = v; if (v > hi[r]) hi[r] = v;
  }
  for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) o[i * 3 + r] -= lo[r];
  return { positions: o, indices: mesh.indices, size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], volume: Math.abs(volumeOf(o, mesh.indices)) };
}
function volumeOf(P, I) {
  let v = 0;
  for (let f = 0; f < I.length; f += 3) {
    const a = I[f] * 3, b = I[f + 1] * 3, c = I[f + 2] * 3;
    v += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
  }
  return v;
}

// ------------------------------------------------------------ cells of a part's surface (for the close-fit test)
const KM = 131072, KO = 65536;
const key = (i, j, k) => (i + KO) * KM * KM + (j + KO) * KM + (k + KO);
/** The set of cells (size c, grid anchored at the world origin) that the surface of `o` (oriented mesh) moved by `at` passes through. */
function surfaceCells(o, at, c) {
  const P = o.positions, I = o.indices, set = new Set(), h = c / 2;
  for (let f = 0; f < I.length; f += 3) {
    const a = I[f] * 3, b = I[f + 1] * 3, d = I[f + 2] * 3;
    const ax = P[a] + at[0], ay = P[a + 1] + at[1], az = P[a + 2] + at[2];
    const bx = P[b] + at[0], by = P[b + 1] + at[1], bz = P[b + 2] + at[2];
    const cx = P[d] + at[0], cy = P[d + 1] + at[1], cz = P[d + 2] + at[2];
    const L = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - ax, cy - ay, cz - az), Math.hypot(cx - bx, cy - by, cz - bz));
    const n = Math.max(1, Math.ceil(L / h));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      const s = u / n, t = v / n, w = 1 - s - t;
      set.add(key(Math.floor((ax * w + bx * s + cx * t) / c), Math.floor((ay * w + by * s + cy * t) / c), Math.floor((az * w + bz * s + cz * t) / c)));
    }
  }
  return set;
}
const unkey = (k) => { const kk = k % KM, jj = Math.floor(k / KM) % KM, ii = Math.floor(k / (KM * KM)); return [ii - KO, jj - KO, kk - KO]; };
const shiftKey = (k, di, dj, dk) => k + di * KM * KM + dj * KM + dk;

// ------------------------------------------------------------ the packer
export class Packer {
  constructor(opts = {}) {
    const box = (opts.box || [200, 200, 200]).map(Number);
    this.box = box;
    this.gap = Math.max(0, Number(opts.gap) || 0);
    this.wall = opts.wallGap === undefined ? this.gap : Math.max(0, Number(opts.wallGap) || 0);
    this.rots = rotationsFor(opts.turn || 'none');
    this.tighten = opts.tighten !== false;
    this.placed = [];   // { id, copy, rot (index in this.rots), o (oriented mesh), lo, hi, cells?, volume }
    this.points = [[this.wall, this.wall, this.wall]];
    this.orients = new Map();   // id → [oriented mesh per rotation] (deduped for plain blocks)
    this.failed = new Set();   // ids that no longer fit
    this.cell = 0; this.reach = 0;
    this.meshes = new Map();
  }
  setCell(maxDim) {   // one cell size for the run: gap/3, but never so fine that a part is more than ~48 cells
    const g = this.gap, c = Math.max(g > 0 ? g / 3 : 0, maxDim / 48, Math.max(...this.box) / 60000, 1e-6);
    this.cell = c; this.reach = g > 0 ? Math.ceil(g / c) + 1 : 0;
  }
  orientsOf(id, mesh) {
    let l = this.orients.get(id);
    if (l) return l;
    this.meshes.set(id, mesh);
    l = []; const seen = [];
    this.rots.forEach((R, ri) => {
      const o = orient(mesh, R); o.ri = ri;
      const block = o.volume > 0 && Math.abs(o.volume - o.size[0] * o.size[1] * o.size[2]) <= 1e-6 * o.volume;
      o.block = block;
      if (block) { const k = o.size.map((v) => v.toFixed(6)).join(','); if (seen.includes(k)) return; seen.push(k); }
      l.push(o);
    });
    this.orients.set(id, l);
    return l;
  }
  /** The corner of the lowest free position for a box of `s` starting at `p`: slides down, back, left while nothing stops it. */
  settle(p, s) {
    const q = p.slice(), g = this.gap, W = this.wall;
    for (let round = 0; round < 6; round++) {
      let moved = false;
      for (const ax of [2, 1, 0]) {
        let to = W;
        const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3;
        for (const b of this.placed) {
          if (b.hi[ax] + g > q[ax] + EPS) continue;   // not below
          if (q[a1] < b.hi[a1] + g - EPS && b.lo[a1] < q[a1] + s[a1] + g - EPS && q[a2] < b.hi[a2] + g - EPS && b.lo[a2] < q[a2] + s[a2] + g - EPS) to = Math.max(to, b.hi[ax] + g);
        }
        if (to < q[ax] - EPS) { q[ax] = to; moved = true; }
      }
      if (!moved) break;
    }
    return q;
  }
  boxesOK(lo, hi, skip = null) {
    const g = this.gap, W = this.wall, B = this.box;
    for (let k = 0; k < 3; k++) if (lo[k] < W - EPS || hi[k] > B[k] - W + EPS) return false;
    for (const b of this.placed) {
      if (b === skip) continue;
      if (hi[0] <= b.lo[0] - g + EPS || b.hi[0] <= lo[0] - g + EPS || hi[1] <= b.lo[1] - g + EPS || b.hi[1] <= lo[1] - g + EPS || hi[2] <= b.lo[2] - g + EPS || b.hi[2] <= lo[2] - g + EPS) continue;
      return false;
    }
    return true;
  }
  tryAt(id, mesh, p) {
    let best = null;
    for (const o of this.orientsOf(id, mesh)) {
      const s = o.size, q = this.settle(p, s), hi = [q[0] + s[0], q[1] + s[1], q[2] + s[2]];
      if (!this.boxesOK(q, hi)) continue;
      if (!best || hi[2] < best.hi[2] - EPS || (Math.abs(hi[2] - best.hi[2]) <= EPS && s[0] * s[1] < best.o.size[0] * best.o.size[1] - EPS)) best = { o, lo: q, hi };
    }
    return best;
  }
  fitsEmpty(id, mesh) {
    const W = this.wall;
    return this.orientsOf(id, mesh).some((o) => o.size.every((v, k) => W + v <= this.box[k] - W + EPS));
  }
  /** Place one piece. Returns the placement or null. `piece` { id, copy, mesh }. */
  place(piece) {
    const { id, mesh } = piece;
    if (this.failed.has(id)) return null;
    if (!this.cell) this.setCell(Math.max(...this.orientsOf(id, mesh)[0].size));
    this.points.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
    let hit = null;
    for (const p of this.points) { hit = this.tryAt(id, mesh, p); if (hit) break; }
    if (!hit) { this.failed.add(id); return null; }
    const rec = { id, copy: piece.copy, rot: hit.o.ri, o: hit.o, lo: hit.lo, hi: hit.hi, volume: hit.o.volume, cells: null, off: [0, 0, 0] };
    this.placed.push(rec);
    if (this.tighten && (!hit.o.block || this.placed.some((b) => !b.o.block))) this.slide(rec);   // a block among blocks needs no cell test
    this.addPoints(rec);
    return rec;
  }
  /** The corner list again from the parts that are placed (after a restore or a hand change). */
  rebuildPoints() {
    const all = this.placed; this.placed = []; this.points = [[this.wall, this.wall, this.wall]];
    for (const r of all) { this.placed.push(r); this.addPoints(r); }
  }
  addPoints(r) {
    const g = this.gap;
    this.points.push([r.hi[0] + g, r.lo[1], r.lo[2]], [r.lo[0], r.hi[1] + g, r.lo[2]], [r.lo[0], r.lo[1], r.hi[2] + g]);
    // a point inside the inflated box of a placed part can hold nothing
    const dead = (p) => this.placed.some((b) => p[0] > b.lo[0] - g + EPS && p[0] < b.hi[0] + g - EPS && p[1] > b.lo[1] - g + EPS && p[1] < b.hi[1] + g - EPS && p[2] > b.lo[2] - g + EPS && p[2] < b.hi[2] + g - EPS);
    const seen = new Set();
    this.points = this.points.filter((p) => { const k = p.map((v) => v.toFixed(6)).join(','); if (seen.has(k) || dead(p)) return false; seen.add(k); return p.every((v, i) => v <= this.box[i]); });
  }
  cellsOf(r) {
    if (!r.cells) {
      r.cells = surfaceCells(r.o, r.lo, this.cell); r.base = r.lo.slice(); r.off = [0, 0, 0];
      const n = r.cells.size; r.ci = new Int32Array(n); r.cj = new Int32Array(n); r.ck = new Int32Array(n);
      let q = 0; for (const kk of r.cells) { const u = unkey(kk); r.ci[q] = u[0]; r.cj[q] = u[1]; r.ck[q] = u[2]; q++; }
    }
    return r.cells;
  }
  /** Is the pair in order, with r (or its candidate shift) — by boxes first, then by cells. */
  pairOK(a, b, ahi = a.hi, alo = a.lo, aoff = a.off) {
    const g = this.gap;
    if (ahi[0] <= b.lo[0] - g + EPS || b.hi[0] <= alo[0] - g + EPS || ahi[1] <= b.lo[1] - g + EPS || b.hi[1] <= alo[1] - g + EPS || ahi[2] <= b.lo[2] - g + EPS || b.hi[2] <= alo[2] - g + EPS) return true;
    if (a.o.block && b.o.block) return false;
    return this.cellsClear(a, b, aoff);
  }
  cellsClear(a, b, aoff) {
    this.cellsOf(a);
    const D = this.dilatedOf(b), bo = b.off, rx = aoff[0] - bo[0] - D.lo[0], ry = aoff[1] - bo[1] - D.lo[1], rz = aoff[2] - bo[2] - D.lo[2], nx = D.n[0], ny = D.n[1], nz = D.n[2], g = D.grid;
    for (let q = 0; q < a.ci.length; q++) {
      const x = a.ci[q] + rx, y = a.cj[q] + ry, z = a.ck[q] + rz;
      if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
      if (g[(x * ny + y) * nz + z]) return false;
    }
    return true;
  }
  /** b's cells grown by the reach in every direction, as a small grid in b's own cell frame (made once per part). */
  dilatedOf(b) {
    if (b.dil && b.dilR === this.reach) return b.dil;
    this.cellsOf(b);
    const R = this.reach, ci = b.ci, cj = b.cj, ck = b.ck, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let q = 0; q < ci.length; q++) { const v = [ci[q], cj[q], ck[q]]; for (let k = 0; k < 3; k++) { if (v[k] < lo[k]) lo[k] = v[k]; if (v[k] > hi[k]) hi[k] = v[k]; } }
    const org = [lo[0] - R, lo[1] - R, lo[2] - R], n = [hi[0] - lo[0] + 1 + 2 * R, hi[1] - lo[1] + 1 + 2 * R, hi[2] - lo[2] + 1 + 2 * R];
    let grid = new Uint8Array(n[0] * n[1] * n[2]);
    for (let q = 0; q < ci.length; q++) grid[((ci[q] - org[0]) * n[1] + (cj[q] - org[1])) * n[2] + (ck[q] - org[2])] = 1;
    if (R > 0) for (let ax = 0; ax < 3; ax++) {   // grow along one axis at a time with a running count
      const out = new Uint8Array(grid.length), stride = [n[1] * n[2], n[2], 1][ax], len = n[ax], o1 = (ax + 1) % 3, o2 = (ax + 2) % 3, st1 = [n[1] * n[2], n[2], 1][o1], st2 = [n[1] * n[2], n[2], 1][o2];
      for (let u = 0; u < n[o1]; u++) for (let v = 0; v < n[o2]; v++) {
        const base = u * st1 + v * st2; let cnt = 0;
        for (let t = 0; t < Math.min(R, len); t++) cnt += grid[base + t * stride];
        for (let t = 0; t < len; t++) {
          if (t + R < len) cnt += grid[base + (t + R) * stride];
          if (t - R - 1 >= 0) cnt -= grid[base + (t - R - 1) * stride];
          if (cnt > 0) out[base + t * stride] = 1;
        }
      }
      grid = out;
    }
    b.dil = { lo: org, n, grid }; b.dilR = R;
    return b.dil;
  }
  /** A jump of several cells: fine when the whole swept box keeps its gap from b, or when the cells are clear at both ends. */
  sweptOK(r, b, lo, hi, off) {
    const g = this.gap, sl = [Math.min(lo[0], r.lo[0]), Math.min(lo[1], r.lo[1]), Math.min(lo[2], r.lo[2])], sh = [Math.max(hi[0], r.hi[0]), Math.max(hi[1], r.hi[1]), Math.max(hi[2], r.hi[2])];
    if (sh[0] <= b.lo[0] - g + EPS || b.hi[0] <= sl[0] - g + EPS || sh[1] <= b.lo[1] - g + EPS || b.hi[1] <= sl[1] - g + EPS || sh[2] <= b.lo[2] - g + EPS || b.hi[2] <= sl[2] - g + EPS) return true;
    return this.cellsClear(r, b, off) && this.cellsClear(r, b, r.off);
  }
  /** Slide a shaped part one cell at a time: down, back, left, repeated, while every pair stays in order. */
  slide(r) {
    const c = this.cell, W = this.wall;
    this.cellsOf(r);
    for (let round = 0; round < 3; round++) {
      let moved = false;
      for (const ax of [2, 1, 0]) {
        // steps of up to 2·reach+1 cells (each end is tested, and no surface is thinner than that to jump over), then one cell at a time
        for (let jump = Math.max(1, 2 * this.reach + 1); jump >= 1;) {
          const lo = r.lo.slice(), hi = r.hi.slice(), off = r.off.slice();
          lo[ax] -= c * jump; hi[ax] -= c * jump; off[ax] -= jump;
          let good = lo[ax] >= W - EPS;
          if (good) for (const b of this.placed) {
            if (b === r) continue;
            if (jump === 1 ? this.pairOK(r, b, hi, lo, off) : this.sweptOK(r, b, lo, hi, off)) continue;
            good = false; break;
          }
          if (good) { r.lo = lo; r.hi = hi; r.off = off; moved = true; } else jump = jump > 1 ? Math.max(1, jump >> 1) : 0;
        }
      }
      if (!moved) break;
    }
  }
  /** The oriented mesh of a placement at its place (print axes). */
  meshOf(r) {
    const P = r.o.positions, out = new Float64Array(P.length);
    for (let i = 0; i < P.length; i += 3) { out[i] = P[i] + r.lo[0]; out[i + 1] = P[i + 1] + r.lo[1]; out[i + 2] = P[i + 2] + r.lo[2]; }
    return { positions: out, indices: r.o.indices };
  }
}

const volumeOfPiece = (m) => { const o = orient(m, rotationsFor('none')[0]); return o.size[0] * o.size[1] * o.size[2]; };

export function packVolume(pieces, opts = {}) {
  const pk = new Packer(opts), now = opts.now || (() => (typeof performance !== 'undefined' ? performance.now() : 0)), start = now(), limit = opts.timeMs > 0 ? opts.timeMs : Infinity;
  const list = pieces.map((p, i) => ({ ...p, vol: volumeOfPiece(p.mesh), i }));
  list.sort((a, b) => b.vol - a.vol || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || (a.copy || 0) - (b.copy || 0) || a.i - b.i);
  let maxDim = 0; for (const p of list) maxDim = Math.max(maxDim, ...pk.orientsOf(p.id, p.mesh)[0].size);
  pk.setCell(Math.min(maxDim, Math.max(...pk.box)));
  const notFitted = []; let stopped = false;
  list.forEach((p, n) => {
    if (!stopped && now() - start > limit) stopped = true;
    if (!stopped && opts.stop && opts.stop()) stopped = true;
    if (stopped) { notFitted.push({ id: p.id, copy: p.copy, reason: 'time' }); return; }
    if (!pk.fitsEmpty(p.id, p.mesh)) { notFitted.push({ id: p.id, copy: p.copy, reason: 'toobig' }); return; }
    const r = pk.place(p);
    if (!r) notFitted.push({ id: p.id, copy: p.copy, reason: 'full' });
    if (opts.onProgress && (n % 5 === 4 || n === list.length - 1)) opts.onProgress(n + 1, list.length, pk.placed.length, pk);
  });
  return summarize(pk, notFitted);
}

export function summarize(pk, notFitted) {
  const placed = pk.placed.map((r) => ({ id: r.id, copy: r.copy, rot: r.rot, pos: r.lo.slice(), size: r.o.size.slice(), turn: pk.rots[r.rot] }));
  const height = placed.reduce((m, r) => Math.max(m, r.pos[2] + r.size[2]), 0), vol = pk.placed.reduce((s, r) => s + r.volume, 0), boxVol = pk.box[0] * pk.box[1] * pk.box[2];
  return { placed, notFitted, height, volume: vol, filled: boxVol > 0 ? vol / boxVol : 0, box: pk.box.slice(), gap: pk.gap, cell: pk.cell, packer: pk };
}

/** A packer holding an arrangement that was kept (or came from the worker): `meshes` id → mesh (print axes), `placed` [{ id, copy, rot, pos }]. */
export function restorePacker(opts, meshes, placed, cell = 0) {
  const pk = new Packer(opts);
  let maxDim = 0; for (const m of meshes.values()) maxDim = Math.max(maxDim, ...orient(m, rotationsFor('none')[0]).size);
  if (cell > 0) { pk.cell = cell; pk.reach = pk.gap > 0 ? Math.ceil(pk.gap / cell) + 1 : 0; } else pk.setCell(Math.min(maxDim, Math.max(...pk.box)));
  for (const e of placed) {
    const mesh = meshes.get(e.id); if (!mesh) continue;
    pk.meshes.set(e.id, mesh);
    const ri = Math.min(Math.max(0, e.rot | 0), pk.rots.length - 1), o = orient(mesh, pk.rots[ri]);
    o.ri = ri; o.block = o.volume > 0 && Math.abs(o.volume - o.size[0] * o.size[1] * o.size[2]) <= 1e-6 * o.volume;
    const lo = e.pos.slice();
    pk.placed.push({ id: e.id, copy: e.copy, rot: ri, o, lo, hi: [lo[0] + o.size[0], lo[1] + o.size[1], lo[2] + o.size[2]], volume: o.volume, cells: null, off: [0, 0, 0] });
  }
  pk.rebuildPoints();
  return pk;
}

/** Fill: copies of one part are added one by one until the next one does not fit (or `max` copies). Returns the new placements. */
export function fillWith(pk, piece, start = 1, max = 100000) {
  const added = [];
  if (!pk.fitsEmpty(piece.id, piece.mesh)) return added;
  pk.failed.delete(piece.id); pk.rebuildPoints();
  for (let c = start; c < start + max; c++) { const r = pk.place({ id: piece.id, copy: c, mesh: piece.mesh }); if (!r) break; added.push(r); }
  return added;
}

/** Which placements break the rules: outside the box, or nearer than the gap to another. `recs` are packer records (with o, lo, hi, off). */
export function violations(pk) {
  const bad = new Set(), g = pk.gap, W = pk.wall, B = pk.box;
  pk.placed.forEach((r, i) => {
    for (let k = 0; k < 3; k++) if (r.lo[k] < W - EPS || r.hi[k] > B[k] - W + EPS) bad.add(i);
  });
  for (let i = 0; i < pk.placed.length; i++) for (let j = i + 1; j < pk.placed.length; j++) {
    if (!pk.pairOK(pk.placed[i], pk.placed[j])) { bad.add(i); bad.add(j); }
  }
  return [...bad].sort((a, b) => a - b);
}

/** Move a placed part by hand (to `lo`), optionally to another turning (index in the packer's turnings, or -1 for the next one). The gap is not forced. */
export function movePlaced(pk, i, { lo, rot } = {}) {
  const r = pk.placed[i];
  if (rot !== undefined) {
    const nr = rot < 0 ? (r.rot + 1) % pk.rots.length : rot, o = orient(r.srcMesh || pk.meshes.get(r.id), pk.rots[nr]);
    o.ri = nr; o.block = Math.abs(o.volume - o.size[0] * o.size[1] * o.size[2]) <= 1e-6 * Math.max(o.volume, 1e-12);
    const c = [(r.lo[0] + r.hi[0]) / 2, (r.lo[1] + r.hi[1]) / 2, (r.lo[2] + r.hi[2]) / 2];
    r.o = o; r.rot = nr; r.cells = null; r.dil = null; r.off = [0, 0, 0];
    r.lo = [c[0] - o.size[0] / 2, c[1] - o.size[1] / 2, r.lo[2]]; r.hi = [r.lo[0] + o.size[0], r.lo[1] + o.size[1], r.lo[2] + o.size[2]];
  }
  if (lo) { const s = r.o.size; r.lo = lo.slice(); r.hi = [lo[0] + s[0], lo[1] + s[1], lo[2] + s[2]]; r.cells = null; r.dil = null; r.off = [0, 0, 0]; }
  return r;
}

// ------------------------------------------------------------ what a file keeps (asm.pack; older readers ignore the key)
export const PACK_DEFAULTS = () => ({ box: [200, 200, 200], gap: 2, turn: 'all', counts: {}, fill: '', placed: [] });
const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** From a file (untrusted) → a clean copy, or null. `partIds` (a Set) limits the part keys when given. */
export function readPack(raw, partIds = null) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = PACK_DEFAULTS();
  if (Array.isArray(raw.box) && raw.box.length === 3 && raw.box.every((v) => fin(v, 1, 5000))) o.box = raw.box.slice();
  if (fin(raw.gap, 0, 500)) o.gap = raw.gap;
  if (TURN_MODES.includes(raw.turn)) o.turn = raw.turn;
  if (raw.counts && typeof raw.counts === 'object') for (const [k, v] of Object.entries(raw.counts).slice(0, 2000)) if (/^p\d{1,9}$/.test(k) && (!partIds || partIds.has(k)) && Number.isInteger(v) && v >= 0 && v <= 10000) o.counts[k] = v;
  if (typeof raw.fill === 'string' && /^p\d{1,9}$/.test(raw.fill) && (!partIds || partIds.has(raw.fill))) o.fill = raw.fill;
  if (Array.isArray(raw.placed)) {
    for (const e of raw.placed.slice(0, 20000)) {
      if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !/^p\d{1,9}$/.test(e.id) || (partIds && !partIds.has(e.id))) continue;
      if (!Number.isInteger(e.copy) || e.copy < 1 || !Number.isInteger(e.rot) || e.rot < 0 || e.rot > 23) continue;
      if (!Array.isArray(e.pos) || e.pos.length !== 3 || !e.pos.every((v) => fin(v, -1e5, 1e5))) continue;
      o.placed.push({ id: e.id, copy: e.copy, rot: e.rot, pos: e.pos.slice() });
    }
  }
  return o;
}
