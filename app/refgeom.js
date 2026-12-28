/* SPDX-License-Identifier: Apache-2.0 */
/**
 * refgeom.js — reference geometry (DOM-free, kernel-free): the plane, axis and point features worked out from what
 * they reference. Both kernels call refFeature() with their own resolvers, so a reference plane follows a face of
 * the exact kernel or a base plane / sketch point / other reference in either kernel.
 *
 *   refFeature(f, R) → { kind:'plane', frame, center } | { kind:'axis', o, d, a, b } | { kind:'point', p }
 *   R = { plane(PlaneRef) → frame, dir(DirRef) → { o, d }, point(PointRef) → [x,y,z],
 *         face(FaceRef) → { type, n?, o?, axis?, r?, near?(p) → face-near.js }, edge(EdgeRef) → { type, a, b, axis?, near?(p) → { p, t },
 *         mid?() → { p, t } (half way along it), cross?(frame) → [points where it crosses the plane, in order along it] },
 *         mass?(bodyRef | null) → [x,y,z] | null (the center of volume of that body, or of everything solid as it stands
 *         before this feature, reference bodies left out),
 *         fail(message) (throws) }
 * Point mode mass (0.15 MW.723): the center of volume, the same as the center of mass while the part is one material.
 * Modes added 2026-10-11 (datum geometry between objects): point mid (of an edge, or between two points) · meet (a
 * straight edge, axis or curved edge with a plane or flat face; a line with a cylinder; flip = the other crossing) ·
 * planes3 (three planes); plane edgept (through a straight edge or axis and a point) · midnormal (square to an edge, or
 * to the segment between two points, at its middle).
 * 0.16 MW.1548: plane fit (the least-squares plane of a list of points).
 * Each mode fails with a plain message when its references do not fit (parallel planes for an intersection, three
 * points on a line, …); nothing is guessed.
 */
import * as V from './vec.js';
import { t as tr } from './i18n.js';
import { canonDir } from './ref-resolve.js';   // MW.1548

const EPS = 1e-9;
const unit = (v, R, what) => { const l = V.len(v); if (!(l > EPS)) R.fail(what); return V.mul(v, 1 / l); };
const project = (frame, p) => V.sub(p, V.mul(frame.n, V.dot(V.sub(p, frame.o), frame.n)));
const planeOf = (n, o, center) => ({ kind: 'plane', frame: V.frameFor(n, o), center: center || o });
/** v rotated about unit axis u by a radians (Rodrigues). */
export function rotate(v, u, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return V.add(V.add(V.mul(v, c), V.mul(V.cross(u, v), s)), V.mul(u, V.dot(u, v) * (1 - c)));
}

export function refFeature(f, R) {
  const P = (i) => { const r = f.points?.[i]; if (!r) R.fail(tr('model.refgeom.pick_point', { n: i + 1 })); return R.point(r); };
  const PL = (i) => { const r = f.planes?.[i]; if (!r) R.fail(i ? tr('model.refgeom.pick_second_plane') : tr('model.refgeom.pick_plane')); return R.plane(r); };
  if (f.type === 'point') {
    if (f.mode === 'xyz') return { kind: 'point', p: [...f.p] };
    if (f.mode === 'at') return { kind: 'point', p: P(0) };
    if (f.mode === 'mid') return { kind: 'point', p: midOf(f, R, P).p };
    if (f.mode === 'mass') {
      const p = R.mass ? R.mass(f.body ?? null) : null;
      if (!p || !p.every(Number.isFinite)) R.fail(tr('model.refgeom.mass_no_solid'));
      return { kind: 'point', p: [...p] };
    }
    if (f.mode === 'meet') return { kind: 'point', p: meet(f, R) };
    if (f.mode === 'share') return { kind: 'point', p: partWay(f, R) };
    if (f.mode === 'edges') return { kind: 'point', p: edgesMeet(f, R) };
    if (f.mode === 'planes3') {
      const a = PL(0), b = PL(1), c = f.planes?.[2] ? R.plane(f.planes[2]) : R.fail(tr('model.refgeom.pick_third_plane'));
      const p = V.solveDense([[...a.n], [...b.n], [...c.n]], [V.dot(a.n, a.o), V.dot(b.n, b.o), V.dot(c.n, c.o)]);
      const det = V.dot(a.n, V.cross(b.n, c.n));
      if (!p || Math.abs(det) < 1e-9) R.fail(tr('model.refgeom.planes3_no_point'));
      return { kind: 'point', p };
    }
    if (!f.edge) R.fail(tr('model.refgeom.pick_circular_edge'));
    const e = R.edge(f.edge);
    if (e.type !== 'circle' || !e.axis) R.fail(tr('model.refgeom.centre_needs_circle'));
    return { kind: 'point', p: e.axis.o };
  }
  if (f.type === 'axis') {
    let o, d;
    if (f.mode === '2pt') { o = P(0); d = unit(V.sub(P(1), o), R, tr('model.refgeom.same_point')); }
    else if (f.mode === 'cyl') {
      if (!f.face) R.fail(tr('model.refgeom.pick_cyl_cone_face'));
      const fc = R.face(f.face);
      if (!fc.axis) R.fail(tr('model.refgeom.face_no_axis'));
      ({ o, d } = fc.axis);
    } else if (f.mode === 'planes') {
      const a = PL(0), b = PL(1);
      d = V.cross(a.n, b.n);
      if (V.len(d) < 1e-9) R.fail(tr('model.refgeom.planes_parallel'));
      d = V.norm(d);
      // the point of the line nearest the planes' origins: solve n_a·x = c_a, n_b·x = c_b, d·x = d·(o_a+o_b)/2
      const ca = V.dot(a.n, a.o), cb = V.dot(b.n, b.o), cd = V.dot(d, V.mul(V.add(a.o, b.o), 0.5));
      o = V.solveDense([[...a.n], [...b.n], [...d]], [ca, cb, cd]);
      if (!o) R.fail(tr('model.refgeom.planes_no_line'));
    } else if (f.mode === 'edge') {
      if (!f.edge) R.fail(tr('model.refgeom.pick_edge_or_circle'));
      const e = R.edge(f.edge);
      if (e.type === 'line') { o = e.a; d = unit(V.sub(e.b, e.a), R, tr('model.refgeom.edge_no_length')); }
      else if (e.type === 'circle' && e.axis) ({ o, d } = e.axis);
      else R.fail(tr('model.refgeom.edge_curved_use_plane'));
    } else if (f.mode === 'normal') {
      const pl = PL(0);
      o = P(0); d = pl.n;
    } else if (f.mode === 'par') {   // MW.1246: through a point, parallel to a direction (a world axis, an axis, a plane's normal, a straight edge)
      d = unit(lineOf(f, R, tr('model.refgeom.pick_par_dir')).d, R, tr('model.refgeom.par_no_line'));   // f.edge = a picked straight edge (follows), else f.axis
      o = P(0);
    } else if (f.mode === 'fixed') {   // 0.16 MW.1489: typed, or taken from another part by a layout link
      o = [...f.o]; d = unit(f.d, R, tr('model.refgeom.fixed_no_dir'));
    } else R.fail(tr('model.refgeom.unknown_axis'));
    return { kind: 'axis', o, d: V.norm(d) };
  }
  // planes
  const flip = (n) => (f.flip ? V.mul(n, -1) : n);
  switch (f.mode) {
    case 'fit': {   // 0.16 MW.1548: the least-squares plane of a list of points
      const pts = (f.points || []).map((r) => R.point(r));
      if (pts.length < 3) R.fail(tr('model.refgeom.fit_few'));
      const fit = fitPlane(pts);
      if (!fit) R.fail(tr('model.refgeom.fit_line'));
      // the side looked at when the plane was made (f.toward), kept from then on
      const side = V.dot(fit.n, f.toward || [0, 0, 1]);
      const n = Math.abs(side) > 1e-9 ? (side < 0 ? V.mul(fit.n, -1) : fit.n) : canonDir(fit.n);
      return { ...planeOf(flip(n), fit.o, fit.o), maxDist: fit.maxDist, count: pts.length };
    }
    case 'offset': {
      const b = PL(0);
      const n = b.n, o = V.add(b.o, V.mul(n, f.d));
      return planeOf(flip(n), o, V.add(b.center || b.o, V.mul(n, f.d)));
    }
    case 'angle': {
      const b = PL(0);
      if (!f.axis) R.fail(tr('model.refgeom.pick_turn_axis'));
      const ax = R.dir(f.axis);
      const u = V.norm(ax.d);
      const perp = V.sub(b.n, V.mul(u, V.dot(b.n, u)));
      if (V.len(perp) < 1e-9) R.fail(tr('model.refgeom.axis_square'));
      const n0 = V.norm(perp);
      const n = rotate(n0, u, f.angle * Math.PI / 180);
      return planeOf(flip(n), ax.o, ax.o);
    }
    case '3pt': {
      const a = P(0), b = P(1), c = P(2);
      const n = V.cross(V.sub(b, a), V.sub(c, a));
      if (V.len(n) < 1e-9 * Math.max(1, V.len(V.sub(b, a)) * V.len(V.sub(c, a)))) R.fail(tr('model.refgeom.points_on_line'));
      return planeOf(flip(V.norm(n)), a, V.mul(V.add(V.add(a, b), c), 1 / 3));
    }
    case 'mid': {
      const a = PL(0), b = PL(1);
      const diff = V.sub(a.n, b.n);
      let n, o;
      if (V.len(diff) > 1e-9) {
        // points as far from one as from the other: (x − oa)·na = (x − ob)·nb, i.e. x·(na − nb) = oa·na − ob·nb
        const L = V.len(diff);
        n = V.mul(diff, 1 / L);
        const c = (V.dot(a.o, a.n) - V.dot(b.o, b.n)) / L;
        o = V.mul(n, c);
      } else {
        // same facing and parallel: half way between them
        n = a.n;
        o = V.add(a.o, V.mul(n, V.dot(V.sub(b.o, a.o), n) / 2));
      }
      const ca = a.center || a.o, cb = b.center || b.o;
      const mid = V.mul(V.add(ca, cb), 0.5);
      const fr = V.frameFor(n, o);
      return planeOf(flip(n), o, project(fr, mid));
    }
    case 'tangent': {
      if (!f.face) R.fail(tr('model.refgeom.pick_cyl_face'));
      const fc = R.face(f.face);
      // a cylinder keeps the radial side of the point (old parts build the same plane); any other face: MW.1458, the nearest place
      if (fc.type !== 'cylinder' || !fc.axis) return touching(f, fc, R, P, flip);
      const p = P(0);
      const d = V.norm(fc.axis.d);
      const w = V.sub(p, fc.axis.o);
      const radial = V.sub(w, V.mul(d, V.dot(w, d)));
      if (V.len(radial) < 1e-9) R.fail(tr('model.refgeom.point_on_axis'));
      const n = V.norm(radial);
      const foot = V.add(fc.axis.o, V.mul(d, V.dot(w, d)));
      const o = V.add(foot, V.mul(n, fc.r));
      return { ...planeOf(flip(n), o, o), dist: Math.abs(V.len(radial) - fc.r) };
    }
    case 'edgept': {
      const ln = lineOf(f, R, tr('model.refgeom.pick_line_through'));
      const p = P(0);
      const n = V.cross(ln.d, V.sub(p, ln.o));
      if (V.len(n) < 1e-9 * Math.max(1, V.len(V.sub(p, ln.o)))) R.fail(tr('model.refgeom.point_on_line'));
      return planeOf(flip(V.norm(n)), ln.o, V.add(ln.o, V.mul(V.sub(p, ln.o), 0.5)));
    }
    case 'midnormal': {
      const m = midOf(f, R, P);
      if (!m.t || V.len(m.t) < 1e-12) R.fail(tr('model.refgeom.same_point_no_dir'));
      return planeOf(flip(V.norm(m.t)), m.p, m.p);
    }
    case 'normal': {
      const p = P(0);
      let at, t;
      if (f.edge) {
        const e = R.edge(f.edge);
        if (e.type === 'line') { const u = unit(V.sub(e.b, e.a), R, tr('model.refgeom.edge_no_length')); t = u; at = V.add(e.a, V.mul(u, V.dot(V.sub(p, e.a), u))); }
        else if (e.near) ({ p: at, t } = e.near(p));
        else R.fail(tr('model.refgeom.normal_curved_exact'));
      } else if (f.axis) {
        const ax = R.dir(f.axis);
        t = V.norm(ax.d); at = V.add(ax.o, V.mul(t, V.dot(V.sub(p, ax.o), t)));
      } else R.fail(tr('model.refgeom.pick_normal_edge'));
      return planeOf(flip(V.norm(t)), at, at);
    }
  }
  return R.fail(tr('model.refgeom.unknown_plane'));
}

/** Jacobi rotations: the eigenvectors of a symmetric 3 × 3 matrix, smallest eigenvalue first. */
function eigen3(m) {
  const a = m.map((r) => [...r]), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 60; sweep++) {
    if (Math.abs(a[0][1]) + Math.abs(a[0][2]) + Math.abs(a[1][2]) === 0) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (a[p][q] === 0) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.hypot(1, th)), c = 1 / Math.hypot(1, t), s = t * c;
      for (let k = 0; k < 3; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = c * x - s * y; v[k][q] = s * x + c * y; }
    }
  }
  return [0, 1, 2].sort((i, j) => a[i][i] - a[j][j]).map((i) => V.norm([v[0][i], v[1][i], v[2][i]]));
}
/**
 * 0.16 MW.1548: the plane that fits points best (least squares of their distances): through their mean, its normal the
 * direction of least spread. Three points: the plane through them. → { n, o, maxDist } | null when all are on one line.
 */
export function fitPlane(pts) {
  if (pts.length < 3) return null;
  const o = V.mul(pts.reduce((s, p) => V.add(s, p), [0, 0, 0]), 1 / pts.length);
  const w = pts.map((p) => V.sub(p, o)), size = Math.max(...w.map((x) => V.len(x)));
  const m = [0, 1, 2].map((i) => [0, 1, 2].map((j) => w.reduce((s, x) => s + x[i] * x[j], 0)));
  let [n, , long] = eigen3(m);
  if (!(size > 0) || Math.max(...w.map((x) => V.len(V.sub(x, V.mul(long, V.dot(x, long)))))) <= 1e-9 * size) return null;
  if (pts.length === 3) n = V.norm(V.cross(V.sub(pts[1], pts[0]), V.sub(pts[2], pts[0])));
  const far = Math.max(...w.map((x) => Math.abs(V.dot(x, n))));
  return { n, o, maxDist: far > 1e-12 * Math.max(1, size) ? far : 0 };
}

/** MW.1458: the plane that touches a face at the place nearest the point (fc.near: the exact build's face-near.js). */
function touching(f, fc, R, P, flip) {
  if (!fc.near) R.fail(tr('model.refgeom.tangent_needs_cyl'));
  const q = fc.near(P(0));
  if (q.why === 'axis') R.fail(tr('model.refgeom.touch_on_axis'));
  if (q.why === 'center') R.fail(tr('model.refgeom.touch_at_center'));
  if (q.why) R.fail(tr('model.refgeom.touch_no_slope'));
  if (!q.inside) R.fail(tr('model.refgeom.touch_past_edge'));
  return { ...planeOf(flip(q.n), q.p, q.p), dist: q.dist };
}

/**
 * MW.1246: why a world axis cannot turn a profile on this plane (a message), or null. A world axis runs through the world
 * origin, so the plane must hold the origin and the axis' direction, each within 1e-7. Other axis references: null.
 */
export function worldAxisRefusal(ref, ax, frame) {
  if (ref?.kind !== 'world') return null;
  const axis = ref.axis.toUpperCase();
  if (Math.abs(V.dot(ax.d, frame.n)) > 1e-7) return tr('model.refgeom.world_axis_tilted', { axis });
  if (Math.abs(V.dot(V.sub(ax.o, frame.o), frame.n)) > 1e-7) return tr('model.refgeom.world_axis_offset', { axis });
  return null;
}

/** A straight edge (f.edge) or a direction reference (f.axis) as a line { o, d (unit), a?, b? }. */
function lineOf(f, R, what) {
  if (f.edge) {
    const e = R.edge(f.edge);
    if (e.type !== 'line') R.fail(tr('model.refgeom.edge_curved_line'));
    return { o: e.a, d: unit(V.sub(e.b, e.a), R, tr('model.refgeom.edge_no_length')), a: e.a, b: e.b };
  }
  if (f.axis) { const ax = R.dir(f.axis); return { o: ax.o, d: V.norm(ax.d) }; }
  return R.fail(what);
}
/** Half way along an edge (by length), or between points 1 and 2: { p, t (direction there) }. */
function midOf(f, R, P) {
  if (f.edge) {
    const e = R.edge(f.edge);
    if (e.type === 'line') return { p: V.mul(V.add(e.a, e.b), 0.5), t: V.sub(e.b, e.a) };
    if (!e.mid) R.fail(tr('model.refgeom.mid_curved_exact'));
    return e.mid();
  }
  if (!f.points?.[0] || !f.points?.[1]) R.fail(tr('model.refgeom.pick_mid'));
  const a = P(0), b = P(1);
  return { p: V.mul(V.add(a, b), 0.5), t: V.sub(b, a) };
}
/** 0.17 ORS4.25: a point part-way along an edge: f.along is a share of its length (0 to 1), or millimeters with f.byLength. */
function partWay(f, R) {
  if (!f.edge) R.fail(tr('model.refgeom.pick_share_edge'));
  const e = R.edge(f.edge);
  const v = f.along ?? 0.5, length = f.byLength ? v : null;
  const beyond = (total) => R.fail(tr(f.byLength ? 'model.refgeom.share_beyond_length' : 'model.refgeom.share_beyond', { len: +total.toFixed(3) }));
  if (e.type === 'line') {
    const total = V.len(V.sub(e.b, e.a));
    let s = length === null ? v * total : length;
    if (!(s >= -1e-9 && s <= total + 1e-9)) beyond(total);
    if (f.flip) s = total - s;
    return V.add(e.a, V.mul(unit(V.sub(e.b, e.a), R, tr('model.refgeom.edge_no_length')), s));
  }
  if (!e.along) R.fail(tr('model.refgeom.mid_curved_exact'));
  const r = e.along(v, length, !!f.flip);
  if (r.out) beyond(r.len);
  return r.p;
}
/** 0.17 ORS4.25: where two edges meet (straight or curved). f.flip: the other meeting point when there are two. */
function edgesMeet(f, R) {
  if (!f.edge || !f.edge2) R.fail(tr('model.refgeom.pick_two_edges'));
  const e1 = R.edge(f.edge), e2 = R.edge(f.edge2);
  const size = Math.max(1, V.len(V.sub(e1.b, e1.a)), V.len(V.sub(e2.b, e2.a)));
  const tol = 1e-6 * size;
  if (e1.type === 'line' && e2.type === 'line') {
    const d1 = unit(V.sub(e1.b, e1.a), R, tr('model.refgeom.edge_no_length')), d2 = unit(V.sub(e2.b, e2.a), R, tr('model.refgeom.edge_no_length'));
    const w = V.sub(e1.a, e2.a), b = V.dot(d1, d2), den = 1 - b * b;
    if (den < 1e-12) R.fail(tr('model.refgeom.edges_parallel'));
    const d = V.dot(d1, w), e = V.dot(d2, w);
    const p = V.add(e1.a, V.mul(d1, (b * e - d) / den)), q = V.add(e2.a, V.mul(d2, (e - b * d) / den));
    const gap = V.len(V.sub(p, q));
    if (gap > tol) R.fail(tr('model.refgeom.edges_apart', { gap: +gap.toFixed(3) }));
    return V.mul(V.add(p, q), 0.5);
  }
  // a curved edge: go back and forth between the nearest points of the two, from several starts
  const nearOf = (e) => (e.type === 'line'
    ? (p) => { const u = V.sub(e.b, e.a), k = Math.max(0, Math.min(1, V.dot(V.sub(p, e.a), u) / V.dot(u, u))); return V.add(e.a, V.mul(u, k)); }
    : e.near ? (p) => e.near(p).p : R.fail(tr('model.refgeom.curved_cross_exact')));
  // an arc's nearest point is taken on its whole circle: keep only what lies on the arc itself
  const onArc = (e, p) => {
    if (e.type !== 'circle' || !e.axis || !e.mid || V.len(V.sub(e.a, e.b)) < tol) return true;
    const from = (q) => V.norm(V.sub(q, e.axis.o)), mid = from(e.mid().p);
    const ang = (u) => Math.acos(Math.max(-1, Math.min(1, V.dot(u, mid))));
    return ang(from(p)) <= ang(from(e.a)) + 1e-6;
  };
  const n1 = nearOf(e1), n2 = nearOf(e2), hits = [];
  for (const seed of [e1.a, e1.b, e2.a, e2.b, V.mul(V.add(e1.a, e2.b), 0.5), V.mul(V.add(e1.b, e2.a), 0.5)]) {
    let p;
    try { p = n1(seed); for (let k = 0; k < 200; k++) p = n1(n2(p)); } catch { continue; }
    if (V.len(V.sub(n2(p), p)) <= tol && onArc(e1, p) && onArc(e2, p) && !hits.some((h) => V.len(V.sub(h, p)) <= 100 * tol)) hits.push(p);
  }
  if (!hits.length) R.fail(tr('model.refgeom.edges_no_meet'));
  return hits[f.flip && hits.length > 1 ? 1 : 0];
}
/** Where a line (straight edge, axis) or a curved edge meets a plane, a flat face or a cylinder. */
function meet(f, R) {
  const surf = f.face ? R.face(f.face) : f.planes?.[0] ? { type: 'plane', ...R.plane(f.planes[0]) } : R.fail(tr('model.refgeom.pick_meet_surface'));
  const curved = f.edge ? R.edge(f.edge) : null;
  if (curved && curved.type !== 'line') {
    if (surf.type !== 'plane') R.fail(tr('model.refgeom.curved_curved'));
    if (!curved.cross) R.fail(tr('model.refgeom.curved_cross_exact'));
    const hits = curved.cross({ o: surf.o, n: surf.n });
    if (!hits.length) R.fail(tr('model.refgeom.edge_misses_plane'));
    return hits[f.flip && hits.length > 1 ? 1 : 0];
  }
  const ln = lineOf(f, R, tr('model.refgeom.pick_meet_line'));
  if (surf.type === 'plane') {
    const dn = V.dot(ln.d, surf.n);
    if (Math.abs(dn) < 1e-12) R.fail(tr('model.refgeom.line_parallel_plane'));
    return V.add(ln.o, V.mul(ln.d, V.dot(V.sub(surf.o, ln.o), surf.n) / dn));
  }
  if (surf.type === 'cylinder' && surf.axis) {
    // |w − (w·a)a|² = r², w = o + t d − c: a quadratic in t
    const a = V.norm(surf.axis.d), w0 = V.sub(ln.o, surf.axis.o);
    const dp = V.sub(ln.d, V.mul(a, V.dot(ln.d, a))), wp = V.sub(w0, V.mul(a, V.dot(w0, a)));
    const A = V.dot(dp, dp), B = 2 * V.dot(dp, wp), C = V.dot(wp, wp) - surf.r * surf.r;
    if (A < 1e-18) R.fail(tr('model.refgeom.line_along_axis'));
    const disc = B * B - 4 * A * C;
    if (disc < 0) R.fail(tr('model.refgeom.line_misses_cyl'));
    const q = Math.sqrt(disc);
    // the crossing nearer the line's own point first (an edge: its middle)
    const t0 = ln.a ? V.dot(V.sub(V.mul(V.add(ln.a, ln.b), 0.5), ln.o), ln.d) : 0;
    const ts = [(-B - q) / (2 * A), (-B + q) / (2 * A)].sort((x, y) => Math.abs(x - t0) - Math.abs(y - t0));
    return V.add(ln.o, V.mul(ln.d, ts[f.flip ? 1 : 0]));
  }
  return R.fail(tr('model.refgeom.meet_other_curved'));
}

/** 0.15 MW.738: the most points one pasted table makes. */
export const MAX_TABLE_POINTS = 500;
/**
 * A pasted table (rows of cells) as points. The first row with anything in it is a header when none of its cells is a
 * number; a header naming x and y (and z) picks those columns. Without one, a row is x, y or x, y, z (no z = 0).
 * num(cell) → the number, or NaN. → { points: [{ row, p: [x, y, z] }], bad: [row numbers, from 1], header, over: good
 * rows left out because of `max` }.
 */
export function pointsFromRows(rows, { num, max = MAX_TABLE_POINTS }) {
  const points = [], bad = [];
  let header = false, cols = null, over = 0, first = true;
  rows.forEach((row, i) => {
    const cells = row.map((c) => String(c).trim());
    while (cells.length && cells[cells.length - 1] === '') cells.pop();
    if (!cells.length) return;
    if (first) {
      first = false;
      if (cells.every((c) => c === '' || !Number.isFinite(num(c)))) {
        header = true;
        const at = ['x', 'y', 'z'].map((k) => cells.findIndex((c) => new RegExp('^' + k + '(?![a-z0-9])', 'i').test(c)));
        if (at[0] >= 0 && at[1] >= 0) cols = at;
        return;
      }
    }
    const use = cols ? cols.map((k) => (k < 0 ? '' : cells[k] ?? '')) : cells;
    const p = [0, 1, 2].map((k) => (k === 2 && (use[2] ?? '') === '' ? 0 : num(use[k] ?? '')));
    if ((!cols && use.length > 3) || !p.every((v) => Number.isFinite(v) && Math.abs(v) <= 1e8)) bad.push(i + 1);
    else if (points.length >= max) over++;
    else points.push({ row: i + 1, p });
  });
  return { points, bad, header, over };
}
/** A table point in the world: as typed, or x and y along a plane's axes and z along its normal from its origin. */
export const inFrame = (frame, p) => (frame ? [0, 1, 2].map((k) => frame.o[k] + frame.x[k] * p[0] + frame.y[k] * p[1] + frame.n[k] * p[2]) : [...p]);

/** Corners of a reference plane's quad (half size s) for the view. */
export function planeQuad(g, s) {
  const c = V.toPlane(g.frame, g.center);
  return [[-s, -s], [s, -s], [s, s], [-s, s]].map(([u, v]) => V.toWorld(g.frame, c[0] + u, c[1] + v));
}
