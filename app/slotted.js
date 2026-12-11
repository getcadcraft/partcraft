/* SPDX-License-Identifier: Apache-2.0 */
/**
 * slotted.js — the generic slotted aluminium profile family for frames (0.14 MW.453; DOM-free, no words).
 *
 * Our own nominal outline, drawn from outside size, slot opening, centre bore and corner radius: a rounded rectangle with a
 * T-shaped slot (neck, wider chamber, tapered floor) in every face — one slot per `series` of face length (a 20x40 has two on
 * its long faces) — and a round bore in the middle of every square cell. A maker's exact profile differs; this is a
 * stand-in sized right for the frame, the cut list and the hardware count.
 *
 *   SLOT_SIZES   rows { name, family: 'SLOT', w, h, series, slot, bore, r }  (name 'SL30X30'; w <= h; mm)
 *   findSlot(name) → row | null;  isSlot(name)
 *   slotOutline(row, seg, solid) → loops [[u, v] …] (outer counter-clockwise first, then the bores clockwise); solid: the plain
 *       rounded rectangle without slots and bores (fast on large frames)
 *   slotCentres(row) → { '+u': [v…], '-u': [v…], '+v': [u…], '-v': [u…] }  where each face's slots sit along it
 *   slotHardware(row) → { screw: 'M6', hole: 6.6 }  the screw and the clearance hole of the series (a cross hole, a bracket)
 *   slotArea(row) → exact area of the faceted outline
 */
const SERIES = {
  20: { bore: 4.2, screw: 'M4', hole: 4.5, r: 1 },
  30: { bore: 6.8, screw: 'M6', hole: 6.6, r: 1.5 },
  40: { bore: 8.5, screw: 'M8', hole: 9, r: 2 },
  45: { bore: 8.5, screw: 'M8', hole: 9, r: 2 },
};
const SIZES = [[20, 20, 5], [20, 40, 5], [30, 30, 8], [30, 60, 8], [40, 40, 8], [40, 80, 8], [45, 45, 10], [45, 90, 10]];
export const SLOT_FAMILY = 'SLOT';
export const SLOT_SIZES = SIZES.map(([w, h, slot]) => ({ name: `SL${w}X${h}`, family: SLOT_FAMILY, w, h, series: w, slot, bore: SERIES[w].bore, r: SERIES[w].r }));
const BY_NAME = new Map(SLOT_SIZES.map((r) => [r.name, r]));
export const findSlot = (name) => BY_NAME.get(name) || null;
export const isSlot = (name) => BY_NAME.has(name);
export const slotSizeText = (row) => `${row.w}x${row.h}`;
export const slotHardware = (row) => ({ screw: SERIES[row.series].screw, hole: SERIES[row.series].hole });

/** The slot cell along a face of length L: k = round(L / series) slots, centred in k equal parts. → centres from the face's middle. */
function centres(L, series) {
  const k = Math.max(1, Math.round(L / series));
  return Array.from({ length: k }, (_, i) => -L / 2 + ((i + 0.5) * L) / k);
}
export function slotCentres(row) {
  const cu = centres(row.w, row.series), cv = centres(row.h, row.series);
  return { '+u': cv, '-u': cv, '+v': cu, '-v': cu };
}

/** One slot as [x along the face, y into the part] points, at centre c (neck, chamber, tapered floor). */
function slotPts(c, row) {
  const s = row.series, o = row.slot, nd = 0.1 * s, cw = o + 0.2 * s, cd = 0.2 * s, fw = cw - 0.2 * s;
  return [[c - o / 2, nd], [c - cw / 2, nd], [c - fw / 2, nd + cd], [c + fw / 2, nd + cd], [c + cw / 2, nd], [c + o / 2, nd], [c + o / 2, 0]];
}

export function slotOutline(row, seg = 4, solid = false) {
  const W = row.w, H = row.h, r = row.r;
  // sides in CCW order from the bottom-left corner's end: direction, inward (left) normal, start point, length
  const sides = [
    { d: [1, 0], start: [-W / 2 + r, -H / 2], L: W, key: '-v', cen: -W / 2 },
    { d: [0, 1], start: [W / 2, -H / 2 + r], L: H, key: '+u', cen: -H / 2 },
    { d: [-1, 0], start: [W / 2 - r, H / 2], L: W, key: '+v', cen: W / 2 },
    { d: [0, -1], start: [-W / 2, H / 2 - r], L: H, key: '-u', cen: H / 2 },
  ];
  const nArc = Math.max(2, seg);
  const out = [];
  const per = [];
  sides.forEach((sd, i) => {
    const nrm = [-sd.d[1], sd.d[0]];
    const origin = [sd.start[0] - sd.d[0] * r, sd.start[1] - sd.d[1] * r];
    const at = (x, y) => [origin[0] + sd.d[0] * x + nrm[0] * y, origin[1] + sd.d[1] * x + nrm[1] * y];
    const pts = [at(r, 0)];
    if (!solid) for (const c of centres(sd.L, row.series)) for (const [x, y] of slotPts(c + sd.L / 2, row)) pts.push(at(x, y));
    pts.push(at(sd.L - r, 0));
    per.push(pts);
  });
  // arc centres follow the sides: after side i the corner centre is the side's end moved inward by r
  per.forEach((pts, i) => {
    out.push(...pts);
    const sd = sides[i], nrm = [-sd.d[1], sd.d[0]];
    const end = pts[pts.length - 1];
    const c = [end[0] + nrm[0] * r, end[1] + nrm[1] * r];
    const a0 = Math.atan2(-nrm[1], -nrm[0]);   // from the centre to the side's end
    for (let k = 1; k < nArc; k++) { const a = a0 + (k / nArc) * (Math.PI / 2); out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
  });
  const loops = [out];
  if (!solid) {
    const nb = Math.max(16, seg * 4), br = row.bore / 2;
    const cells = [];
    const along = Math.max(W, H), k = Math.max(1, Math.round(along / row.series));
    for (let i = 0; i < k; i++) { const c = -along / 2 + ((i + 0.5) * along) / k; cells.push(W <= H ? [0, c] : [c, 0]); }
    for (const [cx, cy] of cells) loops.push(Array.from({ length: nb }, (_, j) => { const a = -(j / nb) * 2 * Math.PI; return [cx + br * Math.cos(a), cy + br * Math.sin(a)]; }));
  }
  return loops;
}

const shoelace = (l) => { let s = 0; for (let i = 0; i < l.length; i++) { const [x0, y0] = l[i], [x1, y1] = l[(i + 1) % l.length]; s += x0 * y1 - x1 * y0; } return s / 2; };
export function slotArea(row, seg = 4, solid = false) {
  const loops = slotOutline(row, seg, solid);
  return Math.abs(shoelace(loops[0])) - loops.slice(1).reduce((s, l) => s + Math.abs(shoelace(l)), 0);
}
