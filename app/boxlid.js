/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * boxlid.js — 0.13 MW.21: the Box and lid feature's data (DOM-free). The solids are built in boxlid-mesh.js.
 *
 *   boxlid { mode: 'sizes' | 'opening',
 *            plane: PlaneRef, at: [u, v] (the box's centre on that plane), angle (° about the plane's normal)   -- sizes only
 *            length, width, height (outside), wall, floor, radius (outside corner; 0 = square)               -- sizes only
 *            faces: [FaceRef] (the one flat rim face of an open part)                                         -- opening only
 *            style: 'plug' | 'cap' | 'both' | 'flat', thick (the lid plate), depth (the step, skirt or groove depth),
 *            clearance (mm per mating side; presets Tight 0.1, Normal 0.2, Loose 0.4), gap (mm between box and lid) }
 *
 * The mesh kernel keeps one solid per part and a lid that touched the box would fuse with it, so the lid is a second piece beside the box
 * (gap apart) and turned the way it prints: plate down on the build plane, step / skirt up. It never touches the box.
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';
import { SCREWS } from './hardware.js';
import { BOXLID_GRIPS, SCREW_DEFAULTS, SCREW_KEYS, screwDims, notchDims } from './boxlid-screw.js';   // 0.14 MW.462: the screw-in style
import { SNAP_KEYS, SLIDE_KEYS, SEAL_KEYS, SEAL_STYLES, closureFieldsOk, closureProblem, snapOf, snapFacts, slideFacts, slideOverFacts, SLIDEOVER_KEYS, sealDims, offsetArea, beadVolume, isGasket, ringEdges, ringRise, CORD_KEYS, RING_KEYS, LATCH_KEYS, STACK_KEYS, LATCH_STYLES, STACK_RIM, extrasProblem, latchFacts, stackOf } from './boxlid-closures.js';   // 0.15 MW.644: snap-on, sliding, seal; MW.740: latches, stacking
import { CAP_STYLES, CAP_LUGS, CAP_DEFAULTS, SCREWCAP_KEYS, BAYONET_KEYS, TETHER_KEYS, CAP_ALL_KEYS, capDims, capFacts } from './boxlid-caps.js';   // 0.15: screw-on and bayonet caps

import { LID_KEYS, lidsProblem, lidFieldsOk, usesLidExtras, usesHexLidMagnets, lidFacts } from './boxlid-lids.js';
import { boxlidClickStrings } from './boxlid-click-words.js';   // 0.16 MW.1696
import { boxlidDoorStrings } from './boxlid-doors-words.js';   // 0.16 MW.1606   // 0.16 MW.1102: cap, latch, magnets, label and hinge on separate lids
import { BOXLID_LIDS, CELL_KEYS, CELLS_MAX, LEAST_DIVIDER, cellsOf, cellsProblem, cellsFacts, dividerVolume, hasDividers, separateLids, isDoors, DOOR_GAP_MIN, DOOR_GAP_MAX } from './boxlid-cells.js';   // 0.16 MW.908: compartments and a lid for each

export const BOXLID_MODES = ['sizes', 'opening'];
export const BOXLID_STYLES = ['plug', 'cap', 'both', 'flat', 'screw', 'snap', 'slide', 'slideover', ...CAP_STYLES];   // 0.14 MW.462: screw (round openings only); 0.15 MW.644: snap, slide
export { BOXLID_GRIPS, LATCH_STYLES, CAP_STYLES, CAP_LUGS, CAP_DEFAULTS, SCREWCAP_KEYS, BAYONET_KEYS, TETHER_KEYS, CAP_ALL_KEYS, capFacts };
/** The fit presets: clearance per mating side, mm. */
export const BOXLID_FITS = { tight: 0.1, normal: 0.2, loose: 0.4 };
export const BOXLID_LABELS = { get boxlid() { return t('model.feature.boxlid'); } };
export const BOXLID_POSTS = [0, 4, 6, 8];
export const BOXLID_POST_HOLES = ['tap', 'typed'];
export const BOXLID_LID_HOLES = ['plain', 'countersunk'];
export const BOXLID_BASE = { boxlid: 'BoxLid' };
export const BOXLID_ICONS = { boxlid: 'box-seam' };

export const BOXLID_DEFAULTS = {
  boxlid: (mode = 'sizes') => ({
    mode: mode === 'opening' ? 'opening' : 'sizes', plane: { kind: 'base', name: 'top' }, at: [0, 0], angle: 0,
    length: 80, width: 50, height: 30, wall: 2, floor: 2, radius: 4, faces: [],
    style: 'plug', thick: 2, depth: 4, clearance: BOXLID_FITS.normal, gap: 10,
    posts: 0, postD: 7, postScrew: 'M3', postHole: 'tap', postHoleD: 2.5, postDepth: 10, lidHole: 'plain',   // 0.13 MW.94: screw posts (0 = none)
    mounts: [], mountH: 5, mountD: 6, mountHole: 'tap', mountHoleD: 2.5, mountDepth: 4,
  }),
};

const label = (key) => ({ get label() { return t('boxlid.field.' + key); } });
const sizes = (f) => f.mode !== 'opening';
registerParamField('boxlid', 'length', { ...label('length'), kind: 'length', min: 1e-6, max: 1e6, when: sizes });
registerParamField('boxlid', 'width', { ...label('width'), kind: 'length', min: 1e-6, max: 1e6, when: sizes });
registerParamField('boxlid', 'height', { ...label('height'), kind: 'length', min: 1e-6, max: 1e6, when: sizes });
registerParamField('boxlid', 'wall', { ...label('wall'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'floor', { ...label('floor'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'radius', { ...label('radius'), kind: 'length', min: 0, max: 1e5, when: sizes });
registerParamField('boxlid', 'divider', { ...label('divider'), kind: 'length', min: 0.6, max: 1e5, when: (f) => hasDividers(f) });   // 0.16 MW.908
registerParamField('boxlid', 'doorGap', { get label() { boxlidDoorStrings(); return t('boxlid.field.door_gap'); }, kind: 'length', min: DOOR_GAP_MIN, max: DOOR_GAP_MAX, when: isDoors });   // 0.16 MW.1606
registerParamField('boxlid', 'thick', { ...label('thick'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('boxlid', 'depth', { ...label('depth'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('boxlid', 'clearance', { ...label('clearance'), kind: 'length', min: 0, max: 100 });
// 0.16 MW.1552: the lids' magnet and label sizes, so they can be typed (and driven) in Properties
for (const [k, key, kind, min, max, on] of [['magnetD', 'magnet_d', 'length', 1e-6, 1e4, 'lidMagnet'], ['magnetT', 'magnet_t', 'length', 1e-6, 1e4, 'lidMagnet'], ['magnetFit', 'magnet_fit', 'length', 0, 10, 'lidMagnet'],
  ['magnetTurn', 'magnet_turn', 'angle', -360, 360, 'lidMagnet'], ['labelL', 'label_l', 'length', 1e-6, 1e5, 'lidLabel'], ['labelW', 'label_w', 'length', 1e-6, 1e5, 'lidLabel'], ['labelDepth', 'label_depth', 'length', 1e-6, 1e4, 'lidLabel']]) {
  registerParamField('boxlid', k, { get label() { return t('boxlid.field.' + key); }, kind, min, max, when: (f) => separateLids(f) && !!f[on] && (k !== 'magnetTurn' || f.magnetShape === 'hex') });
}
registerParamField('boxlid', 'pitch', { ...label('pitch'), kind: 'length', min: 1e-6, max: 1e4, when: (f) => f.style === 'screw' || f.style === 'screwcap' });
registerParamField('boxlid', 'threadDepth', { ...label('thread_depth'), kind: 'length', min: 1e-6, max: 1e4, when: (f) => f.style === 'screw' || f.style === 'screwcap' });
for (const [k, key] of [['lugW', 'lug_w'], ['lugH', 'lug_h'], ['lugD', 'lug_d']]) registerParamField('boxlid', k, { ...label(key), kind: 'length', min: 1e-6, max: 1e4, when: (f) => f.style === 'bayonet' });
for (const [k, key] of [['tetherLen', 'tether_len'], ['tetherW', 'tether_w'], ['tetherT', 'tether_t']]) registerParamField('boxlid', k, { ...label(key), kind: 'length', min: 0, max: 1e5, when: (f) => CAP_STYLES.includes(f.style) && !!f.tether });
registerParamField('boxlid', 'ringWall', { ...label('ring_wall'), kind: 'length', min: 1e-6, max: 1e4, when: (f) => f.style === 'screw' && !!f.ring });
registerParamField('boxlid', 'bead', { ...label('bead'), kind: 'length', min: 1e-6, max: 1e4, when: (f) => f.style === 'snap' });
registerParamField('boxlid', 'skirtWall', { ...label('skirt_wall'), kind: 'length', min: 1e-6, max: 1e4, when: (f) => f.style === 'snap' || f.style === 'slideover' });
registerParamField('boxlid', 'allow', { ...label('allow'), kind: 'number', min: 0, max: 100, when: (f) => f.style === 'snap' });
registerParamField('boxlid', 'groove', { ...label('groove'), kind: 'length', min: 1e-6, max: 1e4, when: (f) => f.style === 'slide' || f.style === 'slideover' });
const corded = (f) => !!f.seal && !isGasket(f);
registerParamField('boxlid', 'cord', { ...label('cord'), kind: 'length', min: 0.1, max: 100, when: corded });
registerParamField('boxlid', 'squeeze', { ...label('squeeze'), kind: 'number', min: 5, max: 40, when: corded });
registerParamField('boxlid', 'fill', { ...label('fill'), kind: 'number', min: 40, max: 95, when: corded });
// 0.16 MW.1569: the printed ring's typed sizes
registerParamField('boxlid', 'grooveW', { ...label('groove_w'), kind: 'length', min: 0.1, max: 100, when: isGasket });
registerParamField('boxlid', 'grooveD', { ...label('groove_d'), kind: 'length', min: 0.1, max: 100, when: isGasket });
registerParamField('boxlid', 'gasketH', { ...label('gasket_h'), kind: 'length', min: 0.1, max: 100, when: isGasket });
registerParamField('boxlid', 'gasketPlay', { ...label('gasket_play'), kind: 'length', min: 0, max: 0.5, when: isGasket });
const latched = (f) => !!f.latch;   // 0.15 MW.740
registerParamField('boxlid', 'latchWidth', { ...label('latch_width'), kind: 'length', min: 1, max: 1e4, when: latched });
registerParamField('boxlid', 'latchLength', { ...label('latch_length'), kind: 'length', min: 1e-6, max: 1e4, when: latched });
registerParamField('boxlid', 'latchThick', { ...label('latch_thick'), kind: 'length', min: 0.4, max: 100, when: latched });
registerParamField('boxlid', 'latchCatch', { ...label('latch_catch'), kind: 'length', min: 1e-6, max: 100, when: latched });
registerParamField('boxlid', 'latchAllow', { ...label('latch_allow'), kind: 'number', min: 0, max: 100, when: latched });
registerParamField('boxlid', 'stackDepth', { ...label('stack_depth'), kind: 'length', min: 0.4, max: 100, when: (f) => !!f.stack });
registerParamField('boxlid', 'stackGap', { ...label('stack_gap'), kind: 'length', min: 0, max: 5, when: (f) => !!f.stack });
registerParamField('boxlid', 'gap', { ...label('gap'), kind: 'length', min: 0, max: 1e6 });
registerParamField('boxlid', 'postD', { ...label('post_d'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'postHoleD', { ...label('post_hole_d'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'postDepth', { ...label('post_depth'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'mountH', { ...label('mount_h'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'mountD', { ...label('mount_d'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'mountHoleD', { ...label('mount_hole_d'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'mountDepth', { ...label('mount_depth'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'angle', { ...label('angle'), kind: 'angle', min: -3600, max: 3600, when: sizes });

/** The fit preset name a clearance is (tight | normal | loose), or 'custom'. */
export const fitOf = (c) => Object.keys(BOXLID_FITS).find((k) => Math.abs(BOXLID_FITS[k] - c) < 1e-9) || 'custom';

/** [message key, values] when the sizes cannot make the box and lid, else null. The words say what to change. */
export function boxlidProblem(f) {
  boxlidDoorStrings();   // 0.16 MW.1606
  boxlidClickStrings();   // 0.16 MW.1696
  const pos = (v) => Number.isFinite(v) && v > 0;
  if (!BOXLID_STYLES.includes(f.style)) return ['boxlid.err.style'];
  if (!(pos(f.thick) && Number.isFinite(f.clearance) && f.clearance >= 0 && Number.isFinite(f.gap) && f.gap >= 0)) return ['boxlid.err.positive'];
  if (f.style !== 'flat' && f.style !== 'screw' && f.style !== 'slide' && f.style !== 'slideover' && !pos(f.depth)) return ['boxlid.err.positive'];
  if (!closureFieldsOk(f)) return ['boxlid.err.closure_range'];
  if (f.seal && !SEAL_STYLES.includes(f.style)) return ['boxlid.err.seal_style'];
  if (f.mode === 'opening' && (f.style === 'snap' || f.style === 'slide' || f.style === 'slideover')) return ['boxlid.err.typed_only'];
  if (f.mode === 'opening' && f.seal && f.style !== 'plug' && f.style !== 'both') return ['boxlid.err.seal_typed'];
  if (CAP_STYLES.includes(f.style) && f.mode === 'opening') return ['boxlid.err.cap_typed'];
  if (CAP_STYLES.includes(f.style) && (f.latch || f.stack)) return ['boxlid.err.cap_extras'];
  if (f.style === 'screw' && !screwFieldsOk(f)) return ['boxlid.err.positive'];
  if (f.mode === 'opening' && (f.latch || f.stack)) return [f.latch ? 'boxlid.err.latch_typed' : 'boxlid.err.stack_typed'];
  if (f.mode === 'opening') return null;   // the opening is checked against the rim face when it is built
  if (!(pos(f.length) && pos(f.width) && pos(f.height) && pos(f.wall) && pos(f.floor) && Number.isFinite(f.radius) && f.radius >= 0)) return ['boxlid.err.positive'];
  const short = Math.min(f.length, f.width);
  if (2 * f.wall >= short) return ['boxlid.err.wall', { max: +(short / 2).toPrecision(6) }];
  if (f.radius > short / 2) return ['boxlid.err.radius', { max: +(short / 2).toPrecision(6) }];
  if (f.floor >= f.height) return ['boxlid.err.floor'];
  const cells = cellsProblem(f, postCentres(f));   // 0.16 MW.908
  if (cells) return cells;
  const lidsP = lidsProblem(f);   // 0.16 MW.1102
  if (lidsP) return lidsP;
  if (f.style === 'screw') return screwProblem(f) || extrasProblem(f);
  if (CAP_STYLES.includes(f.style)) return capProblem(f);
  if (f.style !== 'flat' && f.style !== 'slide' && f.style !== 'slideover' && f.depth > f.height - f.floor) return ['boxlid.err.depth', { max: +(f.height - f.floor).toPrecision(6) }];
  if (f.style !== 'flat' && 2 * f.clearance >= short - 2 * f.wall) return ['boxlid.err.clearance'];
  const cp = closureProblem(f) || (f.seal ? sealProblem(f) : null);
  return cp || postProblem(f);
}

/** The seal groove of a box typed in sizes (plug, both, snap; screw is checked with its thread). → [key, values] | null */
function sealProblem(f) {
  const d = sealDims(f, sealRoom(f, f.wall));
  return d.error || null;
}

/** The room the seal groove has: the plug's wall (plug, both) or the flat width of the box rim (snap, screw). */
export function sealRoom(f, wallT, thread = null) {
  const half = Math.min(f.length, f.width) / 2 - wallT - f.clearance;   // half of the plug's short side
  if (f.style === 'plug') return { ring: Math.min(wallT, half) };
  if (f.style === 'both') return { ring: half };
  const inner = f.style === 'screw' && thread && thread.where === 'wall' ? thread.depth : 0;
  return { band: wallT - inner, inner };
}

/** 0.16: the finger-notch fields: only with that grip, whole count 3 to 48, positive sizes. */
export function notchFieldsOk(f) {
  const any = f.notches !== undefined || f.notchW !== undefined || f.notchD !== undefined;
  if (f.grip !== 'notches') return !any;
  const pos = (v) => v === undefined || (Number.isFinite(v) && v > 0 && v <= 1e5);
  return (f.notches === undefined || (Number.isInteger(f.notches) && f.notches >= 3 && f.notches <= 48)) && pos(f.notchW) && pos(f.notchD);
}

/** The screw fields hold usable numbers (a field left out takes its starting value). */
export function screwFieldsOk(f) {
  const pos = (v) => v === undefined || (Number.isFinite(v) && v > 0);
  return pos(f.pitch) && pos(f.threadDepth) && pos(f.turns) && pos(f.ringWall) && (f.grip === undefined || BOXLID_GRIPS.includes(f.grip))
    && (f.flats === undefined || (Number.isInteger(f.flats) && f.flats >= 3 && f.flats <= 24)) && (f.ring === undefined || typeof f.ring === 'boolean')
    && notchFieldsOk(f);
}

/** The screw-in lid of a box typed in sizes: the box must be round, and the thread must fit the wall and the height. → [key, values] | null */
export function screwProblem(f) {
  if ((f.posts | 0) > 0 || (f.mounts || []).length) return ['boxlid.err.screw_posts'];
  if (!(Math.abs(f.length - f.width) < 1e-9 * Math.max(1, f.length) && f.radius >= f.length / 2 - 1e-9)) return ['boxlid.err.screw_round'];
  const d = screwDims(f, (f.length - 2 * f.wall) / 2, f.wall);
  if (d.error) return d.error;
  if (f.grip === 'notches') { const nd = notchDims(f, f.length / 2, d.rPlug[1]); if (nd.error) return nd.error; }
  if (d.zone > f.height - f.floor) return ['boxlid.err.depth', { max: +(f.height - f.floor).toPrecision(6) }];
  if (f.seal) { const s = sealDims(f, sealRoom(f, f.wall, d)); if (s.error) return s.error; }
  return null;
}

/** A screw-on or bayonet cap: a round box, no posts or mounts, and sizes the neck can take. → [key, values] | null */
function capProblem(f) {
  if ((f.posts | 0) > 0 || (f.mounts || []).length) return ['boxlid.err.cap_posts'];
  if (!(Math.abs(f.length - f.width) < 1e-9 * Math.max(1, f.length) && f.radius >= f.length / 2 - 1e-9)) return ['boxlid.err.cap_round'];
  return capDims(f).error || null;
}

/** Head diameter of a countersunk screw: twice the nominal size (the flat-head screw standards put it at about that; a 90 degree cone). */
export const headD = (screw) => 2 * SCREWS[screw].d;

/** Where the wall posts stand, in the box's own frame (centre of the box at 0, 0): [[x, y], ...] (4, 6 or 8; none for 0). */
export function postCentres(f) {
  const n = f.posts | 0;
  if (!(n > 0)) return [];
  const cx = (f.length - 2 * f.wall - f.postD) / 2, cy = (f.width - 2 * f.wall - f.postD) / 2;
  const p = [[cx, cy], [-cx, cy], [-cx, -cy], [cx, -cy]];
  if (n >= 6) p.push([0, cy], [0, -cy]);
  if (n >= 8) p.push([cx, 0], [-cx, 0]);
  return p;
}

/** Top of the posts above the box's base: the rim for flat and cap lids, the step depth below it for plug and both. */
export const postTop = (f) => (f.style === 'slide' ? slideFacts(f).sill : f.height - ((f.style === 'plug' || f.style === 'both') ? f.depth : 0));

/** Where the board mounts stand in the box's own frame (centre 0, 0): each [x, y] is measured from the inside corner. */
export const mountCentres = (f) => (f.mounts || []).map(([x, y]) => [x - (f.length - 2 * f.wall) / 2, y - (f.width - 2 * f.wall) / 2]);

/** Shortest distance from the point (px, py) to the box [x0, x1] x [y0, y1] (0 inside). */
const distToRect = (px, py, x0, x1, y0, y1) => Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(y0 - py, 0, py - y1));

/** Screw posts and board mounts: [message key, values] when they cannot be made, else null. Sizes mode only. */
function postProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0;
  const n = f.posts | 0, m = f.mounts || [];
  if (!BOXLID_POSTS.includes(f.posts) || !BOXLID_POST_HOLES.includes(f.postHole) || !BOXLID_LID_HOLES.includes(f.lidHole) || !BOXLID_POST_HOLES.includes(f.mountHole)) return ['boxlid.err.posts_kind'];
  if (!Array.isArray(m) || (m.length === 1 || m.length > 6) || !m.every((q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite))) return ['boxlid.err.mounts_count'];
  const inL = f.length - 2 * f.wall, inW = f.width - 2 * f.wall;
  const topH = postTop(f) - f.floor;   // free height above the floor
  if (n > 0) {
    if (!SCREWS[f.postScrew]) return ['boxlid.err.posts_kind'];
    if (!(pos(f.postD) && pos(f.postDepth) && (f.postHole === 'tap' || pos(f.postHoleD)))) return ['boxlid.err.positive'];
    if (f.postD > Math.min(inL, inW)) return ['boxlid.err.post_wide', { max: +Math.min(inL, inW).toPrecision(6) }];
    const need = n >= 8 ? [3, 3] : n >= 6 ? [3, 2] : [2, 2];   // posts along the length and the width
    if (need[0] * f.postD >= inL || need[1] * f.postD >= inW) return ['boxlid.err.posts_meet'];
    if (!(topH > 0) || f.postDepth > topH) return ['boxlid.err.post_deep', { max: +Math.max(topH, 0).toPrecision(6) }];
    const hd = f.postHole === 'tap' ? SCREWS[f.postScrew].tap : f.postHoleD;
    if (hd > f.postD - 2 * f.wall) return ['boxlid.err.post_hole', { max: +Math.max(f.postD - 2 * f.wall, 0).toPrecision(6) }];
    if (f.lidHole === 'countersunk') {
      const head = headD(f.postScrew), cone = (head - SCREWS[f.postScrew].clear) / 2;
      if (head / 2 > f.wall + f.postD / 2 || cone >= f.thick) return ['boxlid.err.countersink', { max: +Math.min(2 * (f.wall + f.postD / 2), SCREWS[f.postScrew].clear + 2 * f.thick).toPrecision(6) }];
    }
  }
  if (m.length) {
    if (!(pos(f.mountH) && pos(f.mountD) && pos(f.mountDepth) && (f.mountHole === 'tap' || pos(f.mountHoleD)))) return ['boxlid.err.positive'];
    if (f.mountH > topH) return ['boxlid.err.mount_high', { max: +Math.max(topH, 0).toPrecision(6) }];
    if (f.mountDepth > f.mountH) return ['boxlid.err.mount_deep', { max: f.mountH }];
    const sc = f.postScrew && SCREWS[f.postScrew] ? SCREWS[f.postScrew].tap : 0;
    const md = f.mountHole === 'tap' ? sc : f.mountHoleD;
    if (md >= f.mountD) return ['boxlid.err.mount_hole', { max: f.mountD }];
    const r = f.mountD / 2;
    for (let i = 0; i < m.length; i++) {
      const [x, y] = m[i];
      if (x < r || y < r || x > inL - r || y > inW - r) return ['boxlid.err.mount_out', { n: i + 1 }];
      for (let j = 0; j < i; j++) if (Math.hypot(x - m[j][0], y - m[j][1]) < f.mountD) return ['boxlid.err.mount_meet_mount', { n: i + 1, m: j + 1 }];
      for (const [px, py] of postCentres(f)) {   // the post and its web to the walls (a box a post wide)
        const qx = px + inL / 2, qy = py + inW / 2, pr = f.postD / 2;
        let d = Math.hypot(x - qx, y - qy) - pr;
        // webs: a strip a post wide from the post's centre to the nearest wall(s)
        const sx = Math.abs(px) < 1e-9 ? 0 : (px > 0 ? 1 : -1), sy = Math.abs(py) < 1e-9 ? 0 : (py > 0 ? 1 : -1);
        if (sx) d = Math.min(d, distToRect(x, y, sx > 0 ? qx : 0, sx > 0 ? inL : qx, qy - pr, qy + pr));
        if (sy) d = Math.min(d, distToRect(x, y, qx - pr, qx + pr, sy > 0 ? qy : 0, sy > 0 ? inW : qy));
        if (d < r) return ['boxlid.err.mount_meet_post', { n: i + 1 }];
      }
    }
  }
  return null;
}

/** Area of a rounded rectangle: length x width with corner radius r (r = 0: square). 64-bit. */
export const roundedArea = (L, W, r) => L * W - (4 - Math.PI) * r * r;

/**
 * The closed-form volumes of the true shapes (mm³, what the facets approach as the Curves setting rises) and the measured sizes, sizes mode:
 * { box, lid, opening: [l, w], step: [l, w] (plug core), skirtInside: [l, w] (cap), groove (both: wall + 2 x clearance), plate: [l, w] }.
 */
export function boxlidFacts(f) {
  const F = baseFacts(f);
  if (isGasket(f)) F.ring = ringFacts(f, F.screw || null);   // 0.16 MW.1569
  if (hasDividers(f) || separateLids(f)) {   // 0.16 MW.908: the dividers add to the box; a lid cut or divided has no closed form here
    Object.assign(F, cellsFacts(f));
    F.box += dividerVolume(f, f.style === 'slide' ? slideFacts(f).sill : f.height);
    if (separateLids(f) || (hasDividers(f) && (f.style === 'plug' || f.style === 'both'))) F.lid = NaN;
  }
  if ((!f.latch && !f.stack) || extrasProblem(f)) return F;
  let box = F.box, lid = F.lid;
  const { length: L, width: W, radius: r, wall: w, thick: T, clearance: c } = f;
  if (f.latch) {   // 0.15 MW.740: the catches on the box; the hooks, their tabs on the plate and a cap's slit skirt on the lid
    const l = latchFacts(f), p = l.catch, n = l.sides.length, out = p + c + l.thick;
    box += n * 2 * p * p * l.width;
    const tab = (f.style === 'cap' ? Math.max(out - (c + w), 0) : out) * l.width * T;
    const slit = f.style === 'cap' ? w * (l.width + 2) * f.depth : 0;
    lid += n * ((l.thick * l.reach + 2 * p * p) * l.width + tab - slit);
    F.latch = l;
  }
  if (f.stack) {
    const s = stackOf(f), inset = STACK_RIM + s.stackGap, A = roundedArea(L, W, r);
    box -= (A - roundedArea(L - 2 * inset, W - 2 * inset, Math.max(r - inset, 0))) * s.stackDepth;
    lid += (A - roundedArea(L - 2 * STACK_RIM, W - 2 * STACK_RIM, Math.max(r - STACK_RIM, 0))) * s.stackDepth;
    F.stack = { depth: s.stackDepth, gap: s.stackGap, rim: STACK_RIM, inset, foot: [L - 2 * inset, W - 2 * inset], tray: [L - 2 * STACK_RIM, W - 2 * STACK_RIM] };
  }
  return { ...F, box, lid };
}

function baseFacts(f) {
  const { length: L, width: W, height: H, wall: w, floor: fl, radius: r, thick: T, depth: D, clearance: c } = f;
  const rin = Math.max(r - w, 0);
  const box = roundedArea(L, W, r) * H - roundedArea(L - 2 * w, W - 2 * w, rin) * (H - fl);
  const open = [L - 2 * w, W - 2 * w];
  const stepL = open[0] - 2 * c, stepW = open[1] - 2 * c, stepR = Math.max(rin - c, 0);
  const ring = (Lx, Wx, Rx) => {   // a plug's step: a wall thick ring, solid when the wall would meet itself
    const il = Lx - 2 * w, iw = Wx - 2 * w;
    return il > 0 && iw > 0 ? roundedArea(Lx, Wx, Rx) - roundedArea(il, iw, Math.max(Rx - w, 0)) : roundedArea(Lx, Wx, Rx);
  };
  let lid = 0, plate = [L, W];
  if (f.style === 'snap') {   // 0.15 MW.644: the box less the groove round its outside, the lid's plate, skirt and bead
    const s = snapOf(f), b = s.bead, out = c + s.skirtWall;
    const pl = [L + 2 * out, W + 2 * out];
    const lidV = offsetArea(L, W, r, out) * (T + D) - offsetArea(L, W, r, c) * D + beadVolume(L, W, r, c, b);
    return { posts: f.posts | 0, mounts: (f.mounts || []).length, screwUpTo: (f.posts | 0) > 0 ? T + f.postDepth : 0, box: box - beadVolume(L, W, r, 0, b) - sealGroove(f), lid: lidV, opening: open, step: [0, 0], skirtInside: [L + 2 * c, W + 2 * c], groove: 0, plate: pl, snap: snapFacts(f) };
  }
  if (f.style === 'slide') {
    const s = slideFacts(f);
    return { posts: 0, mounts: (f.mounts || []).length, screwUpTo: 0, box: NaN, lid: NaN, opening: open, step: [0, 0], skirtInside: [0, 0], groove: s.groove, plate: s.plate, slide: s };
  }
  if (f.style === 'slideover') {   // 0.16 MW.1018: square corners only, so both bodies are closed forms
    const s = slideOverFacts(f), sw = s.skirtWall, hk = H + c - s.skirtFoot;
    const lidV = s.plate[0] * s.plate[1] * T + 2 * sw * s.plate[0] * hk + sw * (W + 2 * c) * hk + 2 * (L - w) * s.railArea;
    return { posts: 0, mounts: (f.mounts || []).length, screwUpTo: 0, box: box - 2 * s.groove * (s.mouth - s.groove) * (L - w), lid: lidV, opening: open, step: [0, 0], skirtInside: [L + 2 * c, W + 2 * c], groove: s.groove, plate: s.plate, over: s };
  }
  if (CAP_STYLES.includes(f.style)) {   // the neck and the cap are not closed forms here: capFacts gives their sizes
    return { posts: 0, mounts: 0, screwUpTo: 0, box: NaN, lid: NaN, opening: open, step: [0, 0], skirtInside: [L + 2 * c, W + 2 * c], groove: 0, plate, cap: capFacts(f) };
  }
  if (f.style === 'flat') lid = roundedArea(L, W, r) * T;
  else if (f.style === 'plug') lid = roundedArea(L, W, r) * T + ring(stepL, stepW, stepR) * D;
  else {
    const pl = L + 2 * (c + w), pw = W + 2 * (c + w), pr = r > 0 ? r + c + w : 0;   // square corners stay square (mitred offset)
    plate = [pl, pw];
    const skirt = roundedArea(pl, pw, pr) - roundedArea(L + 2 * c, W + 2 * c, r > 0 ? r + c : 0);
    lid = roundedArea(pl, pw, pr) * T + skirt * D + (f.style === 'both' ? roundedArea(stepL, stepW, stepR) * D : 0);
  }
  if (f.seal && (f.style === 'plug' || f.style === 'both')) lid -= sealGroove(f);
  const posts = f.posts | 0;
  if (f.style === 'screw' && !screwProblem(f)) {   // the screw-in lid: plate of the box's outline + a threaded plug (the thread's numbers: form, pitch, depth, where, plug length)
    const sd = screwDims(f, (L - 2 * w) / 2, w);
    lid = roundedArea(L, W, r) * T + Math.PI * sd.rPlug[0] ** 2 * sd.lp;
    return { posts, mounts: 0, screwUpTo: 0, box: box - sealGroove(f, sd), lid, opening: open, step: [2 * sd.rPlug[1], 2 * sd.rPlug[1]], skirtInside: [0, 0], groove: 0, plate, screw: { form: 'trapezoid-45', pitch: sd.pitch, depth: sd.depth, where: sd.where, plug: sd.lp, hole: 2 * sd.hole, major: 2 * sd.rPlug[1], minor: 2 * sd.rPlug[0] } };
  }
  return { posts, mounts: (f.mounts || []).length, screwUpTo: posts > 0 ? T + f.postDepth : 0, box, lid, opening: open, step: [stepL, stepW], skirtInside: [L + 2 * c, W + 2 * c], groove: w + 2 * c, plate };
}

/** Volume the seal groove takes out (0 without a seal or when it is refused). */
export function sealGroove(f, thread = null) {
  if (!f.seal) return 0;
  const d = sealDims(f, sealRoom(f, f.wall, thread));
  if (d.error) return 0;
  const { length: L, width: W, radius: r, wall: w, clearance: c } = f;
  if (d.where === 'rim') return (offsetArea(L, W, r, -(d.mid - d.width / 2)) - offsetArea(L, W, r, -(d.mid + d.width / 2))) * d.depth;
  const sl = L - 2 * w - 2 * c, sw = W - 2 * w - 2 * c, sr = Math.max(Math.max(r - w, 0) - c, 0);
  return (offsetArea(sl, sw, sr, 0) - offsetArea(sl, sw, sr, -d.cut)) * d.width;
}

/**
 * The printed ring of a box typed in sizes (closed form, true arcs), or null: { where, length (its middle line), middle (that line's offset
 * from the outline it follows), across (its width in the flat), rise (its height on the plate), section: [w, h], volume, squeeze (mm it is
 * pressed), share (percent of its height), proud (mm it stands out of the groove) }.
 */
export function ringFacts(f, thread = null) {
  if (!isGasket(f) || !SEAL_STYLES.includes(f.style)) return null;
  const d = sealDims(f, sealRoom(f, f.wall, thread));
  if (d.error) return null;
  const { length: L, width: W, radius: r, wall: w, clearance: c } = f;
  const [bl, bw, br] = d.where === 'plug' ? [L - 2 * w - 2 * c, W - 2 * w - 2 * c, Math.max(Math.max(r - w, 0) - c, 0)] : [L, W, r];
  const [a, b] = ringEdges(d), m = (a + b) / 2, R = br > 0 ? Math.max(br + m, 0) : 0, rise = ringRise(d);
  const proud = d.gasket.h - d.depth, squeeze = d.where === 'plug' ? proud - c : proud;
  return { where: d.where, length: 2 * (bl + bw + 4 * m) - (8 - 2 * Math.PI) * R, middle: m, across: b - a, rise, section: [d.gasket.w, d.gasket.h],
    volume: (offsetArea(bl, bw, br, b) - offsetArea(bl, bw, br, a)) * rise, squeeze, share: 100 * squeeze / d.gasket.h, proud };
}

/** Read one boxlid from a file (untrusted); `c` is part.js's reader context. Throws Error with a plain message. */
export function readBoxlid(f, g, c, goodName, nameFeatures) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  need(BOXLID_MODES.includes(f.mode), 'boxlid.file.bad.mode');
  need(BOXLID_STYLES.includes(f.style), 'boxlid.file.bad.style');
  need(Array.isArray(f.at) && f.at.length === 2 && f.at.every((v) => num(v, -1e9, 1e9)), 'boxlid.file.bad.at');
  need(f.angle === undefined || num(f.angle, -3600, 3600), 'boxlid.file.bad.at');
  const plane = (() => { try { return c.readPlane(f.plane, c.ids, c.types); } catch (e) { throw new Error(t('boxlid.file.bad.plane', { name: g.name, problem: String(e.message).replace(/\.$/, '') })); } })();
  for (const k of ['length', 'width', 'height', 'wall', 'floor']) need(num(f[k], 1e-6, 1e6), 'boxlid.file.bad.size');
  need(num(f.radius, 0, 1e6) && num(f.thick, 1e-6, 1e5) && num(f.depth, 1e-6, 1e5) && num(f.clearance, 0, 100) && num(f.gap, 0, 1e6), 'boxlid.file.bad.size');
  need(Array.isArray(f.faces) && f.faces.length <= 1 && f.faces.every((r) => r && goodName(r.name) && nameFeatures(r.name).every((x) => c.ids.has(x))), 'boxlid.file.bad.rim');
  need(f.mode !== 'opening' || f.faces.length === 1, 'boxlid.file.bad.rim');
  // 0.14 MW.462: the screw-in style's fields (only a screw style carries them)
  const sx = {};
  if (f.style === 'screw') {
    for (const k of SCREW_KEYS) if (f[k] !== undefined) sx[k] = f[k];
    need(screwFieldsOk(sx), 'boxlid.file.bad.screw');
  } else need(SCREW_KEYS.every((k) => f[k] === undefined || (f.style === 'screwcap' && SCREWCAP_KEYS.includes(k)) || (f.style === 'bayonet' && BAYONET_KEYS.includes(k))), 'boxlid.file.bad.screw');
  for (const k of SCREW_KEYS) delete g[k];
  Object.assign(g, sx);
  // 0.15: the screw-on and bayonet caps and their tether
  const cp = {};
  const capKeys = CAP_STYLES.includes(f.style) ? [...(f.style === 'screwcap' ? SCREWCAP_KEYS : BAYONET_KEYS), ...(f.tether ? ['tether', ...TETHER_KEYS] : [])] : [];
  for (const k of capKeys) if (f[k] !== undefined) cp[k] = f[k];
  need(CAP_ALL_KEYS.every((k) => f[k] === undefined || capKeys.includes(k)), 'boxlid.file.bad.cap');
  need((cp.tether === undefined || cp.tether === true) && (cp.lugs === undefined || CAP_LUGS.includes(cp.lugs)) && (cp.grip === undefined || BOXLID_GRIPS.includes(cp.grip))
    && (cp.flats === undefined || (Number.isInteger(cp.flats) && cp.flats >= 3 && cp.flats <= 24))
    && notchFieldsOk(cp)
    && ['pitch', 'threadDepth', 'turns', 'lugW', 'lugH', 'lugD', 'tetherW', 'tetherT'].every((k) => cp[k] === undefined || num(cp[k], 1e-6, 1e5))
    && (cp.tetherLen === undefined || num(cp.tetherLen, 0, 1e5)), 'boxlid.file.bad.cap');
  for (const k of CAP_ALL_KEYS) delete g[k];
  Object.assign(g, cp);
  // 0.15 MW.644: the snap, slide and seal fields (only their own style, or a ticked seal, carries them)
  const cl = {};
  const carried = [...(f.style === 'snap' ? SNAP_KEYS : []), ...(f.style === 'slide' ? SLIDE_KEYS : []), ...(f.style === 'slideover' ? SLIDEOVER_KEYS : []), ...(f.seal ? ['seal', ...(f.sealKind === 'ring' ? ['sealKind', ...RING_KEYS] : CORD_KEYS)] : []),
    ...(f.latch ? ['latch', ...LATCH_KEYS] : []), ...(f.stack ? ['stack', ...STACK_KEYS] : [])];   // MW.740
  for (const k of carried) if (f[k] !== undefined) cl[k] = f[k];
  need(closureFieldsOk(cl) && (f.seal === undefined || (f.seal === true && SEAL_STYLES.includes(f.style))), 'boxlid.file.bad.closure');
  need([...SNAP_KEYS, ...SLIDE_KEYS, ...SEAL_KEYS, ...LATCH_KEYS, ...STACK_KEYS].every((k) => f[k] === undefined || carried.includes(k)), 'boxlid.file.bad.closure');
  need((f.latch === undefined || f.latch === true) && (f.stack === undefined || f.stack === true), 'boxlid.file.bad.closure');
  for (const k of ['seal', 'latch', 'stack', ...SNAP_KEYS, ...SLIDE_KEYS, ...SEAL_KEYS, ...LATCH_KEYS, ...STACK_KEYS]) delete g[k];
  Object.assign(g, cl);
  // 0.16 MW.908: compartments and their lids (typed sizes only; a key left out is at its start value)
  const ce = {};
  for (const k of CELL_KEYS) if (f[k] !== undefined) ce[k] = f[k];
  const whole = (v, lo) => v === undefined || (Number.isInteger(v) && v >= lo && v <= CELLS_MAX);
  need(f.mode === 'sizes' || !Object.keys(ce).length, 'boxlid.file.bad.cells');
  need(whole(ce.cellsL, 1) && whole(ce.cellsW, 1) && whole(ce.lidGroup, 2) && (ce.divider === undefined || num(ce.divider, LEAST_DIVIDER, 1e5))
    && (ce.lids === undefined || BOXLID_LIDS.includes(ce.lids)) && (ce.lidGroup === undefined || ce.lids === 'group')
    && (ce.lids !== 'group' || (ce.lidGroup ?? 2) <= (ce.cellsL ?? 1)), 'boxlid.file.bad.cells');
  need(ce.doorGap === undefined || (ce.lids === 'doors' && num(ce.doorGap, DOOR_GAP_MIN, DOOR_GAP_MAX)), 'boxlid.file.bad.cells');   // 0.16 MW.1606
  for (const k of CELL_KEYS) delete g[k];
  Object.assign(g, ce);
  // 0.16 MW.1102: what separate lids carry (only with separate lids; a key left out is at its start value)
  const lx = {};
  for (const k of LID_KEYS) if (f[k] !== undefined) lx[k] = f[k];
  need(lidFieldsOk(lx) && (!Object.keys(lx).length || (f.mode === 'sizes' && (ce.lids ?? 'one') !== 'one')), 'boxlid.file.bad.lids');
  need(!['magnetD', 'magnetT', 'magnetFit', 'magnetShape', 'magnetTurn'].some((k) => lx[k] !== undefined) || lx.lidMagnet, 'boxlid.file.bad.lids');
  need(!['labelL', 'labelW', 'labelDepth'].some((k) => lx[k] !== undefined) || lx.lidLabel, 'boxlid.file.bad.lids');
  for (const k of LID_KEYS) delete g[k];
  Object.assign(g, lx);
  // 0.13 MW.94: screw posts and board mounts; a file from before them has none (a reader that does not know them ignores them)
  const dflt = BOXLID_DEFAULTS.boxlid();
  const px = {};
  for (const k of ['posts', 'postD', 'postScrew', 'postHole', 'postHoleD', 'postDepth', 'lidHole', 'mountH', 'mountD', 'mountHole', 'mountHoleD', 'mountDepth']) px[k] = f[k] === undefined ? dflt[k] : f[k];
  need(BOXLID_POSTS.includes(px.posts) && BOXLID_POST_HOLES.includes(px.postHole) && BOXLID_LID_HOLES.includes(px.lidHole) && BOXLID_POST_HOLES.includes(px.mountHole) && typeof px.postScrew === 'string' && !!SCREWS[px.postScrew], 'boxlid.file.bad.posts');
  need(['postD', 'postHoleD', 'postDepth', 'mountH', 'mountD', 'mountHoleD', 'mountDepth'].every((k) => num(px[k], 1e-6, 1e5)), 'boxlid.file.bad.posts');
  const mounts = f.mounts === undefined ? [] : f.mounts;
  need(Array.isArray(mounts) && mounts.length <= 6 && mounts.every((q) => Array.isArray(q) && q.length === 2 && q.every((v) => num(v, -1e9, 1e9))), 'boxlid.file.bad.posts');
  Object.assign(g, px, { mounts: mounts.map((q) => [...q]) });
  Object.assign(g, {
    mode: f.mode, style: f.style, plane, at: [...f.at], angle: f.angle ?? 0, length: f.length, width: f.width, height: f.height, wall: f.wall, floor: f.floor,
    radius: f.radius, thick: f.thick, depth: f.depth, clearance: f.clearance, gap: f.gap,
    faces: f.faces.map((r) => ({ name: r.name, ...(Array.isArray(r.at) && r.at.length === 3 && r.at.every((v) => num(v, -1e9, 1e9)) ? { at: [...r.at] } : {}) })),
  });
}

/** Feature ids a boxlid depends on: the face its plane sits on, and the rim it was made from. (`faces` is read by part.js's dependsOn.) */
export function boxlidDeps(f, nameFeatures) {
  if (f.type !== 'boxlid' || !f.plane) return [];
  const d = new Set();
  if (f.plane.kind === 'face') { d.add(f.plane.feature); if (f.plane.name) nameFeatures(f.plane.name).forEach((x) => d.add(x)); }
  return [...d];
}

export const usesBoxlid = (part) => part.features.some((f) => f.type === 'boxlid');
/** 0.14 MW.462: a screw-in lid (an older PartCraft would refuse the style as damaged, so the file says its version). */
/** 0.15: a screw-on or bayonet cap (an older PartCraft would refuse the style as damaged, so the file says its version). */
export const usesBoxCap = (part) => part.features.some((f) => f.type === 'boxlid' && CAP_STYLES.includes(f.style));
export const usesBoxScrew = (part) => part.features.some((f) => f.type === 'boxlid' && f.style === 'screw');
/** 0.15 MW.644: a snap-on or sliding lid or a seal groove (an older PartCraft would refuse the style or drop the groove). */
export const usesBoxClosure = (part) => part.features.some((f) => f.type === 'boxlid' && (f.style === 'snap' || f.style === 'slide' || !!f.seal));
/** 0.16 MW.1696: a click at each divider (an older PartCraft would leave the key out without a word, so the file says a newer version). */
export const usesBoxClickEach = (part) => part.features.some((f) => f.type === 'boxlid' && f.style === 'slide' && f.clickEach === true);
/** 0.16 MW.1569: a printed seal ring (an older PartCraft would cut the cord's groove and make no ring, so the file says a newer version). */
export const usesPrintedRing = (part) => part.features.some((f) => f.type === 'boxlid' && isGasket(f));
/** 0.16 MW.1018: a lid that slides on over the box: an older PartCraft does not know the style, so the file says a newer version. */
export const usesSlideOver = (part) => part.features.some((f) => f.type === 'boxlid' && f.style === 'slideover');
/** 0.15 MW.740: latches or a stacking rim (an older PartCraft would drop them, so the file says its version). */
export const usesBoxLatch = (part) => part.features.some((f) => f.type === 'boxlid' && (!!f.latch || !!f.stack));
/** 0.16 MW.1102: a cap, latch, magnets, label or hinge on separate lids (an older PartCraft would drop them or refuse the cap, so the file says its version). */
export const usesHexLidPockets = (part) => part.features.some((f) => f.type === 'boxlid' && usesHexLidMagnets(f));   // 0.16 MW.1552
export const usesBoxLidExtras = (part) => part.features.some((f) => f.type === 'boxlid' && usesLidExtras(f));
/** 0.16 MW.1606: two doors (an older PartCraft refuses the value as damaged, so the file says its version). */
export const usesBoxDoors = (part) => part.features.some((f) => f.type === 'boxlid' && f.lids === 'doors');
/** 0.16 MW.908: compartments or separate lids (an older PartCraft would drop them and build one open box with one lid). */
export const usesBoxCompartments = (part) => part.features.some((f) => f.type === 'boxlid' && CELL_KEYS.some((k) => f[k] !== undefined));
/** The screw fields with their starting values filled in. */
export const screwOf = (f) => ({ ...SCREW_DEFAULTS, ...Object.fromEntries(SCREW_KEYS.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) });
