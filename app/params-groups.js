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
 *   0.16 MW.1119: a group may carry `parent` (another group's name; written only when set), up to 3 levels. It is for order and
 *       finding only: a parameter keeps its one plain name. parentOf / childrenOf / depthOf / pathOf / within / setParent / treeOrder.
 *   nameError(part, name, self?)        null, or 'empty' | 'twice' | 'many'
 *   addGroup / renameGroup / removeGroup / moveGroup / setFolded / setGroup   (part, …) change the part; false = nothing to do
 *   0.16 MW.1404: part.paramGroupPrefix = true (absent = off; an older reader ignores it): a parameter's name carries its group's path
 *       (`frame_door_width`). safeWord / prefixOf / prefixed(part, group, name) · applyChange(part, change) · plan(part, change) →
 *       { list: [[old, new]], problems: [{ old, new, why: 'twice' | 'long' | 'name', text? }] } — nothing is changed by plan().
 *       change: { on: true } | { move: name, group } | { rename: group, to } | { parent: group, into } | { remove: group }
 */
import { nameProblem } from './params.js';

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
  const parentWords = new Map();   // group name -> the parent the file wrote (cleaned below)
  for (const g of Array.isArray(raw) ? raw.slice(0, MAX_GROUPS * 2) : []) { const n = cleanName(g?.name), p = cleanName(g?.parent); if (n && p) parentWords.set(n.toLowerCase(), p); }
  const said = new Map((Array.isArray(rawVars) ? rawVars : []).map((v) => [v?.name, v?.group]));
  for (const v of vars) {
    const name = cleanName(said.get(v.name) ?? v.group);
    if (!name) { delete v.group; continue; }
    add(name, false);
    const g = out.find((x) => same(x.name, name));
    if (g) v.group = g.name; else delete v.group;
  }
  // 0.16 MW.1119: keep a parent only if it names a group of the list and the tree stays loop-free and 3 levels deep at most
  for (const g of out) {
    const w = parentWords.get(g.name.toLowerCase()), p = w && out.find((x) => same(x.name, w));
    if (!p || p === g) continue;
    g.parent = p.name;
    if (!treeOk(out)) delete g.parent;
  }
  return out;
}
export const MAX_DEPTH = 3;
const parentIn = (groups, g) => (g.parent && groups.find((x) => x.name === g.parent)) || null;
/** true when no group is its own ancestor and no chain is deeper than MAX_DEPTH. */
function treeOk(groups) {
  for (const g of groups) {
    let n = 1, c = g;
    while ((c = parentIn(groups, c))) { n++; if (c === g || n > MAX_DEPTH) return false; }
  }
  return true;
}
export const parentOf = (part, name) => { const g = groupsOf(part).find((x) => x.name === name); return (g && parentIn(groupsOf(part), g)?.name) || null; };
export const childrenOf = (part, name) => groupsOf(part).filter((g) => g.parent === name).map((g) => g.name);
/** 1 for a top group, 2 inside one, 3 inside that; 0 for a name that is no group. */
export function depthOf(part, name) {
  let g = groupsOf(part).find((x) => x.name === name), n = 0;
  while (g && n <= MAX_DEPTH + 1) { n++; g = parentIn(groupsOf(part), g); }
  return n;
}
/** ['Frame', 'Legs'] for Legs inside Frame (the group last). */
export function pathOf(part, name) {
  const out = [];
  let g = groupsOf(part).find((x) => x.name === name);
  while (g && out.length <= MAX_DEPTH) { out.unshift(g.name); g = parentIn(groupsOf(part), g); }
  return out;
}
/** The group and every group inside it. */
export function within(part, name) {
  const out = [], todo = [name];
  while (todo.length) { const n = todo.shift(); if (out.includes(n)) continue; out.push(n); todo.push(...childrenOf(part, n)); }
  return groupsOf(part).some((g) => g.name === name) ? out : [];
}
const heightOf = (part, name) => 1 + Math.max(0, ...childrenOf(part, name).map((c) => heightOf(part, c)));
/** null, or why `name` may not go inside `parent`: 'unknown' | 'same' | 'loop' | 'deep'. parent null / '' = to the top. */
export function parentError(part, name, parent) {
  const gs = groupsOf(part);
  if (!gs.some((g) => g.name === name)) return 'unknown';
  if (!parent) return parentOf(part, name) ? null : 'same';
  if (!gs.some((g) => g.name === parent)) return 'unknown';
  if (parentOf(part, name) === parent) return 'same';
  if (within(part, name).includes(parent)) return 'loop';
  if (depthOf(part, parent) + heightOf(part, name) > MAX_DEPTH) return 'deep';
  return null;
}
export function setParent(part, name, parent) {
  if (parentError(part, name, parent)) return false;
  const g = groupsOf(part).find((x) => x.name === name);
  if (parent) g.parent = parent; else delete g.parent;
  return true;
}
/** The groups depth first: each top group in list order, its children after it in list order. A group whose parent is missing is a top one. */
export function treeOrder(groups) {
  const names = new Set(groups.map((g) => g.name)), out = [], seen = new Set();
  const walk = (g) => { if (seen.has(g)) return; seen.add(g); out.push(g); for (const c of groups) if (c.parent === g.name) walk(c); };
  for (const g of groups) if (!g.parent || !names.has(g.parent)) walk(g);
  for (const g of groups) walk(g);   // never lose one (a loop that came in by hand)
  return out;
}
const depthIn = (groups, g) => { let n = 1, c = g; while ((c = parentIn(groups, c)) && n <= MAX_DEPTH + 1) n++; return n; };

/** 0.17 ORS4.38: move a parameter in the list to where `target` is (before it when coming from below, after it from above).
 *  The list order is how rows are shown; values do not depend on it. → true when the order changed. */
export function moveVar(part, name, target) {
  const vars = part.params?.vars || [], a = vars.findIndex((v) => v.name === name), b = vars.findIndex((v) => v.name === target);
  if (a < 0 || b < 0 || a === b) return false;
  const [v] = vars.splice(a, 1);
  vars.splice(b, 0, v);
  return true;
}
export function arrange(vars, groups) {
  const favFirst = (list) => [...list.filter((v) => v.fav), ...list.filter((v) => !v.fav)];
  const names = new Set(groups.map((g) => g.name));
  return {
    main: favFirst(vars.filter((v) => !v.group || !names.has(v.group))),
    groups: treeOrder(groups).map((g) => ({ name: g.name, folded: !!g.folded, ...(g.parent ? { parent: g.parent } : {}), depth: depthIn(groups, g), vars: favFirst(vars.filter((v) => v.group === g.name)) })),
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
  for (const c of groupsOf(part)) if (c.parent === from) c.parent = n;
  for (const v of part.params?.vars || []) if (v.group === from) v.group = n;
  return true;
}
/** Delete a group: its parameters become main ones. */
export function removeGroup(part, name) {
  if (!has(groupsOf(part), name)) return false;
  const up = parentOf(part, name);   // 0.16 MW.1119: the groups inside it move up one level
  for (const c of groupsOf(part)) if (c.parent === name) { if (up) c.parent = up; else delete c.parent; }
  const rest = groupsOf(part).filter((g) => g.name !== name);
  if (rest.length) part.paramGroups = rest; else delete part.paramGroups;
  for (const v of part.params?.vars || []) if (v.group === name) delete v.group;
  return true;
}
export function moveGroup(part, name, delta) {
  const list = [...groupsOf(part)], i = list.findIndex((g) => g.name === name);
  if (i < 0) return false;
  const sib = list.map((g, k) => k).filter((k) => (list[k].parent || null) === (list[i].parent || null)), si = sib.indexOf(i), j = sib[si + delta];   // among its siblings only
  if (j === undefined) return false;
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

// ---------------------------------------------------------------- 0.16 MW.1404: the group in the name
/** A group's name as part of a parameter's name: as typed; anything the name rule refuses becomes one "_" (accents are dropped first). */
export const safeWord = (name) => String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
/** "frame_door_" for a group, '' for none (or for a path with no usable letter). */
export function prefixOf(part, group) {
  if (!group) return '';
  const words = pathOf(part, group).map(safeWord).filter(Boolean).join('_').replace(/_+/g, '_');
  return words ? (/^[0-9]/.test(words) ? '_' : '') + words + '_' : '';
}
/** The name a parameter of `group` gets when `name` is typed for it: unchanged with the switch off or the prefix already there. */
export function prefixed(part, group, name) {
  const p = part.paramGroupPrefix ? prefixOf(part, group) : '';
  return !p || name.startsWith(p) ? name : p + name;
}
export function applyChange(part, c) {
  if (c.move !== undefined) return setGroup(part, c.move, c.group);
  if (c.rename !== undefined) return renameGroup(part, c.rename, c.to);
  if (c.parent !== undefined) return setParent(part, c.parent, c.into);
  if (c.remove !== undefined) return removeGroup(part, c.remove);
  return false;
}
export function plan(part, change) {
  const vars = part.params?.vars || [], list = [], problems = [];
  // the change tried on a copy: only the groups and each parameter's group matter here
  const after = { paramGroups: groupsOf(part).map((g) => ({ ...g })), params: { vars: vars.map((v) => ({ name: v.name, group: v.group })) } };
  if (!change.on) applyChange(after, change);
  const taken = new Set([...vars, ...(part.params?.shared?.vars || []), ...(part.picParams || [])].map((v) => v.name));
  const made = new Set();
  vars.forEach((v, i) => {
    const was = change.on ? '' : prefixOf(part, v.group), now = prefixOf(after, after.params.vars[i].group);
    if (was === now) return;
    const base = was && v.name.startsWith(was) && v.name.length > was.length ? v.name.slice(was.length) : v.name;
    const to = now && base.startsWith(now) ? base : now + base;
    if (to === v.name) return;
    const bad = to.length > NAME_MAX ? { why: 'long' } : taken.has(to) || made.has(to) ? { why: 'twice' } : nameProblem(to) ? { why: 'name', text: nameProblem(to) } : null;
    made.add(to);
    if (bad) problems.push({ old: v.name, new: to, ...bad });
    list.push([v.name, to]);
  });
  return { list, problems };
}
