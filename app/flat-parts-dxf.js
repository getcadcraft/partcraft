/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: DXF file content and file names (layer names, CSV header); the words a person reads come from the dialog. */
/**
 * flat-parts-dxf.js — 0.14 MW.343: Export › Flat parts as DXF… (DOM-free; the dialog is flat-parts-ui.js). Our own design.
 *
 *   flatOf(mesh)                      → { n, top, bottom, thickness, w, h, ... } | { why: 'none' | 'curved' | 'thick' | 'few' }
 *   flatDxf(build, { units, relief }) → { files: [{ suffix, text, counts }], thickness, w, h, reliefs: { made, skipped } } | { why }
 *   flatPartsZip(entries, opts)       → { zip (Uint8Array), rows, left: [{ name, why }], files }
 *     entries = [{ name, count, build, material? }] (build = kernel.regenerate's result: mesh, and faces/edges/triFace for the relief)
 *
 * A flat part is a body whose two largest flat faces are parallel, face away from each other and hold every other triangle between
 * them: each other triangle is square to them (a wall) or parallel to them (a pocket floor, a step). The part is drawn from its large
 * face: x to the right, y up, the origin at the lower left of the outline. Loops are taken from the mesh itself, level by level:
 *   CUT           the outline, and every hole that goes through (a hole in a face that is also a hole in the opposite face)
 *   POCKET_<d>    the outline of each pocket floor at depth d (mm, or the unit chosen), two decimals (three in inches)
 * Arcs and circles are fitted back from the tessellation (equal turning, one centre): a loop made of one circle is a CIRCLE, the rest
 * closed polylines with bulges. The second face, when it has pockets, goes in `<name>-back.dxf` seen from that face (mirrored).
 * Corner relief: an inside corner found by corner-relief-find.js gets a dog-bone circle of the cutter's diameter. 64-bit arithmetic.
 */
import { writeDxfScene } from './dxf2000-export.js';
import { findCorners } from './corner-relief-find.js';
import { zipStored } from './print3d.js';

const f = (n) => (Number.isFinite(n) ? (Math.abs(n) < 1e-12 ? '0.0' : Number(n.toPrecision(15)).toString()) : '0.0');
const rnd = (x) => Math.round(x * 1e6) / 1e6;   // the mesh is 32-bit: 1e-6 mm is far inside what the tool cuts
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ---------------------------------------------------------------- triangles → flat part

/** Weld the vertices (the mesh may carry copies) and list every triangle with its unit normal, area and plane. */
function triangles(mesh) {
  const P = mesh.positions, I = mesh.indices;
  let size = 0; for (let i = 0; i < P.length; i++) size = Math.max(size, Math.abs(P[i]));
  const eps = 1e-6 * Math.max(1, size), keyOf = new Map(), pts = [], map = new Int32Array(P.length / 3);
  for (let i = 0; i < P.length / 3; i++) {
    const k = [0, 1, 2].map((q) => Math.round(P[i * 3 + q] / eps)).join(',');
    let id = keyOf.get(k);
    if (id === undefined) { id = pts.length; keyOf.set(k, id); pts.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); }
    map[i] = id;
  }
  const tris = [];
  for (let t = 0; t < I.length / 3; t++) {
    const a = map[I[t * 3]], b = map[I[t * 3 + 1]], c = map[I[t * 3 + 2]];
    if (a === b || b === c || a === c) continue;
    const cr = cross(sub(pts[b], pts[a]), sub(pts[c], pts[a])), area = Math.hypot(cr[0], cr[1], cr[2]) / 2;
    if (area <= 1e-12 * Math.max(1, size * size)) continue;
    const n = [cr[0] / (2 * area), cr[1] / (2 * area), cr[2] / (2 * area)];
    tris.push({ t, v: [a, b, c], n, area, c: dot(n, pts[a]) });
  }
  return { pts, tris, size, eps };
}

/** Planes by (unit normal, offset): clusters of the triangles that lie on one. */
function planesOf(T) {
  const by = new Map();
  for (const tr of T.tris) {
    const k = tr.n.map((x) => Math.round(x * 1e4)).join(',') + '|' + Math.round(tr.c / Math.max(1e-4, 1e-5 * T.size));
    let p = by.get(k);
    if (!p) by.set(k, p = { n: tr.n, d: tr.c, area: 0, tris: [] });
    p.area += tr.area; p.tris.push(tr);
  }
  return [...by.values()].sort((a, b) => b.area - a.area);
}

/** Is this body a flat part? → { n (unit, out of the first large face), thickness, ... } or { why }. */
export function flatOf(mesh, T = triangles(mesh)) {
  if (!T.tris.length) return { why: 'none' };
  const planes = planesOf(T), p1 = planes[0];
  const p2 = planes.find((p) => dot(p.n, p1.n) < -1 + 1e-6);
  if (!p2) return { why: 'few' };
  const n = nrm(p1.n), top = p1.d, bottom = -p2.d, th = top - bottom;   // the back plane has the normal -n: n . x = -d2
  if (!(th > 1e-6 * Math.max(1, T.size))) return { why: 'few' };
  const tol = 1e-5 * Math.max(1, T.size);
  // every triangle square to n (a wall) or parallel to it (a floor / step), every vertex between the faces
  const lean = mesh.tilt || 1e-6;   // 0.15 MW.753: a mesh turned out of a built body (tab-slot-export.js) says how far its last digit tips a facet
  for (const tr of T.tris) {
    const c = dot(tr.n, n);
    if (Math.abs(c) > lean && Math.abs(Math.abs(c) - 1) > lean) return { why: 'curved' };
  }
  for (const p of T.pts) { const d = dot(p, n); if (d > top + tol || d < bottom - tol) return { why: 'curved' }; }
  // the frame, seen from the large face: v = the part's Z (or Y when the face looks along Z), u = v x n
  const ref = Math.abs(n[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
  const frameOf = (nn) => { const v = nrm(sub(ref, [nn[0] * dot(ref, nn), nn[1] * dot(ref, nn), nn[2] * dot(ref, nn)])), u = cross(v, nn); return { u, v, n: nn }; };
  const fr = frameOf(n);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of T.pts) { const x = dot(p, fr.u), y = dot(p, fr.v); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = x1 - x0, h = y1 - y0;
  if (th > 0.5 * Math.min(w, h) + 1e-9) return { why: 'thick' };
  return { n, top, bottom, thickness: th, w, h, frame: fr, frameOf, box: [x0, x1, y0, y1] };
}

// ---------------------------------------------------------------- loops

/** The boundary of a set of triangles (edges used once), chained into loops of vertex ids. Outer loops run counter-clockwise seen
 *  from the side the triangles face, holes clockwise. */
function boundaryLoops(tris) {
  const dir = new Map();   // "a>b" -> [a, b]
  for (const tr of tris) for (let q = 0; q < 3; q++) { const a = tr.v[q], b = tr.v[(q + 1) % 3]; dir.set(a + '>' + b, [a, b]); }
  const out = new Map();   // a -> [b]
  for (const [k, [a, b]] of dir) {
    if (dir.has(b + '>' + a)) continue;
    if (!out.has(a)) out.set(a, []);
    out.get(a).push(b);
  }
  const loops = [];
  for (const [a0] of out) {
    while (out.get(a0)?.length) {
      const loop = [a0]; let a = a0;
      for (let guard = 0; guard < 1e6; guard++) {
        const nx = out.get(a); if (!nx || !nx.length) break;
        const b = nx.pop();
        if (b === a0) break;
        loop.push(b); a = b;
      }
      if (loop.length >= 3) loops.push(loop);
    }
  }
  return loops;
}

const area2 = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/** Same-spot test for two loops (area, perimeter, centroid) within tol. */
function sameLoop(A, B, tol) {
  const sig = (P) => { let L = 0, cx = 0, cy = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); cx += a[0]; cy += a[1]; } return { a: Math.abs(area2(P)), L, cx: cx / P.length, cy: cy / P.length, bx: Math.min(...P.map((p) => p[0])), by: Math.min(...P.map((p) => p[1])), ex: Math.max(...P.map((p) => p[0])), ey: Math.max(...P.map((p) => p[1])) }; };
  const a = sig(A), b = sig(B);
  return Math.abs(a.a - b.a) <= tol * Math.max(1, a.L) && Math.abs(a.L - b.L) <= tol * 10 && Math.abs(a.bx - b.bx) <= tol && Math.abs(a.by - b.by) <= tol && Math.abs(a.ex - b.ex) <= tol && Math.abs(a.ey - b.ey) <= tol;
}

/** Drop repeated points and points on the straight line between their neighbours. */
function simplify(P, tol) {
  let Q = P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > tol; });
  for (let again = true; again && Q.length > 3;) {
    again = false;
    for (let i = 0; i < Q.length; i++) {
      const a = Q[(i + Q.length - 1) % Q.length], b = Q[i], c = Q[(i + 1) % Q.length];
      const ac = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (ac <= tol) continue;
      const off = Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / ac;
      const along = ((b[0] - a[0]) * (c[0] - a[0]) + (b[1] - a[1]) * (c[1] - a[1])) / (ac * ac);
      if (off <= tol && along > 0 && along < 1) { Q.splice(i, 1); again = true; break; }
    }
  }
  return Q;
}

const circ3 = (a, b, c) => {   // circle through three points → { x, y, r } | null (collinear)
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) return null;
  const a2 = a[0] * a[0] + a[1] * a[1], b2 = b[0] * b[0] + b[1] * b[1], c2 = c[0] * c[0] + c[1] * c[1];
  const x = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d, y = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { x, y, r: Math.hypot(a[0] - x, a[1] - y) };
};

/** A loop of points → { circle: { x, y, r } } when it is one circle, else { v: [{ x, y, b }] }: vertices with the bulge of the segment that
 *  starts there (0 = straight; tan(sweep / 4), counter-clockwise positive). Arcs are runs of vertices with one centre and equal turning
 *  of at most 40 degrees a step, at least four vertices (a corner of a rectangle is never an arc). */
export function fitLoop(P0, tol = 5e-4) {
  const P = simplify(P0, tol), n = P.length, ptol = Math.max(tol * 4, 1e-3);
  if (n < 3) return { v: P.map(([x, y]) => ({ x, y, b: 0 })) };
  const turnAt = (i) => {
    const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n];
    let t = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
    while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI;
    return t;
  };
  const MAXT = 40 * Math.PI / 180, turns = P.map((_, i) => turnAt(i));
  const rnd4 = (x) => Math.round(x * 1e4) / 1e4;
  // the circle of the points a..e (indices counted from a, cyclic), when they all lie on it and turn one way by small steps
  const arcOf = (a, len) => {
    if (len < 3 || len > n) return null;
    const at = (m) => P[(a + m) % n];
    const k = circ3(at(0), at(len >> 1), at(len));
    if (!k || k.r > 1e6) return null;
    const sg = Math.sign(turns[(a + 1) % n]);
    if (!sg) return null;
    let sweep = 0, prev = Math.atan2(at(0)[1] - k.y, at(0)[0] - k.x);
    for (let m = 0; m <= len; m++) {
      const q = at(m);
      if (Math.abs(Math.hypot(q[0] - k.x, q[1] - k.y) - k.r) > ptol) return null;
      const ang = Math.atan2(q[1] - k.y, q[0] - k.x);
      if (m) { let d = ang - prev; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; if (Math.sign(d) !== sg || Math.abs(d) > MAXT) return null; sweep += d; }
      prev = ang;
    }
    return { ...k, sweep };
  };
  if (n >= 6) {   // one circle all the way round
    const k = circ3(P[0], P[Math.floor(n / 3)], P[Math.floor(2 * n / 3)]);
    if (k && k.r < 1e6 && P.every((p) => Math.abs(Math.hypot(p[0] - k.x, p[1] - k.y) - k.r) <= ptol) && turns.every((t) => Math.sign(t) === Math.sign(turns[0]) && Math.abs(t) <= MAXT)) return { circle: { x: rnd4(k.x), y: rnd4(k.y), r: rnd4(k.r) } };
  }
  let start = 0; for (let i = 1; i < n; i++) if (Math.abs(turns[i]) > Math.abs(turns[start])) start = i;
  const v = [];
  for (let m = 0; m < n;) {
    const i = (start + m) % n;
    let best = null, len = 3;
    while (m + len <= n && (len === 3 || best)) {   // grow while the points still fit one circle
      const k = arcOf(i, len); if (!k) { if (len > 3 || best) break; len++; if (len > 4) break; continue; }
      best = { ...k, len }; len++;
    }
    if (best && best.len >= 3) { v.push({ x: P[i][0], y: P[i][1], b: Math.tan(best.sweep / 4) }); m += best.len; }
    else { v.push({ x: P[i][0], y: P[i][1], b: 0 }); m++; }
  }
  return { v };
}

/** A loop's vertices with a dog-bone relief where the vertex is one of `at` (2D points). → { v, made, skipped } */
function relieve(v, at, r, tol) {
  let made = 0, skipped = 0;
  const out = [];
  const n = v.length;
  for (let i = 0; i < n; i++) {
    const p = v[i], hit = at.find((q) => Math.hypot(q[0] - p.x, q[1] - p.y) <= tol);
    const pr = v[(i + n - 1) % n], nx = v[(i + 1) % n];
    if (!hit) { out.push(p); continue; }
    if (pr.b !== 0 || p.b !== 0) { skipped++; out.push(p); continue; }
    const ul = [pr.x - p.x, pr.y - p.y], un = [nx.x - p.x, nx.y - p.y], lp = Math.hypot(...ul), ln = Math.hypot(...un);
    const uP = [ul[0] / lp, ul[1] / lp], uN = [un[0] / ln, un[1] / ln];
    const cosT = uP[0] * uN[0] + uP[1] * uN[1], theta = Math.acos(Math.max(-1, Math.min(1, cosT)));
    if (!(theta > 1e-3 && theta < Math.PI - 1e-3)) { skipped++; out.push(p); continue; }
    const s = 2 * r * Math.cos(theta / 2);
    if (!(s < lp * (1 - 1e-9) && s < ln * (1 - 1e-9)) || !(r > 0)) { skipped++; out.push(p); continue; }
    const bis = [uP[0] + uN[0], uP[1] + uN[1]], bl = Math.hypot(...bis), c = [p.x + r * bis[0] / bl, p.y + r * bis[1] / bl];
    const a = [p.x + s * uP[0], p.y + s * uP[1]], b = [p.x + s * uN[0], p.y + s * uN[1]];
    const ang = (q) => Math.atan2(q[1] - c[1], q[0] - c[0]), up = (x) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const ccw = up(ang(b) - ang(a)), mid = up(ang([p.x, p.y]) - ang(a));
    const sweep = mid < ccw ? ccw : ccw - 2 * Math.PI;   // the way round that passes through the corner point
    // the walk arrives from `pr`: a is on the way in, b on the way out (the loop's own order may be either; the arc starts at a)
    out.push({ x: a[0], y: a[1], b: Math.tan(sweep / 4) }, { x: b[0], y: b[1], b: 0 });
    made++;
  }
  return { v: out, made, skipped };
}
// the walk order: `v` runs prev -> p -> next, so the relief's first point is the one on the previous wall. A loop read the other way
// round is the same loop, so the bulge keeps its meaning.

// ---------------------------------------------------------------- the DXF of one view

const bulgePoly = (layer, v) => (w, put) => {
  put('LWPOLYLINE', layer, 'AcDbPolyline'); w(90, v.length); w(70, 1); w(43, '0.0');
  for (const p of v) { w(10, f(p.x)); w(20, f(p.y)); if (p.b) w(42, f(p.b)); }
};
const circleEnt = (layer, c) => (w, put) => { put('CIRCLE', layer, 'AcDbCircle'); w(10, f(c.x)); w(20, f(c.y)); w(30, '0.0'); w(40, f(c.r)); };

/** One face of the part as a DXF: side +1 = the large face, -1 = the opposite one (seen from there, mirrored). */
function viewOf(T, fl, side, opts, B) {
  const n = side > 0 ? fl.n : fl.n.map((x) => -x), fr = fl.frameOf(n);
  const tol = 1e-5 * Math.max(1, T.size), depthOf = (p) => (side > 0 ? fl.top - p : p - fl.bottom);
  // the triangles that face this way, grouped by depth
  const groups = new Map();
  for (const tr of T.tris) {
    if (dot(tr.n, n) < 1 - 1e-6) continue;
    const pos = dot(T.pts[tr.v[0]], fl.n), d = depthOf(pos), k = Math.round(d / Math.max(tol, 1e-4));
    if (d < -tol || d > fl.thickness + tol) continue;
    let g = groups.get(k); if (!g) groups.set(k, g = { d: Math.max(0, d), tris: [] });
    g.tris.push(tr);
  }
  // the origin: lower left of the outline in this view
  const pt2 = (id) => { const p = T.pts[id]; return [dot(p, fr.u), dot(p, fr.v)]; };
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const p of T.pts) { const x = dot(p, fr.u), y = dot(p, fr.v); bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
  const k = opts.units === 'in' ? 1 / 25.4 : 1;
  const to2 = (id) => { const q = pt2(id); return [rnd((q[0] - bx0) * k), rnd((q[1] - by0) * k)]; };
  const loopsOf = (g) => boundaryLoops(g.tris).map((ids) => ids.map(to2));
  const layers = new Map();   // name -> { loops: [fit] }
  const addTo = (name, fit, tag) => { if (!layers.has(name)) layers.set(name, []); layers.get(name).push({ ...fit, tag }); };
  const top = groups.get(0) || [...groups.values()].sort((a, b) => a.d - b.d)[0];
  if (!top) return null;
  const ftol = 5e-4 * k;
  const topLoops = loopsOf(top);
  // the opposite face's loops, in this view's coordinates (to match holes)
  const oppTris = T.tris.filter((tr) => dot(tr.n, n) < -1 + 1e-6);
  const oppByDepth = new Map();   // every face that looks the other way (the back, or a ceiling), by level: a hole in a floor goes through when one of them has it too
  for (const tr of oppTris) { const key = Math.round(dot(T.pts[tr.v[0]], fl.n) / Math.max(tol, 1e-4)); if (!oppByDepth.has(key)) oppByDepth.set(key, []); oppByDepth.get(key).push(tr); }
  const oppLoops = [...oppByDepth.values()].flatMap((trs) => boundaryLoops(trs).map((ids) => ids.map(to2).reverse()));
  const matches = (loop) => oppLoops.some((o) => sameLoop(loop, o, ftol * 2));
  const through = [];   // [{ pts }]
  const addThrough = (pts) => { if (!through.some((o) => sameLoop(pts, o, ftol * 2))) through.push(pts); };
  for (const l of topLoops) {
    if (area2(l) > 0) addThrough(l);   // the outline (counter-clockwise)
    else if (matches(l)) addThrough(l);   // a hole that goes through
  }
  const floors = [...groups.values()].filter((g) => g.d > tol && g.d < fl.thickness - tol).sort((a, b) => a.d - b.d);
  const pockets = [];
  for (const g of floors) {
    for (const l of loopsOf(g)) {
      if (area2(l) > 0) pockets.push({ d: g.d * k, pts: l });
      else if (matches(l)) addThrough(l);   // a hole through a pocket floor
    }
  }
  // relief: corners of the faces drawn, projected to this view
  let made = 0, skipped = 0, at = [];
  if (opts.relief > 0 && B && B.faces && B.triFace && B.mesh) {
    try {
      const idx = new Set();
      for (const g of [top, ...floors]) for (const tr of g.tris) { const fi = B.triFace[tr.t]; if (fi >= 0 && B.faces[fi]?.type === 'plane') idx.add(fi); }
      const found = findCorners(B, { faces: [...idx] }, opts.relief / 2);
      at = found.corners.filter((c) => c.sharp).map((c) => { const q = [dot(c.o, fr.u), dot(c.o, fr.v)]; return [rnd((q[0] - bx0) * k), rnd((q[1] - by0) * k)]; });
    } catch { at = []; }
  }
  const dia = (opts.relief || 0) * k;
  const put = (name, pts, tag) => {
    const fit = fitLoop(pts, ftol);
    if (fit.v && at.length) { const r = relieve(fit.v, at, dia / 2, ftol * 4); fit.v = r.v; made += r.made; skipped += r.skipped; }
    addTo(name, fit, tag);
  };
  for (const l of through) put('CUT', l, 'cut');
  const dec = opts.units === 'in' ? 3 : 2;
  for (const p of pockets) put('POCKET_' + p.d.toFixed(dec), p.pts, 'pocket');
  const names = ['CUT', ...[...layers.keys()].filter((x) => x !== 'CUT').sort()];
  const ents = [], counts = { circle: 0, polyline: 0, arcs: 0 };
  for (const name of names) for (const e of layers.get(name) || []) {
    if (e.circle) { ents.push(circleEnt(name, e.circle)); counts.circle++; }
    else { ents.push(bulgePoly(name, e.v)); counts.polyline++; counts.arcs += e.v.filter((p) => p.b).length; }
  }
  const w = (bx1 - bx0) * k, h = (by1 - by0) * k;
  const colour = (name, i) => (name === 'CUT' ? 1 : 3 + (i % 5));
  const text = writeDxfScene({ layers: [['0', 7], ...names.map((nm, i) => [nm, colour(nm, i)])], dashed: false, ext: { x0: 0, y0: 0, x1: w, y1: h }, entities: ents, units: opts.units === 'in' ? 'in' : 'mm' });
  return { text, counts, w, h, layers: names, pockets: pockets.length, made, skipped };
}

/** One flat part: its DXF files. build = kernel.regenerate's result. */
export function flatDxf(build, opts = {}) {
  const o = { units: opts.units === 'in' ? 'in' : 'mm', relief: Number(opts.relief) > 0 ? Number(opts.relief) : 0 };
  const mesh = build?.mesh;
  const B = mesh && mesh.triFace && build.faces ? { mesh, triFace: mesh.triFace, faces: build.faces, edges: build.edges || [] } : null;   // the named faces the relief needs
  if (!mesh || !mesh.indices || !mesh.indices.length) return { why: 'none' };
  const T = triangles(mesh), fl = flatOf(mesh, T);
  if (fl.why) return { why: fl.why };
  const k = o.units === 'in' ? 1 / 25.4 : 1;
  const front = viewOf(T, fl, 1, o, B);
  const back = viewOf(T, fl, -1, o, B);
  // the pocketed face is the one to read from: when only the far face has pockets, it is the main file
  const swap = back && back.pockets > 0 && front.pockets === 0;
  const files = [{ suffix: '', ...(swap ? back : front) }];
  if (back && !swap && back.pockets > 0) files.push({ suffix: '-back', ...back });
  return { files, thickness: fl.thickness * k, w: files[0].w, h: files[0].h, reliefs: { made: files.reduce((s, x) => s + x.made, 0), skipped: files.reduce((s, x) => s + x.skipped, 0) } };
}

// ---------------------------------------------------------------- the zip

const FILE_BAD = /[^\p{L}\p{N}._ -]+/gu;
const safe = (s) => (String(s || '').replace(FILE_BAD, '_').replace(/^[. ]+|[. ]+$/g, '').trim().slice(0, 60) || 'part');
const csv = (x) => { const s = String(x ?? ''); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export const CSV_HEADER = ['file', 'name', 'thickness', 'material', 'quantity', 'width', 'height'];
const num = (x) => String(Number(x.toPrecision(10)));

/** The parts a set of entries can write, and the ones left out with why. entries = [{ name, count, build, material? }] */
export function flatPartsPlan(entries, opts = {}) {
  const parts = [], left = [], byText = new Map();
  for (const e of entries) {
    const r = flatDxf(e.build, opts);
    if (r.why) { left.push({ name: e.name, why: r.why }); continue; }
    const sig = r.files.map((x) => x.suffix + x.text).join('\u0000') + '|' + (e.material || '');
    const had = byText.get(sig);
    if (had) { had.count += e.count || 1; had.names.push(e.name); continue; }
    const row = { name: e.name, names: [e.name], count: e.count || 1, material: e.material || '', r };
    byText.set(sig, row); parts.push(row);
  }
  return { parts, left, reliefs: parts.reduce((s, p) => ({ made: s.made + p.r.reliefs.made, skipped: s.skipped + p.r.reliefs.skipped }), { made: 0, skipped: 0 }) };
}

/** The zip: one DXF per different part (back faces as `…-back.dxf`) and parts.csv. */
export function flatPartsZip(entries, opts = {}) {
  const plan = flatPartsPlan(entries, opts), used = new Map(), files = [], rows = [];
  for (const p of plan.parts) {
    let base = safe(p.name); const key = base.toLowerCase(), nth = (used.get(key) || 0) + 1; used.set(key, nth);
    if (nth > 1) base += ' ' + nth;
    const mk = (suffix) => base + suffix + '.dxf';
    for (const x of p.r.files) files.push({ name: mk(x.suffix), data: x.text });
    rows.push([mk(''), p.name, num(p.r.thickness), p.material, p.count, num(p.r.w), num(p.r.h)]);
    p.file = mk('');
  }
  files.push({ name: 'parts.csv', data: [CSV_HEADER, ...rows].map((r) => r.map(csv).join(',')).join('\r\n') + '\r\n' });
  return { ...plan, zip: files.length > 1 ? zipStored(files) : null, files: files.map((x) => x.name), rows };
}
