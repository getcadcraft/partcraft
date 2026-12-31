/* SPDX-License-Identifier: Apache-2.0 */
/**
 * threads.js — threads on round faces and modelled (helical) threads (0.5 WL.29; DOM-free).
 *
 * Two things live here:
 *  - the Thread feature's data: a thread on picked cylindrical faces (a shaft: external; a bore: internal), cosmetic by
 *    default (a dashed major diameter and a callout, as tapped holes always had), or modelled as real helical geometry
 *    (for 3D printing);
 *  - the helical solid both the Thread feature and a tapped hole's "Modelled" option build on the mesh kernel (kernel.js).
 *
 *   thread { faces: [FaceRef], form: 'iso' | 'tr' | 'unc' | 'unf' | 'bsw' | 'g' | 'r' | 'rc' | 'rp' | 'npt' | 'acme' | 'photo',
 *            size: 'auto' | 'M10' | 'Tr16x4' | '1/4-20 UNC' | '1/2 BSW' | 'G 1/2' | 'R 1/2' | 'Rc 1/2' | 'Rp 1/2' | '1/2-14 NPT' | '1-5 ACME', length: null (the whole face) | mm,
 *            flip (start at the other end), modelled, clearance (mm, radial), hand: 'right' | 'left' }
 *   hole   + modelled, clearance (written only when modelled is on; a tapped hole's thread)
 *
 * Profiles are the basic profiles: ISO 68-1 (60°, flat crest P/8 at the major diameter, flat root P/4 at the minor
 * diameter D1 = D − 1.0825 P) and ISO 2901 (30° trapezoidal, depth P/2, crest and root flats 0.366 P). The inch families
 * (0.14 MW.254): Unified (ASME B1.1) has the ISO basic shape; Whitworth (BS 84) is 55°, depth 0.640327 P, crests and roots
 * rounded with radius 0.137329 P (drawn as short straight pieces); Acme general purpose (ASME B1.5) is 29°, depth P/2.
 * G pipe threads (0.15 MW.730, ISO 228-1, parallel) have the Whitworth form; their sizes are pipe names, not diameters.
 * Rp (MW.1754) is the parallel inside pipe thread of ISO 7-1, in a bore only: Whitworth form, the gauge-plane diameters
 * (the Rc ones, which are G's), no taper and no gauge-length offset.
 * Tapered pipe threads (0.15 MW.761): R (shaft) and Rc (bore) of ISO 7-1 have the Whitworth form, NPT (both) is 60° with a
 * depth of 0.8 P. They taper 1:16 on the diameter from the thread's start (the open end of the face): a shaft grows, a bore
 * narrows. R and Rc have the basic diameters at the gauge length from the small end of the shaft, which is the mouth of the
 * fitting; NPT has its pitch diameter E0 at the pipe end and E1 = E0 + L1/16 at the mouth of the fitting. Sealing faces
 * and dryseal threads are not built.
 *
 * Square, buttress and round (0.14 MW.194) have no table and no standard: a pitch, a depth and a groove width (along the
 * axis at the crest diameter), each with our own proportion when empty (`customSpec`). Their diameter is the face's: a
 * shaft's face is the crest, a bore's face the root of the screw (the hole to be threaded). `starts` (any shape, 1 to 8):
 * that many grooves, the screw advancing pitch × starts a turn.
 *   thread + pitch, depth, groove (mm; absent = the proportion), starts (absent = 1), flipFlank (buttress)
 *
 * 0.14 MW.412: `relief: { width?, dia?, radius? }` (mm; absent = no groove; a field absent = our starting value) turns a
 * relief groove at the far end of the thread's run (`reliefSpec`); the thread is shortened by its width.
 *
 * A modelled thread
 * is that profile moved `clearance` inward (a shaft) or outward (a bore), so printed parts fit; 0 = the basic profile.
 *
 * The solid: a thread is unchanged by a screw motion (turn θ, advance P·θ/2π), so its cross-section square to the axis,
 * extruded with a twist of 360° per pitch (manifold-3d `CrossSection.extrude(h, n, twist)`), is the helical solid itself:
 * `boltSection` is that cross-section (r(θ) = the profile at u = −P·θ/2π, every profile corner on a vertex), `boltSolid`
 * extrudes it along +z. A bore's thread is cut by the mating bolt's shape; a shaft's by a tube less that shape.
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';
import { parseClass, classFor, classLimits, classCorners, classList } from './thread-class.js';   // 0.16 MW.1135

// the type's name for people, read when shown (a getter: never translated at import)
export const THREAD_LABELS = { get thread() { return t('model.feature.thread'); } };
export const THREAD_BASE = { thread: 'Thread' };
export const THREAD_FORMS = ['iso', 'tr', 'unc', 'unf', 'bsw', 'g', 'r', 'rc', 'rp', 'npt', 'acme', 'photo', 'sq', 'buttress', 'round', 'p90'];
/** The shapes with no table: pitch, depth and groove width typed or by our proportions (0.14 MW.194). */
export const CUSTOM_FORMS = ['sq', 'buttress', 'round', 'p90'];
export const MAX_STARTS = 8;
export const startsOf = (f) => f.starts || 1;
/**
 * 0.16 MW.1105: the steepest thread allowed: the lead angle at the outside diameter, atan(lead / (π d)), is at most 45°, so the
 * lead (pitch × starts) is at most π × d. Measured on the helical solid (boltSolid), every form builds closed and a shaft and its
 * bore with the same clearance do not overlap up to exactly this angle, so no form has a lower limit of its own.
 */
export const MAX_LEAD_ANGLE = 45;
export const maxLead = (d) => Math.PI * d;
/** The lead angle in degrees at the outside diameter `d` (mm) for a lead (mm). */
export const leadAngle = (d, lead) => Math.atan(lead / (Math.PI * d)) * 180 / Math.PI;
/** True when the lead is no steeper than 45° at the outside diameter (a hair of slack for rounding of typed numbers). */
export const leadOk = (d, lead) => lead <= maxLead(d) * (1 + 1e-9);
/** The families with inch names and threads per inch (0.14 MW.254; 'g' 0.15 MW.730, whose diameters are listed in mm; 'r', 'rc', 'npt' 0.15 MW.761, tapered; 'rp' MW.1754, parallel). */
export const INCH_FORMS = ['unc', 'unf', 'bsw', 'g', 'r', 'rc', 'rp', 'npt', 'acme'];
export const TAPER_FORMS = ['r', 'rc', 'npt'];
/** A tapered pipe thread's radius change per mm of axis: 1:16 on the diameter. */
export const TAPER_PER_MM = 1 / 32;
/** The radius change per mm from the thread's start into the part: a shaft grows, a bore narrows; 0 for a parallel thread. */
export const taperOf = (form, external) => (TAPER_FORMS.includes(form) ? (external ? TAPER_PER_MM : -TAPER_PER_MM) : 0);
/**
 * 0.17 MW.1173: a thread that follows a cone. The half angle (degrees) a cone may have; a pipe thread takes only its own taper
 * (atan of TAPER_PER_MM), to within CONE_PIPE_TOL. `k` = the cone's radius change per mm from the thread's start into the part.
 */
export const CONE_MIN = 0.5, CONE_MAX = 15, CONE_PIPE_TOL = 0.1;
const deg = (k) => Math.atan(k) * 180 / Math.PI;
/** Why this form cannot be cut on a cone of slope `k` (on the side `external`), as [key, vars], or null. */
export function coneProblem(form, k, external) {
  const a = deg(Math.abs(k));
  if (form === 'rp') return ['thread.err.cone_rp', {}];   // MW.1754: a parallel thread of a pipe joint, never along a cone
  if (TAPER_FORMS.includes(form)) {
    const own = taperOf(form, external);
    return Math.sign(k) === Math.sign(own) && Math.abs(a - deg(TAPER_PER_MM)) <= CONE_PIPE_TOL ? null : ['thread.err.cone_pipe', { angle: +a.toFixed(2), own: +deg(TAPER_PER_MM).toFixed(2) }];
  }
  return a < CONE_MIN - 1e-6 || a > CONE_MAX + 1e-6 ? ['thread.err.cone_angle', { angle: +a.toFixed(2), min: CONE_MIN, max: CONE_MAX }] : null;
}
/** The cone's thin end of the run must be wider than the thread is deep (on the face and at the thread's minor diameter). */
export function coneThinProblem(g, k, rStart, len) {
  const depth = (g.d - g.d1) / 2, drop = Math.min(0, k * len), rThin = rStart + drop, core = g.d1 / 2 + drop;
  return rThin > depth && core > depth / 2 ? null : ['thread.err.cone_thin', { d: +(2 * Math.max(0, rThin)).toFixed(2), depth: +depth.toFixed(2) }];
}
export const THREAD_HANDS = ['right', 'left'];
/** A modelled thread's default radial clearance (mm): a common fit for printed parts. */
export const DEFAULT_CLEARANCE = 0.1;
export const THREAD_DEFAULTS = { thread: () => ({ faces: [], form: 'iso', size: 'auto', length: null, flip: false, modelled: false, clearance: DEFAULT_CLEARANCE, hand: 'right' }) };

/*
 * 0.14 MW.176: the part's Print clearance (part.printClearance, mm per side; absent = none). A thread or tapped hole with
 * followClearance takes it; its own `clearance` always holds the number that is built, so every reader of a feature (and an
 * older PartCraft, which keeps neither field) builds the same. A clearance driven by an equation is left to the equation.
 */
export const PRINT_CLEARANCE_MAX = 2;
export const goodPrintClearance = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= PRINT_CLEARANCE_MAX;
export const followers = (part) => part.features.filter((f) => f.followClearance && !(part.params?.links || []).some((l) => l.target === f.id + '.clearance'));
/*
 * 0.14 MW.552: a plain hole (any kind but tapped, whose thread already follows) with followHole takes the part's Print clearance as
 * holeGap (mm per side, the number that is built). Each diameter made = drawn + 2 holeGap; depths stay. The feature keeps the drawn sizes.
 */
export const holeFollowers = (part) => part.features.filter((f) => f.type === 'hole' && f.followHole === true && f.kind !== 'tapped');
/** The sizes of a hole as built: every diameter (and the nut's width across flats) larger by twice holeGap; the same feature when it does not follow. */
export function holeMade(f) {
  const g = f.followHole === true && f.kind !== 'tapped' && f.holeGap > 0 ? 2 * f.holeGap : 0;
  if (!g) return f;
  const m = { ...f, d: f.d + g };
  for (const k of ['cboreD', 'csinkD', 'farD', 'nutAF']) if (typeof f[k] === 'number') m[k] = f[k] + g;
  return m;
}
/** The size made for one drawn diameter of hole f (64-bit sum, as built). */
export const madeSize = (f, drawn) => (f.followHole === true && f.kind !== 'tapped' && f.holeGap > 0 ? drawn + 2 * f.holeGap : drawn);
/** A file's hole: followHole and holeGap are kept only together and in range. */
export function readHoleGap(f, g) {
  if (f.followHole !== true) return;
  if (!num(f.holeGap, 0, PRINT_CLEARANCE_MAX)) throw new Error(t('thread.file.bad.clearance', { name: g.name }));
  g.followHole = true; g.holeGap = f.holeGap;
}
/** An older PartCraft would build such a hole at the drawn size, silently smaller: the file needs the newer version. */
export const usesHoleGap = (part) => part.features.some((f) => f.type === 'hole' && f.followHole === true && f.kind !== 'tapped' && f.holeGap > 0);
/** The following threads take the part's number; the following holes take holeValue (default: the same) → how many changed. */
export function syncClearance(part, value = part.printClearance, holeValue = value) {
  let n = 0;
  if (value === undefined) return n;
  for (const f of followers(part)) if (f.clearance !== value) { f.clearance = value; n++; }
  for (const f of holeFollowers(part)) if (f.holeGap !== holeValue) { f.holeGap = holeValue; n++; }
  return n;
}
/** Set (a number) or remove (null) the part's Print clearance; followers take it, or the usual default when it is removed. */
export function setPrintClearance(part, value) {
  if (value === null || value === undefined) {
    if (part.printClearance === undefined) return 0;
    delete part.printClearance;
    return syncClearance(part, DEFAULT_CLEARANCE, 0);
  }
  if (!goodPrintClearance(value)) throw new Error('Bad print clearance ' + value);   // i18n-ignore: developer error (the window checks it first)
  part.printClearance = value;
  return syncClearance(part);
}

registerParamField('thread', 'length', { get label() { return t('thread.param.length'); }, kind: 'length', min: 1e-3, max: 1e5 });
registerParamField('thread', 'clearance', { get label() { return t('thread.param.clearance'); }, kind: 'length', min: 0, max: 5 });

/** ISO 261 coarse pitches, M1.6–M64: { size: [nominal d, pitch] }. */
export const ISO_METRIC = {
  'M1.6': [1.6, 0.35], M2: [2, 0.4], 'M2.5': [2.5, 0.45], M3: [3, 0.5], 'M3.5': [3.5, 0.6], M4: [4, 0.7], M5: [5, 0.8], M6: [6, 1],
  M8: [8, 1.25], M10: [10, 1.5], M12: [12, 1.75], M14: [14, 2], M16: [16, 2], M18: [18, 2.5], M20: [20, 2.5], M22: [22, 2.5],
  M24: [24, 3], M27: [27, 3], M30: [30, 3.5], M33: [33, 3.5], M36: [36, 4], M39: [39, 4], M42: [42, 4.5], M45: [45, 4.5],
  M48: [48, 5], M52: [52, 5], M56: [56, 5.5], M60: [60, 5.5], M64: [64, 6],
};
/**
 * 0.16 MW.1171: ISO 261 fine pitches (one per diameter, M6 to M36), for the threaded rod, printed screws and nuts. They are
 * in ISO_METRIC as properties that are not listed (Object.keys skips them), so the Thread feature's own size list, Fit to the
 * face and a hole's sizes stay as they were, while a Thread step naming one resolves. Typed by hand: proof before a release.
 */
export const ISO_METRIC_FINE = {
  'M6×0.75': [6, 0.75], 'M8×1': [8, 1], 'M10×1.25': [10, 1.25], 'M12×1.25': [12, 1.25], 'M14×1.5': [14, 1.5], 'M16×1.5': [16, 1.5],
  'M18×1.5': [18, 1.5], 'M20×1.5': [20, 1.5], 'M22×1.5': [22, 1.5], 'M24×2': [24, 2], 'M27×2': [27, 2], 'M30×2': [30, 2], 'M33×2': [33, 2], 'M36×3': [36, 3],
};
for (const [k, v] of Object.entries(ISO_METRIC_FINE)) Object.defineProperty(ISO_METRIC, k, { value: v, enumerable: false, writable: true, configurable: true });
/** ISO 2904 trapezoidal threads, the preferred pitch of each diameter 8–60: { size: [nominal d, pitch] }. */
export const ISO_TRAPEZOIDAL = {
  Tr8x1_5: [8, 1.5], Tr10x2: [10, 2], Tr12x3: [12, 3], Tr14x3: [14, 3], Tr16x4: [16, 4], Tr18x4: [18, 4], Tr20x4: [20, 4],
  Tr22x5: [22, 5], Tr24x5: [24, 5], Tr26x5: [26, 5], Tr28x5: [28, 5], Tr30x6: [30, 6], Tr32x6: [32, 6], Tr36x6: [36, 6],
  Tr40x7: [40, 7], Tr44x7: [44, 7], Tr48x8: [48, 8], Tr52x8: [52, 8], Tr60x9: [60, 9],
};

/*
 * Inch sizes (0.14 MW.254): [size, major diameter in inches, threads per inch], as the standards list them. Numbered sizes
 * are 0.060 + 0.013 N inch. Kept in inches; millimetres are made with exactly 25.4 below, nothing rounded.
 * Typed by hand without the standards' documents at hand: proof each row against them before relying on a release.
 */
const numbered = (n) => (60 + 13 * n) / 1000;   // sizes #0 … #12
export const INCH_THREADS = {
  // ASME B1.1, Unified coarse thread series, #1 to 4 in (the series has no #0)
  unc: { source: 'ASME B1.1', rows: [
    ['#1', numbered(1), 64], ['#2', numbered(2), 56], ['#3', numbered(3), 48], ['#4', numbered(4), 40], ['#5', numbered(5), 40], ['#6', numbered(6), 32],
    ['#8', numbered(8), 32], ['#10', numbered(10), 24], ['#12', numbered(12), 24], ['1/4', 1 / 4, 20], ['5/16', 5 / 16, 18], ['3/8', 3 / 8, 16],
    ['7/16', 7 / 16, 14], ['1/2', 1 / 2, 13], ['9/16', 9 / 16, 12], ['5/8', 5 / 8, 11], ['3/4', 3 / 4, 10], ['7/8', 7 / 8, 9],
    ['1', 1, 8], ['1-1/8', 9 / 8, 7], ['1-1/4', 5 / 4, 7], ['1-3/8', 11 / 8, 6], ['1-1/2', 3 / 2, 6], ['1-3/4', 7 / 4, 5],
    ['2', 2, 4.5], ['2-1/4', 9 / 4, 4.5], ['2-1/2', 5 / 2, 4], ['2-3/4', 11 / 4, 4], ['3', 3, 4], ['3-1/4', 13 / 4, 4],
    ['3-1/2', 7 / 2, 4], ['3-3/4', 15 / 4, 4], ['4', 4, 4],
  ] },
  // ASME B1.1, Unified fine thread series, #0 to 1-1/2 in (where the series ends)
  unf: { source: 'ASME B1.1', rows: [
    ['#0', numbered(0), 80], ['#1', numbered(1), 72], ['#2', numbered(2), 64], ['#3', numbered(3), 56], ['#4', numbered(4), 48], ['#5', numbered(5), 44],
    ['#6', numbered(6), 40], ['#8', numbered(8), 36], ['#10', numbered(10), 32], ['#12', numbered(12), 28], ['1/4', 1 / 4, 28], ['5/16', 5 / 16, 24],
    ['3/8', 3 / 8, 24], ['7/16', 7 / 16, 20], ['1/2', 1 / 2, 20], ['9/16', 9 / 16, 18], ['5/8', 5 / 8, 18], ['3/4', 3 / 4, 16],
    ['7/8', 7 / 8, 14], ['1', 1, 12], ['1-1/8', 9 / 8, 12], ['1-1/4', 5 / 4, 12], ['1-3/8', 11 / 8, 12], ['1-1/2', 3 / 2, 12],
  ] },
  // BS 84, British Standard Whitworth, 1/8 to 4 in
  bsw: { source: 'BS 84', rows: [
    ['1/8', 1 / 8, 40], ['3/16', 3 / 16, 24], ['1/4', 1 / 4, 20], ['5/16', 5 / 16, 18], ['3/8', 3 / 8, 16], ['7/16', 7 / 16, 14],
    ['1/2', 1 / 2, 12], ['9/16', 9 / 16, 12], ['5/8', 5 / 8, 11], ['11/16', 11 / 16, 11], ['3/4', 3 / 4, 10], ['7/8', 7 / 8, 9],
    ['1', 1, 8], ['1-1/8', 9 / 8, 7], ['1-1/4', 5 / 4, 7], ['1-1/2', 3 / 2, 6], ['1-3/4', 7 / 4, 5], ['2', 2, 4.5],
    ['2-1/4', 9 / 4, 4], ['2-1/2', 5 / 2, 4], ['2-3/4', 11 / 4, 3.5], ['3', 3, 3.5], ['3-1/4', 13 / 4, 3.25], ['3-1/2', 7 / 2, 3.25],
    ['3-3/4', 15 / 4, 3], ['4', 4, 3],
  ] },
  // ASME B1.5, general purpose Acme, the standard series 1/4 to 5 in
  acme: { source: 'ASME B1.5', rows: [
    ['1/4', 1 / 4, 16], ['5/16', 5 / 16, 14], ['3/8', 3 / 8, 12], ['7/16', 7 / 16, 12], ['1/2', 1 / 2, 10], ['5/8', 5 / 8, 8],
    ['3/4', 3 / 4, 6], ['7/8', 7 / 8, 6], ['1', 1, 5], ['1-1/8', 9 / 8, 5], ['1-1/4', 5 / 4, 5], ['1-3/8', 11 / 8, 4],
    ['1-1/2', 3 / 2, 4], ['1-3/4', 7 / 4, 4], ['2', 2, 4], ['2-1/4', 9 / 4, 3], ['2-1/2', 5 / 2, 3], ['2-3/4', 11 / 4, 3],
    ['3', 3, 2], ['3-1/2', 7 / 2, 2], ['4', 4, 2], ['4-1/2', 9 / 2, 2], ['5', 5, 2],
  ] },
};
/*
 * 0.15 MW.730: G pipe threads (ISO 228-1, parallel): [size, major diameter in mm, threads per inch]. The size is a pipe
 * name, not the diameter (G 1/2 is 20.955 mm). Pitch 25.4 / tpi; the depths are those of the Whitworth form (tableDims).
 * Typed by hand without the standard's document at hand: proof each row against it before relying on a release.
 */
export const PIPE_G_THREADS = [
  ['1/16', 7.723, 28], ['1/8', 9.728, 28], ['1/4', 13.157, 19], ['3/8', 16.662, 19], ['1/2', 20.955, 14], ['5/8', 22.911, 14],
  ['3/4', 26.441, 14], ['7/8', 30.201, 14], ['1', 33.249, 11], ['1 1/8', 37.897, 11], ['1 1/4', 41.91, 11], ['1 1/2', 47.803, 11],
  ['1 3/4', 53.746, 11], ['2', 59.614, 11], ['2 1/4', 65.71, 11], ['2 1/2', 75.184, 11], ['2 3/4', 81.534, 11], ['3', 87.884, 11],
  ['3 1/2', 100.33, 11], ['4', 113.03, 11], ['5', 138.43, 11], ['6', 163.83, 11],
];
/*
 * 0.15 MW.761: R and Rc (ISO 7-1) sizes: [size, gauge length from the small end in mm]. Their diameters and threads per
 * inch are the G table's. NPT (ASME B1.20.1): [size, pipe outside diameter in inches, threads per inch, hand-tight
 * engagement L1 in inches]. Typed by hand without the standards' documents at hand: proof each row before relying on it.
 * MW.1850: the rows 8 to 24 agree with public NPT charts, whose E1 (= E0 + L1 / 16) confirms each L1. From 14 up the size is the
 * pipe's outside diameter in inches.
 */
export const PIPE_R_THREADS = [
  ['1/16', 4.0], ['1/8', 4.0], ['1/4', 6.0], ['3/8', 6.4], ['1/2', 8.2], ['3/4', 9.5], ['1', 10.4], ['1 1/4', 12.7],
  ['1 1/2', 12.7], ['2', 15.9], ['2 1/2', 17.5], ['3', 20.6], ['4', 25.4], ['5', 28.6], ['6', 28.6],
];
export const PIPE_NPT_THREADS = [
  ['1/16', 0.3125, 27, 0.16], ['1/8', 0.405, 27, 0.1615], ['1/4', 0.54, 18, 0.2278], ['3/8', 0.675, 18, 0.24],
  ['1/2', 0.84, 14, 0.32], ['3/4', 1.05, 14, 0.339], ['1', 1.315, 11.5, 0.4], ['1 1/4', 1.66, 11.5, 0.42],
  ['1 1/2', 1.9, 11.5, 0.42], ['2', 2.375, 11.5, 0.436], ['2 1/2', 2.875, 8, 0.682], ['3', 3.5, 8, 0.766],
  ['3 1/2', 4, 8, 0.821], ['4', 4.5, 8, 0.844], ['5', 5.563, 8, 0.937], ['6', 6.625, 8, 0.958],
  ['8', 8.625, 8, 1.063], ['10', 10.75, 8, 1.21], ['12', 12.75, 8, 1.36], ['14', 14, 8, 1.562],
  ['16', 16, 8, 1.812], ['18', 18, 8, 2], ['20', 20, 8, 2.125], ['24', 24, 8, 2.375],
];
/** NPT's pitch diameter at the pipe end, inches: E0 = D − (0.05 D + 1.1) p. */
export const nptE0 = (D, tpi) => D - (0.05 * D + 1.1) / tpi;
const gRow = (size) => PIPE_G_THREADS.find((r) => r[0] === size);
const rTable = (word) => Object.fromEntries(PIPE_R_THREADS.map(([size]) => [`${word} ${size}`, [gRow(size)[1], 25.4 / gRow(size)[2]]]));   // i18n-ignore: thread designations
const nptName = (size, tpi) => `${size}-${tpi} NPT`;   // i18n-ignore: a thread designation
// NPT's listed d: the major diameter at the pipe end, E0 + 0.8 p
const nptTable = Object.fromEntries(PIPE_NPT_THREADS.map(([size, D, tpi]) => [nptName(size, tpi), [(nptE0(D, tpi) + 0.8 / tpi) * 25.4, 25.4 / tpi]]));
/** The gauge length (mm from a shaft's small end) of an R or Rc size; NPT: the hand-tight engagement L1 (mm). */
export function gaugeLength(form, size) {
  if (form === 'npt') { const row = PIPE_NPT_THREADS.find((r) => nptName(r[0], r[2]) === size); return row ? row[3] * 25.4 : null; }
  if (form !== 'r' && form !== 'rc') return null;
  return PIPE_R_THREADS.find((r) => size === `${form === 'r' ? 'R' : 'Rc'} ${r[0]}`)?.[1] ?? null;   // i18n-ignore: thread designations
}
/** How much the major diameter at the thread's start differs from the listed d, for a shaft (true) or a bore (false). */
function startOffset(form, size, external) {
  if (external === undefined || !TAPER_FORMS.includes(form)) return 0;
  if (form === 'r' && external) return -gaugeLength(form, size) / 16;
  if (form === 'npt' && !external) return gaugeLength(form, size) / 16;
  return 0;
}
const gTable = Object.fromEntries(PIPE_G_THREADS.map(([size, d, tpi]) => [`G ${size}`, [d, 25.4 / tpi]]));   // i18n-ignore: a thread designation
/** An inch size as its family writes it: "1/4-20 UNC", "1/2 BSW", "1-5 ACME". */
const inchName = (form, size, tpi) => (form === 'bsw' ? `${size} BSW` : `${size}-${tpi} ${form.toUpperCase()}`);   // i18n-ignore: a thread designation
const inchTable = (form) => Object.fromEntries(INCH_THREADS[form].rows.map(([size, inch, tpi]) => [inchName(form, size, tpi), [inch * 25.4, 25.4 / tpi]]));
/*
 * 0.15 MW.665: screw-in threads of photographic lens filters, [nominal d, pitch] in mm, on the ISO metric 60° profile.
 * Only the diameters with one usual pitch are listed; any other can be added under Your sizes as ISO metric.
 */
const photoRows = (pitch, list) => list.map((d) => [`M${d}×${pitch}`, [d, pitch]]);   // i18n-ignore: thread designations
export const PHOTO_FILTER = Object.fromEntries([
  ...photoRows(0.5, [25, 25.5, 27, 28, 30, 30.5, 34, 35.5]), ...photoRows(0.75, [37]), ...photoRows(0.5, [39, 40.5]),
  ...photoRows(0.75, [43, 46, 49, 52, 55, 58, 62, 67, 72, 77, 82]), ...photoRows(1, [86, 95, 105]),
]);
export const THREAD_TABLES = { photo: PHOTO_FILTER, iso: ISO_METRIC, tr: ISO_TRAPEZOIDAL, unc: inchTable('unc'), unf: inchTable('unf'), bsw: inchTable('bsw'), g: gTable, r: rTable('R'), rc: rTable('Rc'), rp: rTable('Rp'), npt: nptTable, acme: inchTable('acme') };
export const THREAD_SOURCES = { iso: 'ISO 68-1 basic profile, ISO 261 coarse pitches', tr: 'ISO 2901 basic profile, ISO 2904 pitches',
  unc: 'ASME B1.1, Unified coarse (UNC)', unf: 'ASME B1.1, Unified fine (UNF)', bsw: 'BS 84, British Standard Whitworth', acme: 'ASME B1.5, general purpose Acme',   // i18n-ignore: standard names (data)
  g: 'ISO 228-1, pipe threads where pressure-tight joints are not made on the threads (G)',   // i18n-ignore: standard name (data)
  r: 'ISO 7-1, pipe threads where pressure-tight joints are made on the threads (R, taper external)',   // i18n-ignore: standard name (data)
  rc: 'ISO 7-1, pipe threads where pressure-tight joints are made on the threads (Rc, taper internal)',   // i18n-ignore: standard name (data)
  rp: 'ISO 7-1, pipe threads where pressure-tight joints are made on the threads (Rp, parallel internal)',   // i18n-ignore: standard name (data)
  npt: 'ASME B1.20.1, general purpose taper pipe thread (NPT)',   // i18n-ignore: standard name (data)
  get photo() { return t('thread.ui.source_photo'); },
  // 0.14 MW.194: our proportions, not a standard
  get sq() { return t('thread.ui.source_ours'); }, get buttress() { return t('thread.ui.source_ours'); }, get round() { return t('thread.ui.source_ours'); } };
/** 0.14 MW.508: the sizes of your own now in THREAD_TABLES (thread-sizes.js keeps them): name → { name, form, d, pitch, unit, starts, note, where }. */
export const USER_SIZES = new Map();
/** A size written as its person named it (a size of your own), not as a built-in designation. */
export const isUserSize = (form, size) => USER_SIZES.get(size)?.form === form;
/** An inch size's family: "1/4-20 UNC" → 'unc'; null for any other text. */
export const inchFormOf = (size) => {
  const own = USER_SIZES.get(size)?.form;   // MW.1850: a size of your own keeps its family when a built-in pipe size has the same name
  return INCH_FORMS.includes(own) ? own : INCH_FORMS.find((form) => Object.hasOwn(THREAD_TABLES[form], size)) ?? null;
};
/** The size of a family whose major diameter is nearest to d mm (for changing a tapped hole's family). */
export const nearestSize = (form, d) => Object.entries(THREAD_TABLES[form]).reduce((a, b) => (Math.abs(b[1][0] - d) < Math.abs(a[1][0] - d) ? b : a))[0];
/** How a size is written: "M10", "Tr16×4" (the key Tr8x1_5 → Tr8×1.5). */
export const sizeLabel = (form, size) => (form === 'tr' && !isUserSize(form, size) ? size.replace('x', '×').replace('_', '.') : size);

// flanks of the three shapes, from square to the axis: how far they lean along it over the whole depth, per mm of depth
const STEEP = Math.tan(7 * Math.PI / 180), ROUND_HALF = 15 * Math.PI / 180;
// p90 (0.16 MW.1135): a symmetric V, each flank 45° to the axis, so the lean over both flanks is twice the depth; crest and root flats p/8
const FLANKS = { sq: 0, buttress: STEEP + 1, round: 2 * Math.tan(ROUND_HALF), p90: 2 };
const DEPTH_OF_PITCH = { sq: 0.5, buttress: 0.6, round: 0.5, p90: 0.375 };

/** "Fit to the face" pitch of a shape with no table: the trapezoidal pitch of the nearest diameter, else 0.1 d (to 0.5). */
export function autoPitch(d) {
  const rows = Object.values(ISO_TRAPEZOIDAL);
  if (d >= rows[0][0] - 1e-6 && d <= rows[rows.length - 1][0] + 1e-6) return rows.reduce((a, b) => (Math.abs(b[0] - d) < Math.abs(a[0] - d) ? b : a))[1];
  return Math.max(0.5, Math.round(0.2 * d) / 2);
}

/**
 * A square, buttress or round thread on a face of diameter `dia` → { spec } or { error } (words). spec stands where a
 * table size stands (threadDims, profileCorners, threadTool, threadCallout): { d, p, depth, groove, bore, flip }.
 */
export function customSpec(f, dia, external) {
  const p = f.pitch ?? autoPitch(dia), depth = f.depth ?? DEPTH_OF_PITCH[f.form] * p, lean = depth * FLANKS[f.form];
  const no = (key, vars) => ({ error: t(key, vars) });
  if (!(depth < dia / 4)) return no('thread.err.depth', { depth: fmt(depth), max: fmt(dia / 4), d: fmt(dia) });
  if (!(lean < p)) return no('thread.err.depth_flanks', { depth: fmt(depth), pitch: fmt(p) });
  const groove = f.groove ?? (f.form === 'sq' ? p / 2 : (p + lean) / 2);
  if (!(groove < p - 1e-9)) return no('thread.err.groove_wide', { groove: fmt(groove), pitch: fmt(p) });
  if (!(groove >= lean - 1e-9 && groove > 1e-9)) return no('thread.err.groove_narrow', { groove: fmt(groove), min: fmt(lean), depth: fmt(depth) });
  return { spec: { d: external ? dia : dia + 2 * depth, p, depth, groove, bore: !external, flip: f.flipFlank === true } };
}

/** The size a Thread feature takes on a face → { size } (a table key, or a custom shape's spec) or { error } (words). */
export function resolveSize(f, dia, external) {
  if (CUSTOM_FORMS.includes(f.form)) { const c = customSpec(f, dia, external); return c.error ? c : { size: c.spec }; }
  if (f.form === 'r' && !external) return { error: t('thread.err.r_bore') };
  if (f.form === 'rc' && external) return { error: t('thread.err.rc_shaft') };
  if (f.form === 'rp' && external) return { error: t('thread.err.rp_shaft') };   // MW.1754
  const size = f.size === 'auto' ? sizeFor(f.form, dia, external) : f.size;
  return size ? { size } : { error: t('thread.err.no_size', { d: String(+dia.toFixed(2)) }) };
}

/**
 * 0.14 MW.412: a thread's relief groove on a face of radius `faceR` → { width, dia, radius } (mm) or { error } (words).
 * `f.relief` holds what was typed; a field left out takes our starting value. These proportions are PartCraft's own, from the
 * pitch; they are not the sizes of any published standard.
 *   width  3 × lead (pitch × starts)
 *   dia    a shaft: the root diameter d1 less 0.3 pitch · a bore: the major diameter d plus 0.3 pitch (a modelled thread's
 *          clearance moves it the same way as the profile)
 *   radius 0.5 pitch for the two inner corners, never more than half the width or the groove's depth below the face
 * g = threadDims(...). full: the face's length; run: the thread's run before the groove (both optional, mm).
 */
export function reliefSpec(f, g, external, faceR, full = Infinity, run = Infinity) {
  const rf = f.relief || {}, no = (key, vars) => ({ error: t(key, vars) });
  const c = f.modelled ? (f.clearance ?? DEFAULT_CLEARANCE) : 0, lead = g.p * startsOf(f);
  const width = rf.width ?? 3 * lead;
  const dia = rf.dia ?? (external ? g.d1 - 2 * c - 0.3 * g.p : g.d + 2 * c + 0.3 * g.p);
  if (!(width > 0) || width > full + 1e-9) return no('thread.err.relief_width', { width: fmt(width), full: fmt(full) });
  if (width > run - g.p + 1e-9) return no('thread.err.relief_short', { width: fmt(width), run: fmt(run), pitch: fmt(g.p) });
  if (external && !(dia < 2 * faceR - 1e-9)) return no('thread.err.relief_shaft', { dia: fmt(dia), face: fmt(2 * faceR) });
  if (external && !(dia > 1e-9)) return no('thread.err.relief_zero', { dia: fmt(dia) });
  if (!external && !(dia > 2 * faceR + 1e-9)) return no('thread.err.relief_bore', { dia: fmt(dia), face: fmt(2 * faceR) });
  const depth = Math.abs(dia / 2 - faceR);
  return { width, dia, radius: Math.min(rf.radius ?? 0.5 * g.p, width / 2, depth) };
}

/** 0.16 MW.1455: which ends of a thread's run may be chamfered. */
export const CHAMFER_ENDS = ['start', 'far', 'both'];
export const CHAMFER_ANGLES = [15, 75];
/** The starting sizes of an end chamfer: the thread's depth and a tenth of the pitch, 45°. Our own, not a standard's. g = threadDims(...). */
export const chamferStart = (g) => ({ size: (g.d - g.d1) / 2 + g.p / 10, angle: 45 });

/**
 * 0.16 MW.1455: a thread's end chamfers on a face of radius `faceR` → { start, far, size, angle } (size: mm across the radius,
 * angle: degrees from the axis) or { error } (words). `f.chamfer` holds what was typed; a field left out takes chamferStart.
 * "start" is where the thread begins, "far" the other end of its run. full: the face's length; run: the thread's run before
 * a relief groove (the same numbers reliefSpec is given). Whether the start is open is the kernel's test.
 */
export function chamferSpec(f, g, external, faceR, full = Infinity, run = Infinity) {
  const cf = f.chamfer || {}, no = (key, vars) => ({ error: t(key, vars) });
  if (f.cone === true || TAPER_FORMS.includes(f.form)) return no('thread.err.chamfer_cone');
  const start = cf.ends === 'start' || cf.ends === 'both', far = cf.ends === 'far' || cf.ends === 'both';
  const def = chamferStart(g), size = cf.size ?? def.size, angle = cf.angle ?? def.angle;
  if (far && f.relief !== undefined) return no('thread.err.chamfer_relief');
  if (far && run < full - 1e-6) return no('thread.err.chamfer_short', { run: fmt(run), full: fmt(full) });
  if (!(angle >= CHAMFER_ANGLES[0] && angle <= CHAMFER_ANGLES[1])) return no('thread.err.chamfer_angle', { angle: fmt(angle), min: CHAMFER_ANGLES[0], max: CHAMFER_ANGLES[1] });
  // a shaft keeps at least a quarter of its radius at the end; a bore's mouth opens to twice the bore at most
  const max = external ? 0.75 * faceR : faceR;
  if (!(size > 0 && size <= max + 1e-9)) return no(external ? 'thread.err.chamfer_shaft' : 'thread.err.chamfer_bore', { size: fmt(size), max: fmt(max) });
  const long = size / Math.tan(angle * Math.PI / 180), room = f.relief !== undefined ? run - (f.relief.width ?? 3 * g.p * startsOf(f)) : run;
  if (long * (start && far ? 2 : 1) > room + 1e-9) return no('thread.err.chamfer_long', { long: fmt(long), run: fmt(Math.max(0, room)) });
  return { start, far, size, angle };
}

/**
 * The half section of one chamfer as three corners [r, z] in the thread's frame: a triangle between the cone and a wall just
 * outside a shaft's facets (just inside a bore's). z: the end's height; inward: +1 the thread runs on up from it, −1 down.
 * The cone runs a little past the end so the cut is clean. → { pts, apex: the height of the cone's point, open: +1 | −1 }
 */
export function chamferSection({ external, faceR, size, angle, z, inward, pitch, segments = 64, faceSegments = 64 }) {
  const s = external ? 1 : -1, k = Math.tan(angle * Math.PI / 180);
  const atEnd = faceR - s * size;
  const wall = external ? faceR * (1 + 1e-3) / Math.cos(Math.PI / Math.max(8, segments)) : faceR * Math.cos(Math.PI / Math.max(8, faceSegments)) * (1 - 1e-3);
  const reach = s * (wall - atEnd) / k, past = Math.min(0.05 * pitch, 0.5 * atEnd / k);
  return { pts: [[atEnd - s * past * k, z - inward * past], [wall, z + inward * reach], [wall, z - inward * past]], apex: z - s * inward * atEnd / k, open: s * inward };
}

/** 0.16 MW.1455: one end chamfer as a ring cutter in the thread's own frame (axis +z), on the mesh kernel. → a Manifold */
export function chamferRing(M, T, spec) {
  return T(T(new M.CrossSection([chamferSection(spec).pts], 'EvenOdd')).revolve(Math.max(24, spec.segments || 64)));
}

/** The profile of a square, buttress or round thread over one pitch (crest first, as the table shapes). */
function customCorners(form, s, shift) {
  const R = s.d / 2 + shift, r = s.d / 2 - s.depth + shift, p = s.p, h = s.depth;
  // square and (nearly square) buttress flanks gain nothing from a radial move: a bore's thread also moves them along
  // the axis, so a printed pair has play on both flanks. A shaft keeps the groove as typed.
  const along = shift > 0 && form !== 'round' && form !== 'p90' ? Math.min(shift, 0.49 * (s.groove - h * FLANKS[form])) : 0;
  const a = Math.max(0, along), c = p - s.groove + a;   // the crest runs a past each side of its own width
  let out;
  if (form === 'sq') out = [[0, R], [c, R], [c, r], [p - a, r], [p - a, R], [p, R]];
  else if (form === 'buttress') out = [[0, R], [c, R], [c + h * STEEP, r], [p - h - a, r], [p - a, R], [p, R]];
  else if (form === 'p90') out = [[0, R], [c, R], [c + h, r], [p - h, r], [p, R]];   // the groove is root flat + 2 × depth: both flanks at 45°
  else out = roundCorners(R, r, p, p - s.groove, s.groove, h);
  out = distinct(out, p);
  // buttress: the steep flank faces away from the start on a shaft, toward it on a bore, so the same settings pair up
  if (form === 'buttress' && s.flip !== s.bore) out = out.map(([u, v]) => [p - u, v]).reverse();
  return out;
}

/** Round: the 30° trapezoid with each corner rounded by the largest arc tangent to its flat and flank. */
function roundCorners(R, r, p, c, groove, h) {
  const a = h * Math.tan(ROUND_HALF), f = groove - 2 * a, flank = h / Math.cos(ROUND_HALF), k = Math.tan((Math.PI / 2 - ROUND_HALF) / 2);
  const tc = Math.min(c / 2, flank / 2), tf = Math.min(f / 2, flank / 2), rc = tc / k, rf = tf / k;
  const half = [[0, R]];
  for (let i = 0; i <= ROUND_STEPS; i++) { const q = Math.PI / 2 - (Math.PI / 2 - ROUND_HALF) * i / ROUND_STEPS; half.push([c / 2 - tc + rc * Math.cos(q), R - rc * (1 - Math.sin(q))]); }
  for (let i = ROUND_STEPS; i >= 0; i--) { const q = Math.PI / 2 - (Math.PI / 2 - ROUND_HALF) * i / ROUND_STEPS; half.push([p / 2 - f / 2 + tf - rf * Math.cos(q), r + rf * (1 - Math.sin(q))]); }
  half.push([p / 2, r]);
  return [...half, ...half.slice(0, -1).reverse().map(([u, v]) => [p - u, v])];
}
const ROUND_STEPS = 6;
/** Corners without the repeated points (two corners at one u with different radii stay: a flank square to the axis). */
const distinct = (all, p) => all.filter((q, i) => i === 0 || q[0] - all[i - 1][0] > 1e-9 * p || Math.abs(q[1] - all[i - 1][1]) > 1e-9 * p);

/** The basic profile's diameters: { d (major), d1 (minor), d2 (pitch), p, depth }. `size`: a table key or a custom spec. */
export function threadDims(form, size, external) {
  if (CUSTOM_FORMS.includes(form)) return size && typeof size === 'object' ? { d: size.d, p: size.p, d1: size.d - 2 * size.depth, d2: size.d - size.depth, depth: size.depth, groove: size.groove } : null;
  const row = THREAD_TABLES[form]?.[size];
  return row ? tableDims(form, row[0] + startOffset(form, size, external), row[1]) : null;
}
/** The basic profile of a table form for a major diameter d and pitch p (mm); also what a size of your own is checked with. */
export function tableDims(form, d, p) {
  // tr, acme: H1 = P/2 · bsw, g: 0.640327 P · iso, unc, unf: 5H/8 with H = √3/2 · P
  // npt: 0.8 P (the pitch diameter midway); r, rc as g
  if (form === 'npt') return { d, p, d1: d - 1.6 * p, d2: d - 0.8 * p, depth: 0.8 * p };
  const pipe = form === 'g' || form === 'r' || form === 'rc' || form === 'rp';
  const flat = form === 'tr' || form === 'acme', whitworth = form === 'bsw' || pipe;
  // g: ISO 228-1 tabulates h to 0.001 mm and takes its diameters from that (G 1/2: minor 20.955 − 2 × 1.162 = 18.631)
  const depth = flat ? p / 2 : pipe ? Math.round(WHITWORTH_DEPTH * p * 1000) / 1000 : whitworth ? WHITWORTH_DEPTH * p : 5 * Math.sqrt(3) / 16 * p;
  return { d, p, d1: d - 2 * depth, d2: flat ? d - p / 2 : whitworth ? d - depth : d - 0.649519 * p, depth };
}

/**
 * The size that fits a round face of diameter `dia`: a shaft wants its major diameter (external), a bore its minor
 * diameter (the tap drill: ≥ D1, below the pitch diameter). → the size key, or null when none is within 12 %.
 */
export function sizeFor(form, dia, external) {
  let best = null, bd = Infinity;
  for (const size of Object.keys(THREAD_TABLES[form] || {})) {
    const g = threadDims(form, size, external ? undefined : false);   // a shaft is picked by the listed (gauge) diameter
    const want = external ? g.d : (g.d1 + g.d2) / 2;   // a bore: between the minor and pitch diameters
    const dd = Math.abs(dia - want);
    if (dd < bd) { bd = dd; best = size; }
  }
  return best !== null && bd <= 0.12 * dia ? best : null;
}

/**
 * The profile over one pitch as (u, r) corners, u ∈ [0, P] along the axis, r the radius; crest first. `shift` moves it
 * radially (− for a shaft's clearance, + for a bore's).
 */
export function profileCorners(form, size, shift = 0, external, cls = null) {
  const g = threadDims(form, size, external);   // external: a tapered thread's profile at its start
  if (!g) return null;
  if (CUSTOM_FORMS.includes(form)) return customCorners(form, size, shift);
  // 0.16 MW.1135: an ISO metric thread made at the middle of its tolerance class (cls absent: the basic profile, as before)
  if (cls && form === 'iso') { const lim = classLimits(g.d, g.p, classFor(cls, external !== false), external !== false); const c = lim && classCorners(g.d, g.p, lim, shift); if (c) return c; }
  const R = g.d / 2 + shift, r = g.d1 / 2 + shift, p = g.p;
  if (form === 'bsw' || form === 'g' || form === 'r' || form === 'rc' || form === 'rp') return whitworthCorners(R, r, p);
  // iso, unc, unf: crest P/8, flank 5P/16, root P/4, flank 5P/16 · tr: crest 0.366P, flank, root 0.366P, flank
  // (flank = P/2·tan 15°) · acme: the same with 14.5°, flats 0.3707P · npt: 60°, depth 0.8P, so flats 0.0381P
  const half = form === 'tr' ? Math.PI / 12 : form === 'acme' ? 14.5 * Math.PI / 180 : 0;
  const crest = form === 'npt' ? p * (0.5 - 0.8 * Math.tan(Math.PI / 6)) : half ? p * (0.5 - Math.tan(half) / 2) : p / 8;
  const root = half || form === 'npt' ? crest : p / 4;
  const flank = (p - crest - root) / 2;
  return [[0, R], [crest, R], [crest + flank, r], [crest + flank + root, r], [p, R]];
}

const WHITWORTH_DEPTH = 0.640327, WHITWORTH_RADIUS = 0.137329, WHITWORTH_HALF = 27.5 * Math.PI / 180, ARC_STEPS = 8;
/**
 * Whitworth over one pitch: half a rounded crest, a flank, the rounded root at P/2, a flank, half the next crest. Each arc
 * (radius 0.137329 P, tangent to the 55° flanks) is ARC_STEPS straight pieces a half.
 */
function whitworthCorners(R, r, p) {
  const rr = WHITWORTH_RADIUS * p;
  const half = [];   // from the arc's apex to where the flank leaves it: [along, back from the apex]
  for (let k = 0; k <= ARC_STEPS; k++) {
    const a = Math.PI / 2 - (Math.PI / 2 - WHITWORTH_HALF) * k / ARC_STEPS;
    half.push([rr * Math.cos(a), rr * (1 - Math.sin(a))]);
  }
  const back = [...half].reverse();
  return [
    ...half.map(([u, s]) => [Math.abs(u) < 1e-12 * p ? 0 : u, R - s]),
    ...back.map(([u, s]) => [p / 2 - u, r + s]),
    ...half.slice(1).map(([u, s]) => [p / 2 + u, r + s]),
    ...back.map(([u, s]) => [Math.abs(u) < 1e-12 * p ? p : p - u, R - s]),
  ];
}

/** The profile's radius at u (any real number; periodic in P). */
export function profileAt(corners, u) {
  const p = corners[corners.length - 1][0];
  const w = ((u % p) + p) % p;
  for (let k = 1; k < corners.length; k++) {
    const [u0, r0] = corners[k - 1], [u1, r1] = corners[k];
    if (w <= u1 + 1e-15) return u1 - u0 < 1e-15 ? r1 : r0 + (r1 - r0) * (w - u0) / (u1 - u0);
  }
  return corners[0][1];
}

/**
 * The thread's cross-section square to the axis at z = 0 as one CCW polygon [[x, y]…]: r(θ) = profile(u) with
 * u = −lead·θ/2π (right hand; left: +), lead = P × starts, every profile corner a vertex, else steps of at most
 * 360/segments degrees. A flank square to the axis (two corners at one u) is a radial edge.
 */
export function boltSection(corners, { hand = 'right', segments = 96, starts = 1 } = {}) {
  const p = corners[corners.length - 1][0];
  const s = hand === 'left' ? 1 : -1;
  const turn = (u) => ((s * u / p) % 1 + 1) % 1;   // the fraction of 1/starts of a turn where u comes round
  const th = new Set([0, 2 * Math.PI]), steps = [];
  for (const [u] of corners) for (let k = 0; k < starts; k++) th.add((turn(u) + k) / starts * 2 * Math.PI);   // θ where u hits a corner
  for (let i = 1; i < corners.length; i++) {
    const [u0, r0] = corners[i - 1], [u1, r1] = corners[i];
    if (u1 - u0 < 1e-12 * p && Math.abs(r1 - r0) > 1e-12 * p) for (let k = 0; k <= starts; k++) steps.push({ a: (turn(u1) + k) / starts * 2 * Math.PI, below: r0, above: r1 });
  }
  const n = Math.ceil(Math.max(24, segments) / starts) * starts;   // a multiple of starts: every start gets the same vertices
  for (let k = 1; k < n; k++) th.add(2 * Math.PI * k / n);
  const list = [...th].sort((a, b) => a - b).filter((a, i, all) => i === 0 || a - all[i - 1] > 1e-9);
  if (2 * Math.PI - list[list.length - 1] < 1e-9) list.pop();
  return list.flatMap((a) => {
    const at = (r) => [r * Math.cos(a), r * Math.sin(a)];
    const j = steps.find((x) => Math.abs(x.a - a) < 1e-9);
    // going round, u falls on a right-hand thread and rises on a left-hand one
    if (j) return s < 0 ? [at(j.above), at(j.below)] : [at(j.below), at(j.above)];
    return [at(profileAt(corners, s * p * a / (2 * Math.PI) * starts))];
  });
}

/**
 * The helical solid (a bolt's shape) from z = 0 to z = h along +z, twisted 360° per lead (pitch × starts); the screw
 * motion keeps the profile phase at z = 0. M = manifold-3d, T = its arena. → a Manifold.
 */
export function boltSolid(M, T, corners, h, { hand = 'right', segments = 96, starts = 1 } = {}) {
  const lead = corners[corners.length - 1][0] * starts;
  const poly = boltSection(corners, { hand: 'right', segments, starts });
  const cs = T(new M.CrossSection([poly], 'Positive'));
  const turns = h / lead;
  const slices = Math.max(1, Math.ceil(turns * Math.max(24, segments)));
  const right = T(cs.extrude(h, slices - 1, 360 * turns));
  // a left-hand thread is the mirror image of a right-hand one (y → −y): manifold triangulates a negative twist's side
  // quads across their fold, ~1e-3 of the volume, so it is never extruded that way
  return hand === 'left' ? T(right.mirror([0, 1, 0])) : right;
}

/**
 * 0.15 MW.761: a tapered helical solid from z = 0 to z = h: boltSolid's section, twisted as it is, its radius changed by
 * taper·(z − z0) mm at every height (the profile stays square to the axis, the pitch is measured along it). Built as its own
 * closed mesh: rings of the section, the two ends fanned from the axis. Left hand is the mirror image, as boltSolid. → Manifold
 */
export function taperSolid(M, T, corners, h, { hand = 'right', segments = 96, starts = 1, taper = TAPER_PER_MM, z0 = 0 } = {}) {
  const lead = corners[corners.length - 1][0] * starts;
  const poly = boltSection(corners, { hand: 'right', segments, starts });
  const n = poly.length, slices = Math.max(1, Math.ceil(h / lead * Math.max(24, segments)));
  const base = poly.map(([x, y]) => [Math.hypot(x, y), Math.atan2(y, x)]);
  const verts = new Float32Array((n * (slices + 1) + 2) * 3), tris = [];
  for (let k = 0; k <= slices; k++) {
    const z = h * k / slices, turn = 2 * Math.PI * z / lead;
    for (let j = 0; j < n; j++) {
      const [r, a] = base[j], R = Math.max(1e-6, r + taper * (z - z0));
      verts.set([R * Math.cos(a + turn), R * Math.sin(a + turn), z], (k * n + j) * 3);
    }
  }
  const c0 = n * (slices + 1), c1 = c0 + 1;
  verts.set([0, 0, 0], c0 * 3); verts.set([0, 0, h], c1 * 3);
  for (let k = 0; k < slices; k++) {
    for (let j = 0; j < n; j++) {
      const a = k * n + j, b = k * n + (j + 1) % n;
      tris.push(a, b, b + n, a, b + n, a + n);
    }
  }
  for (let j = 0; j < n; j++) tris.push(c0, (j + 1) % n, j, c1, slices * n + j, slices * n + (j + 1) % n);
  const solid = T(new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: verts, triVerts: Uint32Array.from(tris) })));
  return hand === 'left' ? T(solid.mirror([0, 1, 0])) : solid;
}

/**
 * A thread's cutting tool in its own frame (axis +z, the thread from z = 0 to z = len): a bore's = the bolt's shape
 * (outward by `clearance`), a shaft's = a tube of radius `outer` less the bolt's shape (inward by `clearance`).
 * ext0 / ext1: how far it carries on past z = 0 / z = len (past an open end, so the cut is clean). → Manifold
 */
export function threadTool(M, T, { form, size, external, len, clearance = 0, hand = 'right', segments = 96, outer = 0, ext0 = 0, ext1 = 0, face = null, starts = 1, cls = null, taper: coneTaper }) {
  // 0.17 MW.1173: a given `taper` (radius per mm, signed as taperOf signs it) is the cone face's own, used in place of the form's
  const cone = coneTaper !== undefined, taper = cone ? coneTaper : taperOf(form, external);
  const corners = profileCorners(form, size, external ? -clearance : clearance, external, cls);
  if (!corners) return null;
  // face { r, segments }: the faceted round face the thread is cut into. A shaft's crest (a bore's root) lying on those
  // facets would leave hundreds of slivers of them, so it moves just inside the facets (a hair, at most their sag)
  if (face && (!taper || cone)) {   // a pipe thread's crest only crosses the facets; on a cone face of the same slope it lies along them, as on a straight one
    const lo = face.r * Math.cos(Math.PI / Math.max(8, face.segments)), eps = 1e-4 * face.r;
    const v = (external ? Math.max : Math.min)(...corners.map((c) => c[1]));   // the radius on the face: the crest or the root
    if (v > lo - eps && v < face.r + eps) {
      const to = external ? lo - eps : face.r + eps;
      for (const c of corners) c[1] = external ? Math.min(c[1], to) : Math.max(c[1], to);
    }
  }
  const h = len + ext0 + ext1;
  // start the bolt one pitch early so the phase at z = 0 stays the same whatever ext0 is (a whole number of turns)
  const p = corners[corners.length - 1][0];
  const pre = Math.ceil(ext0 / p) * p;
  // a tapered shaft's bolt runs a pitch past the tube's end: its own end, built apart, could lie a rounding error short of
  // the tube's and leave a film that parts the shaft from the shoulder
  const whole = len + pre + ext1 + (taper && external ? p : 0);
  const bolt = T(T(taper ? taperSolid(M, T, corners, whole, { hand, segments, starts, taper, z0: pre }) : boltSolid(M, T, corners, whole, { hand, segments, starts })).translate([0, 0, -pre]));
  if (!external) return pre > ext0 + 1e-9 ? T(bolt.trimByPlane([0, 0, 1], -ext0)) : bolt;
  // on a cone the tube leans with the face (`outer` is its radius at z = 0), so it cuts nothing far outside the thin end
  const o0 = cone ? outer - taper * ext0 : outer, grow = cone ? (outer + taper * (len + ext1)) / o0 : 1;
  const ring = T(M.CrossSection.circle(o0, Math.max(24, segments)));
  const tube = T(T(cone ? ring.extrude(h, 0, 0, [grow, grow]) : ring.extrude(h)).translate([0, 0, -ext0]));
  const cut = T(tube.subtract(bolt));
  return cut;
}

/**
 * 0.14 MW.412: the relief groove as a ring cutter in its own frame (axis +z), from z0 to z1: a revolved rectangle whose two
 * inner corners (at the groove floor) are rounded in a few straight pieces. A shaft's ring reaches out past the face's facets
 * (r / cos(π / segments) and a hair), a bore's starts inside them, so no skin of the old face is left. `rounded1` false: no
 * wall at z1 (the groove runs out of an open end), so that corner stays square. → a Manifold
 */
export function reliefRing(M, T, { external, faceR, dia, radius, z0, z1, rounded1 = true, segments = 64, faceSegments = 64 }) {
  const s = external ? 1 : -1, rho = dia / 2, steps = 6;
  const rc = Math.min(radius, (z1 - z0) / 2);
  const far = external ? faceR * (1 + 1e-4) / Math.cos(Math.PI / segments) : faceR * Math.cos(Math.PI / Math.max(8, faceSegments)) * (1 - 1e-3);
  const pts = [[far, z0]];
  const arc = (zEdge, dir, ordered) => {
    const a = [];
    for (let k = 0; k <= steps; k++) { const q = (ordered ? k : steps - k) / steps * Math.PI / 2; a.push([rho + s * rc * (1 - Math.sin(q)), zEdge + dir * rc * (1 - Math.cos(q))]); }
    return a;
  };
  if (rc > 1e-9) pts.push(...arc(z0, 1, true)); else pts.push([rho, z0]);
  if (rounded1 && rc > 1e-9) pts.push(...arc(z1, -1, false)); else pts.push([rho, z1]);
  pts.push([far, z1]);
  return T(T(new M.CrossSection([pts], 'EvenOdd')).revolve(Math.max(24, segments)));
}

/**
 * 0.16 MW.1135: the class a thread is made to, as the side's own class ("6g" typed, a bore reads it as "6G"), or null when it
 * is not made to a class (off, or not an ISO metric thread). A class not typed: the size of your own's class when it has one, else 6g / 6H.
 */
export function classWanted(f, size, external) {
  if (f.toClass !== true || f.form !== 'iso') return null;
  const own = isUserSize(f.form, size) ? USER_SIZES.get(size)[external ? 'clsExt' : 'clsInt'] : null;
  return classFor(f.cls ?? (own && own !== '-' ? own : external ? '6g' : '6H'), external);
}
/** The limits the thread is made to (classLimits for the size of a feature) or null. */
export function classFactsOf(f, size, external) {
  const cls = classWanted(f, size, external), g = cls && threadDims(f.form, size, external);
  return g ? classLimits(g.d, g.p, cls, external) : null;
}
/** The classes that can be typed, for a message. */
export const classesTypable = classList;

/** A thread's designation alone ("M8×1.25", "1/4-20 UNC"), without class or length. */
export function threadName(form, size, external = false) {
  const g = threadDims(form, size);
  if (!g) return '';
  const custom = CUSTOM_FORMS.includes(form), inch = INCH_FORMS.includes(form);
  const name = custom ? t('thread.callout.custom', { shape: t('thread.shape.' + form), d: fmt(g.d), pitch: fmt(g.p) })
    : isUserSize(form, size) || form === 'photo' ? size : form === 'tr' ? sizeLabel(form, size) : inch || size.includes('×') ? size : `${size}×${fmt(g.p)}`;   // i18n-ignore: a thread designation
  return form === 'g' && external ? name + ' A' : name;   // i18n-ignore: ISO 228-1's external tolerance class, part of the designation
}

/**
 * The callout: "M10×1.5 - 6g, thread 20 long", "M10×1.5 - 6H, thread 12 deep", "Tr16×4 - 7e …", "1/4-20 UNC - 2A …",
 * "1-5 ACME - 2G …", "1/2 BSW, thread …", "G 1/2 A, thread …" (a shaft's G thread is class A, a bore's "G 1/2") (an inch left-hand thread says LH), "Square Ø20 × 4 …"; several starts say
 * how many and the lead; modelled ones say so.
 */
export function threadCallout(form, size, { external, length, through = false, modelled = false, hand = 'right', starts = 1, relief = null, toClass = null } = {}) {
  const g = threadDims(form, size);   // the listed diameters (a tapered callout names none of them)
  if (!g) return '';
  const custom = CUSTOM_FORMS.includes(form), inch = INCH_FORMS.includes(form) || custom;
  let name = threadName(form, size, external);
  if (starts > 1) name = t('thread.callout.starts', { size: name, n: starts, lead: fmt(g.p * starts) });
  // i18n-ignore: tolerance classes (ISO, ASME); Whitworth and filter threads are called out without one
  let cls = custom || form === 'photo' ? '' : form === 'tr' ? (external ? '7e' : '7H') : form === 'unc' || form === 'unf' ? (external ? '2A' : '2B') : form === 'acme' ? '2G' : form === 'bsw' || form === 'g' || form === 'rp' || TAPER_FORMS.includes(form) ? '' : (external ? '6g' : '6H');
  // 0.16: a size of your own may carry its own class for a shaft and a bore ('-' = none)
  if (isUserSize(form, size)) { const own = USER_SIZES.get(size)[external ? 'clsExt' : 'clsInt']; if (own) cls = own === '-' ? '' : own; }
  if (toClass && form === 'iso') cls = classFor(toClass, external !== false) || cls;   // 0.16 MW.1135: the class the thread is made to
  const lh = inch && hand === 'left' ? ' LH' : '';   // i18n-ignore: the left-hand mark of a thread designation
  const which = through ? 'through' : external ? 'long' : 'deep';
  const text = cls
    ? t('thread.callout.' + which, { size: name, cls: cls + lh, length: fmt(length) })
    : t('thread.callout.plain_' + which, { size: name + lh, length: fmt(length) });
  const out = modelled ? t('thread.callout.modelled', { callout: text }) : text;
  // 0.14 MW.412: a relief groove, width × diameter
  return relief ? out + t('thread.callout.relief', { width: fmt(relief.width), dia: fmt(relief.dia) }) : out;
}
const fmt = (v) => String(+Number(v).toFixed(3));

/** The drawing's thread notes from a rebuild's threads (either kernel): one per callout, with how many there are. */
export function threadNotes(threads) {
  return [...(threads || new Map()).values()].flatMap((th) => th.callouts || [{ callout: th.callout, count: th.list.length }]);
}

// ---------------------------------------------------------------- reading untrusted files

export const RELIEF_KEYS = ['width', 'dia', 'radius'];
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Fill g from the untrusted feature f (part.js's reader context c, design-features.js's readers R). → true for a thread. */
export function readThread(f, g, c, R) {
  if (f.type !== 'thread') return false;
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };   // key: "{name}: … is bad."
  need(THREAD_FORMS.includes(f.form), 'thread.file.bad.form');
  const custom = CUSTOM_FORMS.includes(f.form);
  need(f.size === 'auto' || (!custom && Object.hasOwn(THREAD_TABLES[f.form], f.size)), 'model.file.bad.the_thread_size');
  if (custom) for (const k of ['pitch', 'depth', 'groove']) need(f[k] === undefined || num(f[k], 0.01, 1000), 'thread.file.bad.' + k);
  need(f.starts === undefined || (Number.isInteger(f.starts) && f.starts >= 1 && f.starts <= MAX_STARTS), 'thread.file.bad.starts');
  need(f.length === null || f.length === undefined || num(f.length, 1e-3, 1e5), 'thread.file.bad.length');
  need(f.clearance === undefined || num(f.clearance, 0, 5), 'thread.file.bad.clearance');
  need(f.hand === undefined || THREAD_HANDS.includes(f.hand), 'thread.file.bad.hand');
  need(Array.isArray(f.faces) && f.faces.length <= 100, 'model.file.list.the_face_list');
  let faces;
  try { faces = f.faces.map(R.faceRef); } catch (e) { throw new Error(t('model.file.in.its_faces', { name: g.name, problem: e.message.replace(/\.$/, '') })); }
  Object.assign(g, { faces, form: f.form, size: f.size, length: f.length ?? null, flip: f.flip === true, modelled: f.modelled === true,
    clearance: f.clearance ?? DEFAULT_CLEARANCE, hand: f.hand ?? 'right' });
  if (f.followClearance === true) g.followClearance = true;   // 0.14 MW.176
  if (f.cone === true) g.cone = true;   // 0.17 MW.1173
  // 0.14 MW.194: written only when set, so older parts read back the same
  if (custom) for (const k of ['pitch', 'depth', 'groove']) if (f[k] !== undefined) g[k] = f[k];
  if (f.starts > 1) g.starts = f.starts;
  // 0.14 MW.412: a relief groove, only the three sizes, written only when set
  if (f.relief !== undefined) {
    const r = f.relief;
    need(r && typeof r === 'object' && !Array.isArray(r) && Object.keys(r).every((k) => RELIEF_KEYS.includes(k)), 'thread.file.bad.relief');
    for (const k of RELIEF_KEYS) need(r[k] === undefined || num(r[k], 0.01, 1000), 'thread.file.bad.relief');
    g.relief = Object.fromEntries(RELIEF_KEYS.filter((k) => r[k] !== undefined).map((k) => [k, r[k]]));
  }
  // 0.16 MW.1455: end chamfers: which ends, and a size and angle only when typed
  if (f.chamfer !== undefined) {
    const c = f.chamfer;
    need(c && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).every((k) => ['ends', 'size', 'angle'].includes(k)), 'thread.file.bad.chamfer');
    need(CHAMFER_ENDS.includes(c.ends) && (c.size === undefined || num(c.size, 0.01, 1000)) && (c.angle === undefined || num(c.angle, CHAMFER_ANGLES[0], CHAMFER_ANGLES[1])), 'thread.file.bad.chamfer');
    g.chamfer = { ends: c.ends, ...(c.size !== undefined ? { size: c.size } : {}), ...(c.angle !== undefined ? { angle: c.angle } : {}) };
  }
  if (f.form === 'buttress' && f.flipFlank === true) g.flipFlank = true;
  // 0.16 MW.1135: made to the middle of its tolerance class; written only when on (only an ISO metric thread has one)
  need(f.toClass === undefined || f.toClass === true, 'thread.file.bad.toclass');
  need(f.cls === undefined || (f.toClass === true && typeof f.cls === 'string' && !!parseClass(f.cls)), 'thread.file.bad.class');
  if (f.toClass === true) {
    if (f.form !== 'iso') throw new Error(t('thread.file.bad.toclass', { name: g.name }));
    g.toClass = true;
    if (f.cls !== undefined) g.cls = parseClass(f.cls).text;
  }
  return true;
}

/** A hole's modelled-thread fields (written only when on, so older parts read back the same). */
export function readHoleThread(f, g) {
  if (f.modelled === undefined && f.clearance === undefined) return;
  if (f.clearance !== undefined && !num(f.clearance, 0, 5)) throw new Error(t('thread.file.bad.clearance', { name: g.name }));
  if (f.modelled === true) Object.assign(g, { modelled: true, clearance: f.clearance ?? DEFAULT_CLEARANCE, ...(f.followClearance === true ? { followClearance: true } : {}) });
}

/** A thread or hole size of an inch family (an older PartCraft does not know them: the file needs the newer version). */
export const usesInchThread = (part) => part.features.some((f) => (f.type === 'thread' && INCH_FORMS.includes(f.form)) || (f.type === 'hole' && !!f.size && !!inchFormOf(f.size)));

/** 0.15 MW.730: a G pipe thread or a tapped hole of a G size (an older PartCraft does not know the family). */
export const usesPipeThread = (part) => part.features.some((f) => (f.type === 'thread' && f.form === 'g') || (f.type === 'hole' && !!f.size && inchFormOf(f.size) === 'g'));

/** MW.1754: an Rp thread or a tapped hole of an Rp size (an older PartCraft does not know the family). */
export const usesRpThread = (part) => part.features.some((f) => (f.type === 'thread' && f.form === 'rp') || (f.type === 'hole' && !!f.size && inchFormOf(f.size) === 'rp'));

/** 0.15 MW.761: a tapered pipe thread or a tapped hole of an Rc or NPT size (an older PartCraft does not know the families). */
export const usesTaperThread = (part) => part.features.some((f) => (f.type === 'thread' && TAPER_FORMS.includes(f.form)) || (f.type === 'hole' && !!f.size && TAPER_FORMS.includes(inchFormOf(f.size))));

/** MW.1850: a thread or a tapped hole of an NPT size from 8 up (an older PartCraft lists NPT to 6 and would call the size bad). */
const NPT_LARGE = new Set(PIPE_NPT_THREADS.filter(([, D]) => D > 8).map(([size, , tpi]) => nptName(size, tpi)));
export const usesLargeNpt = (part) => part.features.some((f) => NPT_LARGE.has(f.size) && ((f.type === 'thread' && f.form === 'npt') || (f.type === 'hole' && inchFormOf(f.size) === 'npt')));

/** 0.17 MW.1173: a thread on a cone face (`cone`, set from the last rebuild) or a tapped hole with a taper (an older PartCraft would cut it straight). */
export const usesConeThread = (part) => part.features.some((f) => (f.type === 'thread' && f.cone === true) || (f.type === 'hole' && f.kind === 'tapped' && !!f.taper));

/** 0.14 MW.194: a square, buttress or round thread, or several starts (an older PartCraft would refuse or drop them). */
export const usesShapedThread = (part) => part.features.some((f) => f.type === 'thread' && (CUSTOM_FORMS.includes(f.form) || f.starts > 1 || f.toClass === true));

/** 0.15 MW.665: a photographic filter thread (an older PartCraft does not know the family and would refuse the thread as bad). */
export const usesPhotoThread = (part) => part.features.some((f) => f.type === 'thread' && f.form === 'photo');

/** 0.14 MW.412: a thread with a relief groove (an older PartCraft would drop it). */
export const usesThreadRelief = (part) => part.features.some((f) => f.type === 'thread' && f.relief !== undefined);

/** 0.16 MW.1455: a thread with an end chamfer (an older PartCraft would drop it). */
export const usesThreadChamfer = (part) => part.features.some((f) => f.type === 'thread' && f.chamfer !== undefined);

export const usesThread = (part) => part.features.some((f) => f.type === 'thread' || (f.type === 'hole' && f.modelled));
