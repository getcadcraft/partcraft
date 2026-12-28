/* SPDX-License-Identifier: Apache-2.0 */
/**
 * params-unused.js — the parameters nothing uses (0.16 MW.1245; DOM-free). "Uses" are those of params-uses.js, the same count
 * the line under a parameter shows.
 *
 *   unusedNames(part, uses?) → names of the part's own parameters with no use of any kind, ready to delete
 *   optionalNames(part, uses?) → [{ name, why: 'measured' | 'shared' | 'note' }] also unused, but perhaps wanted: offered
 *        unticked (measured on the part; also a name in the shared parameter file; has a note on it)
 *   onlyUsedByUnused(part, names, uses?) → names used by nothing but the formulas of `names` (so unused once those are gone)
 */
import { paramUses, usesCount } from './params-uses.js';

const why = (part, v) => (v.measure ? 'measured'
  : part.params.shared?.vars.some((s) => s.name === v.name) ? 'shared'
    : (part.notes || []).some((n) => n.on?.kind === 'param' && n.on.ref?.name === v.name && !n.on.inst) ? 'note' : null);

const idle = (part, uses) => (part.params?.vars || []).filter((v) => usesCount(uses.get(v.name)) === 0);

export function unusedNames(part, uses = paramUses(part)) {
  return idle(part, uses).filter((v) => !why(part, v)).map((v) => v.name);
}

export function optionalNames(part, uses = paramUses(part)) {
  return idle(part, uses).map((v) => ({ name: v.name, why: why(part, v) })).filter((x) => x.why);
}

export function onlyUsedByUnused(part, names, uses = paramUses(part)) {
  const set = new Set(names);
  return (part.params?.vars || []).map((v) => v.name).filter((n) => {
    const u = uses.get(n);
    return !set.has(n) && u.vars.length > 0 && usesCount(u) === u.vars.length && u.vars.every((x) => set.has(x));
  });
}
