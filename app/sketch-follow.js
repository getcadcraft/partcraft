/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-follow.js — projected model edges that follow the part (ORS4.20; DOM-free).
 *
 * A projected curve stores `proj: { faces: [name, name], at: [x, y, z], from: [x, y, z] }`: the two faces that meet in the
 * model edge (names both kernels give: `f1.side:l3`, `f2.wall:p4`) and the edge's middle as last seen. At a rebuild the
 * sketch is built after the features before it, so `followSketch` finds the edge again between those two faces (the nearest
 * one when they meet in several), projects it afresh and moves the curve and its Fix relation. An edge that is gone, or that
 * is no longer the same kind of curve, leaves the curve where it was and is reported. Moving the points changes nothing
 * else: relations to the projected curve are solved again by the sketch solver.
 */
import * as S from './sketch.js';
import * as CV from './sketch-curves.js';
import { t as tr } from './i18n.js';
import { dot3 as dot, sub3 as sub, cross3 as cross } from './geom-vec.js';

const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;
const vec3 = (v) => Array.isArray(v) && v.length === 3 && v.every(num);
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** What to remember of an edge record so it can be found again, or null when it names no faces. */
export function edgeKey(edge, end) {
  if (!Array.isArray(edge?.faces) || edge.faces.length !== 2 || !edge.faces.every((f) => typeof f === 'string' && f && f !== '?')) return null;
  const at = edge.at || edge.a;
  return vec3(at) ? { faces: [...edge.faces].sort(), at: [...at], ...(end === 'a' || end === 'b' ? { end } : {}) } : null;
}

// ---------------------------------------------------------------- free-form edges (MW.360)

/** Algebraic circle through the points (centre c, radius r) and the largest radial miss. */
export function circleFit(pts) {
  let sx = 0, sy = 0;
  for (const p of pts) { sx += p[0]; sy += p[1]; }
  const mx = sx / pts.length, my = sy / pts.length;
  let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (const p of pts) {
    const u = p[0] - mx, v = p[1] - my;
    suu += u * u; svv += v * v; suv += u * v; suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-18 * (suu + svv) ** 2) return null;
  const b1 = (suuu + suvv) / 2, b2 = (svvv + svuu) / 2;
  const uc = (b1 * svv - b2 * suv) / det, vc = (b2 * suu - b1 * suv) / det;
  const c = [mx + uc, my + vc], r = Math.sqrt(uc * uc + vc * vc + (suu + svv) / pts.length);
  let miss = 0;
  for (const p of pts) miss = Math.max(miss, Math.abs(d2(p, c) - r));
  return { c, r, miss };
}


const FIT_MAX = 24, FIT_MIN = 4;

/** `k` points of the polyline at equal steps of length along it (ends included). */
function evenPoints(pts, k) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + d2(pts[i], pts[i - 1]));
  const L = cum[cum.length - 1], out = [];
  let j = 1;
  for (let i = 0; i < k; i++) {
    const s = L * i / (k - 1);
    while (j < pts.length - 1 && cum[j] < s) j++;
    const seg = cum[j] - cum[j - 1], f = seg > 0 ? (s - cum[j - 1]) / seg : 0;
    out.push([pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * f, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * f]);
  }
  return out;
}

function distToLine(p, poly) {
  let best = Infinity;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1], b = poly[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const f = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(p[0] - a[0] - dx * f, p[1] - a[1] - dy * f));
  }
  return best;
}

/** Largest distance (mm) from the samples to the fit spline through `fit`. */
function fitError(fit, dense, closed) {
  const sk = S.newSketch(), sp = S.addSpline(sk, fit, { kind: 'fit', closed });
  const poly = S.tessSpline(sk, S.byId(sk, sp.id), 24);
  return dense.reduce((m, p) => Math.max(m, distToLine(p, poly)), 0);
}

/**
 * Fit one spline to a sampled 2D polyline: the fewest equally spaced fit points (at least 4, at most 24, or exactly `k`) whose
 * spline stays within `tol` of every sample. → { pts, closed, err, k }.
 */
export function fitFreeform(dense, { k = 0, tol } = {}) {
  const ext = Math.max(1e-9, ...dense.map((p) => Math.hypot(p[0] - dense[0][0], p[1] - dense[0][1])));
  const t = tol ?? 1e-3 * ext;
  const closed = d2(dense[0], dense[dense.length - 1]) <= 1e-9 * ext;
  const base = closed ? dense.slice(0, -1) : dense;
  const make = (n) => {
    const e = closed ? evenPoints(dense, n + 1).slice(0, n) : evenPoints(dense, n);
    return { pts: e, closed, err: fitError(e, dense, closed), k: n };
  };
  if (k) return make(k);
  let r = null;
  for (let n = closed ? 5 : FIT_MIN; n <= FIT_MAX; n += n < 8 ? 1 : 2) { r = make(Math.min(n, base.length)); if (r.err <= t) break; }
  return r;
}

/**
 * The 2D shape an edge record projects to on `frame`: { kind: 'line', a, b } | { kind: 'circle', c, r } |
 * { kind: 'arc', c, s, e } | { kind: 'ellipse', c, m, r } | { kind: 'ellipse_arc', c, m, r, s, e }. Throws in plain words.
 */
export function projectShape(sk, frame, edge, opts = {}) {
  const loc = (p) => { const d = sub(p, frame.o); return [dot(d, frame.x), dot(d, frame.y)]; };
  const tol = 1e-7 * Math.max(1, S.extent(sk)) * 1e3;
  if (edge.type === 'line') {
    const a = loc(edge.a), b = loc(edge.b);
    if (d2(a, b) <= tol) throw new Error(tr('model.sketch_tools.project_point'));
    return { kind: 'line', a, b };
  }
  if (edge.type === 'curve' && Array.isArray(edge.pts) && edge.pts.length >= 3 && edge.pts.every(vec3)) {
    const dense = edge.pts.map(loc);
    if (Math.max(...dense.map((q) => d2(q, dense[0]))) <= tol) throw new Error(tr('model.sketch_tools.project_point'));
    // a curve the mesh kernel records for a round edge (a hole's rim) is a circle or an arc again when it lies on one
    const ext = Math.max(...dense.map((q) => d2(q, dense[0]))), cf = circleFit(dense.length > 3 && d2(dense[0], dense[dense.length - 1]) <= 1e-9 * ext ? dense.slice(0, -1) : dense);
    if (cf && cf.miss <= 1e-3 * ext && cf.r < 1e3 * ext) {
      if (d2(dense[0], dense[dense.length - 1]) <= 1e-9 * ext) return { kind: 'circle', c: cf.c, r: cf.r };
      let w = 0;
      for (let i = 1; i < dense.length; i++) { const u = [dense[i - 1][0] - cf.c[0], dense[i - 1][1] - cf.c[1]], v = [dense[i][0] - cf.c[0], dense[i][1] - cf.c[1]]; w += Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]); }
      const A = dense[0], B = dense[dense.length - 1];
      return w >= 0 ? { kind: 'arc', c: cf.c, s: A, e: B } : { kind: 'arc', c: cf.c, s: B, e: A };
    }
    const f = fitFreeform(dense, { k: opts.k });
    return { kind: 'spline', pts: f.pts, closed: f.closed, err: f.err, k: f.k };
  }
  if (edge.type !== 'circle' || !edge.circ) throw new Error(tr('model.sketch_tools.project_freeform'));
  const { c, n, r } = edge.circ;
  const cn = dot(n, frame.n);
  const C = loc(c), A = loc(edge.a), B = loc(edge.b);
  const closed = Math.hypot(...sub(edge.a, edge.b)) <= tol;
  if (Math.abs(Math.abs(cn) - 1) <= 1e-9) {
    if (closed) return { kind: 'circle', c: C, r };
    // the edge's circle runs counter-clockwise about its own axis (OCCT) or either way (the mesh kernel): the middle decides
    if (edge.at) {
      const ang = (q) => Math.atan2(q[1] - C[1], q[0] - C[0]), M = loc(edge.at);
      return CV.sweepOf(ang(A), ang(M)) < CV.sweepOf(ang(A), ang(B)) ? { kind: 'arc', c: C, s: A, e: B } : { kind: 'arc', c: C, s: B, e: A };
    }
    return cn > 0 ? { kind: 'arc', c: C, s: A, e: B } : { kind: 'arc', c: C, s: B, e: A };
  }
  // tilted: an ellipse. Its major axis is the circle's diameter lying along both planes (kept at full length), the minor
  // radius r × |cos| of the tilt.
  if (Math.abs(cn) <= 1e-6) throw new Error(tr('model.sketch_tools.project_edge_on'));
  const u = cross(n, frame.n), l = Math.hypot(...u);
  const ux = [dot(u, frame.x) / l, dot(u, frame.y) / l];
  const m = [C[0] + ux[0] * r, C[1] + ux[1] * r], minor = r * Math.abs(cn);
  if (closed) return { kind: 'ellipse', c: C, m, r: minor };
  const el = CV.ellipseForm(C, m, minor), ta = CV.ellipseAngle(el, A), tb = CV.ellipseAngle(el, B);
  const mid = edge.at ? CV.ellipseAngle(el, loc(edge.at)) : null;
  const ccw = mid === null ? cn > 0 : CV.sweepOf(ta, mid) < CV.sweepOf(ta, tb);
  return { kind: 'ellipse_arc', c: C, m, r: minor, s: ccw ? A : B, e: ccw ? B : A };
}

const localOf = (frame, p) => { const d = sub(p, frame.o); return [dot(d, frame.x), dot(d, frame.y)]; };
const KIND_OF = (e) => (e.type === 'ellipse' ? (e.s ? 'ellipse_arc' : 'ellipse') : e.type);   // a spline's kind is 'spline'

/** The model edge a stored reference means among `edges`: between the same two faces, the nearest its middle. */
export function findProjected(edges, ref) {
  const key = ref.faces.join('|');
  let best = null, bd = Infinity;
  for (const e of edges || []) {
    if (!e?.faces || [...e.faces].sort().join('|') !== key) continue;
    const d = Math.hypot(...sub(e.at || e.a, ref.at));
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}


/**
 * Move the points of entity `e` to the 2D shape `g` (the shape's kind is the entity's kind). → true when something moved. A spline
 * keeps its point count (the caller checks); a spline's `fitErr` follows the new fit.
 */
export function applyShape(sk, e, g, tol = 1e-9 * Math.max(1, S.extent(sk))) {
  const P = (id) => S.byId(sk, id);
  let changed = false;
  const put = (id, q) => { const p = P(id); if (d2([p.x, p.y], q) > tol) { p.x = q[0]; p.y = q[1]; changed = true; } };
  if (g.kind === 'spline') {
    e.pts.forEach((id, i) => put(id, g.pts[i]));
    e.fitErr = g.err;
  } else if (g.kind === 'point') {
    put(e.id, g.p);
  } else if (g.kind === 'line') {
    // the ends keep their order: whichever pairing needs the smaller move once the middles are matched
    const a = P(e.p1), b = P(e.p2), dx = (g.a[0] + g.b[0]) / 2 - (a.x + b.x) / 2, dy = (g.a[1] + g.b[1]) / 2 - (a.y + b.y) / 2;
    const way = (u, v) => d2([a.x + dx, a.y + dy], u) + d2([b.x + dx, b.y + dy], v);
    const [u, v] = way(g.a, g.b) <= way(g.b, g.a) ? [g.a, g.b] : [g.b, g.a];
    put(e.p1, u); put(e.p2, v);
  } else {
    put(e.c, g.c);
    if (g.kind === 'circle') { if (Math.abs(e.r - g.r) > tol) { e.r = g.r; changed = true; } }
    else if (g.kind === 'arc') { put(e.s, g.s); put(e.e, g.e); }
    else {
      // the major axis may be named from either end: keep the one nearer the old one
      const m = P(e.m), other = [2 * g.c[0] - g.m[0], 2 * g.c[1] - g.m[1]];
      const flip = d2([m.x, m.y], other) < d2([m.x, m.y], g.m);
      put(e.m, flip ? other : g.m);
      if (Math.abs(e.r - g.r) > tol) { e.r = g.r; changed = true; }
      if (g.kind === 'ellipse_arc') { put(e.s, g.s); put(e.e, g.e); }
    }
  }
  return changed;
}

/** After a curve moved, its Fix relation holds the new place. */
export function refix(sk, e) {
  for (const c of sk.constraints) if (c.type === 'fix' && c.refs.length === 1 && c.refs[0] === e.id) c.value = S.measure(sk, 'fix', c.refs).value;
}

export const followsPart = (sk) => sk.entities.some((e) => e.proj);

/**
 * Move every projected curve of `sk` to where its model edge is now. → { moved: n, lost: [entity ids] }. The caller solves
 * the sketch afterwards.
 */
export function followSketch(sk, frame, edges) {
  let moved = 0;
  const lost = [];
  const tol = 1e-9 * Math.max(1, S.extent(sk));
  for (const e of sk.entities) {
    if (!e.proj) continue;
    const edge = findProjected(edges, e.proj);
    let g = null;
    try {
      if (edge && e.proj.end) g = { kind: 'point', p: localOf(frame, edge[e.proj.end]) };   // a corner: one end of its edge
      else g = edge ? projectShape(sk, frame, edge, { k: e.type === 'spline' ? e.pts.length : 0 }) : null;
    } catch { g = null; }
    if (!g || g.kind !== (e.proj.end ? 'point' : KIND_OF(e)) || (g.kind === 'spline' && (g.pts.length !== e.pts.length || !!g.closed !== !!e.closed))) { lost.push(e.id); e.broken = true; continue; }
    delete e.broken;
    const changed = applyShape(sk, e, g, tol);
    e.proj = { faces: e.proj.faces.slice(), at: [...(edge.at || edge.a)], ...(e.proj.end ? { end: e.proj.end } : {}) };
    if (changed) { moved++; refix(sk, e); }
  }
  return { moved, lost };
}
