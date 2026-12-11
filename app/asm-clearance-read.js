/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-clearance-read.js — the Clearance check's settings as data (0.14 MW.174): the gap and the chosen pairs with their own gaps.
 * Import-free on purpose: assembly.js reads them through this file; asm-clearance.js (which imports assembly.js) re-exports it.
 *
 *   asm.clearance = { gap: mm, pairs: [{ a: instance id, b: instance id, gap: mm }] }   written only when the gap is not the
 *   default or there is a pair. A file with chosen pairs is version 11 (an earlier PartCraft would drop them when it saved).
 */
export const DEFAULT_GAP = 0.3, MAX_GAP = 1e4, MAX_CHOSEN = 200;
export const goodGap = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_GAP;
const same = (p, a, b) => (p.a === a && p.b === b) || (p.a === b && p.b === a);

/** The assembly's settings, whether or not the file holds any. A copy. */
export const clearanceOf = (asm) => ({ gap: asm?.clearance?.gap ?? DEFAULT_GAP, pairs: (asm?.clearance?.pairs || []).map((p) => ({ ...p })) });

function keep(asm, c) {
  if (c.gap === DEFAULT_GAP && !c.pairs.length) delete asm.clearance; else asm.clearance = c;
}
/** Each returns false when nothing would change (the caller then makes no undo step); `apply` false only asks. */
export function setGap(asm, gap, apply = true) {
  const c = clearanceOf(asm);
  if (!goodGap(gap) || gap === c.gap) return false;
  if (apply) keep(asm, { ...c, gap });
  return true;
}
/** Adds a chosen pair, or changes the gap of the same two parts. */
export function setPair(asm, a, b, gap, apply = true) {
  const c = clearanceOf(asm), has = new Set(asm.instances.map((i) => i.id));
  if (!goodGap(gap) || a === b || !has.has(a) || !has.has(b)) return false;
  const old = c.pairs.find((p) => same(p, a, b));
  if (old ? old.gap === gap : c.pairs.length >= MAX_CHOSEN) return false;
  if (old) old.gap = gap; else c.pairs.push({ a, b, gap });
  if (apply) keep(asm, c);
  return true;
}
export function removePair(asm, a, b) {
  const c = clearanceOf(asm), n = c.pairs.length;
  c.pairs = c.pairs.filter((p) => !same(p, a, b));
  if (c.pairs.length === n) return false;
  keep(asm, c);
  return true;
}
/** A part was removed: its chosen pairs go with it. */
export function dropInstance(asm, id) {
  if (!asm.clearance) return;
  const c = clearanceOf(asm);
  c.pairs = c.pairs.filter((p) => p.a !== id && p.b !== id);
  keep(asm, c);
}
/** From a file (untrusted) → a clean copy, or null when there is nothing worth keeping. */
export function readClearance(raw, instIds) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const has = new Set(instIds), out = { gap: goodGap(raw.gap) ? raw.gap : DEFAULT_GAP, pairs: [] };
  for (const p of (Array.isArray(raw.pairs) ? raw.pairs : []).slice(0, MAX_CHOSEN)) {
    if (!p || !has.has(p.a) || !has.has(p.b) || p.a === p.b || !goodGap(p.gap) || out.pairs.some((q) => same(q, p.a, p.b))) continue;
    out.pairs.push({ a: p.a, b: p.b, gap: p.gap });
  }
  return out.gap === DEFAULT_GAP && !out.pairs.length ? null : out;
}
