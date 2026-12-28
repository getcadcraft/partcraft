/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bom-marks.js — 0.14 MW.373: the two marks of the parts list and the list read as a folding tree (DOM-free).
 *
 *   asm.parts[pid].bomOut = true           a part left out of the parts list (no row, not in the totals)
 *   asm.subs[i].bomOne = true              a sub-assembly listed as one item (its inner parts are no rows)
 *   asm.subs[i].bomOut = true              a sub-assembly left out
 *   asm.subs[i].bomNumber = 'text'         0.15: the part number of a sub-assembly listed as one item (its line's Part number column)
 * All three are read back by bom.js readPartProps and asm-sub-read.js readSubs; no file version change (an older PartCraft drops them).
 *
 *   setPartOut(asm, pid, on) · setSubMark(asm, gid, 'one' | 'out', on)      → true when something changed
 *   listTree(asm, builds) → [{ key, parent: key | null, depth, kind: 'part' | 'sub', name, qty, item, number, massEach, massTotal,
 *       insts: [instance ids the row stands for], one, pid?, gids? }]   the list as a tree: sub-assemblies with their parts under them
 *   leftOutText(asm) → [{ kind, id, name, qty }]  (bom.js leftOutItems)
 *
 * Restructure (the tree's drag): planMove(asm, builds, instId, gid | null) checks and throws the reason in words, changing nothing;
 * movePart(…) then does it. The part keeps its place; joints stay, each owned by the innermost sub-assembly holding both ends.
 * 0.15: planMoveSub / moveSub do the same for a whole sub-assembly (into another one, or out to the top): it keeps its parts, joints and ties, and is refused
 * into itself or what is inside it, into a linked file, past the depth limit, or when it is all that its sub-assembly holds.
 * Refused: linked files, pattern / mirror / hole-set parts, the only part of a sub-assembly, a move that would hold a part twice
 * or move anything. isLinked(asm, gid) → true when the sub-assembly (or one around it) comes from a linked file.
 *
 * 0.15 MW.765 (the line menu): asm.emptySubs = [{ id, name, parent }] are sub-assemblies with no parts yet (no file version change:
 * an older PartCraft drops them). The first part that arrives makes one a sub-assembly of asm.subs (planMove / movePart take its id).
 *   addEmptySub(asm, parentGid | null) → the new one · removeEmptySub(asm, id) · emptyById(asm, id)
 *   setHidden(asm, instIds, hidden) → how many changed (the view's own instances[].hidden)
 */
import { bomTree, subById, nextName } from './asm-sub.js';
import { subTree, subMembers, subPath, subTies, MAX_SUBS, MAX_SUB_DEPTH } from './asm-sub-read.js';
import { heldTies } from './asm-groups.js';
import { placeAll, rigidInverse } from './assembly.js';
import * as V from './vec.js';
import { t } from './i18n.js';
import { leftOutItems } from './bom.js';

export { leftOutItems as leftOutText };

export function setPartOut(asm, pid, on) {
  const p = asm.parts[pid];
  if (!p) throw new Error('No such part: ' + pid);   // i18n-ignore: programmer guard / assistant-tool error, the app's own UI never passes a bad id
  if (!!p.bomOut === !!on) return false;
  if (on) p.bomOut = true; else delete p.bomOut;
  return true;
}
export function setSubMark(asm, gid, which, on) {
  const g = subById(asm, gid);
  if (!g) throw new Error('No such sub-assembly: ' + gid);   // i18n-ignore: programmer guard / assistant-tool error, the app's own UI never passes a bad id
  const key = which === 'one' ? 'bomOne' : which === 'out' ? 'bomOut' : null;
  if (!key) throw new Error('Mark is one or out.');   // i18n-ignore: programmer guard / assistant-tool error, the app's own UI never passes a bad id
  if (!!g[key] === !!on) return false;
  if (on) g[key] = true; else delete g[key];
  return true;
}

/**
 * 0.15 MW.373: a sub-assembly listed as one item has a part number of its own (asm.subs[i].bomNumber, up to 40 characters, no version change).
 * Empty clears it. → true when something changed. Set it on every copy that is the same line (sameSubs), as the marks are.
 */
export function setSubNumber(asm, gid, text) {
  const g = subById(asm, gid);
  if (!g) throw new Error('No such sub-assembly: ' + gid);   // i18n-ignore: programmer guard / assistant-tool error, the app's own UI never passes a bad id
  const v = String(text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 40);
  if ((g.bomNumber || '') === v) return false;
  if (v) g.bomNumber = v; else delete g.bomNumber;
  return true;
}

/** The copies of a sub-assembly that are the same line of the list (same source name, same parts): a mark set on one is set on all. */
export function sameSubs(asm, gid) {
  const sig = (g) => (g.source?.name || g.name) + '|' + asm.instances.filter((i) => i.sub && subTree(asm, g.id).has(i.sub)).map((i) => i.part).sort().join(',');
  const g = subById(asm, gid);
  if (!g) return [gid];
  const mine = sig(g);
  return (asm.subs || []).filter((x) => sig(x) === mine).map((x) => x.id);
}

/** The parts list as a tree (bom-tree rows, indented), with the placed copies each row stands for. */
export function listTree(asm, builds) {
  const rows = bomTree(asm, builds, 'indented');
  const out = [], byItem = new Map();
  const under = (gids, pid) => {
    const set = new Set(); for (const g of gids) for (const x of subTree(asm, g)) set.add(x);
    return asm.instances.filter((i) => i.part === pid && i.sub && set.has(i.sub)).map((i) => i.id);
  };
  const members = (gids) => { const set = new Set(); for (const g of gids) for (const x of subTree(asm, g)) set.add(x); return asm.instances.filter((i) => i.sub && set.has(i.sub)).map((i) => i.id); };
  for (const r of rows) {
    const cut = r.item.lastIndexOf('.'), parent = cut < 0 ? null : byItem.get(r.item.slice(0, cut)) || null;
    const node = { key: 'r' + r.item, item: r.item, parent: parent?.key || null, depth: r.level, kind: r.kind, name: r.name, qty: r.qty, total: r.total, number: r.number, massEach: r.massEach, massTotal: r.massTotal, one: !!r.one, ...(r.pipe ? { pipe: r.pipe } : {}) };
    if (r.kind === 'sub') { node.gids = r.subs; node.insts = members(r.subs).filter((id) => !asm.instances.find((i) => i.id === id)?.out); }
    else {
      node.pid = r.pid;
      node.insts = parent ? under(parent.gids, r.pid) : asm.instances.filter((i) => i.part === r.pid && !i.sub).map((i) => i.id);
    }
    byItem.set(r.item, node); out.push(node);
  }
  for (const e of asm.emptySubs || []) {   // MW.765: under its parent's last row; not in the parts list or the CSV (nothing in it)
    const at = e.parent ? out.findIndex((n) => n.gids?.includes(e.parent)) : -1;
    if (e.parent && at < 0) continue;   // the sub-assembly around it is left out of the list
    const parent = at < 0 ? null : out[at];
    let end = at < 0 ? out.length : at + 1;
    while (parent && end < out.length && out[end].depth > parent.depth) end++;
    out.splice(end, 0, { key: 'e' + e.id, item: 'e' + e.id, parent: parent?.key || null, depth: parent ? parent.depth + 1 : 0, kind: 'sub', empty: true, name: e.name, qty: 0, total: 0, number: '', massEach: null, massTotal: null, one: false, gids: [e.id], insts: [] });
  }
  return out;
}

// ---------------------------------------------------------------- 0.15 MW.373: a whole sub-assembly moved in the tree
const subHeight = (asm, gid) => 1 + Math.max(0, ...(asm.subs || []).filter((x) => x.parent === gid).map((x) => subHeight(asm, x.id)));

function applyMoveSub(asm, gid, target, world) {
  for (const i of asm.instances) if (world.has(i.id)) i.place = [...world.get(i.id)];
  const g = subById(asm, gid);
  const before = g.parent ? subPath(asm, g.parent) : [];
  g.parent = target || null;
  const after = target ? subPath(asm, target) : [];
  const inside = subTree(asm, gid), byId = new Map(asm.instances.map((i) => [i.id, i])), touched = new Set();
  for (const j of asm.joints) {   // a joint with an end in the moved group is owned by the innermost group holding both ends, as it was after a part moved
    if (!inside.has(byId.get(j.a.inst)?.sub) && !inside.has(byId.get(j.b.inst)?.sub)) continue;
    touched.add(j.id);
    reown(asm, j, common(asm, byId.get(j.a.inst).sub, byId.get(j.b.inst).sub), 60);
  }
  for (const c of asm.couplings || []) {
    if (!touched.has(c.driver.joint) && !touched.has(c.driven.joint)) continue;
    const at = (id) => asm.joints.find((j) => j.id === id)?.sub;
    reown(asm, c, common(asm, at(c.driver.joint), at(c.driven.joint)), 60);
  }
  retie(asm, world, [...new Set([...before, ...after])]);
}

/** Why the sub-assembly cannot go there (into `target`, a sub-assembly id; null = the top of the assembly), thrown in words; else → { world }. Changes nothing. */
export function planMoveSub(asm, builds, gid, target = null) {
  const g = subById(asm, gid);
  if (!g || (target && !subById(asm, target))) throw new Error(emptyById(asm, target) ? t('mw373.err.sub_empty') : t('asm.sub.err.gone'));
  if ((g.parent || null) === (target || null)) throw new Error(t('mw373.err.sub_there', { name: g.name }));
  if (target && subPath(asm, target).includes(g)) throw new Error(t('mw373.err.sub_self', { name: g.name }));
  for (const x of [gid, target]) if (x && isLinked(asm, x)) throw new Error(t('mw373.err.linked', { name: subById(asm, x).name }));
  if ((target ? subPath(asm, target).length : 0) + subHeight(asm, gid) > MAX_SUB_DEPTH) throw new Error(t('mw373.err.sub_deep', { name: g.name }));
  const mine = subMembers(asm, gid).length, old = g.parent;
  if (old && subMembers(asm, old).length === mine) throw new Error(t('mw373.err.only', { name: g.name, sub: subById(asm, old).name }));
  const world = placeAll(asm, builds).world;
  const next = structuredClone(asm);
  applyMoveSub(next, gid, target, world);
  if (loopCount(next) > loopCount(asm)) throw new Error(t('mw373.err.twice', { name: g.name }));
  const now = placeAll(next, builds).world;
  for (const [id, m] of world) if (!now.get(id) || m.some((v, k) => Math.abs(v - now.get(id)[k]) > 1e-6)) throw new Error(t('mw373.err.moves', { name: g.name }));
  return { world };
}
/** → true. Throws as planMoveSub does, before anything changes. Every part keeps its place; the group's own parts, joints and ties come with it. */
export function moveSub(asm, builds, gid, target = null) {
  applyMoveSub(asm, gid, target, planMoveSub(asm, builds, gid, target).world);
  return true;
}

// ---------------------------------------------------------------- 0.15 MW.765: empty sub-assemblies and Hide / Show
export const emptyById = (asm, id) => (asm.emptySubs || []).find((e) => e.id === id) || null;
export function addEmptySub(asm, parent = null) {
  if (parent && (!subById(asm, parent) || isLinked(asm, parent))) throw new Error(t('asm.sub.err.gone'));
  if ((asm.subs?.length || 0) + (asm.emptySubs?.length || 0) >= MAX_SUBS) throw new Error(t('asm.sub.err.many', { max: MAX_SUBS }));
  if (parent && subPath(asm, parent).length >= MAX_SUB_DEPTH) throw new Error(t('asm.sub.err.deep', { max: MAX_SUB_DEPTH }));
  const e = { id: 'g' + asm.seq++, name: nextName(asm, t('mw765.sub_name')), parent: parent || null };
  (asm.emptySubs ||= []).push(e);
  return e;
}
export function removeEmptySub(asm, id) {
  if (!emptyById(asm, id)) return false;
  asm.emptySubs = asm.emptySubs.filter((e) => e.id !== id);
  if (!asm.emptySubs.length) delete asm.emptySubs;
  return true;
}
/** An empty sub-assembly gets its first part: it becomes a record of asm.subs. */
function fill(asm, gid, instId) {
  const e = emptyById(asm, gid);
  if (!e) return;
  removeEmptySub(asm, gid);
  (asm.subs ||= []).push({ id: e.id, name: e.name, parent: e.parent, root: instId, ties: {}, source: { name: '', hash: '' }, map: { insts: {}, joints: {}, subs: {} } });
}
export function setHidden(asm, ids, hidden) {
  let n = 0;
  for (const i of asm.instances) {
    if (!ids.includes(i.id) || !!i.hidden === !!hidden) continue;
    if (hidden) i.hidden = true; else delete i.hidden;
    n++;
  }
  return n;
}

// ---------------------------------------------------------------- restructure: a part into or out of a sub-assembly of this file
export const isLinked = (asm, gid) => subPath(asm, gid).some((g) => g.source?.linked);

function joiner(ids) {
  const up = new Map(ids.map((id) => [id, id]));
  const find = (x) => { while (up.get(x) !== x) { up.set(x, up.get(up.get(x))); x = up.get(x); } return x; };
  return { find, join: (a, b) => { const p = find(a), q = find(b); if (p === q) return false; up.set(p, q); return true; } };
}
/** How many joints and rigid ties close a loop (a part held twice). */
function loopCount(asm) {
  const u = joiner(asm.instances.map((i) => i.id));
  return [...asm.joints.map((j) => [j.a.inst, j.b.inst]), ...heldTies(asm).map((x) => [x.a, x.b])].filter(([a, b]) => !u.join(a, b)).length;
}
/** The innermost group holding both → id | undefined (the top assembly). */
function common(asm, a, b) {
  const p = subPath(asm, a), q = subPath(asm, b);
  let n = 0;
  while (n < p.length && p[n] === q[n]) n++;
  return n ? p[n - 1].id : undefined;
}
/** Give a part, joint or coupling its new owner, and the owner's name in front of its own (renameSub follows that prefix). */
function reown(asm, x, gid, max) {
  if (x.sub === gid) return;
  const was = x.sub && subById(asm, x.sub)?.name, to = gid && subById(asm, gid).name;
  if (was && x.name.startsWith(was + ' / ')) x.name = x.name.slice(was.length + 3);
  if (to) { const s = to + ' / ' + x.name; x.name = s.length > max ? '…' + s.slice(s.length - max + 1) : s; }
  if (gid) x.sub = gid; else delete x.sub;
}

function applyMove(asm, instId, target, world) {
  for (const i of asm.instances) if (world.has(i.id)) i.place = [...world.get(i.id)];
  const inst = asm.instances.find((i) => i.id === instId);
  if (target) fill(asm, target, instId);   // MW.765
  const before = subPath(asm, inst.sub), after = target ? subPath(asm, target) : [];
  reown(asm, inst, target || undefined, 80);
  for (const g of before) if (!after.includes(g)) for (const [from, to] of Object.entries(g.map?.insts || {})) if (to === instId) delete g.map.insts[from];
  const byId = new Map(asm.instances.map((i) => [i.id, i])), touched = new Set();
  for (const j of asm.joints) {
    if (j.a.inst !== instId && j.b.inst !== instId) continue;
    touched.add(j.id);
    reown(asm, j, common(asm, byId.get(j.a.inst).sub, byId.get(j.b.inst).sub), 60);
  }
  for (const c of asm.couplings || []) {
    if (!touched.has(c.driver.joint) && !touched.has(c.driven.joint)) continue;
    const at = (id) => asm.joints.find((j) => j.id === id)?.sub;
    reown(asm, c, common(asm, at(c.driver.joint), at(c.driven.joint)), 60);
  }
  retie(asm, world, [...new Set([...before, ...after])]);
}

/** The rigid ties of every sub-assembly in `groups`, the inner ones first: one tie for each island its joints leave loose (`world`: where every part stood before the change). */
function retie(asm, world, groups) {
  const affected = [...groups].sort((a, b) => subPath(asm, b.id).length - subPath(asm, a.id).length);
  for (const g of affected) {
    const members = subMembers(asm, g.id), ids = new Set(members.map((i) => i.id)), tree = subTree(asm, g.id);
    const root = ids.has(g.root) ? g.root : members[0].id;
    const u = joiner([...ids]);
    for (const j of asm.joints) if (j.sub && tree.has(j.sub) && ids.has(j.a.inst) && ids.has(j.b.inst)) u.join(j.a.inst, j.b.inst);
    for (const x of subTies(asm)) if (x.sub !== g.id && tree.has(x.sub)) u.join(x.a, x.b);
    for (const x of heldTies(asm)) if (!x.id.startsWith('tie:') && ids.has(x.a) && ids.has(x.b)) u.join(x.a, x.b);
    const base = rigidInverse(world.get(root)), ties = {};
    for (const i of [...members.filter((m) => g.ties[m.id]), ...members]) if (u.join(i.id, root)) ties[i.id] = V.matMul(base, world.get(i.id));
    g.root = root; g.ties = ties;
  }
}

/** Why the part cannot go there, thrown in words; else → { world } (where everything is now). Changes nothing. */
export function planMove(asm, builds, instId, target = null) {
  const inst = asm.instances.find((i) => i.id === instId);
  const empty = target ? emptyById(asm, target) : null;
  if (!inst || (target && !empty && !subById(asm, target))) throw new Error(t('asm.sub.err.gone'));
  if ((inst.sub || null) === target) throw new Error(t('mw373.err.there', { name: inst.name }));
  const holder = empty ? empty.parent : target;
  for (const gid of [inst.sub, holder]) if (gid && isLinked(asm, gid)) throw new Error(t('mw373.err.linked', { name: subById(asm, gid).name }));
  const derived = inst.pat || inst.mir || inst.hs || (asm.patterns || []).some((p) => p.source === instId) || (asm.mirrors || []).some((m) => m.source === instId) || (asm.holeSets || []).some((s) => s.repeat?.source === instId);
  if (derived) throw new Error(t('mw373.err.derived', { name: inst.name }));
  const stays = holder ? subPath(asm, holder) : [];
  for (const g of subPath(asm, inst.sub)) if (!stays.includes(g) && subMembers(asm, g.id).length === 1) throw new Error(t('mw373.err.only', { name: inst.name, sub: g.name }));
  const world = placeAll(asm, builds).world;
  const next = structuredClone(asm);
  applyMove(next, instId, target, world);
  if (loopCount(next) > loopCount(asm)) throw new Error(t('mw373.err.twice', { name: inst.name }));
  const now = placeAll(next, builds).world;
  for (const [id, m] of world) if (!now.get(id) || m.some((v, k) => Math.abs(v - now.get(id)[k]) > 1e-6)) throw new Error(t('mw373.err.moves', { name: inst.name }));
  return { world };
}
/** → true. Throws as planMove does, before anything changes. */
export function movePart(asm, builds, instId, target = null) {
  applyMove(asm, instId, target, planMove(asm, builds, instId, target).world);
  return true;
}
