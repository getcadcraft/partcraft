/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-glue.js — 0.16 MW.1766: the "glued" mark on a joint (DOM-free). A glued joint may name the glue and say something about
 * it (the setting time); both are free text. Imports nothing (assembly.js uses it).
 */
export const GLUE_MAX = 60, GLUE_NOTE_MAX = 200;
const oneLine = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);

/** Set (or take off) the mark and its two texts on a joint; empty texts are not kept. */
export function setGlue(joint, { glued = joint.glued === true, glue = joint.glue, glueNote = joint.glueNote } = {}) {
  delete joint.glued; delete joint.glue; delete joint.glueNote;
  if (!glued) return joint;
  joint.glued = true;
  const g = oneLine(glue, GLUE_MAX), n = oneLine(glueNote, GLUE_NOTE_MAX);
  if (g) joint.glue = g;
  if (n) joint.glueNote = n;
  return joint;
}
export const usesGlue = (asm) => !!asm.joints?.some((j) => j.glued === true);
