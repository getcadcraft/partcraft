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
