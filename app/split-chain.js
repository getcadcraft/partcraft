/* SPDX-License-Identifier: Apache-2.0 */
/**
 * split-chain.js — a Split along an open chain of sketch curves (0.15 MW.715; DOM-free). krn-build.js builds it.
 *
 * The chain is carried on past both its ends (along their tangents) to a big circle round everything, and closed round that circle
 * on the chain's LEFT: a region whose prism along the sketch normal is the cutting tool. What the body shares with the prism is the
 * left of the chain, what is left after taking the prism away is the right. The chain runs from the end with the smaller x (then y)
 * to the other, so left and right do not depend on the order the curves were drawn in.
 *
 * Pieces are curve-wall.js pieces ({ k: 'l' | 'a' | 's', a, b, … }) in sketch coordinates.
 */
import { pointXY } from './sketch.js';
import { curvePiece, flipPiece, curveTangent, chainPoints, selfCrossing } from './curve-wall.js';

const TAU = 2 * Math.PI;
const turn = (v) => ((v % TAU) + TAU) % TAU;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The sketch's entities as one open chain → { pieces } or { why: 'type' | 'closed' | 'branch' | 'gap' | 'self', at? }. */
export function chainOfSketch(sk, ents) {
  const raw = [];
  for (const e of ents) {
    if (e.type === 'line') raw.push({ k: 'l', a: pointXY(sk, e.p1), b: pointXY(sk, e.p2) });
    else if (e.type === 'arc') { const c = pointXY(sk, e.c), s = pointXY(sk, e.s); raw.push({ k: 'a', a: s, b: pointXY(sk, e.e), c, r: dist(s, c), ccw: true }); }
    else if (e.type === 'spline' || e.type === 'ellipse' || e.type === 'conic') { const p = curvePiece(sk, e); if (p.ring) return { why: 'closed' }; raw.push(p); }
    else if (e.type === 'circle') return { why: 'closed' };
    else return { why: 'type' };
  }
  const size = Math.max(1, ...raw.flatMap((x) => [Math.hypot(...x.a), Math.hypot(...x.b)])), tol = 1e-6 * size;
  const near = (p, q) => dist(p, q) <= tol;
  if (raw.some((x) => x.k === 'l' && near(x.a, x.b))) return { why: 'gap' };
  const degree = (p) => raw.reduce((n, x) => n + (near(x.a, p) ? 1 : 0) + (near(x.b, p) ? 1 : 0), 0);
  const free = [];
  for (const x of raw) for (const p of [x.a, x.b]) { const d = degree(p); if (d > 2) return { why: 'branch', at: p }; if (d === 1) free.push(p); }
  if (!free.length) return { why: 'closed' };
  if (free.length !== 2) return { why: 'gap', at: free[2] || free[0] };
  free.sort((p, q) => (Math.abs(p[0] - q[0]) > tol ? p[0] - q[0] : p[1] - q[1]));
  const left = new Set(raw.keys()), pieces = [];
  let at = free[0];
  while (left.size) {
    const i = [...left].find((k) => near(raw[k].a, at) || near(raw[k].b, at));
    if (i === undefined) return { why: 'gap', at };   // a second chain, apart from the first
    left.delete(i);
    const x = near(raw[i].a, at) ? raw[i] : flipPiece(raw[i]);
    pieces.push(x);
    at = x.b;
  }
  const cross = selfCrossing(chainPoints(pieces));
  return cross ? { why: 'self', at: cross } : { pieces };
}

/** Unit direction of travel of a piece at its start (false) or end (true). */
function tangentAt(x, atEnd) {
  if (x.k === 's') return curveTangent(x, atEnd);
  if (x.k === 'l') { const l = dist(x.a, x.b); return [(x.b[0] - x.a[0]) / l, (x.b[1] - x.a[1]) / l]; }
  const p = atEnd ? x.b : x.a, g = x.ccw ? 1 : -1;
  return [-g * (p[1] - x.c[1]) / x.r, g * (p[0] - x.c[0]) / x.r];
}

/**
 * The closed region on the chain's left, counter-clockwise: { loop: [pieces], rays: [[from, far], [from, far]] } or { why: 'ends' }
 * when the carried-on ends meet the chain or each other. `keep`: points [u, v] the big circle must hold (the bodies' corners).
 */
export function regionOfChain(pieces, keep) {
  const all = [...chainPoints(pieces), ...keep];
  const C = [0, 1].map((i) => (Math.min(...all.map((p) => p[i])) + Math.max(...all.map((p) => p[i]))) / 2);
  const R = 2 * Math.max(...all.map((p) => dist(p, C))) + 10;
  const first = pieces[0], last = pieces[pieces.length - 1];
  const far = (p, d) => { const q = [p[0] - C[0], p[1] - C[1]], k = q[0] * d[0] + q[1] * d[1], s = -k + Math.sqrt(Math.max(0, k * k - q[0] * q[0] - q[1] * q[1] + R * R)); return [p[0] + s * d[0], p[1] + s * d[1]]; };
  const A = first.a, B = last.b, ta = tangentAt(first, false), tb = tangentAt(last, true);
  const Af = far(A, [-ta[0], -ta[1]]), Bf = far(B, tb);
  const loop = pieces.slice();
  // a straight end is simply made longer (no two faces in one plane); a curved end gets a tangent line of its own
  if (first.k === 'l') loop[0] = { ...loop[0], a: Af }; else loop.unshift({ k: 'l', a: Af, b: A });
  if (last.k === 'l') loop[loop.length - 1] = { ...loop[loop.length - 1], b: Bf }; else loop.push({ k: 'l', a: B, b: Bf });
  const a0 = Math.atan2(Bf[1] - C[1], Bf[0] - C[0]), sweep = turn(Math.atan2(Af[1] - C[1], Af[0] - C[0]) - a0) || TAU;
  const on = (th) => [C[0] + R * Math.cos(th), C[1] + R * Math.sin(th)];
  const half = on(a0 + sweep / 2);
  loop.push({ k: 'a', a: Bf, b: half, c: C, r: R, ccw: true }, { k: 'a', a: half, b: Af, c: C, r: R, ccw: true });
  if (selfCrossing(chainPoints(loop), true)) return { why: 'ends' };
  return { loop, rays: [[A, Af], [B, Bf]] };
}

/** A loop's pieces (lines and arcs only) as the segments kernel/shapes.js prism() takes. */
export function prismSegs(loop) {
  return loop.map((x) => {
    if (x.k === 'l') return { type: 'line', a: x.a, b: x.b };
    const a0 = Math.atan2(x.a[1] - x.c[1], x.a[0] - x.c[0]), a1 = Math.atan2(x.b[1] - x.c[1], x.b[0] - x.c[0]);
    const sweep = x.ccw ? turn(a1 - a0) || TAU : -(turn(a0 - a1) || TAU);
    return { type: 'arc', a: x.a, b: x.b, c: x.c, r: x.r, mid: [x.c[0] + x.r * Math.cos(a0 + sweep / 2), x.c[1] + x.r * Math.sin(a0 + sweep / 2)] };
  });
}

/** Is p inside (or on) the 2-D triangle t = [a, b, c] of either winding, with slack tol (mm)? */
function inTri(t, p, tol) {
  let neg = false, pos = false;
  for (let i = 0; i < 3; i++) {
    const a = t[i], b = t[(i + 1) % 3], d = ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / (dist(a, b) || 1);
    if (d > tol) pos = true; else if (d < -tol) neg = true;
  }
  return !(neg && pos);
}
/** Does the segment p→q run over the triangle for more than tol? (Liang-Barsky against its three sides.) */
function segOverTri(t, p, q, tol) {
  const area = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]);
  const g = area > 0 ? 1 : -1;
  let lo = 0, hi = 1;
  for (let i = 0; i < 3; i++) {
    const a = t[i], b = t[(i + 1) % 3], l = dist(a, b) || 1;
    const side = (s) => g * ((b[0] - a[0]) * (s[1] - a[1]) - (b[1] - a[1]) * (s[0] - a[0])) / l;
    const sp = side(p), sq = side(q);
    if (sp < -tol && sq < -tol) return false;
    if (sp < -tol) lo = Math.max(lo, (-tol - sp) / (sq - sp)); else if (sq < -tol) hi = Math.min(hi, (sp + tol) / (sp - sq));
    if (lo >= hi) return false;
  }
  return (hi - lo) * dist(p, q) > 4 * tol;
}

/**
 * Does an end of the chain stop inside the body's outline seen along the sketch normal (or point back into it)? `tris` are the
 * body's triangles flattened to the sketch plane; `size` the body's size. An end ON the outline counts as outside.
 */
export function endsInside(rays, tris, size) {
  const slack = 5e-4 * size, tol = 1e-7 * size;
  const solid = tris.filter((t) => Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0])) > 1e-9 * size * size);
  const covered = (p) => solid.some((t) => inTri(t, p, tol));
  for (const [p, far] of rays) {
    if ([0, 1, 2, 3, 4, 5, 6, 7].every((k) => covered([p[0] + slack * Math.cos(k * Math.PI / 4), p[1] + slack * Math.sin(k * Math.PI / 4)]))) return true;
    const L = dist(p, far), from = [p[0] + (far[0] - p[0]) * 2 * slack / L, p[1] + (far[1] - p[1]) * 2 * slack / L];
    if (solid.some((t) => segOverTri(t, from, far, tol))) return true;
  }
  return false;
}
