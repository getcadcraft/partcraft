/* SPDX-License-Identifier: Apache-2.0 */
/**
 * loft-cross.js — why a loft section cannot be lofted, with the place (no kernel, no DOM).
 *
 *   sectionCrossing(paths, tol)  → [u, v] or null: where the outline drawn by the polylines crosses or touches itself
 *   sampleSection(segs, n)       → n points per piece along the outline's pieces in order (sketch coordinates)
 *   sampleByLength(segs, n)      → n points spread evenly by length round the outline
 *   twistCrossing(A, B, dir)     → [x, y, z] or null: A and B are matched points round two neighboring sections; the place where
 *                                  the outline in between crosses itself or closes up (the lines joining them cross)
 */
import { selfCrossing } from './curve-wall.js';
import * as SP from './sketch-spline.js';

const TAU = 2 * Math.PI;

/** `paths` = one polyline per drawn curve; a closed curve repeats its first point at the end. Curves that share an end are joined there. */
export function sectionCrossing(paths, tol) {
  const nodes = [], degree = [];
  const node = (p) => {
    for (let i = 0; i < nodes.length; i++) if (Math.hypot(nodes[i][0] - p[0], nodes[i][1] - p[1]) <= tol) return i;
    nodes.push(p); degree.push(0);
    return nodes.length - 1;
  };
  const segs = [];
  let inner = -1;
  for (const path of paths) {
    let from = node(path[0]);
    for (let i = 1; i < path.length; i++) {
      const last = i === path.length - 1, to = last ? node(path[i]) : inner--;   // only curve ends are shared between curves
      const a = from >= 0 ? nodes[from] : path[i - 1], b = to >= 0 ? nodes[to] : path[i];
      segs.push({ a, b, n0: from, n1: to });
      if (i === 1) degree[from]++;
      if (last) degree[to]++;
      from = to;
    }
  }
  const joint = degree.findIndex((d) => d >= 4);   // four curve ends in one point: two lobes of the outline meet there
  if (joint >= 0) return nodes[joint].slice();
  const eps = tol * 1e-2;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const off = (a, b, p) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)); return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy); };
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    for (let j = i + 1; j < segs.length; j++) {
      const q = segs[j];
      if (s.n0 === q.n0 || s.n0 === q.n1 || s.n1 === q.n0 || s.n1 === q.n1) continue;
      if (Math.max(s.a[0], s.b[0]) < Math.min(q.a[0], q.b[0]) - eps || Math.max(q.a[0], q.b[0]) < Math.min(s.a[0], s.b[0]) - eps) continue;
      if (Math.max(s.a[1], s.b[1]) < Math.min(q.a[1], q.b[1]) - eps || Math.max(q.a[1], q.b[1]) < Math.min(s.a[1], s.b[1]) - eps) continue;
      const d1 = cross(s.a, s.b, q.a), d2 = cross(s.a, s.b, q.b), d3 = cross(q.a, q.b, s.a), d4 = cross(q.a, q.b, s.b);
      if (d1 * d2 < 0 && d3 * d4 < 0) { const u = d3 / (d3 - d4); return [s.a[0] + u * (s.b[0] - s.a[0]), s.a[1] + u * (s.b[1] - s.a[1])]; }
      for (const [a, b, p] of [[s.a, s.b, q.a], [s.a, s.b, q.b], [q.a, q.b, s.a], [q.a, q.b, s.b]]) if (off(a, b, p) <= eps) return p.slice();
    }
  }
  return null;
}

/** The point at t in 0..1 along one piece of an outline ({ type: 'line'|'arc'|'circle'|'spline', a, b, c, r, mid, bs }). */
function pieceAt(s) {
  if (s.type === 'line') return (t) => [s.a[0] + t * (s.b[0] - s.a[0]), s.a[1] + t * (s.b[1] - s.a[1])];
  if (s.type === 'arc' || s.type === 'circle') {
    let a0 = 0, sweep = TAU;
    if (s.type === 'arc') {
      const at = (p) => Math.atan2(p[1] - s.c[1], p[0] - s.c[0]), turn = (v) => ((v % TAU) + TAU) % TAU;
      a0 = at(s.a);
      const m = turn(at(s.mid) - a0), e = turn(at(s.b) - a0);
      sweep = m < e ? e : e - TAU;   // counterclockwise when the middle comes before the end
      // a piece taken backwards keeps its middle, so this holds either way round
    }
    return (t) => [s.c[0] + s.r * Math.cos(a0 + t * sweep), s.c[1] + s.r * Math.sin(a0 + t * sweep)];
  }
  const pts = SP.tessellate(s.bs, 64);
  return (t) => {
    const x = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(x)), u = x - i;
    return [pts[i][0] + u * (pts[i + 1][0] - pts[i][0]), pts[i][1] + u * (pts[i + 1][1] - pts[i][1])];
  };
}

export function sampleSection(segs, n = 16) {
  return segs.flatMap((s) => { const at = pieceAt(s); return Array.from({ length: n }, (_, k) => at(k / n)); });
}

export function sampleByLength(segs, n = 96) {
  const fine = sampleSection(segs, 64);
  fine.push(fine[0]);
  const len = [0];
  for (let i = 1; i < fine.length; i++) len.push(len[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const total = len[len.length - 1];
  let i = 1;
  return Array.from({ length: n }, (_, k) => {
    const s = (total * k) / n;
    while (i < len.length - 1 && len[i] < s) i++;
    const u = len[i] > len[i - 1] ? (s - len[i - 1]) / (len[i] - len[i - 1]) : 0;
    return [fine[i - 1][0] + u * (fine[i][0] - fine[i - 1][0]), fine[i - 1][1] + u * (fine[i][1] - fine[i - 1][1])];
  });
}

export function twistCrossing(A, B, dir) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => { const l = Math.sqrt(dot(a, a)) || 1; return a.map((v) => v / l); };
  const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const n = unit(dir), x = unit(crs(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), y = crs(n, x);
  const flat = (P) => P.map((p) => [dot(p, x), dot(p, y)]);
  const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + (a[0] - p[0][0]) * (b[1] - p[0][1]) - (b[0] - p[0][0]) * (a[1] - p[0][1]); }, 0) / 2;
  const a0 = area(flat(A)), a1 = area(flat(B)), least = Math.min(Math.abs(a0), Math.abs(a1));
  for (let k = 1; k < 20; k++) {
    const u = k / 20, P = A.map((a, i) => a.map((v, j) => v + u * (B[i][j] - v))), q = flat(P);
    const centre = [0, 1, 2].map((j) => P.reduce((s, p) => s + p[j], 0) / P.length);
    if (Math.abs(area(q)) <= 1e-3 * least) return centre;   // the outline in between closes up to a point or a line
    const hit = selfCrossing(q, true);
    if (hit) { const h = dot(centre, n); return [0, 1, 2].map((j) => x[j] * hit[0] + y[j] * hit[1] + n[j] * h); }
  }
  return null;
}
