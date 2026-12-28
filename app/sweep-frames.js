/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sweep-frames.js — 0.16 MW.943: the frames of a Sweep along any path (splines, closed loops, paths in space). DOM-free math only;
 * krn-build.js makes the solids from what is computed here.
 *
 *   piece: { kind: 'line', a, b } · { kind: 'arc', a, c, n, r, sweep } (counter-clockwise about n from a) ·
 *          { kind: 'param', lo, hi, d(u) → [point, derivative] }
 *   mode:  'rmf'   least turning (double reflection, Wang et al. 2008); a closed loop's leftover roll is spread along its length
 *          'fixed' the profile stays parallel to how it was drawn
 *          'up'    the profile's sideways axis stays square to `up`
 *          'guide' the profile leans toward the guide curve all the way
 * A corner (the tangent jumps) splits the path into runs; the two runs meet on the plane that halves the corner (a miter).
 */
import * as V from './vec.js';

const DEG = Math.PI / 180;
export const CORNER = 0.05 * DEG;
const STEP = 9 * DEG;
export const MAX_STATIONS = 600;

export class SweepProblem extends Error { constructor(why, s = 0, at = null) { super('sweep: ' + why); this.why = why; this.s = s; this.at = at; } }   // i18n-ignore: the caller words `why`

const rot = (v, n, ang) => V.add(V.add(V.mul(v, Math.cos(ang)), V.mul(V.cross(n, v), Math.sin(ang))), V.mul(n, V.dot(n, v) * (1 - Math.cos(ang))));
const angle = (a, b) => Math.atan2(V.len(V.cross(a, b)), V.dot(a, b));
const perp = (v, t) => V.sub(v, V.mul(t, V.dot(v, t)));
const anyPerp = (t) => V.norm(V.cross(Math.abs(t[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], t));
const dist = (a, b) => V.len(V.sub(a, b));

/** A piece by arc length: { len, at(s) → { p, t } }. */
export function walker(piece) {
  if (piece.kind === 'line') {
    const len = dist(piece.a, piece.b), t = V.norm(V.sub(piece.b, piece.a));
    return { len, at: (s) => ({ p: V.add(piece.a, V.mul(t, s)), t }) };
  }
  if (piece.kind === 'arc') {
    const n = V.norm(piece.n), v0 = V.sub(piece.a, piece.c), len = piece.r * piece.sweep;
    return { len, at: (s) => { const v = rot(v0, n, s / piece.r); return { p: V.add(piece.c, v), t: V.norm(V.cross(n, v)) }; } };
  }
  const N = 512, us = [], cum = [0], h = (piece.hi - piece.lo) / N;
  const speed = (u) => V.len(piece.d(u)[1]);
  for (let i = 0; i <= N; i++) us.push(piece.lo + h * i);
  for (let i = 0; i < N; i++) cum.push(cum[i] + h / 6 * (speed(us[i] + 1e-9 * h) + 4 * speed(us[i] + h / 2) + speed(us[i + 1] - 1e-9 * h)));
  const len = cum[N];
  return {
    len,
    at: (s) => {
      let lo = 0, hi = N;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
      const u = us[lo] + h * Math.max(0, Math.min(1, (s - cum[lo]) / Math.max(1e-300, cum[lo + 1] - cum[lo])));
      const [p, d] = piece.d(u);
      let t = d;
      if (V.len(t) < 1e-12) t = V.sub(piece.d(Math.min(piece.hi, u + 1e-6 * h))[0], piece.d(Math.max(piece.lo, u - 1e-6 * h))[0]);
      return { p, t: V.norm(t) };
    },
  };
}

/** The piece walked the other way. */
export function reversed(piece) {
  if (piece.kind === 'line') return { kind: 'line', a: piece.b, b: piece.a };
  if (piece.kind === 'arc') { const n = V.norm(piece.n), end = V.add(piece.c, rot(V.sub(piece.a, piece.c), n, piece.sweep)); return { ...piece, a: end, b: piece.a, n: V.mul(n, -1) }; }
  return { ...piece, d: (u) => { const [p, d] = piece.d(piece.lo + piece.hi - u); return [p, V.mul(d, -1)]; } };
}

/** The part of a piece between arc lengths s0 and s1. */
export function slice(piece, s0, s1) {
  const w = walker(piece);
  if (piece.kind === 'line') return { kind: 'line', a: w.at(s0).p, b: w.at(s1).p };
  if (piece.kind === 'arc') return { ...piece, a: w.at(s0).p, b: w.at(s1).p, sweep: (s1 - s0) / piece.r };
  const uAt = (s) => {   // the parameter at arc length s, by bisection on the walker's own measure
    const target = w.at(s).p;
    let best = piece.lo, bd = Infinity;
    for (let i = 0; i <= 2048; i++) { const u = piece.lo + (piece.hi - piece.lo) * i / 2048, d = dist(piece.d(u)[0], target); if (d < bd) { bd = d; best = u; } }
    let step = (piece.hi - piece.lo) / 2048;
    for (let i = 0; i < 40; i++) { step /= 2; for (const u of [best - step, best + step]) if (u >= piece.lo && u <= piece.hi) { const d = dist(piece.d(u)[0], target); if (d < bd) { bd = d; best = u; } } }
    return best;
  };
  return { ...piece, lo: s0 > 0 ? uAt(s0) : piece.lo, hi: s1 < w.len - 1e-9 * w.len ? uAt(s1) : piece.hi };
}

/**
 * Where a path crosses the profile's plane, the crossing nearest `near`: → { i (piece), s } or null. A closed path starts there.
 */
export function planeCrossing(pieces, o, n, near, tol) {
  let best = null;
  pieces.forEach((piece, i) => {
    const w = walker(piece), N = 200, f = (s) => V.dot(V.sub(w.at(s).p, o), n);
    let a = f(0);
    for (let k = 1; k <= N; k++) {
      const s0 = w.len * (k - 1) / N, s1 = w.len * k / N, b = f(s1);
      let s = null;
      if (Math.abs(a) <= tol) s = s0;
      else if (a * b < 0) { let lo = s0, hi = s1; for (let it = 0; it < 60; it++) { const m = (lo + hi) / 2; if (f(m) * a > 0) lo = m; else hi = m; } s = (lo + hi) / 2; }
      a = b;
      if (s === null) continue;
      const at = w.at(s);
      if (Math.abs(V.dot(at.t, n)) < 0.2) continue;   // a path running in the plane does not cross it
      const d = dist(at.p, near);
      if (!best || d < best.d) best = { i, s, d };
    }
  });
  return best;
}

/** The nearest point of the guide in the plane square to the path at p, following on from `prev`. */
function guidePoint(guide, p, t, prev) {
  let best = null, bd = Infinity;
  const ref = prev || p;
  for (let i = 0; i + 1 < guide.length; i++) {
    const a = V.dot(V.sub(guide[i], p), t), b = V.dot(V.sub(guide[i + 1], p), t);
    if (a * b > 0 || a === b) continue;
    const q = V.add(guide[i], V.mul(V.sub(guide[i + 1], guide[i]), a / (a - b))), d = dist(q, ref);
    if (d < bd) { bd = d; best = q; }
  }
  if (best) return best;
  for (const q of guide) { const d = dist(q, p); if (d < bd) { bd = d; best = q; } }
  return best;
}

function stretches(piece) {
  if (piece.kind !== 'param') return [piece];
  const w = walker(piece), N = 720;
  let turn = 0, t = w.at(0).t;
  for (let i = 1; i <= N; i++) { const next = w.at(w.len * i / N).t; turn += angle(t, next); t = next; }
  const n = Math.min(400, Math.ceil(turn / (100 * DEG)));
  if (n < 2) return [piece];
  const h = (piece.hi - piece.lo) / n;
  return Array.from({ length: n }, (_, i) => ({ ...piece, lo: piece.lo + h * i, hi: i === n - 1 ? piece.hi : piece.lo + h * (i + 1) }));
}

/**
 * The path's frames. → { length, closed, runs: [{ pieces: [{ piece, s0, len, stations }], start: miterNormal|null, end }], first }
 * A station is { p, t, u, v, s, roll (twist angle), k (size) }; a point of the profile is carried by place().
 */
export function sweepFrames(input, { closed = false, mode = 'rmf', up = [0, 1, 0], guide = null, twist = 0, scale = 1 } = {}) {
  // one closed piece is walked as two, so a loop always has two ends to join
  // a curve that turns a long way (a spiral of several turns) is walked in stretches of a quarter turn or so: each is skinned on its own
  let pieces = input.flatMap(stretches);
  const lens = pieces.map((p) => walker(p).len);
  if (closed && pieces.length === 1) { pieces = [slice(pieces[0], 0, lens[0] / 2), slice(pieces[0], lens[0] / 2, lens[0])]; }
  const ws = pieces.map(walker), length = ws.reduce((a, w) => a + w.len, 0);
  const samples = ws.map((w, i) => {
    const pc = pieces[i];
    const n = pc.kind === 'line' ? 24 : pc.kind === 'arc' ? Math.max(12, Math.ceil(pc.sweep / (1.5 * DEG))) : 360;
    return Array.from({ length: n + 1 }, (_, k) => { const s = w.len * k / n, a = w.at(s); return { p: a.p, t: a.t, ls: s }; });
  });
  let s0 = 0;
  samples.forEach((list, i) => { for (const q of list) q.s = s0 + q.ls; s0 += ws[i].len; });
  const t0 = samples[0][0].t;
  // the least-turning frame first: every other mode starts from it where it has nothing better
  let u = anyPerp(t0), prev = null;
  for (const list of samples) {
    for (const q of list) {
      if (prev) {
        const v1 = V.sub(q.p, prev.p), c1 = V.dot(v1, v1);
        if (q.ls === 0 || c1 < 1e-24) u = angle(prev.t, q.t) > 1e-12 ? rot(u, V.norm(V.cross(prev.t, q.t)), angle(prev.t, q.t)) : u;   // a joint: the smallest turn
        else {
          const rL = V.sub(u, V.mul(v1, 2 / c1 * V.dot(v1, u))), tL = V.sub(prev.t, V.mul(v1, 2 / c1 * V.dot(v1, prev.t)));
          const v2 = V.sub(q.t, tL), c2 = V.dot(v2, v2);
          u = c2 < 1e-24 ? rL : V.sub(rL, V.mul(v2, 2 / c2 * V.dot(v2, rL)));
        }
        u = V.norm(perp(u, q.t));
      }
      q.u = u; prev = q;
    }
  }
  if (mode === 'rmf' && closed) {
    const last = prev, turn = angle(last.t, t0), back = turn > 1e-12 ? rot(last.u, V.norm(V.cross(last.t, t0)), turn) : last.u;
    const u0 = samples[0][0].u, roll = Math.atan2(V.dot(back, V.cross(t0, u0)), V.dot(back, u0));
    if (Math.abs(roll) > 1e-9) for (const list of samples) for (const q of list) q.u = rot(q.u, q.t, -roll * q.s / length);
  }
  let gp = null;
  const u00 = samples[0][0].u, v00 = V.cross(t0, u00);
  for (const list of samples) for (const q of list) {
    if (mode === 'fixed') {
      if (V.dot(q.t, t0) < 0.05) throw new SweepProblem('fixed_turns', q.s, q.p);
      q.u = u00; q.v = v00; continue;
    }
    if (mode === 'up') {
      const side = V.cross(V.norm(up), q.t);
      if (V.len(side) < 0.02) throw new SweepProblem('up_along', q.s, q.p);
      q.u = V.norm(side);
    } else if (mode === 'guide') {
      gp = guidePoint(guide, q.p, q.t, gp);
      const w = perp(V.sub(gp, q.p), q.t);
      if (!(V.len(w) > 1e-6 * Math.max(1, length))) throw new SweepProblem('guide_on_path', q.s, q.p);
      q.u = V.norm(w);
    }
    q.v = V.cross(q.t, q.u);
  }
  // the miter at every joint where the tangent jumps
  const m = pieces.length, miter = [];   // miter[i]: the plane's normal at the joint after piece i, or null
  for (let i = 0; i < m; i++) {
    if (i === m - 1 && !closed) { miter.push(null); continue; }
    const a = samples[i][samples[i].length - 1], b = samples[(i + 1) % m][0], turn = angle(a.t, b.t);
    if (turn > 170 * DEG) throw new SweepProblem('doubles_back', a.s, a.p);
    miter.push(turn > CORNER ? V.norm(V.add(a.t, b.t)) : null);
  }
  const at = (q) => ({ p: q.p, t: q.t, u: q.u, v: q.v, s: q.s, roll: twist * DEG * q.s / length, k: 1 + (scale - 1) * q.s / length });
  let count = 0;
  const built = samples.map((list, i) => {
    const stations = [at(list[0])];
    let turned = 0, ran = 0;
    for (let k = 1; k < list.length; k++) {
      const a = list[k - 1], b = list[k];
      turned += Math.max(angle(a.t, b.t), angle(a.u, b.u)) + Math.abs(twist) * DEG * (b.s - a.s) / length;
      const left = list.length - 1 - k;
      // on a curve the copies are also never far apart, so the skin follows it where it is nearly straight
      ran += b.s - a.s;
      if (left === 0 || turned >= STEP || (pieces[i].kind === 'param' && ran >= ws[i].len / 16)) { stations.push(at(b)); turned = 0; ran = 0; }
    }
    // a curve that bends, or a frame that rolls, is never skinned from its two ends alone
    if ((pieces[i].kind !== 'line' || Math.abs(twist) > 0 || angle(list[0].u, list[list.length - 1].u) > 1e-9) && stations.length < 5) stations.splice(0, stations.length, ...[0, 0.25, 0.5, 0.75, 1].map((f) => at(list[Math.round(f * (list.length - 1))])));
    count += stations.length;
    return { piece: pieces[i], s0: list[0].s, len: ws[i].len, stations, start: null, end: null };
  });
  if (count > MAX_STATIONS) throw new SweepProblem('too_long', 0, null);
  built.forEach((b, i) => {
    b.end = miter[i] ? { n: miter[i] } : null;
    b.start = i > 0 ? (miter[i - 1] ? { n: miter[i - 1] } : null) : closed && miter[m - 1] ? { n: miter[m - 1] } : null;
  });
  const runs = [];
  built.forEach((b) => { if (!runs.length || b.start) runs.push({ pieces: [b] }); else runs[runs.length - 1].pieces.push(b); });
  // a smooth joint across a closed loop's start: the last run goes on into the first
  if (closed && runs.length > 1 && !built[0].start) runs[0].pieces.unshift(...runs.pop().pieces);
  return { length, closed, runs, first: built[0].stations[0], twist, scale, mode, samples };   // samples: MW.1519 reads the frame anywhere along it
}

/** Where the profile's point X (as drawn, at the path's start) is at station st of piece b. */
export function place(frames, b, st, X) {
  const f = frames.first, d = V.sub(X, f.p), a = V.dot(d, f.u), c = V.dot(d, f.v), w = V.dot(d, f.t);
  const cs = Math.cos(st.roll), sn = Math.sin(st.roll), ra = (a * cs - c * sn) * st.k, rb = (a * sn + c * cs) * st.k;
  let q = V.add(st.p, V.add(V.mul(st.u, ra), V.add(V.mul(st.v, rb), V.mul(st.t, w))));
  if (b.start || b.end) {
    const x = b.len > 0 ? (st.s - b.s0) / b.len : 0, off = V.sub(q, st.p);
    const slide = (mt, weight) => (mt && weight > 0 ? -weight * V.dot(off, mt.n) / V.dot(st.t, mt.n) : 0);
    q = V.add(q, V.mul(st.t, slide(b.start, 1 - x) + slide(b.end, x)));
  }
  return q;
}

/**
 * Does the swept profile run into itself? `outline` = the outer loop as points (as drawn). → null, or { why, s, at }:
 * 'tight'  the path turns (or is cut at a corner) more sharply than the profile is wide there
 * 'cross'  two far-apart stretches of the sweep share space
 * `dense`: a straight piece is sampled along its length too, not at its ends alone (two straight stretches can cross in their middles).
 * Asked for when a build has already failed, to say why.
 */
export function selfHit(frames, outline, dense = false) {
  const list = frames.runs.flatMap((r) => r.pieces);
  const f = frames.first, flat = outline.map((X) => { const d = V.sub(X, f.p); return [V.dot(d, f.u), V.dot(d, f.v)]; });
  const reach = Math.max(...flat.map(([a, b]) => Math.hypot(a, b)));
  const eps = 1e-7 * Math.max(1, reach);
  const secs = [];
  for (const b of list) for (const st of b.stations) secs.push({ b, st, pts: outline.map((X) => place(frames, b, st, X)) });
  for (let i = 0; i + 1 < secs.length; i++) {
    const A = secs[i], B = secs[i + 1];
    if (A.b !== B.b) continue;
    const t = V.norm(V.add(A.st.t, B.st.t));
    for (let k = 0; k < outline.length; k++) if (V.dot(V.sub(B.pts[k], A.pts[k]), t) < -eps) return { why: 'tight', s: B.st.s, at: B.st.p };
  }
  const probes = secs.slice();
  if (dense) for (let i = 0; i + 1 < secs.length; i++) {
    const A = secs[i], B = secs[i + 1];
    if (A.b !== B.b || A.b.piece.kind !== 'line') continue;
    const n = Math.min(400, Math.ceil((B.st.s - A.st.s) / Math.max(eps, reach)));
    for (let k = 1; k < n; k++) {
      const u = k / n;
      probes.push({ st: { s: A.st.s + (B.st.s - A.st.s) * u, p: V.add(A.st.p, V.mul(V.sub(B.st.p, A.st.p), u)) }, pts: A.pts.map((X, j) => V.add(X, V.mul(V.sub(B.pts[j], X), u))) });
    }
  }
  const inside = (x, y) => {
    let hit = false;
    for (let i = 0, j = flat.length - 1; i < flat.length; j = i++) {
      const [ax, ay] = flat[i], [bx, by] = flat[j];
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
    }
    return hit;
  };
  const L = frames.length, apart = (a, b) => { const d = Math.abs(a - b); return frames.closed ? Math.min(d, L - d) : d; };
  for (const A of probes) {
    for (let j = 0; j + 1 < secs.length; j++) {
      const P = secs[j], Q = secs[j + 1];
      if (P.b !== Q.b) continue;
      const mid = (P.st.s + Q.st.s) / 2, half = (Q.st.s - P.st.s) / 2;
      if (apart(A.st.s, mid) - half <= 2.2 * reach) continue;
      const chord = V.sub(Q.st.p, P.st.p), c2 = V.dot(chord, chord), k = Math.max(P.st.k, Q.st.k);
      for (const X of A.pts) {
        const lam = V.dot(V.sub(X, P.st.p), chord) / c2;
        if (!(lam >= 0 && lam <= 1)) continue;
        const d = V.sub(X, V.add(P.st.p, V.mul(chord, lam)));
        if (V.len(d) > 1.01 * reach * k) continue;
        const st = lam < 0.5 ? P.st : Q.st, a = V.dot(d, st.u) / st.k, b = V.dot(d, st.v) / st.k;
        const c = Math.cos(st.roll), s = Math.sin(st.roll);
        if (inside((a * c + b * s) * 0.999, (-a * s + b * c) * 0.999)) return { why: 'cross', s: A.st.s, at: A.st.p };
      }
    }
  }
  return null;
}

/** A conic (arc, circle, ellipse) as an exact rational quadratic curve, so a miter's slant can be applied to its control points. */
export function asNurbs(c) {
  if (c.kind === 'nurbs') return c;
  if (c.kind === 'line') return { kind: 'nurbs', degree: 1, knots: [0, 0, 1, 1], cps: [c.a, c.b] };
  const full = c.kind === 'circle' || (c.kind === 'ellipse' && c.t0 === undefined), a0 = full ? 0 : c.t0, a1 = full ? 2 * Math.PI : c.t1;
  const rx = c.r ?? c.a, ry = c.r ?? c.b, x = V.norm(c.x), y = V.norm(c.y);
  const n = Math.max(1, Math.ceil((a1 - a0) / (Math.PI / 2) - 1e-9)), step = (a1 - a0) / n, w = Math.cos(step / 2);
  const P = (th, k) => V.add(c.c, V.add(V.mul(x, rx * Math.cos(th) * k), V.mul(y, ry * Math.sin(th) * k)));
  const cps = [P(a0, 1)], ws = [1], knots = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    cps.push(P(a0 + step * (i + 0.5), 1 / w), P(a0 + step * (i + 1), 1));
    ws.push(w, 1);
    knots.push(i + 1, i + 1);
  }
  knots.push(n);
  return { kind: 'nurbs', degree: 2, knots, cps, w: ws };
}
