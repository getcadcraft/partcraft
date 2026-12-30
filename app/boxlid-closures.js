/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys only; the words go through t() where they are shown. */
/**
 * boxlid-closures.js — 0.15 MW.644: the snap-on and sliding styles of Box and lid and the O-ring seal groove (DOM-free). Our own design.
 *
 *   snap   a skirt over the outside of the wall (length `depth`, wall `skirtWall`) with a bead `bead` deep on its inside at the free end,
 *          45° flanks and a flat one `bead` long; the box's outside has the same shape as a groove, the clearance away. Typed sizes only.
 *   slide  a flat lid plate that runs in grooves (`groove` deep) in the two long walls and stops against the far end wall; the near end
 *          wall is cut down to the grooves' floor. A lip one lid thickness high stands above the grooves. Optional click bumps. Typed sizes only.
 *   seal   `seal: true` on plug, both, snap and screw lids: a groove for a round cord, round the plug (plug, both: the cord presses outward
 *          on the wall) or in the box rim (snap, screw: the lid plate presses it down). The cord itself is not modelled.
 *             gland depth = cord x (1 - squeeze)   groove width = (cord section / fill) / gland depth
 *   ring   `sealKind: 'ring'` (0.16 MW.1569): a printed ring in place of the cord. The groove's width and depth are typed, and the ring is
 *          made as its own flat piece: a band `gasketH` across the groove by (grooveW - 2 gasketPlay), sitting on the groove's floor.
 *          In the rim it stands gasketH - grooveD proud; round a plug it stands that far out of the plug, `clearance` of it in the gap.
 *
 * 0.15 MW.740 (typed sizes only):
 *   latch  `latch: true` on plug, cap and flat lids of a box with straight sides: on one side or two opposite ones the lid carries a flexible
 *          hook hanging outside the wall (length `latchLength` from the rim, `latchThick` thick, `latchWidth` wide) with a 45° barb, and the
 *          box a 45° catch `latchCatch` deep. The hook's inner face stands latchCatch + clearance off the wall. A cap lid's skirt is slit there.
 *   stack  `stack: true`: a rim STACK_RIM wide and `stackDepth` high on the outer face of the lid, round the box's outline, and the matching
 *          foot under the box: its bottom `stackDepth` high is inset by STACK_RIM + `stackGap`, so another box drops into the rim.
 */
import { cellsOf, dividerRects } from './boxlid-cells.js';   // 0.16 MW.1696: the dividers the lid stops at
export const SNAP_DEFAULTS = { bead: 0.6, skirtWall: 1.2, allow: 0 };
export const SLIDE_DEFAULTS = { groove: 1, click: false, clickEach: false };   // clickEach: 0.16 MW.1696, a click at every divider across the slide
/** 0.16 MW.1018: the lid that slides on over the box. Its groove is the sliding lid's field, its skirt the snap lid's. */
export const SLIDEOVER_DEFAULTS = { groove: 1, skirtWall: 1.2 };
export const SLIDEOVER_KEYS = Object.keys(SLIDEOVER_DEFAULTS);
/** The least wall left behind an outside groove, the rim above it and the skirt below it, mm. */
export const OVER_WALL = 0.8, OVER_RIM = 1.5, OVER_BELOW = 1;
export const SEAL_DEFAULTS = { cord: 2, squeeze: 20, fill: 80 };
export const SNAP_KEYS = Object.keys(SNAP_DEFAULTS);
export const SLIDE_KEYS = Object.keys(SLIDE_DEFAULTS);
export const CORD_KEYS = Object.keys(SEAL_DEFAULTS);
/** 0.16 MW.1569: the printed ring's sizes, mm (not `ring` / `ringWall`: those are the screw lid's open ring). */
export const RING_DEFAULTS = { grooveW: 3, grooveD: 2, gasketH: 2.6, gasketPlay: 0.15 };
export const RING_KEYS = Object.keys(RING_DEFAULTS);
/** Every field a seal can carry (sealKind is written only for a printed ring). */
export const SEAL_KEYS = [...CORD_KEYS, 'sealKind', ...RING_KEYS];
/** The least section a printed ring is made with, mm: two 0.4 mm lines wide, three 0.2 mm layers high. */
export const RING_LEAST_W = 0.8, RING_LEAST_H = 0.6;
/** How much of its height a printed ring may be pressed. */
export const RING_MOST_SQUEEZE = 0.4;
export const SEAL_STYLES = ['plug', 'both', 'snap', 'screw'];
/** The least wall left beside a groove, mm (the same as the screw collar's least wall). */
export const LEAST_WALL = 0.6;
export const LATCH_DEFAULTS = { latchSides: 'long', latchCount: 2, latchWidth: 10, latchLength: 12, latchThick: 1.2, latchCatch: 0.8, latchAllow: 0 };
export const STACK_DEFAULTS = { stackDepth: 2, stackGap: 0.2 };
export const LATCH_KEYS = Object.keys(LATCH_DEFAULTS);
export const STACK_KEYS = Object.keys(STACK_DEFAULTS);
export const LATCH_STYLES = ['plug', 'cap', 'flat'];
export const LATCH_SIDES = ['long', 'short'];
/** The stacking rim's width, the slit beside a hook in a cap's skirt, and the least wall a catch stands on, mm. */
export const STACK_RIM = 1.2, LATCH_SLIT = 1, LATCH_WALL = 1;
const EPS = 1e-9;
const round = (v) => +v.toPrecision(4);

/** The style's fields with their starting values filled in. */
export const snapOf = (f) => ({ ...SNAP_DEFAULTS, ...Object.fromEntries(SNAP_KEYS.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) });
export const slideOf = (f) => ({ ...SLIDE_DEFAULTS, ...Object.fromEntries(SLIDE_KEYS.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) });
export const slideOverOf = (f) => ({ ...SLIDEOVER_DEFAULTS, ...Object.fromEntries(SLIDEOVER_KEYS.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) });
export const sealOf = (f) => ({ ...SEAL_DEFAULTS, ...Object.fromEntries(CORD_KEYS.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) });
export const ringOf = (f) => ({ ...RING_DEFAULTS, ...Object.fromEntries(RING_KEYS.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) });
export const isGasket = (f) => !!f.seal && f.sealKind === 'ring';
/** The seal groove's depth, typed (printed ring) or worked out from the cord. */
export const sealDepth = (f) => (isGasket(f) ? ringOf(f).grooveD : glandOf(f).depth);
export const latchOf = (f) => ({ ...LATCH_DEFAULTS, ...Object.fromEntries(LATCH_KEYS.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) });
export const stackOf = (f) => ({ ...STACK_DEFAULTS, ...Object.fromEntries(STACK_KEYS.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) });

/** The new fields hold usable values (a field left out takes its starting value). */
export function closureFieldsOk(f) {
  const num = (v, lo, hi) => v === undefined || (Number.isFinite(v) && v >= lo && v <= hi);
  return num(f.bead, 1e-6, 1e4) && num(f.skirtWall, 1e-6, 1e4) && num(f.allow, 0, 100) && num(f.groove, 1e-6, 1e4)
    && (f.click === undefined || typeof f.click === 'boolean') && (f.clickEach === undefined || typeof f.clickEach === 'boolean') && (f.seal === undefined || typeof f.seal === 'boolean')
    && num(f.cord, 0.1, 100) && num(f.squeeze, 5, 40) && num(f.fill, 40, 95)
    && (f.sealKind === undefined || f.sealKind === 'ring') && num(f.grooveW, 0.1, 100) && num(f.grooveD, 0.1, 100) && num(f.gasketH, 0.1, 100) && num(f.gasketPlay, 0, 0.5)
    && (f.latch === undefined || typeof f.latch === 'boolean') && (f.latchSides === undefined || LATCH_SIDES.includes(f.latchSides))
    && (f.latchCount === undefined || f.latchCount === 1 || f.latchCount === 2) && num(f.latchWidth, 1, 1e4) && num(f.latchLength, 1e-6, 1e4)
    && num(f.latchThick, 0.4, 100) && num(f.latchCatch, 1e-6, 100) && num(f.latchAllow, 0, 100)
    && (f.stack === undefined || typeof f.stack === 'boolean') && num(f.stackDepth, 0.4, 100) && num(f.stackGap, 0, 5);
}

/**
 * Where the latches sit and how far a hook bends: { axis: 'x' | 'y' (the latched sides' normal, in the box's own frame), sides: [±1], half (the
 * box's half size along the axis), straight (the flat length of that side), catch, width, thick, deflection, length (the bending length, rim to
 * the middle of the barb), strain (percent at the hook's root, the snap clip's 1.5 t y / L²), allow, over }.
 */
export function latchFacts(f) {
  const l = latchOf(f), longAxis = f.length >= f.width ? 'y' : 'x';
  const axis = l.latchSides === 'long' ? longAxis : longAxis === 'y' ? 'x' : 'y';
  const half = (axis === 'y' ? f.width : f.length) / 2, straight = (axis === 'y' ? f.length : f.width) - 2 * f.radius;
  const p = l.latchCatch, deflection = p - f.clearance, length = l.latchLength - 1.5 * p;
  const strain = 100 * 1.5 * l.latchThick * deflection / (length * length);
  return { axis, sides: l.latchCount === 1 ? [-1] : [1, -1], half, straight, catch: p, width: l.latchWidth, thick: l.latchThick, reach: l.latchLength, deflection, length, strain, allow: l.latchAllow, over: l.latchAllow > 0 && strain > l.latchAllow };
}

/** [message key, values] when the latches or the stacking rim cannot be made, else null. */
export function extrasProblem(f) {
  if (f.latch) {
    if (!LATCH_STYLES.includes(f.style)) return ['boxlid.err.latch_style'];
    if (Math.abs(f.length - f.width) < 1e-9 * Math.max(1, f.length) && f.radius >= f.length / 2 - 1e-9) return ['boxlid.err.latch_round'];
    const F = latchFacts(f), p = F.catch;
    if (F.straight < F.width + 2 * LATCH_SLIT - EPS) return ['boxlid.err.latch_side', { max: round(Math.max(F.straight - 2 * LATCH_SLIT, 0)) }];
    if (!(p > f.clearance + EPS)) return ['boxlid.err.latch_no_catch', { min: round(f.clearance) }];
    if (f.wall < Math.max(LATCH_WALL, p) - EPS) return ['boxlid.err.latch_wall', { min: round(Math.max(LATCH_WALL, p)) }];
    if (F.reach < 5 * p + 0.5 - EPS) return ['boxlid.err.latch_short', { min: round(5 * p + 0.5) }];
    if (F.reach > f.height - 1 + EPS) return ['boxlid.err.latch_low', { min: round(F.reach + 1) }];
    if (F.over) return ['boxlid.err.latch_strain', { strain: +F.strain.toFixed(2), allow: F.allow }];
  }
  if (f.stack) {
    if (f.style === 'slide' || f.style === 'slideover') return ['boxlid.err.stack_slide'];
    const s = stackOf(f), inset = STACK_RIM + s.stackGap;
    if (s.stackDepth > f.height / 2 + EPS) return ['boxlid.err.stack_deep', { max: round(f.height / 2) }];
    if (Math.min(f.length, f.width) <= 2 * inset + 1) return ['boxlid.err.stack_small', { min: round(2 * inset + 1) }];
    if (s.stackDepth > f.floor - LEAST_WALL + EPS && f.wall - inset < LEAST_WALL - EPS) return ['boxlid.err.stack_floor', { floor: round(s.stackDepth + LEAST_WALL), wall: round(inset + LEAST_WALL) }];
  }
  return null;
}

/**
 * Where the snap bead sits, measured down from the rim: { length (the bending length, rim to the middle of the bead), from, to (the bead's
 * extent), deflection (how far the skirt is pushed out as the bead passes the rim), strain (percent at the skirt's root), over }.
 * Strain is the rectangular cantilever's 1.5 t y / L², as for a snap clip with a beam of one thickness.
 */
export function snapFacts(f) {
  const s = snapOf(f), b = s.bead, length = f.depth - 1.5 * b, deflection = b - f.clearance;
  const strain = 100 * 1.5 * s.skirtWall * deflection / (length * length);
  return { length, from: f.depth - 3 * b, to: f.depth, deflection, strain, over: s.allow > 0 && strain > s.allow, bead: b, skirtWall: s.skirtWall, allow: s.allow };
}

/** The sliding lid's heights and sizes: sill (the grooves' floor, above the box's base), channel (groove height), lip, the plate. */
export function slideFacts(f) {
  const g = slideOf(f).groove, c = f.clearance, T = f.thick, inW = f.width - 2 * f.wall;
  const channel = T + 2 * c, lip = T, sill = f.height - lip - channel;
  return { groove: g, channel, lip, sill, plate: [f.length - f.wall - c, inW + 2 * (g - c)], bump: 2 * c + 0.3 };
}

/** 0.16 MW.1696: the flat of roof kept between two dimples, and between a dimple and the corner round, mm. */
export const STATION_GAP = 0.4, STATION_EDGE = 0.5;

/**
 * 0.16 MW.1696: a click at every divider. A second pair of ridges sits `offset` short of the lid's inner end (its +x end, the last to leave:
 * the lid opens toward -x), the same section as the closing click's. The box gets a dimple for them at the shut place and one for each
 * divider across the slide, `offset` short of the divider's middle, so they click in when the lid's inner end stands over that middle:
 * compartments 1 to k (from the +x end) are then open. In the box's frame: { offset, ridge (the ridges' x, lid shut), shut, stations: [{ k,
 * divider (its middle), x (the dimple) }], closing (the closing click's x), spacing, minLength (the shortest compartment that works) }.
 * The last station also keeps clear of the closing click's place, on or off, so ticking that box never turns the step red.
 */
export function clickStations(f) {
  const F = slideFacts(f), c = f.clearance, h = F.bump, half = h + c, cells = cellsOf(f);
  const corner = Math.max(f.wall, f.radius), end = f.length / 2 - f.wall - c;   // the lid's inner end, shut
  const ridge = f.length / 2 - corner - half - STATION_EDGE;
  const offset = end - ridge;
  const across = dividerRects(f).slice(0, cells.nL - 1).map(([x0, x1]) => (x0 + x1) / 2).sort((a, b) => b - a);
  const closing = -f.length / 2 + corner + 3 + half;
  const apart = 2 * half + STATION_GAP;
  // shut to the first station: iL + d/2 - c >= apart; the last station to the closing click: (middle - offset) - closing >= apart
  const minLength = Math.max(apart + c - cells.d / 2, apart + offset + corner + 3 + half - f.wall - cells.d / 2);
  return { offset, ridge, shut: ridge, stations: across.map((divider, i) => ({ k: i + 1, divider, x: divider - offset })), closing, spacing: cells.iL + cells.d, minLength };
}

/** 0.16 MW.1696: [message key, values] when the clicks at the dividers cannot be made, else null. */
function clickEachProblem(f) {
  const cells = cellsOf(f), F = slideFacts(f);
  if (cells.nL < 2) return [cells.nW > 1 ? 'boxlid.err.click_each_along' : 'boxlid.err.click_each_none'];
  // the dimple goes `bump - clearance` up into the lip, which is one lid thickness high
  if (f.thick - (F.bump - f.clearance) < LEAST_WALL - EPS) return ['boxlid.err.click_each_roof', { min: round(F.bump - f.clearance + LEAST_WALL), wall: LEAST_WALL }];
  const S = clickStations(f);
  if (cells.iL < S.minLength - 1e-9) return ['boxlid.err.click_each_narrow', { min: +(Math.ceil(S.minLength * 10 - 1e-6) / 10).toFixed(1) }];
  return null;
}

/**
 * 0.16 MW.1018: the outside grooves and the rails in them. In (d, z), d measured into the wall from its outer face: the groove is `groove`
 * deep, `mouth` high at the face and `flat` high at its deepest, both faces at 45°, so neither the box (upright) nor the lid (upside down)
 * has an overhang past 45°. `top` is the groove's upper edge at the face, `foot` its lower edge, `skirtFoot` the skirt's lower edge.
 * The rail is the groove less `clearance` on every face: `rail` deep beyond the wall's face. `travel` is how far the lid slides to come off.
 */
export function slideOverFacts(f) {
  const s = slideOverOf(f), g = s.groove, c = f.clearance;
  const flat = Math.max(1, 2 * c + 0.6), mouth = flat + 2 * g, top = f.height - OVER_RIM, foot = top - mouth;
  const L = f.length, W = f.width;
  return { groove: g, skirtWall: s.skirtWall, play: c, flat, mouth, top, foot, skirtFoot: foot - OVER_BELOW, rail: g - c, travel: L - f.wall - c,
    plate: [L + c + s.skirtWall, W + 2 * (c + s.skirtWall)], railArea: g * (mouth - 2 * Math.SQRT2 * c) - g * (g - 2 * c) };
}

/** The groove for the cord: { depth (gland), width }. */
export function glandOf(f) {
  const s = sealOf(f), depth = s.cord * (1 - s.squeeze / 100);
  return { cord: s.cord, squeeze: s.squeeze, fill: s.fill, depth, width: (Math.PI * s.cord * s.cord / 4) / (s.fill / 100) / depth };
}

/**
 * The seal groove for this lid: { error: [key, values] } or { where: 'plug' | 'rim', width, depth (gland), cut (into the plug), left (wall left),
 * z / mid (rim: the groove's middle measured in from the outside), ... }. `ring` is the plug's wall (plug, both), `band` the flat rim width.
 * @param f the feature  @param room { ring } for plug and both, { band, inner } for a rim
 */
export function sealDims(f, room) {
  if (isGasket(f)) return gasketDims(f, room);
  const g = glandOf(f), c = f.clearance;
  if (f.style === 'plug' || f.style === 'both') {
    const cut = g.depth - c;
    if (!(cut > 0.05)) return { error: ['boxlid.err.seal_small'] };
    if (f.depth < g.width + 1 - EPS) return { error: ['boxlid.err.seal_short', { min: round(g.width + 1) }] };
    const left = room.ring - cut;
    if (left < LEAST_WALL - EPS) return { error: ['boxlid.err.seal_wall', { min: LEAST_WALL, need: round(cut + LEAST_WALL) }] };
    return { ...g, where: 'plug', cut, left };
  }
  const left = (room.band - g.width) / 2;
  if (left < LEAST_WALL - EPS) return { error: ['boxlid.err.seal_rim', { min: LEAST_WALL, need: round(g.width + 2 * LEAST_WALL + (room.inner || 0)) }] };
  return { ...g, where: 'rim', cut: g.depth, left, mid: room.band / 2 };
}

/** sealDims for a printed ring: the typed groove, and `gasket` = { w (the ring's size along the groove's width), h (across its depth) }. */
function gasketDims(f, room) {
  const o = ringOf(f), c = f.clearance, plug = f.style === 'plug' || f.style === 'both';
  const width = o.grooveW, depth = o.grooveD, h = o.gasketH, w = width - 2 * o.gasketPlay;
  if (plug ? !(h > depth + c + EPS) : !(h > depth + EPS)) return { error: [plug ? 'boxlid.err.ring_squeeze_plug' : 'boxlid.err.ring_squeeze', { min: round(plug ? depth + c : depth) }] };
  if (h - depth > RING_MOST_SQUEEZE * h + EPS) return { error: ['boxlid.err.ring_tall', { max: round(depth / (1 - RING_MOST_SQUEEZE)) }] };
  if (w < RING_LEAST_W - EPS || h < RING_LEAST_H - EPS) return { error: ['boxlid.err.ring_section', { w: RING_LEAST_W, h: RING_LEAST_H, groove: round(RING_LEAST_W + 2 * o.gasketPlay) }] };
  const out = { kind: 'ring', width, depth, gasket: { w, h, play: o.gasketPlay } };
  if (plug) {
    if (f.depth < width + 1 - EPS) return { error: ['boxlid.err.seal_short', { min: round(width + 1) }] };
    const left = room.ring - depth;
    if (left < LEAST_WALL - EPS) return { error: ['boxlid.err.ring_wall', { min: LEAST_WALL, need: round(depth + LEAST_WALL) }] };
    return { ...out, where: 'plug', cut: depth, left };
  }
  const left = (room.band - width) / 2;
  if (left < LEAST_WALL - EPS) return { error: ['boxlid.err.ring_rim', { min: LEAST_WALL, need: round(width + 2 * LEAST_WALL + (room.inner || 0)) }] };
  if (f.mode !== 'opening' && depth > f.height - f.floor + EPS) return { error: ['boxlid.err.ring_deep', { max: round(f.height - f.floor) }] };
  return { ...out, where: 'rim', cut: depth, left, mid: room.band / 2 };
}

/** The printed ring's two edges in the flat, as offsets from the outline it follows (rim: the box's outline; plug: the plug's). */
export const ringEdges = (d) => (d.where === 'plug' ? [-d.cut, d.gasket.h - d.cut] : [-(d.mid + d.gasket.w / 2), -(d.mid - d.gasket.w / 2)]);
/** How high the ring lies on the plate: the size along the groove's depth (rim) or along its width (round a plug). */
export const ringRise = (d) => (d.where === 'plug' ? d.gasket.w : d.gasket.h);

/** [message key, values] when a snap or slide lid typed in sizes cannot be made, else null. */
export function closureProblem(f) {
  if (f.latch && !LATCH_STYLES.includes(f.style)) return ['boxlid.err.latch_style'];   // MW.740: a style that takes neither is said first
  if (f.stack && (f.style === 'slide' || f.style === 'slideover')) return ['boxlid.err.stack_slide'];
  if (f.style === 'slideover') {
    const s = slideOverOf(f), F = slideOverFacts(f);
    if (f.radius > 1e-9) return ['boxlid.err.over_square'];
    if ((f.posts | 0) > 0) return ['boxlid.err.slide_posts'];
    if (f.wall - s.groove < OVER_WALL - EPS) return ['boxlid.err.over_wall', { min: OVER_WALL, max: round(Math.max(f.wall - OVER_WALL, 0)) }];
    if (!(s.groove - f.clearance >= 0.3 - EPS)) return ['boxlid.err.slide_fit', { min: round(f.clearance + 0.3) }];
    if (F.skirtFoot < 0.5 - EPS) return ['boxlid.err.over_low', { min: round(F.mouth + OVER_RIM + OVER_BELOW + 0.5) }];
  }
  if (f.style === 'snap') {
    const s = snapOf(f);
    if (!(s.bead > f.clearance + EPS)) return ['boxlid.err.snap_no_catch', { min: round(f.clearance) }];
    if (f.wall - s.bead < LEAST_WALL - EPS) return ['boxlid.err.snap_wall', { min: LEAST_WALL, max: round(Math.max(f.wall - LEAST_WALL, 0)) }];
    if (f.depth < 3 * s.bead + 0.5 - EPS) return ['boxlid.err.snap_short', { min: round(3 * s.bead + 0.5) }];
    if (f.seal && f.depth - 3 * s.bead < sealDepth(f) + LEAST_WALL - EPS) return ['boxlid.err.snap_seal_close', { min: round(3 * s.bead + sealDepth(f) + LEAST_WALL) }];
  }
  if (f.style === 'slide') {
    const s = slideOf(f), F = slideFacts(f), short = Math.min(f.length, f.width);
    if (2 * f.radius >= short - 1e-6) return ['boxlid.err.slide_round'];
    if ((f.posts | 0) > 0) return ['boxlid.err.slide_posts'];
    if (f.wall - s.groove < LEAST_WALL - EPS) return ['boxlid.err.slide_wall', { min: LEAST_WALL, max: round(Math.max(f.wall - LEAST_WALL, 0)) }];
    if (!(s.groove - f.clearance >= 0.3 - EPS)) return ['boxlid.err.slide_fit', { min: round(f.clearance + 0.3) }];
    if (!(F.sill > f.floor + EPS)) return ['boxlid.err.slide_low', { min: round(f.floor + F.lip + F.channel) }];
    if (s.click && !(0.3 + f.clearance < f.thick - EPS && f.length > 2 * Math.max(f.wall, f.radius) + 3 + 4 * F.bump + f.wall)) return ['boxlid.err.slide_click'];
    if (s.clickEach) { const e = clickEachProblem(f); if (e) return e; }
  }
  return extrasProblem(f);
}

/** Area of the offset by d of a rounded rectangle L x W, radius r (offset the corners as arcs; an inward offset past the radius leaves them square). */
export function offsetArea(L, W, r, d) {
  const R = r > 0 ? Math.max(r + d, 0) : 0;
  return (L + 2 * d) * (W + 2 * d) - (4 - Math.PI) * R * R;
}

/** Volume of the bead-shaped ring (snap): its profile is 45° out, a flat, 45° back, `b` deep; along the outline at offset `base`. */
export function beadVolume(L, W, r, base, b) {
  // the ring between offset base and base - d(z): a trapezoid of d over 3b; Simpson's rule is exact on each linear piece (the area is quadratic in d)
  const strip = (d) => offsetArea(L, W, r, base) - offsetArea(L, W, r, base - d);
  const ramp = (b / 6) * (strip(0) + 4 * strip(b / 2) + strip(b));
  return 2 * ramp + strip(b) * b;
}
