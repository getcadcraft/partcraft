/* SPDX-License-Identifier: Apache-2.0 */
/**
 * threemf-part.js — MW.1359: what a part adds to a plain Export > 3MF: its support marks and the settings kept from a slicer's file.
 *
 *   part3mf(part, regen, mesh) → { mesh, rows(el, t) → [nodes for the export window], options() → { marks, finish } for export.js threeMf }
 *       mesh: the mesh to write (cut along sketch-area outlines when the part marks one); use it in place of the given one
 */
import { markedMesh } from './support-marks.js';
import { mergeParts } from './slicer-keep.js';
import { planeFrame } from './kernel.js';

/** The sketch a mark points at and its plane in the built part, or null. */
export const sketchOfPart = (part, regen) => (id) => {
  const f = part?.features?.find((x) => x.id === id && x.type === 'sketch');
  if (!f?.sketch) return null;
  const frame = regen?.frames?.get(id) || planeFrame(f.plane, regen, part);
  return frame ? { sketch: f.sketch, frame } : null;
};

export function markPart(part, regen, mesh) {
  return markedMesh(part?.supportMarks, { mesh, faces: regen?.faces || [], faceBody: regen?.faceBody || null, sketchOf: sketchOfPart(part, regen) });
}

export function part3mf(part, regen, mesh) {
  const m = markPart(part, regen, mesh);
  let wanted = true;
  return {
    mesh: m.mesh,
    rows(el, t) {
      if (!m.support) return [];
      const box = el('input', { type: 'checkbox', checked: true, dataset: { export3mfSupports: '' } });
      box.addEventListener('change', () => { wanted = box.checked; });
      return [el('label', { className: 'pc-check' }, box, t('smark.export'))];
    },
    options() {
      const kept = part?.print3mfKept, lines = part?.printChoice?.more || [];
      return {
        marks: wanted && m.support ? { mesh: m.mesh, support: m.support } : null,
        finish: kept || lines.length ? (parts, objects) => mergeParts(parts, kept, { lines, objects }).parts : null,
      };
    },
  };
}
