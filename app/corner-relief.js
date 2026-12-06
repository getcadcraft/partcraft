/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * corner-relief.js — 0.13 MW.19: the Corner relief feature's data (DOM-free).
 *   cornerrelief { faces: [FaceRef], from: featureId|null, dia: mm, style: 'dogbone'|'tbone', side: 'long'|'short', clearance: mm }
 *
 * A round router bit cannot cut a sharp inside corner, so a square part does not fit a routed pocket. This feature puts the relief
 * into the model: a cylinder of the tool's diameter cut along each inside corner, through the pocket's depth.
 *   faces = flat faces the corners are found on (a pocket floor, or the face a cut-out opens in); from = a cut feature whose side
 *   walls are searched instead (a pocket or cut-out, found by itself). Either gives the corners; nothing picked = nothing to do.
 *   dogbone: the hole's centre is on the corner's bisector, (dia/2 - clearance) from the corner, so the circle passes through the
 *   corner point (and `clearance` beyond it). tbone: the centre is on one wall (the longer or the shorter of the two at that corner),
 *   where the circle just touches the other wall's line at the corner (and `clearance` past it).
 * Built by the mesh kernel (corner-relief-mesh.js); the corner finder (corner-relief-find.js) is shared with the tests.
 */
import { t } from './i18n.js';

export const RELIEF_STYLES = ['dogbone', 'tbone'];
export const RELIEF_SIDES = ['long', 'short'];

export const RELIEF_LABELS = { get cornerrelief() { return t('model.feature.cornerrelief'); } };
export const RELIEF_BASE = { cornerrelief: 'CornerRelief' };
export const RELIEF_ICONS = { cornerrelief: 'record-circle' };
export const RELIEF_DEFAULTS = { cornerrelief: () => ({ faces: [], from: null, dia: 6, style: 'dogbone', side: 'long', clearance: 0 }) };
export const usesCornerRelief = (part) => part.features.some((f) => f.type === 'cornerrelief')
  // a Manufacture operation with a Corner reliefs option on: 0.12.x would read the study and drop the option silently, so the file says version 8
  || (part.studies?.manufacture?.ops || []).some((o) => o?.params && (o.params.reliefs === 'dogbone' || o.params.reliefs === 'tbone'));

/** The one thing wrong with this feature's numbers and choices, as a language key, or null. */
export function reliefProblem(f) {
  if (!(typeof f.dia === 'number' && Number.isFinite(f.dia) && f.dia > 0 && f.dia <= 1000)) return 'corner.err.dia';
  if (!RELIEF_STYLES.includes(f.style)) return 'corner.err.style';
  if (!RELIEF_SIDES.includes(f.side)) return 'corner.err.side';
  if (!(typeof f.clearance === 'number' && Number.isFinite(f.clearance) && f.clearance >= 0 && f.clearance < f.dia / 2)) return 'corner.err.clearance';
  return null;
}

/** Read one Corner relief from a file (untrusted). `c` is part.js's reader context. Throws Error with a plain message. */
export function readCornerRelief(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length <= 500, 'model.file.bad.its_face_list');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || (Array.isArray(r.at) && r.at.length === 3 && r.at.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9)), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  need(f.from === null || f.from === undefined || (typeof f.from === 'string' && c.ids.has(f.from)), 'corner.file.bad.from');
  Object.assign(g, { from: f.from ?? null, dia: f.dia, style: f.style, side: f.side, clearance: f.clearance ?? 0 });
  need(reliefProblem(g) === null, 'corner.file.bad.size');
}

/** Feature ids a Corner relief depends on: its cut feature (the faces are read by dependsOn). */
export const reliefDeps = (f) => (f.type === 'cornerrelief' && typeof f.from === 'string' ? [f.from] : []);

/** The tool diameters a part's Manufacture study offers (its tool library), else the starter library's: for the quick-pick chips. */
export function toolDiameters(part, starter = []) {
  const set = new Set();
  const tools = part?.studies?.manufacture?.tools;
  for (const tl of Array.isArray(tools) && tools.length ? tools : starter) if (typeof tl?.d === 'number' && tl.kind !== 'drill' && tl.kind !== 'face' && tl.kind !== 'chamfer' && tl.d > 0) set.add(tl.d);
  return [...set].sort((a, b) => a - b);
}
