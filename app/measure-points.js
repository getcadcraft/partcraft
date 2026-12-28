/* SPDX-License-Identifier: Apache-2.0 */
/**
 * measure-points.js — how far points lie inside or outside a body (0.16 MW.1252; DOM-free).
 *
 *   bodyShape(build, { tris, matrix }) → { tri (9 numbers per triangle, world), tree, size, closed, curved, exactBuild }
 *       tris: the body's triangles of build.mesh (all without it); matrix places an assembly's part.
 *   signedDistances(build, points, { tris, matrix, exact, shape }) → [{ p, d, near, inside, approximate }]
 *       p world [x, y, z] mm; d the least distance to the body's surface, negative inside, 0 within the model's tolerance;
 *       near the closest point of the surface. exact: per point { distance, p } from the exact worker (or null) replaces the
 *       facet distance. inside is told by three rays counted against the closed mesh (the majority); next to the surface of an
 *       exact answer the facet's own outward side is asked first. A body that is not closed, or more than MAX_POINTS points,
 *       is refused in words (the error's .code: 'open' | 'many' | 'empty').
 */
import { BoxTree } from './bvh.js';
import { listBodies } from './body-shells.js';
import * as V from './vec.js';
import { t as tr } from './i18n.js';

export const MAX_POINTS = 5000;
const refuse = (code, words) => Object.assign(new Error(words), { code });
const RAYS = [V.norm([0.5773, 0.6014, 0.5517]), V.norm([-0.7931, 0.2243, -0.5663]), V.norm([0.1237, -0.9412, 0.3144])];

export function bodyShape(build, { tris = null, matrix = null } = {}) {
  const m = build?.mesh;
  const n = m ? (tris ? tris.length : m.indices.length / 3) : 0;
  if (!n) throw refuse('empty', tr('measure.points.no_body'));
  const tri = new Float64Array(n * 9), boxes = new Float64Array(n * 6);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let curved = false;
  for (let i = 0; i < n; i++) {
    const t = tris ? tris[i] : i;
    const f = m.triFace ? build.faces?.[m.triFace[t]] : null;
    if (f && f.type && f.type !== 'plane') curved = true;
    for (let k = 0; k < 3; k++) {
      const v = m.indices[t * 3 + k] * 3;
      let p = [m.positions[v], m.positions[v + 1], m.positions[v + 2]];
      if (matrix) p = V.applyMat(matrix, p);
      for (let a = 0; a < 3; a++) {
        tri[i * 9 + k * 3 + a] = p[a];
        if (k === 0 || p[a] < boxes[i * 6 + a]) boxes[i * 6 + a] = p[a];
        if (k === 0 || p[a] > boxes[i * 6 + 3 + a]) boxes[i * 6 + 3 + a] = p[a];
        lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]);
      }
    }
  }
  const size = Math.max(1e-9, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
  return { tri, n, tree: new BoxTree(boxes), size, closed: isClosed(tri, n, size), curved, exactBuild: !!build.exact };
}

/** Every side of a triangle is met by a side running the other way (corners within a small distance are one corner). */
function isClosed(tri, n, size) {
  const q = 1e-6 * size, ids = new Map(), at = [];
  const idOf = (o) => {
    const p = [tri[o], tri[o + 1], tri[o + 2]], k = p.map((v) => Math.round(v / q));
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const i = ids.get((k[0] + a) + ',' + (k[1] + b) + ',' + (k[2] + c));
      if (i !== undefined && V.len(V.sub(at[i], p)) <= q) return i;
    }
    ids.set(k.join(','), at.length); at.push(p);
    return at.length - 1;
  };
  const open = new Map();
  for (let i = 0; i < n; i++) {
    const v = [0, 1, 2].map((k) => idOf(i * 9 + k * 3));
    if (v[0] === v[1] || v[1] === v[2] || v[2] === v[0]) continue;
    for (let k = 0; k < 3; k++) {
      const a = v[k], b = v[(k + 1) % 3], back = b + '>' + a, c = open.get(back);
      if (c) { if (c === 1) open.delete(back); else open.set(back, c - 1); } else open.set(a + '>' + b, (open.get(a + '>' + b) || 0) + 1);
    }
  }
  return open.size === 0;
}

const corners = (s, i) => [0, 3, 6].map((o) => [s.tri[i * 9 + o], s.tri[i * 9 + o + 1], s.tri[i * 9 + o + 2]]);

function closestOn(p, [a, b, c]) {   // Ericson, Real-Time Collision Detection 5.1.5 (measure.js pointTri)
  const ab = V.sub(b, a), ac = V.sub(c, a), ap = V.sub(p, a);
  const d1 = V.dot(ab, ap), d2 = V.dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = V.sub(p, b), d3 = V.dot(ab, bp), d4 = V.dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return V.add(a, V.mul(ab, d1 / (d1 - d3)));
  const cp = V.sub(p, c), d5 = V.dot(ab, cp), d6 = V.dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return V.add(a, V.mul(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return V.add(b, V.mul(V.sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6))));
  const den = 1 / (va + vb + vc);
  return V.add(a, V.add(V.mul(ab, vb * den), V.mul(ac, vc * den)));
}

/** The closest triangle and point of the body to p → { d, q, i }. */
export function nearest(s, p) {
  let best = { d: Infinity, q: null, i: -1 };
  s.tree.walk((lo, hi) => Math.hypot(...[0, 1, 2].map((a) => Math.max(0, lo[a] - p[a], p[a] - hi[a]))) <= best.d, (i) => {
    const q = closestOn(p, corners(s, i));
    const d = V.len(V.sub(p, q));
    if (d < best.d) best = { d, q, i };
  });
  return best;
}

/** How many triangles the ray from p along dir passes through. */
function hits(s, p, dir) {
  let count = 0;
  s.tree.ray(p, dir, (i) => {
    const [a, b, c] = corners(s, i);
    const e1 = V.sub(b, a), e2 = V.sub(c, a), h = V.cross(dir, e2), det = V.dot(e1, h);
    if (Math.abs(det) < 1e-12 * V.len(e1) * V.len(e2)) return;
    const w = V.sub(p, a), u = V.dot(w, h) / det;
    if (u < 0 || u > 1) return;
    const g = V.cross(w, e1), v = V.dot(dir, g) / det;
    if (v < 0 || u + v > 1) return;
    if (V.dot(e2, g) / det > 0) count++;
  });
  return count;
}
export const insideByRays = (s, p) => RAYS.filter((d) => hits(s, p, d) % 2 === 1).length >= 2;

export function signedDistances(build, points, { tris = null, matrix = null, exact = null, shape = null } = {}) {
  if (points.length > MAX_POINTS) throw refuse('many', tr('measure.points.many', { n: MAX_POINTS }));
  const s = shape || bodyShape(build, { tris, matrix });
  if (!s.closed) throw refuse('open', tr('measure.points.open'));
  return points.map((p, k) => {
    const x = exact?.[k] && Number.isFinite(exact[k].distance) && exact[k].p ? exact[k] : null;
    const facet = x ? null : nearest(s, p);
    const dist = x ? x.distance : facet.d;
    const near = x ? x.p : facet.q;
    const tol = x ? Math.max(1e-6, 2e-7 * s.size) : Math.max(2e-5, 5e-7 * s.size);   // the mesh is kept in 32-bit numbers
    const approximate = !x && s.curved;
    if (dist <= tol) return { p: [...p], d: 0, near: [...p], inside: false, approximate };
    let inside = null;
    // an exact distance next to the surface: the facets may lie on the other side of the point, so ask which side of the
    // facet under the exact closest point it is on
    if (x && dist < 0.02 * s.size) {
      const q = nearest(s, near);
      const [a, b, c] = corners(s, q.i);
      const side = V.dot(V.sub(p, near), V.norm(V.cross(V.sub(b, a), V.sub(c, a)))) / dist;
      if (Math.abs(side) > 0.7) inside = side < 0;
    }
    if (inside === null) inside = insideByRays(s, p);
    return { p: [...p], d: inside ? -dist : dist, near: [...near], inside, approximate };
  });
}

/** The solid bodies of a build → [{ id, name, tris }] (tris: null = the whole mesh, where the build names no faces). */
export function bodiesOf(part, build) {
  if (!build?.mesh?.indices?.length) return [];
  const list = part ? listBodies(part, build) : [];
  return list.length ? list.map((b) => ({ id: b.id, name: b.name, tris: b.tris })) : [{ id: 'part', name: part?.name || '', tris: null }];
}
/** The faces of an exact build under some triangles, as the exact worker takes them. */
export const facesOf = (build, tris) => [...new Set(tris ? tris.map((t) => build.mesh.triFace[t]) : build.mesh.triFace)].map((i) => ({ index: i, at: build.faces[i]?.at }));
