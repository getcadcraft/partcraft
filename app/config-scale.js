/* SPDX-License-Identifier: Apache-2.0 */
/**
 * config-scale.js — a family of sizes made by a factor (0.14 MW.378; DOM-free, no part.js import).
 *
 *   A driving parameter is marked Scales or Keeps (params.js `scale: false` = Keeps; absent = Scales). Only a length can be
 *   switched: an angle, a count, or a number with no length unit is always Keeps, and a parameter driven by a formula is
 *   never scaled itself (it keeps its formula and follows the parameters it uses). Sketch dimensions that are not named
 *   parameters are not scaled: the family scales what is a parameter.
 *
 *   lengthNames(params, targets)        Set of the parameters that are lengths: a length unit in the value, or used (through other
 *                                       parameters) by a length box; `targets` = the adapter's Map(key → { kind })
 *   markOf(params, targets)             Map(name → { mark: 'scales' | 'keeps' | 'formula', locked, why? }); why = 'angle' | 'count' |
 *                                       'nolength' | 'formula' when locked
 *   parseFactors(text)                  "0.5 0.75, 1.5" → { ok, factors } | { ok: false, error: <key> }; each above 0, once, at most 20
 *   factorForTarget(values, name, target)   the factor that takes parameter `name` from its value to `target`
 *   roundTo(x, step)                    x rounded to a multiple of step (0 or none = not rounded), 12 significant digits
 *   planScaled({ params, features, rules, cfg, base, factors, step, pattern, marks })
 *                                       → { sizes: [{ name, factor, values, changed: [name], refused?: why, adjusted?: [..] }] }
 *                                       the base row's values with every Scales parameter multiplied (and rounded), every Keeps
 *                                       one copied; each size judged by the rules (config-rules.js checkRow); a refused one carries
 *                                       the reason and is not to be added
 */
import { parse, formatNumber } from './expr.js';
import { isDriving, evaluateVars } from './params.js';
import * as CR from './config-rules.js';
import { cleanName, CONFIG_MAX_ROWS } from './configs.js';
import { t } from './i18n.js';

export const FACTORS_MAX = 20;
export const DEFAULT_PATTERN = '<base> x<factor>';   // i18n-ignore: the name pattern a configuration name is made from
const usesOf = (e) => { const p = parse(String(e), null); return p.ok ? p.uses : []; };

/** The parameters that reach a target of kind `kind`, through the parameters that use them. */
function reaching(params, targets, kind) {
  const out = new Set(), vars = params?.vars || [];
  for (const l of params?.links || []) if (targets?.get(l.target)?.kind === kind) usesOf(l.expr).forEach((n) => out.add(n));
  for (let k = 0; k < 6; k++) for (const v of vars) if (out.has(v.name)) usesOf(v.expr).forEach((n) => out.add(n));
  return out;
}

export function lengthNames(params, targets) {
  const out = reaching(params, targets, 'length');
  for (const v of params?.vars || []) if (/\d\s*(?:mm|cm|m|in|ft)\b|\d\s*["']/.test(v.expr)) out.add(v.name);
  return out;
}

export function markOf(params, targets) {
  const len = lengthNames(params, targets), ang = reaching(params, targets, 'angle');
  const count = new Set([...reaching(params, targets, 'count'), ...(() => { const s = new Set(); for (const l of params?.links || []) if (targets?.get(l.target)?.integer) usesOf(l.expr).forEach((n) => s.add(n)); return s; })()]);
  const out = new Map();
  for (const v of params?.vars || []) {
    if (v.measure) out.set(v.name, { mark: 'keeps', locked: true, why: 'measured' });   // 0.16 MW.899
    else if (!isDriving(v)) out.set(v.name, { mark: 'formula', locked: true, why: 'formula' });
    else if (len.has(v.name)) out.set(v.name, { mark: v.scale === false ? 'keeps' : 'scales', locked: false });
    else out.set(v.name, { mark: 'keeps', locked: true, why: ang.has(v.name) ? 'angle' : count.has(v.name) ? 'count' : 'nolength' });
  }
  return out;
}

export function parseFactors(text) {
  const parts = String(text ?? '').split(/[\s,;]+/).filter(Boolean);
  if (!parts.length) return { ok: false, error: 'mw378.err.nofactor' };
  const factors = [];
  for (const p of parts) {
    if (!/^\d*\.?\d+(?:[eE][+-]?\d+)?$/.test(p.replace(/^\+/, ''))) return { ok: false, error: 'mw378.err.notnumber', arg: p.slice(0, 20) };
    const f = Number(p);
    if (!Number.isFinite(f) || f <= 0) return { ok: false, error: 'mw378.err.positive', arg: p.slice(0, 20) };
    if (!factors.includes(f)) factors.push(f);
  }
  if (factors.length > FACTORS_MAX) return { ok: false, error: 'mw378.err.toomany', arg: FACTORS_MAX };
  return { ok: true, factors };
}

export function factorForTarget(values, name, target) {
  const v = values[name];
  if (!Number.isFinite(v) || v === 0) return { ok: false, error: 'mw378.err.zero_base' };
  const f = target / v;
  if (!Number.isFinite(f) || f <= 0) return { ok: false, error: 'mw378.err.positive', arg: formatNumber(f) };
  return { ok: true, factor: Number(f.toPrecision(12)) };
}

export const roundTo = (x, step) => (step > 0 ? Number((Math.round(x / step) * step).toPrecision(12)) : Number(x.toPrecision(12)));

/** The base row's values on top of every driving parameter's current value (a row may not set them all). */
export function baseValues(params, row) {
  const now = evaluateVars(params).values, out = {};
  for (const v of params?.vars || []) if (isDriving(v) && Number.isFinite(now.get(v.name))) out[v.name] = now.get(v.name);
  return { ...out, ...(row?.values || {}) };
}

export function planScaled({ params, features = null, rules = null, cfg = null, base, factors, step = 0, pattern = DEFAULT_PATTERN, marks }) {
  const start = baseValues(params, base), taken = new Set((cfg?.rows || []).map((r) => r.name.toLowerCase()));
  const sizes = [];
  for (const factor of factors) {
    const values = {}, changed = [];
    for (const [k, v] of Object.entries(start)) {
      const m = marks.get(k);
      values[k] = m && m.mark === 'scales' ? roundTo(v * factor, step) : v;
      if (values[k] !== v) changed.push(k);
    }
    const name = cleanName((String(pattern || '').trim() || DEFAULT_PATTERN).replace(/<base>/g, base.name).replace(/<factor>/g, formatNumber(factor)));
    const size = { name, factor, values, changed };
    if (!name) size.refused = t('configs.err.name');
    else if (taken.has(name.toLowerCase())) size.refused = t('configs.err.taken', { name });
    else if (taken.size + sizes.filter((s) => !s.refused).length >= CONFIG_MAX_ROWS) size.refused = t('configs.err.many', { n: CONFIG_MAX_ROWS });
    else {
      // the rules judge each size on top of the current values, as they judge a design table row
      const res = CR.checkRow(rules, params, features, { name, values });
      if (res.breaches.length) size.refused = [...new Set(res.breaches.map((b) => b.message))].join(' ');
      else if (Object.keys(res.sets).length) {
        size.adjusted = Object.entries(res.sets).map(([n, v]) => n);
        for (const [n, v] of Object.entries(res.sets)) { if (values[n] !== v && !changed.includes(n)) changed.push(n); values[n] = v; }
      }
    }
    if (!size.refused) taken.add(name.toLowerCase());
    sizes.push(size);
  }
  return { sizes };
}
