/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-params-read.js — 0.14 MW.556 lane 2: what an assembly file holds for its own parameter link and formulas
 * (DOM-free; untrusted data). Imports only params.js, so assembly.js can use it without a cycle.
 *
 *   asm.shared   { id, name, hash, readAt, vars }   the assembly's own linked file, a kept copy (as in a part)
 *   asm.follow   [file names]                       the linked files that are followed as they change (lane 3)
 *   joint.expr   { offset?, angle? }                formulas behind a joint's values (the number is the last result)
 *   pattern.expr { count?, spacing? }               the same for a component pattern
 */
import { LIMITS, cleanShared } from './params.js';

export const JOINT_KEYS = ['offset', 'angle', 'ox', 'oy'];   // ox, oy: 0.15 MW.743
export const PATTERN_KEYS = ['count', 'spacing'];

/** An untrusted `expr` block → a clean copy with the known keys, or null. */
export function cleanExpr(raw, keys) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const k of keys) if (Object.hasOwn(raw, k) && typeof raw[k] === 'string') {
    const s = raw[k].trim();
    if (s && s.length <= LIMITS.expr) out[k] = s;
  }
  return Object.keys(out).length ? out : null;
}

/** The assembly's own link and followed files from the raw file into `asm` (a broken link throws, as in a part). */
export function readAsmLink(raw, asm) {
  if (raw.shared !== undefined && raw.shared !== null) asm.shared = cleanShared(raw.shared);
  if (Array.isArray(raw.follow)) {
    const f = [...new Set(raw.follow.filter((x) => typeof x === 'string' && x.length <= 200))].slice(0, 100);
    if (f.length) asm.follow = f;
  }
}

/** Does the assembly hold anything an older reader would drop on saving? */
export const usesAsmParams = (asm) => !!(asm.shared || asm.joints?.some((j) => j.expr) || asm.patterns?.some((p) => p.expr));

/** The joint values a formula gives, added to a loop solve's held set ("jid.key"), so the solver leaves them alone. */
export function formulaHold(asm, hold = null) {
  let out = hold;
  for (const j of asm.joints) {
    if (!j.expr || j.sub) continue;
    if (out === hold) out = new Set(hold || []);
    for (const k of Object.keys(j.expr)) out.add(j.id + '.' + k);
  }
  return out;
}
