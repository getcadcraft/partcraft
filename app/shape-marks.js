/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shape-marks.js — 0.14 MW.268: the points a waiting ready shape can be put on, and the outline it is drawn with (DOM-free).
 *
 *   faceRecordAt(regen, fi)   one flat face of a build as { center, edges }: its area centroid and the edge records that bound it
 *                             (taken from the build's face and edge tables, never from triangle edges)
 *   faceMarks(face)           → [{ p: [x, y, z], kind }]: 'corner', 'circle' (the center of a circular edge or arc), 'mid' (the
 *                             middle of a straight edge), 'arcmid' (the middle of an arc), 'face' (the face's center). Marks in one
 *                             place are one mark, the earlier kind in that list. A straight side that the build cut in two where
 *                             its neighbor face changes is one side again.
 *   nearestMark(marks, at, reach, project)  the mark whose projection project(p) → [x, y] is nearest to `at`, within `reach`
 *   shapeOutline(f)           the shape's wire outline as polylines in its own axes: [u, v] on the plane, w along its normal
 *
 * All arithmetic is in 64-bit; the build's positions are 32-bit, so "one place" allows for about 1e-7 of the coordinates.
 */
import * as V from './vec.js';
import { tubeProfiled } from './shape.js';
import { tubeSpecs, tubeOutline, tubePoints, tubeRounded, tubeLoop } from './tube-profile.js';   // 0.15 MW.667

const KIND_ORDER = ['corner', 'circle', 'mid', 'arcmid', 'face'];

/** The edges of face `fi`: those named for it whose first segment lies on its triangles (two faces may share a name). */
export function faceRecordAt(regen, fi) {
  const f = regen?.faces?.[fi], mesh = regen?.mesh;
  if (!f || f.type !== 'plane' || !mesh) return null;
  const name = f.name || '?';
  const named = (regen.edges || []).map((e, i) => [e, i]).filter(([e]) => e.faces?.includes(name));
  let edges = null;
  if (mesh.triFace && mesh.edgeSegs && mesh.segEdge) {
    const P = mesh.positions, I = mesh.indices;
    const key = (A, i) => Math.fround(A[i]) + ',' + Math.fround(A[i + 1]) + ',' + Math.fround(A[i + 2]);
    const on = new Set();
    for (let t = 0; t < mesh.triFace.length; t++) if (mesh.triFace[t] === fi) for (let k = 0; k < 3; k++) on.add(key(P, I[t * 3 + k] * 3));
    const mine = new Set();
    for (let s = 0; s < mesh.segEdge.length; s++) if (on.has(key(mesh.edgeSegs, s * 6)) && on.has(key(mesh.edgeSegs, s * 6 + 3))) mine.add(mesh.segEdge[s]);
    const found = named.filter(([, i]) => mine.has(i));
    if (found.length) edges = found.map(([e]) => e);
  }
  // no segment table (or its points are not the triangles'): the named edges that lie in this face's plane
  if (!edges) {
    const tol = 1e-5 * Math.max(1, V.len(f.at));
    edges = named.map(([e]) => e).filter((e) => [e.a, e.b, e.at].every((p) => Math.abs(V.dot(V.sub(p, f.at), f.n)) <= tol));
  }
  return { center: [...f.at], edges };
}

export function faceMarks(face) {
  if (!face) return [];
  const edges = face.edges || [];
  let size = 1;
  for (const e of edges) for (const p of [e.a, e.b, e.at]) for (const x of p) size = Math.max(size, Math.abs(x));
  const tol = 2e-6 * size + 1e-6;
  const same = (p, q) => V.len(V.sub(p, q)) <= tol;

  // straight sides: join two that meet end to end in one line, when nothing else ends where they meet
  const lines = edges.filter((e) => e.type === 'line' && !same(e.a, e.b)).map((e) => ({ a: e.a, b: e.b, at: e.at }));
  const bent = edges.filter((e) => e.type !== 'line' && !same(e.a, e.b));
  const otherEnd = (l, p) => (same(l.a, p) ? l.b : l.a);
  for (let joined = true; joined;) {
    joined = false;
    for (let i = 0; i < lines.length && !joined; i++) for (const p of [lines[i].a, lines[i].b]) {
      const meet = lines.map((l, j) => [l, j]).filter(([l]) => same(l.a, p) || same(l.b, p));
      if (meet.length !== 2 || bent.some((e) => same(e.a, p) || same(e.b, p))) continue;
      const [[l0, j0], [l1, j1]] = meet;
      const q0 = otherEnd(l0, p), q1 = otherEnd(l1, p);
      const u = V.norm(V.sub(q0, p)), w = V.norm(V.sub(q1, p));
      if (V.dot(u, w) > -1 + 1e-9) continue;   // a corner
      lines.splice(Math.max(j0, j1), 1);
      lines.splice(Math.min(j0, j1), 1, { a: q0, b: q1, at: V.mul(V.add(q0, q1), 0.5) });
      joined = true;
      break;
    }
  }

  const found = [];
  const put = (p, kind) => found.push({ p: [p[0], p[1], p[2]], kind });
  for (const l of lines) { put(l.a, 'corner'); put(l.b, 'corner'); put(l.at, 'mid'); }
  for (const e of edges) {
    if (e.type === 'line') continue;
    const open = !same(e.a, e.b);
    if (open) { put(e.a, 'corner'); put(e.b, 'corner'); }
    if (e.type === 'circle' && e.circ) { put(e.circ.c, 'circle'); if (open) put(e.at, 'arcmid'); }
  }
  if (face.center) put(face.center, 'face');

  const marks = [];
  for (const kind of KIND_ORDER) for (const m of found) if (m.kind === kind && !marks.some((o) => same(o.p, m.p))) marks.push(m);
  return marks;
}

export function nearestMark(marks, at, reach, project) {
  let best = null, d = reach;
  for (const m of marks || []) {
    const s = project(m.p);
    const k = Math.hypot(s[0] - at[0], s[1] - at[1]);
    if (k <= d) { d = k; best = m; }
  }
  return best;
}

const ring = (rx, ry, w = 0, n = 48) => Array.from({ length: n + 1 }, (_, i) => { const a = 2 * Math.PI * (i % n) / n; return [rx * Math.cos(a), ry * Math.sin(a), w]; });
const closedAt = (pts, w) => [...pts, pts[0]].map(([a, b]) => [a, b, w]);
const rect = (l, w, u0 = -l / 2, v0 = -w / 2) => [[u0, v0], [u0 + l, v0], [u0 + l, v0 + w], [u0, v0 + w]];
const prism = (low, high, h) => [closedAt(low, 0), closedAt(high, h), ...low.map((p, i) => [[p[0], p[1], 0], [high[i][0], high[i][1], h]])];
const round = (r0, r1, h) => [ring(r0, r0, 0), ring(r1, r1, h), ...[[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) => [[x * r0, y * r0, 0], [x * r1, y * r1, h]])];

export function shapeOutline(f) {
  const H = f.height;
  switch (f.kind) {
    case 'box': { const r = f.centred === false ? rect(f.length, f.width, 0, 0) : rect(f.length, f.width); return prism(r, r, H); }
    case 'cylinder': return round(f.diameter / 2, f.diameter / 2, H);
    case 'cone': return round(f.diameter / 2, f.diameter2 / 2, H);
    case 'tube': if (tubeRounded(f)) {   // 0.16 MW.1026: the one loop at both ends
      const p = tubePoints(tubeLoop(f), 48);
      return [closedAt(p, 0), closedAt(p, H)];
    } else if (tubeProfiled(f)) {   // 0.15 MW.667: each outline at both ends, and four uprights
      const { outer, inner } = tubeSpecs(f);
      return [outer, ...(inner ? [inner] : [])].flatMap((spec, i) => {
        const p = tubePoints(tubeOutline(spec, i ? 'inner' : 'side'), 48);
        return [closedAt(p, 0), closedAt(p, H), ...(i ? [] : [0, 1, 2, 3].map((k) => p[Math.floor(k * p.length / 4)]).map(([a, b]) => [[a, b, 0], [a, b, H]]))];
      });
    } return [...round(f.diameter / 2, f.diameter / 2, H), ring(f.diameter / 2 - f.wall, f.diameter / 2 - f.wall, 0), ring(f.diameter / 2 - f.wall, f.diameter / 2 - f.wall, H)];
    case 'wedge': return prism(rect(f.length, f.width), rect(f.topLength, f.topWidth), H);
    case 'pyramid': {
      let low;
      if (f.base === 'rect') low = rect(f.length, f.width);
      else low = Array.from({ length: f.sides }, (_, i) => { const a = -Math.PI / 2 - Math.PI / f.sides + 2 * Math.PI * i / f.sides; return [f.diameter / 2 * Math.cos(a), f.diameter / 2 * Math.sin(a)]; });   // shape-mesh.js's corners
      return prism(low, low.map(([a, b]) => [a * f.top, b * f.top]), H);
    }
    case 'sphere': case 'ellipsoid': {
      const a = f.diameter / 2, b = (f.kind === 'sphere' ? f.diameter : f.diameter2) / 2, c = (f.kind === 'sphere' ? f.diameter : f.height) / 2;
      return [ring(a, b), ring(a, c).map(([u, w]) => [u, 0, w]), ring(b, c).map(([v, w]) => [0, v, w])];
    }
    case 'dome': {   // 0.16 MW.1138: the base circle and two arcs up to the top, as the mesh builds them
      const a = f.diameter / 2, R = f.form === 'ellipsoid' ? 0 : (a * a + H * H) / (2 * H), th0 = Math.atan2(a, R - H);
      const arcAt = (ang) => Array.from({ length: 25 }, (_, i) => { const q = i / 24; return f.form === 'ellipsoid' ? [a * Math.cos(q * Math.PI / 2), H * Math.sin(q * Math.PI / 2)] : [R * Math.sin(th0 * (1 - q)), H - R + R * Math.cos(th0 * (1 - q))]; }).map(([u, w]) => (ang ? [0, u, w] : [u, 0, w]));
      const mirror = (pts) => [...pts.map(([x, y, z]) => [-x, -y, z]), ...pts.slice(0, -1).reverse()];
      return [ring(a, a, 0), mirror(arcAt(0)), mirror(arcAt(1))];
    }
    case 'torus': {
      const R = f.diameter / 2, r = f.diameter2 / 2;
      const tube = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) => ring(r, r, 0, 24).map(([a, w]) => [x * (R + a), y * (R + a), w]));
      return [ring(R - r, R - r), ring(R + r, R + r), ring(R, R, r), ring(R, R, -r), ...tube];
    }
    default: return [];
  }
}
