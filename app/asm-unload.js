/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-unload.js — 0.14 MW.575: unload parts of a big assembly (DOM-free; Node-tested in test-asm-unload.mjs).
 * An unloaded copy stays in the file as `instance.unloaded = true`: it is not built, it sits at its last solved place (frozen)
 * and it is drawn as a box from `asm.parts[pid].box` (the bounding box of its last build, [minx,miny,minz,maxx,maxy,maxz]).
 * No file version change: an older PartCraft ignores both keys and opens everything loaded (the box is dropped when it saves).
 *
 *   unload(asm, ids, world?)   → n copies newly unloaded; `world` (Map id → matrix, the last placing) freezes each place
 *   load(asm, ids)             → n copies newly loaded
 *   unloadAllBut(asm, ids, world?) / loadAll(asm)
 *   isUnloaded(asm, id) · skipsPart(asm, pid) true only when ALL copies of the part are unloaded (a shared build is kept otherwise)
 *   jointWaits(asm, joint) true when a joint end sits on an unloaded copy; waitingJoints(asm) → count
 *   recordBox(asm, pid, build) keeps the box of a build on the part; boxOf(asm, id) → { box, world? } corners or null (never zeros)
 *   worldBox(box, matrix) → [min, max] of the box moved by a matrix; unloadSaving(report, asm) → { parts, ms, tris } the heaviest rows' share
 *   COPIES_OFFER: file with more part copies than this (or any unloaded mark) is offered the open choices
 */
export const COPIES_OFFER = 200;

const byId = (asm, id) => asm.instances.find((i) => i.id === id);
const idSet = (ids) => new Set(Array.isArray(ids) ? ids : [ids]);
const FROZEN_OK = (m) => Array.isArray(m) && m.length === 16 && m.every((v) => typeof v === 'number' && Number.isFinite(v));

export function unload(asm, ids, world = null) {
  const want = idSet(ids); let n = 0;
  for (const i of asm.instances) {
    if (!want.has(i.id) || i.unloaded) continue;
    const w = world?.get(i.id);
    if (FROZEN_OK(w)) i.place = [...w];   // frozen where it was last solved
    i.unloaded = true; n++;
  }
  return n;
}
export function load(asm, ids) {
  const want = idSet(ids); let n = 0;
  for (const i of asm.instances) if (want.has(i.id) && i.unloaded) { delete i.unloaded; n++; }
  return n;
}
export function unloadAllBut(asm, ids, world = null) {
  const keep = idSet(ids);
  load(asm, [...keep]);
  return unload(asm, asm.instances.filter((i) => !keep.has(i.id)).map((i) => i.id), world);
}
export function loadAll(asm) { return load(asm, asm.instances.map((i) => i.id)); }

export const isUnloaded = (asm, id) => !!byId(asm, id)?.unloaded;
export const unloadedCount = (asm) => asm.instances.reduce((n, i) => n + (i.unloaded ? 1 : 0), 0);
export function skipsPart(asm, pid) {
  let any = false;
  for (const i of asm.instances) if (i.part === pid) { if (!i.unloaded) return false; any = true; }
  return any;
}
export const jointWaits = (asm, j) => !!(byId(asm, j.a.inst)?.unloaded || byId(asm, j.b.inst)?.unloaded);
export const waitingJoints = (asm) => asm.joints.reduce((n, j) => n + (jointWaits(asm, j) ? 1 : 0), 0);
/** Whether the opening offer is made: a big file or any mark */
export const offerOpen = (asm) => asm.instances.length > COPIES_OFFER || unloadedCount(asm) > 0;

export function recordBox(asm, pid, build) {
  const b = build?.stats?.bbox, p = asm.parts[pid];
  if (!p || !b || !Array.isArray(b.min) || !Array.isArray(b.max)) return false;
  const box = [...b.min, ...b.max];
  if (box.length !== 6 || !box.every((v) => typeof v === 'number' && Number.isFinite(v))) return false;
  p.box = box; return true;
}
export function readBox(raw) {
  return Array.isArray(raw) && raw.length === 6 && raw.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9) && raw[0] <= raw[3] && raw[1] <= raw[4] && raw[2] <= raw[5] ? [...raw] : null;
}
export function worldBox(box, m) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const x of [box[0], box[3]]) for (const y of [box[1], box[4]]) for (const z of [box[2], box[5]]) {
    const p = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  }
  return [lo, hi];
}
/** The box of one copy in the world (null when its part never had a build: nothing to draw, never a zero box) */
export function boxOf(asm, id, world = null) {
  const i = byId(asm, id), box = i && asm.parts[i.part]?.box;
  if (!box) return null;
  const [lo, hi] = worldBox(box, world?.get(id) || i.place);
  return { name: i.name, min: lo, max: hi };
}
/** What unloading the heaviest parts (the rows marked heavy in the slow report) would save: parts whose copies are all still loaded */
export function unloadSaving(report, asm) {
  const rows = (report?.rows || []).filter((r) => r.heavy && !skipsPart(asm, r.id));
  const sum = (k) => rows.reduce((s, r) => s + (typeof r[k] === 'number' ? r[k] : 0), 0);
  return { parts: rows.map((r) => r.id), ms: sum('buildMs'), tris: sum('trisAll') };
}
