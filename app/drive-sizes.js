/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drive-sizes.js — 0.16 MW.1577: the bits and keys a printed screw's recess is sized from (hexagon keys in mm and inch,
 * six-lobe T5 to T100, square drives), the rule for what a head has room for, and our own six-lobe outline. DOM-free.
 *
 * The sizes are nominal published tool sizes, entered from memory: they were NOT checked against a copy of a standard.
 * The six-lobe outline is our own construction from two diameters, not a standard's curve.
 */
import { t, has, fill } from './i18n.js';

/** A word by its key; the English here until the key is in lang/en.json. */
export const words = (key, english, vars = {}) => (has(key) ? t(key, vars) : fill(english, vars));

export const MIN_HEAD = 1;   // mm of head (or wall) that must stay under, or round, a recess
export const KNURL_DEPTH = 0.5;   // the thumb head's grooves: the recess keeps inside them
/** A bit is offered only when the head lets its recess go at least this share of the depth the bit asks for. */
export const MIN_ENGAGE = 2 / 3;

const INCH = 25.4;
const hexMm = [1.3, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 14, 17, 19, 22, 24, 27, 32, 36];
const hexInch = [['0.050', 0.05], ['1/16', 1 / 16], ['5/64', 5 / 64], ['3/32', 3 / 32], ['7/64', 7 / 64], ['1/8', 1 / 8], ['9/64', 9 / 64], ['5/32', 5 / 32], ['3/16', 3 / 16], ['7/32', 7 / 32],
  ['1/4', 1 / 4], ['5/16', 5 / 16], ['3/8', 3 / 8], ['7/16', 7 / 16], ['1/2', 1 / 2], ['9/16', 9 / 16], ['5/8', 5 / 8], ['3/4', 3 / 4], ['7/8', 7 / 8], ['1', 1]];
/** Six-lobe: size → nominal diameter across the lobes, mm. */
const lobes = [[5, 1.42], [6, 1.70], [7, 1.99], [8, 2.31], [9, 2.50], [10, 2.74], [15, 3.27], [20, 3.86], [25, 4.43], [27, 4.99], [30, 5.52], [40, 6.65], [45, 7.82], [50, 8.83], [55, 11.22], [60, 13.25], [70, 15.51], [80, 17.54], [90, 19.92], [100, 22.13]];
/** Square drive: size → width across flats, mm. */
const squares = [['00', 1.77], ['0', 2.29], ['1', 2.82], ['2', 3.34], ['3', 4.81]];

/** Each drive's sizes, smallest first: { id, name, unit, width }; width in mm (across flats, or across the lobes). */
export const BITS = {
  hex: [...hexMm.map((w) => ({ id: 'm' + w, name: String(w), unit: 'mm', width: w })),
    ...hexInch.map(([name, v]) => ({ id: 'i' + name, name, unit: 'in', width: v * INCH }))].sort((a, b) => a.width - b.width),
  lobe: lobes.map(([n, w]) => ({ id: 'T' + n, name: 'T' + n, unit: '', width: w })),
  square: squares.map(([n, w]) => ({ id: 'sq' + n, name: n, unit: '', width: w })),
};
export const BIT_DEPTH = { hex: 0.6, lobe: 0.45, square: 0.9 };   // times the width
export const DRIVES = ['none', 'hex', 'lobe', 'square', 'slot'];
/** The drives a head offers; the slotted head has its slot and no other. */
export const drivesFor = (head) => (head === 'slot' ? ['slot'] : head === 'socket' || head === 'csk' ? ['hex', 'lobe', 'square', 'slot'] : [...DRIVES]);
export const defaultDrive = (head) => (head === 'socket' || head === 'csk' ? 'hex' : head === 'slot' ? 'slot' : 'none');
export const driveOf = (head, drive) => (drivesFor(head).includes(drive) ? drive : defaultDrive(head));
export const bitOf = (drive, id) => (BITS[drive] || []).find((b) => b.id === id) || null;

/** How far a head stands above the shank, and the width it gives a recess, from its values (mm). */
export function headRoom(head, v) {
  if (head === 'hex') return { high: v.k, room: v.s };
  if (head === 'csk') return { high: (v.dk - v.d) / 2, room: v.dk - 2 * v.sd };   // the cone's width at the recess's floor
  return { high: v.hk, room: head === 'thumb' ? v.dk - 2 * KNURL_DEPTH : v.dk };
}
/** The widest a recess of width sw is, corner to corner. */
export const across = (drive, sw) => (drive === 'hex' ? sw * 2 / Math.sqrt(3) : drive === 'square' ? sw * Math.SQRT2 : sw);
/** The one rule for a recess of width v.sw and depth v.sd: null, 'deep' (too little head under it) or 'wide' (too little wall). */
export function recessProblem(head, drive, v) {
  const { high, room } = headRoom(head, v);
  if (high - v.sd < MIN_HEAD - 1e-9) return 'deep';
  return across(drive, v.sw) > room - (drive === 'slot' ? 0 : MIN_HEAD) + 1e-9 ? 'wide' : null;
}
/** The recess for one bit in this head: the tool plus `play` on each side; the depth by the drive's rule, capped by the head. */
export function recessValues(head, drive, bit, v, play = 0) {
  const rule = BIT_DEPTH[drive] * bit.width, { high } = headRoom(head, { ...v, sd: 0 });
  return { sw: bit.width + 2 * play, sd: Math.max(0, Math.min(rule, high - MIN_HEAD)), rule };
}
export function bitFits(head, drive, bit, v, play = 0) {
  const r = recessValues(head, drive, bit, v, play);
  return r.sd > 0 && r.sd >= MIN_ENGAGE * r.rule - 1e-9 && !recessProblem(head, drive, { ...v, sw: r.sw, sd: r.sd });
}
/** The sizes of a drive whose recess this head has room for, smallest first. `values`: the head's (d, and s, k or dk, hk). */
export const fits = (head, drive, values, play = 0) => (BITS[drive] || []).filter((b) => bitFits(head, drive, b, values, play));

const f2 = (x) => String(+Number(x).toFixed(2));
/** A bit as the list names it, with its unit and the play added on each side. */
export function bitLabel(drive, bit, play = 0) {
  const plus = play > 0 ? ' + 2 × ' + f2(play) : '';
  if (drive === 'hex') return (bit.unit === 'in' ? bit.name + ' in (' + f2(bit.width) + ' mm)' : bit.name + ' mm') + plus;
  return (drive === 'square' ? words('std.pscrew.bit.square', 'Square {n}', { n: bit.name }) : bit.name) + ', ' + f2(bit.width) + plus + ' mm';
}
/** A bit as the part's name carries it. */
export function bitName(drive, bit) {
  if (drive === 'lobe') return bit.name;
  if (drive === 'square') return words('std.pscrew.drive.name_square_n', 'square {n}', { n: bit.name });
  return words('std.pscrew.drive.name_hex_n', 'hex {size}', { size: bit.name + (bit.unit === 'in' ? ' in' : ' mm') });
}

// ---------------------------------------------------------------- the six-lobe outline

export const LOBE_INNER = 0.72;   // the flutes touch a circle this share of A
/**
 * Our own six-lobe outline, A across the lobes, centred on the origin: six round lobes (their outer points on the circle A)
 * joined by six inward arcs (touching the circle 0.72 A), every joint tangent. With R = A / 2, Ri = 0.72 R, and one radius r
 * for lobes and flutes: the lobe centres lie R − r out at 0°, 60°, …, the flute centres Ri + r out at 30°, 90°, …, and the
 * two arcs touch when their centres are 2r apart, at 30° between them:
 *     (R − r)² + (Ri + r)² − √3 (R − r)(Ri + r) = (2r)²
 *   ⇒ (2 − √3) r² + (2 + √3)(R − Ri) r − (R² + Ri² − √3 R Ri) = 0          (the positive root)
 * → { r, lobes: [{ c, s, e }], flutes: [{ c, s, e }] }, each arc counter-clockwise about c from s to e. Lobe i ends where
 * flute i ends; flute i starts where lobe i + 1 starts.
 */
export function lobeOutline(A) {
  const R = A / 2, Ri = LOBE_INNER * R, q = Math.sqrt(3);
  const a = 2 - q, b = (2 + q) * (R - Ri), c = -(R * R + Ri * Ri - q * R * Ri);
  const r = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
  const at = (len, deg) => [len * Math.cos(deg * Math.PI / 180), len * Math.sin(deg * Math.PI / 180)];
  const lobeC = [0, 1, 2, 3, 4, 5].map((i) => at(R - r, 60 * i)), fluteC = [0, 1, 2, 3, 4, 5].map((i) => at(Ri + r, 60 * i + 30));
  const half = (from, to) => [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];   // both radii are r: the joint is half way
  return {
    r,
    lobes: lobeC.map((cc, i) => ({ c: cc, s: half(cc, fluteC[(i + 5) % 6]), e: half(cc, fluteC[i]) })),
    flutes: fluteC.map((cc, i) => ({ c: cc, s: half(lobeC[(i + 1) % 6], cc), e: half(lobeC[i], cc) })),
  };
}
