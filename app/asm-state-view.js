/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-state-view.js (0.14 MW.396; DOM-free): where the parts are in a saved state, worked out on a COPY of the assembly's
 * instances and joints, so the open assembly, its document and its undo list are never touched (asm-states.js applyState
 * writes into the assembly it is given; here it is given the copy).
 *
 *   statePlaces(asm, builds, stateId) → Map instance id → 4x4 world matrix, or null (no such state)
 *   movedParts(asm, world, places, stateId) → [instance id] shown in the state whose place differs from `world`
 *   ticked(drawing, viewId, asm) → [state id] ticked on a view that still exist
 *   untick(drawing, stateId) → number of views it was ticked on (and removes it from them)
 */
import * as A from './assembly.js';
import * as STT from './asm-states.js';

/** Matrices equal within a small tolerance (relative to their size, 1e-6 mm on the shifts). */
export const sameMat = (a, b, tol = 1e-6) => !!a && !!b && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);

export function statePlaces(asm, builds, stateId) {
  if (!(asm.states || []).some((s) => s.id === stateId)) return null;
  const copy = { ...asm, instances: asm.instances.map((i) => ({ ...i, place: [...i.place] })), joints: asm.joints.map((j) => ({ ...j })) };
  STT.applyState(copy, stateId);
  return A.placeAll(copy, builds, { solve: true }).world;
}

export function movedParts(asm, world, places, stateId) {
  const s = (asm.states || []).find((q) => q.id === stateId);
  if (!s || !places) return [];
  return asm.instances.filter((i) => {
    const p = s.parts[i.id];
    if ((p ? p.hidden : false) || !places.get(i.id) || !world.get(i.id)) return false;
    return !sameMat(places.get(i.id), world.get(i.id));
  }).map((i) => i.id);
}

export function ticked(drawing, viewId, asm) {
  const ids = drawing?.layout?.[viewId]?.states;
  if (!Array.isArray(ids)) return [];
  return ids.filter((id) => (asm.states || []).some((s) => s.id === id));
}

export function untick(drawing, stateId) {
  let n = 0;
  for (const l of Object.values(drawing?.layout || {})) {
    if (!l.states?.includes(stateId)) continue;
    l.states = l.states.filter((x) => x !== stateId);
    if (!l.states.length) delete l.states;
    n++;
  }
  for (const [k, l] of Object.entries(drawing?.layout || {})) if (!Object.keys(l).length) delete drawing.layout[k];
  if (drawing?.layout && !Object.keys(drawing.layout).length) delete drawing.layout;
  return n;
}
