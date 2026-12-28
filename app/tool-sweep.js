/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: no user-facing text; refusals are codes (krn-build.js words them). */
/**
 * tool-sweep.js — the solid a flat, ball-end, bull-nose or plain ball tool leaves along a path (MW.1530; DOM-free; our own construction).
 *
 * The tool is a body of revolution about the upright axis: a flat floor of radius a, a round corner of radius c (R = a + c),
 * a straight shank up to the height `top`, and a flat top. All of it is convex. A plain ball (kind 'sphere') is just a sphere
 * about its centre.
 *
 *   straight move         half the tool at each end + the faces drawn along the move from the tool's outline seen along it
 *                         (level: planes and cylinders; sloped: oblique round cylinders as rational faces, bull corner fitted)
 *   level arc             half the tool at each end + the upright section turned about the arc's axis (planes, cylinders, rings)
 *   sloped arc, helix,    stations along the move; the outline at each station is skinned (cubic along the move)
 *   spline
 * Where the curve bends tighter than the tool, the move is walked in short straight pieces (within FIT_TOL).
 * Pieces of neighboring moves overlap by the whole tool at their joint; the exact engine joins them.
 *
 *   toolShape(tool)                           → { kind, R, a, c }
 *   toolVolume(tool, top)                     the tool's own volume
 *   linePiece(tool, p0, p1, top)              p0, p1: the TIP (sphere: the centre); top: absolute height of the shank's end
 *   arcPiece(tool, move, top)                 level arc { p0, p1, c: [cx, cy], sweep }
 *   fittedPiece(tool, path, top)              path(u ∈ [0,1]) → [point, derivative]
 *   pathPieces(tool, moves, top)              moves: {k:'line',a,b} | {k:'arc',a,b,c:[cx,cy],sweep} | {k:'arc3',a,b,c,n,sweep} |
 *                                             {k:'curve', f(u) → [p, d]}  →  [{ topo, move, fit }]
 * Throws SweepRefuse(code).
 */
import * as V from './vec.js';
import { solve as solveRows } from './nurbs/vec.js';
import * as B from './nurbs/basis.js';
import { boxOf } from './kernel/shapes.js';

export class SweepRefuse extends Error { constructor(code, vars = {}) { super('tool sweep: ' + code); this.code = code; this.vars = vars; } }
const refuse = (code, vars) => { throw new SweepRefuse(code, vars); };

export const FIT_TOL = 0.001;
export const KINDS = ['flat', 'ball', 'bull', 'sphere'];
const PI = Math.PI, Z = [0, 0, 1];
const add = V.add, sub = V.sub, mul = V.mul, dot = V.dot, cross = V.cross, len = V.len, norm = V.norm;
const at = (o, ...terms) => { let p = o; for (const [k, v] of terms) p = add(p, mul(v, k)); return p; };

export function toolShape(tool) {
  const R = tool.d / 2;
  if (!KINDS.includes(tool.kind)) refuse('kind');
  if (!(R > 0) || !Number.isFinite(R)) refuse('diameter');
  if (tool.kind === 'flat') return { kind: 'flat', R, a: R, c: 0 };
  if (tool.kind === 'ball') return { kind: 'ball', R, a: 0, c: R };
  if (tool.kind === 'sphere') return { kind: 'sphere', R, a: 0, c: R };
  const c = tool.cornerR;
  if (!(c > 0) || c > R + 1e-9) refuse('corner');
  if (Math.abs(c - R) <= 1e-9) return { kind: 'ball', R, a: 0, c: R };
  return { kind: 'bull', R, a: R - c, c };
}

export function toolVolume(tool, top) {
  const s = toolShape(tool), { R, a, c } = s;
  if (s.kind === 'sphere') return 4 / 3 * PI * R ** 3;
  // the flat floor's cylinder, the ring of the corner (Pappus: a quarter disc about the axis), the shank
  const corner = c > 0 ? PI * a * a * c + (PI * c * c / 4) * 2 * PI * a + 2 / 3 * PI * c ** 3 : 0;
  return corner + PI * R * R * (top - c);
}

// ------------------------------------------------------------------------------------------------ curves and the welder

const lineC = (p, q) => ({ k: 'line', p, q });
const arcC = (c, x, y, r, t0, t1) => ({ k: 'arc', c, x, y, r, t0, t1 });
const bsC = (deg, knots, cps, w = null) => ({ k: 'bs', deg, knots, cps, w });
const ellC = (c, x, y, ra, rb, t0, t1) => ({ k: 'ell', c, x, y, a: ra, b: rb, t0, t1 });
const arcAt = (e, t) => at(e.c, [e.r * Math.cos(t), e.x], [e.r * Math.sin(t), e.y]);

export function bsPoint(deg, knots, cps, w, u) {
  const n = cps.length - 1, span = B.findSpan(n, deg, u, knots), N = B.basisFuns(span, u, deg, knots);
  let x = 0, y = 0, z = 0, s = 0;
  for (let j = 0; j <= deg; j++) { const i = span - deg + j, k = N[j] * (w ? w[i] : 1); x += cps[i][0] * k; y += cps[i][1] * k; z += cps[i][2] * k; s += k; }
  return [x / s, y / s, z / s];
}
const curvePoint = (e, f) => {
  if (e.k === 'line') return add(e.p, mul(sub(e.q, e.p), f));
  if (e.k === 'arc') return arcAt(e, e.t0 + (e.t1 - e.t0) * f);
  if (e.k === 'ell') { const t = e.t0 + (e.t1 - e.t0) * f; return at(e.c, [e.a * Math.cos(t), e.x], [e.b * Math.sin(t), e.y]); }
  const a = e.knots[0], b = e.knots[e.knots.length - 1];
  return bsPoint(e.deg, e.knots, e.cps, e.w, a + (b - a) * f);
};

/** A closed shell written face by face: vertices and edges that are the same place are the same record. */
function shell(EPS = 2e-6) {
  const vertices = [], edges = [], recs = [], faces = [], grid = new Map();
  const vtx = (p) => {
    const q = p.map((v) => Math.round(v / 1e-3));
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const n of grid.get(`${q[0] + i},${q[1] + j},${q[2] + k}`) || []) if (len(sub(vertices[n], p)) < EPS) return n;
    const n = vertices.push(p) - 1, key = q.join(',');
    (grid.get(key) || grid.set(key, []).get(key)).push(n);
    return n;
  };
  const edge = (e) => {
    const p = curvePoint(e, 0), q = curvePoint(e, 1), m = curvePoint(e, 0.5);
    if (len(sub(p, q)) < EPS && len(sub(p, m)) < EPS) return 0;   // no length (a floor of no radius)
    const a = vtx(p), b = vtx(q);
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i];
      if (((r.a === a && r.b === b) || (r.a === b && r.b === a)) && len(sub(r.m, m)) < 2e-5) return r.a === a && a !== b ? i + 1 : -(i + 1);
    }
    let c, t;
    if (e.k === 'line') { const d = sub(vertices[b], vertices[a]), L = len(d); c = { kind: 'line', p: vertices[a], d: mul(d, 1 / L) }; t = [0, L]; }
    else if (e.k === 'arc') { c = { kind: 'circle', c: e.c, x: e.x, y: e.y, a: e.r, b: e.r }; t = [e.t0, e.t1]; }
    else if (e.k === 'ell') { c = { kind: 'ellipse', c: e.c, x: e.x, y: e.y, a: e.a, b: e.b }; t = [e.t0, e.t1]; }
    else { c = { kind: 'nurbs', degree: e.deg, knots: e.knots.slice(), cps: e.cps.flat(), ...(e.w ? { w: e.w.slice() } : {}) }; t = [e.knots[0], e.knots[e.knots.length - 1]]; }
    edges.push({ c, t, v: [a, b] });
    recs.push({ a, b, m, e });
    return edges.length;
  };
  const pts = (ce) => { const r = recs[Math.abs(ce) - 1], out = []; for (let i = 0; i < 8; i++) out.push(curvePoint(r.e, ce > 0 ? i / 8 : 1 - i / 8)); return out; };
  const ends = (ce) => { const e = edges[Math.abs(ce) - 1]; return ce > 0 ? e.v : [e.v[1], e.v[0]]; };
  /** The co-edges as closed loops, head to tail. */
  const chain = (list) => {
    const left = list.filter(Boolean), loops = [];
    while (left.length) {
      const loop = [left.shift()];
      const first = ends(loop[0])[0];
      let end = ends(loop[0])[1];
      while (end !== first) {
        let i = left.findIndex((ce) => ends(ce)[0] === end), flip = false;
        if (i < 0) { i = left.findIndex((ce) => ends(ce)[1] === end); flip = true; }
        if (i < 0) refuse('open_loop');
        const ce = flip ? -left[i] : left[i];
        left.splice(i, 1);
        loop.push(ce);
        end = ends(ce)[1];
      }
      loops.push(loop);
    }
    return loops;
  };
  const area = (loop) => {
    const p = loop.flatMap(pts), o = mul(p.reduce((s, q) => add(s, q), [0, 0, 0]), 1 / p.length);
    let n = [0, 0, 0];
    for (let i = 0; i < p.length; i++) n = add(n, cross(sub(p[i], o), sub(p[(i + 1) % p.length], o)));
    return n;
  };
  /**
   * One face. s: the surface record; out: +1 / −1 (outward = the surface's own normal times out); nOut: the outward direction
   * about the middle of the face (turns the loops). groups: lists of curves; the first loop found is the outer one unless inner
   * loops are given separately in `holes`.
   */
  const face = (name, s, out, nOut, curves, holes = []) => {
    const outer = chain(curves.map(edge));
    if (!outer.length) return;
    const turn = (loop, sign) => (dot(area(loop), nOut) * sign < 0 ? loop.slice().reverse().map((e) => -e) : loop);
    const loops = outer.map((l) => turn(l, 1));
    for (const h of holes) for (const l of chain(h.map(edge))) loops.push(turn(l, -1));
    faces.push({ name, s, out, loops });
  };
  const topo = () => ({ vertices, edges, faces, box: boxOf(vertices, edges, faces.filter((f) => f.s.kind !== 'torus')) });
  return { face, topo, faces };
}

// ------------------------------------------------------------------------------------------------ surfaces

const anyPerp = (n) => norm(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
const plane = (o, n) => { const x = anyPerp(n); return { kind: 'plane', o, x, y: cross(n, x), n }; };
const planeFace = (S, name, o, n, curves, holes) => S.face(name, plane(o, n), 1, n, curves, holes);
const cyl = (o, z, r, x = anyPerp(z)) => ({ kind: 'cylinder', o, x, y: cross(z, x), z, r });
const sph = (o, r, z = Z, x = anyPerp(z)) => ({ kind: 'sphere', o, x, y: cross(z, x), z, r });
const tor = (o, z, R, r, x = anyPerp(z)) => ({ kind: 'torus', o, x, y: cross(z, x), z, R, r });

/** A circular arc of up to half a turn as a rational quadratic: { deg, knots, cps, w }. */
function arcBs(c, x, y, r, t0, t1) {
  const n = Math.max(1, Math.ceil(Math.abs(t1 - t0) / (PI / 2) - 1e-9)), h = (t1 - t0) / n, w1 = Math.cos(h / 2);
  const cps = [arcAt({ c, x, y, r }, t0)], w = [1], knots = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const a = t0 + h * i, mid = a + h / 2;
    cps.push(at(c, [r * Math.cos(mid) / w1, x], [r * Math.sin(mid) / w1, y]), arcAt({ c, x, y, r }, a + h));
    w.push(w1, 1);
    if (i < n - 1) knots.push((i + 1) / n, (i + 1) / n);
  }
  knots.push(1, 1, 1);
  return { deg: 2, knots, cps, w };
}
/** The surface swept from curve g by the straight move d: u along the curve, v along the move. */
function drawn(g, d) {
  return { kind: 'nurbs', du: g.deg, dv: 1, nu: g.cps.length, nv: 2, ku: g.knots.slice(), kv: [0, 0, 1, 1],
    cps: g.cps.flatMap((p) => [...p, ...add(p, d)]), ...(g.w ? { w: g.w.flatMap((v) => [v, v]) } : {}) };
}
/** +1 when the natural normal of a spline surface at its middle points along n. */
function nurbsSide(s, n) {
  const P = (i, j) => [s.cps[(i * s.nv + j) * 3], s.cps[(i * s.nv + j) * 3 + 1], s.cps[(i * s.nv + j) * 3 + 2]];
  const rows = (v) => { const cps = []; for (let i = 0; i < s.nu; i++) { let p = [0, 0, 0], W = 0; const N = basisAt(s.kv, s.dv, s.nv, v); for (const [j, b] of N) { const w = s.w ? s.w[i * s.nv + j] : 1; p = at(p, [b * w, P(i, j)]); W += b * w; } cps.push(mul(p, 1 / W)); s._w = s._w || []; s._w[i] = W; } return cps; };
  const mid = (a) => (a[0] + a[a.length - 1]) / 2;
  const um = mid(s.ku), vm = mid(s.kv), e = 1e-5;
  const point = (u, v) => { const c = rows(v), w = s._w.slice(); delete s._w; return bsPoint(s.du, s.ku, c, w, u); };
  const eu = e * (s.ku[s.ku.length - 1] - s.ku[0]), ev = e * (s.kv[s.kv.length - 1] - s.kv[0]);
  const Su = sub(point(um + eu, vm), point(um - eu, vm)), Sv = sub(point(um, vm + ev), point(um, vm - ev));
  return dot(cross(Su, Sv), n) >= 0 ? 1 : -1;
}
function basisAt(knots, deg, n, u) {
  const span = B.findSpan(n - 1, deg, u, knots);
  return B.basisFuns(span, u, deg, knots).map((v, k) => [span - deg + k, v]);
}

// ------------------------------------------------------------------------------------------------ the tool

/** The horizontal frame of a heading: X forward, Y to the left, Z up. */
const frameOf = (dir) => { const X = norm([dir[0], dir[1], 0]); return { X, Y: cross(Z, X), Z }; };

/** Half the upright tool at tip P: side +1 the half ahead of the heading, −1 the half behind. */
function halfTool(S, T, P, F, top, side, tag) {
  const { a, c, R } = T, { X, Y } = F, h0 = -PI / 2 + (side < 0 ? PI : 0), h1 = h0 + PI;
  const Pc = at(P, [c, Z]), Pt = at(P, [top, Z]), back = mul(X, side);
  const semi = (z, r) => arcC(at(P, [z, Z]), X, Y, r, h0, h1);
  const merid = (s) => (c > 0 ? arcC(at(P, [s * a, Y], [c, Z]), mul(Y, s), Z, c, -PI / 2, 0) : null);
  const wall = (s) => lineC(at(Pc, [s * R, Y]), at(Pt, [s * R, Y]));
  const lower = a > 0 && c > 0 ? [arcC(Pc, X, Y, R, h0, (h0 + h1) / 2), arcC(Pc, X, Y, R, (h0 + h1) / 2, h1)] : [semi(c, R)];
  S.face(`${tag}.shank`, cyl(P, Z, R, X), 1, back, [...lower, wall(1), semi(top, R), wall(-1)]);
  planeFace(S, `${tag}.top`, Pt, Z, [semi(top, R), lineC(Pt, at(Pt, [R, Y])), lineC(Pt, at(Pt, [-R, Y]))]);
  const half = (r) => [arcC(P, X, Y, r, h0, (h0 + h1) / 2), arcC(P, X, Y, r, (h0 + h1) / 2, h1)];
  if (a > 0) planeFace(S, `${tag}.floor`, P, mul(Z, -1), [...(c > 0 ? half(a) : [semi(0, a)]), lineC(P, at(P, [a, Y])), lineC(P, at(P, [-a, Y]))]);
  if (c > 0) {
    if (a > 0) {
      // a ring corner is written as two quarters, each well inside the half turn a face of the engine takes
      const hm = (h0 + h1) / 2, q = (z, r, s0, s1) => arcC(at(P, [z, Z]), X, Y, r, s0, s1), mid = add(mul(X, Math.cos(hm)), mul(Y, Math.sin(hm)));
      const cm = arcC(at(P, [a, mid], [c, Z]), mid, Z, c, -PI / 2, 0);
      for (const [s0, s1, s, k] of [[h0, hm, side > 0 ? -1 : 1, 'a'], [hm, h1, side > 0 ? 1 : -1, 'b']]) {
        const om = (s0 + s1) / 2, out = add(mul(X, Math.cos(om)), mul(Y, Math.sin(om)));
        S.face(`${tag}.corner:${k}`, tor(Pc, Z, a, c, mul(out, -1)), 1, add(out, mul(Z, -1)), [q(c, R, s0, s1), q(0, a, s0, s1), merid(s), cm]);
      }
    } else S.face(`${tag}.corner`, sph(Pc, c, Y, back), 1, add(back, mul(Z, -1)), [semi(c, R), merid(1), merid(-1)]);
  }
}
/** The upright section at tip P across the heading: the floor radii, corner arcs, walls and top radii of both halves. */
function sectionCurves(T, P, F, top) {
  const { a, c, R } = T, { Y } = F, Pt = at(P, [top, Z]);
  const half = (s) => ({
    floor: a > 0 ? lineC(P, at(P, [s * a, Y])) : null,
    corner: c > 0 ? arcC(at(P, [s * a, Y], [c, Z]), mul(Y, s), Z, c, -PI / 2, 0) : null,
    wall: lineC(at(P, [s * R, Y], [c, Z]), at(Pt, [s * R, Y])),
    top: lineC(Pt, at(Pt, [s * R, Y])),
  });
  return { l: half(1), r: half(-1) };
}

// ------------------------------------------------------------------------------------------------ a level run of lines and arcs

/**
 * One body for a run of level moves at one height: half the tool at each end, each move's upright section drawn or turned
 * along it, an outside corner turned about the corner's upright axis, an inside corner between two lines mitred (the round
 * corner meets in an ellipse). Segments: { p, q, t0, t1 (headings), arc?: { o, rho, sg, ang } }; corners[i] is the signed
 * turn after segment i (0 where the next one carries on, undefined after the last one of an open run).
 */
function levelRun(T, segs, closed, top, tag) {
  const S = shell(), { a, c, R } = T, z = segs[0].p[2], H = top - z, n = segs.length;
  if (!(H > c + 1e-6)) refuse('top');
  const turnAfter = segs.map((g, i) => (i === n - 1 && !closed ? 0 : turnOf(g.t1, segs[(i + 1) % n].t0)));
  // the half section (side s: +1 left of the heading) at point P with heading t, cut square (lean 0) or on a mitre
  const half = (P, t, side, lean) => {
    const F = frameOf(t), out = mul(F.Y, side), m = at(out, [lean, F.X]);   // a point at distance d from the path stands at P + d·m
    const pt = (d, h) => at(P, [d, m], [h, Z]), k = len(m);
    return {
      floor: a > 0 ? lineC(P, pt(a, 0)) : null,
      corner: c > 0 ? (lean ? ellC(at(P, [a, m], [c, Z]), mul(m, 1 / k), Z, c * k, c, -PI / 2, 0) : arcC(pt(a, c), out, Z, c, -PI / 2, 0)) : null,
      wall: lineC(pt(R, c), pt(R, H)), top: lineC(at(P, [H, Z]), pt(R, H)), at: pt,
    };
  };
  const lean = (turn, side, end) => (Math.abs(turn) > 1e-7 && Math.sign(turn) === side ? (end ? -1 : 1) * Math.tan(Math.abs(turn) / 2) : 0);
  if (!closed) {
    halfTool(S, T, segs[0].p, frameOf(segs[0].t0), H, -1, `${tag}.start`);
    halfTool(S, T, segs[n - 1].q, frameOf(segs[n - 1].t1), H, 1, `${tag}.end`);
  }
  segs.forEach((g, i) => {
    const before = i === 0 ? (closed ? turnAfter[n - 1] : 0) : turnAfter[i - 1], after = turnAfter[i], nm = `${tag}.s${i}`;
    const ends = {}, rails = {};
    for (const side of [1, -1]) {
      const s0 = half(g.p, g.t0, side, lean(before, side, false)), s1 = half(g.q, g.t1, side, lean(after, side, true));
      ends[side] = [s0, s1];
      rails[side] = (d, h) => {
        if (!g.arc) return lineC(s0.at(d, h), s1.at(d, h));
        const { o, rho, sg, ang } = g.arc, x = norm(sub(g.p, o)), y = mul(cross(Z, x), sg), r = rho - side * sg * d;
        return arcC(at(o, [h, Z]), x, y, r, 0, ang);
      };
    }
    const mid = g.arc ? norm(add(mul(norm(sub(g.p, g.arc.o)), Math.cos(g.arc.ang / 2)), mul(mul(cross(Z, norm(sub(g.p, g.arc.o))), g.arc.sg), Math.sin(g.arc.ang / 2)))) : null;
    for (const side of [1, -1]) {
      const [s0, s1] = ends[side], rail = rails[side];
      // +1: this side looks away from the arc's centre
      const away = g.arc ? -side * g.arc.sg : 0, out = g.arc ? mul(mid, away) : mul(frameOf(g.t0).Y, side);
      const curves = (u, v, d0, h0, d1, h1) => [s0[u], rail(d1, h1), s1[v], rail(d0, h0)];
      const wall = curves('wall', 'wall', R, c, R, H);
      if (!g.arc) planeFace(S, `${nm}.wall:${side}`, s0.at(R, c), out, wall);
      else { const { o, rho, sg } = g.arc; S.face(`${nm}.wall:${side}`, cyl(o, mul(Z, sg), rho + away * R, norm(sub(g.p, o))), away, out, wall); }
      if (c > 0 && a > 0) {
        const round = curves('corner', 'corner', a, 0, R, c), nOut = add(out, mul(Z, -1));
        if (!g.arc) S.face(`${nm}.round:${side}`, cyl(at(g.p, [side * a, frameOf(g.t0).Y], [c, Z]), g.t0, c), 1, nOut, round);
        else { const { o, rho, sg } = g.arc; S.face(`${nm}.round:${side}`, tor(at(o, [c, Z]), mul(Z, sg), rho + away * a, c, mul(mid, -1)), 1, nOut, round); }
      }
    }
    const L = ends[1], Rr = ends[-1];
    if (c > 0 && !(a > 0)) {
      const curves = [L[0].corner, Rr[0].corner, rails[1](R, c), L[1].corner, Rr[1].corner, rails[-1](R, c)];
      if (!g.arc) S.face(`${nm}.channel`, cyl(at(g.p, [c, Z]), g.t0, c), 1, mul(Z, -1), curves);
      else { const { o, rho, sg } = g.arc; S.face(`${nm}.channel`, tor(at(o, [c, Z]), mul(Z, sg), rho, c, mul(mid, -1)), 1, mul(Z, -1), curves); }
    }
    if (a > 0) planeFace(S, `${nm}.bottom`, g.p, mul(Z, -1), [L[0].floor, Rr[0].floor, rails[1](a, 0), L[1].floor, Rr[1].floor, rails[-1](a, 0)]);
    planeFace(S, `${nm}.lid`, at(g.p, [H, Z]), Z, [L[0].top, Rr[0].top, rails[1](R, H), L[1].top, Rr[1].top, rails[-1](R, H)]);
    // an outside corner: the tool turned about the corner's upright axis
    if (Math.abs(after) > 1e-7) turned(S, T, g.q, g.t1, segs[(i + 1) % n].t0, -Math.sign(after), H, `${tag}.k${i}`);
  });
  return S.topo();
}
const turnOf = (t1, t2) => Math.atan2(t1[0] * t2[1] - t1[1] * t2[0], t1[0] * t2[0] + t1[1] * t2[1]);
/** Side `side` of the section at J, turned from the heading t1 to the heading t2. */
function turned(S, T, J, t1, t2, side, H, tag) {
  const { a, c, R } = T, turn = turnOf(t1, t2), sg = Math.sign(turn), ang = Math.abs(turn), axis = mul(Z, sg);
  const n1 = mul(frameOf(t1).Y, side), n2 = mul(frameOf(t2).Y, side), x = n1, y = mul(cross(Z, x), sg), mid = at([0, 0, 0], [Math.cos(ang / 2), x], [Math.sin(ang / 2), y]);
  const circle = (r, h) => arcC(at(J, [h, Z]), x, y, r, 0, ang);
  const e = [n1, n2].map((o) => ({
    floor: a > 0 ? lineC(J, at(J, [a, o])) : null, corner: c > 0 ? arcC(at(J, [a, o], [c, Z]), o, Z, c, -PI / 2, 0) : null,
    wall: lineC(at(J, [R, o], [c, Z]), at(J, [R, o], [H, Z])), top: lineC(at(J, [H, Z]), at(J, [R, o], [H, Z])),
  }));
  S.face(`${tag}.wall`, cyl(J, axis, R, x), 1, mid, [e[0].wall, circle(R, H), e[1].wall, circle(R, c)]);
  if (c > 0) {
    const s = a > 0 ? tor(at(J, [c, Z]), axis, a, c, mul(mid, -1)) : sph(at(J, [c, Z]), c, axis, mul(mid, -1));
    S.face(`${tag}.round`, s, 1, add(mid, mul(Z, -1)), [e[0].corner, ...(a > 0 ? [circle(a, 0)] : []), e[1].corner, circle(R, c)]);
  }
  if (a > 0) planeFace(S, `${tag}.bottom`, J, mul(Z, -1), [e[0].floor, circle(a, 0), e[1].floor]);
  planeFace(S, `${tag}.lid`, at(J, [H, Z]), Z, [e[0].top, circle(R, H), e[1].top]);
}

/** A level move as a segment of a run. */
function segOf(m) {
  if (m.k === 'line') { const t = norm([m.b[0] - m.a[0], m.b[1] - m.a[1], 0]); return { p: m.a, q: [m.b[0], m.b[1], m.a[2]], t0: t, t1: t, len: Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) }; }
  const o = [m.c[0], m.c[1], m.a[2]], rv = sub(m.a, o), rho = len(rv), sg = Math.sign(m.sweep), ang = Math.abs(m.sweep), x = norm(rv), y = mul(cross(Z, x), sg);
  const end = at(o, [rho * Math.cos(ang), x], [rho * Math.sin(ang), y]);
  return { p: m.a, q: end, t0: y, t1: at([0, 0, 0], [-Math.sin(ang), x], [Math.cos(ang), y]), len: rho * ang, arc: { o, rho, sg, ang } };
}
/** A run built along +X from the origin, then placed where it is. */
function placedRun(T, segs, closed, top, tag) {
  const o = segs[0].p, turn = Math.atan2(segs[0].t0[1], segs[0].t0[0]), C = Math.cos(turn), Sn = Math.sin(turn);
  const rot = (v) => [C * v[0] + Sn * v[1], -Sn * v[0] + C * v[1], v[2]], P = (p) => rot([p[0] - o[0], p[1] - o[1], p[2]]);
  const local = segs.map((g) => ({ ...g, p: P(g.p), q: P(g.q), t0: rot(g.t0), t1: rot(g.t1), ...(g.arc ? { arc: { ...g.arc, o: P(g.arc.o) } } : {}) }));
  return placed(levelRun(T, local, closed, top, tag), turn, o[0], o[1]);
}
/** Does the path of a run come back within the tool's width of itself (its sides would then cross)? */
function crowds(T, segs, closed) {
  const pts = [];
  let s = 0;
  for (const [k, g] of segs.entries()) {
    const n = Math.max(2, Math.ceil(g.len / (T.R / 3)));
    for (let i = 0; i < Math.min(n, 2000); i++) {
      const f = i / n;
      let p;
      if (!g.arc) p = add(g.p, mul(sub(g.q, g.p), f));
      else { const { o, rho, sg, ang } = g.arc, x = norm(sub(g.p, o)), y = mul(cross(Z, x), sg); p = at(o, [rho * Math.cos(ang * f), x], [rho * Math.sin(ang * f), y]); }
      pts.push([p, s + g.len * f, k]);
    }
    s += g.len;
  }
  if (!closed) pts.push([segs[segs.length - 1].q, s, segs.length - 1]);
  if (pts.length > 4000) return true;
  // only points in neighbouring squares of the tool's width can be that close
  const cell = 2 * T.R + 1e-3, grid = new Map();
  for (let i = 0; i < pts.length; i++) {
    const [p, along, seg] = pts[i], x = Math.floor(p[0] / cell), y = Math.floor(p[1] / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of grid.get(`${x + dx},${y + dy}`) || []) {
      let d = along - pts[j][1];
      if (closed) d = Math.min(d, s - d);
      // neighbouring moves meet on a mitre (fits says whether there is room for it)
      const apart = Math.abs(seg - pts[j][2]);
      if (apart <= 1 || (closed && apart === segs.length - 1)) continue;
      if (d > PI * T.R && Math.hypot(p[0] - pts[j][0][0], p[1] - pts[j][0][1]) < cell) return true;
    }
    const key = `${x},${y}`;
    (grid.get(key) || grid.set(key, []).get(key)).push(i);
  }
  return false;
}
/** May segment h follow g in one run? */
function follows(T, g, h) {
  if (Math.abs(g.q[2] - h.p[2]) > 1e-7 || len(sub(g.q, h.p)) > 1e-6) return false;
  const turn = Math.abs(turnOf(g.t1, h.t0));
  return turn < 1e-6 || (!g.arc && !h.arc && turn < 2.62);
}
/** Are the mitres of a run shorter than its lines? */
function fits(T, segs, closed) {
  const n = segs.length, inner = segs.map((g, i) => (i === n - 1 && !closed ? 0 : T.R * Math.tan(Math.abs(turnOf(g.t1, segs[(i + 1) % n].t0)) / 2)));
  return segs.every((g, i) => g.len > inner[i] + (i ? inner[i - 1] : closed ? inner[n - 1] : 0) + 1e-3);
}

/** The whole upright tool at tip P (a plunge ends in this too). */
function uprightTool(T, P, top, tag) {
  const S = shell(), F = frameOf([1, 0, 0]);
  halfTool(S, T, P, F, top - P[2], 1, `${tag}.tool`);
  halfTool(S, T, P, F, top - P[2], -1, `${tag}.tool`);
  return S.topo();
}

// ------------------------------------------------------------------------------------------------ sloped moves: the outline

/** The normals square to a move that slopes down by `beta` in frame F, a half turn from +Y over the underside to −Y. */
const under = (F, beta) => add(mul(F.X, -Math.sin(beta)), mul(Z, -Math.cos(beta)));
/** The corner outline of the upright tool at tip P as seen along a move sloping down (beta > 0, in radians). */
function cornerPoint(T, P, F, beta, psi) {
  const n = add(mul(F.Y, Math.cos(psi)), mul(under(F, beta), Math.sin(psi))), h = [n[0], n[1], 0];
  return at(P, [T.a / len(h), h], [T.c, n], [T.c, Z]);
}
const FIT_N = 56;
/** Interpolation through points at parameters `u` (0..1): a cubic with knots from the parameters. → { deg, knots, cps(rows) } */
function cubic(u) {
  const n = u.length, deg = Math.min(3, n - 1), knots = [];
  for (let i = 0; i <= deg; i++) knots.push(0);
  for (let j = 1; j < n - deg; j++) { let s = 0; for (let i = j; i < j + deg; i++) s += u[i]; knots.push(s / deg); }
  for (let i = 0; i <= deg; i++) knots.push(1);
  const A = u.map((v) => { const row = new Array(n).fill(0); for (const [j, b] of basisAt(knots, deg, n, v)) row[j] = b; return row; });
  return { deg, knots, solve: (values) => solveRows(A, values) || refuse('solve') };
}
/** The corner outline as a curve: exact for a flat floor (the rim) and a ball (a great circle), fitted for a bull-nose. */
function cornerCurve(T, P, F, beta, uFit) {
  if (!(T.c > 0)) return arcBs(P, F.X, F.Y, T.a, PI / 2, 3 * PI / 2);
  if (!(T.a > 0)) return arcBs(at(P, [T.c, Z]), F.Y, under(F, beta), T.c, 0, PI);
  const psi = uFit.psi(beta);
  return { deg: uFit.deg, knots: uFit.knots, cps: uFit.solve(psi.map((p) => cornerPoint(T, P, F, beta, p))), w: null };
}
/** The parameters of the bull-nose fit: the same at every station, points spread by the outline's length at slope `beta`. */
function cornerFit(T, beta) {
  if (!(T.a > 0 && T.c > 0)) return null;
  const F = frameOf([1, 0, 0]);
  const spread = (b) => {
    const M = 2000, L = [0];
    let q = cornerPoint(T, [0, 0, 0], F, b, 0);
    for (let i = 1; i <= M; i++) { const p = cornerPoint(T, [0, 0, 0], F, b, PI * i / M); L.push(L[i - 1] + len(sub(p, q))); q = p; }
    // half by length, half by angle: a shallow slope turns the outline fast where the angle barely moves, and the other way round
    const g = L.map((v, i) => (v / L[M] + i / M) / 2);
    return Array.from({ length: FIT_N }, (_, k) => {
      const want = k / (FIT_N - 1);
      let lo = 0, hi = M;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (g[m] < want) lo = m; else hi = m; }
      return { u: want, psi: PI * (lo + (g[hi] > g[lo] ? (want - g[lo]) / (g[hi] - g[lo]) : 0)) / M };
    });
  };
  const base = spread(beta), c = cubic(base.map((x) => x.u)), cache = new Map();
  return { ...c, psi: (b) => { let v = cache.get(b); if (!v) { v = spread(b).map((x) => x.psi); cache.set(b, v); } return v; } };
}

/** The faces of the tool's half at one end of a sloped move (side +1: the front end, −1: the back end). */
function slopeEnd(S, T, P, F, beta, H, side, curve, tag) {
  const { a, c, R } = T, { X, Y } = F, Pc = at(P, [c, Z]), Pt = at(P, [H, Z]);
  const h0 = -PI / 2 + (side < 0 ? PI : 0), h1 = h0 + PI, back = mul(X, side);
  const semi = (z, r, s0 = h0, s1 = h1) => arcC(at(P, [z, Z]), X, Y, r, s0, s1);
  const wall = (s) => lineC(at(Pc, [s * R, Y]), at(Pt, [s * R, Y]));
  const cb = bsC(curve.deg, curve.knots, curve.cps, curve.w);
  // the rim of a flat tool and the equator-like circles are written as circles so both neighbours see one edge
  const corner = !(c > 0) ? semi(0, R, PI / 2, 3 * PI / 2) : cb;
  S.face(`${tag}.shank`, cyl(P, Z, R, X), 1, back, [semi(c, R), wall(1), semi(H, R), wall(-1)]);
  if (side < 0) {
    if (c > 0) S.face(`${tag}.corner`, a > 0 ? tor(Pc, Z, a, c, mul(back, -1)) : sph(Pc, c, Y, Z), 1, add(back, mul(Z, -0.3)), [semi(c, R), corner]);
  } else {
    const floor = a > 0 ? [semi(0, a, -PI / 2, PI / 2), semi(0, a, PI / 2, 3 * PI / 2)] : [];
    if (c > 0) {
      if (a > 0) planeFace(S, `${tag}.floor`, P, mul(Z, -1), floor);
      S.face(`${tag}.corner`, a > 0 ? tor(Pc, Z, a, c, mul(back, -1)) : sph(Pc, c, Y, Z), 1, add(X, mul(Z, -1)), [semi(c, R), corner], a > 0 ? [floor] : []);
    } else planeFace(S, `${tag}.floor`, P, mul(Z, -1), [semi(0, R), corner]);
  }
}

/** A sloped straight move, any tool but the plain ball. p0 is the higher end. */
function slopeLine(T, p0, p1, top, tag) {
  const S = shell(), d = sub(p1, p0), F = frameOf(d), { c, R } = T, H0 = top - p0[2], H1 = top - p1[2];
  if (!(Math.min(H0, H1) > c + 1e-6)) refuse('top');
  const beta = Math.atan2(-d[2], Math.hypot(d[0], d[1]));
  // the shank of every position ends at one height, so the top of the groove is one flat face
  const fit = cornerFit(T, beta), c0 = cornerCurve(T, p0, F, beta, fit), { X, Y } = F;
  const c1 = { ...c0, cps: c0.cps.map((p) => add(p, d)) };
  slopeEnd(S, T, p0, F, beta, H0, -1, c0, `${tag}.start`);
  slopeEnd(S, T, p1, F, beta, H1, 1, c1, `${tag}.end`);
  const move = (p) => add(p, d);
  const rail = (p) => lineC(p, move(p));
  // the corner outline drawn along the move
  const cEnds = !(c > 0) ? [arcC(p0, X, Y, R, PI / 2, 3 * PI / 2), arcC(p1, X, Y, R, PI / 2, 3 * PI / 2)]
    : [bsC(c0.deg, c0.knots, c0.cps, c0.w), bsC(c1.deg, c1.knots, c1.cps, c1.w)];
  const surf = !(T.a > 0) && c > 0 ? cyl(at(p0, [c, Z]), norm(d), c) : drawn(c0, d);
  const nOut = under(F, beta);
  S.face(`${tag}.channel`, surf, surf.kind === 'nurbs' ? nurbsSide(surf, nOut) : 1, nOut, [cEnds[0], rail(at(p0, [R, Y], [c, Z])), cEnds[1], rail(at(p0, [-R, Y], [c, Z]))]);
  for (const [s, side] of [['l', 1], ['r', -1]]) {
    const n = mul(Y, side), q = at(p0, [side * R, Y], [c, Z]), qt = at(p0, [side * R, Y], [H0, Z]), e = move(q), et = at(p1, [side * R, Y], [H1, Z]);
    planeFace(S, `${tag}.wall:${s}`, q, n, [lineC(q, qt), lineC(qt, et), lineC(e, et), rail(q)]);
  }
  const Pt = at(p0, [H0, Z]), Qt = at(p1, [H1, Z]);
  planeFace(S, `${tag}.lid`, Pt, Z, [arcC(Pt, X, Y, R, PI / 2, 3 * PI / 2), lineC(at(Pt, [R, Y]), at(Qt, [R, Y])), arcC(Qt, X, Y, R, -PI / 2, PI / 2), lineC(at(Qt, [-R, Y]), at(Pt, [-R, Y]))]);
  return S.topo();
}

// ------------------------------------------------------------------------------------------------ the plain ball

function ballTube(T, p0, p1, tag) {
  const S = shell(), R = T.R, d = sub(p1, p0), z = norm(d), x = anyPerp(z), y = cross(z, x);
  const ring = (p, t0, t1) => arcC(p, x, y, R, t0, t1);
  for (const [p, s, n] of [[p0, -1, 'start'], [p1, 1, 'end']]) S.face(`${tag}.${n}`, sph(p, R, z, x), 1, mul(z, s), [ring(p, 0, PI), ring(p, PI, 2 * PI)]);
  for (const [t0, t1, k] of [[0, PI, 'a'], [PI, 2 * PI, 'b']]) {
    const n = add(mul(x, Math.cos((t0 + t1) / 2)), mul(y, Math.sin((t0 + t1) / 2)));
    S.face(`${tag}.tube:${k}`, cyl(p0, z, R, x), 1, n, [ring(p0, t0, t1), lineC(arcAt(ring(p0, 0, 0), t1), arcAt(ring(p1, 0, 0), t1)), ring(p1, t0, t1), lineC(arcAt(ring(p0, 0, 0), t0), arcAt(ring(p1, 0, 0), t0))]);
  }
  return S.topo();
}
function ballSphere(T, p, tag) {
  const S = shell(), R = T.R, x = [1, 0, 0], y = [0, 1, 0];
  const ring = [arcC(p, x, y, R, 0, PI), arcC(p, x, y, R, PI, 2 * PI)];
  S.face(`${tag}.under`, sph(p, R, Z, x), 1, mul(Z, -1), ring);
  S.face(`${tag}.over`, sph(p, R, Z, x), 1, Z, ring);
  return S.topo();
}
/** A plain ball along an arc in any plane: centre cc, plane normal n, signed sweep. */
function ballArc(T, p0, p1, cc, n, sweep, tag) {
  const S = shell(), R = T.R, rv = sub(p0, cc), rho = len(rv), sg = Math.sign(sweep), ang = Math.abs(sweep);
  const axis = mul(norm(n), sg), x = norm(rv), y = cross(axis, x);
  const tang = (t) => add(mul(x, -Math.sin(t)), mul(y, Math.cos(t))), rad = (t) => add(mul(x, Math.cos(t)), mul(y, Math.sin(t)));
  // the tube's cross circle at t: (radial, axis); split where it meets the plane of the arc's axis
  const ring = (t, a0, a1) => arcC(at(cc, [rho, rad(t)]), rad(t), axis, R, a0, a1);
  const long = (a, ) => arcC(at(cc, [R * Math.sin(a), axis]), x, y, rho + R * Math.cos(a), 0, ang);
  for (const [t, s, nm] of [[0, -1, 'start'], [ang, 1, 'end']]) S.face(`${tag}.${nm}`, sph(at(cc, [rho, rad(t)]), R, tang(t), rad(t)), 1, mul(tang(t), s), [ring(t, 0, PI), ring(t, PI, 2 * PI)]);
  for (const [a0, a1, k] of [[0, PI, 'a'], [PI, 2 * PI, 'b']]) {
    const nOut = mul(axis, Math.sin((a0 + a1) / 2));
    S.face(`${tag}.tube:${k}`, tor(cc, axis, rho, R, x), 1, nOut, [ring(0, a0, a1), long(a1), ring(ang, a0, a1), long(a0)]);
  }
  return S.topo();
}

/**
 * A plain ball along a polyline in space, one body: the tube of each line, mitred (ellipse) on the inside of a corner and
 * rounded by a piece of the ball on the outside; half a ball at each end.
 */
function ballRun(T, pts, tag) {
  const S = shell(), R = T.R, n = pts.length - 1;
  const dirs = Array.from({ length: n }, (_, i) => norm(sub(pts[i + 1], pts[i])));
  // at corner i (between line i − 1 and line i): the outline of each side of it
  const corner = (i) => {
    const t1 = dirs[i - 1], t2 = dirs[i], cs = Math.max(-1, Math.min(1, dot(t1, t2))), th = Math.acos(cs);
    if (th < 1e-6) return null;
    const w1 = norm(sub(t2, mul(t1, cs))), w2 = norm(sub(mul(t2, cs), t1)), b = norm(cross(t1, t2));
    return { th, b, w: [w1, w2], t: [t1, t2] };
  };
  const corners = [null, ...Array.from({ length: n - 1 }, (_, k) => corner(k + 1)), null];
  // the ring of line i at its end `e` (0: start, 1: end) as arcs between the angles `cuts` (measured in the line's own e1, e2)
  const ringAt = (i, e) => {
    const t = dirs[i], e1 = anyPerp(t), e2 = cross(t, e1), J = pts[i + e], c = corners[i + e];
    const angle = (v) => Math.atan2(dot(v, e2), dot(v, e1));
    const own = (al) => add(mul(e1, Math.cos(al)), mul(e2, Math.sin(al)));
    const curve = (a0, a1) => {
      if (!c) return arcC(J, e1, e2, R, a0, a1);
      const w = c.w[e ? 0 : 1], y = cross(t, w), mid = own((a0 + a1) / 2);
      // the angle in the corner's frame (w, y)
      const f0 = Math.atan2(dot(own(a0), y), dot(own(a0), w));
      let f1 = f0 + (a1 - a0);
      if (dot(mid, w) <= 0) return arcC(J, w, y, R, f0, f1);
      const x = mul(w, 1), lean = mul(t, (e ? -1 : 1) * Math.tan(c.th / 2)), m = add(x, lean), k = len(m);
      return ellC(J, mul(m, 1 / k), y, R * k, R, f0, f1);
    };
    const point = (al) => {
      const v = own(al);
      if (!c) return at(J, [R, v]);
      const w = c.w[e ? 0 : 1], d = dot(v, w);
      return d > 0 ? at(J, [R, v], [(e ? -1 : 1) * R * d * Math.tan(c.th / 2), t]) : at(J, [R, v]);
    };
    return { curve, point, angle, cuts: c ? [angle(c.b), angle(mul(c.b, -1))] : [] };
  };
  const outerArcs = [];   // per line: the arcs of its two rings that are not mitred
  dirs.forEach((t, i) => {
    const s0 = ringAt(i, 0), s1 = ringAt(i, 1), e1 = anyPerp(t);
    // each ring is two half turns, split where the mitred half meets the other one
    const ring = (g) => { const a0 = g.cuts.length ? g.cuts[0] : 0; return [g.curve(a0, a0 + PI), g.curve(a0 + PI, a0 + 2 * PI)]; };
    const r0 = ring(s0), r1 = ring(s1);
    // the tube between its two rings (no lines along it: a ring at a corner is split where that corner needs it)
    S.face(`${tag}.s${i}.tube`, cyl(pts[i], t, R, e1), 1, t, r0, [r1]);
    if (i === 0) S.face(`${tag}.start`, sph(pts[0], R, t, e1), 1, mul(t, -1), r0);
    if (i === n - 1) S.face(`${tag}.end`, sph(pts[n], R, t, e1), 1, t, r1);
    outerArcs.push([r0.filter((c) => c.k === 'arc'), r1.filter((c) => c.k === 'arc')]);
  });
  // the piece of the ball outside each corner, between the two half rings that are not mitred
  for (let i = 1; i < n; i++) {
    const c = corners[i];
    if (!c) continue;
    const outer = norm(sub(c.t[0], c.t[1]));
    S.face(`${tag}.k${i}`, sph(pts[i], R, c.b, mul(outer, -1)), 1, outer, [...outerArcs[i - 1][1], ...outerArcs[i][0]]);
  }
  return S.topo();
}
/** May a plain ball's line h carry on from line g in one body? */
const ballFollows = (R, g, h, gLen, hLen) => {
  if (len(sub(g[1], h[0])) > 1e-6) return false;
  const th = Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(g[1], g[0])), norm(sub(h[1], h[0]))))));
  return th < 2.62 && Math.min(gLen, hLen) > 2 * R * Math.tan(th / 2) + 1e-3;
};

// ------------------------------------------------------------------------------------------------ stations (fitted moves)

/**
 * A piece through stations. `u` station parameters; `outline(k)` → the closed outline at station k as segments
 * [{ name, deg, knots, cps, w, circle? }] with the same structure at every station; `n(seg)` outward at the middle.
 */
function skin(S, u, outlines, nOuts, tag) {
  const I = cubic(u), ns = u.length;
  outlines[0].forEach((seg0, q) => {
    const rows = seg0.cps.map((_, i) => {
      // rational outlines are interpolated in homogeneous form, so a weight that stays the same stays exactly
      const h = outlines.map((o) => mul(o[q].cps[i], o[q].w ? o[q].w[i] : 1));
      const ws = outlines.map((o) => (o[q].w ? o[q].w[i] : 1));
      const P = I.solve(h), W = I.solve(ws.map((w) => [w, 0, 0])).map((v) => v[0]);
      return { cps: P.map((p, k) => mul(p, 1 / W[k])), w: W };
    });
    const rational = !!seg0.w;
    const s = { kind: 'nurbs', du: seg0.deg, dv: I.deg, nu: rows.length, nv: ns, ku: seg0.knots.slice(), kv: I.knots.slice(),
      cps: rows.flatMap((r) => r.cps.flat()), ...(rational ? { w: rows.flatMap((r) => r.w) } : {}) };
    const first = rows[0], last = rows[rows.length - 1];
    const along = (r) => bsC(I.deg, I.knots, r.cps, rational && r.w.some((w) => Math.abs(w - 1) > 1e-12) ? r.w : null);
    const n = nOuts[q];
    S.face(`${tag}.${seg0.name}`, s, nurbsSide(s, n), n, [seg0.edge || bsC(seg0.deg, seg0.knots, seg0.cps, seg0.w), along(last), outlines[ns - 1][q].edge || bsC(seg0.deg, seg0.knots, outlines[ns - 1][q].cps, outlines[ns - 1][q].w), along(first)]);
  });
}
const lineBs = (p, q) => ({ deg: 1, knots: [0, 0, 1, 1], cps: [p, q], w: null });

/** The outline of a sloped station (descending): the corner outline, the two walls, the rim of the top. */
function slopeOutline(T, P, F, beta, H, fit) {
  const { c, R } = T, { X, Y } = F;
  const cc = cornerCurve(T, P, F, beta, fit);
  const corner = { name: 'channel', ...cc, edge: !(c > 0) ? arcC(P, X, Y, R, PI / 2, 3 * PI / 2) : null };
  const wall = (s) => { const p = at(P, [s * R, Y], [c, Z]), q = at(P, [s * R, Y], [H, Z]); return { name: `wall:${s > 0 ? 'l' : 'r'}`, ...lineBs(p, q), edge: lineC(p, q) }; };
  const Pt = at(P, [H, Z]);
  const l = at(Pt, [R, Y]), r = at(Pt, [-R, Y]);
  return [corner, wall(1), { name: 'lid', ...lineBs(l, r), edge: lineC(l, r) }, wall(-1)];
}
/** The outline of a level station: walls, round corners (or the channel), floor and top. */
function levelOutline(T, P, F, H) {
  const { a, c, R } = T, { Y } = F, out = [];
  const L = (name, p, q) => out.push({ name, ...lineBs(p, q), edge: lineC(p, q) });
  const A = (name, ctr, x, y, r, t0, t1) => out.push({ name, ...arcBs(ctr, x, y, r, t0, t1), edge: arcC(ctr, x, y, r, t0, t1) });
  L('wall:l', at(P, [R, Y], [c, Z]), at(P, [R, Y], [H, Z]));
  L('wall:r', at(P, [-R, Y], [c, Z]), at(P, [-R, Y], [H, Z]));
  L('lid', at(P, [R, Y], [H, Z]), at(P, [-R, Y], [H, Z]));
  if (c > 0 && a > 0) for (const s of [1, -1]) A(`round:${s > 0 ? 'l' : 'r'}`, at(P, [s * a, Y], [c, Z]), mul(Y, s), Z, c, -PI / 2, 0);
  if (c > 0 && !(a > 0)) A('channel', at(P, [c, Z]), Y, mul(Z, -1), c, 0, PI);
  if (a > 0) L('bottom', at(P, [a, Y]), at(P, [-a, Y]));
  return out;
}

/** One fitted piece over u ∈ [u0, u1] of path, with n stations. path(u) → [point, derivative]; slope: 'down' | 'up' | 'level' | 'ball'. */
function stationPiece(T, path, u0, u1, n, slope, top, tag) {
  const S = shell(), rev = slope === 'up';
  const f = (s) => { const u = rev ? u1 - (u1 - u0) * s : u0 + (u1 - u0) * s; const [p, d] = path(u); return [p, rev ? mul(d, -1) : d]; };
  const sts = Array.from({ length: n }, (_, k) => f(k / (n - 1)));
  const u = [0];
  for (let k = 1; k < n; k++) u.push(u[k - 1] + len(sub(sts[k][0], sts[k - 1][0])));
  const total = u[n - 1];
  if (!(total > 1e-9)) refuse('empty');
  for (let k = 0; k < n; k++) u[k] /= total;
  u[n - 1] = 1;
  if (slope === 'ball') {
    // the ring square to the path, carried along it with the least turning
    let x = anyPerp(norm(sts[0][1]));
    const frames = sts.map(([p, d]) => { const t = norm(d); x = norm(sub(x, mul(t, dot(x, t)))); return { p, t, x, y: cross(t, x) }; });
    const outlines = frames.map((g) => [[0, PI, 'a'], [PI, 2 * PI, 'b']].map(([a0, a1, k]) => ({ name: `tube:${k}`, ...arcBs(g.p, g.x, g.y, T.R, a0, a1), edge: arcC(g.p, g.x, g.y, T.R, a0, a1) })));
    for (const [g, s, nm] of [[frames[0], -1, 'start'], [frames[n - 1], 1, 'end']]) S.face(`${tag}.${nm}`, sph(g.p, T.R, g.t, g.x), 1, mul(g.t, s), [arcC(g.p, g.x, g.y, T.R, 0, PI), arcC(g.p, g.x, g.y, T.R, PI, 2 * PI)]);
    const gm = frames[Math.floor((n - 1) / 2)];
    skin(S, u, outlines, [gm.y, mul(gm.y, -1)], tag);
    return S.topo();
  }
  const zlo = Math.min(sts[0][0][2], sts[n - 1][0][2]), H = Math.max(top - zlo, T.c + 1e-3);
  const Fs = sts.map(([, d]) => frameOf(d)), betas = sts.map(([, d]) => Math.atan2(-d[2], Math.hypot(d[0], d[1])));
  const m = Math.floor((n - 1) / 2), Fm = Fs[m];
  if (slope === 'level') {
    const outlines = sts.map(([p], k) => levelOutline(T, p, Fs[k], H));
    halfTool(S, T, sts[0][0], Fs[0], H, -1, `${tag}.start`);
    halfTool(S, T, sts[n - 1][0], Fs[n - 1], H, 1, `${tag}.end`);
    const nOuts = outlines[0].map((g) => (g.name === 'lid' ? Z : g.name === 'bottom' || g.name === 'channel' ? mul(Z, -1) : g.name.startsWith('wall') ? mul(Fm.Y, g.name.endsWith('l') ? 1 : -1) : add(mul(Fm.Y, g.name.endsWith('l') ? 1 : -1), mul(Z, -1))));
    skin(S, u, outlines, nOuts, tag);
    return S.topo();
  }
  const fit = cornerFit(T, betas[m]);
  const Hs = sts.map(([p]) => top - p[2]);
  if (!(Math.min(...Hs) > T.c + 1e-6)) refuse('top');
  const outlines = sts.map(([p], k) => slopeOutline(T, p, Fs[k], betas[k], Hs[k], fit));
  slopeEnd(S, T, sts[0][0], Fs[0], betas[0], Hs[0], -1, outlines[0][0], `${tag}.start`);
  slopeEnd(S, T, sts[n - 1][0], Fs[n - 1], betas[n - 1], Hs[n - 1], 1, outlines[n - 1][0], `${tag}.end`);
  // the two half discs of the top are this face's ends
  for (const [k, side] of [[0, -1], [n - 1, 1]]) {
    const Pt = at(sts[k][0], [Hs[k], Z]), F = Fs[k], h0 = -PI / 2 + (side < 0 ? PI : 0);
    planeFace(S, `${tag}.lid:${k ? 'end' : 'start'}`, Pt, Z, [arcC(Pt, F.X, F.Y, T.R, h0, h0 + PI), lineC(at(Pt, [T.R, F.Y]), at(Pt, [-T.R, F.Y]))]);
  }
  skin(S, u, outlines, [under(Fm, betas[m]), Fm.Y, Z, mul(Fm.Y, -1)], tag);
  return S.topo();
}

/** The largest distance between the exact outline positions and the fitted ones, sampled between stations. */
function fitError(T, path, u0, u1, n) {
  // the same cubic over the stations, held against the exact path and headings at 20 places per span
  const pts = Array.from({ length: n }, (_, k) => path(u0 + (u1 - u0) * k / (n - 1)));
  const u = [0];
  for (let k = 1; k < n; k++) u.push(u[k - 1] + len(sub(pts[k][0], pts[k - 1][0])));
  for (let k = 0; k < n; k++) u[k] /= u[n - 1];
  u[n - 1] = 1;
  const I = cubic(u), side = (p, d) => { const t = norm([d[0], d[1], 0]); return Number.isFinite(t[0]) ? [p, at(p, [T.R, cross(Z, t)]), at(p, [T.R, t])] : [p, p, p]; };
  const sets = [0, 1, 2].map((i) => I.solve(pts.map(([p, d]) => side(p, d)[i])));
  let worst = 0;
  for (let k = 0; k + 1 < n; k++) {
    for (let j = 1; j < 20; j += 1) {
      const par = u[k] + (u[k + 1] - u[k]) * j / 20, [p, d] = path(u0 + (u1 - u0) * (k + j / 20) / (n - 1)), want = side(p, d);
      // the fitted row's nearest place to the exact one (the parameters need not run at one speed)
      for (let i = 0; i < 3; i++) {
        let s = par, best = Infinity, step = (u[k + 1] - u[k]) / 8;
        for (let it = 0; it < 24; it++) {
          let moved = false;
          for (const c of [s, s - step, s + step]) { if (c < 0 || c > 1) continue; const e = len(sub(bsPoint(I.deg, I.knots, sets[i], null, c), want[i])); if (e < best - 1e-12) { best = e; s = c; moved = c !== s || moved; } }
          step /= 2;
        }
        worst = Math.max(worst, best);
      }
    }
  }
  return worst;
}

/** The smallest radius the path turns with, seen from above (a plain ball: in space). */
function bend(path, u0, u1, level) {
  let worst = Infinity;
  const e = (u1 - u0) * 1e-5;
  for (let i = 0; i <= 200; i++) {
    const u = Math.min(u1 - e, Math.max(u0 + e, u0 + (u1 - u0) * i / 200));
    let [, d] = path(u), [, da] = path(u - e), [, db] = path(u + e);
    let dd = mul(sub(db, da), 1 / (2 * e));
    if (level) { d = [d[0], d[1], 0]; dd = [dd[0], dd[1], 0]; }
    const L = len(d), k = len(cross(d, dd));
    if (k > 1e-12) worst = Math.min(worst, L ** 3 / k);
  }
  return worst;
}

/** Straight pieces along the curve, within FIT_TOL of it. */
function chords(path, u0, u1) {
  const out = [path(u0)[0]];
  const walk = (a, b, pa, pb, depth) => {
    const m = (a + b) / 2, pm = path(m)[0], d = sub(pb, pa), L = len(d);
    const off = L > 1e-12 ? len(cross(sub(pm, pa), d)) / L : len(sub(pm, pa));
    if (depth < 3 || (off > FIT_TOL && depth < 12)) { walk(a, m, pa, pm, depth + 1); walk(m, b, pm, pb, depth + 1); } else out.push(pb);
  };
  walk(u0, u1, out[0], path(u1)[0], 0);
  // neighbours on one line are one chord
  const keep = [out[0]];
  for (let i = 1; i < out.length - 1; i++) { const a = keep[keep.length - 1], d = sub(out[i + 1], a), L = len(d); if (!(L > 1e-12 && len(cross(sub(out[i], a), d)) / L < FIT_TOL / 4 && dot(sub(out[i], a), d) > 0)) keep.push(out[i]); }
  keep.push(out[out.length - 1]);
  return keep;
}

// ------------------------------------------------------------------------------------------------ overlapping level passes (flat tool)

/** A level move as a plain line or arc (seen from above), for the outline of everything a flat floor passes over. */
function flatSeg(m) {
  if (m.k === 'line') return { a: [m.a[0], m.a[1]], b: [m.b[0], m.b[1]] };
  const rho = Math.hypot(m.a[0] - m.c[0], m.a[1] - m.c[1]), start = Math.atan2(m.a[1] - m.c[1], m.a[0] - m.c[0]);
  const span = Math.min(2 * PI, Math.abs(m.sweep));
  return { c: [m.c[0], m.c[1]], rho, t0: m.sweep > 0 ? start : start - span, span };
}
const turnPos = (t) => { const v = t % (2 * PI); return v < 0 ? v + 2 * PI : v; };
const onSpan = (t, t0, span) => { const d = turnPos(t - t0); return d <= span + 1e-9 || d >= 2 * PI - 1e-9; };
const circlePt = (c, r, t) => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
const hyp = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
/** How far is p from the segment g? */
function segDist(g, p) {
  if (!g.c) {
    const dx = g.b[0] - g.a[0], dy = g.b[1] - g.a[1], L = dx * dx + dy * dy, f = L > 0 ? Math.max(0, Math.min(1, ((p[0] - g.a[0]) * dx + (p[1] - g.a[1]) * dy) / L)) : 0;
    return Math.hypot(p[0] - g.a[0] - dx * f, p[1] - g.a[1] - dy * f);
  }
  if (onSpan(Math.atan2(p[1] - g.c[1], p[0] - g.c[0]), g.t0, g.span)) return Math.abs(hyp(p, g.c) - g.rho);
  return Math.min(hyp(p, circlePt(g.c, g.rho, g.t0)), hyp(p, circlePt(g.c, g.rho, g.t0 + g.span)));
}
/** Where two outline elements (lines { a, b }, arcs { c, r, t0, span }) meet or touch. */
function meets(g, h) {
  if (g.c && !h.c) return meets(h, g);
  const out = [];
  if (!g.c && !h.c) {
    const r = [g.b[0] - g.a[0], g.b[1] - g.a[1]], s = [h.b[0] - h.a[0], h.b[1] - h.a[1]], den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) > 1e-9 * Math.hypot(...r) * Math.hypot(...s)) {
      const u = ((h.a[0] - g.a[0]) * s[1] - (h.a[1] - g.a[1]) * s[0]) / den;
      out.push([g.a[0] + r[0] * u, g.a[1] + r[1] * u]);
    } else out.push(g.a, g.b, h.a, h.b);   // on one line, or apart: the ends that lie on the other are kept below
  } else if (!g.c) {
    const d = [g.b[0] - g.a[0], g.b[1] - g.a[1]], L = Math.hypot(...d), e = [d[0] / L, d[1] / L], w = (h.c[0] - g.a[0]) * e[0] + (h.c[1] - g.a[1]) * e[1];
    const foot = [g.a[0] + e[0] * w, g.a[1] + e[1] * w], off = hyp(foot, h.c);
    if (Math.abs(off - h.r) < 1e-7) out.push(foot);
    else if (off < h.r) { const k = Math.sqrt(h.r * h.r - off * off); out.push([foot[0] - e[0] * k, foot[1] - e[1] * k], [foot[0] + e[0] * k, foot[1] + e[1] * k]); }
  } else {
    const d = hyp(g.c, h.c);
    if (d < 1e-7) { if (Math.abs(g.r - h.r) < 1e-7) for (const [x, y] of [[g, h], [h, g]]) out.push(circlePt(x.c, x.r, x.t0), circlePt(y.c, y.r, y.t0 + y.span)); } else {
      const u = [(h.c[0] - g.c[0]) / d, (h.c[1] - g.c[1]) / d], w = (d * d + g.r * g.r - h.r * h.r) / (2 * d);
      const foot = [g.c[0] + u[0] * w, g.c[1] + u[1] * w];
      if (Math.abs(d - g.r - h.r) < 1e-7 || Math.abs(d - Math.abs(g.r - h.r)) < 1e-7) out.push(foot);
      else if (d < g.r + h.r && d > Math.abs(g.r - h.r)) { const k = Math.sqrt(Math.max(0, g.r * g.r - w * w)); out.push([foot[0] - u[1] * k, foot[1] + u[0] * k], [foot[0] + u[1] * k, foot[1] - u[0] * k]); }
    }
  }
  return out;
}

/**
 * The outline of everything within R of the segments: closed loops of lines and arcs, the area on the left (outer loops turn
 * anticlockwise, holes clockwise). The boundary of that area is made of the segments' sides at R and circles of R about their
 * ends; each is cut wherever another one meets it, and a part stays when the area is on one side of it only.
 */
export function regionOutline(segs, R) {
  // two moves that are all but parallel can leave an outline that does not close; their ends are then moved by a few
  // hundred-thousandths of a millimetre (well inside FIT_TOL), the same place always the same way
  const nudge = (p, k) => p.map((v, i) => v + 3e-5 * k * Math.sin(12.9898 * p[0] + 78.233 * p[1] + 37.7 * i + k));
  for (let k = 0; ; k++) {
    try {
      return outlineOf(k ? segs.map((g) => (g.c ? { ...g, c: nudge(g.c, k) } : { a: nudge(g.a, k), b: nudge(g.b, k) })) : segs, R);
    } catch (e) { if (!(e instanceof SweepRefuse) || e.code !== 'open_loop' || k === 4) throw e; }
  }
}
function outlineOf(segs, R) {
  const prims = [];
  const circle = (c, r, t0 = 0, span = 2 * PI, id = '', k = 0, m = 1) => { if (r > 1e-6 && !prims.some((p) => p.c && hyp(p.c, c) < 1e-9 && Math.abs(p.r - r) < 1e-9 && p.span >= 2 * PI - 1e-9)) prims.push({ c, r, t0, span, id, k, m }); };
  for (const [gi, g] of segs.entries()) {
    if (!g.c) {
      const L = hyp(g.a, g.b), n = [-(g.b[1] - g.a[1]) / L * R, (g.b[0] - g.a[0]) / L * R];
      for (const s of [1, -1]) prims.push({ a: [g.a[0] + s * n[0], g.a[1] + s * n[1]], b: [g.b[0] + s * n[0], g.b[1] + s * n[1]], id: `${gi}s${s}`, g, s });
      circle(g.a, R, 0, 2 * PI, `${gi}a`); circle(g.b, R, 0, 2 * PI, `${gi}b`);
    } else {
      circle(g.c, g.rho + R, g.t0, g.span, `${gi}o`, g.rho, 1); circle(g.c, g.rho - R, g.t0, g.span, `${gi}i`, g.rho, -1);
      circle(circlePt(g.c, g.rho, g.t0), R, 0, 2 * PI, `${gi}a`); circle(circlePt(g.c, g.rho, g.t0 + g.span), R, 0, 2 * PI, `${gi}b`);
    }
  }
  if (prims.length > 6000) refuse('shape');
  const box = prims.map((p) => (p.c ? [p.c[0] - p.r, p.c[1] - p.r, p.c[0] + p.r, p.c[1] + p.r] : [Math.min(p.a[0], p.b[0]), Math.min(p.a[1], p.b[1]), Math.max(p.a[0], p.b[0]), Math.max(p.a[1], p.b[1])]));
  // shared points: places within 1e-6 of each other are one
  const points = [], grid = new Map();
  const pid = (p) => {
    const q = [Math.round(p[0] / 1e-4), Math.round(p[1] / 1e-4)];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of grid.get(`${q[0] + i},${q[1] + j}`) || []) if (hyp(points[n], p) < 2e-6) return n;
    const n = points.push(p) - 1, key = q.join(',');
    (grid.get(key) || grid.set(key, []).get(key)).push(n);
    return n;
  };
  const cuts = prims.map((p) => (p.c ? (p.span >= 2 * PI - 1e-9 ? [p.t0, p.t0 + PI / 2, p.t0 + PI, p.t0 + 3 * PI / 2] : [p.t0, p.t0 + p.span]) : [0, 1]).slice());
  const param = (i, q) => {
    const p = prims[i];
    if (p.c) { if (Math.abs(hyp(q, p.c) - p.r) > 1e-6) return; const t = Math.atan2(q[1] - p.c[1], q[0] - p.c[0]); let d = turnPos(t - p.t0); if (d > 2 * PI - 1e-6 / p.r) d = 0; return d <= p.span + 1e-6 / p.r ? p.t0 + Math.min(d, p.span) : undefined; }
    const d = [p.b[0] - p.a[0], p.b[1] - p.a[1]], L2 = d[0] * d[0] + d[1] * d[1], f = ((q[0] - p.a[0]) * d[0] + (q[1] - p.a[1]) * d[1]) / L2;
    if (f > -1e-9 && f < 1 + 1e-9 && Math.hypot(p.a[0] + d[0] * f - q[0], p.a[1] + d[1] * f - q[1]) < 1e-6) return Math.max(0, Math.min(1, f));
  };
  for (let i = 0; i < prims.length; i++) for (let j = i + 1; j < prims.length; j++) {
    const a = box[i], b = box[j];
    if (a[0] > b[2] + 1e-6 || b[0] > a[2] + 1e-6 || a[1] > b[3] + 1e-6 || b[1] > a[3] + 1e-6) continue;
    // cut only where the two really meet (a crossing with a line's continuation is not one)
    for (const q of meets(prims[i], prims[j])) { const s = param(i, q), t = param(j, q); if (s !== undefined && t !== undefined) { cuts[i].push(s); cuts[j].push(t); } }
  }
  const sbox = segs.map((g) => {
    const xs = g.c ? [g.c[0] - g.rho, g.c[0] + g.rho] : [g.a[0], g.b[0]], ys = g.c ? [g.c[1] - g.rho, g.c[1] + g.rho] : [g.a[1], g.b[1]];
    return [Math.min(...xs) - R, Math.min(...ys) - R, Math.max(...xs) + R, Math.max(...ys) + R];
  });
  const inside = (q) => segs.some((g, k) => q[0] >= sbox[k][0] && q[0] <= sbox[k][2] && q[1] >= sbox[k][1] && q[1] <= sbox[k][3] && segDist(g, q) < R - 1e-9);
  const edges = [], seen = new Set();
  prims.forEach((p, i) => {
    const at2 = (t) => (p.c ? circlePt(p.c, p.r, t) : [p.a[0] + (p.b[0] - p.a[0]) * t, p.a[1] + (p.b[1] - p.a[1]) * t]);
    const ts = cuts[i].sort((a, b) => a - b), full = p.c && p.span >= 2 * PI - 1e-9;
    if (full) ts.push(p.t0 + 2 * PI);
    let t0 = ts[0], from = pid(at2(t0));
    for (let k = 1; k < ts.length; k++) {
      const t1 = ts[k], to = pid(at2(t1));
      if (to === from && (t1 - t0) * (p.c ? p.r : hyp(p.a, p.b)) < 1e-3) continue;
      const tm = (t0 + t1) / 2, m = at2(tm), s = 2e-8;
      const n = p.c ? [-Math.cos(tm), -Math.sin(tm)] : (() => { const L = hyp(p.a, p.b); return [-(p.b[1] - p.a[1]) / L, (p.b[0] - p.a[0]) / L]; })();   // the left of the walk
      const left = inside([m[0] + n[0] * s, m[1] + n[1] * s]), right = inside([m[0] - n[0] * s, m[1] - n[1] * s]);
      if (left !== right) {
        const key = `${Math.min(from, to)},${Math.max(from, to)},${pid(m)}`;
        if (!seen.has(key)) {
          seen.add(key);
          const e = p.c ? { c: p.c, r: p.r, t0, t1 } : { line: true };
          e.from = from; e.to = to; e.prim = p;
          // turned so the area is on the left
          if (!left) { e.from = to; e.to = from; if (p.c) { e.t0 = t1; e.t1 = t0; } }
          edges.push(e);
        }
      }
      t0 = t1; from = to;
    }
  });
  // head to tail; where two outlines touch at a point, the way that turns most to the left is taken
  const starts = new Map();
  edges.forEach((e, i) => (starts.get(e.from) || starts.set(e.from, []).get(e.from)).push(i));
  const heading = (e, end) => {
    if (e.line) { const a = points[e.from], b = points[e.to]; return Math.atan2(b[1] - a[1], b[0] - a[0]); }
    return (end ? e.t1 : e.t0) + (e.t1 > e.t0 ? PI / 2 : -PI / 2);
  };
  const used = new Array(edges.length).fill(false), loops = [];
  edges.forEach((first, i) => {
    if (used[i]) return;
    const loop = [first];
    used[i] = true;
    let e = first;
    while (e.to !== first.from) {
      const h = heading(e, true);
      let best = -1, turn = -Infinity;
      for (const j of starts.get(e.to) || []) { if (used[j]) continue; let d = turnPos(heading(edges[j], false) - h); if (d > PI) d -= 2 * PI; if (d > turn) { turn = d; best = j; } }
      if (best < 0) refuse('open_loop');
      used[best] = true;
      e = edges[best];
      loop.push(e);
    }
    loops.push(loop);
  });
  const sample = (loop) => loop.flatMap((e) => (e.line ? [points[e.from]] : Array.from({ length: 8 }, (_, k) => circlePt(e.c, e.r, e.t0 + (e.t1 - e.t0) * k / 8))));
  return loops.map((edgesOf) => {
    const poly = sample(edgesOf);
    let area = 0;
    for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length]; area += (a[0] * b[1] - b[0] * a[1]) / 2; }
    return { edges: edgesOf, poly, area, points };
  });
}
const within = (q, poly) => {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < a[0] + (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1])) odd = !odd;
  }
  return odd;
};

/** One upright body per separate part of the outline, from the floor at z up to `top`. → [topo] */
export function levelRegion(segs, R, z, top, tag = 'tool') {
  if (!(top - z > 1e-6)) refuse('top');
  const loops = regionOutline(segs, R).filter((l) => Math.abs(l.area) > 1e-6);
  const outers = loops.filter((l) => l.area > 0).map((l) => ({ outer: l, holes: [] }));
  for (const h of loops.filter((l) => l.area < 0)) {
    // the smallest outer loop round it
    const home = outers.filter((o) => o.outer.area > -h.area && within(h.poly[0], o.outer.poly)).sort((a, b) => a.outer.area - b.outer.area)[0];
    if (!home) refuse('open_loop');
    home.holes.push(h);
  }
  return outers.map(({ outer, holes }, n) => {
    const S = shell(), name = `${tag}.r${n}`;
    const curve = (l, e, h) => {
      const p = l.points[e.from], q = l.points[e.to];
      return e.line ? lineC([p[0], p[1], h], [q[0], q[1], h]) : arcC([e.c[0], e.c[1], h], [1, 0, 0], [0, 1, 0], e.r, e.t0, e.t1);
    };
    [outer, ...holes].forEach((l, k) => l.edges.forEach((e, i) => {
      const p = l.points[e.from], q = l.points[e.to], up = (v) => lineC([v[0], v[1], z], [v[0], v[1], top]);
      const curves = [curve(l, e, z), up(q), curve(l, e, top), up(p)], face = `${name}.wall:${k}.${i}`;
      if (e.line) {
        const L = hyp(p, q), o = [(q[1] - p[1]) / L, -(q[0] - p[0]) / L, 0];
        planeFace(S, face, [p[0], p[1], z], o, curves);
      } else {
        const tm = (e.t0 + e.t1) / 2, away = e.t1 > e.t0 ? 1 : -1;   // +1: the wall looks away from its axis
        S.face(face, cyl([e.c[0], e.c[1], z], Z, e.r, [1, 0, 0]), away, [away * Math.cos(tm), away * Math.sin(tm), 0], curves);
      }
    }));
    const rings = (h) => [outer, ...holes].map((l) => l.edges.map((e) => curve(l, e, h)));
    for (const [face, h, o] of [['floor', z, mul(Z, -1)], ['lid', top, Z]]) {
      const [first, ...rest] = rings(h);
      planeFace(S, `${name}.${face}`, [0, 0, h], o, first, rest);
    }
    return S.topo();
  });
}

// ------------------------------------------------------------------------------------------------ overlapping passes of a round tool

/*
 * The groove of overlapping level passes of a ball-end or bull-nose tool, as one body. Seen from above, the groove at the height
 * z + c(1 − cos φ) is everything within r = a + c sin φ of the paths: the same outline of lines and arcs the flat tool uses.
 * As r grows the ends of the outline's parts run along the ridges between neighbouring passes. Between two radii where the
 * outline changes its make-up, each part of it sweeps one face (a cylinder about a line, a ring or a ball about a centre),
 * bounded below and above by the outline and at the sides by the ridges. Faces of neighbouring bands share their edges.
 */

/** A part of the outline at the radius r: a line { p, e, n } or a circle { c, rad }. */
function ridgeCurve(pr, r) {
  if (pr.c) return { c: pr.c, rad: pr.k + pr.m * r };
  const L = hyp(pr.g.a, pr.g.b), e = [(pr.g.b[0] - pr.g.a[0]) / L, (pr.g.b[1] - pr.g.a[1]) / L], n = [-e[1] * pr.s, e[0] * pr.s];
  return { p: [pr.g.a[0] + n[0] * r, pr.g.a[1] + n[1] * r], e, n };
}
/** Where two of them meet: the two branches, always in the same order (a tangency gives twice the same point). */
function crossing(g, h) {
  if (g.c && !h.c) return crossing(h, g);
  if (!g.c && !h.c) {
    const den = g.e[0] * h.e[1] - g.e[1] * h.e[0];
    if (Math.abs(den) < 1e-9) return [];
    const u = ((h.p[0] - g.p[0]) * h.e[1] - (h.p[1] - g.p[1]) * h.e[0]) / den, q = [g.p[0] + g.e[0] * u, g.p[1] + g.e[1] * u];
    return [q, q];
  }
  let foot, dir, k2;
  if (!g.c) {
    const w = (h.c[0] - g.p[0]) * g.e[0] + (h.c[1] - g.p[1]) * g.e[1];
    foot = [g.p[0] + g.e[0] * w, g.p[1] + g.e[1] * w]; dir = g.e;
    k2 = h.rad * h.rad - ((foot[0] - h.c[0]) ** 2 + (foot[1] - h.c[1]) ** 2);
  } else {
    const d = hyp(g.c, h.c);
    if (d < 1e-7) return [];
    const u = [(h.c[0] - g.c[0]) / d, (h.c[1] - g.c[1]) / d], w = (d * d + g.rad * g.rad - h.rad * h.rad) / (2 * d);
    foot = [g.c[0] + u[0] * w, g.c[1] + u[1] * w]; dir = [-u[1], u[0]];
    k2 = g.rad * g.rad - w * w;
  }
  const k = k2 > 1e-11 ? Math.sqrt(k2) : 0;
  return [[foot[0] - dir[0] * k, foot[1] - dir[1] * k], [foot[0] + dir[0] * k, foot[1] + dir[1] * k]];
}
/** Positive while two parts cross, negative while they are apart (two lines, or centres that coincide: none). */
function gap(g, h) {
  if (g.c && !h.c) return gap(h, g);
  if (!g.c && !h.c) return null;
  if (!g.c) { const w = (h.c[0] - g.p[0]) * g.e[0] + (h.c[1] - g.p[1]) * g.e[1]; return h.rad * h.rad - ((g.p[0] + g.e[0] * w - h.c[0]) ** 2 + (g.p[1] + g.e[1] * w - h.c[1]) ** 2); }
  const d = hyp(g.c, h.c);
  if (d < 1e-7) return null;
  const w = (d * d + g.rad * g.rad - h.rad * h.rad) / (2 * d);
  return g.rad * g.rad - w * w;
}
/** The corner between two parts, followed by radius: at(r) → [x, y]. seen: the corner at the radius rm. */
function ridgeVertex(g, h, seen, rm) {
  if (!g.c && !h.c) {   // two moves on one line: the place where one takes over from the other goes straight out
    const x = ridgeCurve(g, 0), y = ridgeCurve(h, 0);
    if (Math.abs(x.e[0] * y.e[1] - x.e[1] * y.e[0]) < 1e-9 && x.n[0] * y.n[0] + x.n[1] * y.n[1] > 0) {
      const foot = [seen[0] - x.n[0] * rm, seen[1] - x.n[1] * rm];
      return { at: (r) => [foot[0] + x.n[0] * r, foot[1] + x.n[1] * r], dir: x.n, foot };
    }
  }
  if (g.id === h.id || (g.c && h.c && g.m === h.m && Math.abs(g.k - h.k) < 1e-7 && hyp(g.c, h.c) < 1e-7)) {   // two arcs of one circle: the cut stays at its angle
    const t = Math.atan2(seen[1] - g.c[1], seen[0] - g.c[0]);
    return { at: (r) => circlePt(g.c, g.k + g.m * r, t), dir: [Math.cos(t) * g.m, Math.sin(t) * g.m], foot: circlePt(g.c, g.k, t) };
  }
  if (!g.c && !h.c) {
    const p0 = crossing(ridgeCurve(g, 0), ridgeCurve(h, 0))[0], p1 = crossing(ridgeCurve(g, 1), ridgeCurve(h, 1))[0];
    if (!p0 || !p1) refuse('shape');
    const d = [p1[0] - p0[0], p1[1] - p0[1]], L = Math.hypot(...d);
    return { at: (r) => [p0[0] + d[0] * r, p0[1] + d[1] * r], dir: [d[0] / L, d[1] / L], stretch: L, foot: p0 };
  }
  const two = crossing(ridgeCurve(g, rm), ridgeCurve(h, rm));
  if (!two.length) refuse('shape');
  const b = hyp(two[0], seen) <= hyp(two[1], seen) ? 0 : 1;
  const at = (r) => crossing(ridgeCurve(g, r), ridgeCurve(h, r))[b];
  if (hyp(two[0], two[1]) < 1e-5) {   // a line touching its own end circle: straight out from the centre
    const c = g.c ? g : h, q = two[b], L = hyp(q, c.c), dir = [(q[0] - c.c[0]) / L * c.m, (q[1] - c.c[1]) / L * c.m], foot = circlePt(c.c, c.k, Math.atan2((q[1] - c.c[1]), (q[0] - c.c[0])));
    return { at: (r) => [foot[0] + dir[0] * r, foot[1] + dir[1] * r], dir, foot };
  }
  return { at };
}
/** The corner's way from the radius a + c sin φ0 to a + c sin φ1, as a curve in space. */
function ridgeEdge(T, v, z, f0, f1, p0, p1) {
  const { a, c } = T;
  if (v.dir) {   // straight in plan: a quarter of a circle (or, on a mitre, of an ellipse) standing upright
    const O = [v.foot[0] + v.dir[0] * a * (v.stretch || 1), v.foot[1] + v.dir[1] * a * (v.stretch || 1), z + c], x = [v.dir[0], v.dir[1], 0];
    return v.stretch && Math.abs(v.stretch - 1) > 1e-9 ? ellC(O, x, Z, c * v.stretch, c, f0 - PI / 2, f1 - PI / 2) : arcC(O, x, Z, c, f0 - PI / 2, f1 - PI / 2);
  }
  // a ridge starts as the square root of the radius where two passes first touch: the curve is eased at such an end only
  // (an end eased without need would have no tangent there)
  const sharp = (f, g) => {
    const q = (e) => v.at(a + c * Math.sin(f + (g - f) * e)), o = q(0), p = q(1e-4), r = q(4e-4);
    return !!(o && p && r) && hyp(o, p) > 1e-9 && hyp(o, r) < 3 * hyp(o, p);
  };
  const s0 = sharp(f0, f1), s1 = sharp(f1, f0);
  const ease = (u) => (s0 && s1 ? u * u * (3 - 2 * u) : s0 ? u * u : s1 ? u * (2 - u) : u);
  const point = (u) => { const f = f0 + (f1 - f0) * ease(u), q = v.at(a + c * Math.sin(f)); if (!q) refuse('shape'); return [q[0], q[1], z + c * (1 - Math.cos(f))]; };
  for (let n = 17; ; n = 2 * n - 1) {
    const us = Array.from({ length: n }, (_, k) => k / (n - 1)), I = cubic(us), cps = I.solve(us.map((u, k) => (k === 0 ? p0 : k === n - 1 ? p1 : point(u))));
    let err = 0;
    for (let k = 0; k + 1 < n; k++) { const u = (k + 0.5) / (n - 1); err = Math.max(err, len(sub(bsPoint(I.deg, I.knots, cps, null, u), point(u)))); }
    if (err < 1e-6 || n > 250) return bsC(I.deg, I.knots, cps);
  }
}

/** Lines on one straight line that touch or overlap are one line (a face is not cut where one move hands over to the next). */
function oneLines(segs) {
  const out = segs.filter((g) => g.c), lines = segs.filter((g) => !g.c);
  while (lines.length) {
    const g = lines.shift(), L = hyp(g.a, g.b), e = [(g.b[0] - g.a[0]) / L, (g.b[1] - g.a[1]) / L];
    const along = (p) => (p[0] - g.a[0]) * e[0] + (p[1] - g.a[1]) * e[1], off = (p) => Math.abs((p[0] - g.a[0]) * e[1] - (p[1] - g.a[1]) * e[0]);
    let lo = 0, hi = L;
    for (let i = 0; i < lines.length; i++) {
      const h = lines[i], s = along(h.a), t = along(h.b);
      if (off(h.a) > 1e-7 || off(h.b) > 1e-7 || Math.min(s, t) > hi + 1e-6 || Math.max(s, t) < lo - 1e-6) continue;
      lo = Math.min(lo, s, t); hi = Math.max(hi, s, t);
      lines.splice(i, 1);
      i = -1;
    }
    out.push(lo === 0 && hi === L ? g : { a: [g.a[0] + e[0] * lo, g.a[1] + e[1] * lo], b: [g.a[0] + e[0] * hi, g.a[1] + e[1] * hi] });
  }
  return out;
}

/**
 * The body of overlapping level passes `segs` of a ball-end or bull-nose tool with the floor at z, up to `top`. → [topo]
 * Built about a local origin and placed (topo.place). The engine reads some bodies at one place and not at another, so each
 * carries retry(k), the same body written about another origin (k = 1 … 3).
 */
export function ridgeRegion(T, segs, z, top, tag = 'tool', shift = 0) {
  const { a, c, R } = T;
  if (!(top - z > c + 1e-6)) refuse('top');
  const xs = segs.flatMap((g) => (g.c ? [g.c[0] - g.rho, g.c[0] + g.rho] : [g.a[0], g.b[0]])), ys = segs.flatMap((g) => (g.c ? [g.c[1] - g.rho, g.c[1] + g.rho] : [g.a[1], g.b[1]]));
  const lo = [Math.min(...xs), Math.min(...ys)], mid = [(lo[0] + Math.max(...xs)) / 2, (lo[1] + Math.max(...ys)) / 2];
  const [ox, oy] = [mid, lo, [mid[0] + 7.3125, mid[1] + 3.1875], [lo[0] - R - 1.5, lo[1] - R - 2.25]][shift];
  const move = (p) => [p[0] - ox, p[1] - oy];
  const local = oneLines(segs).map((g) => (g.c ? { ...g, c: move(g.c) } : { a: move(g.a), b: move(g.b) }));
  const nudge = (p, k) => p.map((v, i) => v + 3e-5 * k * Math.sin(12.9898 * p[0] + 78.233 * p[1] + 37.7 * i + k));
  for (let k = 0; ; k++) {
    try {
      const out = ridgeBodies(T, k ? local.map((g) => (g.c ? { ...g, c: nudge(g.c, k) } : { a: nudge(g.a, k), b: nudge(g.b, k) })) : local, 0, top - z, tag);
      return out.map((t, i) => ({ ...t, place: [1, 0, 0, ox, 0, 1, 0, oy, 0, 0, 1, z, 0, 0, 0, 1], retry: shift ? null : (s) => ridgeRegion(T, segs, z, top, tag, s)[i] }));
    } catch (e) { if (!(e instanceof SweepRefuse) || e.code !== 'open_loop' || k === 3) throw e; }
  }
}
function ridgeBodies(T, segs, z, top, tag) {
  const { a, c, R } = T;
  const outline = (r) => outlineOf(segs, r).filter((l) => Math.abs(l.area) > 1e-9);
  const tried = (r) => {
    for (const d of [0, 1e-9, -1e-9, 7e-9, 3e-6, -3e-6]) { try { return outline(r + d); } catch (e) { if (!(e instanceof SweepRefuse) || d === -3e-6) throw e; } }
    return null;
  };
  const make = (loops) => loops.map((l) => l.edges.map((e) => e.prim.id).map((id, i, all) => `${all[(i + all.length - 1) % all.length]}>${id}>${all[(i + 1) % all.length]}`)).flat().sort().join(' ');
  const rOf = (f) => a + c * Math.sin(f);
  // the radii where the outline changes its make-up: found by halving (the outline itself cannot tell radii apart that are a
  // few millionths from a change), then worked out exactly from the corner that is born or the part that runs out there
  const N = 40, lo = 2e-3, samples = Array.from({ length: N + 1 }, (_, i) => (i === 0 ? lo : i === N ? PI / 2 - lo : PI / 2 * i / N));
  const cuts = [0];
  let evals = 0;
  const near = (f, w) => {
    for (const d of [0, 0.13, -0.19, 0.31, -0.37, 0.41]) { try { const loops = outline(rOf(f + d * w)); return { f: f + d * w, loops, s: make(loops) }; } catch (e) { if (!(e instanceof SweepRefuse)) throw e; } }
    return null;
  };
  const exact = (f0, f1) => {
    const mid = (f0 + f1) / 2, rm = rOf(mid);
    let best = null;
    const root = (fn) => {
      let x0 = rm - 3e-4, x1 = rm + 3e-4, y0 = fn(x0), y1 = fn(x1);
      if (y0 === null || y1 === null || y0 * y1 > 0 || y0 === y1) return;
      for (let i = 0; i < 60; i++) { const m = (x0 + x1) / 2, y = fn(m); if (y === null) return; if (y * y0 > 0) { x0 = m; y0 = y; } else x1 = m; }
      const r = (x0 + x1) / 2;
      if (best === null || Math.abs(r - rm) < Math.abs(best - rm)) best = r;
    };
    for (const side of [f0 - 2e-4, f1 + 2e-4]) {
      const q = near(Math.max(lo, Math.min(PI / 2 - lo, side)), 1e-4);
      if (!q) continue;
      const r = rOf(q.f);
      for (const l of q.loops) {
        const n = l.edges.length, v = l.edges.map((e, i) => { try { return ridgeVertex(l.edges[(i + n - 1) % n].prim, e.prim, l.points[e.from], r); } catch (x) { if (!(x instanceof SweepRefuse)) throw x; return null; } });
        l.edges.forEach((e, i) => {
          const g = l.edges[(i + n - 1) % n].prim, h = e.prim;
          if (!v[i] || !v[(i + 1) % n]) return;
          if (g.id !== h.id && !v[i].dir) root((x) => gap(ridgeCurve(g, x), ridgeCurve(h, x)));
          const s = v[i], t = v[(i + 1) % n], sp = s.at(r), tp = t.at(r);
          if (!sp || !tp) return;
          let dx = tp[0] - sp[0], dy = tp[1] - sp[1];
          const L = Math.hypot(dx, dy);
          if (L < 1e-7) return;
          dx /= L; dy /= L;
          root((x) => { const p = s.at(x), q2 = t.at(x); return p && q2 ? (q2[0] - p[0]) * dx + (q2[1] - p[1]) * dy : null; });
        });
      }
    }
    if (best === null || Math.abs(best - rm) > 2e-4) return mid;
    return Math.asin(Math.max(-1, Math.min(1, (best - a) / c)));
  };
  const walk = (p0, p1) => {
    if (p0.s === p1.s) return;
    if (++evals > 1500) refuse('shape');
    const w = p1.f - p0.f, m = w > 2e-5 ? near((p0.f + p1.f) / 2, w) : null;
    if (!m || !(m.f > p0.f && m.f < p1.f)) { const f = exact(p0.f, p1.f); if (f - cuts[cuts.length - 1] > 1e-4) cuts.push(f); return; }
    walk(p0, m); walk(m, p1);
  };
  let prev = near(samples[0], 1e-4);
  for (let i = 1; i <= N; i++) { const q = near(samples[i], 1e-4); if (!prev || !q) refuse('open_loop'); walk(prev, q); prev = q; }
  while (cuts.length > 1 && PI / 2 - cuts[cuts.length - 1] < 1e-4) cuts.pop();
  cuts.push(PI / 2);

  // corners at each cut radius, shared by the band under it and the band over it
  const levels = cuts.map(() => []);
  const shared = (k, p) => { const q = levels[k].find((o) => hyp(o, p) < 6e-5); if (q) return q; levels[k].push(p); return p; };
  const zOf = (f) => z + c * (1 - Math.cos(f));
  const bands = [];
  for (let k = 0; k + 1 < cuts.length; k++) {
    const f0 = cuts[k], f1 = cuts[k + 1], rm = rOf((f0 + f1) / 2), loops = tried(rm), parts = [];
    for (const l of loops) {
      const n = l.edges.length, corners = l.edges.map((e, i) => {
        const before = l.edges[(i + n - 1) % n], v = ridgeVertex(before.prim, e.prim, l.points[e.from], rm);
        const p = v.at(rOf(f0)), q = v.at(rOf(f1));
        if (!p || !q) refuse('shape');
        return { v, p: shared(k, p), q: shared(k + 1, q) };
      });
      l.edges.forEach((e, i) => parts.push({ e, prim: e.prim, s: corners[i], t: corners[(i + 1) % n], ccw: e.line ? true : e.t1 > e.t0 }));
    }
    bands.push({ f0, f1, rm, parts });
  }

  // one part of the outline between two corners at radius r, cut at every other corner that lies on it → curves
  const run = (part, r, p, q, k) => {
    const g = ridgeCurve(part.prim, r), h = zOf(cuts[k]), up = (v) => [v[0], v[1], h];
    if (!g.c) {
      const d = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(...d);
      if (L < 3e-5) return [];
      const on = levels[k].map((v) => [((v[0] - p[0]) * d[0] + (v[1] - p[1]) * d[1]) / (L * L), v]).filter(([t, v]) => t * L > 3e-5 && (1 - t) * L > 3e-5 && Math.abs((v[0] - p[0]) * d[1] - (v[1] - p[1]) * d[0]) / L < 3e-5).sort((x, y) => x[0] - y[0]);
      const pts = [p, ...on.map((x) => x[1]), q];
      return pts.slice(1).map((v, i) => ({ c: lineC(up(pts[i]), up(v)), p: pts[i], q: v }));
    }
    if (g.rad < 3e-5 || hyp(p, q) < 3e-5) return [];
    const ang = (v) => Math.atan2(v[1] - g.c[1], v[0] - g.c[0]), t0 = ang(p), sg = part.ccw ? 1 : -1, span = turnPos(sg * (ang(q) - t0));
    if (span > 2 * PI - 1e-4) return [];
    const on = levels[k].map((v) => [turnPos(sg * (ang(v) - t0)), v]).filter(([t, v]) => t * g.rad > 3e-5 && (span - t) * g.rad > 3e-5 && Math.abs(hyp(v, g.c) - g.rad) < 3e-5).sort((x, y) => x[0] - y[0]);
    const pts = [[0, p], ...on, [span, q]];
    return pts.slice(1).map(([t, v], i) => ({ c: arcC([g.c[0], g.c[1], h], [1, 0, 0], [0, 1, 0], g.rad, t0 + sg * pts[i][0], t0 + sg * t), p: pts[i][1], q: v }));
  };

  // which separate body each part belongs to: the loops of the top outline, a hole with its outer loop
  const topLoops = outlineOf(segs, R).filter((l) => Math.abs(l.area) > 1e-6);
  const outers = topLoops.filter((l) => l.area > 0);
  if (!outers.length) refuse('open_loop');
  const homeOf = (p) => {
    const inside = outers.filter((o) => within(p, o.poly)).sort((x, y) => x.area - y.area);
    if (!inside.length) refuse('open_loop');
    return outers.indexOf(inside[0]);
  };
  const shells = outers.map(() => shell(2e-5));
  // a point just inside the area beside a curve of its boundary (the area is on the left of the walk)
  const leftOf = (cv) => { const m = curvePoint(cv, 0.5), f = curvePoint(cv, 0.501), d = [f[0] - m[0], f[1] - m[1]], L = Math.hypot(...d); return [m[0] - d[1] / L * 2e-3, m[1] + d[0] / L * 2e-3]; };
  const sideOf = (k, e) => {
    const s = e.prim, r = R;
    if (!s.c) return homeOf([s.g.a[0] / 2 + s.g.b[0] / 2, s.g.a[1] / 2 + s.g.b[1] / 2]);
    const t = (e.t0 + e.t1) / 2;
    return homeOf(circlePt(s.c, Math.max(0, s.k + s.m * (r - r / 2)), t));
  };

  // the round faces, band by band; those of one part on one surface are then one face
  const round = new Map();
  bands.forEach((band, k) => {
    const { f0, f1, rm } = band, fm = (f0 + f1) / 2;
    band.parts.forEach((part, i) => {
      const pr = part.prim, S = shells[sideOf(k, part.e)];
      const low = run(part, rOf(f0), part.s.p, part.t.p, k), high = run(part, rOf(f1), part.s.q, part.t.q, k + 1);
      const rail = (v) => ridgeEdge(T, v.v, z, f0, f1, [v.p[0], v.p[1], zOf(f0)], [v.q[0], v.q[1], zOf(f1)]);
      const level = [...low, ...high].map((x) => ({ c: x.c, flat: true })), sides = [rail(part.t), rail(part.s)].map((c) => ({ c, flat: false }));
      const g = ridgeCurve(pr, rm);
      const seen = part.e.line ? null : (part.e.t0 + part.e.t1) / 2;
      const h = pr.c ? [Math.cos(seen) * pr.m, Math.sin(seen) * pr.m, 0] : [g.n[0], g.n[1], 0];
      const nOut = add(mul(h, Math.sin(fm)), mul(Z, -Math.cos(fm)));
      let surf;
      if (!pr.c) { const b = ridgeCurve(pr, a); surf = cyl([b.p[0], b.p[1], z + c], [b.e[0], b.e[1], 0], c); } else {
        const M = pr.k + pr.m * a, O = [pr.c[0], pr.c[1], z + c], away = [-Math.cos(seen), -Math.sin(seen), 0];
        if (M < -1e-9) refuse('tight');
        surf = M < 1e-9 ? sph(O, c, Z, away) : tor(O, Z, M, c, away);
      }
      const key = `${sideOf(k, part.e)} ${pr.id}`;
      (round.get(key) || round.set(key, []).get(key)).push({ S, surf, nOut, name: `${tag}.b${k}.${i}`, curves: [...level, ...sides] });
    });
  });
  // two faces that share a level edge are one (a ridge may leave such an edge without an angle, which no face corner can)
  const same = (x, y) => {
    const ends = [0, 1].map((f) => curvePoint(x, f)), other = [0, 1].map((f) => curvePoint(y, f)), m = len(sub(curvePoint(x, 0.5), curvePoint(y, 0.5))) < 2e-4;
    return m && ((len(sub(ends[0], other[0])) < 1e-4 && len(sub(ends[1], other[1])) < 1e-4) || (len(sub(ends[0], other[1])) < 1e-4 && len(sub(ends[1], other[0])) < 1e-4));
  };
  for (const list of round.values()) {
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const g = list[j], shared = new Set(), gone = [];
        f.curves.forEach((x) => { if (!x.flat) return; const n = g.curves.findIndex((y, q) => y.flat && !shared.has(q) && same(x.c, y.c)); if (n >= 0) { shared.add(n); gone.push(x); } });
        if (!gone.length) continue;
        f.curves = [...f.curves.filter((x) => !gone.includes(x)), ...g.curves.filter((_, q) => !shared.has(q))];
        f.nOut = add(f.nOut, g.nOut);
        list.splice(j, 1);
        j = i;
      }
    }
    for (const f of list) f.S.face(f.name, f.surf, 1, norm(f.nOut), f.curves.map((x) => x.c));
  }

  // the floor (a bull-nose tool has one), the walls above the corner and the lid
  const flats = (band, k, r, level, edgeSet) => {
    const all = [];
    for (const part of band.parts) { const [s, t] = level ? [part.s.q, part.t.q] : [part.s.p, part.t.p]; all.push(...run(part, r, s, t, k)); }
    // a stretch walked both ways (two passes just touching) bounds nothing
    const mid = (x) => curvePoint(x.c, 0.5);
    const twin = all.map((x, i) => all.findIndex((y, j) => j !== i && hyp(x.p, y.q) < 6e-5 && hyp(x.q, y.p) < 6e-5 && len(sub(mid(x), mid(y))) < 1e-4));
    const left = all.filter((_, i) => twin[i] < 0 || edgeSet === 'all');
    const loops = [];
    while (left.length) {
      const loop = [left.shift()];
      while (hyp(loop[loop.length - 1].q, loop[0].p) > 6e-5 || loop.length < 2) {
        const end = loop[loop.length - 1].q, i = left.findIndex((x) => hyp(x.p, end) < 6e-5);
        if (i < 0) { if (hyp(end, loop[0].p) <= 6e-5) break; refuse('open_loop'); }
        loop.push(left.splice(i, 1)[0]);
      }
      const poly = loop.flatMap((x) => Array.from({ length: 8 }, (_, j) => curvePoint(x.c, j / 8)));
      let area = 0;
      for (let j = 0; j < poly.length; j++) { const p = poly[j], q = poly[(j + 1) % poly.length]; area += (p[0] * q[1] - q[0] * p[1]) / 2; }
      loops.push({ loop, poly, area });
    }
    return loops;
  };
  const faceOf = (loops, height, n, name, level) => {
    const out = loops.filter((l) => l.area > 1e-6).map((l) => ({ l, holes: [] }));
    for (const hole of loops.filter((l) => l.area < -1e-6)) {
      const home = out.filter((o) => o.l.area > -hole.area && within(hole.poly[0], o.l.poly)).sort((x, y) => x.l.area - y.l.area)[0];
      if (!home) refuse('open_loop');
      home.holes.push(hole);
    }
    out.forEach(({ l, holes }, i) => {
      const S = shells[homeOf(level ? leftOf(l.loop[0].c) : l.poly[1])];
      planeFace(S, `${tag}.${name}.${i}`, curvePoint(l.loop[0].c, 0), n, l.loop.map((x) => x.c), holes.map((q) => q.loop.map((x) => x.c)));
    });
  };
  if (a > 0) faceOf(flats(bands[0], 0, a, false), z, mul(Z, -1), 'floor');
  const lastBand = bands[bands.length - 1], K = cuts.length - 1;
  const rim = flats(lastBand, K, R, true);
  rim.forEach(({ loop }, n) => loop.forEach((x, i) => {
    const S = shells[homeOf(leftOf(x.c))];
    const lift = (v, h) => [v[0], v[1], h], up = (v) => lineC(lift(v, z + c), lift(v, top));
    const high = x.c.k === 'line' ? lineC(lift(x.p, top), lift(x.q, top)) : { ...x.c, c: lift(x.c.c, top) };
    const curves = [x.c, up(x.q), high, up(x.p)], name = `${tag}.wall:${n}.${i}`;
    x.high = high;
    if (x.c.k === 'line') { const L = hyp(x.p, x.q); planeFace(S, name, lift(x.p, z + c), [(x.q[1] - x.p[1]) / L, -(x.q[0] - x.p[0]) / L, 0], curves); } else {
      const tm = (x.c.t0 + x.c.t1) / 2, away = x.c.t1 > x.c.t0 ? 1 : -1;
      S.face(name, cyl([x.c.c[0], x.c.c[1], z + c], Z, x.c.r, [1, 0, 0]), away, [away * Math.cos(tm), away * Math.sin(tm), 0], curves);
    }
  }));
  faceOf(rim.map((l) => ({ ...l, loop: l.loop.map((x) => ({ ...x, c: x.high })) })), top, Z, 'lid', true);
  return shells.map((S) => ({ ...S.topo(), ridge: true }));
}

/**
 * For a flat, ball-end or bull-nose tool: the level moves at one height that do not make one run of their own (passes that overlap, as in a pocket)
 * are left to one body per height. → { bodies: [{ topo, move }], taken: Set of move indices }
 */
function flatPasses(T, moves, top, tag) {
  const bodies = [], taken = new Set();
  const flatLen = (m) => Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]);
  const level = (m) => (m.k === 'line' && flatLen(m) > 1e-3 && Math.abs(m.b[2] - m.a[2]) < 1e-7) || (m.k === 'arc' && Math.abs(m.b[2] - m.a[2]) < 1e-7 && Math.hypot(m.a[0] - m.c[0], m.a[1] - m.c[1]) > 1e-3);
  const byZ = new Map();
  moves.forEach((m, i) => {
    if (!level(m)) return;
    const key = Math.round(m.a[2] * 1e5);
    (byZ.get(key) || byZ.set(key, []).get(key)).push(i);
  });
  const oneRun = (ids) => {
    if (ids.some((i, k) => k && i !== ids[k - 1] + 1)) return false;
    const segs = [];
    for (const i of ids) {
      const m = moves[i];
      if (m.k === 'arc' && !(Math.hypot(m.a[0] - m.c[0], m.a[1] - m.c[1]) > T.R * 1.001)) return false;
      const g = segOf(m);
      if (segs.length && !follows(T, segs[segs.length - 1], g)) return false;
      segs.push(g);
    }
    const shut = segs.length > 1 && follows(T, segs[segs.length - 1], segs[0]);
    return fits(T, segs, shut) && !crowds(T, segs, shut);
  };
  const done = [];   // deeper heights: their paths and segments
  for (const key of [...byZ.keys()].sort((a, b) => a - b)) {
    const ids = byZ.get(key);
    const segs = ids.map((i) => flatSeg(moves[i]));
    // a shallower pass along a deeper one is inside the deeper one's body
    const covered = (g) => Array.from({ length: 9 }, (_, k) => (g.c ? circlePt(g.c, g.rho, g.t0 + g.span * k / 8) : [g.a[0] + (g.b[0] - g.a[0]) * k / 8, g.a[1] + (g.b[1] - g.a[1]) * k / 8])).every((q) => done.some((d) => d.some((h) => segDist(h, q) < 1e-6)));
    if (done.length && segs.every(covered)) { for (const i of ids) taken.add(i); continue; }
    done.push(segs);
    if (ids.length < 2 || oneRun(ids)) continue;
    const z = moves[ids[0]].a[2], name = `${tag}.z${done.length}`;
    for (const topo of T.kind === 'flat' ? levelRegion(segs, T.R, z, top, name) : ridgeRegion(T, segs, z, top, name)) bodies.push({ topo, move: ids[0], fit: false });
    for (const i of ids) taken.add(i);
  }
  // a plunge, a retract, a ramp or a helix down that stays over the path of a level pass at least as deep is inside that
  // pass's body (the flat floor's disc above it, at every height up to the top)
  moves.forEach((m, i) => {
    if (taken.has(i) || level(m) || (m.k !== 'line' && m.k !== 'arc')) return;
    const low = Math.round(Math.min(m.a[2], m.b[2]) * 1e5);
    const deep = [...byZ].filter(([key]) => key <= low).map(([, ids]) => ids.map((j) => flatSeg(moves[j])));
    if (!deep.length) return;
    let pts;
    if (m.k === 'line') pts = Array.from({ length: 33 }, (_, k) => [m.a[0] + (m.b[0] - m.a[0]) * k / 32, m.a[1] + (m.b[1] - m.a[1]) * k / 32]);
    else {
      const rho = Math.hypot(m.a[0] - m.c[0], m.a[1] - m.c[1]), t0 = Math.atan2(m.a[1] - m.c[1], m.a[0] - m.c[0]);
      pts = Array.from({ length: 65 }, (_, k) => circlePt(m.c, rho, t0 + m.sweep * k / 64));
    }
    if (pts.every((q) => deep.some((d) => d.some((h) => segDist(h, q) < 1e-6)))) taken.add(i);
  });
  return { bodies, taken };
}

// ------------------------------------------------------------------------------------------------ pieces

export function linePiece(tool, p0, p1, top, tag = 'tool') {
  const T = toolShape(tool), d = sub(p1, p0), L = len(d);
  if (T.kind === 'sphere') {
    if (L < 1e-7) return ballSphere(T, p0, tag);
    const run = Math.hypot(d[0], d[1]);
    return placed(ballTube(T, [0, 0, p0[2]], [run, 0, p1[2]], tag), Math.atan2(d[1], d[0]), p0[0], p0[1]);
  }
  const flat = Math.hypot(d[0], d[1]);
  const low = p0[2] <= p1[2] ? p0 : p1;
  const need = (p) => { if (!(top - p[2] > T.c + 1e-6)) refuse('top'); };
  need(p0); need(p1);
  if (flat < 1e-7) return uprightTool(T, low, top, tag);
  // written heading along +X from the origin and placed by the engine (topo.place, row by row): the same numbers at any heading
  const q = (p) => [0, 0, p[2]], from = d[2] <= 0 || Math.abs(d[2]) < 1e-7 ? p0 : p1, to = from === p0 ? p1 : p0;
  const a = q(from), b = [flat, 0, to[2]];
  if (Math.abs(d[2]) < 1e-7) return placedRun(T, [segOf({ k: 'line', a: p0, b: p1 })], false, top, tag);
  const topo = slopeLine(T, a, b, top, tag);
  return placed(topo, Math.atan2(to[1] - from[1], to[0] - from[0]), from[0], from[1]);
}
const placed = (topo, turn, x, y) => {
  const C = Math.cos(turn), S = Math.sin(turn);
  return { ...topo, place: [C, -S, 0, x, S, C, 0, y, 0, 0, 1, 0, 0, 0, 0, 1] };
};

/** A level arc piece. move: { p0, p1, c: [cx, cy], sweep } (sweep at most a half turn: pathPieces cuts longer ones). */
export function arcPiece(tool, move, top, tag = 'tool') {
  const T = toolShape(tool), { p0, p1, c, sweep } = move;
  if (T.kind === 'sphere') {
    const r = Math.hypot(p0[0] - c[0], p0[1] - c[1]), turn = Math.atan2(p0[1] - c[1], p0[0] - c[0]);
    return placed(ballArc(T, [r, 0, p0[2]], [r * Math.cos(sweep), r * Math.sin(sweep), p0[2]], [0, 0, p0[2]], Z, sweep, tag), turn, c[0], c[1]);
  }
  if (!(Math.hypot(p0[0] - c[0], p0[1] - c[1]) > T.R * 1.001)) refuse('tight');
  if (!(top - p0[2] > T.c + 1e-6)) refuse('top');
  return placedRun(T, [segOf({ k: 'arc', a: p0, b: p1, c, sweep })], false, top, tag);
}

/** The spans of a curve by which way it slopes, so each is walked one way. */
function slopeSpans(path) {
  const N = 400, sign = (u) => { const [, d] = path(u), s = d[2] / Math.max(1e-12, len(d)); return Math.abs(s) < 1e-7 ? 0 : s < 0 ? -1 : 1; };
  const cuts = [0], kinds = [];
  let cur = sign(0.5 / N);
  for (let i = 1; i < N; i++) {
    const s = sign((i + 0.5) / N);
    if (s !== cur) {
      let a = (i - 0.5) / N, b = (i + 0.5) / N;
      for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (sign(m) === cur) a = m; else b = m; }
      cuts.push((a + b) / 2); kinds.push(cur); cur = s;
    }
  }
  cuts.push(1); kinds.push(cur);
  return kinds.map((k, i) => ({ u0: cuts[i], u1: cuts[i + 1], slope: k === 0 ? 'level' : k < 0 ? 'down' : 'up' })).filter((s) => s.u1 - s.u0 > 1e-6);
}

/** A curved move that is not a level arc: fitted pieces (or short straight ones where it bends tighter than the tool). */
export function fittedPiece(tool, path, top, tag = 'tool') {
  const T = toolShape(tool), ball = T.kind === 'sphere', out = [];
  // (the outline of a ball end runs on through level and from falling to rising: only a flat floor cuts the path there)
  const spans = ball ? [{ u0: 0, u1: 1, slope: 'ball' }] : T.a > 0 ? slopeSpans(path) : slopeSpans(path).length > 1 ? [{ u0: 0, u1: 1, slope: 'down' }] : slopeSpans(path);
  spans.forEach((sp, i) => {
    // a piece turns at most a quarter: its two ends then stay clear of each other
    const heading = (u) => { const [, d] = path(u); return ball ? norm(d) : norm([d[0], d[1], 0]); };
    let turn = 0, prev = heading(sp.u0 + 1e-9);
    for (let k = 1; k <= 200; k++) { const h = heading(sp.u0 + (sp.u1 - sp.u0) * Math.min(k, 199.999) / 200); turn += Math.acos(Math.max(-1, Math.min(1, dot(prev, h)))); prev = h; }
    // one body where it can be (the engine does not join a surface to its own continuation): cut only where it comes back on
    // itself or turns most of the way round
    const near = Array.from({ length: 121 }, (_, k) => path(sp.u0 + (sp.u1 - sp.u0) * k / 120)[0]);
    let back = turn > 1.6 * PI, along = 0;
    const run = near.map((p, k) => (along += k ? len(sub(p, near[k - 1])) : 0));
    for (let k = 0; k < near.length && !back; k++) for (let m = k + 1; m < near.length; m++) if (run[m] - run[k] > PI * T.R && len(sub(near[m], near[k])) < 2 * T.R) { back = true; break; }
    // (halves: the engine joins two or three half turns of a helix where it will not join its quarters)
    const parts = back ? Math.max(2, Math.ceil(turn / PI - 1e-6)) : 1;
    for (let q = 0; q < parts; q++) {
      const u0 = sp.u0 + (sp.u1 - sp.u0) * q / parts, u1 = sp.u0 + (sp.u1 - sp.u0) * (q + 1) / parts;
      const name = `${tag}.${i}${parts > 1 ? '-' + q : ''}`;
      if (bend(path, u0, u1, !ball) < T.R * 1.05) {
        const pts = chords(path, u0, u1);
        for (let k = 0; k + 1 < pts.length; k++) if (len(sub(pts[k + 1], pts[k])) > 1e-6) out.push({ topo: linePiece(tool, pts[k], pts[k + 1], top, `${name}.c${k}`), fit: true });
        continue;
      }
      let n = 5, err = fitError(T, path, u0, u1, n);
      while (err > FIT_TOL * 0.5 && n < 129) { n = 2 * n - 1; err = fitError(T, path, u0, u1, n); }
      if (err > FIT_TOL) refuse('fit');
      out.push({ topo: stationPiece(T, path, u0, u1, n, sp.slope, top, name), fit: true });
    }
  });
  return out;
}

/** An arc in space { a, b, c, n, sweep } as a path on [0, 1]. */
export const arcPath = (a, b, c, n, sweep, rise = 0) => {
  const rv = sub(a, c), axis = norm(n), up = mul(axis, dot(rv, axis)), x = sub(rv, up), y = cross(axis, x), base = add(c, up);
  return (u) => {
    const t = sweep * u, C = Math.cos(t), S = Math.sin(t);
    return [at(base, [C, x], [S, y], [rise * u, axis]), at([0, 0, 0], [-S * sweep, x], [C * sweep, y], [rise, axis])];
  };
};

/**
 * Every piece of a path, in path order. → [{ topo, move (index), fit }]
 * moves: {k:'line', a, b} · {k:'arc', a, b, c: [cx, cy], sweep} (about the upright axis; z may change) ·
 *        {k:'arc3', a, b, c, n, sweep} (any plane) · {k:'curve', f(u) → [p, d]}
 */
export function pathPieces(tool, moves, top, tag = 'tool') {
  const T = toolShape(tool), out = [];
  // level lines and arcs that carry on from each other are one body
  const levelSeg = (m) => {
    if (T.kind === 'sphere' || !m || (m.k !== 'line' && m.k !== 'arc') || Math.abs(m.b[2] - m.a[2]) > 1e-7) return null;
    if (m.k === 'line') return Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) > 1e-3 ? segOf(m) : null;
    return Math.hypot(m.a[0] - m.c[0], m.a[1] - m.c[1]) > T.R * 1.001 && Math.abs(m.sweep) <= 2 * PI + 1e-9 ? segOf(m) : null;
  };
  // an arc of more than a quarter turn is walked in quarters, so no face turns further than the engine takes
  const quarters = (g) => {
    if (!g.arc || g.arc.ang <= PI / 2 + 1e-9) return [g];
    const k = Math.ceil(g.arc.ang / (PI / 2) - 1e-9), { o, rho, sg, ang } = g.arc, x = norm(sub(g.p, o)), y = mul(cross(Z, x), sg);
    const pt = (t) => at(o, [rho * Math.cos(t), x], [rho * Math.sin(t), y]), tg = (t) => at([0, 0, 0], [-Math.sin(t), x], [Math.cos(t), y]);
    return Array.from({ length: k }, (_, q) => ({ p: q ? pt(ang * q / k) : g.p, q: q === k - 1 ? g.q : pt(ang * (q + 1) / k), t0: tg(ang * q / k), t1: tg(ang * (q + 1) / k), len: rho * ang / k, arc: { o, rho, sg, ang: ang / k } }));
  };
  const covered = (m, p) => {
    if (!m || !p || m.k !== 'line' || p.k !== 'line') return false;
    if ([m.b, p.a, p.b].some((q) => Math.abs(q[2] - m.a[2]) > 1e-7)) return false;
    const d = sub(p.b, p.a), L = len(d);
    const on = (q) => { const v = sub(q, p.a), t = dot(v, d) / (L * L); return t > -1e-9 && t < 1 + 1e-9 && len(sub(v, mul(d, t))) < 1e-7; };
    return L > 1e-7 && on(m.a) && on(m.b);
  };
  const kept = [];
  for (const m of moves) if (!covered(m, kept[kept.length - 1])) kept.push(m);
  moves = kept;
  const passes = T.kind !== 'sphere' ? flatPasses(T, moves, top, tag) : null;
  if (passes) out.push(...passes.bodies);
  let skip = -1;
  moves.forEach((m, i) => {
    const name = `${tag}.m${i}`;
    if (i <= skip || passes?.taken.has(i)) return;
    if (T.kind === 'sphere' && m.k === 'line' && len(sub(m.b, m.a)) > 1e-3) {
      const pts = [m.a, m.b];
      let end = i;
      for (let j = i + 1; j < moves.length && pts.length < 200; j++) {
        const g = moves[j], l = (a, b) => len(sub(b, a)), p = pts[pts.length - 2], q = pts[pts.length - 1];
        if (g.k !== 'line' || l(g.a, g.b) <= 1e-3 || !ballFollows(T.R, [p, q], [g.a, g.b], l(p, q), l(g.a, g.b))) break;
        // a line that comes back within the ball of an earlier one is a body of its own
        const near = pts.slice(0, -2).some((a, k) => Array.from({ length: 41 }, (_, s) => add(g.a, mul(sub(g.b, g.a), s / 40))).some((x) => { const b = pts[k + 1], d = sub(b, a), f = Math.max(0, Math.min(1, dot(sub(x, a), d) / dot(d, d))); return len(sub(x, add(a, mul(d, f)))) < 2 * T.R + 1e-3; }));
        if (near) break;
        pts.push(g.b); end = j;
      }
      if (end > i) { out.push({ topo: ballRun(T, pts, name), move: i, fit: false }); skip = end; return; }
    }
    const first = levelSeg(m);
    if (first) {
      let segs = quarters(first), end = i;
      for (let j = i + 1; j < moves.length && segs.length < 200; j++) {
        const g = passes?.taken.has(j) ? null : levelSeg(moves[j]);
        if (!g || !follows(T, segs[segs.length - 1], g)) break;
        const more = segs.concat(quarters(g));
        const shut = follows(T, more[more.length - 1], more[0]) && fits(T, more, true);
        if (!fits(T, more, shut) || crowds(T, more, shut)) break;
        segs = more; end = j;
      }
      const shut = segs.length > 1 && follows(T, segs[segs.length - 1], segs[0]) && fits(T, segs, true) && !crowds(T, segs, true);
      out.push({ topo: placedRun(T, segs, shut, top, name), move: i, fit: false });
      skip = end;
      return;
    }
    const put = (topo, fit = false) => out.push({ topo, move: i, fit });
    const fitted = (f) => { for (const p of fittedPiece(tool, f, top, name)) out.push({ ...p, move: i }); };
    if (m.k === 'line') {
      if (len(sub(m.b, m.a)) < 1e-7) return;
      put(linePiece(tool, m.a, m.b, top, name));
      return;
    }
    if (m.k === 'curve') { fitted(m.f); return; }
    // a helix about the upright axis: the tool with its shank at a lower turn holds the tool at every turn above it, so only
    // the lowest turn is swept
    const upright = m.k === 'arc' || (Math.abs(Math.abs(norm(m.n)[2]) - 1) < 1e-9);
    const rise = m.b[2] - m.a[2];
    if (T.kind !== 'sphere' && upright && Math.abs(rise) > 1e-7 && Math.abs(m.sweep) > 2 * PI + 1e-9) {
      const hub = m.k === 'arc' ? [m.c[0], m.c[1], m.a[2]] : m.c, axis = m.k === 'arc' ? Z : norm(m.n);
      const full = arcPath(m.a, m.b, hub, axis, m.sweep, m.k === 'arc' ? rise : dot(sub(m.b, m.a), axis)), keep = 2 * PI / Math.abs(m.sweep);
      m = { ...m, a: rise < 0 ? full(1 - keep)[0] : m.a, b: rise < 0 ? m.b : full(keep)[0], sweep: Math.sign(m.sweep) * 2 * PI };
    }
    let level = false, c, sweep = m.sweep, flatCentre = null;
    if (m.k === 'arc') { c = [m.c[0], m.c[1], m.a[2]]; level = Math.abs(m.b[2] - m.a[2]) < 1e-7; flatCentre = m.c; }
    else {
      c = m.c;
      const n = norm(m.n);
      if (Math.abs(Math.abs(n[2]) - 1) < 1e-9 && Math.abs(m.a[2] - m.c[2]) < 1e-6) { level = true; flatCentre = [m.c[0], m.c[1]]; if (n[2] < 0) sweep = -sweep; }
    }
    const normal = m.k === 'arc' ? Z : norm(m.n);
    const sw = m.k === 'arc' ? m.sweep : m.sweep;
    const path = m.k === 'arc' ? arcPath(m.a, m.b, c, Z, m.sweep, m.b[2] - m.a[2]) : arcPath(m.a, m.b, c, normal, sw);
    const rho = len(sub(sub(m.a, c), mul(normal, dot(sub(m.a, c), normal))));
    const parts = Math.max(1, Math.ceil(Math.abs(m.sweep) / (PI / 2) - 1e-9));
    const exact = T.kind === 'sphere' ? (m.k === 'arc3' || level) && rho > T.R * 1.001 : level && rho > T.R * 1.001;
    if (exact) {
      for (let q = 0; q < parts; q++) {
        const p0 = q ? path(q / parts)[0] : m.a, p1 = q === parts - 1 ? m.b : path((q + 1) / parts)[0];
        if (T.kind === 'sphere' && !level) put(ballArc(T, p0, p1, c, normal, sw / parts, `${name}.${q}`));
        else put(arcPiece(tool, { p0, p1, c: flatCentre, sweep: sweep / parts }, top, `${name}.${q}`));
      }
      return;
    }
    if (level && T.kind !== 'sphere' && T.a >= rho - 1e-9) {
      // the floor reaches the arc's centre: the turn is a filled sector, plus the tool at both ends
      for (let q = 0; q < parts; q++) {
        const p0 = q ? path(q / parts)[0] : m.a, p1 = q === parts - 1 ? m.b : path((q + 1) / parts)[0];
        put(sector(T, p0, p1, flatCentre, sweep / parts, top, `${name}.${q}`));
      }
      put(uprightTool(T, m.a, top, `${name}.from`));
      put(uprightTool(T, m.b, top, `${name}.to`));
      return;
    }
    fitted(path);
  });
  if (!out.length) refuse('empty');
  return out;
}

/** A level arc no wider than the floor: the sector from the arc's centre out to the tool's far side. */
function sector(T, p0, p1, cc, sweep, top, tag) {
  const S = shell(), { a, c, R } = T, H = top - p0[2], O = [cc[0], cc[1], p0[2]];
  const rv = sub(p0, O), rho = len(rv), sg = Math.sign(sweep), ang = Math.abs(sweep);
  const x = norm(rv), y = mul(cross(Z, x), sg), axis = mul(Z, sg), rad = (t) => add(mul(x, Math.cos(t)), mul(y, Math.sin(t)));
  const circle = (r, z) => arcC(at(O, [z, Z]), x, y, r, 0, ang);
  const ends = [0, ang].map((t) => {
    const r = rad(t);
    return {
      floor: lineC(O, at(O, [rho + a, r])), top: lineC(at(O, [H, Z]), at(O, [rho + R, r], [H, Z])), axis: lineC(O, at(O, [H, Z])),
      wall: lineC(at(O, [rho + R, r], [c, Z]), at(O, [rho + R, r], [H, Z])),
      corner: c > 0 ? arcC(at(O, [rho + a, r], [c, Z]), r, Z, c, -PI / 2, 0) : null,
    };
  });
  const midR = rad(ang / 2);
  S.face(`${tag}.wall`, cyl(O, axis, rho + R, x), 1, midR, [ends[0].wall, circle(rho + R, H), ends[1].wall, circle(rho + R, c)]);
  if (c > 0) S.face(`${tag}.round`, tor(at(O, [c, Z]), axis, rho + a, c, mul(midR, -1)), 1, add(midR, mul(Z, -1)), [ends[0].corner, circle(rho + a, 0), ends[1].corner, circle(rho + R, c)]);
  planeFace(S, `${tag}.bottom`, O, mul(Z, -1), [ends[0].floor, circle(rho + a, 0), ends[1].floor]);
  planeFace(S, `${tag}.lid`, at(O, [H, Z]), Z, [ends[0].top, circle(rho + R, H), ends[1].top]);
  ends.forEach((e, i) => {
    const t = i ? ang : 0, n = mul(add(mul(x, -Math.sin(t)), mul(y, Math.cos(t))), i ? 1 : -1);
    planeFace(S, `${tag}.end:${i}`, O, n, [e.floor, e.corner, e.wall, e.top, e.axis].filter(Boolean));
  });
  return S.topo();
}
