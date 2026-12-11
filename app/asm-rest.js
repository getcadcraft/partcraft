/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-rest.js — 0.14 MW.483: a rest position on a joint (DOM-free). A joint may carry `rest: { <value>: number }` beside its limits
 * and `restReturn: true` (go back to rest when a drag ends). Nothing here moves a part: it names what would change and writes values.
 *   restTargets(asm, { ids?, only?, skip? }) → [{ joint, key, from, value }]   the values away from rest (a rest outside its limits is left)
 *   dragReturns(asm, before)                  → the same, for joints with restReturn whose value differs from `before` (Map id → { key: value })
 *   applyTargets(asm, targets)                writes the values
 *   awayCount(asm)                            how many joints are away from rest
 * `skip(jointId, key)` leaves a value out (one that a gear, rack, screw or cam drives).
 */
import * as A from './assembly.js';

export function restTargets(asm, { ids = null, skip = null } = {}) {
  const out = [];
  for (const j of asm.joints) {
    if (ids && !ids.includes(j.id)) continue;
    for (const a of A.awayFromRest(j)) {
      if (A.restProblem(j, a.key) || (skip && skip(j.id, a.key))) continue;
      out.push({ joint: j.id, key: a.key, from: a.value, value: a.rest });
    }
  }
  return out;
}

export function dragReturns(asm, before, { skip = null } = {}) {
  const ids = asm.joints.filter((j) => j.restReturn && before.has(j.id) && A.awayFromRest(j).some((a) => {
    const b = before.get(j.id)?.[a.key];
    return Math.abs((b || 0) - (j[a.key] || 0)) > 1e-9;
  })).map((j) => j.id);
  return restTargets(asm, { ids, skip }).filter((x) => {
    const j = asm.joints.find((y) => y.id === x.joint);
    return Math.abs((before.get(j.id)?.[x.key] || 0) - (j[x.key] || 0)) > 1e-9;
  });
}

export function applyTargets(asm, targets) {
  for (const x of targets) { const j = asm.joints.find((y) => y.id === x.joint); if (j) j[x.key] = x.value; }
  return targets.length;
}

export const awayCount = (asm) => asm.joints.filter((j) => A.awayFromRest(j).length).length;
