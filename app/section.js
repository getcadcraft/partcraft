/* SPDX-License-Identifier: Apache-2.0 */
/**
 * section.js — the live section view's plane (DOM-free; 0.4 P13). The view (view3d.js setSection) cuts away every
 * point p with n·p > c and caps the cut. This module holds the plane arithmetic of the panel
 * (section-ui.js), which keeps { n, c, flip }: the cut is { n, c } or, flipped, { −n, −c }.
 *   SECTION_BASES             front / top / right → the base plane's normal (world, Y up: front = XY, top = XZ, right = YZ)
 *   sectionRange(box, n)      [lo, hi] of n·p over the model's box: the slider's ends (lo = all cut away, hi = nothing)
 *   faceSection(face, M)      a picked flat face (brep.js face record: type 'plane', n, o) placed by a 4×4 column-major matrix
 *                             (assembly instances; null = identity) → { n, c } through the face, cutting its outside away
 *   flipSection(s)            the same plane, the other side cut away
 *   viewSection(dir, box, d)  0.15 MW.838, the plane "Facing the view": dir = toward the eye; square to it, d mm from the
 *                             box's middle toward the eye (negative: away) → { n, c }; the side toward the eye is cut away
 *   viewDepthRange(dir, box)  [lo, hi] of that d: from the far side of the box (all cut) to the near side (nothing cut)
 *   sectionStep(at, deeper, mm, lo, hi, flipped)  MW.1550: the panel's position `at` moved `mm` so that more is cut away
 *                             (deeper = +1) or less (−1), stopped at the slider's ends → { at, end: null | 'deep' | 'back' }
 *   PICK_WAYS                 MW.1759 "Through picks": what each way needs: 3 points; a straight line and a point; 2 lines
 *   picksWanted(way, items)   → { point: n, line: n } still to pick
 *   planeFromPicks(way, items, towardEye, size) → { n, c } through the picked items ({ kind: 'point', p } or
 *                             { kind: 'line', o, d }, world coordinates, mm). The side toward the eye is cut away. Throws a
 *                             plain message: points in a line, the point on the line, skew edges, the same line twice.
 */
import { t } from './i18n.js';

export const SECTION_BASES = { front: [0, 0, 1], top: [0, 1, 0], right: [1, 0, 0] };

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]); if (!(l > 1e-12)) throw new Error(t('section.no_direction')); return [v[0] / l, v[1] / l, v[2] / l]; };

/** [lo, hi] of n·p over the 8 corners of box { min: [x,y,z], max: [x,y,z] }. */
export function sectionRange(box, n) {
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < 8; k++) {
    const p = [k & 1 ? box.max[0] : box.min[0], k & 2 ? box.max[1] : box.min[1], k & 4 ? box.max[2] : box.min[2]];
    const d = dot(n, p); if (d < lo) lo = d; if (d > hi) hi = d;
  }
  return [lo, hi];
}

const middleOf = (box) => [0, 1, 2].map((k) => (box.min[k] + box.max[k]) / 2);

/** The plane square to the view (dir points from the model to the eye), `depth` mm nearer than the middle of the box. */
export function viewSection(dir, box, depth = 0) {
  const n = unit(dir);
  return { n, c: dot(n, middleOf(box)) + depth };
}

/** [lo, hi] of viewSection's depth over the box as seen along dir. */
export function viewDepthRange(dir, box) {
  const n = unit(dir), [lo, hi] = sectionRange(box, n), m = dot(n, middleOf(box));
  return [lo - m, hi - m];
}

/**
 * One step of the cut (bracket keys, Alt + wheel). The cut removes n·p > c, so cutting more lowers the position; flipped
 * it removes the other side, so cutting more raises it. A position already past an end (typed) is not pulled back by a
 * step away from the model, and a step toward the model moves it by the step only.
 */
export function sectionStep(at, deeper, mm, lo, hi, flipped = false) {
  const d = (flipped ? 1 : -1) * Math.sign(deeper) * mm;
  if (!d) return { at, end: null };
  let to = at + d;
  to = d < 0 ? Math.max(to, Math.min(at, lo)) : Math.min(to, Math.max(at, hi));
  const stopped = d < 0 ? to <= lo + 1e-9 : to >= hi - 1e-9;
  return { at: to, end: stopped ? (deeper > 0 ? 'deep' : 'back') : null };
}

/** Apply a column-major 4×4 matrix to a point (w = 1) or a direction (w = 0). */
const xf = (M, p, w) => (M ? [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + w * M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + w * M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + w * M[14]] : p.slice());

/**
 * A flat face's plane as a section: n = the face's outward normal (placed), c = n·(a point of the face). Cutting away
 * n·p > c removes what lies outside the face, so the cut starts flush with it. Directions go through the matrix's
 * inverse transpose (exact for rotations and uniform scale, which is all an assembly placement holds).
 */
export function faceSection(face, M = null) {
  if (!face || face.type !== 'plane' || !face.n || !face.o) throw new Error(t('section.need_flat'));
  const n = unit(xf(M, face.n, 0)), o = xf(M, face.o, 1);
  return { n, c: dot(n, o) };
}

/** The other side: the same plane, the other half cut away. */
export const flipSection = (s) => ({ n: [-s.n[0], -s.n[1], -s.n[2]], c: -s.c });

// ---------------------------------------------------------------- MW.1759: the plane through picked points and edges
export const PICK_WAYS = { three: { point: 3, line: 0 }, edgepoint: { point: 1, line: 1 }, edges: { point: 0, line: 2 } };

export function picksWanted(way, items) {
  const need = PICK_WAYS[way], have = (k) => items.filter((i) => i.kind === k).length;
  return { point: Math.max(0, need.point - have('point')), line: Math.max(0, need.line - have('line')) };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);

export function planeFromPicks(way, items, towardEye = [0, 0, 1], size = 1) {
  const points = items.filter((i) => i.kind === 'point').map((i) => i.p), lines = items.filter((i) => i.kind === 'line');
  // a distance under this is nothing: a millionth of the model, with room for coordinates that went through a facet mesh
  const tol = 1e-5 * Math.max(size, 1);
  const off = (p, o, d) => len(cross(sub(p, o), unit(d)));   // how far p is from the line o + t·d
  let n, o;
  if (way === 'three') {
    const [a, b, c] = points, ab = sub(b, a), ac = sub(c, a);
    const x = cross(ab, ac);
    if (!(len(x) > tol * Math.max(len(ab), len(ac)))) throw new Error(t('section.picks.in_line'));
    n = unit(x); o = a;
  } else if (way === 'edgepoint') {
    const [l] = lines, [p] = points;
    if (!(off(p, l.o, l.d) > tol)) throw new Error(t('section.picks.on_edge'));
    n = unit(cross(unit(l.d), sub(p, l.o))); o = l.o;
  } else {
    const [a, b] = lines, d1 = unit(a.d), d2 = unit(b.d), x = cross(d1, d2), w = sub(b.o, a.o);
    if (len(x) < 1e-6) {   // parallel: the plane through both, unless they are one line
      if (!(off(b.o, a.o, d1) > tol)) throw new Error(t('section.picks.same_line'));
      n = unit(cross(d1, w));
    } else {
      n = unit(x);
      if (Math.abs(dot(n, w)) > tol) throw new Error(t('section.picks.skew'));
    }
    o = a.o;
  }
  if (dot(n, towardEye) < 0) n = [-n[0], -n[1], -n[2]];
  return { n, c: dot(n, o) };
}
