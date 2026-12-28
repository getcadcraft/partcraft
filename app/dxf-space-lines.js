/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dxf-space-lines.js — the curves a DXF with heights would add, as points to draw (MW.1693). DOM-free, Node-testable.
 * One entry per thing that would be added, so a count of entries is the count the summary states. Lengths in mm, x y z as in the file.
 *
 *   sketchLines(sk)          a 3D sketch (sketch3d.js): every line, arc, circle and spline
 *   curveLines(curves)       loose curves ([{ curve: nurbs }]): the curve itself sampled, never its control points
 *   boundsOf(lines)          { min: [x, y, z], max: [x, y, z] } | null
 * Arcs and circles are sampled on the true circle with the points that are farthest along x, y and z among the samples, so the
 * box and the height range of what is drawn are exact.
 */
import * as S3 from './sketch3d.js';
import * as A from './sketch3d-arc.js';
import * as C from './nurbs/curve.js';

const TAU = Math.PI * 2;
const STEP = TAU / 96;   // an arc looks round

/** Points on an arc (a → b about n) or a whole circle, center c, radius r. */
export function arcPoints(c, n, r, a, sweep) {
  const x = a ? A.unit(A.sub(a, c)) : A.frameOfNormal(n).x, y = A.unit(A.cross(A.unit(n), x));
  const angles = [0, sweep];
  const steps = Math.max(2, Math.ceil(sweep / STEP));
  for (let i = 1; i < steps; i++) angles.push(sweep * i / steps);
  for (let k = 0; k < 3; k++) {
    const peak = Math.atan2(y[k], x[k]);
    for (const q of [peak, peak + Math.PI]) { const t = ((q % TAU) + TAU) % TAU; if (t < sweep) angles.push(t); }
  }
  angles.sort((u, v) => u - v);
  return angles.map((t) => [0, 1, 2].map((k) => c[k] + r * (Math.cos(t) * x[k] + Math.sin(t) * y[k])));
}

export function sketchLines(sk) {
  if (!sk) return [];
  const out = [], at = new Map(sk.points.map((p) => [p.id, [p.x, p.y, p.z]]));
  for (const l of sk.lines) out.push({ kind: 'line', pts: [at.get(l.a), at.get(l.b)] });
  for (const k of ['arcs', 'circles']) for (const e of sk[k] || []) {
    const g = S3.curveGeometry(sk, e.id);
    out.push({ kind: k === 'arcs' ? 'arc' : 'circle', pts: arcPoints(g.c, g.n, g.r, g.a, g.sweep) });
  }
  const splines = sk.splines || [];
  const per = splines.length > 200 ? 8 : 24;
  for (const s of splines) out.push({ kind: 'spline', pts: S3.curvePoints(S3.splineCurve(sk, s, (id) => at.get(id)), per) });
  return out;
}

export function curveLines(curves) {
  if (!curves?.length) return [];
  const rough = boundsOf(curves.map((c) => ({ pts: c.curve.cvs })));
  const tol = Math.max(1e-6, Math.hypot(...[0, 1, 2].map((k) => rough.max[k] - rough.min[k])) * 2e-4);
  const maxSegs = Math.max(16, Math.min(4096, Math.floor(200000 / curves.length)));
  return curves.map(({ curve }) => {
    if (curve.deg === 1 && !curve.w) return { kind: 'curve', pts: curve.cvs };
    return { kind: 'curve', pts: C.tessellate(curve, { tol, maxSegs }).points };
  });
}

export function boundsOf(lines) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const l of lines) for (const p of l.pts) for (let k = 0; k < 3; k++) { if (p[k] < min[k]) min[k] = p[k]; if (p[k] > max[k]) max[k] = p[k]; }
  return min[0] <= max[0] ? { min, max } : null;
}
