/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-finished.js — 0.16 MW.1157: what the finished-part view is made of, as plain data (DOM-free, tested in Node).
 *   finishedParts(paths, stock, sheet) → { frameHoles, raised, tabs }
 *     frameHoles  loops cut through the board's frame (outside channels; inside openings not already inside one)
 *     raised      for a drawing: { outline, holes, z } the part's raised outline with the inside openings cut out
 *     tabs        { poly, z0, z1, ridge? } bridges, each from its own contour's path and cut view (ridge: a triangular one)
 *   pinHoles(pins, dia, n) → one polygon of n ≥ 32 sides per pin
 * A cut view is { grow, inside, z, tabTop, tabW, tabH, R, outline, channel }; an inside one with an empty channel draws nothing.
 */
const area = (l) => { let a = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
export function inLoop(l, q) {
  let c = false;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    const a = l[i], b = l[j];
    if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
/** A cut view that has a shape to show. */
export const usableView = (c) => !!c && (c.grow || c.inside) && Array.isArray(c.channel) && c.channel.length > 0;
/** Point and direction at share s of a tab view's loop. */
function onLoop(v, s) {
  const pts = v.pts, cum = [0];
  for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; cum.push(cum[k] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const tot = cum[cum.length - 1], at = (((s % 1) + 1) % 1) * tot;
  let k = 0;
  while (k < pts.length - 1 && cum[k + 1] < at) k++;
  const a = pts[k], b = pts[(k + 1) % pts.length], l = cum[k + 1] - cum[k] || 1, u = (at - cum[k]) / l;
  return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
}
export function finishedParts(paths, stock, sheet = false) {
  const out = { frameHoles: [], raised: [], tabs: [] };
  const grows = [], insides = [];
  for (const p of paths || []) {
    const cvs = (p.info && p.info.cutView) || [];
    cvs.forEach((c, i) => { if (usableView(c)) (c.grow ? grows : insides).push(c); });
  }
  const free = (loop) => !grows.some((g) => g.channel.some((ch) => inLoop(ch, loop[0])));
  for (const g of grows) out.frameHoles.push(...g.channel);
  for (const c of insides) for (const o of c.outline) if (free(o)) out.frameHoles.push(o);
  if (sheet) for (const g of grows) for (const o of g.outline) {
    const holes = [];
    for (const c of insides) for (const h of c.outline) if (inLoop(o, h[0])) holes.push(h);
    out.raised.push({ outline: o, holes, z: g.z });
  }
  const z0 = stock.min[2];
  for (const p of paths || []) {
    const cvs = (p.info && p.info.cutView) || [];
    for (const v of (p.info && p.info.tabView) || []) {
      const cv = cvs[v.cv >= 0 && v.cv != null ? v.cv : 0];
      if (!usableView(cv)) continue;
      const half = cv.tabW / 2, R = cv.R;
      for (const x of v.tabs) {
        if (x.why) continue;
        const c = onLoop(v, x.s), n = [-c.dir[1], c.dir[0]];
        const q = (a, b) => [c.p[0] + c.dir[0] * a + n[0] * b, c.p[1] + c.dir[1] * a + n[1] * b];
        // 0.16 MW.1753: a triangular tab peaks along its middle line; `ridge` is that line
        out.tabs.push({ poly: [q(-half, -R), q(half, -R), q(half, R), q(-half, R)], z0: Math.max(z0, cv.tabTop - cv.tabH), z1: cv.tabTop, ...(cv.tri ? { ridge: [q(0, -R), q(0, R)] } : {}) });
      }
    }
  }
  return out;
}
const PHASE = 0.0137;   // no corner of the polygon sits exactly on a line through the centre (a hole on the channel's edge would touch it at a point)
export function pinHoles(pins, dia, n = 32) {
  const N = Math.max(32, n | 0), r = dia / 2;
  return (pins || []).map(([x, y]) => Array.from({ length: N }, (_, i) => [x + r * Math.cos((2 * Math.PI * i) / N + PHASE), y + r * Math.sin((2 * Math.PI * i) / N + PHASE)]));
}

// ---------------------------------------------------------------- holes that overlap (a pin hole that reaches over the cut channel)
const ccw = (l) => (area(l) < 0 ? l.slice().reverse() : l);
const segHit = (p, p2, q, q2) => {
  const d = (p2[0] - p[0]) * (q2[1] - q[1]) - (p2[1] - p[1]) * (q2[0] - q[0]);
  if (Math.abs(d) < 1e-14) return null;
  const t = ((q[0] - p[0]) * (q2[1] - q[1]) - (q[1] - p[1]) * (q2[0] - q[0])) / d, u = ((q[0] - p[0]) * (p2[1] - p[1]) - (q[1] - p[1]) * (p2[0] - p[0])) / d;
  return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9 ? { t, u, p: [p[0] + t * (p2[0] - p[0]), p[1] + t * (p2[1] - p[1])] } : null;
};
/** The union of two simple loops (any orientation) when their outlines cross: one loop. null when they do not cross (one holds the other, or they are apart). */
function unionOfTwo(A0, B0) {
  const A = ccw(A0), B = ccw(B0), cross = [];
  // each loop as a list of points with the crossings put in order along every edge
  const withCuts = (L, other, which) => {
    const out = [];
    for (let i = 0; i < L.length; i++) {
      const a = L[i], b = L[(i + 1) % L.length], hits = [];
      for (let j = 0; j < other.length; j++) { const h = segHit(a, b, other[j], other[(j + 1) % other.length]); if (h) hits.push({ t: h.t, p: h.p, at: j }); }
      hits.sort((x, y) => x.t - y.t);
      out.push({ p: a, x: false });
      for (const h of hits) { out.push({ p: h.p, x: true }); cross.push(which); }
    }
    return out;
  };
  const LA = withCuts(A, B, 'a'), LB = withCuts(B, A, 'b');
  if (!LA.some((q) => q.x)) return null;
  // walk: along A outside B; at a crossing go on along B outside A; and back
  const outsideB = (p) => !inLoop(B, p), outsideA = (p) => !inLoop(A, p);
  const startI = LA.findIndex((q) => !q.x && outsideB(q.p));
  if (startI < 0) return null;
  const out = [];
  let list = LA, other = LB, i = startI, onA = true, guard = 0;
  const pos = (L, p) => L.findIndex((q) => q.x && Math.abs(q.p[0] - p[0]) < 1e-9 && Math.abs(q.p[1] - p[1]) < 1e-9);
  while (guard++ < 20000) {
    const q = list[i];
    out.push(q.p);
    const nxt = (i + 1) % list.length, nq = list[nxt];
    if (nq.x) {
      // at a crossing: step onto it, then go on along the other loop
      out.push(nq.p);
      const j = pos(other, nq.p);
      if (j < 0) return null;
      list = list === LA ? LB : LA; other = list === LA ? LB : LA; onA = !onA; i = j;
      const after = list[(i + 1) % list.length].p;
      // the other loop must go on OUTSIDE the first one: if not, this crossing is an exit: stay on the first loop
      const probe = [(nq.p[0] + after[0]) / 2, (nq.p[1] + after[1]) / 2];
      if ((onA ? !inLoop(B, probe) : !inLoop(A, probe)) === false) { list = list === LA ? LB : LA; other = list === LA ? LB : LA; onA = !onA; i = pos(list, nq.p); }
    }
    i = (i + 1) % list.length;
    if (list === LA && i === startI) break;
    if (out.length > 20000) return null;
  }
  return out.length >= 3 ? out : null;
}
/** Holes that overlap are one hole (a pin hole that reaches over the channel); a hole inside another is dropped. Keeps the rest as they are. */
export function mergeHoles(holes) {
  let list = holes.map((h) => h.slice());
  for (let round = 0; round < 50; round++) {
    let changed = false;
    outer: for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const u = unionOfTwo(list[i], list[j]);
      if (u) { list.splice(j, 1); list[i] = u; changed = true; break outer; }
      if (inLoop(list[i], list[j][0]) && list[j].every((q) => inLoop(list[i], q))) { list.splice(j, 1); changed = true; break outer; }
      if (inLoop(list[j], list[i][0]) && list[i].every((q) => inLoop(list[j], q))) { list.splice(i, 1); changed = true; break outer; }
    }
    if (!changed) break;
  }
  return list;
}
