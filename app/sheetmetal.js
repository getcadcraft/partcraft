/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheetmetal.js — sheet metal in PartCraft (DOM-free; 0.4 P15–P17, 0.12 ORS4.3): the features' data, the file reader, and the
 * geometry that needs no kernel (the bent profile of an open base flange, bend allowances, bend tables, the flat length).
 * 0.12 ORS4.3: the mesh kernel (the one PartCraft ships) builds every sheet feature (sheet-mesh.js) and sheet-unfold.js lays
 * the built part flat. brep-sheet.js + sheet-flat.js are the older OpenCascade path (base and edge flange only; tests).
 *
 *   sheetbase  { sketch, t, r, k, depth, reverse }   a base flange. A closed profile: a plate t thick. An open profile of
 *              lines: a bent sheet — the sketch is one face, the thickness goes inside the first bend (reverse: outside), every corner
 *              is a bend of inner radius r (outer r + t, both about one centre) — extruded `depth` along the sketch's normal.
 *              t, r, k (the K-factor: where the neutral layer sits, 0…0.5 of t from the inside) are the part's sheet: the
 *              flanges after it use them.
 *   sheetflange { edge: EdgeRef, angle (degrees, 1…180), length, flip, offsets: [a, b], relief 'rect' | 'slit' | 'none', reliefWidth,
 *                profile? (a sketch id: the leg takes that sketch's outline and holes, sheet-profile.js) }
 *              an edge flange on a straight edge of the plate's top or bottom face: a bend of the sheet's inner radius
 *              starting at the plate's edge face (the bend outside the plate), then a flat leg `length` long. It bends
 *              toward the side of the picked edge's face (flip: the other side). offsets shorten it from each end of the
 *              edge; with an offset, a rectangular bend relief (reliefWidth wide, r + t deep) is cut into the plate there ('rect'), or
 *              the sheet is only slit ('slit': nothing is cut from the solid; the flat has an open cut line r + t long).
 *              0.16: unfold?: 'k' | 'allowance' with ownK (0…0.5) or ownBa (mm, above 0): this flange's bend unfolds by its own
 *              figure instead of the sheet's K-factor or bend table (absent: the sheet's setting). Written only when used.
 *              0.15: segments?: [{ start, width, length, angle }] — several flange pieces on the one straight edge instead of one
 *              (start and width along the edge from its start, mm). Then offsets, angle, length and upTo are not used to
 *              build. Reliefs go beside every segment end that is not an end of the edge; segments that overlap or touch
 *              are refused (segmentPlan). Written only when used.
 *              0.14 MW.137: upTo?: PointRef, upOffset? — the leg ends level with that point (plus upOffset, past it when
 *              positive) and `length` is the last typed length, built with when the point gives no length. Written only when
 *              used. flangeLengthTo(legStart, legDir, point, offset) is the length: (point − legStart) · legDir̂ + offset.
 *   sheetbase may also carry table: { kind: 'allowance' | 'deduction' | 'k', rows: [[t, r, angle°, value], …] } — a bend table
 *              the person brings (no values ship). A bend reads its row (t, r, angle; between two angles: in a straight line);
 *              with no row it uses the K-factor and says so.
 *   0.12 ORS4.3 (mesh kernel):
 *   sheethem    { edge, hem: 'closed'|'open'|'teardrop'|'rolled', length, gap (open), r + angle (teardrop, rolled), flip, offsets }
 *   sheetcontour{ edge, sketch (one open chain of lines: the section), flip, offsets }
 *   sheetmiter  { edges: [EdgeRef…] (one chain on one face), angle, length, flip, gap }
 *   sheetjog    { sketch (one line on the sheet), offset, angle, r (null = the sheet's), flip, swap }
 *   sheetbend   { sketch (one line on the sheet), angle, r (null = the sheet's), flip, swap }   a sketched bend
 *              0.16: bump?: { radius, count | step } — the bend made as a row of small bends (bumpPlan); written only when used
 *   sheetcorner { flanges: [id, id], corner: 'miter'|'overlap'|'underlap'|'trim', gap }   closes the corner between two 90° flanges,
 *              or (0.15, 'trim', any angle) cuts both walls back to the other wall's bend so they stand `gap` apart
 *   sheetconvert{ face: FaceRef (the face to view the flat from), r, k, table? }   a thin solid taken as sheet metal
 *   0.14 MW.277:
 *   sheetrip    { edge: EdgeRef | null, sketch: id | null (one line across a wall), gap: mm | null (the smallest) }
 *              opens the corner between two walls of a thin solid (before Convert), or parts one wall of a sheet along a line
 *   sheetform   { sketch (its points are the places), face?, shape: 'dimple'|'louver'|'bridge'|'emboss' (0.16: 'knockout' tabs, tabWidth, offset; 'lance'; 'flange'; 'own' outline (a sketch id), form, loops, lean, open), diameter, depth, top (emboss), length, width, height (louver, bridge), angle, flip }  0.15: a formed shape at every point (sheet-form.js)
 *   sheetjoin   { edges: [EdgeRef, EdgeRef] (the end edges of two separate walls), r (null = the sheet's) }   0.15 MW.484
 *   sheetseam   { edges: [EdgeRef, EdgeRef] (the two walls' end edges), seam: 'first'|'second'|'half', gap, relief: 'none'|'round'|'square', size }
 *
 *   bendAllowance(angleRad, r, t, k) = θ·(r + k·t)   the length of the neutral layer through a bend (flat pattern)
 *   bendOf(sheet, θ, r, own?)   own = { k } or { ba }: one flange's own figure (ownBendOf), the bend table is not read
 *   bentProfile(pts, { t, r, side }) → { loop: { segs, poly } (profileFaces' form, sketch units), bends: [{ i, c, theta,
 *              rIn, rOut, rPath, rOff, d }], straights: [flat run of each line] } (side +1: thickness to the left of the
 *              path's direction, −1 right); refuses a leg too short for its bends
 *   flatOfProfile(bp, t, k) → { length, lines: [{ at, from, to, angle, r, ba }] }   the developed length and bend lines
 */
import { cleanRuleTag } from './sheet-rules.js';   // 0.17 ORS4.30
import { t as tr } from './i18n.js';
import { registerParamField } from './params-part.js';
import { formNumbersOk, formDefaults } from './sheet-form.js';
import { gussetDefaults, gussetNumbersOk, bendRefOk, GUSSET_MAX } from './sheet-gusset.js';
import { copyPunch } from './sheet-punch.js';   // 0.16 MW.1676
import { add2 as add, cross2 as cross, dot2 as dot, len2 as len, scale2 as mul, sub2 as sub } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)

// numbers a parameter or equation can drive (params-part.js)
registerParamField('sheetbase', 't', { get label() { return tr('sheet.param.t'); }, kind: 'length', min: 0.01, max: 100 });
registerParamField('sheetbase', 'r', { get label() { return tr('sheet.param.r'); }, kind: 'length', min: 0, max: 1000 });
registerParamField('sheetbase', 'k', { get label() { return tr('sheet.param.k'); }, kind: 'number', min: 0, max: 0.5 });
registerParamField('sheetbase', 'depth', { get label() { return tr('sheet.param.depth'); }, kind: 'length', min: 0.01, max: 1e5 });
registerParamField('sheetloft', 't', { get label() { return tr('sheet.param.t'); }, kind: 'length', min: 0.01, max: 100 });
registerParamField('sheetloft', 'r', { get label() { return tr('sheet.param.r'); }, kind: 'length', min: 0, max: 1000 });
registerParamField('sheetloft', 'k', { get label() { return tr('sheet.param.k'); }, kind: 'number', min: 0, max: 0.5 });
registerParamField('sheetloft', 'tol', { get label() { return tr('sheet.loft.tol'); }, kind: 'length', min: 0.01, max: 100 });
registerParamField('sheetroll', 'angle', { get label() { return tr('sheet.param.angle'); }, kind: 'angle', min: 1, max: 360 });   // MW.1430
registerParamField('sheetroll', 'gap', { get label() { return tr('sheet.roll.gap'); }, kind: 'length', min: 0.001, max: 1000, when: (f) => f.angle >= 360 });
registerParamField('sheetroll', 'radius', { get label() { return tr('sheet.roll.radius'); }, kind: 'length', min: 0.01, max: 1e5, when: (f) => !!f.edge });
registerParamField('sheetroll', 't', { get label() { return tr('sheet.param.t'); }, kind: 'length', min: 0.01, max: 100, when: (f) => f.t !== undefined && !f.edge });
registerParamField('sheetroll', 'r', { get label() { return tr('sheet.param.r'); }, kind: 'length', min: 0, max: 1000, when: (f) => f.t !== undefined && !f.edge });
registerParamField('sheetroll', 'k', { get label() { return tr('sheet.param.k'); }, kind: 'number', min: 0, max: 0.5, when: (f) => f.t !== undefined && !f.edge });
registerParamField('sheetroll', 'unrollR', { get label() { return tr('sheet.roll.unroll_r'); }, kind: 'length', min: 0.01, max: 1e5, when: (f) => f.unroll === 'radius' });
registerParamField('sheetroll', 'unrollL', { get label() { return tr('sheet.roll.unroll_l'); }, kind: 'length', min: 0.01, max: 1e5, when: (f) => f.unroll === 'length' });
registerParamField('sheetroll', 'reliefWidth', { get label() { return tr('sheet.param.relief_width'); }, kind: 'length', min: 0.01, max: 100, when: (f) => !!f.edge && f.relief === 'rect' });
registerParamField('sheetflange', 'angle', { get label() { return tr('sheet.param.angle'); }, kind: 'angle', min: 1, max: 180, when: (f) => !f.segments });
registerParamField('sheetflange', 'length', { get label() { return tr('sheet.param.length'); }, kind: 'length', min: 0.01, max: 1e5, when: (f) => !f.segments });
registerParamField('sheetflange', 'upOffset', { get label() { return tr('sheet.param.up_offset'); }, kind: 'length', min: -1e5, max: 1e5, when: (f) => !!f.upTo });   // 0.14 MW.137
registerParamField('sheetflange', 'reliefWidth', { get label() { return tr('sheet.param.relief_width'); }, kind: 'length', min: 0.01, max: 100, when: (f) => f.relief === 'rect' });

registerParamField('sheetflange', 'ownK', { get label() { return tr('sheet.param.own_k'); }, kind: 'number', min: 0, max: 0.5, when: (f) => f.unfold === 'k' });   // 0.16
registerParamField('sheetflange', 'ownBa', { get label() { return tr('sheet.param.own_ba'); }, kind: 'length', min: 1e-6, max: 1e5, when: (f) => f.unfold === 'allowance' });

// the types' names for people, read when shown (getters: never translated at import)
export const SHEET_TYPE_LIST = ['sheetbase', 'sheetloft', 'sheetflange', 'sheetcontour', 'sheetroll', 'sheetmiter', 'sheethem', 'sheetjog', 'sheetbend', 'sheetcorner', 'sheetseam', 'sheetjoin', 'sheetrip', 'sheetform', 'sheetgusset', 'sheetconvert', 'sheetflatcut', 'sheetprojcut'];
export const SHEET_LABELS = Object.defineProperties({}, Object.fromEntries(SHEET_TYPE_LIST.map((k) => [k, { enumerable: true, get: () => tr('model.feature.' + k) }])));
export const SHEET_BASE = { sheetbase: 'BaseFlange', sheetloft: 'LoftedSheet', sheetflange: 'EdgeFlange', sheetcontour: 'ContourFlange', sheetroll: 'ContourRoll', sheetmiter: 'MiterFlange', sheethem: 'Hem', sheetjog: 'Jog', sheetbend: 'SketchedBend', sheetcorner: 'Corner', sheetseam: 'CornerSeam', sheetjoin: 'JoinBend', sheetrip: 'Rip', sheetform: 'FormedShape', sheetgusset: 'BendGusset', sheetconvert: 'ConvertSheet', sheetflatcut: 'FlatCut', sheetprojcut: 'ProjectedCut' };
export const SHEET_EXACT_ONLY = [];   // 0.12 ORS4.3: the mesh kernel builds every sheet feature
/** The features that start a sheet (their t, r, k and bend table are the sheet's). */
export const SHEET_STARTS = ['sheetbase', 'sheetloft', 'sheetconvert'];
/** Does this feature start a sheet? Also a contour roll made as a part's first sheet feature (it carries its own t, r, k). */
export const startsSheet = (f) => SHEET_STARTS.includes(f.type) || (f.type === 'sheetroll' && f.t !== undefined && !f.edge);
export const ROLL_UNROLL = ['middle', 'radius', 'length'];   // MW.1430
export const ROLL_AXES = ['line', 'ref', 'axis', 'world', 'edge'];
export const SHEET_DEFAULTS = {
  sheetbase: () => ({ t: 2, r: 2, k: 0.44, depth: 50, reverse: false }),
  sheetflange: () => ({ edge: null, angle: 90, length: 20, flip: false, offsets: [0, 0], relief: 'rect', reliefWidth: 2 }),
  sheetcontour: () => ({ edge: null, sketch: null, flip: false, offsets: [0, 0] }),
  sheetloft: () => ({ a: null, b: null, tol: 0.5, output: 'bends', reverse: false, flipB: false, t: 1, r: 1, k: 0.44, reliefWidth: 2 }),
  sheetroll: () => ({ sketch: null, axis: null, edge: null, angle: 90, reverse: false, flip: false, gap: 1, radius: 20, offsets: [0, 0], relief: 'rect', reliefWidth: 2, unroll: 'middle', unrollR: 50, unrollL: 100 }),
  sheetmiter: () => ({ edges: [], angle: 90, length: 20, flip: false, gap: 0.5 }),
  sheethem: () => ({ edge: null, hem: 'closed', length: 10, gap: 1, r: 1, angle: 210, flip: false, offsets: [0, 0] }),
  sheetjog: () => ({ sketch: null, offset: 10, angle: 90, r: null, flip: false, swap: false }),
  sheetbend: () => ({ sketch: null, angle: 90, r: null, flip: false, swap: false }),
  sheetcorner: () => ({ flanges: [], corner: 'overlap', gap: 0.2 }),
  sheetconvert: () => ({ face: null, r: 2, k: 0.44 }),
  sheetflatcut: () => ({ sketch: null, piece: null }),
  sheetprojcut: () => ({ sketch: null, through: 'all', flip: false, tol: 0.005 }),
  sheetrip: () => ({ edge: null, sketch: null, gap: null }),
  sheetform: () => ({ sketch: null, face: null, ...formDefaults('dimple') }),
  sheetgusset: () => gussetDefaults(),
  sheetseam: () => ({ edges: [], seam: 'half', gap: 0.2, relief: 'none', size: 4 }),
  sheetjoin: () => ({ edges: [], r: null }),
};
export const HEMS = ['closed', 'open', 'teardrop', 'rolled'];
export const CORNERS = ['miter', 'overlap', 'underlap', 'trim'];
export const SEGMENTS_MAX = 64;
/** 0.15: an edge flange split into segments, or a Corner set to Trim to bend (an older PartCraft would drop the segments and
 *  build one whole flange, or refuse the corner as damaged, so such a file is versioned: part.js). */
export const usesFlangeSegments = (part) => part.features.some((f) => (f.type === 'sheetflange' && !!f.segments) || (f.type === 'sheetcorner' && f.corner === 'trim'));

/**
 * The segments of an edge flange on an edge `len` long, checked: → the indices of `segments` in order along the edge.
 * Refuses (Error, in words, numbering the segments as listed) one that runs past the edge's end, and two that overlap or
 * stand closer than `gap` (two pieces that bend on their own need a cut between them).
 */
export function segmentPlan(segments, len, gap) {
  const n = (v) => +v.toFixed(4), eps = 1e-6 * Math.max(1, len);
  const order = segments.map((_, i) => i).sort((a, b) => segments[a].start - segments[b].start || a - b);
  segments.forEach((s, i) => { if (s.start + s.width > len + eps) throw new Error(tr('sheet.seg.err.past', { n: i + 1, end: n(s.start + s.width), len: n(len) })); });
  for (let k = 1; k < order.length; k++) {
    const i = order[k - 1], j = order[k], a = segments[i], b = segments[j], space = b.start - (a.start + a.width);
    if (space >= gap - eps) continue;
    throw new Error(tr(space < -eps ? 'sheet.seg.err.overlap' : 'sheet.seg.err.touch', { a: Math.min(i, j) + 1, b: Math.max(i, j) + 1, gap: n(gap) }));
  }
  return order;
}
/** The bend relief cuts beside segments, as [from, to] along the edge: `w` wide beside each segment end that is not an end of
 *  the edge; where two cuts would meet, the whole space between the segments. */
export function segmentReliefs(segments, order, len, w) {
  const out = [], eps = 1e-6 * Math.max(1, len);
  const first = segments[order[0]], last = segments[order[order.length - 1]], end = last.start + last.width;
  if (first.start > eps) out.push([Math.max(0, first.start - w), first.start]);
  for (let k = 1; k < order.length; k++) {
    const a = segments[order[k - 1]], from = a.start + a.width, to = segments[order[k]].start;
    if (to - from <= 2 * w + eps) out.push([from, to]); else out.push([from, from + w], [to - w, to]);
  }
  if (len - end > eps) out.push([end, Math.min(len, end + w)]);
  return out.filter(([a, b]) => b - a > eps);
}
/** A new segment in the widest free stretch of an edge `len` long, leaving `gap` from its neighbors; null when there is no room. */
export function freeSegment(segments, len, gap, length, angle) {
  const order = segments.map((_, i) => i).sort((a, b) => segments[a].start - segments[b].start);
  const free = [];
  let at = 0;
  for (const i of order) { const s = segments[i]; free.push([at, s.start - gap]); at = Math.max(at, s.start + s.width + gap); }
  free.push([at, len]);
  const best = free.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
  const room = best[1] - best[0];
  if (!(room >= Math.max(1, gap))) return null;
  const width = +Math.min(room, Math.max(1, len / 4)).toFixed(3);
  return { start: +(best[0] + (room - width) / 2).toFixed(3), width, length, angle };
}
export const SEAMS = ['first', 'second', 'half'];   // 0.14 MW.277
export const SEAM_RELIEFS = ['none', 'round', 'square'];
export const TABLE_KINDS = ['allowance', 'deduction', 'k'];
export const TABLE_MAX_ROWS = 500;
export const RELIEFS = ['rect', 'slit', 'none'];
/** 0.15: an edge flange with a slit bend relief (an older PartCraft refuses the value, so such a file is versioned: part.js). */
/** 0.15 MW.896: Convert with a new inside radius for the bends of the solid (an older PartCraft would keep the solid's radii, so such a file is versioned: part.js). */
export const usesRebend = (part) => part.features.some((f) => f.type === 'sheetconvert' && ((f.bendR !== undefined && f.bendR !== null) || (Array.isArray(f.bends) && f.bends.length > 0)));
export const usesSlitRelief = (part) => part.features.some((f) => f.type === 'sheetflange' && f.relief === 'slit');
export const LIMITS = { tol: [0.01, 100], seamGap: [0.001, 1000], t: [0.01, 100], r: [0, 1000], k: [0, 0.5], depth: [0.01, 1e5], angle: [1, 180], length: [0.01, 1e5], offset: [0, 1e5],
  upOffset: [-1e5, 1e5], hemAngle: [181, 330], gap: [0, 100], jogOffset: [0.02, 1e4], jogAngle: [5, 150], bendAngle: [1, 170], ownBa: [1e-6, 1e5], rollAngle: [1, 360], rollGap: [0, 1000], rollRadius: [0.01, 1e5] };
export const BUMP = { radius: [0.5, 1e5], step: [0.1, 1e5], count: [2, 60] };
/**
 * 0.16: a wide bend made as a row of small bends. `angle` (degrees) through inside radius `radius` wanted, on a sheet
 * `thickness` thick whose small bends have inside radius innerR; bump = { radius, count } or { radius, step (widest step) }.
 * The bend lines are chords of the wanted arc's neutral line R = radius + k·t: pitch = 2·R·sin(each/2) apart in the flat,
 * and the metal strays from that arc by at most R·(1 − cos(each/2)). From a step: the smallest count whose pitch fits.
 * A strip between two bends is measured like a flange, on the outside face between the sharp corners:
 * pitch − allowance + 2·(innerR + t)·tan(each/2); it may not be under minFlange. allow(theta) = a small bend's allowance.
 * → { n, each (degrees), pitch, chordError, straight (flat between two allowances), strip, max (the largest count that
 *     works, 0 none), ok, why: null | 'flange' | 'many' (the step asks for more than 60) }
 */
export function bumpPlan(angle, radius, thickness, innerR, bump, { k = 0.44, minFlange = 0, allow = null } = {}) {
  const [lo, hi] = BUMP.count, R = radius + k * thickness;
  const at = (n) => {
    const each = angle / n, th = each * Math.PI / 180;
    const pitch = 2 * R * Math.sin(th / 2), ba = allow ? allow(th) : th * (innerR + k * thickness), straight = pitch - ba;
    const strip = straight + 2 * (innerR + thickness) * Math.tan(th / 2);
    return { n, each, pitch, chordError: R * (1 - Math.cos(th / 2)), straight, strip, fits: straight > 1e-6 && strip >= minFlange - 1e-9 };
  };
  let max = 0;
  for (let n = hi; n >= lo; n--) if (at(n).fits) { max = n; break; }
  let n = bump.count, many = false;
  if (n === undefined || n === null) {
    for (n = lo; n <= hi && at(n).pitch > bump.step + 1e-9; n++);
    if (n > hi) { n = hi; many = true; }
  }
  const { fits, ...plan } = at(n);
  return { ...plan, max, ok: fits && !many, why: many ? 'many' : fits ? null : 'flange' };
}
const UNFOLDS = ['k', 'allowance'];   // 0.16: a flange's own unfold figure

const num = (v, [lo, hi]) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

// 0.12 ORS4.3: the new features' numbers
for (const [type, key, label, kind, [min, max]] of [
  ['sheetmiter', 'angle', 'sheet.param.angle', 'angle', LIMITS.angle], ['sheetmiter', 'length', 'sheet.param.length', 'length', LIMITS.length], ['sheetmiter', 'gap', 'sheet.param.gap', 'length', LIMITS.gap],
  ['sheethem', 'length', 'sheet.param.length', 'length', LIMITS.length], ['sheethem', 'gap', 'sheet.param.gap', 'length', LIMITS.gap], ['sheethem', 'r', 'sheet.param.r', 'length', LIMITS.r], ['sheethem', 'angle', 'sheet.param.angle', 'angle', LIMITS.hemAngle],
  ['sheetjog', 'offset', 'sheet.param.jog_offset', 'length', LIMITS.jogOffset], ['sheetjog', 'angle', 'sheet.param.angle', 'angle', LIMITS.jogAngle],
  ['sheetbend', 'angle', 'sheet.param.angle', 'angle', LIMITS.bendAngle], ['sheetcorner', 'gap', 'sheet.param.gap', 'length', LIMITS.gap],
  ['sheetconvert', 'r', 'sheet.param.r', 'length', LIMITS.r], ['sheetconvert', 'k', 'sheet.param.k', 'number', LIMITS.k], ['sheetconvert', 'bendR', 'sheet.ui.bendr', 'length', LIMITS.r],
  ['sheetseam', 'gap', 'sheet.param.gap', 'length', LIMITS.gap],
]) registerParamField(type, key, { get label() { return tr(label); }, kind, min, max });
// 0.16: a sketched bend made as a row of small bends (the numbers live in f.bump; params-part.js reads them there)
registerParamField('sheetbend', 'bumpRadius', { get label() { return tr('sheet.bump.radius'); }, kind: 'length', min: 0.5, max: 1e5, when: (f) => !!f.bump });
registerParamField('sheetbend', 'bumpCount', { get label() { return tr('sheet.bump.count'); }, kind: 'count', min: 2, max: 60, integer: true, when: (f) => f.bump?.count !== undefined });
registerParamField('sheetbend', 'bumpStep', { get label() { return tr('sheet.bump.step'); }, kind: 'length', min: 0.1, max: 1e5, when: (f) => f.bump?.step !== undefined });
// 0.15 MW.484: a join's own radius (else the sheet's)
registerParamField('sheetjoin', 'r', { get label() { return tr('sheet.param.r'); }, kind: 'length', min: LIMITS.r[0], max: LIMITS.r[1], when: (f) => f.r !== null });
// 0.14 MW.277: a rip's gap is a number only when it is not left at the smallest
registerParamField('sheetrip', 'gap', { get label() { return tr('sheet.param.gap'); }, kind: 'length', min: LIMITS.gap[0], max: LIMITS.gap[1], when: (f) => f.gap !== null });
registerParamField('sheetseam', 'size', { get label() { return tr('sheet.seam.size'); }, kind: 'length', min: LIMITS.t[0], max: LIMITS.t[1], when: (f) => f.relief !== 'none' });

// 0.16: a gusset across a bend
for (const [key, label, kind, min, max, when] of [
  ['width', 'sheet.gusset.width', 'length', 0.1, 1000], ['reach', 'sheet.gusset.reach', 'length', 0.1, 1000], ['count', 'sheet.gusset.count', 'count', 1, GUSSET_MAX],
  ['from', 'sheet.gusset.from', 'length', 0, 1e5, (f) => f.spacing !== 'even'], ['spacing', 'sheet.gusset.distance', 'length', 0.1, 1e5, (f) => f.spacing !== 'even'],
]) registerParamField('sheetgusset', key, { get label() { return tr(label); }, kind, min, max, ...(kind === 'count' ? { integer: true } : {}), ...(when ? { when } : {}) });

/** Feature ids the sheet metal fields depend on (part.js dependsOn adds the rest: sketch, an `edges` list). */
export function sheetDeps(f, nameFeatures) {
  const d = [];
  if (!SHEET_TYPE_LIST.includes(f.type)) return d;
  if (f.edge && Array.isArray(f.edge.faces)) for (const n of f.edge.faces) d.push(...nameFeatures(n));
  if (f.face && f.face.name) d.push(...nameFeatures(f.face.name));
  if (f.type === 'sheetform' && f.place === 'bend' && f.bend) d.push(f.bend.slice(0, f.bend.lastIndexOf('.')));   // MW.1676
  if (f.type === 'sheetgusset' && f.bend) d.push(f.bend.slice(0, f.bend.lastIndexOf('.')));   // the feature that made the bend
  if (f.type === 'sheetflange' && f.profile) d.push(f.profile);   // the leg's outline sketch
  if (f.type === 'sheetloft') d.push(...[f.a, f.b].filter(Boolean));   // MW.1431: the two profiles
  if (f.type === 'sheetflatcut' && f.piece) d.push(f.piece.slice(0, f.piece.lastIndexOf(':')));   // MW.1523: the feature that made the piece
  if (f.type === 'sheetroll' && f.axis) {   // MW.1430: what the roll is turned about
    if (f.axis.sketch) d.push(f.axis.sketch);
    if (f.axis.feature) d.push(f.axis.feature);
    for (const n of f.axis.edge?.faces || []) d.push(...nameFeatures(n));
  }
  const up = f.type === 'sheetflange' ? f.upTo : null;   // 0.14 MW.137
  if (up?.kind === 'sketch') d.push(up.sketch);
  if (up?.kind === 'ref') d.push(up.feature);
  if (up?.kind === 'vertex') for (const n of up.edge.faces) d.push(...nameFeatures(n));
  if (f.type === 'sheetcorner' && Array.isArray(f.flanges)) d.push(...f.flanges);
  return d;
}

// 0.14 MW.137: a flange keeps naming its point after the sketch or point feature was deleted, so that it can say so
const REF_ID = /^[A-Za-z0-9_:-]{1,40}$/;
function lostPoint(p, c) {
  const id = (v) => typeof v === 'string' && REF_ID.test(v);
  if (p?.kind === 'sketch' && id(p.sketch) && id(p.entity) && !c.ids.has(p.sketch)) return { kind: 'sketch', sketch: p.sketch, entity: p.entity };
  if (p?.kind === 'ref' && id(p.feature) && !c.ids.has(p.feature)) return { kind: 'ref', feature: p.feature };
  return null;
}

/** 0.14 MW.137: the leg length (mm) that ends level with `point`: how far the point lies from the leg's start along the leg, plus offset. */
export function flangeLengthTo(legStart, legDir, point, offset = 0) {
  const d = [point[0] - legStart[0], point[1] - legStart[1], point[2] - legStart[2]];
  return (d[0] * legDir[0] + d[1] * legDir[1] + d[2] * legDir[2]) / Math.hypot(legDir[0], legDir[1], legDir[2]) + offset;
}
/**
 * The leg length a flange is built with. `measure()` gives the length up to f.upTo (it throws, in words, when the point cannot be
 * found). → { L, info: { lengthUsed, typed? } (the panel's), note? (why the last typed length was used instead) }
 */
export function upToLength(f, measure) {
  if (!f.upTo) return { L: f.length };
  let note;
  const typed = +f.length.toFixed(4);
  try {
    const used = measure();
    if (used >= LIMITS.length[0] && used <= LIMITS.length[1]) return { L: used, info: { lengthUsed: used } };
    note = tr(used < LIMITS.length[0] ? 'sheet.upto.warn.behind' : 'sheet.upto.warn.range', { len: +used.toFixed(4), typed });
  } catch (e) { note = tr('sheet.upto.warn.lost', { why: e.message, typed }); }
  return { L: f.length, info: { lengthUsed: f.length, typed: true }, note };
}
/** An edge flange with its leg's outline from a sketch (an older PartCraft would build a rectangle: the file is versioned). */
export const usesFlangeProfile = (part) => part.features.some((f) => f.type === 'sheetflange' && !!f.profile);
/** 0.16: an edge flange whose bend unfolds by its own figure (an older PartCraft would lay it flat by the sheet's). */
export const usesBumpBend = (part) => part.features.some((f) => f.type === 'sheetbend' && !!f.bump);   // 0.16: an older PartCraft would make one sharp bend
export const usesSheetOwnBend = (part) => part.features.some((f) => f.type === 'sheetflange' && !!f.unfold);
/** A flange's own unfold figure for bendOf: { k } | { ba } | undefined (the sheet's setting). */
export const ownBendOf = (f) => (f.type !== 'sheetflange' || !f.unfold ? undefined : f.unfold === 'k' ? { k: f.ownK } : { ba: f.ownBa });
export const usesFlangeUpTo = (part) => part.features.some((f) => f.type === 'sheetflange' && !!f.upTo);

/**
 * Fill g (the clean feature) from f (untrusted) for the sheet metal types. c = part.js's reader context ({ ids, types }),
 * R = design-features.js makeReaders(c) (edgeRef). → true when it handled the type. Messages are file-reader fragments.
 */
export function readSheet(f, g, c, R) {
  const need = (ok, key) => { if (!ok) throw new Error(tr(key, { name: g.name })); };   // key: "{name}: … is bad."
  const edgeOrNull = (e) => (e === null || e === undefined ? null : R.edgeRef(e));
  const sketchRef = () => { need(c.ids.has(f.sketch) && c.types.get(f.sketch) === 'sketch', 'model.file.bad.its_sketch'); return f.sketch; };
  const offsets = () => { need(Array.isArray(f.offsets) && f.offsets.length === 2 && f.offsets.every((o) => num(o, LIMITS.offset)), 'model.file.bad.its_offsets'); return [...f.offsets]; };
  const table = () => { if (f.table === undefined || f.table === null) return {}; const tb = cleanTable(f.table); need(tb, 'sheet.file.bad_table'); return { table: tb }; };
  const rule = () => { const r = cleanRuleTag(f.rule); return r ? { rule: r } : {}; };   // 0.17 ORS4.30: informational, an older build ignores it
  const order = () => { if (f.bendOrder === undefined || f.bendOrder === null) return {}; const o = cleanBendOrder(f.bendOrder); return o.length ? { bendOrder: o } : {}; };   // 0.14 MW.399: optional, an older build ignores it
  switch (f.type) {
    case 'sheetbase':
      sketchRef();
      need(num(f.t, LIMITS.t) && num(f.r, LIMITS.r) && num(f.k, LIMITS.k) && num(f.depth, LIMITS.depth), 'model.file.bad.its_thickness_radius_k_factor_or_depth');
      Object.assign(g, { sketch: f.sketch, t: f.t, r: f.r, k: f.k, depth: f.depth, reverse: f.reverse === true, ...table(), ...order(), ...rule() });
      return true;
    case 'sheetflange':
      need(num(f.angle, LIMITS.angle) && num(f.length, LIMITS.length), 'model.file.bad.its_angle_or_length');
      offsets();
      need(RELIEFS.includes(f.relief) && num(f.reliefWidth, LIMITS.t), 'model.file.bad.its_relief');
      Object.assign(g, { edge: edgeOrNull(f.edge), angle: f.angle, length: f.length, flip: f.flip === true, offsets: [...f.offsets], relief: f.relief, reliefWidth: f.reliefWidth });
      if (f.profile !== undefined && f.profile !== null) {   // written only when used
        need(c.ids.has(f.profile) && c.types.get(f.profile) === 'sketch', 'model.file.bad.its_sketch');
        g.profile = f.profile;
      }
      if (f.unfold !== undefined && f.unfold !== null) {   // 0.16: written only when used
        need(UNFOLDS.includes(f.unfold), 'sheet.file.bad_values');
        if (f.unfold === 'k') { need(num(f.ownK, LIMITS.k), 'sheet.file.bad_own_k'); Object.assign(g, { unfold: 'k', ownK: f.ownK }); }
        else { need(num(f.ownBa, LIMITS.ownBa), 'sheet.file.bad_own_ba'); Object.assign(g, { unfold: 'allowance', ownBa: f.ownBa }); }
      }
      if (f.segments !== undefined && f.segments !== null) {   // 0.15: written only when used
        need(Array.isArray(f.segments) && f.segments.length >= 1 && f.segments.length <= SEGMENTS_MAX
          && f.segments.every((x) => x && num(x.start, LIMITS.offset) && num(x.width, LIMITS.length) && num(x.length, LIMITS.length) && num(x.angle, LIMITS.angle)), 'sheet.file.bad_values');
        g.segments = f.segments.map((x) => ({ start: x.start, width: x.width, length: x.length, angle: x.angle }));
        return true;
      }
      if (f.upTo !== undefined && f.upTo !== null) {   // 0.14 MW.137: written only when used
        need(f.upOffset === undefined || num(f.upOffset, LIMITS.upOffset), 'sheet.file.bad_values');
        Object.assign(g, { upTo: lostPoint(f.upTo, c) || R.pointRef(f.upTo), upOffset: f.upOffset ?? 0 });
      }
      return true;
    case 'sheetloft': {   // 0.16 MW.1431
      const prof = (v) => { need(c.ids.has(v) && c.types.get(v) === 'sketch', 'model.file.bad.its_sketch'); return v; };
      need(num(f.t, LIMITS.t) && num(f.r, LIMITS.r) && num(f.k, LIMITS.k) && num(f.tol, LIMITS.tol) && LOFT_OUTPUTS.includes(f.output) && num(f.reliefWidth, LIMITS.t), 'sheet.file.bad_values');
      Object.assign(g, { a: prof(f.a), b: prof(f.b), tol: f.tol, output: f.output, reverse: f.reverse === true, flipB: f.flipB === true, t: f.t, r: f.r, k: f.k, reliefWidth: f.reliefWidth, ...table(), ...order(), ...rule() });
      if (f.seam !== undefined && f.seam !== null) {
        need(typeof f.seam === 'object' && num(f.seam.at, [0, 1]) && num(f.seam.gap, LIMITS.seamGap), 'sheet.file.bad_values');
        g.seam = { at: f.seam.at, gap: f.seam.gap };
      }
      for (const key of ['startA', 'startB']) if (f[key] !== undefined && f[key] !== null) { need(num(f[key], [0, 1]), 'sheet.file.bad_values'); g[key] = f[key]; }
      return true;
    }
    case 'sheetcontour':
      Object.assign(g, { edge: edgeOrNull(f.edge), sketch: sketchRef(), flip: f.flip === true, offsets: offsets() });
      return true;
    case 'sheetroll': {   // 0.16 MW.1430
      need(num(f.angle, LIMITS.rollAngle) && num(f.gap, LIMITS.rollGap) && num(f.radius, LIMITS.rollRadius) && num(f.unrollR, LIMITS.rollRadius) && num(f.unrollL, LIMITS.length)
        && ROLL_UNROLL.includes(f.unroll) && ['rect', 'none'].includes(f.relief) && num(f.reliefWidth, LIMITS.t), 'sheet.file.bad_values');
      let axis = null;
      if (f.axis) {
        const a = f.axis;
        need(typeof a === 'object' && ROLL_AXES.includes(a.kind), 'sheet.file.bad_values');
        if (a.kind === 'edge') axis = { kind: 'edge', edge: R.edgeRef(a.edge) };
        else if (a.kind === 'world') { need(['x', 'y', 'z'].includes(a.axis), 'sheet.file.bad_values'); axis = { kind: 'world', axis: a.axis }; }
        else if (a.kind === 'line') { need(c.ids.has(a.sketch) && typeof a.entity === 'string' && a.entity.length <= 40, 'sheet.file.bad_values'); axis = { kind: 'line', sketch: a.sketch, entity: a.entity }; }
        else { need(c.ids.has(a.feature), 'sheet.file.bad_values'); axis = { kind: a.kind, feature: a.feature }; }
      }
      Object.assign(g, { sketch: f.sketch === null || f.sketch === undefined ? null : sketchRef(), axis, edge: edgeOrNull(f.edge), angle: f.angle, reverse: f.reverse === true, flip: f.flip === true, gap: f.gap, radius: f.radius,
        offsets: offsets(), relief: f.relief, reliefWidth: f.reliefWidth, unroll: f.unroll, unrollR: f.unrollR, unrollL: f.unrollL });
      if (f.t !== undefined) {   // the first sheet feature of a part: it carries the sheet
        need(num(f.t, LIMITS.t) && num(f.r, LIMITS.r) && num(f.k, LIMITS.k), 'model.file.bad.its_thickness_radius_k_factor_or_depth');
        Object.assign(g, { t: f.t, r: f.r, k: f.k, ...table(), ...order(), ...rule() });
      }
      return true;
    }
    case 'sheetmiter':
      need(num(f.angle, LIMITS.angle) && num(f.length, LIMITS.length) && num(f.gap, LIMITS.gap), 'sheet.file.bad_values');
      need(Array.isArray(f.edges) && f.edges.length <= 64, 'sheet.file.bad_values');
      Object.assign(g, { edges: f.edges.map((e) => R.edgeRef(e)), angle: f.angle, length: f.length, flip: f.flip === true, gap: f.gap });
      return true;
    case 'sheethem':
      need(HEMS.includes(f.hem) && num(f.length, LIMITS.length) && num(f.gap, LIMITS.gap) && num(f.r, LIMITS.r) && num(f.angle, LIMITS.hemAngle), 'sheet.file.bad_values');
      Object.assign(g, { edge: edgeOrNull(f.edge), hem: f.hem, length: f.length, gap: f.gap, r: f.r, angle: f.angle, flip: f.flip === true, offsets: offsets() });
      return true;
    case 'sheetjog':
      need(num(f.offset, LIMITS.jogOffset) && num(f.angle, LIMITS.jogAngle) && (f.r === null || num(f.r, LIMITS.r)), 'sheet.file.bad_values');
      Object.assign(g, { sketch: sketchRef(), offset: f.offset, angle: f.angle, r: f.r, flip: f.flip === true, swap: f.swap === true });
      return true;
    case 'sheetbend':
      need(num(f.angle, LIMITS.bendAngle) && (f.r === null || num(f.r, LIMITS.r)), 'sheet.file.bad_values');
      Object.assign(g, { sketch: sketchRef(), angle: f.angle, r: f.r, flip: f.flip === true, swap: f.swap === true });
      if (f.bump !== undefined && f.bump !== null) {   // 0.16: written only when used
        const b = f.bump, byCount = b.count !== undefined;
        need(typeof b === 'object' && num(b.radius, BUMP.radius) && byCount !== (b.step !== undefined) && (byCount ? Number.isInteger(b.count) && num(b.count, BUMP.count) : num(b.step, BUMP.step)), 'sheet.file.bad_values');
        g.bump = byCount ? { radius: b.radius, count: b.count } : { radius: b.radius, step: b.step };
      }
      return true;
    case 'sheetcorner':
      need(CORNERS.includes(f.corner) && num(f.gap, LIMITS.gap) && Array.isArray(f.flanges) && (f.flanges.length === 0 || (f.flanges.length === 2 && f.flanges.every((x) => c.ids.has(x)))), 'sheet.file.bad_values');
      Object.assign(g, { flanges: [...f.flanges], corner: f.corner, gap: f.gap });
      return true;
    case 'sheetrip':   // 0.14 MW.277
      need(f.gap === null || num(f.gap, LIMITS.gap), 'sheet.file.bad_values');
      Object.assign(g, { edge: edgeOrNull(f.edge), sketch: f.sketch === null || f.sketch === undefined ? null : sketchRef(), gap: f.gap });
      return true;
    case 'sheetform':   // 0.15: formed shapes at sketch points
      need(formNumbersOk(f), 'sheet.file.bad_values');
      Object.assign(g, { sketch: f.place === 'bend' && !f.sketch ? null : sketchRef(), face: f.face === null || f.face === undefined ? null : R.faceRef(f.face), shape: f.shape, diameter: f.diameter, depth: f.depth, top: f.top, length: f.length, width: f.width,
        height: f.height, angle: f.angle, flip: f.flip === true });
      if (f.shape === 'knockout') Object.assign(g, { tabs: f.tabs, tabWidth: f.tabWidth, offset: f.offset });   // 0.16: only the new shapes carry their own numbers (a file of the four old shapes reads and writes as before)
      if (f.shape === 'body') {   // MW.1676: the punch travels with the step
        Object.assign(g, { punch: copyPunch(f.punch), form: f.form });
      }
      if (f.place === 'bend') {   // MW.1676: a shape across a bend
        need(bendPlaceOk(f), 'sheet.file.bad_values');
        Object.assign(g, { place: 'bend', bend: f.bend, from: f.from, across: f.across, count: f.count, spacing: f.spacing });
      }
      if (f.shape === 'own') {
        need(f.outline === null || (typeof f.outline === 'string' && c.ids.has(f.outline) && c.types.get(f.outline) === 'sketch'), 'model.file.bad.its_sketch');
        Object.assign(g, { outline: f.outline, form: f.form, loops: f.loops.map((l) => l.map((p) => [p[0], p[1]])), lean: f.lean, open: f.open });
      }
      return true;
    case 'sheetgusset':   // 0.16: a gusset across a bend (sheet-gusset.js)
      need(gussetNumbersOk(f), 'sheet.file.bad_values');
      Object.assign(g, { bend: f.bend, style: f.style, width: f.width, reach: f.reach, count: f.count, from: f.from, spacing: f.spacing, flip: f.flip === true });
      return true;
    case 'sheetjoin':   // 0.15 MW.484
      need((f.r === null || num(f.r, LIMITS.r)) && Array.isArray(f.edges) && f.edges.length <= 2, 'sheet.file.bad_values');
      Object.assign(g, { edges: f.edges.map((e) => R.edgeRef(e)), r: f.r });
      return true;
    case 'sheetseam':
      need(SEAMS.includes(f.seam) && SEAM_RELIEFS.includes(f.relief) && num(f.gap, LIMITS.gap) && num(f.size, LIMITS.t) && Array.isArray(f.edges) && f.edges.length <= 2, 'sheet.file.bad_values');
      Object.assign(g, { edges: f.edges.map((e) => R.edgeRef(e)), seam: f.seam, gap: f.gap, relief: f.relief, size: f.size });
      return true;
    case 'sheetconvert':
      need(num(f.r, LIMITS.r) && num(f.k, LIMITS.k), 'sheet.file.bad_values');
      // 0.15 MW.896: a new inside radius for every bend of the solid and/or for picked bends (optional; an older PartCraft refuses the file by its version)
      need((f.bendR === undefined || f.bendR === null || num(f.bendR, LIMITS.r)) && (f.bends === undefined || f.bends === null || (Array.isArray(f.bends) && f.bends.length <= 200
        && f.bends.every((b) => b && typeof b === 'object' && num(b.r, LIMITS.r) && b.at && typeof b.at === 'object'))), 'sheet.file.bad_values');
      Object.assign(g, { face: f.face === null || f.face === undefined ? null : R.faceRef(f.face), r: f.r, k: f.k, ...table(), ...order(), ...rule(),
        ...(f.bendR !== undefined && f.bendR !== null ? { bendR: f.bendR } : {}),
        // 0.16 MW.1523: a round shell: the point the tube is ripped through and the gap there
        ...(f.round ? { round: true } : {}),
        ...(Array.isArray(f.rip) && f.rip.length === 3 && f.rip.every(Number.isFinite) ? { rip: [...f.rip] } : {}),
        ...(num(f.gap, LIMITS.gap) && f.gap > 0 ? { gap: f.gap } : {}),
        ...(Array.isArray(f.bends) && f.bends.length ? { bends: f.bends.map((b) => ({ at: Array.isArray(b.at.faces) ? R.edgeRef(b.at) : R.faceRef(b.at), r: b.r })) } : {}) });
      return true;
    case 'sheetflatcut':   // 0.16 MW.1523: the closed loops of the sketch, in flat pattern coordinates of one piece
      need((f.sketch === null || f.sketch === undefined || typeof f.sketch === 'string') && (f.piece === null || f.piece === undefined || (typeof f.piece === 'string' && f.piece.length <= 80)), 'sheet.file.bad_values');
      Object.assign(g, { sketch: f.sketch ?? null, piece: f.piece ?? null });
      return true;
    case 'sheetprojcut':   // 0.16 MW.1801: the closed loops of the sketch projected along its normal onto the walls
      need((f.sketch === null || f.sketch === undefined || typeof f.sketch === 'string') && PROJCUT_THROUGH.includes(f.through ?? 'all') && (f.tol === undefined || (Number.isFinite(f.tol) && f.tol >= 0.001 && f.tol <= 1)), 'sheet.file.bad_values');
      Object.assign(g, { sketch: f.sketch ?? null, through: f.through ?? 'all', flip: !!f.flip, tol: f.tol ?? 0.005 });
      return true;
  }
  return false;
}

// ---------------------------------------------------------------- bend numbers (0.14 MW.399)
/** A clean bend order: the ids that are strings, once each (a stray entry is dropped, never an error). */
export function cleanBendOrder(o) {
  if (!Array.isArray(o)) return [];
  const seen = new Set(), out = [];
  for (const id of o) if (typeof id === 'string' && id && id.length <= 80 && !seen.has(id)) { seen.add(id); out.push(id); }
  return out.slice(0, 5000);
}

/** Give each bend a stable id: its feature's id and its index among that feature's bends ("f12.0"). Bends from a maker
 *  that has no feature id keep none. Returns the same array. */
export function bendIds(bends, fids) {
  const n = new Map();
  bends.forEach((b, i) => {
    const f = fids ? fids[i] : b.fid;
    if (!f) return;
    const k = n.get(f) || 0;
    n.set(f, k + 1);
    b.id = `${f}.${k}`;
  });
  return bends;
}

/** The bends in the person's order with `no` (1, 2, …) set: ids in `order` first, in that order; the rest after, as they
 *  came; ids that no longer exist are dropped. Does not change its input (the bends are copied). */
export function orderBends(bends, order) {
  const list = bends.map((b) => ({ ...b }));
  const byId = new Map();
  for (const b of list) if (b.id !== undefined && !byId.has(b.id)) byId.set(b.id, b);
  const first = [];
  for (const id of cleanBendOrder(order)) { const b = byId.get(id); if (b) { first.push(b); byId.delete(id); } }
  const rest = list.filter((b) => !first.includes(b));
  const all = [...first, ...rest];
  all.forEach((b, i) => { b.no = i + 1; });
  return all;
}

/** The full order after a move: ids of the bends as numbered now, with the one at index i moved by d (−1 up, +1 down). */
export function moveBend(bends, order, i, d) {
  const ids = orderBends(bends, order).map((b) => b.id);
  const j = i + d;
  if (i < 0 || j < 0 || i >= ids.length || j >= ids.length) return ids;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  return ids;
}

/** The note on a bend line in a DXF: "1 UP 90° R2" (the number first when there is one). */
export const bendNote = (b, words) => `${b.no ? b.no + ' ' : ''}${b.up ? words.up : words.down} ${+(+b.angle).toFixed(2)}° R${+(+b.r).toFixed(3)}`;

/**
 * The bend table as CSV text (UTF-8 by the caller): first row column names, then one row a bend in order. Numbers with a
 * point; the unit is in the column name. head = { no, name, dir, angle, r, ba, ded, t, k, table } words; sheet = { t, k, table? }.
 */
export function bendTableCsv(bends, sheet, head, words) {
  const q = (v) => { const s = String(v); return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const num = (v) => (v === null || v === undefined || !Number.isFinite(v) ? '' : String(+(+v).toFixed(6)));
  const rows = [[head.no, head.name, head.dir, head.angle, head.r, head.ba, head.ded]];
  for (const b of bends) rows.push([b.no, b.name, b.up ? words.up : words.down, num(b.angle), num(b.r), num(b.ba), b.angle >= 180 - 1e-9 ? '' : num(b.deduction)]);
  rows.push([]);
  rows.push([head.t, num(sheet.t)]);
  rows.push(sheet.table ? [head.table, sheet.table.kind] : [head.k, num(sheet.k)]);
  return rows.map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------- bend tables (0.12 ORS4.3): the person's own shop figures
/** A clean copy of a bend table, or null when it is not one. */
export function cleanTable(tb) {
  if (!tb || !TABLE_KINDS.includes(tb.kind) || !Array.isArray(tb.rows) || !tb.rows.length || tb.rows.length > TABLE_MAX_ROWS) return null;
  const rows = [];
  for (const row of tb.rows) {
    if (!Array.isArray(row) || row.length !== 4 || !row.every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
    const [t, r, a, v] = row;
    if (!(t > 0 && t <= 100 && r >= 0 && r <= 1000 && a > 0 && a <= 330 && v >= 0 && v <= 1e5)) return null;
    if (tb.kind === 'k' && v > 1) return null;
    if (tb.kind === 'deduction' && a >= 180) return null;   // no deduction from 180° on (the sharp corner is at infinity)
    rows.push([t, r, a, v]);
  }
  return { kind: tb.kind, rows };
}

/**
 * Rows from text: one row a line, "thickness, radius, angle, value" (commas, semicolons or tabs; with semicolons or tabs a
 * decimal comma is read too). A first line of words is a heading. → { rows } or { error, line }.
 */
export function parseTableText(text, kind) {
  const rows = [], lines = String(text).split(/\r?\n/);
  let first = true;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i].trim();
    if (!ln) continue;
    const other = /[;\t]/.test(ln);
    const cells = ln.split(other ? /[;\t]+/ : /\s*,\s*|\s+/).map((x) => (other ? x.trim().replace(',', '.') : x.trim())).filter((x) => x !== '');
    const vals = cells.map(Number);
    if (first && cells.length && vals.every((v) => Number.isNaN(v))) { first = false; continue; }
    first = false;
    if (cells.length !== 4 || vals.some((v) => !Number.isFinite(v))) return { error: 'columns', line: i + 1 };
    if (!cleanTable({ kind, rows: [vals] })) return { error: 'range', line: i + 1 };
    rows.push(vals);
    if (rows.length > TABLE_MAX_ROWS) return { error: 'many', line: i + 1 };
  }
  return rows.length ? { rows } : { error: 'empty', line: 0 };
}
export const tableText = (tb) => (tb ? tb.rows.map((r) => r.join(', ')).join('\n') : '');

/** Outside setback: from a bend's start to the sharp corner of the outside faces (angles under 180°). */
export const outsideSetback = (theta, r, t) => Math.tan(theta / 2) * (r + t);

/**
 * The allowance of one bend of a sheet { t, k, table? } with inner radius r through theta (radians):
 * → { ba, from: 'k' | 'table' | 'own-k' | 'own-ba', missing (a table is there but has no row for this bend), deduction (under 180°, else null) }.
 * own = { k } or { ba } (0.16): that one bend's own figure; the table is not read.
 */
export function bendOf(sheet, theta, r, own) {
  const t = sheet.t, deg = theta * 180 / Math.PI;
  const done = (ba, from, missing = false) => ({ ba, from, missing, deduction: deg < 180 - 1e-9 ? 2 * outsideSetback(theta, r, t) - ba : null });
  if (own?.ba !== undefined) return done(own.ba, 'own-ba');
  if (own?.k !== undefined) return done(bendAllowance(theta, r, t, own.k), 'own-k');
  const tb = sheet.table;
  if (tb) {
    const near = (a, b) => Math.abs(a - b) <= 1e-6;
    const rows = tb.rows.filter((x) => near(x[0], t) && near(x[1], r)).sort((a, b) => a[2] - b[2]);
    let v = null;
    const hit = rows.find((x) => Math.abs(x[2] - deg) <= 1e-6);
    if (hit) v = hit[3];
    else {
      const j = rows.findIndex((x) => x[2] > deg);
      if (j > 0) { const a = rows[j - 1], b = rows[j]; v = a[3] + (b[3] - a[3]) * (deg - a[2]) / (b[2] - a[2]); }
    }
    if (v !== null) {
      const ba = tb.kind === 'allowance' ? v : tb.kind === 'k' ? bendAllowance(theta, r, t, v) : 2 * outsideSetback(theta, r, t) - v;
      if (ba > 0 && !(tb.kind === 'deduction' && deg >= 180 - 1e-9)) return done(ba, 'table');
    }
    return done(bendAllowance(theta, r, t, sheet.k), 'k', true);
  }
  return done(bendAllowance(theta, r, t, sheet.k), 'k');
}

/** 0.15 MW.484: a Join by bend (an older PartCraft does not know the feature, so the file is versioned: part.js). */
/** 0.15: a Formed shape (an older PartCraft does not know the feature, so the file is versioned: part.js). */
export const usesSheetForm = (part) => part.features.some((f) => f.type === 'sheetform');
const inRange = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
function bendPlaceOk(f) {
  return bendRefOk(f.bend) && inRange(f.from, -1e5, 1e5) && inRange(f.across, -1e5, 1e5) && Number.isInteger(f.count) && f.count >= 1 && f.count <= 200 && (f.spacing === 'even' || inRange(f.spacing, 0.1, 1e5));
}
/** MW.1676: a form from a body, or a formed shape across a bend: an older PartCraft must say the file is newer. */
export const usesSheetFormMore = (part) => part.features.some((f) => f.type === 'sheetform' && (f.shape === 'body' || f.place === 'bend'));
export const usesSheetLoft = (part) => part.features.some((f) => f.type === 'sheetloft');   // MW.1431
export const LOFT_OUTPUTS = ['bends', 'formed'];
export const usesSheetRoll = (part) => part.features.some((f) => f.type === 'sheetroll');   // MW.1430
/** MW.1801: an older PartCraft must say the file is newer. */
export const usesSheetProjCut = (part) => part.features.some((f) => f.type === 'sheetprojcut');
export const PROJCUT_THROUGH = ['all', 'first'];
/** MW.1523: a cut on the flat, or a round shell taken as sheet metal. */
export const usesSheetFlatCut = (part) => part.features.some((f) => f.type === 'sheetflatcut' || (f.type === 'sheetconvert' && !!(f.round || f.rip || f.gap)));
export const usesSheetGusset = (part) => part.features.some((f) => f.type === 'sheetgusset');
export const usesSheetJoin = (part) => part.features.some((f) => f.type === 'sheetjoin');
/** A part with sheet metal features says file version 3 (a version-2 reader would refuse the type anyway). */
export const usesSheetMetal = (part) => part.features.some((f) => SHEET_LABELS[f.type]);
/** The base flange (or converted solid) a feature at index i builds on: the last one before it (null: none). */
export function sheetOf(part, i) { for (let j = i - 1; j >= 0; j--) if (startsSheet(part.features[j]) && !part.features[j].suppressed) return part.features[j]; return null; }
/** A bend table, or a feature a 0.11 PartCraft does not know: the file says the newest version, so it is not read by half. */
export const usesSheetNewer = (part) => part.features.some((f) => f.table || (SHEET_TYPE_LIST.includes(f.type) && f.type !== 'sheetbase' && f.type !== 'sheetflange'));

export const bendAllowance = (theta, r, t, k) => theta * (r + k * t);

/** One open chain through segments [[a, b], …] (2-D, any order and direction) → its points end to end, or null when they
 *  are not one chain (a branch, a gap, a loop, two pieces). Shared with the rib (brep-rib.js). */
export function lineChain(segs) {
  if (!segs.length) return null;
  const tol = 1e-6 * Math.max(1, ...segs.flat().map((p) => Math.hypot(p[0], p[1])));
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;
  const deg = (p) => segs.reduce((k, s) => k + (same(s[0], p) ? 1 : 0) + (same(s[1], p) ? 1 : 0), 0);
  const start = segs.flat().find((p) => deg(p) === 1);
  if (!start) return null;
  const used = new Set(), pts = [start];
  let cur = start;
  while (used.size < segs.length) {
    const k = segs.findIndex((s, i) => !used.has(i) && (same(s[0], cur) || same(s[1], cur)));
    if (k < 0) return null;
    used.add(k);
    cur = same(segs[k][0], cur) ? segs[k][1] : segs[k][0];
    pts.push(cur);
  }
  return pts.every((p, i) => i === 0 || deg(p) <= 2) ? pts : null;
}

// ---------------------------------------------------------------- the bent profile of an open base flange
const unit = (a) => mul(a, 1 / len(a)), left = (a) => [-a[1], a[0]];

/** An arc segment in profileFaces' form, from a to b about c (radius r), the short way unless sweep says otherwise. */
function arcSeg(id, c, r, a, b, ccw) {
  const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
  let a1 = Math.atan2(b[1] - c[1], b[0] - c[0]), sw = a1 - a0;
  if (ccw) { while (sw <= 0) sw += 2 * Math.PI; } else { while (sw >= 0) sw -= 2 * Math.PI; }
  const mid = [c[0] + r * Math.cos(a0 + sw / 2), c[1] + r * Math.sin(a0 + sw / 2)];
  const pts = [];
  for (let i = 0; i <= 16; i++) { const t = a0 + sw * i / 16; pts.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); }
  return { id, type: 'arc', a, b, c, r, mid, pts };
}

export function bentProfile(pts, { t, r, side = 1 }) {
  if (!Array.isArray(pts) || pts.length < 2) throw new Error('bentProfile: a path of two or more points.');   // i18n-ignore: a programming error
  const n = pts.length, dirs = [];
  for (let i = 0; i + 1 < n; i++) { const d = sub(pts[i + 1], pts[i]); if (!(len(d) > 1e-9)) throw new Error(tr('sheet.err.zero_line')); dirs.push(unit(d)); }
  // bends at the inner points
  const bends = [], trim = new Array(n).fill(0);
  for (let i = 1; i + 1 < n; i++) {
    const u = dirs[i - 1], w = dirs[i], theta = Math.atan2(cross(u, w), dot(u, w));   // signed turn, CCW positive
    if (Math.abs(theta) < 1e-9) throw new Error(tr('sheet.err.straight_on'));
    if (Math.abs(Math.abs(theta) - Math.PI) < 1e-6) throw new Error(tr('sheet.err.fold_back'));
    const toward = side * Math.sign(theta) > 0;   // the thickness grows toward the bend's centre: the path is its outer face
    const rPath = toward ? r + t : r, rOff = toward ? r : r + t;
    const d = rPath * Math.tan(Math.abs(theta) / 2);
    const c = add(pts[i], add(mul(left(u), Math.sign(theta) * rPath), mul(u, -d)));
    bends.push({ i, theta, rIn: r, rOut: r + t, rPath, rOff, d, c });
    trim[i] = d;
  }
  // legs long enough for their bends
  for (let j = 0; j + 1 < n; j++) {
    const L = len(sub(pts[j + 1], pts[j])), used = (j > 0 ? trim[j] : 0) + (j + 2 < n ? trim[j + 1] : 0);
    if (used > L + 1e-9) throw new Error(tr('sheet.err.short_leg', { n: j + 1, len: +L.toFixed(4), need: +used.toFixed(4) }));
  }
  const off = (p, dirIdx) => add(p, mul(left(dirs[dirIdx]), side * t));
  // the path side: P0 → (line, arc)… → Pn
  const segs = [];
  let id = 0, cur = pts[0];
  const path = [], offs = [];
  for (let j = 0; j + 1 < n; j++) {
    const end = j + 2 < n ? sub(pts[j + 1], mul(dirs[j], trim[j + 1])) : pts[j + 1];
    path.push({ type: 'line', a: cur, b: end });
    if (j + 2 < n) {
      const b = bends[j], next = add(pts[j + 1], mul(dirs[j + 1], trim[j + 1]));
      path.push({ type: 'arc', c: b.c, r: b.rPath, a: end, b: next, ccw: b.theta > 0 });
      cur = next;
    }
  }
  // the offset side, parallel (lines shifted, arcs concentric)
  for (const s of path) {
    if (s.type === 'line') { const k = path.indexOf(s), j = path.slice(0, k).filter((x) => x.type === 'line').length; offs.push({ type: 'line', a: off(s.a, j), b: off(s.b, j) }); }
    else { const k = path.indexOf(s), j = path.slice(0, k).filter((x) => x.type === 'line').length - 1, b = bends[j]; offs.push({ type: 'arc', c: b.c, r: b.rOff, a: off(s.a, j), b: off(s.b, j + 1), ccw: b.theta > 0 }); }
  }
  const push = (s) => { segs.push(s.type === 'line' ? { id: 's' + id++, type: 'line', a: s.a, b: s.b, pts: [s.a, s.b] } : arcSeg('s' + id++, s.c, s.r, s.a, s.b, s.ccw)); };
  path.forEach(push);
  push({ type: 'line', a: pts[n - 1], b: offs[offs.length - 1].b });   // the end cap
  for (let k = offs.length - 1; k >= 0; k--) { const s = offs[k]; push(s.type === 'line' ? { type: 'line', a: s.b, b: s.a } : { type: 'arc', c: s.c, r: s.r, a: s.b, b: s.a, ccw: !s.ccw }); }
  push({ type: 'line', a: offs[0].a, b: pts[0] });   // the start cap
  const poly = segs.flatMap((s) => s.pts.slice(0, -1));
  // the flat: straight runs (path length minus trims) + a bend allowance per bend (k applied by the caller: allowances listed)
  const straights = [];
  for (let j = 0; j + 1 < n; j++) straights.push(len(sub(pts[j + 1], pts[j])) - (j > 0 ? trim[j] : 0) - (j + 2 < n ? trim[j + 1] : 0));
  return { loop: { segs, poly }, bends, straights };
}

/** The flat length of a bent profile and its bend centre-lines (distances from the start of the flat). */
export function flatOfProfile(bp, t, k) {
  let x = 0;
  const lines = [];
  bp.straights.forEach((s, j) => {
    x += s;
    const b = bp.bends[j];
    if (!b) return;
    const ba = bendAllowance(Math.abs(b.theta), b.rIn, t, k);
    lines.push({ at: x + ba / 2, from: x, to: x + ba, angle: b.theta * 180 / Math.PI, r: b.rIn, ba });
    x += ba;
  });
  return { length: x, lines };
}
