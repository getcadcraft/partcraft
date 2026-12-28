/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-facing.js: which main plane faces you (a sketch started on a curved face opens there). DOM-free.
 * dir is the view direction in model axes, either way round (towards the viewer or away): the plane whose normal is closest
 * to it wins (largest |dot|); on a tie the order front, top, right is kept.
 */
import { BASE_PLANES, dot } from './vec.js';

export function planeFacing(dir) {
  const len = Math.hypot(...dir) || 1;
  let best = 'front', most = -1;
  for (const name of ['front', 'top', 'right']) {
    const d = Math.abs(dot(dir, BASE_PLANES[name].n)) / len;
    if (d > most + 1e-9) { best = name; most = d; }
  }
  return best;
}
