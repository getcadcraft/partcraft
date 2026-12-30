/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tree-isolate.js — MW.1274: Isolate from the tree of a part: what stays on screen for the rows picked. DOM-free.
 * A view-only answer: nothing is written to the part, so a save or an export while isolated has the file's own visibility.
 */
import { bodyFeatures } from './bodies.js';
import { bodySteps } from './history-folders.js';
import { dependsOn } from './part.js';

/**
 * picked = { features: [feature id …] (a folder gives its member ids), planes: ['front' | 'top' | 'right' …] }.
 * → { bodies, sketches, refs (reference planes, axes, points, helixes), planes: Sets; count }.
 * A step stands for the bodies it made or worked on; a sketch and a reference plane or axis for themselves.
 */
export function isolatePlan(part, regen, picked) {
  const out = { bodies: new Set(), sketches: new Set(), refs: new Set(), planes: new Set(picked.planes || []) };
  const ids = (regen?.bodies || []).map((b) => b.id);
  const solids = [];
  for (const id of picked.features || []) {
    const f = part.features.find((x) => x.id === id);
    if (!f) continue;
    if (f.type === 'sketch') out.sketches.add(id);
    else if (regen?.refGeom?.has(id)) out.refs.add(id);
    else solids.push(id);
  }
  let steps = null;   // body id → its steps, worked out only when a picked step made no body of its own
  for (const id of solids) {
    let mine = ids.filter((b) => bodyFeatures(b).includes(id));
    if (!mine.length && regen?.results) {
      steps ||= new Map(ids.map((b) => [b, bodySteps(part, regen.results, b, dependsOn)]));
      mine = ids.filter((b) => steps.get(b).has(id));
    }
    for (const b of mine) out.bodies.add(b);
  }
  out.count = out.bodies.size + out.sketches.size + out.refs.size + out.planes.size;
  return out;
}
