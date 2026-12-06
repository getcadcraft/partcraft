/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * dome.js — 0.13 MW.43: the Dome feature's data and height law (DOM-free; Node tests read it too).
 *   dome { faces: [FaceRef] (flat faces of the body), height (mm, signed: above 0 raises a dome along the face's outward normal,
 *          below 0 sinks a dish into the part), shape: 'round' | 'flat', crown (0 … 0.9: the share of the face that stays flat when Flat-topped) }
 * Each face gets its own dome, starting on that face's edges (holes included). The height over a point p of the face is
 *   z(p) = height · f(s), s = min(1, t / (1 − crown)), t = d(p) / dmax,
 * d(p) = the distance from p to the nearest edge of the face, dmax = the largest d on the face, f(s) = sqrt(1 − (1 − s)²) (a quarter ellipse):
 * on a circular face this is a half ellipsoid, a hemisphere when the height equals the radius. Crown 0 (or Round) is the plain dome.
 * Built by the mesh kernel (dome-mesh.js).
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const DOME_SHAPES = ['round', 'flat'];
export const DOME_LABELS = { get dome() { return t('model.feature.dome'); } };
export const DOME_BASE = { dome: 'Dome' };
export const DOME_ICONS = { dome: 'brightness-alt-high' };
export const DOME_DEFAULTS = { dome: () => ({ faces: [], height: 3, shape: 'round', crown: 0.5 }) };
const label = (key) => ({ get label() { return t('dome.field.' + key); } });
registerParamField('dome', 'height', { ...label('height'), kind: 'length', min: -1e5, max: 1e5 });
registerParamField('dome', 'crown', { ...label('crown'), kind: 'number', min: 0, max: 0.9, when: (f) => f.shape === 'flat' });

/** The one thing wrong with the numbers, as a language key, or null. */
export function domeProblem(f) {
  const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  if (!DOME_SHAPES.includes(f.shape)) return 'dome.err.shape';
  if (!fin(f.height, -1e5, 1e5)) return 'dome.err.height';
  if (f.height === 0) return 'dome.err.zero';
  if (!fin(f.crown ?? 0, 0, 0.9)) return 'dome.err.crown';
  return null;
}

/** The profile f(s), 0..1 → 0..1 (a quarter ellipse: vertical at the edge, level at the top). */
export const domeProfile = (s) => { const u = 1 - Math.max(0, Math.min(1, s)); return Math.sqrt(Math.max(0, 1 - u * u)); };
/** The height share at distance share t (0 at an edge, 1 at the deepest point) for a shape and crown. */
export const domeShare = (shape, crown, tt) => domeProfile(shape === 'flat' ? tt / (1 - (crown || 0)) : tt);

export function readDome(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length <= 500, 'model.file.bad.its_face_list');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || (Array.isArray(r.at) && r.at.length === 3 && r.at.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9)), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  Object.assign(g, { height: f.height, shape: f.shape, crown: f.crown ?? 0 });
  need(domeProblem(g) === null, 'dome.file.bad.size');
}
export const usesDome = (part) => part.features.some((f) => f.type === 'dome');
