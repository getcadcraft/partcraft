/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys and identifiers only; the English stands here until the keys are in lang/en.json. */
/**
 * slotpeg.js — 0.16 MW.1591: the Slot peg, a kind of Printed hardware (DOM-free: sizes, rules, words; the solid is built in slotpeg-mesh.js).
 * A plug that is pushed into ONE slot of a slotted board and stays when things are lifted off it. Millimetres, 64-bit; our own starting sizes, not a
 * standard; nothing is claimed about the load it holds.
 *
 * Axes of the piece: a through the board (0 = the flange's front face, the front things stand at a < 0), s along the slot's length (+ = up), w across it.
 * From the front: the flange; the body through the board (the slot's round-ended shape less the fit); behind it a middle stem to a tip bar, and from the
 * tip bar one or two legs running back toward the board, each ending in a catch behind the board. With one leg the other end has a fixed lip.
 *
 * Fields: slotW, slotH (the slot), boardT, clearance (the whole fit, body = slot - fit), margin (flange past the slot), flangeT, legs (1 | 2), legT,
 * legL (from the catch face to the tip bar), catchH (catch past the body's end), allow (allowed strain %, 0 = not typed; 2.5 is our starting value, not
 * a material figure), front ('peg' | 'hook' | 'none'), pegD, pegLen, pegTilt (degrees up), lipD, lipT, reach, tipH, arm (hook thickness), width (hook),
 * flatSide (the flange and the front piece are flat on the side it prints on, so it needs no support).
 */
import { has, lazyStrings } from './i18n.js';

export const SLOTPEG_FRONTS = ['peg', 'hook', 'none'];
export const LEG_MIN = 0.8, BOARD_MIN = 1, BOARD_MAX = 30, FLANGE_MIN = 0.8, LAND = 0.3;
export const LEAD_DEG = 35;   // the slope that pushes a leg in
export const SLOTPEG_FIELDS = ['slotW', 'slotH', 'boardT', 'clearance', 'legT', 'legL', 'catchH', 'allow', 'margin', 'flangeT', 'pegD', 'pegLen', 'pegTilt', 'lipD', 'lipT', 'reach', 'tipH', 'arm', 'width'];
export const SLOTPEG_NUMBERS = ['flangeT', 'legT', 'legL', 'catchH', 'pegD', 'pegLen', 'pegTilt', 'lipD', 'lipT'];   // the reader's other keys are already in its list
export const SLOTPEG_DEFAULTS = { op: 'new', slotW: 5, slotH: 15, boardT: 5, clearance: 0.4, margin: 2, flangeT: 2, legs: 2, legT: 1.2, legL: 10, catchH: 0.8, allow: 2.5, front: 'peg', pegD: 6, pegLen: 20, pegTilt: 10, lipD: 9, lipT: 2, reach: 12, tipH: 8, arm: 3, width: 6, flatSide: true };

const R6 = (v) => +Number(v).toPrecision(6);
const up = (v) => R6(Math.ceil(v * 100 - 1e-6) / 100), down = (v) => R6(Math.floor(v * 100 + 1e-6) / 100);

/**
 * The sizes: `bw`, `bl` the body's width and length (slot less fit), `rb` its end radius, `sc` the end arcs' centres, `hs` = bl / 2, `out` the legs'
 * outer face, `lw` their flat width there, `over` how far the catch stands past `out`, `run` its sloped length, `deflect` how far a leg bends while
 * the catch's corner passes the slot's round end, `catches` how far the catch passes the slot's end at its middle, `strain` in percent
 * (1.5 t y / L², the snap clip's formula for a beam of one thickness), `stem` half the stem, `gap` between stem and leg, `catchAt` the catch face
 * (a), `length` from the flange's front face to the tip bar's end.
 */
export function slotPegGeometry(f) {
  const g = f.clearance, bw = f.slotW - g, bl = f.slotH - g, rb = bw / 2, sc = Math.max(0, (f.slotH - f.slotW) / 2), hs = bl / 2, r = f.slotW / 2;
  const lw = 0.7 * bw, out = sc + Math.sqrt(Math.max(0, rb * rb - lw * lw / 4));
  const tip = hs + f.catchH, over = tip - out, run = over / Math.tan(LEAD_DEG * Math.PI / 180);
  const deflect = tip - (sc + Math.sqrt(Math.max(0, r * r - lw * lw / 4))), catches = tip - f.slotH / 2;
  const strain = 100 * 1.5 * f.legT * deflect / (f.legL * f.legL), allow = f.allow > 0 ? f.allow : 0, over_ = allow > 0 && strain > allow + 1e-9;
  const stem = Math.min(1.5, out - f.legT - deflect - 0.3), gap = out - f.legT - stem;
  const F = f.op === 'add' ? 0 : f.flangeT, play = Math.max(g, 0.4), catchAt = F + f.boardT + play, bar = Math.max(1.6, f.legT);
  return {
    bw, bl, rb, sc, hs, lw, out, tip, over, run, deflect, catches, strain, allow, strainOver: over_, stem, gap, F, play, catchAt, bar,
    bodyEnd: F + f.boardT, length: catchAt + f.legL + bar,
    maxT: allow > 0 && deflect > 0 ? allow * f.legL * f.legL / (150 * deflect) : NaN, minL: allow > 0 && deflect > 0 ? Math.sqrt(150 * f.legT * deflect / allow) : NaN,
  };
}

/** [message key, values] when the sizes cannot make the piece, else null (a face too small for an added one is tested at build time). */
export function slotPegProblem(f, pos, nn) {
  slotPegStrings();
  if (!SLOTPEG_FRONTS.includes(f.front) || (f.legs !== 1 && f.legs !== 2) || typeof f.flatSide !== 'boolean') return ['hardware.err.kind'];
  if (!(pos(f.slotW) && pos(f.slotH) && pos(f.boardT) && pos(f.legT) && pos(f.legL) && pos(f.catchH) && Number.isFinite(f.clearance) && Number.isFinite(f.allow) && f.allow >= 0)) return ['hardware.err.positive'];
  if (f.op !== 'add' && !(pos(f.margin) && pos(f.flangeT))) return ['hardware.err.positive'];
  if (!(f.clearance > 0)) return ['hardware.err.slotpeg_fit'];
  if (f.slotH < f.slotW - 1e-9) return ['hardware.err.slotpeg_slot', { w: R6(f.slotW), h: R6(f.slotH) }];
  if (f.slotW - f.clearance < 2 - 1e-9) return ['hardware.err.slotpeg_narrow', { d: R6(Math.max(0, f.slotW - f.clearance)) }];
  if (f.boardT < BOARD_MIN - 1e-9 || f.boardT > BOARD_MAX + 1e-9) return ['hardware.err.slotpeg_board', { t: R6(f.boardT), min: BOARD_MIN, max: BOARD_MAX }];
  if (f.legT < LEG_MIN - 1e-9) return ['hardware.err.slotpeg_thin', { t: R6(f.legT), min: LEG_MIN }];
  const k = slotPegGeometry(f);
  if (!(k.catches > f.clearance + 1e-9)) return ['hardware.err.slotpeg_shallow', { c: R6(f.catchH), e: R6(+Math.max(0, k.catches).toFixed(2)), fit: R6(f.clearance), min: up(1.5 * f.clearance + 0.01) }];
  if (k.over > k.lw - 0.8 + 1e-9) return ['hardware.err.slotpeg_tall', { max: down(k.lw - 0.8 - (k.hs - k.out)) }];
  if (f.legL < LAND + k.run + 1 - 1e-9) return ['hardware.err.slotpeg_short', { min: up(LAND + k.run + 1) }];
  if (k.stem < 0.8 - 1e-9) return ['hardware.err.slotpeg_room', { t: R6(f.legT), max: down(Math.max(0, k.out - k.deflect - 0.3 - 0.8)) }];
  if (k.strainOver) return [down(k.maxT) >= LEG_MIN ? 'hardware.err.slotpeg_strain' : 'hardware.err.slotpeg_strain_long', { e: R6(+k.strain.toFixed(2)), a: R6(f.allow), l: up(k.minL), t: down(k.maxT), min: LEG_MIN }];
  if (f.op !== 'add') {
    if (f.margin < FLANGE_MIN - 1e-9) return ['hardware.err.slotpeg_flange', { m: R6(f.margin), min: FLANGE_MIN }];
    if (f.flangeT < FLANGE_MIN - 1e-9) return ['hardware.err.slotpeg_flangethin', { min: FLANGE_MIN }];
  } else if (f.front !== 'none') return ['hardware.err.slotpeg_addfront'];
  if (f.front === 'peg') {
    if (!(pos(f.pegD) && pos(f.pegLen) && nn(f.pegTilt) && pos(f.lipD) && pos(f.lipT))) return ['hardware.err.positive'];
    if (f.pegD < 2 - 1e-9) return ['hardware.err.slotpeg_pegthin'];
    if (f.lipD < f.pegD - 1e-9) return ['hardware.err.slotpeg_lip', { min: R6(f.pegD) }];
    if (f.pegTilt > 30 + 1e-9 || (f.pegD / 2) * Math.sin(f.pegTilt * Math.PI / 180) > f.flangeT / 2 - 0.05) return ['hardware.err.slotpeg_tilt', { max: down(Math.min(30, Math.asin(Math.min(1, (f.flangeT / 2 - 0.05) / (f.pegD / 2))) * 180 / Math.PI)) }];
  }
  if (f.front === 'hook') {
    if (!(pos(f.reach) && pos(f.tipH) && pos(f.arm) && pos(f.width))) return ['hardware.err.positive'];
    if (f.arm < 1.2 - 1e-9 || f.width < 2 - 1e-9) return ['hardware.err.slotpeg_hookthin'];
  }
  return null;
}

/** Whether Properties lists a number field now. */
export function slotPegShows(f, k) {
  if (!SLOTPEG_FIELDS.includes(k)) return false;
  if (['pegD', 'pegLen', 'pegTilt', 'lipD', 'lipT'].includes(k)) return f.front === 'peg';
  if (['reach', 'tipH', 'arm', 'width'].includes(k)) return f.front === 'hook';
  if (k === 'margin' || k === 'flangeT') return f.op !== 'add';
  return true;
}

export const SLOTPEG_EN = {
  'hardware.ui.kind.slotpeg': 'Slot peg',
  'input.cmd.feature.hardware-slotpeg': 'Slot peg',
  'ui.tb.fmore.hardware_slotpeg': 'Slot peg',
  'ui.tb.fmore.hardware_slotpeg.title': 'Slot peg: a plug with springy legs that clicks into one slot of a slotted board, with a peg, a hook or nothing in front',
  'hardware.label.slotpeg.slotw': 'Slot width (mm)',
  'hardware.label.slotpeg.sloth': 'Slot length, up and down (mm)',
  'hardware.label.slotpeg.boardt': 'Board thickness (mm)',
  'hardware.label.slotpeg.clearance': 'Fit: body is the slot less this (mm)',
  'hardware.label.slotpeg.legt': 'Leg thickness (mm)',
  'hardware.label.slotpeg.legl': 'Leg length (mm)',
  'hardware.label.slotpeg.catchh': 'Catch height past the body (mm)',
  'hardware.label.slotpeg.allow': 'Allowed strain (%, 0 = not typed)',
  'hardware.label.slotpeg.margin': 'Flange past the slot (mm)',
  'hardware.label.slotpeg.flanget': 'Flange thickness (mm)',
  'hardware.label.slotpeg.pegd': 'Peg diameter (mm)',
  'hardware.label.slotpeg.peglen': 'Peg length (mm)',
  'hardware.label.slotpeg.pegtilt': 'Peg tilt upward (degrees)',
  'hardware.label.slotpeg.lipd': 'End lip diameter (mm)',
  'hardware.label.slotpeg.lipt': 'End lip thickness (mm)',
  'hardware.label.slotpeg.reach': 'Hook reach (mm)',
  'hardware.label.slotpeg.tiph': 'Hook tip height (mm)',
  'hardware.label.slotpeg.arm': 'Hook thickness (mm)',
  'hardware.label.slotpeg.width': 'Hook width (mm)',
  'hardware.field.legt': 'Leg thickness',
  'hardware.field.legl': 'Leg length',
  'hardware.field.catchh': 'Catch height',
  'hardware.field.pegd': 'Peg diameter',
  'hardware.field.peglen': 'Peg length',
  'hardware.field.pegtilt': 'Peg tilt',
  'hardware.field.lipd': 'End lip diameter',
  'hardware.field.lipt': 'End lip thickness',
  'hardware.ui.slotpeg_legs': 'Legs',
  'hardware.ui.slotpeg_legs.1': 'One, and a fixed lip',
  'hardware.ui.slotpeg_legs.2': 'Two',
  'hardware.ui.slotpeg_front': 'On the front',
  'hardware.ui.slotpeg_front.peg': 'Peg',
  'hardware.ui.slotpeg_front.hook': 'Hook',
  'hardware.ui.slotpeg_front.none': 'Nothing (a plain plug)',
  'hardware.ui.slotpeg_flat': 'Flat on the side it prints on',
  'hardware.ui.facts.slotpeg_body': 'The body is {w} x {l} mm in a slot {sw} x {sh} mm.',
  'hardware.ui.facts.slotpeg_catch': 'Each catch stands {e} mm past the end of the slot (the fit is {fit} mm).',
  'hardware.ui.facts.slotpeg_bend': 'A leg bends {y} mm while it goes in: {s} % strain, allowed {a} %. 2.5 % is our starting value, not a material figure: check your material.',
  'hardware.ui.facts.slotpeg_bend_none': 'A leg bends {y} mm while it goes in: {s} % strain. No allowed strain is typed, so nothing checks it.',
  'hardware.ui.facts.slotpeg_volume': 'Volume {v} mm³.',
  'hardware.ui.facts.slotpeg_in2': 'Push it straight in from the front until the catches click behind the board. To take it out, squeeze the two legs together behind the board and pull.',
  'hardware.ui.facts.slotpeg_in1': 'Hook the fixed lip through the bottom of the slot first, then push the top in until the catch clicks. To take it out, press the leg down behind the board, pull the top out and unhook the lip.',
  'hardware.ui.facts.slotpeg_print': 'Print it lying on its flat side, so the legs are not built across the layers. In that position it needs no support.',
  'hardware.ui.facts.slotpeg_print_support': 'Print it lying on its side, so the legs are not built across the layers. The flange then holds the body {m} mm off the bed: it needs a support. Tick Flat on the side it prints on to do without.',
  'hardware.ui.facts.slotpeg_add': 'Added to a face: that face is the flange, so print the part as it needs; the legs may then be built across the layers.',
  'hardware.ui.slotpeg_note': 'The sizes are our own: measure your board. It has not been tried on a real board, and how much it holds is not worked out: nothing is claimed.',
  'hardware.err.slotpeg_fit': 'The fit must be more than 0: the body is the slot less the fit.',
  'hardware.err.slotpeg_slot': 'The slot length ({h} mm) must be at least the slot width ({w} mm): the legs stand along the long side.',
  'hardware.err.slotpeg_narrow': 'The body would be {d} mm wide. The least is 2 mm: use a wider slot or less fit.',
  'hardware.err.slotpeg_board': 'A board {t} mm thick is outside what this peg spans: {min} to {max} mm.',
  'hardware.err.slotpeg_thin': 'A leg {t} mm thick is too thin to print: at least {min} mm.',
  'hardware.err.slotpeg_shallow': 'A catch {c} mm high stands only {e} mm past the slot, not more than the fit ({fit} mm), so it would slip out. Make the catch at least {min} mm.',
  'hardware.err.slotpeg_tall': 'The catch is too high for this slot width: at most {max} mm.',
  'hardware.err.slotpeg_short': 'The leg is too short for the catch and its slope: at least {min} mm.',
  'hardware.err.slotpeg_room': 'There is no room to press legs {t} mm thick inward: use a leg of at most {max} mm, a longer slot or a lower catch.',
  'hardware.err.slotpeg_strain': 'Going in would strain a leg {e} %, over the allowed {a} %. Make the legs at least {l} mm long, or at most {t} mm thick (not under {min} mm).',
  'hardware.err.slotpeg_strain_long': 'Going in would strain a leg {e} %, over the allowed {a} %. Make the legs at least {l} mm long (no printable thickness is enough at this length).',
  'hardware.err.slotpeg_flange': 'A flange {m} mm past the slot does not cover it: at least {min} mm.',
  'hardware.err.slotpeg_flangethin': 'The flange must be at least {min} mm thick.',
  'hardware.err.slotpeg_addfront': 'Added to a face, a peg or hook would stand inside the part: set On the front to Nothing, or choose New body.',
  'hardware.err.slotpeg_pegthin': 'The peg must be at least 2 mm thick.',
  'hardware.err.slotpeg_lip': 'The end lip cannot be thinner than the peg: at least {min} mm across.',
  'hardware.err.slotpeg_tilt': 'The peg cannot tilt that far on this flange: at most {max} degrees. A thicker flange allows more.',
  'hardware.err.slotpeg_hookthin': 'The hook must be at least 1.2 mm thick and 2 mm wide.',
  'hardware.err.slotpeg_off': 'The face is too small under the body of the slot peg. Move the point or make the face larger.',
};

/** Put the English into the page's catalog; a language file's own entry always wins. */
export function slotPegStrings() {
  const strings = lazyStrings();
  for (const [k, v] of Object.entries(SLOTPEG_EN)) if (!has(k)) strings[k] = v;
}
