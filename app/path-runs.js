/* SPDX-License-Identifier: Apache-2.0 */
/**
 * path-runs.js — MW.1571: part of a sketch as a path (DOM-free). The runs of a sketch's curves that a click means, and the
 * path items `{ sketch, entities? }` they are stored as.
 *   describe(sk)              2D or 3D sketch → [{ id, construction, kind, ends: [p, p] | [], out: [d, d] }]; out[i] is the unit
 *                             direction in which the curve leaves through end i, from the true curve (not a drawn polyline)
 *   tangentRun(sk, id)        from the curve both ways while exactly one other curve of the same kind meets the end and runs on
 *                             within 2 degrees → { ids (in order), closed, branch: [points] }
 *   wholeChain(sk, id)        everything joined end to end; stops where three or more ends meet (the point is in `branch`)
 *   checkPath(curves)         → { branch: point | null, parts: number of separate chains, gap: [p, q] | null }
 *   picked / withCurves       reading and editing a path's items for one sketch
 *   polylines3d(sk)           the curves of a 3D sketch as polylines for the model view
 */
import * as S from './sketch.js';
import * as S3 from './sketch3d.js';
import * as CRV from './nurbs/curve.js';
import { curveOf, pointOn, rangeOf, tangentOn } from './sketch-intersect.js';

export const TANGENT_TOL = 2 * Math.PI / 180;   // rad: the same as a run of tangent edges (select-chain.js)

export const is3d = (sk) => !!sk && Array.isArray(sk.points) && Array.isArray(sk.lines) && !sk.entities;
const sub = (a, b) => a.map((v, i) => v - b[i]);
const len = (a) => Math.hypot(...a);
const unit = (a) => { const l = len(a); return l > 1e-12 ? a.map((v) => v / l) : null; };
const neg = (a) => a.map((v) => -v);
/** The angle between two unit vectors (2D or 3D), accurate near 0. */
const angle = (a, b) => 2 * Math.atan2(len(sub(a, b)), len(a.map((v, i) => v + b[i])));

function describe2(sk) {
  const out = [];
  for (const e of sk.entities) {
    if (e.type === 'point') continue;
    let cv = null;
    try { cv = curveOf(sk, e); } catch { cv = null; }
    if (!cv) continue;
    const d = { id: e.id, construction: !!e.construction, kind: e.type, ends: [], out: [] };
    const ep = S.endsOf(e).map((p) => S.pointXY(sk, p));
    if (ep.length === 2) {
      const r = rangeOf(cv);
      // which end of the parameter range is which end point (a conic or an ellipse's B-spline may run the other way)
      const lo = pointOn(cv, r.lo), flip = len(sub(lo, ep[0])) > len(sub(lo, ep[1]));
      const at = (end) => {
        const atLo = (end === 0) !== flip, t = atLo ? r.lo : r.hi;
        let dir = unit(tangentOn(cv, t));
        if (!dir) dir = unit(sub(pointOn(cv, r.lo + (r.hi - r.lo) * (atLo ? 1e-4 : 1)), pointOn(cv, r.lo + (r.hi - r.lo) * (atLo ? 0 : 1 - 1e-4)))) || [1, 0];
        return atLo ? neg(dir) : dir;
      };
      d.ends = ep; d.out = [at(0), at(1)];
    }
    out.push(d);
  }
  return out;
}

function describe3(sk) {
  const made = new Map(S3.pathSegments(sk, [...sk.lines, ...(sk.splines || []), ...(sk.arcs || []), ...(sk.circles || []), ...(sk.blends || []), ...(sk.meets || [])].map((e) => e.id)).map((s) => [s.id, s]));
  const list = (l, kind) => (l || []).map((e) => {
    const s = made.get(e.id);
    if (!s) return null;
    const d = { id: e.id, construction: !!e.construction, kind, ends: [], out: [] };
    if (!s.closed) {
      let t0, t1;
      if (!s.curve) t0 = t1 = unit(sub(s.b, s.a));
      else { const [lo, hi] = CRV.domain(s.curve), at = (u) => { const v = CRV.derivs(s.curve, u, 1)[1]; return unit([v[0], v[1], v[2]]); }; t0 = at(lo) || unit(sub(s.b, s.a)); t1 = at(hi) || unit(sub(s.b, s.a)); }
      if (t0 && t1) { d.ends = [[...s.a].slice(0, 3), [...s.b].slice(0, 3)]; d.out = [neg(t0), t1]; }
    }
    return d;
  }).filter(Boolean);
  return [...list(sk.lines, 'line'), ...list(sk.splines, 'spline'), ...list(sk.arcs, 'arc'), ...list(sk.circles, 'circle'), ...list(sk.blends, 'blend'), ...list(sk.meets, 'meet')];
}

export const describe = (sk) => (is3d(sk) ? describe3(sk) : describe2(sk));

/** Ends are joined when they are this close (the tolerance of the builders that join a path). */
const tolOf = (curves) => 1e-6 * Math.max(1, ...curves.flatMap((c) => c.ends.map(len)));

function walkRun(curves, id, tangent) {
  const e0 = curves.find((c) => c.id === id);
  if (!e0) return { ids: [], closed: false, branch: [] };
  if (!e0.ends.length) return { ids: [id], closed: true, branch: [] };
  const tol = tolOf(curves);
  const pool = curves.filter((c) => c.ends.length && c.construction === e0.construction);
  const ids = [id], used = new Set([id]), branch = [];
  const walk = (first) => {
    let cur = e0, end = first;
    for (;;) {
      const p = cur.ends[end], meet = [];
      for (const c of pool) if (c !== cur) for (let k = 0; k < 2; k++) if (len(sub(c.ends[k], p)) <= tol) meet.push([c, k]);
      if (meet.length !== 1) { if (meet.length > 1) branch.push([...p]); return false; }
      const [nx, k] = meet[0];
      if (tangent && angle(cur.out[end], neg(nx.out[k])) > TANGENT_TOL) return false;
      if (used.has(nx.id)) return nx === e0;
      used.add(nx.id);
      if (first === 1) ids.push(nx.id); else ids.unshift(nx.id);
      cur = nx; end = 1 - k;
    }
  };
  const closed = walk(1);
  if (!closed) walk(0);
  return { ids, closed, branch };
}

export const tangentRun = (sk, id) => walkRun(describe(sk), id, true);
export const wholeChain = (sk, id) => walkRun(describe(sk), id, false);

/** The given curves in the order of their chains (a chain after a chain, the chains in sketch order). */
export function orderIds(sk, ids) {
  const want = new Set(ids), curves = describe(sk).filter((c) => want.has(c.id)), out = [], seen = new Set();
  for (const c of curves) {
    if (seen.has(c.id)) continue;
    // one kind at a time: a listed construction curve joins the others when it is walked from its own kind
    const run = walkRun(curves.map((x) => ({ ...x, construction: false })), c.id, false).ids.filter((i) => !seen.has(i));
    for (const i of run) { seen.add(i); out.push(i); }
  }
  return out;
}

/** Do these curves make one path? A point where three or more ends meet, and how many separate chains there are. */
export function checkPath(curves) {
  if (!curves.length) return { branch: null, parts: 0, gap: null };
  const tol = tolOf(curves), nodes = [], group = curves.map((c, i) => i);
  const root = (i) => { while (group[i] !== i) i = group[i] = group[group[i]]; return i; };
  curves.forEach((c, i) => c.ends.forEach((p) => {
    let n = nodes.find((x) => len(sub(x.p, p)) <= tol);
    if (!n) nodes.push(n = { p, list: [] });
    n.list.push(i);
  }));
  for (const n of nodes) for (const i of n.list) group[root(i)] = root(n.list[0]);
  const b = nodes.find((n) => n.list.length > 2), parts = new Set(curves.map((c, i) => root(i))).size;
  // where the gap is: the nearest two free ends of different chains
  let gap = null, near = Infinity;
  if (parts > 1) {
    const free = nodes.filter((n) => n.list.length === 1);
    for (const x of free) for (const y of free) if (root(x.list[0]) < root(y.list[0]) && len(sub(x.p, y.p)) < near) { near = len(sub(x.p, y.p)); gap = [x.p, y.p]; }
  }
  return { branch: b ? b.p : null, parts, gap };
}

// ---------------------------------------------------------------- the path items of one sketch
/** The curves of a sketch a whole-sketch path takes (construction left out). */
export const usableIds = (sk) => describe(sk).filter((c) => !c.construction).map((c) => c.id);

/** What of sketch `sid` is in `items`: { there, whole, ids (the curves taken, as they stand), total, gone }. */
export function picked(items, sid, sk) {
  const mine = (items || []).filter((x) => x && x.sketch === sid);
  const all = describe(sk), usable = all.filter((c) => !c.construction).map((c) => c.id);
  const there = !!mine.length, whole = mine.some((x) => !Array.isArray(x.entities));
  const listed = whole ? usable : [...new Set(mine.flatMap((x) => x.entities))];
  const have = new Set(all.map((c) => c.id)), ids = listed.filter((i) => have.has(i));
  return { there, whole: there && whole, ids, total: new Set([...usable, ...ids]).size, gone: listed.length - ids.length };
}

/**
 * The items with curves of sketch `sid` added and removed. One item to a sketch, its ids in the order of the run; the whole
 * sketch ({ sketch }) when the curves are exactly those that are not construction; no item when none is left (never []).
 */
export function withCurves(items, sid, sk, add = [], remove = []) {
  const list = items || [];
  const now = picked(list, sid, sk), set = new Set(now.ids);
  for (const i of add) set.add(i);
  for (const i of remove) set.delete(i);
  let item = null;
  if (set.size) {
    const usable = usableIds(sk);
    item = set.size === usable.length && usable.every((i) => set.has(i)) ? { sketch: sid } : { sketch: sid, entities: orderIds(sk, [...set]) };
  }
  const at = list.findIndex((x) => x && x.sketch === sid);
  const rest = list.filter((x) => !(x && x.sketch === sid));
  if (item) rest.splice(at < 0 ? rest.length : Math.min(at, rest.length), 0, item);
  return rest;
}

// ---------------------------------------------------------------- a 3D sketch in the model view
/** Every curve of a 3D sketch as a polyline: [{ id, pts, construction }]. */
export function polylines3d(sk) {
  const at = new Map(sk.points.map((p) => [p.id, [p.x, p.y, p.z]]));
  const out = sk.lines.map((l) => ({ id: l.id, pts: [at.get(l.a), at.get(l.b)], construction: !!l.construction }));
  const sampled = (e, curve) => { try { return { id: e.id, pts: S3.curvePoints(curve(), 48).map((p) => [p[0], p[1], p[2]]), construction: !!e.construction }; } catch { return null; } };
  for (const c of sk.splines || []) out.push(sampled(c, () => S3.splineCurve(sk, c)));
  for (const c of [...(sk.arcs || []), ...(sk.circles || [])]) out.push(sampled(c, () => S3.curveNurbs(sk, c.id)));
  for (const b of sk.blends || []) out.push(sampled(b, () => S3.blendCurveOf(sk, b)));   // MW.1734: one that cannot be made throws here
  for (const m of sk.meets || []) out.push(sampled(m, () => S3.meetNurbs(m)));   // ORS4.25
  return out.filter(Boolean);
}
