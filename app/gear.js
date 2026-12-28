/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * gear.js — 0.13 MW.18: the Gear feature's data (DOM-free). The tooth maths is gear-math.js, the solid gear-mesh.js.
 *
 *   gear { kind: 'spur'|'helical'|'herringbone'|'ring'|'rack', plane: PlaneRef, at: [u, v] (the gear's centre on that plane; a rack's pitch-line
 *          middle), angle (° about the plane's normal), op: 'add'|'cut'|'intersect'|'new', reverse,
 *          module (mm, measured in the plane of rotation), teeth (a rack: the number of teeth), pressure (° in that plane), width (face width),
 *          bore (external gears; 0 = none), backlash (mm: the tooth is that much thinner on the pitch circle; a ring gear's space that much wider),
 *          helix (° helical and herringbone), hand 'right'|'left' (helical; herringbone is one of each),
 *          0.14 MW.461: boreShape 'round'|'d'|'dd', flat (D: flat to the far side of the shaft; double D: across the flats), boreClear (mm per side; round ignores it);
 *          written only when boreShape is not round (file version 40),
 *          0.16 MW.1219: boreTurn (degrees, -360 to 360, counter-clockwise; absent = 0): the hole alone turned about the axis, the teeth stay; written only when not 0 and the shape is not round
 *          (file version 159: an older PartCraft would drop the turn),
 *          0.16 MW.1116: boreShape 'spline' + splines (4 to 60) and splineRoot (mm, the shaft's diameter at the groove bottoms); the same file version,
 *          0.14 MW.356 (file version 52, written only when set): form 'involute'|'cycloidal' + roll (mm, the rolling circle's diameter; 0 = 6 modules) on spur, helical, herringbone and rack;
 *          kind 'bevel' (mate = the mate's teeth, shaft = shaft angle °, width = face width along the cone), 'crown' (mate = the pinion's teeth, base = thickness under the teeth),
 *          'worm' (starts 1 to 4, wormDia = pitch diameter, mate = the wheel's teeth, hand) and 'wheel' (teeth, starts, wormDia, hand, throat = rim hollow radius, 0 = none);
 *          pair (true) on spur, helical, bevel, worm, wheel: the second body is made too, backlash shared half each,
 *          face coupling (kind 'face', 0.13 MW.39): teeth (6 to 360), outer / inner (diameters of the tooth ring), tooth (° included angle of the V), crest / rootflat (flat widths
 *          at the outer diameter), base (thickness under the teeth), clearance (each flank drawn back by it), bore, mating (true: the second disc, flats swapped, half a pitch on),
 *          kind 'ratchet' (MW.903: outer, teeth 3 to 200, depth, rake °, tipLand, rootR, hand = which way it is HELD: 'right' clockwise),
 *          0.16 MW.1516 (file version 211): kind 'hypoid' (teeth = the pinion's, mate = the wheel's, module at the wheel's outer pitch circle, width = the wheel's face, offset mm,
 *          spiral = the wheel's mean spiral angle °, hand = the pinion's, below (the offset below centre), pressure, backlash, bore = the pinion's, bore2 = the wheel's,
 *          member 'both'|'pinion'|'wheel'). Built by gear-hypoid.js,
          rim (mm: a ring gear's wall outside its roots, a rack's body under its roots), mate (teeth of a gear to mesh with: only for the read-out) }
 * External gears and racks rise from the plane by `width` (a Cut goes into the part). The gear's tooth 0 is on the plane's first axis.
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';
import { BORE_SHAPES, RATCHET_DEFAULTS, RATCHET_MAX_TEETH } from './gear-math.js';
import { pulleyTurned } from './pulley.js';   // 0.16 MW.1219

export const GEAR_KINDS = ['spur', 'helical', 'herringbone', 'ring', 'rack', 'face', 'bevel', 'crown', 'worm', 'wheel', 'ratchet', 'hypoid'];   // 0.14 MW.356: bevel to wheel; MW.903: ratchet; 0.16 MW.1516: hypoid
export const HYPOID_MEMBERS = ['both', 'pinion', 'wheel'];
export const GEAR_OPS = ['add', 'cut', 'intersect', 'new'];
export const GEAR_HANDS = ['right', 'left'];
export const GEAR_LABELS = { get gear() { return t('model.feature.gear'); } };
export const GEAR_BASE = { gear: 'Gear' };
export const GEAR_ICONS = { gear: 'gear' };
const KIND_FIELDS = {
  spur: ['module', 'teeth', 'pressure', 'width', 'bore', 'boreShape', 'flat', 'boreClear', 'boreTurn', 'splines', 'splineRoot', 'backlash', 'form', 'roll'],
  helical: ['module', 'teeth', 'pressure', 'width', 'bore', 'boreShape', 'flat', 'boreClear', 'boreTurn', 'splines', 'splineRoot', 'backlash', 'helix', 'hand', 'form', 'roll'],
  herringbone: ['module', 'teeth', 'pressure', 'width', 'bore', 'boreShape', 'flat', 'boreClear', 'boreTurn', 'splines', 'splineRoot', 'backlash', 'helix', 'form', 'roll'],
  ring: ['module', 'teeth', 'pressure', 'width', 'rim', 'backlash'],
  rack: ['module', 'teeth', 'pressure', 'width', 'rim', 'backlash', 'form', 'roll'],
  face: ['teeth', 'outer', 'inner', 'tooth', 'crest', 'rootflat', 'base', 'clearance', 'bore', 'boreShape', 'flat', 'boreClear', 'boreTurn', 'splines', 'splineRoot'],   // 0.13 MW.39: the involute fields are hidden
  bevel: ['module', 'teeth', 'pressure', 'width', 'shaft', 'bore', 'boreShape', 'flat', 'boreClear', 'boreTurn', 'splines', 'splineRoot', 'backlash'],   // 0.14 MW.356 (the mate's teeth is its own row)
  crown: ['module', 'teeth', 'pressure', 'width', 'base', 'bore', 'boreShape', 'flat', 'boreClear', 'boreTurn', 'splines', 'splineRoot', 'backlash'],
  worm: ['module', 'starts', 'wormDia', 'pressure', 'width', 'bore', 'boreShape', 'flat', 'boreClear', 'boreTurn', 'splines', 'splineRoot', 'backlash', 'hand'],
  wheel: ['module', 'teeth', 'starts', 'wormDia', 'pressure', 'width', 'bore', 'boreShape', 'flat', 'boreClear', 'boreTurn', 'splines', 'splineRoot', 'backlash', 'hand', 'throat'],
  ratchet: ['outer', 'teeth', 'depth', 'rake', 'tipLand', 'rootR', 'hand', 'width', 'bore', 'boreShape', 'flat', 'boreClear', 'boreTurn', 'splines', 'splineRoot'],   // MW.903: no module, no pressure angle
  hypoid: ['module', 'teeth', 'pressure', 'width', 'offset', 'spiral', 'hand', 'bore', 'bore2', 'backlash'],   // 0.16 MW.1516 (round bores only)
};
/** 0.14 MW.356: the kinds with a tooth-form choice, and the ones with a Pair tick. */
export const FORM_KINDS = ['spur', 'helical', 'herringbone', 'rack'];
export const PAIR_KINDS = ['spur', 'helical', 'bevel', 'worm', 'wheel'];
/** The fields Properties lists for a kind. */
export const gearFields = (kind) => KIND_FIELDS[kind] || KIND_FIELDS.spur;
/** 0.14 MW.461: the fields Properties shows for a gear: the bore's shape, flat and clearance only while there is a bore (the flat only for a D / double D). */
export const gearFieldsShown = (f) => gearFields(f.kind).filter((k) => {
  if (k === 'roll') return f.form === 'cycloidal';
  if (k === 'boreShape') return (f.bore || 0) > 0;
  if (k === 'flat') return (f.bore || 0) > 0 && f.boreShape && f.boreShape !== 'round' && f.boreShape !== 'spline';
  if (k === 'boreClear' || k === 'boreTurn') return (f.bore || 0) > 0 && f.boreShape && f.boreShape !== 'round';   // 0.16 MW.1219: the turn with the other bore boxes
  if (k === 'splines' || k === 'splineRoot') return (f.bore || 0) > 0 && f.boreShape === 'spline';   // 0.16 MW.1116
  return true;
});
/** "Usual shafts": [shape, bore, flat] (mm). Data only: check them against the motor's data sheet. */
export const USUAL_SHAFTS = [['d', 5, 4.5], ['round', 6.35, 0], ['d', 6.35, 5.85], ['round', 8, 0], ['d', 8, 7], ['d', 3, 2.5], ['d', 4, 3.5]];
export { BORE_SHAPES } from './gear-math.js';

const HYPOID_DEFAULTS = { teeth: 11, mate: 41, module: 4, width: 22, offset: 20, spiral: 30, hand: 'left', below: true, pressure: 20, backlash: 0.1, bore: 10, bore2: 30, member: 'both' };

export const GEAR_DEFAULTS = {
  gear: (kind = 'spur') => {
    const k = GEAR_KINDS.includes(kind) ? kind : 'spur';
    const mateOf = { bevel: 40, crown: 12, worm: 30 };   // 0.14 MW.356
    return {
      kind: k, plane: { kind: 'base', name: 'top' }, at: [0, 0], angle: 0, op: 'add', reverse: false,
      module: 2, teeth: k === 'ring' ? 60 : k === 'rack' ? 10 : k === 'face' ? 24 : k === 'crown' ? 40 : k === 'wheel' ? 30 : 20, pressure: 20, width: k === 'worm' ? 30 : 10, bore: k === 'ring' || k === 'rack' ? 0 : k === 'face' ? 6 : 8, backlash: 0,
      helix: 15, hand: 'right', rim: k === 'rack' ? 6 : 5, mate: mateOf[k] || 0,
      ...(k === 'bevel' ? { shaft: 90 } : k === 'crown' ? { base: 4 } : k === 'worm' || k === 'wheel' ? { starts: 1, wormDia: 20, ...(k === 'wheel' ? { throat: 0 } : {}) } : {}),
      ...(k === 'ratchet' ? { teeth: 16, width: 8, bore: 6, ...RATCHET_DEFAULTS } : {}),
      ...(k === 'hypoid' ? { ...HYPOID_DEFAULTS } : {}),
      outer: 40, inner: 20, tooth: 60, crest: 0, rootflat: 0, base: 4, clearance: 0, mating: false,
      boreShape: 'round', flat: 7, boreClear: 0, splines: 25, splineRoot: +(0.9 * (k === 'ring' || k === 'rack' ? 0 : k === 'face' ? 6 : 8)).toFixed(4),   // 0.16 MW.1116: splines and splineRoot likewise; 0.14 MW.461 (written to a file only when the shape is not round)
    };
  },
};

const label = (key) => ({ get label() { return t('gear.field.' + key); } });
const on = (...ks) => (f) => ks.includes(f.kind);
const toothed = (f) => f.kind !== 'ratchet';   // MW.903: a ratchet wheel has no module, pressure angle, backlash or mate
registerParamField('gear', 'module', { ...label('module'), kind: 'length', min: 1e-3, max: 1e3, when: toothed });
registerParamField('gear', 'teeth', { ...label('teeth'), kind: 'count', min: 3, max: 2000 });
registerParamField('gear', 'pressure', { ...label('pressure'), kind: 'angle', min: 5, max: 35, when: toothed });
registerParamField('gear', 'width', { ...label('width'), kind: 'length', min: 1e-6, max: 1e6 });
registerParamField('gear', 'bore', { ...label('bore'), kind: 'length', min: 0, max: 1e6, when: on('spur', 'helical', 'herringbone', 'face', 'bevel', 'crown', 'worm', 'wheel', 'ratchet', 'hypoid') });
registerParamField('gear', 'bore2', { ...label('bore2'), kind: 'length', min: 0, max: 1e6, when: on('hypoid') });
registerParamField('gear', 'offset', { ...label('offset'), kind: 'length', min: 0, max: 1e5, when: on('hypoid') });
registerParamField('gear', 'spiral', { ...label('spiral'), kind: 'angle', min: 0, max: 45, when: on('hypoid') });
registerParamField('gear', 'flat', { ...label('flat'), kind: 'length', min: 1e-6, max: 1e6, when: (f) => on('spur', 'helical', 'herringbone', 'face', 'bevel', 'crown', 'worm', 'wheel', 'ratchet')(f) && (f.bore || 0) > 0 && !!f.boreShape && f.boreShape !== 'round' });
registerParamField('gear', 'boreClear', { get label() { return t('gear.field.bore_clear'); }, kind: 'length', min: 0, max: 5, when: (f) => on('spur', 'helical', 'herringbone', 'face', 'bevel', 'crown', 'worm', 'wheel', 'ratchet')(f) && (f.bore || 0) > 0 && !!f.boreShape && f.boreShape !== 'round' });
registerParamField('gear', 'boreTurn', { get label() { return t('gear.field.bore_turn'); }, kind: 'angle', min: -360, max: 360, when: (f) => on('spur', 'helical', 'herringbone', 'face', 'bevel', 'crown', 'worm', 'wheel', 'ratchet')(f) && (f.bore || 0) > 0 && !!f.boreShape && f.boreShape !== 'round' });   // 0.16 MW.1219
registerParamField('gear', 'splines', { get label() { return t('gear.field.splines'); }, kind: 'count', min: 4, max: 60, when: (f) => on('spur', 'helical', 'herringbone', 'face', 'bevel', 'crown', 'worm', 'wheel', 'ratchet')(f) && (f.bore || 0) > 0 && f.boreShape === 'spline' });
registerParamField('gear', 'splineRoot', { get label() { return t('gear.field.spline_root'); }, kind: 'length', min: 1e-6, max: 1e6, when: (f) => on('spur', 'helical', 'herringbone', 'face', 'bevel', 'crown', 'worm', 'wheel', 'ratchet')(f) && (f.bore || 0) > 0 && f.boreShape === 'spline' });
registerParamField('gear', 'backlash', { ...label('backlash'), kind: 'length', min: 0, max: 500, when: toothed });
registerParamField('gear', 'helix', { ...label('helix'), kind: 'angle', min: 0.5, max: 45, when: on('helical', 'herringbone') });
registerParamField('gear', 'rim', { ...label('rim'), kind: 'length', min: 1e-3, max: 1e6, when: on('ring', 'rack') });
// 0.13 MW.39: the face coupling
registerParamField('gear', 'outer', { ...label('outer'), kind: 'length', min: 1e-3, max: 1e5, when: on('face', 'ratchet') });
registerParamField('gear', 'inner', { ...label('inner'), kind: 'length', min: 1e-3, max: 1e5, when: on('face') });
registerParamField('gear', 'tooth', { ...label('tooth'), kind: 'angle', min: 40, max: 120, when: on('face') });
registerParamField('gear', 'crest', { ...label('crest'), kind: 'length', min: 0, max: 1e5, when: on('face') });
registerParamField('gear', 'rootflat', { ...label('rootflat'), kind: 'length', min: 0, max: 1e5, when: on('face') });
registerParamField('gear', 'base', { ...label('base'), kind: 'length', min: 1e-6, max: 1e5, when: on('face', 'crown') });
registerParamField('gear', 'clearance', { ...label('clearance'), kind: 'length', min: 0, max: 1e5, when: on('face') });
registerParamField('gear', 'mate', { get label() { return t('gear.ui.mate'); }, kind: 'count', min: 0, max: 2000, when: toothed });
// 0.14 MW.356
registerParamField('gear', 'shaft', { ...label('shaft'), kind: 'angle', min: 20, max: 160, when: on('bevel') });
registerParamField('gear', 'starts', { ...label('starts'), kind: 'count', min: 1, max: 4, when: on('worm', 'wheel') });
registerParamField('gear', 'wormDia', { ...label('worm_dia'), kind: 'length', min: 1e-3, max: 1e6, when: on('worm', 'wheel') });
registerParamField('gear', 'throat', { ...label('throat'), kind: 'length', min: 0, max: 1e6, when: on('wheel') });
registerParamField('gear', 'roll', { ...label('roll'), kind: 'length', min: 0, max: 1e6, when: (f) => f.form === 'cycloidal' && FORM_KINDS.includes(f.kind) });
// MW.903: the ratchet wheel
registerParamField('gear', 'depth', { get label() { return t('gear.field.depth'); }, kind: 'length', min: 1e-6, max: 1e5, when: on('ratchet') });
registerParamField('gear', 'rake', { ...label('rake'), kind: 'angle', min: -10, max: 30, when: on('ratchet') });
registerParamField('gear', 'tipLand', { get label() { return t('gear.field.tip_land'); }, kind: 'length', min: 0, max: 1e4, when: on('ratchet') });
registerParamField('gear', 'rootR', { get label() { return t('gear.field.root_r'); }, kind: 'length', min: 0, max: 1e4, when: on('ratchet') });
registerParamField('gear', 'angle', { ...label('angle'), kind: 'angle', min: -3600, max: 3600 });

/** Read one gear from a file (untrusted); `c` is part.js's reader context. Throws Error with a plain message. */
export function readGear(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  need(GEAR_KINDS.includes(f.kind), 'gear.file.bad.kind');
  need(GEAR_OPS.includes(f.op), 'model.file.bad.the_operation');
  need(Array.isArray(f.at) && f.at.length === 2 && f.at.every((v) => num(v, -1e9, 1e9)), 'gear.file.bad.at');
  need(f.angle === undefined || num(f.angle, -3600, 3600), 'gear.file.bad.angle');
  const plane = (() => { try { return c.readPlane(f.plane, c.ids, c.types); } catch (e) { throw new Error(t('gear.file.bad.plane', { name: g.name, problem: String(e.message).replace(/\.$/, '') })); } })();
  need(num(f.module, 1e-3, 1e3) && Number.isInteger(f.teeth) && f.teeth >= 3 && f.teeth <= 2000, 'gear.file.bad.size');
  need(num(f.pressure, 5, 35) && num(f.width, 1e-6, 1e6), 'gear.file.bad.size');
  need(num(f.bore ?? 0, 0, 1e6) && num(f.backlash ?? 0, 0, 500) && num(f.rim ?? 1, 1e-3, 1e6), 'gear.file.bad.size');
  need(f.boreShape === undefined || BORE_SHAPES.includes(f.boreShape), 'gear.file.bad.bore');
  need(f.flat === undefined || num(f.flat, 1e-6, 1e6), 'gear.file.bad.bore');
  need(f.boreClear === undefined || num(f.boreClear, 0, 5), 'gear.file.bad.bore');
  need(f.splines === undefined || (Number.isInteger(f.splines) && f.splines >= 4 && f.splines <= 60), 'gear.file.bad.bore');
  need(f.splineRoot === undefined || num(f.splineRoot, 1e-6, 1e6), 'gear.file.bad.bore');
  need(f.boreTurn === undefined || num(f.boreTurn, -360, 360), 'gear.file.bad.bore');   // 0.16 MW.1219
  need(f.helix === undefined || num(f.helix, 0.5, 45), 'gear.file.bad.helix');
  need(f.hand === undefined || GEAR_HANDS.includes(f.hand), 'gear.file.bad.hand');
  const fnum = (k, lo, hi, dflt) => f[k] === undefined ? dflt : (num(f[k], lo, hi) ? f[k] : null);
  if (f.kind === 'face') {
    need(Number.isInteger(f.teeth) && f.teeth >= 6 && f.teeth <= 360, 'gear.file.bad.face');
    need([['outer', 1e-3, 1e5], ['inner', 1e-3, 1e5], ['tooth', 40, 120], ['crest', 0, 1e5], ['rootflat', 0, 1e5], ['base', 1e-6, 1e5], ['clearance', 0, 1e5]].every(([k, lo, hi]) => f[k] === undefined || num(f[k], lo, hi)), 'gear.file.bad.face');
    need(f.mating === undefined || typeof f.mating === 'boolean', 'gear.file.bad.face');
  }
  if (f.kind === 'ratchet') {   // MW.903
    need(f.teeth <= RATCHET_MAX_TEETH && num(f.outer, 1e-3, 1e5), 'gear.file.bad.ratchet');
    need([['depth', 1e-6, 1e5], ['rake', -10, 30], ['tipLand', 0, 1e4], ['rootR', 0, 1e4]].every(([k, lo, hi]) => f[k] === undefined || num(f[k], lo, hi)), 'gear.file.bad.ratchet');
  }
  need(f.form === undefined || f.form === 'involute' || f.form === 'cycloidal', 'gear.file.bad.form');
  need(f.roll === undefined || num(f.roll, 0, 1e6), 'gear.file.bad.form');
  need(f.shaft === undefined || num(f.shaft, 20, 160), 'gear.file.bad.size');
  need(f.starts === undefined || (Number.isInteger(f.starts) && f.starts >= 1 && f.starts <= 4), 'gear.file.bad.size');
  need(f.wormDia === undefined || num(f.wormDia, 1e-3, 1e6), 'gear.file.bad.size');
  need(f.throat === undefined || num(f.throat, 0, 1e6), 'gear.file.bad.size');
  need(f.pair === undefined || typeof f.pair === 'boolean', 'gear.file.bad.pair');
  if (f.kind === 'hypoid') {   // 0.16 MW.1516
    need(num(f.offset, 0, 1e5) && num(f.spiral, 0, 45) && num(f.bore2 ?? 0, 0, 1e6) && (f.below === undefined || typeof f.below === 'boolean') && (f.member === undefined || HYPOID_MEMBERS.includes(f.member)), 'gear.file.bad.hypoid');
  }
  need(f.mate === undefined || (Number.isInteger(f.mate) && f.mate >= 0 && f.mate <= 2000), 'gear.file.bad.size');
  Object.assign(g, {
    kind: f.kind, plane, at: [...f.at], angle: f.angle ?? 0, op: f.op, reverse: f.reverse === true, module: f.module, teeth: f.teeth, pressure: f.pressure,
    width: f.width, bore: f.bore ?? 0, backlash: f.backlash ?? 0, helix: f.helix ?? 15, hand: f.hand ?? 'right', rim: f.rim ?? 5, mate: f.mate ?? 0,
    outer: fnum('outer', 1e-3, 1e5, 40) ?? 40, inner: fnum('inner', 1e-3, 1e5, 20) ?? 20, tooth: fnum('tooth', 40, 120, 60) ?? 60, crest: fnum('crest', 0, 1e5, 0) ?? 0,
    boreShape: f.boreShape ?? 'round', flat: f.flat ?? 7, boreClear: f.boreClear ?? 0,
    rootflat: fnum('rootflat', 0, 1e5, 0) ?? 0, base: fnum('base', 1e-6, 1e5, 4) ?? 4, clearance: fnum('clearance', 0, 1e5, 0) ?? 0, mating: f.mating === true,
  });
  // 0.14 MW.356: written only when set, so a part from before reads back the same
  if (f.boreShape === 'spline') { g.splines = f.splines ?? 25; g.splineRoot = f.splineRoot ?? +(0.9 * (f.bore ?? 0)).toFixed(4); }   // 0.16 MW.1116
  if (gearTurned({ ...f, type: 'gear' })) g.boreTurn = f.boreTurn;   // 0.16 MW.1219: only a turned D, double D or splined bore keeps it
  for (const k of ['form', 'roll', 'shaft', 'starts', 'wormDia', 'throat', 'depth', 'rake', 'tipLand', 'rootR']) if (f[k] !== undefined) g[k] = f[k];
  if (f.pair === true) g.pair = true;
  if (f.kind === 'hypoid') Object.assign(g, { offset: f.offset, spiral: f.spiral, bore2: f.bore2 ?? 0, below: f.below !== false, member: f.member ?? 'both' });
}

/** Feature ids a gear depends on: the face it stands on. */
export function gearDeps(f, nameFeatures) {
  if (f.type !== 'gear' || !f.plane) return [];
  const d = new Set();
  if (f.plane.kind === 'face') { d.add(f.plane.feature); if (f.plane.name) nameFeatures(f.plane.name).forEach((x) => d.add(x)); }
  return [...d];
}

/** 0.14 MW.461: a gear or face coupling with a D or double-D bore (file version 40: an older PartCraft would cut a round hole). */
export const usesGearBore = (part) => part.features.some((f) => f.type === 'gear' && f.boreShape && f.boreShape !== 'round' && (f.bore || 0) > 0);
/** 0.16 MW.1219: a gear whose shaft hole is turned (a round hole or no hole has no turn). */
export const gearTurned = (f) => f.type === 'gear' && Number.isFinite(f.boreTurn) && f.boreTurn !== 0 && !!f.boreShape && f.boreShape !== 'round' && (f.bore || 0) > 0 && f.kind !== 'ring' && f.kind !== 'rack';
/** 0.16 MW.1219: the features as a file keeps them: a turn that does nothing (round hole, bearing seat, 0) is not written. The same list when nothing is stray. */
export const dropBoreTurn = (list) => {
  const stray = (f) => 'boreTurn' in f && !gearTurned(f) && !pulleyTurned(f);
  return list.some(stray) ? list.map((f) => { if (!stray(f)) return f; const { boreTurn, ...g } = f; return g; }) : list;
};
export const usesGear = (part) => part.features.some((f) => f.type === 'gear');
/** 0.14 MW.356: a bevel, crown, worm or wheel gear, a cycloidal tooth form or a Pair (file version 52: an older PartCraft would refuse the kind, or build a spur gear's involute tooth and one body). */
export const usesGearMore = (part) => part.features.some((f) => f.type === 'gear' && (['bevel', 'crown', 'worm', 'wheel'].includes(f.kind) || f.form === 'cycloidal' || f.pair === true));
/** 0.16 MW.1516: a hypoid pair (file version 211: an older PartCraft does not know the kind). */
export const usesGearHypoid = (part) => part.features.some((f) => f.type === 'gear' && f.kind === 'hypoid');
/** MW.903: a ratchet wheel (file version 131: an older PartCraft does not know the kind). */
export const usesGearRatchet = (part) => part.features.some((f) => f.type === 'gear' && f.kind === 'ratchet');
