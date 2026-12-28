/* SPDX-License-Identifier: Apache-2.0 */
/** view-below.js (MW.1551): Settings > Grid and ground from below. DOM-free; plain 64-bit numbers. */

/** The view counts as fully from below once it looks up this steeply; between edge-on and there the change is eased. */
export const BELOW_EASE = Math.sin((6 * Math.PI) / 180);

/**
 * How far the view looks at a flat grid or ground from its under side: 0 (from above or edge-on) … 1, eased so turning
 * through edge-on never jumps. `dir` = the unit view direction (from the eye into the scene), `up` = the plane's unit up
 * direction, both [x, y, z]. `eyeHeight` (perspective only) = the eye's height above the plane: an eye above the plane
 * sees its top side however far up the view tilts.
 */
export function belowAmount(dir, up, eyeHeight = null) {
  if (eyeHeight !== null && eyeHeight > 0) return 0;
  const d = dir[0] * up[0] + dir[1] * up[1] + dir[2] * up[2];
  const t = Math.max(0, Math.min(1, d / BELOW_EASE));
  return t * t * (3 - 2 * t);
}

/** The strength left of a fill or shadow: 1 from above; from fully below the setting (0 … 100 %). */
export const belowFade = (amount, percent) => 1 - amount * (1 - cleanBelow(percent) / 100);

/** The setting as a whole number of percent, 0 … 100 (100 = as without it). */
export const cleanBelow = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : 100);
