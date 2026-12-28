/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-text-path.js — sketch text set along a curve (0.16 MW.1275; DOM-free: workers and Node read it).
 *
 * A text record on a curve carries
 *   path   { curve: <sketch entity id>, start: 'start' | 'middle' | 'end', side: 1 | -1, across: 'above' | 'center' | 'below', offset }
 *   glyphs [[x0, x1, loops, line] …]  where each letter sits in the record's own frame and how many of `loops` are its own
 *   placed [flat loop …]              the letters as they stand on the curve, in sketch coordinates (textLoops() hands these out)
 * The letters are laid out again after every solve (solver.js). The curve itself is an ordinary curve and is never changed. A record
 * whose curve is gone loses `path` and stays, as plain straight text, where its first letter last stood (x, y, angle).
 *
 * 0.16 MW.1620: `curves: [ids]` in place of `curve` is a path of several joined curves, in the order the text runs (the first is where
 * it starts); `upright: true` leaves every letter unturned; `fit: true` shrinks a text that is longer than its path (never enlarges).
 *
 * Every letter is rigid: placed by the middle of its advance at that distance along the curve and turned to the tangent there, so
 * kerning and letter spacing are kept as distances along the curve. `up` is always to the left of the reading direction, so the
 * letters are never mirrored; `side` picks the reading direction and with it the side the letters stand on.
 */
import * as S from './sketch.js';
import { pathOf } from './sketch-link.js';
import { stencilLoops } from './sketch-text-stencil.js';

const r6 = (v) => Math.round(v * 1e6) / 1e6;

/** The ids of a record's path, in order: one for `curve`, several for `curves`. */
export const pathIds = (path) => path?.curves || (path?.curve !== undefined ? [path.curve] : []);
/** A path record's curve field from a list of ids: `curve` for one, `curves` for a chain. */
export const pathField = (ids) => (ids.length === 1 ? { curve: ids[0] } : { curves: ids.slice() });

const nearTol = (sk) => 1e-4 * Math.max(1, S.extent(sk));   // as chainOf joins ends
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The two end points of an open curve, or null (a point, a closed curve, a missing id). */
function endsOfId(sk, id) {
  const e = S.byId(sk, id);
  if (!e || e.type === 'point') return null;
  const p = pathOf(sk, e);
  if (!(p.len > 1e-9) || p.closed) return null;
  return [p.at(0)[0], p.at(p.len)[0]];
}

/** Which way each curve of a chain is run: [{ id, fwd }] with every piece starting where the one before it ends, or null when two
 *  neighbors do not meet (or one is gone). `closed`: the last also ends where the first starts. */
export function orientChain(sk, ids) {
  const ends = ids.map((id) => endsOfId(sk, id));
  if (ids.length < 2 || ends.some((x) => !x)) return null;
  const tol = nearTol(sk);
  for (const first of [true, false]) {
    const items = [{ id: ids[0], fwd: first }];
    let tail = ends[0][first ? 1 : 0];
    for (let i = 1; i < ids.length; i++) {
      const [a, b] = ends[i], fwd = gap(a, tail) <= tol;
      if (!fwd && !(gap(b, tail) <= tol)) break;
      items.push({ id: ids[i], fwd }); tail = fwd ? b : a;
    }
    if (items.length === ids.length) return { items, closed: gap(tail, ends[0][first ? 0 : 1]) <= tol };
  }
  return null;
}

/** The pieces of a chain end to end as one path: { len, closed, at(s), cuts (s where each piece starts) }, or null. */
function joinedPath(sk, ids) {
  const chain = orientChain(sk, ids);
  if (!chain) return null;
  const pieces = [];
  let len = 0;
  for (const { id, fwd } of chain.items) {
    const p = pathOf(sk, S.byId(sk, id));
    pieces.push({ p, fwd, from: len });
    len += p.len;
  }
  const piece = (s) => { let i = pieces.length - 1; while (i > 0 && s < pieces[i].from) i--; return pieces[i]; };
  const at = (s) => {
    const q = piece(s), u = s - q.from, [pt, t] = q.p.at(q.fwd ? u : q.p.len - u);
    return [pt, q.fwd ? t : [-t[0], -t[1]]];
  };
  return { len, closed: chain.closed, at, piece };
}

/** The curve (an id) or chain of curves (ids in order) as this file reads it: { len, closed, at(s) → [point, unit tangent], dir (reading
 *  direction for side 1), zero (s of the place a closed path is measured from: 12 o'clock), radius(s) }, or null when it is not a path
 *  long enough to carry text. */
export function curveSampler(sk, ref) {
  const ids = Array.isArray(ref) ? ref : [ref];
  const chain = ids.length > 1;
  const id = ids[0];
  const e = chain ? { type: 'chain' } : S.byId(sk, id);
  if (!e || e.type === 'point') return null;
  const p = chain ? joinedPath(sk, ids) : pathOf(sk, e);
  if (!p || !(p.len > 1e-9)) return null;
  const { len, closed } = p;
  const at = (s) => p.at(closed ? ((s % len) + len) % len : Math.max(0, Math.min(len, s)));
  let dir = 1, zero = 0;
  if (e.type === 'circle' || e.type === 'arc') {
    dir = -1;   // clockwise: up is away from the centre
    if (e.type === 'circle') zero = len / 4;
  } else if (closed) {
    let area = 0, top = -Infinity, prev = at(0)[0];
    for (let i = 1; i <= 720; i++) {
      const q = at(len * i / 720)[0];
      area += prev[0] * q[1] - q[0] * prev[1];
      if (q[1] > top + 1e-9) { top = q[1]; zero = len * i / 720; }
      prev = q;
    }
    dir = area > 0 ? -1 : 1;
    if (chain) zero = topMiddle(at, len, top);   // a chain can have a flat top (a rounded rectangle): measured from its middle
  } else {
    const a = at(0)[0], b = at(len)[0], dx = b[0] - a[0];
    dir = dx > 1e-9 || (Math.abs(dx) <= 1e-9 && b[1] >= a[1]) ? 1 : -1;   // read from left to right (upward when upright)
  }
  /** Radius of curvature near s (Infinity where straight). */
  const radius = (s) => {
    let h = Math.min(len / 200, 0.5), lo = closed ? -Infinity : 0, hi = closed ? Infinity : len;
    if (chain) {   // a corner between two pieces is not a tight curve: look inside the piece only
      const m = closed ? ((s % len) + len) % len : Math.max(0, Math.min(len, s)), q = p.piece(m);
      lo = s - m + q.from; hi = lo + q.p.len - 1e-9 * len;
      h = Math.min(h, q.p.len / 4);
    }
    const s0 = Math.max(lo, s - h), s1 = Math.min(hi, s + h);
    const a = at(s0)[1], b = at(s1)[1];
    const turn = Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]));
    const span = s1 - s0;
    return turn > 1e-9 ? span / turn : Infinity;
  };
  return { len, closed, at, dir, zero, radius };
}

/** The s of the middle of the highest stretch of a closed path (the sample on it nearest the middle of its width). */
function topMiddle(at, len, top) {
  const eps = 1e-6 * Math.max(1, len), high = [];
  for (let i = 0; i < 2880; i++) { const q = at(len * i / 2880)[0]; if (q[1] >= top - eps) high.push([len * i / 2880, q[0]]); }
  if (!high.length) return 0;
  const xs = high.map((h) => h[1]), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  return high.reduce((best, h) => (Math.abs(h[1] - mid) < Math.abs(best[1] - mid) ? h : best))[0];
}

/** The width of each line of a run: Map(line → [x0, x1]). */
function lineSpans(glyphs) {
  const lines = new Map();
  for (const [x0, x1, , line = 0] of glyphs) {
    const l = lines.get(line) || [Infinity, -Infinity];
    l[0] = Math.min(l[0], x0, x1); l[1] = Math.max(l[1], x0, x1);
    lines.set(line, l);
  }
  return lines;
}

/** Shrink to fit: the one factor (never above 1) by which the widest line fits on a path `len` long. */
export function shrinkFactor(glyphs, len) {
  let widest = 0;
  for (const [a, b] of lineSpans(glyphs || []).values()) widest = Math.max(widest, b - a);
  return widest > len && len > 0 ? len / widest : 1;
}

/** The factor a record's letters are shown at now (1 = full size), for the panel. */
export function shownScale(sk, rec) {
  if (!rec.path?.fit || !rec.glyphs) return 1;
  const curve = curveSampler(sk, pathIds(rec.path));
  return curve ? shrinkFactor(rec.glyphs, curve.len) : 1;
}

/**
 * Where each letter of a run goes. `glyphs` as in the record, `curve` = curveSampler(), `path` = the record's path, `size` = the
 * capital height. → { places: [{ point: [x, y], tangent: [tx, ty], angle (degrees), mid (the letter's own x), shift (mm across), s } |
 * null when the letter does not fit], dropped (letters with outlines that do not fit) }.
 */
export function layoutOnPath(glyphs, curve, path, size = 0) {
  const { len, closed } = curve;
  // Upright letters keep reading the same way on either side (turning the reading round would spell the words backwards); `side` only
  // says on which side of the path they stand.
  const upright = !!path.upright, side = path.side === -1 ? -1 : 1, dir = curve.dir * (upright ? 1 : side);
  const lines = lineSpans(glyphs);
  const scale = path.fit ? shrinkFactor(glyphs, len) : 1;
  const lift = (path.offset || 0) - (path.across === 'center' ? size * scale / 2 : path.across === 'below' ? size * scale : 0);
  const eps = 1e-6 * Math.max(1, len);
  let dropped = 0;
  const places = glyphs.map(([x0, x1, loops, line = 0]) => {
    const [lx0, lx1] = lines.get(line), width = (lx1 - lx0) * scale;
    const k = path.start === 'middle' ? 0.5 : path.start === 'end' ? 1 : 0;
    // the stretch of curve there is to write on, as distances in the reading direction from the place measured from
    const lo = closed ? -k * len : 0;
    const from = closed ? -k * width : k * (len - width);
    const u0 = from + (Math.min(x0, x1) - lx0) * scale, u1 = from + (Math.max(x0, x1) - lx0) * scale;
    if (u0 < lo - eps || u1 > lo + len + eps) { if (loops) dropped++; return null; }
    const u = (u0 + u1) / 2;
    // open: measured from the end the reading starts at; closed: from 12 o'clock
    const s = closed ? curve.zero + dir * u : dir > 0 ? u : len - u;
    const [point, t] = curve.at(s), tangent = [dir * t[0], dir * t[1]], mid = (x0 + x1) / 2;
    if (upright) {
      // the middle of the letter goes out along the curve's normal; the letter itself is not turned
      const n = [-side * tangent[1], side * tangent[0]], out = lift + size * scale / 2;
      return { point: [point[0] + n[0] * out, point[1] + n[1] * out - size * scale / 2], tangent: [1, 0], angle: 0, mid, shift: 0, scale, s };
    }
    return { point, tangent, angle: Math.atan2(tangent[1], tangent[0]) * 180 / Math.PI, mid, shift: lift, scale, s };
  });
  return { places, dropped, scale };
}

/** The loops of one letter at its place: flat, in sketch coordinates. */
function put(flat, at) {
  const [c, s] = at.tangent, out = [], k = at.scale ?? 1;
  for (let i = 0; i + 1 < flat.length; i += 2) {
    const x = (flat[i] - at.mid) * k, y = flat[i + 1] * k + at.shift;
    out.push(r6(at.point[0] + x * c - y * s), r6(at.point[1] + x * s + y * c));
  }
  return out;
}

/** Take a record off its curve: plain straight text where the first letter last stood. */
export function dropPath(rec, lost = false) {
  delete rec.path; delete rec.glyphs; delete rec.placed; delete rec.dropped; delete rec.tight; delete rec.radius; delete rec.pathShort;
  if (lost) rec.pathLost = true; else delete rec.pathLost;
}

/**
 * The curves of a path that still hang together. A curve that is gone, or two neighbors that no longer meet, cut the chain; the text
 * keeps the stretch that holds its first curve, or, when that one is gone, the longest stretch left. → ids ([] = nothing left).
 */
export function keptRun(sk, ids) {
  const has = (id) => { const e = S.byId(sk, id); return !!e && e.type !== 'point' && pathOf(sk, e).len > 1e-9; };
  if (ids.length < 2) return ids.filter(has);
  const tol = nearTol(sk), ends = ids.map((id) => endsOfId(sk, id));
  const meet = (i, j) => !!ends[i] && !!ends[j] && ends[i].some((a) => ends[j].some((b) => gap(a, b) <= tol));
  const fits = (run) => run.length < 2 || !!orientChain(sk, run.map((i) => ids[i]));
  const runs = [];
  ids.forEach((id, i) => {
    if (!has(id)) return;
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1] === i - 1 && meet(i - 1, i) && fits([...last, i])) last.push(i); else runs.push([i]);
  });
  // a closed chain cut somewhere else: the end of the list runs on into its start
  if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1].at(-1) === ids.length - 1 && meet(ids.length - 1, 0)) {
    const tail = runs.pop(), joined = [...tail, ...runs[0]];
    if (fits(joined)) runs[0] = joined; else runs.push(tail);
  }
  const length = (run) => run.reduce((n, i) => n + pathOf(sk, S.byId(sk, ids[i])).len, 0);
  const best = runs.find((r) => r.includes(0)) || runs.sort((a, b) => length(b) - length(a))[0];
  return best ? best.map((i) => ids[i]) : [];
}

/** Lay one record out on its curve in `sk`. A lost curve drops the path; a record whose letters are not made yet is left alone. */
export function layoutRecord(sk, rec) {
  if (!rec.path) return rec;
  const ids = pathIds(rec.path), kept = keptRun(sk, ids);
  if (kept.length && (kept.length !== ids.length || kept.some((id, i) => id !== ids[i]))) {
    const { curve: _one, curves: _many, ...how } = rec.path;
    rec.path = { ...pathField(kept), ...how };
    if (kept.length < ids.length) rec.pathShort = true;
  }
  const curve = kept.length ? curveSampler(sk, kept) : null;
  if (!curve) { dropPath(rec, true); return rec; }
  const glyphs = rec.glyphs, loops = (rec.font === 'single' ? rec.strokes : rec.loops) || [];   // 0.16 MW.1777
  if (!glyphs || glyphs.reduce((n, g) => n + g[2], 0) !== loops.length) { delete rec.placed; return rec; }   // stale letters (made again before the build)
  const { places, dropped } = layoutOnPath(glyphs, curve, rec.path, rec.size);
  const placed = [];
  let at = 0, first = null;
  glyphs.forEach(([, , n], i) => {
    let own = loops.slice(at, at + n);
    at += n;
    const p = places[i];
    if (!p || !n) return;
    first ||= p;
    if (rec.stencil) own = stencilLoops(own, rec.stencil).loops;
    for (const flat of own) placed.push(put(flat, p));
  });
  rec.placed = placed;
  rec.dropped = dropped;
  delete rec.pathLost;
  // the place of the straight text that would start where the first letter stands (kept for a lost curve)
  if (first) {
    const [c, s] = first.tangent;   // upright: angle 0
    rec.x = r6(first.point[0] - first.mid * c - first.shift * s); rec.y = r6(first.point[1] - first.mid * s + first.shift * c); rec.angle = r6(first.angle);
  }
  // letters taller than the curve's radius collide on its inner side: said in the panel
  let r = Infinity;
  for (const p of places) if (p) r = Math.min(r, curve.radius(p.s));
  if (r < rec.size) { rec.tight = true; rec.radius = r6(r); } else { delete rec.tight; delete rec.radius; }
  return rec;
}

/** Every text of a sketch that runs along a curve, laid out again (after each solve). */
export function layoutPaths(sk) {
  for (const rec of sk.texts || []) if (rec.path) layoutRecord(sk, rec);
}
