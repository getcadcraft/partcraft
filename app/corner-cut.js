/* SPDX-License-Identifier: Apache-2.0 */
/**
 * corner-cut.js: the Corner chamfer (MW.769; DOM-free). A corner is the point where exactly three straight edges between three
 * flat faces meet, all of them outside edges; it is remembered by the names of those three faces (as an edge is by two) and by
 * its position. The cut is a flat face through one point back along each edge: the tool is that triangle, spread a little in
 * its own plane, with an apex a little outside the corner, so no sliver of the old corner stays.
 * The edges of a corner have a fixed order (by the names of the two faces each lies between): distance 1, 2 and 3.
 */
import * as V from './vec.js';

/** How close an edge end must be to a point to meet there. */
const tolOf = (edges) => 1e-6 * Math.max(1, ...edges.map((e) => V.len(e.a)));

/** The points where edges end: [{ p, ends: [{ ei, e, other }] }] (`other` = the edge's other end). */
export function cornerPoints(edges) {
  const tol = tolOf(edges), out = [];
  const add = (p, ei, e, other) => {
    let v = out.find((x) => V.len(V.sub(x.p, p)) <= tol);
    if (!v) out.push(v = { p, ends: [] });
    v.ends.push({ ei, e, other });
  };
  edges.forEach((e, ei) => { add(e.a, ei, e, e.b); add(e.b, ei, e, e.a); });
  return out;
}
const namesOf = (v) => [...new Set(v.ends.flatMap((x) => x.e.faces))].sort();

/** The corner point nearest `p` (within `tol`), or null. */
export function cornerNear(points, p, tol = 1e-4) {
  let best = null, bd = tol;
  for (const v of points) { const d = V.len(V.sub(v.p, p)); if (d <= bd) { bd = d; best = v; } }
  return best;
}
/** What a part keeps for a picked corner. */
export const cornerRef = (v) => ({ faces: namesOf(v), at: v.p.map((x) => +x.toFixed(6)) });

/** The point a kept corner stands at now: the one its faces meet at, nearest its old position. Where more faces than the three
 *  meet there now, that point is returned too (and refused as "not three edges" by cornerShape). null = the corner is gone. */
export function findCornerPoint(points, ref) {
  const want = [...ref.faces].sort();
  const pick = (test) => {
    let best = null, bd = Infinity;
    for (const v of points) {
      if (!test(namesOf(v))) continue;
      const d = ref.at ? V.len(V.sub(v.p, ref.at)) : 0;
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  };
  return pick((n) => n.length === 3 && n.every((x, i) => x === want[i])) || pick((n) => n.length > 3 && want.every((x) => n.includes(x)));
}

/** The direction in face `fi`, square to the edge a→a+d, pointing into the face (from a triangle of the face along the edge). */
export function into(body, fi, n, a, d, L) {
  const P = body.mesh.positions, I = body.mesh.indices, tol = 1e-5 * Math.max(1, L);
  let u = V.norm(V.cross(d, n));
  for (let ti = 0; ti < I.length / 3; ti++) {
    if (body.triFace[ti] !== fi) continue;
    const vs = [0, 1, 2].map((q) => { const i = I[ti * 3 + q]; return [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; });
    const off = vs.map((v) => { const w = V.sub(v, a); return V.len(V.sub(w, V.mul(d, V.dot(w, d)))); });
    if (off.filter((x) => x <= tol).length !== 2) continue;
    const far = vs[off.findIndex((x) => x > tol)];
    return V.dot(V.sub(far, a), u) < 0 ? V.mul(u, -1) : u;
  }
  return null;
}

/**
 * Whether the point can be cut, and its shape. body = { mesh, triFace, faces, edges } (the kernel's) or { faces, edges } (the
 * view's: without a mesh the edge-by-edge inside/outside test is left to the faces' normals).
 * → { error: 'count' | 'curved' | 'concave' } or { p, edges: [{ ei, u (unit, away from the corner), len }] } in their order.
 */
export function cornerShape(body, v) {
  if (v.ends.length !== 3) return { error: v.ends.some((x) => x.e.type !== 'line') ? 'curved' : 'count' };
  if (v.ends.some((x) => x.e.type !== 'line')) return { error: 'curved' };
  const names = namesOf(v);
  if (names.length !== 3) return { error: 'count' };
  const faces = names.map((n) => body.faces.find((f) => f.name === n));
  if (faces.some((f) => f?.type !== 'plane')) return { error: 'curved' };
  const list = [...v.ends].sort((a, b) => (a.e.key < b.e.key ? -1 : 1)).map((x) => {
    const d = V.sub(x.other, v.p), len = V.len(d);
    return { ei: x.ei, e: x.e, u: V.mul(d, 1 / len), len };
  });
  for (const x of list) {
    // an outside corner: each edge runs to the material side of the face it does not lie in ...
    const opp = faces[names.findIndex((n) => !x.e.faces.includes(n))];
    if (!opp || !(V.dot(x.u, opp.n) < -1e-9)) return { error: 'concave' };
    // ... and each edge is itself an outside edge
    if (body.mesh && body.triFace) {
      const [fa, fb] = x.e.faces.map((n) => body.faces.findIndex((f) => f.name === n));
      const ua = into(body, fa, body.faces[fa].n, v.p, x.u, x.len);
      if (!ua) return { error: 'curved' };
      if (!(V.dot(ua, body.faces[fb].n) < 0)) return { error: 'concave' };
    }
  }
  return { p: v.p, edges: list.map((x) => ({ ei: x.ei, u: x.u, len: x.len })) };
}

/** The distances of a Corner chamfer, one per edge in order. */
export const cornerDistances = (f) => (f.three ? [f.d, f.d2, f.d3] : [f.d, f.d, f.d]);

/** The four points of the tool that takes the corner off (their convex hull). */
export function cornerTool(c, dist) {
  const q = c.edges.map((x, i) => V.add(c.p, V.mul(x.u, dist[i])));
  const mid = V.mul(V.add(V.add(q[0], q[1]), q[2]), 1 / 3);
  const eps = 0.01 * Math.min(...dist);
  const apex = c.edges.reduce((p, x) => V.sub(p, V.mul(x.u, eps)), c.p);
  return { q, points: [apex, ...q.map((p) => V.add(p, V.mul(V.sub(p, mid), 0.01)))] };
}
