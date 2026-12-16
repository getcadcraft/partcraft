/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here. */
/**
 * asm-cuts-read.js — the assembly cuts a file keeps (MW.782; DOM-free, millimetres and degrees). The geometry is asm-cuts.js.
 *
 *   asm.cuts = [{ id: 'c<n>', name, face: { inst, plane: PlaneRef }, at: [x,y,z] (the centre, in the axes of the part of face.inst),
 *                 shape: 'round' | 'slot' | 'rect', d (round), length, width, angle (slot, rect), depth: mm | null (through all),
 *                 parts: [copy ids the cut is made in] }]
 *
 * A cut changes only what those copies show and export: the parts themselves are not touched. A file that holds one is version 29.
 */
export const CUT_SHAPES = ['round', 'slot', 'rect'];
export const MAX_CUTS = 500;
export const MAX_SIZE = 1e6;

// a face reference may name any feature id, as a joint's does (assembly.js): a cut whose feature was deleted still opens
const FEATURE_IDS = { has: (id) => typeof id === 'string' && /^f\d{1,16}$/.test(id) };

const size = (x) => (typeof x === 'number' && Number.isFinite(x) && x > 0 && x <= MAX_SIZE ? x : null);

/** The numbers of a cut, cleaned → { shape, d | length, width, angle, depth } or null when they cannot make a cut. */
export function cutSizes(c) {
  if (!c || !CUT_SHAPES.includes(c.shape)) return null;
  const depth = c.depth === null || c.depth === undefined ? null : size(c.depth);
  if (depth === null && c.depth !== null && c.depth !== undefined) return null;
  if (c.shape === 'round') return size(c.d) ? { shape: 'round', d: c.d, depth } : null;
  if (!size(c.length) || !size(c.width) || (c.shape === 'slot' && c.length < c.width)) return null;
  const angle = typeof c.angle === 'number' && Number.isFinite(c.angle) && Math.abs(c.angle) <= 3600 ? c.angle : 0;
  return { shape: c.shape, length: c.length, width: c.width, angle, depth };
}

/** The cuts of a file (untrusted). A cut whose face's copy is gone, or with numbers that cannot make a cut, is left out. */
export function readCuts(raw, instIds, readPlane, take) {
  const out = [];
  for (const c of Array.isArray(raw) ? raw.slice(0, MAX_CUTS) : []) {
    const sizes = cutSizes(c);
    if (!sizes || !c.face || !instIds.has(c.face.inst) || !Array.isArray(c.at) || c.at.length !== 3 || !c.at.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e7)) continue;
    let plane, id;
    try { plane = readPlane(c.face.plane, FEATURE_IDS); id = take(c.id, /^c\d{1,9}$/); } catch { continue; }
    if (!plane) continue;
    out.push({ id, name: typeof c.name === 'string' && c.name.trim() ? c.name.slice(0, 80) : id, face: { inst: c.face.inst, plane }, at: [...c.at], ...sizes,
      parts: [...new Set((Array.isArray(c.parts) ? c.parts : []).filter((x) => instIds.has(x)))] });
  }
  return out;
}

/** A copy is taken out of the assembly: the cuts on its face go with it, the others forget it. */
export function dropFromCuts(asm, id) {
  if (!asm.cuts) return;
  asm.cuts = asm.cuts.filter((c) => c.face.inst !== id);
  for (const c of asm.cuts) c.parts = c.parts.filter((x) => x !== id);
  if (!asm.cuts.length) delete asm.cuts;
}
