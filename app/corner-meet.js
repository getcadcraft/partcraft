/* SPDX-License-Identifier: Apache-2.0 */
/**
 * corner-meet.js: where three or more chamfered edges meet (MW.1623; DOM-free). Mitred is what the edge cuts give by
 * themselves; Flat cuts the point off (or, at an inside corner, fills it) with one flat face.
 * The flat face: on each face at the point, the lines where the bevels touch that face cross in one point. Three edges give
 * three points, and they span the face. With more edges the points need not lie in one plane: the face is then square to
 * the mean of the edge directions, through the point lying deepest, so it clears every bevel.
 */
import * as V from './vec.js';
import { cornerPoints, into } from './corner-cut.js';

/** Edge directions at the point that are not the same line (pieces running on into each other count once). */
const distinct = (dirs) => dirs.filter((u, i) => !dirs.slice(0, i).some((w) => Math.abs(V.dot(u, w)) > 1 - 1e-7)).length;
const unitFrom = (p, q) => V.norm(V.sub(q, p));

/**
 * The points where three or more of the worked edges meet. body = { edges }; worked = Map(edge index → record).
 * → [{ p, ends: all edges there, mine: the worked ones }] in a fixed order.
 */
export function cornerMeets(body, worked) {
  return cornerPoints(body.edges)
    .map((v) => ({ p: v.p, ends: v.ends, mine: v.ends.filter((x) => worked.has(x.ei)) }))
    .filter((v) => v.mine.length >= 3 && distinct(v.mine.map((x) => unitFrom(v.p, x.other))) >= 3)
    .sort((a, b) => a.p[2] - b.p[2] || a.p[1] - b.p[1] || a.p[0] - b.p[0]);
}

/** Where the lines o1 + s·d1 and o2 + t·d2 (in one plane) cross, or null. */
function cross2(o1, d1, o2, d2) {
  const w = V.sub(o2, o1), b = V.dot(d1, d2), den = 1 - b * b;
  if (den < 1e-10) return null;
  return V.add(o1, V.mul(d1, (V.dot(w, d1) - b * V.dot(w, d2)) / den));
}

/** Outside (true) or inside (false) edge, from its two faces; null = cannot be told. */
function outside(body, e, p, u, len) {
  for (let ia = 0; ia < body.faces.length; ia++) {
    if (body.faces[ia].name !== e.faces[0]) continue;
    const fb = body.faces.find((f) => f.name === e.faces[1]);
    if (!fb || body.faces[ia].type !== 'plane' || fb.type !== 'plane') return null;
    const ua = into(body, ia, body.faces[ia].n, p, u, len);
    if (ua) return V.dot(ua, fb.n) < 0;
  }
  return null;
}

/**
 * The flat piece at one point. body = the kernel's { mesh, triFace, faces, edges }; meet from cornerMeets; worked records
 * { sides: [{ face, u (into the face, square to the edge), w (the distance on it) }] }.
 * → { error: 'curved' | 'mixed' | 'room' } or { convex, normal, point, hull: points of the piece, q: the touch points }.
 */
export function flatPiece(body, meet, worked, isOutside = (x, p) => outside(body, x.e, p, x.u, x.len)) {
  const { p, ends, mine } = meet;
  if (ends.some((x) => x.e.type !== 'line')) return { error: 'curved' };
  const list = ends.map((x) => { const d = V.sub(x.other, p), len = V.len(d); return { ...x, u: V.mul(d, 1 / len), len }; });
  let convex = null;
  for (const x of list) {
    const o = isOutside(x, p);
    if (o === null) return { error: 'curved' };
    if (convex !== null && o !== convex) return { error: 'mixed' };
    convex = o;
  }
  const at = new Map();   // face name → the touch lines on it
  for (const x of list) {
    const rec = worked.get(x.ei);
    if (rec) for (const s of rec.sides) { if (!at.has(s.face)) at.set(s.face, []); at.get(s.face).push({ o: V.add(p, V.mul(s.u, s.w)), d: x.u }); }
  }
  const q = [];
  for (const [face, lines] of at) {
    let hit = null;
    if (lines.length > 1) hit = cross2(lines[0].o, lines[0].d, lines[1].o, lines[1].d);
    else {   // the other edge of this face at the point is not chamfered: where the touch line meets it
      const other = list.find((x) => !worked.has(x.ei) && x.e.faces.includes(face));
      if (other) hit = cross2(p, other.u, lines[0].o, lines[0].d);
    }
    if (hit) q.push(hit);
  }
  if (q.length < 3) return { error: 'curved' };
  const mean = V.norm(mine.reduce((s, x) => V.add(s, unitFrom(p, x.other)), [0, 0, 0]));
  let normal = mean;
  if (ends.length === 3 && mine.length === 3 && q.length === 3) {
    const n = V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0]));
    if (V.len(n) > 1e-12) normal = V.norm(V.dot(n, mean) < 0 ? V.mul(n, -1) : n);
  }
  const depth = Math.max(...q.map((x) => V.dot(V.sub(x, p), normal)));
  const base = [];
  for (const x of list) {
    const c = V.dot(x.u, normal);
    if (!(c > 1e-6)) return { error: 'curved' };
    const t = depth / c;
    if (t > x.len * (1 + 1e-9)) return { error: 'room' };
    base.push(V.add(p, V.mul(x.u, t)));
  }
  const mid = V.mul(base.reduce((s, x) => V.add(s, x), [0, 0, 0]), 1 / base.length);
  const eps = 0.01 * Math.min(...mine.flatMap((x) => worked.get(x.ei).sides.map((s) => s.w)));
  const apex = list.reduce((s, x) => V.sub(s, V.mul(x.u, eps)), p);
  // the piece's base ring, in order round its middle (all of it lies in the flat plane)
  const ex = V.norm(V.sub(base[0], mid)), ey = V.cross(normal, ex);
  const angle = (b) => Math.atan2(V.dot(V.sub(b, mid), ey), V.dot(V.sub(b, mid), ex));
  const ring = base.map((b) => V.add(b, V.mul(V.sub(b, mid), 0.01))).sort((a, b) => angle(a) - angle(b));
  return { convex, normal, point: V.add(p, V.mul(normal, depth)), apex, ring, hull: [apex, ...ring], q };
}

/**
 * Whether the edge a-b between two flat faces is an outside edge, told from the faces' outlines alone (no mesh): just inside
 * the face, square to the edge, away from the other face, there must be face. edges = all edges of the body ({ a, b, faces,
 * type }); n / other = the two faces' outward normals. → { w (direction into the face) } or null (inside edge, or not told).
 */
export function intoFace(edges, face, a, b, n, other) {
  const d = unitFrom(a, b), mid = V.mul(V.add(a, b), 0.5);
  let w = V.norm(V.cross(n, d));
  if (V.dot(w, other) > 0) w = V.mul(w, -1);
  const own = edges.filter((e) => e.faces.includes(face) && e.faces[0] !== e.faces[1]);
  if (own.some((e) => e.type !== 'line')) return null;
  const x = d, y = V.cross(n, x), at = V.add(mid, V.mul(w, 1e-4 * Math.max(1e-3, V.len(V.sub(b, a)))));
  const uv = (p) => [V.dot(V.sub(p, at), x), V.dot(V.sub(p, at), y)];
  let odd = false;
  for (const e of own) {
    const [p, q] = [uv(e.a), uv(e.b)];
    if ((p[1] > 0) !== (q[1] > 0) && p[0] + (q[0] - p[0]) * -p[1] / (q[1] - p[1]) > 0) odd = !odd;
  }
  return odd ? { w } : null;
}

/** A pyramid (apex over a flat ring) as an exact solid's topology: the ring's face is named `name`, the sides `name~side:i`. */
export function pyramidTopo({ apex, ring, normal }, name) {
  // the ring turns counter-clockwise seen along -normal (from outside the flat face) when `normal` points away from the apex
  const away = V.dot(V.sub(ring[0], apex), normal) > 0 ? normal : V.mul(normal, -1);
  let turn = [0, 0, 0];
  for (let i = 0; i < ring.length; i++) turn = V.add(turn, V.cross(V.sub(ring[i], ring[0]), V.sub(ring[(i + 1) % ring.length], ring[0])));
  const pts = V.dot(turn, away) > 0 ? ring : [...ring].reverse(), m = pts.length;
  const vertices = [...pts, apex], edges = [], faces = [];
  const edge = (i, j) => { const d = V.sub(vertices[j], vertices[i]), L = V.len(d); edges.push({ c: { kind: 'line', p: vertices[i], d: V.mul(d, 1 / L) }, t: [0, L], v: [i, j] }); return edges.length; };
  const base = pts.map((_, i) => edge(i, (i + 1) % m)), side = pts.map((_, i) => edge(i, m));
  const plane = (o, x, n) => ({ kind: 'plane', o, x: V.norm(x), y: V.norm(V.cross(n, x)), n: V.norm(n) });
  faces.push({ name, s: plane(pts[0], V.sub(pts[1], pts[0]), away), out: 1, loops: [base] });
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m, x = V.sub(pts[j], pts[i]);
    faces.push({ name: `${name}~side:${i}`, s: plane(pts[i], x, V.cross(V.sub(apex, pts[i]), x)), out: 1, loops: [[-base[i], side[i], -side[j]]] });
  }
  const min = [0, 1, 2].map((k) => Math.min(...vertices.map((q) => q[k]))), max = [0, 1, 2].map((k) => Math.max(...vertices.map((q) => q[k])));
  return { vertices, edges, faces, box: { min, max } };
}

/** What the panel's Corner select shows for a chamfer: null = no select; else the choice made, or what the engine made. */
export function cornerChoice(f, result) {
  if (f.type !== 'chamfer' || f.mode === 'corner') return null;
  if (!result?.cornerMeets && !(f.cornerCut && result?.status === 'error')) return null;
  return f.cornerCut || result.cornerMade || 'miter';
}
