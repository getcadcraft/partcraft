/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-holes.js — 0.15 MW.742: the hole sizes found in a part, for the Drill panel: how many of each diameter, and the thread
 * sizes whose tap drill that diameter is. DOM-free.
 *
 * Tap drills: the metric coarse sizes M2–M24 from the table a tapped hole is made with (design-features.js ISO_COARSE); other
 * coarse and fine sizes by the usual rule, major diameter less one pitch (holeThread does the same).
 */
import { THREAD_TABLES, sizeLabel } from './threads.js';
import { ISO_COARSE } from './design-features.js';
import { inDiameterRange } from './cam-paths.js';

export const TAP_TOL = 0.1;   // mm: how near a hole must be to a tap drill to be listed with its thread
const FORMS = ['iso', 'unc', 'unf', 'bsw'];
const INCH_WORD = { unc: 'UNC', unf: 'UNF', bsw: 'BSW' };   // i18n-ignore: thread family names

/** Every thread size with the drill it is tapped from → [{name, drill}]. */
export function tapDrills() {
  const out = [];
  for (const form of FORMS) {
    for (const [size, [d, p]] of Object.entries(THREAD_TABLES[form] || {})) {
      const drill = form === 'iso' && ISO_COARSE[size] ? ISO_COARSE[size][2] : d - p;
      const label = sizeLabel(form, size), word = INCH_WORD[form];
      out.push({ name: word && !label.includes(word) ? `${label} ${word}` : label, drill });
    }
  }
  return out;
}
/** The names of the threads tapped from a drill of diameter d, the nearest first. */
export function threadsForDrill(d, table = tapDrills()) {
  return table.filter((x) => Math.abs(x.drill - d) <= TAP_TOL + 1e-9).sort((a, b) => Math.abs(a.drill - d) - Math.abs(b.drill - d)).map((x) => x.name);
}
/** Holes [{d}] → [{d, n, threads, inRange}] by diameter (alike within 1 µm); lo/hi 0 = that end open, both 0 = none in range. */
export function holeSizes(holes, lo = 0, hi = 0) {
  const groups = [];
  for (const h of holes.slice().sort((a, b) => a.d - b.d)) {
    const g = groups[groups.length - 1];
    if (g && h.d - g.d < 1e-3) g.n++; else groups.push({ d: h.d, n: 1 });
  }
  const table = tapDrills(), ranged = lo > 0 || hi > 0;
  return groups.map((g) => ({ ...g, threads: threadsForDrill(g.d, table), inRange: ranged && inDiameterRange(g.d, lo, hi) }));
}
