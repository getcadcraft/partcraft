/* SPDX-License-Identifier: Apache-2.0 */
/**
 * nopick.js — "Not pickable" for sketches and for placed parts (0.14 MW.551; bodies have had it since MW.175, bodies.js). No DOM.
 * A not pickable thing stays drawn, but clicks, hovering and box selection go through it to what lies behind. It is a screen
 * setting only: exports, mass, drawings, clash checks and the parts list do not change.
 *   sketch   the sketch feature keeps `nopick: true`; no key = pickable.
 *   instance the placed part keeps `nopick: true`. Copies a pattern, a mirror or a hole set made take it from their source
 *            (nothing is stored on them), so a copy answers like its source and setting a copy sets its source.
 * Neither key changes a file version: an older PartCraft opens the file and ignores the key.
 */

// ---------------------------------------------------------------- sketches
/** The sketches a switch given to `id` goes to: all the sketches selected together when `id` is one of them. */
export function sketchTargets(features, id, selected = []) {
  const ids = selected.length > 1 && selected.includes(id) ? selected : [id];
  return features.filter((f) => f.type === 'sketch' && ids.includes(f.id)).map((f) => f.id);
}
/** Set (or, with false, clear) Not pickable on the sketches `ids`. → how many changed; with `dry` nothing is changed. */
export function setSketchNoPick(features, ids, on, dry = false) {
  let n = 0;
  for (const f of features) {
    if (f.type !== 'sketch' || !ids.includes(f.id) || (f.nopick === true) === !!on) continue;
    n++;
    if (dry) continue;
    if (on) f.nopick = true; else delete f.nopick;
  }
  return n;
}
export const sketchNoPick = (features) => features.filter((f) => f.type === 'sketch' && f.nopick === true).map((f) => f.id);

// ---------------------------------------------------------------- placed parts
const byId = (asm, id) => asm.instances.find((i) => i.id === id) || null;
/** The instance whose switch `id` answers to: its source for a pattern copy, a mirror's copy or a hole set's fasteners; else itself. */
export function sourceOf(asm, id) {
  const inst = byId(asm, id);
  if (!inst) return null;
  if (inst.pat) { const p = (asm.patterns || []).find((q) => q.copies.includes(id)); const s = p && byId(asm, p.source); if (s) return s; }
  if (inst.mir) { const m = (asm.mirrors || []).find((q) => q.copy === id); const s = m && byId(asm, m.source); if (s) return s; }
  if (inst.hs) { const h = (asm.holeSets || []).find((q) => q.id === inst.hs); const s = h && byId(asm, h.inst); if (s) return s; }
  return inst;
}
/** Is this placed part not pickable now (its own switch, or its source's)? */
export const isInstNoPick = (asm, id) => sourceOf(asm, id)?.nopick === true;
/** Every placed part that is not pickable now, copies included: a Set of instance ids. */
export function noPickInstances(asm) {
  const out = new Set();
  for (const i of asm.instances) if (isInstNoPick(asm, i.id)) out.add(i.id);
  return out;
}
/** How many parts carry a switch of their own (what Reset puts back). */
export const instNoPickCount = (asm) => asm.instances.filter((i) => i.nopick === true).length;
/** Set or clear Not pickable on the placed parts `ids` (a copy sets its source). → how many sources changed; with `dry` nothing is changed. */
export function setInstNoPick(asm, ids, on, dry = false) {
  const seen = new Set();
  let n = 0;
  for (const id of ids) {
    const s = sourceOf(asm, id);
    if (!s || seen.has(s.id)) continue;
    seen.add(s.id);
    if ((s.nopick === true) === !!on) continue;
    n++;
    if (dry) continue;
    if (on) s.nopick = true; else delete s.nopick;
  }
  return n;
}
/** Take every switch off. → how many were set. */
export function resetInstNoPick(asm, dry = false) {
  let n = 0;
  for (const i of asm.instances) if (i.nopick === true) { n++; if (!dry) delete i.nopick; }
  return n;
}
