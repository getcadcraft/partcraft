/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys and identifiers only. */
/**
 * plainbearing.js — 0.16 MW.1271: the Printed hardware kind Plain bearing (`plainbearing`), DOM-free: two rings printed in one piece, lying flat, the inner
 * ring with a V ridge round its middle and the outer ring with a V groove. Millimetres, 64-bit. The mesh is revolved in hardware-mesh.js from the two sections
 * given here. The sizes are our own starting values, not a standard, and nothing is claimed about load or wear.
 *
 *   bore, od (outside diameter), width, clearance (the Gap: least distance between the rings, square to every face: radial on the straight faces, square to
 *   the 45° flanks of the V), ridge (how far the V stands off the inner ring; its flanks are at 45°, so it is 2 x ridge high), chamfer (bore and outside edges),
 *   wall (least ring wall).
 */
const E = 1e-9;
const R6 = (v) => +Number(v).toPrecision(6);

export const PLAIN_MIN_GAP = 0.1;
export const PLAIN_MIN_BEHIND = 0.8;   // the least material behind the groove, by the brief of this kind: ridge <= outer wall - 0.8
export const PLAIN_DEFAULTS = { bore: 8, od: 22, width: 7, clearance: 0.3, ridge: 1.2, chamfer: 0.5 };
/** Common bearing outlines as plain numbers: bore x outside diameter x width. */
export const PLAIN_SIZES = [[8, 22, 7], [10, 26, 8], [12, 28, 8], [15, 32, 9], [20, 42, 12]];
export const plainSizeId = (s) => s.join('x');
/** The list entry the typed numbers are: one of the sizes, or 'own'. */
export const plainSizeOf = (f) => { const s = PLAIN_SIZES.find(([b, o, w]) => f.bore === b && f.od === o && f.width === w); return s ? plainSizeId(s) : 'own'; };

/**
 * { ri (inner ring's outer radius), ro (outer ring's bore radius), tip (the ridge's radius), root (the groove's bottom radius), half (groove's half height at
 * its mouth), innerWall, outerWall, behind (material left behind the groove) }
 */
export function plainGeometry(f) {
  const g = f.clearance, h = f.ridge, ri = (f.bore + f.od) / 4 - g / 2, ro = ri + g;
  const half = h + g * (Math.SQRT2 - 1);   // the flank moved g square to itself meets the straight bore here
  return { ri, ro, tip: ri + h, root: ro + half, half, innerWall: ri - f.bore / 2, outerWall: f.od / 2 - ro, behind: f.od / 2 - ro - half };
}

/** The two sections in (radius, height), the bearing lying on height 0: [inner, outer]. */
export function plainSections(f) {
  const G = plainGeometry(f), W = f.width, m = W / 2, h = f.ridge, c = f.chamfer, b = f.bore / 2, o = f.od / 2;
  const clean = (pts) => pts.filter((p, i, l) => Math.hypot(p[0] - l[(i + l.length - 1) % l.length][0], p[1] - l[(i + l.length - 1) % l.length][1]) > 1e-9);
  const inner = [[b + c, 0], [G.ri, 0], [G.ri, m - h], [G.tip, m], [G.ri, m + h], [G.ri, W], [b + c, W], [b, W - c], [b, c]];
  const outer = [[G.ro, 0], [o - c, 0], [o, c], [o, W - c], [o - c, W], [G.ro, W], [G.ro, m + G.half], [G.root, m], [G.ro, m - G.half]];
  return [clean(inner), clean(outer)];
}

/** → [message key, values] or null. */
export function plainProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0, nn = (v) => Number.isFinite(v) && v >= 0;
  if (!(pos(f.bore) && pos(f.od) && pos(f.width) && pos(f.ridge) && nn(f.clearance) && nn(f.chamfer) && pos(f.wall))) return ['hardware.err.positive'];
  if (f.clearance < PLAIN_MIN_GAP - E) return ['hardware.err.plain_gap', { min: PLAIN_MIN_GAP }];
  const need = f.bore + 4 * f.wall + 2 * f.clearance;
  if (f.od < need - E) return ['hardware.err.plain_od', { wall: R6(f.wall), gap: R6(f.clearance), min: R6(need) }];
  const G = plainGeometry(f);
  if (f.ridge <= f.clearance + E) return ['hardware.err.plain_loose', { gap: R6(f.clearance) }];
  const most = Math.min(0.4 * f.width, G.outerWall - PLAIN_MIN_BEHIND, f.width / 2 - 0.4 - f.clearance * (Math.SQRT2 - 1));
  if (f.ridge > most + E) return ['hardware.err.plain_ridge', { max: R6(Math.max(0, Math.floor(most * 1000) / 1000)) }];
  const chMax = Math.min(G.innerWall / 2, G.outerWall / 2, f.width / 4);
  if (f.chamfer > chMax + E) return ['hardware.err.plain_chamfer', { max: R6(Math.floor(chMax * 1000) / 1000) }];
  return null;
}

/** Closed-form volumes (mm³) of the two rings (Pappus), for true circles. */
export function plainFacts(f) {
  const G = plainGeometry(f), W = f.width, c = f.chamfer, b = f.bore / 2, o = f.od / 2, P = Math.PI;
  const chamfers = (r) => 2 * (2 * P * r * c * c / 2);
  const inner = P * (G.ri * G.ri - b * b) * W + 2 * P * (G.ri + f.ridge / 3) * f.ridge * f.ridge - chamfers(b + c / 3);
  const outer = P * (o * o - G.ro * G.ro) * W - 2 * P * (G.ro + G.half / 3) * G.half * G.half - chamfers(o - c / 3);
  return { ...G, inner, outer, volume: inner + outer };
}

/** 0.16 MW.1271: a part with a plain bearing (an older PartCraft would not know the kind). */
export const usesPlainBearing = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'plainbearing');
