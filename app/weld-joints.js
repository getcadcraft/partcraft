/* SPDX-License-Identifier: Apache-2.0 */
/**
 * weld-joints.js — the joints between the bodies of a part and the weld beads on them (DOM-free). krn-build.js runs it for
 * the Weld feature; bodies.js keeps the feature's fields.
 *
 * A body here: { id, tris: [[p, p, p]] (all its triangles), faces: [{ name, n (out of the solid), o, tris, edges: [[a, b]]
 * (its straight edges), flat: true }] }. Only flat faces take part, and only straight joints.
 *
 *   fillet  two flat faces at an angle: the line their planes share, where both faces reach it (within the largest gap),
 *           on the side outside both. Section: a triangle, `leg` along each face (plus the gap measured on that face).
 *   edge    two flat faces in one plane whose straight edges meet (within the largest gap). Section: a rounded cap, `width`
 *           wide (plus the gap) and `height` high, on the plane.
 * A stretch of a joint where any body fills part of the section is left out.
 */
import { prism } from './krn-tools.js';

export const WELD_MAX_JOINTS = 200;
export const WELD_MAX_BEADS = 500;
export const WELD_MAX_FACES = 1500;      // flat faces looked at per body
export const WELD_MAX_BODIES = 100;
/** Face angles a fillet is made for: between the two outward normals, in degrees. */
const MIN_TURN = 25, MAX_TURN = 155;
const TOL = 1e-3;        // mm: what counts as touching
const EPS = 4e-3;        // mm: how far inside a face its cover is asked
const SHORT = 0.05;      // mm: a stretch shorter than this is no joint

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => mul(a, 1 / len(a));

// ---------------------------------------------------------------- intervals
/** Sorted, merged. */
function union(list) {
  const s = list.filter((x) => x[1] > x[0]).sort((a, b) => a[0] - b[0]), out = [];
  for (const [a, b] of s) { const last = out[out.length - 1]; if (last && a <= last[1] + TOL) last[1] = Math.max(last[1], b); else out.push([a, b]); }
  return out;
}
function intersect(A, B) {
  const out = [];
  for (const a of A) for (const b of B) { const lo = Math.max(a[0], b[0]), hi = Math.min(a[1], b[1]); if (hi - lo > SHORT) out.push([lo, hi]); }
  return union(out);
}
function minus(A, B) {
  let out = A;
  for (const [c, d] of B) out = out.flatMap(([a, b]) => (d <= a || c >= b ? [[a, b]] : [[a, Math.min(b, c)], [Math.max(a, d), b]].filter((x) => x[1] - x[0] > SHORT)));
  return out;
}

// ---------------------------------------------------------------- faces and bodies along a line
/** Where the line q + t·e (in the face's plane) runs over the face. */
function cover(face, q, e) {
  const side = cross(face.n, e), got = [];
  for (const tri of face.tris) {
    const xy = tri.map((p) => { const d = sub(p, q); return [dot(d, e), dot(d, side)]; });
    if (xy.every((p) => p[1] > 0) || xy.every((p) => p[1] < 0)) continue;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 3; i++) {
      const a = xy[i], b = xy[(i + 1) % 3];
      if ((a[1] > 0 && b[1] > 0) || (a[1] < 0 && b[1] < 0)) continue;
      for (const x of a[1] === b[1] ? [a[0], b[0]] : [a[0] + (b[0] - a[0]) * a[1] / (a[1] - b[1])]) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
    }
    if (hi > lo) got.push([lo, hi]);
  }
  return union(got);
}
/** Ray (p, d) against a triangle: the distance along the ray, or null. */
function hit(p, d, [a, b, c]) {
  const e1 = sub(b, a), e2 = sub(c, a), pv = cross(d, e2), det = dot(e1, pv);
  if (Math.abs(det) < 1e-12) return null;
  const tv = sub(p, a), u = dot(tv, pv) / det;
  if (u < -1e-9 || u > 1 + 1e-9) return null;
  const qv = cross(tv, e1), v = dot(d, qv) / det;
  if (v < -1e-9 || u + v > 1 + 1e-9) return null;
  return dot(e2, qv) / det;
}
const SKEW = norm([0.5377, 0.6213, 0.5693]);   // a ray that does not run along a face of an ordinary part
function inside(body, p) {
  const ts = [];
  for (const t of body.tris) { const s = hit(p, SKEW, t); if (s !== null && s > 0) ts.push(s); }
  ts.sort((a, b) => a - b);
  return ts.filter((s, i) => !i || s - ts[i - 1] > 1e-7).length % 2 === 1;
}
/** Where the line q + t·e, t in [lo, hi], is inside the body. */
function within(body, q, e, lo, hi) {
  const [mn, mx] = body.box || (body.box = boxOf(body.tris.flat()));
  let a = lo, b = hi;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(e[k]) < 1e-12) { if (q[k] < mn[k] || q[k] > mx[k]) return []; continue; }
    const x = (mn[k] - q[k]) / e[k], y = (mx[k] - q[k]) / e[k];
    a = Math.max(a, Math.min(x, y)); b = Math.min(b, Math.max(x, y));
  }
  if (!(b > a)) return [];
  const cuts = [a, b];
  for (const t of body.tris) { const s = hit(q, e, t); if (s !== null && s > a && s < b) cuts.push(s); }
  cuts.sort((x, y) => x - y);
  const out = [];
  for (let i = 1; i < cuts.length; i++) {
    if (cuts[i] - cuts[i - 1] <= 1e-7) continue;
    if (inside(body, add(q, mul(e, (cuts[i] + cuts[i - 1]) / 2)))) out.push([cuts[i - 1], cuts[i]]);
  }
  return union(out);
}
function boxOf(points) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let k = 0; k < 3; k++) { if (p[k] < mn[k]) mn[k] = p[k]; if (p[k] > mx[k]) mx[k] = p[k]; }
  return [mn, mx];
}
const near = (A, B, pad) => { for (let k = 0; k < 3; k++) if (A[0][k] > B[1][k] + pad || B[0][k] > A[1][k] + pad) return false; return true; };

/** The straight edges of a face that run along e: how far each lies from q towards `dir`. */
function offsets(face, q, e, dir) {
  const out = [];
  for (const [a, b] of face.edges) if (len(cross(sub(b, a), e)) <= 1e-6 * len(sub(b, a))) out.push(dot(sub(a, q), dir));
  return out;
}
/** How far from the line (towards dir) the face starts, at most `gap`, and where along the line it is there: { d, I } or null. */
function reach(face, q, e, dir, gap) {
  const cand = [0, ...offsets(face, q, e, dir).filter((s) => s > -TOL && s <= gap + TOL).map((s) => Math.max(0, s))].sort((a, b) => a - b);
  for (let i = 0; i < cand.length; i++) {
    if (i && cand[i] - cand[i - 1] < TOL) continue;
    const I = cover(face, add(q, mul(dir, cand[i] + EPS)), e);
    if (I.length) return { d: cand[i] < TOL ? 0 : cand[i], I };
  }
  return null;
}
/** Stretch ends worked out from triangles are moved onto the corner of a face they stand for. */
function snap(t, marks) { let best = t, bd = 2e-3; for (const m of marks) { const d = Math.abs(m - t); if (d < bd) { bd = d; best = m; } } return best; }
const marksOf = (faces, q, e) => faces.flatMap((f) => f.edges.flat()).map((p) => dot(sub(p, q), e));

// ---------------------------------------------------------------- joints
/** The point of the line two planes share that is nearest the origin, and its direction. */
function planesLine(Fa, Fb) {
  const c = dot(Fa.n, Fb.n), ha = dot(Fa.n, Fa.o), hb = dot(Fb.n, Fb.o), k = 1 - c * c;
  return { q: add(mul(Fa.n, (ha - c * hb) / k), mul(Fb.n, (hb - c * ha) / k)), e: norm(cross(Fa.n, Fb.n)) };
}
/** One direction of a line for both ways round it: the first component that is not zero is positive. */
const forward = (e) => ((Math.abs(e[0]) > 1e-9 ? e[0] : Math.abs(e[1]) > 1e-9 ? e[1] : e[2]) < 0 ? mul(e, -1) : e);

function filletStretches(Fa, Fb, gap, bodies, leg) {
  const line = planesLine(Fa, Fb), e = forward(line.e), q = line.q, c = dot(Fa.n, Fb.n);
  const u = norm(sub(Fb.n, mul(Fa.n, c))), v = norm(sub(Fa.n, mul(Fb.n, c)));
  const A = reach(Fa, q, e, u, gap);
  if (!A) return [];
  const B = reach(Fb, q, e, v, gap);
  if (!B || Math.hypot(A.d, B.d) > gap + TOL) return [];
  let I = intersect(A.I, B.I);
  if (!I.length) return [];
  const legU = leg + A.d, legV = leg + B.d;
  for (const [a, b] of [[0.031, 0.029], [0.9, 0.047], [0.051, 0.9], [0.33, 0.31], [0.52, 0.43]]) {
    const p = add(q, add(mul(u, a * legU), mul(v, b * legV)));
    for (const body of bodies) if (I.length) I = minus(I, within(body, p, e, I[0][0] - 1, I[I.length - 1][1] + 1));
  }
  const marks = marksOf([Fa, Fb, ...bodies.flatMap((x) => x.faces)], q, e);
  return I.map(([a, b]) => ({ kind: 'fillet', q, e, t0: snap(a, marks), t1: snap(b, marks), u, v, du: A.d, dv: B.d }));
}

function edgeStretches(Fa, Fb, gap, bodies, width, height) {
  const out = [], n = Fa.n;
  for (const [a0, a1] of Fa.edges) {
    const la = len(sub(a1, a0));
    if (!(la > SHORT)) continue;
    const e = forward(norm(sub(a1, a0)));
    for (const [b0, b1] of Fb.edges) {
      const lb = len(sub(b1, b0));
      if (!(lb > SHORT) || len(cross(sub(b1, b0), e)) > 1e-6 * lb) continue;
      let m = sub(b0, a0);
      m = sub(m, mul(e, dot(m, e)));
      m = sub(m, mul(n, dot(m, n)));
      const d = len(m);
      if (d > gap + TOL) continue;
      const span = (p0, p1) => { const x = dot(sub(p0, a0), e), y = dot(sub(p1, a0), e); return [[Math.min(x, y), Math.max(x, y)]]; };
      let I = intersect(span(a0, a1), span(b0, b1));
      if (!I.length) continue;
      // A on the -m side of its edge, B on the +m side of its own: the edges then face each other
      const over = (F, p, dir) => intersect(cover(F, add(p, mul(dir, EPS)), e), I);
      const pb = add(a0, mul(m, 1));
      let way = null;
      for (const s of d > TOL ? [mul(m, 1 / d)] : [norm(cross(n, e)), mul(norm(cross(n, e)), -1)]) {
        const A = over(Fa, a0, mul(s, -1));
        if (!A.length || over(Fa, a0, s).length) continue;
        const B = over(Fb, pb, s);
        if (!B.length || over(Fb, pb, mul(s, -1)).length) continue;
        way = s; I = intersect(A, B);
        break;
      }
      if (!way || !I.length) continue;
      const g = d > TOL ? d : 0, q = add(a0, mul(way, g / 2)), W = width + g;
      for (const [x, y] of [[0.41, 0.06], [-0.41, 0.06], [0.013, 0.52], [0.13, 0.31]]) {
        const p = add(q, add(mul(way, x * W), mul(n, y * height)));
        for (const body of bodies) if (I.length) I = minus(I, within(body, p, e, I[0][0] - 1, I[I.length - 1][1] + 1));
      }
      for (const [s, t] of I) out.push({ kind: 'edge', q, e, t0: s, t1: t, n, m: way, gap: g });
    }
  }
  return out;
}

/** What two stretches share: the same section on the same line. → the other's t range on this one's line, or null. */
function sameLine(x, y) {
  if (x.kind !== y.kind || len(cross(x.e, y.e)) > 1e-6) return null;
  const d = sub(y.q, x.q), off = sub(d, mul(x.e, dot(d, x.e)));
  if (len(off) > 2e-3) return null;
  if (x.kind === 'fillet') { const has = (w) => len(sub(w, y.u)) < 1e-4 || len(sub(w, y.v)) < 1e-4; if (!has(x.u) || !has(x.v)) return null; } else if (len(sub(x.n, y.n)) > 1e-4) return null;
  const k = dot(d, x.e), s = dot(y.e, x.e) < 0 ? -1 : 1;
  return [k + s * (s < 0 ? y.t1 : y.t0), k + s * (s < 0 ? y.t0 : y.t1)];
}

/** The stable name of the joint between two faces of two bodies (it outlives a change of size). */
export const jointKey = (kind, a, fa, b, fb) => `${kind}|${a}|${fa}|${b}|${fb}`;

/**
 * Every straight joint between the bodies → { joints: [{ key, kind, bodies: [a, b], stretches, length }], capped }.
 * `covers`: the bodies that can stand in a joint's way (default: the same ones). `gap`: the largest gap a bead may bridge.
 */
export function findJoints(bodies, { gap = 0.5, leg = 4, width = 6, height = 2, covers = bodies } = {}) {
  const joints = [], done = [], byKey = new Map();
  let capped = false;
  const boxes = new Map();
  const faceBox = (F) => { let b = boxes.get(F); if (!b) boxes.set(F, b = boxOf(F.tris.flat())); return b; };
  const flats = bodies.map((b) => { const f = b.faces.filter((x) => x.flat && x.tris.length); if (f.length > WELD_MAX_FACES) capped = true; return f.slice(0, WELD_MAX_FACES); });
  const lo = Math.cos(MIN_TURN * Math.PI / 180), hi = Math.cos(MAX_TURN * Math.PI / 180);
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      for (const Fa of flats[i]) {
        for (const Fb of flats[j]) {
          if (!near(faceBox(Fa), faceBox(Fb), gap + 2 * TOL)) continue;
          const c = dot(Fa.n, Fb.n);
          let found = [];
          if (c <= lo && c >= hi) found = filletStretches(Fa, Fb, gap, covers, leg);
          else if (c > 1 - 1e-9 && Math.abs(dot(Fa.n, sub(Fb.o, Fa.o))) <= 0.01) found = edgeStretches(Fa, Fb, gap, covers, width, height);
          if (!found.length) continue;
          const key = jointKey(found[0].kind, bodies[i].id, Fa.name, bodies[j].id, Fb.name);
          for (const s of found) {
            let I = [[s.t0, s.t1]];
            for (const o of done) { const r = sameLine(s, o); if (r) I = minus(I, [r]); }
            for (const [t0, t1] of I) {
              let J = byKey.get(key);
              if (!J) {
                if (joints.length >= WELD_MAX_JOINTS) { capped = true; continue; }
                J = { key, kind: s.kind, bodies: [bodies[i].id, bodies[j].id], faces: [Fa.name, Fb.name], stretches: [], length: 0 };
                byKey.set(key, J); joints.push(J);
              }
              const x = { ...s, t0, t1 };
              J.stretches.push(x); J.length += t1 - t0; done.push(x);
            }
          }
        }
      }
    }
  }
  return { joints, capped };
}

/** Tacks of `size` at `pitch` spread evenly over a stretch of length L: [[from, to]]. */
export function tackSpans(L, size, pitch, most = WELD_MAX_BEADS) {
  if (!(L > size + TOL)) return [[0, L]];
  const step = Math.max(pitch, size), n = Math.min(most, Math.floor((L - size) / step + 1e-9) + 1), lead = (L - ((n - 1) * step + size)) / 2;
  return Array.from({ length: n }, (_, k) => [lead + k * step, lead + k * step + size]);
}

/**
 * Intermittent welds along one stretch (t0 to t1 on the joint's line): welds of `length` start at origin + shift, + pitch, …,
 * measured from the JOINT's start (`origin`, default this stretch's start), so a joint broken by something in the way keeps its
 * rhythm. Each is clipped to the stretch and dropped when less than SHORT is left. → [[from, to]] in mm from t0 (as beadTopo
 * takes them). A joint (origin to `end`) no longer than one weld gets one weld over its whole length.
 */
export function stitchSpans(t0, t1, length, pitch, shift = 0, origin = t0, end = t1, most = WELD_MAX_BEADS) {
  if (!(t1 - t0 > SHORT)) return [];
  if (end - origin <= length + TOL) return [[0, t1 - t0]];
  const step = Math.max(pitch, length), out = [];
  for (let k = 0; out.length < most; k++) {
    const a = origin + shift + k * step;
    if (a >= t1 - SHORT) break;
    const lo = Math.max(a, t0), hi = Math.min(a + length, t1);
    if (hi - lo > SHORT) out.push([lo - t0, hi - t0]);
  }
  return out;
}

/** Where a joint runs along its own line: [first, last] of its stretches. */
const jointRange = (J) => [Math.min(...J.stretches.map((s) => s.t0)), Math.max(...J.stretches.map((s) => s.t1))];

/**
 * The two sides of a plate: pairs of fillet joints that join the same two bodies, run parallel, overlap along their direction,
 * and lie on the two parallel, opposite faces of ONE of the bodies (its two sides, between them inside that body).
 * `bodies`: as given to findJoints. → Map jointKey → { origin, side } where origin is where the welds start (in that joint's own
 * t) and side is 0 for the earlier joint of a pair, 1 for the later (it takes the stagger). A joint with no partner is absent.
 */
export function pairSides(joints, bodies) {
  const out = new Map(), taken = new Set(), byId = new Map(bodies.map((b) => [b.id, b]));
  const fil = joints.filter((J) => J.kind === 'fillet' && J.faces && J.stretches.length);
  for (let i = 0; i < fil.length; i++) {
    const A = fil[i];
    if (taken.has(A.key)) continue;
    const sa = A.stretches[0], ra = jointRange(A);
    for (let j = i + 1; j < fil.length; j++) {
      const B = fil[j];
      if (taken.has(B.key) || B.bodies[0] !== A.bodies[0] || B.bodies[1] !== A.bodies[1]) continue;
      const sb = B.stretches[0];
      if (len(cross(sa.e, sb.e)) > 1e-6 || dot(sa.e, sb.e) < 0) continue;
      const d = sub(sb.q, sa.q), k = dot(d, sa.e), rb = jointRange(B), lo = Math.max(ra[0], k + rb[0]), hi = Math.min(ra[1], k + rb[1]);
      if (!(hi - lo > SHORT)) continue;
      const off = sub(d, mul(sa.e, k));   // from A's line to B's, across
      let sides = false;
      for (let w = 0; w < 2 && !sides; w++) {
        const body = byId.get(A.bodies[w]);
        const FA = body?.faces.find((f) => f.name === A.faces[w]), FB = body?.faces.find((f) => f.name === B.faces[w]);
        if (!FA || !FB || dot(FA.n, FB.n) > -1 + 1e-6) continue;
        const slab = dot(FA.n, sub(FA.o, FB.o));
        if (!(slab > TOL)) continue;
        const mid = add(add(sa.q, mul(sa.e, (lo + hi) / 2)), mul(off, 0.5));
        const [mn, mx] = body.box || (body.box = boxOf(body.tris.flat()));
        const th = Math.max(...[0, 1, 2].map((c) => Math.abs(FA.n[c]) * (mx[c] - mn[c])));
        const g = norm(cross(FA.n, sa.e));
        if (slab > th + 2e-3 || !(inside(body, add(mid, mul(g, 0.05))) || inside(body, sub(mid, mul(g, 0.05))))) continue;
        sides = true;
      }
      if (!sides) continue;
      const x0 = Math.min(ra[0], k + rb[0]);
      out.set(A.key, { origin: x0, side: 0 });
      out.set(B.key, { origin: x0 - k, side: 1 });
      taken.add(A.key); taken.add(B.key);
      break;
    }
  }
  return out;
}

/** The exact solid of one bead: stretch s from `from` to `to` (mm along it), as plain topology. name(kind, i) names its faces. */
export function beadTopo(s, from, to, { leg, width, height }, name) {
  const at = (t) => add(s.q, mul(s.e, s.t0 + t)), L = to - from;
  const line = (a, b, i) => ({ type: 'line', a, b, i });
  let frame, segs;
  if (s.kind === 'fillet') {
    const x = s.u;
    let n = s.e, o = at(from), y = cross(n, x);
    if (dot(s.v, y) < 0) { n = mul(n, -1); o = at(to); y = cross(n, x); }
    frame = { o, x, y, n };
    const A = leg + s.du, B = leg + s.dv, P = [[0, 0], [A, 0], [B * dot(s.v, x), B * dot(s.v, y)]];
    segs = P.map((p, i) => line(p, P[(i + 1) % 3], i));
  } else {
    const n = s.e, y = s.n, x = cross(y, n);
    frame = { o: at(from), x, y, n };
    const h = Math.min(height, (width + s.gap) / 2), a = (width + s.gap) / 2, cy = (h * h - a * a) / (2 * h);
    segs = [line([-a, 0], [a, 0], 0), { type: 'arc', a: [a, 0], b: [-a, 0], c: [0, cy], r: h - cy, mid: [0, h], i: 1 }];
  }
  return prism({ outer: { segs }, holes: [] }, frame, 0, L, (kind, sg) => name(kind, sg ? sg.i : null));
}
