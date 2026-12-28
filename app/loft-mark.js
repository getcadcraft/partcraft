/* SPDX-License-Identifier: Apache-2.0 */
/**
 * loft-mark.js — the words' numbers and the view's mark for a loft that cannot be built (loft-cross.js finds the place).
 * It must not import brep.js: brep-design.js imports this file, and the workers cannot link modules that import each other in a circle.
 *   at = { p: [x, y, z] world, x, y: unit axes of the mark's plane, r: radius of the mark in mm, sketch: id }
 */
import { pointXY, extent, tessArc, tessCircle, splineCurve, curveBS } from './sketch.js';
import * as SP from './sketch-spline.js';
import { withDerived } from './sketch-block.js';
import { sectionCrossing, sampleSection, sampleByLength, twistCrossing } from './loft-cross.js';
import * as V from './vec.js';

/** Every non-construction curve of a sketch as a polyline, for loft-cross.js → { paths, tol }. A curve with no size is left out. */
export function outlinePaths(sk) {
  sk = withDerived(sk);
  const tol = 1e-6 * Math.max(1, extent(sk)) * 10, paths = [];
  for (const e of sk.entities) {
    if (e.construction) continue;
    try {
      if (e.type === 'circle') { const p = tessCircle(pointXY(sk, e.c), e.r, 128); if (e.r > tol) paths.push([...p, p[0]]); }
      else if (e.type === 'line') paths.push([pointXY(sk, e.p1), pointXY(sk, e.p2)]);
      else if (e.type === 'arc') paths.push(tessArc(sk, e, 128));
      else if (e.type === 'spline') paths.push(SP.tessellate(splineCurve(sk, e), 32));
      else if (e.type === 'ellipse' || e.type === 'conic') paths.push(SP.tessellate(curveBS(sk, e), 32));
    } catch { /* a curve that cannot be made is reported by profileCurves */ }
  }
  return { paths: paths.filter((p) => p.length > 1 && p.some((q) => Math.hypot(q[0] - p[0][0], q[1] - p[0][1]) > tol)), tol };
}

const num = (v) => +(Math.abs(v) < 5e-4 ? 0 : v).toFixed(3);
const sizeOf = (paths) => { let w = 0; const a = paths[0]?.[0]; for (const p of paths) for (const q of p) w = Math.max(w, Math.hypot(q[0] - a[0], q[1] - a[1])); return w; };

export function sectionMark(sk, frame, sf, n) {
  const { paths, tol } = outlinePaths(sk);
  const uv = paths.length ? sectionCrossing(paths, tol) : null;
  if (!uv) return null;
  return { vars: { n, name: sf.name, x: num(uv[0]), y: num(uv[1]) }, at: { p: V.toWorld(frame, uv[0], uv[1]), x: frame.x, y: V.cross(frame.n, frame.x), r: Math.max(0.5, 0.06 * sizeOf(paths)), sketch: sf.id } };
}

/** `secs` = [{ sf, frame, segs }] in loft order, each running the same way round; `dir` = the way from the first to the last. */
export function twistMark(secs, dir) {
  const W = (s, p) => V.toWorld(s.frame, p[0], p[1]);
  const isCircle = (s) => s.segs.length === 1 && s.segs[0].type === 'circle';
  const lead = secs.find((s) => !isCircle(s));
  const first = lead ? V.sub(W(lead, lead.segs[0].a), lead.centre) : secs[0].frame.x;
  // the same start corner the loft uses: the piece (or the angle of a circle) nearest the first section that has corners
  const matched = (s) => {
    if (s.pts) return s;
    if (isCircle(s)) {
      const sg = s.segs[0], n = V.mul(s.frame.n, V.dot(s.frame.n, dir) > 0 ? 1 : -1), x = V.norm(V.sub(first, V.mul(n, V.dot(first, n)))), y = V.cross(n, x), c = W(s, sg.c);
      return { ...s, round: (m) => Array.from({ length: m }, (_, k) => V.add(c, V.add(V.mul(x, sg.r * Math.cos((2 * Math.PI * k) / m)), V.mul(y, sg.r * Math.sin((2 * Math.PI * k) / m))))) };
    }
    if (s.pts || !lead || s === lead) return s;   // MW.1770: loops already matched by the loft's matching points
    let k = 0, bd = Infinity;
    const from = W(lead, lead.segs[0].a);
    s.segs.forEach((sg, j) => { const d = V.len(V.sub(W(s, sg.a), from)); if (d < bd) { bd = d; k = j; } });
    return { ...s, segs: [...s.segs.slice(k), ...s.segs.slice(0, k)] };
  };
  const list = secs.map(matched);
  for (let i = 0; i + 1 < list.length; i++) {
    const a = list[i], b = list[i + 1], equal = !a.round && !b.round && a.segs.length === b.segs.length;
    const N = equal ? 16 * a.segs.length : 96;
    const pts = (s) => (s.pts ? s.pts : s.round ? s.round(N) : (equal ? sampleSection(s.segs, 16) : sampleByLength(s.segs, N)).map((p) => W(s, p)));
    // between parallel planes the outline in between lies in a parallel plane: look along their normal, however far the loft leans
    const look = Math.abs(V.dot(a.frame.n, b.frame.n)) > 1 - 1e-9 ? a.frame.n : dir;
    const A = pts(a), B = pts(b), hit = twistCrossing(A, B, look);
    if (!hit) continue;
    let w = 0;
    for (const p of A) w = Math.max(w, V.len(V.sub(p, A[0])));
    return { vars: { a: i + 1, b: i + 2, first: a.sf.name, second: b.sf.name }, at: { p: hit, x: a.frame.x, y: V.cross(a.frame.n, a.frame.x), r: Math.max(0.5, 0.06 * w), sketch: a.sf.id } };
  }
  return null;
}
