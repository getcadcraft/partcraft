/* SPDX-License-Identifier: Apache-2.0 */
/**
 * face-near.js — 0.16 MW.1458: the place on a face of an exact solid nearest a point, for a plane that touches the face there.
 * DOM-free. It reads the solid as the exact engine writes it (krn.nurbs: the document with the exact topology) and asks cc-nurbs for
 * the nearest point of the face's surface: a closed form on a plane, cylinder, cone, sphere or ring, a search on a free-form face.
 *
 *   faceNear(N, doc, k) → near(p) | null (no exact topology)       k = the face's index in the solid
 *   near(p) → { p, n (unit, out of the solid), inside (within the face's boundary), dist } | { why: 'axis' | 'center' | 'slope' }
 */
import * as V from './vec.js';

const REL = 1e-7;

export function faceNear(N, doc, k) {
  const sol = doc?.solids?.[0], br = sol?.brep;
  let face = br?.faces?.[k];
  if (!face) return null;
  const item = N.solid.facesOf(doc, sol.id)[k], rec = br.surfaces[face.s];
  // a solid written inside out (a negative volume: a revolved circle is one today) turns every `out` over
  const side = N.brep.measure(br).volume < 0 ? -1 : 1;
  face = { loops: face.loops, out: face.out * side };
  return (p) => (rec.kind === 'nurbs' ? freeNear(N, br, face, item, p) : analyticNear(N, br, face, item, rec, p));
}

function analyticNear(N, br, face, item, r, p) {
  const A = N.analytic;
  let q;
  if (r.kind === 'plane') q = A.project(r, p);
  else {
    const w = V.sub(p, r.o), tol = REL * Math.max(1, V.len(w), r.r || 0, r.R || 0);
    if (r.kind === 'sphere') { if (V.len(w) < tol) return { why: 'center' }; }
    else {
      const h = V.dot(w, r.z), rho = V.len(V.sub(w, V.mul(r.z, h)));
      if (r.kind === 'torus' && Math.hypot(rho - r.R, h) < tol) return { why: 'center' };
      if (rho < tol) return { why: r.kind === 'cone' && !(h * Math.cos(r.a) > tol) ? 'slope' : 'axis' };
    }
    q = A.project(r, p);
    if (r.kind === 'cone' && V.len(V.sub(q, r.o)) < tol) return { why: 'slope' };   // the tip
  }
  const n = V.mul(A.normalAt(r, q), face.out);
  return { p: q, n: V.norm(n), inside: inFace(N, br, face, item, q), dist: V.len(V.sub(p, q)) };
}

function freeNear(N, br, face, item, p) {
  const s = item.surface, c = N.surface.closestPoint(s, p), d = V.sub(p, c.point), dist = V.len(d);
  const m = N.surface.normal(s, c.u, c.v);
  if (!m || !(V.len(m) > 0.5)) return { why: 'slope' };
  const n = V.mul(V.norm(m), face.out);
  // the nearest point of the patch that is not square under p is on its rim: the true nearest place would be past it
  const square = dist < REL * N.surface.size(s) || V.len(V.cross(d, n)) <= 1e-5 * dist;
  return { p: c.point, n, inside: square && inFace(N, br, face, item, c.point), dist };
}

/** Is q (a point of the face's surface) within the face? On its boundary counts, and a seam is not a boundary. */
function inFace(N, br, face, item, q) {
  if (!face.loops.length) return true;   // a whole sphere or ring
  const s = item.surface, size = N.surface.size(s), tol = 1e-6 * Math.max(1, size);
  // on an edge of the face (the exact curves; the trim below is a polygon along them)
  for (const loop of face.loops) for (const ce of loop) {
    const e = br.edges[Math.abs(ce) - 1];
    if (N.analytic.segDist(e.c, e.t[0], e.t[1], q) <= tol) return true;
  }
  const c = N.surface.closestPoint(s, q);
  if (c.d > tol) return false;   // the face's patch does not reach there
  const U = N.surface.domainU(s), W = N.surface.domainV(s);
  const near = (x, [a, b]) => { const e = 1e-7 * (b - a); return x - a < e ? [a + e, b - e] : b - x < e ? [b - e, a + e] : [x]; };   // both sides of a seam
  let us = near(c.u, U), vs = near(c.v, W);
  // at a pole every u (or v) is the same point
  const same = (a, b) => V.len(V.sub(a, b)) <= tol;
  const span = ([a, b]) => Array.from({ length: 16 }, (_, i) => a + (b - a) * (i + 0.5) / 16);
  if (same(N.surface.point(s, U[0], c.v), q) && same(N.surface.point(s, (U[0] + U[1]) / 2, c.v), q)) us = span(U);
  if (same(N.surface.point(s, c.u, W[0]), q) && same(N.surface.point(s, c.u, (W[0] + W[1]) / 2), q)) vs = span(W);
  return us.some((u) => vs.some((v) => N.trim.contains(s, item.trim || null, u, v)));
}
