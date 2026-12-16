/* SPDX-License-Identifier: Apache-2.0 */
/**
 * params-groups.js — named groups of PartCraft's parameters (0.15 MW.673; DOM-free).
 *
 *   part.paramGroups = [{ name, folded? }]      the groups, in the order they are shown; absent when there are none
 *   part.params.vars[i].group = "<name>"        the group a parameter is in; absent for a main (ungrouped) one
 *
 * The data keeps the order the parameters were added in; `arrange` says how they are listed: the main ones first, then
 * each group, favorites first inside each block. Every list of parameters uses it, so they all read the same. A part
 * with no groups and no favorites lists exactly as before. Groups do not change what is built.
 *
 *   readGroups(raw, vars, rawVars)      the file's list, cleaned, and each parameter's `group` taken from the file's own
 *                                       variables (params.js keeps none); a group a parameter names but the list lacks is added
 *   nameError(part, name, self?)        null, or 'empty' | 'twice' | 'many'
 *   addGroup / renameGroup / removeGroup / moveGroup / setFolded / setGroup   (part, …) change the part; false = nothing to do
 */
export const MAX_GROUPS = 100;
export const NAME_MAX = 40;

export const cleanName = (s) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, NAME_MAX).trim() : '');
export const groupsOf = (part) => part.paramGroups || [];
const has = (groups, name) => groups.some((g) => g.name === name);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

export function readGroups(raw, vars = [], rawVars = []) {
  const out = [];
  const add = (name, folded) => {
    if (out.length < MAX_GROUPS && name && !out.some((g) => same(g.name, name))) out.push(folded ? { name, folded: true } : { name });
  };
  for (const g of Array.isArray(raw) ? raw.slice(0, MAX_GROUPS * 2) : []) add(cleanName(g?.name), g?.folded === true);
  const said = new Map((Array.isArray(rawVars) ? rawVars : []).map((v) => [v?.name, v?.group]));
  for (const v of vars) {
    const name = cleanName(said.get(v.name) ?? v.group);
    if (!name) { delete v.group; continue; }
    add(name, false);
    const g = out.find((x) => same(x.name, name));
    if (g) v.group = g.name; else delete v.group;
  }
  return out;
}

export function arrange(vars, groups) {
  const favFirst = (list) => [...list.filter((v) => v.fav), ...list.filter((v) => !v.fav)];
  const names = new Set(groups.map((g) => g.name));
  return {
    main: favFirst(vars.filter((v) => !v.group || !names.has(v.group))),
    groups: groups.map((g) => ({ name: g.name, folded: !!g.folded, vars: favFirst(vars.filter((v) => v.group === g.name)) })),
  };
}
/** The variables in listing order. */
export function ordered(vars, groups) {
  const a = arrange(vars, groups);
  return [...a.main, ...a.groups.flatMap((g) => g.vars)];
}
export const orderedVars = (part) => ordered(part.params?.vars || [], groupsOf(part));
/** part.params with its variables in listing order (a shallow copy: for lists only, never written back). */
export const orderedParams = (part) => (part.params ? { ...part.params, vars: orderedVars(part) } : part.params);
/** A configuration table whose rows name their values in listing order (for showing and exporting). */
export function orderedRows(cfg, part) {
  if (!cfg) return cfg;
  const names = orderedVars(part).map((v) => v.name);
  return { ...cfg, rows: cfg.rows.map((r) => ({ ...r, values: Object.fromEntries([...names.filter((n) => Object.hasOwn(r.values, n)), ...Object.keys(r.values).filter((n) => !names.includes(n))].map((n) => [n, r.values[n]])) })) };
}

export function nameError(part, name, self = null) {
  const n = cleanName(name);
  if (!n) return 'empty';
  if (groupsOf(part).some((g) => g.name !== self && same(g.name, n))) return 'twice';
  if (self === null && groupsOf(part).length >= MAX_GROUPS) return 'many';
  return null;
}
export function addGroup(part, name) {
  if (nameError(part, name)) return false;
  part.paramGroups = [...groupsOf(part), { name: cleanName(name) }];
  return true;
}
export function renameGroup(part, from, to) {
  const g = groupsOf(part).find((x) => x.name === from), n = cleanName(to);
  if (!g || n === from || nameError(part, n, from)) return false;
  g.name = n;
  for (const v of part.params?.vars || []) if (v.group === from) v.group = n;
  return true;
}
/** Delete a group: its parameters become main ones. */
export function removeGroup(part, name) {
  if (!has(groupsOf(part), name)) return false;
  const rest = groupsOf(part).filter((g) => g.name !== name);
  if (rest.length) part.paramGroups = rest; else delete part.paramGroups;
  for (const v of part.params?.vars || []) if (v.group === name) delete v.group;
  return true;
}
export function moveGroup(part, name, delta) {
  const list = [...groupsOf(part)], i = list.findIndex((g) => g.name === name), j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return false;
  [list[i], list[j]] = [list[j], list[i]];
  part.paramGroups = list;
  return true;
}
export function setFolded(part, name, folded) {
  const g = groupsOf(part).find((x) => x.name === name);
  if (!g || !!g.folded === !!folded) return false;
  if (folded) g.folded = true; else delete g.folded;
  return true;
}
/** Put a parameter of the part in a group, or with null / '' among the main ones. */
export function setGroup(part, varName, group) {
  const v = (part.params?.vars || []).find((x) => x.name === varName);
  if (!v || (group && !has(groupsOf(part), group)) || (v.group || '') === (group || '')) return false;
  if (group) v.group = group; else delete v.group;
  return true;
}
