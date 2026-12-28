/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-relbox.js: the selection filter's "Relations" kind in an open sketch (0.16 MW.1541). Pure rules, no page: which filter
 * settings make a box take relation marks and dimension labels, when every mark is drawn, and which marks lie inside a box.
 * A filter is anything with isOn() and has(kind). Marks and boxes are screen pixels.
 */

/** PartCraft's selection filter kinds, in menu and Shift+F order. */
export const SF_KINDS = ['faces', 'edges', 'points', 'bodies', 'sketch', 'relations'];

/** Relations is the only kind on: every relation mark and dimension is drawn, so a box can reach it. */
export function relationsOnly(F) {
  return !!F?.isOn() && F.has('relations') && SF_KINDS.every((k) => k === 'relations' || !F.has(k));
}

/** A box takes relations and dimensions when the filter is narrowed (a kind is off) and Relations is on. */
export function boxTakesRelations(F) {
  return !!F?.isOn() && F.has('relations') && !SF_KINDS.every((k) => F.has(k));
}

/** The ids of the marks ({ id, x, y, w, h }) lying wholly inside the box dragged from a to b ([x, y], any corner first). */
export function marksInBox(marks, a, b) {
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
  return marks.filter((m) => m.x >= x0 && m.x + m.w <= x1 && m.y >= y0 && m.y + m.h <= y1).map((m) => m.id);
}
