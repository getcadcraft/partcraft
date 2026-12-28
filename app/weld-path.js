/* SPDX-License-Identifier: Apache-2.0 */
/**
 * weld-path.js — Weld with Bead: Along a path (0.16). DOM-free: the picked sketch curves → chains (curves that join end to
 * end run as one bead) → the section (round, or a triangle turned about the path) → the stretches of tacks and intermittent
 * welds → the triangles of a bead for the mesh engine. krn-build.js sweeps the same chains and sections as exact solids.
 *
 * A path item is { sketch, entities? } as the Sweep's path has it (path-runs.js). A piece is one of sweep-frames.js:
 * { kind: 'line', a, b } | { kind: 'arc', a, b, c, r, n, sweep } | { kind: 'param', lo, hi, d(u) → [point, derivative] }.
 */
import * as V from './vec.js';
import * as SF from './sweep-frames.js';
import * as SPL from './sketch-spline.js';
import * as CRV from './nurbs/curve.js';
import * as R from './path-runs.js';
import { pointXY, curveBS } from './sketch.js';
import { pathSegments } from './sketch3d.js';
import { tackSpans, stitchSpans } from './weld-joints.js';

const TAU = 2 * Math.PI;
export const WELD_PATH_MAX_CURVES = 200;

const sweepOf = (c, n, a, b) => {
  const va = V.sub(a, c), vb = V.sub(b, c);
  let w = Math.atan2(V.dot(V.cross(va, vb), n), V.dot(va, vb));
  if (w < 0) w += TAU;
  return w > 1e-9 ? w : TAU;
};
const arcPiece = (c, n, a, b) => ({ kind: 'arc', a, b, c, r: V.len(V.sub(a, c)), n, sweep: sweepOf(c, n, a, b) });
const halves = (c, n, a) => { const m = V.add(c, V.sub(c, a)); return [arcPiece(c, n, a, m), arcPiece(c, n, m, a)]; };

/** A spline cut where it can bend sharply (a knot of full multiplicity), so a corner inside it is mitred like any other. */
function paramPieces(derivs, knots, deg, lo, hi) {
  const count = new Map();
  for (const k of knots) if (k > lo && k < hi) count.set(k, (count.get(k) || 0) + 1);
  const br = [lo, ...[...count].filter(([, n]) => n >= deg).map(([k]) => k), hi];
  return br.slice(1).map((b, i) => {
    const a = br[i];
    return { kind: 'param', lo: a, hi: b, d: (u) => { const at = derivs(u); return u >= b && b < hi ? [at[0], derivs(b - 1e-9 * (b - a))[1]] : at; } };
  });
}

/** One curve of a 2D sketch on its frame → pieces, or null. */
function pieces2d(sk, frame, e) {
  const W = (q) => V.toWorld(frame, q[0], q[1]), at = (id) => W(pointXY(sk, id));
  if (e.type === 'line') return [{ kind: 'line', a: at(e.p1), b: at(e.p2) }];
  if (e.type === 'arc') return [arcPiece(at(e.c), V.norm(frame.n), at(e.s), at(e.e))];
  if (e.type === 'circle') { const c = pointXY(sk, e.c); return halves(W(c), V.norm(frame.n), W([c[0] + e.r, c[1]])); }
  if (!['spline', 'ellipse', 'conic'].includes(e.type)) return null;
  const bs = curveBS(sk, e), [lo, hi] = SPL.domain(bs);
  const derivs = (u) => { const [p, d] = SPL.derivsAt(bs, u, 1); return [W(p), V.add(V.mul(frame.x, d[0]), V.mul(frame.y, d[1]))]; };
  const closed = (e.type === 'spline' && !!e.closed) || (e.type === 'ellipse' && !e.s) || !!bs.periodic;
  const mid = (lo + hi) / 2;
  return closed ? [...paramPieces(derivs, bs.knots, bs.deg, lo, mid), ...paramPieces(derivs, bs.knots, bs.deg, mid, hi)] : paramPieces(derivs, bs.knots, bs.deg, lo, hi);
}

/** One curve of a 3D sketch (path-sketch3d's segment) → pieces. */
function pieces3d(s) {
  if (!s.curve) return [{ kind: 'line', a: s.a, b: s.b }];
  if (s.arc) return s.closed ? halves(s.arc.c, s.arc.n, s.a) : [arcPiece(s.arc.c, V.norm(s.arc.n), s.a, s.b)];
  const derivs = (u) => { const [p, d] = CRV.derivs(s.curve, u, 1); return [[p[0], p[1], p[2]], [d[0], d[1], d[2]]]; };
  const [lo, hi] = CRV.domain(s.curve), mid = (lo + hi) / 2;
  return s.closed ? [...paramPieces(derivs, s.curve.knots, s.curve.deg, lo, mid), ...paramPieces(derivs, s.curve.knots, s.curve.deg, mid, hi)] : paramPieces(derivs, s.curve.knots, s.curve.deg, lo, hi);
}

export const piecesLength = (pieces) => pieces.reduce((m, p) => m + SF.walker(p).len, 0);
const startOf = (p) => (p.kind === 'param' ? p.d(p.lo)[0] : p.a);
const endOf = (p) => (p.kind === 'param' ? p.d(p.hi)[0] : p.b);

/**
 * The curves the items name, in order. get(sketch id) → { sk, frame } (2D), { sk, space: true } (3D) or null when it is not
 * there. → { curves: [{ key, sketch, id, pieces, length, a, b, closed, normal }], lost: [{ item, sketch }] }
 */
export function pathCurves(items, get) {
  const curves = [], lost = [], seen = new Set();
  items.forEach((item, i) => {
    const got = get(item.sketch);
    if (!got) { lost.push({ item: i, sketch: item.sketch }); return; }
    const picked = R.picked([item], item.sketch, got.sk);
    if (picked.gone) lost.push({ item: i, sketch: item.sketch });
    for (const id of picked.ids) {
      const key = `along|${item.sketch}|${id}`;
      if (seen.has(key) || curves.length >= WELD_PATH_MAX_CURVES) continue;
      let pieces = null;
      if (got.space) pieces = pathSegments(got.sk, [id]).flatMap(pieces3d);
      else { const e = got.sk.entities.find((x) => x.id === id); pieces = e && pieces2d(got.sk, got.frame, e); }
      if (!pieces?.length) continue;
      const length = piecesLength(pieces);
      if (!(length > 0.05)) continue;
      seen.add(key);
      const a = startOf(pieces[0]), b = endOf(pieces[pieces.length - 1]);
      curves.push({ key, sketch: item.sketch, id, pieces, length, a, b, closed: V.len(V.sub(a, b)) <= 1e-6 * Math.max(1, V.len(a)), normal: got.space ? [0, 0, 1] : V.norm(got.frame.n) });
    }
  });
  return { curves, lost };
}

/**
 * Curves that join end to end run as one bead. → { chains: [{ key, curves, pieces, closed, length, normal }], branched: [curve] }
 * A set of curves where three or more ends meet is no one bead: they are all refused (`branched`).
 */
export function chains(curves) {
  const sc = Math.max(1, ...curves.flatMap((c) => [V.len(c.a), V.len(c.b)])), same = (p, q) => V.len(V.sub(p, q)) <= 1e-6 * sc;
  const used = new Set(), out = [], branched = [];
  const degree = (p) => curves.reduce((n, c) => n + (c.closed ? 0 : (same(c.a, p) ? 1 : 0) + (same(c.b, p) ? 1 : 0)), 0);
  const touches = (x, y) => !x.closed && !y.closed && [x.a, x.b].some((p) => same(p, y.a) || same(p, y.b));
  for (const first of curves) {
    if (used.has(first)) continue;
    const group = [first];
    used.add(first);
    for (let i = 0; i < group.length; i++) for (const c of curves) if (!used.has(c) && touches(group[i], c)) { used.add(c); group.push(c); }
    if (group.some((c) => !c.closed && (degree(c.a) > 2 || degree(c.b) > 2))) { branched.push(...group); continue; }
    const flip = (c) => ({ ...c, a: c.b, b: c.a, pieces: c.pieces.slice().reverse().map(SF.reversed) });
    let start = group.find((c) => degree(c.a) === 1) || null;
    const flipped = start ? null : group.find((c) => degree(c.b) === 1);
    const order = [start || (flipped ? flip(flipped) : group[0])], done = new Set([(start || flipped || group[0]).key]);
    while (order.length < group.length) {
      const tip = order[order.length - 1].b, next = group.find((c) => !done.has(c.key) && (same(c.a, tip) || same(c.b, tip)));
      if (!next) break;
      done.add(next.key);
      order.push(same(next.a, tip) ? next : flip(next));
    }
    const closed = order[0].closed || same(order[0].a, order[order.length - 1].b);
    out.push({ key: first.key, curves: order, pieces: order.flatMap((c) => c.pieces), closed, length: order.reduce((m, c) => m + c.length, 0), normal: first.normal });
  }
  return { chains: out, branched };
}

/** The part of a chain's pieces between the arc lengths `from` and `to`. */
export function cutPieces(pieces, from, to) {
  const out = [];
  let at = 0;
  for (const p of pieces) {
    const len = SF.walker(p).len, lo = Math.max(0, from - at), hi = Math.min(len, to - at);
    at += len;
    if (hi - lo <= 1e-9 * Math.max(1, len)) continue;
    out.push(lo <= 1e-9 * len && hi >= len * (1 - 1e-9) ? p : SF.slice(p, lo, hi));
  }
  return out;
}

/** The section in its own plane (U, V about the path): round of diameter d, or a right isosceles triangle with its corner on the path. */
export function section({ shape, d, leg, turn = 0 }) {
  if (shape !== 'triangle') {
    const r = d / 2, ring = (n) => Array.from({ length: n }, (_, i) => [r * Math.cos(i * TAU / n), r * Math.sin(i * TAU / n)]);
    return { round: r, pts: ring(48), check: ring(24), area: Math.PI * r * r, reach: r };
  }
  const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180);
  const pts = [[0, 0], [leg, 0], [0, leg]].map(([x, y]) => [x * c - y * s, x * s + y * c]);
  const check = pts.flatMap((p, i) => [p, [(p[0] + pts[(i + 1) % 3][0]) / 2, (p[1] + pts[(i + 1) % 3][1]) / 2]]);
  return { round: null, pts, check, area: leg * leg / 2, reach: leg };
}

/**
 * The frames of a swept bead and the section placed at the path's start. V is the reference direction (a 2D sketch's normal,
 * Z for a 3D sketch) made square to the path, U lies square to both. → { frames, put([u, v]), bad: null | { why } }
 */
export function tube(pieces, normal, sec, closed = false) {
  const frames = SF.sweepFrames(pieces, { closed, mode: 'rmf' });
  const { p, t } = frames.first;
  let up = V.sub(normal, V.mul(t, V.dot(normal, t)));
  if (V.len(up) < 0.05) { const x = Math.abs(t[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; up = V.sub(x, V.mul(t, V.dot(x, t))); }
  up = V.norm(up);
  const U = V.norm(V.cross(up, t)), put = ([a, b]) => V.add(p, V.add(V.mul(U, a), V.mul(up, b)));
  return { frames, put, U, up, bad: SF.selfHit(frames, sec.check.map(put)) };
}

/** The triangles of a bead for the mesh engine: the section at every sample of the path, mitred at corners, with flat ends. */
export function tubeMesh(t, sec, closed = false) {
  const { frames, put } = t, ring = sec.pts.map(put), n = ring.length, byStart = new Map(frames.samples.map((l) => [l[0].s, l]));
  const rings = [];
  const list = frames.runs.flatMap((r) => r.pieces).sort((a, b) => a.s0 - b.s0);
  for (const b of list) {
    const samples = byStart.get(b.s0);
    samples.forEach((q, i) => {
      if (rings.length && i === 0) return;   // the joint is the last ring of the piece before
      rings.push(ring.map((X) => SF.place(frames, b, { p: q.p, t: q.t, u: q.u, v: q.v, s: q.s, roll: 0, k: 1 }, X)));
    });
  }
  if (closed) rings.pop();   // the last ring is the first
  const positions = rings.flat().flat(), tris = [], m = rings.length;
  for (let i = 0; i < (closed ? m : m - 1); i++) {
    const a = i * n, b = ((i + 1) % m) * n;
    for (let j = 0; j < n; j++) { const k = (j + 1) % n; tris.push(a + j, a + k, b + k, a + j, b + k, b + j); }
  }
  if (!closed) for (let j = 1; j + 1 < n; j++) { tris.push(0, j + 1, j); const l = (m - 1) * n; tris.push(l, l + j, l + j + 1); }
  // the triangles face out: a bead with negative volume is turned over
  let vol = 0;
  const P = (i) => [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]], o = P(0);
  for (let k = 0; k < tris.length; k += 3) { const a = V.sub(P(tris[k]), o), b = V.sub(P(tris[k + 1]), o), c = V.sub(P(tris[k + 2]), o); vol += V.dot(a, V.cross(b, c)) / 6; }
  if (vol < 0) for (let k = 0; k < tris.length; k += 3) { const x = tris[k + 1]; tris[k + 1] = tris[k + 2]; tris[k + 2] = x; }
  return { positions, indices: tris, volume: Math.abs(vol), ends: closed ? 0 : (n - 2) * 2 };
}

/** The stretches a chain of length L is welded in: whole, tacks or intermittent (the feature's own numbers). */
export function weldSpans(f, L, most) {
  return f.stitch === true ? stitchSpans(0, L, f.stitchLength, f.stitchPitch, 0, 0, L, most) : f.tacks ? tackSpans(L, f.tackLength, f.pitch, most) : [[0, L]];
}

/** What a step along a path has to say: → {} or { warning }. */
export function weldWarning(t, wa, f, { curves, lost, tight, branched, capped }) {
  const out = [
    ...(!f.along.length ? [wa('mw1690.err_none')] : []),
    ...(lost.length ? [wa('mw1690.err_missing', { n: lost.length })] : []),
    ...(f.along.length && !curves.length && !lost.length ? [wa('mw1690.err_empty')] : []),
    ...(tight.length ? [wa('mw1690.err_tight', { n: tight.length })] : []),
    ...(branched.length ? [wa('mw1690.err_branch')] : []),
    ...(capped ? [t('model.bodies.weld.capped')] : []),
  ];
  return out.length ? { warning: out.join(' ') } : {};
}
