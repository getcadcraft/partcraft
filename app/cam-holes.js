/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-holes.js — 0.15 MW.742: the hole sizes found in a part, for the Drill panel: how many of each diameter, and the thread
 * sizes whose tap drill that diameter is. DOM-free.
 *
 * Tap drills: the metric coarse sizes M2–M24 from the table a tapped hole is made with (design-features.js ISO_COARSE); other
 * coarse and fine sizes by the usual rule, major diameter less one pitch (holeThread does the same).
 */
import { THREAD_TABLES, sizeLabel } from './threads.js';
import { ISO_COARSE, holeThread } from './design-features.js';
import * as O from './cam-offset.js';

export const TAP_TOL = 0.1;   // mm: how near a hole must be to a tap drill to be listed with its thread
/** Is a hole of diameter d in [lo, hi]? 0 leaves that end open (1 µm of slack: the diameters come from the exact model). */
export const inDiameterRange = (d, lo, hi) => d >= lo - 1e-3 && (!(hi > 0) || d <= hi + 1e-3);
const FORMS = ['iso', 'unc', 'unf', 'bsw', 'rp'];
const INCH_WORD = { unc: 'UNC', unf: 'UNF', bsw: 'BSW' };   // i18n-ignore: thread family names

/** Every thread size with the drill it is tapped from → [{name, drill}]. */
export function tapDrills() {
  const out = [];
  for (const form of FORMS) {
    for (const [size, [d, p]] of Object.entries(THREAD_TABLES[form] || {})) {
      const drill = form === 'iso' && ISO_COARSE[size] ? ISO_COARSE[size][2] : form === 'rp' ? holeThread(size)[2] : d - p;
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

/** 0.16 MW.1013: holes whose middles are this close across the rows are one row (mm). */
export const ROW_TOL = 0.5;
/** Nearest hole next, from `start`; the first of two equally near ones wins. */
function nearest(list, start) {
  const order = [], left = list.slice();
  let cur = start;
  while (left.length) {
    let bi = 0, bd = Infinity;
    left.forEach((x, i) => { const d = O.dist(cur, x.c); if (d < bd - 1e-9) { bd = d; bi = i; } });
    const x = left.splice(bi, 1)[0];
    order.push(x); cur = x.c;
  }
  return order;
}
/** Rows along axis `u` (0 = X, 1 = Y), taken from the low side across, every second one run backwards. */
function snake(list, u) {
  const v = 1 - u, rows = [];
  for (const x of list.slice().sort((a, b) => a.c[v] - b.c[v])) {
    const row = rows[rows.length - 1];
    if (row && x.c[v] - row[0].c[v] <= ROW_TOL + 1e-9) row.push(x); else rows.push([x]);
  }
  return rows.flatMap((row, i) => row.sort((a, b) => (i % 2 ? b.c[u] - a.c[u] : a.c[u] - b.c[u])));
}
/**
 * Holes [{c: [x, y]}] in the order they are drilled: 'near' (from `start`), 'x' or 'y' (rows along that axis, back and
 * forth), 'picked' (as given). A new list; the one given is left alone.
 */
export function orderHoles(list, how = 'near', start = [0, 0]) {
  if (how === 'x') return snake(list, 0);
  if (how === 'y') return snake(list, 1);
  if (how === 'picked') return list.slice();
  return nearest(list, start);
}
/** The sum of the straight moves from each hole to the next (mm). */
export function travelOf(list) {
  let s = 0;
  for (let i = 1; i < list.length; i++) s += O.dist(list[i - 1].c, list[i].c);
  return s;
}
