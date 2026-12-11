/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-groups.js — rigid groups: any number of parts locked together so they move as one (0.14 MW.366; DOM-free).
 *
 *   asm.groups = [{ id: 'k<n>', name, parts: [instance ids] (the first is the group's reference part),
 *                   rel: { [instance id]: matrix } }]   where each other part sits, measured from the reference part when grouped
 *
 * A part is in at most one group. The solver treats a group as ONE body: every other part is placed from the reference part by its
 * frozen matrix, exactly like the rigid ties of a sub-assembly (asm-sub-read.js). A joint from outside to any member therefore places
 * the whole group. A joint between two parts of the SAME group stays in the file but is skipped by the solver ("held by the group").
 * A file with groups keeps its version (no bump): an older PartCraft ignores the key and opens the parts as they were last placed.
 *
 *   heldTies(asm) → sub-assembly ties + group ties (what the walk places like joints without values)
 *   heldJointIds(asm) → Set of joint ids the solver skips        groupOf(asm, instId) → group | null
 *   makeGroup(asm, ids, world, name?) · addToGroup(asm, gid, ids, world) · removeFromGroup(asm, gid, ids) · dissolveGroup(asm, gid)
 *   renameGroup(asm, gid, name) · groupMembers(asm, gid) · freeSet(asm, id)
 *   readGroups(raw, asm, take) · dropFromGroups(asm) · carryGroups(asm, src, instMap) · groupsOfSub(asm, tree)
 */
import * as V from './vec.js';
import { subTies, subMembers, topSub } from './asm-sub-read.js';
import { t } from './i18n.js';

export const MAX_GROUPS = 2000;

const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;
const clean = (s, max = 60) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
/** Inverse of a rigid (rotation + translation) column-major matrix. */
const inv = (m) => [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0,
  -(m[0] * m[12] + m[1] * m[13] + m[2] * m[14]), -(m[4] * m[12] + m[5] * m[13] + m[6] * m[14]), -(m[8] * m[12] + m[9] * m[13] + m[10] * m[14]), 1];
const instOf = (asm, id) => asm.instances.find((i) => i.id === id);

export const groupById = (asm, id) => (asm.groups || []).find((g) => g.id === id) || null;
export const groupOf = (asm, instId) => (asm.groups || []).find((g) => g.parts.includes(instId)) || null;
export const groupMembers = (asm, gid) => { const g = groupById(asm, gid); return g ? g.parts.map((id) => instOf(asm, id)).filter(Boolean) : []; };

/** The rigid ties of every group: [{ id: 'grp:<group>:<inst>', a: reference part, b: member, rel, group, name }] (b's place = a's place × rel). */
export function groupTies(asm) {
  const out = [];
  if (!asm.groups?.length) return out;
  const have = new Set(asm.instances.map((i) => i.id));
  for (const g of asm.groups) {
    const root = g.parts[0];
    if (!have.has(root)) continue;
    for (const id of g.parts.slice(1)) if (have.has(id) && g.rel[id]) out.push({ id: 'grp:' + g.id + ':' + id, a: root, b: id, rel: g.rel[id], group: g.id, name: g.name });
  }
  return out;
}
/** Everything the walk places like a joint without values: sub-assembly ties, then group ties. */
export const heldTies = (asm) => (asm.subs?.length || asm.groups?.length ? [...subTies(asm), ...groupTies(asm)] : []);

/** The joints between two parts of one group: kept in the file, skipped by the solver. */
export function heldJointIds(asm) {
  const out = new Set();
  if (!asm.groups?.length) return out;
  const of = new Map();
  for (const g of asm.groups) for (const id of g.parts) of.set(id, g.id);
  for (const j of asm.joints) { const a = of.get(j.a.inst); if (a !== undefined && a === of.get(j.b.inst)) out.add(j.id); }
  return out;
}

function nextId(asm) { return 'k' + asm.seq++; }
function freeName(asm, name) {
  const used = new Set((asm.groups || []).map((g) => g.name.toLowerCase()));
  const n = clean(name);
  if (n) { if (used.has(n.toLowerCase())) throw new Error(t('mw366.err_name_used', { name: n })); return n; }
  for (let k = (asm.groups?.length || 0) + 1; ; k++) { const s = t('mw366.default_name', { n: k }); if (!used.has(s.toLowerCase())) return s; }
}
function check(asm, ids) {
  for (const id of ids) {
    const i = instOf(asm, id);
    if (!i) throw new Error(t('model.assembly.no_part'));
    if (i.pat || i.mir || i.hs) throw new Error(t('mw366.err_copy', { name: i.name }));   // a copy is placed by its pattern, mirror or hole set
    const g = groupOf(asm, id);
    if (g) throw new Error(t('mw366.err_in_group', { name: i.name, group: g.name }));
  }
}
const place = (world, i) => world?.get(i.id) || i.place;

/** Lock two or more parts together as they sit now (`world` = placeAll's, so a part placed by joints is frozen where it is shown). */
export function makeGroup(asm, ids, world, name) {
  const list = [...new Set(ids)];
  if (list.length < 2) throw new Error(t('mw366.err_two'));
  if ((asm.groups?.length || 0) >= MAX_GROUPS) throw new Error(t('mw366.err_many', { max: MAX_GROUPS }));
  check(asm, list);
  const order = asm.instances.filter((i) => list.includes(i.id)).map((i) => i.id);   // the assembly's own order: the grounded part, if in, is the reference
  const g = { id: null, name: freeName(asm, name), parts: order, rel: {} };
  const ref = instOf(asm, order[0]);
  for (const id of order.slice(1)) g.rel[id] = V.matMul(inv(place(world, ref)), place(world, instOf(asm, id)));
  g.id = nextId(asm);
  (asm.groups ||= []).push(g);
  return g;
}

export function addToGroup(asm, gid, ids, world) {
  const g = groupById(asm, gid);
  if (!g) throw new Error(t('mw366.err_gone'));
  const add = [...new Set(ids)].filter((id) => !g.parts.includes(id));
  if (!add.length) return g;
  check(asm, add);
  const root = instOf(asm, g.parts[0]);
  for (const id of add) { g.rel[id] = V.matMul(inv(place(world, root)), place(world, instOf(asm, id))); g.parts.push(id); }
  return g;
}

/** Take parts out of a group; they stay where they are. A group left with fewer than two parts is dissolved. */
export function removeFromGroup(asm, gid, ids, world) {
  const g = groupById(asm, gid);
  if (!g) throw new Error(t('mw366.err_gone'));
  const out = new Set(ids);
  if (!g.parts.some((id) => out.has(id))) return g;
  const keep = g.parts.filter((id) => !out.has(id));
  const was = g.parts;
  // every part that leaves is set where the group shows it
  for (const id of was) if (out.has(id) && world?.has(id)) { const i = instOf(asm, id); if (i) i.place = [...world.get(id)]; }
  if (keep.length < 2) { dissolveGroup(asm, gid, world); return null; }
  if (keep[0] !== was[0]) {   // a new reference part: measure again from it
    const base = g.rel[keep[0]], rel = {};
    for (const id of keep.slice(1)) rel[id] = V.matMul(inv(base), g.rel[id]);
    g.rel = rel;
  } else for (const id of out) delete g.rel[id];
  g.parts = keep;
  return g;
}

/** Dissolve: the parts stay where they are (`world` = where they are shown) and become ordinary parts. */
export function dissolveGroup(asm, gid, world) {
  const g = groupById(asm, gid);
  if (!g) return;
  for (const id of g.parts) { const i = instOf(asm, id); if (i && world?.has(id)) i.place = [...world.get(id)]; }
  asm.groups = asm.groups.filter((x) => x !== g);
  if (!asm.groups.length) delete asm.groups;
}

export function renameGroup(asm, gid, name) {
  const g = groupById(asm, gid);
  const to = clean(name);
  if (!g || !to || to === g.name) return;
  if (asm.groups.some((x) => x !== g && x.name.toLowerCase() === to.toLowerCase())) throw new Error(t('mw366.err_name_used', { name: to }));
  g.name = to;
}

/** Instances taken out of the assembly: members leave their groups; a group left with one part goes; a new reference part is measured from. */
export function dropFromGroups(asm) {
  if (!asm.groups) return;
  const have = new Set(asm.instances.map((i) => i.id));
  const out = [];
  for (const g of asm.groups) {
    const keep = g.parts.filter((id) => have.has(id));
    if (keep.length < 2) continue;
    if (keep.length !== g.parts.length) {
      if (keep[0] !== g.parts[0]) { const base = g.rel[keep[0]], rel = {}; for (const id of keep.slice(1)) rel[id] = V.matMul(inv(base), g.rel[id]); g.rel = rel; }
      else for (const id of g.parts) if (!keep.includes(id)) delete g.rel[id];
      g.parts = keep;
    }
    out.push(g);
  }
  if (out.length) asm.groups = out; else delete asm.groups;
}

/** Groups from a file (untrusted); one whose part is gone or already in another group is refused. */
export function readGroups(raw, asm, take) {
  if (raw === undefined || raw === null) return [];
  const bad = () => { throw new Error(t('mw366.err_file')); };
  if (!Array.isArray(raw) || raw.length > MAX_GROUPS) bad();
  const have = new Set(asm.instances.map((i) => i.id)), used = new Set();
  return raw.map((g) => {
    if (!g || typeof g !== 'object' || !Array.isArray(g.parts) || g.parts.length < 2 || g.parts.length > 5000) bad();
    const id = take(g.id, /^k\d{1,9}$/);
    const parts = g.parts.map((p) => { if (!have.has(p) || used.has(p)) bad(); used.add(p); return p; });
    const rel = {};
    for (const p of parts.slice(1)) { const m = g.rel?.[p]; if (!Array.isArray(m) || m.length !== 16 || !m.every(num)) bad(); rel[p] = [...m]; }
    return { id, name: clean(g.name, 80) || id, parts, rel };
  });
}

/** A sub-assembly put in (or copied): the groups of its source file, with the instance ids it was given here. `instMap`: source id → id here. */
export function carryGroups(asm, src, instMap) {
  for (const g of src.groups || []) {
    const parts = g.parts.map((id) => instMap[id]);
    if (parts.some((p) => !p)) continue;
    const rel = {};
    for (const [id, m] of Object.entries(g.rel)) rel[instMap[id]] = [...m];
    const used = new Set((asm.groups || []).map((x) => x.name.toLowerCase()));
    let name = g.name;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = clean(g.name, 70) + ' (' + n + ')';   // the same sub-assembly twice: the groups' names stay different
    (asm.groups ||= []).push({ id: nextId(asm), name, parts, rel });
  }
}
/** The groups of the instances in `ids` (a sub-assembly taken out as a file of its own). */
export function groupsOfSub(asm, ids) {
  return (asm.groups || []).filter((g) => g.parts.every((p) => ids.has(p))).map((g) => JSON.parse(JSON.stringify(g)));
}

/**
 * The parts that move together by hand when `id` is moved and nothing holds it: everything joined to it by joints, group ties and
 * sub-assembly ties (with the other parts of its sub-assembly). The caller has checked that `id` is not tied to the grounded part.
 * → Set of instance ids (pattern, mirror and hole-set copies are left out: their source places them)
 */
export function freeSet(asm, id) {
  const adj = new Map();
  const link = (a, b) => { if (!adj.has(a)) adj.set(a, []); if (!adj.has(b)) adj.set(b, []); adj.get(a).push(b); adj.get(b).push(a); };
  for (const j of asm.joints) link(j.a.inst, j.b.inst);
  for (const x of heldTies(asm)) link(x.a, x.b);
  const seen = new Set([id]);
  const subDone = new Set();
  for (const stack = [id]; stack.length;) {
    const x = stack.pop();
    const next = [...(adj.get(x) || [])];
    const i = instOf(asm, x);
    if (i?.sub) { const top = topSub(asm, i.sub); if (top && !subDone.has(top.id)) { subDone.add(top.id); next.push(...subMembers(asm, top.id).map((m) => m.id)); } }
    for (const n of next) if (!seen.has(n)) { seen.add(n); stack.push(n); }
  }
  return new Set(asm.instances.filter((i) => seen.has(i.id) && !i.pat && !i.mir && !i.hs).map((i) => i.id));
}
