/* SPDX-License-Identifier: Apache-2.0 */
/**
 * loft-neighbor.js — which way a loft leaves a section when it is to run on tangent to the faces beside it (DOM-free).
 *
 * The section lies on edges of the part (the top of a neck). The faces that touch the point, other than a face lying in the
 * section's own plane, give the direction: one face, the direction in its tangent plane square to the section; two faces that meet
 * at a corner, the line their tangent planes share.
 *
 *   tangentAway([topology], point, sectionTangent, sectionNormal, sectionName) → unit vector (either sense)
 *     topology = { vertices, edges: [{ c, t }], faces: [{ s, loops }] } as the exact engines write it
 */
import * as V from './vec.js';
import * as C from './nurbs/curve.js';
import * as SU from './nurbs/surface.js';
import { ccCurve, ccSurface } from './kernel-smlib/convert.js';
import { LoftRefuse } from './loft-guided.js';

const TAU = 2 * Math.PI;

/** Distance of p from the piece of the curve the edge uses. */
function edgeDistance(e, p) {
  const c = e.c, [t0, t1] = e.t;
  if (c.kind === 'line') {
    const dd = V.dot(c.d, c.d), t = Math.min(t1, Math.max(t0, V.dot(V.sub(p, c.p), c.d) / dd));
    return V.len(V.sub(p, V.add(c.p, V.mul(c.d, t))));
  }
  if (c.kind === 'circle' || c.kind === 'ellipse') {
    const q = V.sub(p, c.c), at = (t) => V.add(c.c, V.add(V.mul(c.x, c.a * Math.cos(t)), V.mul(c.y, c.b * Math.sin(t))));
    let t = Math.atan2(V.dot(q, c.y) / c.b, V.dot(q, c.x) / c.a);
    t += TAU * Math.ceil((t0 - t) / TAU - 1e-9);
    return Math.min(...(t <= t1 + 1e-9 ? [t] : [t0, t1]).map((u) => V.len(V.sub(p, at(u)))));
  }
  if (c.kind === 'nurbs') return V.len(V.sub(p, C.closestParam(ccCurve(c), p).point));
  return Infinity;
}

/** (u, v) of the surface's point nearest p: a grid, then ever smaller steps round the best (p lies on the face here). */
function nearest(sf, p) {
  const [ua, ub] = SU.domainU(sf), [va, vb] = SU.domainV(sf), d = (u, v) => V.len(V.sub(SU.point(sf, u, v), p));
  let best = [ua, va, Infinity];
  const put = (u, v) => { const x = Math.min(ub, Math.max(ua, u)), y = Math.min(vb, Math.max(va, v)), l = d(x, y); if (l < best[2]) best = [x, y, l]; };
  for (let i = 0; i <= 32; i++) for (let j = 0; j <= 32; j++) put(ua + ((ub - ua) * i) / 32, va + ((vb - va) * j) / 32);
  let hu = (ub - ua) / 32, hv = (vb - va) / 32;
  for (let k = 0; k < 40; k++) {
    const [u, v] = best;
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) put(u + i * hu, v + j * hv);
    hu /= 2;
    hv /= 2;
  }
  return best;
}

/** The unit normal of a face's surface at p (either sense), or null when this surface is not read. */
function normalAt(s, p) {
  if (s.kind === 'plane') return V.norm(V.cross(s.x, s.y));
  if (s.kind === 'nurbs') { const sf = ccSurface(s), [u, v] = nearest(sf, p); return SU.normal(sf, u, v); }
  const q = V.sub(p, s.o);
  if (s.kind === 'sphere') return V.norm(q);
  const z = V.norm(s.z), radial = V.norm(V.sub(q, V.mul(z, V.dot(q, z))));
  if (s.kind === 'cylinder') return radial;
  if (s.kind === 'cone') return V.norm(V.sub(V.mul(radial, Math.cos(s.a)), V.mul(z, Math.sin(s.a))));
  if (s.kind === 'torus') return V.norm(V.sub(q, V.mul(radial, s.R)));
  return null;
}

export function tangentAway(topologies, point, along, across, name) {
  const size = Math.max(1, ...point.map(Math.abs)), tol = 1e-5 * size, found = [];
  for (const tp of topologies || []) {
    for (const face of tp.faces) {
      if (!face.loops.some((L) => L.some((ce) => edgeDistance(tp.edges[Math.abs(ce) - 1], point) <= tol))) continue;
      const n = normalAt(face.s, point);
      if (!n || Math.abs(V.dot(n, V.norm(across))) > Math.cos(0.01)) continue;   // the face the section itself lies on
      if (!found.some((m) => Math.abs(V.dot(m, n)) > Math.cos(0.01))) found.push(n);
    }
  }
  if (!found.length) throw new LoftRefuse('no_face', { section: name });
  const d = found.length > 1 ? V.cross(found[0], found[1]) : V.cross(found[0], along);
  if (!(V.len(d) > 1e-9)) throw new LoftRefuse('no_face', { section: name });
  return V.norm(d);
}
