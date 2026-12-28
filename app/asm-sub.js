/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-sub.js — sub-assemblies: an assembly inside an assembly (0.12 ORS4.4). DOM-free.
 *
 * The parts of a sub-assembly are ordinary entries of asm.instances and its joints ordinary entries of asm.joints, so placing, clash
 * checks, motion, the parts list and every export see them like any other part. What makes them a sub-assembly:
 *   asm.subs = [{ id: 'g<n>', name ('Gearbox<1>'), parent: 'g<n>' | null,
 *                 root: instance id              its first (grounded) part in its own file
 *                 ties: { instance id: matrix }  a part none of the sub-assembly's own joints ties to the root keeps its place beside it
 *                 source: { name, hash, parts, linked?: true, file? }   where it came from; hash of that file's parts and joints;
 *                                                parts = hash of the part definitions as they came in (to see edits made here)
 *                 map: { insts, joints, subs: { id in the source file: id here } }  an update keeps the ids, so joints made here stay }]
 *   instance.sub, joint.sub, coupling.sub = the innermost sub-assembly it belongs to (absent = the top assembly)
 *
 * Its own joints stay joints, so each occurrence moves on its own (a gearbox turns inside the machine). A joint made in the assembly
 * to any one of its parts places the whole sub-assembly.
 * An embedded sub-assembly is a copy. A LINKED one is a copy too (the file still opens by itself) that remembers its file: "Update
 * from the file" reads that file again and replaces the copy, keeping the ids, so the joints made to it stay. A web page cannot watch
 * a file on disk: the person chooses the file again (nothing updates by itself).
 *
 *   insertSub(asm, src, { at, linked, file }) → group           src = A.readAssembly(…)
 *   extractSub(asm, gid) → an assembly of just that group        copySub(asm, gid, at) → another occurrence
 *   updateSub(asm, gid, src) → { changed, added, removed, lostJoints: [names], lostCouplings }
 *   unlinkSub · renameSub · dissolveSub(asm, gid, world) · removeSub(asm, gid)
 *   sourceHash(src) · editedHere(asm, gid) · treeRows(asm) → [{ kind: 'sub' | 'inst', id, depth }]
 *   bomTree(asm, builds, 'top' | 'indented') → rows        bomTreeCsv(rows)
 */
import * as A from './assembly.js';
import * as V from './vec.js';
import { toJSON as partJSON, readPart } from './part.js';
import { bomRows, csvCell, listing } from './bom.js';
import { subById, subTree, subMembers, subTies, dropFromSubs, MAX_SUBS, MAX_SUB_DEPTH, subPath, topSub } from './asm-sub-read.js';
import { pruneCouplings, applyCouplings } from './asm-couple.js';
import { carryGroups, groupsOfSub, dropFromGroups } from './asm-groups.js';   // 0.14 MW.366: rigid groups travel with a sub-assembly
import { t } from './i18n.js';

export { subById, subTree, subMembers, subTies, subPath, topSub };

export const MAX_PARTS = 200;   // assembly.js readAssembly: part definitions in one file
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** JSON with every object's keys in order, so two ways of writing the same thing compare alike. */
const stable = (v) => (Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v) ?? 'null');
/** FNV-1a, 64 bits, as 16 hex digits: tells two versions of a file apart (not a security check). */
function fnv(s) {
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < s.length; i++) h = ((h ^ BigInt(s.charCodeAt(i))) * 0x100000001b3n) & 0xffffffffffffffffn;
  return h.toString(16).padStart(16, '0');
}
/** A part definition as a key: two inserts of the same part share one entry (one line in the parts list). */
function partKey(p) {
  let part = p.part;
  try { part = JSON.parse(partJSON(readPart(p.part))); } catch { /* compared as it is */ }
  return stable({ name: p.name, part, number: p.number, description: p.description, supplier: p.supplier, orderNo: p.orderNo, material: p.material, ...(p.cfg ? { cfg: p.cfg } : {}) });   // 0.14 MW.245: two configurations are two parts
}

/** The hash of what a file contributes as a sub-assembly: its parts, placed copies, joints, couplings and its own sub-assemblies. */
export function sourceHash(src) {
  const parts = Object.fromEntries(Object.entries(src.parts).map(([pid, p]) => [pid, partKey(p)]));
  return fnv(stable({ parts, instances: src.instances, joints: src.joints, couplings: src.couplings || [], subs: (src.subs || []).map((g) => ({ id: g.id, parent: g.parent, root: g.root, ties: g.ties })) }));
}
/** The same hash for any JSON value (0.14 MW.359: a part file's). */
export const hashOf = (v) => fnv(stable(v));
const partsHash = (asm, members) => fnv([...new Set(members.map((i) => partKey(asm.parts[i.part])))].sort().join('\n'));
/** Has a part of the sub-assembly been edited in this assembly since it came in? (An update would put the file's part back.) */
export function editedHere(asm, gid) {
  const g = subById(asm, gid);
  return !!g?.source?.parts && partsHash(asm, subMembers(asm, gid)) !== g.source.parts;
}

const clip = (s, n) => (s.length > n ? '…' + s.slice(s.length - n + 1) : s);
/** The name shown for a member: the occurrence, then the name in its own file. */
const memberName = (group, name, max) => clip(group + ' / ' + name, max);
const plainName = (group, name) => (name.startsWith(group + ' / ') ? name.slice(group.length + 3) : name);
const baseName = (name) => name.replace(/<\d+>$/, '');
export function nextName(asm, base) {
  const used = new Set([...(asm.subs || []), ...(asm.emptySubs || [])].map((g) => g.name));   // empties: 0.15 MW.765
  for (let n = 1; ; n++) { const s = clip(base, 60) + '<' + n + '>'; if (!used.has(s)) return s; }
}

/** The depth of the deepest group inside a source assembly. */
const depthOf = (src) => Math.max(0, ...(src.subs || []).map((g) => subPath(src, g.id).length));

function checkRoom(asm, src, replacing = null) {
  if (!src?.instances?.length) throw new Error(t('asm.sub.err.empty'));
  if (depthOf(src) + 1 > MAX_SUB_DEPTH) throw new Error(t('asm.sub.err.deep', { max: MAX_SUB_DEPTH }));
  const going = replacing ? subMembers(asm, replacing).length : 0;
  if (asm.instances.length - going + src.instances.length > A.MAX_INSTANCES) throw new Error(t('model.assembly.file.too_many_instances', { n: (asm.instances.length - going + src.instances.length).toLocaleString('en-US'), max: A.MAX_INSTANCES.toLocaleString('en-US') }));
  if ((asm.subs?.length || 0) + (src.subs?.length || 0) + 1 > MAX_SUBS) throw new Error(t('asm.sub.err.many', { max: MAX_SUBS }));
}

/**
 * Put a source assembly's parts, joints, couplings and groups into `asm` as the content of group `g`. `at` moves the whole of it.
 * `keep` = maps from an earlier import (an update): the same source id gets the same id here. → the new instances (not yet in asm)
 */
function merge(asm, src, g, at, keep = null) {
  const have = new Map(Object.entries(asm.parts).map(([pid, p]) => [partKey(p), pid]));
  const partMap = new Map(), added = {};
  for (const [pid, p] of Object.entries(src.parts)) {
    const key = partKey(p);
    let to = have.get(key);
    if (!to) {
      to = 'p' + asm.seq++;
      added[to] = JSON.parse(JSON.stringify(p));
      have.set(key, to);
    }
    partMap.set(pid, to);
  }
  if (Object.keys(asm.parts).length + Object.keys(added).length > MAX_PARTS) throw new Error(t('asm.sub.err.parts', { max: MAX_PARTS }));
  Object.assign(asm.parts, added);
  const idFor = (kind, letter, from) => keep?.[kind]?.[from] || letter + asm.seq++;
  const gm = new Map((src.subs || []).map((s) => [s.id, idFor('subs', 'g', s.id)]));
  const im = new Map(src.instances.map((i) => [i.id, idFor('insts', 'i', i.id)]));
  const jm = new Map(src.joints.map((j) => [j.id, idFor('joints', 'j', j.id)]));
  const groupOf = (x) => (x.sub ? gm.get(x.sub) : g.id);
  const insts = src.instances.map((i) => ({ id: im.get(i.id), part: partMap.get(i.part), name: memberName(g.name, i.name, 80), place: V.matMul(at, i.place), sub: groupOf(i) }));
  const end = (e) => ({ ...JSON.parse(JSON.stringify(e)), inst: im.get(e.inst) });
  const joints = src.joints.map((j) => ({ ...JSON.parse(JSON.stringify(j)), id: jm.get(j.id), name: memberName(g.name, j.name, 60), a: end(j.a), b: end(j.b), sub: groupOf(j) }));
  const couplings = (src.couplings || []).map((c) => ({ ...JSON.parse(JSON.stringify(c)), id: 'c' + asm.seq++, name: memberName(g.name, c.name, 60), driver: { joint: jm.get(c.driver.joint), key: c.driver.key }, driven: { joint: jm.get(c.driven.joint), key: c.driven.key }, sub: groupOf(c) }));
  const composed = (m, to) => Object.fromEntries(Object.entries(m || {}).filter(([, v]) => to.has(v)).map(([k, v]) => [k, to.get(v)]));
  const inner = (src.subs || []).map((s) => ({ id: gm.get(s.id), name: memberName(g.name, s.name, 80), parent: s.parent ? gm.get(s.parent) : g.id, root: im.get(s.root),
    ties: Object.fromEntries(Object.entries(s.ties).map(([id, rel]) => [im.get(id), [...rel]])), source: { ...s.source }, ...(s.talk ? { talk: copyTalk(s.talk) } : {}), ...(s.gen ? { gen: copyTalk(s.gen) } : {}), map: { insts: composed(s.map?.insts, im), joints: composed(s.map?.joints, jm), subs: composed(s.map?.subs, gm) } }));

  // the rigid ties: a part (or an island of joined parts) the source's joints and inner ties do not connect to its first part
  const ground = src.instances[0];
  const up = new Map(src.instances.map((i) => [i.id, i.id]));
  const find = (x) => { while (up.get(x) !== x) { up.set(x, up.get(up.get(x))); x = up.get(x); } return x; };
  for (const j of src.joints) up.set(find(j.a.inst), find(j.b.inst));
  for (const tie of subTies(src)) up.set(find(tie.a), find(tie.b));
  const tied = new Set([find(ground.id)]), ties = {};
  const back = A.rigidInverse(ground.place);
  for (const i of src.instances) {
    const r = find(i.id);
    if (tied.has(r)) continue;
    tied.add(r);
    ties[im.get(i.id)] = V.matMul(back, i.place);
  }
  g.root = im.get(ground.id);
  g.ties = ties;
  g.map = { insts: Object.fromEntries(im), joints: Object.fromEntries(jm), subs: Object.fromEntries(gm) };
  return { insts, joints, couplings, inner };
}

// 0.16 MW.1502: a sub-assembly carries the conversation its file keeps; it is read only here
const copyTalk = (v) => JSON.parse(JSON.stringify(v));
/** The file's conversation put on the group (or taken off when the file has none). */
function carryTalk(g, src) { if (src.talk) g.talk = copyTalk(src.talk); else delete g.talk; }
/** Is the group's conversation the one this file holds? (A file whose conversation alone changed is still to be read again.) */
export const sameTalk = (asm, gid, src) => JSON.stringify(subById(asm, gid)?.talk || null) === JSON.stringify(src.talk || null);

/** An assembly put into this one as one sub-assembly. `at` = where its frame goes (a column-major matrix). → the new group */
export function insertSub(asm, src, { at = IDENT, linked = false, file = '' } = {}) {
  checkRoom(asm, src);
  const g = { id: 'g' + asm.seq++, name: nextName(asm, src.name || 'Sub-assembly'), parent: null, root: null, ties: {}, source: { name: src.name || '', hash: sourceHash(src) }, map: {} };   // i18n-ignore: a default name saved in the file (data)
  if (linked) { g.source.linked = true; g.source.file = String(file).slice(0, 200); }
  carryTalk(g, src);
  const m = merge(asm, src, g, at);
  (asm.subs ||= []).push(g, ...m.inner);
  asm.instances.push(...m.insts);
  asm.joints.push(...m.joints);
  if (m.couplings.length) (asm.couplings ||= []).push(...m.couplings);
  g.source.parts = partsHash(asm, subMembers(asm, g.id));
  carryGroups(asm, src, g.map.insts);   // MW.366: a rigid group made inside it holds its parts here too
  return g;
}

/** One sub-assembly as an assembly of its own (its parts, its own joints, couplings and inner groups), ids as they are here. */
export function extractSub(asm, gid) {
  const g = subById(asm, gid);
  if (!g) throw new Error(t('asm.sub.err.gone'));
  const tree = subTree(asm, gid);
  const members = subMembers(asm, gid);
  const root = members.find((i) => i.id === g.root) || members[0];
  const out = A.newAssembly(baseName(plainParent(asm, g)));
  out.seq = asm.seq;
  if (g.talk) out.talk = copyTalk(g.talk);   // MW.1502: its conversation goes into its own file
  const down = (x) => { const c = JSON.parse(JSON.stringify(x)); c.name = plainName(g.name, c.name); if (c.sub === gid) delete c.sub; return c; };
  // the parts the group's own ties hold come first: an island of joined parts is then held by the same part when it is put in again
  const order = [root, ...members.filter((i) => i !== root && g.ties[i.id]), ...members.filter((i) => i !== root && !g.ties[i.id])];
  out.instances = order.map((i) => { const c = down(i); if (g.ties[i.id]) c.place = V.matMul(root.place, g.ties[i.id]); return c; });
  for (const i of out.instances) out.parts[i.part] = JSON.parse(JSON.stringify(asm.parts[i.part]));
  out.joints = asm.joints.filter((j) => j.sub && tree.has(j.sub)).map(down);
  const cps = (asm.couplings || []).filter((c) => c.sub && tree.has(c.sub)).map(down);
  if (cps.length) out.couplings = cps;
  const inner = asm.subs.filter((s) => s.id !== gid && tree.has(s.id)).map((s) => { const c = down(s); if (c.parent === gid) c.parent = null; return c; });
  if (inner.length) out.subs = inner;
  const grps = groupsOfSub(asm, new Set(members.map((i) => i.id)));   // MW.366
  if (grps.length) out.groups = grps;
  return out;
}
const plainParent = (asm, g) => (g.parent ? plainName(subById(asm, g.parent)?.name || '', g.name) : g.name);

/** Another occurrence of a sub-assembly (as it is here, joint values and all). → the new group */
export function copySub(asm, gid, at = IDENT) {
  const g = subById(asm, gid);
  const src = extractSub(asm, gid);
  const copy = insertSub(asm, src, { at, linked: !!g.source.linked, file: g.source.file || '' });
  copy.source = { ...g.source };
  if (g.gen) copy.gen = copyTalk(g.gen);   // MW.1669: the copy can be built again too
  // the maps go from the ORIGINAL file's ids, so a linked copy updates like the first
  for (const kind of ['insts', 'joints', 'subs']) copy.map[kind] = Object.fromEntries(Object.entries(g.map?.[kind] || {}).filter(([, here]) => copy.map[kind][here]).map(([from, here]) => [from, copy.map[kind][here]]));
  return copy;
}

/** Take instances (and what hangs on them) out of the assembly, keeping the others. */
function takeOut(asm, ids) {
  asm.instances = asm.instances.filter((i) => !ids.has(i.id));
  for (const v of asm.views || []) v.steps = v.steps.map((s) => ({ ...s, insts: s.insts.filter((i) => !ids.has(i)) })).filter((s) => s.insts.length);
  if (asm.clashFilter) {
    asm.clashFilter.pairs = asm.clashFilter.pairs.filter(([a, b]) => !ids.has(a) && !ids.has(b));
    if (!asm.clashFilter.hide.length && !asm.clashFilter.pairs.length) delete asm.clashFilter;
  }
  for (const s of asm.stackups || []) for (const l of s.links) if (ids.has(l.inst)) l.inst = null;
}
function dropUnusedParts(asm) {
  const used = new Set(asm.instances.map((i) => i.part));
  for (const pid of Object.keys(asm.parts)) if (!used.has(pid)) delete asm.parts[pid];
}

/**
 * Read a sub-assembly's file again: its content is replaced by the file's. Parts, joints and inner groups that were there before keep
 * their ids (by their ids in the file), so joints made to them here stay. Its own joint values and part edits made here are replaced
 * by the file's. Joints made here to a part the file no longer has are removed and named in the answer.
 */
export function updateSub(asm, gid, src) {
  const g = subById(asm, gid);
  if (!g) throw new Error(t('asm.sub.err.gone'));
  if (g.parent) throw new Error(t('asm.sub.err.inner'));   // an inner one changes with the one around it
  checkRoom(asm, src, gid);
  const hash = sourceHash(src);
  const tree = subTree(asm, gid);
  const old = subMembers(asm, gid);
  const root = old.find((i) => i.id === g.root) || old[0];
  const was = new Set(old.map((i) => i.id));
  const rootWas = root.place;
  const srcRootBack = A.rigidInverse(src.instances[0].place);
  const keep = JSON.parse(JSON.stringify(g.map || {}));
  const at = V.matMul(rootWas, srcRootBack);
  const first = asm.instances.findIndex((i) => was.has(i.id));
  const grounded = asm.instances[0]?.id;
  const jointsBefore = asm.joints.map((j) => j.id);
  const m = merge(asm, src, g, at, keep);
  asm.joints = asm.joints.filter((j) => !(j.sub && tree.has(j.sub)));
  if (asm.couplings) asm.couplings = asm.couplings.filter((c) => !(c.sub && tree.has(c.sub)));
  asm.subs = asm.subs.filter((s) => s.id === gid || !tree.has(s.id));
  asm.subs.push(...m.inner);
  const now = new Set(m.insts.map((i) => i.id));
  const gone = new Set([...was].filter((id) => !now.has(id)));
  // names the person typed for a part of the sub-assembly are replaced by the file's: the file is the source
  const rest = asm.instances.filter((i) => !was.has(i.id));
  rest.splice(first, 0, ...m.insts);
  asm.instances = rest;
  if (grounded && now.has(grounded)) { const k = asm.instances.findIndex((i) => i.id === grounded); asm.instances.unshift(...asm.instances.splice(k, 1)); }
  takeOut(asm, gone);
  const lost = asm.joints.filter((j) => gone.has(j.a.inst) || gone.has(j.b.inst));
  asm.joints = asm.joints.filter((j) => !lost.includes(j));
  asm.joints.push(...m.joints);
  // joints keep their order, so a loop closes the same way as before
  const rank = new Map(jointsBefore.map((id, k) => [id, k]));
  asm.joints.sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9));
  if (m.couplings.length) (asm.couplings ||= []).push(...m.couplings);
  const lostCouplings = pruneCouplings(asm);
  dropFromGroups(asm);   // MW.366: a part the file no longer has leaves its group
  dropUnusedParts(asm);
  const changed = hash !== g.source.hash;
  carryTalk(g, src);   // MW.1502
  g.source.hash = hash;
  g.source.name = src.name || g.source.name;
  g.source.parts = partsHash(asm, subMembers(asm, gid));
  applyCouplings(asm);
  return { changed, added: [...now].filter((id) => !was.has(id)).length, removed: gone.size, lostJoints: lost.map((j) => j.name), lostCouplings };
}
export function unlinkSub(asm, gid) {
  const g = subById(asm, gid);
  if (!g) return;
  delete g.source.linked; delete g.source.file;
}

export function renameSub(asm, gid, name) {
  const g = subById(asm, gid);
  const to = String(name).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
  if (!g || !to || to === g.name) return;
  const from = g.name;
  const tree = subTree(asm, gid);
  const re = (x, max) => { if (x.name.startsWith(from + ' / ')) x.name = memberName(to, x.name.slice(from.length + 3), max); };
  for (const x of asm.instances) if (x.sub && tree.has(x.sub)) re(x, 80);
  for (const x of [...asm.joints, ...(asm.couplings || [])]) if (x.sub && tree.has(x.sub)) re(x, 60);
  for (const s of asm.subs) if (s.id !== gid && tree.has(s.id)) re(s, 80);
  g.name = to;
}

/**
 * Make a sub-assembly's parts ordinary parts of what holds it. Its joints stay. A part only a tie held stays where it is (`world` =
 * placeAll's) and is held in the sub-assembly around it, if there is one; otherwise it is free to be joined or moved by hand.
 */
export function dissolveSub(asm, gid, world) {
  const g = subById(asm, gid);
  if (!g) return;
  for (const i of subMembers(asm, gid)) if (world?.has(i.id)) i.place = [...world.get(i.id)];
  const up = g.parent ? subById(asm, g.parent) : null;
  if (up) {
    const base = world?.get(up.root) || asm.instances.find((i) => i.id === up.root)?.place || IDENT;
    for (const id of Object.keys(g.ties)) { const w = world?.get(id); if (w && id !== up.root) up.ties[id] = V.matMul(A.rigidInverse(base), w); }
  }
  for (const x of [...asm.instances, ...asm.joints, ...(asm.couplings || [])]) if (x.sub === gid) { if (g.parent) x.sub = g.parent; else delete x.sub; }
  for (const s of asm.subs) if (s.parent === gid) s.parent = g.parent;
  for (const e of asm.emptySubs || []) if (e.parent === gid) e.parent = g.parent;   // 0.15 MW.765
  asm.subs = asm.subs.filter((s) => s !== g);
  if (!asm.subs.length) delete asm.subs;
}

/** Remove a sub-assembly with its parts and every joint to them. */
export function removeSub(asm, gid) {
  const ids = new Set(subMembers(asm, gid).map((i) => i.id));
  if (!ids.size) return;
  if (ids.size === asm.instances.length) throw new Error(t('app.asm.keep_one'));
  takeOut(asm, ids);
  asm.joints = asm.joints.filter((j) => !ids.has(j.a.inst) && !ids.has(j.b.inst));
  pruneCouplings(asm);
  dropFromSubs(asm);
  dropFromGroups(asm);   // MW.366
  dropUnusedParts(asm);
}

/** The assembly as a list with its structure: a group's row, then its parts and inner groups, indented. → [{ kind, id, depth }] */
export function treeRows(asm) {
  if (!asm.subs?.length) return asm.instances.map((i) => ({ kind: 'inst', id: i.id, depth: 0 }));
  const children = new Map();   // parent group id ('' = top) → rows in the order they first appear
  const seen = new Set();
  const list = (k) => { if (!children.has(k)) children.set(k, []); return children.get(k); };
  for (const i of asm.instances) {
    const path = subPath(asm, i.sub);
    let at = '';
    for (const g of path) {
      if (!seen.has(g.id)) { seen.add(g.id); list(at).push({ kind: 'sub', id: g.id }); }
      at = g.id;
    }
    list(at).push({ kind: 'inst', id: i.id });
  }
  const out = [];
  const walk = (k, depth) => { for (const r of children.get(k) || []) { out.push({ ...r, depth }); if (r.kind === 'sub') walk(r.id, depth + 1); } };
  walk('', 0);
  return out;
}

// ---------------------------------------------------------------- the parts list with structure
/**
 * The bill of materials with sub-assemblies. 'top': one level — the top assembly's own parts, and one line per different
 * sub-assembly with its quantity. 'indented': the same lines, each sub-assembly followed by what ONE of it holds (item 2.1, 2.2 …).
 * (The parts-only list of every part, wherever it sits, stays bom.js bomRows.)
 * → [{ item, level, kind: 'part' | 'sub', pid?, subs?: [group ids], qty (in one parent), total (in the whole assembly), number, name,
 *      description, material, density, volume, massEach, massTotal (of `total`), exact }]
 * Two sub-assemblies are the same line when they come from the same source name and hold the same parts and inner sub-assemblies.
 */
export function bomTree(asm, builds, mode = 'indented') {
  const flat = new Map(bomRows(asm, builds, { raw: true }).map((r) => [r.pid, r])), L = listing(asm);   // 0.14 MW.373: marks are handled here, the rows are looked up as they are
  const nodeOf = (gid) => {
    const lines = new Map();   // signature → { sig, kind, pid | node, qty, groups }
    const add = (sig, make) => { if (!lines.has(sig)) lines.set(sig, { sig, qty: 0, ...make() }); const l = lines.get(sig); l.qty++; return l; };
    const order = [];
    const done = new Set();
    for (const i of asm.instances) {
      if (L.gone.has(i.id)) continue;   // 0.14 MW.373: left out of the parts list
      const path = subPath(asm, i.sub);
      const at = gid ? path.findIndex((g) => g.id === gid) : -1;
      if (gid && at < 0) continue;
      const child = path[at + 1];
      if (!child) { const l = add('p:' + i.part, () => ({ kind: 'part', pid: i.part })); if (!order.includes(l)) order.push(l); continue; }
      if (done.has(child.id)) continue;
      done.add(child.id);
      const node = nodeOf(child.id);
      const l = add('g:' + node.sig, () => ({ kind: 'sub', node, groups: [] }));
      l.groups.push(child.id);
      if (!order.includes(l)) order.push(l);
    }
    const g = gid ? subById(asm, gid) : null;
    return { one: !!g?.bomOne, sig: stable([g ? g.source.name || baseName(g.name) : '', !!g?.bomOne, order.map((l) => [l.sig, l.qty]).sort()]), lines: order, name: g ? g.source.name || baseName(g.name) : asm.name };
  };
  const massOfLine = (l) => {
    if (l.kind === 'part') return flat.get(l.pid).massEach;
    let sum = 0;
    for (const k of l.node.lines) { const m = massOfLine(k); if (m === null) return null; sum += m * k.qty; }
    return sum;
  };
  const out = [];
  const put = (node, prefix, level, times) => node.lines.forEach((l, n) => {
    const item = prefix + (n + 1);
    const total = l.qty * times, each = massOfLine(l);
    if (l.kind === 'part') {
      const r = flat.get(l.pid);
      out.push({ item, level, kind: 'part', pid: l.pid, qty: l.qty, total, number: r.number, name: r.name, description: r.description, supplier: r.supplier, orderNo: r.orderNo, material: r.material, density: r.density, volume: r.volume, massEach: each, massTotal: each === null ? null : each * total, exact: r.exact, ...(r.tubes ? { pipe: { size: r.size, lengthMm: r.length, bends: r.bends, pipes: r.pipes } } : {}) });
    } else {
      out.push({ item, level, kind: 'sub', one: l.node.one, subs: [...l.groups], qty: l.qty, total, number: '', name: l.node.name, description: '', supplier: '', orderNo: '', material: '', density: null, volume: null, massEach: each, massTotal: each === null ? null : each * total, exact: false });
      if (mode === 'indented' && !l.node.one) put(l.node, item + '.', level + 1, total);
    }
  });
  put(nodeOf(null), '', 0, 1);
  return out;
}
const n3 = (v) => (v === null ? '' : String(Number(v.toFixed(3))));
// i18n-ignore: CSV column headers (file content, like bom.js BOM_HEADER)
export const BOM_TREE_HEADER = ['Item', 'Level', 'Type', 'Quantity', 'Total quantity', 'Part number', 'Name', 'Description', 'Supplier', 'Material', 'Mass each (g)', 'Mass of the total (g)', 'Order number'];
export function bomTreeCsv(rows) {
  const num = (v) => csvCell(v, { text: false });
  const lines = [BOM_TREE_HEADER.map((h) => csvCell(h)).join(',')];
  for (const r of rows) lines.push([csvCell(r.item), num(r.level), csvCell(r.kind === 'sub' ? 'Sub-assembly' : 'Part'), num(r.qty), num(r.total), csvCell(r.number), csvCell(r.name), csvCell(r.description), csvCell(r.supplier), csvCell(r.material), num(n3(r.massEach)), num(n3(r.massTotal)), csvCell(r.orderNo || '')].join(','));   // i18n-ignore: file content
  return '﻿' + lines.join('\r\n') + '\r\n';
}
