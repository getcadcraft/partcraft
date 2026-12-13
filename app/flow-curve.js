/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: errors are language keys (deform.err.*), the caller words them; the rest are identifiers. */
/**
 * flow-curve.js — 0.15 MW.614: Deform › Flow along a curve: the curve and the map (DOM-free; Node tests read it too).
 *
 * The curve is a chain of pieces (sketch curves, model edges) joined end to end, held as a polyline fine enough that its turning
 * between neighbors is small (arcs every 2°, splines 32 points a span). curveOf() chains them and measures it: length, tangent and a
 * rotation-minimizing frame (N, B) at every point, the smallest radius of curvature, and whether it closes on itself.
 *
 * The map takes a body laid along an axis (w, with a and b across it, deform-body.js deformFrame) and lays it along the curve:
 *   the place l along the curve is s − lo (the length is kept) or (s − lo) / (hi − lo) · length (stretched to the curve);
 *   a point (a, b) across is turned by twist · l / length about the axis first, then put at curve(l) + a · N(l) + b · B(l);
 *   before the curve's start and beyond its end the body goes on straight along the end tangent.
 * The start frame is the bar's own frame carried by the smallest turn that puts its axis on the curve's tangent, so a bar that lies
 * along the curve already comes out unturned. Lengths in mm, angles in degrees at the interface.
 */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const rot = (v, n, ang) => add(add(mul(v, Math.cos(ang)), mul(cross(n, v), Math.sin(ang))), mul(n, dot(n, v) * (1 - Math.cos(ang))));
const TAU = 2 * Math.PI;

/** Points of a circular arc about c with unit axis n from a to b, turning about n by `sweep` rad (steps of at most 2°). */
export function arcPoints(c, n, a, sweep) {
  const k = Math.max(2, Math.ceil(Math.abs(sweep) / (2 * Math.PI / 180))), va = sub(a, c);
  return Array.from({ length: k + 1 }, (_, i) => add(c, rot(va, n, sweep * i / k)));
}
/** The points of a model edge row ({ type: line | circle | curve, a, b, at, circ?, pts? }) from a to b; null when it has no shape to follow. */
export function edgePoints(e) {
  if (e.type === 'line') return [e.a, e.b];
  if (e.type === 'circle' && e.circ) {
    const { c, n, r } = e.circ, nn = unit(n), va = sub(e.a, c);
    if (len(sub(e.a, e.b)) <= 1e-9 * Math.max(1, r)) return arcPoints(c, nn, e.a, TAU);
    const vm = sub(e.at, c), sg = dot(cross(va, vm), nn) >= 0 ? 1 : -1;
    const ang = Math.atan2(dot(cross(va, sub(e.b, c)), nn) * sg, dot(va, sub(e.b, c)));
    return arcPoints(c, nn, e.a, sg * (ang > 1e-12 ? ang : ang + TAU));
  }
  if (e.type === 'curve' && Array.isArray(e.pts) && e.pts.length > 1) return e.pts.map((p) => [...p]);
  return null;
}

/**
 * Chain pieces ({ pts: [[x, y, z], …] }, each from its first to its last point, in any order and either way round) end to end.
 * → { pts, closed } or { error: key, vars }.
 */
export function chain(pieces) {
  const raw = pieces.filter((p) => p.pts.length > 1);
  if (!raw.length) return { error: 'deform.err.flow_none', vars: {} };
  const sc = Math.max(1, ...raw.flatMap((p) => [len(p.pts[0]), len(p.pts[p.pts.length - 1])])), tol = 1e-6 * sc;
  const same = (p, q) => len(sub(p, q)) <= tol, ends = (p) => [p.pts[0], p.pts[p.pts.length - 1]];
  const degree = (q) => raw.reduce((k, p) => k + ends(p).filter((e) => same(e, q)).length, 0);
  for (const p of raw) for (const e of ends(p)) if (degree(e) > 2 && !(raw.length === 1)) return { error: 'deform.err.flow_branch', vars: { at: e.map((v) => +v.toFixed(3)).join(', ') } };
  const selfClosed = (p) => same(p.pts[0], p.pts[p.pts.length - 1]);
  const free = [];
  raw.forEach((p, i) => { if (selfClosed(p)) return; if (degree(p.pts[0]) === 1) free.push([i, false]); if (degree(p.pts[p.pts.length - 1]) === 1) free.push([i, true]); });
  const closed = !free.length;
  const [first, rev] = closed ? [0, false] : free[0];
  const flip = (p) => ({ pts: p.pts.slice().reverse() });
  const order = [rev ? flip(raw[first]) : raw[first]], used = new Set([first]);
  while (order.length < raw.length) {
    const tip = order[order.length - 1].pts.at(-1), k = raw.findIndex((p, i) => !used.has(i) && ends(p).some((e) => same(e, tip)));
    if (k < 0) return { error: 'deform.err.flow_gap', vars: { n: raw.length - order.length } };
    used.add(k); order.push(same(raw[k].pts[0], tip) ? raw[k] : flip(raw[k]));
  }
  if (closed && !same(order.at(-1).pts.at(-1), order[0].pts[0])) return { error: 'deform.err.flow_gap', vars: { n: 1 } };
  const pts = [];
  for (const p of order) for (const q of p.pts) if (!pts.length || len(sub(q, pts.at(-1))) > 1e-9 * sc) pts.push(q);
  return { pts, closed: closed || (order.length === 1 && selfClosed(order[0])) };
}

/**
 * The measured curve: { pts, s (length to each point), length, T, N, B (unit, at each point), minRadius, closed }, the frame carried by
 * the smallest turn from point to point. `bar` = { w, a } (the bar's axis and its first cross direction) puts the start frame; null = any.
 */
export function curveOf(pts, closed, bar = null) {
  const n = pts.length, s = [0], seg = [];
  for (let i = 1; i < n; i++) { seg.push(unit(sub(pts[i], pts[i - 1]))); s.push(s[i - 1] + len(sub(pts[i], pts[i - 1]))); }
  const T = pts.map((_, i) => (i === 0 ? (closed ? unit(add(seg[0], seg[n - 2])) : seg[0]) : i === n - 1 ? (closed ? unit(add(seg[0], seg[n - 2])) : seg[n - 2]) : unit(add(seg[i - 1], seg[i]))));
  let N0;
  if (bar) {
    const ax = cross(bar.w, T[0]), sn = len(ax), cs = dot(bar.w, T[0]);
    N0 = sn > 1e-12 ? rot(bar.a, unit(ax), Math.atan2(sn, cs)) : (cs > 0 ? bar.a : rot(bar.a, unit(cross(bar.w, Math.abs(bar.w[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), Math.PI));
  } else N0 = cross(T[0], Math.abs(T[0][0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
  N0 = unit(sub(N0, mul(T[0], dot(N0, T[0]))));
  const N = [N0];
  for (let i = 1; i < n; i++) {
    const ax = cross(T[i - 1], T[i]), sn = len(ax);
    let v = N[i - 1];
    if (sn > 1e-14) v = rot(v, mul(ax, 1 / sn), Math.atan2(sn, dot(T[i - 1], T[i])));
    N.push(unit(sub(v, mul(T[i], dot(v, T[i])))));
  }
  const B = T.map((t, i) => cross(t, N[i]));
  // the smallest radius of curvature: the turn between neighboring pieces over the length they span
  let kmax = 0;
  for (let i = 1; i < n - 1; i++) { const turn = Math.atan2(len(cross(seg[i - 1], seg[i])), dot(seg[i - 1], seg[i])), span = (s[i + 1] - s[i - 1]) / 2; if (turn > 0.2) kmax = Infinity;   /* a corner: no radius at all */ else if (span > 0) kmax = Math.max(kmax, turn / span); }
  return { pts, s, length: s[n - 1], T, N, B, minRadius: kmax === Infinity ? 0 : kmax > 0 ? 1 / kmax : Infinity, closed };
}

/** The frame at length l along the curve ({ p, T, N, B }); beyond the ends the curve goes on straight along the end tangent. */
export function frameAt(c, l) {
  const n = c.pts.length;
  if (l <= 0) return { p: add(c.pts[0], mul(c.T[0], l)), T: c.T[0], N: c.N[0], B: c.B[0] };
  if (l >= c.length) return { p: add(c.pts[n - 1], mul(c.T[n - 1], l - c.length)), T: c.T[n - 1], N: c.N[n - 1], B: c.B[n - 1] };
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c.s[m] <= l) lo = m; else hi = m; }
  const q = (l - c.s[lo]) / (c.s[hi] - c.s[lo]), T = unit(add(mul(c.T[lo], 1 - q), mul(c.T[hi], q)));
  const Nn = add(mul(c.N[lo], 1 - q), mul(c.N[hi], q)), N = unit(sub(Nn, mul(T, dot(Nn, T))));
  return { p: add(mul(c.pts[lo], 1 - q), mul(c.pts[hi], q)), T, N, B: cross(T, N) };
}

/**
 * Lay points along the curve. points: flat [x, y, z, …]; o = { curve (curveOf), origin, w, a, b (the bar's frame), lo, hi, fit: 'keep' | 'stretch',
 * twist (degrees along the whole curve) } → Float64Array, flat.
 */
export function flowPoints(points, o) {
  const n = points.length / 3, out = new Float64Array(points.length), { curve: c, origin, w, a: ea, b: eb, lo, hi } = o;
  const tw = ((o.twist || 0) * Math.PI) / 180, stretch = o.fit === 'stretch', W = hi - lo;
  for (let i = 0; i < n; i++) {
    const p = sub([points[i * 3], points[i * 3 + 1], points[i * 3 + 2]], origin), s = dot(p, w), a = dot(p, ea), b = dot(p, eb);
    let l;
    if (!stretch) l = s - lo;
    else l = s <= lo ? s - lo : s >= hi ? c.length + (s - hi) : (s - lo) / W * c.length;
    const g = c.length > 0 ? tw * Math.min(Math.max(l / c.length, 0), 1) : 0, cg = Math.cos(g), sg = Math.sin(g);
    const f = frameAt(c, l), q = add(f.p, add(mul(f.N, a * cg - b * sg), mul(f.B, a * sg + b * cg)));
    out[i * 3] = q[0]; out[i * 3 + 1] = q[1]; out[i * 3 + 2] = q[2];
  }
  return out;
}
