/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-layout.js (0.12 ORS4.12): where views go on a sheet when the person has not put them somewhere, and how a view is
 * kept lined up with another. DOM-free; everything is sheet millimetres. A rectangle is [x0, y0, x1, y1].
 */

/** The room a view takes with what hangs round it (its label below, arrows and dimensions beside it). */
export const around = (x, y, w, h, pad = { l: 7, r: 7, b: 12, t: 5 }) => [x - pad.l, y - pad.b, x + w + pad.r, y + h + pad.t];
export const hits = (a, b) => a[0] < b[2] - 1e-6 && a[2] > b[0] + 1e-6 && a[1] < b[3] - 1e-6 && a[3] > b[1] + 1e-6;
const inside = (area, x, y, w, h) => x >= area[0] - 1e-6 && y - 11 >= area[1] - 1e-6 && x + w <= area[2] + 1e-6 && y + h <= area[3] + 1e-6;
export const isFree = (area, taken, x, y, w, h) => inside(area, x, y, w, h) && !taken.some((r) => hits(around(x, y, w, h), r));

/** A free lower-left corner for a w x h view, the one nearest `near` (else the highest, then leftmost), or null. */
export function freeSpot(area, taken, w, h, near = null) {
  const x1 = area[2] - w, y1 = area[3] - h;
  if (x1 < area[0] || y1 < area[1] + 11) return null;
  const step = Math.max(3, Math.min(area[2] - area[0], area[3] - area[1]) / 120);
  let best = null, score = Infinity;
  for (let y = y1; y >= area[1] + 11 - 1e-9; y -= step) {
    for (let x = area[0]; x <= x1 + 1e-9; x += step) {
      const s = near ? Math.hypot(x + w / 2 - near[0], y + h / 2 - near[1]) : (area[3] - y) * 10 + (x - area[0]) / 10;
      if (s < score && isFree(area, taken, x, y, w, h)) { score = s; best = { x, y }; }
    }
  }
  return best;
}

/**
 * A free place for a view lined up with its parent: the paper offset between the two model origins runs along the unit
 * vector a. origin = the child's model origin measured from its own lower-left corner. → { x, y } or null.
 */
export function alongSpot(area, taken, w, h, origin, parentOrigin, a) {
  const reach = Math.hypot(area[2] - area[0], area[3] - area[1]) * 2;
  for (let k = 0; k <= reach; k += 2) {
    const x = parentOrigin[0] + a[0] * k - origin[0], y = parentOrigin[1] + a[1] * k - origin[1];
    if (isFree(area, taken, x, y, w, h)) return { x, y };
  }
  return null;
}

/**
 * The shift that puts view map `child` in line with `parent`: axis 'fold' keeps the model origins apart only along the
 * paper unit vector a; 'h' puts the two on one horizontal line and 'v' on one vertical line (by the model origin when the
 * two views measure that direction the same way, else by the middles of their outlines). → [dx, dy]
 */
export function alignShift(child, parent, axis, a = null) {
  const co = child.toSheet(0, 0), po = parent.toSheet(0, 0);
  if (axis === 'fold') {
    if (!a) return [0, 0];
    const k = (co[0] - po[0]) * a[0] + (co[1] - po[1]) * a[1];
    return [po[0] + a[0] * k - co[0], po[1] + a[1] * k - co[1]];
  }
  const i = axis === 'h' ? 1 : 0, which = axis === 'h' ? 'up' : 'right';
  const same = child.basis && parent.basis && Math.abs(child.s - parent.s) < 1e-12
    && child.basis[which].every((c, k) => Math.abs(c - parent.basis[which][k]) < 1e-9);
  const mid = (m) => (i ? m.y + m.h / 2 : m.x + m.w / 2);
  const d = same ? po[i] - co[i] : mid(parent) - mid(child);
  return i ? [0, d] : [d, 0];
}
