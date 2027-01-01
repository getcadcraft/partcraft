/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * directface.js — 0.15 ORS4.27: the data and checks of Offset face and Merge faces (DOM-free; Node tests read it too).
 *   offsetface { faces: [FaceRef …] (one or more flat faces), distance: mm along each face's own outward normal; negative goes in,
 *              to?: PlaneRef (0.17 ORS4.27, Replace face: the faces move onto this base plane, reference plane or flat face; the
 *              distance is then not read; MW.2073: a curved face becomes a flat one there) }
 *   mergefaces { faces: [FaceRef …], all: boolean }   all false: the picked faces (two or more) become one where they lie on one
 *              surface and touch; all true: every such group on the part, or, with one face picked, on the body that face is part of
 * Built by the mesh kernel (directface-mesh.js).
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const MAX_DIRECT_FACES = 64;
/** The face kinds Merge faces takes: flat, and the four round surfaces. */
export const MERGE_TYPES = new Set(['plane', 'cylinder', 'cone', 'sphere', 'torus']);
export const DIRECTFACE_LABELS = { get offsetface() { return t('model.feature.offsetface'); }, get mergefaces() { return t('model.feature.mergefaces'); } };
export const DIRECTFACE_BASE = { offsetface: 'OffsetFace', mergefaces: 'MergeFaces' };
export const DIRECTFACE_DEFAULTS = { offsetface: () => ({ faces: [], distance: 5 }), mergefaces: () => ({ faces: [], all: false }) };
registerParamField('offsetface', 'distance', { get label() { return t('offsetface.field.distance'); }, kind: 'length', min: -1e5, max: 1e5 });

const vec3 = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9);

/** The one thing wrong with an Offset face's values, as a language key, or null. */
export function offsetfaceProblem(f) {
  if (typeof f.distance !== 'number' || !Number.isFinite(f.distance) || Math.abs(f.distance) > 1e5) return 'offsetface.err.distance';
  if (f.distance === 0 && !f.to) return 'offsetface.err.zero';
  return null;
}

export function readDirectface(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length <= MAX_DIRECT_FACES, 'model.file.bad.its_face_list');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || vec3(r.at), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  if (g.type === 'mergefaces') { need(f.all === undefined || typeof f.all === 'boolean', 'mergefaces.file.bad.value'); g.all = !!f.all; return; }
  // a distance of zero opens (the step says so when built): only a value that is no number makes the file bad
  need(typeof f.distance === 'number' && Number.isFinite(f.distance) && Math.abs(f.distance) <= 1e5, 'offsetface.file.bad.value');
  g.distance = f.distance;
  if (f.to !== undefined && f.to !== null) g.to = c.readPlane(f.to, c.ids, c.types);
}
export const usesDirectface = (part) => part.features.some((f) => f.type === 'offsetface' || f.type === 'mergefaces');
