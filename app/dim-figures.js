/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dim-figures.js — the two small rules the drawing's ordinate dimensions (drawing-ordinate.js, MW.188) and the dimensions standing on the
 * part (part-dimensions.js, MW.456) share, in a file that imports nothing so the part file reader can use it.
 */
export const ORD_TEXT = 2.5;                 // the size the sheet's "Dimension the holes" numbers have
export const ORD_GAP = ORD_TEXT + 0.8;       // the least room between two numbers along the row (sheet mm)

/** The digits of a figure: `dec` decimals, or up to two with no trailing zeros. */
export function fmtNum(v, dec) {
  if (dec !== undefined) return v.toFixed(dec);
  return String(Number(v.toFixed(2)));
}

/**
 * Places along the row. items: [{ at (where the point is), fixed? (a dragged number's own place) }] → [place] in the same
 * order, at least `gap` apart and each as near its point as that allows; a dragged number stays where it was put.
 */
export function spread(items, gap = ORD_GAP) {
  const order = items.map((q, i) => ({ i, t: q.fixed ?? q.at, w: q.fixed === undefined ? 1 : 1e9 })).sort((a, b) => a.t - b.t || a.i - b.i);
  const blocks = [];   // runs of numbers that touch: { sum, w, n, first } with first = the place of the run's first number
  for (const q of order) {
    let b = { sum: q.t * q.w, w: q.w, n: 1, ids: [q.i] };
    for (let prev = blocks.at(-1); prev && prev.sum / prev.w + prev.n * gap > b.sum / b.w + 1e-9; prev = blocks.at(-1)) {
      blocks.pop();
      b = { sum: prev.sum + b.sum - b.w * prev.n * gap, w: prev.w + b.w, n: prev.n + b.n, ids: [...prev.ids, ...b.ids] };
    }
    blocks.push(b);
  }
  const out = new Array(items.length);
  for (const b of blocks) b.ids.forEach((i, k) => { out[i] = b.sum / b.w + k * gap; });
  return out;
}
