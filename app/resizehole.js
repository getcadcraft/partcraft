/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * resizehole.js — 0.15 MW.811: the data and checks of "Resize hole or boss" (DOM-free; Node tests read it too).
 *   resizehole { faces: [FaceRef] (exactly one: the round wall of a hole or a round boss; a list so that picking, renaming and
 *                dependencies work as for every face step),
 *                diameter: mm, the new diameter (0 = as it is),
 *                moveU, moveV: mm, how far its axis moves across itself, along the two directions of moveAxes(axis) }
 * Built by the mesh kernel (resizehole-mesh.js).
 */
import { registerParamField } from './params-part.js';
import * as V from './vec.js';
import { t } from './i18n.js';

export const RESIZEHOLE_LABELS = { get resizehole() { return t('model.feature.resizehole'); } };
export const RESIZEHOLE_BASE = { resizehole: 'ResizeHole' };
export const RESIZEHOLE_DEFAULTS = { resizehole: () => ({ faces: [], diameter: 0, moveU: 0, moveV: 0 }) };
const label = (key) => ({ get label() { return t('resizehole.field.' + key.replace(/[A-Z]/, (c) => '_' + c.toLowerCase())); } });
registerParamField('resizehole', 'diameter', { ...label('diameter'), kind: 'length', min: 0, max: 1e5 });
registerParamField('resizehole', 'moveU', { ...label('moveU'), kind: 'length', min: -1e5, max: 1e5 });
registerParamField('resizehole', 'moveV', { ...label('moveV'), kind: 'length', min: -1e5, max: 1e5 });

/**
 * The two directions a hole or boss with axis `d` moves along. An axis along X, Y or Z moves along the other two model axes
 * (in X, Y, Z order), and `names` says which; a leaning axis gets two directions square to it and `names` is null.
 */
export function moveAxes(d) {
  const n = V.norm(d), k = [0, 1, 2].find((i) => Math.abs(n[i]) > 1 - 1e-7);
  if (k !== undefined) {
    const [a, b] = [0, 1, 2].filter((i) => i !== k);
    return { u: [0, 1, 2].map((i) => (i === a ? 1 : 0)), v: [0, 1, 2].map((i) => (i === b ? 1 : 0)), names: ['XYZ'[a], 'XYZ'[b]] };
  }
  // the same two for d and −d: which way an imported face's axis points must not turn the move round
  const first = n.find((x) => Math.abs(x) > 1e-9) || 1, fr = V.frameFor(first < 0 ? V.mul(n, -1) : n, [0, 0, 0]);
  return { u: fr.x, v: fr.y, names: null };
}

/** The values a step takes when a face is picked for it: that face's diameter, not moved. */
export const resizeholeStart = (face) => ({ diameter: face?.r > 0 ? +(face.r * 2).toFixed(6) : 0, moveU: 0, moveV: 0 });

/** The one thing wrong with the values, as a language key, or null. */
export function resizeholeProblem(f) {
  if (typeof f.diameter !== 'number' || !Number.isFinite(f.diameter) || f.diameter < 0 || f.diameter > 1e5) return 'resizehole.err.diameter';
  for (const x of [f.moveU, f.moveV]) if (typeof x !== 'number' || !Number.isFinite(x) || Math.abs(x) > 1e5) return 'resizehole.err.move';
  return null;
}

export function readResizehole(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length <= 1, 'model.file.bad.its_face_list');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || (Array.isArray(r.at) && r.at.length === 3 && r.at.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e9)), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  Object.assign(g, { diameter: f.diameter ?? 0, moveU: f.moveU ?? 0, moveV: f.moveV ?? 0 });
  need(resizeholeProblem(g) === null, 'resizehole.file.bad.value');
}
export const usesResizehole = (part) => part.features.some((f) => f.type === 'resizehole');
