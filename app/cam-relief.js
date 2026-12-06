/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-relief.js — 0.13 MW.19: corner reliefs ("dogbone", "T-bone") in the toolpath, for the 2D contour and pocket operations (DOM-free).
 *
 * A round tool leaves a radius in every inside corner. This overcuts the corner in the TOOLPATH only (the model is not changed): at
 * each sharp inside corner of the tool-centre path the tool goes out to the relief position along a straight line and comes back.
 * Everything stays exact lines (the post writes G1): nothing is faceted.
 *
 *   A corner of the path = two straight prims that meet at a point V with a turn between 5 and 175 degrees. The wall corner C that the tool
 *   could not reach is where the two walls (each `d` from the path, d = tool radius + stock left) meet: C = V + d (n1 + n2) / (1 + n1.n2) for
 *   the side normals n1, n2; it must be a corner (vertex) of the part's own outline, which also tells the inside corners from any other sharp turn.
 *     dogbone: the centre goes to R from C on the corner's bisector, so the tool edge reaches C. From V that is |VC| - R:
 *              R (sqrt(2) - 1) for a 90 degree corner; in general R (1 / cos(turn / 2) - 1) when d = R.
 *     tbone:   the centre goes to R / sin(wedge) from C along one wall (the longer or the shorter of the two path segments), where
 *              the tool just touches the other wall's line at C.
 *   Corners where an arc meets a line, and corners already rounded, get nothing: a path that has had the relief modelled has no sharp
 *   line-to-line corner left, so nothing is added twice.
 */
import * as O from './cam-offset.js';

export const RELIEF_CHOICES = ['none', 'dogbone', 'tbone'];
export const RELIEF_SIDES = ['long', 'short'];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cr = (a, b) => a[0] * b[1] - a[1] * b[0];
const nrm = (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };

const isVertex = (q, loops) => loops.some((l) => l.some((p) => Math.hypot(p.s[0] - q[0], p.s[1] - q[1]) <= 1e-4));

/**
 * The excursion for the corner where prim a (a line) ends and prim b (a line) starts, or null.
 *   opts { style, side, R, d, outline (region loops), tol }
 * -> { v, q, corner } with v the corner of the path, q the relief position (centre of the tool), corner the wall corner.
 */
export function reliefAt(a, b, opts) {
  if (a.k !== 'L' || b.k !== 'L') return null;
  const ti = nrm(sub(a.e, a.s)), to = nrm(sub(b.e, b.s));
  const turn = Math.atan2(cr(ti, to), dot(ti, to));
  const phi = Math.abs(turn);
  if (!(phi > 5 * Math.PI / 180 && phi < 175 * Math.PI / 180)) return null;
  const V = a.e, { R, d } = opts;
  // both side normals the same way; the wall corner is on whichever side lands on the outline
  for (const s of [1, -1]) {
    const n1 = mul([-ti[1], ti[0]], s), n2 = mul([-to[1], to[0]], s);
    const den = 1 + dot(n1, n2);
    if (den < 1e-9) continue;
    const C = add(V, mul(add(n1, n2), d / den));
    if (!isVertex(C, opts.outline)) continue;   // a sharp corner of the outline itself, not a point on a wall or a facet of a curve
    // both walls are straight on the outline for a way out from C (a line meeting an arc or a rounded corner is not a sharp inside corner)
    const t = Math.min(O.lengthOf(a), O.lengthOf(b), 2) * 0.5;
    if (O.distToLoops(add(C, mul(ti, -t)), opts.outline) > 1e-4 || O.distToLoops(add(C, mul(to, t)), opts.outline) > 1e-4) continue;
    const vc = sub(C, V), L = Math.hypot(vc[0], vc[1]);
    let Q;
    if (opts.style === 'dogbone') {
      if (L <= R + 1e-9) return null;
      Q = add(C, mul(nrm(sub(V, C)), R));
    } else {
      // along the wall of the longer (or shorter) segment: back along a for wall 1, forward along b for wall 2
      const la = O.lengthOf(a), lb = O.lengthOf(b);
      const useA = opts.side === 'short' ? la <= lb : la >= lb;
      const dir = useA ? mul(ti, -1) : to;
      Q = add(C, mul(dir, R / Math.sin(phi)));
    }
    if (Math.hypot(Q[0] - V[0], Q[1] - V[1]) < 1e-6) return null;
    return { v: V, q: Q, corner: C };
  }
  return null;
}

/**
 * The loop with an out-and-back line at each sharp inside corner. `closed` loops also get the corner where the last prim meets the
 * first (its excursion is appended at the end, the loop still ends where it began).
 * -> { loop, count }
 */
export function relieveLoop(loop, opts, closed = true) {
  if (!opts || !opts.style || opts.style === 'none') return { loop, count: 0 };
  const out = [];
  let count = 0;
  const n = loop.length;
  for (let k = 0; k < n; k++) {
    out.push(loop[k]);
    if (k === n - 1 && !closed) break;
    const nxt = loop[(k + 1) % n];
    const r = reliefAt(loop[k], nxt, opts);
    if (!r) continue;
    const go = O.line(r.v, r.q), back = O.line(r.q, r.v);
    go.rl = true; back.rl = true;
    out.push(go, back);
    count++;
  }
  return { loop: out, count };
}
