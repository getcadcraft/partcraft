/* SPDX-License-Identifier: Apache-2.0 */
/**
 * slice-query.js (0.14 MW.279): the outlines and area of a part cut by a plane. DOM-free; the Measure tool's Slice, the
 * script call sliceAt and the assistant tool slice_at all answer from here. 64-bit throughout; the figures are those of the
 * triangle mesh given (curves are as fine as the mesh). Millimeters.
 *
 *   slicePlane({ plane: 'top'|'front'|'right', height } | { normal, point?, height }) → { n (unit), c }  (n·p = c)
 *   slicePart(mesh { positions|nodes, indices|elems }, { n, c }) → {
 *       loops: [[[x, y]…]…]  plane coordinates; outer outlines counter-clockwise, holes clockwise, seen against n
 *       area, perimeter, pieces, holes, centroid [x, y] | null, size [x, y], open (outlines that did not close: left out),
 *       nudged (0, or how far the plane was moved along n because it lay in a flat face), frame: { n, u, v, c } }
 *   slicer(mesh, n) → (c) => the same, for many heights of one plane
 *   toWorld(frame, [x, y]) → [X, Y, Z]
 *   sliceHeights(from, to, step) → the heights of a table (at most MAX_ROWS)
 *
 * Plane coordinates: x = p·u, y = p·v, so they are model coordinates. top (XZ): x = X, y = −Z. front (XY): x = X, y = Y.
 * right (YZ): x = −Z, y = Y.
 */
import { t } from './i18n.js';

export const SLICE_PLANES = { front: [0, 0, 1], top: [0, 1, 0], right: [1, 0, 0] };
export const MAX_ROWS = 500;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const finite3 = (v) => !!v && v.length === 3 && [0, 1, 2].every((k) => Number.isFinite(v[k]));
const unit = (v) => {
  const l = finite3(v) ? Math.hypot(v[0], v[1], v[2]) : 0;
  if (!(l > 1e-12) || !Number.isFinite(l)) throw new Error(t('slice.err.normal'));
  return [v[0] / l + 0, v[1] / l + 0, v[2] / l + 0];
};

export function slicePlane({ plane = 'top', normal = null, point = null, height = 0 } = {}) {
  if (!Number.isFinite(height)) throw new Error(t('slice.err.height'));
  if (!normal && !Object.hasOwn(SLICE_PLANES, plane)) throw new Error(t('slice.err.plane'));
  const n = unit(normal ? Array.from(normal) : SLICE_PLANES[plane]);
  if (point && !finite3(point)) throw new Error(t('slice.err.point'));
  return { n, c: (point ? dot(n, point) : 0) + height };
}

/** The plane's x and y directions, u × v = n: as the standard views show them. */
function basis(n) {
  if (Math.abs(n[1]) > 0.999999) { const u = unit([1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]]); return { u, v: cross(n, u).map((x) => x + 0) }; }
  const v = unit([-n[1] * n[0], 1 - n[1] * n[1], -n[1] * n[2]]);
  return { u: cross(v, n).map((x) => x + 0), v };
}

export const toWorld = (f, p) => [0, 1, 2].map((k) => f.n[k] * f.c + f.u[k] * p[0] + f.v[k] * p[1]);

export function slicer(mesh, normal) {
  const P = mesh?.positions || mesh?.nodes, I = mesh?.indices || mesh?.elems;
  if (!P || !I) throw new Error(t('slice.err.no_solid'));
  const n = unit(Array.from(normal)), { u, v } = basis(n);
  const count = P.length / 3;
  const D = new Float64Array(count), X = new Float64Array(count), Y = new Float64Array(count);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) {
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    D[i] = n[0] * x + n[1] * y + n[2] * z; X[i] = u[0] * x + u[1] * y + u[2] * z; Y[i] = v[0] * x + v[1] * y + v[2] * z;
    for (let k = 0; k < 3; k++) { const q = P[3 * i + k]; if (q < lo[k]) lo[k] = q; if (q > hi[k]) hi[k] = q; }
  }
  // the join tolerance follows the part's size
  const tol = 1e-6 * Math.max(1, count ? Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) : 1);

  /** Is the plane lying in a flat face (a triangle wholly within the tolerance of it)? */
  const inFace = (c) => {
    for (let k = 0; k < I.length; k += 3) if (Math.abs(D[I[k]] - c) <= tol && Math.abs(D[I[k + 1]] - c) <= tol && Math.abs(D[I[k + 2]] - c) <= tol) return true;
    return false;
  };

  function cut(c) {
    // the points where the plane crosses triangle edges, one node per place
    const px = [], py = [], cells = new Map();
    const node = (x, y) => {
      const i = Math.floor(x / (2 * tol)), j = Math.floor(y / (2 * tol));
      for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
        for (const q of cells.get(a + ',' + b) || []) if (Math.abs(px[q] - x) <= tol && Math.abs(py[q] - y) <= tol) return q;
      }
      const q = px.push(x) - 1; py.push(y);
      const key = i + ',' + j, list = cells.get(key);
      if (list) list.push(q); else cells.set(key, [q]);
      return q;
    };
    const segs = [], at = [], seen = new Map();
    for (let k = 0; k < I.length; k += 3) {
      const a = I[k], b = I[k + 1], d = I[k + 2];
      const sa = D[a] > c, sb = D[b] > c, sd = D[d] > c;
      if (sa === sb && sb === sd) continue;
      let from = -1, to = -1;
      for (const [p, q, sp, sq] of [[a, b, sa, sb], [b, d, sb, sd], [d, a, sd, sa]]) {
        if (sp === sq) continue;
        // worked from the lower end up, so the two triangles of an edge get the very same point
        const l = sp ? q : p, h = sp ? p : q, s = (c - D[l]) / (D[h] - D[l]);
        const id = node(X[l] + s * (X[h] - X[l]), Y[l] + s * (Y[h] - Y[l]));
        // an outward triangle leaves the material on the left going from the edge that climbs to the one that falls
        if (sq) from = id; else to = id;
      }
      if (from < 0 || to < 0 || from === to) continue;
      const key = from < to ? from + ':' + to : to + ':' + from;
      if (seen.has(key)) continue;   // the same line twice (two bodies against each other)
      const s = segs.push({ a: from, b: to, used: false }) - 1;
      seen.set(key, s);
      (at[from] ||= []).push(s); (at[to] ||= []).push(s);
    }

    // join end to end; at a meeting of several, go the way the triangles face
    const walk = (first, start) => {
      const path = [start];
      let s = first, here = start;
      while (s !== undefined) {
        segs[s].used = true;
        here = segs[s].a === here ? segs[s].b : segs[s].a;
        if (here === start) return { path, closed: true };
        path.push(here);
        const free = at[here].filter((i) => !segs[i].used);
        s = free.find((i) => segs[i].a === here) ?? free[0];
      }
      return { path, closed: false };
    };
    const rings = [];
    let open = 0;
    // open runs first, from their loose ends
    for (let q = 0; q < at.length; q++) {
      if (!at[q] || at[q].length % 2 === 0) continue;
      for (const s of at[q]) if (!segs[s].used) { const w = walk(s, q); if (w.closed) rings.push(w.path); else open++; }
    }
    for (let s = 0; s < segs.length; s++) {
      if (segs[s].used) continue;
      const w = walk(s, segs[s].a);
      if (w.closed) rings.push(w.path); else open++;
    }

    // tidy: points that lie on the straight line between their neighbours go; slivers with no width go
    const loops = [];
    for (const ring of rings) {
      const pts = straighten(ring.map((q) => [px[q] + 0, py[q] + 0]), tol);
      if (pts.length < 3) continue;
      const m = measureLoop(pts);
      if (Math.abs(m.area) <= tol * m.length) continue;
      loops.push({ pts, ...m });
    }

    // a hole is an outline inside an odd number of others
    for (const l of loops) {
      const p = [(l.pts[0][0] + l.pts[1][0]) / 2, (l.pts[0][1] + l.pts[1][1]) / 2];
      let depth = 0;
      for (const o of loops) {
        if (o === l || Math.abs(o.area) <= Math.abs(l.area)) continue;
        if (p[0] < o.box[0] || p[0] > o.box[2] || p[1] < o.box[1] || p[1] > o.box[3]) continue;
        if (inside(p, o.pts)) depth++;
      }
      l.hole = depth % 2 === 1;
    }
    loops.sort((a, b) => (a.hole - b.hole) || Math.abs(b.area) - Math.abs(a.area));
    let area = 0, perimeter = 0, mx = 0, my = 0, holes = 0;
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const l of loops) {
      if ((l.area < 0) !== l.hole) { l.pts.reverse(); l.area = -l.area; l.mx = -l.mx; l.my = -l.my; }
      area += l.area; mx += l.mx; my += l.my; perimeter += l.length;
      if (l.hole) holes++;
      for (let k = 0; k < 2; k++) { box[k] = Math.min(box[k], l.box[k]); box[k + 2] = Math.max(box[k + 2], l.box[k + 2]); }
    }
    return {
      loops: loops.map((l) => l.pts), area, perimeter, pieces: loops.length - holes, holes,
      centroid: area > 0 ? [mx / area + 0, my / area + 0] : null,
      size: loops.length ? [box[2] - box[0], box[3] - box[1]] : [0, 0],
      open,
    };
  }

  return (c) => {
    if (!Number.isFinite(c)) throw new Error(t('slice.err.height'));
    let used = c, r;
    if (inFace(c)) {
      // a plane in a flat face cuts nothing cleanly: move it a hair, below first, above when there is nothing below
      used = c - 4 * tol; r = cut(used);
      if (!r.loops.length) { const above = cut(c + 4 * tol); if (above.loops.length) { used = c + 4 * tol; r = above; } }
    } else r = cut(c);
    return { ...r, nudged: used - c, frame: { n, u, v, c: used } };
  };
}

export const slicePart = (mesh, plane) => slicer(mesh, plane.n)(plane.c);

function straighten(pts, tol) {
  const out = pts.slice();
  const flat = (a, b, c) => {
    const dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy);
    if (l <= tol) return false;
    const along = ((b[0] - a[0]) * dx + (b[1] - a[1]) * dy) / l;
    return Math.abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / l <= tol && along >= -tol && along <= l + tol;
  };
  const keep = [];
  for (const p of out) {
    while (keep.length > 1 && flat(keep[keep.length - 2], keep[keep.length - 1], p)) keep.pop();
    keep.push(p);
  }
  while (keep.length > 3 && flat(keep[keep.length - 2], keep[keep.length - 1], keep[0])) keep.pop();
  while (keep.length > 3 && flat(keep[keep.length - 1], keep[0], keep[1])) keep.shift();
  return keep;
}

/** Signed area (shoelace, about the first point so far-off parts keep their digits), first moments, length and box. */
function measureLoop(pts) {
  const [ox, oy] = pts[0];
  let a2 = 0, mx = 0, my = 0, length = 0;
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const x0 = p[0] - ox, y0 = p[1] - oy, x1 = q[0] - ox, y1 = q[1] - oy, w = x0 * y1 - x1 * y0;
    a2 += w; mx += (x0 + x1) * w; my += (y0 + y1) * w;
    length += Math.hypot(q[0] - p[0], q[1] - p[1]);
    box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]);
  }
  const area = a2 / 2;
  return { area, mx: mx / 6 + ox * area, my: my / 6 + oy * area, length, box };
}

function inside(p, pts) {
  let odd = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) odd = !odd;
  }
  return odd;
}

export function sliceHeights(from, to, step) {
  if (![from, to, step].every(Number.isFinite) || !(step > 0) || to < from) throw new Error(t('slice.err.table'));
  const n = Math.floor((to - from) / step + 1e-9) + 1;
  if (n > MAX_ROWS) throw new Error(t('slice.err.rows', { n: MAX_ROWS }));
  return Array.from({ length: n }, (_, i) => from + i * step);
}
