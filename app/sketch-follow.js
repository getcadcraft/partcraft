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
export function edgeKey(edge) {
  if (!Array.isArray(edge?.faces) || edge.faces.length !== 2 || !edge.faces.every((f) => typeof f === 'string' && f && f !== '?')) return null;
  const at = edge.at || edge.a;
  return vec3(at) ? { faces: [...edge.faces].sort(), at: [...at] } : null;
}

/**
 * The 2D shape an edge record projects to on `frame`: { kind: 'line', a, b } | { kind: 'circle', c, r } |
 * { kind: 'arc', c, s, e } | { kind: 'ellipse', c, m, r } | { kind: 'ellipse_arc', c, m, r, s, e }. Throws in plain words.
 */
export function projectShape(sk, frame, edge) {
  const loc = (p) => { const d = sub(p, frame.o); return [dot(d, frame.x), dot(d, frame.y)]; };
  const tol = 1e-7 * Math.max(1, S.extent(sk)) * 1e3;
  if (edge.type === 'line') {
    const a = loc(edge.a), b = loc(edge.b);
    if (d2(a, b) <= tol) throw new Error(tr('model.sketch_tools.project_point'));
    return { kind: 'line', a, b };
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

const KIND_OF = (e) => (e.type === 'ellipse' ? (e.s ? 'ellipse_arc' : 'ellipse') : e.type);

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
    try { g = edge ? projectShape(sk, frame, edge) : null; } catch { g = null; }
    if (!g || g.kind !== KIND_OF(e)) { lost.push(e.id); continue; }
    const P = (id) => S.byId(sk, id);
    let changed = false;
    const put = (id, q) => { const p = P(id); if (d2([p.x, p.y], q) > tol) { p.x = q[0]; p.y = q[1]; changed = true; } };
    if (g.kind === 'line') {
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
    e.proj = { faces: e.proj.faces.slice(), at: [...(edge.at || edge.a)] };
    if (changed) {
      moved++;
      for (const c of sk.constraints) if (c.type === 'fix' && c.refs.length === 1 && c.refs[0] === e.id) c.value = S.measure(sk, 'fix', c.refs).value;
    }
  }
  return { moved, lost };
}
