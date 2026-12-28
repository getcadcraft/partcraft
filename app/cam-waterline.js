/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-waterline.js — 3D finishing of steep walls at constant heights (DOM-free). MW.1769.
 *
 *   levelOutlines(dropper, grid, z, {tol}) → [{pts: [[x, y] …], closed}]   where the tool tip's lowest height equals z
 *   outlineGrid(dropper, model, cell)      → the tip heights on the grid, worked out once for every level
 *   opWaterline(op, ctx, P)                  (registered in cam-paths.js)
 *
 * Method. Dropper.tip(x, y) (cam-finish.js) is the lowest height the tool tip may have over a point. A level outline is its
 * border between "above z" and "at or below z": marching squares over a grid no coarser than a quarter of the tool radius, each
 * crossing moved along its cell edge by halving on the tip height itself (which also works across the jump at an upright wall),
 * then each chord refined until it follows the border within the tolerance. Every point is taken on the low side, so the tool at
 * height z does not cut into the part. Loops are directed with the higher side on their left while they are built.
 * A wall is a run of loops, one per height, followed from its top to its bottom. Between heights: a step (lead out, lift, lead
 * in) or a ramp: the height falls by one step per turn while the point moves from this height's loop to the next one's.
 */
import { Dropper, finishHeights } from './cam-finish.js';
import * as O from './cam-offset.js';
import { t } from './i18n.js';

const hyp = Math.hypot, DEG = Math.PI / 180;
const epsOf = (tol) => Math.max(1e-4, tol / 4);

/** The tip heights at the nodes of a grid over the model (the tool's centre stays within the model's box). */
export function outlineGrid(dr, model, cell = dr.R / 4, progress = null) {
  const b = model.box, w = b.max[0] - b.min[0], h = b.max[1] - b.min[1];
  let c = Math.max(0.02, cell);
  while ((w / c + 1) * (h / c + 1) > 1e6) c *= 1.25;
  const nx = Math.max(1, Math.ceil(w / c - 1e-9)), ny = Math.max(1, Math.ceil(h / c - 1e-9));
  // the outer nodes sit a hair inside the box so that a point on the model's rim still finds the surface under it
  const e = Math.min(1e-6, w / 4, h / 4);
  const X = Float64Array.from({ length: nx + 1 }, (_, i) => b.min[0] + e + ((w - 2 * e) * i) / nx);
  const Y = Float64Array.from({ length: ny + 1 }, (_, j) => b.min[1] + e + ((h - 2 * e) * j) / ny);
  const Z = new Float64Array((nx + 1) * (ny + 1));
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) Z[j * (nx + 1) + i] = dr.tip(X[i], Y[j]);
    if (progress && !(j % 8)) progress(j / (ny + 1));
  }
  return { nx, ny, X, Y, Z, c: Math.max(w / nx, h / ny) };
}

/** Halve a → b (a at or below the level, b above it) until they are within `near`; → the low-side point. */
function bisect(high, a, b, near) {
  let lo = a, hi = b;
  for (let k = 0; k < 30 && hyp(hi[0] - lo[0], hi[1] - lo[1]) > near; k++) {
    const m = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
    if (high(m)) hi = m; else lo = m;
  }
  return lo;
}

/** The outlines at height z: directed with the higher side on the left, closed or ending at the grid's edge. */
export function levelOutlines(dr, grid, z, { tol = 0.01 } = {}) {
  const { nx, ny, X, Y, Z } = grid, W = nx + 1, eps = epsOf(tol), lim = z + eps;
  const high = (p) => dr.tip(p[0], p[1]) > lim;
  const next = new Map(), into = new Set(), at = new Map();
  const node = (i, j) => Z[j * W + i] > lim;
  const cross = (key, i0, j0, i1, j1) => {
    if (at.has(key)) return;
    const a = [X[i0], Y[j0]], b = [X[i1], Y[j1]];
    at.set(key, node(i0, j0) ? bisect(high, b, a, tol / 8) : bisect(high, a, b, tol / 8));
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = [node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)];
    if (v[0] === v[1] && v[1] === v[2] && v[2] === v[3]) continue;
    const keys = [2 * (j * W + i), 2 * (j * W + i + 1) + 1, 2 * ((j + 1) * W + i), 2 * (j * W + i) + 1];
    const ends = [[i, j, i + 1, j], [i + 1, j, i + 1, j + 1], [i, j + 1, i + 1, j + 1], [i, j, i, j + 1]];
    // round the cell counter-clockwise: each crossing either leaves the high side or enters it
    const xs = [];
    for (let e = 0; e < 4; e++) if (v[e] !== v[(e + 1) % 4]) { cross(keys[e], ...ends[e]); xs.push({ key: keys[e], leave: v[e] }); }
    const centreHigh = xs.length === 4 && high([(X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2]);
    xs.forEach((x, k) => {
      if (!x.leave) return;
      const to = xs[(k + (xs.length === 4 && !centreHigh ? xs.length - 1 : 1)) % xs.length];
      next.set(x.key, to.key); into.add(to.key);
    });
  }
  const chains = [], done = new Set();
  const walk = (start) => {
    const keys = [];
    let k = start;
    while (k !== undefined && !done.has(k)) { done.add(k); keys.push(k); k = next.get(k); }
    return { keys, closed: k === start };
  };
  for (const k of next.keys()) if (!into.has(k)) chains.push(walk(k));
  for (const k of next.keys()) if (!done.has(k)) chains.push(walk(k));
  const out = [];
  for (const ch of chains) {
    let pts = ch.keys.map((k) => at.get(k)).filter((p, i, a) => !i || hyp(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > tol / 8);
    if (ch.closed && pts.length > 1 && hyp(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) <= tol / 8) pts.pop();
    if (pts.length < 2 || (ch.closed && pts.length < 3)) continue;
    pts = refine(high, pts, ch.closed, tol);
    if (lengthOf(pts, ch.closed) < grid.c / 2) continue;
    out.push({ pts, closed: ch.closed });
  }
  return out;
}

/** Put points on chords that stray from the outline: round a corner a chord would cut into the part or leave it standing. */
function refine(high, pts, closed, tol) {
  const out = [];
  const rec = (a, b, depth) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = hyp(dx, dy);
    if (depth >= 8 || L <= 2 * tol) return;
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = [-dy / L, dx / L];
    const above = high(m), s = above ? -L / 2 : L / 2, far = [m[0] + n[0] * s, m[1] + n[1] * s];
    if (high(far) === above) return;
    const p = above ? bisect(high, far, m, tol / 8) : bisect(high, m, far, tol / 8);
    if (hyp(p[0] - m[0], p[1] - m[1]) <= tol / 2) return;
    rec(a, p, depth + 1); out.push(p); rec(p, b, depth + 1);
  };
  const n = closed ? pts.length : pts.length - 1;
  for (let k = 0; k < n; k++) { out.push(pts[k]); rec(pts[k], pts[(k + 1) % pts.length], 0); }
  if (!closed) out.push(pts[pts.length - 1]);
  return out;
}

const lengthOf = (pts, closed) => pts.reduce((s, p, i) => (i ? s + hyp(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : closed ? hyp(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) : 0), 0);
const distSeg = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const u = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return hyp(p[0] - a[0] - dx * u, p[1] - a[1] - dy * u);
};

/** Drop points within eps of the chord (Douglas–Peucker), open lines and closed loops. */
function thin(pts, closed, eps) {
  if (pts.length < 4) return pts;
  if (closed) {
    let far = 0, d = 0;
    pts.forEach((p, i) => { const q = hyp(p[0] - pts[0][0], p[1] - pts[0][1]); if (q > d) { d = q; far = i; } });
    return [...thin(pts.slice(0, far + 1), false, eps).slice(0, -1), ...thin([...pts.slice(far), pts[0]], false, eps).slice(0, -1)];
  }
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const todo = [[0, pts.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop();
    let best = eps, at = -1;
    for (let k = a + 1; k < b; k++) { const d = distSeg(pts[k], pts[a], pts[b]); if (d > best) { best = d; at = k; } }
    if (at >= 0) { keep[at] = 1; todo.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Only the pieces of a loop where the tip's own surface is at least `limit` degrees from level (0 = all of it). */
function steepPieces(dr, loop, limit, tol, cell) {
  if (!(limit > 0)) return [loop];
  const { pts, closed } = loop, n = pts.length, d = Math.min(cell / 2, Math.max(0.03, 3 * tol)), min = Math.tan(Math.min(limit, 89.9) * DEG) - 1e-3;
  const steep = pts.map((p, i) => {
    const a = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const L = hyp(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
    const up = dr.tip(p[0] + nx * d, p[1] + ny * d), down = dr.tip(p[0] - nx * d, p[1] - ny * d);
    return (up - down) / (2 * d) >= min;
  });
  // one odd point among steep ones (a sharp corner, where no single direction is square to the outline) does not break the loop
  const keep = steep.map((s, i) => s || ((closed || (i > 0 && i < n - 1)) && steep[(i + n - 1) % n] && steep[(i + 1) % n]));
  if (keep.every(Boolean)) return [loop];
  const start = closed ? keep.indexOf(false) : 0, out = [];
  let run = [];
  const end = () => { if (run.length > 1 && lengthOf(run, false) >= cell / 2) out.push({ pts: run, closed: false }); run = []; };
  for (let k = 0; k < n; k++) { const i = (start + k) % n; if (keep[i]) run.push(pts[i]); else end(); }
  end();
  return out;
}

// ---------------------------------------------------------------- walls

const areaSign = (pts) => Math.sign(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0));
/** Up to 48 points spread evenly along a loop. */
function samples(loop) {
  const at = arcParam(loop.pts, loop.closed), n = 48;
  return Array.from({ length: n }, (_, k) => at.point((k + 0.5) / n));
}
function distTo(p, loop) {
  const { pts, closed } = loop;
  let best = Infinity;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) best = Math.min(best, distSeg(p, pts[i], pts[(i + 1) % pts.length]));
  return best;
}

/**
 * Which loops of one height go on as which of the next: every sample point of a loop goes to the nearest loop of the other
 * height that turns the same way; a pair is related when a fifth of either one's points chose the other. → [{up, down}] groups
 */
export function relate(upper, lower, reach) {
  const pairs = new Set();
  const vote = (from, to, key) => from.forEach((a, i) => {
    const count = new Map();
    for (const p of samples(a)) {
      let best = reach, pick = -1;
      to.forEach((b, j) => {
        if (a.closed && b.closed && a.sense !== b.sense) return;
        const d = distTo(p, b);
        if (d <= best) { best = d; pick = j; }
      });
      if (pick >= 0) count.set(pick, (count.get(pick) || 0) + 1);
    }
    for (const [j, c] of count) if (c >= 48 / 5) pairs.add(key(i, j));
  });
  vote(upper, lower, (i, j) => i + ',' + j);
  vote(lower, upper, (j, i) => i + ',' + j);
  const groups = [];
  for (const s of pairs) {
    const [i, j] = s.split(',').map(Number);
    const hit = groups.filter((g) => g.up.has(i) || g.down.has(j));
    const g = { up: new Set([i]), down: new Set([j]) };
    for (const h of hit) { h.up.forEach((v) => g.up.add(v)); h.down.forEach((v) => g.down.add(v)); groups.splice(groups.indexOf(h), 1); }
    groups.push(g);
  }
  return groups.map((g) => ({ up: [...g.up], down: [...g.down] }));
}

/** A loop by the share of the way round: point(u), and the shares of its own points. */
function arcParam(pts, closed, from = 0) {
  const n = pts.length, list = closed ? Array.from({ length: n + 1 }, (_, k) => pts[(from + k) % n]) : pts;
  const s = [0];
  for (let i = 1; i < list.length; i++) s.push(s[i - 1] + hyp(list[i][0] - list[i - 1][0], list[i][1] - list[i - 1][1]));
  const L = s[s.length - 1] || 1;
  return {
    length: L,
    shares: s.map((v) => v / L),
    point(u) {
      const want = Math.max(0, Math.min(1, u)) * L;
      let lo = 0, hi = s.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= want) lo = m; else hi = m; }
      const q = (want - s[lo]) / (s[hi] - s[lo] || 1);
      return [list[lo][0] + (list[hi][0] - list[lo][0]) * q, list[lo][1] + (list[hi][1] - list[lo][1]) * q];
    },
  };
}

/** The heights cut, top down: every step, and every flat floor of the model so that each wall ends on its floor. */
export function cutHeights(model, top, bottom, step, leave = 0) {
  const floors = new Map();
  const P = model.mesh.positions, I = model.mesh.indices;
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
    if (Math.abs(P[a + 2] - P[b + 2]) > 1e-4 || Math.abs(P[a + 2] - P[c + 2]) > 1e-4) continue;
    const area = ((P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1])) / 2;
    if (!(area > 0)) continue;   // facing up only
    const key = Math.round(P[a + 2] * 1e3), f = floors.get(key) || { z: P[a + 2], area: 0 };
    f.area += area; floors.set(key, f);
  }
  const stops = [...floors.values()].filter((f) => f.area >= 1).sort((a, b) => b.area - a.area).slice(0, 200)
    .map((f) => f.z + leave).filter((z) => z < top - 1e-3 && z > bottom + 1e-3).sort((a, b) => b - a);
  const out = [];
  let from = top;
  for (const to of [...stops, bottom]) {
    if (!(from > to + 1e-9)) continue;
    const n = Math.max(1, Math.ceil((from - to) / step - 1e-9));
    for (let i = 1; i <= n; i++) out.push(i === n ? to : from - ((from - to) * i) / n);
    from = to;
    if (out.length > 2000) break;
  }
  return out;
}

// ---------------------------------------------------------------- the operation

export function opWaterline(op, ctx, P) {
  const { model, tool, sp } = ctx;
  const p = op.params, tol = p.tolerance, eps = epsOf(tol);
  ctx.h = finishHeights(op, ctx);
  const dr = new Dropper(model, tool, { leave: p.leave, whole: true });
  const top = p.top ?? model.box.max[2] + p.leave;
  const bottom = p.bottom === null ? model.box.min[2] : p.bottom;
  const heights = top > bottom + 1e-9 ? cutHeights(model, top, bottom, p.stepdown, p.leave) : [];
  const say = (f) => ctx.progress?.(f);
  if (!heights.length) { ctx.warn(t('mfg.waterline.nothing')); return; }
  const grid = outlineGrid(dr, model, dr.R / 4, (f) => say(0.4 * f));
  const levels = heights.map((z, k) => {
    say(0.4 + (0.5 * k) / heights.length);
    const loops = [];
    for (const l of levelOutlines(dr, grid, z, { tol })) for (const q of steepPieces(dr, l, p.slopeLimit, tol, grid.c)) {
      let pts = thin(q.pts, q.closed, tol / 4);
      if (p.climb) pts = pts.slice().reverse();   // climb: the higher side (the material) on the right
      if (pts.length >= (q.closed ? 3 : 2)) loops.push({ pts, closed: q.closed, sense: q.closed ? areaSign(pts) : 0, z, parents: [], child: null, ramp: false });
    }
    return loops;
  });
  // walls: a loop goes on into the next height's loop when exactly one goes into exactly one
  const reach = Math.max(2 * grid.c, Math.min(4 * dr.R, p.stepdown / Math.tan(Math.max(20, p.slopeLimit) * DEG) + 2 * grid.c));
  let fallbacks = 0;
  for (let k = 0; k + 1 < levels.length; k++) {
    for (const g of relate(levels[k], levels[k + 1], reach)) {
      const ups = g.up.map((i) => levels[k][i]), downs = g.down.map((j) => levels[k + 1][j]);
      const single = ups.length === 1 && downs.length === 1;
      if (single) { ups[0].child = downs[0]; downs[0].continues = true; }
      for (const d of downs) d.parents.push(...ups);
      const ramp = p.between === 'ramp' && single && ups[0].closed && downs[0].closed;
      if (ramp) ups[0].ramp = true;
      else if (p.between === 'ramp') fallbacks++;
    }
  }
  const walls = [];
  for (const loops of levels) for (const l of loops) {
    if (l.continues) continue;
    const w = { loops: [], done: false };
    for (let q = l; q; q = q.child) { q.wall = w; w.loops.push(q); }
    walls.push(w);
  }
  if (!walls.length) { ctx.warn(t('mfg.waterline.nothing')); return; }

  const job = { dr, ctx, P, p, tool, sp, eps, grid, lead: p.lead * tool.d, deep: false };
  let cut = 0;
  const ready = (w) => w.loops.every((l) => l.parents.every((q) => q.wall === w || q.wall.done));
  while (cut < walls.length) {
    // the nearest wall whose walls above are all done
    let best = null, bd = Infinity;
    for (const w of walls) {
      if (w.done || !ready(w)) continue;
      const d = P.pos ? Math.min(...w.loops[0].pts.map((q) => hyp(q[0] - P.pos[0], q[1] - P.pos[1]))) - 1e-6 * w.loops[0].z : -w.loops[0].z;
      if (d < bd) { bd = d; best = w; }
    }
    best ||= walls.find((w) => !w.done);
    cutWall(job, best.loops);
    best.done = true;
    cut++;
    say(0.9 + (0.1 * cut) / walls.length);
  }
  if (P.pos) P.rapidZ(ctx.h.clearance);
  if (job.deep) ctx.warn(t('mfg.finish.rough_first'));
  if (fallbacks) ctx.warn(t('mfg.waterline.fallback', { n: fallbacks }));
  Object.assign(ctx.info, { levels: heights.length, walls: walls.length, loops: levels.reduce((s, l) => s + l.length, 0), fallbacks });
}

/** Left of the direction of travel is the air when climb milling, right of it when conventional. */
const airNormal = (d, climb) => (climb ? [-d[1], d[0]] : [d[1], -d[0]]);
const unit = (a, b) => { const L = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };

/** The quarter arc onto (or off) a point going in direction d, on the air side; null where the part is in its way. */
function leadArc(job, at, d, z, out) {
  const { dr, p, eps } = job;
  const n = airNormal(d, p.climb), side = Math.sign(d[0] * n[1] - d[1] * n[0]);
  for (let r = job.lead; r >= 0.05; r /= 2) {
    const c = [at[0] + n[0] * r, at[1] + n[1] * r];
    const a0 = out ? Math.atan2(-n[1], -n[0]) : Math.atan2(-d[1], -d[0]);
    const arc = O.arc(c, r, a0, (side * Math.PI) / 2);
    let clear = true;
    for (let k = 0; clear && k <= 8; k++) { const q = O.pointAt(arc, k / 8); clear = !(dr.tip(q[0], q[1]) > z + eps); }
    if (clear) return arc;
  }
  return null;
}

/** Where to start a closed loop: of a dozen places round it, the nearest one that has room for the lead arc. → {i, arc} */
function startOf(job, loop, z) {
  const { pts } = loop, n = pts.length, { P } = job;
  // the middles of the longer runs first: a lead arc has room there and leaves no mark on a corner
  const len = (i) => hyp(pts[(i + 1) % n][0] - pts[i][0], pts[(i + 1) % n][1] - pts[i][1]);
  const near = (i) => (P.pos ? hyp(pts[i][0] - P.pos[0], pts[i][1] - P.pos[1]) : 0);
  const idx = Array.from({ length: n }, (_, i) => i);
  const cand = [...new Set([...idx.slice().sort((a, b) => len(b) - len(a)).slice(0, 6), ...idx.filter((i) => !(i % Math.max(1, Math.floor(n / 12))))])].sort((a, b) => near(a) - near(b));
  if (!(job.lead > 0)) return { i: cand[0], arc: null };
  for (const i of cand) {
    const arc = leadArc(job, pts[i], unit(pts[i], pts[(i + 1) % n]), z, false);
    if (arc) return { i, arc };
  }
  return { i: cand[0], arc: null };
}

/** Lift, go over and come down at the start of the lead (or of the run). */
function enter(job, at, arc, z) {
  const { P, ctx, sp } = job, h = ctx.h, s = arc ? arc.s : at;
  if (P.pos) { P.rapidZ(h.retract); P.rapid(s[0], s[1], h.retract); } else { P.rapid(s[0], s[1], h.clearance); P.rapidZ(h.retract); }
  P.feed(s[0], s[1], z, sp.plunge);
  if (arc) P.prim(arc, z, z, sp.feed);
}

function feedPoint(job, x, y, z) {
  const { P, sp, ctx, tool } = job;
  P.feed(x, y, z, sp.feed);
  if (!job.deep && ctx.stockAt(x, y, tool.d / 4) - z > tool.d * 0.5) job.deep = true;
}

function cutWall(job, loops) {
  let k = 0;
  while (k < loops.length) {
    const first = loops[k];
    if (!first.closed) { cutOpen(job, first); k++; continue; }
    let { i, arc } = startOf(job, first, first.z);
    const pts = first.pts, n = pts.length, from = pts[i];
    enter(job, from, arc, first.z);
    for (let j = 1; j <= n; j++) { const q = pts[(i + j) % n]; feedPoint(job, q[0], q[1], first.z); }
    // ramp: one step down per turn, then a flat turn at the last height
    let loop = first;
    while (loop.ramp) {
      const nx = loop.child, a = arcParam(loop.pts, true, i);
      let j = 0, d = Infinity;
      const here = loop.pts[i];
      nx.pts.forEach((q, m) => { const e = hyp(q[0] - here[0], q[1] - here[1]); if (e < d) { d = e; j = m; } });
      rampTurn(job, a, arcParam(nx.pts, true, j), loop.z, nx.z);
      loop = nx; i = j; k++;
    }
    if (loop !== first) for (let j = 1; j <= loop.pts.length; j++) { const q = loop.pts[(i + j) % loop.pts.length]; feedPoint(job, q[0], q[1], loop.z); }
    const at = loop.pts[i];
    const off = job.lead > 0 ? leadArc(job, at, unit(at, loop.pts[(i + 1) % loop.pts.length]), loop.z, true) : null;
    if (off) job.P.prim(off, loop.z, loop.z, job.sp.feed);
    k++;
  }
}

/** One turn from the loop at z0 to the loop at z1: each point on the blend of the two at the same share of the way round. */
function rampTurn(job, a, b, z0, z1) {
  const { dr, p, eps, grid } = job;
  const len = Math.max(8, Math.ceil(Math.max(a.length, b.length) / grid.c));
  const all = [...a.shares, ...b.shares, ...Array.from({ length: len }, (_, k) => (k + 1) / len)].sort((x, y) => x - y);
  const at = (u) => { const A = a.point(u), B = b.point(u); return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u]; };
  let last = 0;
  for (const u of all) {
    if (u - last < 1e-9 && u < 1) continue;
    let q = at(u);
    const z = z0 + (z1 - z0) * u;
    let tip = dr.tip(q[0], q[1]);
    if (tip > z + eps) {   // a hair inside an upright wall the tip height jumps to its top: step out to the air side first
      const n = airNormal(unit(at(Math.max(0, u - 1e-3)), at(Math.min(1, u + 1e-3))), p.climb);
      for (const s of [p.tolerance / 2, p.tolerance, 2 * p.tolerance]) {
        const r = [q[0] + n[0] * s, q[1] + n[1] * s], h = dr.tip(r[0], r[1]);
        if (h <= z + eps) { q = r; tip = h; break; }
      }
    }
    feedPoint(job, q[0], q[1], Math.max(z, tip));
    last = u;
  }
}

function cutOpen(job, loop) {
  const { pts, z } = loop;
  const on = job.lead > 0 ? leadArc(job, pts[0], unit(pts[0], pts[1]), z, false) : null;
  enter(job, pts[0], on, z);
  for (const q of pts.slice(1)) feedPoint(job, q[0], q[1], z);
  const e = pts[pts.length - 1];
  const off = job.lead > 0 ? leadArc(job, e, unit(pts[pts.length - 2], e), z, true) : null;
  if (off) job.P.prim(off, z, z, job.sp.feed);
}
