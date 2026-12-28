/* SPDX-License-Identifier: Apache-2.0 */
/**
 * loft-center.js — 0.16 MW.1519: a loft whose sections follow a centerline (DOM-free; our own construction).
 *
 * The centerline is one smooth chain of lines, arcs and splines (the pieces sweep-frames.js walks, and its least-turning frame).
 * Each section stands where the centerline crosses its plane. Its loop is written in the frame there (u, v square to the curve,
 * w along it); between two stations the loops are blended as a plain loft blends its sections, and copies are put along the curve
 * where it bends. Each side face is a piecewise cubic through those copies that also takes the copies' own direction, so it stays
 * straight beside a straight piece and does not overshoot where a line runs into an arc.
 *
 *   centerPath(pieces)                       → the chain as { length, at(s, side) → { p, t, u, v, k } }
 *   centerStations(path, planes)             → { at: [s per section], reversed }   planes: [{ o, n, c, r, name }]
 *   sectionLocal(N, curves, frame)           → the curves in the frame's own coordinates
 *   centerLoops(N, path, sections, at, opts) → { stations, skin(curves) → surface, loopAt(s) }
 *   centerProblem(path, loops, stations)     → null | { s, at, radius } where the curve bends tighter than the loop is wide
 *   centerLoft(N, { pieces, rings, planes }) → { sections (matched NURBS curves), along } for loft-guided.js
 * Throws CenterRefuse(code, vars): corner · closed · miss · order · tight · sides · path (all but sides carry a place).
 */
import * as V from './vec.js';
import { walker, sweepFrames, planeCrossing, reversed } from './sweep-frames.js';
import { piecesOf } from './loft-guided.js';
import { LoftRefuse } from './loft-refuse.js';
import { innerOf, ANGLE_TOL } from './loft-through.js';   // MW.1775

const TAU = 2 * Math.PI, DEG = Math.PI / 180;
export const MAX_COPIES = 64;       // between two sections
const CHORD = 0.002;                // mm the side may leave the exactly carried loop, halfway between two copies
const TURN = 15 * DEG;              // the curve never turns further than this between two copies
const CORNER = 0.5 * DEG;

export class CenterRefuse extends Error { constructor(code, vars = {}, at = null) { super('loft centerline: ' + code); this.code = code; this.vars = vars; this.at = at; } }
const refuse = (code, vars, at) => { throw new CenterRefuse(code, vars, at); };
const where = (p) => p.map((v) => +v.toFixed(2)).join(', ');
const angle = (a, b) => Math.atan2(V.len(V.cross(a, b)), V.dot(a, b));

export function centerPath(input, { closed = false } = {}) {
  if (closed) refuse('closed', {});
  const pieces = input.slice();
  let ws = pieces.map(walker);
  for (let i = 0; i + 1 < pieces.length; i++) {
    const a = ws[i].at(ws[i].len), b = ws[i + 1].at(0);
    if (angle(a.t, b.t) > CORNER) refuse('corner', { at: where(a.p), angle: +(angle(a.t, b.t) / DEG).toFixed(1) }, a.p);
  }
  const from = [0];
  for (const w of ws) from.push(from[from.length - 1] + w.len);
  const length = from[from.length - 1];
  const samples = sweepFrames(pieces, { mode: 'rmf' }).samples.flat();
  const pieceAt = (s, side) => {
    let i = 0;
    while (i < pieces.length - 1 && (side < 0 ? s > from[i + 1] + 1e-9 * length : s >= from[i + 1] - 1e-9 * length)) i++;
    return i;
  };
  const uAt = (s, t) => {
    let lo = 0, hi = samples.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (samples[m].s <= s) lo = m; else hi = m; }
    const a = samples[lo], b = samples[hi], x = b.s > a.s ? Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s))) : 0;
    const u = V.add(V.mul(a.u, 1 - x), V.mul(b.u, x));
    return V.norm(V.sub(u, V.mul(t, V.dot(u, t))));
  };
  /** The frame at arc length s; `side` picks the piece at a joint (-1 the one before, +1 the one after). k = dt/ds. */
  const at = (s, side = 1) => {
    const i = pieceAt(s, side), w = ws[i], x = Math.min(w.len, Math.max(0, s - from[i])), here = w.at(x), pc = pieces[i];
    let k = [0, 0, 0];
    if (pc.kind === 'arc') k = V.mul(V.cross(V.norm(pc.n), here.t), 1 / pc.r);
    else if (pc.kind !== 'line') {
      const h = 1e-4 * w.len, a = Math.max(0, x - h), b = Math.min(w.len, x + h);
      k = V.mul(V.sub(w.at(b).t, w.at(a).t), 1 / (b - a));
    }
    const u = uAt(s, here.t);
    return { p: here.p, t: here.t, u, v: V.cross(here.t, u), k };
  };
  return { pieces, from, length, at };
}

/** Where every section stands on the centerline; a chain drawn from the last section to the first is walked backwards. */
export function centerStations(path, planes) {
  const found = planes.map((pl) => {
    const list = [];
    path.pieces.forEach((piece, i) => {
      const hit = planeCrossing([piece], pl.o, pl.n, pl.c, 1e-6 * Math.max(1, path.length));
      if (hit) list.push({ s: path.from[i] + hit.s, d: hit.d });
    });
    // a chain that only just ends on the plane
    for (const s of [0, path.length]) {
      const f = path.at(s, s ? -1 : 1);
      if (Math.abs(V.dot(V.sub(f.p, pl.o), pl.n)) <= 0.01 && Math.abs(V.dot(f.t, pl.n)) >= 0.2) list.push({ s, d: V.len(V.sub(f.p, pl.c)) });
    }
    list.sort((a, b) => a.d - b.d);
    const best = list[0];
    if (!best || best.d > 2 * pl.r) refuse('miss', { name: pl.name, at: where(pl.c) }, pl.c);
    return best.s;
  });
  const up = found[found.length - 1] > found[0];
  for (let i = 1; i < found.length; i++) if (!(up ? found[i] > found[i - 1] + 1e-6 : found[i] < found[i - 1] - 1e-6)) refuse('order', { name: planes[i].name, at: where(planes[i].c) }, planes[i].c);
  return { at: up ? found : found.map((s) => path.length - s), reversed: !up };
}

export function sectionLocal(N, curves, f) {
  return curves.map((c) => ({ deg: c.deg, knots: c.knots.slice(), cvs: c.cvs.map((q) => { const d = V.sub(q, f.p); return [V.dot(d, f.u), V.dot(d, f.v), V.dot(d, f.t)]; }), w: c.w ? c.w.slice() : null }));
}

/** The plain loft's blend of the local loops of one side, as homogeneous control points at any place between the sections. */
function blendOf(N, locals, lambda) {
  const degree = Math.min(3, locals.length - 1), S = N.construct.loft(locals, { degree, params: lambda }).surface;
  const n = S.knotsV.length - S.degV - 1;
  const at = (x) => {
    const span = N.basis.findSpan(n - 1, S.degV, x, S.knotsV), b = N.basis.basisFuns(span, x, S.degV, S.knotsV);
    return S.cvs.map((row, i) => {
      const h = [0, 0, 0, 0];
      b.forEach((f, j) => {
        const k = span - S.degV + j, w = S.w ? S.w[i][k] : 1, q = row[k];
        h[0] += f * w * q[0]; h[1] += f * w * q[1]; h[2] += f * w * q[2]; h[3] += f * w;
      });
      return h;
    });
  };
  return { S, at, rational: !!S.w };
}

export function centerLoops(N, path, sections, at, { start = null, end = null, mids = null, through = null } = {}) {
  const n = at.length, s0 = at[0], L = at[n - 1] - s0;
  const lambda = at.map((s) => (s - s0) / L);
  /** The blended control points of one side placed at s, with their derivative along the curve (homogeneous). */
  const place = (blend, s, side) => {
    const f = path.at(s, side), x = Math.min(1, Math.max(0, (s - s0) / L)), e = 1e-5;
    const a = Math.max(0, x - e), b = Math.min(1, x + e), H = blend.at(x), Ha = blend.at(a), Hb = blend.at(b), dl = 1 / ((b - a) * L);
    const turn = V.cross(f.t, f.k);
    return H.map((h, i) => {
      const w = h[3], dw = (Hb[i][3] - Ha[i][3]) * dl;
      const l = [h[0] / w, h[1] / w, h[2] / w];
      const dl3 = [0, 1, 2].map((q) => ((Hb[i][q] - Ha[i][q]) * dl - l[q] * dw) / w);
      const R = (q) => V.add(V.mul(f.u, q[0]), V.add(V.mul(f.v, q[1]), V.mul(f.t, q[2])));
      const r = R(l), P = V.add(f.p, r), D = V.add(f.t, V.add(V.cross(turn, r), R(dl3)));
      return { P, D, w, dw };
    });
  };
  const curvesAt = (i) => sections.map((sec) => sec[i]);
  const localOf = (curves) => curves.map((c, k) => sectionLocal(N, [c], path.at(at[k], k === n - 1 ? -1 : 1))[0]);
  const blendFor = (curves) => blendOf(N, localOf(curves), lambda);
  const whole = sections[0].map((_, i) => blendFor(curvesAt(i)));

  // ---- where the copies stand: every section, every joint of the chain, then until the side follows the carried loop
  const marks = [...at, ...path.from.filter((s) => s > s0 + 1e-6 && s < at[n - 1] - 1e-6)].sort((a, b) => a - b).filter((s, i, all) => !i || s - all[i - 1] > 1e-6);
  const stations = [marks[0]];
  for (let i = 1; i < marks.length; i++) {
    const a = marks[i - 1], b = marks[i];
    let turn = 0, t = path.at(a, 1).t;
    for (let q = 1; q <= 32; q++) { const next = path.at(a + ((b - a) * q) / 32, q === 32 ? -1 : 1).t; turn += angle(t, next); t = next; }
    const parts = Math.max(1, Math.ceil(turn / TURN - 1e-9));
    for (let q = 1; q <= parts; q++) stations.push(q === parts ? b : a + ((b - a) * q) / parts);
  }
  const miss = (a, b) => {
    const h = b - a, m = (a + b) / 2;
    let worst = 0;
    for (const blend of whole) {
      const A = place(blend, a, 1), B = place(blend, b, -1), M = place(blend, m, 1);
      A.forEach((q, i) => {
        const mid = V.add(V.mul(V.add(q.P, B[i].P), 0.5), V.mul(V.sub(q.D, B[i].D), h / 8));
        worst = Math.max(worst, V.len(V.sub(mid, M[i].P)));
      });
    }
    return worst;
  };
  for (let k = 0; k < n - 1; k++) {
    const inside = () => stations.filter((s) => s > at[k] + 1e-7 && s < at[k + 1] - 1e-7).length;
    for (let i = 0; i + 1 < stations.length && inside() < MAX_COPIES;) {
      const a = stations[i], b = stations[i + 1];
      if (a >= at[k] - 1e-7 && b <= at[k + 1] + 1e-7 && b - a > 1e-3 && miss(a, b) > CHORD) stations.splice(i + 1, 0, (a + b) / 2);
      else i++;
    }
  }

  /** One side face through the carried copies. `curves`: this side's curve on every section, in the world. */
  const skin = (curves) => {
    if (start || end || through) curves = curves.map((c) => (c.w ? flatten(N, c) : c));   // these add to the points themselves
    const blend = blendFor(curves);
    const at1 = stations.map((s, k) => ({ left: k ? place(blend, s, -1) : null, right: k < stations.length - 1 ? place(blend, s, 1) : null }));
    // square / tangent: the end leaves the given way; the change dies out over the first section's own length, as a plain loft's
    for (const [cond, k, other] of [[start, 0, 1], [end, n - 1, n - 2]]) {
      if (!cond) continue;
      const len = at[other] - at[k], here = k ? at1[at1.length - 1].left : at1[0].right;
      const speed = ((cond.strength ?? 1) * (mids ? V.len(V.sub(mids[other], mids[k])) : Math.abs(len))) / Math.abs(len);
      // the side's own curve at that section, with the same control points the copies have (the blend may have raised its degree)
      const c = { deg: blend.S.degU, knots: blend.S.knotsU, cvs: here.map((q) => q.P), w: blend.rational ? here.map((q) => q.w) : null };
      const [a, b] = N.curve.domain(c), ahead = path.at(at[k], k ? -1 : 1).t;
      const delta = here.map((q, i) => {
        let g = 0;
        for (let j = 1; j <= c.deg; j++) g += c.knots[i + j];
        const x = Math.min(b, Math.max(a, g / c.deg)), der = N.curve.derivs(c, x, 1);
        let dir = V.norm(cond.dir(der[0], der[1], k));
        if (V.dot(dir, ahead) < 0) dir = V.mul(dir, -1);
        return V.sub(V.mul(dir, speed), q.D);
      });
      stations.forEach((s, j) => {
        const x = (s - at[k]) / len;
        if (x < -1e-9 || x > 1 + 1e-9) return;
        const y = Math.min(1, Math.max(0, x)), shift = len * y * (1 - y) * (1 - y), slope = 1 - 4 * y + 3 * y * y;
        for (const list of [at1[j].left, at1[j].right]) if (list) list.forEach((q, i) => {
          // at the neighboring section the change is over: the two sides of that copy already agree
          if (y >= 1 - 1e-9) return;
          q.P = V.add(q.P, V.mul(delta[i], shift));
          q.D = V.add(q.D, V.mul(delta[i], slope));
        });
      });
    }
    // MW.1775: straight through an inner section: it leaves that section along the centerline at strength × 1 mm per mm, both ways;
    // the change dies out before the neighbor sections, like an end condition's
    for (const [k, x] of (through || []).entries()) {
      if (!x) continue;
      const j0 = stations.findIndex((s) => Math.abs(s - at[k]) < 1e-9);
      for (const [other, here] of [[k - 1, at1[j0].left], [k + 1, at1[j0].right]]) {
        const len = at[other] - at[k], ahead = path.at(at[k], other > k ? 1 : -1).t;
        const delta = here.map((q) => V.sub(V.mul(ahead, x.strength), q.D));
        stations.forEach((s, j) => {
          const y = (s - at[k]) / len;
          if (y < -1e-9 || y >= 1 - 1e-9) return;
          const shift = y > 1e-9 ? len * y * (1 - y) * (1 - y) : 0, slope = y > 1e-9 ? 1 - 4 * y + 3 * y * y : 1;
          const lists = y > 1e-9 ? [at1[j].left, at1[j].right] : [here];
          for (const list of lists) if (list) list.forEach((q, i) => {
            q.P = V.add(q.P, V.mul(delta[i], shift));
            q.D = V.add(q.D, V.mul(delta[i], slope));
          });
        });
      }
    }
    const K = stations.length - 1, rows = whole.length ? at1[0].right.length : 0;
    const cvs = [], w = [];
    for (let i = 0; i < rows; i++) {
      const col = [], wc = [];
      const put = (h) => { wc.push(h[3]); col.push([h[0] / h[3], h[1] / h[3], h[2] / h[3]]); };
      const hom = (q, step) => {   // the point moved `step` along its own derivative, in homogeneous form
        const wp = V.mul(q.P, q.w), dp = V.add(V.mul(q.P, q.dw), V.mul(q.D, q.w));
        return [wp[0] + dp[0] * step, wp[1] + dp[1] * step, wp[2] + dp[2] * step, q.w + q.dw * step];
      };
      put(hom(at1[0].right[i], 0));
      for (let k = 0; k < K; k++) {
        const h = stations[k + 1] - stations[k];
        put(hom(at1[k].right[i], h / 3));
        put(hom(at1[k + 1].left[i], -h / 3));
        put(hom(at1[k + 1].left[i], 0));
      }
      cvs.push(col); w.push(wc);
    }
    const knotsV = [0, 0, 0, 0];
    for (let k = 1; k < K; k++) { const v = (stations[k] - s0) / L; knotsV.push(v, v, v); }
    knotsV.push(1, 1, 1, 1);
    return { degU: blend.S.degU, degV: 3, knotsU: blend.S.knotsU.slice(), knotsV, cvs, w: blend.rational ? w : null };
  };
  /** The blended loop at s as points in the world. */
  const loopAt = (s, per = 8) => whole.flatMap((blend) => {
    const H = blend.at(Math.min(1, Math.max(0, (s - s0) / L)));
    const c = { deg: blend.S.degU, knots: blend.S.knotsU, cvs: H.map((h) => [h[0] / h[3], h[1] / h[3], h[2] / h[3]]), w: blend.rational ? H.map((h) => h[3]) : null };
    const [a, b] = N.curve.domain(c), f = path.at(s, 1);
    return Array.from({ length: per }, (_, q) => { const p = N.curve.point(c, a + ((b - a) * q) / per); return V.add(f.p, V.add(V.mul(f.u, p[0]), V.add(V.mul(f.v, p[1]), V.mul(f.t, p[2])))); });
  });
  return { stations, lambda, length: L, start: s0, skin, loopAt };
}

/** A rational curve as a plain cubic (a guided or conditioned side is moved point by point). */
function flatten(N, c) {
  const [a, b] = N.curve.domain(c);
  return N.fit.interpolate(Array.from({ length: 33 }, (_, q) => N.curve.point(c, a + ((b - a) * q) / 32)), 3);
}

export function centerProblem(path, loops) {
  const list = [];
  for (let i = 0; i + 1 < loops.stations.length; i++) {
    const a = loops.stations[i], b = loops.stations[i + 1];
    for (let q = 0; q <= 4; q++) list.push([a + ((b - a) * q) / 4, q === 4 ? -1 : 1]);
  }
  for (const [s, side] of list) {
    const f = path.at(s, side), k = V.len(f.k);
    if (k < 1e-9) continue;
    const n = V.mul(f.k, 1 / k), reach = Math.max(...loops.loopAt(s, 24).map((p) => V.dot(V.sub(p, f.p), n)));
    if (reach * k >= 1 - 1e-6) return { s, at: f.p, radius: 1 / k };
  }
  return null;
}

const sampleRing = (N, curves) => curves.flatMap((c) => { const [a, b] = N.curve.domain(c); return Array.from({ length: 24 }, (_, q) => N.curve.point(c, a + ((b - a) * q) / 24)); });
const mean = (pts) => V.mul(pts.reduce((t, p) => V.add(t, p), [0, 0, 0]), 1 / pts.length);
const flipCurve = (N, c) => ({ deg: c.deg, knots: c.knots.map((k) => c.knots[0] + c.knots[c.knots.length - 1] - k).reverse(), cvs: c.cvs.slice().reverse(), w: c.w ? c.w.slice().reverse() : null });

/**
 * The sections made ready: every loop turns the same way about the curve, starts at the corner that answers the one before (seen in
 * the curve's own frame, so a loft round a bend does not twist), and a circle beside cornered loops is cut at their corners.
 */
function matchRings(N, path, rings, at, match = null) {
  const n = rings.length;
  const frames = at.map((s, k) => path.at(s, k === n - 1 ? -1 : 1));
  const local = (k, p) => { const d = V.sub(p, frames[k].p); return [V.dot(d, frames[k].u), V.dot(d, frames[k].v)]; };
  const circle = rings.map((r) => r.length === 1 && r[0].kind === 'circle');
  const out = new Array(n).fill(null), starts = new Array(n).fill(null);   // starts: the corners' places (a, b) from the loop's centre
  const centres = new Array(n), flipped = [];
  rings.forEach((ring, k) => {
    if (circle[k]) { centres[k] = local(k, ring[0].c); return; }
    let curves = piecesOf(N, ring);
    let pts = sampleRing(N, curves).map((p) => local(k, p));
    const area = pts.reduce((t, p, i) => { const q = pts[(i + 1) % pts.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0);
    if (area < 0) { curves = curves.map((c) => flipCurve(N, c)).reverse(); flipped[k] = true; }
    const c = local(k, mean(sampleRing(N, curves)));
    centres[k] = c;
    out[k] = curves;
  });
  // MW.1770: with matching points the loops are turned and cut by them, after each turns the same way about the curve
  if (match) {
    const about = rings.map((ring, k) => {
      if (!circle[k]) return out[k];
      const g = ring[0];
      return [V.dot(V.cross(g.x, g.y), frames[k].t) < 0 ? { ...g, y: V.mul(g.y, -1) } : g];
    });
    const made = match(about), m = made.rings[0].length;
    const lead0 = made.lead, n0 = circle[lead0] ? 0 : out[lead0].length;
    return { out: made.rings.map((r) => piecesOf(N, r)), from: n0 ? made.from.map((j) => (flipped[lead0] ? n0 - 1 - j : j)) : new Array(m).fill(0), lead: lead0 };
  }
  const cornersOf = (k) => out[k].map((c) => { const q = local(k, N.curve.point(c, N.curve.domain(c)[0])); return [q[0] - centres[k][0], q[1] - centres[k][1]]; });
  const cornered = out.map((c, k) => (c ? k : -1)).filter((k) => k >= 0);
  const counts = new Set(cornered.map((k) => out[k].length));
  if (counts.size > 1 && !match) refuse('sides', { counts: rings.map((r) => r.length).join(', ') });
  cornered.forEach((k, j) => {
    if (j) {
      const prev = starts[cornered[j - 1]], here = cornersOf(k), m = here.length;
      let best = 0, bd = Infinity;
      for (let shift = 0; shift < m; shift++) {
        let d = 0;
        for (let i = 0; i < m; i++) { const q = here[(i + shift) % m]; d += Math.hypot(q[0] - prev[i][0], q[1] - prev[i][1]); }
        if (d < bd - 1e-9) { bd = d; best = shift; }
      }
      out[k] = [...out[k].slice(best), ...out[k].slice(0, best)];
    }
    starts[k] = cornersOf(k);
  });
  // circles: cut at the angles of the nearest cornered loop, else in four from where the loop before starts
  const count = cornered.length ? out[cornered[0]].length : 4;
  // which drawn edge of the leading section each piece is, so the side faces keep their names
  const lead0 = cornered.length ? cornered[0] : 0;
  let from = null;
  if (cornered.length) from = flipped[lead0] ? Array.from({ length: count }, (_, i) => count - 1 - i) : Array.from({ length: count }, (_, i) => i);
  let lead = [1, 0];
  rings.forEach((ring, k) => {
    if (!circle[k]) { lead = starts[k][0]; return; }
    const g = ring[0], f = frames[k];
    let nrm = V.norm(V.cross(g.x, g.y));
    if (V.dot(nrm, f.t) < 0) nrm = V.mul(nrm, -1);
    // the direction (a, b) of the frame, laid onto the circle's own plane
    const onCircle = (ab) => { const d = V.add(V.mul(f.u, ab[0]), V.mul(f.v, ab[1])); return V.norm(V.sub(d, V.mul(nrm, V.dot(d, nrm)))); };
    const near = cornered.length ? cornered.reduce((a, b) => (Math.abs(b - k) < Math.abs(a - k) ? b : a)) : -1;
    const dirs = near >= 0 && count > 1 ? starts[near] : Array.from({ length: count }, (_, i) => { const a = Math.atan2(lead[1], lead[0]) + (TAU * i) / count; return [Math.cos(a), Math.sin(a)]; });
    const x = onCircle(dirs[0]), y = V.cross(nrm, x);
    const cut = dirs.map((d) => { const v = onCircle(d); return (Math.atan2(V.dot(v, y), V.dot(v, x)) + TAU) % TAU; });
    cut[0] = 0;
    const even = !cut.every((a, i) => !i || a > cut[i - 1] + 1e-6);
    const angles = even ? cut.map((_, i) => (TAU * i) / cut.length) : cut;
    out[k] = angles.map((t0, i) => N.curve.arc(g.c, x, y, g.r, t0, i + 1 < angles.length ? angles[i + 1] : TAU));
    lead = dirs[0];
  });
  return { out, from, lead: lead0 };
}

/**
 * The loft along a centerline, ready for loftGuided(). `pieces`: the chain; `rings`: each section's curves as the plain loft takes
 * them; `planes`: each section's { o, n, name }; `start` / `end`: null or { strength, dir }.
 *   → { sections: [[nurbs curve]], along: { t, skin(i, curves), guide(g, s) }, stations, path }
 */
export function centerLoft(N, { pieces, closed = false, rings, planes, start = null, end = null, names = [], match = null, standing = null, through = null }) {
  let path = centerPath(pieces, { closed });
  // MW.1771: an opening stands on the centerline where its section's outline does (`standing`: the outlines)
  const about = (standing || rings).map((ring, k) => {
    const pts = sampleRing(N, piecesOf(N, ring)), c = mean(pts);
    return { o: planes[k].o, n: planes[k].n, name: planes[k].name, c, r: Math.max(...pts.map((p) => V.len(V.sub(p, c)))) };
  });
  const found = centerStations(path, about);
  if (found.reversed) path = centerPath(pieces.slice().reverse().map(reversed));
  const at = found.at;
  const { out: sections, from, lead } = matchRings(N, path, rings, at, match);
  const mids = about.map((a) => a.c);
  // the refusal is about the loops themselves, so it is asked before any end condition bends them
  const plain = centerLoops(N, path, sections, at);
  const bad = centerProblem(path, plain);
  if (bad) refuse('tight', { at: where(bad.at), radius: +bad.radius.toFixed(2), along: +bad.s.toFixed(2) }, bad.at);
  // MW.1775: along a centerline the loft already runs the centerline's way, so a plane to be crossed square must be square to it
  const inner = innerOf(through), marks = [], chosen = at.map(() => null);
  if (!inner.length && through?.some(Boolean) && at.length < 3) throw new LoftRefuse('through_two');
  for (const k of inner) {
    const tan = path.at(at[k], 1).t, angleOff = (Math.acos(Math.min(1, Math.abs(V.dot(V.norm(planes[k].n), tan)))) * 180) / Math.PI;
    if (!(angleOff <= ANGLE_TOL)) throw new LoftRefuse('through_center', { section: planes[k].name, angle: +angleOff.toFixed(1) });
    chosen[k] = { strength: through[k].strength ?? 1 };
  }
  const loops = start || end || inner.length ? centerLoops(N, path, sections, at, { start, end, mids, through: inner.length ? chosen : null }) : plain;
  for (const k of inner) marks.push({ v: loops.lambda[k], n: path.at(at[k], 1).t, name: planes[k].name });

  /** Where a guide runs level with the loft at v: the guide crosses the plane square to the centerline there. */
  const guide = (g, met) => {
    const N0 = 400, pts = Array.from({ length: N0 + 1 }, (_, i) => g.f(i / N0)), up = met[met.length - 1] > met[0];
    const level = (v, near) => {
      const f = path.at(loops.start + v * loops.length, v > 0 ? -1 : 1), h = (q) => V.dot(V.sub(q, f.p), f.t);
      let best = null;
      for (let i = 0; i < N0; i++) {
        const a = h(pts[i]), b = h(pts[i + 1]);
        if (a * b > 0 || a === b) continue;
        const s = (i + a / (a - b)) / N0;
        if (best === null || Math.abs(s - near) < Math.abs(best - near)) best = s;
      }
      return best === null ? near : best;
    };
    const M = 160, table = [], lam = loops.lambda;
    const line = (v) => { let i = 0; while (i < lam.length - 2 && v > lam[i + 1]) i++; const x = (v - lam[i]) / (lam[i + 1] - lam[i]); return [i, x]; };
    let near = met[0];
    for (let q = 0; q <= M; q++) {
      const v = q / M, [i, x] = line(v);
      near = level(v, q ? near : met[0]);
      table.push(near - (met[i] + (met[i + 1] - met[i]) * x));   // the slip against an even run, taken up at the sections below
    }
    const slipAt = (v) => { const x = Math.min(M - 1e-9, Math.max(0, v * M)), i = Math.floor(x); return table[i] + (table[i + 1] - table[i]) * (x - i); };
    const fix = lam.map((v) => -slipAt(v));
    const r = (v) => { const [i, x] = line(v); return met[i] + (met[i + 1] - met[i]) * x + slipAt(v) + fix[i] + (fix[i + 1] - fix[i]) * x; };
    // it must only run one way
    const run = Array.from({ length: M + 1 }, (_, q) => r(q / M));
    for (let q = 1; q <= M; q++) if (up ? run[q] < run[q - 1] : run[q] > run[q - 1]) run[q] = run[q - 1];
    return (v) => { const x = Math.min(M - 1e-9, Math.max(0, v * M)), i = Math.floor(x); const e = [i, i + 1].map((k) => (lam.some((l) => Math.abs(l - k / M) < 1e-9) ? r(k / M) : run[k])); return e[0] + (e[1] - e[0]) * (x - i); };
  };
  return { sections, from, lead, along: { t: loops.lambda, skin: (i, curves) => loops.skin(curves), guide, marks }, stations: loops.stations, path, loops };
}
