/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-loft.js — 0.16 MW.1431: Lofted sheet. A wall between two profiles on different planes, made of flat strips and bends
 * to a chord tolerance, and its development (DOM-free; no kernel).
 *
 *   loftProfile(sketch, frame, tol) → { segs, closed }   one chain of lines, arcs, circles, ellipses and splines, in 3D
 *   buildLoft(A, B, opts)           → { panels, bends (in wall order), mesh, surfs, chords, fans, reliefs, outline }
 *
 * Matching. Each profile is cut at its corners into spans. Same number of spans: span to span in order. Different numbers: by
 * share of length, and a corner that meets the inside of a curve gets a fan (the curve's chords all run to that corner). An arc
 * is cut into the least number n of chords with r(1 − cos(angle / 2n)) ≤ tolerance; matched spans get the same number.
 *
 * The wall. Between matched chord ends a flat four-sided piece when its four points lie in one plane within a hundredth of the
 * tolerance, else two triangles with a fold along the shorter diagonal. Face A (the face the flat is seen from) runs through
 * the profiles; the thickness goes to one side of it. A fold of half a degree or more is a bend of the sheet's inside radius;
 * a smaller one is left as it is. Where two folds of one flat piece meet at a point, a round relief is cut there, so that the
 * bend strips do not run into each other.
 *
 * The flat. The pieces are laid one after another in the plane, each joined to the last along their shared line, with the bend
 * allowance between them at every bend.
 *
 * Refusals are thrown as an Error with .loft (a code) and .params; sheet-mesh.js puts them in words.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { pointXY, curveBS, splineCurve } from './sketch.js';
import { withDerived } from './sketch-block.js';
import { tessellateTol } from './sketch-spline.js';

const DEG = Math.PI / 180, TAU = 2 * Math.PI;
export const LOFT_MERGE = 0.5;   // degrees: a smaller fold is no bend
export const LOFT_CHORDS_MAX = 720;

const refuse = (code, params = {}) => { const e = new Error(code); e.loft = code; e.params = params; throw e; };
const wrap = (x) => ((x % TAU) + TAU) % TAU;
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ================================================================ profiles

const lineSeg = (a, b) => ({ type: 'line', len: V.len(V.sub(b, a)), at: (f) => V.add(a, V.mul(V.sub(b, a), f)) });
const arcSeg = (to3, c, r, a0, sw) => ({ type: 'arc', r, len: r * Math.abs(sw), at: (f) => to3([c[0] + r * Math.cos(a0 + sw * f), c[1] + r * Math.sin(a0 + sw * f)]) });
function polySeg(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + V.len(V.sub(pts[i], pts[i - 1])));
  const len = cum[cum.length - 1];
  return { type: 'curve', len, at: (f) => {
    const s = Math.max(0, Math.min(1, f)) * len;
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const k = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
    return V.add(pts[lo], V.mul(V.sub(pts[hi], pts[lo]), k));
  } };
}
const subSeg = (s, f0, f1) => ({ ...s, len: s.len * (f1 - f0), at: (f) => s.at(f0 + (f1 - f0) * f) });
const revSeg = (s) => ({ ...s, at: (f) => s.at(1 - f) });
const reversed = (segs) => [...segs].reverse().map(revSeg);
const lengthOf = (segs) => segs.reduce((s, x) => s + x.len, 0);

/** The point at length s along the chain. */
function pointAlong(segs, s) {
  let x = 0;
  for (let i = 0; i < segs.length; i++) {
    const g = segs[i];
    if (s <= x + g.len || i === segs.length - 1) return g.at(Math.max(0, Math.min(1, (s - x) / g.len)));
    x += g.len;
  }
  return null;
}
/** The chain from length `from`, `len` long (a closed chain runs round). */
function cutOut(segs, from, len) {
  const total = lengthOf(segs), out = [], eps = 1e-9 * total;
  let start = ((from % total) + total) % total, left = len, x = 0, i = 0;
  if (segs.length === 1) {   // one closed curve: still one piece (a joint where the circle happens to start would cut a sliver)
    const g = segs[0];
    return [{ ...g, len, at: (f) => { const u = (start + len * f) / total; return g.at(u > 1 ? u - 1 : u); } }];
  }
  while (i < segs.length && start >= x + segs[i].len - eps) x += segs[i++].len;
  if (i >= segs.length) { i = 0; x = 0; start = 0; }
  let off = start - x;
  for (let n = 0; left > eps && n <= segs.length + 1; n++, i = (i + 1) % segs.length) {
    const g = segs[i], take = Math.min(left, g.len - off);
    if (take > eps) out.push(off <= eps && take >= g.len - eps ? g : subSeg(g, off / g.len, (off + take) / g.len));
    left -= take;
    off = 0;
  }
  return out;
}

/** The sketch's curves as one chain: { segs (3D, in order), closed }. tol: how close a spline or ellipse is followed. */
export function loftProfile(sketch, frame, tol) {
  const sk = withDerived(sketch), to3 = (p) => V.toWorld(frame, p[0], p[1]);
  const raw = [];
  for (const e of sk.entities) {
    if (e.construction || e.type === 'point' || e.type === 'text') continue;
    if (e.type === 'line') {
      const a = pointXY(sk, e.p1), b = pointXY(sk, e.p2);
      raw.push({ a, b, make: (fwd) => (fwd ? lineSeg(to3(a), to3(b)) : lineSeg(to3(b), to3(a))) });
    } else if (e.type === 'arc' || e.type === 'circle') {
      const c = pointXY(sk, e.c);
      if (e.type === 'circle') { raw.push({ whole: arcSeg(to3, c, e.r, 0, TAU) }); continue; }
      const s = pointXY(sk, e.s), en = pointXY(sk, e.e), r = d2(s, c), a0 = Math.atan2(s[1] - c[1], s[0] - c[0]);
      let sw = wrap(Math.atan2(en[1] - c[1], en[0] - c[0]) - a0);
      if (sw < 1e-9) sw = TAU;
      raw.push({ a: s, b: en, make: (fwd) => (fwd ? arcSeg(to3, c, r, a0, sw) : arcSeg(to3, c, r, a0 + sw, -sw)) });
    } else {
      const bs = e.type === 'spline' ? splineCurve(sk, e) : curveBS(sk, e);
      const pts = tessellateTol(bs, Math.max(tol / 4, 1e-4)), a = pts[0], b = pts[pts.length - 1];
      const seg = polySeg(pts.map(to3));
      if (d2(a, b) < 1e-7) raw.push({ whole: seg });
      else raw.push({ a, b, make: (fwd) => (fwd ? seg : revSeg(seg)) });
    }
  }
  if (!raw.length) refuse('empty');
  const whole = raw.filter((x) => x.whole);
  let segs, closed, flat;
  if (whole.length) {
    if (raw.length > 1) refuse('chain');
    segs = [whole[0].whole]; closed = true;
  } else {
    const tol2 = 1e-6 * Math.max(1, ...raw.flatMap((p) => [Math.hypot(...p.a), Math.hypot(...p.b)]));
    const same = (a, b) => d2(a, b) <= tol2;
    const degree = (p) => raw.reduce((k, s) => k + (same(s.a, p) ? 1 : 0) + (same(s.b, p) ? 1 : 0), 0);
    if (raw.some((s) => degree(s.a) > 2 || degree(s.b) > 2 || same(s.a, s.b))) refuse('chain');
    const ends = raw.flatMap((s) => [s.a, s.b]).filter((p) => degree(p) === 1);
    if (ends.length && ends.length !== 2) refuse('chain');
    closed = !ends.length;
    const near = (list) => list.reduce((q, p) => (Math.hypot(...p) < Math.hypot(...q) - tol2 ? p : q));
    let cur = closed ? near(raw.flatMap((s) => [s.a, s.b])) : near(ends);
    const used = new Set();
    segs = []; flat = [];
    while (used.size < raw.length) {
      const i = raw.findIndex((s, k) => !used.has(k) && (same(s.a, cur) || same(s.b, cur)));
      if (i < 0) refuse('chain');
      used.add(i);
      const fwd = same(raw[i].a, cur);
      segs.push(raw[i].make(fwd));
      cur = fwd ? raw[i].b : raw[i].a;
    }
  }
  if (segs.some((s) => !(s.len > 1e-6))) segs = segs.filter((s) => s.len > 1e-6);
  if (closed) {
    // round the same way in every sketch: counter-clockwise in the sketch's own plane
    const L = lengthOf(segs), pts = Array.from({ length: 180 }, (_, i) => V.toPlane(frame, pointAlong(segs, L * i / 180)));
    const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
    if (area < 0) segs = reversed(segs);
  }
  return { segs, closed, plane: { o: frame.o, n: V.norm(V.cross(frame.x, frame.y)) } };
}

/** Where a seam's share of a profile's length lies (the panel's picker): the point at that share. */
export const loftPointAt = (profile, share) => pointAlong(profile.segs, lengthOf(profile.segs) * share);
/** The share of a profile's length nearest to the point p. */
export function loftShareOf(profile, p) {
  const L = lengthOf(profile.segs);
  let best = 0, far = Infinity;
  const look = (from, to, n) => { for (let i = 0; i <= n; i++) { const s = from + (to - from) * i / n, d = V.len(V.sub(pointAlong(profile.segs, ((s % L) + L) % L), p)); if (d < far - 1e-12) { far = d; best = s; } } };
  look(0, L, 720);
  look(best - L / 720, best + L / 720, 200);
  return (((best % L) + L) % L) / L;
}

// ================================================================ matching

const tangent = (seg, at0) => V.norm(at0 ? V.sub(seg.at(1e-5), seg.at(0)) : V.sub(seg.at(1), seg.at(1 - 1e-5)));
/** A path as shares: each segment's [from, to] share, and the shares where the direction breaks (corners). */
function shares(segs) {
  const L = lengthOf(segs), parts = [], corners = [];
  let x = 0;
  segs.forEach((g, i) => {
    parts.push({ g, from: x / L, to: (x + g.len) / L });
    if (i && V.dot(tangent(segs[i - 1], false), tangent(g, true)) < Math.cos(1 * DEG)) corners.push(x / L);
    x += g.len;
  });
  return { L, parts, corners, at: (s) => pointAlong(segs, s * L) };
}
const partAt = (P, s) => P.parts.find((p) => s < p.to) || P.parts[P.parts.length - 1];
/** The stretch of curves (no corner inside) holding share s, or null when s is on a straight piece. */
function curvedRun(P, s) {
  const i = P.parts.findIndex((p) => s > p.from + 1e-7 && s < p.to - 1e-7);
  const j = i >= 0 ? i : P.parts.findIndex((p) => Math.abs(s - p.to) <= 1e-7);
  if (j < 0 || P.parts[j].g.type === 'line') return null;
  if (i < 0 && (!P.parts[j + 1] || P.parts[j + 1].g.type === 'line')) return null;
  const cut = (k) => P.corners.some((c) => Math.abs(c - P.parts[k].from) < 1e-9);
  let a = j, b = j;
  while (a > 0 && !cut(a) && P.parts[a - 1].g.type !== 'line') a--;
  while (b + 1 < P.parts.length && !cut(b + 1) && P.parts[b + 1].g.type !== 'line') b++;
  return [P.parts[a].from, P.parts[b].to];
}

/** The matched pairs of shares [sa, sb] from (0, 0) to (1, 1); → { knots, fans }. */
function matchKnots(A, B) {
  if (A.corners.length === B.corners.length) return { knots: [[0, 0], ...A.corners.map((c, i) => [c, B.corners[i]]), [1, 1]], fans: 0 };
  const events = [...A.corners.map((s) => ({ s, a: true })), ...B.corners.map((s) => ({ s, b: true }))].sort((x, y) => x.s - y.s);
  for (let i = 0; i + 1 < events.length; i++) {
    if (events[i + 1].s - events[i].s < 1e-3 && !(events[i].a && events[i + 1].a) && !(events[i].b && events[i + 1].b)) {
      const x = events[i].a ? events[i] : events[i + 1], y = events[i].a ? events[i + 1] : events[i];
      events.splice(i, 2, { s: x.s, pair: [x.s, y.s] });
    }
  }
  const knots = [[0, 0]];
  let fans = 0;
  events.forEach((ev, i) => {
    const prev = i ? events[i - 1].s : 0, next = i + 1 < events.length ? events[i + 1].s : 1, last = knots[knots.length - 1];
    if (ev.pair) { knots.push(ev.pair); return; }
    const Q = ev.a ? B : A, run = curvedRun(Q, ev.s), put = (p, q) => knots.push(ev.a ? [p, q] : [q, p]);
    if (!run) { put(ev.s, ev.s); return; }
    const had = ev.a ? last[1] : last[0];
    const q0 = Math.max(had, run[0], i ? (prev + ev.s) / 2 : 0), q1 = Math.min(run[1], i + 1 < events.length ? (ev.s + next) / 2 : 1);
    put(ev.s, Math.min(q0, ev.s)); put(ev.s, Math.max(q1, ev.s));
    fans++;
  });
  knots.push([1, 1]);
  return { knots, fans };
}

/** How many chords a piece of a segment needs to stand no further than tol from it. */
export function chordCount(seg, f0, f1, tol) {
  if (seg.type === 'line') return 1;
  const portion = f1 - f0, len = seg.len * portion;
  if (seg.type === 'arc') {
    const angle = len / seg.r, quarter = Math.ceil(angle / (Math.PI / 2) - 1e-9);
    const half = Math.acos(Math.max(-1, 1 - tol / seg.r));
    return Math.max(1, quarter, Math.ceil(angle / (2 * half) - 1e-9));
  }
  for (let n = 1; n < 256; n++) {
    let worst = 0;
    for (let i = 0; i < n && worst <= tol; i++) {
      const a = seg.at(f0 + portion * i / n), b = seg.at(f0 + portion * (i + 1) / n), ab = V.sub(b, a), l = V.len(ab) || 1;
      for (let k = 1; k < 8; k++) {
        const q = V.sub(seg.at(f0 + portion * (i + k / 8) / n), a);
        worst = Math.max(worst, V.len(V.cross(q, ab)) / l);
      }
    }
    if (worst <= tol) return n;
  }
  return 256;
}

/** The matched chord ends along both paths: [[pa, pb], …]. */
function matchPoints(A, B, knots, tol) {
  const out = [[A.at(0), B.at(0)]];
  for (let i = 0; i + 1 < knots.length; i++) {
    const [a0, b0] = knots[i], [a1, b1] = knots[i + 1], da = a1 - a0, db = b1 - b0;
    if (da < 1e-9 && db < 1e-9) continue;
    const us = [0, 1];
    for (const [P, s0, ds] of [[A, a0, da], [B, b0, db]]) if (ds > 1e-9) for (const p of P.parts) { const u = (p.to - s0) / ds; if (u > 1e-7 && u < 1 - 1e-7) us.push(u); }
    us.sort((x, y) => x - y);
    // a joint almost on a neighbor would cut a sliver
    const reach = Math.max(da * A.L, db * B.L), least = reach > 0 ? Math.min(0.2, tol / reach) : 0;
    for (let k = us.length - 2; k > 0; k--) if (us[k + 1] - us[k] < least || us[k] < least) us.splice(k, 1);
    for (let k = 0; k + 1 < us.length; k++) {
      const u0 = us[k], u1 = us[k + 1];
      if (u1 - u0 < 1e-7) continue;
      let n = 1;
      for (const [P, s0, ds] of [[A, a0, da], [B, b0, db]]) {
        if (ds <= 1e-9) continue;
        const x = s0 + ds * u0, y = s0 + ds * u1, p = partAt(P, (x + y) / 2), w = p.to - p.from;
        n = Math.max(n, chordCount(p.g, Math.max(0, (x - p.from) / w), Math.min(1, (y - p.from) / w), tol));
      }
      if (out.length + n > LOFT_CHORDS_MAX + 1) refuse('too_fine', { max: LOFT_CHORDS_MAX });
      for (let j = 1; j <= n; j++) {
        const u = u0 + (u1 - u0) * j / n;
        out.push([A.at(Math.min(1, a0 + da * u)), B.at(Math.min(1, b0 + db * u))]);
      }
    }
  }
  return out;
}

// ================================================================ the two paths

function samples(segs, n = 90) { const L = lengthOf(segs); return Array.from({ length: n + 1 }, (_, i) => pointAlong(segs, L * i / n)); }
const centroid = (pts) => V.mul(pts.reduce((s, p) => V.add(s, p), [0, 0, 0]), 1 / pts.length);
const newell = (pts) => { const c = centroid(pts); return pts.reduce((s, p, i) => V.add(s, V.cross(V.sub(p, c), V.sub(pts[(i + 1) % pts.length], c))), [0, 0, 0]); };

/** The two profiles as the two paths the wall runs between, with the seam's gap taken out of closed ones. */
function paths(A, B, o) {
  if (A.closed !== B.closed) refuse('kinds');
  let a = A.segs, b = B.segs;
  const P = A.plane, Q = B.plane;
  if (Math.abs(V.dot(P.n, Q.n)) > 1 - 1e-9 && Math.abs(V.dot(V.sub(Q.o, P.o), P.n)) < 1e-6) refuse('one_plane');
  if (A.closed) {
    if (!o.seam) refuse('seam');
    if (!(o.seam.gap > 0)) refuse('gap');
    const LA = lengthOf(a), LB = lengthOf(b), gap = o.seam.gap;
    if (!(gap < 0.5 * Math.min(LA, LB))) refuse('gap_long');
    const pa = samples(a, 180).slice(0, -1), pb = samples(b, 180).slice(0, -1);
    if (V.dot(newell(pa), newell(pb)) < 0) b = reversed(b);
    if (o.flipB) b = reversed(b);
    const at = o.seam.at * LA;
    let bAt;
    if (typeof o.startB === 'number') bAt = o.startB * LB;
    else {
      const target = V.add(V.sub(pointAlong(a, at), centroid(pa)), centroid(pb));
      bAt = loftShareOf({ segs: b }, target) * LB;
    }
    return [cutOut(a, at + gap / 2, LA - gap), cutOut(b, bAt + gap / 2, LB - gap)];
  }
  const chord = (s) => V.sub(pointAlong(s, lengthOf(s)), pointAlong(s, 0));
  if (V.dot(chord(a), chord(b)) < 0) b = reversed(b);
  if (o.startA >= 0.5) a = reversed(a);
  if (o.startB >= 0.5) b = reversed(b);
  if (o.flipB) b = reversed(b);
  return [a, b];
}

/** The shortest distance between two 3D segments. */
function segDist(p1, q1, p2, q2) {
  const u = V.sub(q1, p1), v = V.sub(q2, p2), w = V.sub(p1, p2);
  const a = V.dot(u, u), b = V.dot(u, v), c = V.dot(v, v), d = V.dot(u, w), e = V.dot(v, w), D = a * c - b * b;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  let s = D > 1e-12 * a * c ? clamp((b * e - c * d) / D) : 0;
  let t = clamp((b * s + e) / (c || 1));
  s = clamp((b * t - d) / (a || 1));
  return V.len(V.sub(V.add(p1, V.mul(u, s)), V.add(p2, V.mul(v, t))));
}
function crossed(pairs) {
  let sum = 0;
  const size = Math.max(1, ...pairs.map(([a, b]) => V.len(V.sub(a, b))));
  for (let i = 0; i + 1 < pairs.length; i++) {
    const da = V.sub(pairs[i + 1][0], pairs[i][0]), db = V.sub(pairs[i + 1][1], pairs[i][1]), l = V.len(da) * V.len(db);
    if (l > 1e-12) { const c = V.dot(da, db) / l; sum += c * Math.min(V.len(da), V.len(db)); if (c < -0.5) return true; }
  }
  if (sum < 0) return true;
  const ends = (x, y) => V.len(V.sub(x, y)) < 1e-6 * size;
  for (let i = 0; i < pairs.length; i++) for (let j = i + 2; j < pairs.length; j++) {
    const [a, b] = pairs[i], [c, d] = pairs[j];
    if (ends(a, c) || ends(b, d)) continue;
    if (segDist(a, b, c, d) < 1e-6 * size) return true;
  }
  return false;
}

// ================================================================ the flat pieces

/** The flat pieces between matched chord ends: each { a0, a1, b0, b1 (point ids), in: [a, b], out: [a, b] }. */
function facetsOf(pairs, tol) {
  const pts = [], key = new Map();
  const id = (p) => {
    const k = p.map((v) => Math.round(v * 1e6)).join(',');
    let i = key.get(k);
    if (i === undefined) { i = pts.length; pts.push(p); key.set(k, i); }
    return i;
  };
  // two triangles that would fold by less than LOFT_MERGE are one flat: the fourth corner is moved onto the plane (never further
  // than the tolerance), so that no relief is cut for a line that is no bend
  const line = pairs.map(([a, b]) => [a, b]);
  for (let i = 0; i + 1 < line.length; i++) {
    const [A0, B0] = line[i], [A1, B1] = line[i + 1];
    if (V.len(V.sub(A1, A0)) < 1e-6 || V.len(V.sub(B1, B0)) < 1e-6) continue;
    const n = V.norm(V.cross(V.sub(A1, A0), V.sub(B0, A0))), d = V.dot(V.sub(B1, A0), n);
    if (Math.abs(d) <= tol / 100 || Math.abs(d) > tol) continue;
    const short = V.len(V.sub(B1, A0)) <= V.len(V.sub(A1, B0));
    const [p, q, x] = short ? [A0, B1, B0] : [A1, B0, A0], e = V.norm(V.sub(q, p));
    const n1 = V.norm(V.cross(e, V.sub(x, p))), n2 = V.norm(V.cross(e, V.sub(short ? A1 : B1, p)));
    if (Math.abs(V.dot(n1, n2)) < Math.cos(LOFT_MERGE * DEG)) continue;
    line[i + 1] = [A1, V.sub(B1, V.mul(n, d))];
  }
  const ids = line.map(([a, b]) => [id(a), id(b)]);
  const facets = [];
  const push = (inn, out) => {
    const verts = [...new Set([inn[0], out[0], out[1], inn[1]])].map((i) => pts[i]);
    if (verts.length < 3 || V.len(newell(verts)) < 1e-9) return;
    facets.push({ in: inn, out, verts, n: V.norm(newell(verts)) });
  };
  for (let i = 0; i + 1 < ids.length; i++) {
    const [a0, b0] = ids[i], [a1, b1] = ids[i + 1];
    if (a0 === a1 && b0 === b1) continue;
    if (a0 === a1 || b0 === b1) { push([a0, b0], [a1, b1]); continue; }
    const A0 = pts[a0], A1 = pts[a1], B0 = pts[b0], B1 = pts[b1];
    const n = V.norm(V.cross(V.sub(A1, A0), V.sub(B0, A0)));
    const flat = Math.abs(V.dot(V.sub(B1, A0), n)) <= tol / 100;
    // a four-sided piece must also be convex to be one flat
    const turn = (p, q, r) => V.dot(V.cross(V.sub(q, p), V.sub(r, q)), n);
    if (flat && turn(A0, A1, B1) > 0 === turn(A1, B1, B0) > 0 && turn(B1, B0, A0) > 0 === turn(B0, A0, A1) > 0 && turn(A0, A1, B1) > 0 === turn(B0, A0, A1) > 0) { push([a0, b0], [a1, b1]); continue; }
    if (V.len(V.sub(B1, A0)) <= V.len(V.sub(A1, B0))) { push([a0, b0], [a0, b1]); push([a0, b1], [a1, b1]); } else { push([a0, b0], [a1, b0]); push([a1, b0], [a1, b1]); }
  }
  return { pts, facets };
}

// ================================================================ the wall

/** Where two lines of a plane meet: p + s·d and q + t·e (2D) → the point, or null. */
function meet(p, d, q, e) {
  const den = d[0] * e[1] - d[1] * e[0];
  if (Math.abs(den) < 1e-12) return null;
  const s = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / den;
  return [p[0] + d[0] * s, p[1] + d[1] * s];
}
const area2 = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** Ears cut from a simple polygon → triples of indices (counter-clockwise when the polygon is). */
function ears(poly) {
  const idx = poly.map((_, i) => i), out = [];
  const sign = area2(poly) < 0 ? -1 : 1;
  const cr = (a, b, c) => sign * ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  let guard = 4 * poly.length + 10;
  while (idx.length > 3 && guard-- > 0) {
    let best = -1, score = 0;
    for (let k = 0; k < idx.length; k++) {
      const i0 = idx[(k + idx.length - 1) % idx.length], i1 = idx[k], i2 = idx[(k + 1) % idx.length], a = poly[i0], b = poly[i1], c = poly[i2];
      const area = cr(a, b, c);
      if (area <= 1e-12) continue;
      if (idx.some((j) => j !== i0 && j !== i1 && j !== i2 && cr(a, b, poly[j]) >= -1e-10 && cr(b, c, poly[j]) >= -1e-10 && cr(c, a, poly[j]) >= -1e-10)) continue;
      // the roundest ear first: no slivers
      const q = area / (d2(a, b) ** 2 + d2(b, c) ** 2 + d2(c, a) ** 2);
      if (q > score) { score = q; best = k; }
    }
    if (best < 0) break;
    out.push([idx[(best + idx.length - 1) % idx.length], idx[best], idx[(best + 1) % idx.length]]);
    idx.splice(best, 1);
  }
  if (idx.length === 3) out.push([...idx]);
  return sign > 0 ? out : out.map((t) => [t[0], t[2], t[1]]);
}

/** Does the closed outline (2D points) cross itself? */
export function crossesItself(loop, eps = 1e-6) {
  const n = loop.length;
  const side = (a, b, p) => { const l = d2(a, b) || 1; const v = ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l; return Math.abs(v) <= eps ? 0 : Math.sign(v); };
  const box = loop.map((a, i) => { const b = loop[(i + 1) % n]; return [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])]; });
  const order = loop.map((_, i) => i).sort((i, j) => box[i][0] - box[j][0]);
  for (let x = 0; x < n; x++) for (let y = x + 1; y < n && box[order[y]][0] <= box[order[x]][1]; y++) {
    const i = order[x], j = order[y];
    if (Math.abs(i - j) <= 1 || Math.abs(i - j) === n - 1 || box[i][2] > box[j][3] || box[j][2] > box[i][3]) continue;
    const a = loop[i], b = loop[(i + 1) % n], c = loop[j], d = loop[(j + 1) % n];
    if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
  }
  return false;
}

/**
 * opts: { id (feature id), tol, t, r (inside radius as drawn), rBend (the bend's own), reverse, formed, seam, startA, startB,
 *         flipB, relief (size of the round relief at a fan corner, mm), allow(theta) → { ba, deduction, from }, segCount(theta) }
 */
export function buildLoft(A, B, o) {
  const { id, tol, formed } = o, th = o.t;
  const [sa, sb] = paths(A, B, o);
  const PA = shares(sa), PB = shares(sb);
  const { knots, fans } = matchKnots(PA, PB);
  const pairs = matchPoints(PA, PB, knots, tol);
  if (pairs.some(([a, b]) => V.len(V.sub(a, b)) < Math.max(1e-6, th))) refuse('touch');
  if (crossed(pairs)) refuse('crossed');
  const { pts, facets } = facetsOf(pairs, tol);
  if (!facets.length) refuse('touch');
  const n = facets.length;

  // ---------------------------------------------- which side the thickness goes
  const nA = facets.map((f) => f.n);
  for (let i = 1; i < n; i++) if (V.dot(nA[i], nA[i - 1]) < -0.985) refuse('crossed');
  let lean = 0;
  if (A.closed) {
    const mid = centroid(pts);
    for (let i = 0; i < n; i++) lean += V.dot(nA[i], V.sub(mid, centroid(facets[i].verts)));
  } else {
    for (let i = 1; i < n; i++) lean += V.dot(nA[i], V.sub(centroid(facets[i - 1].verts), centroid(facets[i].verts)));
  }
  const side = (lean < -1e-9 ? -1 : 1) * (o.reverse ? -1 : 1);
  const nB = nA.map((v) => V.mul(v, side));

  // ---------------------------------------------- the folds
  const folds = [];   // folds[i]: between facets i and i + 1
  for (let i = 0; i + 1 < n; i++) {
    const [p, q] = facets[i].out, P = pts[p], e = V.norm(V.sub(pts[q], P));
    const inPlane = (k) => V.norm(V.cross(e, nA[k]));
    let u1 = inPlane(i), u2 = inPlane(i + 1);
    if (V.dot(u1, V.sub(centroid(facets[i].verts), P)) > 0) u1 = V.mul(u1, -1);
    if (V.dot(u2, V.sub(centroid(facets[i + 1].verts), P)) < 0) u2 = V.mul(u2, -1);
    const c = Math.max(-1, Math.min(1, V.dot(u1, u2))), theta = Math.atan2(V.len(V.cross(u1, u2)), c);
    if (theta > 170 * DEG) refuse('crossed');
    const bend = !formed && theta >= LOFT_MERGE * DEG;
    const fold = { p, q, P, e, u1, u2, theta, bend, sb: 0, ba: 0 };
    if (bend) {
      const v = V.norm(V.sub(u2, V.mul(u1, c))), inner = V.dot(v, nB[i]) < 0, al = o.allow(theta);
      Object.assign(fold, { v, inner, al, ba: al.ba, sb: (o.r + (inner ? 0 : th)) * Math.tan(theta / 2) });
    }
    folds.push(fold);
  }

  // ---------------------------------------------- the development (face A seen from outside it)
  const maps = [];
  {
    const f = facets[0], P = pts[f.in[0]], X = V.norm(V.sub(pts[f.in[1]], P)), Y = V.norm(V.cross(X, nB[0]));
    maps.push({ o: P, x: X, y: Y, c: [0, 0] });
  }
  const to2 = (m, q) => { const d = V.sub(q, m.o); return [m.c[0] + V.dot(d, m.x), m.c[1] + V.dot(d, m.y)]; };
  const dir2 = (m, d) => [V.dot(d, m.x), V.dot(d, m.y)];
  for (let i = 0; i + 1 < n; i++) {
    const f = folds[i], m = maps[i], p2 = to2(m, f.P), e2 = dir2(m, f.e), u = dir2(m, f.u1), k = f.ba - 2 * f.sb;
    maps.push({ o: f.P, c: [p2[0] + k * u[0], p2[1] + k * u[1]],
      x: V.add(V.mul(f.e, e2[0]), V.mul(f.u2, u[0])), y: V.add(V.mul(f.e, e2[1]), V.mul(f.u2, u[1])) });
  }

  // ---------------------------------------------- each flat piece's lines, and the reliefs where two of them meet
  const stations = facets.map((f, i) => {
    const m = maps[i], nat = nB[i];
    const line = (ids, s, toward) => {   // the fold line moved s into the piece: { p (2D), d (unit 2D) }
      const a = to2(m, pts[ids[0]]), b = to2(m, pts[ids[1]]), l = d2(a, b) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      let nn = [-d[1], d[0]];
      const c = to2(m, centroid(f.verts));
      if (nn[0] * (c[0] - a[0]) + nn[1] * (c[1] - a[1]) < 0) nn = [-nn[0], -nn[1]];
      return { p: [a[0] + nn[0] * s, a[1] + nn[1] * s], d, a, b, s, toward, nat };
    };
    return { in: line(f.in, i ? folds[i - 1].sb : 0), out: line(f.out, i + 1 < n ? folds[i].sb : 0) };
  });
  const rho = new Map(), bendsAt = new Map();
  if (!formed) {
    folds.forEach((f) => { if (f.bend) for (const v of [f.p, f.q]) bendsAt.set(v, (bendsAt.get(v) || 0) + 1); });
    facets.forEach((f, i) => {
      const L = stations[i];
      if (!(L.in.s > 0) && !(L.out.s > 0)) return;
      for (const v of new Set([...f.in].filter((x) => f.out.includes(x)))) {
        const X = meet(L.in.p, L.in.d, L.out.p, L.out.d);
        if (!X) continue;
        const need = d2(X, to2(maps[i], pts[v])) * 1.02 + 0.02;
        rho.set(v, Math.max(rho.get(v) || 0, need));
      }
    });
    for (const [v, k] of bendsAt) if (k >= 3 && rho.has(v)) rho.set(v, Math.max(rho.get(v), o.relief / 2));
    for (const [v, x] of rho) for (const f of facets) {
      if (!f.in.includes(v) && !f.out.includes(v)) continue;
      for (const [a, b, ruling] of [[f.in[0], f.in[1], true], [f.out[0], f.out[1], true], [f.in[0], f.out[0], false], [f.in[1], f.out[1], false]]) {
        if ((a !== v && b !== v) || a === b) continue;
        const l = V.len(V.sub(pts[a], pts[b])), other = rho.get(a === v ? b : a) || 0;
        if (l > 1e-6 && (ruling ? x > 0.45 * l : x + other > 0.95 * l)) refuse('tight', { relief: +(2 * x).toFixed(2) });
      }
    }
  }

  // ---------------------------------------------- the boundary of each flat piece (2D, flat coordinates)
  const chains = facets.map((f, i) => {
    const m = maps[i], L = stations[i];
    const plain = new Set();
    /** The end of a moved fold line at vertex v of side `k` (0: profile A, 1: profile B). */
    const end = (line, ids, k) => {
      const v = ids[k], V2 = to2(m, pts[v]), other = to2(m, pts[ids[1 - k]]), r = rho.get(v);
      if (r) {
        // the side chord may reach the moved fold line farther out than the notch: then the corner is clear of it and stays a plain mitre
        const w = k === 0 ? (v === f.in[0] ? f.out[0] : f.in[0]) : (v === f.in[1] ? f.out[1] : f.in[1]);
        if (w !== v) {
          const W = to2(m, pts[w]), c = d2(V2, W), u = c > 1e-9 ? [(W[0] - V2[0]) / c, (W[1] - V2[1]) / c] : null;
          const Y = u && meet(line.p, line.d, V2, u);
          if (Y && (Y[0] - V2[0]) * u[0] + (Y[1] - V2[1]) * u[1] >= r && d2(V2, Y) < 0.95 * c) { plain.add(line === L.in ? `in${k}` : `out${k}`); return Y; }
        }
        const l = d2(V2, other) || 1, d = [(other[0] - V2[0]) / l, (other[1] - V2[1]) / l];
        const foot = (V2[0] - line.p[0]) * line.d[0] + (V2[1] - line.p[1]) * line.d[1];
        const q = [line.p[0] + line.d[0] * foot, line.p[1] + line.d[1] * foot], off = d2(q, V2), run = Math.sqrt(Math.max(0, r * r - off * off));
        const s = d[0] * line.d[0] + d[1] * line.d[1] >= 0 ? 1 : -1;
        return [q[0] + s * run * line.d[0], q[1] + s * run * line.d[1]];
      }
      if (!(line.s > 0)) return V2;
      const va = to2(m, pts[f.in[k]]), vb = to2(m, pts[f.out[k]]), l = d2(va, vb);
      if (l < 1e-9) return V2;
      return meet(line.p, line.d, va, [(vb[0] - va[0]) / l, (vb[1] - va[1]) / l]) || [V2[0] + line.p[0] - line.a[0], V2[1] + line.p[1] - line.a[1]];
    };
    const inA = end(L.in, f.in, 0), inB = end(L.in, f.in, 1), outA = end(L.out, f.out, 0), outB = end(L.out, f.out, 1);
    const sideChain = (k, from, to) => {   // from the entry end to the exit end of one profile side
      const v = f.in[k], w = f.out[k], out = [{ p: from }];
      const arc = (vertex, a, b) => {
        const c = to2(m, pts[vertex]), r = rho.get(vertex), a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
        let sw = Math.atan2(b[1] - c[1], b[0] - c[0]) - a0;
        while (sw > Math.PI) sw -= TAU;
        while (sw < -Math.PI) sw += TAU;
        const steps = Math.max(1, Math.ceil(Math.abs(sw) / (20 * DEG)));
        for (let j = 1; j <= steps; j++) out.push({ p: j === steps ? b : [c[0] + r * Math.cos(a0 + sw * j / steps), c[1] + r * Math.sin(a0 + sw * j / steps)], arc: true });
      };
      if (v === w) {
        if (rho.has(v)) arc(v, from, to);
        else out.push({ p: to });
        return out;
      }
      const toward = (a, b) => { const x = to2(m, pts[a]), y = to2(m, pts[b]), l = d2(x, y); return [x[0] + (y[0] - x[0]) * rho.get(a) / l, x[1] + (y[1] - x[1]) * rho.get(a) / l]; };
      if (rho.has(v) && !plain.has(`in${k}`)) arc(v, from, toward(v, w));
      if (rho.has(w) && !plain.has(`out${k}`)) { const q = toward(w, v); out.push({ p: q }); arc(w, q, to); } else out.push({ p: to });
      return out;
    };
    for (const [a, b] of [[inA, outA], [inB, outB]]) if (!Number.isFinite(a[0] + a[1] + b[0] + b[1])) refuse('tight', { relief: 0 });
    return { inA, inB, outA, outB, a: sideChain(0, inA, outA), b: sideChain(1, inB, outB) };
  });

  // ---------------------------------------------- panels, bends and the solid
  const verts = [], vkey = new Map();
  const vid = (p) => {
    const k = p.map((x) => Math.round(x * 1e6)).join(',');
    let i = vkey.get(k);
    if (i === undefined) { i = verts.length; verts.push(p); vkey.set(k, i); }
    return i;
  };
  const tris = [], faceID = [], surfs = [], surfId = new Map(), flatEdges = [];
  const surf = (name, make) => { let i = surfId.get(name); if (i === undefined) { i = surfs.length; surfs.push(make(`${id}.${name}`)); surfId.set(name, i); } return i; };
  const tri = (a, b, c, s) => { if (a !== b && b !== c && c !== a) { tris.push([a, b, c]); faceID.push(s); } };
  const rim = (c0, c1, name) => {   // the thickness along one boundary step of face A (the sheet on its left in the flat)
    if (c0.a === c1.a && c0.b === c1.b) return;
    const pa = verts[c0.a], pb = verts[c1.a], qa = verts[c0.b], qb = verts[c1.b];
    let nn = V.cross(V.sub(pb, pa), V.sub(qa, pa));
    if (V.len(nn) < 1e-9) nn = V.cross(V.sub(qb, qa), V.sub(pa, qa));
    const s = surf(name, (nm) => (V.len(nn) > 1e-9 ? MF.plane(nm, nn, pa) : MF.other(nm)));
    tri(c1.a, c0.a, c0.b, s); tri(c1.a, c0.b, c1.b, s);
    flatEdges.push([c0.p, c1.p]);
  };
  const mitre = (i) => {   // the offset direction at the fold after facet i, when it is not a bend
    const a = nB[i], b = nB[i + 1];
    return V.mul(V.add(a, b), 1 / (1 + V.dot(a, b)));
  };
  const panels = [], bends = [];
  const ends = [];   // each facet's station corners { p (flat), a, b (vertex ids) }
  facets.forEach((f, i) => {
    const m = maps[i], c = chains[i];
    const back = (p) => V.add(m.o, V.add(V.mul(m.x, p[0] - m.c[0]), V.mul(m.y, p[1] - m.c[1])));
    const corner = (p, off) => { const q = back(p); return { p, a: vid(q), b: vid(V.add(q, V.mul(off, th))) }; };
    const inOff = i && !folds[i - 1].bend ? mitre(i - 1) : nB[i];
    const outOff = i + 1 < n && !folds[i].bend ? mitre(i) : nB[i];
    const chain = (list) => list.map((x, j) => ({ ...corner(x.p, j === 0 ? inOff : j === list.length - 1 ? outOff : nB[i]), arc: x.arc }));
    const a = chain(c.a), b = chain(c.b);
    const mark = (list, sd) => list.map((x, j) => ({ ...x, side: sd, j, at: j === 0 ? 'in' : j === list.length - 1 ? 'out' : '' }));
    let cycle = [...mark(a, 'a'), ...mark(b, 'b').reverse()];
    const ccw = area2(cycle.map((x) => x.p)) >= 0;
    if (!ccw) cycle = cycle.reverse();
    if (Math.abs(area2(cycle.map((x) => x.p))) < 1e-6) refuse('tight', { relief: 0 });
    // a corner notch can reach past the next fold line on a short, twisted flat piece: its outline then crosses itself and it cannot be laid flat
    if (!formed && crossesItself(cycle.map((x) => x.p).filter((p, j, l) => d2(p, l[(j + l.length - 1) % l.length]) > 1e-9))) refuse('tight', { relief: +(2 * Math.max(0, ...rho.values())).toFixed(2) });
    const front = surf(formed ? 'wall' : `face:${i}`, (nm) => (formed ? MF.other(nm) : MF.plane(nm, V.mul(nB[i], -1), verts[cycle[0].a])));
    const rear = surf(formed ? 'back' : `back:${i}`, (nm) => (formed ? MF.other(nm) : MF.plane(nm, nB[i], V.add(verts[cycle[0].a], V.mul(nB[i], th)))));
    // face A: corners at one vertex become one
    const onA = cycle.filter((x, j) => x.a !== cycle[(j + cycle.length - 1) % cycle.length].a);
    for (const t of ears(onA.map((x) => x.p))) tri(onA[t[0]].a, onA[t[1]].a, onA[t[2]].a, front);
    const onB = cycle.filter((x, j) => x.b !== cycle[(j + cycle.length - 1) % cycle.length].b);
    // a corner that stands twice (two offsets at one point of a fold that is no bend): the piece is convex, fan it from elsewhere
    let sets;
    if (new Set(onB.map((x) => x.a)).size < onB.length) {
      const k = onB.findIndex((x) => onB.filter((y) => y.a === x.a).length === 1), o2 = [...onB.slice(k), ...onB.slice(0, k)];
      sets = o2.slice(2).map((z, j) => [o2[0], o2[j + 1], z]);
    } else sets = ears(onB.map((x) => to2(m, verts[x.b]))).map((t) => t.map((j) => onB[j]));
    for (const [p0, p1, p2] of sets) tri(p0.b, p2.b, p1.b, rear);
    // the rim: every step of the cycle that is not a fold line shared with a neighbour
    cycle.forEach((x, j) => {
      const y = cycle[(j + 1) % cycle.length];
      if (x.side === y.side) {   // a step of the relief round is marked on the point it leads to, along the chain
        const round = (x.j > y.j ? x : y).arc;
        rim(x, y, formed ? `edge-${x.side}:0` : round ? `relief-${x.side}:${i}.${x.at || y.at || 'r'}` : `edge-${x.side}:${i}`);
        return;
      }
      if (x.at === 'in' && y.at === 'in' && i === 0) rim(x, y, 'start');
      if (x.at === 'out' && y.at === 'out' && i === n - 1) rim(x, y, 'end');
    });
    ends.push({ inA: a[0], outA: a[a.length - 1], inB: b[0], outB: b[b.length - 1], ccw });
    const x = m.x, y = m.y, origin = m.o;
    const region = [cycle.map((z) => [z.p[0] - m.c[0], z.p[1] - m.c[1]]).filter((p, j, l) => d2(p, l[(j + l.length - 1) % l.length]) > 1e-9)];
    panels.push({ o: origin, x, y, nB: nB[i], region, flat: { fo: m.c, fx: [1, 0], fy: [0, 1] }, j: centroid(f.verts) });
  });
  folds.forEach((f, i) => {
    if (!f.bend) return;
    const m = maps[i], E = ends[i], F = ends[i + 1];
    const e2 = dir2(m, f.e), u = dir2(m, f.u1), P2 = to2(m, f.P);
    const off = V.mul(f.v, f.inner ? 0 : th);
    const origin = V.add(V.sub(f.P, V.mul(f.u1, f.sb)), off);
    const fo = [P2[0] - f.sb * u[0], P2[1] - f.sb * u[1]];
    const along = (z) => (z.p[0] - fo[0]) * e2[0] + (z.p[1] - fo[1]) * e2[1];
    const s = { a0: along(E.outA), a1: along(F.inA), b0: along(E.outB), b1: along(F.inB) };
    const nseg = o.segCount(f.theta) | 1;   // odd: no station, so no outline corner, on the middle line the flat marks the bend with
    const R3 = o.r, RA = f.inner ? R3 : R3 + th, RB = f.inner ? R3 + th : R3;
    const at = (sv, psi, rad) => V.add(origin, V.add(V.mul(f.e, sv), V.add(V.mul(f.v, R3), V.add(V.mul(f.u1, rad * Math.sin(psi)), V.mul(f.v, -rad * Math.cos(psi))))));
    const stationsOf = (k0, k1, E0, F0) => Array.from({ length: nseg + 1 }, (_, j) => {
      if (j === 0) return E0;
      if (j === nseg) return F0;
      const q = j / nseg, sv = k0 + (k1 - k0) * q;
      return { p: [fo[0] + sv * e2[0] + f.ba * q * u[0], fo[1] + sv * e2[1] + f.ba * q * u[1]], a: vid(at(sv, f.theta * q, RA)), b: vid(at(sv, f.theta * q, RB)) };
    });
    const SA = stationsOf(s.a0, s.a1, E.outA, F.inA), SB = stationsOf(s.b0, s.b1, E.outB, F.inB);
    const axis = V.add(origin, V.mul(f.v, R3));
    const k = bends.length;
    const front = surf(`bend:${k}`, (nm) => MF.cylinder(nm, axis, f.e, RA)), rear = surf(`bendback:${k}`, (nm) => MF.cylinder(nm, axis, f.e, RB));
    for (let j = 0; j < nseg; j++) {
      let quad = [SA[j], SA[j + 1], SB[j + 1], SB[j]];
      const ccw = area2(quad.map((z) => z.p)) >= 0;
      if (!ccw) quad = quad.reverse();
      tri(quad[0].a, quad[1].a, quad[2].a, front); tri(quad[0].a, quad[2].a, quad[3].a, front);
      tri(quad[0].b, quad[2].b, quad[1].b, rear); tri(quad[0].b, quad[3].b, quad[2].b, rear);
      if (ccw) { rim(SA[j], SA[j + 1], `bendedge-a:${k}`); rim(SB[j + 1], SB[j], `bendedge-b:${k}`); } else { rim(SA[j + 1], SA[j], `bendedge-a:${k}`); rim(SB[j], SB[j + 1], `bendedge-b:${k}`); }
    }
    const all = [s.a0, s.a1, s.b0, s.b1];
    bends.push({ facet: i, sec: { o: origin, e: f.e, u: f.u1, v: f.v }, r3: R3, theta: f.theta, aIsV: f.inner, al: f.al, ba: f.ba,
      s0: Math.min(...all), s1: Math.max(...all), fm: { fo, fs: e2, fd: u }, nseg, j: f.P });
  });

  // ---------------------------------------------- the flat must not lie over itself
  const outline = loopOf(flatEdges);
  if (outline && crossesItself(outline)) refuse('overlap');
  return { panels, bends, verts, tris, faceID, surfs, outline, chords: pairs.length - 1, fans, reliefs: rho.size, closed: A.closed };
}

/** The boundary steps chained into one loop of points, or null. */
function loopOf(edges) {
  const key = (p) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`;
  const from = new Map(edges.filter(([a, b]) => key(a) !== key(b)).map((e) => [key(e[0]), e]));
  const first = from.values().next().value;
  if (!first) return null;
  const out = [];
  let e = first;
  while (e && out.length <= from.size) {
    out.push(e[0]);
    if (key(e[1]) === key(first[0])) return out;
    e = from.get(key(e[1]));
  }
  return null;
}
