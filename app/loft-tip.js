/* SPDX-License-Identifier: Apache-2.0 */
/**
 * loft-tip.js — a loft that ends in a point (DOM-free; our own construction). The faces are plain exact topology (vertices, edges,
 * faces) as the engines read it; nothing is fitted or sewn by nearness.
 *
 * Straight sides: every edge of the neighboring outline runs to the point: a flat triangle for a line, a cone for a circle or an arc
 * whose axis goes through the point, and a ruled face (the edge's curve shrunk onto the point) otherwise.
 *   tipOnRing(N, ring, apex, name)       one outline and the point: the whole solid
 *   tipOnSolid(N, topo, cap, apex, name) a loft already made through the other outlines: its flat end `cap` is replaced by the tip
 * Smooth sides through two or more outlines:
 *   tipSkin(N, rings, apex, { name, start, names })  one skin per side through every outline, ending at the point (a sharp tip)
 * With guide curves (1 to 16) through every outline and ending at the point (MW.1518):
 *   tipGuided(N, rings, apex, guides, { name, start, names, section, tol })  the skin of tipSkin, cut at the guides and bent to
 *     them (loft-guided.js) → { topo, pieces, dev }. Throws LoftRefuse: many · short · gap · corner · crossed · order · leave.
 *
 * A ring is a closed list of { kind: 'line', a, b } | { kind: 'arc', c, x, y, r, t0, t1 } | { kind: 'circle', c, x, y, r }, running
 * counter-clockwise seen from the point. Side faces are named '<name>.side:<n>', n = the place of the edge in the ring.
 */
import { throughRows, checkThrough } from './loft-through.js';   // MW.1775
import * as V from './vec.js';
import { LoftRefuse, piecesOf, meet, monotone, bendSurface, splitAtGuides, measureEnd, reachOf, closeSkin } from './loft-guided.js';

export class TipRefuse extends Error { constructor(code, vars = {}) { super('loft tip: ' + code); this.code = code; this.vars = vars; } }
const refuse = (code, vars) => { throw new TipRefuse(code, vars); };
const TAU = 2 * Math.PI;

/** Is `p` on the axis of the circle (c, x, y)? */
const onAxis = (p, c, x, y, r) => { const n = V.norm(V.cross(x, y)), d = V.sub(p, c); return V.len(V.sub(d, V.mul(n, V.dot(d, n)))) <= 1e-9 * Math.max(1, r); };

const nurbsOfEdge = (N, e) => {
  if (e.c.kind === 'circle') { if (Math.abs(e.c.a - e.c.b) > 1e-9 * e.c.a) refuse('curve'); return N.curve.arc(e.c.c, e.c.x, e.c.y, e.c.a, e.t[0], e.t[1]); }
  if (e.c.kind !== 'nurbs') refuse('curve');
  const cvs = [];
  for (let i = 0; i < e.c.cps.length; i += 3) cvs.push(e.c.cps.slice(i, i + 3));
  return { deg: e.c.degree, knots: e.c.knots.slice(), cvs, w: e.c.w ? e.c.w.slice() : null };
};
const nurbsFace = (s) => {
  const rec = { kind: 'nurbs', du: s.degU, dv: s.degV, nu: s.cvs.length, nv: s.cvs[0].length, ku: s.knotsU.slice(), kv: s.knotsV.slice(), cps: s.cvs.flatMap((row) => row.flatMap((p) => [p[0], p[1], p[2]])) };
  if (s.w) rec.w = s.w.flatMap((row) => row.slice());
  return rec;
};
const nurbsEdge = (N, curve, v) => {
  const [t0, t1] = N.curve.domain(curve);
  const c = { kind: 'nurbs', degree: curve.deg, knots: curve.knots.slice(), cps: curve.cvs.flatMap((p) => [p[0], p[1], p[2]]) };
  if (curve.w) c.w = curve.w.slice();
  return { c, t: [t0, t1], v };
};
const lineEdge = (vertices, a, b) => { const d = V.sub(vertices[b], vertices[a]), l = V.len(d); return { c: { kind: 'line', p: vertices[a], d: V.mul(d, 1 / l) }, t: [0, l], v: [a, b] }; };

/**
 * The faces from the co-edges `loop` (signed edge numbers, index + 1, running counter-clockwise seen from the point) to `apex`.
 * `vertices` and `edges` are added to; `nameOf(k)` names the k-th face.
 */
function cone(N, { vertices, edges }, loop, apex, nameOf) {
  const faces = [], rises = new Map();
  let at = -1;
  const rise = (v) => {
    if (!rises.has(v)) { if (at < 0) at = vertices.push(apex.slice()) - 1; rises.set(v, edges.push(lineEdge(vertices, v, at))); }
    return rises.get(v);
  };
  loop.forEach((ce, k) => {
    const e = edges[Math.abs(ce) - 1], sense = ce > 0 ? 1 : -1, from = ce > 0 ? e.v[0] : e.v[1], to = ce > 0 ? e.v[1] : e.v[0];
    const closed = from === to, c = e.c;
    if (c.kind === 'circle' && Math.abs(c.a - c.b) <= 1e-9 * c.a && onAxis(apex, c.c, c.x, c.y, c.a)) {
      const h = V.len(V.sub(apex, c.c)), z = V.norm(V.sub(c.c, apex));
      const s = { kind: 'cone', o: apex.slice(), x: c.x, y: V.cross(z, c.x), z, a: Math.atan2(c.a, h) };
      faces.push({ name: nameOf(k), s, out: 1, loops: [closed ? [ce] : [ce, rise(to), -rise(from)]] });
      return;
    }
    if (c.kind === 'line') {
      const a = vertices[from], b = vertices[to], x = V.norm(V.sub(b, a)), n = V.norm(V.cross(x, V.sub(apex, a)));
      faces.push({ name: nameOf(k), s: { kind: 'plane', o: a.slice(), x, y: V.cross(n, x), n }, out: 1, loops: [[ce, rise(to), -rise(from)]] });
      return;
    }
    // the edge's curve shrunk onto the point, with the curve's own weights: exact for an arc about any axis
    const cv = nurbsOfEdge(N, e);
    const s = { degU: cv.deg, degV: 1, knotsU: cv.knots.slice(), knotsV: [0, 0, 1, 1], cvs: cv.cvs.map((p) => [p, apex]), w: cv.w ? cv.w.map((w) => [w, w]) : null };
    faces.push({ name: nameOf(k), s: nurbsFace(s), out: sense, loops: [[ce, rise(to), -rise(from)]] });
  });
  return faces;
}

/** A ring's vertices and edges; a lone circle stays one closed edge when `whole`, else it is cut into four arcs. */
function ringEdges(N, ring, whole) {
  const vertices = [], edges = [], loop = [], from = [];
  if (ring.length === 1 && ring[0].kind === 'circle' && whole) {
    const g = ring[0];
    vertices.push(V.add(g.c, V.mul(g.x, g.r)));
    loop.push(edges.push({ c: { kind: 'circle', c: g.c, x: g.x, y: g.y, a: g.r, b: g.r }, t: [0, TAU], v: [0, 0] }));
    return { vertices, edges, loop, from: [0] };
  }
  const parts = [];
  ring.forEach((g, i) => {
    if (g.kind === 'circle') for (let k = 0; k < 4; k++) parts.push({ g: { ...g, kind: 'arc', t0: (k * TAU) / 4, t1: ((k + 1) * TAU) / 4 }, i });
    else parts.push({ g, i });
  });
  const start = ({ g }) => (g.kind === 'line' ? g.a : V.add(g.c, V.add(V.mul(g.x, g.r * Math.cos(g.t0)), V.mul(g.y, g.r * Math.sin(g.t0)))));
  parts.forEach((p) => vertices.push(start(p)));
  parts.forEach((p, k) => {
    const j = (k + 1) % parts.length, g = p.g;
    loop.push(edges.push(g.kind === 'line' ? lineEdge(vertices, k, j) : { c: { kind: 'circle', c: g.c, x: g.x, y: g.y, a: g.r, b: g.r }, t: [g.t0, g.t1], v: [k, j] }));
    from.push(p.i);
  });
  return { vertices, edges, loop, from };
}

/** The flat face on the closed boundary `pts`, looking away from `apex`. */
function flatBase(pts, apex, name, loop, section) {
  const o = V.mul(pts.reduce((t, p) => V.add(t, p), [0, 0, 0]), 1 / pts.length);
  let n = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) n = V.add(n, V.cross(V.sub(pts[i], o), V.sub(pts[(i + 1) % pts.length], o)));
  if (!(V.len(n) > 0)) refuse('flat', { section });
  n = V.norm(n);
  const size = Math.max(...pts.map((p) => V.len(V.sub(p, o))));
  if (pts.some((p) => Math.abs(V.dot(V.sub(p, o), n)) > 1e-7 * size + 1e-7)) refuse('flat', { section });
  if (V.dot(n, V.sub(apex, o)) > 0) n = V.mul(n, -1);
  const x = V.norm(V.sub(pts[0], o));
  return { name, s: { kind: 'plane', o, x, y: V.cross(n, x), n }, out: 1, loops: [loop] };
}
const samples = (N, ring) => ring.flatMap((g) => {
  if (g.kind === 'line') return [g.a, V.mul(V.add(g.a, g.b), 0.5)];
  const [t0, t1] = g.kind === 'circle' ? [0, TAU] : [g.t0, g.t1];
  return Array.from({ length: 16 }, (_, k) => { const a = t0 + ((t1 - t0) * k) / 16; return V.add(g.c, V.add(V.mul(g.x, g.r * Math.cos(a)), V.mul(g.y, g.r * Math.sin(a)))); });
});

export function tipOnRing(N, ring, apex, { name = 'loft', section = '' } = {}) {
  const g = ring[0], whole = ring.length === 1 && g.kind === 'circle' && onAxis(apex, g.c, g.x, g.y, g.r);
  const r = ringEdges(N, ring, whole);
  const base = flatBase(samples(N, ring), apex, `${name}.start`, r.loop.slice().reverse().map((e) => -e), section);
  const sides = cone(N, r, r.loop, apex, (k) => `${name}.side:${r.from[k]}`);
  return { vertices: r.vertices, edges: r.edges, faces: [...sides, base] };
}

/**
 * `topo`: the loft through the other outlines; `cap`: the name of its end face that faces the point. `segmentOf(point)` says which
 * edge of the neighboring outline a point lies on.
 */
export function tipOnSolid(N, topo, cap, apex, { name = 'loft', segmentOf }) {
  const end = topo.faces.find((f) => f.name === cap);
  if (!end || end.loops.length !== 1) refuse('cap');
  const out = { vertices: topo.vertices.map((p) => p.slice()), edges: topo.edges.map(({ c, t, v }) => ({ c, t: t.slice(), v: v.slice() })) };
  const mid = (ce) => {
    const e = out.edges[Math.abs(ce) - 1], t = (e.t[0] + e.t[1]) / 2;
    if (e.c.kind === 'line') return V.add(e.c.p, V.mul(e.c.d, t));
    if (e.c.kind === 'circle') return V.add(e.c.c, V.add(V.mul(e.c.x, e.c.a * Math.cos(t)), V.mul(e.c.y, e.c.b * Math.sin(t))));
    const cv = nurbsOfEdge(N, e), [a, b] = N.curve.domain(cv);
    return N.curve.point(cv, (a + b) / 2);
  };
  const loop = end.loops[0], sides = cone(N, out, loop, apex, (k) => `${name}.side:${segmentOf(mid(loop[k]))}`);
  return { ...out, faces: [...topo.faces.filter((f) => f !== end), ...sides] };
}

/** A section's edges as cc-nurbs curves (a lone circle in four arcs). */
function curvesOf(N, ring) {
  const C = N.curve;
  if (ring.length === 1 && ring[0].kind === 'circle') { const g = ring[0]; return [0, 1, 2, 3].map((k) => C.arc(g.c, g.x, g.y, g.r, (k * TAU) / 4, ((k + 1) * TAU) / 4)); }
  return ring.map((g) => (g.kind === 'line' ? C.polyline([g.a, g.b]) : C.arc(g.c, g.x, g.y, g.r, g.kind === 'circle' ? 0 : g.t0, g.kind === 'circle' ? TAU : g.t1)));
}

/** `rings` in order towards the point; `start`: null or an end condition on the first one (loftends.js). */
export function tipSkin(N, rings, apex, { name = 'loft', start = null, section = '', through = null, names = [] } = {}) {
  const C = N.curve, pieces = rings.map((r) => curvesOf(N, r)), m = pieces[0].length;
  if (pieces.some((p) => p.length !== m)) refuse('sides', { counts: pieces.map((p) => p.length).join(', ') });
  const mids = rings.map((r) => { const pts = samples(N, r); return V.mul(pts.reduce((t, p) => V.add(t, p), [0, 0, 0]), 1 / pts.length); });
  mids.push(apex);
  const last = mids.length - 1, t = [0];
  for (let k = 1; k <= last; k++) t.push(t[k - 1] + Math.max(V.len(V.sub(mids[k], mids[k - 1])), 1e-9));
  for (let k = 1; k <= last; k++) t[k] /= t[last] || 1;
  t[last] = 1;
  // MW.1775: every drawn section but the far one is inner (the point follows the last)
  const rows = through ? throughRows(through, mids, t, { to: rings.length - 1, names }) : [];
  const inner = rows.length ? rows.map(({ i, v }) => ({ i, v })) : null;
  const degree = start ? 3 : Math.min(3, last);
  let spec = null;
  if (start) {
    const along = V.sub(mids[1], mids[0]), speed = (reachOf(start) * V.len(along)) / t[1];
    spec = { kind: 'field', speed, at: (p, tan) => { const d = V.norm(start.dir(p, tan, 0)); return V.dot(d, along) < 0 ? V.mul(d, -1) : d; }, ...(start.bend ? { bend: (p, tan, d1) => start.bend(p, tan, d1, 0) } : {}), ...(start.bend3 ? { bend3: start.bend3 } : {}) };
  }
  const skins = Array.from({ length: m }, (_, i) => {
    const secs = pieces.map((p) => p[i]), like = secs[secs.length - 1];
    secs.push({ deg: like.deg, knots: like.knots.slice(), cvs: like.cvs.map(() => apex.slice()), w: like.w ? like.w.slice() : null });
    const make = (list, { start: a }) => N.surface.reparam((a ? N.loftends.loftEnds(list, { start: a, end: null, degree, params: t.slice(), inner }) : N.construct.loft(list, { degree, params: t.slice(), inner })).surface, [0, 1], [0, 1]);
    return closeSkin(N, secs, { start: spec && { spec, cond: start } }, make);
  });
  checkThrough(N, skins, rows.map(({ i, n }) => ({ v: t[i], n, name: names[i] })));
  const vertices = skins.map((s) => N.surface.point(s, 0, 0)), top = vertices.push(apex.slice()) - 1;
  const edges = [];
  const bottom = skins.map((s, i) => edges.push(nurbsEdge(N, N.surface.edgeCurve(s, 'v0'), [i, (i + 1) % m])));
  const rise = skins.map((s, i) => edges.push(nurbsEdge(N, N.surface.edgeCurve(s, 'u0'), [i, top])));
  const faces = skins.map((s, i) => ({ name: `${name}.side:${i}`, s: nurbsFace(s), out: 1, loops: [[bottom[i], rise[(i + 1) % m], -rise[i]]] }));
  const pts = skins.flatMap((s) => { const e = N.surface.edgeCurve(s, 'v0'), [a, b] = C.domain(e); return Array.from({ length: 16 }, (_, k) => C.point(e, a + ((b - a) * k) / 16)); });
  faces.push(flatBase(pts, apex, `${name}.start`, bottom.slice().reverse().map((e) => -e), section));
  return { vertices, edges, faces, ...(start?.face ? { ends: { start: measureEnd(N, skins, 0, start) } } : {}) };
}

export const TIP_GUIDES = 16;
/**
 * A curve that runs through the point (two guides drawn joined in one sketch are read as one chain) is two guides meeting there.
 * → [{ f, breaks, of: index of the curve, part: 0 | 1 | null }]
 */
export function splitAtPoint(curves, apex, tol = 0.01) {
  return curves.flatMap((c, of) => {
    const d = (s) => V.len(V.sub(c.f(s), apex)), whole = [{ f: c.f, breaks: c.breaks || [], of, part: null }];
    if (c.closed || d(0) <= tol || d(1) <= tol) return whole;
    let at = 0;
    for (let k = 1; k <= 400; k++) if (d(k / 400) < d(at)) at = k / 400;
    for (const b of c.breaks || []) if (d(b) < d(at)) at = b;
    let lo = Math.max(0, at - 1 / 400), hi = Math.min(1, at + 1 / 400);
    for (let it = 0; it < 60; it++) { const x = lo + (hi - lo) / 3, y = hi - (hi - lo) / 3; if (d(x) < d(y)) hi = y; else lo = x; }
    if (d((lo + hi) / 2) < d(at)) at = (lo + hi) / 2;
    if (!(d(at) <= tol && at > 0 && at < 1)) return whole;
    const half = (a, b, part) => ({ f: (t) => c.f(a + (b - a) * t), breaks: (c.breaks || []).filter((x) => x > a + 1e-6 && x < b - 1e-6).map((x) => (x - a) / (b - a)), of, part });
    return [half(0, at, 0), half(at, 1, 1)];
  });
}
const lrefuse = (code, vars) => { throw new LoftRefuse(code, vars); };

/** The shortest distance between the segments p1-p2 and q1-q2. */
function segDist(p1, p2, q1, q2) {
  const d1 = V.sub(p2, p1), d2 = V.sub(q2, q1), r = V.sub(p1, q1), a = V.dot(d1, d1), e = V.dot(d2, d2), f = V.dot(d2, r);
  const clamp = (x) => Math.min(1, Math.max(0, x));
  let s = 0, t = 0;
  if (a > 0 && e > 0) {
    const c = V.dot(d1, r), b = V.dot(d1, d2), den = a * e - b * b;
    s = den > 1e-14 * a * e ? clamp((b * f - c * e) / den) : 0;
    t = (b * s + f) / e;
    if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
  } else if (a > 0) s = clamp(-V.dot(d1, r) / a);
  else if (e > 0) t = clamp(f / e);
  return V.len(V.sub(V.add(p1, V.mul(d1, s)), V.add(q1, V.mul(d2, t))));
}

/** Two guides must not meet anywhere but at the point (the last twentieth of each, where they run into it, is left out). */
function guidesApart(guides, spans, apex, tol) {
  const SEG = 128;
  const lines = guides.map((g, j) => {
    const [a, b] = spans[j], pts = Array.from({ length: SEG + 1 }, (_, k) => g.f(Math.min(1, Math.max(0, a + ((b - a) * k) / SEG))));
    let len = 0;
    for (let k = 0; k < SEG; k++) len += V.len(V.sub(pts[k + 1], pts[k]));
    const near = len / 20, segs = [];
    for (let k = 0; k < SEG; k++) if (V.len(V.sub(V.mul(V.add(pts[k], pts[k + 1]), 0.5), apex)) > near) segs.push([pts[k], pts[k + 1]]);
    const lo = [0, 1, 2].map((i) => Math.min(...segs.flat().map((p) => p[i])) - tol), hi = [0, 1, 2].map((i) => Math.max(...segs.flat().map((p) => p[i])) + tol);
    return { segs, lo, hi };
  });
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const A = lines[i], B = lines[j];
    if ([0, 1, 2].some((k) => A.lo[k] > B.hi[k] || B.lo[k] > A.hi[k])) continue;
    for (const [p, q] of A.segs) {
      const mid = V.mul(V.add(p, q), 0.5), half = V.len(V.sub(q, p)) / 2;
      for (const [u, w] of B.segs) {
        if (V.len(V.sub(mid, V.mul(V.add(u, w), 0.5))) > half + V.len(V.sub(w, u)) / 2 + tol) continue;
        if (segDist(p, q, u, w) <= tol) lrefuse('crossed', { guide: guides[i].name, other: guides[j].name });
      }
    }
  }
}

/**
 * Sections that are all lone circles have no corners of their own: each is cut at the guides (one guide: at the guide and
 * opposite it), so that every side face runs from one guide, or the far side's straight line, to the next.
 */
function circleSplit(N, rings, guides, apexS, tol, sectionName) {
  const C = N.curve, met = guides.map(() => []);
  let order = null;
  const angles = rings.map((ring, k) => {
    const g = ring[0], quarters = piecesOf(N, ring);
    const at = guides.map((gd, j) => {
      const h = meet(N, quarters, gd);
      if (!(h.d <= tol)) lrefuse('gap', { guide: gd.name, section: sectionName(k), gap: +h.d.toFixed(3) });
      met[j][k] = h;
      const d = V.sub(h.point, g.c);
      return { j, a: (Math.atan2(V.dot(d, g.y), V.dot(d, g.x)) + TAU) % TAU };
    });
    // counted round from the first guide
    const a0 = at[0].a;
    at.forEach((x) => { x.a = (x.a - a0 + TAU) % TAU; if ((TAU - x.a) * g.r <= tol) x.a = 0; });
    const sorted = at.slice().sort((p, q) => p.a - q.a);
    for (let i = 1; i < sorted.length; i++) if ((sorted[i].a - sorted[i - 1].a) * g.r <= tol) lrefuse('crossed', { guide: guides[sorted[i].j].name, other: guides[sorted[i - 1].j].name });
    const seq = sorted.map((x) => x.j);
    if (order && seq.some((j, i) => j !== order[i])) lrefuse('corner', { guide: guides[seq.find((j, i) => j !== order[i])].name });
    order = seq;
    const cut = sorted.map((x) => x.a + a0);
    if (cut.length === 1) cut.push(a0 + Math.PI);
    return cut;
  });
  guides.forEach((gd, j) => {
    const s = [...met[j].map((h) => h.s), apexS[j]], up = s[s.length - 1] > s[0];
    for (let k = 1; k < s.length; k++) if (!(up ? s[k] > s[k - 1] + 1e-9 : s[k] < s[k - 1] - 1e-9)) lrefuse('order', { guide: gd.name });
  });
  const pieces = rings.map((ring, k) => {
    const g = ring[0], cut = angles[k];
    return cut.map((t0, i) => {
      const t1 = i + 1 < cut.length ? cut[i + 1] : cut[0] + TAU, n = Math.max(32, Math.ceil(((t1 - t0) / TAU) * 128));
      return C.arc(g.c, g.x, g.y, g.r, t0, t1).w ? N.fit.interpolate(Array.from({ length: n + 1 }, (_, q) => { const t = t0 + ((t1 - t0) * q) / n; return V.add(g.c, V.add(V.mul(g.x, g.r * Math.cos(t)), V.mul(g.y, g.r * Math.sin(t)))); }), 3) : C.arc(g.c, g.x, g.y, g.r, t0, t1);
    });
  });
  const cornerGuide = new Map(order.map((j, J) => [J, j]));
  return { rings: pieces, met, cornerGuide, from: pieces[0].map(() => 0), total: pieces[0].length };
}

export function tipGuided(N, rings, apex, guides, { name = 'loft', start = null, names = [], section = '', tol = 0.01, through = null } = {}) {
  const C = N.curve, sectionName = (k) => names[k] || String(k + 1);
  if (guides.length > TIP_GUIDES) lrefuse('many', { n: guides.length });
  // every guide ends at the point
  const apexS = guides.map((g) => {
    const d0 = V.len(V.sub(g.f(0), apex)), d1 = V.len(V.sub(g.f(1), apex));
    if (!(Math.min(d0, d1) <= tol)) lrefuse('short', { guide: g.name, gap: +Math.min(d0, d1).toFixed(3) });
    return d0 <= d1 ? 0 : 1;
  });
  let split;
  if (rings.every((r) => r.length === 1 && r[0].kind === 'circle')) split = circleSplit(N, rings, guides, apexS, tol, sectionName);
  else {
    const pieces = rings.map((r) => piecesOf(N, r));
    if (pieces.some((p) => p.length !== pieces[0].length)) refuse('sides', { counts: pieces.map((p) => p.length).join(', ') });
    split = splitAtGuides(N, pieces, guides, { tol, sectionName, apex: apexS });
  }
  const { met, cornerGuide, from, total } = split, ns = rings.length;
  guidesApart(guides, apexS.map((a, j) => [met[j][0].s, a]), apex, tol);

  const mids = rings.map((r) => { const pts = samples(N, r); return V.mul(pts.reduce((t, p) => V.add(t, p), [0, 0, 0]), 1 / pts.length); });
  mids.push(apex);
  const t = [0];
  for (let k = 1; k <= ns; k++) t.push(t[k - 1] + Math.max(V.len(V.sub(mids[k], mids[k - 1])), 1e-9));
  for (let k = 1; k <= ns; k++) t[k] /= t[ns] || 1;
  t[ns] = 1;
  const rows = through ? throughRows(through, mids, t, { to: ns - 1, names }) : [];
  const inner = rows.length ? rows.map(({ i, v }) => ({ i, v })) : null;
  const degree = start ? 3 : Math.min(3, ns);
  let spec = null;
  if (start) {
    const along = V.sub(mids[1], mids[0]), speed = (reachOf(start) * V.len(along)) / t[1];
    spec = { kind: 'field', speed, at: (p, tan) => { const d = V.norm(start.dir(p, tan, 0)); return V.dot(d, along) < 0 ? V.mul(d, -1) : d; }, ...(start.bend ? { bend: (p, tan, d1) => start.bend(p, tan, d1, 0) } : {}), ...(start.bend3 ? { bend3: start.bend3 } : {}) };
  }
  const skins = Array.from({ length: total }, (_, i) => {
    let secs = split.rings.map((r) => r[i]);
    // a guided face is added to pole by pole, which needs a plain (not rational) skin
    if (cornerGuide.has(i) || cornerGuide.has((i + 1) % total)) secs = secs.map((c) => {
      if (!c.w) return c;
      const [a, b] = C.domain(c);
      return N.fit.interpolate(Array.from({ length: 33 }, (_, q) => C.point(c, a + ((b - a) * q) / 32)), 3);
    });
    const like = secs[secs.length - 1];
    secs = [...secs, { deg: like.deg, knots: like.knots.slice(), cvs: like.cvs.map(() => apex.slice()), w: like.w ? like.w.slice() : null }];
    const r = spec ? N.loftends.loftEnds(secs, { start: spec, end: null, degree, params: t.slice(), inner }) : N.construct.loft(secs, { degree, params: t.slice(), inner });
    return N.surface.reparam(r.surface, [0, 1], [0, 1]);
  });

  // ---- what each guided corner is moved by: nothing at any outline or at the point, the guide between them
  const bent = new Map(), breaks = [];
  for (const [J, j] of cornerGuide) {
    const g = guides[j], edge = N.surface.edgeCurve(skins[J], 'u0'), s = [...met[j].map((h) => h.s), apexS[j]], up = s[ns] > s[0];
    const gp = (x) => g.f(Math.min(1, Math.max(0, x)));
    let m0 = null;
    if (spec) {
      const d = C.derivs(edge, 0, 1)[1], h = 1e-6, a = Math.max(0, s[0] - h), b = Math.min(1, s[0] + h), gd = V.mul(V.sub(gp(b), gp(a)), 1 / (b - a)), l = V.len(gd);
      const angle = (Math.acos(Math.min(1, Math.abs(V.dot(V.norm(d), gd)) / l)) * 180) / Math.PI;
      if (!(angle <= 0.5)) lrefuse('leave', { guide: g.name, section: sectionName(0), angle: +angle.toFixed(1) });
      m0 = (up ? 1 : -1) * Math.min(V.len(d) / l, (2.8 * Math.abs(s[1] - s[0])) / t[1]);
    }
    const r = monotone(t, s, m0);
    const miss = s.map((x, k) => V.sub(gp(x), k === ns ? apex : C.point(edge, t[k])));
    const rest = (v) => { let k = 0; while (k < ns - 1 && v > t[k + 1]) k++; const u = (v - t[k]) / (t[k + 1] - t[k]); return V.add(V.mul(miss[k], 1 - u), V.mul(miss[k + 1], u)); };
    const delta = (v) => V.sub(V.sub(gp(r(v)), C.point(edge, v)), rest(v));
    const inv = (x) => { let a = 0, b = 1; for (let it = 0; it < 60; it++) { const c = (a + b) / 2; if ((r(c) < x) === up) a = c; else b = c; } return a; };
    const lo = Math.min(s[0], s[ns]), hi = Math.max(s[0], s[ns]);
    for (const x of g.breaks || []) if (x > lo + 1e-6 && x < hi - 1e-6) breaks.push(inv(x));
    bent.set(J, { delta, r, j });
  }
  const zero = () => [0, 0, 0];
  const surfaces = skins.map((skin, i) => {
    const a = bent.get(i), b = bent.get((i + 1) % total);
    if (!a && !b) return skin;
    const out = bendSurface(N, skin, a ? a.delta : zero, b ? b.delta : zero, breaks);
    out.cvs = out.cvs.map((col) => [...col.slice(0, -1), apex.slice()]);   // the last row is the point itself
    return out;
  });
  let dev = 0;
  for (const [J, b] of bent) {
    const edge = N.surface.edgeCurve(surfaces[J], 'u0');
    for (let q = 0; q <= 64; q++) dev = Math.max(dev, V.len(V.sub(guides[b.j].f(Math.min(1, Math.max(0, b.r(q / 64)))), C.point(edge, q / 64))));
  }

  checkThrough(N, surfaces, rows.map(({ i, n }) => ({ v: t[i], n, name: sectionName(i) })), { guides: guides.map((g) => g.name) });
  const vertices = surfaces.map((s) => N.surface.point(s, 0, 0)), top = vertices.push(apex.slice()) - 1;
  const edges = [];
  const bottom = surfaces.map((s, i) => edges.push(nurbsEdge(N, N.surface.edgeCurve(s, 'v0'), [i, (i + 1) % total])));
  const rise = surfaces.map((s, i) => edges.push(nurbsEdge(N, N.surface.edgeCurve(s, 'u0'), [i, top])));
  const faces = surfaces.map((s, i) => ({ name: `${name}.side:${i}`, s: nurbsFace(s), out: 1, loops: [[bottom[i], rise[(i + 1) % total], -rise[i]]] }));
  const pts = surfaces.flatMap((s) => { const e = N.surface.edgeCurve(s, 'v0'), [a, b] = C.domain(e); return Array.from({ length: 16 }, (_, k) => C.point(e, a + ((b - a) * k) / 16)); });
  faces.push(flatBase(pts, apex, `${name}.start`, bottom.slice().reverse().map((e) => -e), section));
  return { topo: { vertices, edges, faces }, pieces: from, dev, ...(start?.face ? { ends: { start: measureEnd(N, surfaces, 0, start) } } : {}) };
}
