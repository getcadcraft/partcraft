/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-2d.js — Manufacture straight from a drawing (0.14 MW.275; DOM-free). A sketch, drawn or opened from a DXF, becomes
 * closed shapes the 2D toolpaths can cut with no solid, plus the two path helpers this brought: the back-and-forth pocket's
 * scan lines and the clipping that leaves a detail bit only what the main bit could not reach.
 *
 *   loopsOf(sketch) → { loops: [{ id, prims (counter-clockwise, cam-offset prims), area, parent (id | null), depth, box }],
 *                       open (curves in open chains, not in `loops`), branched (curves in closed chains that fork, left out),
 *                       chains: [{ id, prims, open: true, box, group (the text's id, for a single-line stroke) }] }   0.16 MW.1777
 *     `chains` are the open curves (a path per run between ends and forks) and the strokes of single-line texts: they have no area,
 *     so only Contour, On the line, takes them.
 *     Lines, arcs and circles stay exact (so G-code keeps G2 / G3); splines, ellipses and conics are flattened to FLAT_TOL;
 *     the letters of a sketch text are the straight pieces they already are. Construction geometry is not a shape.
 *     `parent` is the smallest shape around a shape; depth 0 = in no other.
 *   placeLoop(prims, map) → the prims in another plane frame ({o, u, v}: p' = o + u·x + v·y)
 *   sheetOf(sketches, wanted) → { axes: {x, y, z}, min, max } the box of every shape, for a job with no solid
 *   scanRows(region, step, deg) / zigzag(rows, canLink) → back-and-forth passes inside `region` (the tool centre's own area)
 *   beyond(passes, core, reach) → the parts of `passes` farther than `reach` from the main bit's pass `core`
 *
 * Shapes are expected not to cross one another; two that do are each taken as drawn.
 */
import * as O from './cam-offset.js';
import { pointXY, arcAngles, curveBS, splineCurve, extent } from './sketch.js';
import * as SP from './sketch-spline.js';
import { allTextLoops, allTextStrokes } from './sketch-text.js';

export const FLAT_TOL = 0.005;     // mm: how far a flattened spline or ellipse may be from the curve
export const REST_EPS = 0.005;     // mm: material the main bit left that is thinner than this is not worth a detail pass
export const MAX_LOOPS = 5000;

const idRank = (id) => { const n = /\d+/.exec(String(id)); return n ? Number(n[0]) : 0; };

export function loopsOf(sk, tol = FLAT_TOL) {
  const join = Math.max(O.JOIN, 1e-6 * Math.max(1, extent(sk)));
  const closed = [];   // { id, prims }
  const segs = [];     // { id, s, e, prims }
  const polyline = (id, pts, isClosed) => {
    const prims = [];
    for (let i = 0; i + 1 < pts.length; i++) if (O.dist(pts[i], pts[i + 1]) > 1e-9) prims.push(O.line(pts[i], pts[i + 1]));
    if (!prims.length) return;
    if (isClosed || O.dist(pts[0], pts[pts.length - 1]) <= join) {
      const last = prims[prims.length - 1];
      if (O.dist(last.e, prims[0].s) > 1e-9) prims.push(O.line(last.e, prims[0].s)); else prims[prims.length - 1] = O.line(last.s, prims[0].s);
      if (prims.length >= 3) closed.push({ id, prims });
    } else segs.push({ id, s: prims[0].s, e: prims[prims.length - 1].e, prims });
  };
  for (const e of sk.entities) {
    if (e.construction) continue;
    if (e.type === 'circle') { if (e.r > join) closed.push({ id: e.id, prims: [O.circle(pointXY(sk, e.c), e.r)] }); }
    else if (e.type === 'line') {
      const a = pointXY(sk, e.p1), b = pointXY(sk, e.p2);
      if (O.dist(a, b) > join) segs.push({ id: e.id, s: a, e: b, prims: [O.line(a, b)] });
    } else if (e.type === 'arc') {
      const { c, r, a0, sweep } = arcAngles(sk, e);
      if (!(r > join)) continue;
      const s = pointXY(sk, e.s), end = pointXY(sk, e.e);
      segs.push({ id: e.id, s, e: end, prims: [O.arc(c, r, a0, sweep, s, end)] });
    } else if (e.type === 'spline' || e.type === 'ellipse' || e.type === 'conic') {
      let bs;
      try { bs = e.type === 'spline' ? splineCurve(sk, e) : curveBS(sk, e); } catch { continue; }
      polyline(e.id, SP.tessellateTol(bs, tol), !!(e.closed || bs.closed));
    }
  }
  for (const tl of allTextLoops(sk)) polyline(`${tl.id}.${tl.n}`, tl.loop, true);

  // ends within `join` of each other are one node (a grid of cells keeps thousands of curves quick)
  const nodes = [], cells = new Map(), g = join * 4;
  const nodeOf = (p) => {
    const i = Math.floor(p[0] / g), j = Math.floor(p[1] / g);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const k of cells.get(a + ',' + b) || []) if (O.dist(nodes[k].p, p) <= join * 2) return k;
    nodes.push({ p, segs: [] });
    const key = i + ',' + j;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(nodes.length - 1);
    return nodes.length - 1;
  };
  for (const s of segs) { s.n0 = nodeOf(s.s); s.n1 = nodeOf(s.e); nodes[s.n0].segs.push(s); nodes[s.n1].segs.push(s); }
  const gone = new Set();
  const degree = (n) => nodes[n].segs.reduce((k, s) => k + (gone.has(s) ? 0 : (s.n0 === n) + (s.n1 === n)), 0);
  let open = 0, branched = 0;
  const loose = nodes.map((_, i) => i).filter((i) => degree(i) === 1);
  while (loose.length) {
    const n = loose.pop();
    const s = nodes[n].segs.find((x) => !gone.has(x));
    if (!s || degree(n) !== 1) continue;
    gone.add(s); open++;
    const other = s.n0 === n ? s.n1 : s.n0;
    if (degree(other) === 1) loose.push(other);
  }
  const used = new Set();
  for (const s0 of segs) {
    if (used.has(s0) || gone.has(s0)) continue;
    // the whole connected chain first: one that forks anywhere is left out whole
    const comp = [], todo = [s0];
    let fork = false;
    used.add(s0);
    while (todo.length) {
      const s = todo.pop();
      comp.push(s);
      for (const n of [s.n0, s.n1]) {
        if (degree(n) > 2) fork = true;
        for (const q of nodes[n].segs) if (!used.has(q) && !gone.has(q)) { used.add(q); todo.push(q); }
      }
    }
    if (fork) { branched += comp.length; continue; }
    const left = new Set(comp), prims = [];
    let s = s0, from = s0.n0;
    while (s) {
      left.delete(s);
      const fwd = s.n0 === from, to = fwd ? s.n1 : s.n0;
      prims.push(...(fwd ? s.prims : O.reverseLoop(s.prims)));
      from = to;
      s = nodes[to].segs.find((q) => left.has(q)) || null;
    }
    // make the joints exact: each curve starts where the one before it ends
    for (let k = 0; k < prims.length; k++) {
      const p = prims[k], j = (k + 1) % prims.length, q = prims[j];
      if (p.e !== q.s) prims[j] = q.k === 'L' ? O.line(p.e, q.e) : O.arc(q.c, q.r, q.a0, q.sw, p.e, q === p ? p.e : q.e);
    }
    closed.push({ id: comp.map((x) => x.id).sort((a, b) => idRank(a) - idRank(b) || (a < b ? -1 : 1))[0], prims });
  }

  const chains = openChains(nodes, segs.filter((s) => gone.has(s)));
  const polyOf = (pts) => { const prims = []; for (let i = 0; i + 1 < pts.length; i++) if (O.dist(pts[i], pts[i + 1]) > 1e-9) prims.push(O.line(pts[i], pts[i + 1])); return prims; };
  for (const ts of allTextStrokes(sk)) {   // 0.16 MW.1777
    const prims = polyOf(ts.line);
    if (prims.length) chains.push({ id: `${ts.id}.${ts.n}`, prims, group: ts.id });
  }
  const loops = closed.slice(0, MAX_LOOPS).map((l) => {
    const a = O.loopArea(l.prims);
    return { id: l.id, prims: a < 0 ? O.reverseLoop(l.prims) : l.prims, area: Math.abs(a), parent: null, depth: 0, box: O.boxOfLoops([l.prims]) };
  }).filter((l) => l.area > 1e-8).sort((a, b) => b.area - a.area || idRank(a.id) - idRank(b.id));
  // nesting: largest first, so a shape's parent is the last (smallest) earlier shape that holds a point of it
  loops.forEach((l, i) => {
    const q = O.pointAt(l.prims[0], 0.5);
    for (let j = i - 1; j >= 0; j--) {
      const m = loops[j];
      if (q[0] < m.box[0] || q[0] > m.box[2] || q[1] < m.box[1] || q[1] > m.box[3] || !(m.area > l.area)) continue;
      if (O.inside([m.prims], q)) { l.parent = m.id; l.depth = m.depth + 1; break; }
    }
  });
  return { loops, open, branched, chains: chains.slice(0, MAX_LOOPS).map((c) => ({ ...c, open: true, box: O.boxOfLoops([c.prims]) })) };
}

/** 0.16 MW.1777: the curves of open chains as paths: each runs from an end or a fork to the next one. */
function openChains(nodes, list) {
  const at = new Map();
  for (const s of list) for (const n of [s.n0, s.n1]) { if (!at.has(n)) at.set(n, []); at.get(n).push(s); }
  const used = new Set(), out = [];
  const walk = (s0, from0) => {
    const prims = [], ids = [];
    let s = s0, from = from0;
    while (s && !used.has(s)) {
      used.add(s);
      const fwd = s.n0 === from, to = fwd ? s.n1 : s.n0;
      prims.push(...(fwd ? s.prims : O.reverseLoop(s.prims))); ids.push(s.id);
      from = to;
      const next = at.get(to);
      s = next.length === 2 ? next.find((q) => !used.has(q)) || null : null;
    }
    // each curve starts where the one before it ends
    for (let k = 1; k < prims.length; k++) {
      const p = prims[k - 1], q = prims[k];
      if (p.e !== q.s) prims[k] = q.k === 'L' ? O.line(p.e, q.e) : O.arc(q.c, q.r, q.a0, q.sw, p.e, q.e);
    }
    out.push({ id: ids.sort((a, b) => idRank(a) - idRank(b) || (a < b ? -1 : 1))[0], prims });
  };
  for (const [n, ss] of at) if (ss.length !== 2) for (const s of ss) if (!used.has(s)) walk(s, n);
  for (const s of list) if (!used.has(s)) walk(s, s.n0);
  return out;
}

/** Prims moved into another plane frame: p' = o + u·x + v·y (u, v unit and square; a mirrored frame turns arcs over). */
export function placeLoop(prims, { o, u, v }) {
  const M = (p) => [o[0] + u[0] * p[0] + v[0] * p[1], o[1] + u[1] * p[0] + v[1] * p[1]];
  const turn = u[0] * v[1] - u[1] * v[0] < 0 ? -1 : 1;
  return prims.map((p) => {
    if (p.k === 'L') return O.line(M(p.s), M(p.e));
    const c = M(p.c), s = M(p.s), e = M(p.e);
    return O.arc(c, p.r, Math.atan2(s[1] - c[1], s[0] - c[0]), p.sw * turn, s, e);
  });
}

const d3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The box of a job with no solid: X and Y as the first drawing's plane has them, Z its normal. → null when no drawing has a
 * closed shape. `sketches` = [{id, sketch, frame: {o, x, y, n}}]; drawings in planes square to the first one count.
 */
export function sheetOf(sketches) {
  let axes = null;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const s of sketches || []) {
    // 0.16 MW.1777: single-line words count; a stray line beside closed shapes does not, as before (it would grow the stock),
    // and a drawing of lines only is a job of its own
    const found = loopsOf(s.sketch), words = found.chains.filter((c) => c.group);
    const loops = found.loops.length || words.length ? [...found.loops, ...words] : found.chains;
    if (!loops.length) continue;
    const f = s.frame;
    if (!axes) axes = { x: f.x.slice(), y: f.y.slice(), z: f.n.slice() };
    if (Math.abs(Math.abs(d3(f.n, axes.z)) - 1) > 1e-9) continue;
    const o = [d3(f.o, axes.x), d3(f.o, axes.y)], u = [d3(f.x, axes.x), d3(f.x, axes.y)], v = [d3(f.y, axes.x), d3(f.y, axes.y)];
    for (const l of loops) {
      const b = O.boxOfLoops([placeLoop(l.prims, { o, u, v })]);
      min[0] = Math.min(min[0], b[0]); min[1] = Math.min(min[1], b[1]); max[0] = Math.max(max[0], b[2]); max[1] = Math.max(max[1], b[3]);
    }
    const z = d3(f.o, axes.z);
    min[2] = Math.min(min[2], z); max[2] = Math.max(max[2], z);
  }
  return axes && min[0] <= max[0] ? { axes, min, max } : null;
}

// ---------------------------------------------------------------- back and forth

/**
 * Scan lines at `deg` degrees across a region (loops oriented region-on-left, arcs exact), no more than `step` apart and
 * strictly between its two sides (the pass round the walls covers those). → rows of [a, b] pieces, a → b along the angle.
 */
export function scanRows(region, step, deg) {
  const a = (deg * Math.PI) / 180, u = [Math.cos(a), Math.sin(a)], v = [-Math.sin(a), Math.cos(a)];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const l of region) for (const p of l) for (const q of O.samplePrim(p, 1e-4)) {
    const s = q[0] * u[0] + q[1] * u[1], t = q[0] * v[0] + q[1] * v[1];
    u0 = Math.min(u0, s); u1 = Math.max(u1, s); v0 = Math.min(v0, t); v1 = Math.max(v1, t);
  }
  if (!(v1 > v0)) return [];
  const n = Math.max(1, Math.ceil((v1 - v0) / step - 1e-9));
  const rows = [];
  for (let i = 1; i < n; i++) {
    const t = v0 + ((v1 - v0) * i) / n;
    const at = (s) => [u[0] * s + v[0] * t, u[1] * s + v[1] * t];
    const scan = O.line(at(u0 - 1), at(u1 + 1));
    const cuts = [];
    for (const l of region) for (const p of l) for (const x of O.intersect(scan, p)) cuts.push(x.ta);
    cuts.sort((x, y) => x - y);
    const row = [];
    let prev = null;
    for (const c of cuts) {
      if (prev !== null && c - prev < 1e-10) continue;
      if (prev !== null) {
        const m = O.pointAt(scan, (prev + c) / 2);
        if (O.inside(region, m)) {
          const from = O.pointAt(scan, prev), to = O.pointAt(scan, c);
          if (row.length && O.dist(row[row.length - 1][1], from) < 1e-7) row[row.length - 1][1] = to;
          else if (O.dist(from, to) > 1e-6) row.push([from, to]);
        }
      }
      prev = c;
    }
    rows.push(row);
  }
  return rows;
}

/** Link scan pieces alternately into runs the tool can cut without lifting. canLink(a, b): may it move straight from a to b? */
export function zigzag(rows, canLink) {
  const done = rows.map((r) => r.map(() => false));
  const runs = [];
  for (let i = 0; i < rows.length; i++) for (let k = 0; k < rows[i].length; k++) {
    if (done[i][k]) continue;
    done[i][k] = true;
    let dir = 1;
    const run = [rows[i][k].slice()];
    for (let j = i + 1; j < rows.length; j++) {
      const end = run[run.length - 1][1];
      let best = -1, bd = Infinity;
      rows[j].forEach((seg, m) => {
        if (done[j][m]) return;
        const start = dir > 0 ? seg[1] : seg[0], d = O.dist(end, start);
        if (d < bd && canLink(end, start)) { bd = d; best = m; }
      });
      if (best < 0) break;
      done[j][best] = true;
      dir = -dir;
      run.push(dir > 0 ? rows[j][best].slice() : [rows[j][best][1], rows[j][best][0]]);
    }
    runs.push(run);
  }
  return runs;
}

// ---------------------------------------------------------------- the detail bit

/**
 * The parts of the closed `passes` (detail bit) whose distance from the main bit's pass `core` is more than `reach`
 * (main radius − detail radius): nearer than that, the main bit has been. An empty core means the main bit fitted nowhere.
 * `keep(point)` may refuse more. → [{ prims, closed }] in the passes' own direction.
 */
export function beyond(passes, core, reach, keep = null) {
  const far = reach + REST_EPS;
  const level = core.length ? [...O.offsetRegion(core, -far), ...O.offsetRegion(core, far)].flat() : [];
  const wanted = (m) => (!core.length || O.distToLoops(m, core, far) > far - 1e-6) && (!keep || keep(m));
  return clipLoops(passes, level, wanted);
}

/** Loops (or, with closed false, open runs) cut where they meet `cutters`, keeping the pieces whose middle passes `wanted`. */
export function clipLoops(loops, cutters, wanted, closed = true) {
  const out = [];
  for (const loop of loops) {
    const pieces = [];
    for (const p of loop) {
      const L = O.lengthOf(p);
      const ts = [];
      for (const c of cutters) for (const x of O.intersect(p, c)) if (x.ta * L > 1e-6 && (1 - x.ta) * L > 1e-6) ts.push(x.ta);
      ts.sort((x, y) => x - y);
      let t0 = 0, s = p.s;
      for (const t of [...ts, 1]) {
        if ((t - t0) * L <= 1e-6 && t !== 1) continue;
        const e = t === 1 ? p.e : O.pointAt(p, t);
        const q = O.subPrim(p, t0, t, s, e);
        pieces.push({ q, in: wanted(O.pointAt(q, 0.5)) });
        t0 = t; s = e;
      }
    }
    if (!pieces.length) continue;
    const cut = closed ? pieces.findIndex((x) => !x.in) : pieces.length - 1;
    if (cut < 0 || (!closed && pieces.every((x) => x.in))) { out.push({ prims: pieces.map((x) => x.q), closed }); continue; }
    let cur = [];
    const flush = () => { if (cur.length && O.loopLength(cur) > 0.05) out.push({ prims: cur, closed: false }); cur = []; };
    for (let i = 1; i <= pieces.length; i++) {
      const x = pieces[(cut + i) % pieces.length];
      if (x.in) cur.push(x.q); else flush();
    }
    flush();
  }
  return out;
}
