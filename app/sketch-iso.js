/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-iso.js — one U or V line of a surface of the Surfaces study, projected on a sketch plane as an ordinary spline
 * (0.15 MW.642; DOM-free). The projection is taken once: the curve is fixed like a projected edge and does not follow the
 * surface afterwards, so nothing new is kept in the part file.
 *
 *   dir 'u' = the line that runs along u (v held), dir 'v' = the line that runs along v (u held), as the Surfaces panel
 *   names them; share 0..1 = the place of the held parameter in its own range.
 */
import * as S from './sketch.js';
import * as FW from './sketch-follow.js';
import * as NS from './nurbs/surface.js';
import * as NC from './nurbs/curve.js';
import * as NP from './nurbs/project.js';
import { distinctKnots } from './nurbs/basis.js';
import { dot3 as dot, sub3 as sub, cross3 as cross } from './geom-vec.js';
import { t as tr } from './i18n.js';

/** The surfaces of the part's Surfaces study (the hidden ones too: a surface is often hidden once it has been used). */
export const surfacesOf = (part) => (part?.studies?.nurbs?.items || []).filter((i) => i.kind === 'surface' && i.surface);

/** The exact curve of the surface at that place. */
export function isoLine(surface, dir, share) {
  if (dir !== 'u' && dir !== 'v') throw new Error(tr('ui.sketch.surfline.err.dir'));
  if (!(typeof share === 'number' && share >= 0 && share <= 1)) throw new Error(tr('ui.sketch.surfline.err.place'));
  const [a, b] = dir === 'u' ? NS.domainV(surface) : NS.domainU(surface);
  // a curve that runs along u has v held: isoCurve(s, 'v', t)
  return NS.isoCurve(surface, dir === 'u' ? 'v' : 'u', share >= 1 ? b : a + (b - a) * share);
}

/** Many points along a curve: the same count in every knot span, so a fit sees each span. */
function samples(curve) {
  const [lo, hi] = NC.domain(curve);
  const ks = distinctKnots(curve.knots).map((k) => k.u).filter((u) => u >= lo && u <= hi);
  const n = Math.max(16, Math.ceil(640 / Math.max(1, ks.length - 1)));
  const out = [NC.point(curve, lo)];
  for (let i = 1; i < ks.length; i++) for (let j = 1; j <= n; j++) out.push(NC.point(curve, j === n ? ks[i] : ks[i - 1] + (ks[i] - ks[i - 1]) * j / n));
  return out;
}

/** Does a flat polyline lie on one straight line and turn back along it? (A curve seen edge-on that would cover itself.) */
function foldsBack(q, size) {
  let far = q[0], best = 0;
  for (const p of q) { const d = Math.hypot(p[0] - q[0][0], p[1] - q[0][1]); if (d > best) { best = d; far = p; } }
  const dx = (far[0] - q[0][0]) / best, dy = (far[1] - q[0][1]) / best;
  let up = false, down = false, prev = 0;
  for (const p of q) {
    const x = p[0] - q[0][0], y = p[1] - q[0][1];
    if (Math.abs(x * dy - y * dx) > 1e-6 * size) return false;
    const s = x * dx + y * dy;
    if (s > prev + 1e-9 * size) up = true; else if (s < prev - 1e-9 * size) down = true;
    prev = s;
  }
  return up && down;
}

/**
 * The spline the line projects to on `frame` {o, x, y}: { pts, closed, err, k, dense }. err = the largest distance (mm)
 * between the projected line and the spline. Refuses, in words, a line that has no drawable shape on this plane.
 */
export function isoShape(frame, surface, dir, share) {
  const pts3 = samples(isoLine(surface, dir, share));
  let len = 0;
  for (let i = 1; i < pts3.length; i++) len += Math.hypot(...sub(pts3[i], pts3[i - 1]));
  if (!(len > 1e-6)) throw new Error(tr('ui.sketch.surfline.err.point'));
  const dense = pts3.map((p) => { const d = sub(p, frame.o); return [dot(d, frame.x), dot(d, frame.y)]; });
  const size = Math.max(...dense.map((q) => Math.hypot(q[0] - dense[0][0], q[1] - dense[0][1])));
  if (!(size > 1e-6 * Math.max(1, len))) throw new Error(tr('ui.sketch.surfline.err.square'));
  if (foldsBack(dense, size)) throw new Error(tr('ui.sketch.surfline.err.folds'));
  const f = FW.fitFreeform(dense, {});
  return { pts: f.pts, closed: f.closed, err: f.err, k: f.k, dense };
}

/** Add the line to the sketch as a fixed spline. `item` = a surface item of the study ({ surface, trim? }). */
export function projectIsocurve(sk, frame, item, dir, share, { construction = false } = {}) {
  if (!item?.surface) throw new Error(tr('ui.sketch.surfline.err.gone'));
  const g = isoShape(frame, item.surface, dir, share);
  const id = S.addSpline(sk, g.pts, { kind: 'fit', closed: g.closed }).id;
  S.byId(sk, id).fitErr = g.err;
  S.addConstraint(sk, 'fix', [id]);
  if (construction) S.byId(sk, id).construction = true;
  return { made: [id], dropped: 0, kind: 'spline', err: g.err, trimmed: !!item.trim };
}

/**
 * The surface seen at the sketch point `q` (the sketch is viewed along its normal), the one nearest the viewer:
 * { item, shareU, shareV } or null. shareU / shareV = where the point lies in the surface's two ranges, 0..1.
 */
export function surfaceAt(frame, items, q) {
  const n = frame.n || cross(frame.x, frame.y);
  const at = [0, 1, 2].map((k) => frame.o[k] + frame.x[k] * q[0] + frame.y[k] * q[1]);
  const origin = at.map((v, k) => v + n[k] * 1e5), d = [-n[0], -n[1], -n[2]];
  let best = null;
  for (const item of items) {
    let hits;
    try { hits = NP.rayHit(item.surface, origin, d, null, { trim: item.trim || null }); } catch { hits = []; }
    for (const h of hits) {
      if (best && h.t >= best.t) continue;
      const [ua, ub] = NS.domainU(item.surface), [va, vb] = NS.domainV(item.surface);
      best = { t: h.t, item, shareU: (h.u - ua) / (ub - ua), shareV: (h.v - va) / (vb - va) };
    }
  }
  return best ? { item: best.item, shareU: best.shareU, shareV: best.shareV } : null;
}
