/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys only; the words go through t() where they are shown. */
/**
 * boxlid-lids.js — 0.16 MW.1102: what each separate lid of Box and lid can carry: a cap over a lip, a latch, magnets, a label and a hinge
 * (DOM-free). Our own design. Every key is optional, written only when it is not at its start value, and means something only when
 * separateLids(f) (see boxlid-cells.js).
 *
 *   style 'cap'   the box gets a lip CAP_LIP thick and `depth` high, flush with its outside along the walls and centred on each divider
 *                 between two different lids; each lid has a skirt CAP_SKIRT thick and `depth` high that stands on the rim just inside the lip
 *                 (`clearance` between). The plate keeps the lid's footprint. An outside wall needs CAP_LIP + clearance + CAP_SKIRT, a
 *                 divider CAP_LIP + 2 x (clearance + CAP_SKIRT).
 *   latch         one hook in the middle of the lid's free long side (the outside wall); the single lid's latch, one per lid
 *   lidMagnet     magnetD x magnetT with magnetFit per side: a blind pocket from the lid's underside and one facing it in the rim, one axis
 *                 0.16 MW.1552: magnetShape 'hex' makes both pockets six-sided, magnetD + 2 x magnetFit across the flats, turned magnetTurn degrees
 *                 from the box's length; widths of rim and lid are then checked against the corners
 *   lidLabel      a rounded recess labelL x labelW (start 70 % of the lid), labelDepth deep, in the middle of the lid's top
 *   lidHinge      two open clips on the box wall and a pin on a tab of the lid, centred on the lid's back edge. Rows of 1: back = +y;
 *                 rows of 2: each row hinges on its own outside wall. The pivot lies on the lid's underside plane, so every part of the lid is
 *                 farther from it than the box parts it passes: the lid lies back to 180 degrees and plug lids need no relief.
 */
import { cellsOf, separateLids, lidPieces, hasDividers, LID_GAP, isDoors, DOOR_GAP_MAX } from './boxlid-cells.js';
import { LATCH_STYLES, LATCH_SLIT, latchFacts, extrasProblem } from './boxlid-closures.js';
import { POCKET_SHAPES, cornerRadius } from './magnet-shape.js';   // 0.16 MW.1552

export const LID_DEFAULTS = { magnetD: 6, magnetT: 2, magnetFit: 0.1, magnetShape: 'round', magnetTurn: 0, labelDepth: 0.4 };
export const LID_KEYS = ['lidMagnet', 'magnetD', 'magnetT', 'magnetFit', 'magnetShape', 'magnetTurn', 'lidLabel', 'labelL', 'labelW', 'labelDepth', 'lidHinge'];
export const CAP_LIP = 0.8, CAP_SKIRT = 0.8;
/** The least material left over, beside and above a pocket or a recess, mm. */
export const LEAST_LEFT = 0.6;
export const LABEL_SHARE = 0.7, LABEL_CORNER = 1, HINGE_EDGE = 4;
/** The click-on hinge's own numbers (the hardware hinge's start values). */
export const HINGE = { pin: 3, knuckle: 7, clearance: 0.3, snap: 15, segment: 4, maxLength: 24, thickLeast: 1.5 };
const EPS = 1e-9;
const R4 = (v) => +Number(v).toPrecision(4);

export const lidOf = (f) => ({ ...LID_DEFAULTS, ...Object.fromEntries(Object.keys(LID_DEFAULTS).filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) });
/** Does this box use something of MW.1102 (a newer file version)? */
export const usesHexLidMagnets = (f) => separateLids(f) && !!f.lidMagnet && f.magnetShape === 'hex';   // 0.16 MW.1552
export const usesLidExtras = (f) => separateLids(f) && (!!f.lidMagnet || !!f.lidLabel || !!f.lidHinge || !!f.latch || f.style === 'cap');

/** The click-on hinge's sizes for a lid whose back edge is `lidLen` long. */
export function hingeDims(lidLen, span = lidLen - HINGE_EDGE) {
  const H = HINGE, Rk = H.knuckle / 2, rb = H.pin / 2 + H.clearance, hc = H.clearance;
  const least = 3 * H.segment + 2 * hc, length = Math.min(Math.max(span, least), H.maxLength), kw = (length - 2 * hc) / 3;
  return { length, kw, least, Rk, rb, pinR: H.pin / 2, da: Rk + hc, opening: H.pin * (1 - H.snap / 100), arm: Rk - rb, hc, leastLid: least + HINGE_EDGE };
}

/** The cap's lip and skirt numbers. */
export const capDimsOf = (f) => ({ lip: CAP_LIP, skirt: CAP_SKIRT, high: f.depth, wall: CAP_LIP + f.clearance + CAP_SKIRT, divider: CAP_LIP + 2 * (f.clearance + CAP_SKIRT) });
/** Height of the lid plate's underside above the box's base. */
export const plateZ = (f) => f.height + (f.style === 'cap' ? f.depth : 0);

/**
 * Where each separate lid's features go, in the box's own frame (seated; y not mirrored), in the order of lidPieces:
 * { piece, row, xc, yc, len, wid, hinge (±1 back side, 0 none), front (±1 free side, 0 none), wallFront (the free side is an outside wall), pocketY, label: {L, W} | null }.
 */
export function lidSpots(f) {
  if (!separateLids(f)) return [];
  const c = cellsOf(f), D = lidOf(f), r = cornerRadius(D.magnetD + 2 * D.magnetFit, D.magnetShape);
  const doors = isDoors(f);
  return lidPieces(f).map((piece, idx) => {
    const j = doors ? idx : idx % c.nW, [x0, x1, y0, y1] = piece.foot, len = x1 - x0, wid = y1 - y0;
    const hinge = f.lidHinge ? (doors ? (j === 0 ? -1 : 1) : c.nW === 1 ? 1 : (j === 0 ? -1 : 1)) : 0;
    let front = 0, wallFront = false;
    if (doors) front = j === 0 ? 1 : -1;   // the free side faces the middle, where there is no wall
    else if (hinge) { front = -hinge; wallFront = c.nW === 1; }
    else if (c.nW === 1 || j === 0) { front = -1; wallFront = true; }
    else if (j === c.nW - 1) { front = 1; wallFront = true; }
    const pocketY = front * (f.width / 2 - f.wall / 2), xc = (x0 + x1) / 2, yc = (y0 + y1) / 2;
    let label = null;
    if (f.lidLabel) {
      let W = f.labelW ?? LABEL_SHARE * wid;
      if (f.labelW === undefined && f.lidMagnet && wallFront) W = Math.min(W, Math.max(2 * (Math.abs(pocketY - yc) - r - LEAST_LEFT), 0));   // the start size keeps clear of the pocket
      label = { L: f.labelL ?? LABEL_SHARE * len, W };
    }
    const reach = Math.min(xc - Math.max(x0, -f.length / 2 + f.radius), Math.min(x1, f.length / 2 - f.radius) - xc);   // the hinge stays on the straight wall
    // 0.16 MW.1606: a door's magnets sit in the two end walls beside the gap; other lids have one, in the free long wall
    const pockets = doors ? [-1, 1].map((sx) => doorPocket(f, sx, j === 0 ? -1 : 1, r)) : [[xc, pocketY]];
    return { piece, row: j, xc, yc, len, wid, hinge, hspan: Math.min(len - HINGE_EDGE, 2 * reach), front, wallFront, pocketY, label, pocketR: r, pockets };
  });
}

/** 0.16 MW.1606: the centre of a door's magnet in the end wall at sx (+-1), on the door's side sy (+-1): in the middle of the wall
 *  (following a rounded corner when it reaches that far) and as near the gap as the wall that must be left allows. */
export function doorPocket(f, sx, sy, r) {
  const y = cellsOf(f).gap / 2 + r + LEAST_LEFT, rad = f.radius, over = y - (f.width / 2 - rad);
  let x = f.length / 2 - f.wall / 2;
  if (over > 0 && rad > f.wall / 2) x = f.length / 2 - rad + Math.sqrt(Math.max((rad - f.wall / 2) ** 2 - over * over, 0));
  return [sx * x, sy * y];
}

/** 0.16 MW.1606: how deep below the hinge a door reaches into the box (plug step, cap skirt). */
export const doorDrop = (f) => (f.style === 'flat' ? 0 : f.depth);
/** The distance from a door's hinge to the middle of the box, across. */
export const hingeReach = (f) => f.width / 2 + HINGE.knuckle / 2 + HINGE.clearance;
/**
 * The least gap the two doors need: the hinge turns about the underside of the lid, so only what reaches below it (the step or skirt,
 * `drop` deep) swings past the free edge, at most sqrt(a^2 + drop^2) from the hinge for a free edge a = reach - gap / 2 from it. It
 * stays off the other door (reach + gap / 2 from the same hinge) when gap >= drop^2 / (2 reach); 0.05 mm to spare.
 */
export const doorLeastGap = (f) => (doorDrop(f) > 0 ? doorDrop(f) ** 2 / (2 * hingeReach(f)) + 0.05 : 0);
/** How far from the middle a door's step or skirt ends: half the gap, or a hair more where that is needed for its lower corner never to
 *  pass the middle (reach - sqrt(reach^2 - drop^2)), so that both doors can be opened at once. */
export function doorEnd(f) {
  const A = hingeReach(f), D = doorDrop(f);
  return Math.max(cellsOf(f).gap / 2, D < A ? A - Math.sqrt(A * A - D * D) : A);
}

/** [message key, values] when the lids cannot carry what is asked, else null. Called after cellsProblem. */
export function lidsProblem(f) {
  if (!separateLids(f)) {
    if (f.lidMagnet || f.lidLabel || f.lidHinge) return ['boxlid.err.lid_needs_lids'];
    return null;
  }
  const c = cellsOf(f), T0 = f.thick, D = lidOf(f), spots = lidSpots(f), W = f.width, L = f.length, doors = isDoors(f);
  if (doors && !f.lidHinge) return ['boxlid.err.doors_hinge'];
  if (doors && f.latch) return ['boxlid.err.doors_latch'];
  if (f.style === 'cap') {
    const d = capDimsOf(f);
    if (!(f.depth >= 1 - EPS)) return ['boxlid.err.lid_cap_depth', { min: 1 }];
    if (f.wall < d.wall - EPS) return ['boxlid.err.lid_cap_wall', { min: R4(d.wall) }];
    if (!doors && spots.length > 1 && hasDividers(f) && c.d < d.divider - EPS) return ['boxlid.err.lid_cap_divider', { min: R4(d.divider) }];
  }
  if (f.latch) {
    if (L < W) return ['boxlid.err.lid_latch_long'];
    if (spots.some((s) => !s.wallFront)) return [f.lidHinge && c.nW === 2 ? 'boxlid.err.lid_latch_hinge' : 'boxlid.err.lid_latch_wall'];
    const F = latchFacts(f), least = F.width + 2 * LATCH_SLIT;
    const short = Math.min(...spots.map((s) => s.len));
    if (short < least - EPS) return ['boxlid.err.lid_latch_short', { min: R4(least) }];
  }
  if (f.lidMagnet) {
    if (!(D.magnetD > 0 && D.magnetT > 0 && D.magnetFit >= 0 && Number.isFinite(D.magnetD + D.magnetT + D.magnetFit))) return ['boxlid.err.positive'];
    const pd = D.magnetD + 2 * D.magnetFit, deep = D.magnetT + D.magnetFit;
    const hex = D.magnetShape === 'hex', wide = 2 * cornerRadius(pd, D.magnetShape);   // MW.1552: a hexagon is wider at its corners than across its flats
    if (f.style === 'cap') return ['boxlid.err.lid_magnet_cap'];
    if (!doors && spots.some((s) => !s.wallFront)) return ['boxlid.err.lid_magnet_wall'];
    if (T0 < deep + LEAST_LEFT - EPS) return ['boxlid.err.lid_magnet_thin', { min: R4(deep + LEAST_LEFT), depth: R4(deep) }];
    if (f.wall < wide + 2 * LEAST_LEFT - EPS) return [hex ? 'boxlid.err.lid_magnet_rim_hex' : 'boxlid.err.lid_magnet_rim', { min: R4(wide + 2 * LEAST_LEFT), pocket: R4(wide) }];
    if (Math.min(...spots.map((s) => s.len)) < wide + 2 * LEAST_LEFT - EPS) return ['boxlid.err.lid_magnet_short', { min: R4(wide + 2 * LEAST_LEFT) }];
    if (deep > f.height - f.floor - EPS) return ['boxlid.err.depth', { max: R4(f.height - f.floor) }];
    if (doors) {   // each door holds its pocket beside the gap, and the two magnets of a door keep apart
      const need = c.gap / 2 + wide + 2 * LEAST_LEFT;
      if (W / 2 < need - EPS) return ['boxlid.err.doors_magnet_narrow', { min: R4(2 * need) }];
    }
  }
  if (f.lidLabel) {
    const ld = D.labelDepth;
    if (!(ld > 0 && Number.isFinite(ld) && (f.labelL === undefined || f.labelL > 0) && (f.labelW === undefined || f.labelW > 0))) return ['boxlid.err.positive'];
    if (T0 - ld < LEAST_LEFT - EPS) return ['boxlid.err.lid_label_thin', { min: R4(ld + LEAST_LEFT) }];
    const maxL = Math.min(...spots.map((s) => s.len)) - 2 * LEAST_LEFT, maxW = Math.min(...spots.map((s) => s.wid)) - 2 * LEAST_LEFT;
    if (!(2 * LABEL_CORNER <= maxL + EPS && 2 * LABEL_CORNER <= maxW + EPS)) return ['boxlid.err.lid_label_small'];
    for (const s of spots) {
      if (s.label.L > maxL + EPS || s.label.W > maxW + EPS) return ['boxlid.err.lid_label_big', { l: R4(maxL), w: R4(maxW) }];
      if (!(s.label.W >= 2 * LABEL_CORNER - EPS)) return ['boxlid.err.lid_label_magnet', { max: R4(Math.max(0, 2 * (Math.abs(s.pocketY - s.yc) - s.pocketR - LEAST_LEFT))) }];
      if (doors && f.lidMagnet && T0 - (D.magnetT + D.magnetFit) - ld < LEAST_LEFT - EPS && s.pockets.some(([px, py]) =>
        Math.abs(px) - s.label.L / 2 < s.pocketR + LEAST_LEFT - EPS && Math.abs(py - s.yc) - s.label.W / 2 < s.pocketR + LEAST_LEFT - EPS))
        return ['boxlid.err.doors_label_magnet', { max: R4(Math.max(0, 2 * (Math.abs(s.pockets[1][0]) - s.pocketR - LEAST_LEFT))) }];
      if (f.lidMagnet && s.wallFront && s.label.W / 2 + s.pocketR + LEAST_LEFT > Math.abs(s.pocketY - s.yc) + EPS && s.label.L / 2 + 0 > -1)
        return ['boxlid.err.lid_label_magnet', { max: R4(Math.max(0, 2 * (Math.abs(s.pocketY - s.yc) - s.pocketR - LEAST_LEFT))) }];
    }
  }
  if (f.lidHinge) {
    if (!doors && c.nW > 2) return ['boxlid.err.lid_hinge_rows'];
    if (L < W) return ['boxlid.err.lid_hinge_long'];
    const H = hingeDims(Infinity), short = Math.min(...spots.map((s) => s.len));
    if (short < H.leastLid - EPS) return ['boxlid.err.lid_hinge_short', { min: R4(H.leastLid), least: R4(H.least) }];
    if (T0 < HINGE.thickLeast - EPS) return ['boxlid.err.lid_hinge_thick', { min: HINGE.thickLeast }];
    for (const s of spots) if (s.hspan < H.least - EPS) return ['boxlid.err.lid_hinge_corner', { r: R4(f.radius), min: R4(H.least) }];
  }
  if (doors) {
    const min = doorLeastGap(f);
    if (c.gap < min - EPS) return [min > DOOR_GAP_MAX ? 'boxlid.err.doors_step_deep' : 'boxlid.err.doors_gap', { min: +(Math.ceil(min * 100 - 1e-6) / 100).toFixed(2), depth: R4(doorDrop(f)), max: R4(Math.floor(Math.sqrt((DOOR_GAP_MAX - 0.05) * 2 * hingeReach(f)) * 10) / 10) }];
  }
  return null;
}

/** Counts and sizes the facts line shows: { magnets, pocket: [d, depth] | null, open (degrees the lid opens) | 0, hinge, label: [l, w] | null }. */
export function lidFacts(f) {
  if (!separateLids(f)) return null;
  const spots = lidSpots(f), D = lidOf(f);
  return { magnets: f.lidMagnet ? 2 * spots.reduce((n, s) => n + s.pockets.length, 0) : 0, pocket: f.lidMagnet ? [D.magnetD + 2 * D.magnetFit, D.magnetT + D.magnetFit] : null,
    open: f.lidHinge ? 180 : 0, hinge: f.lidHinge ? hingeDims(Infinity, Math.min(...spots.map((s) => s.hspan))) : null,
    label: f.lidLabel ? [spots[0].label.L, spots[0].label.W, D.labelDepth] : null, latches: f.latch ? spots.length : 0 };
}

/** Is this a legal value set (a file): the keys hold usable values. */
export function lidFieldsOk(f) {
  const num = (v, lo, hi) => v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi);
  const bool = (v) => v === undefined || v === true;
  return bool(f.lidMagnet) && bool(f.lidLabel) && bool(f.lidHinge) && num(f.magnetD, 1e-6, 1e4) && num(f.magnetT, 1e-6, 1e4) && num(f.magnetFit, 0, 10)
    && (f.magnetShape === undefined || POCKET_SHAPES.includes(f.magnetShape)) && num(f.magnetTurn, -360, 360)
    && num(f.labelL, 1e-6, 1e5) && num(f.labelW, 1e-6, 1e5) && num(f.labelDepth, 1e-6, 1e4);
}
export { LATCH_STYLES, extrasProblem, LID_GAP };
