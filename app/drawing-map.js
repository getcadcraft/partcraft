/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-map.js (0.12 ORS4.12): the mapping between a placed view on a sheet and the model. DOM-free, 64-bit floats.
 *
 * View coordinates (u, v) are model millimetres seen along the view's direction (u to the view's right, v up); for a model
 * point p, u = p · basis.right and v = p · basis.up, so the model's origin is (0, 0) in every view. The sheet is
 * millimetres from its lower-left corner. A broken view is piecewise linear along an axis: the part between a break's
 * `from` and `to` takes BREAK_GAP millimetres on paper. Everything on a sheet that points at the part (dimensions, notes,
 * balloons) is stored in view coordinates and put on paper through this map, so it follows the view when it is moved,
 * rescaled, broken or sent to another sheet.
 *
 *   viewMap({ id, x, y, s, box, basis, breaks, … }) → {
 *     …the fields, w, h (paper size, mm),
 *     toSheet(u, v) → [x, y]          fromSheet(x, y) → [u, v]       (each the exact inverse of the other)
 *     project(p) → [u, v] | null      a model point seen in this view (null: a flat pattern has no model basis)
 *     modelToSheet(p) → [x, y] | null
 *     ray(u, v) → { o, d } | null     the model line seen end-on at (u, v): o + k·d, d toward the viewer
 *     hidden(u, v) → boolean          inside a stretch a break takes away
 *     split(segs) → segs              view segments with the broken-away stretches cut out
 *   }
 */
import * as V from './vec.js';

export const BREAK_GAP = 6;   // mm on paper

function axisMap(start, s, breaks) {
  const bs = breaks.filter((b) => b.to > b.from).sort((a, b) => a.from - b.from);
  /** paper millimetres from `start` to model coordinate c */
  const fwd = (c) => {
    let p = (c - start) * s;
    for (const b of bs) {
      if (c <= b.from) break;
      const full = (b.to - b.from) * s;
      const inside = Math.min(c, b.to) - b.from;
      p -= inside * s - inside / (b.to - b.from) * Math.min(BREAK_GAP, full);
    }
    return p;
  };
  const inv = (p) => {
    // the knots of the piecewise-linear map, in order
    let c0 = start, p0 = 0;
    for (const b of bs) {
      const a = fwd(b.from);
      if (p <= a) return c0 + (p - p0) / s;
      const z = fwd(b.to);
      if (p <= z) return b.from + (p - a) / (z - a) * (b.to - b.from);
      c0 = b.to; p0 = z;
    }
    return c0 + (p - p0) / s;
  };
  return { fwd, inv, breaks: bs };
}

export function viewMap(e) {
  const { x, y, s, box } = e;
  const breaks = e.breaks || [];
  const U = axisMap(box.u0, s, breaks.filter((b) => b.axis === 'u'));
  const W = axisMap(box.v0, s, breaks.filter((b) => b.axis === 'v'));
  const toSheet = (u, v) => [x + U.fwd(u), y + W.fwd(v)];
  const fromSheet = (X, Y) => [U.inv(X - x), W.inv(Y - y)];
  const project = (p) => (e.basis ? [V.dot(p, e.basis.right), V.dot(p, e.basis.up)] : null);
  const modelToSheet = (p) => { const q = project(p); return q ? toSheet(q[0], q[1]) : null; };
  const ray = (u, v) => (e.basis ? { o: V.add(V.mul(e.basis.right, u), V.mul(e.basis.up, v)), d: [...e.basis.dir] } : null);
  const inGap = (list, c) => list.some((b) => c > b.from + 1e-9 && c < b.to - 1e-9);
  const hidden = (u, v) => inGap(U.breaks, u) || inGap(W.breaks, v);
  const split = (segs) => splitAtBreaks(segs, breaks);
  return { ...e, breaks, w: U.fwd(box.u1), h: W.fwd(box.v1), toSheet, fromSheet, project, modelToSheet, ray, hidden, split };
}

/** Segments [u1,v1,u2,v2] with every stretch inside a break removed. */
export function splitAtBreaks(segs, breaks) {
  let out = segs;
  for (const b of breaks || []) {
    const i = b.axis === 'u' ? 0 : 1;
    const next = [];
    for (const g of out) {
      const a = g[i], z = g[i + 2];
      const lo = Math.min(a, z), hi = Math.max(a, z);
      if (hi <= b.from || lo >= b.to) { next.push(g); continue; }
      const at = (c) => { const k = (c - a) / (z - a); return [g[0] + (g[2] - g[0]) * k, g[1] + (g[3] - g[1]) * k]; };
      const keep = (p, q) => { if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-9) next.push([p[0], p[1], q[0], q[1]]); };
      if (lo < b.from) { const p = a < z ? [g[0], g[1]] : [g[2], g[3]]; keep(p, at(b.from)); }
      if (hi > b.to) { const q = a < z ? [g[2], g[3]] : [g[0], g[1]]; keep(at(b.to), q); }
    }
    out = next;
  }
  return out;
}

/** The paper size of a view at a scale, with its breaks. */
export function paperSize(box, s, breaks) {
  const m = viewMap({ x: 0, y: 0, s, box, breaks });
  return [m.w, m.h];
}
