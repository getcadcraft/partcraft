/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-tree.js — the rows of the assembly's Parts tree (DOM-free; owner 2026-11-27). On top of the sub-assembly rows (asm-sub.js treeRows):
 *   family   copies that share a name ("Injector bolt", "Injector bolt (2)", …) fold under one row, when their level holds something else too
 *   search   only the rows whose name matches, and the groups that hold them; a group that matches shows all it holds
 * Groups are a way of listing: nothing here changes the assembly or its file.
 */

import { compile } from './tree-match.js';

/** A copy's name without its number: "Injector bolt (12)" and "Injector bolt<2>" → "Injector bolt". A number in words ("M8 x 20") stays. */
export const familyName = (name) => String(name).replace(/\s*(\(\d{1,6}\)|<\d{1,6}>)\s*$/, '').trim() || String(name);

/** SUB.treeRows' flat rows (depth) → nodes with kids. names(kind, id) → the row's shown name. */
function nest(flat, names) {
  const top = [], stack = [{ kids: top }];
  for (const r of flat) {
    const node = { kind: r.kind, id: r.id, name: names(r.kind, r.id), kids: [] };
    stack.length = r.depth + 1;
    stack[r.depth].kids.push(node);
    stack.push(node);
  }
  return top;
}

/** 0.13 MW.9: a pattern's source and its copies become one row ('pattern') with the copies under it, where the source stood. */
function gatherPatterns(nodes, patterns) {
  if (!patterns?.length) return nodes;
  const gone = new Set(), made = new Map();
  for (const p of patterns) {
    const src = nodes.find((n) => n.kind === 'inst' && n.id === p.source);
    if (!src) continue;
    const kids = [src, ...p.copies.map((c) => nodes.find((n) => n.kind === 'inst' && n.id === c)).filter(Boolean)];
    for (const k of kids.slice(1)) gone.add(k);
    made.set(src, { kind: 'pattern', id: p.id, name: p.name, kids });
  }
  return nodes.filter((n) => !gone.has(n)).map((n) => made.get(n) || n);
}

/** 0.14 MW.366: a rigid group's parts become one row ('rigid') with the parts under it, where its first part stood (only when all its parts are on this level). */
function gatherGroups(nodes, groups) {
  if (!groups?.length) return nodes;
  const gone = new Set(), made = new Map();
  for (const g of groups) {
    const kids = g.parts.map((id) => nodes.find((n) => n.kind === 'inst' && n.id === id));
    if (kids.some((k) => !k)) continue;
    for (const k of kids.slice(1)) gone.add(k);
    made.set(kids[0], { kind: 'rigid', id: g.id, name: g.name, kids });
  }
  return nodes.filter((n) => !gone.has(n)).map((n) => made.get(n) || n);
}

function fold(nodes, parent, patterns, groups) {
  for (const n of nodes) if (n.kind === 'sub') n.kids = fold(n.kids, n.id, patterns, groups);
  nodes = gatherGroups(gatherPatterns(nodes, patterns), groups);
  const by = new Map();
  for (const n of nodes) if (n.kind === 'inst') { const k = familyName(n.name); if (!by.has(k)) by.set(k, []); by.get(k).push(n); }
  const out = [], done = new Set();
  for (const n of nodes) {
    const k = n.kind === 'inst' ? familyName(n.name) : null, family = k === null ? null : by.get(k);
    if (!family || family.length < 2 || family.length === nodes.length) { out.push(n); continue; }   // the whole level one family: a group would only add a click
    if (!done.has(k)) { done.add(k); out.push({ kind: 'family', id: 'fam:' + parent + ':' + k, name: k, kids: family }); }
  }
  return out;
}

const members = (n) => (n.kind === 'inst' ? [n.id] : n.kids.flatMap(members));

/** The nodes a search keeps (null matcher = all). fieldsOf(node) → the texts of a row to match (its shown name, and for a part its number, file, material, description). */
function find(nodes, test, fieldsOf) {
  return nodes.flatMap((n) => {
    if (test(fieldsOf(n))) return [n];
    const kids = find(n.kids, test, fieldsOf);
    return kids.length ? [{ ...n, kids, all: members(n) }] : [];
  });
}

/**
 * flat: SUB.treeRows(asm) · names(kind, id) · flipped: ids of groups the person opened or closed (a family starts closed, a sub-assembly open)
 * · query: the search text. → rows [{ kind, id, name, depth, insts: [instance ids it stands for], open (groups), path: [group ids above] }]
 */
export function asmRows(flat, names, { flipped = new Set(), query = '', patterns = null, groups = null, fields = null } = {}) {
  const q = compile(query.trim());   // 0.14 MW.386: `*` `?` wildcards; `fields(kind, id)` → more texts of a part to look in
  let nodes = fold(nest(flat, names), '', patterns, groups);
  if (q) nodes = find(nodes, q, (n) => [n.name, ...(fields && n.kind === 'inst' ? fields(n.kind, n.id) : [])]);
  const out = [];
  const walk = (list, depth, path) => {
    for (const n of list) {
      const group = n.kind !== 'inst', open = group && (!!q || (n.kind === 'sub' || n.kind === 'pattern' || n.kind === 'rigid') !== flipped.has(n.id));
      out.push({ kind: n.kind, id: n.id, name: n.name, depth, path, insts: n.all || members(n), ...(group ? { open } : {}) });   // all: the eye of a searched group still means the whole group
      if (open) walk(n.kids, depth + 1, [...path, n.id]);
    }
  };
  walk(nodes, 0, []);
  return out;
}

/** The flips that open every group above an instance (so a part picked in the view shows in the list). */
export function revealFlips(flat, names, instId, flipped, patterns = null, groups = null) {
  const next = new Set(flipped);
  const walk = (list, above) => {
    for (const n of list) {
      if (n.kind === 'inst' && n.id === instId) { for (const g of above) if (g.kind === 'sub' || g.kind === 'pattern' || g.kind === 'rigid') next.delete(g.id); else next.add(g.id); return true; }
      if (walk(n.kids, [...above, n])) return true;
    }
    return false;
  };
  walk(fold(nest(flat, names), '', patterns, groups), []);
  return next;
}
