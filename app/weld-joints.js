/* SPDX-License-Identifier: Apache-2.0 */
/**
 * weld-joints.js — the joints between the bodies of a part and the weld beads on them (DOM-free). krn-build.js runs it for
 * the Weld feature; bodies.js keeps the feature's fields.
 *
 * A body here: { id, tris: [[p, p, p]] (all its triangles), faces: [{ name, n (out of the solid), o, tris, edges: [[a, b]]
 * (its straight edges), flat: true, or round: a cylinder (see `roundLap`) }] }. Only flat faces take part in fillet and edge
 * joints and only those joints are straight; round faces are looked at for the laps of a seam weld alone.
 *
 *   fillet  two flat faces at an angle: the line their planes share, where both faces reach it (within the largest gap),
 *           on the side outside both. Section: a triangle, `leg` along each face (plus the gap measured on that face).
 *   edge    two flat faces in one plane whose straight edges meet (within the largest gap). Section: a rounded cap, `width`
 *           wide (plus the gap) and `height` high, on the plane.
 *   lap     (only when asked, `laps`) two flat faces of two bodies lying on each other, facing opposite ways: each straight edge of
 *           either face, where it lies on the other one. Spot welds go in a row `inset` in from it, through both bodies; a seam
 *           weld is a strip along it, `inset` in (seamSpans, seamTopo).
 *   flare   (only when asked, `flares`) the groove beside a round face: a convex cylinder lying along a flat face of another body
 *           (flare bevel), or two convex cylinders side by side (flare V). Two joints, one on each side of the touching line.
 *           Section: from the touching line out to a flat face `fill` from it, bounded by the arcs (and the plate): flareTopo.
 * A stretch of a fillet, edge or flare joint where any body fills part of the section is left out.
 */
// the exact kernel's prism writer is handed in by krn-tools.js: the mesh kernel reads this file too (weld-mesh.js, weld-path.js), and with
// Exact Solids off nothing of the exact engines is fetched
let prism = null;
export const useShapes = (writer) => { prism = writer; };
import { sheetContact, shapedTopo } from './weld-sheets.js';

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

/** The point p moved along the plane's normal onto a face's plane. */
const onto = (F, p) => sub(p, mul(F.n, dot(F.n, sub(p, F.o))));

/** The overlap of two faces lying on each other (facing opposite ways, `d` apart): every edge of either, where it lies on both. */
function lapStretches(Fa, Fb, d) {
  const out = [];
  for (const [F, G] of [[Fa, Fb], [Fb, Fa]]) {
    for (const [a0, a1] of F.edges) {
      const la = len(sub(a1, a0));
      if (!(la > SHORT)) continue;
      const e = forward(norm(sub(a1, a0))), x = dot(sub(a1, a0), e), span = [[Math.min(0, x), Math.max(0, x)]];
      const side = norm(cross(F.n, e));
      for (const inward of [side, mul(side, -1)]) {
        const p = add(a0, mul(inward, EPS));
        let I = intersect(span, cover(F, p, e));
        if (!I.length) continue;
        I = intersect(I, cover(G, onto(G, p), e));
        for (const [t0, t1] of I) out.push({ kind: 'lap', q: onto(Fa, a0), e, t0, t1, n: Fa.n, inward, gap: Math.max(0, d), Fa, Fb });
        break;
      }
    }
  }
  return out;
}
/** A direction as part of a joint's name. */
const dirWord = (v) => v.map((x) => Math.round(x * 1000) / 1000 || 0).join(',');

/** What two stretches share: the same section on the same line. → the other's t range on this one's line, or null. */
function sameLine(x, y) {
  if (x.kind !== y.kind || len(cross(x.e, y.e)) > 1e-6) return null;
  const d = sub(y.q, x.q), off = sub(d, mul(x.e, dot(d, x.e)));
  if (len(off) > 2e-3) return null;
  if (x.kind === 'lap') { if (len(sub(x.n, y.n)) > 1e-4 || len(sub(x.inward, y.inward)) > 1e-4) return null; } else if (x.kind === 'fillet') { const has = (w) => len(sub(w, y.u)) < 1e-4 || len(sub(w, y.v)) < 1e-4; if (!has(x.u) || !has(x.v)) return null; } else if (len(sub(x.n, y.n)) > 1e-4) return null;
  const k = dot(d, x.e), s = dot(y.e, x.e) < 0 ? -1 : 1;
  return [k + s * (s < 0 ? y.t1 : y.t0), k + s * (s < 0 ? y.t0 : y.t1)];
}

/** The stable name of the joint between two faces of two bodies (it outlives a change of size). */
export const jointKey = (kind, a, fa, b, fb) => `${kind}|${a}|${fa}|${b}|${fb}`;

/**
 * Every straight joint between the bodies → { joints: [{ key, kind, bodies: [a, b], stretches, length }], capped }.
 * `covers`: the bodies that can stand in a joint's way (default: the same ones). `gap`: the largest gap a bead may bridge.
 */
export function findJoints(bodies, { gap = 0.5, leg = 4, width = 6, height = 2, covers = bodies, laps = false, round = false, flares = false, fill = 6 } = {}) {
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
          else if (laps && c < -1 + 1e-9) { const d = dot(Fa.n, sub(Fb.o, Fa.o)); if (d >= -0.01 && d <= gap + TOL) found = lapStretches(Fa, Fb, d); }
          if (!found.length) continue;
          const pairKey = jointKey(found[0].kind, bodies[i].id, Fa.name, bodies[j].id, Fb.name);
          for (const s of found) {
            const key = s.kind === 'lap' ? `${pairKey}|${dirWord(s.inward)}` : pairKey;   // each edge of a lap is ticked by itself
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
  if (laps && round) {
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        for (const Fa of bodies[i].faces) {
          if (!Fa.round?.plain) continue;
          for (const Fb of bodies[j].faces) {
            if (!Fb.round?.plain || !near(faceBox(Fa), faceBox(Fb), gap + 2 * TOL)) continue;
            for (const x of roundLap(Fa, Fb, gap)) {
              if (joints.length >= WELD_MAX_JOINTS) { capped = true; continue; }
              const inner = Fa.round.out ? i : j, outer = inner === i ? j : i;
              joints.push({ key: `${jointKey('lap', bodies[i].id, Fa.name, bodies[j].id, Fb.name)}|${x.edge}`, kind: 'lap', round: true, bodies: [bodies[i].id, bodies[j].id], faces: [Fa.name, Fb.name],
                stretches: [{ ...x.stretch, round: { ...x.stretch.round, inner: bodies[inner].id, outer: bodies[outer].id } }], length: x.stretch.t1 - x.stretch.t0 });
            }
          }
        }
      }
    }
  }
  if (flares) {
    for (const J of flareJoints(bodies, flats, { gap, fill, covers })) {
      if (joints.length >= WELD_MAX_JOINTS) { capped = true; break; }
      joints.push(J);
    }
  }
  return { joints, capped };
}

// ---------------------------------------------------------------- flare grooves beside round faces
export const WELD_FLARE_MIN = 0.5;   // mm: the narrowest fill, and the smallest radius a groove is made beside

/** The convex round faces of a body, the faces of one cylinder together: [{ o, d, r, name, tris }]. */
function roundBars(body) {
  const out = [];
  for (const F of body.faces) {
    const R = F.round;
    if (!R || !R.out || !(R.r >= WELD_FLARE_MIN - TOL) || !F.tris.length) continue;
    const d = forward(norm(R.d)), o = sub(R.o, mul(d, dot(R.o, d)));
    let bar = out.find((x) => Math.abs(x.r - R.r) <= TOL && len(cross(x.d, d)) <= 1e-6 && len(sub(x.o, o)) <= TOL);
    if (!bar) out.push(bar = { o, d, r: R.r, name: F.name, tris: [] });
    bar.tris.push(...F.tris);
    if (F.name < bar.name) bar.name = F.name;
  }
  return out;
}
/** How far the faces run along e, as intervals of t measured from `from`. */
const runOf = (bar, from, e) => union(bar.tris.map((t) => { const x = t.map((p) => dot(sub(p, from), e)); return [Math.min(...x), Math.max(...x)]; }));
/** Is the round face there, going `dir` out from the point `c` of its axis? (A rounded corner is only part of a cylinder.) */
const reaches = (bar, c, dir) => bar.tris.some((t) => { const s = hit(c, dir, t); return s !== null && s > 0.9 * bar.r && s < 1.01 * bar.r; });
/** Is it there all the way from the touching line (direction `down`) round towards `side`, as far as the fill goes? */
function arcThere(bar, c, down, side, W) {
  const a = Math.asin(Math.min(1, W / bar.r));
  return [0.08, 0.5, 0.92].every((k) => reaches(bar, c, add(mul(down, Math.cos(k * a)), mul(side, Math.sin(k * a)))));
}
/** Stretches with the parts left out where a body stands in the groove. `point(x, y)`: a place in the section. */
function clearGroove(I, e, points, bodies) {
  for (const p of points) for (const body of bodies) if (I.length) I = minus(I, within(body, p, e, I[0][0] - 1, I[I.length - 1][1] + 1));
  return I;
}
const PROBES = [0.45, 0.7, 0.93];

function flareJoints(bodies, flats, { gap, fill, covers }) {
  const joints = [], bars = bodies.map(roundBars);
  const make = (kind, key, ids, names, stretches) => joints.push({ key, kind, pair: key.slice(0, key.lastIndexOf('|')), bodies: ids, faces: names, stretches, length: stretches.reduce((n, x) => n + x.t1 - x.t0, 0) });
  // a round bar on a flat face: the flare bevel grooves
  for (let i = 0; i < bodies.length; i++) {
    for (const bar of bars[i]) {
      for (let j = 0; j < bodies.length; j++) {
        if (i === j) continue;
        for (const F of flats[j]) {
          const n = F.n;
          if (Math.abs(dot(bar.d, n)) > Math.sin(0.01 * Math.PI / 180)) continue;
          const h = dot(n, sub(bar.o, F.o));
          if (h < bar.r - TOL || h > bar.r + gap + TOL) continue;
          const e = bar.d, q = sub(bar.o, mul(n, h)), g = h - bar.r > TOL ? h - bar.r : 0;
          const run = runOf(bar, bar.o, e), W = Math.max(WELD_FLARE_MIN, Math.min(fill, bar.r));
          const top = g + bar.r - Math.sqrt(bar.r * bar.r - W * W);
          for (const side of [norm(cross(n, e)), norm(cross(e, n))]) {
            let I = intersect(run, cover(F, add(q, mul(side, EPS)), e));
            I = I.filter(([a, b]) => arcThere(bar, add(bar.o, mul(e, (a + b) / 2)), mul(n, -1), side, W));
            const points = PROBES.flatMap((k) => {
              const x = k * W, y = g + bar.r - Math.sqrt(bar.r * bar.r - x * x);
              return [0.15, 0.55, 0.9].map((v) => add(q, add(mul(side, x), mul(n, v * Math.max(y, 0.01)))));
            });
            I = clearGroove(I, e, points, covers);
            if (!I.length) continue;
            const key = `${jointKey('flarebevel', bodies[i].id, bar.name, bodies[j].id, F.name)}|${dirWord(side)}`;
            make('flarebevel', key, [bodies[i].id, bodies[j].id], [bar.name, F.name], I.map(([a, b]) => ({ kind: 'flarebevel', q, e, t0: a, t1: b, n, side, r: bar.r, gap: g, fill: W, cut: fill > bar.r + TOL, top })));
          }
        }
      }
    }
  }
  // two round bars side by side: the flare V grooves
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      for (const A of bars[i]) {
        for (const B of bars[j]) {
          if (len(cross(A.d, B.d)) > Math.sin(0.01 * Math.PI / 180)) continue;
          const e = A.d;
          let w = sub(B.o, A.o);
          w = sub(w, mul(e, dot(w, e)));
          const D = len(w);
          if (D < A.r + B.r - TOL || D > A.r + B.r + gap + TOL) continue;
          const u = mul(w, 1 / D), g = D - A.r - B.r > TOL ? D - A.r - B.r : 0, q = add(A.o, mul(u, A.r + g / 2));
          const small = Math.min(A.r, B.r), W = Math.max(WELD_FLARE_MIN, Math.min(fill, small));
          const run = intersect(runOf(A, A.o, e), runOf(B, A.o, e)), shift = dot(sub(B.o, A.o), e);
          for (const side of [norm(cross(e, u)), norm(cross(u, e))]) {
            const I0 = run.filter(([a, b]) => arcThere(A, add(A.o, mul(e, (a + b) / 2)), u, side, W) && arcThere(B, add(B.o, mul(e, (a + b) / 2 - shift)), mul(u, -1), side, W));
            const points = PROBES.flatMap((k) => {
              const y = k * W, xa = -(A.r + g / 2) + Math.sqrt(A.r * A.r - y * y), xb = B.r + g / 2 - Math.sqrt(B.r * B.r - y * y);
              return [0.1, 0.5, 0.9].map((v) => add(q, add(mul(u, xa + v * (xb - xa)), mul(side, y))));
            });
            const I = clearGroove(I0, e, points, covers);
            if (!I.length) continue;
            const key = `${jointKey('flarev', bodies[i].id, A.name, bodies[j].id, B.name)}|${dirWord(side)}`;
            make('flarev', key, [bodies[i].id, bodies[j].id], [A.name, B.name], I.map(([a, b]) => ({ kind: 'flarev', q, e, t0: a, t1: b, u, side, r1: A.r, r2: B.r, gap: g, fill: W, cut: fill > small + TOL })));
          }
        }
      }
    }
  }
  return joints;
}

/**
 * The exact solid of one flare groove weld: stretch s from `from` to `to`. The curved sides are true arcs.
 * Bevel: the plate from the touching line out to the fill, up the flat face to the bar, back down round the bar.
 * V: round each bar from the touching line (or its lowest points across a gap) out to the flat face at the fill.
 */
export function flareTopo(s, from, to, name) {
  const W = s.fill, g = s.gap, line = (a, b, i) => ({ type: 'line', a, b, i });
  const half = (r) => Math.asin(Math.min(1, W / r)) / 2;
  let x, y, segs;
  if (s.kind === 'flarebevel') {
    x = s.side; y = s.n;
    const r = s.r, top = g + r - Math.sqrt(r * r - W * W), h = half(r);
    segs = [line([0, 0], [W, 0], 0), line([W, 0], [W, top], 1),
      { type: 'arc', a: [W, top], b: [0, g], c: [0, r + g], r, mid: [r * Math.sin(h), r + g - r * Math.cos(h)], i: 2 },
      ...(g > 0 ? [line([0, g], [0, 0], 3)] : [])];
  } else {
    x = s.u; y = s.side;
    const a = s.r1, b = s.r2, ca = -(a + g / 2), cb = b + g / 2, xa = ca + Math.sqrt(a * a - W * W), xb = cb - Math.sqrt(b * b - W * W), ha = half(a), hb = half(b);
    segs = [...(g > 0 ? [line([-g / 2, 0], [g / 2, 0], 0)] : []),
      { type: 'arc', a: [g / 2, 0], b: [xb, W], c: [cb, 0], r: b, mid: [cb - b * Math.cos(hb), b * Math.sin(hb)], i: 1 },
      line([xb, W], [xa, W], 2),
      { type: 'arc', a: [xa, W], b: [-g / 2, 0], c: [ca, 0], r: a, mid: [ca + a * Math.cos(ha), a * Math.sin(ha)], i: 3 }];
  }
  let n = cross(x, y), o = add(s.q, mul(s.e, s.t0 + from));
  if (dot(n, s.e) < 0) o = add(s.q, mul(s.e, s.t0 + to));
  return prism({ outer: { segs }, holes: [] }, { o, x, y, n: norm(n) }, 0, to - from, (kind, sg) => name(kind, sg ? sg.i : null));
}

// ---------------------------------------------------------------- laps between round faces
// A round face here: { o, d (its axis), r, out (the material lies inside the radius), circles: [centers of its round edges],
// lines: [a point of each straight edge], mid (a point on it), area, plain (every edge is a circle about the axis or a line
// along it) }. It is worked on unrolled: u along the axis, th round it.
const TURN = 2 * Math.PI;
const wrap = (a) => ((a % TURN) + TURN) % TURN;

/** The frame two coaxial faces are unrolled in: it depends on the axis alone, so it stays when the part changes size. */
function axisFrame(R) {
  const d = forward(norm(R.d)), o = sub(R.o, mul(d, dot(R.o, d)));
  const x = norm(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  return { o, d, x, y: cross(d, x) };
}
const unroll = (f, p) => { const w = sub(p, f.o); return { u: dot(w, f.d), th: Math.atan2(dot(w, f.y), dot(w, f.x)) }; };
const atRadius = (f, u, th, r) => add(add(f.o, mul(f.d, u)), add(mul(f.x, r * Math.cos(th)), mul(f.y, r * Math.sin(th))));

/** A plain round face as one rectangle { u0, u1, th0, span } in the frame, or null when it is not one (a hole, a notch). */
function roundPatch(f, R) {
  const us = R.circles.map((c) => unroll(f, c).u);
  if (!us.length) return null;
  const u0 = Math.min(...us), u1 = Math.max(...us);
  const ths = [];
  for (const p of R.lines) { const th = wrap(unroll(f, p).th); if (!ths.some((a) => Math.min(wrap(a - th), wrap(th - a)) < 1e-6)) ths.push(th); }
  let th0 = 0, span = TURN;
  if (ths.length === 2) {
    const [a, b] = ths, ab = wrap(b - a), m = wrap(unroll(f, R.mid).th - a);
    [th0, span] = m < ab ? [a, ab] : [b, TURN - ab];
  } else if (ths.length) return null;
  if (!(u1 - u0 > SHORT) || Math.abs(R.r * span * (u1 - u0) - R.area) > 1e-5 * R.area) return null;
  return { u0, u1, th0, span };
}
/** Where two arcs { th0, span } share: at most two arcs. */
function arcsShared(A, B) {
  if (A.span >= TURN - 1e-9) return [{ th0: B.th0, span: B.span }];
  if (B.span >= TURN - 1e-9) return [{ th0: A.th0, span: A.span }];
  const at = wrap(B.th0 - A.th0), out = [];
  for (const s of [at - TURN, at]) { const lo = Math.max(0, s), hi = Math.min(A.span, s + B.span); if (hi - lo > 1e-6) out.push({ th0: wrap(A.th0 + lo), span: hi - lo }); }
  return out;
}
/** The overlap of two round faces about one axis, one convex and one concave, at most `gap` apart: its edges. */
function roundLap(Fa, Fb, gap) {
  const A = Fa.round, B = Fb.round;
  if (A.out === B.out || len(cross(norm(A.d), norm(B.d))) > Math.sin(0.01 * Math.PI / 180)) return [];
  const f = axisFrame(A), w = sub(B.o, f.o);
  if (len(sub(w, mul(f.d, dot(w, f.d)))) > TOL) return [];
  const rIn = A.out ? A.r : B.r, rOut = A.out ? B.r : A.r;
  if (rOut - rIn < -0.01 || rOut - rIn > gap + TOL) return [];
  const Pa = roundPatch(f, A), Pb = roundPatch(f, B);
  if (!Pa || !Pb) return [];
  const u0 = Math.max(Pa.u0, Pb.u0), u1 = Math.min(Pa.u1, Pb.u1);
  if (!(u1 - u0 > SHORT)) return [];
  const rc = (rIn + rOut) / 2, out = [];
  const radial = (th) => add(mul(f.x, Math.cos(th)), mul(f.y, Math.sin(th)));
  arcsShared(Pa, Pb).forEach((arc, k) => {
    const full = arc.span >= TURN - 1e-9, base = { o: f.o, d: f.d, x: f.x, y: f.y, rIn, rOut, rc, u0, u1, th0: arc.th0, span: full ? TURN : arc.span, full };
    const push = (edge, t0, t1, inward, place) => out.push({ edge: k ? `${edge}:${k}` : edge, stretch: { kind: 'lap', round: { ...base, edge }, t0, t1, inward, gap: Math.max(0, rOut - rIn), ...(place ? { place } : {}) } });
    push('u0', 0, rc * base.span, f.d);
    push('u1', 0, rc * base.span, mul(f.d, -1));
    if (full) return;
    const tangent = (th) => add(mul(f.x, -Math.sin(th)), mul(f.y, Math.cos(th)));
    push('a0', u0, u1, tangent(arc.th0), radial(arc.th0));   // place: the side of the axis a straight edge is on
    push('a1', u0, u1, mul(tangent(arc.th0 + arc.span), -1), radial(arc.th0 + arc.span));
  });
  return out;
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

/**
 * The exact solid of one bead: stretch s from `from` to `to` (mm along it), as plain topology. name(kind, i) names its faces.
 * A fillet laid in `passes` passes (0.16): pass 1 is the root, a small triangle in the corner; each later pass is a band lying on
 * the ones before. The corner triangle is scaled by √(k / passes), so every pass has the same cross-section area and together
 * they are exactly the one-pass bead. An edge weld is always one pass.
 */
export function beadTopo(s, from, to, size, name, pass = 1, passes = 1) {
  const { frame, segs } = beadSection(s, from, to, size, pass, passes);
  return prism({ outer: { segs }, holes: [] }, frame, 0, to - from, (kind, sg) => name(kind, sg ? sg.i : null));
}
/** The section of a bead and the frame it is extruded in (the mesh engine builds its triangles from these: weld-mesh.js). */
export function beadSection(s, from, to, { leg, width, height }, pass = 1, passes = 1) {
  const at = (t) => add(s.q, mul(s.e, s.t0 + t)), L = to - from;
  const line = (a, b, i) => ({ type: 'line', a, b, i });
  let frame, segs;
  if (s.kind === 'fillet') {
    const x = s.u;
    let n = s.e, o = at(from), y = cross(n, x);
    if (dot(s.v, y) < 0) { n = mul(n, -1); o = at(to); y = cross(n, x); }
    frame = { o, x, y, n };
    const A = leg + s.du, B = leg + s.dv, P = [[0, 0], [A, 0], [B * dot(s.v, x), B * dot(s.v, y)]];
    let Q = P;
    if (passes > 1) {
      const at1 = (k, p) => [p[0] * Math.sqrt(k / passes), p[1] * Math.sqrt(k / passes)];
      Q = pass === 1 ? [[0, 0], at1(1, P[1]), at1(1, P[2])] : [at1(pass - 1, P[1]), at1(pass, P[1]), at1(pass, P[2]), at1(pass - 1, P[2])];
    }
    segs = Q.map((p, i) => line(p, Q[(i + 1) % Q.length], i));
  } else {
    const n = s.e, y = s.n, x = cross(y, n);
    frame = { o: at(from), x, y, n };
    const h = Math.min(height, (width + s.gap) / 2), a = (width + s.gap) / 2, cy = (h * h - a * a) / (2 * h);
    segs = [line([-a, 0], [a, 0], 0), { type: 'arc', a: [a, 0], b: [-a, 0], c: [0, cy], r: h - cy, mid: [0, h], i: 1 }];
  }
  return { frame, segs };
}

// ---------------------------------------------------------------- spot welds
export const WELD_SPOT_MAX_DEPTH = 50;   // mm of one sheet a spot reaches through, at most

/**
 * The spot centers along a stretch of length L, in mm from its start: by 'count', `count` spread evenly from `ends` to L − ends
 * (one: the middle); by 'pitch', as many as fit between them, centered. `ends` is never less than half the diameter.
 * → { at, crowded }: crowded = how many of a typed count did not fit without overlapping.
 */
export function spotSpans(L, { diameter, by = 'pitch', pitch, count = 1, ends = 0 }, most = WELD_MAX_BEADS) {
  const e = Math.max(ends, diameter / 2), usable = L - 2 * e;
  if (usable < -TOL || most < 1) return { at: [], crowded: 0 };
  const fit = Math.floor(Math.max(0, usable) / diameter + 1e-9) + 1;
  if (by === 'count') {
    const n = Math.min(count, fit, most);
    return { at: n === 1 ? [L / 2] : Array.from({ length: n }, (_, k) => e + k * usable / (n - 1)), crowded: Math.max(0, count - fit) };
  }
  const step = Math.max(pitch, diameter), all = Math.floor(Math.max(0, usable) / step + 1e-9) + 1, n = Math.min(all, most), lead = (L - (all - 1) * step) / 2;
  return { at: Array.from({ length: n }, (_, k) => lead + k * step), crowded: 0 };
}

/** Is the point, taken along the face's normal, over the face? */
const over = (F, p) => F.tris.some((t) => hit(add(p, F.n), mul(F.n, -1), t) !== null);
/** How much of the body lies behind the face at p (a point on it): the first surface met going in, or null. */
function depthAt(body, p, into) {
  let best = null;
  for (const t of body.tris) { const s = hit(p, into, t); if (s !== null && s > 1e-3 && (best === null || s < best)) best = s; }
  return best;
}

/**
 * The spots of one lap joint J (from findJoints with `laps`). `byId`: its bodies; `covers`: every body that can stand in a
 * spot's way; `placed`: the spots made so far (added to). `most`: how many more may be made.
 * → { spots: [{ o (the lower end), n (the axis), h (length) , at (the center on the contact)}], off, crowded, blocked, deep, capped }
 */
export function placeSpots(J, byId, { diameter, inset, by, pitch, count }, { covers = [], placed = [], most = WELD_MAX_BEADS } = {}) {
  const out = { spots: [], off: 0, crowded: 0, blocked: 0, deep: false, capped: false };
  const A = byId.get(J.bodies[0]), B = byId.get(J.bodies[1]);
  for (const s of J.stretches) {
    const got = spotSpans(s.t1 - s.t0, { diameter, by, pitch, count, ends: inset });
    out.crowded += got.crowded;
    for (const t of got.at) {
      const p = add(add(s.q, mul(s.e, s.t0 + t)), mul(s.inward, inset)), pa = onto(s.Fa, p), pb = onto(s.Fb, p);
      if (!over(s.Fa, pa) || !over(s.Fb, pb)) { out.off++; continue; }
      if (placed.some((x) => dot(x.n, s.n) > 0.99 && len(sub(x.at, pa)) < diameter - TOL)) { out.crowded++; continue; }
      let ta = depthAt(A, pa, mul(s.n, -1)), tb = depthAt(B, pb, s.n);
      if (ta === null || tb === null) { out.off++; continue; }
      if (ta > WELD_SPOT_MAX_DEPTH || tb > WELD_SPOT_MAX_DEPTH) { out.deep = true; ta = Math.min(ta, WELD_SPOT_MAX_DEPTH); tb = Math.min(tb, WELD_SPOT_MAX_DEPTH); }
      const o = sub(pa, mul(s.n, ta)), h = ta + dot(sub(pb, pa), s.n) + tb;
      if (covers.some((x) => x !== A && x !== B && within(x, sub(o, mul(s.n, 0.05)), s.n, 0, h + 0.1).length)) { out.blocked++; continue; }
      if (out.spots.length >= most) { out.capped = true; return out; }
      const spot = { o, n: s.n, h, at: pa };
      out.spots.push(spot); placed.push(spot);
    }
  }
  return out;
}

/** The exact solid of one spot: a round pin of the spot diameter from `spot.o` along its axis. name(kind) names its faces. */
export function spotTopo(spot, diameter, name) {
  const n = spot.n, x = norm(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
  return prism({ outer: { segs: [{ type: 'circle', c: [0, 0], r: diameter / 2, id: 'side' }], circleCcw: true }, holes: [] }, { o: spot.o, x, y: cross(n, x), n }, 0, spot.h, (kind) => name(kind));
}

// ---------------------------------------------------------------- projection welds at picked places (0.16)

/** The key of the overlap of two faces (a projection weld step ticks whole overlaps, not their edges). */
export const overlapKey = (J) => jointKey('overlap', J.bodies[0], J.faces[0], J.bodies[1], J.faces[1]);

/** The lap joints (findJoints with `laps`) put together by the two faces they are of: [{ key, bodies, faces, round, joints }]. */
export function overlaps(joints) {
  const out = new Map();
  for (const J of joints) {
    if (J.kind !== 'lap') continue;
    const key = overlapKey(J);
    let o = out.get(key);
    if (!o) out.set(key, o = { key, bodies: J.bodies, faces: J.faces, round: !!J.round, joints: [] });
    o.joints.push(J);
  }
  return [...out.values()];
}

/** The size of a projection weld across the closest it may sit to another one. */
const projSpan = (size) => (size.shape === 'oval' ? Math.max(size.length, size.width) : size.diameter);

/** The long axis of an oval on the contact whose normal is n: the sketch's x direction carried onto it, turned about the sketch normal. */
function projAxis(n, frame, turn) {
  let x = sub(frame.x, mul(n, dot(frame.x, n)));
  if (len(x) < 1e-6) x = sub(frame.y, mul(n, dot(frame.y, n)));
  x = norm(x);
  const way = dot(n, frame.n) < -1e-9 ? mul(n, -1) : n, a = turn * Math.PI / 180;
  return norm(add(mul(x, Math.cos(a)), mul(cross(way, x), Math.sin(a))));
}

/** Where in the plane of the contact a weld's material is looked at for a body in its way: [[along x, across]]. */
function projProbes({ shape, diameter, ringWidth, length, width }) {
  const four = (a, b) => [[a, 0], [-a, 0], [0, b], [0, -b]];
  if (shape === 'ring') return four((diameter - ringWidth) / 2, (diameter - ringWidth) / 2);
  if (shape === 'oval') return [[0, 0], ...four(0.45 * Math.max(length, width), 0.45 * width)];
  return [[0, 0], ...four(0.45 * diameter, 0.45 * diameter)];
}

/** The contacts under the point p in one overlap: [{ at (on the first sheet), n (towards the second), far, gap, ta, tb, deep }]. */
function contacts(o, p, byId, { way, gap: most, bent }) {
  const out = [];
  if (o.sheet) {   // MW.1521: faces that lie on each other with no lap edge
    const c = sheetContact(o, p, way, most, byId);
    if (c?.bent) bent.add(p);
    else if (c) out.push({ ...c, ends: { lo: { body: byId.get(o.bodies[0]), face: c.A }, hi: { body: byId.get(o.bodies[1]), face: c.B } } });
    return out;
  }
  for (const J of o.joints) {
    const s = J.stretches[0];
    if (J.round) {
      const f = s.round, inner = byId.get(f.inner), outer = byId.get(f.outer), { u, th } = unroll(f, p);
      if (u < f.u0 - TOL || u > f.u1 + TOL || (!f.full && wrap(th - f.th0) > f.span + 1e-6 && wrap(th - f.th0) < TURN - 1e-6)) continue;
      let ri = sheetRadius(inner, f, f.rIn, u, th, true);
      const ro = sheetRadius(outer, f, f.rOut, u, th, false), at = atRadius(f, u, th, f.rIn), n = norm(sub(atRadius(f, u, th, f.rOut + 1), at));
      if (ri === null) { const deep = depthAt(inner, at, mul(n, -1)); if (deep !== null && deep > 1.5 * f.rIn) ri = 0; }   // a solid round bar
      if (ri === null || ro === null) continue;
      const w = sub(p, f.o), far = Math.abs(len(sub(w, mul(f.d, dot(w, f.d)))) - f.rc);
      const face = (body, name) => body.faces.find((F) => F.name === name), inName = f.inner === J.bodies[0] ? J.faces[0] : J.faces[1], outName = f.inner === J.bodies[0] ? J.faces[1] : J.faces[0];
      out.push({ at, n, far, gap: f.rOut - f.rIn, ta: f.rIn - ri, tb: ro - f.rOut, ends: { lo: { body: inner, face: face(inner, inName) }, hi: { body: outer, face: face(outer, outName) } } });
    } else {
      const pa = onto(s.Fa, p), pb = onto(s.Fb, p);
      if (!over(s.Fa, pa) || !over(s.Fb, pb)) continue;
      const ta = depthAt(byId.get(J.bodies[0]), pa, mul(s.n, -1)), tb = depthAt(byId.get(J.bodies[1]), pb, s.n);
      if (ta === null || tb === null) continue;
      out.push({ at: pa, n: s.n, far: Math.abs(dot(s.n, sub(p, pa))), gap: dot(sub(pb, pa), s.n), ta, tb });
    }
    break;   // the edges of one overlap share their two faces
  }
  return out;
}

/**
 * One projection weld under each point, on the overlap (from `overlaps`) the point is over, dropped onto the contact along the
 * faces' normal (along the radius on rolled sheets); two overlaps under one point: the contact nearest the point takes it.
 * `frame`: the sketch's { x, y, n }. `size`: { shape: 'round' | 'ring' | 'oval', diameter, ringWidth, length, width, turn (degrees),
 * into (percent of each sheet) }. → { welds: [{ o (the lower end), x, n (the axis), h, at (on the contact) }], off, crowded,
 * blocked, deep, capped }. off: not over both sheets; crowded: nearer than its own size to one already placed; blocked:
 * another body is in it.
 */
export function placeProjections(points, list, byId, size, { frame, gap: most_gap = 0.5, covers = [], placed = [], most = WELD_MAX_BEADS } = {}) {
  const out = { welds: [], off: 0, bent: 0, crowded: 0, blocked: 0, deep: false, capped: false }, span = projSpan(size), part = size.into / 100, bent = new Set();
  for (const p of points) {
    let best = null, A = null, B = null;
    let key = null;
    for (const o of list) for (const c of contacts(o, p, byId, { way: frame.n, gap: most_gap, bent })) if (!best || c.far < best.far - TOL) { best = c; A = byId.get(o.bodies[0]); B = byId.get(o.bodies[1]); key = o.key; }
    if (!best) { if (bent.has(p)) out.bent++; else out.off++; continue; }
    const { at, n, gap, ends } = best;
    if (placed.some((w) => len(sub(w.at, at)) < span - TOL)) { out.crowded++; continue; }
    let { ta, tb } = best;
    if (ta > WELD_SPOT_MAX_DEPTH || tb > WELD_SPOT_MAX_DEPTH) { out.deep = true; ta = Math.min(ta, WELD_SPOT_MAX_DEPTH); tb = Math.min(tb, WELD_SPOT_MAX_DEPTH); }
    const x = projAxis(n, frame, size.shape === 'oval' ? size.turn : 0), y = cross(n, x), lo = -ta * part, h = gap + tb * part - lo, o = add(at, mul(n, lo));
    const probes = projProbes(size).map(([a, b]) => add(add(o, mul(x, a)), mul(y, b)));
    if (covers.some((body) => body !== A && body !== B && probes.some((q) => within(body, sub(q, mul(n, 0.05)), n, 0, h + 0.1).length))) { out.blocked++; continue; }
    if (out.welds.length >= most) { out.capped = true; return out; }
    const weld = { o, x, n, h, at, key };
    if (ends?.lo.face && ends.hi.face && !(flatOn(ends.lo.face, n) && flatOn(ends.hi.face, n))) {   // MW.1521: the ends follow the sheets
      weld.gap = gap; weld.ends = { lo: { ...ends.lo, depth: ta * part }, hi: { ...ends.hi, depth: tb * part } };
    }
    out.welds.push(weld); placed.push(weld);
  }
  return out;
}

/** A flat face square to the weld's axis: the end on it is flat, and the plain prism is exact. */
const flatOn = (F, n) => F.flat && Math.abs(dot(F.n, n)) > 1 - 1e-9;

/**
 * The exact solid of one projection weld from placeProjections: a round pin, a ring, or a slot with round ends. On a curved or
 * tilted sheet the ends follow the sheets (weld-sheets.js, flat triangles).
 */
export function projectionTopo(w, size, name) {
  if (w.ends) { const made = shapedTopo(w, size, name); if (made) return made; }
  const { shape, diameter, ringWidth, length, width } = size;
  const frame = { o: w.o, x: w.x, y: cross(w.n, w.x), n: w.n }, circle = (r, id) => ({ type: 'circle', c: [0, 0], r, id });
  const label = (kind, sg) => name(kind, sg ? sg.i ?? sg.id : null);
  let outer, holes = [];
  if (shape === 'oval' && length - width > 1e-6) {
    const h = (length - width) / 2, r = width / 2, line = (a, b, i) => ({ type: 'line', a, b, i });
    outer = { segs: [line([-h, -r], [h, -r], 'side0'), { type: 'arc', a: [h, -r], b: [h, r], c: [h, 0], r, mid: [h + r, 0], i: 'side1' },
      line([h, r], [-h, r], 'side2'), { type: 'arc', a: [-h, r], b: [-h, -r], c: [-h, 0], r, mid: [-h - r, 0], i: 'side3' }] };
  } else {
    outer = { segs: [circle((shape === 'oval' ? width : diameter) / 2, 'side')], circleCcw: true };
    if (shape === 'ring') holes = [{ segs: [circle(diameter / 2 - ringWidth, 'hole')], circleCcw: false }];
  }
  return prism({ outer, holes }, frame, 0, w.h, label);
}

// ---------------------------------------------------------------- seam welds
export const WELD_SEAM_MAX_LINES = 17;   // lines looked along across a seam's width

/** How far across a strip is looked at: from one side to the other, about every millimeter. */
function seamOffsets(width) {
  const n = Math.min(WELD_SEAM_MAX_LINES, Math.max(5, Math.ceil(width) + 1)), h = width / 2 - EPS;
  return Array.from({ length: n }, (_, k) => -h + 2 * h * k / (n - 1));
}

/**
 * The runs of a seam weld along one lap joint J (from findJoints with `laps`): a strip `width` wide whose center line is the
 * lap's edge moved `inset` into the overlap, where the whole strip lies over both faces. It stops at a body standing in it and
 * goes on after it. `placed`: the runs made so far (added to); a run never lies on a parallel one again. `most`: how many more
 * may be made. → { runs: [{ s (the stretch), from, to (mm from the stretch's start), ta, tb (sheet thickness below and above
 * the contact), gap }], off, blocked, crowded, deep, capped }
 */
export function seamSpans(J, byId, { width, inset }, { covers = [], placed = [], most = WELD_MAX_BEADS } = {}) {
  const out = { runs: [], off: 0, blocked: 0, crowded: 0, deep: false, capped: false };
  if (J.round) return roundSeamSpans(J, byId, { width, inset }, { covers, placed, most }, out);
  const A = byId.get(J.bodies[0]), B = byId.get(J.bodies[1]);
  for (const s of J.stretches) {
    const across = (k) => add(s.q, mul(s.inward, inset + k));
    let I = [[s.t0, s.t1]];
    for (const k of seamOffsets(width)) {
      if (!I.length) break;
      I = intersect(I, cover(s.Fa, onto(s.Fa, across(k)), s.e));
      if (I.length) I = intersect(I, cover(s.Fb, onto(s.Fb, across(k)), s.e));
    }
    if (!I.length) { out.off++; continue; }
    // not twice along the same strip (two edges of a narrow overlap ask for the same one)
    const c0 = across(0);
    let free = I;
    for (const x of placed) {
      if (len(cross(x.e, s.e)) > 1e-6 || dot(x.n, s.n) < 0.99) continue;
      const d = sub(x.c, c0), off = sub(d, mul(s.e, dot(d, s.e)));
      if (len(off) < width - TOL) free = minus(free, [[x.lo + dot(d, s.e), x.hi + dot(d, s.e)]]);
    }
    if (!free.length) { out.crowded++; continue; }
    for (const [a, b] of free) {
      const p = add(s.q, mul(s.e, (a + b) / 2)), mid = add(p, mul(s.inward, inset)), pa = onto(s.Fa, mid), pb = onto(s.Fb, mid);
      let ta = depthAt(A, pa, mul(s.n, -1)), tb = depthAt(B, pb, s.n);
      if (ta === null || tb === null) { out.off++; continue; }
      if (ta > WELD_SPOT_MAX_DEPTH || tb > WELD_SPOT_MAX_DEPTH) { out.deep = true; ta = Math.min(ta, WELD_SPOT_MAX_DEPTH); tb = Math.min(tb, WELD_SPOT_MAX_DEPTH); }
      const gap = dot(sub(pb, pa), s.n);
      let clear = [[a, b]];
      for (const x of covers) {
        if (x === A || x === B) continue;
        for (const h of [-ta - 0.05, gap / 2, gap + tb + 0.05]) {
          for (const k of seamOffsets(width)) {
            if (!clear.length) break;
            clear = minus(clear, within(x, add(onto(s.Fa, across(k)), mul(s.n, h)), s.e, a - 1, b + 1));
          }
        }
      }
      if (clear.length !== 1 || clear[0][0] > a + SHORT || clear[0][1] < b - SHORT) out.blocked++;
      for (const [x, y] of clear) {
        if (out.runs.length >= most) { out.capped = true; return out; }
        out.runs.push({ s, from: x - s.t0, to: y - s.t0, ta, tb, gap });
        placed.push({ c: c0, e: s.e, n: s.n, lo: x, hi: y });
      }
    }
  }
  return out;
}

/** The sheet's other face, about the same axis: the radius there, or null. `inward`: towards the axis from r. */
function sheetRadius(body, f, r, u, th, inward) {
  let best = null;
  for (const face of body.faces) {
    const R = face.round;
    if (!R || R.out === inward || (inward ? R.r >= r - TOL : R.r <= r + TOL) || (best !== null && (inward ? R.r <= best : R.r >= best))) continue;
    if (len(cross(norm(R.d), f.d)) > 1e-6) continue;
    const w = sub(R.o, f.o);
    if (len(sub(w, mul(f.d, dot(w, f.d)))) > TOL) continue;
    // does this face reach the place? a ray from the lap face meets it there
    const p = atRadius(f, u, th, r), way = mul(sub(atRadius(f, u, th, R.r), p), 1 / (R.r - r)), dir = inward ? mul(way, -1) : way;
    if (face.tris.some((t) => { const s = hit(p, dir, t); return s !== null && s > 1e-3 && s < Math.abs(R.r - r) + 0.5 + 0.02 * R.r; })) best = R.r;
  }
  return best;
}
/** Parts of [a, b] where no point(t) is in any of the bodies; `step`: the widest gap between the points looked at. */
function clearParts(a, b, step, bodies, points) {
  const busy = (t) => points(t).some((p) => bodies.some((x) => {
    const [mn, mx] = x.box || (x.box = boxOf(x.tris.flat()));
    return p.every((v, k) => v >= mn[k] && v <= mx[k]) && inside(x, p);
  }));
  if (!bodies.length) return [[a, b]];
  const n = Math.max(2, Math.ceil((b - a) / step)), edge = (lo, hi, was) => { for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (busy(m) === was) lo = m; else hi = m; } return (lo + hi) / 2; };
  const out = [];
  let prev = busy(a), from = prev ? null : a, at = a;
  for (let i = 1; i <= n; i++) {
    const t = a + (b - a) * i / n, now = busy(t);
    if (now !== prev) { const x = edge(at, t, prev); if (now) out.push([from, x]); else from = x; prev = now; }
    at = t;
  }
  if (!prev) out.push([from, b]);
  return out.filter((x) => x[1] > x[0]);
}
/**
 * seamSpans on a round lap. A run is a piece of a ring: { round, ua, ub (along the axis), th0, span (round it), rIn/rOut the
 * contact, ta, tb (sheet thickness inside and outside the contact), gap, from, to (mm along the weld) }.
 */
function roundSeamSpans(J, byId, { width, inset }, { covers, placed, most }, out) {
  const s = J.stretches[0], f = s.round, inner = byId.get(f.inner), outer = byId.get(f.outer);
  const ring = f.edge === 'u0' || f.edge === 'u1';
  // across the strip, in mm from the edge: it must lie on the overlap
  const room = ring ? f.u1 - f.u0 : f.full ? 0 : f.span * f.rc;
  if (inset - width / 2 < -TOL || inset + width / 2 > room + TOL) { out.off++; return out; }
  const sign = f.edge === 'u0' || f.edge === 'a0' ? 1 : -1;
  const center = ring ? (sign > 0 ? f.u0 : f.u1) + sign * inset : wrap((sign > 0 ? f.th0 : f.th0 + f.span) + sign * inset / f.rc);
  // along the strip: angles for a ring, lengths along the axis for a straight seam
  const scale = ring ? f.rc : 1, start = ring ? f.th0 : f.u0, whole = ring ? f.span : f.u1 - f.u0;
  let free = [[0, whole]];
  for (const x of placed) {
    if (x.ring !== ring || len(sub(x.o, f.o)) > TOL || len(cross(x.d, f.d)) > 1e-6 || Math.abs(x.rc - f.rc) > TOL) continue;
    const apart = ring ? Math.abs(x.center - center) : f.rc * Math.min(wrap(x.center - center), wrap(center - x.center));
    if (apart >= width - TOL) continue;
    const shift = ring ? wrap(x.start - start) : x.start - start;
    free = minus(free, [[shift + x.lo, shift + x.hi], ...(ring ? [[shift - TURN + x.lo, shift - TURN + x.hi]] : [])]);
  }
  if (!free.length) { out.crowded++; return out; }
  for (const [a, b] of free) {
    const mid = (a + b) / 2, um = ring ? center : start + mid, thm = ring ? start + mid : center;
    let ri = sheetRadius(inner, f, f.rIn, um, thm, true);
    const ro = sheetRadius(outer, f, f.rOut, um, thm, false);
    if (ri === null) {   // no face of that sheet further in: a solid round bar is welded as deep as a seam reaches
      const p = atRadius(f, um, thm, f.rIn), deep = depthAt(inner, p, mul(sub(atRadius(f, um, thm, 0), p), 1 / f.rIn));
      if (deep !== null && deep > 1.5 * f.rIn) ri = 0;
    }
    if (ri === null || ro === null) { out.off++; continue; }
    let ta = f.rIn - ri, tb = ro - f.rOut;
    if (ta > WELD_SPOT_MAX_DEPTH || tb > WELD_SPOT_MAX_DEPTH) { out.deep = true; ta = Math.min(ta, WELD_SPOT_MAX_DEPTH); tb = Math.min(tb, WELD_SPOT_MAX_DEPTH); }
    const radii = [f.rIn - ta - 0.05, f.rc, f.rOut + tb + 0.05].filter((r) => r > 0), offs = seamOffsets(width);
    const points = (t) => offs.flatMap((k) => radii.map((r) => (ring ? atRadius(f, center + k, start + t, r) : atRadius(f, start + t, center + k / f.rc, r))));
    const clear = clearParts(a, b, ring ? Math.min(Math.PI / 180, 1 / f.rc) : 1, covers.filter((x) => x !== inner && x !== outer), points);
    if (clear.length !== 1 || (clear[0][0] - a) * scale > SHORT || (b - clear[0][1]) * scale > SHORT) out.blocked++;
    for (const [lo, hi] of clear) {
      if ((hi - lo) * scale <= SHORT) continue;
      if (out.runs.length >= most) { out.capped = true; return out; }
      const run = ring ? { ua: center - width / 2, ub: center + width / 2, th0: start + lo, span: hi - lo } : { ua: start + lo, ub: start + hi, th0: center - width / 2 / f.rc, span: width / f.rc };
      out.runs.push({ round: f, ...run, ta, tb, gap: s.gap, from: lo * scale, to: hi * scale });
      placed.push({ ring, o: f.o, d: f.d, rc: f.rc, center, start, lo, hi });
    }
  }
  return out;
}

/** A piece of a ring as an exact solid: between two radii, `span` round the axis from th0, ua to ub along it. */
function ringTopo(f, { ua, ub, th0, span }, lo, hi, name) {
  const frame = { o: add(f.o, mul(f.d, ua)), x: f.x, y: f.y, n: f.d }, label = (kind, sg) => name(kind, sg ? sg.i ?? sg.id : null);
  if (span >= TURN - 1e-9) {
    const circle = (r, id) => ({ type: 'circle', c: [0, 0], r, id });
    return prism({ outer: { segs: [circle(hi, 0)], circleCcw: true }, holes: lo > TOL ? [{ segs: [circle(lo, 1)], circleCcw: false }] : [] }, frame, 0, ub - ua, label);
  }
  const P = (r, th) => [r * Math.cos(th), r * Math.sin(th)], th1 = th0 + span, c = [0, 0];
  // a long arc is drawn in pieces of at most a quarter turn (one face that runs nearly all the way round cannot be built)
  const k = Math.ceil(span / (Math.PI / 2) - 1e-9), at = (i) => th0 + span * i / k;
  const arcs = (r, back, tag) => Array.from({ length: k }, (_, j) => {
    const i = back ? k - 1 - j : j, from = at(back ? i + 1 : i), to = at(back ? i : i + 1);
    return { type: 'arc', a: P(r, from), b: P(r, to), c, r, mid: P(r, (from + to) / 2), i: tag + i };
  });
  const line = (a, b, i) => ({ type: 'line', a, b, i });
  const segs = [...arcs(hi, false, 'o'),
    ...(lo > TOL ? [line(P(hi, th1), P(lo, th1), 1), ...arcs(lo, true, 'n'), line(P(lo, th0), P(hi, th0), 3)] : [line(P(hi, th1), c, 1), line(c, P(hi, th0), 3)])];
  return prism({ outer: { segs }, holes: [] }, frame, 0, ub - ua, label);
}

/**
 * The exact solid of one seam run (from seamSpans): a box along the edge, `width` across. Through: from the outer face of one
 * sheet to the outer face of the other; else (the nugget) `into` percent into each sheet from the contact.
 */
export function seamTopo(run, { width, inset, show, into }, name) {
  const s = run.s, part = show === 'through' ? 1 : into / 100;
  if (run.round) return ringTopo(run.round, run, run.round.rIn - run.ta * part, run.round.rOut + run.tb * part, name);
  const lo = -run.ta * part, hi = run.gap + run.tb * part, x = s.inward, y = s.n;
  let n = cross(x, y), o = add(s.q, mul(s.e, s.t0 + run.from));
  if (dot(n, s.e) < 0) o = add(s.q, mul(s.e, s.t0 + run.to));
  n = norm(n);
  const P = [[inset - width / 2, lo], [inset + width / 2, lo], [inset + width / 2, hi], [inset - width / 2, hi]];
  const segs = P.map((p, i) => ({ type: 'line', a: p, b: P[(i + 1) % 4], i }));
  return prism({ outer: { segs }, holes: [] }, { o, x, y, n }, 0, run.to - run.from, (kind, sg) => name(kind, sg ? sg.i : null));
}

// ---------------------------------------------------------------- plug and slot welds, studs (0.16)

export const WELD_STUD_LIMITS = { diameter: [1, 50], length: [1, 500] };

/** Two unit vectors in the plane whose normal is n. */
const planeAxes = (n) => { const x = norm(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])); return [x, cross(n, x)]; };

/** The closed loops of a flat face's edges: [[curve]], a curve = { type: 'line', a, b } | { type: 'arc', a, b, c, r, sweep }. */
function loopsOf(curves) {
  const out = [], left = new Set(curves), same = (p, q) => len(sub(p, q)) <= 1e-4;
  for (const first of curves) {
    if (!left.delete(first)) continue;
    const loop = [first];
    let end = first.b;
    while (!same(end, loop[0].a)) {
      const next = [...left].find((c) => same(c.a, end) || same(c.b, end));
      if (!next) break;
      left.delete(next); loop.push(next);
      end = same(next.a, end) ? next.b : next.a;
    }
    if (same(end, first.a)) out.push(loop);
  }
  return out;
}

/** A loop that is a full circle or a slot (two half circles joined by two straight lines) → its shape, or null. */
function shapeOf(loop) {
  const arcs = loop.filter((c) => c.type === 'arc'), lines = loop.filter((c) => c.type === 'line');
  if (!arcs.length || arcs.length + lines.length !== loop.length) return null;
  const centers = [];
  for (const a of arcs) {
    let c = centers.find((x) => len(sub(x.c, a.c)) <= 1e-3);
    if (!c) centers.push(c = { c: a.c, r: a.r, sweep: 0 });
    if (Math.abs(c.r - a.r) > 1e-3) return null;
    c.sweep += a.sweep;
  }
  if (centers.length === 1) return lines.length || Math.abs(centers[0].sweep - 2 * Math.PI) > 1e-2 ? null : { kind: 'plug', c: centers[0].c, diameter: 2 * centers[0].r };
  if (centers.length !== 2 || lines.length < 2) return null;
  const [a, b] = centers, span = len(sub(b.c, a.c)), r = a.r;
  if (Math.abs(b.r - r) > 1e-3 || Math.abs(a.sweep - Math.PI) > 1e-2 || Math.abs(b.sweep - Math.PI) > 1e-2 || !(span > 1e-3)) return null;
  const x = mul(sub(b.c, a.c), 1 / span);
  let total = 0;
  for (const l of lines) {
    const d = sub(l.b, l.a);
    if (len(cross(d, x)) > 1e-5 * len(d)) return null;
    for (const p of [l.a, l.b]) { const w = sub(p, a.c); if (Math.abs(len(sub(w, mul(x, dot(w, x)))) - r) > 1e-3) return null; }
    total += len(d);
  }
  return Math.abs(total - 2 * span) > 1e-2 ? null : { kind: 'slot', c: mul(add(a.c, b.c), 0.5), x, length: span + 2 * r, width: 2 * r };
}

/** Points just inside the outline of an opening, and its middle: what must all lie over the sheet below. */
function openingProbes(o, n) {
  const [ax, ay] = o.x ? [o.x, cross(n, o.x)] : planeAxes(n), r = (o.kind === 'plug' ? o.diameter : o.width) / 2 * 0.98, half = o.kind === 'slot' ? (o.length - o.width) / 2 : 0;
  const out = [o.c];
  for (let k = 0; k < 16; k++) {
    const a = (k + 0.5) * Math.PI / 8, c = Math.cos(a), s = Math.sin(a);
    out.push(add(o.c, add(mul(ax, r * c + (c > 0 ? half : -half)), mul(ay, r * s))));
  }
  return out;
}

/**
 * The openings a plug or slot weld fills: for each flat face lying on another one (within `gap`), the closed inner outlines of
 * the upper face that are a full circle or a slot and lie wholly over the lower face. Faces carry `curves` (all their edges).
 * → { list: [{ key, kind: 'plug' | 'slot', bodies: [upper, lower], c (middle, on the lower face), x (slot: its length), up (from
 * the lower face into the upper sheet), diameter | length + width, full (mm from the lower face to the far side of the upper
 * sheet), blocked }], capped }. `covers`: bodies that can stand in an opening.
 */
export function findOpenings(bodies, { gap = 0.5, covers = bodies, most = WELD_MAX_JOINTS } = {}) {
  const list = [], keys = new Set();
  let capped = false;
  for (let i = 0; i < bodies.length; i++) {
    for (let j = 0; j < bodies.length; j++) {
      if (i === j) continue;
      for (const Fa of bodies[i].faces) {
        if (!Fa.flat || !Fa.tris.length || !Fa.curves?.length) continue;
        let inner = null;
        for (const Fb of bodies[j].faces) {
          if (!Fb.flat || !Fb.tris.length || dot(Fa.n, Fb.n) > -1 + 1e-9) continue;
          const d = dot(Fa.n, sub(Fb.o, Fa.o));
          if (d < -0.01 || d > gap + TOL) continue;
          if (!inner) {
            const [ax, ay] = planeAxes(Fa.n), area = (loop) => {   // the outline with the largest box is the outer one
              const p = loop.flatMap((c) => (c.type === 'arc' ? [add(c.c, mul(ax, c.r)), sub(c.c, mul(ax, c.r)), add(c.c, mul(ay, c.r)), sub(c.c, mul(ay, c.r))] : [c.a, c.b]));
              const u = p.map((q) => dot(q, ax)), v = p.map((q) => dot(q, ay));
              return (Math.max(...u) - Math.min(...u)) * (Math.max(...v) - Math.min(...v));
            };
            const loops = loopsOf(Fa.curves), outer = loops.reduce((m, l) => (m === null || area(l) > area(m) ? l : m), null);
            inner = loops.filter((l) => l !== outer).map(shapeOf).filter(Boolean);
          }
          for (const o of inner) {
            const up = mul(Fa.n, -1), down = (p) => sub(p, mul(Fb.n, dot(Fb.n, sub(p, Fb.o))));
            const probes = openingProbes(o, Fa.n);
            if (!probes.every((p) => over(Fb, down(p)))) continue;
            // how thick the upper sheet is just outside the opening
            const [ax, ay] = o.x ? [o.x, cross(Fa.n, o.x)] : planeAxes(Fa.n), half = (o.kind === 'plug' ? o.diameter : o.width) / 2 + 0.05;
            const t = depthAt(bodies[i], add(o.c, mul(ay, half)), up) ?? depthAt(bodies[i], sub(o.c, mul(ay, half)), up) ?? depthAt(bodies[i], add(o.c, mul(ax, (o.kind === 'slot' ? o.length / 2 : o.diameter / 2) + 0.05)), up);
            if (t === null) continue;
            const c = down(o.c), key = `${jointKey(o.kind, bodies[i].id, Fa.name, bodies[j].id, Fb.name)}|${c.map((v) => Math.round(v * 10) / 10 || 0).join(',')}`;
            if (keys.has(key)) continue;
            keys.add(key);
            if (list.length >= most) { capped = true; continue; }
            const full = Math.max(0, d) + t;
            const blocked = covers.some((b) => b !== bodies[i] && b !== bodies[j] && probes.some((p) => within(b, add(down(p), mul(up, 0.02)), up, 0, full - 0.04).length));
            list.push({ key, kind: o.kind, bodies: [bodies[i].id, bodies[j].id], c, ...(o.x ? { x: o.x, length: o.length, width: o.width } : { diameter: o.diameter }), up, full, gap: Math.max(0, d), blocked });
          }
        }
      }
    }
  }
  return { list, capped };
}

/** The exact solid of one plug or slot weld: the opening's outline from the lower sheet up by `depth` mm (0: all of it). */
export function openingTopo(o, depth, name) {
  const h = depth > 0 ? Math.min(depth, o.full) : o.full, x = o.x || planeAxes(o.up)[0];
  return projectionTopo({ o: o.c, x, n: o.up, h }, o.kind === 'slot' ? { shape: 'oval', length: o.length, width: o.width } : { shape: 'round', diameter: o.diameter }, name);
}

/**
 * Where studs stand: each of the points [{ id, p }] that lies on a flat face of a body (the face it lies on gives the way the
 * stud stands) and is not under another body. → { at: [{ id, p, n, body }], off, blocked }.
 */
export function studPlaces(bodies, points, { diameter, length }) {
  const out = { at: [], off: 0, blocked: 0 };
  for (const { id, p } of points) {
    let found = null;
    for (const body of bodies) {
      for (const F of body.faces) {
        if (!F.flat || !F.tris.length || Math.abs(dot(F.n, sub(p, F.o))) > 0.01 || !over(F, p)) continue;
        // a face covered by another body at this place is no place to stand; a free one of the same plane is
        const covered = bodies.some((b) => b !== body && inside(b, add(p, mul(F.n, 0.02))));
        if (!found || (found.covered && !covered)) found = { id, p, n: F.n, body: body.id, covered };
      }
    }
    if (!found) { out.off++; continue; }
    const [x, y] = planeAxes(found.n), r = diameter * 0.45;
    const probes = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => add(p, add(mul(x, a), mul(y, b))));
    if (found.covered || bodies.some((b) => b.id !== found.body && probes.some((q) => within(b, add(q, mul(found.n, 0.02)), found.n, 0, length - 0.02).length))) { out.blocked++; continue; }
    out.at.push({ id, p, n: found.n, body: found.body });
  }
  return out;
}

/** The exact solid of one stud: a round body standing on the face at the point. */
export function studTopo(s, diameter, length, name) {
  return projectionTopo({ o: s.p, x: planeAxes(s.n)[0], n: s.n, h: length }, { shape: 'round', diameter }, name);
}

// ---------------------------------------------------------------- beads along picked edges (0.16)

/**
 * The stretches of a bead along the picked straight line p0-p1. Where two flat faces make an inside corner on that line, a
 * fillet in the corner (as found joints are welded); else a rounded bead on the largest flat face that carries the line.
 * → { kind: 'fillet' | 'edge', stretches, bodies: [id, id] } or null when no flat face carries the line.
 */
export function pickedStretches(bodies, p0, p1, { gap = 0.5, leg = 4 } = {}) {
  const L = len(sub(p1, p0));
  if (!(L > SHORT)) return null;
  const d = mul(sub(p1, p0), 1 / L), e = forward(d), q0 = dot(d, e) > 0 ? p0 : p1;
  const holds = (F) => F.flat && F.tris.length && Math.abs(dot(F.n, e)) < 1e-4 && Math.abs(dot(F.n, sub(q0, F.o))) <= gap + TOL;
  const faces = [];
  for (const body of bodies) for (const F of body.faces) if (holds(F)) faces.push({ F, body });
  const lo = Math.cos(MIN_TURN * Math.PI / 180), hi = Math.cos(MAX_TURN * Math.PI / 180);
  let best = null;
  for (let i = 0; i < faces.length; i++) {
    for (let j = i + 1; j < faces.length; j++) {
      const A = faces[i], B = faces[j], c = dot(A.F.n, B.F.n);
      if (!(c <= lo && c >= hi)) continue;
      const out = [];
      for (const s of filletStretches(A.F, B.F, gap, bodies, leg)) {
        const off = sub(q0, s.q), away = len(sub(off, mul(e, dot(off, e))));
        if (away > gap + TOL) continue;
        const a = dot(sub(q0, s.q), e);
        for (const [t0, t1] of intersect([[s.t0, s.t1]], [[a, a + L]])) out.push({ ...s, t0, t1 });
      }
      const length = out.reduce((m, s) => m + s.t1 - s.t0, 0);
      // two bodies before one body's own corner, then the longest
      const score = length + (A.body !== B.body ? 1e7 : 0);
      if (length > SHORT && (!best || score > best.score)) best = { kind: 'fillet', stretches: out, bodies: [A.body.id, B.body.id], score };
    }
  }
  if (best) { delete best.score; return best; }
  let one = null;
  for (const { F, body } of faces) {
    if (Math.abs(dot(F.n, sub(q0, F.o))) > 0.01) continue;
    const m = norm(cross(F.n, e)), mid = add(q0, mul(e, L / 2));
    if (!over(F, add(mid, mul(m, EPS))) && !over(F, add(mid, mul(m, -EPS)))) continue;
    const area = F.tris.reduce((s, [a, b, c]) => s + len(cross(sub(b, a), sub(c, a))), 0);
    if (!one || area > one.area) one = { area, F, m, body };
  }
  if (!one) return null;
  return { kind: 'edge', stretches: [{ kind: 'edge', q: q0, e, t0: 0, t1: L, n: one.F.n, m: one.m, gap: 0 }], bodies: [one.body.id, one.body.id] };
}
