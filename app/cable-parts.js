/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cable-parts.js — 0.15 MW.650: the data of two Printed hardware kinds (DOM-free; hardware.js calls it, cable-parts-mesh.js builds). Millimetres, 64-bit.
 *
 *   cablechannel  width, height (inside), wall (side walls), baseT (floor), baseStyle 'screw' | 'flat' (hole), fitting 'straight' | 'corner' | 'tee',
 *                 straight: run (whole length), bed, pieceLen (longest piece; 0 = as long as the bed allows); corner, tee: length (centre to each end)
 *                 tongue (length of the tongue at one end; the socket takes it), lid (true: a lid per piece), thick (lid plate and skirts),
 *                 skirtH (how far the lid's skirts come down the walls), hook (snap bead depth), clearance (per side), allow (allowed strain %), gap (between pieces)
 *   cablechain    width, height (inside), wall (side plates and crossbars), pitch (0 = automatic), links, bend (radius), pin (diameter), clearance,
 *                 layer (layer height), followClearance (clearance = the part's Print clearance)
 */
export const CABLE_FITTINGS = ['straight', 'corner', 'tee'];
export const CABLE_KINDS = ['cablechannel', 'cablechain'];
export const CHANNEL_LEAST_LEFT = 0.8;   // the least material left beside a groove or a socket
export const CHANNEL_MAX_PIECES = 40;
export const CHAIN_LEAST_WALL = 1.2;
export const CHAIN_LEAST_PIN = 2;
export const CHAIN_MAX_LINKS = 60;
const R6 = (v) => +Number(v).toPrecision(6);

/** The channel's derived sizes. n pieces of length L for a straight run (the tongue sticks out past L, so L + tongue fits the bed). */
export function channelPlan(f) {
  const Wo = f.width + 2 * f.wall, top = f.baseT + f.height, tw = f.wall / 2, tf = f.baseT / 2, c = f.clearance;
  const e = f.tongue + c + 1;   // the grooves and beads stop this far short of a piece's ends
  const hwI = Wo / 2 + c, hwO = hwI + f.thick;
  const minStraight = 2 * e + (f.baseStyle === 'screw' ? 2 * f.hole + 4 : 5);
  const straight = f.fitting === 'straight';
  const Lmax = Math.min(f.bed - f.tongue, f.pieceLen > 0 ? f.pieceLen : Infinity);
  const n = straight ? Math.max(1, Math.ceil(f.run / Lmax - 1e-9)) : 1;
  return { Wo, top, tw, tf, e, hwI, hwO, Lmax, n, L: straight ? f.run / n : f.length, minStraight, minArm: hwO + e + 3 };
}

/** The arms of one piece in plan: direction (°), length from the centre, and which end it has. */
export function channelArms(f, p = channelPlan(f)) {
  if (f.fitting === 'corner') return [{ dir: 180, len: f.length, end: 'socket' }, { dir: 90, len: f.length, end: 'tongue' }];
  if (f.fitting === 'tee') return [{ dir: 180, len: f.length, end: 'socket' }, { dir: 0, len: f.length, end: 'tongue' }, { dir: 90, len: f.length, end: 'tongue' }];
  return [{ dir: 180, len: p.L / 2, end: 'socket' }, { dir: 0, len: p.L / 2, end: 'tongue' }];
}

/** The longest side of a corner or tee piece as it lies on the bed. */
export function channelSpan(f, p = channelPlan(f)) {
  const x = f.fitting === 'tee' ? 2 * f.length + f.tongue : f.length + p.Wo / 2;
  return Math.max(x, f.length + p.Wo / 2 + f.tongue);
}

/**
 * The lid's snap, a first estimate from the textbook cantilever (not a design check): a skirt is a beam of thickness `thick` from the lid's plate to the
 * bead's tip (skirtH - hook long) pushed out by hook - clearance while the lid goes on: strain = 100 x 1.5 x t x y / L².
 */
export function lidFacts(f) {
  const y = f.hook - f.clearance, len = f.skirtH - f.hook;
  const strain = 100 * 1.5 * f.thick * y / (len * len);
  return { deflection: y, beam: len, strain, over: f.allow > 0 && strain > f.allow };
}

export function channelProblem(f, pos, nn) {
  const straight = f.fitting === 'straight';
  if (!CABLE_FITTINGS.includes(f.fitting) || (f.baseStyle !== 'screw' && f.baseStyle !== 'flat')) return ['hardware.err.cable_choice'];
  if (!(pos(f.width) && pos(f.height) && pos(f.wall) && pos(f.baseT) && pos(f.thick) && pos(f.hook) && pos(f.skirtH) && pos(f.tongue) && pos(f.bed) && pos(f.hole) && nn(f.clearance) && nn(f.gap) && nn(f.allow))) return ['hardware.err.positive'];
  if (straight ? !(pos(f.run) && nn(f.pieceLen)) : !pos(f.length)) return ['hardware.err.positive'];
  if (!(f.hook > f.clearance + 1e-9)) return ['hardware.err.cable_bead', { min: R6(f.clearance) }];
  const wallMin = Math.max(f.hook + CHANNEL_LEAST_LEFT, 2 * (f.clearance + CHANNEL_LEAST_LEFT));
  if (f.wall < wallMin - 1e-9) return ['hardware.err.cable_wall', { min: R6(wallMin) }];
  const baseMin = 2 * (f.clearance + 0.6);
  if (f.baseT < baseMin - 1e-9) return ['hardware.err.cable_base', { min: R6(baseMin) }];
  if (f.skirtH < 2 * f.hook + 1 - 1e-9) return ['hardware.err.cable_skirt_short', { min: R6(2 * f.hook + 1) }];
  if (f.skirtH > f.height - f.clearance - 0.4 + 1e-9) return ['hardware.err.cable_skirt_long', { max: R6(Math.max(0, f.height - f.clearance - 0.4)) }];
  if (f.baseStyle === 'screw' && f.hole > f.width - 2 + 1e-9) return ['hardware.err.cable_hole', { max: R6(Math.max(0, f.width - 2)) }];
  const p = channelPlan(f);
  if (straight) {
    if (p.Lmax < p.minStraight - 1e-9) return ['hardware.err.cable_short', { min: R6(p.minStraight) }];
    if (p.n > CHANNEL_MAX_PIECES) return ['hardware.err.cable_many', { max: CHANNEL_MAX_PIECES }];
    if (p.L < p.minStraight - 1e-9) return ['hardware.err.cable_short', { min: R6(p.minStraight) }];
  } else {
    const min = p.minArm + (f.baseStyle === 'screw' ? f.hole : 0);
    if (f.length < min - 1e-9) return ['hardware.err.cable_short', { min: R6(min) }];
    const span = channelSpan(f, p);
    if (span > f.bed + 1e-9) return ['hardware.err.cable_big', { size: R6(span), bed: R6(f.bed) }];
  }
  return null;
}

/** The chain's derived sizes: outside height and width, pitch, whole length, the turn at one joint (°) over the bend, the travel of the rolling view. */
export function chainFacts(f) {
  const Ho = f.height + 2 * f.wall, c = f.clearance;
  const pitch = f.pitch > 0 ? f.pitch : Ho + 2 * c + Math.max(4, 2 * f.wall);
  const turn = 2 * Math.asin(Math.min(1, pitch / (2 * f.bend)));
  return { Ho, pitch, minPitch: Ho + 2 * c + f.wall, length: f.links * pitch + Ho, width: f.width + 4 * f.wall + 2 * c, turn: turn * 180 / Math.PI, turnRad: turn, rollMax: (f.links - 1) * pitch, pinMax: Ho - 2 * c - 2 * f.wall };
}

/**
 * The rolling view (drawing only, not a motion study): the links' pin places in the side plane when the bend starts `s` mm along the chain. Each joint turns by
 * the bend's angle until the chain has turned half way round. → [{ x, y, a (rad) }] for every link, y upward.
 */
export function chainPose(f, s) {
  const F = chainFacts(f), out = [];
  let x = 0, y = 0;
  for (let k = 0; k < f.links; k++) {
    const a = Math.min(Math.PI, F.turnRad * Math.max(0, k - s / F.pitch));
    out.push({ x, y, a });
    x += F.pitch * Math.cos(a); y += F.pitch * Math.sin(a);
  }
  return out;
}

export function chainProblem(f, pos, nn) {
  if (!(pos(f.width) && pos(f.height) && pos(f.wall) && pos(f.clearance) && pos(f.bend) && pos(f.pin) && pos(f.layer) && nn(f.pitch))) return ['hardware.err.positive'];
  if (!(Number.isInteger(f.links) && f.links >= 2 && f.links <= CHAIN_MAX_LINKS)) return ['hardware.err.chain_links', { max: CHAIN_MAX_LINKS }];
  if (f.wall < CHAIN_LEAST_WALL - 1e-9) return ['hardware.err.chain_wall', { min: CHAIN_LEAST_WALL }];
  if (f.clearance < 2 * f.layer - 1e-9) return ['hardware.err.chain_clearance', { min: R6(2 * f.layer) }];
  const F = chainFacts(f);
  if (f.pin < CHAIN_LEAST_PIN - 1e-9 || f.pin > F.pinMax + 1e-9) return ['hardware.err.chain_pin', { min: CHAIN_LEAST_PIN, max: R6(F.pinMax) }];
  if (F.pitch < F.minPitch - 1e-9) return ['hardware.err.chain_pitch', { min: R6(F.minPitch) }];
  const bendMin = Math.max(F.pitch, F.Ho);
  if (f.bend < bendMin - 1e-9) return ['hardware.err.chain_bend', { min: R6(bendMin) }];
  return null;
}

/** Whether Properties lists a number of the two cable kinds now. */
export function cableShows(f, k) {
  if (f.kind !== 'cablechannel') return true;
  switch (k) {
    case 'run': case 'bed': case 'pieceLen': return f.fitting === 'straight' || k === 'bed';
    case 'length': return f.fitting !== 'straight';
    case 'hole': return f.baseStyle === 'screw';
    case 'thick': case 'skirtH': case 'hook': case 'allow': return f.lid !== false;
    default: return true;
  }
}
