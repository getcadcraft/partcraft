/* SPDX-License-Identifier: Apache-2.0 */
/**
 * snap-marks.js — 0.16 MW.1327: the snap marks of Move body (DOM-free). Where they are, how one is saved in a step, how it is
 * found again when the part is rebuilt, and what dragging a mark onto another body writes.
 *
 * Tables (the page's and both kernels' are handed in in one shape):
 *   face { name, type, at, n?, axis? }     edge { faces: [name, name], type 'line'|'circle'|…, a, b, at (its middle), len?, circ? }
 *
 *   PointRef { kind: 'mark', mark, p, edge?, face?, bodies? }  (p = where it was when picked: used, with a note, when the rest is lost)
 *     corner  edge: the end of that edge nearest p          mid     edge: the middle of a straight edge
 *     center  edge: the center of a circle or arc           face    face: the centroid of a flat face's outline (holes not counted)
 *     body    bodies: the middle of their bounding box
 *     onface  face: p laid onto that face's plane           onedge  edge: p laid onto that straight edge's line
 *     onaxis  edge (a circle) or face (round): p laid onto that axis
 */
import * as V from './vec.js';

export const MARK_KINDS = ['corner', 'mid', 'center', 'face', 'body', 'onface', 'onedge', 'onaxis'];
/** Above this many edges only the marks of faces turned to the viewer, or near the pointer, are drawn. */
export const MANY_EDGES = 400;

const TAU = 2 * Math.PI;
const sizeOf = (pts) => pts.reduce((m, p) => Math.max(m, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2])), 1);
const tolOf = (pts) => 2e-6 * sizeOf(pts) + 1e-9;
const same = (p, q, tol) => V.len(V.sub(p, q)) <= tol;
const mean = (p, q) => V.mul(V.add(p, q), 0.5);
const unit = (v) => { const l = V.len(v); return l > 1e-12 ? V.mul(v, 1 / l) : null; };

/** A circular edge → { c, n (unit axis), r, full } or null. a, at (the middle of the edge) and b are enough; circ is taken when given. */
export function circleOf(e) {
  if (!e || e.type !== 'circle') return null;
  const tol = tolOf([e.a, e.b, e.at]);
  const full = same(e.a, e.b, tol);
  if (e.circ?.c && e.circ.n) return { c: [...e.circ.c], n: unit(e.circ.n), r: e.circ.r ?? V.len(V.sub(e.a, e.circ.c)), full };
  if (full) { const c = mean(e.a, e.at); return { c, n: null, r: V.len(V.sub(e.a, c)), full }; }
  // the circle through the two ends and the middle
  const u = V.sub(e.at, e.a), v = V.sub(e.b, e.a), w = V.cross(u, v), w2 = V.dot(w, w);
  if (!(w2 > 1e-24)) return null;
  const to = V.mul(V.add(V.mul(V.cross(w, u), V.dot(v, v)), V.mul(V.cross(v, w), V.dot(u, u))), 1 / (2 * w2));
  return { c: V.add(e.a, to), n: unit(w), r: V.len(to), full };
}

/**
 * The centroid of a flat face's outline: the loop of its edges that encloses the largest area (holes are not counted, so the
 * center of a face with a hole may lie in the hole). Straight and circular pieces are integrated exactly; anything else, or an
 * outline that does not close, gives face.at.
 */
export function outlineCentroid(face, edges) {
  const fallback = [...face.at];
  if (face.type !== 'plane' || !face.n) return fallback;
  const n = unit(face.n);
  const x = unit(V.cross(Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], n)), y = V.cross(n, x);
  const flat = (p) => { const d = V.sub(p, face.at); return [V.dot(d, x), V.dot(d, y)]; };
  const all = edges.flatMap((e) => [e.a, e.b]);
  const tol = tolOf([...all, face.at]) * 4;
  const inPlane = (p) => Math.abs(V.dot(V.sub(p, face.at), n)) <= tol * 10;
  const list = edges.filter((e) => inPlane(e.a) && inPlane(e.b) && inPlane(e.at) && !(e.faces[0] === e.faces[1]));
  const pieces = [];
  for (const e of list) {
    if (e.type === 'line') { if (!same(e.a, e.b, tol)) pieces.push({ a: flat(e.a), b: flat(e.b), pa: e.a, pb: e.b }); continue; }
    const c = circleOf(e);
    if (!c) return fallback;
    pieces.push({ a: flat(e.a), b: flat(e.b), pa: e.a, pb: e.b, c: flat(c.c), r: c.r, m: flat(e.at), full: c.full });
  }
  const used = new Set();
  let best = null;
  for (let i = 0; i < pieces.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    const loop = [{ ...pieces[i] }];
    if (!pieces[i].full) {
      let end = pieces[i].pb;
      while (!same(end, loop[0].pa, tol)) {
        const j = pieces.findIndex((q, k) => !used.has(k) && !q.full && (same(q.pa, end, tol) || same(q.pb, end, tol)));
        if (j < 0) return fallback;
        used.add(j);
        const q = pieces[j], turned = !same(q.pa, end, tol);
        loop.push(turned ? { ...q, a: q.b, b: q.a, pa: q.pb, pb: q.pa } : { ...q });
        end = loop[loop.length - 1].pb;
      }
    }
    let area = 0, mx = 0, my = 0;
    for (const s of loop) {
      if (s.full) { const A = Math.PI * s.r * s.r; area += A; mx += A * s.c[0]; my += A * s.c[1]; continue; }
      const k = (s.a[0] * s.b[1] - s.b[0] * s.a[1]) / 2;   // the triangle from the origin to the chord
      area += k; mx += k * (s.a[0] + s.b[0]) / 3; my += k * (s.a[1] + s.b[1]) / 3;
      if (!s.c) continue;
      // the segment between the chord and the arc
      const ang = (p) => Math.atan2(p[1] - s.c[1], p[0] - s.c[0]);
      const ccw = ((ang(s.m) - ang(s.a) + TAU) % TAU) < ((ang(s.b) - ang(s.a) + TAU) % TAU);
      const th = ccw ? (ang(s.b) - ang(s.a) + TAU) % TAU : (ang(s.a) - ang(s.b) + TAU) % TAU;
      const seg = s.r * s.r / 2 * (th - Math.sin(th));
      if (!(seg > 0)) continue;
      const d = 4 * s.r * Math.sin(th / 2) ** 3 / (3 * (th - Math.sin(th)));
      const half = ang(s.a) + (ccw ? th / 2 : -th / 2), G = [s.c[0] + d * Math.cos(half), s.c[1] + d * Math.sin(half)];
      const sign = ccw ? 1 : -1;
      area += sign * seg; mx += sign * seg * G[0]; my += sign * seg * G[1];
    }
    if (loop.length === 1 && loop[0].full) { if (!best || Math.abs(area) > Math.abs(best.area)) best = { area, mx, my }; continue; }
    if (!best || Math.abs(area) > Math.abs(best.area)) best = { area, mx, my };
  }
  if (!best || !(Math.abs(best.area) > 1e-12)) return fallback;
  return V.add(face.at, V.add(V.mul(x, best.mx / best.area), V.mul(y, best.my / best.area)));
}

/** The edges around a face: those named for it (two faces may share a name, so only those in its plane when it is flat). */
export function edgesOfFace(face, edges) {
  const named = edges.filter((e) => e.faces?.includes(face.name));
  if (face.type !== 'plane' || !face.n) return named;
  const n = unit(face.n), tol = 1e-5 * Math.max(1, V.len(face.at));
  return named.filter((e) => [e.a, e.b, e.at].every((p) => Math.abs(V.dot(V.sub(p, face.at), n)) <= tol));
}

/** A straight seam left on a round surface (both sides the same axis) is no edge of the shape. */
function seam(e, faceOfName) {
  if (e.faces[0] === e.faces[1]) return true;
  if (e.type !== 'line') return false;
  const [f, g] = e.faces.map(faceOfName);
  if (!f?.axis || !g?.axis || f.type === 'plane' || g.type === 'plane') return false;
  const d = unit(f.axis.d), d2 = unit(g.axis.d);
  return !!d && !!d2 && V.len(V.cross(d, d2)) < 1e-9 && V.len(V.cross(V.sub(g.axis.o, f.axis.o), d)) < 1e-6 * Math.max(1, V.len(f.axis.o));
}

/**
 * Every mark of the faces and edges given (one body's, or several). → [{ p, mark, round?, edge?, face?, faceAt?, normals: [n] }] (faceAt: the flat face whose center this place also is)
 * Marks in one place are one mark, the earlier kind in this order: corner, center (a whole rim before an arc's), mid, face.
 */
export function marksOf(faces, edges) {
  if (!faces?.length) return [];
  const faceOfName = (name) => faces.find((f) => f.name === name);
  const pts = edges.flatMap((e) => [e.a, e.b]);
  const tol = tolOf(pts.length ? pts : faces.map((f) => f.at));
  const out = [], grid = new Map(), cell = Math.max(tol * 4, 1e-6);
  const key = (p, d) => p.map((v, i) => Math.round(v / cell) + d[i]).join(',');
  const find = (p) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const hit = grid.get(key(p, [i, j, k]))?.find((m) => same(m.p, p, tol * 2)); if (hit) return hit; }
    return null;
  };
  const normalsOf = (names) => names.map(faceOfName).filter((f) => f?.type === 'plane' && f.n).map((f) => f.n);
  const add = (p, mark, more, names) => {
    const had = find(p);
    if (had) { had.normals.push(...normalsOf(names)); return had; }
    const m = { p, mark, ...more, normals: normalsOf(names) };
    out.push(m);
    const k = key(p, [0, 0, 0]);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(m);
    return m;
  };
  const real = edges.filter((e) => !seam(e, faceOfName));
  const circles = real.map((e) => ({ e, c: circleOf(e) })).filter((x) => x.c);
  for (const e of real) {
    const c = e.type === 'circle' ? circleOf(e) : null;
    if (c?.full) continue;
    for (const p of [e.a, e.b]) add([...p], 'corner', { edge: e }, e.faces);
  }
  // a rim is a whole circle, in one piece or several
  const rims = [];
  for (const { e, c } of circles) {
    let r = rims.find((q) => same(q.c, c.c, tol * 10) && Math.abs(q.r - c.r) <= tol * 10);
    if (!r) { r = { c: c.c, r: c.r, len: 0, edge: e, names: [] }; rims.push(r); }
    r.len += c.full ? TAU * c.r : e.len ?? 0;
    r.names.push(...e.faces);
  }
  for (const r of rims.sort((a, b) => b.len / b.r - a.len / a.r)) add([...r.c], 'center', { edge: r.edge, round: r.len >= TAU * r.r * (1 - 1e-6) }, r.names);
  for (const e of real) if (e.type === 'line') add(mean(e.a, e.b), 'mid', { edge: e }, e.faces);
  for (const f of faces) {
    if (f.type !== 'plane' || !f.n || !f.name || f.name === '?') continue;
    const es = edgesOfFace(f, edges);
    const m = add(outlineCentroid(f, es), 'face', { face: f }, [f.name]);
    m.faceAt ||= f;   // a round end's center is also the center of its flat face
  }
  return out;
}

/** The middle-of-the-body mark of the boxes given ([{ min, max }]). */
export function bodyMark(boxes, ids) {
  if (!boxes.length) return null;
  const min = [0, 1, 2].map((k) => Math.min(...boxes.map((b) => b.min[k]))), max = [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b.max[k])));
  return { p: mean(min, max), mark: 'body', bodies: [...ids], normals: [] };
}

const r9 = (p) => p.map((v) => +v.toFixed(9) || 0);
/**
 * A mark as the step saves it. `back` carries a point from where it is drawn to where this step starts from (the identity unless
 * the step has already moved that body); `edgeRef` / `faceRef` are brep.js's.
 */
export function refOfMark(m, { edgeRef, faceRef, back = (p) => p, backDir = null }) {
  const out = { kind: 'mark', mark: m.mark, p: r9(back(m.p)) };
  if (m.edge) { const e = edgeRef({ ...m.edge, at: back(m.edge.at) }); out.edge = e; }
  if (m.face) out.face = faceRef({ ...m.face, at: back(m.face.at) });
  if (m.bodies) out.bodies = [...m.bodies];
  return out;
}

const onLine = (p, o, d) => V.add(o, V.mul(d, V.dot(V.sub(p, o), d)));
/**
 * Where a saved mark is now. R = { face(ref) → face | null, edge(ref) → edge | null, edgesOfFace(face) → [edge], box(ids) → { min, max } | null }.
 * → { p, lost } ; lost = what it names is gone, p = the saved place.
 */
export function markPoint(ref, R) {
  const lost = { p: [...ref.p], lost: true }, ok = (p) => ({ p, lost: false });
  if (ref.mark === 'body') { const bx = R.box(ref.bodies || []); return bx ? ok(mean(bx.min, bx.max)) : lost; }
  if (ref.face) {
    const f = R.face(ref.face);
    if (!f) return lost;
    if (ref.mark === 'face') return f.type === 'plane' ? ok(outlineCentroid(f, R.edgesOfFace(f))) : lost;
    if (ref.mark === 'onface') { if (f.type !== 'plane' || !f.n) return lost; const n = unit(f.n); return ok(V.sub(ref.p, V.mul(n, V.dot(V.sub(ref.p, f.at), n)))); }
    if (ref.mark === 'onaxis') return f.axis ? ok(onLine(ref.p, f.axis.o, unit(f.axis.d))) : lost;
    return lost;
  }
  const e = ref.edge ? R.edge(ref.edge) : null;
  if (!e) return lost;
  if (ref.mark === 'corner') return ok([...(V.len(V.sub(e.a, ref.p)) <= V.len(V.sub(e.b, ref.p)) ? e.a : e.b)]);
  if (ref.mark === 'mid') return e.type === 'line' ? ok(mean(e.a, e.b)) : lost;
  if (ref.mark === 'onedge') { const d = e.type === 'line' ? unit(V.sub(e.b, e.a)) : null; return d ? ok(onLine(ref.p, e.a, d)) : lost; }
  const c = circleOf(e);
  if (!c) return lost;
  if (ref.mark === 'center') return ok(c.c);
  if (ref.mark === 'onaxis') return c.n ? ok(onLine(ref.p, c.c, c.n)) : lost;
  return lost;
}

/**
 * The second half of an Align that a dragged mark wrote (slide: true): after the faces or lines are matched (matrix M), the body
 * slides along what is left free (inside the face, or along the line) so `from`, carried by M, comes to `to`.
 * along: { n } = stay in the plane of normal n; { d } = only along the direction d. → column-major 4×4.
 */
export function slideAfter(M, from, to, along) {
  const at = [0, 1, 2].map((k) => M[k] * from[0] + M[4 + k] * from[1] + M[8 + k] * from[2] + M[12 + k]);
  let s = V.sub(to, at);
  if (along.n) { const n = unit(along.n); s = V.sub(s, V.mul(n, V.dot(s, n))); }
  else { const d = unit(along.d); s = V.mul(d, V.dot(s, d)); }
  const out = [...M];
  for (let k = 0; k < 3; k++) out[12 + k] += s[k];
  return out;
}

/**
 * What dragging the mark `from` onto `drop` writes on a Move body, using the fields it already has.
 * drop = { on 'face'|'edge'|'axis'|'point', face? | edge?, ref (PointRef of the spot to land on) }; fromRef = the dragged mark as saved.
 * fromFace = the flat face the dragged mark is the center of (a face's center or a round end's); → the fields to set, or null when the two cannot be matched.
 */
export function dragFields({ from, fromRef, fromFace, fromEdge, drop, faceRef, edgeRef, planeRef }) {
  const base = { mode: 'points', from: fromRef, to: drop.ref, flip: false, lines: null, planes: [], align: null, slide: false, gap: 0 };
  if (drop.on === 'face' && fromFace && drop.face?.name) {
    return { ...base, mode: 'align', planes: [planeRef(fromFace), planeRef(drop.face)], slide: true };
  }
  if (drop.on === 'edge' && from.mark === 'mid' && fromEdge) {
    return { ...base, mode: 'align', align: 'line', lines: [{ kind: 'edge', edge: edgeRef(fromEdge) }, { kind: 'edge', edge: edgeRef(drop.edge) }], slide: true };
  }
  if (drop.on === 'axis' && from.mark === 'center' && from.round && fromEdge) {
    const to = drop.face ? { kind: 'round', face: faceRef(drop.face) } : { kind: 'edge', edge: edgeRef(drop.edge) };
    return { ...base, mode: 'align', align: 'line', lines: [{ kind: 'edge', edge: edgeRef(fromEdge) }, to], slide: drop.ref?.mark === 'center' };
  }
  return base;
}
