/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * scaleface.js — 0.14 MW.400: the Scale face feature's data and checks (DOM-free; Node tests read it too).
 *   scaleface { faces: [FaceRef] (exactly one: a flat face of the body so far; a list so that picking, renaming and dependencies work as for every face step), mode: 'uniform' | 'one',
 *               factor (> 0: the new size over the old, along the face), factor2 (> 0, mode 'one' only: across the direction, 1 = unchanged),
 *               dir: 'x' | 'y' | 'z' | [x, y, z] (mode 'one': the direction the factor works along; its part in the face's plane is used),
 *               about?: [x, y, z] (the fixed point; default the middle of the face, the centre of area of its outline) }
 * The points of the face move in its plane toward or away from the fixed point; the walls beside it share those points and follow.
 * Built by the mesh kernel (scaleface-mesh.js).
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const SCALEFACE_MODES = ['uniform', 'one'];
export const SCALEFACE_AXES = ['x', 'y', 'z'];
export const SCALEFACE_LABELS = { get scaleface() { return t('model.feature.scaleface'); } };
export const SCALEFACE_BASE = { scaleface: 'ScaleFace' };
export const SCALEFACE_DEFAULTS = { scaleface: () => ({ faces: [], mode: 'uniform', factor: 0.5, factor2: 1, dir: 'x' }) };
const label = (key) => ({ get label() { return t('scaleface.field.' + key); } });
registerParamField('scaleface', 'factor', { ...label('factor'), kind: 'number', min: 1e-6, max: 1e4 });
registerParamField('scaleface', 'factor2', { ...label('factor2'), kind: 'number', min: 1e-6, max: 1e4, when: (f) => f.mode === 'one' });

const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const vec3 = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9);

/** The one thing wrong with the numbers, as a language key, or null. */
export function scalefaceProblem(f) {
  if (!SCALEFACE_MODES.includes(f.mode)) return 'scaleface.err.mode';
  if (!fin(f.factor, 0, 1e4) || !(f.factor > 0)) return 'scaleface.err.factor';
  if (f.mode === 'one') {
    const f2 = f.factor2 ?? 1;
    if (!fin(f2, 0, 1e4) || !(f2 > 0)) return 'scaleface.err.factor';
    if (!(SCALEFACE_AXES.includes(f.dir) || (vec3(f.dir) && Math.hypot(...f.dir) > 0))) return 'scaleface.err.dir';
  }
  if (f.about !== undefined && f.about !== null && !vec3(f.about)) return 'scaleface.err.about';
  return null;
}

export function readScaleface(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length <= 1, 'model.file.bad.its_face_list');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || vec3(r.at), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  Object.assign(g, { mode: f.mode, factor: f.factor, factor2: f.factor2 ?? 1, dir: Array.isArray(f.dir) ? [...f.dir] : f.dir ?? 'x' });
  if (f.about) g.about = [...f.about]; else delete g.about;
  need(scalefaceProblem(g) === null, 'scaleface.file.bad.size');
}
export const usesScaleface = (part) => part.features.some((f) => f.type === 'scaleface');
