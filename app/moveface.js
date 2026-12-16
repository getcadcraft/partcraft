/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * moveface.js — 0.15 MW.790: the Move face feature's data and checks (DOM-free; Node tests read it too).
 *   moveface { faces: [FaceRef] (exactly one: a flat face of the body so far; a list so that picking, renaming and dependencies work as for every face step),
 *              dir: 'normal' (the face's own outward normal) | 'x' | 'y' | 'z' | { edge: EdgeRef } (along a picked straight edge),
 *              distance: mm; a negative one goes the other way }
 * Every point of the face moves by the same vector; the walls beside it share those points and follow. Built by the mesh kernel (moveface-mesh.js).
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const MOVEFACE_DIRS = ['normal', 'x', 'y', 'z'];
export const MOVEFACE_LABELS = { get moveface() { return t('model.feature.moveface'); } };
export const MOVEFACE_BASE = { moveface: 'MoveFace' };
export const MOVEFACE_DEFAULTS = { moveface: () => ({ faces: [], dir: 'normal', distance: 5 }) };
registerParamField('moveface', 'distance', { get label() { return t('moveface.field.distance'); }, kind: 'length', min: -1e5, max: 1e5 });

const vec3 = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9);
const edgeOk = (e, goodName) => !!e && Array.isArray(e.faces) && e.faces.length === 2 && e.faces.every(goodName) && (e.at === undefined || vec3(e.at));
const dirOk = (d, goodName = (n) => typeof n === 'string' && !!n) => MOVEFACE_DIRS.includes(d) || (!!d && typeof d === 'object' && edgeOk(d.edge, goodName));

/** The one thing wrong with the values, as a language key, or null. */
export function movefaceProblem(f) {
  if (!dirOk(f.dir)) return 'moveface.err.dir';
  if (typeof f.distance !== 'number' || !Number.isFinite(f.distance) || Math.abs(f.distance) > 1e5) return 'moveface.err.distance';
  if (Math.abs(f.distance) < 1e-9) return 'moveface.err.zero';
  return null;
}

export function readMoveface(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length <= 1, 'model.file.bad.its_face_list');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || vec3(r.at), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  const dir = f.dir ?? 'normal';
  need(dirOk(dir, (n) => c.goodName(n) && c.nameFeatures(n).every((x) => c.ids.has(x))), 'moveface.file.bad.value');
  // a distance of zero opens (the step says so when built): only a value that is no number makes the file bad
  need(typeof f.distance === 'number' && Number.isFinite(f.distance) && Math.abs(f.distance) <= 1e5, 'moveface.file.bad.value');
  g.dir = typeof dir === 'string' ? dir : { edge: { faces: [...dir.edge.faces], ...(dir.edge.at ? { at: [...dir.edge.at] } : {}) } };
  g.distance = f.distance;
}
export const usesMoveface = (part) => part.features.some((f) => f.type === 'moveface');
