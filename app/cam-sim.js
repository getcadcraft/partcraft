/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-sim.js — stock simulation for PartCraft's CAM (DOM-free): a Z-map (heightfield) of the stock on a
 * square grid, cut by every toolpath segment swept with the tool's tip profile (cam-tools.profile), then
 * compared with the part's own heightfield.
 *
 *   new Sim(model, {cell, tolV, tolLat}) · sim.run(opPath) → {removed, gouges, rapidCuts} · sim.report()
 *   sim.deviation() · sim.colorAt(dev) · sim.toMesh(step, {colors}) — stock against the model, in colour (0.7 LC.15)
 *   cycleTime(program, setup) → {seconds, feed, rapid, toolChanges, perOp}
 *
 * Method and limits (3-axis, tool axis vertical): each cell keeps one height (the top of the stock there),
 * so undercuts are not represented. A segment lowers every cell within the tool radius of its XY track
 * to z + h(ρ) (ρ = the cell centre's distance from the track; exact for flat moves and flat arcs); moves
 * that change z are cut in sub-steps of at most 0.01 mm of z, each taken at its lower end (removal can be
 * up to 0.01 mm deeper than the real ramp). A gouge is a cell cut more than tolV (default 0.02 mm) below
 * the part's top surface there, where the part's height is the minimum over the cell centre and eight points
 * tolLat around it (so a cut that only grazes a wall within the display mesh's chord deviation is not
 * called a gouge). Remaining stock = the stock above the part's top surface (or above the stock bottom
 * where there is no part). Cycle time = feed moves at their feed + rapids as straight lines at the stated
 * rapid rate + tool changes at the stated time; with the machine's acceleration and corner tolerance set (MW.1757)
 * each move is also timed speeding up and slowing down. Real machines still move rapids axis by axis and limit jerk.
 */
import * as O from './cam-offset.js';
import { profile, latheRpm } from './cam-tools.js';
import { segments, segLength } from './cam-paths.js';

import { t } from './i18n.js';
import { lerp3 as mix } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
const DZ = 0.01;

export class Sim {
  constructor(model, { cell = 0, tolV = 0.02, tolLat = null } = {}) {
    this.model = model;
    const s = model.stock;
    const w = s.max[0] - s.min[0], h = s.max[1] - s.min[1];
    this.cell = cell > 0 ? cell : Math.min(2, Math.max(0.1, Math.max(w, h) / 500));
    this.nx = Math.max(1, Math.ceil(w / this.cell));
    this.ny = Math.max(1, Math.ceil(h / this.cell));
    if (this.nx * this.ny > 4e6) throw new Error(t('cam.sim.grid_too_fine'));
    this.x0 = s.min[0]; this.y0 = s.min[1];
    this.top = s.max[2]; this.bottom = s.min[2];
    const n = this.nx * this.ny;
    this.z = new Float64Array(n);
    this.inStock = new Uint8Array(n);
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) {
      const [x, y] = this.centre(i, j);
      const ins = s.kind === 'cylinder' ? Math.hypot(x - s.c[0], y - s.c[1]) <= s.r : x <= s.max[0] && y <= s.max[1];
      this.inStock[j * this.nx + i] = ins ? 1 : 0;
      this.z[j * this.nx + i] = ins ? this.top : -Infinity;
    }
    const diag = Math.hypot(...model.box.max.map((v, k) => v - model.box.min[k]));
    this.tolV = tolV;
    this.tolLat = tolLat ?? 2e-4 * diag + 0.01;   // the exact kernel's display mesh: linear deflection 2e-4 × diagonal
    this.hp = null;
    this.gouge = new Uint8Array(n);
    this.log = [];
  }
  centre(i, j) { return [this.x0 + (i + 0.5) * this.cell, this.y0 + (j + 0.5) * this.cell]; }
  /** The part's top at every cell centre (−Infinity where there is none). */
  partHeights() {
    if (this.hp) return this.hp;
    const hp = new Float64Array(this.nx * this.ny);
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) { const [x, y] = this.centre(i, j); hp[j * this.nx + i] = this.model.heightAt(x, y); }
    return (this.hp = hp);
  }
  /** The part's height at a cell with the lateral tolerance (min over the centre and 8 points tolLat away). */
  erodedHeight(i, j) {
    const [x, y] = this.centre(i, j);
    let m = this.partHeights()[j * this.nx + i];
    for (let k = 0; k < 8 && m > -Infinity; k++) { const a = (k * Math.PI) / 4; m = Math.min(m, this.model.heightAt(x + this.tolLat * Math.cos(a), y + this.tolLat * Math.sin(a))); }
    return m;
  }
  /** Highest stock within radius r of (x, y) (the stock top outside the grid). */
  maxIn(x, y, r) {
    const i0 = Math.max(0, Math.floor((x - r - this.x0) / this.cell)), i1 = Math.min(this.nx - 1, Math.floor((x + r - this.x0) / this.cell));
    const j0 = Math.max(0, Math.floor((y - r - this.y0) / this.cell)), j1 = Math.min(this.ny - 1, Math.floor((y + r - this.y0) / this.cell));
    let m = -Infinity;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = this.centre(i, j);
      if (Math.hypot(c[0] - x, c[1] - y) <= r + this.cell * 0.71) m = Math.max(m, this.z[j * this.nx + i]);
    }
    return m;
  }
  /** Lower the cells under one flat XY track (a prim) at height z. → cells lowered by more than tolV */
  stamp(prim, z, prof) {
    const R = prof.R, b = O.boxOf(prim);
    const i0 = Math.max(0, Math.floor((b[0] - R - this.x0) / this.cell)), i1 = Math.min(this.nx - 1, Math.floor((b[2] + R - this.x0) / this.cell));
    const j0 = Math.max(0, Math.floor((b[1] - R - this.y0) / this.cell)), j1 = Math.min(this.ny - 1, Math.floor((b[3] + R - this.y0) / this.cell));
    let hit = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * this.nx + i;
      if (!this.inStock[k]) continue;
      const zc = z + prof.h(O.distToPrim(this.centre(i, j), prim));
      if (zc < this.z[k]) { if (this.z[k] - (this.lo ? Math.max(zc, this.lo[k]) : zc) > this.tolV) hit++; this.z[k] = zc; }
    }
    return hit;
  }
  /** Sweep one segment ({k, a, b, c?, sw?}). */
  sweep(s, prof) {
    const dz = s.b[2] - s.a[2];
    const flat = Math.abs(dz) < 1e-9;
    const xyLen = s.k === 'arc' ? Math.abs(s.sw) * Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]) : Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    const primOf = (t0, t1) => {
      if (s.k === 'arc') {
        const r = Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]), a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]);
        return O.arc(s.c, r, a0 + s.sw * t0, s.sw * (t1 - t0));
      }
      const p = (t) => [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t];
      return O.line(p(t0), p(t1));
    };
    if (flat) return this.stamp(primOf(0, 1), s.a[2], prof);
    if (xyLen < 1e-9) return this.stamp(O.line([s.a[0], s.a[1]], [s.a[0], s.a[1]]), Math.min(s.a[2], s.b[2]), prof);
    const n = Math.max(1, Math.ceil(Math.abs(dz) / DZ));
    let hit = 0;
    for (let i = 0; i < n; i++) hit += this.stamp(primOf(i / n, (i + 1) / n), Math.min(s.a[2] + (dz * i) / n, s.a[2] + (dz * (i + 1)) / n), prof);
    return hit;
  }
  /** Cut one operation's path; → {removed (mm³), gouges (new gouge cells), rapidCuts, at:[gouge spots]} */
  run(path, start = null, watch = null) {
    if (!path.moves || !path.moves.length) return { removed: 0, gouges: 0, rapidCuts: 0, at: [] };
    const prof = profile(path.tool);
    const before = this.volume();
    let rapidCuts = 0;
    const rapidAt = [];
    const segs = segments([path], start);
    const engrave = path.info?.engraveDepth, was = engrave > 0 || path.breaks ? this.z.slice() : null;   // 0.16 MW.1777, MW.1783
    // 0.15 MW.822: `watch` = {segs, after(seg)}: its own list (it may begin with the move from the operation before, which cuts nothing here)
    const lead = watch ? watch.segs.length - segs.length : 0;
    for (let i = 0; i < lead; i++) watch.after(watch.segs[i]);
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i], hit = this.sweep(s, prof);
      if (s.k === 'rapid' && hit) { rapidCuts++; if (rapidAt.length < 20) rapidAt.push(s.b.slice()); }
      if (watch) watch.after(watch.segs[i + lead]);
    }
    if (was && engrave > 0) this.allowEngraved(was, engrave);
    if (was && path.breaks) this.allowBreaks(was, path.breaks);
    const g = this.findGouges();
    const res = { removed: before - this.volume(), gouges: g.count, at: g.at, rapidCuts, rapidAt, deepest: g.deepest };
    this.log.push({ op: path.op.id, ...res });
    return res;
  }
  /** Stock volume (above the stock bottom). */
  volume() {
    let v = 0;
    for (let k = 0; k < this.z.length; k++) { const f = this.lo ? this.lo[k] : this.bottom; if (this.inStock[k] && this.z[k] > f) v += this.z[k] - f; }
    return v * this.cell * this.cell;
  }
  /** 0.16 MW.1777: an engraving goes into the face on purpose. The cells it lowered, no deeper than it was asked to go below the part, are
   *  not gouges, now or after a later operation. A cell deeper than that (a line that runs over something higher) still is one. */
  allowEngraved(was, depth) {
    const hp = this.partHeights(), allow = (this.allow ||= new Float64Array(this.z.length).fill(Infinity));
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) {
      const k = j * this.nx + i;
      if (this.z[k] < was[k] && hp[k] > -Infinity && this.erodedHeight(i, j) - this.z[k] <= depth + this.tolV) allow[k] = this.z[k];
    }
  }
  /** 0.16 MW.1783: an edge break cuts the part on purpose. The cells this operation lowered within a break's reach of its edge, and
   *  no deeper than that break goes, are not gouges. zones = [{a, b (edge points), L (reach), depth}] in machine coordinates. */
  allowBreaks(was, zones) {
    const allow = (this.allow ||= new Float64Array(this.z.length).fill(Infinity)), hp = this.partHeights();
    for (const q of zones) {
      const r = q.L + this.cell + this.tolLat;
      const i0 = Math.max(0, Math.floor((Math.min(q.a[0], q.b[0]) - r - this.x0) / this.cell)), i1 = Math.min(this.nx - 1, Math.floor((Math.max(q.a[0], q.b[0]) + r - this.x0) / this.cell));
      const j0 = Math.max(0, Math.floor((Math.min(q.a[1], q.b[1]) - r - this.y0) / this.cell)), j1 = Math.min(this.ny - 1, Math.floor((Math.max(q.a[1], q.b[1]) + r - this.y0) / this.cell));
      const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], l2 = dx * dx + dy * dy;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * this.nx + i;
        if (!(this.z[k] < was[k]) || !(hp[k] > -Infinity)) continue;
        const [x, y] = this.centre(i, j), u = l2 > 0 ? Math.max(0, Math.min(1, ((x - q.a[0]) * dx + (y - q.a[1]) * dy) / l2)) : 0;
        if (Math.hypot(x - q.a[0] - dx * u, y - q.a[1] - dy * u) > r) continue;
        if (this.erodedHeight(i, j) - this.z[k] <= q.depth + this.tolV + 0.02) allow[k] = Math.min(allow[k], this.z[k]);
      }
    }
  }
  /** Mark new gouge cells → {count (new), at: [[x, y, depth]] up to 50 spots} */
  findGouges() {
    const hp = this.partHeights();
    let count = 0, deepest = 0;
    const at = [];
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) {
      const k = j * this.nx + i;
      if (this.gouge[k] || !(hp[k] > -Infinity) || this.z[k] >= hp[k] - this.tolV) continue;
      if (this.allow && this.z[k] >= this.allow[k] - this.tolV) continue;   // MW.1777: engraved on purpose
      const he = this.erodedHeight(i, j);
      if (!(this.z[k] < he - this.tolV)) continue;
      this.gouge[k] = 1; count++;
      deepest = Math.max(deepest, he - this.z[k]);
      if (at.length < 50) { const c = this.centre(i, j); at.push([c[0], c[1], he - this.z[k]]); }
    }
    return { count, at, deepest };
  }
  /** Summary: remaining stock above the part, deepest gouge, cells, method. */
  report() {
    const hp = this.partHeights();
    let remaining = 0, maxLeft = 0, gouges = 0, deepest = 0;
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) {
      const k = j * this.nx + i;
      if (!this.inStock[k]) continue;
      const floor = hp[k] > -Infinity ? Math.max(hp[k], this.bottom) : this.bottom;
      const left = this.z[k] - floor;
      if (left > this.tolV) { remaining += left; maxLeft = Math.max(maxLeft, left); }
      if (this.gouge[k]) { gouges++; deepest = Math.max(deepest, this.erodedHeight(i, j) - this.z[k]); }
    }
    const a = this.cell * this.cell;
    return { remaining: remaining * a, maxLeft, gouges, deepest, cell: this.cell, nx: this.nx, ny: this.ny, tolV: this.tolV, tolLat: this.tolLat, volume: this.volume() };
  }
  /**
   * 0.14 MW.476: the stock this side left, turned 180 degrees about the line through the stock's middle along `about` ('x' | 'y'), as
   * the stock of the other side. The new grid is the mirror of this one cell for cell, so nothing is re-sampled. `lo` is the new
   * underside (what this side cut, seen from below); the top is still flat.
   */
  turnedSim(model, about) {
    const b = new Sim(model, { cell: this.cell, tolV: this.tolV });
    const s = this.model.stock;
    if (about === 'x') b.y0 = s.min[1] + s.max[1] - (this.y0 + this.ny * this.cell);
    else b.x0 = s.min[0] + s.max[0] - (this.x0 + this.nx * this.cell);
    b.cell = this.cell; b.hp = null;
    b.lo = new Float64Array(b.nx * b.ny);
    for (let j = 0; j < b.ny; j++) for (let i = 0; i < b.nx; i++) {
      const k = j * b.nx + i, m = mirrorCell(this, i, j, about);
      b.inStock[k] = this.inStock[m];
      b.lo[k] = this.inStock[m] ? Math.min(this.top, this.top + this.bottom - Math.max(this.z[m], this.bottom)) : this.top;
      b.z[k] = this.inStock[m] ? this.top : -Infinity;
    }
    return b;
  }
  /** Height of the stock at (x, y) (nearest cell). */
  at(x, y) {
    const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((y - this.y0) / this.cell);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) return -Infinity;
    return this.z[j * this.nx + i];
  }
  /** Stock against the model at every cell: z − the model's top there (or the stock bottom where there is no model). > 0 stock left, < 0 cut into the model. */
  deviation() {
    const hp = this.partHeights(), d = new Float32Array(this.nx * this.ny);
    for (let k = 0; k < d.length; k++) {
      if (!this.inStock[k]) { d[k] = NaN; continue; }
      const floor = hp[k] > -Infinity ? Math.max(hp[k], this.bottom) : this.bottom;
      d[k] = this.z[k] - floor;
    }
    return d;
  }
  /**
   * The colour of a cell for the stock-versus-model view: [r, g, b] 0–1. Cut into the model (below −tolV): red; on the model
   * (within ±tolV): green; stock left on it: yellow (a thin skin) through orange to the colour of uncut stock at `scale` mm
   * or more (default 1 mm).
   */
  colorAt(dev, scale = 1) {
    if (!(dev === dev)) return STOCK_RGB;
    if (dev < -this.tolV) return GOUGE_RGB;
    if (dev <= this.tolV) return ON_RGB;
    const u = Math.min(1, (dev - this.tolV) / scale);
    if (u >= 1) return STOCK_RGB;
    return u < 0.5 ? mix(THIN_RGB, MID_RGB, u * 2) : mix(MID_RGB, STOCK_RGB, (u - 0.5) * 2);
  }
  /** The Z-map as a triangle mesh (work coordinates): tops of the cells joined, for the 3D view. `colors` adds one RGB per vertex (stock against the model). */
  toMesh(step = 1, { colors = false, scale = 1 } = {}) {
    const nx = Math.ceil(this.nx / step) + 1, ny = Math.ceil(this.ny / step) + 1;
    const pos = new Float32Array(nx * ny * 3), idx = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const ci = Math.min(this.nx - 1, i * step), cj = Math.min(this.ny - 1, j * step);
      const k = (j * nx + i) * 3, zz = this.z[cj * this.nx + ci];
      pos[k] = this.x0 + Math.min(this.nx, i * step) * this.cell; pos[k + 1] = this.y0 + Math.min(this.ny, j * step) * this.cell;
      pos[k + 2] = zz > -Infinity ? Math.max(zz, this.bottom) : this.bottom;
    }
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      const cell = this.inStock[Math.min(this.ny - 1, j * step) * this.nx + Math.min(this.nx - 1, i * step)];
      if (cell) idx.push(a, b, d, a, d, c);
    }
    const out = { positions: pos, indices: new Uint32Array(idx) };
    if (colors) {
      const dev = this.deviation(), col = new Float32Array(nx * ny * 3);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const ci = Math.min(this.nx - 1, i * step), cj = Math.min(this.ny - 1, j * step);
        const c = this.colorAt(dev[cj * this.nx + ci], scale), k = (j * nx + i) * 3;
        col[k] = c[0]; col[k + 1] = c[1]; col[k + 2] = c[2];
      }
      out.colors = col;
    }
    return out;
  }
}
/** 0.14 MW.476: the cell of a grid that lies where cell (i, j) of its turned grid was. */
const mirrorCell = (sim, i, j, about) => (about === 'x' ? (sim.ny - 1 - j) * sim.nx + i : j * sim.nx + (sim.nx - 1 - i));

/**
 * 0.14 MW.476: the stock cut from both sides, in side A's frame: `a` the simulation of side A, `b` its turnedSim after side B.
 * Each column of material runs from side B's cut up to side A's. → {remaining (mm³ left outside the part), maxLeft, volume,
 * empty (cells cut right through), mesh(step, {colors}) → {positions, indices, colors?}: the top and the underside of what is left}
 */
export function bothSides(a, b, about) {
  const n = a.nx * a.ny, hi = new Float64Array(n), low = new Float64Array(n), full = new Uint8Array(n);
  const devTop = new Float32Array(n), devLow = new Float32Array(n);
  const hpA = a.partHeights(), hpB = b.partHeights(), flip = a.top + a.bottom;
  let remaining = 0, maxLeft = 0, volume = 0, empty = 0;
  for (let j = 0; j < a.ny; j++) for (let i = 0; i < a.nx; i++) {
    const k = j * a.nx + i, m = mirrorCell(a, i, j, about);
    if (!a.inStock[k]) { devTop[k] = devLow[k] = NaN; continue; }
    hi[k] = Math.max(a.z[k], a.bottom);
    low[k] = Math.min(a.top, Math.max(a.bottom, flip - b.z[m]));
    const part = hpA[k] > -Infinity, under = part && hpB[m] > -Infinity ? flip - hpB[m] : low[k];
    devTop[k] = part ? hi[k] - hpA[k] : hi[k] - low[k];
    devLow[k] = part ? under - low[k] : hi[k] - low[k];
    if (hi[k] - low[k] <= a.tolV) { empty++; continue; }
    full[k] = 1;
    volume += hi[k] - low[k];
    const skins = part ? [hi[k] - Math.max(hpA[k], low[k]), Math.min(under, hi[k]) - low[k]] : [hi[k] - low[k]];
    for (const left of skins) if (left > a.tolV) { remaining += left; maxLeft = Math.max(maxLeft, left); }
  }
  const area = a.cell * a.cell;
  const mesh = (step = 1, { colors = false, scale = 1 } = {}) => {
    const nx = Math.ceil(a.nx / step) + 1, ny = Math.ceil(a.ny / step) + 1, nv = nx * ny;
    const pos = new Float32Array(nv * 6), col = colors ? new Float32Array(nv * 6) : null, idx = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = Math.min(a.ny - 1, j * step) * a.nx + Math.min(a.nx - 1, i * step);
      for (let s = 0; s < 2; s++) {
        const k = (s * nv + j * nx + i) * 3;
        pos[k] = a.x0 + Math.min(a.nx, i * step) * a.cell; pos[k + 1] = a.y0 + Math.min(a.ny, j * step) * a.cell;
        pos[k + 2] = a.inStock[c] ? (s ? low[c] : hi[c]) : a.bottom;
        if (col) col.set(a.colorAt(s ? devLow[c] : devTop[c], scale), k);
      }
    }
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      if (!full[Math.min(a.ny - 1, j * step) * a.nx + Math.min(a.nx - 1, i * step)]) continue;
      const p = j * nx + i, q = p + 1, r = p + nx, u = r + 1;
      idx.push(p, q, u, p, u, r, nv + p, nv + u, nv + q, nv + p, nv + r, nv + u);
    }
    return { positions: pos, indices: new Uint32Array(idx), ...(col ? { colors: col } : {}) };
  };
  return { remaining: remaining * area, maxLeft, volume: volume * area, empty, mesh };
}
/** The colours of the stock-versus-model view (the legend in the panel uses the same). */
export const GOUGE_RGB = [0.88, 0.19, 0.16], ON_RGB = [0.2, 0.7, 0.35], THIN_RGB = [0.96, 0.85, 0.25], MID_RGB = [0.92, 0.5, 0.15], STOCK_RGB = [0.62, 0.66, 0.74];

// ---------------------------------------------------------------- 0.16 MW.1757: time with acceleration

/** The direction of travel (unit vector) at the start and end of a segment of length L. */
function tangents(s, L) {
  if (s.k !== 'arc') { const d = [(s.b[0] - s.a[0]) / L, (s.b[1] - s.a[1]) / L, (s.b[2] - s.a[2]) / L]; return [d, d]; }
  const r = Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]), flat = (Math.abs(s.sw) * r) / L, up = (s.b[2] - s.a[2]) / L, way = Math.sign(s.sw) || 1;
  const at = (p) => { const x = p[0] - s.c[0], y = p[1] - s.c[1], n = Math.hypot(x, y) || 1; return [(-way * y * flat) / n, (way * x * flat) / n, up]; };
  return [at(s.a), at(s.b)];
}
/**
 * The fastest a corner is taken (mm/s): a circle that touches both moves and passes `tol` mm inside the corner,
 * run at the acceleration `accel` (mm/s²). Straight on is unlimited, a reversal is a stop.
 */
export function cornerSpeed(into, out, accel, tol) {
  const cos = Math.max(-1, Math.min(1, into[0] * out[0] + into[1] * out[1] + into[2] * out[2]));
  const half = Math.sqrt((1 + cos) / 2);   // cosine of half the turn angle
  if (half > 1 - 1e-12) return Infinity;
  return half < 1e-6 ? 0 : Math.sqrt((accel * tol * half) / (1 - half));
}
/**
 * Seconds for each of a run of moves [{L (mm), v (mm/s), into, out}] that starts and ends at rest: the speed at each
 * joint is held to the corner and to what can be gained or lost over the moves around it, then each move is timed
 * speeding up, running and slowing down.
 */
export function planRun(run, accel, tol) {
  const n = run.length, joint = new Array(n + 1).fill(0);
  for (let i = 1; i < n; i++) joint[i] = Math.min(run[i - 1].v, run[i].v, cornerSpeed(run[i - 1].out, run[i].into, accel, tol));
  for (let i = n - 1; i > 0; i--) joint[i] = Math.min(joint[i], Math.sqrt(joint[i + 1] ** 2 + 2 * accel * run[i].L));
  for (let i = 1; i < n; i++) joint[i] = Math.min(joint[i], Math.sqrt(joint[i - 1] ** 2 + 2 * accel * run[i - 1].L));
  return run.map((m, i) => {
    const v0 = joint[i], v1 = joint[i + 1], top = Math.min(m.v, Math.sqrt((2 * accel * m.L + v0 * v0 + v1 * v1) / 2));
    const cruise = Math.max(0, m.L - (2 * top * top - v0 * v0 - v1 * v1) / (2 * accel));
    return (2 * top - v0 - v1) / accel + cruise / top;
  });
}
/** The acceleration and corner tolerance a setup plans with, or null when either is left empty. */
export const planLimits = (machine) => (machine?.accel > 0 && machine?.cornerTol > 0 ? { accel: machine.accel, tol: machine.cornerTol } : null);

/** Minutes of feed and of rapid moves of one path, planned with the limits. Moves fed by the spindle keep their plain time. */
function plannedMinutes(ph, segs, rapid, lim) {
  let feed = 0, rap = 0, run = [], kinds = [];
  const flush = () => {
    if (run.length) planRun(run, lim.accel, lim.tol).forEach((s, i) => { if (kinds[i]) rap += s / 60; else feed += s / 60; });
    run = []; kinds = [];
  };
  for (const s of segs) {
    if (s.halt) flush();
    const L = segLength(s), isRapid = s.k === 'rapid';
    if (!(L > 1e-9)) continue;
    if (!isRapid && (ph.kind === 'lathe' || s.tap || s.was === 'thread')) { flush(); feed += plainMinutes(ph, s, L); continue; }
    let v = (isRapid ? rapid : s.f) / 60;
    if (s.k === 'arc') v = Math.min(v, Math.sqrt(lim.accel * Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1])));
    const [into, out] = tangents(s, L);
    run.push({ L, v, into, out }); kinds.push(isRapid);
    if (s.was === 'probe') flush();   // a probe stops at the touch
  }
  flush();
  return { feed, rap };
}
const plainMinutes = (ph, s, L) => (ph.kind === 'lathe' ? L / (s.f * Math.max(1, latheRpm(ph.speeds, Math.abs(s.a[0]) + Math.abs(s.b[0])))) : L / s.f);   // lathe: mm/rev × rpm at the mean diameter

/**
 * Machining time of a program: feed moves at their feed, rapids at the setup's rapid rate, tool changes.
 * With setup.machine.accel and .cornerTol both set, the moves are planned with speeding up and slowing down, and
 * `plain` holds the seconds without it (`plain` is absent otherwise, and every number is then as it always was).
 */
export function cycleTime(program, setup) {
  const rapid = setup.machine.rapid, tc = setup.machine.toolChange;
  const lim = planLimits(setup.machine);
  let feed = 0, rap = 0, changes = 0, prevTool = null, plain = 0;
  const perOp = {};
  for (const ph of program.paths) {
    if (!ph.moves || !ph.moves.length) continue;
    if (ph.tool && ph.tool.id !== prevTool) { if (prevTool !== null) changes++; prevTool = ph.tool.id; }
    let f = 0, r = 0;
    const segs = segments([ph]);
    for (const s of segs) {
      const L = segLength(s);
      if (s.k === 'rapid') r += L / rapid;
      else f += plainMinutes(ph, s, L);
    }
    let dwell = 0;
    for (const m of ph.moves) if (m.k === 'cycle' && m.dwell > 0) dwell += (m.dwell * m.holes.length) / 60;   // 0.15 MW.742
    f += dwell;
    if (lim) { plain += f + r; const p = plannedMinutes(ph, segs, rapid, lim); f = p.feed + dwell; r = p.rap; }
    perOp[ph.op.id] = (perOp[ph.op.id] || 0) + (f + r) * 60;   // 0.15 MW.727: an operation may have a section per place
    feed += f; rap += r;
  }
  return { seconds: (feed + rap) * 60 + changes * tc, feed: feed * 60, rapid: rap * 60, toolChanges: changes, perOp, rapidRate: rapid, toolChangeTime: tc,
    ...(lim ? { plain: plain * 60 + changes * tc, accel: lim.accel, cornerTol: lim.tol } : {}) };
}
