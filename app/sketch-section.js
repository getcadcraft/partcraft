/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-section.js — 0.14 MW.360: what a sketch takes from the 3D model beyond a single edge (DOM-free).
 *
 *   cutMesh(mesh, frame)         where the sketch plane cuts a mesh {positions, indices}: chains of 2D points (sketch coordinates)
 *   outlineMesh(mesh, frame)     the outline of the mesh seen along the sketch normal: chains of 2D points
 *   fitChains(chains)            lines, arcs, circles and splines through chains, with the largest distance of the points from them
 *   planeShape / axisShape       a reference plane (square to the sketch) or axis as an endless line, an axis along the normal as a point
 *   addShapes(sk, shapes, how)   the shapes as fixed curves of the sketch (all of one group, which the part rebuild finds again)
 *   sweptOutlineMesh(mesh, frame, axis)   the outline of the region the body sweeps about an axis of the sketch (0.15 ORS4.24)
 *   followGroups(sk, frame, mesh)   moves the curves of each cut / outline / swept-outline group to where the part cuts now; those it cannot find
 *                                    again are marked `broken` and stay where they were
 *   followRefs(sk, frame, refGeom, edges)   the same for projected reference planes, axes and points
 *
 * The cut is taken from the facets the part is shown with: on the mesh kernel they are the part, on the exact kernel the display
 * tessellation (the fit tolerance is a thousandth of the size, and the largest error is said in the status line).
 */
import * as S from './sketch.js';
import { fitFreeform, applyShape, refix, circleFit } from './sketch-follow.js';
import { dot3 as dot, sub3 as sub, cross3 as cross } from './geom-vec.js';
import { t as tr } from './i18n.js';

const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const CORNER = 35 * Math.PI / 180;   // a bend sharper than this splits a chain into pieces

// ---------------------------------------------------------------- the cut of a mesh by the sketch plane

function chainUp(segs, key, ext) {
  // segs: [[ka, kb, pa, pb]]; key → the segments that have it. Chains follow the keys, so they close exactly where the mesh does.
  const at = new Map();
  segs.forEach((s, i) => { for (const k of [s[0], s[1]]) { if (!at.has(k)) at.set(k, []); at.get(k).push(i); } });
  const used = new Array(segs.length).fill(false), chains = [];
  const walk = (i0, start) => {
    // from segment i0 entering at `start` key, follow while exactly one unused neighbour
    const pts = [], keys = [];
    let i = i0, from = start, closed = false;
    while (i !== null) {
      used[i] = true;
      const s = segs[i], fwd = s[0] === from, pa = fwd ? s[2] : s[3], pb = fwd ? s[3] : s[2], to = fwd ? s[1] : s[0];
      if (!pts.length) { pts.push(pa); keys.push(from); }
      pts.push(pb); keys.push(to);
      if (to === start) { closed = true; break; }
      i = (at.get(to) || []).find((j) => !used[j]) ?? null;
      from = to;
    }
    return { pts, closed };
  };
  // open chains start at a key that only one segment has; closed ones start anywhere
  for (const [k, list] of at) if (list.length === 1 && !used[list[0]]) chains.push(walk(list[0], k));
  for (let i = 0; i < segs.length; i++) if (!used[i]) chains.push(walk(i, segs[i][0]));
  return chains;
}

/** The mesh's extent along its longest side. */
function meshSize(P) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); }
  return Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-9);
}

/** Where the plane `frame` {o, x, y, n} cuts `mesh` {positions, indices}: [{ pts: [[x, y]…], closed }] in the sketch's coordinates. */
export function cutMesh(mesh, frame) {
  const P = mesh.positions, I = mesh.indices, size = meshSize(P), q = 1e-6 * size;
  const nv = P.length / 3, dist = new Float64Array(nv);
  for (let v = 0; v < nv; v++) dist[v] = (P[3 * v] - frame.o[0]) * frame.n[0] + (P[3 * v + 1] - frame.o[1]) * frame.n[1] + (P[3 * v + 2] - frame.o[2]) * frame.n[2];
  const above = (v) => dist[v] >= 0;   // a vertex exactly on the plane counts as above: no cut point is made twice
  const cache = new Map();
  const cutPoint = (a, b) => {
    const k = a < b ? a + ':' + b : b + ':' + a;
    let r = cache.get(k);
    if (!r) {
      const [u, w] = a < b ? [a, b] : [b, a], t = dist[u] / (dist[u] - dist[w]);
      const p = [P[3 * u] + (P[3 * w] - P[3 * u]) * t, P[3 * u + 1] + (P[3 * w + 1] - P[3 * u + 1]) * t, P[3 * u + 2] + (P[3 * w + 2] - P[3 * u + 2]) * t];
      const d = sub(p, frame.o), xy = [dot(d, frame.x), dot(d, frame.y)];
      r = { key: Math.round(xy[0] / q) + ',' + Math.round(xy[1] / q) + ',' + Math.round(dot(d, frame.n) / q), xy };
      cache.set(k, r);
    }
    return r;
  };
  const segs = [];
  for (let i = 0; i < I.length; i += 3) {
    const v = [I[i], I[i + 1], I[i + 2]], up = v.map(above);
    if (up[0] === up[1] && up[1] === up[2]) continue;
    const cuts = [];
    for (let e = 0; e < 3; e++) { const a = v[e], b = v[(e + 1) % 3]; if (up[e] !== up[(e + 1) % 3]) cuts.push(cutPoint(a, b)); }
    if (cuts.length === 2 && cuts[0].key !== cuts[1].key) segs.push([cuts[0].key, cuts[1].key, cuts[0].xy, cuts[1].xy]);
  }
  return chainUp(segs, null, size);
}

// ---------------------------------------------------------------- the outline of a mesh seen along the sketch normal

/** The outline of `mesh` projected on `frame`: edges of the projected facets with the shape on one side only, joined into chains. */
export function outlineMesh(mesh, frame) {
  const P = mesh.positions, I = mesh.indices, size = meshSize(P), nv = P.length / 3;
  const X = new Float64Array(nv), Y = new Float64Array(nv);
  for (let v = 0; v < nv; v++) {
    const d = [P[3 * v] - frame.o[0], P[3 * v + 1] - frame.o[1], P[3 * v + 2] - frame.o[2]];
    X[v] = dot(d, frame.x); Y[v] = dot(d, frame.y);
  }
  const eps = 1e-5 * size, areaMin = 1e-10 * size * size;
  const tris = [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i], b = I[i + 1], c = I[i + 2];
    const ar = ((X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a])) / 2;
    if (Math.abs(ar) <= areaMin) continue;   // a facet seen edge-on covers nothing
    tris.push([a, b, c]);
    x0 = Math.min(x0, X[a], X[b], X[c]); x1 = Math.max(x1, X[a], X[b], X[c]); y0 = Math.min(y0, Y[a], Y[b], Y[c]); y1 = Math.max(y1, Y[a], Y[b], Y[c]);
  }
  if (!tris.length) return [];
  const G = Math.max(1, Math.min(256, Math.ceil(Math.sqrt(tris.length)))), gw = (x1 - x0) / G || 1, gh = (y1 - y0) / G || 1;
  const cell = Array.from({ length: G * G }, () => []);
  tris.forEach((t, ti) => {
    const xs = t.map((v) => X[v]), ys = t.map((v) => Y[v]);
    const i0 = Math.max(0, Math.floor((Math.min(...xs) - x0) / gw)), i1 = Math.min(G - 1, Math.floor((Math.max(...xs) - x0) / gw));
    const j0 = Math.max(0, Math.floor((Math.min(...ys) - y0) / gh)), j1 = Math.min(G - 1, Math.floor((Math.max(...ys) - y0) / gh));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cell[j * G + i].push(ti);
  });
  const covered = (px, py) => {
    const i = Math.min(G - 1, Math.max(0, Math.floor((px - x0) / gw))), j = Math.min(G - 1, Math.max(0, Math.floor((py - y0) / gh)));
    for (const ti of cell[j * G + i]) {
      const [a, b, c] = tris[ti];
      const s1 = (X[b] - X[a]) * (py - Y[a]) - (Y[b] - Y[a]) * (px - X[a]), s2 = (X[c] - X[b]) * (py - Y[b]) - (Y[c] - Y[b]) * (px - X[b]), s3 = (X[a] - X[c]) * (py - Y[c]) - (Y[a] - Y[c]) * (px - X[c]);
      if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) return true;
    }
    return false;
  };
  // every distinct edge of every facet (the edges of edge-on facets too: a rim seen from the side is one), kept when the
  // shape lies on one side of it only
  const seen = new Set(), keep = [];
  const all = [];
  for (let i = 0; i < I.length; i += 3) for (let e = 0; e < 3; e++) all.push([I[i + e], I[i + (e + 1) % 3]]);
  for (const [a, b] of all) {
    const k = a < b ? a + ':' + b : b + ':' + a;
    if (seen.has(k)) continue;
    seen.add(k);
    const dx = X[b] - X[a], dy = Y[b] - Y[a], L = Math.hypot(dx, dy);
    if (L <= eps) continue;
    const nx = -dy / L * eps, ny = dx / L * eps, mx = (X[a] + X[b]) / 2, my = (Y[a] + Y[b]) / 2;
    if (covered(mx + nx, my + ny) !== covered(mx - nx, my - ny)) keep.push([[X[a], Y[a]], [X[b], Y[b]]]);
  }
  return chainsOfSegments(mergeCollinear(keep, size), size);
}


// ---------------------------------------------------------------- the outline a body sweeps about an axis (0.15 ORS4.24)

export const SWEEP_BINS = 400;

/**
 * The outline of the region a body sweeps when it turns about a line of the sketch plane (the axis): at each position along the axis the
 * body's points lie between a smallest and a largest distance from it, so the swept region, drawn on the sketch plane on the side the body is
 * on, is what lies between those two curves. It is the profile a Revolve of the sketch would turn into the same solid of revolution.
 *   axis = [x, y, dx, dy]: a point of the axis and its direction, in the sketch's own coordinates.
 *   → { chains: [{ closed: true, pts }], res (mm: the width of one step along the axis, the most a step edge is out), side: 1 | -1 (the left or right of the axis) }
 * A body that crosses the axis gives a region that reaches it; a body clear of it gives a ring-shaped profile with a gap; bodies in
 * separate pieces along the axis give one outline each. The facets are sampled finely, so a round part's radius is read to a thousandth.
 */
export function sweptOutlineMesh(mesh, frame, axis, { bins = SWEEP_BINS } = {}) {
  const P = mesh.positions, I = mesh.indices, size = meshSize(P);
  const L = Math.hypot(axis[2], axis[3]);
  if (!(L > 0)) return { chains: [], res: 0, side: 1 };
  const d = [axis[2] / L, axis[3] / L], nrm = [-d[1], d[0]];
  const O = [0, 1, 2].map((k) => frame.o[k] + frame.x[k] * axis[0] + frame.y[k] * axis[1]);
  const D3 = [0, 1, 2].map((k) => frame.x[k] * d[0] + frame.y[k] * d[1]);
  const N3 = [0, 1, 2].map((k) => frame.x[k] * nrm[0] + frame.y[k] * nrm[1]);
  const sr = (x, y, z) => { const v = [x - O[0], y - O[1], z - O[2]], s = dot(v, D3), q = dot(v, N3), t = v[0] * v[0] + v[1] * v[1] + v[2] * v[2]; return [s, Math.sqrt(Math.max(0, t - s * s)), q]; };
  // the axial range and the side the body is on come from the corners (s is linear, so its extremes are at corners)
  let s0 = Infinity, s1 = -Infinity, qsum = 0, qn = 0;
  const nv = P.length / 3;
  for (let v = 0; v < nv; v++) { const [s, r, q] = sr(P[3 * v], P[3 * v + 1], P[3 * v + 2]); if (s < s0) s0 = s; if (s > s1) s1 = s; if (r > 1e-9 * size) { qsum += q; qn++; } }
  const side = qn && qsum < 0 ? -1 : 1;
  if (!((s1 - s0) > 0)) return { chains: [], res: 0, side };   // the body has no length along the axis
  // every facet sampled on a grid no coarser than h (a facet's distance from the axis is least where the axis comes nearest, inside it, so its inside is sampled too);
  // a bin along the axis is never narrower than two samples, so no bin is left empty
  const tri = [];
  for (let i = 0; i < I.length; i += 3) tri.push([[P[3 * I[i]], P[3 * I[i] + 1], P[3 * I[i] + 2]], [P[3 * I[i + 1]], P[3 * I[i + 1] + 1], P[3 * I[i + 1] + 2]], [P[3 * I[i + 2]], P[3 * I[i + 2] + 1], P[3 * I[i + 2] + 2]]]);
  const steps = (T, hh) => [Math.max(1, Math.ceil(Math.hypot(T[1][0] - T[0][0], T[1][1] - T[0][1], T[1][2] - T[0][2]) / hh)), Math.max(1, Math.ceil(Math.hypot(T[2][0] - T[0][0], T[2][1] - T[0][1], T[2][2] - T[0][2]) / hh))];
  const CAP = 8e6;
  let h = Math.max((s1 - s0) / bins * 0.5, size * 1e-6);
  for (let pass = 0; pass < 8; pass++) {
    let total = 0;
    for (const T of tri) { const [n1, n2] = steps(T, h); total += (n1 + 1) * (n2 + 1) / 2; }
    if (total <= CAP) break;
    h *= Math.max(1.2, Math.sqrt(total / CAP));
  }
  bins = Math.max(8, Math.min(bins, Math.floor((s1 - s0) / (2 * h))));
  const w = (s1 - s0) / bins;
  const lo = new Float64Array(bins).fill(Infinity), hi = new Float64Array(bins).fill(-Infinity), slo = new Float64Array(bins), shi = new Float64Array(bins);
  const put = (x, y, z) => {
    const [s, r] = sr(x, y, z);
    const k = Math.min(bins - 1, Math.max(0, Math.floor((s - s0) / w)));
    if (r < lo[k]) { lo[k] = r; slo[k] = s; }
    if (r > hi[k]) { hi[k] = r; shi[k] = s; }
  };
  for (const T of tri) {
    const [n1, n2] = steps(T, h), a = T[0];
    const e1 = [T[1][0] - a[0], T[1][1] - a[1], T[1][2] - a[2]], e2 = [T[2][0] - a[0], T[2][1] - a[1], T[2][2] - a[2]];
    for (let i = 0; i <= n1; i++) for (let j = 0; j <= n2; j++) {
      const f = i / n1, g = j / n2;
      if (f + g > 1 + 1e-9) continue;
      put(a[0] + e1[0] * f + e2[0] * g, a[1] + e1[1] * f + e2[1] * g, a[2] + e1[2] * f + e2[2] * g);
    }
  }
  // the facets only hold the surface: where the axis itself runs through the solid, the slice reaches it (a smallest distance of 0)
  const D = [0.5377, 0.6216, 0.5693];
  const inside = (p) => {
    let n = 0;
    for (let i = 0; i < I.length; i += 3) {
      const a = [P[3 * I[i]], P[3 * I[i] + 1], P[3 * I[i] + 2]];
      const e1 = [P[3 * I[i + 1]] - a[0], P[3 * I[i + 1] + 1] - a[1], P[3 * I[i + 1] + 2] - a[2]], e2 = [P[3 * I[i + 2]] - a[0], P[3 * I[i + 2] + 1] - a[1], P[3 * I[i + 2] + 2] - a[2]];
      const h2 = cross(D, e2), det = dot(e1, h2);
      if (Math.abs(det) < 1e-14) continue;
      const sv = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], u = dot(sv, h2) / det;
      if (u < 0 || u > 1) continue;
      const q = cross(sv, e1), v = dot(D, q) / det;
      if (v < 0 || u + v > 1) continue;
      if (dot(e2, q) / det > 1e-9) n++;
    }
    return n % 2 === 1;
  };
  for (let j = 0; j < bins; j++) {
    if (!(hi[j] >= 0) || lo[j] <= 1e-9 * size) continue;
    const sc = s0 + (j + 0.5) * w;
    if (inside([0, 1, 2].map((k) => O[k] + D3[k] * sc))) { lo[j] = 0; slo[j] = sc; }
  }
  const at = (s, r) => [axis[0] + s * d[0] + side * r * nrm[0], axis[1] + s * d[1] + side * r * nrm[1]];
  const eps = 1e-6 * size, chains = [];
  let k = 0;
  while (k < bins) {
    if (!(hi[k] >= 0)) { k++; continue; }
    let e = k; while (e + 1 < bins && hi[e + 1] >= 0) e++;
    const upper = [], lower = [];
    const binS = (j) => s0 + (j + 0.5) * w;
    for (let j = k; j <= e; j++) {
      // the run's ends stand on the bin's own edge, so a flat end face is square
      const su = j === k ? s0 + k * w : j === e ? s0 + (e + 1) * w : shi[j], sl = j === k ? s0 + k * w : j === e ? s0 + (e + 1) * w : slo[j];
      upper.push(at(su, hi[j])); lower.push(at(sl, lo[j] <= eps ? 0 : lo[j]));
    }
    void binS;
    const pts = [...lower, ...upper.reverse()];
    if (pts.length >= 3) chains.push({ closed: true, pts });
    k = e + 1;
  }
  return { chains, res: w, side };
}

/** Segments that lie on one line and overlap or touch are one segment (a rim seen edge-on is drawn by many facets). */
function mergeCollinear(segs, size) {
  const tol = 1e-6 * size, groups = new Map();
  const out = [];
  for (const [a, b] of segs) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    let ux = dx / L, uy = dy / L;
    if (ux < -1e-12 || (Math.abs(ux) <= 1e-12 && uy < 0)) { ux = -ux; uy = -uy; }
    const off = -uy * a[0] + ux * a[1];
    const key = Math.round(Math.atan2(uy, ux) / 1e-6) + '|' + Math.round(off / tol);
    const s = a[0] * ux + a[1] * uy, e = b[0] * ux + b[1] * uy;
    if (!groups.has(key)) groups.set(key, { u: [ux, uy], off, ivs: [] });
    groups.get(key).ivs.push([Math.min(s, e), Math.max(s, e)]);
  }
  // the same line from two angles (a rounding step apart) is also one
  for (const g of groups.values()) {
    g.ivs.sort((p, q) => p[0] - q[0]);
    let cur = g.ivs[0].slice();
    const emit = (iv) => out.push([[g.u[0] * iv[0] - g.u[1] * g.off, g.u[1] * iv[0] + g.u[0] * g.off], [g.u[0] * iv[1] - g.u[1] * g.off, g.u[1] * iv[1] + g.u[0] * g.off]]);
    for (const iv of g.ivs.slice(1)) { if (iv[0] <= cur[1] + tol) cur[1] = Math.max(cur[1], iv[1]); else { emit(cur); cur = iv.slice(); } }
    emit(cur);
  }
  return out;
}

function chainsOfSegments(segs, size) {
  const q = 1e-6 * size, key = (p) => Math.round(p[0] / q) + ',' + Math.round(p[1] / q);
  return chainUp(segs.map((s) => [key(s[0]), key(s[1]), s[0], s[1]]), null, size);
}

// ---------------------------------------------------------------- fitting chains

function simplify(pts, closed, tiny) {
  const out = [];
  for (const p of pts) if (!out.length || d2(p, out[out.length - 1]) > tiny) out.push(p);
  if (closed && out.length > 1 && d2(out[0], out[out.length - 1]) <= tiny) out.pop();
  return out;
}

const turn = (a, b, c) => {
  const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
  return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
};

function distToSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, f = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - dx * f, p[1] - a[1] - dy * f);
}

/** A run that is no line or circle: one spline when it fits, else split where it bends most and fit the halves (fewest pieces within `tol`). */
function fitSplit(run, closedRun, tol, depth = 0) {
  const one = fitRun(run, closedRun, tol);
  if (one.err <= tol || closedRun || depth >= 3 || run.length < 9 || run.length > 3000) return [one];
  const bend = [];
  for (let i = 3; i < run.length - 3; i++) bend.push([turn(run[i - 1], run[i], run[i + 1]), i]);
  bend.sort((a, b) => b[0] - a[0]);
  let best = null;
  for (const [, i] of bend.slice(0, 6)) {
    const a = fitSplit(run.slice(0, i + 1), false, tol, depth + 1), b = fitSplit(run.slice(i), false, tol, depth + 1), all = [...a, ...b];
    const worst = Math.max(...all.map((g) => g.err));
    if (worst <= tol && (!best || all.length < best.length)) best = all;
  }
  return best || [one];
}

function fitRun(run, closedRun, tol) {
  const a = run[0], b = run[run.length - 1];
  if (!closedRun) {
    let dev = 0;
    for (const p of run) dev = Math.max(dev, distToSeg(p, a, b));
    if (dev <= tol) return { kind: 'line', a, b, err: dev };
  }
  if (run.length >= 3) {
    const f = circleFit(run);
    if (f && f.miss <= tol && f.r < 1e4 * Math.max(1, tol * 1e3)) {
      if (closedRun) return { kind: 'circle', c: f.c, r: f.r, err: f.miss };
      // which way the chain goes round the centre decides which end the arc starts at
      let w = 0;
      for (let i = 1; i < run.length; i++) { const u = [run[i - 1][0] - f.c[0], run[i - 1][1] - f.c[1]], v = [run[i][0] - f.c[0], run[i][1] - f.c[1]]; w += Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]); }
      return w >= 0 ? { kind: 'arc', c: f.c, s: a, e: b, err: f.miss } : { kind: 'arc', c: f.c, s: b, e: a, err: f.miss };
    }
  }
  const dense = closedRun ? [...run, run[0]] : run;
  if (dense.length < 3) return { kind: 'line', a, b, err: 0 };
  const f = fitFreeform(dense, {});
  return { kind: 'spline', pts: f.pts, closed: f.closed, err: f.err, k: f.k, dense };
}

/** Lines, arcs, circles and splines through the chains: [{ kind, … , err }] (sketch coordinates; the largest `err` is the fit's). */
export function fitChains(chains, { k = new Map() } = {}) {
  let size = 1e-9;
  for (const c of chains) for (const p of c.pts) size = Math.max(size, Math.abs(p[0]), Math.abs(p[1]));
  const tol = 1e-3 * size, tiny = 1e-9 * size, out = [];
  for (const ch of chains) {
    const pts = simplify(ch.pts, ch.closed, tiny);
    if (pts.length < 2) continue;
    const n = pts.length;
    // the corners: where the chain bends sharply
    const corners = [];
    for (let i = 0; i < n; i++) {
      if (!ch.closed && (i === 0 || i === n - 1)) continue;
      if (turn(pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n]) > CORNER) corners.push(i);
    }
    if (!ch.closed) {
      const cuts = [0, ...corners, n - 1];
      for (let i = 1; i < cuts.length; i++) out.push(...fitSplit(pts.slice(cuts[i - 1], cuts[i] + 1), false, tol));
    } else if (!corners.length) {
      out.push(fitRun(pts, true, tol));
    } else {
      for (let i = 0; i < corners.length; i++) {
        const s = corners[i], e = corners[(i + 1) % corners.length], run = [];
        for (let j = s; ; j = (j + 1) % n) { run.push(pts[j]); if (j === e && run.length > 1) break; }
        out.push(...fitSplit(run, false, tol));
      }
    }
  }
  return out;
}

/** The point that stands for a shape when matching it with a curve already in the sketch. */
export function shapeRep(g) {
  if (g.kind === 'line') return [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2];
  if (g.kind === 'circle') return g.c.slice();
  if (g.kind === 'arc') return [(g.s[0] + g.e[0]) / 2, (g.s[1] + g.e[1]) / 2];
  if (g.kind === 'spline') { const m = g.pts.reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]); return [m[0] / g.pts.length, m[1] / g.pts.length]; }
  return g.c ? g.c.slice() : [0, 0];
}

function entityRep(sk, e) {
  const P = (id) => S.pointXY(sk, id);
  if (e.type === 'line') { const a = P(e.p1), b = P(e.p2); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
  if (e.type === 'circle') return P(e.c);
  if (e.type === 'arc') { const a = P(e.s), b = P(e.e); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
  if (e.type === 'spline') { const m = e.pts.map(P).reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]); return [m[0] / e.pts.length, m[1] / e.pts.length]; }
  return P(e.c);
}

const kindOfEntity = (e) => e.type;   // line | circle | arc | spline

/** The curves a cut or an outline gave, as fixed geometry of one group. → { made: [ids], err } */
export function addShapes(sk, shapes, { kind, group, axis = null }) {
  const made = [];
  let err = 0;
  shapes.forEach((g, i) => {
    let id;
    if (g.kind === 'line') id = S.addLine(sk, g.a, g.b).id;
    else if (g.kind === 'circle') id = S.addCircle(sk, g.c, g.r).id;
    else if (g.kind === 'arc') id = S.addArc(sk, g.c, g.s, g.e).id;
    else { id = S.addSpline(sk, g.pts, { kind: 'fit', closed: g.closed }).id; }
    S.addConstraint(sk, 'fix', [id]);
    const e = S.byId(sk, id);
    if (g.kind === 'spline') e.fitErr = g.err;
    e.cut = { g: group, kind, i, ...(axis ? { axis } : {}) };
    made.push(id);
    err = Math.max(err, g.err || 0);
  });
  return { made, err };
}

/** A fresh group id for a cut or an outline in this sketch. */
export function newGroup(sk) {
  let n = 1;
  const taken = new Set(sk.entities.map((e) => e.cut?.g));
  while (taken.has('g' + n)) n++;
  return 'g' + n;
}

/** The curves of every cut / outline group, moved to where the part is cut now; the ones with no match are marked broken. → { moved, lost: [ids] } */
export function followGroups(sk, frame, mesh) {
  const groups = new Map();
  for (const e of sk.entities) if (e.cut) { if (!groups.has(e.cut.g)) groups.set(e.cut.g, { kind: e.cut.kind, list: [] }); groups.get(e.cut.g).list.push(e); }
  let moved = 0;
  const lost = [];
  if (!groups.size) return { moved, lost };
  const tol = 1e-9 * Math.max(1, S.extent(sk));
  const chainsFor = new Map();
  for (const grp of groups.values()) {
    const axis = grp.list[0].cut.axis, ckey = grp.kind + (axis ? ':' + axis.join(',') : '');   // 0.15 ORS4.24: a swept outline follows the part about the same axis
    if (!chainsFor.has(ckey)) { let ch = []; try { ch = mesh ? (grp.kind === 'cut' ? cutMesh(mesh, frame) : grp.kind === 'sweep' ? (axis ? sweptOutlineMesh(mesh, frame, axis).chains : []) : outlineMesh(mesh, frame)) : null; } catch { ch = null; } chainsFor.set(ckey, ch); }
    const chains = chainsFor.get(ckey);
    const now = chains ? fitChains(chains) : [];
    // a spline keeps its point count: refit that curve with the same number of points
    const free = now.map((g, i) => ({ g, i, used: false }));
    for (const e of grp.list) {
      const rep = entityRep(sk, e);
      let best = null, bd = Infinity;
      for (const f of free) { if (f.used || f.g.kind !== kindOfEntity(e)) continue; const d = d2(shapeRep(f.g), rep); if (d < bd) { bd = d; best = f; } }
      let g = best && best.g;
      if (g && g.kind === 'spline') {
        if (!!g.closed !== !!e.closed) g = null;
        else if (g.pts.length !== e.pts.length) { const f = fitFreeform(g.dense, { k: e.pts.length }); g = { ...g, pts: f.pts, err: f.err, k: f.k }; }   // same curve, the same number of fit points
      }
      if (!g) { e.broken = true; lost.push(e.id); continue; }
      best.used = true;
      delete e.broken;
      if (applyShape(sk, e, g, tol)) { moved++; refix(sk, e); }
    }
  }
  return { moved, lost };
}

// ---------------------------------------------------------------- reference planes, axes and points

const localPt = (frame, p) => { const d = sub(p, frame.o); return [dot(d, frame.x), dot(d, frame.y)]; };
const localDir = (frame, v) => [dot(v, frame.x), dot(v, frame.y)];

/** A reference plane square to the sketch: the line where it meets the sketch plane, as an endless line (two points on it). */
export function planeShape(frame, plane) {
  const n = plane.n || plane.frame?.n, o = plane.o || plane.frame?.o;
  if (!n || !o) throw new Error(tr('model.sketch_tools.ref_plane_gone'));
  const nl = Math.hypot(...n);
  if (Math.abs(dot(n, frame.n)) / nl > 1e-6) throw new Error(tr('model.sketch_tools.ref_plane_square'));
  // the direction of the line is the plane's normal turned a quarter in the sketch plane; a point of it is the plane's o carried along
  const u = localDir(frame, n), ul = Math.hypot(u[0], u[1]);
  const c = localPt(frame, o), d = [-u[1] / ul, u[0] / ul];
  return { kind: 'line', a: [c[0] - d[0], c[1] - d[1]], b: [c[0] + d[0], c[1] + d[1]], endless: true };
}

/** An axis (a point o, a direction d): an endless line, or a point when it runs along the sketch's normal. */
export function axisShape(frame, axis) {
  const dl = Math.hypot(...axis.d);
  if (!(dl > 0)) throw new Error(tr('model.sketch_tools.ref_axis_gone'));
  const d = axis.d.map((v) => v / dl);
  const c = localPt(frame, axis.o), u = localDir(frame, d), ul = Math.hypot(u[0], u[1]);
  if (ul < 1e-9) return { kind: 'point', p: c };
  const e = [u[0] / ul, u[1] / ul];
  return { kind: 'line', a: [c[0] - e[0], c[1] - e[1]], b: [c[0] + e[0], c[1] + e[1]], endless: true };
}

export const pointShape = (frame, p) => ({ kind: 'point', p: localPt(frame, p) });

/** Reference geometry the part has now (a plane feature's `frame`, an axis' `o` / `d`, a point's `p`) as the shape it projects to. */
export function refShape(frame, g) {
  if (!g) return null;
  if (g.kind === 'plane') return planeShape(frame, g.frame || g);
  if (g.kind === 'axis') return axisShape(frame, g);
  if (g.kind === 'point') return pointShape(frame, g.p);
  return null;
}

/** Projected reference planes, axes and points: moved to where their source is now; one that is gone is marked broken. */
export function followRefs(sk, frame, refGeom) {
  let moved = 0;
  const lost = [];
  const tol = 1e-9 * Math.max(1, S.extent(sk));
  for (const e of sk.entities) {
    if (!e.src?.feature) continue;   // MW.1250: `src.sketch` is followed by sketch-others.js
    let g = null;
    try { g = refShape(frame, refGeom?.get(e.src.feature)); } catch { g = null; }
    if (!g || g.kind !== (e.type === 'point' ? 'point' : 'line') || (g.kind === 'point') !== (e.src.kind === 'point' || (e.src.kind === 'axis' && e.type === 'point'))) { e.broken = true; lost.push(e.id); continue; }
    delete e.broken;
    if (applyShape(sk, e, g, tol)) { moved++; refix(sk, e); }
  }
  return { moved, lost };
}

export const followsMore = (sk) => sk.entities.some((e) => e.cut || e.src?.feature);
