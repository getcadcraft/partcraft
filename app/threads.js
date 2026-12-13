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
 *   thread { faces: [FaceRef], form: 'iso' | 'tr' | 'unc' | 'unf' | 'bsw' | 'acme',
 *            size: 'auto' | 'M10' | 'Tr16x4' | '1/4-20 UNC' | '1/2 BSW' | '1-5 ACME', length: null (the whole face) | mm,
 *            flip (start at the other end), modelled, clearance (mm, radial), hand: 'right' | 'left' }
 *   hole   + modelled, clearance (written only when modelled is on; a tapped hole's thread)
 *
 * Profiles are the basic profiles: ISO 68-1 (60°, flat crest P/8 at the major diameter, flat root P/4 at the minor
 * diameter D1 = D − 1.0825 P) and ISO 2901 (30° trapezoidal, depth P/2, crest and root flats 0.366 P). The inch families
 * (0.14 MW.254): Unified (ASME B1.1) has the ISO basic shape; Whitworth (BS 84) is 55°, depth 0.640327 P, crests and roots
 * rounded with radius 0.137329 P (drawn as short straight pieces); Acme general purpose (ASME B1.5) is 29°, depth P/2.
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

// the type's name for people, read when shown (a getter: never translated at import)
export const THREAD_LABELS = { get thread() { return t('model.feature.thread'); } };
export const THREAD_BASE = { thread: 'Thread' };
export const THREAD_FORMS = ['iso', 'tr', 'unc', 'unf', 'bsw', 'acme', 'sq', 'buttress', 'round'];
/** The shapes with no table: pitch, depth and groove width typed or by our proportions (0.14 MW.194). */
export const CUSTOM_FORMS = ['sq', 'buttress', 'round'];
export const MAX_STARTS = 8;
export const startsOf = (f) => f.starts || 1;
/** The families whose sizes are in inches and threads per inch (0.14 MW.254). */
export const INCH_FORMS = ['unc', 'unf', 'bsw', 'acme'];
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
/** An inch size as its family writes it: "1/4-20 UNC", "1/2 BSW", "1-5 ACME". */
const inchName = (form, size, tpi) => (form === 'bsw' ? `${size} BSW` : `${size}-${tpi} ${form.toUpperCase()}`);   // i18n-ignore: a thread designation
const inchTable = (form) => Object.fromEntries(INCH_THREADS[form].rows.map(([size, inch, tpi]) => [inchName(form, size, tpi), [inch * 25.4, 25.4 / tpi]]));
export const THREAD_TABLES = { iso: ISO_METRIC, tr: ISO_TRAPEZOIDAL, unc: inchTable('unc'), unf: inchTable('unf'), bsw: inchTable('bsw'), acme: inchTable('acme') };
export const THREAD_SOURCES = { iso: 'ISO 68-1 basic profile, ISO 261 coarse pitches', tr: 'ISO 2901 basic profile, ISO 2904 pitches',
  unc: 'ASME B1.1, Unified coarse (UNC)', unf: 'ASME B1.1, Unified fine (UNF)', bsw: 'BS 84, British Standard Whitworth', acme: 'ASME B1.5, general purpose Acme',   // i18n-ignore: standard names (data)
  // 0.14 MW.194: our proportions, not a standard
  get sq() { return t('thread.ui.source_ours'); }, get buttress() { return t('thread.ui.source_ours'); }, get round() { return t('thread.ui.source_ours'); } };
/** 0.14 MW.508: the sizes of your own now in THREAD_TABLES (thread-sizes.js keeps them): name → { name, form, d, pitch, unit, starts, note, where }. */
export const USER_SIZES = new Map();
/** A size written as its person named it (a size of your own), not as a built-in designation. */
export const isUserSize = (form, size) => USER_SIZES.get(size)?.form === form;
/** An inch size's family: "1/4-20 UNC" → 'unc'; null for any other text. */
export const inchFormOf = (size) => INCH_FORMS.find((form) => Object.hasOwn(THREAD_TABLES[form], size)) ?? null;
/** The size of a family whose major diameter is nearest to d mm (for changing a tapped hole's family). */
export const nearestSize = (form, d) => Object.entries(THREAD_TABLES[form]).reduce((a, b) => (Math.abs(b[1][0] - d) < Math.abs(a[1][0] - d) ? b : a))[0];
/** How a size is written: "M10", "Tr16×4" (the key Tr8x1_5 → Tr8×1.5). */
export const sizeLabel = (form, size) => (form === 'tr' && !isUserSize(form, size) ? size.replace('x', '×').replace('_', '.') : size);

// flanks of the three shapes, from square to the axis: how far they lean along it over the whole depth, per mm of depth
const STEEP = Math.tan(7 * Math.PI / 180), ROUND_HALF = 15 * Math.PI / 180;
const FLANKS = { sq: 0, buttress: STEEP + 1, round: 2 * Math.tan(ROUND_HALF) };
const DEPTH_OF_PITCH = { sq: 0.5, buttress: 0.6, round: 0.5 };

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

/** The profile of a square, buttress or round thread over one pitch (crest first, as the table shapes). */
function customCorners(form, s, shift) {
  const R = s.d / 2 + shift, r = s.d / 2 - s.depth + shift, p = s.p, h = s.depth;
  // square and (nearly square) buttress flanks gain nothing from a radial move: a bore's thread also moves them along
  // the axis, so a printed pair has play on both flanks. A shaft keeps the groove as typed.
  const along = shift > 0 && form !== 'round' ? Math.min(shift, 0.49 * (s.groove - h * FLANKS[form])) : 0;
  const a = Math.max(0, along), c = p - s.groove + a;   // the crest runs a past each side of its own width
  let out;
  if (form === 'sq') out = [[0, R], [c, R], [c, r], [p - a, r], [p - a, R], [p, R]];
  else if (form === 'buttress') out = [[0, R], [c, R], [c + h * STEEP, r], [p - h - a, r], [p - a, R], [p, R]];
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
export function threadDims(form, size) {
  if (CUSTOM_FORMS.includes(form)) return size && typeof size === 'object' ? { d: size.d, p: size.p, d1: size.d - 2 * size.depth, d2: size.d - size.depth, depth: size.depth, groove: size.groove } : null;
  const row = THREAD_TABLES[form]?.[size];
  return row ? tableDims(form, row[0], row[1]) : null;
}
/** The basic profile of a table form for a major diameter d and pitch p (mm); also what a size of your own is checked with. */
export function tableDims(form, d, p) {
  // tr, acme: H1 = P/2 · bsw: 0.640327 P · iso, unc, unf: 5H/8 with H = √3/2 · P
  const flat = form === 'tr' || form === 'acme';
  const depth = flat ? p / 2 : form === 'bsw' ? WHITWORTH_DEPTH * p : 5 * Math.sqrt(3) / 16 * p;
  return { d, p, d1: d - 2 * depth, d2: flat ? d - p / 2 : form === 'bsw' ? d - depth : d - 0.649519 * p, depth };
}

/**
 * The size that fits a round face of diameter `dia`: a shaft wants its major diameter (external), a bore its minor
 * diameter (the tap drill: ≥ D1, below the pitch diameter). → the size key, or null when none is within 12 %.
 */
export function sizeFor(form, dia, external) {
  let best = null, bd = Infinity;
  for (const size of Object.keys(THREAD_TABLES[form] || {})) {
    const g = threadDims(form, size);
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
export function profileCorners(form, size, shift = 0) {
  const g = threadDims(form, size);
  if (!g) return null;
  if (CUSTOM_FORMS.includes(form)) return customCorners(form, size, shift);
  const R = g.d / 2 + shift, r = g.d1 / 2 + shift, p = g.p;
  if (form === 'bsw') return whitworthCorners(R, r, p);
  // iso, unc, unf: crest P/8, flank 5P/16, root P/4, flank 5P/16 · tr: crest 0.366P, flank, root 0.366P, flank
  // (flank = P/2·tan 15°) · acme: the same with 14.5°, flats 0.3707P
  const half = form === 'tr' ? Math.PI / 12 : form === 'acme' ? 14.5 * Math.PI / 180 : 0;
  const crest = half ? p * (0.5 - Math.tan(half) / 2) : p / 8;
  const root = half ? crest : p / 4;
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
 * A thread's cutting tool in its own frame (axis +z, the thread from z = 0 to z = len): a bore's = the bolt's shape
 * (outward by `clearance`), a shaft's = a tube of radius `outer` less the bolt's shape (inward by `clearance`).
 * ext0 / ext1: how far it carries on past z = 0 / z = len (past an open end, so the cut is clean). → Manifold
 */
export function threadTool(M, T, { form, size, external, len, clearance = 0, hand = 'right', segments = 96, outer = 0, ext0 = 0, ext1 = 0, face = null, starts = 1 }) {
  const corners = profileCorners(form, size, external ? -clearance : clearance);
  if (!corners) return null;
  // face { r, segments }: the faceted round face the thread is cut into. A shaft's crest (a bore's root) lying on those
  // facets would leave hundreds of slivers of them, so it moves just inside the facets (a hair, at most their sag)
  if (face) {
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
  const bolt = T(T(boltSolid(M, T, corners, len + pre + ext1, { hand, segments, starts })).translate([0, 0, -pre]));
  if (!external) return pre > ext0 + 1e-9 ? T(bolt.trimByPlane([0, 0, 1], -ext0)) : bolt;
  const tube = T(T(T(M.CrossSection.circle(outer, Math.max(24, segments))).extrude(h)).translate([0, 0, -ext0]));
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
 * The callout: "M10×1.5 - 6g, thread 20 long", "M10×1.5 - 6H, thread 12 deep", "Tr16×4 - 7e …", "1/4-20 UNC - 2A …",
 * "1-5 ACME - 2G …", "1/2 BSW, thread …" (an inch left-hand thread says LH), "Square Ø20 × 4 …"; several starts say
 * how many and the lead; modelled ones say so.
 */
export function threadCallout(form, size, { external, length, through = false, modelled = false, hand = 'right', starts = 1, relief = null } = {}) {
  const g = threadDims(form, size);
  if (!g) return '';
  const custom = CUSTOM_FORMS.includes(form), inch = INCH_FORMS.includes(form) || custom;
  let name = custom ? t('thread.callout.custom', { shape: t('thread.shape.' + form), d: fmt(g.d), pitch: fmt(g.p) })
    : isUserSize(form, size) ? size : form === 'tr' ? sizeLabel(form, size) : inch ? size : `${size}×${fmt(g.p)}`;   // i18n-ignore: a thread designation
  if (starts > 1) name = t('thread.callout.starts', { size: name, n: starts, lead: fmt(g.p * starts) });
  // i18n-ignore: tolerance classes (ISO, ASME); Whitworth is called out without one
  let cls = custom ? '' : form === 'tr' ? (external ? '7e' : '7H') : form === 'unc' || form === 'unf' ? (external ? '2A' : '2B') : form === 'acme' ? '2G' : form === 'bsw' ? '' : (external ? '6g' : '6H');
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
  if (f.form === 'buttress' && f.flipFlank === true) g.flipFlank = true;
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

/** 0.14 MW.194: a square, buttress or round thread, or several starts (an older PartCraft would refuse or drop them). */
export const usesShapedThread = (part) => part.features.some((f) => f.type === 'thread' && (CUSTOM_FORMS.includes(f.form) || f.starts > 1));

/** 0.14 MW.412: a thread with a relief groove (an older PartCraft would drop it). */
export const usesThreadRelief = (part) => part.features.some((f) => f.type === 'thread' && f.relief !== undefined);

export const usesThread = (part) => part.features.some((f) => f.type === 'thread' || (f.type === 'hole' && f.modelled));
