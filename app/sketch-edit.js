/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-edit.js — 0.13 ORS4.23 (session part-13): change sketch geometry that is already there. Pure functions on the sketch
 * model of sketch.js (no DOM); the canvas steps are in sketch-draw-shapes.js beside the ORS4.22 tools.
 *
 *   transform(sk, ids, { move, rotate, scale, about, copy })   move / copy / rotate / scale the selected curves and points
 *   splitAt(sk, id, at)              cut a line or an arc in two where `at` is nearest (the pieces stay joined and in line)
 *   divide(sk, id, n)                n − 1 points evenly along a line, arc or circle, each held on it (Coincident)
 *   selectChain(sk, ids)             the ids plus every curve joined to them end to end (sketch-tools.js chainOf)
 *   profileCheck(sk)                 { loose: [{ id, xy }], branches: [{ xy, n }] }: open ends and places where 3+ ends meet
 *   tieEnds(sk, gap)                 join each loose end to the nearest other loose end within `gap` (Coincident)
 *   missingRelations(sk, opts)       the relations geometry without any (a DXF) seems to want: coincident ends, horizontal and
 *                                    vertical lines, tangent line/arc ends → [{ type, refs }]; addRelations(sk, list) adds them
 *   fitRelation(sk, ids)             the one relation that fits two picked things best (or a line alone: horizontal / vertical)
 *   trimAlong(sk, stroke)            trim every piece a dragged stroke crosses, as one change (strokeCrossings lists them)
 *   addSplinePoint(sk, id, at)       one more fit point on a fit spline, or one more control point (knot insertion) on a control spline
 *   setSplineEnd(sk, id, end, deg)   the end direction (handle) of an open fit spline, or free it
 *
 * Relations that cannot hold after a change are removed and counted (`dropped`), as the other sketch tools do.
 */
import * as S from './sketch.js';
import * as TL from './sketch-tools.js';
import * as SP from './sketch-spline.js';   // ORS4.23: spline points
import { copySketch, pasteSketch } from './clipboard.js';
import { t as tr } from './i18n.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const tolOf = (sk) => 1e-9 * Math.max(1, S.extent(sk));
const err = (key, vars) => new Error(tr('model.sketch_edit.' + key, vars));
const LENGTH_DIMS = new Set(['distance', 'hdistance', 'vdistance', 'radius', 'diameter', 'arclength', 'major', 'minor', 'offset']);

/** The entities a selection moves: its curves, their points, and selected points (never the origin). */
function moving(sk, ids) {
  const set = new Set();
  for (const id of ids) {
    if (id === S.ORIGIN) continue;
    const e = S.byId(sk, id);
    if (!e) continue;
    set.add(e.id);
    if (e.type !== 'point') for (const p of S.pointsOf(e)) if (p !== S.ORIGIN) set.add(p);
  }
  return set;
}

/**
 * Move, rotate (degrees, counter-clockwise) and/or scale the selection about `about` ([x, y]; default the selection's middle).
 * With `copy` the selection is copied first (clipboard.js, relations inside it kept) and the copy is changed.
 * → { made: [ids], dropped }.
 */
export function transform(sk, ids, { move = [0, 0], rotate = 0, scale = 1, about = null, copy = false } = {}) {
  if (!(scale > 0) || !Number.isFinite(scale)) throw err('scale');
  if (![...move, rotate].every(Number.isFinite)) throw err('number');
  let take = moving(sk, ids), outside = 0;
  if (!take.size) throw err('select');
  if (copy) {
    const clip = copySketch(sk, [...take]);
    if (!clip) throw err('select');
    const made = pasteSketch(sk, clip, [0, 0]);
    outside = clip.dropped;   // MW.1758: relations to geometry outside the selection are not copied
    take = moving(sk, made.ids);
  }
  const pts = [...take].map((id) => S.byId(sk, id)).filter((e) => e.type === 'point');
  const c = about || (() => { const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; })();
  const a = rotate * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
  const map = ([x, y]) => { const dx = (x - c[0]) * scale, dy = (y - c[1]) * scale; return [c[0] + dx * co - dy * si + move[0], c[1] + dx * si + dy * co + move[1]]; };
  for (const p of pts) [p.x, p.y] = map([p.x, p.y]);
  for (const id of take) {
    const e = S.byId(sk, id);
    if (e.type === 'circle' || e.type === 'ellipse') e.r *= scale;
    if (e.type === 'spline') { if (e.a0 !== undefined) e.a0 += a; if (e.a1 !== undefined) e.a1 += a; }
  }
  // relations: those reaching outside the selection would pull it back; inside ones change with it
  const quarter = Math.round(rotate / 90), square = Math.abs(rotate / 90 - quarter) < 1e-12;
  const keep = [];
  let dropped = 0;
  for (const k of sk.constraints) {
    const inside = k.refs.filter((r) => take.has(r)).length;
    if (!inside) { keep.push(k); continue; }
    if (inside < k.refs.length || k.type === 'fix') { dropped++; continue; }
    if (rotate && (k.type === 'hdistance' || k.type === 'vdistance')) { dropped++; continue; }   // a level or upright size has no meaning turned
    if (rotate && (k.type === 'horizontal' || k.type === 'vertical')) {
      if (!square) { dropped++; continue; }
      if (quarter % 2) k.type = k.type === 'horizontal' ? 'vertical' : 'horizontal';   // a quarter turn swaps them
    }
    if (scale !== 1 && LENGTH_DIMS.has(k.type) && !k.driven && typeof k.value === 'number') k.value *= scale;
    keep.push(k);
  }
  sk.constraints = keep;
  return { made: [...take].filter((id) => S.byId(sk, id)?.type !== 'point' || ids.includes(id)), dropped, ...(copy ? { outside } : {}) };
}

// ---------------------------------------------------------------- split and divide

const LINE_KEEPS = new Set(['horizontal', 'vertical', 'parallel', 'perpendicular', 'angle', 'collinear', 'coincident', 'tangent', 'symmetric']);

/** Cut a line or an arc in two at the point nearest `at`. → { made: [both ids], point, dropped }. */
export function splitAt(sk, id, at) {
  const e = S.byId(sk, id);
  if (!e || (e.type !== 'line' && e.type !== 'arc')) throw err('split_kind');
  const tol = 1e3 * tolOf(sk);
  let p, piece;
  if (e.type === 'line') {
    const a = S.pointXY(sk, e.p1), b = S.pointXY(sk, e.p2), d = [b[0] - a[0], b[1] - a[1]], l2 = d[0] * d[0] + d[1] * d[1];
    const t = ((at[0] - a[0]) * d[0] + (at[1] - a[1]) * d[1]) / l2;
    p = [a[0] + t * d[0], a[1] + t * d[1]];
    if (!(t > 0 && t < 1) || dist(p, a) <= tol || dist(p, b) <= tol) throw err('split_end');
  } else {
    const { c, r, a0, sweep } = S.arcAngles(sk, e);
    let ang = Math.atan2(at[1] - c[1], at[0] - c[0]) - a0;
    while (ang < 0) ang += 2 * Math.PI;
    if (!(ang > 0 && ang < sweep) || ang * r <= tol || (sweep - ang) * r <= tol) throw err('split_end');
    p = [c[0] + r * Math.cos(a0 + ang), c[1] + r * Math.sin(a0 + ang)];
  }
  let dropped = 0;
  const before = sk.constraints.length;
  sk.constraints = sk.constraints.filter((k) => {
    if (!k.refs.includes(id)) return true;
    if (e.type === 'arc') return ['radius', 'diameter', 'concentric', 'coincident', 'tangent', 'equal'].includes(k.type) && !(k.type === 'coincident' && k.u !== undefined);
    return LINE_KEEPS.has(k.type);
  });
  dropped = before - sk.constraints.length;
  const nA = S.addPoint(sk, ...p), nB = S.addPoint(sk, ...p);
  if (e.type === 'line') {
    const end = e.p2;
    e.p2 = nA;
    piece = { id: 'l' + (sk.seq++), type: 'line', p1: nB, p2: end };
    if (e.construction) piece.construction = true;
    sk.entities.push(piece);
    S.addConstraint(sk, 'coincident', [nA, nB]);
    S.addConstraint(sk, 'parallel', [id, piece.id]);   // with the shared end: in line (Collinear as well would say it twice)
  } else {
    const end = e.e;
    e.e = nA;
    piece = { id: 'a' + (sk.seq++), type: 'arc', c: e.c, s: nB, e: end };
    if (e.construction) piece.construction = true;
    sk.entities.push(piece);
    S.addConstraint(sk, 'coincident', [nA, nB]);
  }
  return { made: [id, piece.id], point: nA, dropped };
}

/** n − 1 points evenly along a line, an arc or a circle (n pieces), each held on it by a Coincident relation. */
export function divide(sk, id, n) {
  const e = S.byId(sk, id);
  if (!Number.isInteger(n) || n < 2 || n > 200) throw err('divide_count');
  if (!e || !['line', 'arc', 'circle'].includes(e.type)) throw err('divide_kind');
  const at = [];
  if (e.type === 'line') {
    const a = S.pointXY(sk, e.p1), b = S.pointXY(sk, e.p2);
    for (let i = 1; i < n; i++) at.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
  } else if (e.type === 'arc') {
    const { c, r, a0, sweep } = S.arcAngles(sk, e);
    for (let i = 1; i < n; i++) at.push([c[0] + r * Math.cos(a0 + sweep * i / n), c[1] + r * Math.sin(a0 + sweep * i / n)]);
  } else {
    const c = S.pointXY(sk, e.c);
    for (let i = 0; i < n; i++) at.push([c[0] + e.r * Math.cos(2 * Math.PI * i / n), c[1] + e.r * Math.sin(2 * Math.PI * i / n)]);
  }
  const made = at.map((q) => { const pid = S.addPoint(sk, ...q); S.addConstraint(sk, 'coincident', [pid, id]); return pid; });
  return { made, dropped: 0 };
}

// ---------------------------------------------------------------- chains, open ends

export function selectChain(sk, ids) {
  const out = new Set(ids);
  for (const id of ids) {
    const e = S.byId(sk, id);
    if (!e || e.type === 'point' || e.origin) continue;
    try { for (const it of TL.chainOf(sk, id).items) out.add(it.id); } catch { /* not a curve with ends */ }
  }
  return [...out];
}

/** The end points of profile curves (not construction), grouped by where they are. */
function endGroups(sk) {
  const tol = 1e3 * tolOf(sk);
  const groups = [];
  for (const e of sk.entities) {
    if (e.type === 'point' || e.construction) continue;
    for (const pid of S.endsOf(e)) {
      const xy = S.pointXY(sk, pid);
      const g = groups.find((q) => dist(q.xy, xy) <= tol);
      if (g) g.ends.push({ pid, curve: e.id }); else groups.push({ xy, ends: [{ pid, curve: e.id }] });
    }
  }
  return groups;
}

/** Open ends (one curve ends there) and branches (three or more). */
export function profileCheck(sk) {
  const groups = endGroups(sk);
  return {
    loose: groups.filter((g) => g.ends.length === 1).map((g) => ({ id: g.ends[0].pid, curve: g.ends[0].curve, xy: g.xy })),
    branches: groups.filter((g) => g.ends.length > 2).map((g) => ({ xy: g.xy, n: g.ends.length, ids: g.ends.map((q) => q.pid) })),
  };
}

/** Pairs of loose ends nearer than `gap`, nearest first, each end used once. */
export function closeGaps(sk, gap) {
  const loose = profileCheck(sk).loose, pairs = [];
  for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) {
    const d = dist(loose[i].xy, loose[j].xy);
    if (d <= gap && loose[i].curve !== loose[j].curve) pairs.push({ a: loose[i].id, b: loose[j].id, d });
  }
  pairs.sort((p, q) => p.d - q.d);
  const used = new Set(), out = [];
  for (const p of pairs) if (!used.has(p.a) && !used.has(p.b)) { used.add(p.a); used.add(p.b); out.push(p); }
  return out;
}

/** Join loose ends within `gap` (Coincident: the solver closes each gap). → { tied, widest }. */
export function tieEnds(sk, gap) {
  if (!(gap > 0)) throw err('gap');
  const pairs = closeGaps(sk, gap);
  for (const p of pairs) S.addConstraint(sk, 'coincident', [p.a, p.b]);
  return { tied: pairs.length, widest: pairs.reduce((m, p) => Math.max(m, p.d), 0), made: [] };
}

// ---------------------------------------------------------------- relations for geometry that came without any

const has = (sk, type, refs) => sk.constraints.some((k) => k.type === type && k.refs.length === refs.length && refs.every((r) => k.refs.includes(r)));

/**
 * What geometry without relations (a DXF, a traced photo) seems to want: ends at the same place → Coincident; lines within
 * `angleTol` degrees of level / upright → Horizontal / Vertical; a line and an arc meeting at an end along the same direction
 * → Tangent. Only what is not already there. → [{ type, refs }].
 */
export function missingRelations(sk, { gap = null, angleTol = 0.5 } = {}) {
  const tol = gap ?? 1e-6 * Math.max(1, S.extent(sk));   // ends this close count as meant to meet
  const out = [];
  const add = (type, refs) => { if (!has(sk, type, refs) && !out.some((o) => o.type === type && refs.every((r) => o.refs.includes(r)))) out.push({ type, refs }); };
  // coincident ends (each group joins to its first end)
  for (const g of endGroupsWithin(sk, tol)) for (const q of g.ends.slice(1)) if (q.pid !== g.ends[0].pid && !coincidentAlready(sk, q.pid, g.ends[0].pid)) add('coincident', [g.ends[0].pid, q.pid]);
  const at = angleTol * Math.PI / 180;
  for (const e of sk.entities) {
    if (e.type !== 'line') continue;
    const a = S.pointXY(sk, e.p1), b = S.pointXY(sk, e.p2), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const off = (target) => { let d = Math.abs(ang - target) % Math.PI; return Math.min(d, Math.PI - d); };
    if (has(sk, 'horizontal', [e.id]) || has(sk, 'vertical', [e.id])) continue;
    if (off(0) <= at) add('horizontal', [e.id]); else if (off(Math.PI / 2) <= at) add('vertical', [e.id]);
  }
  for (const l of sk.entities.filter((e) => e.type === 'line')) for (const r of sk.entities.filter((e) => e.type === 'arc')) {
    if (has(sk, 'tangent', [l.id, r.id])) continue;
    const { c } = S.arcAngles(sk, r);
    for (const lp of [l.p1, l.p2]) for (const rp of [r.s, r.e]) {
      const P = S.pointXY(sk, lp), Q = S.pointXY(sk, rp);
      if (dist(P, Q) > tol) continue;
      const other = S.pointXY(sk, lp === l.p1 ? l.p2 : l.p1), u = [other[0] - P[0], other[1] - P[1]], rad = [Q[0] - c[0], Q[1] - c[1]];
      const cosr = Math.abs(u[0] * rad[0] + u[1] * rad[1]) / (Math.hypot(...u) * Math.hypot(...rad) || 1);
      if (cosr <= Math.sin(at)) add('tangent', [l.id, r.id]);
    }
  }
  return out;
}
function endGroupsWithin(sk, tol) {
  const groups = [];
  for (const e of sk.entities) {
    if (e.type === 'point') continue;
    for (const pid of S.endsOf(e)) {
      const xy = S.pointXY(sk, pid), g = groups.find((q) => dist(q.xy, xy) <= tol);
      if (g) { if (!g.ends.some((x) => x.pid === pid)) g.ends.push({ pid }); } else groups.push({ xy, ends: [{ pid }] });
    }
  }
  return groups.filter((g) => g.ends.length > 1);
}
function coincidentAlready(sk, a, b) { return a === b || has(sk, 'coincident', [a, b]); }

/** Add the found relations; one that the sketch refuses is skipped and counted. → { added: { type: n }, skipped }. */
export function addRelations(sk, list) {
  const added = {};
  let skipped = 0;
  for (const r of list) { try { S.addConstraint(sk, r.type, r.refs); added[r.type] = (added[r.type] || 0) + 1; } catch { skipped++; } }
  return { added, skipped, made: [] };
}

/** The relation that fits two picked things best (or one line: horizontal / vertical), from how they lie now. → type or null. */
export function fitRelation(sk, ids) {
  const es = ids.map((id) => S.byId(sk, id)).filter(Boolean);
  const kinds = es.map((e) => (e.type === 'point' ? 'P' : e.type === 'line' ? 'L' : e.type === 'circle' || e.type === 'arc' ? 'R' : 'X')).join('');
  const dir = (l) => { const a = S.pointXY(sk, l.p1), b = S.pointXY(sk, l.p2); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const fold = (d) => { d = Math.abs(d) % Math.PI; return Math.min(d, Math.PI - d); };
  if (kinds === 'L') return fold(dir(es[0])) <= fold(dir(es[0]) - Math.PI / 2) ? 'horizontal' : 'vertical';
  if (kinds === 'LL') {   // MW.1017: middles already close = Midpoint, ahead of the direction relations
    const len = es.map((l) => dist(S.pointXY(sk, l.p1), S.pointXY(sk, l.p2)));
    if (dist(S.middleOf(sk, es[0]), S.middleOf(sk, es[1])) <= 0.05 * Math.max(...len)) return 'midpoint';
    const d = fold(dir(es[0]) - dir(es[1]));
    if (d > Math.PI / 4) return 'perpendicular';
    const a = S.pointXY(sk, es[0].p1), b = S.pointXY(sk, es[0].p2), q = S.pointXY(sk, es[1].p1);
    const off = Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / (dist(a, b) || 1);
    return off <= 1e-6 * Math.max(1, S.extent(sk)) ? 'collinear' : 'parallel';
  }
  if (kinds === 'RR') {
    const [a, b] = es, ca = S.pointXY(sk, a.c), cb = S.pointXY(sk, b.c), ra = S.radiusOf(sk, a), rb = S.radiusOf(sk, b);
    const d = dist(ca, cb), scale = Math.max(ra, rb);
    if (d <= 0.05 * scale) return 'concentric';
    if (Math.min(Math.abs(d - (ra + rb)), Math.abs(d - Math.abs(ra - rb))) <= 0.05 * scale) return 'tangent';
    return 'equal';
  }
  if (kinds === 'LR' || kinds === 'RL') return 'tangent';
  if (kinds === 'PP') return 'coincident';
  if (kinds === 'PL' || kinds === 'LP') {
    const [p, l] = es[0].type === 'point' ? es : [es[1], es[0]];
    const a = S.pointXY(sk, l.p1), b = S.pointXY(sk, l.p2), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return dist([p.x, p.y], m) <= 0.05 * dist(a, b) ? 'midpoint' : 'coincident';
  }
  if (kinds === 'PR' || kinds === 'RP') {
    const [p, r] = es[0].type === 'point' ? es : [es[1], es[0]];
    if (r.type === 'arc' && !S.pointsOf(r).includes(p.id)) {   // MW.1017: near the arc's middle, as the point-and-line case
      const { r: rad, sweep } = S.arcAngles(sk, r);
      if (dist([p.x, p.y], S.middleOf(sk, r)) <= 0.05 * rad * sweep) return 'midpoint';
    }
    return dist([p.x, p.y], S.pointXY(sk, r.c)) <= 0.5 * S.radiusOf(sk, r) ? 'concentric' : 'coincident';
  }
  return null;
}

// ---------------------------------------------------------------- 0.13 ORS4.23: trim by dragging across pieces

/** Points along a curve entity (a circle repeats its start), fine enough to find where a stroke crosses it. */
function polyOf(sk, e) {
  if (e.type === 'line') return [S.pointXY(sk, e.p1), S.pointXY(sk, e.p2)];
  if (e.type === 'arc') return S.tessArc(sk, e, 720);
  if (e.type === 'circle') { const c = S.pointXY(sk, e.c), q = S.tessCircle(c, S.radiusOf(sk, e), 720); return [...q, q[0]]; }
  return S.tessCurve(sk, e, 720);
}
/** Where segments a-b and c-d cross (strictly inside a-b; on c-d ends included), or null. */
function cross(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-300) return null;
  const q = [c[0] - a[0], c[1] - a[1]];
  const t = (q[0] * s[1] - q[1] * s[0]) / den, u = (q[0] * r[1] - q[1] * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, xy: [a[0] + r[0] * t, a[1] + r[1] * t] } : null;
}
const polyDist = (P, p) => {
  let best = Infinity;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], d = [b[0] - a[0], b[1] - a[1]], L = d[0] * d[0] + d[1] * d[1];
    const k = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / L)) : 0;
    best = Math.min(best, Math.hypot(a[0] + d[0] * k - p[0], a[1] + d[1] * k - p[1]));
  }
  return best;
};

/** The curves a stroke (sketch points, in order) crosses: [{ id, at }] in the order the stroke meets them (construction included). */
export function strokeCrossings(sk, stroke) {
  const out = [];
  for (const e of sk.entities) {
    if (e.type === 'point' || e.origin) continue;
    let P;
    try { P = polyOf(sk, e); } catch { continue; }
    for (let i = 1; i < stroke.length; i++) for (let j = 1; j < P.length; j++) {
      const x = cross(stroke[i - 1], stroke[i], P[j - 1], P[j]);
      if (x) out.push({ id: e.id, at: x.xy, k: i - 1 + x.t });
    }
  }
  return out.sort((a, b) => a.k - b.k).map(({ id, at }) => ({ id, at }));
}

/**
 * Trim every piece a stroke crosses, as one change: each crossing removes the piece of that curve between its nearest
 * intersections (sketch-tools.js trim, as a click would). A curve already cut by an earlier crossing is found again by the
 * piece that still lies under the crossing point; a crossing on a piece already gone does nothing.
 */
export function trimAlong(sk, stroke, outside = []) {
  const hits = strokeCrossings(sk, stroke);
  if (!hits.length) throw err('trim_none');
  const tol = 1e-6 * Math.max(1, S.extent(sk));
  let trimmed = 0, dropped = 0;
  for (const h of hits) {
    let id = h.id;
    const e0 = S.byId(sk, id);
    const under = (e) => { try { return polyDist(polyOf(sk, e), h.at); } catch { return Infinity; } };
    if (!e0 || under(e0) > tol * 1e3) {
      // the curve was cut: the piece still under this point (if any)
      let best = null;
      for (const e of sk.entities) { if (e.type === 'point' || e.origin) continue; const d = under(e); if (d <= tol * 1e3 && (!best || d < best.d)) best = { id: e.id, d }; }
      if (!best) continue;
      id = best.id;
    }
    try { const r = TL.trim(sk, id, h.at, outside); trimmed++; dropped += r.dropped || 0; } catch { /* a piece that cannot be trimmed is left */ }
  }
  if (!trimmed) throw err('trim_none');
  return { trimmed, dropped };
}

// ---------------------------------------------------------------- 0.13 ORS4.23: spline points and end directions


/**
 * Add a point to a spline where `at` is nearest on it. A fit spline gets a new fit point on the curve, between the two it
 * falls between (the curve still passes through every old point; between them it settles a little). A control spline gets
 * a knot inserted there (Boehm): the curve does not change at all, it just has one more control point.
 */
export function addSplinePoint(sk, id, at) {
  const e = S.byId(sk, id);
  if (!e || e.type !== 'spline') throw err('spline_pick');
  const c = S.splineCurve(sk, e);
  const u = SP.closestParam(c, at);
  const on = SP.pointAt(c, u);
  const P = e.pts.map((p) => S.pointXY(sk, p));
  const tol = tolOf(sk) * 1e3;
  if (P.some((q) => dist(q, on) <= tol)) throw err('spline_on_point');
  if (e.kind === 'fit') {
    // the pair it falls between: the smallest detour through it (the closing pair too on a closed spline)
    const n = P.length, pairs = e.closed ? n : n - 1;
    let best = 0, bd = Infinity;
    for (let i = 0; i < pairs; i++) { const a = P[i], b = P[(i + 1) % n], d = dist(a, on) + dist(on, b) - dist(a, b); if (d < bd) { bd = d; best = i; } }
    const pid = S.addPoint(sk, on[0], on[1]);
    e.pts.splice(best + 1, 0, pid);
    S.splineCurve(sk, e);
    return { point: pid, kind: 'fit', at: on };
  }
  if (e.closed) throw err('spline_closed_control');
  const flat = SP.controlCurve(P, { knots: e.knots || null, deg: e.deg || SP.DEG, w: e.w || null });
  const [lo, hi] = SP.domain(flat);
  if (!(u > lo && u < hi)) throw err('spline_on_point');
  const r = SP.insertKnot(flat, u);
  const p = flat.deg, k = SP.findSpan(flat.knots, p, P.length, u);
  const ids = e.pts.slice();
  const pid = S.addPoint(sk, r.poles[k][0], r.poles[k][1]);
  const out = [...ids.slice(0, k + 1 - p), ...ids.slice(k - p + 1, k), pid, ...ids.slice(k)];
  out.forEach((q, i) => { const pt = S.byId(sk, q); pt.x = r.poles[i][0]; pt.y = r.poles[i][1]; });
  e.pts = out;
  e.knots = r.knots;
  if (r.w) e.w = r.w;
  S.splineCurve(sk, e);
  return { point: pid, kind: 'control', at: on };
}

/** The direction an open fit spline leaves its start ('s') or arrives at its end ('e'), in degrees; null = free (no handle). */
export function setSplineEnd(sk, id, end, deg) {
  const e = S.byId(sk, id);
  if (!e || e.type !== 'spline' || e.kind !== 'fit' || e.closed) throw err('spline_end_pick');
  const key = end === 's' ? 'a0' : 'a1';
  if (deg === null || deg === undefined) delete e[key];
  else { if (!Number.isFinite(deg)) throw err('spline_end_angle'); e[key] = deg * Math.PI / 180; }
  S.splineCurve(sk, e);
  return { end, angle: deg };
}

/** Which end of an open spline `at` is nearer ('s' or 'e'). */
export function nearerEnd(sk, e, at) {
  return dist(S.pointXY(sk, e.pts[0]), at) <= dist(S.pointXY(sk, e.pts[e.pts.length - 1]), at) ? 's' : 'e';
}
