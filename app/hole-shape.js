/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys and identifiers only. */
/**
 * hole-shape.js — 0.15 MW.649: the Print shape of a Hole (DOM-free): a sideways hole that prints without supports.
 *
 *   hole + printShape 'teardrop' | 'flatroof' | 'auto' (absent = round), roofTip (° between the two roof slopes, 60 to 120; absent = 90, each slope
 *          45° from the print direction), roundUpTo (mm, 'auto' only: a hole drawn up to this diameter stays round, a wider one is a teardrop; absent = 16)
 *
 * The roof points up the print direction: PartCraft models with Y up, and STL / 3MF turn that to the printer's Z. A hole whose axis is within 45° of
 * the print direction is not sideways and stays round. Teardrop = the circle with two straight slopes meeting at a point; flat roof = the same cut off
 * level with the top of the circle. The round part keeps the hole's diameter.
 */
import { cellShape } from './cellgrid.js';

export const PRINT_UP = [0, 1, 0];
export const HOLE_SHAPES = ['round', 'teardrop', 'flatroof', 'auto'];
export const ROOF_TIP = 90, ROOF_MIN = 60, ROOF_MAX = 120, ROUND_UP_TO = 16;
export const usesHoleShape = (part) => part.features.some((f) => f.type === 'hole' && !!f.printShape);

/** Written only when set, so an older part reads back byte for byte. */
export function readHoleShape(f, g, need) {
  const opt = (v) => v !== undefined && v !== null;
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  need(!opt(f.printShape) || HOLE_SHAPES.includes(f.printShape), 'holeshape.file.bad');
  need(!opt(f.roofTip) || num(f.roofTip, ROOF_MIN, ROOF_MAX), 'holeshape.file.bad');
  need(!opt(f.roundUpTo) || num(f.roundUpTo, 1e-6, 1e6), 'holeshape.file.bad');
  if (!opt(f.printShape) || f.printShape === 'round') return;
  g.printShape = f.printShape;
  if (opt(f.roofTip)) g.roofTip = f.roofTip;
  if (opt(f.roundUpTo)) g.roundUpTo = f.roundUpTo;
}

/** [message key] when a print shape cannot go with the rest of the hole, else null. */
export function holeShapeProblem(f) {
  if (!f.printShape || f.printShape === 'round') return null;
  if (f.kind !== 'simple') return ['holeshape.err.kind'];
  if (f.taper) return ['holeshape.err.taper'];
  if (f.far === 'cbore' || f.far === 'csink') return ['holeshape.err.far'];
  const tip = f.roofTip ?? ROOF_TIP;
  if (!(tip >= ROOF_MIN && tip <= ROOF_MAX)) return ['holeshape.err.tip'];
  return null;
}

/**
 * The shape a hole with this drawn diameter and axis frame gets: { shape: 'round' | 'teardrop' | 'flatroof', why: 'round' | 'small' | 'upright' | '',
 * point (° in the frame's x-y, where the roof points), tip }.
 */
export function holeShapeAt(f, frame, d = f.d) {
  const round = (why) => ({ shape: 'round', why, point: 0, tip: ROOF_TIP });
  if (!f.printShape || f.printShape === 'round') return round('round');
  if (f.printShape === 'auto' && d <= (f.roundUpTo ?? ROUND_UP_TO) + 1e-9) return round('small');
  const dot = (a) => a[0] * PRINT_UP[0] + a[1] * PRINT_UP[1] + a[2] * PRINT_UP[2];
  if (Math.abs(dot(frame.n)) > Math.SQRT1_2 + 1e-9) return round('upright');
  return { shape: f.printShape === 'flatroof' ? 'flatroof' : 'teardrop', why: '', point: Math.atan2(dot(frame.y), dot(frame.x)) * 180 / Math.PI, tip: f.roofTip ?? ROOF_TIP };
}

/**
 * The outline round (0, 0) of a shaped hole of diameter d: { poly (counter-clockwise), flats: [[a, b], …] its straight edges, reach (the farthest
 * point from the centre) }. `n` = facets per full turn.
 */
export function holeOutline(s, d, n = 64) {
  const r = d / 2, half = s.tip * Math.PI / 360, apex = r / Math.sin(half);
  const { poly } = cellShape({ shape: 'teardrop', size: d, tip: s.tip, point: s.point }, n);   // [apex, arc …]
  const first = poly[1], last = poly[poly.length - 1];
  if (s.shape === 'teardrop') return { poly, flats: [[poly[0], first], [last, poly[0]]], reach: apex };
  const th = s.point * Math.PI / 180, u = [Math.cos(th), Math.sin(th)], v = [-u[1], u[0]];
  const w = (apex - r) * Math.tan(half), at = (k) => [r * u[0] + k * w * v[0], r * u[1] + k * w * v[1]];
  const a = at(1), b = at(-1);
  return { poly: [a, ...poly.slice(1), b], flats: [[a, first], [last, b], [b, a]], reach: Math.hypot(r, w) };
}

/** Area of the shaped outline with true arcs (mm²): the panel's and the tests' figure. */
export function holeShapeArea(s, d) {
  const r = d / 2, half = s.tip * Math.PI / 360, apex = r / Math.sin(half);
  if (s.shape === 'round') return Math.PI * r * r;
  const phi = Math.acos(r / apex), tear = r * r * (Math.PI - phi) + r * Math.sqrt(apex * apex - r * r);
  if (s.shape === 'teardrop') return tear;
  return tear - (apex - r) * (apex - r) * Math.tan(half);
}
