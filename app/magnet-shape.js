/* SPDX-License-Identifier: Apache-2.0 */
/**
 * magnet-shape.js — 0.16 MW.1552: the outline of a magnet pocket (DOM-free), shared by the Magnet pocket of Printed hardware and the lid magnets of
 * Box and lid. Our own design.
 *
 * `size` is the pocket's width: the diameter of a round pocket, or the distance ACROSS FLATS of a regular hexagon, so that a round magnet touches the
 * six flats and the six corners stay free for glue. `turn` is in degrees from the face's first direction: at 0 two flats of the hexagon run along it.
 */
export const POCKET_SHAPES = ['round', 'hex'];

/** The farthest the outline reaches from the pocket's axis: size / 2 when round, size / √3 (the corners, 1.1547 times farther) when six-sided. */
export const cornerRadius = (size, shape) => (shape === 'hex' ? size / Math.sqrt(3) : size / 2);

/** The outline's area: (√3 / 2) size² for the hexagon. */
export const pocketArea = (size, shape) => (shape === 'hex' ? Math.sqrt(3) / 2 : Math.PI / 4) * size * size;

/** The six corners of the hexagon, counterclockwise: [[x, y], …]. (A round pocket keeps the caller's own many-sided circle.) */
export function hexOutline(size, turn = 0) {
  const r = cornerRadius(size, 'hex'), a0 = turn * Math.PI / 180;
  return Array.from({ length: 6 }, (_, i) => [r * Math.cos(a0 + i * Math.PI / 3), r * Math.sin(a0 + i * Math.PI / 3)]);
}

/** How far the hexagon's side lies from the axis in the direction `a` (radians). */
export function hexReach(size, turn, a) {
  const s = Math.PI / 3, d = a - turn * Math.PI / 180, m = ((d % s) + s) % s;
  return size / 2 / Math.cos(m - s / 2);
}

/**
 * Where to look straight out of the hexagon's side for the wall left: points along each side looking square to it, and each corner looking over the
 * angle between its two sides, so the shortest way to any flat wall is among them. → [{ x, y, dx, dy }]
 */
export function hexRays(size, turn = 0, along = 12, fan = 24) {
  const p = hexOutline(size, turn), a0 = turn * Math.PI / 180, out = [];
  for (let i = 0; i < 6; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % 6], n = a0 + i * Math.PI / 3 + Math.PI / 6;
    for (let k = 0; k <= along; k++) {   // the two ends are left to the corner's fan
      if (k === 0 || k === along) continue;
      out.push({ x: x0 + (x1 - x0) * k / along, y: y0 + (y1 - y0) * k / along, dx: Math.cos(n), dy: Math.sin(n) });
    }
    for (let k = 0; k <= fan; k++) {
      const d = a0 + i * Math.PI / 3 - Math.PI / 6 + (Math.PI / 3) * k / fan + 1.3e-4;   // never exactly along an edge of the part
      out.push({ x: x0, y: y0, dx: Math.cos(d), dy: Math.sin(d) });
    }
  }
  return out;
}
