/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * splitface.js — 0.15 MW.820: the Split face feature's data and checks (DOM-free; Node tests read it too).
 *   splitface { faces: [FaceRef …] (one or more flat faces of the body so far),
 *               tool: { kind: 'base', name: front|top|right } | { kind: 'ref', feature: <plane> }
 *                   | { kind: 'face', face: FaceRef (a flat face) } | { kind: 'sketch' } (straight lines of the sketch in `sketch`),
 *               sketch: <sketch id, only with tool.kind 'sketch'> }
 * Each picked face becomes two faces; the solid does not change. Built by the mesh kernel (splitface-mesh.js).
 */
import { t } from './i18n.js';

export const MAX_SPLIT_FACES = 64;
/** The step waiting for its cutting face to be clicked (the next face click is the cutter, not a face to cut). */
export const CUTPICK = { id: null };
export const SPLITFACE_LABELS = { get splitface() { return t('model.feature.splitface'); } };
export const SPLITFACE_BASE = { splitface: 'SplitFace' };
export const SPLITFACE_DEFAULTS = { splitface: () => ({ faces: [], tool: { kind: 'base', name: 'right' } }) };

const vec3 = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9);

export function readSplitface(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  const faceRef = (r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || vec3(r.at), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  };
  need(Array.isArray(f.faces) && f.faces.length <= MAX_SPLIT_FACES, 'model.file.bad.its_face_list');
  g.faces = f.faces.map(faceRef);
  const k = f.tool?.kind;
  if (k === 'base') { need(['front', 'top', 'right'].includes(f.tool.name), 'splitface.file.bad.cutter'); g.tool = { kind: 'base', name: f.tool.name }; }
  else if (k === 'ref') { need(c.ids.has(f.tool.feature) && (!c.types || c.types.get(f.tool.feature) === 'plane'), 'splitface.file.bad.cutter'); g.tool = { kind: 'ref', feature: f.tool.feature }; }
  else if (k === 'face') g.tool = { kind: 'face', face: faceRef(f.tool.face) };
  else {
    need(k === 'sketch' && c.ids.has(f.sketch) && (!c.types || c.types.get(f.sketch) === 'sketch'), 'splitface.file.bad.cutter');
    g.tool = { kind: 'sketch' }; g.sketch = f.sketch;
  }
}

/** The features the cutter needs (the picked faces and the sketch are counted by dependsOn itself). */
export function splitfaceDeps(f, nameFeatures) {
  if (f.type !== 'splitface') return [];
  if (f.tool?.kind === 'ref') return [f.tool.feature];
  if (f.tool?.kind === 'face') return nameFeatures(f.tool.face.name);
  return [];
}
export const usesSplitface = (part) => part.features.some((f) => f.type === 'splitface');
