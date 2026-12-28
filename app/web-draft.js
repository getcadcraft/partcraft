/* SPDX-License-Identifier: Apache-2.0 */
/**
 * web-draft.js — the arithmetic of a drafted Web (MW.1478; DOM-free). krn-build.js BODY.web builds it.
 *
 *   web { ..., draft (degrees, 0 < a <= RIB_DRAFT_MAX), draftAt ('edge' default | 'root') }
 *     The walls taper along the sketch normal: thin at the free edge, thicker toward the root. Both side faces of every wall lean
 *     by `a`. s = depth below the free edge, measured along the normal; sMax = the depth of the walls built without draft.
 *     The set thickness is at the free edge (s = 0) or at the root (s = sMax).
 */

/** The free edge: of the walls' extent [lo, hi] along the normal, the end farther from the body's centre of mass `zc` (a tie: the end nearer the sketch plane, 0). */
export function webFreeEnd(lo, hi, zc) {
  const up = hi - zc, down = zc - lo, tol = 1e-6 * Math.max(1, hi - lo);
  return Math.abs(up - down) > tol ? (up > down ? hi : lo) : (Math.abs(hi) <= Math.abs(lo) ? hi : lo);
}

/**
 * f = the Web feature, width = the wall's full thickness as set (both sides added), [lo, hi] = the undrafted walls along the
 * normal, zc = the centre of mass there. → { max }: the largest angle that leaves some thickness, or
 * { free, sg, sMax, grow(z): how far each side face moves out at height z from where the set thickness puts it, edge: the thickness at the free edge }.
 */
export function webTaper(f, width, lo, hi, zc) {
  const tan = Math.tan(f.draft * Math.PI / 180), sMax = hi - lo, root = f.draftAt === 'root', least = 0.02;   // a thinner free edge is a sliver the engines refuse
  const edge = root ? width - 2 * sMax * tan : width;
  if (!(edge > least)) return { max: Math.floor(Math.atan((width - least) / (2 * sMax)) * 180 / Math.PI * 100) / 100 };
  const free = webFreeEnd(lo, hi, zc), sg = free === hi ? 1 : -1;
  return { free, sg, sMax, edge, tan, grow: (z) => ((free - z) * sg - (root ? sMax : 0)) * tan };
}
