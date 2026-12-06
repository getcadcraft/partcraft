/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * knurl.js — 0.13 MW.18: the Knurl feature's data (DOM-free).
 *   knurl { faces: [FaceRef] (round faces of the body, outside the material: a shaft), style: 'straight'|'diamond', pitch (mm along the
 *           circumference), depth (mm, radial), helix (° from the axis, diamond only), chamfer (mm: a 45° lead-in at each open end of the face; 0 = none) }
 * The grooves are V-shaped and run the whole length of the face; their number is round(π d / pitch) so they fit the circumference evenly
 * (the pitch actually cut is πd / that number). Built by the mesh kernel (knurl-mesh.js).
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const KNURL_STYLES = ['straight', 'diamond'];
export const KNURL_LABELS = { get knurl() { return t('model.feature.knurl'); } };
export const KNURL_BASE = { knurl: 'Knurl' };
export const KNURL_ICONS = { knurl: 'border-all' };
export const KNURL_DEFAULTS = { knurl: () => ({ faces: [], style: 'straight', pitch: 1, depth: 0.4, helix: 30, chamfer: 0 }) };
const label = (key) => ({ get label() { return t('knurl.field.' + key); } });
registerParamField('knurl', 'pitch', { ...label('pitch'), kind: 'length', min: 1e-3, max: 1e3 });
registerParamField('knurl', 'depth', { ...label('depth'), kind: 'length', min: 1e-4, max: 1e3 });
registerParamField('knurl', 'helix', { ...label('helix'), kind: 'angle', min: 5, max: 75, when: (f) => f.style === 'diamond' });
registerParamField('knurl', 'chamfer', { ...label('chamfer'), kind: 'length', min: 0, max: 1e3 });

/** The one thing wrong with the numbers, as a language key, or null. */
export function knurlProblem(f) {
  const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  if (!KNURL_STYLES.includes(f.style)) return 'knurl.err.style';
  if (!fin(f.pitch, 1e-3, 1e3)) return 'knurl.err.pitch';
  if (!fin(f.depth, 1e-4, 1e3)) return 'knurl.err.depth';
  if (f.style === 'diamond' && !fin(f.helix, 5, 75)) return 'knurl.err.helix';
  if (!fin(f.chamfer ?? 0, 0, 1e3)) return 'knurl.err.chamfer';
  return null;
}
/** The groove count and the pitch really cut on a face of diameter d. */
export const grooveCount = (d, pitch) => Math.max(3, Math.round(Math.PI * d / pitch));

export function readKnurl(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length <= 500, 'model.file.bad.its_face_list');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || (Array.isArray(r.at) && r.at.length === 3 && r.at.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9)), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  Object.assign(g, { style: f.style, pitch: f.pitch, depth: f.depth, helix: f.helix ?? 30, chamfer: f.chamfer ?? 0 });
  need(knurlProblem(g) === null, 'knurl.file.bad.size');
}
export const usesKnurl = (part) => part.features.some((f) => f.type === 'knurl');
