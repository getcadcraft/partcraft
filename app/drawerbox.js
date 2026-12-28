/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys and identifiers only. */
/**
 * drawerbox.js — 0.16 MW.1596: the Printed hardware kind Drawer box, DOM-free: a box open at the front with a drawer on rails, front styles and pulls.
 * Millimetres, 64-bit. Our own design and our own sizes.
 *
 * In the box's frame: x = width across the front, y = depth (front = -y, back +y), z = up; the box stands on z = 0.
 * Fields (the outside sizes use the names length / width / height that the other boxes use):
 *   length, width, height (outside: across, front to back, up), wall (sides and back), bottom (floor), topT (top), radius (the corners that run front to back)
 *   clearance (every sliding face), drWall, drFloor (the drawer's own walls and floor)
 *   rails 'under' | 'sides', railW 2..10 (the rail's width on the face; its height is half of it, so both flanks lean at 45 degrees)
 *   drStop: a small pyramid on each rail and two notches in its groove (closed, and pulled out)
 *   frontStyle 'flat' | 'bevel' | 'frame', frontT, overlap (over the sides and the top; 0 = the front fits inside the opening), bevelW, frameW, frameD
 *   pull 'none' | 'knob' | 'bar' | 'bow' | 'cup' | 'notch', pullZ (up from the middle of the front), knobD, pullLen, pullClear, cupW, cupDepth, notchW, notchD
 *   dbShow 'both' | 'box' | 'drawer' | 'inplace'
 * Print positions (used by 'both', 'box' and 'drawer'): the box on its back with the opening up; the drawer on its floor. 'inplace' shows them as used.
 */
import { has, lazyStrings } from './i18n.js';

export const DRAWER_RAILS = ['under', 'sides'];
export const DRAWER_FRONTS = ['flat', 'bevel', 'frame'];
export const DRAWER_PULLS = ['none', 'knob', 'bar', 'bow', 'cup', 'notch'];
export const DRAWER_SHOWS = ['both', 'box', 'drawer', 'inplace'];
export const RAIL_MIN = 2, RAIL_MAX = 10;
export const SKIN = 0.8;            // mm of wall left behind a groove
export const STOP_CATCH = 0.3;      // mm the stop's point reaches past the groove's own point: what has to give when it passes
export const BAR_T = 5, BAR_H = 6, BOW_T = 4, BOW_H = 6, BRIDGE_MAX = 60, CUP_SKIN = 1.2, FIELD_SKIN = 0.8;
export const DRAWER_DEFAULTS = {
  op: 'new', length: 80, width: 90, height: 45, wall: 2, bottom: 2, topT: 2, radius: 3, clearance: 0.2, drWall: 4, drFloor: 4,
  rails: 'under', railW: 4, drStop: true, frontStyle: 'flat', frontT: 3, overlap: 2, bevelW: 1.5, frameW: 6, frameD: 1,
  pull: 'knob', pullZ: 0, knobD: 12, pullLen: 40, pullClear: 12, cupW: 30, cupDepth: 4, notchW: 25, notchD: 10, dbShow: 'both', gap: 10,
};
export const DRAWER_NUMBERS = ['length', 'width', 'height', 'wall', 'bottom', 'topT', 'radius', 'clearance', 'drWall', 'drFloor', 'railW', 'frontT', 'overlap', 'bevelW', 'frameW', 'frameD', 'pullZ', 'knobD', 'pullLen', 'pullClear', 'cupW', 'cupDepth', 'notchW', 'notchD'];
export const DRAWER_FIELDS = DRAWER_NUMBERS;
const E = 1e-9;
const R6 = (v) => +Number(v).toPrecision(6);

/** Whether Properties lists a drawer box number now. */
export function drawerShows(f, k) {
  switch (k) {
    case 'bevelW': return f.frontStyle === 'bevel';
    case 'frameW': case 'frameD': return f.frontStyle === 'frame';
    case 'pullZ': return f.pull === 'knob' || f.pull === 'bar' || f.pull === 'bow' || f.pull === 'cup';
    case 'knobD': return f.pull === 'knob';
    case 'pullLen': case 'pullClear': return f.pull === 'bar' || f.pull === 'bow';
    case 'cupW': case 'cupDepth': return f.pull === 'cup';
    case 'notchW': case 'notchD': return f.pull === 'notch';
    default: return true;
  }
}

/** The knob tilted 45 degrees up and out: neck radius rn, neck length ln, head radius rh and thickness ht; lo / hi = its height from its root. */
export function knobShape(f) {
  const rh = f.knobD / 2, rn = f.knobD * 0.28, ln = f.knobD * 0.55, ht = Math.max(3, f.knobD * 0.3), root = rn + 0.2, C = Math.SQRT1_2;
  return { rh, rn, ln, ht, root, lo: Math.min((-root - rn) * C, ln * C - rh * C), hi: (ln + ht) * C + rh * C, reach: (ln + ht) * C + rh * C };
}

/** Every derived size (mm). The check of whether they can be made is drawerProblem. */
export function drawerGeometry(f) {
  const c = f.clearance, W = f.length, D = f.width, H = f.height;
  const inW = W - 2 * f.wall, inH = H - f.bottom - f.topT, inD = D - f.wall;
  const inset = !(f.overlap > 0);
  const h = f.railW / 2;                                       // rail height
  const depthGroove = h + c * (Math.SQRT2 - 1);                // from the drawer's face to the groove's point
  const bh = c * Math.SQRT2 + STOP_CATCH;                      // the stop's point above the rail's point
  const depthNotch = f.drStop ? depthGroove + bh : depthGroove;
  // the front plate
  const front = {
    y0: inset ? -D / 2 : -D / 2 - c - f.frontT,                // its front face
    y1: inset ? -D / 2 + f.frontT : -D / 2 - c,                // its back face, where the tray starts
    x: inset ? inW / 2 - c : inW / 2 + f.overlap,              // half width
    z0: f.bottom + c,                                          // level with the drawer's underside, so it prints standing
    z1: inset ? H - f.topT - c : H - f.topT + f.overlap,
  };
  const tray = { x: inW / 2 - c, z0: f.bottom + c, z1: H - f.topT - c, y0: front.y1, y1: D / 2 - f.wall - c };
  tray.h = tray.z1 - tray.z0; tray.len = tray.y1 - tray.y0;
  const rail = {
    h, depthGroove, depthNotch, y0: front.y1 + c, y1: D / 2 - f.wall,
    // under: the rails' middles across; sides: their height
    xs: f.rails === 'under' ? [-tray.x / 2, tray.x / 2] : null,
    z: f.rails === 'sides' ? tray.z0 + tray.h / 2 : null,
  };
  // the stop: a square pyramid of half size s = its height above its own base plane (45 degrees)
  const s = bh + 0.6, ya = rail.y0 + s + 1, yb = tray.y1 - s - 2;
  const stop = f.drStop ? { s, bh, ya, yb, travel: yb - ya } : null;
  const field = f.frontStyle === 'frame' ? f.frameD : 0;
  return { c, W, D, H, inW, inH, inD, inset, front, tray, rail, stop, fieldDepth: field, faceY: front.y0 + field, frontH: front.z1 - front.z0 };
}

/** The drawer's front face area a pull sits on: [half width, z0, z1] (the framed field, else the plate inside its bevel). */
export function pullRoom(f, g = drawerGeometry(f)) {
  const inner = f.frontStyle === 'frame' ? f.frameW : f.frontStyle === 'bevel' ? Math.min(f.bevelW, f.frontT) : 0;
  return { x: g.front.x - inner, z0: g.front.z0 + inner, z1: g.front.z1 - inner };
}

/** The pull's place: { root (z of its base on the face), lo, hi (its extent in z), half (its half width), out (how far it reaches), span (bridged, bar only) }. */
export function pullPlace(f, g = drawerGeometry(f)) {
  const room = pullRoom(f, g), mid = (room.z0 + room.z1) / 2 + (f.pullZ || 0);
  if (f.pull === 'knob') { const k = knobShape(f); const root = mid - (k.lo + k.hi) / 2; return { root, lo: root + k.lo, hi: root + k.hi, half: k.rh, out: k.reach }; }
  if (f.pull === 'bar' || f.pull === 'bow') {
    const bow = f.pull === 'bow', hb = bow ? BOW_H : BAR_H, out = f.pullClear + (bow ? BOW_T : BAR_T);
    // the underside rises at 45 degrees from the face: lowest at the face, `out` higher at the tip
    const root = mid - (out + hb) / 2;
    return { root, lo: root, hi: root + out + hb, half: f.pullLen / 2, out, height: hb, span: bow ? 0 : f.pullLen - 2 * BAR_T };
  }
  if (f.pull === 'cup') { const r = f.cupW / 2; const root = mid + r / 2; return { root, lo: root - r, hi: root, half: r, out: -f.cupDepth }; }
  if (f.pull === 'notch') return { root: g.front.z1, lo: g.front.z1 - f.notchD, hi: g.front.z1, half: f.notchW / 2, out: 0 };
  return null;
}

/** 0.16 MW.1596: the English, until the keys are in a language file (which then wins). */
export const DRAWER_EN = {
  'hardware.ui.kind.drawerbox': 'Drawer box',
  'input.cmd.feature.hardware-drawerbox': 'Drawer box',
  'ui.tb.fmore.hardware_drawerbox': 'Drawer box',
  'ui.tb.fmore.hardware_drawerbox.title': 'Drawer box: a box open at the front with a drawer that runs on rails, with a choice of front and pull',
  'pfit.place.hardware.drawerbox': 'Drawer box',
  'hardware.field.topt': 'Top thickness (mm)',
  'hardware.field.drwall': 'Drawer wall (mm)',
  'hardware.field.drfloor': 'Drawer floor (mm)',
  'hardware.field.railw': 'Rail width (mm)',
  'hardware.field.frontt': 'Front thickness (mm)',
  'hardware.field.overlap': 'Front overlap (mm)',
  'hardware.field.bevelw': 'Bevel (mm)',
  'hardware.field.framew': 'Frame width (mm)',
  'hardware.field.framed': 'Sunk field depth (mm)',
  'hardware.field.pullz': 'Pull height offset (mm)',
  'hardware.field.knobd': 'Knob diameter (mm)',
  'hardware.field.pulllen': 'Pull length (mm)',
  'hardware.field.pullclear': 'Finger room (mm)',
  'hardware.field.cupw': 'Cup width (mm)',
  'hardware.field.cupdepth': 'Cup depth (mm)',
  'hardware.field.notchw': 'Notch width (mm)',
  'hardware.field.notchd': 'Notch depth (mm)',
  'hardware.label.drawerbox.length': 'Width, outside (mm)',
  'hardware.label.drawerbox.width': 'Depth, outside (mm)',
  'hardware.label.drawerbox.height': 'Height, outside (mm)',
  'hardware.label.drawerbox.wall': 'Side and back wall (mm)',
  'hardware.label.drawerbox.bottom': 'Floor (mm)',
  'hardware.label.drawerbox.topt': 'Top (mm)',
  'hardware.label.drawerbox.radius': 'Corner radius, front to back (mm)',
  'hardware.label.drawerbox.clearance': 'Clearance on each sliding face (mm)',
  'hardware.label.drawerbox.drwall': 'Drawer wall (mm)',
  'hardware.label.drawerbox.drfloor': 'Drawer floor (mm)',
  'hardware.label.drawerbox.railw': 'Rail width, 2 to 10 (mm)',
  'hardware.label.drawerbox.frontt': 'Front thickness (mm)',
  'hardware.label.drawerbox.overlap': 'Front over the sides and top (mm)',
  'hardware.label.drawerbox.bevelw': 'Bevel (mm)',
  'hardware.label.drawerbox.framew': 'Frame width (mm)',
  'hardware.label.drawerbox.framed': 'Sunk field depth (mm)',
  'hardware.label.drawerbox.pullz': 'Pull up from the middle (mm)',
  'hardware.label.drawerbox.knobd': 'Knob diameter (mm)',
  'hardware.label.drawerbox.pulllen': 'Pull length (mm)',
  'hardware.label.drawerbox.pullclear': 'Finger room behind the pull (mm)',
  'hardware.label.drawerbox.cupw': 'Cup width (mm)',
  'hardware.label.drawerbox.cupdepth': 'Cup depth (mm)',
  'hardware.label.drawerbox.notchw': 'Notch width (mm)',
  'hardware.label.drawerbox.notchd': 'Notch depth (mm)',
  'hardware.label.drawerbox.gap': 'Gap between the pieces (mm)',
  'hardware.ui.drawerbox.rails': 'Rails',
  'hardware.ui.drawerbox.rails.under': 'Under the drawer',
  'hardware.ui.drawerbox.rails.sides': 'On the side walls',
  'hardware.ui.drawerbox.front': 'Front',
  'hardware.ui.drawerbox.front.flat': 'Flat',
  'hardware.ui.drawerbox.front.bevel': 'Bevelled',
  'hardware.ui.drawerbox.front.frame': 'Framed',
  'hardware.ui.drawerbox.pull': 'Pull',
  'hardware.ui.drawerbox.pull.none': 'None',
  'hardware.ui.drawerbox.pull.knob': 'Knob',
  'hardware.ui.drawerbox.pull.bar': 'Grip bar',
  'hardware.ui.drawerbox.pull.bow': 'Bow',
  'hardware.ui.drawerbox.pull.cup': 'Finger cup',
  'hardware.ui.drawerbox.pull.notch': 'Finger notch',
  'hardware.ui.drawerbox.show': 'Show',
  'hardware.ui.drawerbox.show.both': 'Both, ready to print',
  'hardware.ui.drawerbox.show.box': 'Box only',
  'hardware.ui.drawerbox.show.drawer': 'Drawer only',
  'hardware.ui.drawerbox.show.inplace': 'In place (to look at)',
  'hardware.ui.drawerbox.stop': 'Stop (the drawer clicks shut and at the open end)',
  'hardware.ui.facts.drawerbox': 'The drawer is {x} wide, {y} deep and {z} high outside, with {c} clearance on every sliding face. Inside it is {ix} wide, {iy} deep and {iz} high. Two V rails {w} wide and {h} high.',
  'hardware.ui.facts.drawerbox_print': 'Print the box standing on its back with the opening up, and the drawer standing on its floor. Rails, grooves, front and pull need no supports like that. Both, Box only and Drawer only lay the pieces that way; In place is for looking and is not for printing.',
  'hardware.ui.facts.drawerbox_stop': 'Pull the drawer {travel} and it clicks again: pull a little harder to take it out.',
  'hardware.ui.facts.drawerbox_front': 'The front covers the sides and top of the box by {o}. Its lower edge stays level with the underside of the drawer, so that it prints standing: the bottom gap is the clearance.',
  'hardware.ui.facts.drawerbox_inset': 'With no overlap the front fits inside the opening.',
  'hardware.ui.facts.drawerbox_bar': 'The grip bar starts as a short bridge between its two posts ({span}).',
  'hardware.ui.facts.drawerbox_fit': 'No fit is promised until it is printed: print once and change the clearance if it is too tight or too loose.',
  'hardware.err.drawerbox_rail': 'A rail must be {min} to {max} mm wide; {w} mm was typed.',
  'hardware.err.drawerbox_clearance': 'The clearance must be at least {min} mm, or the two pieces would join.',
  'hardware.err.drawerbox_overlap': 'The front can overlap the box by at most {max} mm.',
  'hardware.err.drawerbox_overlap_small': 'An overlap must be 0 or at least 0.2 mm.',
  'hardware.err.drawerbox_small': 'The drawer would be too small: make the box larger or the walls thinner.',
  'hardware.err.drawerbox_radius': 'A corner radius of {r} mm would cut through the box wall: use a smaller radius.',
  'hardware.err.drawerbox_floor': 'A rail {w} mm wide needs a drawer floor of at least {need} mm; it is {has} mm.',
  'hardware.err.drawerbox_drwall': 'A rail {w} mm wide needs drawer walls of at least {need} mm; they are {has} mm.',
  'hardware.err.drawerbox_rail_wide': 'A rail {w} mm wide does not fit beside the other rail: at most {max} mm in this drawer.',
  'hardware.err.drawerbox_rail_high': 'A rail {w} mm wide needs a drawer at least {need} mm high; it is {has} mm.',
  'hardware.err.drawerbox_stop_short': 'The drawer is too short for the stop: make the box deeper or switch the stop off.',
  'hardware.err.drawerbox_bevel': 'The bevel can be at most {max} mm on this front.',
  'hardware.err.drawerbox_field_deep': 'The sunk field can be at most {max} mm deep on this front.',
  'hardware.err.drawerbox_frame_wide': 'The frame can be at most {max} mm wide on this front.',
  'hardware.err.drawerbox_notch_wide': 'The finger notch can be at most {max} mm wide in this drawer.',
  'hardware.err.drawerbox_notch_deep': 'The finger notch can be at most {max} mm deep in this front.',
  'hardware.err.drawerbox_knob_small': 'A knob must be at least {min} mm across.',
  'hardware.err.drawerbox_fingers': 'Leave at least {min} mm of finger room behind the pull.',
  'hardware.err.drawerbox_pull_short': 'The pull must be at least {min} mm long.',
  'hardware.err.drawerbox_bar_long': 'A grip bar longer than {max} mm would sag while it prints: use a shorter one, or a bow.',
  'hardware.err.drawerbox_bow_deep': 'A bow this short can stand out by at most {max} mm of finger room.',
  'hardware.err.drawerbox_cup_thin': 'A finger cup {depth} mm deep needs a front at least {need} mm thick; it is {has} mm.',
  'hardware.err.drawerbox_cup_small': 'A finger cup this deep must be at least {min} mm wide.',
  'hardware.err.drawerbox_pull_wide': 'The pull is {need} mm wide and the front has room for {max} mm.',
  'hardware.err.drawerbox_pull_high': 'The pull does not fit on the front: it needs {need} mm of height ({lo} to {hi}), the front has {min} to {max}.',
};

/** Put the English into the page's catalog; a language file's own entry always wins. */
export function drawerStrings() {
  const strings = lazyStrings();
  for (const [k, v] of Object.entries(DRAWER_EN)) if (!has(k)) strings[k] = v;
}

/** [message key, values] when the drawer box cannot be made, else null. */
export function drawerProblem(f) {
  drawerStrings();
  const pos = (v) => Number.isFinite(v) && v > 0, nn = (v) => Number.isFinite(v) && v >= 0;
  if (!DRAWER_RAILS.includes(f.rails) || !DRAWER_FRONTS.includes(f.frontStyle) || !DRAWER_PULLS.includes(f.pull) || !DRAWER_SHOWS.includes(f.dbShow)) return ['hardware.err.kind'];
  if (!(pos(f.length) && pos(f.width) && pos(f.height) && pos(f.wall) && pos(f.bottom) && pos(f.topT) && pos(f.drWall) && pos(f.drFloor) && pos(f.frontT) && nn(f.clearance) && nn(f.radius) && nn(f.overlap) && nn(f.gap) && Number.isFinite(f.pullZ))) return ['hardware.err.positive'];
  if (!(f.railW >= RAIL_MIN - E && f.railW <= RAIL_MAX + E)) return ['hardware.err.drawerbox_rail', { w: R6(f.railW), min: RAIL_MIN, max: RAIL_MAX }];
  if (f.clearance < 0.05 - E) return ['hardware.err.drawerbox_clearance', { min: 0.05 }];
  if (f.overlap > 20 + E) return ['hardware.err.drawerbox_overlap', { max: 20 }];
  const g = drawerGeometry(f);
  if (!(g.tray.x > f.drWall + 0.5 && g.tray.h > f.drFloor + 2 && g.tray.len > 2 * f.drWall + 2)) return ['hardware.err.drawerbox_small'];
  if (f.radius > 0) {
    const check = (a, b) => (f.radius <= Math.min(a, b) ? true : Math.hypot(Math.max(0, f.radius - a), Math.max(0, f.radius - b)) <= f.radius - 0.4);
    if (f.radius > Math.min(f.length, f.height) / 2 || !check(f.wall, f.bottom) || !check(f.wall, f.topT)) return ['hardware.err.drawerbox_radius', { r: R6(f.radius) }];
  }
  if (f.overlap > 0 && !g.inset && f.overlap < 0.2) return ['hardware.err.drawerbox_overlap_small'];
  // the grooves: the wall behind them, and room beside the other features
  const need = g.rail.depthNotch + SKIN;
  if (f.rails === 'under') {
    if (f.drFloor < need - E) return ['hardware.err.drawerbox_floor', { w: R6(f.railW), need: R6(Math.ceil(need * 100) / 100), has: R6(f.drFloor) }];
    const groove = f.railW + 2 * g.c * Math.SQRT2;
    if (g.tray.x < groove + 1 - E) return ['hardware.err.drawerbox_rail_wide', { w: R6(f.railW), max: R6(Math.max(0, Math.floor((g.tray.x - 1 - 2 * g.c * Math.SQRT2) * 10) / 10)) }];
  } else {
    if (f.drWall < need - E) return ['hardware.err.drawerbox_drwall', { w: R6(f.railW), need: R6(Math.ceil(need * 100) / 100), has: R6(f.drWall) }];
    const half = g.rail.h + g.c * Math.SQRT2;
    if (half + SKIN > g.tray.h / 2 + E) return ['hardware.err.drawerbox_rail_high', { w: R6(f.railW), need: R6(Math.ceil(2 * (half + SKIN) * 100) / 100), has: R6(g.tray.h) }];
  }
  if (f.drStop && g.stop.travel < 2 * g.stop.s + 2) return ['hardware.err.drawerbox_stop_short'];
  // the front
  if (f.frontStyle === 'bevel') {
    if (!pos(f.bevelW)) return ['hardware.err.positive'];
    if (f.bevelW > f.frontT - 0.4 + E) return ['hardware.err.drawerbox_bevel', { max: R6(Math.max(0, f.frontT - 0.4)) }];
  }
  if (f.frontStyle === 'frame') {
    if (!(pos(f.frameW) && pos(f.frameD))) return ['hardware.err.positive'];
    if (f.frameD > f.frontT - FIELD_SKIN + E) return ['hardware.err.drawerbox_field_deep', { max: R6(Math.max(0, f.frontT - FIELD_SKIN)) }];
    if (2 * f.frameW + 2 * f.frameD + 2 > Math.min(2 * g.front.x, g.frontH) + E) return ['hardware.err.drawerbox_frame_wide', { max: R6(Math.max(0, Math.floor((Math.min(2 * g.front.x, g.frontH) - 2 * f.frameD - 2) * 5) / 10)) }];
  }
  // the pull
  if (f.pull === 'none') return null;
  if (f.pull === 'notch') {
    if (!(pos(f.notchW) && pos(f.notchD))) return ['hardware.err.positive'];
    if (f.notchW > 2 * g.tray.x - 2 * f.drWall - 1 + E) return ['hardware.err.drawerbox_notch_wide', { max: R6(Math.max(0, 2 * g.tray.x - 2 * f.drWall - 1)) }];
    const max = g.front.z1 - g.tray.z0 - f.drFloor - 1;
    if (f.notchD > max + E) return ['hardware.err.drawerbox_notch_deep', { max: R6(Math.max(0, max)) }];
    return null;
  }
  if (f.pull === 'knob' && !(pos(f.knobD) && f.knobD >= 6)) return ['hardware.err.drawerbox_knob_small', { min: 6 }];
  if (f.pull === 'bar' || f.pull === 'bow') {
    if (!(pos(f.pullLen) && pos(f.pullClear))) return ['hardware.err.positive'];
    const t = f.pull === 'bar' ? BAR_T : BOW_T;
    if (f.pullClear < 6 - E) return ['hardware.err.drawerbox_fingers', { min: 6 }];
    if (f.pullLen < 2 * t + 10 - E) return ['hardware.err.drawerbox_pull_short', { min: R6(2 * t + 10) }];
    if (f.pull === 'bar' && f.pullLen - 2 * BAR_T > BRIDGE_MAX + E) return ['hardware.err.drawerbox_bar_long', { max: R6(BRIDGE_MAX + 2 * BAR_T) }];
    if (f.pull === 'bow' && f.pullClear + BOW_T >= f.pullLen / 2 - E) return ['hardware.err.drawerbox_bow_deep', { max: R6(Math.max(0, f.pullLen / 2 - BOW_T - 0.5)) }];
  }
  if (f.pull === 'cup') {
    if (!(pos(f.cupW) && pos(f.cupDepth))) return ['hardware.err.positive'];
    const needT = f.cupDepth + CUP_SKIN + g.fieldDepth;
    if (f.frontT < needT - E) return ['hardware.err.drawerbox_cup_thin', { has: R6(f.frontT), need: R6(needT), depth: R6(f.cupDepth) }];
    if (f.cupW / 2 < f.cupDepth + 2 - E) return ['hardware.err.drawerbox_cup_small', { min: R6(2 * f.cupDepth + 4) }];
  }
  const p = pullPlace(f, g), room = pullRoom(f, g);
  if (p.half > room.x + E) return ['hardware.err.drawerbox_pull_wide', { need: R6(2 * p.half), max: R6(Math.max(0, 2 * room.x)) }];
  if (p.lo < room.z0 - E || p.hi > room.z1 + E) return ['hardware.err.drawerbox_pull_high', { need: R6(+(p.hi - p.lo).toFixed(2)), lo: R6(+p.lo.toFixed(2)), hi: R6(+p.hi.toFixed(2)), min: R6(+room.z0.toFixed(2)), max: R6(+room.z1.toFixed(2)) }];
  return null;
}

/** Read a file's drawer box into `out` (untrusted input). `need(ok)` throws; `num(v)` = a finite size in range. */
export function readDrawer(f, out, need, num) {
  for (const k of DRAWER_NUMBERS) {
    if (k === 'pullZ') need(f[k] === undefined || (typeof f[k] === 'number' && Number.isFinite(f[k]) && Math.abs(f[k]) <= 1e6));
    else need(f[k] === undefined || num(f[k]));
  }
  need(f.drStop === undefined || typeof f.drStop === 'boolean');
  for (const [k, list] of [['rails', DRAWER_RAILS], ['frontStyle', DRAWER_FRONTS], ['pull', DRAWER_PULLS], ['dbShow', DRAWER_SHOWS]]) need(f[k] === undefined || list.includes(f[k]));
  for (const k of [...DRAWER_NUMBERS, 'drStop', 'rails', 'frontStyle', 'pull', 'dbShow']) out[k] = f[k] === undefined ? DRAWER_DEFAULTS[k] : f[k];
}
