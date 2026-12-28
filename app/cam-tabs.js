/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-tabs.js — 0.14 MW.472: holding tabs placed by hand on a Contour's path.
 *
 * A tab is { loop index, s }: s = the share (0..1) of that path's length, measured along the path as the offset
 * makes it (before the climb / conventional turn and before the start point is chosen), so a saved job means the
 * same place whatever the cut order. No words here: a refusal is a code ('corner', 'overlap') the app words.
 */
import * as O from './cam-offset.js';

/** The point and the arc length of s along a closed loop. */
export function pointAtShare(loop, s) {
  const L = O.loopLength(loop);
  let want = ((s % 1) + 1) % 1 * L, acc = 0;
  for (const p of loop) {
    const l = O.lengthOf(p);
    if (want <= acc + l + 1e-12) return O.pointAt(p, l > 0 ? (want - acc) / l : 0);
    acc += l;
  }
  return loop[loop.length - 1].e;
}

/** The share of a loop's length nearest a point (the point should be on or near the loop). */
export function shareOfPoint(loop, q) {
  const L = O.loopLength(loop);
  let best = null, acc = 0;
  for (const p of loop) {
    const l = O.lengthOf(p), c = O.closestOnPrim(q, p);
    if (!best || c.d < best.d - 1e-12) best = { d: c.d, at: acc + c.t * l };
    acc += l;
  }
  return L > 0 && best ? best.at / L : 0;
}

/** Arc length along `loop` of the point nearest q. */
export function arcOf(loop, q) {
  let best = null, acc = 0;
  for (const p of loop) {
    const l = O.lengthOf(p), c = O.closestOnPrim(q, p);
    if (!best || c.d < best.d - 1e-12) best = { d: c.d, at: acc + c.t * l };
    acc += l;
  }
  return best ? best.at : 0;
}

/** Stretches [a, b] of arc length where the path turns a corner: a vertex that turns more than `deg`, or an arc that sweeps more than that (not a whole circle). */
export function cornerSpans(loop, deg = 30) {
  const lim = (deg * Math.PI) / 180, out = [];
  let acc = 0;
  loop.forEach((p, i) => {
    const l = O.lengthOf(p);
    if (p.k === 'A' && Math.abs(p.sw) > lim && Math.abs(p.sw) < O.TAU - 1e-9) out.push([acc, acc + l]);
    const n = loop[(i + 1) % loop.length];
    const t0 = O.tangentAt(p, 1), t1 = O.tangentAt(n, 0);
    const turn = Math.abs(Math.atan2(t0[0] * t1[1] - t0[1] * t1[0], t0[0] * t1[0] + t0[1] * t1[1]));
    if (turn > lim) out.push([acc + l, acc + l]);
    acc += l;
  });
  return out;
}

/** The same test on numbers alone (what the view keeps of a path): L = its length, spans = cornerSpans(loop). → null | 'corner' | 'overlap' */
export function checkShare(L, spans, s, w, others = []) {
  if (!(L > 0)) return 'corner';
  const c = (((s % 1) + 1) % 1) * L, h = w / 2;
  const circ = (a, b) => { const d = Math.abs(a - b) % L; return Math.min(d, L - d); };
  for (const [a, b] of spans) {
    // inside the span or within h of either end (circular)
    if ((c >= a && c <= b) || circ(c, a) < h - 1e-9 || circ(c, b) < h - 1e-9) return 'corner';
  }
  for (const o of others) if (circ(c, (((o % 1) + 1) % 1) * L) < w - 1e-9) return 'overlap';
  return w >= L ? 'overlap' : null;
}
/** Is a tab of path width w at share s allowed on this loop, given the other tabs' shares? → null | 'corner' | 'overlap' */
export const checkTab = (loop, s, w, others = []) => checkShare(O.loopLength(loop), cornerSpans(loop), s, w, others);

/**
 * Tabs' zones on a loop of arc length L from centre arc lengths: [{ a, b }] sorted, a < b, clipped to [0, L] (a zone that wraps
 * the start becomes two). A piece of the loop is "on a tab" when its middle falls in a zone.
 */
export function zonesOf(centres, w, L) {
  const z = [];
  for (const c of centres) {
    const a = c - w / 2, b = c + w / 2;
    if (a < 0) { z.push({ a: 0, b }, { a: L + a, b: L }); }
    else if (b > L) { z.push({ a, b: L }, { a: 0, b: b - L }); }
    else z.push({ a, b });
  }
  return z.sort((x, y) => x.a - y.a);
}
/** A loop cut at the zones' edges → [{ prims, onTab }] in travel order. */
export function tabPieces(loop, zones) {
  const L = O.loopLength(loop);
  const cuts = [...new Set(zones.flatMap((z) => [z.a, z.b]).filter((x) => x > 1e-6 && x < L - 1e-6))].sort((a, b) => a - b);
  const pieces = O.splitAtLengths(loop, cuts).filter((p) => p.length);
  let acc = 0;
  return pieces.map((prims) => {
    const l = O.loopLength(prims), m = acc + l / 2;
    acc += l;
    return { prims, onTab: zones.some((z) => m > z.a && m < z.b) };
  });
}

/** Does a saved list look right? → the list kept (only whole loop indexes 0..255 and shares 0..1), or null for none. */
export function cleanTabAt(a) {
  if (!Array.isArray(a) || a.length > 256) return null;
  const out = a.filter((e) => Array.isArray(e) && e.length === 2 && Number.isInteger(e[0]) && e[0] >= 0 && e[0] < 256 && typeof e[1] === 'number' && Number.isFinite(e[1]) && e[1] >= 0 && e[1] <= 1).map((e) => [e[0], e[1]]);
  return out.length === a.length ? out : null;
}

// ---------------------------------------------------------------- 0.16 MW.1753: triangular tabs

/**
 * A triangular tab for a flat cutter of diameter d: the tool's centre climbs over half the tab width, stays at the top for one
 * diameter and comes down over the other half, so what stays standing is a triangle `tw` wide at `base` and peaking at `peak`.
 * `tri` = { centres (arc lengths), L (loop length), tw, flat (= d), base, peak }. The slope carries on below `base` (a cut that
 * breaks out under the part), so the width at `base` stays the typed one.
 */
export function triHeight(tri, u) {
  const { centres, L, tw, flat, base, peak } = tri;
  const slope = (peak - base) / (tw / 2), W = tw + flat;
  let best = -Infinity;
  for (const c of centres) {
    let d = Math.abs(u - c) % L;
    d = Math.min(d, L - d);
    best = Math.max(best, Math.min(peak, base + slope * (W / 2 - d)));
  }
  return best;
}

/**
 * Cut `prims` (the loop, or its first part) with the depth running from z0 to z1 along it, never under the tabs' profile.
 * → [{ prims, z0, z1, lifted }] in travel order; `lifted` marks the stretches that ride a tab.
 */
export function followTri(prims, z0, z1, tri) {
  const len = O.loopLength(prims);
  if (!(len > 1e-9)) return [];
  const { centres, L, tw, flat, base, peak } = tri, slope = (peak - base) / (tw / 2), W = tw + flat;
  const at = (u) => z0 + (z1 - z0) * (u / len);
  const knots = [0, len];
  const add = (u) => { const v = ((u % L) + L) % L; if (v > 1e-6 && v < len - 1e-6) knots.push(v); };
  const sorted = centres.slice().sort((a, b) => a - b);
  sorted.forEach((c, i) => {
    for (const d of [-flat / 2, 0, flat / 2, L / 2]) add(c + d);
    const next = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + L;
    add((c + next) / 2);
    if (z0 === z1) { const d = W / 2 - (z0 - base) / slope; if (d > 0) { add(c - d); add(c + d); } }
  });
  knots.sort((a, b) => a - b);
  const all = [];
  for (let i = 0; i + 1 < knots.length; i++) {
    const a = knots[i], b = knots[i + 1];
    if (b - a < 1e-7) continue;
    all.push(a);
    const fa = triHeight(tri, a) - at(a), fb = triHeight(tri, b) - at(b);
    if ((fa > 1e-9 && fb < -1e-9) || (fa < -1e-9 && fb > 1e-9)) { const u = a + (b - a) * (fa / (fa - fb)); if (u - a > 1e-6 && b - u > 1e-6) all.push(u); }
  }
  all.push(len);
  const pieces = O.splitAtLengths(prims, all.slice(1, -1)).filter((p) => p.length);
  let acc = 0;
  return pieces.map((pc) => {
    const a = acc, b = (acc += O.loopLength(pc));
    const pa = triHeight(tri, a), pb = triHeight(tri, b);
    return { prims: pc, z0: Math.max(at(a), pa), z1: Math.max(at(b), pb), lifted: (pa + pb) / 2 > at((a + b) / 2) + 1e-9 };
  });
}

/** The unit tangent of a closed loop at arc length u. */
export function tangentAtArc(loop, u) {
  const L = O.loopLength(loop);
  let want = ((u % L) + L) % L;
  for (const p of loop) {
    const l = O.lengthOf(p);
    if (want <= l + 1e-12) return O.tangentAt(p, l > 0 ? Math.min(1, want / l) : 0);
    want -= l;
  }
  return O.tangentAt(loop[loop.length - 1], 1);
}

/**
 * The lowest a smaller cutter of radius R may go at q beside triangular tabs the main cutter left:
 * tabs = [{ c (point), t (tangent of the main path there), tw, base, peak, reach }]; -Infinity away from every tab.
 */
export function triFloor(tabs, q, R) {
  let z = -Infinity;
  for (const k of tabs) {
    const dx = q[0] - k.c[0], dy = q[1] - k.c[1];
    if (Math.hypot(dx, dy) >= k.reach) continue;
    const along = Math.max(0, Math.abs(dx * k.t[0] + dy * k.t[1]) - R);
    const h = Math.min(k.peak, k.base + ((k.peak - k.base) / (k.tw / 2)) * (k.tw / 2 - along));
    z = Math.max(z, h);
  }
  return z;
}
