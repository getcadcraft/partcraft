/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-held.js — MW.1756: moving a part that joints hold. DOM-free.
 *
 * The joints "between this part and the rest" are the ones to a part that still reaches the grounded part without passing
 * through this one. Without them this part is free, and the parts that hang only on it stay joined to it and travel with it.
 *
 *   heldInfo(asm, id) → { free: true }                      nothing holds it: it moves as before
 *                     | { why: 'ground' | 'copy' | 'frame' | 'sub' | 'group' }   it is not moved here
 *                     | { joints: [joint], loose: Set }     held: those joints go, the loose parts stay where they are
 *   releaseHeld(asm, id, world, loops) → heldInfo's answer   writes the solved places, removes the joints and what named them
 */
import { applySolved, freeIds } from './assembly.js';
import { heldTies } from './asm-groups.js';
import { pruneCouplings } from './asm-couple.js';
import { dropGone } from './asm-table.js';

const linksOf = (asm) => [...asm.joints.map((j) => [j.a.inst, j.b.inst]), ...heldTies(asm).map((x) => [x.a, x.b])];

/** Every part reached from `from` over the links, never passing through `not`. */
function reach(links, from, not = null) {
  const out = new Set([from]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [a, b] of links) if (a !== not && b !== not && out.has(a) !== out.has(b)) { out.add(a); out.add(b); grew = true; }
  }
  return out;
}

export function heldInfo(asm, id) {
  const inst = asm.instances.find((i) => i.id === id);
  if (!inst) return { why: 'copy' };
  if (inst === asm.instances[0]) return { why: 'ground' };
  if (inst.pat || inst.mir || inst.hs) return { why: 'copy' };
  if (asm.framePlaces?.some((p) => p.inst === id)) return { why: 'frame' };
  if (freeIds(asm).has(id)) return { free: true };
  if ((asm.groups || []).some((g) => g.parts.includes(id))) return { why: 'group' };
  if (inst.sub) return { why: 'sub' };
  const rest = reach(linksOf(asm), asm.instances[0].id, id);
  const joints = asm.joints.filter((j) => (j.a.inst === id && rest.has(j.b.inst)) || (j.b.inst === id && rest.has(j.a.inst)));
  if (!joints.length || joints.some((j) => j.sub)) return { why: 'sub' };
  const left = asm.joints.filter((j) => !joints.includes(j));
  const loose = reach(linksOf({ ...asm, joints: left }), id);
  return { joints, loose };
}

/** Take the named joints out, with everything that names them. */
function dropJoints(asm, ids) {
  asm.joints = asm.joints.filter((j) => !ids.has(j.id));
  pruneCouplings(asm);
  if (asm.pins) { asm.pins = asm.pins.filter((x) => !ids.has(x)); if (!asm.pins.length) delete asm.pins; }
  for (const s of asm.states || []) for (const k of Object.keys(s.joints || {})) if (ids.has(k)) delete s.joints[k];
  dropGone(asm);   // the configurations table's columns
}

export function releaseHeld(asm, id, world, loops = null) {
  const info = heldInfo(asm, id);
  if (!info.joints) return info;
  if (loops) applySolved(asm, loops);   // the joints left behind keep the values that are on screen
  // a loose part's stored place is stale while joints hold it: it takes the place it is drawn at
  for (const i of asm.instances) if (info.loose.has(i.id) && world.get(i.id)) i.place = [...world.get(i.id)];
  dropJoints(asm, new Set(info.joints.map((j) => j.id)));
  return info;
}
