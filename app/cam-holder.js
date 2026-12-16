/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-holder.js — tool holders for PartCraft's Manufacture workspace (DOM-free; 0.15 MW.822): the holder record, the check of
 * shank and holder against the part and the stock left, and a holder profile read off a part.
 *
 *   holder {name, stickout (mm, tool tip to the holder's lower face), shankD (mm) | null = the cutting diameter,
 *           segments [{d0 (lower diameter), d1 (upper), h (length)}]  1 to 8 cylinders or cones, from the tool end upward}
 *
 * The check. The tool is upright, so a body of revolution meets material exactly when, for some radius r of the body, material within r
 * of the axis stands higher than the lowest point of the body at that radius. The body is therefore a short list of discs (r, height
 * above the tip), and for each the highest point of the part within r of the axis is worked out exactly on the part's triangles
 * (and, for the stock left, on the simulation's height map). Material above a disc counts even under an overhang: the answer is
 * then "hits", never a false "clear". A cone is cut into discs, each taking the larger radius of its slice (at most 0.1 mm too wide).
 * The holder is taken to go on upward for ever (the spindle above it is not modelled).
 *
 * How far a holder is inside: `need` = material height − (tip + disc height); the shortest stickout that clears is the present one
 * plus the largest need. The shank is not helped by more stickout, so it is reported on its own.
 */
import { t } from './i18n.js';

export const HOLDER_SEGMENTS = 8;
export const HOLDER_LIMITS = { d: 300, h: 500, stickout: 500 };
export const HOLDERS_KEY = 'partcraft.holders';
export const HOLDERS_MAX = 200;
export const HOLDERS_BYTES = 5e5;
/** Samples per operation at most; a longer path is sampled more coarsely, and the panel says so. */
export const SAMPLE_CAP = 30000;
const RED_CAP = 3000;
const TOL_Z = 0.02;

const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80);
const inRange = (v, lo, hi, what) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error(t('mfg.tool.err.range', { what }));
  return v;
};

/** A holder from untrusted data (part files, libraries): every field range-checked, the segment count capped. */
export function readHolder(j) {
  if (!j || typeof j !== 'object' || !Array.isArray(j.segments) || j.segments.length < 1 || j.segments.length > HOLDER_SEGMENTS) throw new Error(t('mfg.holder.err.segments', { max: HOLDER_SEGMENTS }));
  const d = t('mfg.holder.diameter');
  const segments = j.segments.map((s) => {
    if (!s || typeof s !== 'object') throw new Error(t('mfg.holder.err.segments', { max: HOLDER_SEGMENTS }));
    const out = { d0: inRange(s.d0, 0, HOLDER_LIMITS.d, d), d1: inRange(s.d1, 0, HOLDER_LIMITS.d, d), h: inRange(s.h, 0.001, HOLDER_LIMITS.h, t('mfg.holder.length')) };
    if (!(Math.max(out.d0, out.d1) >= 0.1)) throw new Error(t('mfg.tool.err.range', { what: d }));
    return out;
  });
  return {
    name: clean(j.name), stickout: inRange(j.stickout, 0.1, HOLDER_LIMITS.stickout, t('mfg.holder.stickout')),
    shankD: j.shankD === null || j.shankD === undefined ? null : inRange(j.shankD, 0.05, HOLDER_LIMITS.d, t('mfg.holder.shank')),
    segments,
  };
}

/** A first holder for a tool: a 40 mm cylinder, 40 mm long, the stickout three diameters (at least the flute length). */
export function newHolder(tool) {
  const stickout = Math.min(HOLDER_LIMITS.stickout, +Math.max(tool.fluteLen, 3 * tool.d).toFixed(3));
  return { name: '', stickout, shankD: null, segments: [{ d0: 40, d1: 40, h: 40 }] };
}

/** The body's discs: shank [{h, r}] (0 or 1) and holder [{h, r}] with r growing with h; h above the tip. */
export function holderDiscs(tool) {
  const H = tool.holder, shank = [], holder = [];
  if (H.stickout > tool.fluteLen + 1e-9) shank.push({ h: tool.fluteLen, r: (H.shankD ?? tool.d) / 2 });
  let z = H.stickout, widest = 0;
  const add = (h, r) => { if (r > widest + 1e-9) { holder.push({ h, r }); widest = r; } };
  for (const s of H.segments) {
    const n = s.d1 > s.d0 ? Math.min(32, Math.ceil((s.d1 - s.d0) / 2 / 0.1)) : 1;
    for (let k = 0; k < n; k++) add(z + (s.h * k) / n, Math.max(s.d0, s.d0 + ((s.d1 - s.d0) * (k + 1)) / n) / 2);
    z += s.h;
  }
  return { shank, holder };
}

/** Outlines for drawing, [[r, h]…] from the axis and back to it: the cutter, the shank (or none), the holder (or none). */
export function toolOutline(tool) {
  const R = tool.d / 2, H = tool.holder;
  const cyl = (r, a, b) => [[0, a], [r, a], [r, b], [0, b]];
  const cutTo = H ? Math.min(tool.fluteLen, H.stickout) : Math.max(tool.fluteLen, tool.d);
  if (!H) return { cut: cyl(R, 0, cutTo), shank: null, holder: null };
  const holder = [[0, H.stickout]];
  let z = H.stickout;
  for (const s of H.segments) { holder.push([s.d0 / 2, z], [s.d1 / 2, z + s.h]); z += s.h; }
  holder.push([0, z]);
  return { cut: cyl(R, 0, cutTo), shank: H.stickout > tool.fluteLen ? cyl((H.shankD ?? tool.d) / 2, tool.fluteLen, H.stickout) : null, holder };
}

// ---------------------------------------------------------------- the part: highest point within a radius

/** The highest z of triangle (a, b, c) inside the upright cylinder of radius r about (px, py); −Infinity when they do not meet. */
export function triTopInDisc(ax, ay, az, bx, by, bz, cx, cy, cz, px, py, r) {
  const r2 = r * r;
  let top = -Infinity;
  const vert = (x, y, z) => { if (z > top && (x - px) * (x - px) + (y - py) * (y - py) <= r2) top = z; };
  vert(ax, ay, az); vert(bx, by, bz); vert(cx, cy, cz);
  const edge = (x0, y0, z0, x1, y1, z1) => {
    const dx = x1 - x0, dy = y1 - y0, fx = x0 - px, fy = y0 - py;
    const A = dx * dx + dy * dy;
    if (A < 1e-18) return;
    const B = fx * dx + fy * dy, disc = B * B - A * (fx * fx + fy * fy - r2);
    if (disc < 0) return;
    const q = Math.sqrt(disc);
    for (const u of [(-B - q) / A, (-B + q) / A]) if (u >= 0 && u <= 1) { const z = z0 + (z1 - z0) * u; if (z > top) top = z; }
  };
  edge(ax, ay, az, bx, by, bz); edge(bx, by, bz, cx, cy, cz); edge(cx, cy, cz, ax, ay, az);
  // inside the triangle: the highest point of the disc along the plane's slope, and the axis itself
  const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  if (Math.abs(den) < 1e-12) return top;
  const gx = ((by - cy) * (az - cz) + (cy - ay) * (bz - cz)) / den, gy = ((cx - bx) * (az - cz) + (ax - cx) * (bz - cz)) / den;
  const g = Math.hypot(gx, gy);
  for (const [x, y] of g > 1e-12 ? [[px + (r * gx) / g, py + (r * gy) / g], [px, py]] : [[px, py]]) {
    const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den, l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den;
    if (l1 < -1e-12 || l2 < -1e-12 || 1 - l1 - l2 < -1e-12) continue;
    const z = cz + gx * (x - cx) + gy * (y - cy);
    if (z > top) top = z;
  }
  return top;
}

const binCache = new WeakMap();
/** The mesh's triangles in square XY bins, each bin's list highest first. */
function binsOf(mesh) {
  let b = binCache.get(mesh);
  if (b) return b;
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, z0 = Infinity;
  for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); z0 = Math.min(z0, P[i + 2]); }
  if (!nt) x0 = y0 = x1 = y1 = z0 = 0;
  const size = Math.max(1, Math.max(x1 - x0, y1 - y0) / 128);
  const nx = Math.max(1, Math.ceil((x1 - x0) / size)), ny = Math.max(1, Math.ceil((y1 - y0) / size));
  const top = new Float64Array(nt), down = new Uint8Array(nt);
  const lists = Array.from({ length: nx * ny }, () => []);
  const cell = (v, n) => Math.min(n - 1, Math.max(0, Math.floor(v / size)));
  for (let k = 0; k < nt; k++) {
    const a = I[k * 3] * 3, q = I[k * 3 + 1] * 3, c = I[k * 3 + 2] * 3;
    top[k] = Math.max(P[a + 2], P[q + 2], P[c + 2]);
    const ux = P[q] - P[a], uy = P[q + 1] - P[a + 1], uz = P[q + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const n3 = ux * vy - uy * vx;
    // faces that look down and are not the part's underside: material with room under it
    down[k] = n3 < -0.2 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, n3) && Math.min(P[a + 2], P[q + 2], P[c + 2]) > z0 + 0.01 ? 1 : 0;
    const i0 = cell(Math.min(P[a], P[q], P[c]) - x0, nx), i1 = cell(Math.max(P[a], P[q], P[c]) - x0, nx);
    const j0 = cell(Math.min(P[a + 1], P[q + 1], P[c + 1]) - y0, ny), j1 = cell(Math.max(P[a + 1], P[q + 1], P[c + 1]) - y0, ny);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) lists[j * nx + i].push(k);
  }
  for (const l of lists) l.sort((m, n) => top[n] - top[m]);
  b = { x0, y0, x1, y1, size, nx, ny, top, down, lists };
  binCache.set(mesh, b);
  return b;
}

/**
 * The highest point of the part within r of (px, py), looked for only above `floor` (returns `floor` when there is none higher).
 * `downOnly`: of the faces that look down.
 */
export function partTop(mesh, px, py, r, floor = -Infinity, downOnly = false) {
  const B = binsOf(mesh), P = mesh.positions, I = mesh.indices;
  let best = floor;
  if (!(r > 0) || px + r < B.x0 || px - r > B.x1 || py + r < B.y0 || py - r > B.y1) return best;
  const i0 = Math.max(0, Math.floor((px - r - B.x0) / B.size)), i1 = Math.min(B.nx - 1, Math.floor((px + r - B.x0) / B.size));
  const j0 = Math.max(0, Math.floor((py - r - B.y0) / B.size)), j1 = Math.min(B.ny - 1, Math.floor((py + r - B.y0) / B.size));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    for (const k of B.lists[j * B.nx + i]) {
      if (B.top[k] <= best) break;
      if (downOnly && !B.down[k]) continue;
      const a = I[k * 3] * 3, b = I[k * 3 + 1] * 3, c = I[k * 3 + 2] * 3;
      const z = triTopInDisc(P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2], px, py, r);
      if (z > best) best = z;
    }
  }
  return best;
}

// ---------------------------------------------------------------- the stock left: the simulation's height map

const BLOCK = 16;
const stockCache = new WeakMap();
function blockTop(sim, C, bi, bj) {
  let m = -Infinity;
  for (let j = bj * BLOCK; j < Math.min(sim.ny, (bj + 1) * BLOCK); j++) for (let i = bi * BLOCK; i < Math.min(sim.nx, (bi + 1) * BLOCK); i++) m = Math.max(m, sim.z[j * sim.nx + i]);
  C.max[bj * C.nx + bi] = m;
  return m;
}
/**
 * The highest stock left in the cells whose centre is within r of (px, py), above `floor`. The stock only ever goes down, so a block's
 * remembered height is an upper bound and is worked out again only when it could matter.
 */
export function stockTop(sim, px, py, r, floor = -Infinity) {
  let best = floor;
  if (!(r > 0)) return best;
  let C = stockCache.get(sim);
  if (!C) { const nx = Math.ceil(sim.nx / BLOCK), ny = Math.ceil(sim.ny / BLOCK); C = { nx, ny, max: new Float64Array(nx * ny).fill(Infinity) }; stockCache.set(sim, C); }
  const c = sim.cell, r2 = r * r;
  const i0 = Math.max(0, Math.ceil((px - r - sim.x0) / c - 0.5)), i1 = Math.min(sim.nx - 1, Math.floor((px + r - sim.x0) / c - 0.5));
  const j0 = Math.max(0, Math.ceil((py - r - sim.y0) / c - 0.5)), j1 = Math.min(sim.ny - 1, Math.floor((py + r - sim.y0) / c - 0.5));
  if (i1 < i0 || j1 < j0) return best;
  for (let bj = (j0 / BLOCK) | 0; bj <= ((j1 / BLOCK) | 0); bj++) for (let bi = (i0 / BLOCK) | 0; bi <= ((i1 / BLOCK) | 0); bi++) {
    if (C.max[bj * C.nx + bi] <= best) continue;
    const a = Math.max(i0, bi * BLOCK), b = Math.min(i1, bi * BLOCK + BLOCK - 1), d = Math.max(j0, bj * BLOCK), e = Math.min(j1, bj * BLOCK + BLOCK - 1);
    // the whole block's height first: when it cannot beat the best so far, no cell in it can
    if (blockTop(sim, C, bi, bj) <= best) continue;
    for (let j = d; j <= e; j++) {
      const dy = sim.y0 + (j + 0.5) * c - py;
      for (let i = a; i <= b; i++) {
        const z = sim.z[j * sim.nx + i];
        if (z <= best) continue;
        const dx = sim.x0 + (i + 0.5) * c - px;
        if (dx * dx + dy * dy <= r2) best = z;
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------- the check of one operation

/** The other copies of the part seen from each copy: the offsets at which the part has to be looked at (the program at more places). */
export function placeOffsets(places) {
  if (!places) return [[0, 0]];
  const on = places.filter((p) => p.on), seen = new Map([['0,0', [0, 0]]]);
  for (const a of on) for (const b of on) {
    const d = [b.x - a.x, b.y - a.y], key = d.map((v) => v.toFixed(3)).join(',');
    if (!seen.has(key) && seen.size < 400) seen.set(key, d);
  }
  return [...seen.values()];
}

const lengthOf = (s) => {
  if (s.k !== 'arc') return Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]);
  return Math.hypot(Math.abs(s.sw) * Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]), s.b[2] - s.a[2]);
};
const pointAt = (s, u) => {
  if (s.k !== 'arc') return [s.a[0] + (s.b[0] - s.a[0]) * u, s.a[1] + (s.b[1] - s.a[1]) * u, s.a[2] + (s.b[2] - s.a[2]) * u];
  const r = Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]), an = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]) + s.sw * u;
  return [s.c[0] + r * Math.cos(an), s.c[1] + r * Math.sin(an), s.a[2] + (s.b[2] - s.a[2]) * u];
};

/**
 * The check of one operation's moves. `segs` are its segments (cam-paths.segments), `model` the machine model, `sim` the stock
 * simulation or null. Call step(seg) for each segment in order, after the simulation has swept it; then done().
 */
export function createCheck({ tool, model, sim = null, segs, cap = SAMPLE_CAP }) {
  const { shank, holder } = holderDiscs(tool);
  const size = model.box ? Math.hypot(...model.box.max.map((v, k) => v - model.box.min[k])) : 0;
  const side = 2e-4 * size + 0.01;   // the display mesh's chord deviation: a wall the flute touches is not a hit
  const offsets = placeOffsets(model.places);
  const total = segs.reduce((n, s) => n + lengthOf(s), 0);
  const fine = Math.min(1, Math.max(0.25, tool.d / 6));
  // each move is sampled at both ends, so the moves themselves count against the cap too
  const step = Math.max(fine, total / Math.max(1, cap - segs.length));
  const res = { need: 0, at: null, depth: 0, against: null, shankNeed: 0, shankAt: null, shankDepth: 0, undercut: false, red: [], hits: [], capped: step > fine + 1e-9 ? step : null, samples: 0 };

  /** Material above (z + d.h) within d.r of (x, y): how far in, looked for beyond `best`. → [need, against, height above the tip] */
  const over = (discs, x, y, z, best) => {
    let need = best, against = null, depth = 0;
    for (const d of discs) {
      const floor = z + d.h + need;
      let top = floor;
      for (const [ox, oy] of offsets) top = partTop(model.mesh, x - ox, y - oy, d.r - side, top);
      if (top > floor) { need = top - z - d.h; against = 'part'; depth = top - z; }
      if (sim) {
        const f = z + d.h + need;
        const s = stockTop(sim, x, y, d.r - Math.max(side, 0.71 * sim.cell), f);
        if (s > f) { need = s - z - d.h; against = 'stock'; depth = s - z; }
      }
    }
    return [need, against, depth];
  };

  const sample = (p) => {
    const [x, y, z] = p;
    res.samples++;
    let hit = false;
    const [hn, ha, hd] = over(holder, x, y, z, TOL_Z);
    if (ha) {
      hit = true;
      if (hn > res.need) { res.need = hn; res.at = p; res.against = ha; res.depth = hd; }
    }
    if (shank.length) {
      const [sn, sa, sd] = over(shank, x, y, z, TOL_Z);
      if (sa) {
        hit = true;
        if (sn > res.shankNeed) { res.shankNeed = sn; res.shankAt = p; res.shankDepth = sd; }
      }
    }
    if (!res.undercut) for (const [ox, oy] of offsets) if (partTop(model.mesh, x - ox, y - oy, tool.d / 2 - side, z + TOL_Z, true) > z + TOL_Z) { res.undercut = true; break; }
    return hit;
  };

  return {
    step(s) {
      const n = Math.max(1, Math.ceil(lengthOf(s) / step));
      let prev = null, prevHit = false;
      for (let i = 0; i <= n; i++) {
        const p = pointAt(s, i / n), hit = sample(p);
        if (hit) {
          if (res.red.length < RED_CAP * 6) {
            // the piece of the move up to here (or a short mark when only one sample hits)
            const q = prev && (prevHit || i > 0) ? prev : pointAt(s, Math.min(1, (i + 1) / n));
            res.red.push(q[0], q[1], q[2], p[0], p[1], p[2]);
          }
        }
        prev = p; prevHit = hit;
      }
      // the moves that END in a hit: there the drawn holder (at the move's end) is shown red
      if (prevHit && res.hits.length < RED_CAP) res.hits.push(s.b.slice());
    },
    done() {
      const stickout = tool.holder.stickout;
      const clears = Math.ceil((stickout + res.need) * 10 - 1e-6) / 10;
      return {
        status: res.need > 0 ? 'hit' : res.shankNeed > 0 ? 'shank' : res.undercut ? 'unchecked' : 'clear',
        ...(res.need > 0 ? { at: res.at, depth: res.depth, stickout, clears, against: res.against } : {}),
        ...(res.shankNeed > 0 ? { shank: { at: res.shankAt, depth: res.shankDepth, from: tool.fluteLen } } : {}),
        undercut: res.undercut, ...(res.capped ? { capped: res.capped } : {}), red: res.red, hits: res.hits, samples: res.samples,
      };
    },
  };
}

/** The sentences for an operation's warning list (lengths in millimeters; the panel shows them in the part's unit). */
export function holderWarnings(r) {
  const out = [], f = (v) => String(+v.toFixed(2));
  if (r.status === 'hit') {
    const vars = { against: t(r.against === 'stock' ? 'mfg.holder.against_stock' : 'mfg.holder.against_part'), x: f(r.at[0]), y: f(r.at[1]), z: f(r.at[2]), depth: f(r.depth), stickout: f(r.stickout), clears: f(r.clears) };
    out.push(t(r.clears <= HOLDER_LIMITS.stickout ? 'mfg.holder.warn' : 'mfg.holder.warn_never', vars));
  }
  if (r.shank) out.push(t('mfg.holder.warn_shank', { x: f(r.shank.at[0]), y: f(r.shank.at[1]), z: f(r.shank.at[2]), depth: f(r.shank.depth), from: f(r.shank.from) }));
  if (r.undercut) out.push(t('mfg.holder.warn_undercut'));
  if (r.capped) out.push(t('mfg.holder.warn_capped', { step: f(r.capped) }));
  return out;
}

// ---------------------------------------------------------------- a holder profile read off a part

/**
 * The profile of a part about an upright axis through (cx, cy): the largest radius at every height, as at most 8 cylinders and cones
 * from the lowest point up. `mesh` is in the frame whose Z is the axis (the machine model's). Where pieces have to be joined the
 * result is never smaller than the part.
 */
export function profileFromMesh(mesh, cx, cy) {
  const P = mesh.positions, I = mesh.indices;
  if (!I.length) throw new Error(t('mfg.holder.err.no_part'));
  const key = (z) => Math.round(z * 1e3);
  const at = new Map();
  for (let i = 0; i < P.length; i += 3) if (!at.has(key(P[i + 2]))) at.set(key(P[i + 2]), P[i + 2]);
  const zs = [...at.values()].sort((a, b) => a - b);
  if (zs.length < 2 || !(zs[zs.length - 1] - zs[0] <= HOLDER_LIMITS.h * 1.000001)) throw new Error(t('mfg.holder.err.height', { max: HOLDER_LIMITS.h }));
  const index = new Map(zs.map((z, i) => [key(z), i]));
  const lo = new Float64Array(zs.length - 1), hi = new Float64Array(zs.length - 1);
  let work = 0;
  const seen = new Set();
  for (let k = 0; k < I.length; k += 3) for (let e = 0; e < 3; e++) {
    let a = I[k + e], b = I[k + ((e + 1) % 3)];
    if (P[a * 3 + 2] > P[b * 3 + 2]) [a, b] = [b, a];
    const id = a * (P.length / 3) + b;
    if (seen.has(id)) continue;
    seen.add(id);
    const za = P[a * 3 + 2], zb = P[b * 3 + 2], i0 = index.get(key(za)), i1 = index.get(key(zb));
    if (i0 === i1) continue;
    if ((work += i1 - i0) > 5e6) throw new Error(t('mfg.holder.err.complex'));
    const rAt = (z) => { const u = (z - za) / (zb - za); return Math.hypot(P[a * 3] + (P[b * 3] - P[a * 3]) * u - cx, P[a * 3 + 1] + (P[b * 3 + 1] - P[a * 3 + 1]) * u - cy); };
    for (let i = i0; i < i1; i++) { lo[i] = Math.max(lo[i], rAt(zs[i])); hi[i] = Math.max(hi[i], rAt(zs[i + 1])); }
  }
  // pieces [z0, z1, r0, r1, pts]; two neighbours join under the line through their ends, lifted until no point stands out
  const join = (a, b) => {
    const z0 = a.z0, z1 = b.z1, pts = [...a.pts, ...b.pts], slope = (b.r1 - a.r0) / (z1 - z0);
    let lift = 0;
    for (const [z, r] of pts) lift = Math.max(lift, r - (a.r0 + slope * (z - z0)));
    const r0 = a.r0 + lift, r1 = b.r1 + lift;
    const area = (q) => ((q.r0 + q.r1) / 2) * (q.z1 - q.z0);
    return { z0, z1, r0, r1, pts, lift, added: ((r0 + r1) / 2) * (z1 - z0) - area(a) - area(b) };
  };
  const parts = [];
  for (let i = 0; i < lo.length; i++) {
    let p = { z0: zs[i], z1: zs[i + 1], r0: lo[i], r1: hi[i], pts: [[zs[i], lo[i]], [zs[i + 1], hi[i]]] };
    // join at once what lies on one line (within a micrometer)
    while (parts.length) {
      const q = join(parts[parts.length - 1], p);
      const last = parts[parts.length - 1], straight = q.lift < 1e-3 && q.pts.every(([z, r]) => q.r0 + ((q.r1 - q.r0) * (z - q.z0)) / (q.z1 - q.z0) - r < 2e-3);
      if (!straight || Math.abs(last.r1 - p.r0) > 2e-3) break;
      parts.pop(); p = q;
    }
    parts.push(p);
  }
  if (parts.length > 2000) throw new Error(t('mfg.holder.err.complex'));
  while (parts.length > HOLDER_SEGMENTS) {
    let best = 0, joined = null;
    for (let i = 0; i + 1 < parts.length; i++) { const q = join(parts[i], parts[i + 1]); if (!joined || q.added < joined.added) { joined = q; best = i; } }
    parts.splice(best, 2, joined);
  }
  const dia = (r) => +(2 * r).toFixed(3);
  const segments = parts.map((p) => ({ d0: dia(p.r0), d1: dia(p.r1), h: Math.max(0.001, +(p.z1 - p.z0).toFixed(3)) }));
  if (segments.some((s) => Math.max(s.d0, s.d1) > HOLDER_LIMITS.d)) throw new Error(t('mfg.holder.err.wide', { max: HOLDER_LIMITS.d }));
  return segments;
}
/** The same profile the other end down. */
export const flipSegments = (segments) => segments.slice().reverse().map((s) => ({ d0: s.d1, d1: s.d0, h: s.h }));

// ---------------------------------------------------------------- named holders kept in the browser

const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
export function savedHolders(storage = store()) {
  try {
    const raw = storage && storage.getItem(HOLDERS_KEY);
    if (!raw || raw.length > HOLDERS_BYTES) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.slice(0, HOLDERS_MAX).map((h) => { try { return readHolder(h); } catch { return null; } }).filter((h) => h && h.name) : [];
  } catch { return []; }
}
/** Keep a named holder; one of the same name is replaced. → true when the browser kept it */
export function saveHolder(holder, storage = store()) {
  if (!storage || !holder.name) return false;
  const list = savedHolders(storage).filter((h) => h.name !== holder.name);
  if (list.length >= HOLDERS_MAX) return false;
  list.push(readHolder(holder));
  try { storage.setItem(HOLDERS_KEY, JSON.stringify(list)); return true; } catch { return false; }
}
/** The named holders on offer: the part's tools' first, then the browser's saved ones (one per name). */
export function namedHolders(tools, storage = store()) {
  const out = new Map();
  for (const h of [...tools.map((x) => x.holder).filter((x) => x && x.name), ...savedHolders(storage)]) if (!out.has(h.name)) out.set(h.name, h);
  return [...out.values()];
}
