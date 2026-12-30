/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cs-ts-picture.js — MW.1613: the read-only picture of a part that a TypeScript script's `part` reads at the start of a run, and
 * the stamp that says whether the part is still the one that was pictured (DOM-free: page, script worker and Node).
 *
 *   partPicture(part) → { stamp, steps: [{ id, name, kind, suppressed, needs: [id], sketch }], params: [{ name, expr, value }] }
 *   partStamp(part)   → a short string that changes when the history, the parameters or the rollback bar change.
 */
import * as P from './part.js';
import { evaluateVars } from './params.js';

export function partStamp(part) {
  const s = JSON.stringify([part.features, part.params || null, part.rollback ?? null]);
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x85ebca6b) >>> 0; }
  return s.length + ':' + a.toString(16) + b.toString(16);
}

export function partPicture(part) {
  let params = [];
  if (part.params) {
    const ev = evaluateVars(part.params);
    params = part.params.vars.map((v) => ({ name: v.name, expr: v.text !== undefined ? String(v.text) : String(v.expr), value: ev.values.has(v.name) ? ev.values.get(v.name) : null }));
  }
  return { stamp: partStamp(part), params,
    steps: part.features.map((f) => ({ id: f.id, name: f.name, kind: f.type, suppressed: !!f.suppressed, needs: [...P.dependsOn(f)] })) };
}
