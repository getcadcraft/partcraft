/* SPDX-License-Identifier: Apache-2.0 */
/**
 * screw-sizes.js — holes sized by their screw (0.14 MW.159). DOM-free; only the rivet nut table is imported.
 *
 * A hole feature may carry `screw` ('M4'), `fit` (close | normal | loose) and `typed` (the names of sizes the person typed
 * over). Its sizes (d, cboreD, …) stay ordinary numbers of the feature, so every kernel, drawing and export reads them as
 * before; applyScrew() writes the table's figures into the ones not typed over, whenever the screw, fit, type or gap
 * changes and when a file is read. A hole without `screw` is never touched.
 *
 * Where the figures come from (mm):
 *   CLEARANCE  ISO 273, fine / medium / coarse series (here close / normal / loose)
 *   M3.5, M4.5, M14, M18, M22 and M27 to M52 (0.15 MW.844): a size has a head or nut figure only where its standard lists it.
 *              No socket head but M14, M30, M36, M42, M48; no flat head but M14; no nut for M4.5.
 *   CAP_HEAD   ISO 4762 socket head cap screw: head diameter, head height. The counterbore adds OUR allowances.
 *   FLAT_HEAD  ISO 10642 flat head screw: head diameter at the sharp corner, 90°. No entry: M2, M2.5, M24 and above.
 *   HEX_NUT    ISO 4032 hexagon nut: width across flats, thickness
 *   THIN_NUT   (0.15 MW.741) a thin hex nut's thickness: OUR typical figures, the width across flats is HEX_NUT's; measure the nut and type over
 *   heat-set insert and screw-into-plastic holes: NOT a standard. Our starting values, M2 to M8 only.
 */
import { rivetNut } from './rivet-nut.js';   // 0.15 MW.734

export const SCREW_SIZES = ['M2', 'M2.5', 'M3', 'M3.5', 'M4', 'M4.5', 'M5', 'M6', 'M8', 'M10', 'M12', 'M14', 'M16', 'M18', 'M20', 'M22', 'M24', 'M27', 'M30', 'M33', 'M36', 'M39', 'M42', 'M45', 'M48', 'M52'];
/** 0.15 MW.844: the sizes added after the first list. The panel offers one only for a hole type that has its figures. */
export const ADDED_SIZES = ['M3.5', 'M4.5', 'M14', 'M18', 'M22', 'M27', 'M30', 'M33', 'M36', 'M39', 'M42', 'M45', 'M48', 'M52'];
export const FITS = ['close', 'normal', 'loose'];
export const CLEARANCE = {
  M2: [2.2, 2.4, 2.6], 'M2.5': [2.7, 2.9, 3.1], M3: [3.2, 3.4, 3.6], M4: [4.3, 4.5, 4.8], M5: [5.3, 5.5, 5.8], M6: [6.4, 6.6, 7],
  M8: [8.4, 9, 10], M10: [10.5, 11, 12], M12: [13, 13.5, 14.5], M16: [17, 17.5, 18.5], M20: [21, 22, 24], M24: [25, 26, 28],
  'M3.5': [3.7, 3.9, 4.2], 'M4.5': [4.8, 5, 5.3], M14: [15, 15.5, 16.5], M18: [19, 20, 21], M22: [23, 24, 26], M27: [28, 30, 32],
  M30: [31, 33, 35], M33: [34, 36, 38], M36: [37, 39, 42], M39: [40, 42, 45], M42: [43, 45, 48], M45: [46, 48, 52], M48: [50, 52, 56], M52: [54, 56, 62],
};
export const CAP_HEAD = {
  M2: [3.8, 2], 'M2.5': [4.5, 2.5], M3: [5.5, 3], M4: [7, 4], M5: [8.5, 5], M6: [10, 6],
  M8: [13, 8], M10: [16, 10], M12: [18, 12], M16: [24, 16], M20: [30, 20], M24: [36, 24],
  M14: [21, 14], M30: [45, 30], M36: [54, 36], M42: [63, 42], M48: [72, 48],
};
export const FLAT_HEAD = { M3: 6.72, M4: 8.96, M5: 11.2, M6: 13.44, M8: 17.92, M10: 22.4, M12: 26.88, M14: 30.8, M16: 33.6, M20: 40.32 };
export const HEX_NUT = {
  M2: [4, 1.6], 'M2.5': [5, 2], M3: [5.5, 2.4], M4: [7, 3.2], M5: [8, 4.7], M6: [10, 5.2],
  M8: [13, 6.8], M10: [16, 8.4], M12: [18, 10.8], M16: [24, 14.8], M20: [30, 18], M24: [36, 21.5],
  'M3.5': [6, 2.8], M14: [21, 12.8], M18: [27, 15.8], M22: [34, 19.4], M27: [41, 23.8], M30: [46, 25.6], M33: [50, 28.7], M36: [55, 31],
  M39: [60, 33.4], M42: [65, 34], M45: [70, 36], M48: [75, 38], M52: [80, 42],
};
export const NUT_GAP = 0.2;
export const THIN_NUT = { M2: 1.2, 'M2.5': 1.6, M3: 1.8, M4: 2.2, M5: 2.7, M6: 3.2, M8: 4, M10: 5, M12: 6, M16: 8, M20: 10, M24: 12, 'M3.5': 2, M14: 7, M18: 9, M22: 11, M27: 13.5, M30: 15, M33: 16.5, M36: 18, M39: 19.5, M42: 21, M45: 22.5, M48: 24, M52: 26 };   // 0.15 MW.741

// ---------------------------------------------------------------- 0.14 MW.340: the Unified inch series, number 0 to 1 inch
/** Unified inch screws, named as they are written ('#6', '1/4'); every figure of a hole stays millimeters, as the feature's numbers are. */
export const INCH_SIZES = ['#0', '#1', '#2', '#3', '#4', '#5', '#6', '#8', '#10', '#12', '1/4', '5/16', '3/8', '7/16', '1/2', '9/16', '5/8', '3/4', '7/8', '1'];
/** Major diameters, inches (ASME B1.1: number sizes are 0.060 + 0.013 per number). */
export const INCH_DIA = { '#0': 0.06, '#1': 0.073, '#2': 0.086, '#3': 0.099, '#4': 0.112, '#5': 0.125, '#6': 0.138, '#8': 0.164, '#10': 0.19, '#12': 0.216, '1/4': 0.25, '5/16': 0.3125, '3/8': 0.375, '7/16': 0.4375, '1/2': 0.5, '9/16': 0.5625, '5/8': 0.625, '3/4': 0.75, '7/8': 0.875, '1': 1 };
/** Socket head cap screw (ASME B18.3), inches: head diameter, head height. No entry: #12. */
export const INCH_CAP_HEAD = { '#0': [0.096, 0.06], '#1': [0.118, 0.073], '#2': [0.14, 0.086], '#3': [0.161, 0.099], '#4': [0.183, 0.112], '#5': [0.205, 0.125], '#6': [0.226, 0.138], '#8': [0.27, 0.164], '#10': [0.312, 0.19],
  '1/4': [0.375, 0.25], '5/16': [0.469, 0.3125], '3/8': [0.562, 0.375], '7/16': [0.656, 0.4375], '1/2': [0.75, 0.5], '9/16': [0.844, 0.5625], '5/8': [0.938, 0.625], '3/4': [1.125, 0.75], '7/8': [1.312, 0.875], '1': [1.5, 1] };
/** 82 degree flat head: the diameter at the sharp corner, inches. OUR starting values: twice the screw's diameter to 3/8, then the usual flat head steps. */
export const INCH_FLAT_HEAD = { '#0': 0.12, '#1': 0.146, '#2': 0.172, '#3': 0.198, '#4': 0.224, '#5': 0.25, '#6': 0.276, '#8': 0.328, '#10': 0.38, '#12': 0.432, '1/4': 0.5, '5/16': 0.625, '3/8': 0.75, '7/16': 0.812, '1/2': 0.875, '9/16': 1, '5/8': 1.125, '3/4': 1.375, '7/8': 1.625, '1': 1.875 };
export const INCH_FLAT_ANGLE = 82;
/** 0.17 MW.1173: clearance holes for inch screws by ASME B18.2.8, inches [close, normal, loose]. #12 and 9/16 are not listed: our rule.
 *  All 54 figures match a published chart of ASME B18.2.8-1999 (amesweb.info, read 2026-12-23); not read from the standard itself. */
export const INCH_CLEARANCE_TABLE = { '#0': [.067, .076, .094], '#1': [.081, .089, .104], '#2': [.094, .102, .116], '#3': [.106, .116, .128], '#4': [.12, .128, .144], '#5': [.141, .156, .172], '#6': [.154, .17, .185], '#8': [.18, .196, .213], '#10': [.206, .221, .238], '1/4': [.266, .281, .297], '5/16': [.328, .344, .359], '3/8': [.391, .406, .422], '7/16': [.453, .469, .484], '1/2': [.531, .562, .609], '5/8': [.656, .688, .734], '3/4': [.781, .812, .906], '7/8': [.906, .938, 1.031], '1': [1.031, 1.094, 1.156] };
/** 0.17 MW.1173: 82 degree flat head machine screws (ASME B18.6.3), the largest head diameter at the sharp corner, inches.
 *  #2 to 3/8 and 1/2 match published charts of the standard (read 2026-12-23); #0, #1 and 7/16 match only a chart of the undercut head.
 *  Not listed: 9/16 and up (ours: no published sharp-corner figure was found). Not read from the standard itself. */
export const INCH_FLAT_HEAD_TABLE = { '#0': 0.119, '#1': 0.146, '#2': 0.172, '#3': 0.199, '#4': 0.225, '#5': 0.252, '#6': 0.279, '#8': 0.332, '#10': 0.385, '#12': 0.438, '1/4': 0.507, '5/16': 0.635, '3/8': 0.762, '7/16': 0.812, '1/2': 0.875 };
/** The hole types whose diameters come from a clearance table (an inch nut pocket has none). */
export const CLEAR_KINDS = ['simple', 'cbore', 'csink'];
/** A hole that says its clearance comes from the standard's table (an older PartCraft would put our rule's size back). */
export const usesClearTable = (part) => part.features.some((f) => f.type === 'hole' && f.clearFrom === 'table');
export const isInch = (size) => INCH_SIZES.includes(size);
/** Our clearance rule for inch screws, inches over the major diameter (the published inch tables disagree with one another, so this is stated here and in the help):
 *  close D + max(0.006, D/32) · normal D + max(0.012, D/16) · loose D + max(0.024, 3D/32). Close < normal < loose for every size. */
export const inchClearance = (size) => { const D = INCH_DIA[size]; return [D + Math.max(0.006, D / 32), D + Math.max(0.012, D / 16), D + Math.max(0.024, 3 * D / 32)].map((v) => round(v * 25.4)); };
export const ALL_SIZES = [...SCREW_SIZES, ...INCH_SIZES];
export const isSize = (size) => SCREW_SIZES.includes(size) || isInch(size);
/** 0.14 MW.340: a hole for an inch screw, or with a taper: an older PartCraft would refuse the size or cut a straight hole. */
export const usesInchOrTaper = (part) => part.features.some((f) => f.type === 'hole' && (isInch(f.screw) || (f.kind === 'simple' && f.taper)));
export const cboreAllowance = (nominal) => (nominal <= 5 ? 0.5 : 1);
export const CBORE_EXTRA_DEPTH = 0.4;

const round = (v) => +v.toFixed(4);
/** The screw's nominal diameter, mm (metric: the number; inch: the major diameter). */
export const nominalOf = (size) => (SCREW_SIZES.includes(size) ? Number(size.slice(1)) : isInch(size) ? round(INCH_DIA[size] * 25.4) : NaN);
/** Heat-set insert hole → [diameter, depth], or null above M8. Our starting values. */
export function insertHole(size) {
  const n = nominalOf(size);
  return n <= 8 ? [round(n + (n <= 3 ? 1 : n <= 5 ? 1.6 : 2)), round(1.5 * n + 1)] : null;   // inch sizes use the same rule on their diameter in mm (to 5/16)
}
/** The undersized hole a screw cuts its own thread into, or null above M8. Our starting value. */
export const selfTapHole = (size) => (nominalOf(size) <= 8 ? round(0.85 * nominalOf(size)) : null);

/** The hole types a screw size fills (a tapped hole has its own Thread list). */
export const SCREW_KINDS = ['simple', 'cbore', 'csink', 'nut', 'insert', 'selftap', 'rivetnut'];
export const FIT_KINDS = ['simple', 'cbore', 'csink', 'nut'];
export const NEW_KINDS = ['nut', 'insert', 'selftap', 'rivetnut'];
/** The feature's numbers a screw size can fill. */
export const SCREW_FIELDS = ['d', 'depth', 'cboreD', 'cboreDepth', 'csinkD', 'csinkAngle', 'nutAF', 'nutDepth'];

/** What the table says for this hole → { field: value }, or null (no screw, or no figures for this type and size). */
export function screwValues(f) {
  const s = f?.screw;
  if (!s || !isSize(s) || !SCREW_KINDS.includes(f.kind)) return null;
  if (f.kind === 'rivetnut') { const r = rivetNut(s); return r ? { d: r.hole } : null; }   // 0.15 MW.734: metric M3 to M10 only
  if (isInch(s)) return inchValues(f, s);
  const d = CLEARANCE[s][Math.max(0, FITS.indexOf(f.fit || 'normal'))];
  switch (f.kind) {
    case 'simple': return { d };
    case 'cbore': return CAP_HEAD[s] ? { d, cboreD: round(CAP_HEAD[s][0] + cboreAllowance(nominalOf(s))), cboreDepth: round(CAP_HEAD[s][1] + CBORE_EXTRA_DEPTH) } : null;
    case 'csink': return FLAT_HEAD[s] ? { d, csinkD: FLAT_HEAD[s], csinkAngle: 90 } : null;
    case 'nut': { if (!HEX_NUT[s]) return null; const gap = f.gap ?? NUT_GAP; return { d, nutAF: round(HEX_NUT[s][0] + 2 * gap), nutDepth: round((f.nutThin ? THIN_NUT[s] : HEX_NUT[s][1]) + gap) }; }
    case 'insert': { const v = insertHole(s); return v ? { d: v[0], depth: v[1] } : null; }
    default: { const v = selfTapHole(s); return v ? { d: v } : null; }
  }
}

/** The figures of a hole for a Unified inch screw (0.14 MW.340). A nut pocket has no inch table: only the clearance diameter is filled. */
function inchValues(f, s) {
  const fromTable = f.clearFrom === 'table', k = Math.max(0, FITS.indexOf(f.fit || 'normal'));   // 0.17 MW.1173: absent = our rule
  const listed = fromTable && INCH_CLEARANCE_TABLE[s];
  const d = listed ? round(listed[k] * 25.4) : inchClearance(s)[k];
  switch (f.kind) {
    case 'simple': case 'nut': return f.kind === 'nut' ? null : { d };
    case 'cbore': { const c = INCH_CAP_HEAD[s]; return c ? { d, cboreD: round(c[0] * 25.4 + cboreAllowance(nominalOf(s))), cboreDepth: round(c[1] * 25.4 + CBORE_EXTRA_DEPTH) } : null; }
    case 'csink': return { d, csinkD: round(((fromTable && INCH_FLAT_HEAD_TABLE[s]) || INCH_FLAT_HEAD[s]) * 25.4), csinkAngle: INCH_FLAT_ANGLE };
    case 'insert': { const v = insertHole(s); return v ? { d: v[0], depth: v[1] } : null; }
    default: { const v = selfTapHole(s); return v ? { d: v } : null; }
  }
}
export const isTyped = (f, field) => !!f.typed?.includes(field);

/** Write the table's figures into every sized field not typed over. */
export function applyScrew(f) {
  const v = screwValues(f);
  if (v) for (const [k, x] of Object.entries(v)) if (!isTyped(f, k)) f[k] = x;
  return f;
}
/** The person typed this field: keep it. (Without a screw there is nothing to keep it from.) */
export function typeOver(f, field) {
  if (f.screw && SCREW_FIELDS.includes(field) && !isTyped(f, field)) f.typed = [...(f.typed || []), field];
  return f;
}
export function backToTable(f, field) {
  if (f.typed) { f.typed = f.typed.filter((k) => k !== field); if (!f.typed.length) delete f.typed; }
  return applyScrew(f);
}
/** Pick a screw size (null = none: the numbers stay as they are and the screw leaves the feature). */
export function setScrew(f, size) {
  if (!size) { delete f.screw; delete f.fit; delete f.typed; delete f.clearFrom; return f; }
  if (!isInch(size)) delete f.clearFrom;
  else if (!isInch(f.screw)) f.clearFrom = 'table';   // 0.17 MW.1173: a hole that gets its first inch screw; one that had one keeps its choice
  f.screw = size; f.fit ||= 'normal';
  return applyScrew(f);
}
/** The numbers a nut pocket needs, when the feature has none yet. */
export function nutDefaults(f) {
  f.gap ??= NUT_GAP; f.turn ??= 0;
  f.nutAF ??= round(Math.max(HEX_NUT.M6[0] + 2 * f.gap, (f.d || 0) * 1.7));
  f.nutDepth ??= round(HEX_NUT.M6[1] + f.gap);
  return f;
}
/** Change the hole's type. The screw-only types start at M3 when no screw is picked; an insert hole starts blind, a rivet nut
 *  hole Through all (without a taper, a far side or a print shape, which it does not take). */
export function setHoleKind(f, kind) {
  f.kind = kind;
  if (NEW_KINDS.includes(kind) && !f.screw) { f.screw = 'M3'; f.fit = 'normal'; }
  if (kind === 'nut') nutDefaults(f);
  if (kind === 'insert') f.through = false;
  if (kind === 'rivetnut') { f.through = true; delete f.taper; delete f.far; delete f.printShape; }
  else delete f.grip;
  return applyScrew(f);
}
/**
 * After inputs were written from outside the panel (a script, the feature API): a size given that is not the table's counts
 * as typed over, unless the writer said which ones are (`typed`). Then the table fills the rest.
 */
export function settleScrew(f, given) {
  if (f.type !== 'hole') return f;
  if (f.kind === 'nut') nutDefaults(f);
  if (!f.screw) { if (given.includes('screw')) setScrew(f, null); return f; }
  const v = screwValues(f);
  if (v && !given.includes('typed')) for (const k of given) if (k in v && f[k] !== v[k]) typeOver(f, k);
  return applyScrew(f);
}
