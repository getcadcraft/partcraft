/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bom-marks.js — 0.14 MW.373: the two marks of the parts list and the list read as a folding tree (DOM-free).
 *
 *   asm.parts[pid].bomOut = true           a part left out of the parts list (no row, not in the totals)
 *   asm.subs[i].bomOne = true              a sub-assembly listed as one item (its inner parts are no rows)
 *   asm.subs[i].bomOut = true              a sub-assembly left out
 * All three are read back by bom.js readPartProps and asm-sub-read.js readSubs; no file version change (an older PartCraft drops them).
 *
 *   setPartOut(asm, pid, on) · setSubMark(asm, gid, 'one' | 'out', on)      → true when something changed
 *   listTree(asm, builds) → [{ key, parent: key | null, depth, kind: 'part' | 'sub', name, qty, item, number, massEach, massTotal,
 *       insts: [instance ids the row stands for], one, pid?, gids? }]   the list as a tree: sub-assemblies with their parts under them
 *   leftOutText(asm) → [{ kind, id, name, qty }]  (bom.js leftOutItems)
 */
import { bomTree, subById } from './asm-sub.js';
import { subTree } from './asm-sub-read.js';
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
    const node = { key: 'r' + r.item, item: r.item, parent: parent?.key || null, depth: r.level, kind: r.kind, name: r.name, qty: r.qty, total: r.total, number: r.number, massEach: r.massEach, massTotal: r.massTotal, one: !!r.one };
    if (r.kind === 'sub') { node.gids = r.subs; node.insts = members(r.subs).filter((id) => !asm.instances.find((i) => i.id === id)?.out); }
    else {
      node.pid = r.pid;
      node.insts = parent ? under(parent.gids, r.pid) : asm.instances.filter((i) => i.part === r.pid && !i.sub).map((i) => i.id);
    }
    byItem.set(r.item, node); out.push(node);
  }
  return out;
}
