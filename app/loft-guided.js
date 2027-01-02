/* SPDX-License-Identifier: Apache-2.0 */
/**
 * loft-guided.js — a loft that follows guide curves and leaves its ends square or tangent (DOM-free; our own construction).
 *
 * The sections arrive as the exact loft gets them: per section a closed ring of 3-D pieces (lines, arcs), the same number in each.
 * Every piece becomes one side face: a skin through that piece of each section (cc-nurbs loftEnds when an end has a condition).
 * The lines where neighboring faces meet run along the corners; a guide curve takes over one of them. A face with a guided edge is
 *   S(u, v) = B(u, v) + (1 − u) δ0(v) + u δ1(v)
 * where B is the skin and δ is how far the guide is from the skin's own edge. The faces and the two flat caps share their edges exactly.
 *
 *   loftGuided(N, { sections: [[curve]], guides: [{ name, f(t), breaks }], start, end, names: [section name], name, tol })
 *     curve = { kind: 'line', a, b } | { kind: 'arc', c, x, y, r, t0, t1 } | { kind: 'circle', c, x, y, r }
 *     start / end = null | { kind: 'square' | 'tangent' | 'curvature' | 'G3', strength, dir(point, sectionTangent) → unit vector (either sense),
 *       curvature also: bend(point, sectionTangent, d1) → second derivative, face(point) → [{ n, bend(d) }] for the measure
 *       G3 (MW.1748) also: bend3(point, sectionTangent, d1, d2) → third derivative, and rate(d) in face(point) }
 *     closed (MW.1662): the last section joins the first; no caps, no end conditions, guides must be closed curves
 *   → { topo, pieces: [index of the piece of the sections each face came from], dev (largest distance guide ↔ edge),
 *       ends: { start?, end? : { angle (degrees), dk (1/mm), level, dk3 (1/mm², G3 only) } } measured on the faces, for a curvature or
 *       G3 end; level = 'G3' | 'G2' | 'G1' | 'G0': what the end reached (G3 is only said where it was asked for) }
 *     through (MW.1775): per section null | { n: the normal of its plane, strength }: the loft crosses it square (loft-through.js)
 * Throws LoftRefuse(code, vars): gap {guide, section, gap} · corner {guide} · crossed {guide, other} · order {guide} ·
 *   leave {guide, section, angle} · flat {section}.
 */
import * as V from './vec.js';
import { solve as solveRows } from './nurbs/vec.js';
import { LoftRefuse } from './loft-refuse.js';
import { throughRows, checkThrough } from './loft-through.js';   // MW.1775

export { LoftRefuse };
const refuse = (code, vars) => { throw new LoftRefuse(code, vars); };

const lerp = (a, b, u) => V.add(a, V.mul(V.sub(b, a), u));

/** A section's pieces as cc-nurbs curves; a lone circle is cut into four arcs (a face closed on itself would have a seam). */
export function piecesOf(N, ring) {
  const C = N.curve;
  if (ring.length === 1 && ring[0].kind === 'circle') {
    const g = ring[0];
    return [0, 1, 2, 3].map((k) => C.arc(g.c, g.x, g.y, g.r, (k * Math.PI) / 2, ((k + 1) * Math.PI) / 2));
  }
  if (ring.length === 1 && ring[0].closed && ring[0].deg !== undefined) {   // MW.1716: a lone closed spline, in four pieces like a circle
    const g = ring[0], [lo, hi] = C.domain(g);
    return [0, 1, 2, 3].map((k) => C.segment(g, lo + ((hi - lo) * k) / 4, lo + ((hi - lo) * (k + 1)) / 4));
  }
  return ring.map((g) => (g.deg !== undefined ? g : g.kind === 'line' ? C.polyline([g.a, g.b]) : C.arc(g.c, g.x, g.y, g.r, g.kind === 'circle' ? 0 : g.t0, g.kind === 'circle' ? 2 * Math.PI : g.t1)));
}
const dom = (N, c) => N.curve.domain(c);
const endsOf = (N, c) => { const [a, b] = dom(N, c); return [N.curve.point(c, a), N.curve.point(c, b)]; };

/** Where guide g passes closest to the ring: { d, s (guide parameter), piece, u (piece parameter), point }. */
export function meet(N, ring, g) {
  const near = (s) => {
    const p = g.f(s);
    let best = null;
    ring.forEach((c, i) => {
      const hit = N.curve.closestParam(c, p), d = V.len(V.sub(p, hit.point));
      if (!best || d < best.d) best = { d, s, piece: i, u: hit.u, point: hit.point };
    });
    return best;
  };
  const n = 200, coarse = [];
  for (let k = 0; k <= n; k++) coarse.push(near(k / n));
  let best = null;
  for (let k = 0; k <= n; k++) {
    if ((k && coarse[k - 1].d < coarse[k].d) || (k < n && coarse[k + 1].d < coarse[k].d)) continue;
    // golden section between the two neighbors of a low sample
    let a = Math.max(0, (k - 1) / n), b = Math.min(1, (k + 1) / n);
    const R = (Math.sqrt(5) - 1) / 2;
    let x = b - R * (b - a), y = a + R * (b - a), fx = near(x), fy = near(y);
    for (let it = 0; it < 48; it++) {
      if (fx.d < fy.d) { b = y; y = x; fy = fx; x = b - R * (b - a); fx = near(x); } else { a = x; x = y; fx = fy; y = a + R * (b - a); fy = near(y); }
    }
    for (const h of [coarse[k], fx, fy]) if (!best || h.d < best.d) best = h;
  }
  return best;
}

/** Monotone cubic through (x, y); `m0`, `m1`: the slopes wanted at the two ends (kept when given). */
export function monotone(x, y, m0 = null, m1 = null) {
  const n = x.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  if (m0 !== null) m[0] = m0;
  if (m1 !== null) m[n - 1] = m1;
  return (t) => {
    let i = 0;
    while (i < n - 2 && t > x[i + 1]) i++;
    const h = x[i + 1] - x[i], s = (t - x[i]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * y[i] + (s3 - 2 * s2 + s) * h * m[i] + (3 * s2 - 2 * s3) * y[i + 1] + (s3 - s2) * h * m[i + 1];
  };
}

/** MW.1662: round a ring: the monotone cubic through (x, y) whose slope is the same at both ends (x0 and x0 + 1 are one section). */
function monotoneRing(x, y) {
  const n = x.length - 1, a = (y[n] - y[n - 1]) / (x[n] - x[n - 1]), b = (y[1] - y[0]) / (x[1] - x[0]), m = (2 * a * b) / (a + b);
  return monotone(x, y, m, m);
}

/** MW.1662: how far the faces are from the neighbor's surface along an end edge: the angle of the normals and the curvature across.
 *  MW.1748: and how that curvature changes going across (a G3 end), and the level every measured place keeps (limits: continuity.js). */
export function measureEnd(N, faces, v, cond) {
  const S = N.surface, T = N.continuity.TOL, g3 = !!cond.bend3;
  let angle = 0, dk = 0, dk3 = 0, level = g3 ? 3 : 2;
  const off = (a, b) => { const d = V.len(V.sub(a, b)); return { d, rel: d / Math.max(V.len(a), V.len(b), 1e-300) }; };
  for (const s of faces) {
    for (let q = 0; q <= 16; q++) {
      const u = 0.001 + (0.998 * q) / 16, f = S.forms(s, u, v), edge = V.norm(f.Su), across = V.norm(V.cross(f.n, edge));
      const near = cond.face(S.point(s, u, v)).reduce((best, x) => (!best || Math.abs(V.dot(x.n, f.n)) > Math.abs(V.dot(best.n, f.n)) ? x : best), null);
      const turned = (Math.acos(Math.min(1, Math.abs(V.dot(near.n, f.n)))) * 180) / Math.PI;
      const t = V.norm(V.sub(across, V.mul(near.n, V.dot(across, near.n))));
      const k = off(V.mul(f.n, S.normalCurvature(s, u, v, across)), near.bend(t));
      angle = Math.max(angle, turned);
      dk = Math.max(dk, k.d);
      if (g3) {
        const own = N.continuity.normalSection(s, u, v, f.n, across), r = own ? off(V.mul(f.n, own.dk), near.rate(t)) : { d: Infinity, rel: Infinity };
        dk3 = Math.max(dk3, r.d);
        if (!(r.d <= T.g3abs || r.rel <= T.g3)) level = Math.min(level, 2);
      }
      if (!(k.d <= T.g2 || k.rel <= T.g2rel)) level = Math.min(level, 1);
      if (!(turned <= T.g1)) level = 0;
    }
  }
  return { angle, dk, level: 'G' + level, ...(g3 ? { dk3 } : {}) };
}

/**
 * MW.1748: the side face through `secs`. Its end rows are set at a few places along the section; an end that is to take the change of
 * curvature as well is measured between them, and where that misses, the section there is given more control points (its shape stays
 * as it is) and the face is made again, four times at most. The closest one is kept: the sides meet in the same corner lines in all.
 *   make(secs, { start, end }) → the face, both ways 0 to 1;  ends = { start?, end?: { spec (loftends.js), cond } }
 */
export function closeSkin(N, secs, ends, make) {
  const C = N.curve, S = N.surface, specs = { start: ends.start?.spec || null, end: ends.end?.spec || null };
  const first = make(secs, specs), sides = ['start', 'end'].filter((k) => ends[k]?.cond.bend3);
  if (!sides.length) return first;
  const miss = (s) => sides.map((k) => measureEnd(N, [s], k === 'start' ? 0 : 1, ends[k].cond)).reduce((o, m) => ({ level: o.level < m.level ? o.level : m.level, dk3: Math.max(o.dk3, m.dk3) }), { level: 'G3', dk3: 0 });
  let best = { s: first, ...miss(first) }, list = secs;
  for (let round = 0; round < 4 && best.level !== 'G3'; round++) {
    list = list.map((c, i) => {
      if (!sides.includes(i === 0 ? 'start' : i === list.length - 1 ? 'end' : '')) return c;
      const fine = c.deg < 3 ? C.elevate(c, 3 - c.deg) : c, ks = [...new Set(fine.knots)];
      return ks.slice(1).reduce((o, k, j) => C.insertKnot(o, (ks[j] + k) / 2), fine);
    });
    // between the corners the face keeps what it did before as far as that lies in the tangent plane of the face beside it, so that
    // the rows run smoothly from corner to corner; only the heights over that plane are set
    const again = { ...specs };
    for (const k of sides) {
      const { spec, cond } = ends[k], was = (u, j) => S.derivs(first, u, k === 'start' ? 0 : 1, 3)[0][j];
      const flat = (p, d) => { const near = cond.face(p); return near.length === 1 ? V.sub(d, V.mul(near[0].n, V.dot(d, near[0].n))) : null; };
      again[k] = { ...spec,
        at: (p, tan, u) => { const d = flat(p, was(u, 1)); return d ? V.mul(d, 1 / spec.speed) : spec.at(p, tan); },
        bend: (p, tan, d1, u) => V.add(flat(p, was(u, 2)) || [0, 0, 0], spec.bend(p, tan, d1)),
        bend3: (p, tan, d1, d2, u) => V.add(flat(p, was(u, 3)) || [0, 0, 0], spec.bend3(p, tan, d1, d2)) };
    }
    const s = make(list, again), m = miss(s);
    if (m.level > best.level || (m.level === best.level && m.dk3 < best.dk3)) best = { s, ...m };
  }
  return best.s;
}

/** The surface s with B(u, v) + (1 − u) δ0(v) + u δ1(v): v is rewritten as a fine cubic, the u direction stays as it is. */
export function bendSurface(N, s, d0, d1, breaks) {
  const degV = Math.max(3, s.degV), B = N.basis;   // MW.1775: a skin crossing a section square is degree 5
  const [ua, ub] = N.surface.domainU(s), [va, vb] = N.surface.domainV(s);
  // knots: the skin's own (raised to cubic exactly), 24 even spans for the guide, and its joints as creases
  const mult = new Map();
  const put = (k, m) => { if (k <= va + 1e-9 || k >= vb - 1e-9) return; for (const have of mult.keys()) if (Math.abs(have - k) < 1e-7) { mult.set(have, Math.max(mult.get(have), m)); return; } mult.set(k, m); };
  const own = new Map();
  for (const k of s.knotsV) own.set(k, (own.get(k) || 0) + 1);
  for (const [k, m] of own) put(k, Math.min(degV, m + degV - s.degV));
  for (const k of breaks) put(k, degV);
  for (let i = 1; i < 24; i++) { const k = va + ((vb - va) * i) / 24; if (![...mult.keys()].some((h) => Math.abs(h - k) < (vb - va) / 200)) put(k, 1); }
  const W = Array(degV + 1).fill(va);
  for (const k of [...mult.keys()].sort((a, b) => a - b)) for (let i = 0; i < mult.get(k); i++) W.push(k);
  W.push(...Array(degV + 1).fill(vb));
  const n = W.length - degV - 1;
  const greville = Array.from({ length: n }, (_, i) => { let g = 0; for (let k = 1; k <= degV; k++) g += W[i + k]; return g / degV; });
  const A = greville.map((g) => {
    const span = B.findSpan(n - 1, degV, g, W), Nf = B.basisFuns(span, g, degV, W), row = new Array(n).fill(0);
    Nf.forEach((x, j) => { row[span - degV + j] = x; });
    return row;
  });
  const solve = (values) => { const out = solveRows(A, values); if (!out) refuse('solve'); return out; };
  const column = (cvs) => solve(greville.map((g) => N.curve.point({ deg: s.degV, knots: s.knotsV, cvs, w: null }, g)));
  const cols = s.cvs.map(column);
  const D0 = solve(greville.map(d0)), D1 = solve(greville.map(d1));
  const nu = cols.length, U = s.knotsU, p = s.degU;
  const cvs = cols.map((col, i) => {
    let xi = 0;
    for (let k = 1; k <= p; k++) xi += U[i + k];
    xi = (xi / p - ua) / (ub - ua);
    xi = Math.min(1, Math.max(0, nu === 1 ? 0 : xi));
    return col.map((q, k) => V.add(q, V.add(V.mul(D0[k], 1 - xi), V.mul(D1[k], xi))));
  });
  return { degU: s.degU, degV, knotsU: s.knotsU.slice(), knotsV: W, cvs, w: null };
}

/**
 * The solid as the exact engines read it ('krn.smlib' / plain topology): every face is its own B-spline skin and every edge is
 * the skin's own edge curve, so nothing is fitted or sewn by nearness. Faces share their corner lines; the two ends are planes.
 *   u runs round the section, v from the first section to the last.
 */
/** MW.1662: a ring: no caps. Each skin is cut in two along the way so no face or edge closes on itself; the joint at the first
 *  section is an inner edge. */
function ringTopology(N, skins, name) {
  const S = N.surface, m = skins.length;
  const vertices = [], edges = [];
  const edge = (curve, a, b) => {
    const [t0, t1] = dom(N, curve);
    const c = { kind: 'nurbs', degree: curve.deg, knots: curve.knots.slice(), cps: curve.cvs.flatMap((p) => [p[0], p[1], p[2]]) };
    if (curve.w) c.w = curve.w.slice();
    edges.push({ c, t: [t0, t1], v: [a, b] });
    return edges.length;
  };
  const halves = skins.map((s) => { const [a, b] = S.domainV(s); return S.split(s, 'v', (a + b) / 2); });
  const low = halves.map(([a]) => vertices.push(S.point(a, 0, S.domainV(a)[0])) - 1), mid = halves.map(([, b]) => vertices.push(S.point(b, 0, S.domainV(b)[0])) - 1);
  const first = halves.map(([a], i) => edge(S.edgeCurve(a, 'v0'), low[i], low[(i + 1) % m]));
  const half = halves.map(([, b], i) => edge(S.edgeCurve(b, 'v0'), mid[i], mid[(i + 1) % m]));
  const riseA = halves.map(([a], i) => edge(S.edgeCurve(a, 'u0'), low[i], mid[i]));
  const riseB = halves.map(([, b], i) => edge(S.edgeCurve(b, 'u0'), mid[i], low[i]));
  const face = (s, label, loop) => {
    const rec = { kind: 'nurbs', du: s.degU, dv: s.degV, nu: s.cvs.length, nv: s.cvs[0].length, ku: s.knotsU.slice(), kv: s.knotsV.slice(), cps: s.cvs.flatMap((row) => row.flatMap((p) => [p[0], p[1], p[2]])) };
    if (s.w) rec.w = s.w.flatMap((row) => row.slice());
    return { name: label, s: rec, out: 1, loops: [loop] };
  };
  const out = [];
  halves.forEach(([a, b], i) => {
    const j = (i + 1) % m;
    out.push(face(a, `${name}.side:${i}`, [first[i], riseA[j], -half[i], -riseA[i]]));
    out.push(face(b, `${name}.back:${i}`, [half[i], riseB[j], -first[i], -riseB[i]]));
  });
  return { vertices, edges, faces: out };
}

function topology(N, faces, name, names, turn = null) {
  const S = N.surface, m = faces.length;
  const vertices = [], edges = [];
  const edge = (curve, a, b) => {
    const [t0, t1] = dom(N, curve);
    const c = { kind: 'nurbs', degree: curve.deg, knots: curve.knots.slice(), cps: curve.cvs.flatMap((p) => [p[0], p[1], p[2]]) };
    if (curve.w) c.w = curve.w.slice();
    edges.push({ c, t: [t0, t1], v: [a, b] });
    return edges.length;   // + 1 already: a loop names an edge by ±(index + 1)
  };
  const low = faces.map((s) => vertices.push(S.point(s, 0, 0)) - 1), high = faces.map((s) => vertices.push(S.point(s, 0, 1)) - 1);
  const bottom = faces.map((s, i) => edge(S.edgeCurve(s, 'v0'), low[i], low[(i + 1) % m]));
  const top = faces.map((s, i) => edge(S.edgeCurve(s, 'v1'), high[i], high[(i + 1) % m]));
  const rise = faces.map((s, i) => edge(S.edgeCurve(s, 'u0'), low[i], high[i]));
  // which way round the sections run, seen from the last section: that says whether a skin's own normal points out
  const ring = (curves) => curves.flatMap((c) => { const [a, b] = dom(N, c); return Array.from({ length: 16 }, (_, k) => N.curve.point(c, a + ((b - a) * k) / 16)); });
  const areaOf = (pts) => {
    const o = V.mul(pts.reduce((t, p) => V.add(t, p), [0, 0, 0]), 1 / pts.length);
    let n = [0, 0, 0];
    for (let i = 0; i < pts.length; i++) n = V.add(n, V.cross(V.sub(pts[i], o), V.sub(pts[(i + 1) % pts.length], o)));
    return { o, n };
  };
  const ends = ['v0', 'v1'].map((e, k) => {
    const pts = ring(faces.map((s) => S.edgeCurve(s, e))), A = areaOf(pts);
    if (!(V.len(A.n) > 0)) refuse('flat', { section: names[k] });
    const n = V.norm(A.n), size = Math.max(...pts.map((p) => V.len(V.sub(p, A.o))));
    if (pts.some((p) => Math.abs(V.dot(V.sub(p, A.o), n)) > 1e-7 * size + 1e-7)) refuse('flat', { section: names[k] });
    return { o: A.o, n, x: V.norm(V.sub(pts[0], A.o)) };
  });
  const along = V.sub(ends[1].o, ends[0].o);
  // across the middle of the loft the section turns the same way as at the start, unless the start faces sideways to the way it goes
  const lead = V.dot(ends[0].n, along) !== 0 ? ends[0] : ends[1];
  const ccw = turn ?? V.dot(lead.n, along) > 0;   // along a centerline the loops already turn about the way it goes
  const flip = (loop) => loop.map((c) => -c).reverse();
  const out = faces.map((s, i) => {
    const loop = [bottom[i], rise[(i + 1) % m], -top[i], -rise[i]];
    const rec = { kind: 'nurbs', du: s.degU, dv: s.degV, nu: s.cvs.length, nv: s.cvs[0].length, ku: s.knotsU.slice(), kv: s.knotsV.slice(), cps: s.cvs.flatMap((row) => row.flatMap((p) => [p[0], p[1], p[2]])) };
    if (s.w) rec.w = s.w.flatMap((row) => row.slice());
    return { name: `${name}.side:${i}`, s: rec, out: ccw ? 1 : -1, loops: [ccw ? loop : flip(loop)] };
  });
  const flat = (e, n) => ({ kind: 'plane', o: e.o, x: e.x, y: V.cross(n, e.x), n });
  // the start cap looks back against the loft, the end cap on along it
  const n0 = V.mul(ends[0].n, ccw ? -1 : 1), n1 = V.mul(ends[1].n, ccw ? 1 : -1);
  const first = ccw ? flip(bottom) : bottom.slice(), lastLoop = ccw ? top.slice() : flip(top);
  out.push({ name: `${name}.start`, s: flat(ends[0], n0), out: 1, loops: [first] });
  out.push({ name: `${name}.end`, s: flat(ends[1], n1), out: 1, loops: [lastLoop] });
  return { vertices, edges, faces: out };
}

/**
 * Where every guide meets every section, and the sections cut there, so that each guide runs along one corner of the side faces.
 * `apex`: null, or the guides' parameter at the point the loft closes to (one per guide), which their order must reach too.
 *   → { rings (cut), met, cornerGuide: Map corner → guide, from: [piece of the sections each face came from], total }
 */
export function splitAtGuides(N, rings, guides, { tol, sectionName, apex = null, closed = false }) {
  const C = N.curve, ns = rings.length, m = rings[0].length;
  // ---- where every guide meets every section
  const met = guides.map((g) => rings.map((ring, k) => {
    const h = meet(N, ring, g);
    if (!(h.d <= tol)) refuse('gap', { guide: g.name, section: sectionName(k), gap: +h.d.toFixed(3) });
    return h;
  }));
  const where = guides.map((g, j) => {
    const place = met[j].map((h, k) => {
      const [p0, p1] = endsOf(N, rings[k][h.piece]), [a, b] = dom(N, rings[k][h.piece]);
      if (V.len(V.sub(h.point, p0)) <= tol) return { corner: h.piece };
      if (V.len(V.sub(h.point, p1)) <= tol) return { corner: (h.piece + 1) % m };
      return { piece: h.piece, t: (h.u - a) / (b - a) };
    });
    const first = place[0], same = (p) => (first.corner !== undefined ? p.corner === first.corner : p.piece === first.piece);
    if (!place.every(same)) refuse('corner', { guide: g.name });
    const s = met[j].map((h) => h.s);
    if (apex) s.push(apex[j]);
    if (closed) {   // MW.1662: round a closed guide once, one way or the other
      const round = (sign) => { const out = [s[0]]; for (let k = 1; k <= s.length; k++) out.push(out[k - 1] + sign * ((((sign * (s[k % s.length] - s[k - 1])) % 1) + 1) % 1)); return out; };
      const un = [1, -1].map(round).find((r) => Math.abs(Math.abs(r[s.length] - r[0]) - 1) < 1e-6 && r.every((x, k) => !k || Math.abs(x - r[k - 1]) > 1e-9));
      if (!un) refuse('order', { guide: g.name });
      return { first, place, un };
    }
    const up = s[s.length - 1] > s[0];
    for (let k = 1; k < s.length; k++) if (!(up ? s[k] > s[k - 1] + 1e-9 : s[k] < s[k - 1] - 1e-9)) refuse('order', { guide: g.name });
    return { first, place };
  });

  // ---- cut the pieces where a guide meets the middle of one, and give every guide its corner
  const cuts = Array.from({ length: m }, (_, i) => where.map((w, j) => ({ w, j })).filter(({ w }) => w.first.piece === i).sort((a, b) => a.w.place[0].t - b.w.place[0].t));
  const split = rings.map((ring, k) => ring.map((c, i) => {
    const [a, b] = dom(N, c);
    let rest = c, prev = 0;
    const out = [];
    for (const { w, j } of cuts[i]) {
      const t = w.place[k].t;
      if (!(t > prev + 1e-9)) refuse('crossed', { guide: guides[j].name, other: sectionName(k) });
      prev = t;
      const [left, right] = C.split(rest, a + (b - a) * t);
      out.push(left);
      rest = right;
    }
    out.push(rest);
    return out;
  }));
  const cornerGuide = new Map(), from = [];
  let at = 0;
  const firstOf = [];
  for (let i = 0; i < m; i++) {
    firstOf[i] = at;
    cuts[i].forEach(({ j }, q) => cornerGuide.set(at + q + 1, j));
    for (let q = 0; q <= cuts[i].length; q++) from.push(i);
    at += cuts[i].length + 1;
  }
  const total = at;
  where.forEach((w, j) => {
    if (w.first.corner === undefined) return;
    const J = firstOf[w.first.corner] % total;
    if (cornerGuide.has(J)) refuse('crossed', { guide: guides[j].name, other: guides[cornerGuide.get(J)].name });
    cornerGuide.set(J, j);
  });
  return { rings: split.map((r) => r.flat()), met, cornerGuide, from, total, un: where.map((w) => w.un) };
}

/** How far an end reaches, in chords. A curvature end also sets the next row of control points from its speed, so it is given
 *  three quarters of the speed of a tangent end: the two then reach alike at one Strength, and Strength 2 does not fold back. A G3
 *  end sets the row after that too (MW.1748): three fifths. */
export const reachOf = (cond) => (cond.strength ?? 1) * (cond.bend3 ? 0.6 : cond.bend ? 0.75 : 1);

// `along` (MW.1519, loft-center.js): the sections follow a centerline, which brings the parameters and builds the side faces.
export function loftGuided(N, { sections, guides = [], start = null, end = null, names = [], name = 'loft', tol = 0.01, along = null, closed = false, ruled = false, through = null }) {
  const C = N.curve, ns = sections.length, last = ns - 1;
  if (closed) {
    start = end = null;   // a ring has no ends
    for (const g of guides) if (!(V.len(V.sub(g.f(0), g.f(1))) <= tol)) refuse('open', { guide: g.name });
  }
  let rings = sections.map((r) => piecesOf(N, r));
  const m = rings[0].length;
  if (rings.some((r) => r.length !== m)) refuse('sides', { counts: rings.map((r) => r.length).join(', ') });
  const sectionName = (k) => names[k] || String(k + 1);

  const split = splitAtGuides(N, rings, guides, { tol, sectionName, closed });
  const { met, cornerGuide, from, total } = split;
  rings = split.rings;

  // ---- the loft parameters and the speed the ends leave at are the sections' own, so neighboring faces agree
  const mids = rings.map((ring) => {
    let sum = [0, 0, 0], len = 0;
    for (const c of ring) {
      const [a, b] = dom(N, c);
      for (let q = 0; q < 16; q++) {
        const p = C.point(c, a + ((b - a) * q) / 16), r = C.point(c, a + ((b - a) * (q + 1)) / 16), l = V.len(V.sub(r, p));
        sum = V.add(sum, V.mul(lerp(p, r, 0.5), l));
        len += l;
      }
    }
    return V.mul(sum, 1 / len);
  });
  const t = [0];
  for (let k = 1; k < ns; k++) t.push(t[k - 1] + Math.max(V.len(V.sub(mids[k], mids[k - 1])), 1e-9));
  if (closed) t.push(t[last] + Math.max(V.len(V.sub(mids[0], mids[last])), 1e-9));   // round to the first again
  for (let k = 1; k < t.length; k++) t[k] /= t[t.length - 1] || 1;
  t[t.length - 1] = 1;
  if (along) t.splice(0, ns, ...along.t);
  // an end condition is a derivative: two sections then need a cubic. A curvature end without guides gets degree 5 when there is
  // room (two sections), one smooth span. A ring is degree 5 (cubic with guides, which are added to cubic columns); ruled is 1.
  const curved = !!(start?.bend || end?.bend);
  // MW.1775: derivative rows at the sections the loft crosses square (along a centerline they are built by loft-center.js)
  const rows = through && !along ? throughRows(through, mids, t, { closed, names: names }) : [];
  const degree = closed ? (ruled ? 1 : guides.length ? 3 : 5) : curved && ns === 2 && !guides.length ? 5 : start || end ? 3 : Math.min(3, last);
  const inner = rows.length ? rows.map(({ i, v }) => ({ i, v })) : null;
  const endSpec = (cond, k, other) => {
    if (!cond) return null;
    const along = k === 0 ? V.sub(mids[other], mids[k]) : V.sub(mids[k], mids[other]);
    const speed = (reachOf(cond) * V.len(V.sub(mids[other], mids[k]))) / Math.abs(t[k] - t[other]);
    const dir = (p, tan) => { const d = V.norm(cond.dir(p, tan, k)); return V.dot(d, along) < 0 ? V.mul(d, -1) : d; };
    return { kind: 'field', speed, at: dir, ...(cond.bend ? { bend: (p, tan, d1) => cond.bend(p, tan, d1, k) } : {}), ...(cond.bend3 ? { bend3: cond.bend3 } : {}) };
  };
  const sa = endSpec(start, 0, 1), sb = endSpec(end, last, last - 1);
  const skins = [];
  for (let i = 0; i < total; i++) {
    let secs = rings.map((r) => r[i]);
    // a guided face is added to pole by pole, which needs a plain (not rational) skin
    const guided = cornerGuide.has(i) || cornerGuide.has((i + 1) % total);
    if (guided) secs = secs.map((c) => {
      if (!c.w) return c;
      const [a, b] = dom(N, c);
      return N.fit.interpolate(Array.from({ length: 33 }, (_, q) => C.point(c, a + ((b - a) * q) / 32)), 3);
    });
    if (along) { skins.push(N.surface.reparam(along.skin(i, secs), [0, 1], [0, 1])); continue; }
    const make = (list, { start: a, end: b }) => N.surface.reparam((a || b ? N.loftends.loftEnds(list, { start: a, end: b, degree, params: t.slice(), inner }) : N.construct.loft(list, { degree, params: t.slice(), closed, inner })).surface, [0, 1], [0, 1]);
    // a guided face is bent afterwards, so it is not made again here
    skins.push(guided ? make(secs, { start: sa, end: sb }) : closeSkin(N, secs, { start: sa && { spec: sa, cond: start }, end: sb && { spec: sb, cond: end } }, make));
  }

  // ---- bend the faces along the guides
  let dev = 0;
  const bent = new Map();
  for (const [J, j] of cornerGuide) {
    const g = guides[j], edge = N.surface.edgeCurve(skins[J], 'u0'), s = closed ? split.un[j] : met[j].map((h) => h.s), up = s[s.length - 1] > s[0];
    const gp = (x) => g.f(closed ? ((x % 1) + 1) % 1 : Math.min(1, Math.max(0, x)));
    const slope = (x) => { const h = 1e-6, a = Math.max(0, x - h), b = Math.min(1, x + h); return V.mul(V.sub(gp(b), gp(a)), 1 / (b - a)); };
    const ends = [null, null];
    [[sa, 0, 0], [sb, last, 1]].forEach(([spec, k, e]) => {
      if (!spec) return;
      const want = V.norm(C.derivs(edge, k === 0 ? 0 : 1, 1)[1]), gd = slope(s[k]), l = V.len(gd);
      const angle = (Math.acos(Math.min(1, Math.abs(V.dot(want, gd)) / l)) * 180) / Math.PI;
      if (!(angle <= 0.5)) refuse('leave', { guide: g.name, section: sectionName(k), angle: +angle.toFixed(1) });
      ends[e] = (up ? 1 : -1) * (V.len(C.derivs(edge, k === 0 ? 0 : 1, 1)[1]) / l);
    });
    const r = along ? along.guide(g, s) : closed ? monotoneRing(t, s) : monotone(t, s, ends[0], ends[1]);
    const delta = (v) => V.sub(gp(r(v)), C.point(edge, v));
    // the guide's joints between the end sections become creases of the face
    const inv = (x) => { let a = 0, b = 1; for (let it = 0; it < 60; it++) { const c = (a + b) / 2; if ((r(c) < x) === up) a = c; else b = c; } return a; };
    const lo = Math.min(s[0], s[s.length - 1]), hi = Math.max(s[0], s[s.length - 1]);
    const joints = closed ? (g.breaks || []).flatMap((x) => [x - 1, x, x + 1]) : g.breaks || [];
    bent.set(J, { delta, breaks: joints.filter((x) => x > lo + 1e-6 && x < hi - 1e-6).map(inv), r, j });
  }
  const zero = () => [0, 0, 0];
  const faces = skins.map((s, i) => {
    const a = bent.get(i), b = bent.get((i + 1) % total);
    return a || b ? bendSurface(N, s, a ? a.delta : zero, b ? b.delta : zero, [...(a ? a.breaks : []), ...(b ? b.breaks : [])]) : s;
  });
  for (const [J, b] of bent) {
    const edge = N.surface.edgeCurve(faces[J], 'u0'), g = guides[b.j];
    for (let q = 0; q <= 64; q++) { const x = b.r(q / 64); dev = Math.max(dev, V.len(V.sub(g.f(closed ? ((x % 1) + 1) % 1 : Math.min(1, Math.max(0, x))), C.point(edge, q / 64)))); }
  }
  // MW.1775: measured on the finished faces (a guide adds to them afterwards)
  const marks = rows.length ? rows.map(({ i, n }) => ({ v: t[i], n, name: sectionName(i) })) : along?.marks || [];
  const cross = checkThrough(N, faces, marks, { guides: guides.map((g) => g.name) });
  if (closed) return { topo: ringTopology(N, faces, name), pieces: from, dev, ends: {}, ...(cross ? { cross } : {}) };
  const measured = {};
  for (const [side, cond, v] of [['start', start, 0], ['end', end, 1]]) if (cond?.face) measured[side] = measureEnd(N, faces, v, cond);
  return { topo: topology(N, faces, name, [sectionName(0), sectionName(last)], along ? true : null), pieces: from, dev, ends: measured, ...(cross ? { cross } : {}) };
}
