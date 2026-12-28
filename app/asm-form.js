/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-form.js — 0.16 MW.1504: the values a placed part's parameter form holds (DOM-free). Kept beside a named configuration or
 * without one:
 *   asm.parts[pid].cfg = { name, family, saved: { vars, text?, feat?, active }, form?: { vars: { <parameter>: { expr } | { text } }, lost?: [name] } }
 * The entry's part is the part WITH the values, so building, exports and an older PartCraft see the right size.
 *
 *   savedState(part, extra = []) → what configurations, rules and the form values can change, as it is now
 *   applyForm(part, form, { check = true }) → { part, form, refused: [words] }     form.vars that the part no longer has go to form.lost
 *   familyOf(part) → 16 hex                 formKey(form) → text (equal for equal sets of values)
 */
import * as CF from './configs.js';
import * as CR from './config-rules.js';
import * as PR from './params.js';
import { applyPartParams } from './params-part.js';
import { toJSON as partJSON } from './part.js';
import { literal } from './expr.js';

export function familyOf(part) {
  const s = partJSON(part);
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < s.length; i++) h = ((h ^ BigInt(s.charCodeAt(i))) * 0x100000001b3n) & 0xffffffffffffffffn;
  return h.toString(16).padStart(16, '0');
}

export function savedState(part, extra = []) {
  const rows = part.configs?.rows || [], rules = part.rules || [];
  const names = new Set([...rows.flatMap((r) => Object.keys(r.values)), ...rules.filter((r) => r.then === 'set').map((r) => r.target), ...extra]);
  const own = (part.params?.vars || []).filter((v) => names.has(v.name));
  const vars = Object.fromEntries(own.map((v) => [v.name, v.expr]));
  const text = Object.fromEntries(own.filter((v) => v.kind).map((v) => [v.name, v.text]));
  const ids = new Set(rules.filter((r) => r.then === 'off').map((r) => r.target));
  const all = CF.controlsFeatures(part.configs);
  const feat = Object.fromEntries(part.features.filter((f) => all || ids.has(f.id)).map((f) => [f.id, !!f.suppressed]));
  return { vars, ...(Object.keys(text).length ? { text } : {}), active: part.configs?.active || null, ...(Object.keys(feat).length ? { feat } : {}) };
}

export const formKey = (form) => JSON.stringify(Object.keys(form?.vars || {}).sort().map((n) => [n, form.vars[n].expr ?? null, form.vars[n].text ?? null]));

export function applyForm(part, form, { check = true } = {}) {
  if (!form) return { part, form: null, refused: [] };
  const next = structuredClone(part);
  const vars = {}, lost = [...(form.lost || [])], refused = [];
  for (const [name, val] of Object.entries(form.vars || {})) {
    const v = next.params?.vars?.find((x) => x.name === name);
    if (v && !v.kind && typeof val.expr === 'string') { v.expr = val.expr; vars[name] = val; }
    else if (v && v.kind && typeof val.text === 'string' && PR.setTextValue(next.params, name, val.text).ok !== false) vars[name] = val;
    else if (!lost.includes(name)) lost.push(name);
  }
  const back = lost.filter((n) => !Object.hasOwn(vars, n));
  if (next.params) {
    if (check && next.rules && Object.keys(vars).length) {
      const ruled = CR.settle({ rules: next.rules, was: part.params, params: next.params, features: next.features });
      if (!ruled.ok) refused.push(...ruled.refused.map((b) => b.words || b.rule?.note || b.rule?.when));
      else for (const f of next.features) { if (ruled.off.has(f.id)) f.suppressed = true; else if (ruled.release.has(f.id)) delete f.suppressed; }
    }
    applyPartParams(next);
  }
  return { part: next, form: { vars, ...(back.length ? { lost: back } : {}) }, refused };
}

/** Is this form value the part's own? */
export function isOwnValue(part, values, name, val) {
  const v = part.params?.vars?.find((x) => x.name === name);
  if (!v) return false;
  if (v.kind) return v.text === val.text;
  const x = literal(val.expr);
  return x === null ? v.expr === val.expr : Math.abs(x - values.get(name)) <= 1e-12 * Math.max(1, Math.abs(x));
}
