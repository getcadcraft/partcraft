/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-anchors.js (0.12 ORS4.11 / ORS4.15): what a dimension, a centre mark or a symbol on a drawing is attached to.
 * DOM-free, 64-bit floats. An anchor names a thing of the part by the NAMED faces both kernels keep (regen.faces and
 * regen.edges: meshfaces.js on the mesh kernel, brep.js on the exact one), so it is found again after the part is edited.
 * When those names are gone the anchor does not resolve and the thing on the sheet is flagged; it is never moved to
 * another edge on its own.
 *
 *   { k:'v', faces:[3+ names], p }        a corner: where exactly these faces meet (p picks between equals)
 *   { k:'m', faces:[2], p }               the middle of an edge
 *   { k:'l', faces:[2], p, a, b }         a straight edge (a, b: its ends when attached, for drawing it when it is gone)
 *   { k:'c', faces:[2], p, o, n, r }      a circular edge: its center o, plane normal n, radius r
 *   { k:'q', faces:[2], p, o, n, r, side } the end of a circle seen edge-on, toward the model direction `side`
 *   { k:'on', faces:[2], p, f | ang }     a point along a straight edge (f: from its middle, in lengths) or round a circle
 *   { k:'axis', face, p, o, d, r }        a round face's axis (center lines)
 *   { k:'ring', holes:[3+ 'c'], o, n, r } the circle through the centers of a ring of holes (a bolt circle, MW.165)
 *   { k:'uv', uv:[u,v] }                  a point of the view itself (flat pattern, aligned section, unnamed mesh): it holds
 *                                         only while a drawn line still passes through it
 *   { k:'il', uv:[[u,v],[u,v]], item?, seg? }   MW.1011: a straight line drawn in the view. With `item`: side `seg` of a line
 *                                         the person drew on the view (it is followed when moved, lost when deleted);
 *                                         without: a drawn line that is no edge of the part, held while it is still drawn
 *   { k:'sk', item, i, uv:[u,v], r? }     MW.1057: point `i` of a shape the person drew on the view (item 'a<n>'); `uv` is where it
 *                                         was when attached (drawn when the shape is gone), `r` the radius when the shape is a circle.
 *                                         i: a line, polyline, rectangle: its vertices 0..n-1 (a rectangle: the four corners in
 *                                         order lower-left, lower-right, upper-right, upper-left, as typed); 1000+j the middle of side j
 *                                         (side j runs from vertex j to j+1); a circle: 0 its center. It follows the shape when moved
 *                                         and is lost when the shape is deleted, is no longer on this view, or has no such point.
 *   { k:'fc', c:[u,v], r, arc? }          MW.1109: a circle (or, with arc, an arc) of a flat pattern view: held while the flat pattern still has
 *                                         one with that center and radius within 0.01 mm (read from the pattern's own segments)
 *   { k:'fb', uv:[[u,v],[u,v]], no? }     MW.1109: a straight bend line of a flat pattern view: held while a bend with those ends, or the
 *                                         bend with that number, is still there
 * p, o, n, a, b, d, side are model coordinates (mm) as they were when attached or last accepted (Update drawing).
 */
import * as V from './vec.js';
import { onOneCircle, MAX_RING } from './drawing-bolt-circle.js';   // MW.165

const dist = (a, b) => V.len(V.sub(a, b));
const KINDS = ['v', 'm', 'l', 'c', 'q', 'on', 'axis', 'ring', 'uv', 'il', 'sk', 'fc', 'fb'];
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const r3d = (p) => p.map(r6);

/** A unit vector with a fixed sign (the same line gives the same vector whichever way a kernel ran it). */
export function canon(d) {
  const u = V.norm(d);
  const i = Math.abs(u[0]) > 1e-9 ? 0 : Math.abs(u[1]) > 1e-9 ? 1 : 2;
  return u[i] < 0 ? V.mul(u, -1) : u;
}
/** Two unit vectors in the plane square to n, the same for the same n. */
export function planeAxes(n) {
  const w = canon(n);
  const e1 = V.norm(V.cross(Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], w));
  return [e1, V.cross(w, e1)];
}

/** Center, normal and radius of a circular edge of either kernel (null when the edge is not a circle). */
export function circOf(e) {
  if (e.type !== 'circle') return null;
  if (e.circ) return e.circ;
  const full = dist(e.a, e.b) < 1e-9 * Math.max(1, V.len(e.a));
  if (full) return null;
  const A = e.a, ab = V.sub(e.at, A), ac = V.sub(e.b, A), n = V.cross(ab, ac), nn = V.dot(n, n);
  if (nn < 1e-24) return null;
  const c = V.add(A, V.mul(V.add(V.mul(V.cross(n, ab), V.dot(ac, ac)), V.mul(V.cross(ac, n), V.dot(ab, ab))), 1 / (2 * nn)));
  return { c, n: V.norm(n), r: dist(A, c) };
}
export const isClosed = (e) => dist(e.a, e.b) < 1e-6;

/**
 * What anchors are found in: the part as built. → { edges, faces, byKey: Map(face-pair key → [edge]), verts }
 * regen is either kernel's build result. A build with no named faces has empty tables (anchors there are 'uv').
 */
export function anchorIndex(regen) {
  const edges = regen?.edges || [], faces = regen?.faces || [];
  const byKey = new Map();
  for (const e of edges) { const l = byKey.get(e.key); if (l) l.push(e); else byKey.set(e.key, [e]); }
  // corners: edge ends that coincide; a closed edge's seam is not a corner
  const cells = new Map(), raw = [];
  const TOL = 2e-3;
  const cell = (p) => p.map((x) => Math.floor(x / (TOL * 4)));
  const near = (p) => {
    const c = cell(p);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      for (const v of cells.get((c[0] + i) + ',' + (c[1] + j) + ',' + (c[2] + k)) || []) if (dist(v.p, p) <= TOL) return v;
    }
    return null;
  };
  for (const e of edges) {
    if (isClosed(e)) continue;
    for (const p of [e.a, e.b]) {
      let v = near(p);
      if (!v) { v = { p: [...p], faces: new Set(), edges: 0 }; raw.push(v); const key = cell(p).join(','); const l = cells.get(key); if (l) l.push(v); else cells.set(key, [v]); }
      e.faces.forEach((f) => v.faces.add(f));
      v.edges++;
    }
  }
  const verts = raw.filter((v) => v.faces.size >= 3 && !v.faces.has('?')).map((v) => ({ p: v.p, faces: [...v.faces].sort(), key: [...v.faces].sort().join('|') }));
  return { edges, faces, byKey, verts };
}

const nearestBy = (list, p, at) => { let best = null, d = Infinity; for (const x of list) { const q = dist(at(x), p); if (q < d) { d = q; best = x; } } return best; };
/** The edge an anchor means: of those between the same two faces, the nearest to where it was. MW.1579: an anchor taken from a
 *  stack of such edges also says which one from the viewer (`zi: [i, n]`), used while there are still n of them. */
function edgeFor(ix, a, type, viewDir = null) {
  const list = (ix.byKey.get([...a.faces].sort().join('|')) || []).filter((e) => !type || (type === 'circle' ? !!circOf(e) : e.type === type));
  if (a.zi && viewDir && list.length === a.zi[1]) {
    const by = list.map((e) => ({ e, w: V.dot(e.at, viewDir) })).sort((p, q) => q.w - p.w);
    const [i] = a.zi;
    // only where depth tells them apart (two at one depth keep the nearest-place rule)
    if (by[i] && by.every((q, k) => k === i || Math.abs(q.w - by[i].w) > 1e-6)) return by[i].e;
  }
  return nearestBy(list, a.p, (e) => e.at);
}

/** The extent of a round face along its axis, from the edges that bound it → [t0, t1] measured from axis point o. */
export function axisExtent(ix, face, o, d) {
  let t0 = Infinity, t1 = -Infinity;
  for (const e of ix.edges) {
    if (!e.faces.includes(face)) continue;
    const c = circOf(e);
    for (const p of c ? [c.c] : [e.a, e.b, e.at]) { const k = V.dot(V.sub(p, o), d); t0 = Math.min(t0, k); t1 = Math.max(t1, k); }
  }
  return t1 >= t0 ? [t0, t1] : [0, 0];
}

/**
 * The anchor as the part is now → the anchor with its current numbers (and `pt`, the model point it stands for), or null
 * when what it named is gone. viewDir (the view's direction) is needed for 'q'. 'uv' anchors are checked by uvHolds.
 */
export function resolveAnchor(ix, a, viewDir = null) {
  if (a.k === 'uv') return { ...a };
  if (a.k === 'ring') {   // MW.165: every hole found again, and still on one circle
    const holes = a.holes.map((h) => resolveAnchor(ix, h, viewDir));
    if (holes.some((h) => !h)) return null;
    const q = ringOf(holes);
    return q ? { ...a, holes, ...q, pt: q.o } : null;
  }
  if (a.k === 'v') {
    const key = [...a.faces].sort().join('|');
    const v = nearestBy(ix.verts.filter((q) => q.key === key), a.p, (q) => q.p);
    return v ? { ...a, p: [...v.p], pt: [...v.p] } : null;
  }
  if (a.k === 'axis') {
    const f = nearestBy(ix.faces.filter((q) => q.name === a.face && (q.type === 'cylinder' || q.type === 'cone' || q.type === 'thread') && q.axis), a.p, (q) => q.at);
    if (!f) return null;
    const d = canon(f.axis.d), o = V.sub(f.axis.o, V.mul(d, V.dot(f.axis.o, d)));
    const [t0, t1] = axisExtent(ix, a.face, o, d);
    return { ...a, p: [...f.at], o, d, r: f.r ?? a.r, ends: [V.add(o, V.mul(d, t0)), V.add(o, V.mul(d, t1))], pt: V.add(o, V.mul(d, (t0 + t1) / 2)) };
  }
  const want = a.k === 'l' ? 'line' : a.k === 'c' || a.k === 'q' ? 'circle' : a.k === 'on' ? (a.ang !== undefined ? 'circle' : 'line') : null;
  const e = edgeFor(ix, a, want, viewDir);
  if (!e) return null;
  if (a.k === 'm') return { ...a, p: [...e.at], pt: [...e.at] };
  if (a.k === 'l') return { ...a, p: [...e.at], a: [...e.a], b: [...e.b], pt: [...e.at] };
  if (a.k === 'on' && a.ang === undefined) {
    const d = canon(V.sub(e.b, e.a)), len = dist(e.a, e.b), mid = V.mul(V.add(e.a, e.b), 0.5);
    return { ...a, p: [...e.at], pt: V.add(mid, V.mul(d, Math.max(-0.5, Math.min(0.5, a.f)) * len)) };
  }
  const c = circOf(e);
  if (!c) return null;
  const out = { ...a, p: [...e.at], o: [...c.c], n: [...c.n], r: c.r, closed: isClosed(e) };
  if (a.k === 'c') out.pt = [...c.c];
  else if (a.k === 'on') { const [e1, e2] = planeAxes(c.n); out.pt = V.add(c.c, V.add(V.mul(e1, c.r * Math.cos(a.ang)), V.mul(e2, c.r * Math.sin(a.ang)))); }
  else out.pt = quadrant(c, a.side, viewDir);
  return out;
}
/** MW.165: the circle through the centers of circle anchors → { o, n, r } (model), or null when they are not on one. */
export function ringOf(holes) {
  const n = canon(holes[0].n), [e1, e2] = planeAxes(n), o0 = holes[0].o;
  const pts = holes.map((h) => { const q = V.sub(h.o, o0); return [V.dot(q, e1), V.dot(q, e2)]; });
  // two holes named alike (one gone, its neighbor found twice) are no ring
  if (holes.some((h, i) => holes.some((g, j) => j > i && dist(g.o, h.o) < 0.05))) return null;
  if (holes.some((h) => Math.abs(V.dot(V.sub(h.o, o0), n)) > 0.01)) return null;
  const c = onOneCircle(pts);
  return c ? { o: V.add(o0, V.add(V.mul(e1, c.c[0]), V.mul(e2, c.c[1]))), n, r: c.r } : null;
}
/** The end of a circle seen edge-on: its extreme square to both its normal and the view, on the side `side`. */
export function quadrant(c, side, viewDir) {
  let e = viewDir ? V.cross(c.n, viewDir) : side;
  if (V.len(e) < 1e-6) e = side;
  e = V.norm(e);
  if (V.dot(e, side) < 0) e = V.mul(e, -1);
  return V.add(c.c, V.mul(e, c.r));
}

/** The model point an anchor stands for from its stored numbers alone (where a thing whose edge is gone is still drawn). */
export function storedPoint(a, viewDir = null) {
  if (a.k === 'c' || a.k === 'ring') return a.o;
  if (a.k === 'q') return quadrant({ c: a.o, n: a.n, r: a.r }, a.side, viewDir);
  if (a.k === 'axis') return a.ends ? V.mul(V.add(a.ends[0], a.ends[1]), 0.5) : a.o;
  if (a.k === 'on' && a.last) return a.last;
  return a.p;
}

/** The anchor as the file keeps it. */
export function stored(a) {
  const out = storedBase(a);
  if (a.zi && out.faces) out.zi = [a.zi[0], a.zi[1]];   // MW.1579
  if (a.inst !== undefined) Object.assign(out, { inst: a.inst, w: [...a.w] });   // MW.1433: a placed part of an assembly (asm-dims.js)
  return out;
}
function storedBase(a) {
  if (a.k === 'uv') return { k: 'uv', uv: [r6(a.uv[0]), r6(a.uv[1])] };
  if (a.k === 'il') return { k: 'il', uv: a.uv.map((p) => [r6(p[0]), r6(p[1])]), ...(a.item ? { item: a.item, seg: a.seg } : {}) };
  if (a.k === 'fc') return { k: 'fc', c: [r6(a.c[0]), r6(a.c[1])], r: r6(a.r), ...(a.arc ? { arc: true } : {}) };
  if (a.k === 'fb') return { k: 'fb', uv: a.uv.map((p) => [r6(p[0]), r6(p[1])]), ...(a.no ? { no: a.no } : {}) };
  if (a.k === 'sk') return { k: 'sk', item: a.item, i: a.i, uv: [r6(a.uv[0]), r6(a.uv[1])], ...(a.r > 0 ? { r: r6(a.r) } : {}) };
  if (a.k === 'v') return { k: 'v', faces: [...a.faces], p: r3d(a.p) };
  if (a.k === 'ring') return { k: 'ring', holes: a.holes.map(stored), o: r3d(a.o), n: r3d(a.n), r: r6(a.r) };
  if (a.k === 'm') return { k: 'm', faces: [...a.faces], p: r3d(a.p) };
  if (a.k === 'l') return { k: 'l', faces: [...a.faces], p: r3d(a.p), a: r3d(a.a), b: r3d(a.b) };
  if (a.k === 'c') return { k: 'c', faces: [...a.faces], p: r3d(a.p), o: r3d(a.o), n: r3d(a.n), r: r6(a.r) };
  if (a.k === 'q') return { k: 'q', faces: [...a.faces], p: r3d(a.p), o: r3d(a.o), n: r3d(a.n), r: r6(a.r), side: r3d(a.side) };
  if (a.k === 'on') return { k: 'on', faces: [...a.faces], p: r3d(a.p), ...(a.ang !== undefined ? { ang: r6(a.ang) } : { f: r6(a.f) }), ...(a.pt || a.last ? { last: r3d(a.pt || a.last) } : {}) };
  const out = { k: 'axis', face: a.face, p: r3d(a.p), o: r3d(a.o), d: r3d(a.d), r: r6(a.r) };
  if (a.ends) out.ends = a.ends.map(r3d);
  return out;
}

const finite = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9;
const vec = (v, n) => Array.isArray(v) && v.length === n && v.every(finite);
const NAME = (s) => typeof s === 'string' && s.length > 0 && s.length <= 300 && !/[\u0000-\u001f]/.test(s);
/** An anchor from an untrusted file → a clean copy, or null. */
export function readAnchor(a) {
  const out = readBase(a);
  // MW.1579: a tiebreak that cannot be read is dropped, the anchor stays
  const z = out?.faces && a.zi;
  if (Array.isArray(z) && z.length === 2 && z.every((v) => Number.isInteger(v) && v >= 0) && z[0] < z[1] && z[1] <= 1000) out.zi = [z[0], z[1]];
  if (out && a.inst !== undefined) { if (!/^i\d{1,9}$/.test(a.inst) || !vec(a.w, 16)) return null; Object.assign(out, { inst: a.inst, w: [...a.w] }); }   // MW.1433
  return out;
}
function readBase(a) {
  if (!a || typeof a !== 'object' || !KINDS.includes(a.k)) return null;
  if (a.k === 'uv') return vec(a.uv, 2) ? { k: 'uv', uv: [...a.uv] } : null;
  if (a.k === 'il') {   // MW.1011
    if (!Array.isArray(a.uv) || a.uv.length !== 2 || !a.uv.every((p) => vec(p, 2)) || Math.hypot(a.uv[1][0] - a.uv[0][0], a.uv[1][1] - a.uv[0][1]) <= 1e-9) return null;
    const line = { k: 'il', uv: a.uv.map((p) => [...p]) };
    if (a.item === undefined) return line;
    return typeof a.item === 'string' && /^a[1-9]\d{0,8}$/.test(a.item) && Number.isInteger(a.seg) && a.seg >= 0 && a.seg < 10000 ? { ...line, item: a.item, seg: a.seg } : null;
  }
  if (a.k === 'fc') return vec(a.c, 2) && finite(a.r) && a.r > 0 ? { k: 'fc', c: [...a.c], r: a.r, ...(a.arc ? { arc: true } : {}) } : null;   // MW.1109
  if (a.k === 'fb') {   // MW.1109
    if (!Array.isArray(a.uv) || a.uv.length !== 2 || !a.uv.every((p) => vec(p, 2)) || Math.hypot(a.uv[1][0] - a.uv[0][0], a.uv[1][1] - a.uv[0][1]) <= 1e-9) return null;
    if (a.no !== undefined && !(Number.isInteger(a.no) && a.no > 0 && a.no < 100000)) return null;
    return { k: 'fb', uv: a.uv.map((p) => [...p]), ...(a.no !== undefined ? { no: a.no } : {}) };
  }
  if (a.k === 'sk') {   // MW.1057
    if (typeof a.item !== 'string' || !/^a[1-9]\d{0,8}$/.test(a.item) || !Number.isInteger(a.i) || a.i < 0 || a.i >= 11000 || !vec(a.uv, 2)) return null;
    if (a.r !== undefined && !(finite(a.r) && a.r > 0)) return null;
    return { k: 'sk', item: a.item, i: a.i, uv: [...a.uv], ...(a.r !== undefined ? { r: a.r } : {}) };
  }
  if (a.k === 'ring') {   // MW.165
    if (!Array.isArray(a.holes) || a.holes.length < 3 || a.holes.length > MAX_RING || !vec(a.o, 3) || !vec(a.n, 3) || !finite(a.r) || a.r <= 0) return null;
    const holes = a.holes.map((h) => (h?.k === 'c' ? readAnchor(h) : null));
    return holes.every(Boolean) ? { k: 'ring', holes, o: [...a.o], n: [...a.n], r: a.r } : null;
  }
  if (a.k === 'axis') {
    if (!NAME(a.face) || !vec(a.p, 3) || !vec(a.o, 3) || !vec(a.d, 3) || !finite(a.r)) return null;
    if (a.ends !== undefined && !(Array.isArray(a.ends) && a.ends.length === 2 && a.ends.every((q) => vec(q, 3)))) return null;
    return { k: 'axis', face: a.face, p: [...a.p], o: [...a.o], d: [...a.d], r: a.r, ...(a.ends ? { ends: a.ends.map((q) => [...q]) } : {}) };
  }
  const n = Array.isArray(a.faces) ? a.faces.length : 0;
  if (!(a.k === 'v' ? n >= 3 && n <= 40 : n === 2) || !a.faces.every(NAME) || !vec(a.p, 3)) return null;
  const out = { k: a.k, faces: [...a.faces], p: [...a.p] };
  if (a.k === 'l') { if (!vec(a.a, 3) || !vec(a.b, 3)) return null; out.a = [...a.a]; out.b = [...a.b]; }
  if (a.k === 'c' || a.k === 'q') { if (!vec(a.o, 3) || !vec(a.n, 3) || !finite(a.r) || a.r <= 0) return null; Object.assign(out, { o: [...a.o], n: [...a.n], r: a.r }); }
  if (a.k === 'q') { if (!vec(a.side, 3)) return null; out.side = [...a.side]; }
  if (a.k === 'on') {
    if (finite(a.ang)) out.ang = a.ang; else if (finite(a.f)) out.f = a.f; else return null;
    if (vec(a.last, 3)) out.last = [...a.last];
  }
  return out;
}

// ---------------------------------------------------------------- what can be clicked in a view

const uvOf = (basis, p) => [V.dot(p, basis.right), V.dot(p, basis.up)];

/**
 * Everything of the part that can be taken hold of in a view → { points: [{ uv, w (toward the viewer), anchor }],
 * curves: [{ pts:[uv…], anchor, type:'line'|'circle', face (round and seen face-on), r }], axes: [{ pts:[uv,uv], anchor }] }.
 * `limit` ({ cutAt }) leaves out what a section has cut away. basis = the view's { right, up, dir }.
 */
export function viewCandidates(ix, basis, { cutAt = null } = {}) {
  const points = [], curves = [], axes = [];
  const w = (p) => V.dot(p, basis.dir);
  const gone = (p) => cutAt !== null && w(p) > cutAt + 1e-4;
  const add = (p, anchor, rank) => { if (!gone(p)) points.push({ uv: uvOf(basis, p), w: w(p), rank, anchor, p3: p }); };   // p3 (MW.1579): the model points, to tell hidden from seen
  for (const v of ix.verts) add(v.p, { k: 'v', faces: v.faces, p: v.p }, 0);
  for (const e of ix.edges) {
    if (e.faces.includes('?')) continue;
    const c = circOf(e);
    if (c) {
      const facing = Math.abs(V.dot(V.norm(c.n), basis.dir));
      add(c.c, { k: 'c', faces: e.faces, p: e.at, o: c.c, n: c.n, r: c.r }, 1);
      const anchor = { k: 'c', faces: e.faces, p: e.at, o: c.c, n: c.n, r: c.r };
      if (facing < 1e-4) {   // edge-on: its two ends, and the line it shows as
        const ends = [1, -1].map((s) => {
          const side = V.mul(V.norm(V.cross(c.n, basis.dir)), s);
          return { k: 'q', faces: e.faces, p: e.at, o: c.c, n: c.n, r: c.r, side };
        });
        const pts = ends.map((q) => quadrant(c, q.side, basis.dir));
        // a partial arc seen edge-on may not reach an extreme
        const reaches = (p) => isClosed(e) || onArc(e, c, p);
        ends.forEach((q, i) => { if (reaches(pts[i])) add(pts[i], q, 1); });
        if (!gone(c.c) && isClosed(e)) curves.push({ pts: pts.map((p) => uvOf(basis, p)), p3: pts, w: w(c.c), type: 'edgeon', anchor, ends, circ: c });
      } else if (!gone(c.c)) {
        const poly = circlePoly(e, c);
        curves.push({ pts: poly.map((p) => uvOf(basis, p)), p3: poly, w: w(c.c), type: 'circle', face: facing > 1 - 1e-6, closed: isClosed(e), r: c.r, anchor });
      }
      if (!isClosed(e)) add(e.at, { k: 'm', faces: e.faces, p: e.at }, 3);
      continue;
    }
    if (e.type !== 'line') continue;
    add(e.at, { k: 'm', faces: e.faces, p: e.at }, 2);
    if (gone(e.a) && gone(e.b)) continue;
    const pa = uvOf(basis, e.a), pb = uvOf(basis, e.b);
    if (Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) > 1e-6) curves.push({ pts: [pa, pb], p3: [e.a, e.b], w: Math.max(w(e.a), w(e.b)), type: 'line', anchor: { k: 'l', faces: e.faces, p: e.at, a: e.a, b: e.b } });
  }
  const seen = new Set();
  for (const f of ix.faces) {
    if (!f.name || !f.axis || (f.type !== 'cylinder' && f.type !== 'cone') || seen.has(f.name)) continue;
    if (Math.abs(V.dot(V.norm(f.axis.d), basis.dir)) > 1e-4) continue;
    seen.add(f.name);
    const q = resolveAnchor(ix, { k: 'axis', face: f.name, p: f.at, o: f.axis.o, d: f.axis.d, r: f.r || 1 });
    if (q && !gone(q.pt)) axes.push({ pts: q.ends.map((p) => uvOf(basis, p)), anchor: q });
  }
  return { points, curves, axes, dir: basis.dir };
}

export function circlePoly(e, c, n = 72) {
  const e1 = V.norm(V.sub(e.a, c.c)), e2 = V.norm(V.cross(c.n, e1));
  let sweep = 2 * Math.PI;
  if (!isClosed(e)) {
    const angle = (p) => { const q = V.sub(p, c.c); const a = Math.atan2(V.dot(q, e2), V.dot(q, e1)); return a < 0 ? a + 2 * Math.PI : a; };
    const am = angle(e.at), ab = angle(e.b);
    sweep = am <= ab ? ab : ab - 2 * Math.PI;   // the way that passes the middle point
  }
  return Array.from({ length: n + 1 }, (_, i) => { const a = sweep * i / n; return V.add(c.c, V.add(V.mul(e1, c.r * Math.cos(a)), V.mul(e2, c.r * Math.sin(a)))); });
}
function onArc(e, c, p) {
  const poly = circlePoly(e, c, 180);
  return poly.some((q) => dist(q, p) <= c.r * 0.02 + 1e-6);
}

const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const k = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return { d: Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k), q: [a[0] + dx * k, a[1] + dy * k], k };
};

/** Which edge or point of the part a candidate's anchor means: two hits with the same words are one thing. */
export function anchorKey(a) {
  const q = (v) => (Array.isArray(v) ? v.map((x) => Math.round(x * 1e4) / 1e4).join(',') : '');
  if (a.k === 'axis') return 'axis|' + a.face + '|' + q(a.p);
  return a.k + '|' + [...(a.faces || [])].sort().join('|') + '|' + q(a.p) + (a.k === 'q' ? '|' + q(a.side) : '');
}

/** Every hit of one kind within `tol`, unsorted, in the order the candidates are held. */
function hitsOf(cand, uv, tol, kind, list) {
  const take = (d, w, rank, hit) => { if (d <= tol) list.push({ ...hit, d, w, rank }); };
  if (kind === 'point') for (const p of cand.points) take(Math.hypot(p.uv[0] - uv[0], p.uv[1] - uv[1]), p.w, p.rank, { type: 'point', anchor: p.anchor, uv: p.uv, at3: p.p3 });
  if (kind === 'line' || kind === 'circle') {
    for (const c of cand.curves) {
      if (kind === 'line' ? c.type !== 'line' : c.type === 'line') continue;
      for (let i = 0; i + 1 < c.pts.length; i++) {
        const s = segDist(uv, c.pts[i], c.pts[i + 1]);
        take(s.d, c.w, c.type === 'circle' && c.face ? 0 : 1, { type: c.type === 'line' ? 'line' : 'circle', anchor: c.anchor, uv: s.q, closed: c.closed, face: c.face, edgeOn: c.type === 'edgeon', pts: c.pts, ends: c.ends, p3: c.p3, at3: c.p3 && atOn(c, i, s.k), near3: c.type === 'circle' && c.p3 ? [0.99, 1.01].map((f) => V.add(c.anchor.o, V.mul(V.sub(atOn(c, i, s.k), c.anchor.o), f))) : [], depthAt: c.p3 ? V.dot(atOn(c, i, s.k), cand.dir || [0, 0, 0]) : c.w });
      }
    }
  }
  if (kind === 'axis') for (const a of cand.axes) {
    const s = segDist(uv, a.pts[0], a.pts[1]);
    const mid = [(a.pts[0][0] + a.pts[1][0]) / 2, (a.pts[0][1] + a.pts[1][1]) / 2];
    const len = Math.hypot(a.pts[1][0] - a.pts[0][0], a.pts[1][1] - a.pts[0][1]) || 1;
    // anywhere over the round face: within its radius of the axis
    const across = Math.abs((uv[0] - mid[0]) * (a.pts[1][1] - a.pts[0][1]) - (uv[1] - mid[1]) * (a.pts[1][0] - a.pts[0][0])) / len;
    const along = Math.abs((uv[0] - mid[0]) * (a.pts[1][0] - a.pts[0][0]) + (uv[1] - mid[1]) * (a.pts[1][1] - a.pts[0][1])) / len;
    const d = along <= len / 2 + tol && across <= a.anchor.r + tol ? Math.min(s.d, tol) : s.d;
    take(d, 0, 0, { type: 'axis', anchor: a.anchor, uv: s.q, pts: a.pts });
  }
}
/** The model point of a curve at fraction k of its piece i (an edge-on circle: the chord between its two ends). */
const atOn = (c, i, k) => V.add(c.p3[i], V.mul(V.sub(c.p3[i + 1], c.p3[i]), k));
/** The one that wins among hits: the closest; within 5 percent of the tolerance rank decides, then depth (nearest the viewer). */
function bestOf(hits, tol) {
  let best = null;
  for (const h of hits) if (!best || h.d < best.d - tol * 0.05 || (Math.abs(h.d - best.d) <= tol * 0.05 && (h.rank < best.rank || (h.rank === best.rank && h.w > best.w + 1e-6)))) best = h;
  return best;
}

/**
 * MW.1579: ALL the different model things under a view point, of the first kind in `want` that has any, in the order pickAnchor
 * takes them (so the first is pickAnchor's answer). Each also says `hidden` (something nearer the viewer lies over it at the
 * picked place; `covered(point3)` decides, false without it) and `depthAt` (toward the viewer, at the picked place).
 */
export function pickAnchors(cand, uv, tol, want = ['point', 'circle', 'line'], covered = null) {
  for (const kind of want) {
    const hits = [];
    hitsOf(cand, uv, tol, kind, hits);
    if (!hits.length) continue;
    // one thing hit on several of its pieces (a circle's chords) is one candidate: its best piece
    const by = new Map();
    for (const h of hits) { const key = anchorKey(h.anchor), l = by.get(key); if (l) l.push(h); else by.set(key, [h]); }
    let left = [...by.entries()].map(([key, l]) => ({ ...bestOf(l, tol), key }));
    const out = [];
    while (left.length) {
      const b = bestOf(left, tol);
      left = left.filter((h) => h !== b);
      // a round edge is also asked just inside and just outside: its true circle does not run exactly along the faceted rim
      out.push({ ...b, hidden: !!(covered && b.at3 && (covered(b.at3) || b.near3?.some(covered))), depthAt: b.depthAt ?? b.w });
    }
    return out;
  }
  return [];
}

/**
 * What is under a view point `uv`, within `tol` (view mm). want = which kinds to take, in order: 'point' (corners, centers,
 * ends, middles), 'line' (a straight edge), 'circle' (a circle on its rim, or the line it shows as edge-on), 'axis'.
 * Among things drawn in the same place the one nearest the viewer wins. → { type, anchor, uv, d, closed?, face? } or null
 */
export function pickAnchor(cand, uv, tol, want = ['point', 'circle', 'line']) {
  return pickAnchors(cand, uv, tol, want)[0] || null;
}

/**
 * MW.1136: a click in empty space in line with a straight edge, past its end → the same pick a direct click on that edge gives
 * (same anchor, `carried: true`), or null. The endless line of the edge must pass within `tol` of the click, and the nearer end
 * lie within `limit` of it (view mm). Several: the nearer line wins, then the nearer end. Tried after everything else.
 */
export function pickCarried(cand, uv, tol, limit) {
  let best = null;
  for (const c of cand.curves) {
    if (c.type !== 'line') continue;
    const [a, b] = c.pts, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (!(L > 1e-9)) continue;
    const along = ((uv[0] - a[0]) * dx + (uv[1] - a[1]) * dy) / L, across = Math.abs((uv[0] - a[0]) * dy - (uv[1] - a[1]) * dx) / L;
    if (across > tol) continue;
    const past = along < 0 ? -along : along > L ? along - L : 0;
    if (past <= 0 || past > limit) continue;
    const end = along < 0 ? a : b;
    if (!best || across < best.across - tol * 0.05 || (Math.abs(across - best.across) <= tol * 0.05 && past < best.past)) best = { across, past, w: c.w, hit: { type: 'line', anchor: c.anchor, uv: end.slice(), closed: undefined, face: undefined, edgeOn: false, pts: c.pts, ends: undefined, carried: true } };
  }
  return best ? best.hit : null;
}

/** The anchor for a point along a picked edge (GD&T symbols that are not on a corner or a middle). */
export function onEdge(hit) {
  if (hit.type === 'line') {
    const e = hit.anchor, d = canon(V.sub(e.b, e.a)), mid = V.mul(V.add(e.a, e.b), 0.5);
    const [pa, pb] = hit.pts, dx = pb[0] - pa[0], dy = pb[1] - pa[1], L = dx * dx + dy * dy;
    const k = L > 0 ? ((hit.uv[0] - pa[0]) * dx + (hit.uv[1] - pa[1]) * dy) / L : 0.5;
    const p3 = V.add(e.a, V.mul(V.sub(e.b, e.a), k)), len = V.len(V.sub(e.b, e.a));
    return { k: 'on', faces: e.faces, p: e.p, f: V.dot(V.sub(p3, mid), d) / len, last: p3 };
  }
  return null;
}
/** The point of a circle seen face-on nearest view point uv, as an 'on' anchor. */
export function onCircle(anchor, basis, uv) {
  const [e1, e2] = planeAxes(anchor.n);
  const c = uvOf(basis, anchor.o);
  const a1 = uvOf(basis, e1), a2 = uvOf(basis, e2);
  const d = [uv[0] - c[0], uv[1] - c[1]];
  const det = a1[0] * a2[1] - a1[1] * a2[0];
  if (Math.abs(det) < 1e-9) return null;
  const x = (d[0] * a2[1] - d[1] * a2[0]) / det, y = (a1[0] * d[1] - a1[1] * d[0]) / det;
  const ang = Math.atan2(y, x);
  const last = V.add(anchor.o, V.add(V.mul(e1, anchor.r * Math.cos(ang)), V.mul(e2, anchor.r * Math.sin(ang))));
  return { k: 'on', faces: anchor.faces, p: anchor.p, ang, last };
}

/** The lines a view draws, for 'uv' anchors: its visible, hidden and cut segments (a flat pattern: its own segments). */
export function uvHolds(segs, uv, tol = 0.05) {
  return segs.some((g) => segDist(uv, [g[0], g[1]], [g[2], g[3]]).d <= tol);
}
/** The straight sides of a line, polyline or rectangle a person drew on a view → [[p, q], …] in view millimetres. */
export function itemSides(q) {
  if (q?.kind !== 'sketch' || !q.view || q.shape === 'circle') return [];
  if (q.shape === 'rect') { const [[x0, y0], [x1, y1]] = q.pts, c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; return c.map((p, i) => [p, c[(i + 1) % 4]]); }
  const out = q.pts.slice(1).map((p, i) => [q.pts[i], p]);
  if (q.closed && q.pts.length > 2) out.push([q.pts[q.pts.length - 1], q.pts[0]]);
  return out;
}
/**
 * MW.1057: the points of a shape drawn on a view that a dimension can take hold of → [{ i, uv, r? }] (see the head comment for i).
 * A circle gives its center (with r); a line, polyline or rectangle its vertices and the middles of its sides.
 */
export function itemPoints(q) {
  if (q?.kind !== 'sketch' || !q.view || !Array.isArray(q.pts)) return [];
  if (q.shape === 'circle') {
    const r = q.pts.length > 1 ? Math.hypot(q.pts[1][0] - q.pts[0][0], q.pts[1][1] - q.pts[0][1]) : 0;
    return r > 1e-9 ? [{ i: 0, uv: [...q.pts[0]], r }] : [];
  }
  const corners = q.shape === 'rect' ? (q.pts.length > 1 ? [[q.pts[0][0], q.pts[0][1]], [q.pts[1][0], q.pts[0][1]], [q.pts[1][0], q.pts[1][1]], [q.pts[0][0], q.pts[1][1]]] : []) : q.pts;
  const out = corners.map((p, i) => ({ i, uv: [p[0], p[1]] }));
  itemSides(q).forEach(([a, b], j) => out.push({ i: 1000 + j, uv: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }));
  return out;
}
/** MW.1057: point `i` of a drawn shape as it is now → { uv, r? } or null. */
export const itemPoint = (q, i) => itemPoints(q).find((p) => p.i === i) || null;

/**
 * MW.1011: the straight drawn line under a click that is no edge of the part → an 'il' anchor with `near` (the point on
 * it), or null. Lines the person drew on the view come first; then the view's own segments, leaving out short pieces and
 * the pieces of a curve (a segment that goes on into another at a slight angle).
 */
export function drawnLineAt(items, viewId, segs, uv, tol, minLen = 0) {
  let best = null, d = tol;
  for (const q of items || []) {
    if (q.view !== viewId) continue;
    itemSides(q).forEach(([a, b], seg) => { const s = segDist(uv, a, b); if (s.d <= d) { d = s.d; best = { anchor: { k: 'il', uv: [[...a], [...b]], item: q.id, seg }, near: s.q }; } });
  }
  if (best) return best;
  for (const g of segs) {
    const a = [g[0], g[1]], b = [g[2], g[3]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len <= Math.max(minLen, 1e-9)) continue;
    const s = segDist(uv, a, b);
    if (s.d > d) continue;
    const bends = segs.some((h) => {
      if (h === g) return false;
      const c = [h[0], h[1]], e = [h[2], h[3]], l2 = Math.hypot(e[0] - c[0], e[1] - c[1]);
      if (l2 <= 1e-9 || ![c, e].some((p) => [a, b].some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1e-6))) return false;
      const turn = Math.abs((b[0] - a[0]) * (e[1] - c[1]) - (b[1] - a[1]) * (e[0] - c[0])) / (len * l2);
      return turn > 0.009 && turn < 0.42 && l2 < len * 3;
    });
    if (!bends) { d = s.d; best = { anchor: { k: 'il', uv: [a, b] }, near: s.q }; }
  }
  return best;
}
/** Snap a view point to a drawn segment's end (else onto a segment) within tol → { uv } or null. */
export function snapUv(segs, uv, tol) {
  let end = null, on = null, de = tol, dd = tol;
  for (const g of segs) {
    for (const q of [[g[0], g[1]], [g[2], g[3]]]) { const d = Math.hypot(q[0] - uv[0], q[1] - uv[1]); if (d <= de) { de = d; end = q; } }
    const s = segDist(uv, [g[0], g[1]], [g[2], g[3]]); if (s.d <= dd) { dd = s.d; on = s.q; }
  }
  return end ? { uv: end } : on ? { uv: on } : null;
}

// ---------------------------------------------------------------- MW.1109: a flat pattern view's own circles, arcs and bend lines
/**
 * What a flat pattern holds that dimensions can take (read from its own `segs` and `bends`, never from the short lines a
 * circle is drawn with) → { circles: [{ c, r, arc?, a0?, a1? }], bends: [{ a, b, no? }], corners: [uv] }. Straight bends only.
 * `corners` are the real corners of the outline (the ends of lines and polylines and of arcs), no point along a circle.
 */
export function flatPartsOf(fl) {
  const circles = [], bends = [], corners = [];
  const arcEnd = (g, deg) => [g.c[0] + g.r * Math.cos(deg * Math.PI / 180), g.c[1] + g.r * Math.sin(deg * Math.PI / 180)];
  for (const g of fl?.segs || []) {
    if (g.type === 'line') corners.push([g.a[0], g.a[1]], [g.b[0], g.b[1]]);
    else if (g.type === 'poly') for (const p of g.pts) corners.push([p[0], p[1]]);
    else if (g.type === 'circle') circles.push({ c: [g.c[0], g.c[1]], r: g.r });
    else if (g.type === 'arc') { circles.push({ c: [g.c[0], g.c[1]], r: g.r, arc: true, a0: g.a0, a1: g.a1 }); corners.push(arcEnd(g, g.a0), arcEnd(g, g.a1)); }
  }
  for (const s of fl?.slits || []) corners.push([s.a[0], s.a[1]], [s.b[0], s.b[1]]);
  for (const b of fl?.bends || []) if (!b.arc && b.a && b.b) bends.push({ a: [b.a[0], b.a[1]], b: [b.b[0], b.b[1]], ...(b.no ? { no: b.no } : {}) });
  return { circles, bends, corners };
}
const onSweep = (g, p) => {
  if (!g.arc) return true;
  const a = ((Math.atan2(p[1] - g.c[1], p[0] - g.c[0]) * 180 / Math.PI) % 360 + 360) % 360;
  const sw = (((g.a1 - g.a0) % 360) + 360) % 360 || 360;
  return ((a - g.a0) % 360 + 360) % 360 <= sw + 1e-6;
};
/** The circle or arc of the flat pattern an 'fc' anchor stands for → its numbers, or null (center and radius within 0.01 mm). */
export function fcFind(parts, a) {
  return parts?.circles.find((g) => !!g.arc === !!a.arc && Math.hypot(g.c[0] - a.c[0], g.c[1] - a.c[1]) <= 0.01 && Math.abs(g.r - a.r) <= 0.01) || null;
}
/** The straight bend an 'fb' anchor stands for: the one with that number, else the one with those ends → { a, b, no? } or null. */
export function fbFind(parts, a) {
  const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 0.01;
  const byEnds = parts?.bends.find((b) => (same(b.a, a.uv[0]) && same(b.b, a.uv[1])) || (same(b.a, a.uv[1]) && same(b.b, a.uv[0])));
  if (byEnds) return byEnds;
  return (a.no && parts?.bends.find((b) => b.no === a.no)) || null;
}
/**
 * What is under a flat pattern view point, within tol, in the order of `want` ('point', 'circle', 'line') → a pick like pickAnchor's
 * ({ type, anchor, uv, pts?, closed?, face? }) or null. Points are the outline's real corners and any point of a line the
 * person drew; a circle or arc is taken on its rim (a small hole also from inside); a line is a straight edge ('il') or a bend line ('fb').
 */
export function pickFlat(parts, segs, items, viewId, uv, tol, want = ['point', 'circle', 'line']) {
  for (const kind of want) {
    if (kind === 'point') {
      let best = null, d = tol;
      for (const p of parts.corners) { const e = Math.hypot(p[0] - uv[0], p[1] - uv[1]); if (e <= d) { d = e; best = p; } }
      if (!best && !want.includes('line') && !want.includes('circle')) { const snap = snapUv(segs, uv, tol); if (snap) best = snap.uv; }
      if (best) return { type: 'point', anchor: { k: 'uv', uv: best.map((v) => Math.round(v * 1e4) / 1e4) }, uv: best, free: true };
    }
    if (kind === 'circle') {
      let best = null, d = Infinity;
      for (const g of parts.circles) {
        const dc = Math.hypot(uv[0] - g.c[0], uv[1] - g.c[1]);
        if (!onSweep(g, uv)) continue;
        let e = Math.abs(dc - g.r);
        if (!g.arc && dc < g.r && g.r <= 4 * tol) e = Math.min(e, tol * 0.5);   // inside a small hole
        if (e <= tol && e < d) {
          d = e;
          const a = Math.atan2(uv[1] - g.c[1], uv[0] - g.c[0]);
          best = { type: 'circle', anchor: { k: 'fc', c: g.c.map((v) => Math.round(v * 1e6) / 1e6), r: Math.round(g.r * 1e6) / 1e6, ...(g.arc ? { arc: true } : {}) }, uv: [g.c[0] + g.r * Math.cos(a), g.c[1] + g.r * Math.sin(a)], closed: !g.arc, face: true };
        }
      }
      if (best) return best;
    }
    if (kind === 'line') {
      let best = null, d = tol;
      for (const b of parts.bends) {
        const s = segDist(uv, b.a, b.b);
        if (s.d <= d) { d = s.d; best = { type: 'line', anchor: { k: 'fb', uv: [[...b.a], [...b.b]], ...(b.no ? { no: b.no } : {}) }, uv: s.q, pts: [[...b.a], [...b.b]] }; }
      }
      const edge = drawnLineAt(items, viewId, segs, uv, d, 0);
      if (edge) {
        const s = edge.anchor.uv ? segDist(uv, edge.anchor.uv[0], edge.anchor.uv[1]) : null;
        if (!best || (s && s.d < d - 1e-9)) best = { type: 'line', anchor: edge.anchor, uv: edge.near, pts: edge.anchor.uv, ...(edge.anchor.item ? { drawn: true } : {}) };
      }
      if (best) return best;
    }
  }
  return null;
}
