/* SPDX-License-Identifier: Apache-2.0 */
/**
 * face-actions.js — the sketches behind the picked face's one-click actions (0.6 PU.3), DOM-free.
 *   Extrude from it / Cut into it: a sketch on the face holding its outline, so the feature pulls the face out or pushes it
 *   in (holes in the face stay holes: the profile is even-odd). Hole here: a sketch on the face with one point where it was
 *   clicked. partcraft.js adds the sketch and the feature in one undo step.
 *
 *   faceOutline(sk, frame, edges, faceName) → { made, skipped }   every edge of the face (regen.edges rows whose `faces` name
 *       it) projected with sketch-tools.js projectEdge (lines, and circles / arcs in the face's plane), each fixed; edges it
 *       cannot copy (free-form curves) are counted in `skipped`, so the caller can open the sketch to finish it instead
 *   pointAt(sk, frame, p) → the point id   a 3D point (on the face) as a sketch point
 *   cutDepth(bbox, n) → mm   half the part's extent along the face normal, rounded to two figures (at least 0.1): a first
 *       depth that cuts in without going through
 */
import * as S from './sketch.js';
import { projectEdge } from './sketch-tools.js';
import { dot3 as dot } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)


export function faceOutline(sk, frame, edges, faceName, opts = {}) {
  let made = 0, skipped = 0;
  for (const e of edges || []) {
    if (!e || !Array.isArray(e.faces) || !e.faces.includes(faceName)) continue;
    try { made += projectEdge(sk, frame, e, opts).made.length; } catch { skipped++; }
  }
  return { made, skipped };
}

export function pointAt(sk, frame, p) {
  const d = [p[0] - frame.o[0], p[1] - frame.o[1], p[2] - frame.o[2]];
  return S.addPoint(sk, dot(d, frame.x), dot(d, frame.y));
}

export function cutDepth(bbox, n) {
  if (!bbox || !Array.isArray(n)) return 1;
  let lo = Infinity, hi = -Infinity;
  for (const x of [bbox.min[0], bbox.max[0]]) for (const y of [bbox.min[1], bbox.max[1]]) for (const z of [bbox.min[2], bbox.max[2]]) {
    const v = dot([x, y, z], n);
    lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  const half = (hi - lo) / 2;
  return Number.isFinite(half) && half > 0 ? Math.max(0.1, Number(half.toPrecision(2))) : 1;
}


// ---- MW.1050: Extrude / Revolve straight from edges picked on the part ----
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const unit3 = (a) => { const l = len3(a); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : null; };

/** Points that stand for an edge record (ends, a middle point, a circle's centre, a free curve's polyline). */
function samples(e) {
  const out = [];
  for (const k of ['a', 'at', 'b']) if (Array.isArray(e[k]) && e[k].length === 3 && e[k].every(Number.isFinite)) out.push(e[k]);
  if (e.circ && Array.isArray(e.circ.c)) {
    out.push(e.circ.c);
    // the ends and the middle of a closed circle can sit on one diameter: add the two points a quarter turn away
    const n = unit3(e.circ.n || [0, 0, 0]), u = unit3(sub3(e.a || e.circ.c, e.circ.c));
    if (n && u && e.circ.r > 0) { const v = cross3(n, u); for (const sg of [1, -1]) out.push([0, 1, 2].map((k) => e.circ.c[k] + sg * e.circ.r * v[k])); }
  }
  const pts = e.pts || e.points;
  if (Array.isArray(pts) && pts.length) { const step = Math.max(1, Math.floor(pts.length / 12)); for (let i = 0; i < pts.length; i += step) if (Array.isArray(pts[i]) && pts[i].length === 3) out.push(pts[i]); }
  return out;
}

/**
 * The one plane the picked edge records lie in. → { frame, face, outward } | { why: 'line' | 'notflat' | 'none' }
 *   frame  { o, n }: a point on the plane and its normal (the caller makes the sketch frame with V.frameFor(n, o))
 *   face   the name of a flat face every edge borders, when there is one (the caller uses the face reference, which follows the part)
 * opts: { size: the part's size in mm (tolerance is 1e-6 of it), faces: regen.faces (flat faces' names and normals; they point the plane's normal out of the part) }
 */
export function edgesPlane(edges, { size = 100, faces = [] } = {}) {
  const list = (edges || []).filter(Boolean);
  const pts = [];
  for (const e of list) pts.push(...samples(e));
  if (!pts.length) return { why: 'none' };
  const tol = 1e-6 * Math.max(size, 1e-9);
  // the widest pair, then the point farthest from the line between them
  let a = pts[0], b = pts[0], best = -1;
  for (const p of pts) for (const q of pts) { const d = len3(sub3(p, q)); if (d > best) { best = d; a = p; b = q; } }
  if (best <= tol) return { why: 'line' };
  const u = unit3(sub3(b, a));
  let c = null, cd = 0;
  for (const p of pts) { const d = len3(cross3(sub3(p, a), u)); if (d > cd) { cd = d; c = p; } }
  if (!c || cd <= tol) return { why: 'line' };
  const n = unit3(cross3(u, sub3(c, a)));
  for (const p of pts) if (Math.abs(dot(sub3(p, a), n)) > tol) return { why: 'notflat' };
  // the flat face every edge borders (its reference follows the part)
  let common = null;
  for (const e of list) { const fs = Array.isArray(e.faces) ? e.faces : []; common = common ? common.filter((f) => fs.includes(f)) : [...fs]; }
  const flat = (faces || []).filter((f) => f && f.type === 'plane' && Array.isArray(f.n));
  const face = (common || []).find((nm) => flat.some((f) => f.name === nm && Math.abs(Math.abs(dot(unit3(f.n) || [0, 0, 0], n)) - 1) < 1e-6)) || null;
  // turn the normal out of the part: by the borders' own flat faces (the ones parallel to the plane)
  let s = 0;
  for (const e of list) for (const nm of e.faces || []) for (const f of flat) if (f.name === nm) { const d = dot(unit3(f.n) || [0, 0, 0], n); if (Math.abs(d) > 1 - 1e-6) s += Math.sign(d); }
  const nn = s < 0 ? [-n[0], -n[1], -n[2]] : n;
  const o = [0, 1, 2].map((k) => pts.reduce((t, p) => t + p[k], 0) / pts.length);
  return { frame: { o, n: nn }, face, outward: s !== 0 };
}

/** Every picked edge record copied into the sketch (fixed, following the part): → { made, skipped, ids } */
export function edgesOutline(sk, frame, edges, opts = {}) {
  let made = 0, skipped = 0;
  const ids = [];
  for (const e of edges || []) {
    if (!e) continue;
    try { const r = projectEdge(sk, frame, e, { follow: true, ...opts }); made += r.made.length; ids.push(...r.made); } catch { skipped++; }
  }
  return { made, skipped, ids };
}

/** The mean direction (unit) of the flat faces the edges border; null when there are none. */
export function faceNormalMean(edges, faces) {
  const sum = [0, 0, 0], seen = new Set();
  for (const e of edges || []) for (const nm of e?.faces || []) {
    if (seen.has(nm)) continue; seen.add(nm);
    const f = (faces || []).find((x) => x.name === nm && x.type === 'plane' && Array.isArray(x.n));
    if (f) { const u = unit3(f.n); if (u) for (let k = 0; k < 3; k++) sum[k] += u[k]; }
  }
  return unit3(sum);
}
