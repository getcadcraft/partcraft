/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-merge.js — 0.16 MW.1497: Merge regions, the union of closed outlines of a sketch. DOM-free.
 *
 *   mergeRegions(sk, { ids = null, locked = new Set() })   → { made: [curve ids], removed, dropped, holes, outlines, merged, skipped }
 *   throws when a curve that would be cut or removed is in `locked`, when the outlines branch or there is nothing to merge.
 *
 * Only lines, arcs and circles that are not construction curves, and they stay lines and arcs: the curves are cut where they
 * cross or touch, the pieces that have the union on exactly one side are kept and the rest go. An outline that lies wholly
 * inside another without crossing it is a hole of that one (as Extrude reads it) and stays a hole where nothing else covers it.
 */
import * as S from './sketch.js';
import * as ED from './sketch-edit.js';
import { t as tr } from './i18n.js';

const TAU = 2 * Math.PI;
const MAX_EDGES = 4000;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const norm = (a) => ((a % TAU) + TAU) % TAU;
const err = (key, p) => new Error(tr(key, p));

// ---------------------------------------------------------------- edges: a line, or a counter-clockwise arc (a circle: the whole turn)

function edgeOf(sk, e) {
  if (e.type === 'line') return { id: e.id, type: 'line', a: S.pointXY(sk, e.p1), b: S.pointXY(sk, e.p2) };
  if (e.type === 'circle') { const c = S.pointXY(sk, e.c); return { id: e.id, type: 'arc', full: true, c, r: e.r, a0: 0, sweep: TAU }; }
  const { c, r, a0, sweep } = S.arcAngles(sk, e);
  return { id: e.id, type: 'arc', c, r, a0, sweep, a: S.pointXY(sk, e.s), b: S.pointXY(sk, e.e) };
}
const at = (g, u) => (g.type === 'line' ? [g.a[0] + (g.b[0] - g.a[0]) * u, g.a[1] + (g.b[1] - g.a[1]) * u]
  : [g.c[0] + g.r * Math.cos(g.a0 + g.sweep * u), g.c[1] + g.r * Math.sin(g.a0 + g.sweep * u)]);
const lenOf = (g) => (g.type === 'line' ? dist(g.a, g.b) : g.r * g.sweep);

/** Where p sits along the edge, 0..1, or null when p is farther than tol from it. */
function param(g, p, tol) {
  if (g.type === 'line') {
    const dx = g.b[0] - g.a[0], dy = g.b[1] - g.a[1], l2 = dx * dx + dy * dy;
    if (!l2) return null;
    const u = ((p[0] - g.a[0]) * dx + (p[1] - g.a[1]) * dy) / l2, v = Math.max(0, Math.min(1, u));
    return dist(p, at(g, v)) <= tol ? v : null;
  }
  if (Math.abs(dist(p, g.c) - g.r) > tol) return null;
  let d = norm(Math.atan2(p[1] - g.c[1], p[0] - g.c[0]) - g.a0);
  const eps = tol / Math.max(g.r, tol);
  if (d > TAU - eps) d -= TAU;
  if (!g.full && d > g.sweep + eps) return null;
  return Math.max(0, Math.min(1, d / g.sweep));
}

/** The points where the carriers of two edges meet (a line or a circle each), to be checked against both edges. */
function carrierMeets(g, h, tol) {
  if (g.type === 'line' && h.type === 'line') {
    const d1 = [g.b[0] - g.a[0], g.b[1] - g.a[1]], d2 = [h.b[0] - h.a[0], h.b[1] - h.a[1]];
    const den = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(den) <= 1e-12 * Math.hypot(...d1) * Math.hypot(...d2)) return [];
    const t = ((h.a[0] - g.a[0]) * d2[1] - (h.a[1] - g.a[1]) * d2[0]) / den;
    return [[g.a[0] + d1[0] * t, g.a[1] + d1[1] * t]];
  }
  if (g.type === 'line' || h.type === 'line') {
    const l = g.type === 'line' ? g : h, c = l === g ? h : g;
    const dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], n = Math.hypot(dx, dy), u = [dx / n, dy / n];
    const s = (c.c[0] - l.a[0]) * u[0] + (c.c[1] - l.a[1]) * u[1];
    const foot = [l.a[0] + u[0] * s, l.a[1] + u[1] * s], d = dist(foot, c.c);
    if (d > c.r + tol) return [];
    const w = Math.sqrt(Math.max(0, c.r * c.r - d * d));
    return w <= tol ? [foot] : [[foot[0] - u[0] * w, foot[1] - u[1] * w], [foot[0] + u[0] * w, foot[1] + u[1] * w]];
  }
  const d = dist(g.c, h.c);
  if (d <= tol || d > g.r + h.r + tol || d < Math.abs(g.r - h.r) - tol) return [];
  const x = (g.r * g.r - h.r * h.r + d * d) / (2 * d), y = Math.sqrt(Math.max(0, g.r * g.r - x * x));
  const u = [(h.c[0] - g.c[0]) / d, (h.c[1] - g.c[1]) / d], m = [g.c[0] + u[0] * x, g.c[1] + u[1] * x];
  return y <= tol ? [m] : [[m[0] - u[1] * y, m[1] + u[0] * y], [m[0] + u[1] * y, m[1] - u[0] * y]];
}

/** Cut marks for both edges: crossings, touchings, and the ends of one lying on the other (shared stretches). */
function cutBoth(g, h, tol, cutsG, cutsH) {
  const pts = carrierMeets(g, h, tol);
  for (const q of [g, h]) if (!q.full) pts.push(at(q, 0), at(q, 1));
  let touched = false;
  for (const p of pts) {
    const u = param(g, p, tol), v = param(h, p, tol);
    if (u === null || v === null) continue;
    touched = true;
    cutsG.push({ u, p }); cutsH.push({ u: v, p });
  }
  return touched;
}

// ---------------------------------------------------------------- inside a set of edges (exact: lines and arcs)

/** Edges as pieces that only go up or only go down, so a level ray crosses each at most once. */
function monotone(g) {
  if (g.type === 'line') return [g];
  const cuts = [0, 1];
  for (const a of [Math.PI / 2, 3 * Math.PI / 2]) { const d = norm(a - g.a0); if (d > 0 && d < g.sweep) cuts.push(d / g.sweep); }
  cuts.sort((p, q) => p - q);
  const out = [];
  for (let i = 1; i < cuts.length; i++) {
    const p = at(g, cuts[i - 1]), q = at(g, cuts[i]), mid = at(g, (cuts[i - 1] + cuts[i]) / 2);
    out.push({ type: 'side', c: g.c, r: g.r, y0: p[1], y1: q[1], side: mid[0] >= g.c[0] ? 1 : -1 });
  }
  return out;
}

function inside(mono, q) {
  // the level ray is lifted a hair, so it never runs exactly through a join of two pieces (their ends differ in the last bits)
  const p = [q[0], q[1] + 1.37e-9 * (1 + Math.abs(q[1]))];
  let n = false;
  for (const m of mono) {
    const y0 = m.type === 'line' ? m.a[1] : m.y0, y1 = m.type === 'line' ? m.b[1] : m.y1;
    if ((y0 > p[1]) === (y1 > p[1])) continue;
    const x = m.type === 'line' ? m.a[0] + (m.b[0] - m.a[0]) * (p[1] - y0) / (y1 - y0)
      : m.c[0] + m.side * Math.sqrt(Math.max(0, m.r * m.r - (p[1] - m.c[1]) ** 2));
    if (x > p[0]) n = !n;
  }
  return n;
}

// ---------------------------------------------------------------- outlines

/** Closed outlines among `curves` (a circle is one); open chains are counted. Throws where three or more ends meet. */
function outlinesOf(sk, curves, tol) {
  const loops = [], segs = [];
  for (const e of curves) {
    if (e.type === 'circle') loops.push([e.id]);
    else segs.push({ e, ends: S.endsOf(e).map((p) => S.pointXY(sk, p)) });
  }
  const nodes = [];
  const nodeOf = (p) => { for (const n of nodes) if (dist(n.p, p) <= tol) return n; const n = { p, ends: [] }; nodes.push(n); return n; };
  for (const s of segs) { s.n = s.ends.map(nodeOf); s.n.forEach((n, i) => n.ends.push({ s, i, pid: S.endsOf(s.e)[i] })); }
  // where more than two ends meet at one place (two outlines side by side), the Coincident relations say which belong together
  for (const n of [...nodes]) {
    if (n.ends.length <= 2) continue;
    const ids = new Set(n.ends.map((q) => q.pid)), up = new Map();
    const find = (x) => { while (up.has(x)) x = up.get(x); return x; };
    for (const c of sk.constraints) if (c.type === 'coincident' && c.refs.length === 2 && c.refs.every((r) => ids.has(r))) { const a = find(c.refs[0]), b = find(c.refs[1]); if (a !== b) up.set(a, b); }
    const groups = new Map();
    for (const q of n.ends) { const k = find(q.pid); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(q); }
    if ([...groups.values()].some((l) => l.length !== 2)) continue;
    nodes.splice(nodes.indexOf(n), 1);
    for (const l of groups.values()) { const m = { p: n.p, ends: l }; nodes.push(m); for (const q of l) q.s.n[q.i] = m; }
  }
  const done = new Set();
  let open = 0;
  for (const s0 of segs) {
    if (done.has(s0)) continue;
    const comp = [s0], queue = [s0];
    done.add(s0);
    while (queue.length) for (const n of queue.pop().n) for (const { s: q } of n.ends) if (!done.has(q)) { done.add(q); comp.push(q); queue.push(q); }
    const ns = new Set(comp.flatMap((s) => s.n));
    if ([...ns].some((n) => n.ends.length > 2)) throw err('model.sketch_edit.merge_branches');
    if ([...ns].some((n) => n.ends.length === 1)) open++; else loops.push(comp.map((s) => s.e.id));
  }
  return { loops, open };
}

export function mergeRegions(sk, { ids = null, locked = new Set() } = {}) {
  const tol = Math.max(1e-9, 1e-6 * Math.max(1, S.extent(sk)));
  const all = sk.entities.filter((e) => !e.construction && (e.type === 'line' || e.type === 'circle' || e.type === 'arc') && !e.endless);
  let take = all, skipped = 0;
  if (ids?.length) {
    const want = new Set(ED.selectChain(sk, ids));
    take = all.filter((e) => want.has(e.id));
    skipped = [...want].filter((id) => { const e = S.byId(sk, id); return e && e.type !== 'point' && !take.includes(e); }).length;
  } else skipped = sk.entities.filter((e) => !e.construction && ['spline', 'ellipse', 'conic'].includes(e.type)).length;
  if (take.length > MAX_EDGES) throw err('model.sketch_edit.merge_many', { n: MAX_EDGES });
  const { loops, open } = outlinesOf(sk, take, tol * 10);
  skipped += open;
  if (loops.length < 2) throw err('model.sketch_edit.merge_two');

  const edges = [];
  loops.forEach((l, k) => { for (const id of l) edges.push({ ...edgeOf(sk, S.byId(sk, id)), loop: k, cuts: [] }); });
  const touch = loops.map(() => new Set()), share = loops.map(() => new Set());
  for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) {
    const g = edges[i], h = edges[j];
    const ng = g.cuts.length;
    if (!cutBoth(g, h, tol, g.cuts, h.cuts) || g.loop === h.loop) continue;
    touch[g.loop].add(h.loop); touch[h.loop].add(g.loop);
    const marks = g.cuts.slice(ng).map((c) => c.u).sort((a, b) => a - b);
    for (let m = 1; m < marks.length; m++) {
      if ((marks[m] - marks[m - 1]) * lenOf(g) > 10 * tol && param(h, at(g, (marks[m] + marks[m - 1]) / 2), tol) !== null) { share[g.loop].add(h.loop); share[h.loop].add(g.loop); }
    }
  }
  const mono = loops.map((_, k) => edges.filter((g) => g.loop === k).flatMap(monotone));
  const eps = 20 * tol;
  /** Every part of outline k lies inside (or on) outline o, and none runs along it or crosses it. */
  const within = (k, o) => {
    if (share[k].has(o)) return false;
    let strictly = false;
    for (const g of edges) {
      if (g.loop !== k) continue;
      const us = [0, ...g.cuts.map((c) => c.u), 1].sort((a, b) => a - b);
      for (let i = 1; i < us.length; i++) {
        if ((us[i] - us[i - 1]) * lenOf(g) <= 10 * tol) continue;
        for (const f of [0.31, 0.77]) {
          const p = at(g, us[i - 1] + (us[i] - us[i - 1]) * f);
          if (edges.some((h) => h.loop === o && param(h, p, tol) !== null)) continue;
          if (!inside(mono[o], p)) return false;
          strictly = true;
        }
      }
    }
    return strictly;
  };
  const parents = loops.map((_, k) => loops.map((__, o) => o).filter((o) => o !== k && within(k, o)));
  const depth = parents.map((p) => p.length);
  const regions = [];
  loops.forEach((_, k) => {
    if (depth[k] % 2) return;
    regions.push({ outer: k, holes: loops.map((__, o) => o).filter((o) => depth[o] === depth[k] + 1 && parents[o].includes(k)) });
  });
  const covered = (p) => regions.some((r) => inside(mono[r.outer], p) && !r.holes.some((h) => inside(mono[h], p)));

  // the pieces, and which of them stay
  const pieces = [], seen = [];
  for (const g of edges) {
    const cuts = [{ u: 0, p: g.full ? null : at(g, 0) }, ...g.cuts, { u: 1, p: g.full ? null : at(g, 1) }].sort((a, b) => a.u - b.u);
    const marks = [];
    for (const c of cuts) {
      const last = marks[marks.length - 1];
      if (last && (c.u - last.u) * lenOf(g) <= 10 * tol) { if (c.u === 1) last.u = 1; continue; }
      marks.push({ ...c });
    }
    if (g.full) {   // a circle has no ends: its pieces run from mark to mark and round
      const inner = marks.filter((c) => c.p && c.u > 0 && c.u < 1);
      const zero = g.cuts.find((c) => c.u * lenOf(g) <= 10 * tol || (1 - c.u) * lenOf(g) <= 10 * tol);
      if (zero) inner.unshift({ u: 0, p: zero.p });
      marks.length = 0;
      if (inner.length < 2) marks.push({ u: 0 }, { u: 1 });
      else marks.push(...inner, { u: inner[0].u + 1, p: inner[0].p });
    }
    for (let i = 1; i < marks.length; i++) {
      const u0 = marks[i - 1].u, u1 = marks[i].u, mid = at(g, (u0 + u1) / 2);
      const d = g.type === 'line' ? [g.b[0] - g.a[0], g.b[1] - g.a[1]] : [mid[1] - g.c[1], g.c[0] - mid[0]];
      const l = Math.hypot(...d) || 1, n = [-d[1] / l, d[0] / l];
      const keep = covered([mid[0] + n[0] * eps, mid[1] + n[1] * eps]) !== covered([mid[0] - n[0] * eps, mid[1] - n[1] * eps]);
      if (!keep) continue;
      const a = at(g, u0), b = at(g, u1);
      if (seen.some((s) => dist(s.mid, mid) <= 10 * tol && s.type === g.type && (dist(s.a, a) <= 10 * tol && dist(s.b, b) <= 10 * tol || dist(s.a, b) <= 10 * tol && dist(s.b, a) <= 10 * tol))) continue;
      seen.push({ mid, type: g.type, a, b });
      pieces.push({ g, u0, u1, a, b, whole: g.full ? marks.length === 2 : u0 * lenOf(g) <= 10 * tol && (1 - u1) * lenOf(g) <= 10 * tol });
    }
  }

  const byEdge = new Map();
  for (const p of pieces) { let l = byEdge.get(p.g.id); if (!l) byEdge.set(p.g.id, l = []); l.push(p); }
  const changed = edges.filter((g) => { const l = byEdge.get(g.id); return !l || l.length !== 1 || !l[0].whole; });
  if (!changed.length) throw err('model.sketch_edit.merge_apart');
  const held = changed.filter((g) => locked.has(g.id));
  if (held.length) throw Object.assign(err('ui.sketch.doubles.locked', { n: held.length }), { ids: held.map((g) => g.id) });

  const result = rewrite(sk, changed, byEdge, tol);
  return { ...result, holes: regions.reduce((n, r) => n + r.holes.length, 0), outlines: loops.length, skipped };
}

// ---------------------------------------------------------------- writing the pieces into the sketch

/** Drop the relations and dimensions on these curves that no longer hold as the sketch stands; → how many went. */
export function dropBroken(sk, ids) {
  const touched = new Set(ids);
  const points = new Set([...touched].flatMap((id) => S.pointsOf(S.byId(sk, id))));
  const look = sk.constraints.filter((c) => c.refs.some((r) => touched.has(r) || points.has(r)));
  if (!look.length) return 0;
  const want = new Set(look.map((c) => c.id)), off = new Set(), lim = 1e-5 * Math.max(1, S.extent(sk));
  try {
    for (const q of S.equations(sk, [], new Map())) if (want.has(q.cid) && !(Math.abs(q.f()) <= lim)) off.add(q.cid);
  } catch { for (const c of look) off.add(c.id); }
  for (const c of look) if (c.type === 'offsetlink') off.add(c.id);
  const n = sk.constraints.length;
  if (off.size) S.removeConstraints(sk, [...off]);
  return n - sk.constraints.length;
}

function rewrite(sk, changed, byEdge, tol) {
  const gone = changed.filter((g) => !byEdge.get(g.id)).map((g) => g.id);
  const cut = changed.filter((g) => byEdge.get(g.id));
  const oldPoints = new Set();
  for (const g of changed) for (const p of S.pointsOf(S.byId(sk, g.id))) if (p !== S.ORIGIN) oldPoints.add(p);
  // relations and dimensions of the curves that are cut: they are looked at again once the pieces are in place
  const cutIds = new Set(cut.map((g) => g.id));
  const before = sk.constraints.length;
  const made = [], ends = [];
  for (const g of cut) {
    const e = S.byId(sk, g.id);
    const list = byEdge.get(g.id);
    const oldEnds = e.type === 'circle' ? [] : S.endsOf(e).map((p) => ({ p, xy: S.pointXY(sk, p) }));
    const centre = e.type === 'line' ? null : e.c;
    const used = new Set();
    const pointAt = (xy) => {
      const o = oldEnds.find((q) => !used.has(q.p) && dist(q.xy, xy) <= 10 * tol);
      if (o) { used.add(o.p); return o.p; }
      return S.addPoint(sk, xy[0], xy[1], { construction: false });
    };
    list.forEach((pc, i) => {
      let piece;
      if (i === 0) {
        piece = e;
        if (e.type === 'line') { e.p1 = pointAt(pc.a); e.p2 = pointAt(pc.b); } else if (!pc.g.full || !pc.whole) {
          if (e.type === 'circle') { delete e.r; e.type = 'arc'; }
          e.s = pointAt(pc.a); e.e = pointAt(pc.b);
        }
      } else if (e.type === 'line') {
        piece = { id: S.newId(sk, 'line'), type: 'line', p1: pointAt(pc.a), p2: pointAt(pc.b) };
        sk.entities.push(piece);
      } else {
        piece = { id: S.newId(sk, 'arc'), type: 'arc', c: centre, s: pointAt(pc.a), e: pointAt(pc.b) };
        sk.entities.push(piece);
      }
      made.push(piece.id);
      ends.push(piece);
    });
  }
  // old points no curve uses go (with what hung on them)
  const inUse = new Set();
  for (const e of sk.entities) if (e.type !== 'point' && !gone.includes(e.id)) for (const p of S.pointsOf(e)) inUse.add(p);
  if (gone.length) S.removeEntities(sk, gone);
  const dead = [...oldPoints].filter((p) => !inUse.has(p) && S.byId(sk, p));
  if (dead.length) S.removeEntities(sk, dead);
  dropBroken(sk, [...cutIds, ...made]);
  const dropped = before - sk.constraints.length;
  // join the pieces where they meet
  const joins = new Map();
  const same = (a, b) => sk.constraints.some((c) => c.type === 'coincident' && c.refs.includes(a) && c.refs.includes(b));
  const allEnds = [];
  for (const e of sk.entities) if (e.type !== 'point' && !e.construction) for (const p of S.endsOf(e)) allEnds.push({ p, curve: e.id, xy: S.pointXY(sk, p) });
  for (const piece of ends) for (const p of S.endsOf(piece)) {
    const xy = S.pointXY(sk, p);
    const other = allEnds.find((q) => q.curve !== piece.id && q.p !== p && dist(q.xy, xy) <= 10 * tol);
    if (!other) continue;
    const key = [p, other.p].sort().join('|');
    if (!joins.has(key) && !same(p, other.p)) { joins.set(key, true); S.addConstraint(sk, 'coincident', [p, other.p]); }
  }
  return { made, removed: gone.length, cut: cut.length, dropped };
}
