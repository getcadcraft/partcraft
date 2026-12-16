/* SPDX-License-Identifier: Apache-2.0 */
/**
 * slide-pocket.js — 0.15 MW.735: the flat geometry of a Slide-in pocket (DOM-free). krn-build.js carries the regions made
 * here along the way in as prisms and takes them out of the target body.
 *
 *   pocketRegions(mesh, frame, gap, chord)  the outline of a body's mesh seen along frame.n, holes filled, grown outward by gap:
 *                                    { regions: [prism segments of one closed loop…], fitErr (mm), polygon } or null when the
 *                                    outline does not close. `polygon`: a curve could not be fitted and straight chords are used.
 *   backTooWide(mesh, frame, lo, hi) Fitted back only: true when a section of the body behind its middle reaches outside a
 *                                    section nearer the opening, so the body cannot slide past (use a flat back).
 */
import { outlineMesh, fitChains, cutMesh } from './sketch-section.js';
import { line, arc, loopArea, winding, pointAt, reverseLoop, offsetRegion, distToLoops, inside, TAU } from './cam-offset.js';

const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const angle = (c, p) => Math.atan2(p[1] - c[1], p[0] - c[0]);
const wrap = (a) => a - TAU * Math.floor(a / TAU);

/** The centre nearest `c` that is equally far from a and b, so an arc through both is exact. */
function onBisector(c, a, b) {
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], L = d2(a, b);
  if (!(L > 0)) return c;
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], along = (c[0] - m[0]) * u[0] + (c[1] - m[1]) * u[1];
  return [c[0] - along * u[0], c[1] - along * u[1]];
}

const polygon = (pts) => pts.map((p, i) => line(p, pts[(i + 1) % pts.length]));

/** One closed outline chain as exact lines and arcs, or null when the fitted curves do not stay within `tol` of it. */
function fitted(pts, tol) {
  const shapes = fitChains([{ pts, closed: true }]);
  if (!shapes.length || shapes.some((g) => g.kind === 'spline')) return null;
  let err = 0;
  const near = (p, q) => d2(p, q) <= 10 * tol;
  if (shapes.length === 1 && shapes[0].kind === 'circle') {
    const g = shapes[0];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      for (const p of [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]) err = Math.max(err, Math.abs(d2(p, g.c) - g.r));
    }
    return err <= tol ? { loop: [arc(g.c, g.r, 0, TAU, [g.c[0] + g.r, g.c[1]], [g.c[0] + g.r, g.c[1]])], err } : null;
  }
  // the pieces come in the order of the chain; an arc may be listed from its far end
  const ends = shapes.map((g) => (g.kind === 'line' ? [g.a, g.b] : g.kind === 'arc' ? [g.s, g.e] : null));
  if (ends.some((e) => !e)) return null;
  const n = shapes.length, turned = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    const [a, b] = ends[i], next = ends[(i + 1) % n];
    turned[i] = !(near(b, next[0]) || near(b, next[1])) && (near(a, next[0]) || near(a, next[1]));
  }
  const starts = ends.map(([a, b], i) => (turned[i] ? b : a));
  const loop = [];
  for (let i = 0; i < n; i++) {
    const g = shapes[i], s = starts[i], e = starts[(i + 1) % n];
    if (d2(turned[i] ? ends[i][0] : ends[i][1], e) > 10 * tol) return null;
    if (g.kind === 'line') { loop.push(line(s, e)); continue; }
    const c = onBisector(g.c, s, e), r = d2(c, s), a0 = angle(c, s);
    const ccw = !turned[i];   // g.s → g.e is counter-clockwise; listed from the far end, the chain runs clockwise
    const sw = ccw ? wrap(angle(c, e) - a0) : -wrap(a0 - angle(c, e));
    if (!sw) return null;
    loop.push(arc(c, r, a0, sw, s, e));
  }
  // every point of the chain, and the middle of every chord, lies on the fitted outline
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    for (const p of [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]) err = Math.max(err, distToLoops(p, [loop]));
  }
  return err <= tol ? { loop, err } : null;
}

/** A loop of cam-offset prims as the segments krn-tools.js prism() takes. */
function segsOf(loop) {
  if (loop.length === 1 && loop[0].k === 'A' && Math.abs(Math.abs(loop[0].sw) - TAU) < 1e-9) return { segs: [{ type: 'circle', c: loop[0].c, r: loop[0].r, id: 's0' }], circleCcw: true };
  // no piece turns more than a half turn (its middle point tells which way round it goes)
  const prims = loop.flatMap((p) => {
    if (p.k !== 'A' || Math.abs(p.sw) <= Math.PI + 1e-9) return [p];
    const m = pointAt(p, 0.5);
    return [arc(p.c, p.r, p.a0, p.sw / 2, p.s, m), arc(p.c, p.r, p.a0 + p.sw / 2, p.sw / 2, m, p.e)];
  });
  return {
    segs: prims.map((p, i) => {
      const a = p.s, b = prims[(i + 1) % prims.length].s;
      return p.k === 'L' ? { type: 'line', a, b, id: 's' + i } : { type: 'arc', a, b, c: p.c, r: p.r, mid: pointAt(p, 0.5), id: 's' + i };
    }),
  };
}

/**
 * The same outline when outlineMesh cannot close it (two round edges that fall nearly on each other, as on a ball or a pin seen
 * end-on): only the edges where the surface turns away are taken, cut where they cross one another, and kept where the body
 * lies on one side of them. → chains like outlineMesh's.
 */
function crossedOutline(mesh, frame) {
  const P = mesh.positions, I = mesh.indices, O = frame.o, X = [], Y = [], ids = new Map(), at = [];
  let size = 1e-9;
  for (let v = 0; v < P.length / 3; v++) {
    const d = [P[3 * v] - O[0], P[3 * v + 1] - O[1], P[3 * v + 2] - O[2]];
    size = Math.max(size, Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2]));
  }
  const q = 1e-7 * size;
  for (let v = 0; v < P.length / 3; v++) {   // one number per place: faces of the mesh do not share their vertices
    const key = [0, 1, 2].map((k) => Math.round(P[3 * v + k] / q)).join(',');
    let id = ids.get(key);
    if (id === undefined) {
      const d = [P[3 * v] - O[0], P[3 * v + 1] - O[1], P[3 * v + 2] - O[2]];
      id = X.push(d[0] * frame.x[0] + d[1] * frame.x[1] + d[2] * frame.x[2]) - 1;
      Y.push(d[0] * frame.y[0] + d[1] * frame.y[1] + d[2] * frame.y[2]);
      ids.set(key, id);
    }
    at.push(id);
  }
  const tris = [], edges = new Map();
  for (let i = 0; i < I.length; i += 3) {
    const t = [at[I[i]], at[I[i + 1]], at[I[i + 2]]];
    const area = (X[t[1]] - X[t[0]]) * (Y[t[2]] - Y[t[0]]) - (X[t[2]] - X[t[0]]) * (Y[t[1]] - Y[t[0]]);
    const sign = Math.abs(area) <= 1e-10 * size * size ? 0 : Math.sign(area);
    if (sign) tris.push(t);
    for (let e = 0; e < 3; e++) {
      const a = t[e], b = t[(e + 1) % 3], k = a < b ? a + ':' + b : b + ':' + a;
      const had = edges.get(k);
      if (had) had.signs.push(sign); else edges.set(k, { a, b, signs: [sign] });
    }
  }
  const covered = (px, py) => tris.some(([a, b, c]) => {
    const s1 = (X[b] - X[a]) * (py - Y[a]) - (Y[b] - Y[a]) * (px - X[a]), s2 = (X[c] - X[b]) * (py - Y[b]) - (Y[c] - Y[b]) * (px - X[b]), s3 = (X[a] - X[c]) * (py - Y[c]) - (Y[a] - Y[c]) * (px - X[c]);
    return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
  });
  const segs = [], seen = new Set();
  for (const e of edges.values()) {
    if (e.signs.length === 2 && e.signs[0] === e.signs[1]) continue;   // the surface goes straight on (or is seen edge-on on both sides)
    const a = [X[e.a], Y[e.a]], b = [X[e.b], Y[e.b]];
    if (d2(a, b) <= 1e-6 * size) continue;
    const k = [a, b].map((p) => Math.round(p[0] / (10 * q)) + ',' + Math.round(p[1] / (10 * q))).sort().join('|');
    if (!seen.has(k)) { seen.add(k); segs.push([a, b]); }
  }
  if (segs.length > 6000) return [];
  const cuts = segs.map(() => [0, 1]);
  for (let i = 0; i < segs.length; i++) {
    const [a, b] = segs[i], r = [b[0] - a[0], b[1] - a[1]], rr = r[0] * r[0] + r[1] * r[1];
    for (let j = 0; j < segs.length; j++) {
      if (i === j) continue;
      const [c, d] = segs[j], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
      for (const p of [c, d]) {   // the other's ends on this one
        const t = ((p[0] - a[0]) * r[0] + (p[1] - a[1]) * r[1]) / rr;
        if (t > 0 && t < 1 && Math.abs((p[0] - a[0]) * r[1] - (p[1] - a[1]) * r[0]) / Math.sqrt(rr) <= 10 * q) cuts[i].push(t);
      }
      if (Math.abs(den) <= 1e-12 * rr) continue;
      const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts[i].push(t);
    }
  }
  const G = 2e-6 * size, nodes = [], grid = new Map();
  const node = (p) => {   // ends closer than G are one point
    const cx = Math.floor(p[0] / G), cy = Math.floor(p[1] / G);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of grid.get((cx + i) + ',' + (cy + j)) || []) if (d2(nodes[n], p) <= G) return n;
    const n = nodes.push(p) - 1, key = cx + ',' + cy;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(n);
    return n;
  };
  const kept = new Map();
  segs.forEach(([a, b], i) => {
    const ts = cuts[i].sort((m, n) => m - n), P2 = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    let from = node(a);
    for (let k = 1; k < ts.length; k++) {
      const to = node(P2(ts[k]));
      if (to === from) continue;
      const p = nodes[from], r = nodes[to], L = d2(p, r), nx = -(r[1] - p[1]) / L * q, ny = (r[0] - p[0]) / L * q, mx = (p[0] + r[0]) / 2, my = (p[1] + r[1]) / 2;
      if (covered(mx + nx, my + ny) !== covered(mx - nx, my - ny)) kept.set(from < to ? from + ':' + to : to + ':' + from, [from, to]);
      from = to;
    }
  });
  const next = new Map();
  for (const [a, b] of kept.values()) for (const [m, n] of [[a, b], [b, a]]) { if (!next.has(m)) next.set(m, []); next.get(m).push(n); }
  const used = new Set(), chains = [], key = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
  for (const [a0, b0] of kept.values()) {
    if (used.has(key(a0, b0))) continue;
    used.add(key(a0, b0));
    const run = [a0, b0];
    while (run[run.length - 1] !== a0) {
      const here = run[run.length - 1], to = next.get(here).find((n) => !used.has(key(here, n)));
      if (to === undefined) break;
      used.add(key(here, to)); run.push(to);
    }
    const closed = run[run.length - 1] === a0;
    if (closed) run.pop();
    chains.push({ pts: run.map((n) => nodes[n]), closed });
  }
  return chains;
}

export function pocketRegions(mesh, frame, gap, chord = 0) {
  let chains = outlineMesh(mesh, frame);
  if (!chains.length || chains.some((c) => !c.closed)) chains = crossedOutline(mesh, frame);
  if (!chains.length || chains.some((c) => !c.closed)) return null;
  let size = 1e-9;
  for (const c of chains) for (const p of c.pts) size = Math.max(size, Math.abs(p[0]), Math.abs(p[1]));
  const tol = Math.max(1.5 * chord, 1e-3 * size);   // chord: how far the facets stand off the true surface
  let fitErr = 0, straight = false;
  let loops = [];
  for (const c of chains) {
    const pts = c.pts.filter((p, i) => d2(p, c.pts[(i + 1) % c.pts.length]) > 1e-7 * size);
    if (pts.length < 3) continue;
    let got = fitted(pts, tol);
    if (got) fitErr = Math.max(fitErr, got.err);
    else { got = { loop: polygon(pts) }; if (pts.length > 8) straight = true; }
    if (Math.abs(loopArea(got.loop)) <= 1e-9 * size * size) continue;
    loops.push(loopArea(got.loop) > 0 ? got.loop : reverseLoop(got.loop));
  }
  if (!loops.length) return null;
  // a loop inside another is a hole of the outline: the way in has no islands, so it is filled
  const probe = loops.map((l) => pointAt(l[0], 0.5));
  loops = loops.filter((l, i) => !loops.some((m, j) => j !== i && Math.abs(loopArea(m)) > Math.abs(loopArea(l)) && winding([m], probe[i]) !== 0));
  if (gap > 0) loops = offsetRegion(loops, -gap).filter((l) => loopArea(l) > 0);
  if (!loops.length) return null;
  return { regions: loops.map(segsOf), fitErr, polygon: straight };
}

export function backTooWide(mesh, frame, lo, hi) {
  const mid = (lo + hi) / 2, size = Math.max(hi - lo, 1e-9), N = 8;
  const at = (s) => cutMesh(mesh, { ...frame, o: [0, 1, 2].map((k) => frame.o[k] + frame.n[k] * (s - frame.o.reduce((a, v, i) => a + v * frame.n[i], 0))) })
    .filter((c) => c.pts.length > 2).map((c) => polygon(c.pts));
  let front = at(mid - 1e-6 * size);
  if (!front.length) return false;
  for (let i = 1; i <= N; i++) {
    const behind = at(mid - (mid - lo) * (i / (N + 0.5)));
    let tol = 0;
    for (const l of front) for (const p of l) tol = Math.max(tol, Math.abs(p.s[0]), Math.abs(p.s[1]));
    tol = 2e-3 * Math.max(tol, 1e-9);
    if (behind.some((l) => l.some((p) => !inside(front, p.s) && distToLoops(p.s, front) > tol))) return true;
    if (behind.length) front = behind;
  }
  return false;
}
