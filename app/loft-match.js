/* SPDX-License-Identifier: Apache-2.0 */
/**
 * loft-match.js (MW.1770) — matching points of a loft: which point of each section goes with which (DOM-free; our own construction).
 *
 *   line  = one entry per section of the loft, in section order: { corner: i } | { side: i, t: 0..1 } | null (no point yet)
 *   ring  = a section's curves in 3-D, in order round the loop: { kind: 'line'|'arc'|'circle' } as the exact loft takes them, or
 *           plain cc-nurbs curves. A lone circle has no corner: its one side runs t = 0..1 once round from its x axis.
 *
 * An entry counts on the loop as drawn (`drawn`); the loft may turn a loop the other way, so the entry is turned into the point in
 * space and that point is found again on the loop as built (`ring`).
 *
 * The rule: every loop starts at the point of line 1; a point on a side cuts that side there; the lines keep one order round every
 * loop; between two neighboring lines every loop has the same number of sides. A circle is cut at the lines' points, and between
 * them in as many arcs as the loops with corners have sides there.
 */
import * as V from './vec.js';

export class MatchRefuse extends Error { constructor(code, vars = {}) { super('loft match: ' + code); this.code = code; this.vars = vars; } }
const refuse = (code, vars) => { throw new MatchRefuse(code, vars); };

const TAU = 2 * Math.PI, EPS = 1e-6;
const mod = (a, m) => ((a % m) + m) % m;
export const isRound = (ring) => ring.length === 1 && ring[0].kind === 'circle';
const onCircle = (g, th) => V.add(g.c, V.add(V.mul(g.x, g.r * Math.cos(th)), V.mul(g.y, g.r * Math.sin(th))));
const nurbsOf = (c) => (c.cvs ? c : { deg: c.degree, knots: c.knots, cvs: c.cps, w: c.w || null });

/** The point at share t (0..1) of one side. */
export function pointOnSide(N, c, t) {
  if (c.kind === 'line') return V.add(c.a, V.mul(V.sub(c.b, c.a), t));
  if (c.kind === 'arc') return onCircle(c, c.t0 + (c.t1 - c.t0) * t);
  if (c.kind === 'circle') return onCircle(c, TAU * t);
  const n = nurbsOf(c), [a, b] = N.curve.domain(n);
  return N.curve.point(n, a + (b - a) * t);
}

/** The share t of one side that lies nearest p. */
function shareNear(N, c, p) {
  if (c.kind === 'line') { const ab = V.sub(c.b, c.a), l = V.dot(ab, ab); return l ? Math.min(1, Math.max(0, V.dot(V.sub(p, c.a), ab) / l)) : 0; }
  if (c.kind === 'circle' || c.kind === 'arc') {
    const d = V.sub(p, c.c), th = Math.atan2(V.dot(d, c.y), V.dot(d, c.x));
    if (c.kind === 'circle') return mod(th / TAU, 1);
    const span = c.t1 - c.t0, at = mod(th - c.t0, TAU);
    if (at <= span) return at / span;
    return at - span < TAU - at ? 1 : 0;
  }
  const n = nurbsOf(c), [a, b] = N.curve.domain(n), hit = N.curve.closestParam(n, p);
  return (hit.u - a) / (b - a);
}

/** The place of a loop nearest p → { side, t, d (distance), point }. */
export function nearestOnRing(N, ring, p) {
  let best = null;
  ring.forEach((c, side) => {
    const t = shareNear(N, c, p), point = pointOnSide(N, c, t), d = V.len(V.sub(p, point));
    if (!best || d < best.d) best = { side, t, d, point };
  });
  return best;
}

/** Where an entry stands on the drawn loop, or null when the loop no longer has that corner or side. */
export function entryPoint(N, drawn, entry) {
  if (!entry) return null;
  if (entry.corner !== undefined) return isRound(drawn) || !drawn[entry.corner] ? null : pointOnSide(N, drawn[entry.corner], 0);
  return drawn[entry.side] ? pointOnSide(N, drawn[entry.side], entry.t) : null;
}

/** The part of one side between shares a and b. */
function cutSide(N, c, a, b) {
  if (a <= EPS && b >= 1 - EPS) return c;
  if (c.kind === 'line') return { kind: 'line', a: pointOnSide(N, c, a), b: pointOnSide(N, c, b) };
  if (c.kind === 'arc') return { ...c, t0: c.t0 + (c.t1 - c.t0) * a, t1: c.t0 + (c.t1 - c.t0) * b };
  let n = nurbsOf(c);
  const [lo, hi] = N.curve.domain(n), at = (s) => lo + (hi - lo) * s;
  if (a > EPS) n = N.curve.split(n, at(a))[1];
  if (b < 1 - EPS) n = N.curve.split(n, at(b))[0];
  if (c.kind !== 'nurbs') return n;
  const cps = n.cvs.map((q) => q.slice());
  return { kind: 'nurbs', degree: n.deg, deg: n.deg, knots: n.knots.slice(), cps, cvs: cps, ...(n.w ? { w: n.w.slice() } : {}) };
}

const lengthOf = (N, c, a, b) => {
  let len = 0, last = pointOnSide(N, c, a);
  for (let q = 1; q <= 32; q++) { const p = pointOnSide(N, c, a + ((b - a) * q) / 32); len += V.len(V.sub(p, last)); last = p; }
  return len;
};

/** Points along a loop for the twist test: the same number on every side. */
export const sampleRing = (N, ring, per = 16) => ring.flatMap((c) => Array.from({ length: per }, (_, q) => pointOnSide(N, c, q / per)));

/**
 * The loops of the sections turned and cut by the matching lines.
 *   rings: the loops as built · drawn: the same loops as drawn · lines: the feature's `match` · at: each loop's place among the
 *   loft's sections · names: the sections' names
 *   → { rings: [the new loops, all with one number of sides], from: [side of the leading loop each new side came from], lead }
 * Throws MatchRefuse: lost {line, section} · shared {line, other, section} · order {section, other} ·
 *   counts {a, b, section, n, other, m}.
 */
export function matchLoops(N, { rings, drawn, lines, at = rings.map((_, k) => k), names }) {
  const L = lines.length;
  const loops = rings.map((ring, k) => {
    const round = isRound(ring), m = ring.length;
    const u = lines.map((line, j) => {
      const entry = line[at[k]], p = entryPoint(N, drawn[k], entry);
      if (!p) refuse('lost', { line: j + 1, section: names[k] });
      const hit = nearestOnRing(N, ring, p);
      if (entry.corner !== undefined) return mod(hit.side + Math.round(hit.t), m);
      const x = hit.side + hit.t;
      return mod(Math.abs(x - Math.round(x)) < EPS && !round ? Math.round(x) : x, m);
    });
    // each line's way round from line 1
    const d = u.map((x) => { const r = mod(x - u[0], m); return r > m - EPS ? 0 : r; });
    const order = d.map((_, j) => j).sort((a, b) => d[a] - d[b] || a - b);
    for (let p = 1; p < L; p++) if (d[order[p]] - d[order[p - 1]] < EPS) refuse('shared', { line: order[p - 1] + 1, other: order[p] + 1, section: names[k] });
    return { ring, round, m, u0: u[0], d, order };
  });
  const corners = loops.map((s, k) => (s.round ? -1 : k)).filter((k) => k >= 0);
  const lead = corners.length ? corners[0] : 0, order = loops[0].order;
  loops.forEach((s, k) => { if (s.order.some((j, p) => j !== order[p])) refuse('order', { section: names[k], other: names[0] }); });
  /** The sides of loop s between line order[p] and the next line: [{ side, a, b }] (shares of that side). */
  const span = (s, p) => {
    const from = s.u0 + s.d[order[p]], to = s.u0 + (p + 1 < L ? s.d[order[p + 1]] : s.m);
    const breaks = [from];
    for (let c = Math.floor(from) + 1; c < to - EPS; c++) if (c > from + EPS) breaks.push(c);
    breaks.push(to);
    return breaks.slice(1).map((end, i) => {
      const start = breaks[i], base = Math.floor(start + EPS);
      return { side: mod(base, s.m), a: Math.min(1, Math.max(0, start - base)), b: Math.min(1, Math.max(0, end - base)) };
    });
  };
  const spans = loops.map((s) => (s.round ? null : order.map((_, p) => span(s, p))));
  for (let p = 0; p < L; p++) for (const k of corners) {
    if (spans[k][p].length === spans[lead][p].length) continue;
    refuse('counts', { a: order[p] + 1, b: order[(p + 1) % L] + 1, section: names[k], n: spans[k][p].length, other: names[lead], m: spans[lead][p].length });
  }
  const out = loops.map((s, k) => {
    if (!s.round) return spans[k].flat().map((q) => cutSide(N, s.ring[q.side], q.a, q.b));
    // a circle: its x axis goes to line 1's point, then arcs: one per side the loops with corners have between two lines
    const g = s.ring[0], th = TAU * s.u0, x = V.add(V.mul(g.x, Math.cos(th)), V.mul(g.y, Math.sin(th))), y = V.sub(V.mul(g.y, Math.cos(th)), V.mul(g.x, Math.sin(th)));
    const cut = [0];
    for (let p = 0; p < L; p++) {
      const from = s.d[order[p]], to = p + 1 < L ? s.d[order[p + 1]] : 1;
      const lens = corners.length ? spans[lead][p].map((q) => lengthOf(N, loops[lead].ring[q.side], q.a, q.b)) : [1];
      const total = lens.reduce((a, b) => a + b, 0) || 1;
      let run = 0;
      lens.forEach((l, i) => { run += l; cut.push(i + 1 === lens.length ? to : from + ((to - from) * run) / total); });
    }
    if (cut.length === 2) return [{ kind: 'circle', c: g.c, x, y, r: g.r }];
    return cut.slice(1).map((t1, i) => ({ kind: 'arc', c: g.c, x, y, r: g.r, t0: TAU * cut[i], t1: TAU * t1 }));
  });
  const from = corners.length ? spans[lead].flat().map((q) => q.side) : out[lead].map(() => 0);
  return { rings: out, from, lead };
}

/** After a change of the sections (added, removed, reordered) every line keeps the entry of each section that is still there; a
 *  new section has none yet (null). `was` = sectionKeys() from before the change. */
export const sectionKeys = (f) => f.sections.map((s) => JSON.stringify(s));
export function keepLines(f, was) {
  if (!f.match) return;
  const now = sectionKeys(f);
  if (now.length === was.length && now.every((k, i) => k === was[i])) return;
  f.match = f.match.map((line) => now.map((k) => line[was.indexOf(k)] ?? null));
}
