/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — its messages go to the assistant program through pick_ray and view_screenshot, not to the person (AGENTS-SPEC §5). */
/**
 * ray-pick.js — 0.15 MW.744: what a ray meets in the built solid, also through a section plane, and where each body can be
 * named on a picture. DOM-free, 64-bit throughout; millimeters, model Y up.
 *
 *   sectionPlaneOf(spec, box)   { plane: 'top'|'front'|'right' | normal, point?, height?, flip? } → { n (unit), c }: points with
 *                               n·p > c are cut away (the view's own section). Without height the plane goes through the middle
 *                               of the box.
 *   rayScene(items)             items [{ positions, indices, matrix? (column-major 4×4), skip?(tri) → true = not there }]
 *                               → { cast(origin, dir) → hits sorted by t: { t, item, tri, exit }, count }
 *   firstMet(hits, o, d, sec)   the first thing the ray meets on the solid that is left: { t, cut: false, item, tri } a face of
 *                               the part, { t, cut: true, item } the cut face, or null
 *   onSurface(face, o, d, t)    the hit on a flat, cylinder or sphere face moved from its facet onto the true surface
 *   nearestEdge(segs, o, d, …)  the edge the ray passes within a tolerance of
 *   anchors(owners, …)          a visible spot for each body or placed part on a picture
 */
import { BoxTree } from './bvh.js';
import { slicePlane } from './slice-query.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];

export function unitDir(v) {
  const l = Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) ? Math.hypot(v[0], v[1], v[2]) : 0;
  if (!(l > 1e-12)) throw new Error('A direction is three numbers [x, y, z], not all zero.');
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function sectionPlaneOf(spec, box = null) {
  const { plane = 'top', normal = null, point = null, flip = false } = spec;
  let { height } = spec;
  if (height === undefined || height === null) {
    const base = slicePlane({ plane, normal, point, height: 0 });
    if (!box) throw new Error('The section needs a height: there is no solid to take its middle.');
    const mid = [0, 1, 2].map((k) => (box.min[k] + box.max[k]) / 2);
    height = dot(base.n, mid) - base.c;
  }
  const s = slicePlane({ plane, normal, point, height });
  return flip ? { n: s.n.map((v) => -v + 0), c: -s.c + 0 } : { n: s.n, c: s.c };
}

export function rayScene(items) {
  let count = 0;
  for (const it of items) count += it.indices.length / 3;
  const V = new Float64Array(count * 9), item = new Int32Array(count), tri = new Int32Array(count);
  let n = 0;
  items.forEach((it, k) => {
    const P = it.positions, I = it.indices, M = it.matrix || null;
    for (let t = 0; t < I.length / 3; t++) {
      if (it.skip && it.skip(t)) continue;
      for (let c = 0; c < 3; c++) {
        const i = I[t * 3 + c] * 3, x = P[i], y = P[i + 1], z = P[i + 2];
        V[n * 9 + c * 3] = M ? M[0] * x + M[4] * y + M[8] * z + M[12] : x;
        V[n * 9 + c * 3 + 1] = M ? M[1] * x + M[5] * y + M[9] * z + M[13] : y;
        V[n * 9 + c * 3 + 2] = M ? M[2] * x + M[6] * y + M[10] * z + M[14] : z;
      }
      item[n] = k; tri[n] = t; n++;
    }
  });
  const boxes = new Float64Array(n * 6);
  let size = 1;
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const a = V[i * 9 + k], b = V[i * 9 + 3 + k], c = V[i * 9 + 6 + k];
    boxes[i * 6 + k] = Math.min(a, b, c); boxes[i * 6 + 3 + k] = Math.max(a, b, c);
    size = Math.max(size, Math.abs(a), Math.abs(b), Math.abs(c));
  }
  const pad = size * 1e-9;   // a flat triangle's box has no thickness
  for (let i = 0; i < n * 6; i++) boxes[i] += i % 6 < 3 ? -pad : pad;
  const tree = new BoxTree(boxes);
  const eps = size * 2e-7;   // the mesh's positions are 32-bit floats: hits closer than this are one place

  function cast(o, d) {
    const hits = [];
    tree.ray(o, d, (i) => {
      const at = i * 9;
      const a = [V[at], V[at + 1], V[at + 2]];
      const e1 = [V[at + 3] - a[0], V[at + 4] - a[1], V[at + 5] - a[2]], e2 = [V[at + 6] - a[0], V[at + 7] - a[1], V[at + 8] - a[2]];
      const p = cross(d, e2), det = dot(e1, p);
      if (Math.abs(det) <= 1e-12 * Math.hypot(...e1) * Math.hypot(...e2)) return;   // the ray runs along the triangle
      const s = sub(o, a), u = dot(s, p) / det;
      if (u < -1e-9 || u > 1 + 1e-9) return;
      const q = cross(s, e1), v = dot(d, q) / det;
      if (v < -1e-9 || u + v > 1 + 1e-9) return;
      const t = dot(e2, q) / det;
      if (t < -eps) return;
      hits.push({ t: Math.max(0, t), item: item[i], tri: tri[i], exit: dot(cross(e1, e2), d) > 0 });
    });
    hits.sort((a, b) => a.t - b.t || a.item - b.item || a.tri - b.tri);
    // a ray through a shared edge or corner meets two triangles at one place: once per solid and direction
    const out = [];
    for (const h of hits) {
      let same = false;
      for (let i = out.length - 1; i >= 0 && h.t - out[i].t <= eps; i--) if (out[i].item === h.item && out[i].exit === h.exit) { same = true; break; }
      if (!same) out.push(h);
    }
    return out;
  }
  return { cast, count: n, eps };
}

export function firstMet(hits, o, d, section = null, eps = 1e-6) {
  if (!section) return hits.length ? { ...hits[0], cut: false } : null;
  const { n, c } = section;
  const kept = (t) => dot(n, along(o, d, t)) - c <= eps;
  const face = hits.find((h) => kept(h.t)) || null;
  const nd = dot(n, d);
  if (Math.abs(nd) > 1e-12) {
    const tp = (c - dot(n, o)) / nd;
    if (tp >= -eps && (!face || tp < face.t - eps)) {
      // is the plane inside a solid there? Count the ways out and in that lie beyond it.
      const depth = new Map();
      for (const h of hits) if (h.t > tp + eps) depth.set(h.item, (depth.get(h.item) || 0) + (h.exit ? 1 : -1));
      for (const [item, w] of depth) if (w > 0) return { t: Math.max(0, tp), cut: true, item };
    }
  }
  return face ? { ...face, cut: false } : null;
}

export function onSurface(face, o, d, t, near = 1) {
  const s = face?.surf || {};
  let roots = [];
  if (face?.type === 'plane' && face.n && face.o) {
    const nd = dot(face.n, d);
    if (Math.abs(nd) > 1e-9) roots = [dot(face.n, sub(face.o, o)) / nd];
  } else {
    let w = null, v = null, r = 0;
    if (face?.type === 'cylinder' && face.axis && face.r > 0) {
      const a = face.axis.d, l = Math.hypot(...a), u = [a[0] / l, a[1] / l, a[2] / l], q = sub(o, face.axis.o);
      w = sub(q, u.map((x) => x * dot(q, u))); v = sub(d, u.map((x) => x * dot(d, u))); r = face.r;
    } else if (face?.type === 'sphere' && (face.r > 0 || s.r > 0) && s.c) { w = sub(o, s.c); v = d; r = face.r || s.r; }
    if (w) {
      const A = dot(v, v), B = 2 * dot(w, v), C = dot(w, w) - r * r, disc = B * B - 4 * A * C;
      if (A > 1e-12 && disc >= 0) roots = [(-B - Math.sqrt(disc)) / (2 * A), (-B + Math.sqrt(disc)) / (2 * A)];
    }
  }
  let best = t, gap = near;
  for (const x of roots) if (x >= 0 && Math.abs(x - t) <= gap) { gap = Math.abs(x - t); best = x; }
  return best;
}

/** Closest approach of the ray (t ≥ 0) and the segment a-b: { t (along the ray), dist }. */
function rayToSegment(o, d, a, b) {
  const e = sub(b, a), w = sub(o, a), de = dot(d, e), ee = dot(e, e), dw = dot(d, w), ew = dot(e, w);
  const den = ee - de * de;
  let s = den > 1e-12 * ee ? (ew - de * dw) / den : 0;
  s = Math.min(1, Math.max(0, s));
  let t = s * de - dw;
  if (t < 0) { t = 0; s = ee > 0 ? Math.min(1, Math.max(0, ew / ee)) : 0; }
  return { t, dist: Math.hypot(w[0] + d[0] * t - e[0] * s, w[1] + d[1] * t - e[1] * s, w[2] + d[2] * t - e[2] * s) };
}

/** segs: 6 numbers per segment, owner: the edge of each. The nearest edge within `tol` of the ray, not behind `tMax`. */
export function nearestEdge(segs, owner, o, d, { tol, tMax = Infinity, section = null, skip = null } = {}) {
  let best = null;
  for (let k = 0; k < owner.length; k++) {
    const e = owner[k];
    if (e < 0 || skip?.has(e)) continue;
    const r = rayToSegment(o, d, [segs[k * 6], segs[k * 6 + 1], segs[k * 6 + 2]], [segs[k * 6 + 3], segs[k * 6 + 4], segs[k * 6 + 5]]);
    if (r.dist > tol || r.t > tMax + tol) continue;
    if (section && dot(section.n, along(o, d, r.t)) - section.c > tol) continue;
    if (!best || r.dist < best.dist - 1e-9 || (r.dist <= best.dist + 1e-9 && r.t < best.t)) best = { edge: e, t: r.t, dist: r.dist };
  }
  return best;
}

/**
 * A spot to name each body at, on a picture of W × H pixels seen in a parallel view.
 *   scene, ownerOf(item, tri) → owner key; ownerOfCut(item, hit o, d, t) → owner key of the cut face
 *   keys: every owner to name; points(key) → [[x, y, z]…] spots on its faces (tried when the grid misses a small one) and its
 *   corners; rayOf(px, py) → { o, d }; screenOf(p) → [px, py]
 * → [{ key, x, y, seen: true | 'covered' | 'outside' | 'cut away' }]
 */
export function anchors({ scene, ownerOf, ownerOfCut, keys, points, corners, rayOf, screenOf, width, height, section = null, columns = 96 }) {
  const found = new Map(keys.map((k) => [k, []]));
  const see = (px, py) => {
    const { o, d } = rayOf(px, py);
    const h = firstMet(scene.cast(o, d), o, d, section, scene.eps);
    return h ? (h.cut ? ownerOfCut(h, o, d) : ownerOf(h.item, h.tri)) : null;
  };
  const step = width / columns, rows = Math.max(1, Math.round(height / step));
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const px = (i + 0.5) * width / columns, py = (j + 0.5) * height / rows;
    found.get(see(px, py))?.push([px, py]);
  }
  const inside = ([x, y]) => x >= 0 && y >= 0 && x <= width && y <= height;
  return keys.map((key) => {
    const own = found.get(key);
    if (own.length) {
      // the seen spot nearest the middle of them all: always on the body itself
      const m = [0, 1].map((k) => own.reduce((s, p) => s + p[k], 0) / own.length);
      const at = own.reduce((b, p) => (Math.hypot(p[0] - m[0], p[1] - m[1]) < Math.hypot(b[0] - m[0], b[1] - m[1]) ? p : b));
      return { key, x: at[0], y: at[1], seen: true };
    }
    for (const p of points(key)) {
      const at = screenOf(p);
      if (inside(at) && see(at[0], at[1]) === key) return { key, x: at[0], y: at[1], seen: true };
    }
    const cs = corners(key);
    const mid = [0, 1, 2].map((k) => (Math.min(...cs.map((p) => p[k])) + Math.max(...cs.map((p) => p[k]))) / 2);
    const at = screenOf(mid);
    const cutAway = !!section && cs.every((p) => dot(section.n, p) - section.c > 0);
    return { key, x: at[0], y: at[1], seen: cutAway ? 'cut away' : inside(at) ? 'covered' : 'outside' };
  });
}
