/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outline-svg.js — 0.14 MW.231: a flat outline (a picked face, a sketch, or the part seen from above) for a laser cutter, as SVG
 * or DXF, with optional stencil bridges. DOM-free. Coordinates are mm in the outline's own plane, y up; maths is 64-bit.
 *
 * An outline is { loops: [{ closed, segs }] }. A segment is { k: 'line', a, b } | { k: 'arc', c, r, a0, sweep (radians, > 0 =
 * counter-clockwise) } | { k: 'bez', P: [p0, p1, p2, p3] }. A whole circle is one arc of 2π (written as a circle).
 *
 *   fromLoops(frame, loops, faces) -> outline      a face's polylines; runs on a cylinder square to the plane become true arcs
 *   fromSketch(sk) -> outline                      lines, arcs, circles; splines, conics and ellipses as cubics within 0.01 mm
 *   faceWithMiddles(mesh, groups, i) -> { frame, loops }   the face, and the flat faces of its plane that stand inside its holes
 *   topLoops(M, mesh) -> polylines                 the silhouette and through holes seen from above (+Y), x right, -Z up
 *   withBridges(outline, { count, width } | null) -> { paths: [{ segs, closed, group }], outlines, bridges }
 *   boundsOf(paths) -> { x0, y0, x1, y1 }
 *   svgText(paths, { title }) -> text
 *   dxfParts(paths) -> { segs, bends: [], box }    for export.js dxfFlat
 */
import { pointXY, arcAngles, curveBS } from './sketch.js';
import { allTextLoops, allTextStrokes } from './sketch-text.js';
import { domain, pointAt, derivsAt, spans } from './sketch-spline.js';
import { loopCircles, dropCollinear, faceLoops2D } from './faces.js';
import { BASE_PLANES, dot, toPlane } from './vec.js';
import { inPoly, nestOf } from './cutter.js';

const TAU = 2 * Math.PI;
export const FIT_TOL = 0.01;          // mm: cubics against the curve they stand for
const MAX_ARC_WRITE = 170 * Math.PI / 180;   // a longer arc is written in two: near a half turn, rounded ends move the centre a lot

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const onCircle = (c, r, a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// ---------------------------------------------------------------- segments

function bezAt(P, t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0], a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]];
}
function bezSplit(P, t) {
  const a = lerp(P[0], P[1], t), b = lerp(P[1], P[2], t), c = lerp(P[2], P[3], t), d = lerp(a, b, t), e = lerp(b, c, t), m = lerp(d, e, t);
  return [[P[0], a, d, m], [m, e, c, P[3]]];
}
const BEZ_N = 64;
function bezTable(s) {
  if (!s.tab) {
    const tab = [0]; let prev = s.P[0];
    for (let i = 1; i <= BEZ_N; i++) { const p = bezAt(s.P, i / BEZ_N); tab.push(tab[i - 1] + dist(prev, p)); prev = p; }
    Object.defineProperty(s, 'tab', { value: tab, enumerable: false, configurable: true });
  }
  return s.tab;
}
const segLen = (s) => (s.k === 'line' ? dist(s.a, s.b) : s.k === 'arc' ? s.r * Math.abs(s.sweep) : bezTable(s)[BEZ_N]);
/** The parameter (0..1) at arc length d along a segment. */
function paramAt(s, d) {
  const L = segLen(s);
  if (s.k !== 'bez') return L > 0 ? d / L : 0;
  const tab = bezTable(s);
  let i = 1; while (i < BEZ_N && tab[i] < d) i++;
  const step = tab[i] - tab[i - 1];
  return (i - 1 + (step > 0 ? (d - tab[i - 1]) / step : 0)) / BEZ_N;
}
const lengthAt = (s, t) => {
  if (s.k !== 'bez') return segLen(s) * t;
  const tab = bezTable(s), x = t * BEZ_N, i = Math.min(BEZ_N - 1, Math.floor(x));
  return tab[i] + (tab[i + 1] - tab[i]) * (x - i);
};
const segAt = (s, t) => (s.k === 'line' ? lerp(s.a, s.b, t) : s.k === 'arc' ? onCircle(s.c, s.r, s.a0 + s.sweep * t) : bezAt(s.P, t));
const segStart = (s) => segAt(s, 0), segEnd = (s) => segAt(s, 1);
/** The piece of a segment between parameters t0 < t1. */
function segPart(s, t0, t1) {
  if (s.k === 'line') return { k: 'line', a: lerp(s.a, s.b, t0), b: lerp(s.a, s.b, t1) };
  if (s.k === 'arc') return { k: 'arc', c: s.c, r: s.r, a0: s.a0 + s.sweep * t0, sweep: s.sweep * (t1 - t0) };
  let P = s.P;
  if (t1 < 1) P = bezSplit(P, t1)[0];
  if (t0 > 0) P = bezSplit(P, t0 / t1)[1];
  return { k: 'bez', P };
}
const reversed = (s) => (s.k === 'line' ? { k: 'line', a: s.b, b: s.a } : s.k === 'arc' ? { k: 'arc', c: s.c, r: s.r, a0: s.a0 + s.sweep, sweep: -s.sweep } : { k: 'bez', P: [...s.P].reverse() });
const reversePath = (segs) => segs.map(reversed).reverse();

/** Consecutive pieces of one circle become one arc again (a cut through the circle's own start leaves two). */
function mergeArcs(segs) {
  const out = [];
  for (const s of segs) {
    const p = out[out.length - 1];
    if (p && p.k === 'arc' && s.k === 'arc' && p.r === s.r && p.c === s.c && Math.sign(p.sweep) === Math.sign(s.sweep) && Math.abs(p.sweep + s.sweep) < TAU - 1e-9 && dist(segEnd(p), segStart(s)) < 1e-7) {
      out[out.length - 1] = { ...p, sweep: p.sweep + s.sweep };
    } else out.push(s);
  }
  return out;
}

/** Points along a path (for nesting and rays): arcs at least every 2 degrees, curves in 32 steps. */
export function polyOf(segs) {
  const out = [];
  for (const s of segs) {
    const n = s.k === 'line' ? 1 : s.k === 'arc' ? Math.max(4, Math.ceil(Math.abs(s.sweep) / (Math.PI / 90))) : 32;
    for (let i = 0; i < n; i++) out.push(segAt(s, i / n));
  }
  return out;
}
const areaOf = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

// ---------------------------------------------------------------- sources

/** Join loose segments end to end (tol mm): closed outlines where the ends meet, open paths where they do not. */
export function chain(segs, tol = 1e-6) {
  const left = segs.filter((s) => segLen(s) > tol);
  const loops = [];
  while (left.length) {
    let path = [left.shift()];
    const take = (p) => {
      for (let i = 0; i < left.length; i++) {
        if (dist(segStart(left[i]), p) <= tol) return left.splice(i, 1)[0];
        if (dist(segEnd(left[i]), p) <= tol) return reversed(left.splice(i, 1)[0]);
      }
      return null;
    };
    const closedNow = () => dist(segEnd(path[path.length - 1]), segStart(path[0])) <= tol;
    for (let pass = 0; pass < 2 && !closedNow(); pass++) {
      let s;
      while (!closedNow() && (s = take(segEnd(path[path.length - 1])))) path.push(s);
      if (!closedNow()) path = reversePath(path);   // then grow the other end
    }
    loops.push({ closed: closedNow(), segs: path });
  }
  return loops;
}

const circleSeg = (c, r) => ({ k: 'arc', c: [c[0], c[1]], r, a0: 0, sweep: TAU });
const linesOf = (pts, closed) => pts.slice(closed ? 0 : 1).map((p, i) => ({ k: 'line', a: pts[closed ? (i + pts.length - 1) % pts.length : i], b: p }));

/** One polyline loop of a face as lines and arcs: runs of its points on a cylinder square to the plane are that circle's arc. */
function loopSegs(loop, cyls, tol) {
  const n = loop.length;
  const turnOf = (c, a, b) => { const u = [a[0] - c[0], a[1] - c[1]], v = [b[0] - c[0], b[1] - c[1]]; return Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]); };
  const edge = loop.map((a, i) => {
    const b = loop[(i + 1) % n];
    for (let k = 0; k < cyls.length; k++) {
      const { c, r } = cyls[k];
      if (Math.abs(dist(a, c) - r) > tol || Math.abs(dist(b, c) - r) > tol) continue;
      const d = turnOf(c, a, b);
      if (Math.abs(d) > 0.5 || Math.abs(d) < 1e-9) continue;   // a long chord across the circle is a straight side, not an arc
      return { k, d };
    }
    return null;
  });
  const same = (a, b) => !!a && !!b && a.k === b.k && Math.sign(a.d) === Math.sign(b.d);
  let from = edge.findIndex((e, i) => !same(e, edge[(i + n - 1) % n]));
  if (from < 0) from = 0;
  const runs = [];
  for (let m = 0; m < n; m++) {
    const i = (from + m) % n, e = edge[i], last = runs[runs.length - 1];
    if (last && same(last.e, e)) last.at.push(i); else runs.push({ e, at: [i] });
  }
  // an edge much longer than its neighbours in the run is a flat side of the part
  const parts = [];
  for (const r of runs) {
    if (!r.e) { for (const i of r.at) parts.push({ at: [i], arc: null }); continue; }
    const med = r.at.map((i) => Math.abs(edge[i].d)).sort((a, b) => a - b)[Math.floor((r.at.length - 1) / 2)];
    let cur = [];
    const close = () => { if (cur.length >= 2) parts.push({ at: cur, arc: cyls[r.e.k] }); else for (const i of cur) parts.push({ at: [i], arc: null }); cur = []; };
    for (const i of r.at) {
      if (Math.abs(edge[i].d) > 1.6 * med) { close(); parts.push({ at: [i], arc: null }); } else cur.push(i);
    }
    close();
  }
  const pts = loop.map((p) => p);
  for (const p of parts) if (p.arc) for (const i of [p.at[0], (p.at[p.at.length - 1] + 1) % n]) {
    const { c, r } = p.arc, d = dist(loop[i], c);
    pts[i] = [c[0] + (loop[i][0] - c[0]) * r / d, c[1] + (loop[i][1] - c[1]) * r / d];
  }
  return parts.map((p) => {
    const i = p.at[0], j = (p.at[p.at.length - 1] + 1) % n;
    if (!p.arc) return { k: 'line', a: pts[i], b: pts[j] };
    const { c, r } = p.arc;
    return { k: 'arc', c, r, a0: Math.atan2(loop[i][1] - c[1], loop[i][0] - c[0]), sweep: p.at.reduce((s, x) => s + edge[x].d, 0) };
  });
}

export function fromLoops(frame, loops, faces) {
  const cyls = (faces || []).filter((f) => f && f.type === 'cylinder' && f.axis && f.r > 0 && Math.abs(dot(f.axis.d, frame.n)) > 1 - 1e-9)
    .map((f) => ({ c: toPlane(frame, f.axis.o), r: f.r }));
  const circles = loopCircles(frame, loops, faces);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of loops) for (const [x, y] of l) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const tol = 4e-6 * (loops.length ? Math.hypot(x1 - x0, y1 - y0) : 0) + 1e-6;   // 32-bit mesh positions, as faces.js loopCircles
  return { loops: loops.map((l, i) => ({ closed: true, segs: circles[i] ? [circleSeg(circles[i].c, circles[i].r)] : loopSegs(l, cyls, tol) })) };
}

/**
 * A picked flat face with the middles: a letter cut right through leaves its middle as a face of its own, in the same plane,
 * inside the face's hole (a stencil needs both).
 */
export function faceWithMiddles(mesh, groups, i) {
  const g = groups[i], first = faceLoops2D(mesh, g);
  const loops = [...first.loops];
  const rest = groups.filter((h, k) => k !== i && dot(h.n, g.n) > 1 - 1e-9 && Math.abs(h.d - g.d) <= 1e-5 * (1 + Math.abs(g.d)));
  let holes = loops.slice(1);
  while (holes.length && rest.length) {
    const next = [];
    for (let k = rest.length - 1; k >= 0; k--) {
      const f = faceLoops2D(mesh, rest[k]);
      if (!f.loops.length || !holes.some((h) => inPoly(f.loops[0][0], h))) continue;
      loops.push(...f.loops); next.push(...f.loops.slice(1)); rest.splice(k, 1);
    }
    holes = next;
  }
  return { frame: first.frame, loops };
}

/** A curve in B-spline form as cubic Beziers, each within FIT_TOL of it (checked at the same parameters, so never closer than said). */
export function cubicsOf(curve, tol = FIT_TOL) {
  const out = [];
  const fit = (u0, u1, depth) => {
    const h = u1 - u0, eps = h * 1e-9;
    const [p0, d0] = derivsAt(curve, u0 + eps, 1), [p1, d1] = derivsAt(curve, u1 - eps, 1);
    const a = depth === 0 ? pointAt(curve, u0) : p0, b = pointAt(curve, u1);
    const P = [a, [a[0] + d0[0] * h / 3, a[1] + d0[1] * h / 3], [b[0] - d1[0] * h / 3, b[1] - d1[1] * h / 3], b];
    let bad = !P.every((p) => p.every(Number.isFinite));
    for (let i = 1; i < 12 && !bad; i++) bad = dist(bezAt(P, i / 12), pointAt(curve, u0 + h * i / 12)) > tol;
    if (bad && depth < 14) { const m = u0 + h / 2; fit(u0, m, depth + 1); fit(m, u1, depth + 1); return; }
    out.push({ k: 'bez', P: P.every((p) => p.every(Number.isFinite)) ? P : [a, lerp(a, b, 1 / 3), lerp(a, b, 2 / 3), b] });
  };
  const list = spans(curve), [lo, hi] = domain(curve);
  for (const [u0, u1] of list) fit(Math.max(lo, u0), Math.min(hi, u1), 0);
  for (let i = 1; i < out.length; i++) out[i].P[0] = out[i - 1].P[3];
  return out;
}

/** A sketch's outlines: construction lines and loose points are not for cutting. */
export function fromSketch(sk) {
  const loops = [], loose = [];
  for (const e of sk.entities) {
    if (e.construction) continue;
    if (e.type === 'line') loose.push({ k: 'line', a: pointXY(sk, e.p1), b: pointXY(sk, e.p2) });
    else if (e.type === 'circle') loops.push({ closed: true, segs: [circleSeg(pointXY(sk, e.c), e.r)] });
    else if (e.type === 'arc') { const { c, r, a0, sweep } = arcAngles(sk, e); loose.push({ k: 'arc', c, r, a0, sweep }); }
    else if (e.type === 'spline' || e.type === 'conic' || e.type === 'ellipse') { let c; try { c = curveBS(sk, e); } catch { continue; } loose.push(...cubicsOf(c)); }
  }
  loops.push(...chain(loose, 1e-6));
  for (const t of allTextLoops(sk)) loops.push({ closed: true, segs: linesOf(t.loop, true) });
  for (const t of allTextStrokes(sk)) loops.push({ closed: false, segs: linesOf(t.line, false) });   // 0.16 MW.1777
  return { loops };
}

/**
 * The part seen from above (down -Y, PartCraft's Top plane): the union of every triangle that faces up, as the mesh library's own
 * 2D boolean makes it. That is the silhouette, and what stays empty inside it is what goes right through.
 */
export function topLoops(M, mesh) {
  const { positions: pos, indices: idx } = mesh;
  const fr = BASE_PLANES.top;
  const tris = [];
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => { const v = idx[t + k] * 3; return toPlane(fr, [pos[v], pos[v + 1], pos[v + 2]]); });
    const twice = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    const long = Math.max(dist(a, b), dist(b, c), dist(c, a));
    if (twice > long * 1e-6) tris.push([a, b, c]);   // up-facing and not a wall seen edge-on
  }
  if (!tris.length) return [];
  const made = [];
  try {
    const raw = new M.CrossSection(tris, 'Positive'); made.push(raw);
    const cs = raw.simplify(1e-5); made.push(cs);
    return cs.toPolygons().map((l) => dropCollinear(l.map((p) => [p[0], p[1]]), 1e-5)).filter((l) => l.length >= 3 && Math.abs(areaOf(l)) > 1e-4);
  } finally { for (const m of made) m.delete(); }
}

// ---------------------------------------------------------------- stencil bridges

export class BridgeError extends Error {
  constructor(width, at) { super('bridge'); this.code = 'bridge'; this.width = width; this.at = at; }
}

/** A closed counter-clockwise outline measured by its arc length. */
function measured(segs) {
  const at = [0];
  for (const s of segs) at.push(at[at.length - 1] + segLen(s));
  return { segs, at, per: at[segs.length], poly: polyOf(segs) };
}
const locate = (L, s) => {
  const r = ((s % L.per) + L.per) % L.per;
  let i = 0; while (i < L.segs.length - 1 && L.at[i + 1] < r) i++;
  return { i, t: paramAt(L.segs[i], r - L.at[i]) };
};
/** The point at arc length s with the outward unit normal there (as the cookie cutter's placement takes it). */
function placeAt(L, s) {
  const { i, t } = locate(L, s), g = L.segs[i];
  const a = segAt(g, Math.max(0, t - 1e-6)), b = segAt(g, Math.min(1, t + 1e-6)), l = dist(a, b) || 1;
  return { p: segAt(g, t), n: [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] };
}
function rayHit(p, n, poly) {
  let best = null;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ex = b[0] - a[0], ey = b[1] - a[1], den = n[0] * ey - n[1] * ex;
    if (Math.abs(den) < 1e-14) continue;
    const wx = a[0] - p[0], wy = a[1] - p[1], s = (wx * ey - wy * ex) / den, u = (wx * n[1] - wy * n[0]) / den;
    if (s > 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 && (best === null || s < best)) best = s;
  }
  return best;
}
/** Where the line q + n·λ meets an outline: [{ lambda, s (arc length), p }]. */
function lineHits(L, q, n) {
  const u = [-n[1], n[0]], hu = q[0] * u[0] + q[1] * u[1];
  const hits = [];
  const add = (i, t) => {
    if (!(t >= -1e-9 && t <= 1 + 1e-9)) return;
    const c = Math.min(1, Math.max(0, t)), p = segAt(L.segs[i], c);
    hits.push({ lambda: (p[0] - q[0]) * n[0] + (p[1] - q[1]) * n[1], s: L.at[i] + lengthAt(L.segs[i], c), p });
  };
  L.segs.forEach((g, i) => {
    const f = (p) => p[0] * u[0] + p[1] * u[1] - hu;
    if (g.k === 'line') { const a = f(g.a), b = f(g.b); if (Math.abs(a - b) > 1e-12) add(i, a / (a - b)); } else if (g.k === 'arc') {
      const k = -f(g.c) / g.r;
      if (Math.abs(k) > 1 + 1e-12) return;
      const phi = Math.atan2(u[1], u[0]), w = Math.acos(Math.min(1, Math.max(-1, k)));
      for (const th of [phi + w, phi - w]) {
        let d = ((th - g.a0) * Math.sign(g.sweep)) % TAU;
        if (d < -1e-9) d += TAU;
        add(i, d / Math.abs(g.sweep));
      }
    } else {
      let a = f(g.P[0]);
      for (let k = 1; k <= BEZ_N; k++) {
        const b = f(bezAt(g.P, k / BEZ_N));
        if ((a < 0) !== (b < 0)) {
          let lo = (k - 1) / BEZ_N, hi = k / BEZ_N;
          for (let j = 0; j < 40; j++) { const m = (lo + hi) / 2; if ((f(bezAt(g.P, m)) < 0) === (a < 0)) lo = m; else hi = m; }
          add(i, (lo + hi) / 2);
        }
        a = b;
      }
    }
  });
  return hits;
}
const nearest = (hits, from) => hits.reduce((best, h) => (!best || Math.abs(h.lambda - from) < Math.abs(best.lambda - from) ? h : best), null);

/**
 * One bridge at arc length s of loops[i]: a strip `width` wide along the outward normal. `to` >= 0 (the outline round it, when
 * loops[i] is the middle of a letter) → the strip runs across to it and both are opened; else loops[i] alone is opened.
 */
function stripAt(loops, i, to, s, width) {
  const L = loops[i], { p, n } = placeAt(L, s), u = [-n[1], n[0]];
  const side = (sign) => {
    const q = [p[0] + u[0] * sign * width / 2, p[1] + u[1] * sign * width / 2];
    const own = nearest(lineHits(L, q, n), 0);
    if (!own || Math.abs(own.lambda) > width) return null;
    if (to < 0) return { own };
    const far = lineHits(loops[to], q, n).filter((h) => h.lambda > own.lambda + 1e-9).reduce((a, h) => (!a || h.lambda < a.lambda ? h : a), null);
    if (!far) return null;
    for (let j = 0; j < loops.length; j++) {   // nothing else in the way
      if (!loops[j] || j === i || j === to) continue;
      if (lineHits(loops[j], q, n).some((h) => h.lambda > own.lambda + 1e-9 && h.lambda < far.lambda - 1e-9)) return null;
    }
    return { own, far };
  };
  const a = side(-1), b = side(1);
  if (!a || !b) return null;
  const gap = (M, from, till) => {
    const len = ((till.s - from.s) % M.per + M.per) % M.per;
    return len > 1e-9 && len < M.per / 2 ? { from: from.s, len } : null;
  };
  const own = gap(L, a.own, b.own);
  if (!own) return null;
  if (to < 0) return { gaps: [[i, own]], ties: [] };
  const far = gap(loops[to], a.far, b.far);
  if (!far) return null;
  return { gaps: [[i, own], [to, far]], ties: [{ k: 'line', a: a.own.p, b: a.far.p }, { k: 'line', a: b.own.p, b: b.far.p }] };
}

const overlaps = (per, a, b) => {
  const inside = (x, g) => ((x - g.from) % per + per) % per <= g.len + 1e-9;
  return inside(a.from, b) || inside(b.from, a);
};

/** `count` bridges evenly round loops[i], starting where the outline round it is closest (the cookie cutter's rule, cutter-mesh.js). */
function placeOn(loops, i, parent, to, count, width, taken) {
  const L = loops[i];
  if (width >= L.per / count) return null;
  const starts = [];
  const STEPS = 96;
  for (let k = 0; k < STEPS; k++) {
    const s = L.per * k / STEPS, { p, n } = placeAt(L, s), d = parent >= 0 ? rayHit(p, n, loops[parent].poly) : null;
    starts.push({ s, d: d === null ? Infinity : Math.round(d * 1e6) / 1e6 });
  }
  starts.sort((a, b) => a.d - b.d);
  for (const start of starts) {
    const made = [], used = new Map([...taken].map(([k, v]) => [k, [...v]]));
    for (let k = 0; k < count; k++) {
      const br = stripAt(loops, i, to, start.s + L.per * k / count, width);
      if (!br || br.gaps.some(([j, g]) => (used.get(j) || []).some((o) => overlaps(loops[j].per, g, o)))) break;
      for (const [j, g] of br.gaps) used.set(j, [...(used.get(j) || []), g]);
      made.push(br);
    }
    if (made.length === count) return { made, used };
  }
  return null;
}

/** The outline without its gaps: open pieces. */
function opened(L, gaps) {
  const list = [...gaps].map((g) => ({ from: ((g.from % L.per) + L.per) % L.per, len: g.len })).sort((a, b) => a.from - b.from);
  return list.map((g, i) => {
    const next = list[(i + 1) % list.length];
    const s0 = g.from + g.len;
    let len = ((next.from - s0) % L.per + L.per) % L.per;
    if (len < 1e-9) len = 0;
    const segs = [];
    let at = locate(L, s0), left = len;
    if (at.t > 1 - 1e-12) at = { i: (at.i + 1) % L.segs.length, t: 0 };
    for (let guard = 0; left > 1e-9 && guard <= L.segs.length + 1; guard++) {
      const sg = L.segs[at.i], whole = segLen(sg), here = lengthAt(sg, at.t), take = Math.min(left, whole - here);
      const t1 = take >= whole - here - 1e-12 ? 1 : paramAt(sg, here + take);
      if (take > 1e-9) segs.push(segPart(sg, at.t, t1));
      left -= take; at = { i: (at.i + 1) % L.segs.length, t: 0 };
    }
    return mergeArcs(segs);
  }).filter((s) => s.length);
}

/**
 * The paths to write. Without bridges: every outline as it is, grouped outer / inner by how deep it lies. With bridges every inner
 * outline is opened at `count` places `width` wide. A middle that stands inside a cut (the middle of an O) is bridged across to
 * the outline round it, both opened at the same place and their ends joined, so the middle stays on and the rest drops out.
 */
export function withBridges(outline, bridges = null) {
  const closed = outline.loops.filter((l) => l.closed).map((l) => {
    const poly = polyOf(l.segs);
    return { segs: areaOf(poly) < 0 ? reversePath(l.segs) : l.segs, poly: areaOf(poly) < 0 ? polyOf(reversePath(l.segs)) : poly };
  });
  const probe = closed.map((l) => (l.poly.length > 1 ? [lerp(l.poly[0], l.poly[1], 0.5), ...l.poly.slice(1), l.poly[0]] : l.poly));   // first point mid-edge: a corner may touch another outline
  const { depth, parent } = nestOf(probe);
  const open = outline.loops.filter((l) => !l.closed);
  const groupOfOpen = (l) => (closed.some((c) => inPoly(segAt(l.segs[0], 0.5), c.poly)) ? 'inner' : 'outer');
  const asIs = (l, i) => ({ segs: l.segs, closed: true, group: depth[i] ? 'inner' : 'outer' });
  const count = bridges ? Math.round(bridges.count) : 0, width = bridges ? bridges.width : 0;
  const paths = [];
  let nb = 0;
  if (!(count > 0 && width > 0)) {
    paths.push(...closed.map(asIs));
  } else {
    const loops = closed.map((l) => measured(l.segs));
    const middles = closed.map((_, i) => i).filter((i) => depth[i] >= 2 && depth[i] % 2 === 0);
    const holes = closed.map((_, i) => i).filter((i) => depth[i] % 2 === 1 && !middles.some((m) => parent[m] === i));
    let taken = new Map();
    const ties = [];
    for (const i of [...middles, ...holes]) {
      const across = depth[i] % 2 === 0;
      const r = placeOn(loops, i, parent[i], across ? parent[i] : -1, count, width, taken);
      if (!r) throw new BridgeError(width, loops[i].poly[0]);
      taken = r.used; nb += count;
      for (const br of r.made) ties.push(...br.ties);
    }
    const cut = [];
    closed.forEach((l, i) => {
      if (!taken.has(i)) { paths.push(asIs(l, i)); return; }
      const pieces = opened(loops[i], taken.get(i));
      if (!ties.length) for (const segs of pieces) paths.push({ segs, closed: false, group: 'inner' });
      else cut.push(...pieces);
    });
    // with letters: pieces of two outlines and the two sides of each bridge join into closed shapes; a plain hole's arcs stay open
    if (cut.length) {
      for (const piece of chain([...cut.flat(), ...ties], 1e-5)) paths.push({ segs: mergeArcs(piece.segs), closed: piece.closed, group: 'inner' });
    }
  }
  for (const l of open) paths.push({ segs: l.segs, closed: false, group: groupOfOpen(l) });
  return { paths, outlines: outline.loops.length, bridges: nb };
}

// ---------------------------------------------------------------- writing

export function boundsOf(paths) {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const add = ([x, y]) => { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); };
  for (const p of paths) for (const s of p.segs) {
    add(segStart(s)); add(segEnd(s));
    if (s.k === 'arc') {
      for (let q = 0; q < 4; q++) {
        let d = ((q * Math.PI / 2 - s.a0) * Math.sign(s.sweep)) % TAU;
        if (d < 0) d += TAU;
        if (d <= Math.abs(s.sweep)) add(onCircle(s.c, s.r, q * Math.PI / 2));
      }
    } else if (s.k === 'bez') {
      for (const k of [0, 1]) {   // where the cubic's derivative is zero
        const [p0, p1, p2, p3] = s.P.map((x) => x[k]);
        const A = -p0 + 3 * p1 - 3 * p2 + p3, B = 2 * (p0 - 2 * p1 + p2), C = p1 - p0;
        const roots = Math.abs(A) < 1e-12 ? (Math.abs(B) > 1e-12 ? [-C / B] : []) : (B * B - 4 * A * C >= 0 ? [(-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A), (-B - Math.sqrt(B * B - 4 * A * C)) / (2 * A)] : []);
        for (const t of roots) if (t > 0 && t < 1) add(bezAt(s.P, t));
      }
    }
  }
  return b;
}

const num = (v) => { const s = v.toFixed(3); return s === '-0.000' ? '0.000' : s; };   // always a dot, never the locale's mark
const pt = (p) => num(p[0]) + ' ' + num(p[1]);
const escapeXml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const isCircle = (p) => p.segs.length === 1 && p.segs[0].k === 'arc' && Math.abs(Math.abs(p.segs[0].sweep) - TAU) < 1e-9;

function element(p) {
  if (isCircle(p)) { const s = p.segs[0]; return `<circle cx="${num(s.c[0])}" cy="${num(s.c[1])}" r="${num(s.r)}"/>`; }
  let d = 'M ' + pt(segStart(p.segs[0]));
  p.segs.forEach((s, i) => {
    if (s.k === 'line') { if (!(p.closed && i === p.segs.length - 1)) d += ' L ' + pt(s.b); } else if (s.k === 'bez') d += ' C ' + pt(s.P[1]) + ' ' + pt(s.P[2]) + ' ' + pt(s.P[3]);
    else {
      const n = Math.max(1, Math.ceil(Math.abs(s.sweep) / MAX_ARC_WRITE - 1e-9));
      for (let k = 1; k <= n; k++) d += ` A ${num(s.r)} ${num(s.r)} 0 0 ${s.sweep > 0 ? 1 : 0} ${pt(segAt(s, k / n))}`;   // the root's flip turns the picture, not these flags
    }
  });
  return `<path d="${d}${p.closed ? ' Z' : ''}"/>`;
}

export function svgText(paths, { title = '' } = {}) {
  const b = boundsOf(paths), w = num(b.x1 - b.x0), h = num(b.y1 - b.y0);
  const group = (id, colour) => `<g id="${id}" stroke="${colour}">\n${paths.filter((p) => p.group === id).map((p) => element(p) + '\n').join('')}</g>\n`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">\n`
    + `<title>${escapeXml(title)}</title>\n<g transform="matrix(1 0 0 -1 ${num(-b.x0)} ${num(b.y1)})" fill="none" stroke-width="0.1">\n`
    + group('outer', '#ff0000') + group('inner', '#0000ff') + '</g>\n</svg>\n';
}

/** The same paths as export.js dxfFlat takes them (LINE, ARC, CIRCLE; a spline as an open polyline within FIT_TOL). */
export function dxfParts(paths) {
  const segs = [];
  const deg = (a) => ((a * 180 / Math.PI) % 360 + 360) % 360;
  for (const p of paths) {
    if (isCircle(p)) { segs.push({ type: 'circle', c: p.segs[0].c, r: p.segs[0].r }); continue; }
    for (const s of p.segs) {
      if (s.k === 'line') segs.push({ type: 'line', a: s.a, b: s.b });
      else if (s.k === 'arc') segs.push({ type: 'arc', c: s.c, r: s.r, a0: deg(s.sweep > 0 ? s.a0 : s.a0 + s.sweep), a1: deg(s.sweep > 0 ? s.a0 + s.sweep : s.a0) });
      else {
        const dd = Math.max(...[0, 1].map((i) => Math.hypot(s.P[i][0] - 2 * s.P[i + 1][0] + s.P[i + 2][0], s.P[i][1] - 2 * s.P[i + 1][1] + s.P[i + 2][1])));
        const n = Math.max(1, Math.ceil(Math.sqrt(3 * dd / (4 * FIT_TOL))));   // chord error of a cubic is at most 3/4 · dd / n²
        segs.push({ type: 'poly', pts: Array.from({ length: n + 1 }, (_, i) => bezAt(s.P, i / n)) });
      }
    }
  }
  return { segs, bends: [], box: boundsOf(paths) };
}
