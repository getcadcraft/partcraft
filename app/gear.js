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
 *          face coupling (kind 'face', 0.13 MW.39): teeth (6 to 360), outer / inner (diameters of the tooth ring), tooth (° included angle of the V), crest / rootflat (flat widths
 *          at the outer diameter), base (thickness under the teeth), clearance (each flank drawn back by it), bore, mating (true: the second disc, flats swapped, half a pitch on),
 *          rim (mm: a ring gear's wall outside its roots, a rack's body under its roots), mate (teeth of a gear to mesh with: only for the read-out) }
 * External gears and racks rise from the plane by `width` (a Cut goes into the part). The gear's tooth 0 is on the plane's first axis.
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const GEAR_KINDS = ['spur', 'helical', 'herringbone', 'ring', 'rack', 'face'];
export const GEAR_OPS = ['add', 'cut', 'intersect', 'new'];
export const GEAR_HANDS = ['right', 'left'];
export const GEAR_LABELS = { get gear() { return t('model.feature.gear'); } };
export const GEAR_BASE = { gear: 'Gear' };
export const GEAR_ICONS = { gear: 'gear' };
const KIND_FIELDS = {
  spur: ['module', 'teeth', 'pressure', 'width', 'bore', 'backlash'],
  helical: ['module', 'teeth', 'pressure', 'width', 'bore', 'backlash', 'helix', 'hand'],
  herringbone: ['module', 'teeth', 'pressure', 'width', 'bore', 'backlash', 'helix'],
  ring: ['module', 'teeth', 'pressure', 'width', 'rim', 'backlash'],
  rack: ['module', 'teeth', 'pressure', 'width', 'rim', 'backlash'],
  face: ['teeth', 'outer', 'inner', 'tooth', 'crest', 'rootflat', 'base', 'clearance', 'bore'],   // 0.13 MW.39: the involute fields are hidden
};
/** The fields Properties lists for a kind. */
export const gearFields = (kind) => KIND_FIELDS[kind] || KIND_FIELDS.spur;

export const GEAR_DEFAULTS = {
  gear: (kind = 'spur') => {
    const k = GEAR_KINDS.includes(kind) ? kind : 'spur';
    return {
      kind: k, plane: { kind: 'base', name: 'top' }, at: [0, 0], angle: 0, op: 'add', reverse: false,
      module: 2, teeth: k === 'ring' ? 60 : k === 'rack' ? 10 : k === 'face' ? 24 : 20, pressure: 20, width: 10, bore: k === 'ring' || k === 'rack' ? 0 : k === 'face' ? 6 : 8, backlash: 0,
      helix: 15, hand: 'right', rim: k === 'rack' ? 6 : 5, mate: 0,
      outer: 40, inner: 20, tooth: 60, crest: 0, rootflat: 0, base: 4, clearance: 0, mating: false,
    };
  },
};

const label = (key) => ({ get label() { return t('gear.field.' + key); } });
const on = (...ks) => (f) => ks.includes(f.kind);
registerParamField('gear', 'module', { ...label('module'), kind: 'length', min: 1e-3, max: 1e3 });
registerParamField('gear', 'teeth', { ...label('teeth'), kind: 'count', min: 3, max: 2000 });
registerParamField('gear', 'pressure', { ...label('pressure'), kind: 'angle', min: 5, max: 35 });
registerParamField('gear', 'width', { ...label('width'), kind: 'length', min: 1e-6, max: 1e6 });
registerParamField('gear', 'bore', { ...label('bore'), kind: 'length', min: 0, max: 1e6, when: on('spur', 'helical', 'herringbone', 'face') });
registerParamField('gear', 'backlash', { ...label('backlash'), kind: 'length', min: 0, max: 500 });
registerParamField('gear', 'helix', { ...label('helix'), kind: 'angle', min: 0.5, max: 45, when: on('helical', 'herringbone') });
registerParamField('gear', 'rim', { ...label('rim'), kind: 'length', min: 1e-3, max: 1e6, when: on('ring', 'rack') });
// 0.13 MW.39: the face coupling
registerParamField('gear', 'outer', { ...label('outer'), kind: 'length', min: 1e-3, max: 1e5, when: on('face') });
registerParamField('gear', 'inner', { ...label('inner'), kind: 'length', min: 1e-3, max: 1e5, when: on('face') });
registerParamField('gear', 'tooth', { ...label('tooth'), kind: 'angle', min: 40, max: 120, when: on('face') });
registerParamField('gear', 'crest', { ...label('crest'), kind: 'length', min: 0, max: 1e5, when: on('face') });
registerParamField('gear', 'rootflat', { ...label('rootflat'), kind: 'length', min: 0, max: 1e5, when: on('face') });
registerParamField('gear', 'base', { ...label('base'), kind: 'length', min: 1e-6, max: 1e5, when: on('face') });
registerParamField('gear', 'clearance', { ...label('clearance'), kind: 'length', min: 0, max: 1e5, when: on('face') });
registerParamField('gear', 'mate', { get label() { return t('gear.ui.mate'); }, kind: 'count', min: 0, max: 2000 });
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
  need(f.helix === undefined || num(f.helix, 0.5, 45), 'gear.file.bad.helix');
  need(f.hand === undefined || GEAR_HANDS.includes(f.hand), 'gear.file.bad.hand');
  const fnum = (k, lo, hi, dflt) => f[k] === undefined ? dflt : (num(f[k], lo, hi) ? f[k] : null);
  if (f.kind === 'face') {
    need(Number.isInteger(f.teeth) && f.teeth >= 6 && f.teeth <= 360, 'gear.file.bad.face');
    need([['outer', 1e-3, 1e5], ['inner', 1e-3, 1e5], ['tooth', 40, 120], ['crest', 0, 1e5], ['rootflat', 0, 1e5], ['base', 1e-6, 1e5], ['clearance', 0, 1e5]].every(([k, lo, hi]) => f[k] === undefined || num(f[k], lo, hi)), 'gear.file.bad.face');
    need(f.mating === undefined || typeof f.mating === 'boolean', 'gear.file.bad.face');
  }
  need(f.mate === undefined || (Number.isInteger(f.mate) && f.mate >= 0 && f.mate <= 2000), 'gear.file.bad.size');
  Object.assign(g, {
    kind: f.kind, plane, at: [...f.at], angle: f.angle ?? 0, op: f.op, reverse: f.reverse === true, module: f.module, teeth: f.teeth, pressure: f.pressure,
    width: f.width, bore: f.bore ?? 0, backlash: f.backlash ?? 0, helix: f.helix ?? 15, hand: f.hand ?? 'right', rim: f.rim ?? 5, mate: f.mate ?? 0,
    outer: fnum('outer', 1e-3, 1e5, 40) ?? 40, inner: fnum('inner', 1e-3, 1e5, 20) ?? 20, tooth: fnum('tooth', 40, 120, 60) ?? 60, crest: fnum('crest', 0, 1e5, 0) ?? 0,
    rootflat: fnum('rootflat', 0, 1e5, 0) ?? 0, base: fnum('base', 1e-6, 1e5, 4) ?? 4, clearance: fnum('clearance', 0, 1e5, 0) ?? 0, mating: f.mating === true,
  });
}

/** Feature ids a gear depends on: the face it stands on. */
export function gearDeps(f, nameFeatures) {
  if (f.type !== 'gear' || !f.plane) return [];
  const d = new Set();
  if (f.plane.kind === 'face') { d.add(f.plane.feature); if (f.plane.name) nameFeatures(f.plane.name).forEach((x) => d.add(x)); }
  return [...d];
}

export const usesGear = (part) => part.features.some((f) => f.type === 'gear');
