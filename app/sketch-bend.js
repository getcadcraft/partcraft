/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-bend.js — bend a line into an arc by dragging it, or change an arc's bulge (MW.1262; DOM-free). The two end
 * points stay (same ids, so relations on them stay), and the curve keeps its id, so what names it still finds it.
 * A curve that a relation or dimension holds to its shape is not bent.
 *
 * MW.1441: bendPlan() is what the drag uses. It works on a copy of the sketch: smooth joins (Tangent, Equal curvature at an
 * end) stay smooth by turning or reshaping the neighbor, splines and ellipses are reshaped to pass through the pointer, and a
 * line can become a free curve. The relations are solved by solver.js; where they do not allow the whole way the drag stops
 * at the last shape they allow.
 */
import * as S from './sketch.js';
import * as SP from './sketch-spline.js';
import * as CV from './sketch-curves.js';
import { solveSketch } from './solver.js';
import { t as tr } from './i18n.js';

const SMOOTH = new Set(['tangent', 'curvature']);
const BENDABLE = new Set(['line', 'arc', 'spline', 'ellipse']);

/** MW.1441: the smooth joins at the ends of a curve: { c, other, mine, theirs } (the relation, the neighbor, the two end points). */
export function joinsOf(sk, id) {
  const e = S.byId(sk, id), out = [];
  for (const c of sk.constraints) {
    if (!SMOOTH.has(c.type) || c.refs.length !== 2 || !c.refs.includes(id)) continue;
    const other = S.byId(sk, c.refs.find((r) => r !== id)), meet = e && other && S.endMeet(sk, e, other);
    if (meet) out.push({ c, other, mine: meet[0], theirs: meet[1] });
  }
  return out;
}

/** May this curve be re-shaped? { ok: true } or { ok: false, why (a sentence), rel? (the relation's id) }. */
export function canBend(sk, id) {
  const e = S.byId(sk, id);
  const no = (why, rel) => ({ ok: false, why, ...(rel ? { rel } : {}) });
  if (e?.type === 'circle') return no(tr('ui.sketch.bend.circle'));
  if (!e || !BENDABLE.has(e.type) || e.endless) return no(tr('ui.sketch.bend.pick'));
  if (e.derived || e.proj) return no(tr('ui.sketch.bend.reference'));
  const line = e.type === 'line', ends = line ? [e.p1, e.p2] : [e.s, e.e];
  const said = (c) => no(tr(line ? 'ui.sketch.bend.held' : e.type === 'arc' ? 'ui.sketch.bend.held_arc' : 'ui.sketch.bend.held_curve', { relation: S.describe(c) }), c.id);
  const smooth = new Set(joinsOf(sk, id).map((j) => j.c));
  for (const c of sk.constraints) {
    if (smooth.has(c)) continue;
    // a spline or ellipse: only Fix refuses at once; what else is on it the solver obeys
    if (e.type === 'spline' || e.type === 'ellipse') { if (c.type === 'fix' && c.refs.includes(id)) return said(c); continue; }
    if (c.refs.includes(id)) return said(c);
    if (line && (c.type === 'horizontal' || c.type === 'vertical') && c.refs.length === 2 && ends.every((p) => c.refs.includes(p))) return said(c);
    if (!line && c.refs.includes(e.c)) return said(c);
  }
  if (e.type === 'arc' && sk.entities.some((x) => x !== e && x.type !== 'point' && S.pointsOf(x).includes(e.c))) return no(tr('ui.sketch.bend.center_used'));
  const named = JSON.stringify([sk.patterns || [], sk.texts || []]);
  if (named.includes('"' + id + '"')) return no(tr('ui.sketch.bend.made_from'));
  return { ok: true };
}

/**
 * The shape a drag to `through` gives a line or arc between its ends: { line: true } when `through` is within `snap` of the
 * straight chord, else { c, r, flip } — the arc's centre and radius; `flip` = it runs counter-clockwise from the second end.
 * `first`, `second`: the curve's end positions (p1, p2 of a line; s, e of an arc).
 */
export function shapeThrough(first, second, through, snap = 0) {
  const ax = second[0] - first[0], ay = second[1] - first[1], bx = through[0] - first[0], by = through[1] - first[1];
  const l = Math.hypot(ax, ay);
  if (!(l > 0)) return { line: true };
  const cross = ax * by - ay * bx;
  if (!(Math.abs(cross) / l > Math.max(snap, 1e-9 * l))) return { line: true };
  const d = 2 * (bx * ay - by * ax), b2 = bx * bx + by * by, a2 = ax * ax + ay * ay;
  const c = [first[0] + (ay * b2 - by * a2) / d, first[1] + (bx * a2 - ax * b2) / d];
  // counter-clockwise from the first end passes to the right of the chord
  return { c, r: Math.hypot(first[0] - c[0], first[1] - c[1]), flip: cross > 0 };
}

/** Replace a line or arc with the shape through `through` (in place; the sketch is returned). Throws with the reason when held. */
export function bend(sk, id, through, snap = 0) {
  const can = canBend(sk, id);
  if (!can.ok) throw new Error(can.why);
  const i = sk.entities.findIndex((e) => e.id === id), e = sk.entities[i];
  const line = e.type === 'line';
  const first = line ? e.p1 : e.s, second = line ? e.p2 : e.e;
  const sh = shapeThrough(S.pointXY(sk, first), S.pointXY(sk, second), through, snap);
  const rest = { ...(e.construction ? { construction: true } : {}), ...(e.color ? { color: e.color } : {}) };
  const dropCentre = () => {
    if (line) return;
    if (!sk.entities.some((x) => x.type !== 'point' && x.id !== id && S.pointsOf(x).includes(e.c))) sk.entities = sk.entities.filter((x) => x.id !== e.c);
  };
  if (sh.line) {
    if (line) return sk;
    sk.entities[i] = { id, type: 'line', p1: first, p2: second, ...rest };
    dropCentre();
    return sk;
  }
  const s = sh.flip ? second : first, to = sh.flip ? first : second;
  if (line) {
    const c = S.addPoint(sk, sh.c[0], sh.c[1]);
    sk.entities[sk.entities.findIndex((x) => x.id === id)] = { id, type: 'arc', c, s, e: to, ...rest };
  } else {
    const c = S.byId(sk, e.c);
    c.x = sh.c[0]; c.y = sh.c[1];
    e.s = s; e.e = to;
  }
  return sk;
}

export function bendLine(sk, lineId, through, snap = 0) {
  if (S.byId(sk, lineId)?.type !== 'line') throw new Error(tr('ui.sketch.bend.pick'));
  return bend(sk, lineId, through, snap);
}

export function bendArc(sk, arcId, through, snap = 0) {
  if (S.byId(sk, arcId)?.type !== 'arc') throw new Error(tr('ui.sketch.bend.pick'));
  return bend(sk, arcId, through, snap);
}

// ---------------------------------------------------------------- MW.1441: the drag, on a copy of the sketch

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => mul(a, 1 / (len(a) || 1e-300));
const lerp = (a, b, t) => add(a, mul(sub(b, a), t));
const setXY = (sk, id, q) => { const p = S.byId(sk, id); p.x = q[0]; p.y = q[1]; };
const refused = (why) => ({ ok: false, why });

/** The unit direction in which the curve `e` leaves its end point `pid` (into the curve). */
export function leaving(sk, e, pid) {
  if (e.type === 'line') return unit(sub(S.pointXY(sk, e.p1 === pid ? e.p2 : e.p1), S.pointXY(sk, pid)));
  if (e.type === 'arc') {
    const v = sub(S.pointXY(sk, pid), S.pointXY(sk, e.c)), at = unit([-v[1], v[0]]);   // counter-clockwise from s
    return pid === e.s ? at : mul(at, -1);
  }
  const bs = S.curveBS(sk, e), start = pid === (e.type === 'spline' ? e.pts[0] : e.type === 'conic' ? e.p0 : e.s);
  const d = unit(SP.derivsAt(bs, SP.domain(bs)[start ? 0 : 1], 1)[1]);
  return start ? d : mul(d, -1);
}

/** The points joined to `pid` by point-to-point Coincident relations (itself included). */
function joined(sk, pid) {
  const set = new Set([pid]), pairs = sk.constraints.filter((k) => k.type === 'coincident' && k.refs.length === 2);
  for (let grew = true; grew;) {
    grew = false;
    for (const [u, v] of pairs.map((k) => k.refs)) if (set.has(u) !== set.has(v) && S.byId(sk, u)?.type === 'point' && S.byId(sk, v)?.type === 'point') { set.add(u); set.add(v); grew = true; }
  }
  return set;
}

/** Turn a neighbor to the direction it must leave the join in (the solver then only has to check and tidy). */
function seed(sk, j, want) {
  const o = S.byId(sk, j.other.id), J = S.pointXY(sk, j.theirs);
  const turn = (ids) => {
    const now = leaving(sk, o, j.theirs), co = now[0] * want[0] + now[1] * want[1], si = now[0] * want[1] - now[1] * want[0];
    for (const id of ids) {
      if (id === S.ORIGIN) continue;
      const v = sub(S.pointXY(sk, id), J);
      setXY(sk, id, add(J, [co * v[0] - si * v[1], si * v[0] + co * v[1]]));
    }
  };
  if (o.type === 'line') turn(joined(sk, o.p1 === j.theirs ? o.p2 : o.p1));
  else if (o.type === 'spline' && o.kind === 'control') turn(joined(sk, o.pts[0] === j.theirs ? o.pts[1] : o.pts[o.pts.length - 2]));
  else if (o.type === 'spline') {
    const start = o.pts[0] === j.theirs, key = start ? 'a0' : 'a1', d = start ? want : mul(want, -1);
    if (Number.isFinite(o[key])) o[key] = Math.atan2(d[1], d[0]);
  } else if (o.type === 'arc') {
    const F = S.pointXY(sk, o.s === j.theirs ? o.e : o.s), n = [-want[1], want[0]], f = sub(F, J), k = n[0] * f[0] + n[1] * f[1];
    if (Math.abs(k) > 1e-9 * (len(f) || 1)) setXY(sk, o.c, add(J, mul(n, (f[0] * f[0] + f[1] * f[1]) / (2 * k))));
  }
}

/** The points of a neighbor that may move: a line's far end, an arc's center, a control spline's second point. */
function givesWay(sk, j) {
  const o = j.other;
  if (o.type === 'line') return [...joined(sk, o.p1 === j.theirs ? o.p2 : o.p1)];
  if (o.type === 'arc') return [...joined(sk, o.c)];
  if (o.type === 'spline') {
    if (o.kind !== 'control') return [];
    const P = o.pts[0] === j.theirs ? o.pts : o.pts.slice().reverse();
    // Tangent is held by the second control point; Equal curvature also needs the third
    return P.slice(1, j.c.type === 'curvature' && P.length > 3 ? 3 : 2).flatMap((q) => [...joined(sk, q)]);
  }
  if (o.type === 'ellipse') return [o.c, o.m];
  return o.type === 'conic' ? [o.a] : [];
}

/** After a shape change: re-state the smooth relations for what the curve is now. */
function restate(sk, id) {
  for (const c of sk.constraints) {
    if (!c.refs.includes(id) || !SMOOTH.has(c.type)) continue;
    const m = S.matchSig(sk, c.type, c.refs);
    if (!m) return false;   // two lines cannot be Tangent
    c.refs = m.refs;
    delete c.sign; delete c.kind;
    const now = S.measure(sk, c.type, m.refs, m.sig);
    if (now.sign !== undefined) c.sign = now.sign;
    if (now.kind !== undefined) c.kind = now.kind;
  }
  return true;
}

/**
 * One try: the shape `change(copy)` makes, then the relations solved with everything held that need not move.
 * change → { moved: [point ids it placed], radius?: Map } or null. → the solved copy, or null when the relations or a flip refuse.
 */
function attempt(sk0, id, joins, change, skip) {
  const sk = S.clone(sk0);
  if (skip) { const off = new Set(skip); sk.constraints = sk.constraints.filter((c) => !off.has(c.id)); }
  const before = joins.map((j) => { const a = leaving(sk, S.byId(sk, id), j.mine), b = leaving(sk, j.other, j.theirs); return Math.sign(a[0] * b[0] + a[1] * b[1]); });
  let made;
  try { made = change(sk); } catch { return null; }
  if (!made || !restate(sk, id)) return null;
  const e = S.byId(sk, id);
  joins.forEach((j, i) => seed(sk, j, mul(leaving(sk, e, j.mine), before[i] || -1)));
  const own = new Set(S.pointsOf(e)), free = new Set(), placed = new Set();
  for (const p of made.moved || []) for (const q of joined(sk, p)) { if (q !== p && !own.has(q)) setXY(sk, q, S.pointXY(sk, p)); placed.add(q); }
  for (const j of joins) for (const q of givesWay(sk, j)) if (!own.has(q)) free.add(q);
  // what a relation ties to a point the drag placed may move with it
  for (const c of sk.constraints) {
    if (!c.refs.some((r) => placed.has(r))) continue;
    for (const r of c.refs) { const x = S.byId(sk, r); if (x) for (const q of S.pointsOf(x)) if (!own.has(q) && !placed.has(q)) free.add(q); }
  }
  const pin = new Map();
  for (const p of sk.entities) if (p.type === 'point' && !free.has(p.id)) pin.set(p.id, [p.x, p.y]);
  const res = solveSketch(sk, { pin, pinRadius: made.radius || null, tight: true });
  if (!res.ok || !res.dragged) return null;
  for (let i = 0; i < joins.length; i++) {
    const j = joins[i], o = S.byId(sk, j.other.id);
    const a = leaving(sk, S.byId(sk, id), j.mine), b = leaving(sk, o, j.theirs);
    if (Math.sign(a[0] * b[0] + a[1] * b[1]) !== before[i]) return null;
    if (o.type === 'line' && len(sub(S.pointXY(sk, o.p1), S.pointXY(sk, o.p2))) < 1e-6) return null;
  }
  return made.check && !made.check(sk) ? null : sk;
}

/**
 * What stops the whole drag, in words: the first relation without which it would go; where two or more hold it together
 * (a level line with a fixed end), all of them. null when the relations round the curve are not the reason.
 */
function holder(sk, id, joins, change) {
  const near = new Set([id, ...S.pointsOf(S.byId(sk, id))]);
  for (const j of joins) { near.add(j.other.id); for (const q of S.pointsOf(j.other)) for (const r of joined(sk, q)) near.add(r); }
  const plainJoin = (c) => c.type === 'coincident' && c.refs.length === 2 && c.refs.every((r) => S.byId(sk, r)?.type === 'point');
  // an Equal curvature join may itself be what a neighbor cannot keep; a Tangent join is what is being held
  const list = sk.constraints.filter((c) => !plainJoin(c) && !joins.some((j) => j.c.id === c.id && c.type === 'tangent'));
  list.sort((a, b) => Number(b.refs.some((r) => near.has(r))) - Number(a.refs.some((r) => near.has(r))));
  for (const c of list.slice(0, 40)) if (attempt(sk, id, joins, change(1), [c.id])) return S.describe(c);
  const close = list.filter((c) => c.refs.some((r) => near.has(r))).slice(0, 12);
  const off = new Set(close.map((c) => c.id));
  if (close.length < 2 || !attempt(sk, id, joins, change(1), off)) return null;
  for (const c of close) { off.delete(c.id); if (!attempt(sk, id, joins, change(1), off)) off.add(c.id); }
  return close.filter((c) => off.has(c.id)).map((c) => S.describe(c)).join(', ');
}

/** The whole way if the relations allow it, else the furthest they do. `change(f)` is the shape at the fraction f of the drag. */
function follow(sk, id, change, { quick = false } = {}) {
  const joins = joinsOf(sk, id);
  const all = attempt(sk, id, joins, change(1));
  if (all) return { ok: true, sk: all, joins: joins.length };
  let lo = 0, hi = 1, best = null;
  for (let i = 0; i < (quick ? 8 : 24); i++) {
    const mid = (lo + hi) / 2, got = attempt(sk, id, joins, change(mid));
    if (got) { lo = mid; best = got; } else hi = mid;
  }
  const rel = quick ? null : holder(sk, id, joins, change);
  if (best && lo > 1e-4) return { ok: true, sk: best, joins: joins.length, held: rel || '' };
  const why = !joins.length ? (rel ? tr('ui.sketch.bend.held_curve', { relation: rel }) : tr('ui.sketch.bend.held_other'))
    : rel ? tr('ui.sketch.bend.stopped', { relation: rel }) : tr('ui.sketch.bend.stopped_other');
  return refused(why);
}

/** A line or arc: the arc through the pointer (the straight line near the chord). */
function planArc(sk, id, through, snap, opts) {
  const e = S.byId(sk, id), line = e.type === 'line';
  const a = S.pointXY(sk, line ? e.p1 : e.s), b = S.pointXY(sk, line ? e.p2 : e.e);
  let from = mul(add(a, b), 0.5);
  if (!line) { const arc = S.arcAngles(sk, e), m = arc.a0 + arc.sweep / 2; from = [arc.c[0] + arc.r * Math.cos(m), arc.c[1] + arc.r * Math.sin(m)]; }
  // two lines cannot be tangent: joined to a line, the curve stays an arc
  const flat = joinsOf(sk, id).some((j) => j.other.type === 'line');
  const straight = !!shapeThrough(a, b, through, snap).line && !flat;
  if (straight && line) return refused(tr('ui.sketch.bend.stays_line'));
  const change = (f) => (copy) => {
    const q = f === 1 ? through : lerp(from, through, f);
    bend(copy, id, q, f === 1 && straight ? snap : 0);
    const now = S.byId(copy, id);
    return { moved: now.type === 'arc' ? [now.c] : [] };
  };
  const got = follow(sk, id, change, opts);
  return got.ok ? { ...got, kind: straight ? 'line' : 'arc' } : got;
}

/** The distance from `q` to a curve of the sketch. */
export function offCurve(sk, id, q) {
  const bs = S.curveBS(sk, S.byId(sk, id)), p = SP.pointAt(bs, SP.closestParam(bs, q, 40));
  return len(sub(p, q));
}

/** A fit spline: the two fit points round the dragged place move (only the inner one in an end span). */
function fitChange(sk, e, u, from, to) {
  const Q = e.pts.map((p) => S.pointXY(sk, p)), n = Q.length, bs = S.splineCurve(sk, e);
  const knot = (c, i) => c.knots[i + 3];
  const spansN = e.closed ? n : n - 1;
  let i = 0;
  while (i < spansN - 1 && u > knot(bs, i + 1)) i++;
  const s = Math.max(0, Math.min(1, (u - knot(bs, i)) / (knot(bs, i + 1) - knot(bs, i))));
  const w = new Map([[i, 1 - s], [(i + 1) % n, s]]);
  if (!e.closed) {
    if (n < 3) return refused(tr('ui.sketch.bend.two_points'));
    const endFirst = i === 0, endLast = i + 1 === n - 1;
    if ((endFirst && !endLast && s < 0.15) || (endLast && !endFirst && s > 0.85)) return refused(tr('ui.sketch.bend.near_end'));
    for (const k of [0, n - 1]) w.delete(k);
    for (const k of w.keys()) if (endFirst || endLast) w.set(k, 1);
  }
  const at = (d) => {
    const P = Q.map((q, k) => (w.has(k) ? add(q, mul(d, w.get(k))) : q));
    const c = SP.interpFit(P, { closed: !!e.closed, a0: Number.isFinite(e.a0) ? e.a0 : null, a1: Number.isFinite(e.a1) ? e.a1 : null });
    return { P, q: SP.pointAt(c, knot(c, i) + s * (knot(c, i + 1) - knot(c, i))) };
  };
  return { make: (f) => (copy) => {
    const goal = lerp(from, to, f);
    let d = [0, 0], now = at(d), err = len(sub(now.q, goal));
    for (let it = 0; it < 60 && err > 1e-10; it++) {
      const h = 1e-6 * Math.max(1, len(sub(goal, Q[i]))), r = sub(now.q, goal);
      const jx = mul(sub(at([d[0] + h, d[1]]).q, now.q), 1 / h), jy = mul(sub(at([d[0], d[1] + h]).q, now.q), 1 / h);
      const det = jx[0] * jy[1] - jy[0] * jx[1];
      if (!(Math.abs(det) > 1e-12)) break;
      const step = [-(r[0] * jy[1] - jy[0] * r[1]) / det, -(jx[0] * r[1] - r[0] * jx[1]) / det];
      let k = 1, next = null;
      for (; k > 1e-4; k /= 2) { next = at(add(d, mul(step, k))); if (len(sub(next.q, goal)) < err) break; }
      if (!(k > 1e-4)) break;
      d = add(d, mul(step, k)); now = next; err = len(sub(now.q, goal));
    }
    if (!(err < 1e-6)) return null;
    for (const k of w.keys()) setXY(copy, e.pts[k], now.P[k]);
    return { moved: [...w.keys()].map((k) => e.pts[k]), check: (got) => offCurve(got, e.id, goal) < 1e-5 };
  } };
}

/** A control spline: the control points that pull at the dragged place move, by the least amount that gets there. */
function controlChange(sk, e, u, from, to) {
  const bs = S.splineCurve(sk, e), p = bs.deg, m = bs.poles.length, n = e.pts.length;
  const k = SP.findSpan(bs.knots, p, m, u), N = SP.basisFuns(k, u, p, bs.knots);
  const R = new Map();
  let sum = 0;
  for (let j = 0; j <= p; j++) {
    const pole = (k - p + j) % n, v = N[j] * (bs.w ? bs.w[k - p + j] : 1);
    sum += v;
    R.set(pole, (R.get(pole) || 0) + v);
  }
  // a point with next to no pull here (under a twentieth) stays: moving it would hardly move the curve
  for (const [pole, v] of R) if (!(v / sum >= 0.05) || (!e.closed && (pole === 0 || pole === n - 1))) R.delete(pole); else R.set(pole, v / sum);
  let sq = 0;
  for (const v of R.values()) sq += v * v;
  if (!R.size) return refused(tr(n < 3 ? 'ui.sketch.bend.two_points' : 'ui.sketch.bend.near_end'));
  if (sq < 0.02) return refused(tr('ui.sketch.bend.near_end'));
  const start = SP.pointAt(bs, u);
  return { make: (f) => (copy) => {
    const goal = lerp(from, to, f), d = sub(goal, start);
    for (const [pole, v] of R) setXY(copy, e.pts[pole], add(S.pointXY(sk, e.pts[pole]), mul(d, v / sq)));
    return { moved: [...R.keys()].map((pole) => e.pts[pole]), check: (got) => offCurve(got, e.id, goal) < 1e-5 };
  } };
}

function planSpline(sk, id, through, press, opts) {
  const e = S.byId(sk, id);
  let bs, u;
  try { bs = S.splineCurve(sk, e); u = SP.closestParam(bs, press, 40); } catch (err) { return refused(err.message); }
  const from = SP.pointAt(bs, u);
  const how = (e.kind === 'control' ? controlChange : fitChange)(sk, e, u, from, through);
  if (!how.make) return how;
  const got = follow(sk, id, how.make, opts);
  return got.ok ? { ...got, kind: 'curve' } : got;
}

/** Solve a small square system (Gauss with pivoting); null when singular. */
function solve3(A, b) {
  const M = A.map((r, i) => [...r, b[i]]), n = b.length;
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (!(Math.abs(M[piv][c]) > 1e-14)) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/**
 * An ellipse with the same axis directions and the same other radius through the points: `major` = the radius along the
 * major axis changes. A whole ellipse keeps its center; a part keeps its two ends and the center goes where it must.
 * Points in the ellipse's own axes. → { r, cx, cy } or null.
 */
function fitEllipse(el, major, goal, ends) {
  const fixed = major ? el.b : el.a;
  let r = major ? el.a : el.b, cx = 0, cy = 0;
  if (!ends) {
    const along = Math.abs(major ? goal[0] : goal[1]), across = Math.abs(major ? goal[1] : goal[0]);
    const rest = 1 - (across / fixed) ** 2;
    if (!(rest > 1e-6) || !(along > 1e-9 * fixed)) return null;
    r = along / Math.sqrt(rest);
    return r < 1e6 * fixed ? { r, cx, cy } : null;
  }
  const pts = [ends[0], ends[1], goal];
  const F = (v) => pts.map((q) => ((q[0] - v[1]) / (major ? v[0] : fixed)) ** 2 + ((q[1] - v[2]) / (major ? fixed : v[0])) ** 2 - 1);
  let v = [r, cx, cy], f = F(v);
  const worst = (g) => Math.max(...g.map(Math.abs));
  for (let it = 0; it < 80 && worst(f) > 1e-13; it++) {
    const h = 1e-7 * fixed;
    const cols = [0, 1, 2].map((k) => { const w = v.slice(); w[k] += h; return F(w).map((x, i) => (x - f[i]) / h); });
    const step = solve3([0, 1, 2].map((i) => cols.map((c) => c[i])), f.map((x) => -x));
    if (!step) return null;
    let k = 1, next = null, g = null;
    for (; k > 1e-5; k /= 2) { next = v.map((x, i) => x + k * step[i]); g = F(next); if (next[0] > 1e-9 && worst(g) < worst(f)) break; }
    if (!(k > 1e-5)) break;
    v = next; f = g;
  }
  return worst(f) < 1e-9 ? { r: v[0], cx: v[1], cy: v[2] } : null;
}

function planEllipse(sk, id, through, press, opts) {
  const e = S.byId(sk, id), el = S.ellipseOf(sk, e), at = CV.ellipseLocal(el, press);
  const major = Math.abs(at[0] / el.a) > Math.abs(at[1] / el.b);   // the axis nearer the dragged place
  const ends = e.s ? [CV.ellipseLocal(el, S.pointXY(sk, e.s)), CV.ellipseLocal(el, S.pointXY(sk, e.e))] : null;
  const from = CV.ellipsePoint(el, CV.ellipseAngle(el, press));
  const axis = [Math.cos(el.phi), Math.sin(el.phi)], cross = [-axis[1], axis[0]];
  const no = () => refused(tr(ends ? 'ui.sketch.bend.no_ellipse' : 'ui.sketch.bend.no_ellipse_whole'));
  const shape = (f) => {
    // a part is walked there in small steps, so the solution stays on the branch it started on
    let got = null;
    const steps = ends ? 8 : 1;
    let now = el, pts = ends;
    for (let k = 1; k <= steps; k++) {
      const goal = CV.ellipseLocal(now, lerp(from, through, f * k / steps));
      got = fitEllipse(now, major, goal, pts);
      if (!got) return null;
      const c = add(now.c, add(mul(axis, got.cx), mul(cross, got.cy)));
      now = { ...now, c, [major ? 'a' : 'b']: got.r };
      if (ends) pts = [CV.ellipseLocal(now, S.pointXY(sk, e.s)), CV.ellipseLocal(now, S.pointXY(sk, e.e))];
    }
    const goal = lerp(from, through, f);
    if (ends) {   // the pointer has to be on the part that is drawn
      const t0 = CV.ellipseAngle(now, S.pointXY(sk, e.s)), sweep = CV.sweepOf(t0, CV.ellipseAngle(now, S.pointXY(sk, e.e)));
      if (CV.sweepOf(t0, CV.ellipseAngle(now, goal)) > sweep + 1e-7) return null;
    }
    return now;
  };
  if (!shape(1)) return no();
  const change = (f) => (copy) => {
    const now = shape(f);
    if (!now) return null;
    const moved = [];
    const c = S.pointXY(sk, e.c), m = add(now.c, mul(axis, now.a));
    if (len(sub(now.c, c)) > 1e-12) { setXY(copy, e.c, now.c); moved.push(e.c); }
    if (len(sub(m, S.pointXY(sk, e.m))) > 1e-12) { setXY(copy, e.m, m); moved.push(e.m); }
    S.byId(copy, id).r = now.b;
    const goal = lerp(from, through, f);
    return { moved, radius: new Map([[id, now.b]]), check: (got) => Math.abs(CV.ellipseResidual(S.ellipseOf(got, S.byId(got, id)), goal)) < 1e-5 };
  };
  const got = follow(sk, id, change, opts);
  return got.ok ? { ...got, kind: 'ellipse' } : got;
}

/** A line into a free curve: a fit spline of three points (the two ends and the pointer), under the line's own id. */
function planFree(sk0, id, through, snap) {
  const sk = S.clone(sk0), e = S.byId(sk, id), ends = [e.p1, e.p2];
  if (e.derived || e.proj) return refused(tr('ui.sketch.bend.reference'));
  if (e.endless) return refused(tr('ui.sketch.bend.pick'));
  if (JSON.stringify([sk.patterns || [], sk.texts || []]).includes('"' + id + '"')) return refused(tr('ui.sketch.bend.made_from'));
  const sets = ends.map((p) => joined(sk, p));
  const measures = (c) => S.CONSTRAINTS[c.type]?.dim && (c.refs.includes(id)
    || (c.refs.length === 2 && ['distance', 'hdistance', 'vdistance'].includes(c.type) && sets.every((set) => c.refs.some((r) => set.has(r)))));
  const dim = sk.constraints.find(measures);
  if (dim) return refused(tr('ui.sketch.bend.dimension', { relation: S.describe(dim) }));
  const a = S.pointXY(sk, e.p1), b = S.pointXY(sk, e.p2);
  if (shapeThrough(a, b, through, snap).line) return refused(tr('ui.sketch.bend.stays_line'));
  const joins = joinsOf(sk, id), dir = sub(b, a), angle = Math.atan2(dir[1], dir[0]);
  const dropped = [], keep = [], fixes = [];
  for (const c of sk.constraints) {
    if (!c.refs.includes(id) || joins.some((j) => j.c === c)) { keep.push(c); continue; }
    if (c.type === 'fix') fixes.push(c); else dropped.push(S.describe(c));
  }
  sk.constraints = keep;
  const mid = S.addPoint(sk, through[0], through[1]);
  const i = sk.entities.findIndex((x) => x.id === id);
  const spline = { id, type: 'spline', kind: 'fit', pts: [e.p1, mid, e.p2], ...(e.construction ? { construction: true } : {}), ...(e.color ? { color: e.color } : {}) };
  for (const j of joins) spline[j.mine === e.p1 ? 'a0' : 'a1'] = angle;   // it goes on leaving the join as the line did
  sk.entities[i] = spline;
  if (fixes.length) for (const p of ends) if (p !== S.ORIGIN && !sk.constraints.some((c) => c.type === 'fix' && c.refs[0] === p)) S.addConstraint(sk, 'fix', [p]);
  if (!restate(sk, id)) return refused(tr('ui.sketch.bend.held_other'));
  const pin = new Map();
  for (const p of sk.entities) if (p.type === 'point') pin.set(p.id, [p.x, p.y]);
  const res = solveSketch(sk, { pin, tight: true });
  if (!res.ok || !res.dragged) return refused(tr('ui.sketch.bend.held_other'));
  return { ok: true, sk, kind: 'free', joins: joins.length, dropped };
}

/**
 * The drag of the curve `id` to `through`, worked out on a copy. `press`: where the curve was taken; `snap`: how near the
 * chord an arc becomes straight again; `free`: a line becomes a free curve; `quick`: a preview (fewer steps, no search for
 * the holding relation). → { ok: true, sk, kind, joins, held? (relation that stopped it short), dropped? } or { ok: false, why }.
 */
export function bendPlan(sk, id, through, { press = through, snap = 0, free = false, quick = false } = {}) {
  const e = S.byId(sk, id);
  if (free && e?.type === 'line') return planFree(sk, id, through, snap);
  const can = canBend(sk, id);
  if (!can.ok) return refused(can.why);
  if (e.type === 'spline') return planSpline(sk, id, through, press, { quick });
  if (e.type === 'ellipse') return planEllipse(sk, id, through, press, { quick });
  return planArc(sk, id, through, snap, { quick });
}
