/* SPDX-License-Identifier: Apache-2.0 */
/**
 * thin-region.js — offsetting a sketch's outlines (0.14 MW.168; DOM-free).
 *
 *   thinSketch(sk, { t, side }) → { sketch } | { error }
 *     Thin wall: a sketch whose closed loops are the wall made from sk's lines, arcs, circles and curves. The builders of every
 *     kernel take it in place of the drawn sketch. A closed outline: the wall lies between the outline and its offset (side
 *     'in' | 'out'), or half each way ('mid'). An open chain: offset the same way and closed with a flat line at each end;
 *     'in' is the side the chain bends toward (a straight line: the left of the way it was drawn). Curve ids stay where a curve
 *     is kept; the offset copy is `<id>_t` (`<id>_a`, `<id>_b` for 'mid'), the end lines `<id>_c0`, `<id>_c1`.
 *
 *   Taper (taper-mesh.js) uses chainsOf, offsetChain, chainPoints and the checks below.
 *
 * A "segment" is one curve in the direction the chain is walked: { id, type: 'line'|'arc'|'circle'|'spline', a, b, c?, r?, ccw?,
 * bs? }. A positive offset distance is to the left of that direction. All arithmetic is 64-bit.
 */
import { pointXY, arcAngles, splineCurve, extent } from './sketch.js';
import * as SP from './sketch-spline.js';
import { allTextLoops } from './sketch-text.js';
import { intersect } from './sketch-intersect.js';
import { t as tr } from './i18n.js';

const TAU = 2 * Math.PI, wrap = (x) => x - TAU * Math.floor(x / TAU);
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

/** The offset cannot be made: why = 'fold' (it folds over itself or a loop vanishes) | 'spline_corner' | 'join' (a moved edge no longer meets one that stays). */
export class OffsetRefuse extends Error { constructor(why) { super('offset: ' + why); this.why = why; } }   // i18n-ignore: callers word `why`
const refuse = (why = 'fold') => { throw new OffsetRefuse(why); };

// ---------------------------------------------------------------- segments

const reverseSeg = (s) => (s.type === 'circle' ? { ...s, ccw: !s.ccw } : { ...s, a: s.b, b: s.a, ...(s.type === 'arc' ? { ccw: !s.ccw } : {}), ...(s.bs ? { bs: SP.reverse(s.bs) } : {}) });
export const reverseChain = (chain) => ({ closed: chain.closed, segs: chain.segs.slice().reverse().map(reverseSeg) });

/** The sketch's non-construction curves as chains walked end to end: [{ closed, segs }] or { error }. `text`: include letters. */
export function chainsOf(sk, { text = true } = {}) {
  const tol = 1e-6 * Math.max(1, extent(sk));
  const chains = [], open = [];
  try {
    for (const e of sk.entities) {
      if (e.construction || e.type === 'point') continue;
      if (e.type === 'circle') {
        if (!(e.r > tol)) return { error: tr('model.sketch.circle_no_size') };
        chains.push({ closed: true, segs: [{ id: e.id, type: 'circle', c: pointXY(sk, e.c), r: e.r, ccw: true }] });
      } else if (e.type === 'line') {
        const a = pointXY(sk, e.p1), b = pointXY(sk, e.p2);
        if (dist(a, b) <= tol) return { error: tr('model.sketch.line_no_length') };
        open.push({ id: e.id, type: 'line', a, b });
      } else if (e.type === 'arc') {
        const { c, r, a0, sweep } = arcAngles(sk, e);
        const at = (x) => [c[0] + r * Math.cos(x), c[1] + r * Math.sin(x)];
        open.push({ id: e.id, type: 'arc', a: at(a0), b: at(a0 + sweep), c, r, ccw: true });
      } else if (e.type === 'spline' || e.type === 'ellipse' || e.type === 'conic') {
        const bs = splineCurve(sk, e), pts = SP.tessellate(bs, 4);
        const seg = { id: e.id, type: 'spline', bs, a: pts[0], b: pts[pts.length - 1] };
        if (e.closed || bs.closed || (e.type === 'ellipse' && !e.s)) chains.push({ closed: true, segs: [{ ...seg, loop: true }] });
        else open.push(seg);
      }
    }
  } catch (err) { return { error: err.message }; }
  if (text) {
    for (const tl of allTextLoops(sk)) {
      const L = tl.loop, ls = [];
      for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; if (dist(a, b) > tol) ls.push({ id: `${tl.id}.${tl.n}.${i}`, type: 'line', a, b }); }
      if (ls.length >= 3) chains.push({ closed: true, segs: ls });
    }
  }
  const nodes = [];
  const nodeOf = (p) => {
    for (let i = 0; i < nodes.length; i++) if (dist(nodes[i].p, p) <= tol * 10) return i;
    nodes.push({ p, ends: [] });
    return nodes.length - 1;
  };
  for (const s of open) { s.n0 = nodeOf(s.a); s.n1 = nodeOf(s.b); nodes[s.n0].ends.push(s); nodes[s.n1].ends.push(s); }
  for (const n of nodes) if (n.ends.length > 2) return { error: tr('model.sketch.profile_branches', { x: +n.p[0].toFixed(3), y: +n.p[1].toFixed(3) }) };
  const used = new Set();
  const walk = (s0, from0) => {
    const segs = [];
    let s = s0, from = from0;
    while (s && !used.has(s)) {
      used.add(s);
      const fwd = s.n0 === from, to = fwd ? s.n1 : s.n0;
      const seg = fwd ? { ...s } : reverseSeg(s);
      seg.a = nodes[from].p; seg.b = nodes[to].p;   // both ends exactly on the shared node
      delete seg.n0; delete seg.n1;
      segs.push(seg);
      s = nodes[to].ends.find((q) => q !== s && !used.has(q));
      from = to;
    }
    return { closed: from === from0, segs };
  };
  // open chains first, each from a loose end (the one whose curve was drawn first), then the closed ones
  for (const s of open) {
    if (used.has(s)) continue;
    if (nodes[s.n0].ends.length === 1) chains.push(walk(s, s.n0));
    else if (nodes[s.n1].ends.length === 1) chains.push(walk(s, s.n1));
  }
  for (const s of open) if (!used.has(s)) chains.push(walk(s, s.n0));
  return chains;
}

// ---------------------------------------------------------------- points

/** How many chords a segment is drawn with at `segFull` chords per full circle. */
export function chords(s, segFull) {
  if (s.type === 'line') return 1;
  if (s.type === 'circle') return segFull;
  if (s.type === 'arc') return Math.max(1, Math.ceil(arcSweep(s) / TAU * segFull - 1e-9));
  return Math.max(4, Math.ceil(segFull / 8));   // per knot span
}
function arcSweep(s) {
  const a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]), a1 = Math.atan2(s.b[1] - s.c[1], s.b[0] - s.c[0]);
  return wrap(s.ccw ? a1 - a0 : a0 - a1) || TAU;
}
/** The points of a segment without its last one, `n` chords (a spline: per knot span). */
function segPoints(s, n) {
  if (s.type === 'line') return [s.a];
  if (s.type === 'poly') return s.pts.slice(0, -1);
  if (s.type === 'spline') return SP.tessellate(s.bs || fitCurve(s), n).slice(0, -1);
  const sg = s.ccw ? 1 : -1;
  const a0 = s.type === 'circle' ? 0 : Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]);
  const sweep = s.type === 'circle' ? TAU : arcSweep(s);
  return Array.from({ length: n }, (_, i) => { const x = a0 + sg * sweep * i / n; return [s.c[0] + s.r * Math.cos(x), s.c[1] + s.r * Math.sin(x)]; });
}
const fitCurve = (s) => SP.interpFit(s.Q, { closed: !!s.closed, a0: Number.isFinite(s.a0) ? s.a0 : null, a1: Number.isFinite(s.a1) ? s.a1 : null });
/** A chain as points; `counts` (one per segment) keeps two offsets of one chain point for point. An open chain keeps its last point. */
export function chainPoints(chain, counts) {
  const out = [];
  chain.segs.forEach((s, i) => out.push(...segPoints(s, counts[i])));
  if (!chain.closed) out.push(chain.segs[chain.segs.length - 1].b);
  return out;
}
export const chordsOf = (chain, segFull) => chain.segs.map((s) => chords(s, segFull));
export function signedArea(poly) {
  let s = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  return s / 2;
}
export function pointIn(poly, p) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

// ---------------------------------------------------------------- offset

/** Unit direction of travel at the start (end = false) or end of a segment. */
function tangent(s, end) {
  if (s.type === 'line') { const l = dist(s.a, s.b); return [(s.b[0] - s.a[0]) / l, (s.b[1] - s.a[1]) / l]; }
  if (s.type === 'arc' || s.type === 'circle') {
    const p = end ? s.b : s.a, sg = s.ccw ? 1 : -1;
    return [-sg * (p[1] - s.c[1]) / s.r, sg * (p[0] - s.c[0]) / s.r];
  }
  const sp = SP.spans(s.bs), u = end ? sp[sp.length - 1][1] : sp[0][0], d = SP.derivsAt(s.bs, u, 1)[1], l = Math.hypot(d[0], d[1]) || 1;
  return [d[0] / l, d[1] / l];
}
/** Does every corner of the chain offset along straight lines (line meets line, or the two pieces are tangent)? */
export function straightCorners(chain) {
  const n = chain.segs.length;
  for (let i = 0; i < (chain.closed ? n : n - 1); i++) {
    const A = chain.segs[i], B = chain.segs[(i + 1) % n];
    if (n === 1 && (A.type === 'circle' || A.type === 'spline')) return true;
    if (A.type === 'line' && B.type === 'line') continue;
    const u = tangent(A, true), v = tangent(B, false);
    if (Math.abs(u[0] * v[1] - u[1] * v[0]) > 1e-7 || u[0] * v[0] + u[1] * v[1] < 0) return false;
  }
  return true;
}

const SPLINE_TOL = 1e-4;   // mm, the same as the sketch's Offset tool asks of its fitted spline
/** One spline segment offset: `points` (a polyline from its exact normals, for taper) or fitted (a spline, for Thin wall). */
function offsetSpline(s, d, points) {
  if (points) {
    const out = [];
    const sp = SP.spans(s.bs);
    const put = (u) => { const [p, v] = SP.derivsAt(s.bs, u, 1), l = Math.hypot(v[0], v[1]); if (!(l > 0)) refuse(); out.push([p[0] - d * v[1] / l, p[1] + d * v[0] / l]); };
    for (const [u0, u1] of sp) for (let i = 0; i < points; i++) put(u0 + (u1 - u0) * i / points);
    put(sp[sp.length - 1][1]);
    return { id: s.id, type: 'poly', pts: out, a: out[0], b: out[out.length - 1] };
  }
  const f = SP.offsetFit(s.bs, d, SPLINE_TOL);
  // a closed curve's fit points go in once (the sketch's own closed spline joins the last back to the first)
  const n = f.Q.length, Q = s.loop && dist(f.Q[0], f.Q[n - 1]) <= 1e-9 * Math.max(1, Math.abs(f.Q[0][0]), Math.abs(f.Q[0][1])) ? f.Q.slice(0, -1) : f.Q;
  return { id: s.id, type: 'spline', Q, ...(s.loop ? { closed: true } : { a0: f.a0, a1: f.a1 }), a: Q[0], b: s.loop ? Q[0] : Q[Q.length - 1] };
}

/**
 * The chain offset by d to its left, corners carried on to meet (mitred). `splinePoints`: chords per knot span (spline pieces
 * come back as polylines). Throws OffsetRefuse. → { closed, segs } with the same number of segments in the same order.
 */
export function offsetChain(chain, d, { splinePoints = 0, moves = null } = {}) {
  const size = Math.max(1, ...chain.segs.flatMap((s) => (s.c ? [s.r] : [dist(s.a, s.b)])));
  const tol = 1e-7 * size;
  const all = d;
  const out = chain.segs.map((s) => {
    const d = !moves || moves(s.id) ? all : 0;   // taper on picked edges: the others stay where they are
    if (s.type === 'line') {
      const l = dist(s.a, s.b), n = [-(s.b[1] - s.a[1]) / l, (s.b[0] - s.a[0]) / l];
      return { id: s.id, type: 'line', a: [s.a[0] + d * n[0], s.a[1] + d * n[1]], b: [s.b[0] + d * n[0], s.b[1] + d * n[1]] };
    }
    if (s.type === 'circle' || s.type === 'arc') {
      const r = s.ccw ? s.r - d : s.r + d;
      if (!(r > tol)) refuse();
      if (s.type === 'circle') return { id: s.id, type: 'circle', c: s.c, r, ccw: s.ccw };
      const to = (p) => [s.c[0] + (p[0] - s.c[0]) * r / s.r, s.c[1] + (p[1] - s.c[1]) * r / s.r];
      return { id: s.id, type: 'arc', c: s.c, r, ccw: s.ccw, a: to(s.a), b: to(s.b) };
    }
    return offsetSpline(s, d, splinePoints);
  });
  const n = out.length;
  const lone = n === 1 && (chain.segs[0].type === 'circle' || (chain.segs[0].type === 'spline' && chain.closed));
  const full = (x) => (x.type === 'line' ? { kind: 'line', a: x.a, b: x.b } : { kind: 'circle', c: x.c, r: x.r });
  if (!lone) {
    for (let i = 0; i < (chain.closed ? n : n - 1); i++) {
      const A = out[i], B = out[(i + 1) % n];
      const gap = dist(A.b, B.a), curved = (x) => x.type === 'spline' || x.type === 'poly';
      if (gap <= (curved(A) || curved(B) ? 1e-3 * Math.max(1, Math.abs(d)) : tol)) { B.a = A.b; if (B.type === 'poly') B.pts[0] = A.b; if (B.Q) B.Q[0] = A.b; continue; }
      if (curved(A) || curved(B)) refuse('spline_corner');
      const mid = [(A.b[0] + B.a[0]) / 2, (A.b[1] + B.a[1]) / 2];
      const xs = intersect(full(A), full(B), { infA: true, infB: true });
      if (!xs.length) refuse(moves && !!moves(A.id) !== !!moves(B.id) ? 'join' : 'fold');
      const X = xs.reduce((m, x) => (dist(x.p, mid) < dist(m.p, mid) ? x : m)).p;
      A.b = X; B.a = X;
    }
  }
  // no piece turned inside out
  out.forEach((x, i) => {
    const s = chain.segs[i];
    if (x.type === 'line' && !((x.b[0] - x.a[0]) * (s.b[0] - s.a[0]) + (x.b[1] - x.a[1]) * (s.b[1] - s.a[1]) > 0)) refuse();
    if (x.type === 'arc') { const sw = arcSweep(x); if (Math.abs(sw - arcSweep(s)) > Math.PI || sw < 1e-9) refuse(); }
  });
  return { closed: chain.closed, segs: out };
}

// ---------------------------------------------------------------- checks

/** Distance from p to the segment a-b. */
function toSegment(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const u = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
}
/** Do two of the closed polylines' edges cross or touch (edges that share a corner excepted)? */
export function polysTouch(polys) {
  const E = [];
  let size = 1;
  polys.forEach((P, k) => P.forEach((a, i) => {
    const b = P[(i + 1) % P.length];
    size = Math.max(size, Math.abs(a[0]), Math.abs(a[1]));
    E.push({ a, b, k, i, n: P.length, lo: Math.min(a[0], b[0]), hi: Math.max(a[0], b[0]), yl: Math.min(a[1], b[1]), yh: Math.max(a[1], b[1]) });
  }));
  const eps = 1e-9 * size;
  E.sort((x, y) => x.lo - y.lo);
  const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  for (let m = 0; m < E.length; m++) {
    const x = E[m];
    for (let q = m + 1; q < E.length && E[q].lo <= x.hi + eps; q++) {
      const y = E[q];
      if (y.yl > x.yh + eps || y.yh < x.yl - eps) continue;
      if (x.k === y.k) { const gap = Math.abs(x.i - y.i); if (gap === 1 || gap === x.n - 1 || gap === 0) continue; }
      if (side(x.a, x.b, y.a) * side(x.a, x.b, y.b) < 0 && side(y.a, y.b, x.a) * side(y.a, y.b, x.b) < 0) return true;
      if (toSegment(y.a, x.a, x.b) <= eps || toSegment(y.b, x.a, x.b) <= eps || toSegment(x.a, y.a, y.b) <= eps || toSegment(x.b, y.a, y.b) <= eps) return true;
    }
  }
  return false;
}
/** Every point of an offset by d lies at least |d| from the chain it came from; a fold brings one closer. */
export function offsetHolds(chain, points, d, segFull) {
  const fine = chain.segs.map((s) => (s.type === 'line' ? 1 : 4 * chords(s, segFull)));
  const base = chainPoints(chain, fine);
  const edges = chain.closed ? base.length : base.length - 1;
  let slack = 1e-7 * Math.max(1, Math.abs(d), ...base.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1]))));
  chain.segs.forEach((s, i) => { if (s.c) slack = Math.max(slack, 2 * s.r * (1 - Math.cos(Math.PI * (s.type === 'circle' ? 1 : arcSweep(s) / TAU) / fine[i]))); });
  if (chain.segs.some((s) => s.type === 'spline')) slack = Math.max(slack, 0.02 * Math.abs(d) + 1e-3);
  const need = Math.abs(d) - slack;
  if (!(need > 0)) return true;
  for (const p of points) for (let i = 0; i < edges; i++) if (toSegment(p, base[i], base[(i + 1) % base.length]) < need) return false;
  return true;
}

// ---------------------------------------------------------------- thin wall

const CHECK_SEGS = 64;
/** One chain's wall: [{ closed: true, segs }] (two loops for a closed outline, one for an open chain). */
function wallOf(chain, { t, side }) {
  const counts = chordsOf(chain, CHECK_SEGS);
  const base = chainPoints(chain, counts);
  const area = signedArea(base);
  // "inside": the left of the walk when it runs counter-clockwise (an open chain: closed by its chord; a straight line: the left)
  const size = Math.max(1, ...base.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1]))));
  const left = chain.closed ? (area > 0 ? 1 : -1) : area < -1e-9 * size * size ? -1 : 1;
  const offs = side === 'mid' ? [[left * t / 2, '_a'], [-left * t / 2, '_b']] : [[(side === 'in' ? left : -left) * t, '_t']];
  const sides = offs.map(([d, tag]) => {
    const off = offsetChain(chain, d);
    const pts = chainPoints(off, chordsOf(off, CHECK_SEGS));
    if (chain.closed && Math.sign(signedArea(pts)) !== Math.sign(area)) refuse();
    if (!offsetHolds(chain, pts, d, CHECK_SEGS)) refuse();
    return { closed: off.closed, segs: off.segs.map((s) => ({ ...s, id: s.id + tag })), pts };
  });
  if (side !== 'mid') sides.unshift({ closed: chain.closed, segs: chain.segs.map((s) => ({ ...s, keep: true })), pts: base });
  const [A, B] = sides;
  if (chain.closed) {
    if (polysTouch([A.pts, B.pts])) refuse();
    return [A, B];
  }
  const first = chain.segs[0].id, last = chain.segs[chain.segs.length - 1].id;
  const A0 = A.segs[0].a, A1 = A.segs[A.segs.length - 1].b, B0 = B.segs[0].a, B1 = B.segs[B.segs.length - 1].b;
  const back = reverseChain(B).segs;
  const segs = [...A.segs, { id: last + '_c1', type: 'line', a: A1, b: B1 }, ...back, { id: first + '_c0', type: 'line', a: B0, b: A0 }];
  const pts = [...A.pts, ...B.pts.slice().reverse()];
  if (polysTouch([pts])) refuse();
  return [{ closed: true, segs, pts }];
}

/** The sketch entities of the wall loops: kept curves stay as drawn, new ones get points of their own. */
function build(sk, walls) {
  const kept = new Set(walls.flat().flatMap((l) => l.segs.filter((s) => s.keep).map((s) => s.id)));
  const entities = sk.entities.filter((e) => e.type === 'point' || e.construction || kept.has(e.id));
  let n = 0;
  const point = (p) => { const id = `tp${++n}`; entities.push({ id, type: 'point', x: p[0], y: p[1] }); return id; };
  for (const wall of walls) for (const loop of wall) for (const s of loop.segs) {
    if (s.keep) continue;
    if (s.type === 'line') entities.push({ id: s.id, type: 'line', p1: point(s.a), p2: point(s.b) });
    else if (s.type === 'circle') entities.push({ id: s.id, type: 'circle', c: point(s.c), r: s.r });
    else if (s.type === 'arc') entities.push({ id: s.id, type: 'arc', c: point(s.c), s: point(s.ccw ? s.a : s.b), e: point(s.ccw ? s.b : s.a) });
    else {
      entities.push({ id: s.id, type: 'spline', kind: 'fit', pts: s.Q.map(point), ...(s.closed ? { closed: true } : {}), ...(Number.isFinite(s.a0) ? { a0: s.a0 } : {}), ...(Number.isFinite(s.a1) ? { a1: s.a1 } : {}) });
    }
  }
  return { seq: sk.seq, entities, constraints: [] };
}

export function thinSketch(sk, thin) {
  if (sk.texts?.length) return { error: tr('model.thin.text') };
  const chains = chainsOf(sk, { text: false });
  if (chains.error) return { error: chains.error };
  if (!chains.length) return { sketch: build(sk, []) };   // the builder says there is no profile
  let walls;
  try { walls = chains.map((c) => wallOf(c, thin)); }
  catch (e) {
    if (!(e instanceof OffsetRefuse)) throw e;
    return { error: tr(e.why === 'spline_corner' ? 'model.thin.spline_corner' : 'model.thin.too_thick') };
  }
  // two walls may not run into each other: neither edges that cross, nor one lying in the other's material
  for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) {
    const A = walls[i].map((l) => l.pts), B = walls[j].map((l) => l.pts);
    const inside = (W, p) => W.reduce((c, poly) => c !== pointIn(poly, p), false);
    if (polysTouch([...A, ...B]) || B.some((poly) => inside(A, poly[0])) || A.some((poly) => inside(B, poly[0]))) return { error: tr('model.thin.overlap') };
  }
  return { sketch: build(sk, walls) };
}

/**
 * For the builders: the sketch an extrude or revolve is made from, and the feature as it applies to it (a wall uses every
 * outline, so picked contours do not apply). `fail` is the builder's own way of failing a feature.
 */
export function thinFeature(f, sk, fail) {
  if (!f.thin) return { f, sk };
  const w = thinSketch(sk, f.thin);
  if (w.error) fail(w.error);
  return { f: f.regions ? { ...f, regions: null } : f, sk: w.sketch };
}
