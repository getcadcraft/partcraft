/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-freehand.js — a drawn stroke made into a few ordinary sketch curves (0.14 MW.273). DOM-free, 64-bit.
 *
 * fitStroke(samples, tol, opts) → { kind, runs, closed, points, tol, raised }
 *   samples  [[x, y], …] in sketch units, in the order drawn; tol the furthest a sample may lie from the result.
 *   kind     'line' | 'arc' | 'circle' | 'spline', or 'chain' (several runs); null when there is no stroke to speak of.
 *   runs     { kind: 'line', a, b } · { kind: 'arc', c, r, a, b, ccw } (a to b as drawn) · { kind: 'circle', c, r }
 *            { kind: 'spline', pts, closed } (a fit spline through pts: sketch-spline.js's own interpolation)
 *   opts     reach (ends this close close the stroke), span (the length a corner is judged over), keep (one spline, no
 *            recognition), max (points one stroke may have: tol is raised to meet it, `raised` then true).
 * Steps: drop repeated samples, close the ring, split at corners, and for each run try a line, then an arc or circle
 * (least squares), else a spline through as few of the samples as keeps every sample within tol.
 * addStroke(sk, fit, opts) puts the runs in a sketch with coincident relations where they meet.
 */
import * as S from './sketch.js';
import * as SP from './sketch-spline.js';

export const MAX_POINTS = 24;
const CORNER = 45 * Math.PI / 180;   // a turn sharper than this over `span` may be a corner
const SHARP = 0.7;                   // … and is one when most of the turn over twice the span is already there
const TAU = 2 * Math.PI;

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

export function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const u = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
}

/** Do a stroke's two ends meet? */
export const closeIfNear = (start, end, reach) => dist(start, end) <= reach;

/** Repeated samples gone (nearer than `min`), long gaps filled in (no step over `max`); the two ends stay exact. */
function prepare(samples, min, max) {
  const kept = [];
  for (const p of samples) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    if (!kept.length || dist(kept[kept.length - 1], p) > min) kept.push([p[0], p[1]]);
  }
  const last = samples[samples.length - 1];
  if (kept.length > 1 && last) kept[kept.length - 1] = [last[0], last[1]];
  if (kept.length < 2) return kept;
  let total = 0;
  for (let i = 1; i < kept.length; i++) total += dist(kept[i - 1], kept[i]);
  const step = Math.max(max, total / 1500);
  const out = [kept[0]];
  for (let i = 1; i < kept.length; i++) {
    const a = kept[i - 1], b = kept[i], n = Math.ceil(dist(a, b) / step);
    for (let k = 1; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    out.push(b);
  }
  return out;
}

const lengths = (P) => { const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + dist(P[i - 1], P[i])); return s; };

/** Indices of the corners of a stroke (closed = a ring whose last sample is not repeated). */
export function corners(P, span, closed = false) {
  const n = P.length;
  if (n < 3) return [];
  const s = lengths(P), total = s[n - 1] + (closed ? dist(P[n - 1], P[0]) : 0);
  const at = (u) => {   // the point at arc length u
    if (closed) u = ((u % total) + total) % total;
    if (u >= s[n - 1]) {
      if (!closed) return P[n - 1];
      const f = total > s[n - 1] ? (u - s[n - 1]) / (total - s[n - 1]) : 0;
      return [P[n - 1][0] + (P[0][0] - P[n - 1][0]) * f, P[n - 1][1] + (P[0][1] - P[n - 1][1]) * f];
    }
    if (u <= 0) return P[0];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= u) lo = m; else hi = m; }
    const f = (u - s[lo]) / ((s[hi] - s[lo]) || 1);
    return [P[lo][0] + (P[hi][0] - P[lo][0]) * f, P[lo][1] + (P[hi][1] - P[lo][1]) * f];
  };
  const turn = (i, w) => {
    const a = at(s[i] - w), b = at(s[i] + w), p = P[i];
    const d = Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]);
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  };
  const found = [];
  for (let i = 0; i < n; i++) {
    if (!closed && (s[i] < span || total - s[i] < span)) continue;   // a hook at an end is not a corner
    const a = turn(i, span);
    if (a <= CORNER) continue;
    const wide = closed ? Math.min(2 * span, total / 4) : Math.min(2 * span, s[i], total - s[i]);
    if (a < SHARP * turn(i, wide)) continue;
    found.push({ i, a, s: s[i] });
  }
  // the sharpest of the samples round one bend
  const apart = (x, y) => { const d = Math.abs(x - y); return closed ? Math.min(d, total - d) : d; };
  const out = [];
  for (const c of [...found].sort((x, y) => y.a - x.a || x.i - y.i)) if (out.every((o) => apart(o.s, c.s) > 1.5 * span)) out.push(c);
  return out.map((c) => c.i).sort((a, b) => a - b);
}

// ---------------------------------------------------------------- line, circle, arc

const fitsLine = (P, tol) => { const a = P[0], b = P[P.length - 1]; return dist(a, b) > 2 * tol && P.every((p) => segDist(p, a, b) <= tol); };

/** Least-squares circle: the algebraic fit, then Gauss–Newton on the true distances. → { c, r } or null. */
export function fitCircle(P) {
  const n = P.length;
  if (n < 3) return null;
  let mx = 0, my = 0;
  for (const p of P) { mx += p[0] / n; my += p[1] / n; }
  let uu = 0, vv = 0, uv = 0, uz = 0, vz = 0;
  for (const p of P) {
    const u = p[0] - mx, v = p[1] - my, z = u * u + v * v;
    uu += u * u; vv += v * v; uv += u * v; uz += u * z; vz += v * z;
  }
  const det = uu * vv - uv * uv;
  if (!(Math.abs(det) > 1e-12 * (uu + vv) ** 2)) return null;
  let cx = mx + (uz * vv - vz * uv) / (2 * det), cy = my + (vz * uu - uz * uv) / (2 * det);
  const radius = () => { let r = 0; for (const p of P) r += Math.hypot(p[0] - cx, p[1] - cy) / n; return r; };
  for (let it = 0; it < 8; it++) {
    // minimise Σ (|p − c| − mean)² over c
    const g = P.map((p) => { const d = Math.hypot(p[0] - cx, p[1] - cy) || 1e-300; return [d, (cx - p[0]) / d, (cy - p[1]) / d]; });
    let md = 0, mgx = 0, mgy = 0;
    for (const [d, x, y] of g) { md += d / n; mgx += x / n; mgy += y / n; }
    let a = 0, b = 0, c = 0, ex = 0, ey = 0;
    for (const [d, x, y] of g) { const jx = x - mgx, jy = y - mgy, e = d - md; a += jx * jx; b += jx * jy; c += jy * jy; ex += jx * e; ey += jy * e; }
    const D = a * c - b * b;
    if (!(Math.abs(D) > 1e-300)) break;
    const dx = (c * ex - b * ey) / D, dy = (a * ey - b * ex) / D;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) break;
    cx -= dx; cy -= dy;
    if (Math.hypot(dx, dy) < 1e-12 * radius()) break;
  }
  const r = radius();
  return Number.isFinite(r) && r > 0 ? { c: [cx, cy], r } : null;
}

/** How far round c the samples travel, and how far they ever step backwards (radians). */
function travel(P, c) {
  let sum = 0, prev = Math.atan2(P[0][1] - c[1], P[0][0] - c[0]), hi = 0, lo = 0, back = 0;
  const steps = [];
  for (let i = 1; i < P.length; i++) {
    const a = Math.atan2(P[i][1] - c[1], P[i][0] - c[0]);
    let d = a - prev; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
    prev = a; sum += d; steps.push(sum);
  }
  for (const u of steps) {
    if (sum >= 0) { hi = Math.max(hi, u); back = Math.max(back, hi - u); }
    else { lo = Math.min(lo, u); back = Math.max(back, u - lo); }
  }
  return { sum, back };
}

function circleRun(P, tol) {
  const f = fitCircle(P);
  if (!f || f.r < 2 * tol || !P.every((p) => Math.abs(dist(p, f.c) - f.r) <= tol)) return null;
  const { sum, back } = travel([...P, P[0]], f.c);
  return Math.abs(sum) > 1.7 * Math.PI && back * f.r <= 2 * tol ? { kind: 'circle', c: f.c, r: f.r } : null;
}

/** An arc through the run's own two ends (so that neighbours meet it): the centre slides on the chord's bisector. */
function arcRun(P, tol) {
  const a = P[0], b = P[P.length - 1], half = dist(a, b) / 2;
  const free = fitCircle(P);
  if (!free || !(half > tol)) return null;
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], nx = (a[1] - b[1]) / (2 * half), ny = (b[0] - a[0]) / (2 * half);
  let h = (free.c[0] - m[0]) * nx + (free.c[1] - m[1]) * ny;
  for (let it = 0; it < 20; it++) {
    const cx = m[0] + h * nx, cy = m[1] + h * ny, r = Math.hypot(half, h);
    let jj = 0, je = 0;
    for (const p of P) {
      const d = Math.hypot(p[0] - cx, p[1] - cy) || 1e-300;
      const j = ((cx - p[0]) * nx + (cy - p[1]) * ny) / d - h / r, e = d - r;
      jj += j * j; je += j * e;
    }
    const dh = jj > 0 ? je / jj : 0;
    if (!Number.isFinite(dh)) break;
    h -= dh;
    if (Math.abs(dh) < 1e-12 * r) break;
  }
  const c = [m[0] + h * nx, m[1] + h * ny], r = Math.hypot(half, h);
  if (!(r < 40 * half) || !P.every((p) => Math.abs(dist(p, c) - r) <= tol)) return null;
  const { sum, back } = travel(P, c);
  if (!(Math.abs(sum) > 0.2 && Math.abs(sum) < 1.96 * Math.PI) || back * r > 2 * tol) return null;
  return { kind: 'arc', c, r, a, b, ccw: sum > 0 };
}

// ---------------------------------------------------------------- spline

const PER_SPAN = 24;

/**
 * The span of the spline through P[keep] that strays furthest: → { dev, add } with add the sample to put in next
 * (−1 when that span has no sample left). Measured both ways, so a curve cannot bulge between its points.
 */
function worstSpan(P, keep, closed, tol) {
  const n = P.length, Q = keep.map((i) => P[i]);
  let tess;
  try { tess = SP.tessellate(SP.interpFit(Q, { closed }), PER_SPAN); } catch { return { dev: Infinity, add: -1 }; }
  const spans = closed ? keep.length : keep.length - 1;
  const range = (k) => { const i0 = keep[k], i1 = k + 1 < keep.length ? keep[k + 1] : keep[0] + n; return [i0, i1]; };
  const sample = (i) => P[((i % n) + n) % n];
  const wrap = (k) => (closed ? ((k % spans) + spans) % spans : k);
  const near = (p, k) => {
    let best = Infinity;
    for (let d = -1; d <= 1; d++) {
      const j = wrap(k + d);
      if (j < 0 || j >= spans) continue;
      for (let t = j * PER_SPAN; t < (j + 1) * PER_SPAN; t++) best = Math.min(best, segDist(p, tess[t], tess[t + 1]));
    }
    return best;
  };
  let worst = { dev: 0, add: -1 };
  for (let k = 0; k < spans; k++) {
    const [i0, i1] = range(k);
    let dev = 0, add = -1;
    for (let i = i0; i <= i1; i++) { const d = near(sample(i), k); if (d > dev) { dev = d; add = i > i0 && i < i1 ? i % n : -1; } }
    let out = 0;
    const lo = closed ? i0 - 4 : Math.max(0, i0 - 4), hi = closed ? i1 + 4 : Math.min(n - 1, i1 + 4);
    for (let t = k * PER_SPAN + 1; t < (k + 1) * PER_SPAN; t += 2) {
      let d = Infinity;
      for (let i = lo; i < hi; i++) d = Math.min(d, segDist(tess[t], sample(i), sample(i + 1)));
      out = Math.max(out, d);
    }
    if (out > Math.max(dev, 1.5 * tol)) { dev = out / 1.5; add = -1; }
    if (add < 0 && i1 - i0 > 1) add = ((i0 + i1) >> 1) % n;
    if (dev > worst.dev && (add >= 0 || dev > tol)) worst = { dev, add };
  }
  return worst;
}

/** → { kind: 'spline', pts, closed } through at most `max` of the samples, or null when that is not enough. */
function splineRun(P, tol, closed, max) {
  const n = P.length;
  const least = closed ? 4 : 3;
  const s = lengths(P);
  const atLength = (u) => { let i = 0; while (i < n - 1 && s[i] < u) i++; return i; };
  const first = closed ? [0, 1, 2, 3].map((k) => atLength(k * (s[n - 1] + dist(P[n - 1], P[0])) / 4)) : [0, atLength(s[n - 1] / 2), n - 1];
  let keep = [...new Set(first)].sort((a, b) => a - b);
  if (n <= least) keep = P.map((p, i) => i);
  const skipped = new Set();
  for (;;) {
    const w = worstSpan(P, keep, closed, tol);
    if (w.dev <= tol) break;
    if (w.add < 0 || keep.includes(w.add) || skipped.has(w.add)) break;   // nothing left to add: the samples are all in
    if (keep.length >= max) return null;
    skipped.add(w.add);
    keep = [...keep, w.add].sort((a, b) => a - b);
  }
  // take out the points the curve does not need (open: the ends stay; closed: sample 0, the stroke's start, stays)
  for (let k = keep.length - (closed ? 1 : 2); k >= 1 && keep.length > least; k--) {
    const less = keep.filter((_, i) => i !== k);
    if (worstSpan(P, less, closed, tol).dev <= tol) keep = less;
  }
  if (keep.length > max || keep.length < (closed ? 3 : 2)) return null;
  return { kind: 'spline', pts: keep.map((i) => P[i].slice()), closed };
}

// ---------------------------------------------------------------- the stroke

const pointsOfRun = (r) => (r.kind === 'line' ? 2 : r.kind === 'arc' ? 3 : r.kind === 'circle' ? 1 : r.pts.length);

function attempt(samples, tol, { reach, span, keep, max }) {
  let P = prepare(samples, 0.05 * tol, Math.max(0.8 * tol, 1e-12));
  if (P.length < 2) return null;
  let s = lengths(P);
  const total = s[s.length - 1];
  if (!(total > 2 * tol)) return null;
  let closed = P.length > 5 && total > 3 * reach && closeIfNear(P[0], P[P.length - 1], reach);
  if (!closed && total > 6 * reach) {   // the ends ran past each other
    let best = -1, d = reach;
    for (let i = P.length - 1; i > 0 && total - s[i] < Math.min(4 * reach, total / 5); i--) { const q = dist(P[i], P[0]); if (q <= d) { d = q; best = i; } }
    if (best > 0) { P = P.slice(0, best + 1); closed = true; }
  }
  if (closed && dist(P[P.length - 1], P[0]) <= 0.5 * tol) P = P.slice(0, -1);
  const room = max + 1;
  if (keep) {
    const r = splineRun(P, tol, closed, room);
    return r && { runs: [r], closed };
  }
  let cs = corners(P, span, closed);
  if (cs.length > max / 2) cs = [];   // too jagged to keep corner by corner within the points allowed
  if (closed) {
    if (cs.length < 2) {
      const circle = circleRun(P, tol);
      if (circle) return { runs: [circle], closed };
    }
    if (!cs.length) { const r = splineRun(P, tol, true, room); return r && { runs: [r], closed }; }
  }
  // the runs between the corners (a ring starts at its first corner; a ring with one corner is cut again opposite it)
  let ring = P, cuts;
  if (closed) {
    const at = cs[0];
    ring = [...P.slice(at), ...P.slice(0, at)];
    ring.push(ring[0].slice());
    cuts = cs.map((i) => i - at);
    if (cuts.length === 1) {
      let far = 0;
      for (let i = 1; i < ring.length - 1; i++) if (dist(ring[i], ring[0]) > dist(ring[far], ring[0])) far = i;
      cuts.push(far);
    }
    cuts.push(ring.length - 1);
  } else cuts = [0, ...cs, P.length - 1];
  const runs = [];
  for (let k = 0; k + 1 < cuts.length; k++) {
    const run = ring.slice(cuts[k], cuts[k + 1] + 1);
    if (run.length < 2) continue;
    const r = fitsLine(run, tol) ? { kind: 'line', a: run[0], b: run[run.length - 1] } : arcRun(run, tol) || splineRun(run, tol, false, room);
    if (!r) return null;
    runs.push(r);
    if (runs.length > max) return null;
  }
  return runs.length ? { runs, closed } : null;
}

export function fitStroke(samples, tol, { reach = 4 * tol, span = 2.5 * tol, keep = false, max = MAX_POINTS } = {}) {
  if (!(tol > 0) || !Array.isArray(samples) || samples.length < 2) return null;
  let box = 0;
  for (const p of samples) box = Math.max(box, dist(p, samples[0]));
  if (!(box > 2 * tol)) return null;   // a tap
  let t = tol;
  for (let i = 0; i < 24 && t < box; i++, t *= 1.3) {   // the corner span stays: a looser fit must not invent corners
    const r = attempt(samples, t, { reach, span, keep, max });
    if (!r) continue;
    // points as they are drawn: where two runs meet counts once
    const meets = r.runs.length > 1 ? r.runs.length - (r.closed ? 0 : 1) : 0;
    const points = r.runs.reduce((n, q) => n + pointsOfRun(q), 0) - meets;
    if (points > max) continue;
    return { kind: r.runs.length > 1 ? 'chain' : r.runs[0].kind, runs: r.runs, closed: r.closed, points, tol: t, raised: i > 0 };
  }
  return null;
}

// ---------------------------------------------------------------- into the sketch

/**
 * Add a fit's runs to a sketch. start / end: ids of existing points the stroke began or finished on. auto false: no
 * relations (as the other drawing tools when "relations as you draw" is off). → { ids, joined }.
 */
export function addStroke(sk, fit, { start = null, end = null, auto = true } = {}) {
  const ids = [], ends = [];
  for (const r of fit.runs) {
    if (r.kind === 'line') {
      const l = S.addLine(sk, r.a, r.b);
      ids.push(l.id); ends.push([l.p1, l.p2]);
    } else if (r.kind === 'arc') {
      // the sketch's arcs run anticlockwise from s to e
      const a = S.addArc(sk, r.c, r.ccw ? r.a : r.b, r.ccw ? r.b : r.a);
      ids.push(a.id); ends.push(r.ccw ? [a.s, a.e] : [a.e, a.s]);
    } else if (r.kind === 'circle') {
      ids.push(S.addCircle(sk, r.c, r.r).id); ends.push(null);
    } else {
      const sp = S.addSpline(sk, r.pts, { kind: 'fit', closed: r.closed });
      ids.push(sp.id); ends.push(r.closed ? [sp.pts[0], sp.pts[0]] : [sp.pts[0], sp.pts[sp.pts.length - 1]]);
    }
  }
  let joined = 0;
  if (!auto) return { ids, joined };
  const join = (a, b) => { try { S.addConstraint(sk, 'coincident', [a, b]); return true; } catch { return false; } };
  for (let i = 1; i < ends.length; i++) if (ends[i - 1] && ends[i]) join(ends[i - 1][1], ends[i][0]);
  if (fit.closed && fit.runs.length > 1) join(ends[ends.length - 1][1], ends[0][0]);
  // the points of the new curves that can sit on an old one
  const mine = ends.flatMap((e) => (e ? e : []));
  const on = (ref, fallback) => {
    const q = ref && S.pointXY(sk, ref);
    if (!q) return;
    let best = fallback, d = Infinity;
    for (const id of fit.closed ? mine : [fallback]) { const g = dist(S.pointXY(sk, id), q); if (g < d) { d = g; best = id; } }
    if (best && dist(S.pointXY(sk, best), q) <= 1e-9 * Math.max(1, Math.abs(q[0]), Math.abs(q[1])) && join(best, ref)) joined++;
  };
  if (fit.closed) on(start || end, mine[0]);   // a closed stroke needs one tie to an old point, not two
  else { on(start, ends[0]?.[0]); on(end, ends[ends.length - 1]?.[1]); }
  return { ids, joined };
}

/** The points a stroke may start or finish on: the origin, curve ends and loose points (not centres). */
export function endPoints(sk) {
  const out = [S.ORIGIN];
  for (const e of sk.entities) {
    if (e.type === 'line') out.push(e.p1, e.p2);
    else if (e.type === 'arc' || (e.type === 'ellipse' && e.s)) out.push(e.s, e.e);
    else if (e.type === 'conic') out.push(e.p0, e.p1);
    else if (e.type === 'spline' && !e.closed) out.push(e.pts[0], e.pts[e.pts.length - 1]);
  }
  for (const p of S.loosePoints(sk)) out.push(p.id);
  return out;
}
