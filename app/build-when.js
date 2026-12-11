/* SPDX-License-Identifier: Apache-2.0 */
/**
 * build-when.js — a feature that is built only when a condition holds (0.14 MW.227; DOM-free, no part.js import).
 *
 *   feature.buildWhen (optional text; written only when set): an expression of the part's parameters, such as
 *   "holes > 0". When it comes to 0 the rebuild treats the feature as suppressed; any other value builds it. An
 *   expression that cannot be worked out builds the feature and the rebuild says why. File version 30 (part.js).
 *
 *   conditionStates(part) → Map(feature id → { off: boolean, error: string | null })   only features with a condition
 *   whenOff(part)         → Set(feature ids not built because of their condition)
 *   cleanWhen(raw)        → the text to keep from a file or a box, or '' (nothing)
 *   rewriteWhen(features, from, to)   a parameter renamed (or written out as its value) in every condition
 */
import { parse, evaluate, renameIn, ExprError } from './expr.js';
import { evaluateVars, LIMITS } from './params.js';

export const cleanWhen = (raw) => (typeof raw === 'string' ? raw.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, LIMITS.expr) : '');

export function conditionStates(part) {
  const out = new Map();
  const list = (part.features || []).filter((f) => f.buildWhen);
  if (!list.length) return out;
  const values = part.params ? evaluateVars(part.params).values : new Map();
  for (const f of list) {
    const r = parse(f.buildWhen);
    let off = false, error = null;
    if (!r.ok) error = r.error;
    else {
      try { off = evaluate(r.ast, values) === 0; } catch (e) { if (!(e instanceof ExprError)) throw e; error = e.message; }
    }
    out.set(f.id, { off, error });
  }
  return out;
}

export function whenOff(part) {
  const out = new Set();
  for (const [id, s] of conditionStates(part)) if (s.off) out.add(id);
  return out;
}

export function rewriteWhen(features, from, to) {
  for (const f of features) if (f.buildWhen) f.buildWhen = renameIn(f.buildWhen, from, to);
}
