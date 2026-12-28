/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ref-resolve.js — 0.16 MW.1548: what a picked face or edge of the solid means to a reference plane, axis or point
 * (DOM-free, kernel-free). Both kernels hand in the face and edge records they already have (meshfaces.js rows, or the
 * exact build's face and edge rows), and refgeom.js gets one shape from either:
 *
 *   refFace(rec, { boxCentre, tris?, facets? }) → { type, n?, o?, axis?, r?, c?, near?(p) }
 *   refEdge(rec, { curve? })                    → { type, a, b, axis?, approx?, near(p), mid(), along(v, length, flip), cross(plane) }
 *
 * The same edge or face reads the same in both kernels: a direction is turned so that its largest part is positive, an
 * axis' point is the one nearest the middle of the part's box, a full circle starts on the same side.
 */
import * as V from './vec.js';

const TAU = 2 * Math.PI;

/** d as a unit vector with its largest part positive (the first one where two are as large); tiny parts are 0. */
export function canonDir(d) {
  let u = V.norm(d).map((x) => (Math.abs(x) < 1e-12 ? 0 : x));
  u = V.norm(u);
  let k = 0;
  for (let i = 1; i < 3; i++) if (Math.abs(u[i]) > Math.abs(u[k]) + 1e-9) k = i;
  return (u[k] < 0 ? u.map((x) => -x) : u).map((x) => x || 0);
}
/** The point of the line (o, d unit) nearest q. */
export const footOn = (o, d, q) => V.add(o, V.mul(d, V.dot(V.sub(q, o), d)));

/** The distance from p to the triangle a b c. */
function triDist(p, a, b, c) {
  const ab = V.sub(b, a), ac = V.sub(c, a), n = V.cross(ab, ac), nn = V.dot(n, n);
  if (nn > 0) {
    const q = V.sub(p, V.mul(n, V.dot(V.sub(p, a), n) / nn));
    const side = (u, v) => V.dot(V.cross(V.sub(v, u), V.sub(q, u)), n) >= 0;
    if (side(a, b) && side(b, c) && side(c, a)) return V.len(V.sub(p, q));
  }
  return Math.min(...[[a, b], [b, c], [c, a]].map(([u, v]) => {
    const d = V.sub(v, u), l = V.dot(d, d), k = l > 0 ? Math.max(0, Math.min(1, V.dot(V.sub(p, u), d) / l)) : 0;
    return V.len(V.sub(p, V.add(u, V.mul(d, k))));
  }));
}

/** The closed form of the nearest place on a face's surface: → { p, n (unit, one side of the surface), r (its round size) } | { why }. */
function nearSurface(f, p) {
  if (f.type === 'plane') return { p: V.sub(p, V.mul(f.n, V.dot(V.sub(p, f.o), f.n))), n: f.n, r: 0 };
  if (f.type === 'sphere') {
    const w = V.sub(p, f.c), l = V.len(w);
    if (l < 1e-7 * Math.max(1, f.r)) return { why: 'center' };
    const u = V.mul(w, 1 / l);
    return { p: V.add(f.c, V.mul(u, f.r)), n: u, r: f.r };
  }
  const o = f.type === 'cone' ? f.apex : f.centre, d = f.open;
  const w = V.sub(p, o), h = V.dot(w, d), side = V.sub(w, V.mul(d, h)), rho = V.len(side);
  const tol = 1e-7 * Math.max(1, V.len(w), f.R || 0);
  if (f.type === 'torus') {
    if (rho < tol) return { why: 'axis' };
    const t = V.add(o, V.mul(side, f.R / rho)), v = V.sub(p, t), l = V.len(v);
    if (l < tol) return { why: 'center' };
    const u = V.mul(v, 1 / l);
    return { p: V.add(t, V.mul(u, f.tube)), n: u, r: f.R + f.tube };
  }
  // cone
  const c = 1 / Math.hypot(1, f.k), s = f.k * c;
  if (rho < tol) return { why: h * c > tol ? 'axis' : 'slope' };
  const along = h * c + rho * s;
  if (!(along > tol)) return { why: 'slope' };
  const u = V.mul(side, 1 / rho), g = V.add(V.mul(d, c), V.mul(u, s));
  return { p: V.add(o, V.mul(g, along)), n: V.add(V.mul(d, -s), V.mul(u, c)), r: along * s };
}

/**
 * A face record as the reference steps read it. `tris` (mesh kernel: () → [[p, p, p]] of the face, wound outward) gives a
 * tangent plane its outward side and says whether the nearest place is on the face; `facets` = facets per full turn.
 */
export function refFace(rec, { boxCentre = null, tris = null, facets = 64 } = {}) {
  const type = rec.type, out = { type };
  const at = boxCentre || rec.at || [0, 0, 0];
  if (type === 'plane') { out.n = V.norm(rec.n); out.o = rec.at ? V.sub(rec.at, V.mul(out.n, V.dot(V.sub(rec.at, rec.o), out.n))) : [...rec.o]; }
  if (rec.axis?.d) {
    const d = canonDir(rec.axis.d);
    out.axis = { o: footOn(rec.axis.o, d, at), d };
    out.open = V.norm(rec.axis.d);   // the direction a cone opens
  }
  if (type === 'cylinder' || type === 'thread') out.r = rec.r;
  if (type === 'cone') { out.apex = [...rec.axis.o]; out.k = rec.k ?? rec.surf?.k; }
  if (type === 'sphere') { out.c = [...(rec.c || rec.surf.c)]; out.r = rec.r ?? rec.surf.r; }
  if (type === 'torus') { out.centre = [...(rec.axis?.o || rec.surf.c)]; out.c = out.centre; out.R = rec.R ?? rec.surf.R; out.tube = rec.surf?.r ?? rec.r; }
  if (tris && ['plane', 'cone', 'sphere', 'torus'].includes(type)) {
    out.near = (p) => {
      const q = nearSurface(out, p);
      if (q.why) return q;
      const list = tris();
      let turn = 0, gap = Infinity;
      for (const [a, b, c] of list) {
        const n = V.cross(V.sub(b, a), V.sub(c, a)), mid = V.mul(V.add(V.add(a, b), c), 1 / 3), there = nearSurface(out, mid);
        if (!there.why) turn += V.dot(n, there.n);
        gap = Math.min(gap, triDist(q.p, a, b, c));
      }
      const sag = 3 * q.r * (1 - Math.cos(Math.PI / Math.max(8, facets)));
      return { p: q.p, n: turn < 0 ? V.mul(q.n, -1) : q.n, inside: gap <= sag + 1e-6 * Math.max(1, V.len(q.p)), dist: V.len(V.sub(p, q.p)) };
    };
  }
  return out;
}

/** A curve given as a function of its parameter: nearest point, lengths and plane crossings by sampling and halving. */
function paramEdge(point, deriv, t0, t1) {
  const N = 256, h = (t1 - t0) / N;
  const ts = Array.from({ length: N + 1 }, (_, i) => (i === N ? t1 : t0 + h * i));
  const halve = (lo, hi, fn) => { let flo = fn(lo); for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2, fm = fn(m); if ((fm < 0) === (flo < 0)) { lo = m; flo = fm; } else hi = m; } return (lo + hi) / 2; };
  const at = (t) => ({ p: point(t), t: V.norm(deriv(t)) });
  const near = (p) => {
    let best = 0, bd = Infinity;
    ts.forEach((t, i) => { const d = V.len(V.sub(point(t), p)); if (d < bd) { bd = d; best = i; } });
    let t = ts[best];
    const lo = ts[Math.max(0, best - 1)], hi = ts[Math.min(N, best + 1)], g = (x) => V.dot(V.sub(point(x), p), deriv(x));
    if (g(lo) < 0 && g(hi) > 0) t = halve(lo, hi, g);
    return at(t);
  };
  // lengths: Simpson on each of the steps
  const speed = (t) => V.len(deriv(t));
  const step = (a, b) => (b - a) / 6 * (speed(a) + 4 * speed((a + b) / 2) + speed(b));
  const cum = [0];
  for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + step(ts[i - 1], ts[i]));
  const total = cum[N];
  const atLength = (s) => {
    let i = 1;
    while (i < N && cum[i] < s) i++;
    return at(halve(ts[i - 1], ts[i], (t) => cum[i - 1] + step(ts[i - 1], t) - s));
  };
  const cross = (pl) => {
    const g = (t) => V.dot(V.sub(point(t), pl.o), pl.n), hits = [];
    for (let i = 0; i < N; i++) {
      const a = g(ts[i]), b = g(ts[i + 1]);
      if (a === 0) hits.push(point(ts[i])); else if (a * b < 0) hits.push(point(halve(ts[i], ts[i + 1], g)));
    }
    if (g(t1) === 0) hits.push(point(t1));
    return hits;
  };
  return { near, total, atLength, cross };
}

/** A polyline (the drawn facets of a free curve on the mesh kernel): the same answers, approximate. */
function polyEdge(pts) {
  const seg = [], cum = [0];
  for (let i = 1; i < pts.length; i++) {
    const d = V.sub(pts[i], pts[i - 1]), l = V.len(d);
    if (!(l > 0)) continue;
    seg.push({ a: pts[i - 1], d, l, from: cum[cum.length - 1] });
    cum.push(cum[cum.length - 1] + l);
  }
  const total = cum[cum.length - 1];
  // the direction at a corner of the drawn line is half way between its two pieces, and turns evenly along each piece
  const closed = seg.length > 2 && V.len(V.sub(pts[0], pts[pts.length - 1])) < 1e-9 * Math.max(1, total);
  const unit = seg.map((s) => V.mul(s.d, 1 / s.l));
  const corner = (i) => {
    const before = i > 0 ? unit[i - 1] : closed ? unit[unit.length - 1] : unit[0], after = i < unit.length ? unit[i] : closed ? unit[0] : unit[unit.length - 1];
    return V.norm(V.add(before, after));
  };
  const way = (s, k) => { const i = seg.indexOf(s); return V.norm(V.add(V.mul(corner(i), 1 - k), V.mul(corner(i + 1), k))); };
  const near = (p) => {
    let best = null;
    for (const s of seg) {
      const k = Math.max(0, Math.min(1, V.dot(V.sub(p, s.a), s.d) / (s.l * s.l))), q = V.add(s.a, V.mul(s.d, k)), dist = V.len(V.sub(p, q));
      if (!best || dist < best.dist) best = { dist, p: q, s, k };
    }
    return { dist: best.dist, p: best.p, t: way(best.s, best.k) };
  };
  const atLength = (x) => {
    const s = seg.find((e) => e.from + e.l >= x) || seg[seg.length - 1];
    const k = Math.max(0, Math.min(1, (x - s.from) / s.l));
    return { p: V.add(s.a, V.mul(s.d, k)), t: way(s, k) };
  };
  const cross = (pl) => {
    const g = (p) => V.dot(V.sub(p, pl.o), pl.n), hits = [];
    for (const s of seg) {
      const a = g(s.a), b = g(V.add(s.a, s.d));
      if (a === 0) hits.push(s.a); else if (a * b < 0) hits.push(V.add(s.a, V.mul(s.d, a / (a - b))));
    }
    return hits;
  };
  return { near, total, atLength, cross };
}

/** An arc or a full circle about `n` (turned as canonDir), from the three points of its record. */
function circleEdge(rec) {
  const c = [...rec.circ.c], r = rec.circ.r, n = canonDir(rec.circ.n), fr = V.frameFor(n, c), x = fr.x, y = V.cross(n, x);
  const angle = (p) => { const w = V.sub(p, c); return Math.atan2(V.dot(w, y), V.dot(w, x)); };
  const turn = (a) => ((a % TAU) + TAU) % TAU;
  let from = 0, sweep = TAU;
  if (V.len(V.sub(rec.a, rec.b)) > 1e-6 * Math.max(1, r)) {
    const a = angle(rec.a), b = angle(rec.b), m = angle(rec.at), ccw = turn(b - a);
    if (turn(m - a) <= ccw) { from = a; sweep = ccw; } else { from = b; sweep = TAU - ccw; }
  }
  const point = (th) => V.add(c, V.add(V.mul(x, r * Math.cos(th)), V.mul(y, r * Math.sin(th))));
  const at = (th) => ({ p: point(th), t: V.add(V.mul(x, -Math.sin(th)), V.mul(y, Math.cos(th))) });
  const full = sweep === TAU, has = (th) => full || turn(th - from) <= sweep + 1e-9 || turn(th - from) >= TAU - 1e-9;
  const near = (p) => {
    const w = V.sub(p, c), flat = V.sub(w, V.mul(n, V.dot(w, n)));
    if (!(V.len(flat) > 1e-12 * Math.max(1, r))) return at(from);
    const th = angle(p);
    if (has(th)) return at(th);
    const a = point(from), b = point(from + sweep);
    return at(V.len(V.sub(p, a)) <= V.len(V.sub(p, b)) ? from : from + sweep);
  };
  const cross = (pl) => {
    const A = V.dot(V.sub(c, pl.o), pl.n), B = r * V.dot(x, pl.n), C = r * V.dot(y, pl.n), D = Math.hypot(B, C);
    if (D < 1e-12 * Math.max(1, r) || Math.abs(A) > D * (1 + 1e-12)) return [];
    const phi = Math.atan2(C, B), w = Math.acos(Math.max(-1, Math.min(1, -A / D)));
    const list = w < 1e-7 ? [phi + w] : [phi - w, phi + w];
    return list.filter(has).sort((p, q) => turn(p - from) - turn(q - from)).map(point);
  };
  return { type: 'circle', a: point(from), b: point(from + sweep), axis: { o: c, d: n }, r, near, total: r * sweep, atLength: (s) => at(from + s / r), cross };
}

/**
 * An edge record as the reference steps read it. `curve` (exact build, a free curve): { point(t), deriv(t), t0, t1 };
 * without it a free curve is its drawn polyline and the answer says `approx`.
 */
export function refEdge(rec, { curve = null } = {}) {
  let e;
  if (rec.type === 'circle' && rec.circ) e = circleEdge(rec);
  else if (rec.type === 'line') {
    let a = [...rec.a], b = [...rec.b];
    const d = V.sub(b, a);
    if (V.len(d) > 0 && V.dot(canonDir(d), d) < 0) [a, b] = [b, a];
    e = { type: 'line', a, b, ...polyEdge([a, b]) };
  } else if (curve) {
    const p = paramEdge(curve.point, curve.deriv, curve.t0, curve.t1);
    e = { type: 'curve', a: curve.point(curve.t0), b: curve.point(curve.t1), ...p };
  } else {
    let pts = rec.pts || [rec.a, rec.b];
    const first = pts[0], last = pts[pts.length - 1];
    const k = [0, 1, 2].find((i) => Math.abs(first[i] - last[i]) > 1e-6);
    if (k !== undefined && first[k] > last[k]) pts = [...pts].reverse();
    e = { type: 'curve', a: [...pts[0]], b: [...pts[pts.length - 1]], approx: true, ...polyEdge(pts) };
  }
  const { total, atLength } = e;
  e.mid = () => atLength(total / 2);
  e.along = (v, length, flip) => {
    let s = length === null ? v * total : length;
    if (!(s >= -1e-9 * Math.max(1, total) && s <= total * (1 + 1e-9) + 1e-9)) return { out: true, len: total };
    if (flip) s = total - s;
    return { p: atLength(Math.max(0, Math.min(total, s))).p, len: total };
  };
  return e;
}
