/* SPDX-License-Identifier: Apache-2.0 */
/**
 * face-meet.js — ORS4.25: the curves along which two faces of the model, or a face and a plane, meet (DOM-free, kernel-free).
 * Both engines hand in what they already have: the face records, and the triangles of the body with the face each one is on.
 *
 *   faceSide(rec, i, mesh, of, recOf) → a side: face i of the mesh (`of`: the face of each triangle, recOf(j): the record of face j)
 *   faceIn({ faces, mesh, triFace? }, i) → the same for face i of a rebuild's result
 *   planeSide({ o, n })               → a side with no border
 *   meet(sideA, sideB)                → [{ curve, at }] one per piece, or throws MeetError with a `why`
 *        curve  { kind: 'line', a, b } | { kind: 'arc', c, n, a, b } (counter-clockwise about n) | { kind: 'circle', c, n, r }
 *               | { kind: 'nurbs', deg, knots, cvs, w, closed? }
 *        at     the middle of the piece (of a closed one: its center), by which a piece is known again
 *
 * How. The surfaces are crossed by the nurbs library: in closed form (analytic.js intersectSS), or for the pairs that have none there
 * (two crossing cones, a pipe through a ring) by marching (ssi.js); a tilted plane through a ring has its own formula here (ringCuts).
 * The whole curve is then cut down to the two faces. The triangles only say WHICH stretches of it lie on a face; WHERE a stretch ends comes from the exact surfaces of the faces next door
 * (the zero of their implicit value along the curve, or the place where the curve runs along the other one for an instant, for a
 * neighbour that joins smoothly). So two pieces on neighbouring faces end at one point, and a sweep can follow them as one path.
 * A neighbour with no such surface (a freeform face) ends the stretch at the triangles' border.
 *
 * why: 'freeform' (a face that is not flat, a cylinder, a cone, a ball or a ring) · 'planes' (two planes: no end anywhere) ·
 *      'same' (the two lie on one surface) · 'touch' (they touch or join smoothly, without crossing) · 'apart' (they do not meet) ·
 *      'hard' (the crossing could not be worked out) · 'gone' (an engine did not find a face again)
 */
import * as A from './nurbs/analytic.js';
import * as SSI from './nurbs/ssi.js';
import * as F from './nurbs/fit.js';
import * as C from './nurbs/curve.js';
import * as V from './nurbs/vec.js';
import { refFace } from './ref-resolve.js';

export class MeetError extends Error { constructor(why) { super(why); this.why = why; } }
const no = (why) => { throw new MeetError(why); };
const TAU = 2 * Math.PI;

/** The record of a face (either engine's) as a surface of nurbs/analytic.js, or null for a shape it does not know. */
export function surfaceOf(rec) {
  if (!rec || !['plane', 'cylinder', 'cone', 'sphere', 'torus'].includes(rec.type)) return null;
  const f = refFace(rec);
  if (f.type === 'plane') { const x = V.perp(f.n); return { kind: 'plane', o: f.o, x, y: V.cross(f.n, x), n: f.n }; }
  const z = f.open || [0, 0, 1], x = V.perp(z), frame = { x, y: V.cross(z, x), z };
  if (f.type === 'cylinder') return f.r > 0 ? { kind: 'cylinder', o: f.axis.o, ...frame, r: f.r } : null;
  if (f.type === 'cone') return f.k > 0 ? { kind: 'cone', o: f.apex, ...frame, a: Math.atan(f.k) } : null;
  if (f.type === 'sphere') return f.r > 0 ? { kind: 'sphere', o: f.c, ...frame, r: f.r } : null;
  return f.R > 0 && f.tube > 0 ? { kind: 'torus', o: f.centre, ...frame, R: f.R, r: f.tube } : null;
}

export function planeSide({ o, n }) {
  const u = V.norm(n), x = V.perp(u);
  return { surf: { kind: 'plane', o: [...o], x, y: V.cross(u, x), n: u }, tris: null };
}

export function faceSide(rec, i, { positions: P, indices: I }, of, recOf) {
  const surf = surfaceOf(rec) || no('freeform');
  const pt = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], key = (v) => `${P[v * 3]},${P[v * 3 + 1]},${P[v * 3 + 2]}`;
  const ids = new Map(), own = [], tris = [];
  for (let t = 0; t < of.length; t++) {
    if (of[t] !== i) continue;
    const vs = [0, 1, 2].map((k) => I[t * 3 + k]);
    own.push(vs.map((v) => { const s = key(v); let id = ids.get(s); if (id === undefined) ids.set(s, id = ids.size); return id; }));
    tris.push(vs.map(pt));
  }
  if (!tris.length) no('apart');
  // the border: the edges of one triangle only, and the face on their other side
  const N = ids.size, edge = (a, b) => (a < b ? a * N + b : b * N + a), rims = new Map();
  own.forEach((vs, t) => { for (let k = 0; k < 3; k++) { const e = edge(vs[k], vs[(k + 1) % 3]); if (rims.has(e)) rims.set(e, null); else rims.set(e, { a: tris[t][k], b: tris[t][(k + 1) % 3], inn: mean(tris[t]), face: -1 }); } });
  const memo = new Int32Array(P.length / 3).fill(-2), idOf = (v) => { if (memo[v] === -2) { const id = ids.get(key(v)); memo[v] = id === undefined ? -1 : id; } return memo[v]; };
  for (let t = 0; t < of.length; t++) {
    if (of[t] === i) continue;
    const vs = [idOf(I[t * 3]), idOf(I[t * 3 + 1]), idOf(I[t * 3 + 2])];
    for (let k = 0; k < 3; k++) { const a = vs[k], b = vs[(k + 1) % 3]; if (a < 0 || b < 0) continue; const r = rims.get(edge(a, b)); if (r && r.face < 0) r.face = of[t]; }
  }
  const rim = [...rims.values()].filter(Boolean), surfs = new Map();
  for (const r of rim) { if (!surfs.has(r.face)) surfs.set(r.face, r.face < 0 ? null : surfaceOf(recOf(r.face))); r.surf = surfs.get(r.face); }
  const box = [0, 1, 2].map((k) => [Math.min(...tris.map((t) => Math.min(t[0][k], t[1][k], t[2][k]))), Math.max(...tris.map((t) => Math.max(t[0][k], t[1][k], t[2][k])))]);
  const mid = box.map(([a, b]) => (a + b) / 2), size = Math.hypot(...box.map(([a, b]) => b - a)) || 1;
  // how far the flat triangles and the straight pieces of the border stand off the true surfaces
  let sag = 0;
  const off = (s, p) => { const d = A.sdist(s, p); if (d > sag) sag = d; };
  for (const t of tris) { off(surf, mean(t)); for (let k = 0; k < 3; k++) off(surf, V.lerp(t[k], t[(k + 1) % 3], 0.5)); }
  for (const r of rim) if (r.surf) off(r.surf, V.lerp(r.a, r.b, 0.5));
  return { surf, tris, rim, next: [...new Set(surfs.values())].filter(Boolean), mid, size, band: 2 * Math.min(sag, size / 20) + 1e-6 * size };
}
export const faceIn = (B, i) => faceSide(B.faces[i], i, B.mesh, B.mesh.triFace || B.triFace, (j) => B.faces[j]);
const mean = (t) => [0, 1, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3);

const segDist = (p, a, b) => { const d = V.sub(b, a), l = V.dot(d, d), k = l > 0 ? Math.max(0, Math.min(1, V.dot(V.sub(p, a), d) / l)) : 0; return V.dist(p, V.add(a, V.mul(d, k))); };
function triDist(p, [a, b, c]) {
  const n = V.cross(V.sub(b, a), V.sub(c, a)), nn = V.dot(n, n);
  if (nn > 0) {
    const h = V.dot(V.sub(p, a), n), q = V.sub(p, V.mul(n, h / nn)), side = (u, v) => V.dot(V.cross(V.sub(v, u), V.sub(q, u)), n) >= 0;
    if (side(a, b) && side(b, c) && side(c, a)) return Math.abs(h) / Math.sqrt(nn);
  }
  return Math.min(segDist(p, a, b), segDist(p, b, c), segDist(p, c, a));
}
/** The distance from p to the nearest triangle of a side, looked for no further than `far`. */
function faceDist(S, p, far) {
  let best = far;
  for (const t of S.tris) {
    let out = false;
    for (let k = 0; k < 3 && !out; k++) out = Math.min(t[0][k], t[1][k], t[2][k]) - p[k] > best || p[k] - Math.max(t[0][k], t[1][k], t[2][k]) > best;
    if (!out) best = Math.min(best, triDist(p, t));
  }
  return best;
}
function rimAt(S, p) {
  let d = Infinity, seg = null;
  for (const r of S.rim) { const x = segDist(p, r.a, r.b); if (x < d) { d = x; seg = r; } }
  return { d, seg };
}
/** Is a point of the side's surface on the face? { sure: true, on } away from the border (on the face the triangles are no further off
 *  than half the band); near it the face next door decides (on: null when it cannot: a freeform one, or one that joins smoothly). */
function where(S, p, eps) {
  const { d, seg } = rimAt(S, p);
  if (d > S.band) return { sure: true, on: faceDist(S, p, S.band) <= 0.6 * S.band };
  if (!seg.surf || A.sameSurface(seg.surf, S.surf, eps)) return { sure: false, on: null };
  const f = A.sval(seg.surf, p);
  if (Math.abs(f) > eps && 1 - Math.abs(V.dot(A.normalAt(seg.surf, p), A.normalAt(S.surf, p))) < 1e-4) return { sure: false, on: null };
  return { sure: false, on: Math.abs(f) <= eps || f > 0 === A.sval(seg.surf, seg.inn) > 0 };   // on the border itself counts
}
/** The same by the triangles alone. */
const inMesh = (S, p) => { const { d } = rimAt(S, p); return faceDist(S, p, d + S.band) < d - 1e-12 * S.size; };

// ------------------------------------------------------------------------------------------------ one whole curve

/**
 * A plane through a ring (a torus), neither square to its axis nor through it: round the tube by φ, the plane is met where
 * (R + r·cos φ)·s·cos(θ − θn) = d − nz·r·sin φ (d the plane's distance from the center, nz and s the parts of its normal along and
 * square to the axis), so θ = θn ± acos(g(φ)). |g| = 1 where r·cos(φ − φ0) = d − s·R or r·cos(φ + φ0) = −d − s·R, φ0 = atan2(nz, s).
 * No such φ: two curves, each once round the tube. Else one closed curve for every stretch of φ with |g| < 1, through both roots.
 */
function ringCuts(pl, T) {
  const nz = V.dot(pl.n, T.z), nx = V.dot(pl.n, T.x), ny = V.dot(pl.n, T.y), s = Math.hypot(nx, ny), d = V.dot(V.sub(pl.o, T.o), pl.n), at = Math.atan2(ny, nx), f0 = Math.atan2(nz, s);
  const g = (f) => (d - nz * T.r * Math.sin(f)) / (s * (T.R + T.r * Math.cos(f))), point = (f, sg) => A.at(T, at + sg * Math.acos(Math.min(1, Math.max(-1, g(f)))), f);
  const roots = [];
  for (const [q, m] of [[(d - s * T.R) / T.r, f0], [(-d - s * T.R) / T.r, -f0]]) {
    if (Math.abs(Math.abs(q) - 1) < 1e-9) no('touch');
    if (Math.abs(q) < 1) roots.push(m - Math.acos(q), m + Math.acos(q));
  }
  const on = roots.map((f) => f - TAU * Math.floor(f / TAU)).sort((a, b) => a - b), ring = (p) => ({ kind: 'ring', closed: true, point: p });
  if (!on.length) return Math.abs(g(0)) < 1 ? [1, -1].map((sg) => ring((t) => point(t, sg))) : [];
  const out = [];
  on.forEach((lo, i) => {
    const hi = i + 1 < on.length ? on[i + 1] : on[0] + TAU, m = (lo + hi) / 2, h = (hi - lo) / 2;
    if (h < 1e-6) no('touch');
    if (Math.abs(g(m)) < 1) out.push(ring((t) => point(m + h * Math.cos(t), Math.sin(t) < 0 ? -1 : 1)));
  });
  return out;
}

/** A whole curve X (an analytic.js curve and its range) as functions of its parameter; one that is not an exact record is put on both surfaces. */
function tracer(c, lo, hi, closed, s1, s2) {
  if (c.kind !== 'bspline' && c.kind !== 'ring') return { c, lo, hi, closed, p: (t) => A.cpoint(c, t), d: (t) => A.cderiv(c, t) };
  const span = hi - lo, into = (t) => (closed ? t - span * Math.floor((t - lo) / span) : Math.min(hi, Math.max(lo, t))), raw = c.point || ((t) => A.cpoint(c, t));
  const p = (t) => {
    let q = raw(into(t));
    for (let i = 0; i < 6; i++) {   // the least step onto both surfaces at once
      const n1 = A.normalAt(s1, q), n2 = A.normalAt(s2, q), f1 = A.sval(s1, q), f2 = A.sval(s2, q), g = V.dot(n1, n2), D = 1 - g * g;
      if (!(D > 1e-12)) break;
      q = V.sub(q, V.comb(n1, (f1 - g * f2) / D, n2, (f2 - g * f1) / D));
      if (Math.abs(f1) + Math.abs(f2) < 1e-13 * (1 + V.len(q))) break;
    }
    return q;
  };
  // along both surfaces exactly; only the speed is measured
  const d = (t) => { const h = 1e-5 * span, q = p(t), T = V.norm(V.cross(A.normalAt(s1, q), A.normalAt(s2, q))), a = closed ? t - h : Math.max(lo, t - h), b = closed ? t + h : Math.min(hi, t + h); return V.mul(T, V.dot(T, V.sub(p(b), p(a))) / (b - a)); };
  return { c, lo, hi, closed, p, d };
}

const bisect = (f, a, b) => { let fa = f(a); for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (m === a || m === b) break; const fm = f(m); if (fm === 0) return m; if (fm > 0 === fa > 0) { a = m; fa = fm; } else b = m; } return (a + b) / 2; };
const STEPS = 256;

/** The parameters where the curve crosses the surface s, or runs along it for an instant. A surface the curve lies on gives none. */
function crossings(X, s, tol) {
  const h = (X.hi - X.lo) / STEPS, ts = Array.from({ length: STEPS + 1 }, (_, i) => X.lo + h * i), f = (t) => A.sval(s, X.p(t)), fs = ts.map(f), out = [];
  if (fs.every((v) => Math.abs(v) <= tol)) return out;
  const g = (t) => V.dot(A.normalAt(s, X.p(t)), X.d(t));
  for (let i = 0; i <= STEPS; i++) {
    if (fs[i] === 0) out.push(ts[i]);
    if (i < STEPS && fs[i] * fs[i + 1] < 0) { out.push(bisect(f, ts[i], ts[i + 1])); continue; }
    const j = i ? i - 1 : X.closed ? STEPS - 1 : -1, k = i < STEPS ? i + 1 : X.closed ? 1 : -1;
    if (j < 0 || k < 0 || fs[i] * fs[j] < 0 || fs[i] * fs[k] < 0 || Math.abs(fs[i]) > Math.abs(fs[j]) || Math.abs(fs[i]) > Math.abs(fs[k])) continue;
    const a = ts[i] - h, b = ts[i] + h;
    if (!X.closed && (a < X.lo || b > X.hi)) continue;
    if (!(g(a) * g(b) < 0)) continue;
    const m = bisect(g, a, b), fm = f(m);
    if (fm * fs[i] < 0) out.push(bisect(f, a, m), bisect(f, m, b)); else if (Math.abs(fm) <= 100 * tol) out.push(m);
  }
  return X.closed ? out.map((t) => t - (X.hi - X.lo) * Math.floor((t - X.lo) / (X.hi - X.lo))) : out;
}

/** The stretches [t0, t1] of the curve that lie on the side's face. `cuts`: places where the curve meets the other curves of the pair. */
function stretches(X, S, cuts, eps) {
  if (!S.tris) return [[X.lo, X.hi]];
  const at = [X.lo, ...cuts], near = 1e-10 * (X.hi - X.lo);
  for (const s of S.next) if (!A.sameSurface(s, S.surf, eps)) at.push(...crossings(X, s, eps));
  const ts = [...at.sort((a, b) => a - b), X.hi].filter((t, i, all) => !i || t - all[i - 1] > near), out = [];
  for (let i = 0; i + 1 < ts.length; i++) {
    const a = ts[i], b = ts[i + 1], n = 15;
    const seen = Array.from({ length: n }, (_, k) => { const t = a + (b - a) * (k + 0.5) / n; return { t, ...where(S, X.p(t), eps) }; });
    const sure = seen.filter((w) => w.sure), votes = seen.filter((w) => w.on !== null);
    const runs = sure.reduce((all, w) => { const l = all.at(-1); if (l && l.on === w.on) l.b = w.t; else all.push({ on: w.on, a: w.t, b: w.t }); return all; }, []);
    for (let k = 1; k < runs.length;) {   // a border inside the stretch
      const l = runs[k - 1], r = runs[k], t = l.on === r.on ? l.b : bisect((x) => (inMesh(S, X.p(x)) ? 1 : -1), l.b, r.a), { surf } = rimAt(S, X.p(t)).seg;
      // no surface here explains it: the triangles have the only word. Else its true place is an end of this stretch already (where
      // two faces join smoothly their triangles can part a little beside that place), and the longer run is right.
      if (l.on !== r.on && (!surf || A.sameSurface(surf, S.surf, eps))) { l.end = t; k++; continue; }
      runs.splice(k - 1, 2, { on: r.b - r.a > l.b - l.a ? r.on : l.on, a: l.a, b: r.b, ...(r.end ? { end: r.end } : {}) });
      k = Math.max(1, k - 1);
    }
    if (runs.length > 1) runs.forEach((w, k) => { if (w.on) out.push([k ? runs[k - 1].end : a, w.end ?? b]); });
    else if (runs.length ? runs[0].on : votes.length ? 2 * votes.filter((w) => w.on).length > votes.length : inMesh(S, X.p((a + b) / 2))) out.push([a, b]);
  }
  return out.reduce((all, [a, b]) => { const l = all.at(-1); if (l && a - l[1] <= near) l[1] = b; else all.push([a, b]); return all; }, []);
}

/** The range of an endless curve that can reach a bounded side. */
function reach(c, S) {
  if (c.kind === 'line') { const t = A.cparam(c, S.mid); return [t - S.size, t + S.size]; }
  const n = 2000, near = (t) => V.dist(A.cpoint(c, t), S.mid) <= S.size;
  let lo = null, hi = null;
  for (let i = 1; i < n; i++) { const t = c.lo + (c.hi - c.lo) * i / n; if (near(t)) { if (lo === null) lo = i; hi = i; } }
  if (lo === null) return null;
  const at = (i) => c.lo + (c.hi - c.lo) * Math.min(n - 0.5, Math.max(0.5, i)) / n;
  return [at(lo - 1), at(hi + 1)];
}

/** A side's surface as a patch for the marcher: the part its points, or for a plane with no border the other side's, reach. */
function patch(S, other) {
  const pts = (S.tris || other.tris).flat(), q = pts.map((p) => A.chart(S.surf, p));
  const range = (k) => { let a = Infinity, b = -Infinity; for (const x of q) { if (x[k] < a) a = x[k]; if (x[k] > b) b = x[k]; } const m = 0.05 * (b - a) + 1e-3 * (S.size || other.size); return [a - m, b + m]; };
  if (S.surf.kind === 'plane') return A.planePatch(S.surf, [...range(0), ...range(1)]).surface;
  // an angle: everything but the widest gap, or the whole turn
  const turn = (k) => {
    const v = [...new Set(q.map((x) => x[k]))].sort((a, b) => a - b);
    let gap = v[0] + TAU - v.at(-1), from = 0;
    for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] > gap) { gap = v[i] - v[i - 1]; from = i; }
    if (gap < 0.6) return [-Math.PI, Math.PI];
    const a = v[from], b = a + TAU - gap, m = Math.min(0.5, gap / 4);
    return [a - m, b + m];
  };
  const w = S.surf.kind === 'torus' ? turn(1) : range(1);
  if (S.surf.kind === 'cone') w[0] = Math.max(w[0], 1e-6 * w[1]);
  if (S.surf.kind === 'sphere') { w[0] = Math.max(w[0], -Math.PI / 2); w[1] = Math.min(w[1], Math.PI / 2); }
  return A.revPatch(S.surf, [...turn(0), ...w]).surface;
}
function marched(a, b) {
  const { curves, Wa, Wb } = SSI.intersect(patch(a, b), patch(b, a));
  return curves.map((c) => ({ ...A.bsplineCurve(SSI.fit(Wa, Wb, c.pts, { closed: c.closed, tol: 1e-6 }).curve), closed: c.closed }));
}

/** The piece t0…t1 of a curve that is no line or circle, as a smooth curve through its points that leaves both ends in the true direction. */
function fitted(X, t0, t1, s1, s2) {
  const w = t1 - t0;
  for (let n = 8; ; n *= 2) {
    const xs = Array.from({ length: n + 1 }, (_, i) => i / n);
    const c = F.interpolate(xs.map((x) => X.p(t0 + w * x)), 5, { params: xs, d0: V.mul(X.d(t0), w), d1: V.mul(X.d(t1), w) });
    let dev = 0;
    for (let i = 0; i < 3 * n; i++) { const p = C.point(c, (i + 0.5) / (3 * n)); dev = Math.max(dev, A.sdist(s1, p), A.sdist(s2, p)); }
    if (dev <= 1e-6) return c;
    if (n >= 256) { if (dev <= 1e-4) return c; no('hard'); }
  }
}

const r9 = (v) => +v.toFixed(9) + 0, p9 = (p) => p.map(r9), dir = (v) => v.map((x) => +x.toFixed(15) + 0);
function stored(X, t0, t1, whole, s1, s2) {
  const c = X.c, a = X.p(t0), b = X.p(t1);
  if (c.kind === 'line') return { kind: 'line', a: p9(a), b: p9(b) };
  if (c.kind === 'circle') return whole ? { kind: 'circle', c: p9(c.c), n: dir(A.cnormal(c)), r: r9(c.a) } : { kind: 'arc', c: p9(c.c), n: dir(A.cnormal(c)), a: p9(a), b: p9(b) };
  const q = c.kind === 'ellipse' ? A.toNurbs(c, t0, t1) : fitted(X, t0, t1, s1, s2);
  const cvs = q.cvs.map(p9);
  if (whole) cvs[cvs.length - 1] = [...cvs[0]];
  return { kind: 'nurbs', deg: q.deg, knots: [...q.knots], cvs, w: q.w ? [...q.w] : null, ...(whole ? { closed: true } : {}) };
}

export function meet(a, b) {
  if (!a.tris && !b.tris) no('planes');
  const small = [a, b].filter((s) => s.tris).sort((x, y) => x.size - y.size)[0], size = Math.max(a.size || 0, b.size || 0), eps = 1e-7 * size;
  const pair = a.surf.kind === 'torus' ? [b.surf, a.surf] : [a.surf, b.surf];
  let found;
  try { found = A.intersectSS(a.surf, b.surf, eps); } catch (e) {
    if (!(e instanceof A.Refuse)) throw e;
    if (e.why === 'tangent' || e.why === 'apex') no('touch');
    try { found = { curves: pair[0].kind === 'plane' && pair[1].kind === 'torus' ? ringCuts(...pair) : marched(a, b) }; } catch (x) { if (!(x instanceof A.Refuse) && !x.code) throw x; no(x.why === 'tangent' ? 'touch' : 'hard'); }
  }
  if (found.same) no('same');
  if (found.touch) no('touch');
  const out = [];
  for (const c of found.curves) {
    const closed = c.closed ?? !!A.period(c), span = c.kind === 'bspline' ? C.domain(c.curve) : closed ? [0, TAU] : reach(c, small);
    if (!span) continue;
    const X = tracer(c, ...span, closed, a.surf, b.surf), cuts = [];
    for (const d of found.curves) {   // two pipes of one size: the two halves cross each other
      if (d === c || c.kind === 'bspline' || c.kind === 'ring') continue;
      try { for (const q of A.intersectCC(c, d, eps).pts || []) cuts.push(closed ? q.t1 - TAU * Math.floor(q.t1 / TAU) : q.t1); } catch (e) { if (!(e instanceof A.Refuse)) throw e; }
    }
    const one = stretches(X, a, cuts, eps), two = stretches(X, b, cuts, eps);
    let both = one.flatMap(([p, q]) => two.map(([r, s]) => [Math.max(p, r), Math.min(q, s)])).filter(([p, q]) => q > p).sort((p, q) => p[0] - q[0]);
    const turn = X.hi - X.lo, tiny = 1e-10 * turn;
    if (closed && both.length > 1 && both[0][0] - X.lo <= tiny && X.hi - both.at(-1)[1] <= tiny) { const l = both.pop(); both[0] = [l[0], both[0][1] + turn]; }
    for (const [p, q] of both) {
      const whole = closed && q - p >= turn - tiny, n = 16, pts = Array.from({ length: n + 1 }, (_, i) => X.p(p + (q - p) * i / n));
      if (pts.reduce((s, x, i) => (i ? s + V.dist(x, pts[i - 1]) : 0), 0) <= 1e-5 * size) continue;
      const at = whole ? V.mul(pts.slice(1).reduce((s, x) => V.add(s, x), [0, 0, 0]), 1 / n) : pts[n / 2];
      out.push({ curve: stored(X, p, q, whole, a.surf, b.surf), at: at.map((v) => +v.toFixed(6) + 0) });
    }
  }
  return out.length ? out : no('apart');
}
