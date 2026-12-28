/* SPDX-License-Identifier: Apache-2.0 */
/**
 * step-sketch.js — the loose curves of a STEP file (step/read.js, { curves: true }) as the curve data sketch-svg.js places,
 * so the preview, the placement, the joining of ends, the loop count and the report are the SVG insert's own. DOM-free.
 *
 *   planeOf(curves) -> { o, n, x, y, inside: [curves], outside: n }   the plane most curves lie in (within 1e-6 of the size)
 *   toSketch(curves, plane) -> { curves, size: { w, h } (mm), anchor, unit: 'file', skipped: {}, count, unfit, outside }
 *
 * Lines stay lines, circles and arcs stay circles and arcs, an ellipse is placed as the SVG insert places one, a spline keeps its
 * own poles, degree, weights and knots (a trimmed or unclamped one is cut out exactly by knot insertion). Coordinates in the
 * plane: a plane parallel to the file's XY keeps the file's X and Y; any other is seen from the side its normal points to,
 * sizes unchanged. `anchor` is the start of the first curve: the point that goes where the person clicks.
 */
import * as SP from './sketch-spline.js';
import { boundsOf, MAX_CURVES } from './sketch-svg.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : null; };
const CANDIDATES = 40;

/** Points that fix where a curve lies. A round curve gives its centre and two points on it. */
function pointsOf(q) {
  if (q.type === 'line') return [q.a, q.b];
  if (q.type === 'spline') return q.poles;
  const y = cross(q.n, q.x), a = q.r ?? q.a, b = q.r ?? q.b;
  return [q.c, q.c.map((v, i) => v + q.x[i] * a), q.c.map((v, i) => v + y[i] * b)];
}

/** The normal of the plane through `pts` (the farthest point from the first, then the farthest off that line); null when straight. */
function normalOf(pts, tol) {
  const o = pts[0];
  let d = null, best = tol;
  for (const p of pts) { const l = len(sub(p, o)); if (l > best) { best = l; d = sub(p, o); } }
  if (!d) return null;
  d = unit(d);
  let n = null; best = tol;
  for (const p of pts) { const c = cross(d, sub(p, o)), l = len(c); if (l > best) { best = l; n = c; } }
  return n && unit(n);
}

export function planeOf(curves) {
  const all = curves.map(pointsOf);
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const pts of all) for (const p of pts) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
  const tol = Math.max(1e-9, len(sub(hi, lo)) * 1e-6);
  // candidate planes: a curve's own, and the plane two curves span (curves taken evenly through the list)
  const step = Math.max(1, Math.ceil(curves.length / CANDIDATES));
  const picks = [];
  for (let i = 0; i < curves.length && picks.length < CANDIDATES; i += step) picks.push(i);
  const cands = [];
  const same = (o, n) => cands.some((c) => Math.abs(dot(c.n, n)) > 1 - 1e-12 && Math.abs(dot(sub(o, c.o), c.n)) <= tol);
  const offer = (pts) => { const n = normalOf(pts, tol); if (n && !same(pts[0], n)) cands.push({ o: pts[0], n }); };
  for (const i of picks) offer(all[i]);
  for (let a = 0; a < picks.length && cands.length < 4 * CANDIDATES; a++) {
    for (let b = a + 1; b < picks.length && cands.length < 4 * CANDIDATES; b++) offer([...all[picks[a]], ...all[picks[b]]]);
  }
  if (!cands.length && curves.length) {
    // everything on one straight line: the plane through it that is nearest to the file's XY
    const o = all[0][0], d = unit(sub(all[0][all[0].length - 1], o)) || [1, 0, 0];
    const z = Math.abs(d[2]) < 0.999999 ? [0, 0, 1] : [0, 1, 0];
    cands.push({ o, n: unit(sub(z, d.map((v) => v * dot(z, d)))) });
  }
  const fits = (pts, c) => pts.every((p) => Math.abs(dot(sub(p, c.o), c.n)) <= tol);
  let best = null;
  for (const c of cands) {
    let count = 0;
    for (const pts of all) if (fits(pts, c)) count++;
    const flat = Math.abs(c.n[2]);
    if (!best || count > best.count || (count === best.count && flat > Math.abs(best.n[2]) + 1e-12)) best = { ...c, count };
  }
  if (!best) return null;
  // the side it is seen from: towards +Z, else +Y, else +X
  let n = best.n;
  const lead = Math.abs(n[2]) > 1e-9 ? n[2] : Math.abs(n[1]) > 1e-9 ? -n[1] : n[0];
  if (lead < 0) n = n.map((v) => -v);
  if (Math.abs(n[2]) > 1 - 1e-12) n = [0, 0, 1];
  const ref = Math.abs(n[0]) < 0.999999 ? [1, 0, 0] : [0, 1, 0];
  const x = unit(sub(ref, n.map((v) => v * dot(ref, n))));
  const inside = curves.filter((q, i) => fits(all[i], best));
  return { o: best.o, n, x, y: cross(n, x), inside, outside: curves.length - inside.length };
}

/** A spline of the file, its poles already in the plane, as open clamped pieces the sketch takes; [] when it cannot. */
function splinePieces(q, P) {
  const p = q.deg, U = q.knots;
  if (p > SP.MAX_DEG || U.length !== P.length + p + 1) return [];
  const c = { deg: p, knots: U, poles: P, ...(q.w && q.w.some((v) => v !== q.w[0]) ? { w: q.w } : {}) };
  // cut where the curve itself breaks (a knot repeated more than the degree)
  const cuts = [q.t0];
  for (let i = p + 1; i < U.length - p - 1; i++) if (U[i] > q.t0 && U[i] < q.t1 && U[i] !== cuts[cuts.length - 1] && U.filter((v) => v === U[i]).length > p) cuts.push(U[i]);
  cuts.push(q.t1);
  const clamped = cuts.length === 2 && q.t0 === U[0] && q.t1 === U[U.length - 1] && U[p] === U[0] && U[U.length - 1 - p] === U[U.length - 1];
  const out = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const s = clamped ? c : SP.segment(c, cuts[i], cuts[i + 1]);
    let w = s.w || null;
    if (w) {   // scaling every weight alike leaves the curve as it is
      const m = Math.sqrt(Math.min(...w) * Math.max(...w));
      if (!(Math.max(...w) / Math.min(...w) <= 1e8)) return [];
      w = w.some((v) => v !== w[0]) ? w.map((v) => v / m) : null;
    }
    const { knots } = SP.normalizeKnots(s);
    const deg = s.deg, n = s.poles.length;
    const uniform = SP.clampedUniform(n, deg);
    const plain = uniform.every((v, k) => Math.abs(v - knots[k]) < 1e-12);
    if (!plain && SP.knotProblem(knots, n, deg)) return [];
    out.push({ k: 'nurbs', P: s.poles.map((v) => [v[0], v[1]]), deg, w, knots: plain ? null : knots });
  }
  return out;
}

export function toSketch(curves, plane) {
  const F = plane;
  const at = (p) => { const d = sub(p, F.o); return [dot(d, F.x), dot(d, F.y)]; };
  const dir = (v) => [dot(v, F.x), dot(v, F.y)];
  const made = [];
  let unfit = 0;
  for (const q of F.inside.slice(0, MAX_CURVES + 1)) {
    if (q.type === 'line') made.push({ k: 'line', a: at(q.a), b: at(q.b) });
    else if (q.type === 'spline') {
      const pieces = splinePieces(q, q.poles.map(at));
      if (!pieces.length) unfit++;
      made.push(...pieces);
    } else {
      const y = cross(q.n, q.x), a = q.r ?? q.a, b = q.r ?? q.b;
      const whole = q.type === 'circle';
      made.push({ k: 'ell', c: at(q.c), u: dir(q.x.map((v) => v * a)), v: dir(y.map((v) => v * b)), t0: whole ? 0 : q.t0, t1: whole ? 2 * Math.PI : q.t1 });
    }
  }
  const box = made.length ? boundsOf(made) : { x0: 0, y0: 0, x1: 0, y1: 0 };
  const shift = (p) => [p[0] - box.x0, p[1] - box.y0];
  const out = made.map((q) => (q.k === 'line' ? { ...q, a: shift(q.a), b: shift(q.b) } : q.k === 'nurbs' ? { ...q, P: q.P.map(shift) } : { ...q, c: shift(q.c) }));
  const w = box.x1 - box.x0, h = box.y1 - box.y0;
  const anchor = shift(at((F.inside[0] || { start: F.o }).start));
  // (a single upright line has no width: the width box scales by it, so it keeps a trace of one)
  return { curves: out, size: { w: w > 0 ? w : h * 1e-9, h }, anchor, unit: 'file', skipped: {}, count: out.length, unfit, outside: F.outside };
}
