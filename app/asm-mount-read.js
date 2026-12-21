/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here (the panel, asm-mount-ui.js, says them). */
/**
 * asm-mount-read.js — the mounts a file keeps (MW.1082; DOM-free).
 *
 *   asm.mounts = [{ id: 'm<n>', inst: the mounted copy, onto: the copy it sits on, cuts: [assembly cut ids], set: hole set id | null,
 *                   depth: 'wall' | 'through' }]
 *
 * A mount is only a tie between records an older PartCraft already reads (assembly cuts, file version 29, and hole sets): an older
 * version drops the key and shows the holes and the screws as they are. So a mount takes no version number of its own.
 */
export const MAX_MOUNTS = 500;
export const DEPTHS = ['wall', 'through'];

export const mountOf = (asm, instId) => (asm.mounts || []).find((m) => m.inst === instId) || null;

/** The mounts of a file (untrusted): one whose copies are gone, or none of whose cuts are left, is left out. */
export function readMounts(raw, asm, take) {
  const ids = new Set(asm.instances.map((i) => i.id)), cuts = new Set((asm.cuts || []).map((c) => c.id)), sets = new Set((asm.holeSets || []).map((s) => s.id));
  const out = [];
  for (const m of Array.isArray(raw) ? raw.slice(0, MAX_MOUNTS) : []) {
    if (!m || !ids.has(m.inst) || !ids.has(m.onto) || !DEPTHS.includes(m.depth)) continue;
    let id;
    try { id = take(m.id, /^m\d{1,9}$/); } catch { continue; }
    const mine = [...new Set((Array.isArray(m.cuts) ? m.cuts : []).filter((c) => cuts.has(c)))];
    if (!mine.length) continue;
    out.push({ id, inst: m.inst, onto: m.onto, cuts: mine, set: sets.has(m.set) ? m.set : null, depth: m.depth });
  }
  return out;
}

/** A copy leaves the assembly: its mount (as the mounted part or as the member) goes, and the cuts it made. */
export function dropFromMounts(asm, id) {
  if (!asm.mounts) return;
  const gone = asm.mounts.filter((m) => m.inst === id || m.onto === id);
  if (!gone.length) return;
  const cutIds = new Set(gone.flatMap((m) => m.cuts));
  asm.mounts = asm.mounts.filter((m) => !gone.includes(m));
  if (!asm.mounts.length) delete asm.mounts;
  if (asm.cuts) { asm.cuts = asm.cuts.filter((c) => !cutIds.has(c.id)); if (!asm.cuts.length) delete asm.cuts; }
}

/** An assembly cut is deleted by hand: the mount forgets it (and goes when none is left). */
export function dropCutFromMounts(asm, cutId) {
  if (!asm.mounts) return;
  for (const m of asm.mounts) m.cuts = m.cuts.filter((c) => c !== cutId);
  asm.mounts = asm.mounts.filter((m) => m.cuts.length);
  if (!asm.mounts.length) delete asm.mounts;
}
