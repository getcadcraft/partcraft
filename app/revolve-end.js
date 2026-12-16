/* SPDX-License-Identifier: Apache-2.0 */
/**
 * revolve-end.js — 0.15 MW.652: where a Revolve ends. A typed angle (the default, nothing stored), or the angle at which the spin
 * reaches a face, a reference plane or a point. The builders (kernel.js mesh, krn-build.js exact, brep.js) work the angle out here
 * from what the feature refers to, so it follows that end on every rebuild. DOM-free.
 *
 *   f.end      absent = the typed angle · 'face' · 'plane' (f.upto, a PlaneRef) · 'point' (f.vertex, a PointRef)
 *   f.reverse  spin the other way
 *
 * The angle is the smallest positive spin, from the sketch, at which the whole profile is on the target. A plane (or a flat face)
 * is met at one angle only when it passes through the axis; a face must also cover the whole profile there.
 */
import * as V from './vec.js';
import { t } from './i18n.js';

export const REVOLVE_ENDS = ['angle', 'face', 'plane', 'point'];
export const revolveEndUsed = (f) => f.type === 'revolve' && (!!f.end || f.reverse === true);

const DEG = 180 / Math.PI;
/** A direction's angle from N towards W, in (0, 360]: 0 is a full turn. */
function turnOf(x, y) {
  const a = ((Math.atan2(y, x) * DEG) % 360 + 360) % 360;
  return a < 1e-7 || a > 360 - 1e-7 ? 360 : a;
}

function inLoops(loops, x, y) {
  let inside = false;
  for (const lp of loops) for (let i = 0, j = lp.length - 1; i < lp.length; j = i++) {
    const a = lp[i], b = lp[j];
    if ((a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) inside = !inside;
  }
  return inside;
}

/** Points that stand for the whole profile, in (r, z): the corners, the edge midpoints and a grid over the inside. */
function samples(loops) {
  const out = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const lp of loops) for (let i = 0; i < lp.length; i++) {
    const a = lp[i], b = lp[(i + 1) % lp.length];
    out.push(a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); y0 = Math.min(y0, a[1]); y1 = Math.max(y1, a[1]);
  }
  const n = 16;
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const x = x0 + ((i + 0.5) / n) * (x1 - x0), y = y0 + ((k + 0.5) / n) * (y1 - y0);
    if (inLoops(loops, x, y)) out.push([x, y]);
  }
  return out;
}

/**
 * Is every point of `pts` (2-D, in the half-plane at direction d: (s along d, z along U)) on a facet of the body that lies in the
 * plane through A with normal n?  `mesh` = { positions, indices }.
 */
function covered(mesh, pts, A, U, d, n, tol) {
  const P = mesh.positions, I = mesh.indices, tris = [];
  const vert = (i) => { const q = [P[i * 3] - A[0], P[i * 3 + 1] - A[1], P[i * 3 + 2] - A[2]]; return Math.abs(V.dot(q, n)) <= tol ? [V.dot(q, d), V.dot(q, U)] : null; };
  for (let t2 = 0; t2 < I.length; t2 += 3) {
    const a = vert(I[t2]), b = a && vert(I[t2 + 1]), c = b && vert(I[t2 + 2]);
    if (!c) continue;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) <= tol * tol) continue;
    tris.push(area > 0 ? [a, b, c] : [a, c, b]);
  }
  const on = (p, q) => q.every((a, i) => { const b = q[(i + 1) % 3], ex = b[0] - a[0], ey = b[1] - a[1]; return ex * (p[1] - a[1]) - ey * (p[0] - a[0]) >= -tol * Math.hypot(ex, ey); });
  return pts.every((p) => tris.some((q) => on(p, q)));
}

/**
 * The spin of a revolve. A = a point on the axis, U = the axis direction, N = the unit direction from the axis to the profile in the
 * sketch, loops = the profile as [r, z] polygons. how = { fail, plane(ref) → {o, n}, point(ref) → [x,y,z], mesh() → the body's
 * facets or null (the exact kernel: a face is then judged by its plane alone) }.
 * → { angle (degrees), back (true: the other way), found (true: the angle came from a face, plane or point) }
 */
export function revolveSpin(f, { A, U, N, loops }, how) {
  const back = f.reverse === true;
  if (!f.end) return { angle: f.angle, back, found: false };
  const W = V.mul(V.cross(U, N), back ? -1 : 1);
  const reach = Math.max(1, ...loops.flat().map((p) => Math.hypot(p[0], p[1])));
  if (f.end === 'point') {
    if (!f.vertex) how.fail(t('model.brep_design.vertex_pick'));
    const q = V.sub(how.point(f.vertex), A);
    const x = V.dot(q, N), y = V.dot(q, W);
    if (Math.hypot(x, y) <= 1e-7 * Math.max(reach, V.len(q))) how.fail(t('model.revolve_end.point_axis'));
    return { angle: turnOf(x, y), back, found: true };
  }
  if (!f.upto) how.fail(t('model.brep_design.upto_pick'));
  const pl = how.plane(f.upto);
  const n = V.norm(pl.n), off = V.sub(A, pl.o), scale = Math.max(reach, V.len(off));
  const why = f.end === 'face' ? 'model.revolve_end.face_miss' : 'model.revolve_end.plane_axis';
  if (Math.abs(V.dot(n, U)) > 1e-9 || Math.abs(V.dot(n, off)) > 1e-7 * scale) how.fail(t(why));
  const d = V.norm(V.cross(U, n));
  const hits = [d, V.mul(d, -1)].map((dir) => ({ dir, angle: turnOf(V.dot(dir, N), V.dot(dir, W)) })).sort((a, b) => a.angle - b.angle);
  if (f.end === 'face' && f.upto.kind === 'face') {
    const mesh = how.mesh?.();
    if (mesh) {
      const pts = samples(loops);
      const hit = hits.find((h) => covered(mesh, pts, A, U, h.dir, n, 1e-5 * scale));
      if (!hit) how.fail(t('model.revolve_end.face_miss'));
      return { angle: hit.angle, back, found: true };
    }
  }
  return { angle: hits[0].angle, back, found: true };
}

/** The sketch-side direction a reversed sweep starts from (N turned back by the angle), for builders that sweep forwards. */
export function sweepStart(U, N, spin) {
  if (!spin.back || Math.abs(spin.angle - 360) < 1e-9) return N;
  const a = spin.angle / DEG;
  return V.sub(V.mul(N, Math.cos(a)), V.mul(V.cross(U, N), Math.sin(a)));
}
