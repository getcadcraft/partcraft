/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-profile.js — an edge flange whose flat leg takes its outline and holes from a sketch (DOM-free). The sketch's
 * coordinates are read as the leg's own: X along the picked edge from its start (the left end seen from inside the bend),
 * Y outward from the end of the bend. The plane the sketch was drawn on plays no part.
 *
 *   flangeOutline(sk, segments, edgeLen) → { loops (the outline first, then the holes; sketch coordinates), x0, x1 (the side
 *     on Y = 0: the bend runs over it), height (the largest Y), curves (profile()'s) }
 * Refuses (Error, in words): an open outline, none, two outlines, one that crosses itself, one below Y = 0 or with no side on
 * it, two sides on it, a side past the edge's ends, a hole that touches the outline or the bend line.
 * outlineRectangle(sk, o0, run, length, edgeLen) draws the present rectangle and the fixed reference lines into a new sketch.
 */
import { profile, insideLoops, loopArea, addRect, addPoint, addLine, addConstraint } from './sketch.js';
import { t } from './i18n.js';

const no = (key, args) => { throw new Error(t('sheet.prof.err.' + key, args)); };
const n4 = (v) => +v.toFixed(4);

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const k = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k);
}
/** Do the segments a–b and c–d cross (each strictly splits the other) or come within tol of each other? */
function meet(a, b, c, d, tol) {
  const s = (p, q, r) => { const x = cross(p, q, r) / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1); return x > tol ? 1 : x < -tol ? -1 : 0; };
  if (s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0) return true;
  return segDist(a, c, d) <= tol || segDist(b, c, d) <= tol || segDist(c, a, b) <= tol || segDist(d, a, b) <= tol;
}
const edgesOf = (loop) => loop.map((p, i) => [p, loop[(i + 1) % loop.length], i]);

export function flangeOutline(sk, segments, edgeLen) {
  const pr = profile(sk, segments);
  if (pr.error) no('open', { why: pr.error });
  if (!pr.loops.length) no('none');
  const tol = 1e-6 * Math.max(1, edgeLen, ...pr.loops.flat().map((p) => Math.hypot(p[0], p[1])));
  const order = pr.loops.map((_, i) => i).sort((a, b) => Math.abs(loopArea(pr.loops[b])) - Math.abs(loopArea(pr.loops[a])));
  const loops = order.map((i) => pr.loops[i]);
  const [outer, ...holes] = loops;
  // a loop that crosses itself (neighbouring sides share their corner, so they are left out)
  const oe = edgesOf(outer), m = outer.length;
  for (let i = 0; i < m; i++) for (let j = i + 2; j < m; j++) {
    if (i === 0 && j === m - 1) continue;
    if (meet(oe[i][0], oe[i][1], oe[j][0], oe[j][1], tol)) no('crosses');
  }
  if (Math.abs(loopArea(outer)) <= tol * tol) no('none');
  for (let h = 0; h < holes.length; h++) {
    const hole = holes[h];
    const touches = hole.some((p) => p[1] <= tol) || edgesOf(hole).some(([a, b]) => oe.some(([c, d]) => meet(a, b, c, d, tol)));
    if (touches) no('hole');
    if (!insideLoops([outer], hole[0])) no('two');
    // a hole inside a hole, or two holes that overlap
    for (let g = 0; g < h; g++) {
      if (insideLoops([holes[g]], hole[0]) || insideLoops([hole], holes[g][0]) || edgesOf(hole).some(([a, b]) => edgesOf(holes[g]).some(([c, d]) => meet(a, b, c, d, tol)))) no('holes_meet');
    }
  }
  if (outer.some((p) => p[1] < -tol)) no('below');
  const on = (p) => Math.abs(p[1]) <= tol;
  const flat = oe.filter(([a, b]) => on(a) && on(b));
  if (!flat.length) no('no_side');
  const x0 = Math.min(...flat.flatMap(([a, b]) => [a[0], b[0]])), x1 = Math.max(...flat.flatMap(([a, b]) => [a[0], b[0]]));
  // one side: the pieces on Y = 0 cover x0 … x1 without a gap, and nothing else comes down to the line
  const covered = flat.reduce((s, [a, b]) => s + Math.abs(b[0] - a[0]), 0);
  if (covered < x1 - x0 - 4 * tol || outer.some((p) => on(p) && (p[0] < x0 - tol || p[0] > x1 + tol))) no('sides');
  if (!(x1 - x0 > 1e-4)) no('no_side');
  if (x0 < -tol || x1 > edgeLen + tol) no('past_edge', { from: n4(x0), to: n4(x1), len: n4(edgeLen) });
  return { loops, curves: pr.curves, x0: Math.max(0, x0), x1: Math.min(edgeLen, x1), height: Math.max(...outer.map((p) => p[1])) };
}

/** The rectangle the flange has now (from o0, `run` wide, `length` high), with the bend line and the edge's two ends as fixed
 *  reference lines: what a new outline sketch starts with. */
export function outlineRectangle(sk, o0, run, length, edgeLen) {
  const tick = Math.max(1, Math.min(10, length / 4));
  for (const [a, b] of [[[0, 0], [edgeLen, 0]], [[0, 0], [0, -tick]], [[edgeLen, 0], [edgeLen, -tick]]]) {
    const p = addPoint(sk, a[0], a[1], { construction: true }), q = addPoint(sk, b[0], b[1], { construction: true });
    addConstraint(sk, 'fix', [p]);
    addConstraint(sk, 'fix', [q]);
    addLine(sk, p, q, { construction: true });
  }
  addRect(sk, [o0, 0], [o0 + run, length]);
}
