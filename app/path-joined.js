/* SPDX-License-Identifier: Apache-2.0 */
/**
 * path-joined.js — 0.15: a curve of the part's Surfaces set (part.studies.nurbs: a joined curve, or any curve there) as the path of a
 * Path pattern. A path item { curve: id, key?, name? } names it; `key` is a mark kept on the curve itself (nurbs/doc.js), so a new
 * curve that is given a deleted curve's id is never taken for it. DOM-free; both exact kernels use it (brep-bodies.js, krn-build.js).
 */
import * as C from './nurbs/curve.js';
import * as V from './vec.js';
import { t as tr } from './i18n.js';

export const usesJoinedPath = (part) => part.features.some((f) => f.type === 'pathpattern' && (f.path || []).some((it) => typeof it.curve === 'string'));
export const hasJoined = (items) => (items || []).some((it) => typeof it.curve === 'string');

/** A path item from an untrusted file → a clean copy (throws in words when it is bad). */
export function readCurveItem(it) {
  const str = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;
  if (!str(it.curve, 64) || (it.key !== undefined && !str(it.key, 40)) || (it.name !== undefined && !str(it.name, 200))) throw new Error(tr('model.design_features.ref.a_path_piece_is_bad'));
  return { curve: it.curve, ...(it.key !== undefined ? { key: it.key } : {}), ...(it.name !== undefined ? { name: it.name } : {}) };
}

const curveItems = (part) => (part.studies?.nurbs?.items || []).filter((i) => i && i.kind === 'curve' && i.curve);

/** The Surfaces curve a path item names, or null when it is gone. */
export function findCurve(part, item) {
  const list = curveItems(part);
  return (item.key !== undefined ? list.find((i) => i.key === item.key) : list.find((i) => i.id === item.curve)) || null;
}

/** What a rebuild depends on besides the feature's own text: the named curves' geometry (checkpoint keys, and a change seen in Surfaces). */
export const curvesKey = (part, items) => (items || []).filter((it) => typeof it.curve === 'string').map((it) => { const c = findCurve(part, it); return c ? JSON.stringify(c.curve) : '-'; }).join(';');

const GL = [[-0.9602898564975363, 0.1012285362903763], [-0.7966664774136267, 0.2223810344533745], [-0.5255324099163290, 0.3137066458778873], [-0.1834346424956498, 0.3626837833783620],
  [0.1834346424956498, 0.3626837833783620], [0.5255324099163290, 0.3137066458778873], [0.7966664774136267, 0.2223810344533745], [0.9602898564975363, 0.1012285362903763]];

/** A cc-nurbs curve by arc length: { L, closed, at(s) → { p, t }, nearestS(p) }. Joints (knots) are never integrated across. */
export function measure(curve) {
  const [a0, a1] = C.domain(curve);
  const d1 = (u) => C.derivs(curve, u, 1);
  const speed = (u) => V.len(d1(u)[1]);
  const br = [...new Set([a0, ...curve.knots.filter((k) => k > a0 && k < a1), a1])].sort((x, y) => x - y);
  const per = br.length > 200 ? 4 : 24;   // a curve of very many spans needs fewer pieces in each
  const knots = [], cum = [0];
  for (let k = 0; k + 1 < br.length; k++) for (let j = 0; j < per; j++) knots.push(br[k] + (br[k + 1] - br[k]) * j / per);
  knots.push(a1);
  const seg = (a, b) => { let s = 0; const h = (b - a) / 2, m = (a + b) / 2; for (const [x, w] of GL) s += w * speed(m + h * x); return s * h; };
  for (let i = 0; i + 1 < knots.length; i++) cum.push(cum[i] + seg(knots[i], knots[i + 1]));
  const L = cum[cum.length - 1];
  /** the parameter at arc length s (Newton inside its piece, bisection-guarded) */
  const paramAt = (s) => {
    s = Math.max(0, Math.min(L, s));
    let lo0 = 0, hi0 = cum.length - 1;
    while (hi0 - lo0 > 1) { const m = (lo0 + hi0) >> 1; if (cum[m] <= s) lo0 = m; else hi0 = m; }
    const a = knots[lo0], b = knots[lo0 + 1];
    let lo = a, hi = b, u = a + (b - a) * ((s - cum[lo0]) / Math.max(1e-300, cum[lo0 + 1] - cum[lo0]));
    for (let it = 0; it < 60; it++) {
      const f0 = cum[lo0] + seg(a, u) - s;
      if (Math.abs(f0) < 1e-13 * Math.max(1, L)) break;
      if (f0 > 0) hi = u; else lo = u;
      let un = u - f0 / Math.max(1e-300, speed(u));
      if (!(un > lo && un < hi)) un = (lo + hi) / 2;
      u = un;
    }
    return u;
  };
  const at = (s) => { const [p, v] = d1(paramAt(s)); return { p: [p[0], p[1], p[2]], t: V.norm(v) }; };
  /** the arc length of the path point nearest p: sampled, then the root of (C(s) − p)·C'(s) bisected */
  const nearestS = (p) => {
    const n = Math.min(4000, (knots.length - 1) * 8), sAt = (k) => (L * k) / n;
    const dist = (s) => V.len(V.sub(at(s).p, p));
    let best = 0, bd = Infinity;
    for (let k = 0; k <= n; k++) { const d = dist(sAt(k)); if (d < bd) { bd = d; best = k; } }
    const g = (s) => { const [q, v] = d1(paramAt(s)); return V.dot(V.sub(q, p), v); };
    const pick = (lo, hi) => {
      if (g(lo) > 0 || g(hi) < 0) return null;   // no minimum inside
      for (let it = 0; it < 200 && hi - lo > 1e-15 * Math.max(1, L); it++) { const m = (lo + hi) / 2; if (g(m) < 0) lo = m; else hi = m; }
      return (lo + hi) / 2;
    };
    const cands = [sAt(best), pick(sAt(Math.max(0, best - 1)), sAt(best)), pick(sAt(best), sAt(Math.min(n, best + 1)))].filter((x) => x !== null);
    return cands.reduce((x, y) => (dist(y) < dist(x) - 1e-15 ? y : x));
  };
  const ends = C.endsOf(curve);
  const scale = Math.max(1, V.len(ends.start), V.len(ends.end));
  return { L, closed: V.len(V.sub(ends.start, ends.end)) <= Math.max(0.01, 1e-6 * scale), at, nearestS };
}

/** The path of a Path pattern whose items name a Surfaces curve → measure(), or { error } in words. */
export function joinedPath(part, items) {
  if (items.length !== 1) return { error: tr('model.path_joined.alone') };
  const it = findCurve(part, items[0]);
  if (!it) return { error: tr('model.path_joined.gone', { name: items[0].name || items[0].curve }) };
  try { return measure(C.cleanCurve(it.curve)); } catch { return { error: tr('model.path_joined.bad', { name: it.name || it.id }) }; }
}
