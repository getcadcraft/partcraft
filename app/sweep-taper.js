/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sweep-taper.js — a Sweep with a taper angle, 0.16 MW.1263 (DOM-free).
 *
 *   sweep gains, written only when not 0:
 *     taper  degrees, -89 .. 89. At the distance s along the path the outline is the sketch's outline offset outward by
 *            s x tan(taper) (a true offset: a square stays a square, a circle a circle), so a positive angle widens the body and
 *            a negative one narrows it. Holes are offset the same way (they close as the body widens). Not with an end scale.
 *   Note: an extrude's Taper is measured the other way (positive leans in); the panel says which way this one goes.
 *   A file with it gets its own version (part.js fileVersion), so an older PartCraft refuses it instead of sweeping straight.
 *   The exact kernel builds it (krn-build.js sweepAlong), section by section along the path.
 */
import { offsetChain, OffsetRefuse } from './thin-region.js';
import { levelOf } from './taper-mesh.js';

export const TAPER_MAX = 89;
export const taperOfSweep = (f) => (f.type === 'sweep' && f.taper ? f.taper : 0);
export const usesSweepTaper = (part) => part.features.some((f) => taperOfSweep(f) !== 0);

const TAU = 2 * Math.PI, wrap = (x) => x - TAU * Math.floor(x / TAU);

/** A loop of profile segments ({ type, a, b, c, r, mid, id }) as the offset tool's chain (material on the left of the walk). */
function chainOf(loop) {
  return {
    closed: true,
    segs: loop.segs.map((s) => {
      if (s.type === 'circle') return { ...s, ccw: loop.circleCcw };
      if (s.type !== 'arc') return { ...s };
      const [a, m, b] = [s.a, s.mid, s.b];
      return { ...s, ccw: (m[0] - a[0]) * (b[1] - a[1]) - (m[1] - a[1]) * (b[0] - a[0]) > 0 };
    }),
  };
}

/** The loop offset `out` mm away from the material, as profile segments again. Throws OffsetRefuse when it folds or vanishes. */
export function offsetLoop(loop, out) {
  const chain = offsetChain(chainOf(loop), -out);
  return chain.segs.map((s) => {
    if (s.type !== 'arc') return s;
    const a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]), a1 = Math.atan2(s.b[1] - s.c[1], s.b[0] - s.c[0]);
    const am = s.ccw ? a0 + wrap(a1 - a0) / 2 : a0 - wrap(a0 - a1) / 2;
    return { ...s, mid: [s.c[0] + s.r * Math.cos(am), s.c[1] + s.r * Math.sin(am)] };
  });
}

/** Can the outline with its holes ({ outer, holes }) stand `out` mm wider all round? */
export function outlineHolds(group, out) {
  try { levelOf([group.outer, ...group.holes].map(chainOf), -out, 64); return true; } catch (e) { if (!(e instanceof OffsetRefuse)) throw e; return false; }
}

/** The distance along a path of length L where the outline first cannot be made (shrunk to nothing or crossing itself), else null. */
export function taperFailsAt(groups, tn, L) {
  const holds = (s) => groups.every((g) => outlineHolds(g, s * tn));
  const N = 24;
  let good = 0, bad = null;
  for (let i = 1; i <= N && bad === null; i++) { const s = L * i / N; if (holds(s)) good = s; else bad = s; }
  if (bad === null) return null;
  for (let i = 0; i < 30; i++) { const m = (good + bad) / 2; if (holds(m)) good = m; else bad = m; }
  return bad;
}
