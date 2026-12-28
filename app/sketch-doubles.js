/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-doubles.js — 0.16 MW.1317: curves of a sketch that lie on one another, and lines that close open ends. DOM-free.
 *
 *   findDoubles(sk, tol, { locked, maxCurves, maxTests })
 *       → { remove: [ids], keep: Map(removed id → the id that stays, or null), equal: Set(ids that are the whole of the one
 *           kept), partial, construction, locked, short, capped }
 *   removeDoubles(sk, found)         delete them and cut back what overlaps (found.shorten); → { removed, shortened, dropped } (dropped = relations and dimensions that went)
 *   closeWithLines(sk, { ends } | { gap })   → { made: [line ids] }, Coincident at both ends
 *   lockedCurves(sk, named)          the ids that must stay: named elsewhere in the part, projected, patterns, text paths
 *   namedOutside(part, featureId)    the ids of this sketch that something outside it names
 *
 * Lines, circles, arcs and splines, and only a curve against its own kind. A curve is removed when all of it lies on one that
 * stays; a line or arc that only overlaps another in part is cut back so the shared stretch is there once (MW.1497); a spline
 * is removed when it runs within the distance of another all along. A construction curve is never compared with a solid one
 * for removal.
 */
import * as S from './sketch.js';
import { profileCheck } from './sketch-edit.js';
import { looseOf } from './sketch-loose.js';
import * as SP from './sketch-spline.js';
import { dropBroken } from './sketch-merge.js';
import { t as tr } from './i18n.js';

export const MAX_CURVES = 20000, MAX_TESTS = 3000000;
const TAU = 2 * Math.PI;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const err = (key) => new Error(tr('model.sketch_edit.' + key));
const norm = (a) => ((a % TAU) + TAU) % TAU;

/** A small distance to start with: a ten-thousandth of the sketch size, one figure. */
export const suggestedTol = (sk) => +(1e-4 * Math.max(1, S.extent(sk))).toPrecision(1);

// ---------------------------------------------------------------- what a curve is, and whether one lies on another

function shape(sk, e, order) {
  if (e.type === 'line') {
    if (e.endless) return null;   // no ends to lie within
    const a = S.pointXY(sk, e.p1), b = S.pointXY(sk, e.p2);
    return { id: e.id, type: 'line', a, b, len: dist(a, b), order, solid: !e.construction };
  }
  if (e.type === 'circle') {
    const c = S.pointXY(sk, e.c);
    return { id: e.id, type: 'circle', c, r: e.r, len: TAU * e.r, order, solid: !e.construction };
  }
  if (e.type === 'arc') {
    const { c, r, a0, sweep } = S.arcAngles(sk, e);
    return { id: e.id, type: 'arc', c, r, a0, sweep, len: r * sweep, order, solid: !e.construction, a: S.pointXY(sk, e.s), b: S.pointXY(sk, e.e) };
  }
  return null;
}

/** Distance of p from the segment a–b. */
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}

/** All of `p` lies on `q` (same kind). */
function lies(p, q, tol) {
  if (p.type !== q.type) return false;
  if (p.type === 'line') return segDist(p.a, q.a, q.b) <= tol && segDist(p.b, q.a, q.b) <= tol;   // both ends on it: parallel with it
  if (dist(p.c, q.c) > tol || Math.abs(p.r - q.r) > tol) return false;
  if (p.type === 'circle') return true;
  const eps = tol / Math.max(q.r, tol);
  let d = norm(p.a0 - q.a0);
  if (d > TAU - eps) d -= TAU;
  return d + p.sweep <= q.sweep + eps;
}

/** `p` and `q` share a stretch longer than the tolerance (neither need lie on the other). */
function overlaps(p, q, tol) {
  if (p.type === 'line') {
    const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], l = Math.hypot(dx, dy);
    if (!(l > tol)) return false;
    const off = (v) => Math.abs((v[0] - q.a[0]) * dy - (v[1] - q.a[1]) * dx) / l;
    if (off(p.a) > tol || off(p.b) > tol) return false;
    const at = (v) => ((v[0] - q.a[0]) * dx + (v[1] - q.a[1]) * dy) / l;
    const s = Math.min(at(p.a), at(p.b)), e = Math.max(at(p.a), at(p.b));
    return Math.min(e, l) - Math.max(s, 0) > tol;
  }
  if (p.type !== 'arc' || dist(p.c, q.c) > tol || Math.abs(p.r - q.r) > tol) return false;
  const eps = tol / Math.max(q.r, tol), d = norm(p.a0 - q.a0);
  return Math.min(d + p.sweep, q.sweep) - d > eps || d + p.sweep - TAU > eps;
}

/** What is left of `p` beyond the stretch it shares with `q`: a shorter shape, or null when two pieces would be left. */
function rest(p, q, tol) {
  if (p.type === 'line') {
    const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], l = Math.hypot(dx, dy);
    const at = (v) => ((v[0] - q.a[0]) * dx + (v[1] - q.a[1]) * dy) / l;
    const ta = at(p.a), tb = at(p.b), lo = Math.min(ta, tb), hi = Math.max(ta, tb);
    const below = lo < -tol, above = hi > l + tol;
    if (below && above) return null;
    if (!below && !above) return { ...p, len: 0 };
    const cut = below ? q.a : q.b, cutA = below ? ta > tb : ta < tb;   // which end of p is inside q
    const a = cutA ? cut.slice() : p.a, b = cutA ? p.b : cut.slice();
    return { ...p, a, b, len: dist(a, b) };
  }
  const eps = tol / Math.max(q.r, tol);
  let d = norm(p.a0 - q.a0);
  if (d > TAU - eps) d -= TAU;
  let left = [[d, d + p.sweep]];
  for (const [s, e] of [[0, q.sweep], [TAU, TAU + q.sweep]]) left = left.flatMap(([x, y]) => [[x, Math.min(y, s)], [Math.max(x, e), y]].filter(([u, v]) => v - u > eps));
  if (left.length > 1) return null;
  if (!left.length) return { ...p, len: 0 };
  const [x, y] = left[0], a0 = q.a0 + x, sweep = y - x, on = (t) => [p.c[0] + p.r * Math.cos(t), p.c[1] + p.r * Math.sin(t)];
  return { ...p, a0, sweep, len: p.r * sweep, a: on(a0), b: on(a0 + sweep) };
}

// ---------------------------------------------------------------- splines: compared along their whole length

/** Farthest that a point of `a` lies from the polyline `b` (stops past `limit`). */
function away(a, b, limit) {
  let far = 0;
  for (const p of a) {
    let near = Infinity;
    for (let i = 1; i < b.length && near > limit; i++) near = Math.min(near, segDist(p, b[i - 1], b[i]));
    far = Math.max(far, near);
    if (far > limit) break;
  }
  return far;
}

function splineDoubles(sk, tol, { locked, rank, out, drop, maxTests, tests }) {
  const list = [];
  sk.entities.forEach((e, order) => {
    if (e.type !== 'spline') return;
    let pts;
    try { pts = SP.tessellateTol(S.splineCurve(sk, e), tol / 4); } catch { return; }
    if (pts.length > 4000) pts = pts.filter((_, i) => i % Math.ceil(pts.length / 4000) === 0 || i === pts.length - 1);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    list.push({ id: e.id, order, solid: !e.construction, closed: !!e.closed, pts, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
  });
  const kept = [];
  for (const s of list) {
    let on = -1;
    for (let k = 0; k < kept.length; k++) {
      const q = kept[k];
      if (q.solid !== s.solid || q.closed !== s.closed || s.box.some((v, i) => Math.abs(v - q.box[i]) > 2 * tol)) continue;
      tests += s.pts.length + q.pts.length;
      if (tests > maxTests) { out.capped = true; return; }
      if (away(s.pts, q.pts, tol) <= tol && away(q.pts, s.pts, tol) <= tol) { on = k; break; }
    }
    if (on < 0) { kept.push(s); continue; }
    const q = kept[on];
    if (rank(s, q) > 0 && !locked.has(q.id)) { kept[on] = s; for (const [r, to] of out.keep) if (to === q.id) out.keep.set(r, s.id); drop(q.id, s.id, true); }
    else if (locked.has(s.id)) out.locked++;
    else drop(s.id, q.id, true);
  }
}

// ---------------------------------------------------------------- a grid, so thousands of curves are not compared pairwise

function makeGrid(cell) {
  const map = new Map();
  const key = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell);
  return {
    add(s) {
      const put = (x, y) => { const k = key(x, y); let l = map.get(k); if (!l) map.set(k, l = []); if (l[l.length - 1] !== s) l.push(s); };
      if (s.type === 'line') {
        const n = Math.max(1, Math.ceil(2 * s.len / cell));
        for (let i = 0; i <= n; i++) put(s.a[0] + (s.b[0] - s.a[0]) * i / n, s.a[1] + (s.b[1] - s.a[1]) * i / n);
      } else put(s.c[0], s.c[1]);
    },
    near(s) {
      const out = new Set(), at = s.type === 'line' ? [s.a, s.b, [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2]] : [s.c];
      for (const [x, y] of at) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of map.get(key(x + i * cell, y + j * cell)) || []) out.add(q);
      return out;
    },
  };
}

/** How many relations and dimensions each curve has, its own points' included. */
function weights(sk) {
  const owner = new Map();
  for (const e of sk.entities) if (e.type !== 'point') for (const p of S.pointsOf(e)) { let l = owner.get(p); if (!l) owner.set(p, l = []); l.push(e.id); }
  const n = new Map(), count = (id) => n.set(id, (n.get(id) || 0) + 1);
  for (const c of sk.constraints) for (const r of new Set(c.refs.flatMap((q) => owner.get(q) || [q]))) count(r);
  return n;
}

export function findDoubles(sk, tol, { locked = new Set(), maxCurves = MAX_CURVES, maxTests = MAX_TESTS } = {}) {
  if (!(tol > 0) || !Number.isFinite(tol)) throw err('doubles_tol');
  const all = [];
  let capped = false;
  sk.entities.forEach((e, order) => {
    if (e.type !== 'line' && e.type !== 'circle' && e.type !== 'arc') return;
    if (all.length >= maxCurves) { capped = true; return; }
    const s = shape(sk, e, order);
    if (s) all.push(s);
  });
  const w = weights(sk);
  // which of two equal curves stays: one that must, then the one with more relations and dimensions, then the older
  const rank = (p, q) => (locked.has(p.id) - locked.has(q.id)) || ((w.get(p.id) || 0) - (w.get(q.id) || 0)) || (q.order - p.order);
  const out = { remove: [], keep: new Map(), equal: new Set(), shorten: new Map(), partial: 0, construction: 0, locked: 0, short: 0, capped };
  const drop = (id, to, equal) => { out.remove.push(id); out.keep.set(id, to); if (equal) out.equal.add(id); };
  const live = [];
  for (const s of all) {
    if (s.len > tol) { live.push(s); continue; }
    if (locked.has(s.id)) out.locked++; else { drop(s.id, null, false); out.short++; }
  }
  // longest first, so a curve can only lie on one that is already kept (or on an equal one)
  live.sort((p, q) => (q.len - p.len) || (p.order - q.order));
  let ext = 0;
  for (const s of live) for (const v of s.type === 'line' ? [s.a, s.b] : [s.c]) ext = Math.max(ext, Math.abs(v[0]), Math.abs(v[1]));
  const cell = Math.max(ext / 64, 8 * tol);
  let tests = 0;
  const grids = [makeGrid(cell), makeGrid(cell)];   // solid, construction
  const replaced = new Set();   // kept at first, then an equal curve that ranks higher took its place
  for (const s of live) {
    const grid = grids[s.solid ? 0 : 1];
    let on = null, over = 0, cur = s, covered = false;
    for (const q of grid.near(s)) {
      if (replaced.has(q.id)) continue;
      if (++tests > maxTests) { out.capped = true; break; }
      if (lies(cur, q, tol)) { on = q; break; }
      if (!overlaps(cur, q, tol)) continue;
      const left = locked.has(s.id) ? null : rest(cur, q, tol);
      if (!left) { over++; continue; }
      cur = left;
      if (!(cur.len > tol)) { covered = true; break; }
    }
    if (tests > maxTests) break;
    if (covered) { drop(s.id, null, false); continue; }   // the others together are all of it
    if (on && cur !== s) { drop(s.id, null, false); continue; }
    if (!on) {
      if (cur !== s) { Object.assign(s, cur); out.shorten.set(s.id, s.type === 'line' ? { a: s.a, b: s.b } : { a: s.a, b: s.b, a0: s.a0, sweep: s.sweep }); }
      grid.add(s); out.partial += over; continue;
    }
    const equal = lies(on, s, tol);
    if (equal && rank(s, on) > 0 && !locked.has(on.id)) {
      replaced.add(on.id); grid.add(s);
      for (const [r, to] of out.keep) if (to === on.id) out.keep.set(r, s.id);
      drop(on.id, s.id, true);
    } else if (locked.has(s.id)) { out.locked++; grid.add(s); }
    else drop(s.id, on.id, equal);
  }
  splineDoubles(sk, tol, { locked, rank, out, drop, maxTests, tests });
  // construction curves lying on solid ones are left, and counted
  const solid = makeGrid(cell);
  const gone = new Set(out.remove);
  for (const s of live) if (s.solid && !gone.has(s.id)) solid.add(s);
  for (const s of live) {
    if (s.solid || gone.has(s.id)) continue;
    for (const q of solid.near(s)) {
      if (++tests > maxTests) { out.capped = true; return out; }
      if (lies(s, q, tol) || lies(q, s, tol) || overlaps(s, q, tol)) { out.construction++; break; }
    }
  }
  return out;
}

// ---------------------------------------------------------------- removing

/** The points of a curve that have a place to go on another: [point, the other's point] for those that sit on one. */
function pointMap(sk, from, to, tol) {
  const out = [];
  for (const p of S.pointsOf(from)) {
    const a = S.pointXY(sk, p);
    const q = S.pointsOf(to).find((id) => dist(S.pointXY(sk, id), a) <= tol);
    if (q) out.push([p, q]);
  }
  return out;
}

export function removeDoubles(sk, found, tol = suggestedTol(sk)) {
  const ids = found.remove.filter((id) => S.byId(sk, id));
  const short = [...(found.shorten || [])].filter(([id]) => S.byId(sk, id));
  if (!ids.length && !short.length) return { removed: 0, shortened: 0, dropped: 0, made: [] };
  const gone = new Set(ids);
  const stays = new Set();
  for (const e of sk.entities) if (e.type !== 'point' && !gone.has(e.id)) for (const p of S.pointsOf(e)) stays.add(p);
  const points = new Set();
  for (const id of ids) for (const p of S.pointsOf(S.byId(sk, id))) if (!stays.has(p) && p !== S.ORIGIN) points.add(p);
  const curveTo = new Map(), pointTo = new Map(), reversed = new Set();
  for (const id of ids) {
    const to = found.keep.get(id);
    if (!to) continue;
    const from = S.byId(sk, id), kept = S.byId(sk, to);
    const pm = pointMap(sk, from, kept, 1.5 * tol);
    for (const [p, q] of pm) if (points.has(p)) pointTo.set(p, q);
    if (!found.equal.has(id)) continue;
    curveTo.set(id, to);
    if (from.type === 'line' && pm.some(([p, q]) => p === from.p1 && q === kept.p2)) reversed.add(id);
  }
  // point-to-point Coincident: what was joined through a point that goes stays joined
  const isPoint = (r) => S.byId(sk, r)?.type === 'point';
  const joins = (c) => c.type === 'coincident' && c.refs.length === 2 && c.refs.every(isPoint);
  const up = new Map();
  const find = (x) => { while (up.has(x)) x = up.get(x); return x; };
  const union = (a, b) => { const x = find(a), y = find(b); if (x === y) return false; up.set(x, y); return true; };
  const cluster = new Map(), cup = new Map();
  const cfind = (x) => { while (cup.has(x)) x = cup.get(x); return x; };
  for (const c of sk.constraints) if (joins(c)) { const a = cfind(c.refs[0]), b = cfind(c.refs[1]); if (a !== b) cup.set(a, b); }
  const members = new Set([...sk.constraints.filter(joins).flatMap((c) => c.refs), ...points]);
  for (const p of members) { const root = cfind(p); let l = cluster.get(root); if (!l) cluster.set(root, l = new Set()); l.add(p); }
  let dropped = 0;
  const kept = [], moved = [];
  const touches = (c) => c.refs.some((r) => gone.has(r) || points.has(r));
  for (const c of sk.constraints) {
    if (!touches(c)) { kept.push(c); if (joins(c)) union(c.refs[0], c.refs[1]); continue; }
    if (joins(c)) continue;   // written again below
    moved.push(c);
  }
  const rejoin = [];
  for (const list of cluster.values()) {
    if (![...list].some((p) => points.has(p))) continue;
    const want = [...new Set([...list].map((p) => (points.has(p) ? pointTo.get(p) : p)).filter(Boolean))];
    for (let i = 1; i < want.length; i++) if (union(want[0], want[i])) rejoin.push([want[0], want[i]]);
  }
  const sameAs = (a) => kept.some((k) => k.type === a.type && k.refs.length === a.refs.length && a.refs.every((r) => k.refs.includes(r)));
  const carried = [];
  for (const c of moved) {
    // only a curve that is the whole of the one kept hands its relations and dimensions on
    const whole = c.refs.every((r) => {
      if (gone.has(r)) return curveTo.has(r);
      if (!points.has(r)) return true;
      return pointTo.has(r) && ids.some((id) => curveTo.has(id) && S.pointsOf(S.byId(sk, id)).includes(r));
    });
    const dim = !!S.CONSTRAINTS[c.type]?.dim;
    if (!whole || c.type === 'offsetlink' || (c.type === 'angle' && c.refs.some((r) => reversed.has(r)))) { dropped++; continue; }
    const refs = c.refs.map((r) => curveTo.get(r) || pointTo.get(r) || r);
    const next = { ...c, refs };
    if (new Set(refs).size !== refs.length) { if (dim) dropped++; continue; }   // says a curve is like itself
    if (sameAs(next)) { if (dim) dropped++; continue; }   // said already
    kept.push(next);
    carried.push(next);
  }
  sk.constraints = kept;
  if (sk.names) for (const [n, id] of Object.entries(sk.names)) { const to = curveTo.get(id) || pointTo.get(id); if (to) sk.names[n] = to; }
  S.removeEntities(sk, ids);
  for (const [a, b] of rejoin) S.addConstraint(sk, 'coincident', [a, b]);
  if (carried.length) {   // a relation handed on that the kept curve's own already say
    const surplus = new Set(looseOf(sk).surplus);
    const extra = carried.filter((c) => surplus.has(c.id)).map((c) => c.id);
    if (extra.length) { S.removeConstraints(sk, extra); dropped += extra.length; }
  }
  if (short.length) dropped += shortenCurves(sk, short, tol);
  return { removed: ids.length, shortened: short.length, dropped, made: [] };
}

/** Move the ends that sat on a shared stretch; → how many relations and dimensions no longer held. */
function shortenCurves(sk, short, tol) {
  const before = sk.constraints.length, old = new Set(), moved = [];
  for (const [id, to] of short) {
    const e = S.byId(sk, id), keys = e.type === 'line' ? ['p1', 'p2'] : ['s', 'e'];
    [to.a, to.b].forEach((xy, i) => {
      const was = e[keys[i]];
      if (dist(S.pointXY(sk, was), xy) <= tol) return;
      old.add(was);
      e[keys[i]] = S.addPoint(sk, xy[0], xy[1]);
      moved.push({ id, pid: e[keys[i]], xy });
    });
  }
  const used = new Set(sk.entities.filter((e) => e.type !== 'point').flatMap((e) => S.pointsOf(e)));
  const dead = [...old].filter((p) => p !== S.ORIGIN && !used.has(p) && S.byId(sk, p));
  if (dead.length) S.removeEntities(sk, dead);
  let dropped = before - sk.constraints.length;
  dropped += dropBroken(sk, short.map(([id]) => id));
  for (const m of moved) {   // joined to the end that is there
    for (const e of sk.entities) {
      if (e.type === 'point' || e.id === m.id || !e.construction !== !S.byId(sk, m.id).construction) continue;
      const q = S.endsOf(e).find((p) => dist(S.pointXY(sk, p), m.xy) <= 1.5 * tol);
      if (q) { S.addConstraint(sk, 'coincident', [m.pid, q]); break; }
    }
  }
  return dropped;
}

// ---------------------------------------------------------------- close with a line

export function closeWithLines(sk, { ends = null, gap = null } = {}) {
  const loose = profileCheck(sk).loose, pairs = [];
  const lineBoth = (a, b) => a.curve === b.curve && S.byId(sk, a.curve)?.type === 'line';   // a second line on top of it
  if (ends) {
    const tol = 1e-6 * Math.max(1, S.extent(sk));
    const [a, b] = ends.map((pid) => loose.find((q) => q.id === pid) || loose.find((q) => dist(q.xy, S.pointXY(sk, pid)) <= tol));
    if (ends.length !== 2 || !a || !b) throw err('close_open');
    if (a === b || lineBoth(a, b)) throw err('close_same');
    pairs.push([a, b]);
  } else {
    if (!(gap > 0)) throw err('gap');
    const near = [];
    for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) {
      const d = dist(loose[i].xy, loose[j].xy);
      if (d <= gap && !lineBoth(loose[i], loose[j])) near.push({ a: loose[i], b: loose[j], d });
    }
    near.sort((p, q) => p.d - q.d);
    const used = new Set();
    for (const p of near) if (!used.has(p.a) && !used.has(p.b)) { used.add(p.a); used.add(p.b); pairs.push([p.a, p.b]); }
  }
  return { made: pairs.map(([a, b]) => S.addLine(sk, a.id, b.id).id) };
}

// ---------------------------------------------------------------- what must stay

/** The ids in the sketch that must not be removed: those `named` outside it, and what the sketch itself hangs on. */
export function lockedCurves(sk, named = new Set()) {
  const out = new Set();
  for (const pat of sk.patterns || []) {
    for (const id of [...pat.items, ...pat.rows.flat(), pat.path]) if (id) out.add(id);
  }
  for (const rec of sk.texts || []) if (rec.path) for (const id of rec.path.curves || [rec.path.curve]) out.add(id);
  for (const e of sk.entities) {
    if (e.blend) { out.add(e.blend.a.id); out.add(e.blend.b.id); }
    if (e.type === 'point') continue;
    if (named.has(e.id) || e.proj || S.pointsOf(e).some((p) => named.has(p))) out.add(e.id);
  }
  return out;
}

/**
 * Ids of the sketch feature `fid` that something else in the part names: a revolve axis, a path or line picked for a feature,
 * a face or edge named after one of its curves. Conservative: any thing that mentions the sketch (or a feature built on it)
 * holds every id it names.
 */
export function namedOutside(part, fid) {
  const named = new Set();
  if (!part || !fid) return named;
  const users = new Set([fid]);
  const words = (s) => s.split(/[^A-Za-z0-9_]+/);
  const mentions = (v) => (typeof v === 'string' ? words(v).some((q) => users.has(q)) : !!v && typeof v === 'object' && Object.values(v).some(mentions));
  for (const f of part.features || []) if (f.id !== fid && mentions(f)) users.add(f.id);
  const take = (v) => {
    if (typeof v === 'string') { if (v.length <= 400) for (const q of words(v)) named.add(q); } else if (v && typeof v === 'object') for (const x of Object.values(v)) take(x);
  };
  const walk = (v) => {
    if (!v || typeof v !== 'object') { if (typeof v === 'string' && v.length <= 400 && mentions(v)) take(v); return; }
    if (v.id === fid && v.type === 'sketch') return;   // the sketch's own geometry
    if (!Array.isArray(v) && Object.values(v).some((x) => typeof x === 'string' && mentions(x))) { take(v); return; }
    for (const x of Object.values(v)) walk(x);
  };
  walk(part);
  return named;
}
