/* SPDX-License-Identifier: Apache-2.0 */
/**
 * config-rules.js — configuration rules: which values and combinations of a part's parameters may be made (0.14 MW.145;
 * DOM-free, no part.js import). The app, the variant pack and the command line all judge with these.
 *
 *   part.rules (optional; written only when not empty; no file version bump: a rule changes no geometry by itself, so an
 *   older reader ignores the key) = [{ id, when, then: 'refuse' | 'set' | 'off', target?, value?, message, on?: false }]
 *     when     an expression over the parameters (expr.js); the rule holds when it gives anything but 0
 *     refuse   a change that makes it hold is not made; `message` says why
 *     set      parameter `target` (a driving one) takes the value of `value`
 *     off      feature `target` (its id) is turned off while it holds, and on again when it stops holding
 *
 *   Judging is one pass, never a loop: the holding `set` rules are worked out on the values given and applied, then every
 *   rule is read once more on the result. A `set` rule that still holds after its own set, or two sets of one parameter
 *   with different values, is a conflict, and a conflict sets nothing.
 *
 *   readRules(raw, params, features)   untrusted file data → clean rules, or null (none); throws Error in words
 *   ruleProblem(rule, params, features)  why a rule is broken (a name or feature it uses is gone …), or null
 *   usableRules(rules, params, features) the rules that are switched on and not broken
 *   checkRules(rules, values, features, { again }?)  → { breaches: [{ rule, message }], sets: { name: value },
 *                                      setBy: [{ rule, target, value }], off: [feature id], offBy: [{ rule, target }],
 *                                      conflicts: [{ target, rules: [id] }], errors: [{ rule, message }] }
 *                                      `again(sets)` → the values with those sets made (formulas follow); without it only
 *                                      the set names change
 *   checkParams(rules, params, features)  checkRules over a part's parameters
 *   checkRow(rules, params, features, row)  checkParams for a configuration row on top of the current values
 *   settle({ rules, rulesWas?, was?, params, features, strict? })  judge a change from `was` to `params` →
 *                                      { ok: false, refused: [{ rule, message }] } or { ok: true, off: Set, release: Set,
 *                                      sets, setBy, offBy, conflicts, still: [breaches that stand and were not refused] };
 *                                      makes the sets in `params`. Refused: a holding `refuse` rule that did not hold
 *                                      before, or that reads a value this change altered; `strict` refuses every one.
 *   valuesChanged(before, after)  did any parameter value change (a rename alone is not a change)
 *   followRules(rules, before, after)  renamed parameters are renamed inside the rules; a rule using a deleted one is
 *                                      switched off (it shows as broken)
 *   ruleStates(rules, params, features)  Map(id → { state: 'ok' | 'breached' | 'conflict' | 'broken' | 'off', why? })
 *   rangeExpr(name, min, max) / oneOfExpr(name, list)  the condition for "outside this range" / "not one of these"
 */
import { parse, evaluate, formatNumber, renameIn, NAME_RE, ExprError } from './expr.js';
import { LIMITS, evaluateVars, isDriving, varByName, cloneParams, allVars } from './params.js';
import { t } from './i18n.js';

export const RULES_MAX = 200;
export const MESSAGE_MAX = 200;
export const RULE_THEN = Object.freeze(['refuse', 'set', 'off']);
const ID_RE = /^[A-Za-z0-9_-]{1,24}$/;
const CONTROL = /[\u0000-\u001f\u007f]/g;
const FEATURE_ID_MAX = 60;

export const cleanMessage = (s) => String(s ?? '').replace(CONTROL, ' ').trim().slice(0, MESSAGE_MAX);
export const nextRuleId = (rules) => { const used = new Set((rules || []).map((r) => r.id)); let n = 1; while (used.has('r' + n)) n++; return 'r' + n; };
const goodExpr = (s) => typeof s === 'string' && s.length <= LIMITS.expr && parse(s).ok;

export function readRules(raw, params = null, features = null) {
  if (raw === null || raw === undefined) return null;
  if (!Array.isArray(raw) || raw.length > RULES_MAX) throw new Error(t('rules.err.list', { n: RULES_MAX }));
  const out = [], seen = new Set();
  raw.forEach((r, i) => {
    const n = i + 1;
    if (!r || typeof r !== 'object' || Array.isArray(r)) throw new Error(t('rules.err.rule', { n }));
    if (!RULE_THEN.includes(r.then)) throw new Error(t('rules.err.then', { n }));
    if (!goodExpr(r.when)) throw new Error(t('rules.err.when', { n }));
    if (r.message !== undefined && (typeof r.message !== 'string' || r.message.length > MESSAGE_MAX)) throw new Error(t('rules.err.message', { n, max: MESSAGE_MAX }));
    let id = typeof r.id === 'string' && ID_RE.test(r.id) && !seen.has(r.id) ? r.id : null;
    if (!id) id = nextRuleId([...out, ...raw.filter((x) => x && typeof x.id === 'string')]);
    seen.add(id);
    const rule = { id, when: r.when, then: r.then };
    if (r.then === 'set') {
      if (typeof r.target !== 'string' || !NAME_RE.test(r.target)) throw new Error(t('rules.err.target', { n }));
      if (!goodExpr(r.value)) throw new Error(t('rules.err.value', { n }));
      rule.target = r.target; rule.value = r.value;
    } else if (r.then === 'off') {
      if (typeof r.target !== 'string' || !r.target || r.target.length > FEATURE_ID_MAX) throw new Error(t('rules.err.target', { n }));
      rule.target = r.target;
    }
    rule.message = cleanMessage(r.message);
    if (r.on === false) rule.on = false;
    out.push(rule);
  });
  return out.length ? out : null;
}

const usesOfRule = (rule) => {
  const names = new Set(parse(rule.when).uses || []);
  if (rule.then === 'set') { for (const n of parse(rule.value).uses || []) names.add(n); names.add(rule.target); }
  return names;
};

export function ruleProblem(rule, params, features) {
  const w = parse(rule.when);
  if (!w.ok) return w.error;
  const v = rule.then === 'set' ? parse(rule.value) : null;
  if (v && !v.ok) return v.error;
  for (const n of [...w.uses, ...(v ? v.uses : [])]) if (!params || !allVars(params).some((v) => v.name === n)) return t('rules.broken.name', { name: n });
  if (rule.then === 'set') {
    const target = params && varByName(params, rule.target);
    if (!target) return t('rules.broken.name', { name: rule.target });
    if (!isDriving(target)) return t('rules.broken.driven', { name: rule.target });
  }
  if (rule.then === 'off' && !(features || []).some((f) => f.id === rule.target)) return t('rules.broken.feature');
  return null;
}

export const usableRules = (rules, params, features) => (rules || []).filter((r) => r.on !== false && !ruleProblem(r, params, features));
export const messageOf = (rule) => rule.message || t('rules.default_message', { when: rule.when });
const differs = (a, b) => !(Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b)));

export function checkRules(rules, values, features = null, { again = null } = {}) {
  const live = (rules || []).filter((r) => r.on !== false);
  const base = values instanceof Map ? values : new Map(Object.entries(values || {}));
  const errors = new Map(), conflicts = new Map();
  const run = (rule, src, vals) => {
    const p = parse(src);
    try {
      if (!p.ok) throw new ExprError(p.error);
      return evaluate(p.ast, vals);
    } catch (e) {
      if (!(e instanceof ExprError)) throw e;
      errors.set(rule.id, { rule, message: e.message });
      return null;
    }
  };
  const holds = (rule, vals) => { const x = run(rule, rule.when, vals); return x !== null && x !== 0; };
  const conflict = (target, ids) => {
    const c = conflicts.get(target) || { target, rules: [] };
    for (const id of ids) if (!c.rules.includes(id)) c.rules.push(id);
    conflicts.set(target, c);
  };

  // pass 1: the sets that apply to the values given
  const wanted = new Map();   // target → [{ rule, value }]
  for (const rule of live) {
    if (rule.then !== 'set' || !base.has(rule.target) || !holds(rule, base)) continue;
    const value = run(rule, rule.value, base);
    if (value !== null) wanted.set(rule.target, [...(wanted.get(rule.target) || []), { rule, value }]);
  }
  for (const [target, list] of wanted) {
    if (list.some((x) => differs(x.value, list[0].value))) { conflict(target, list.map((x) => x.rule.id)); wanted.delete(target); }
  }
  const resultOf = () => {
    const sets = new Map([...wanted].map(([k, list]) => [k, list[0].value]));
    if (!sets.size) return base;
    return again ? again(sets) : new Map([...base, ...sets]);
  };
  // pass 2: a set must have put right what made its rule hold
  let result = resultOf();
  const stuck = [...wanted].filter(([, list]) => list.some((x) => holds(x.rule, result)));
  for (const [target, list] of stuck) { conflict(target, list.map((x) => x.rule.id)); wanted.delete(target); }
  if (stuck.length) result = resultOf();

  const sets = {}, setBy = [];
  for (const [target, list] of wanted) {
    if (!differs(base.get(target), list[0].value)) continue;
    sets[target] = list[0].value;
    for (const x of list) setBy.push({ rule: x.rule, target, value: x.value });
  }
  const breaches = [], offBy = [], off = new Set();
  const ids = features ? new Set(features.map((f) => f.id)) : null;
  for (const rule of live) {
    if (rule.then === 'refuse' && holds(rule, result)) breaches.push({ rule, message: messageOf(rule) });
    if (rule.then === 'off' && (!ids || ids.has(rule.target)) && holds(rule, result)) { off.add(rule.target); offBy.push({ rule, target: rule.target }); }
  }
  return { breaches, sets, setBy, off: [...off], offBy, conflicts: [...conflicts.values()], errors: [...errors.values()] };
}

export function checkParams(rules, params, features) {
  const p = params || { vars: [], links: [] };
  return checkRules(usableRules(rules, p, features), evaluateVars(p).values, features, { again: (sets) => evaluateVars(p, sets).values });
}

export function checkRow(rules, params, features, row) {
  const p = cloneParams(params || { vars: [], links: [] });
  for (const [k, v] of Object.entries(row.values)) { const w = varByName(p, k); if (w) w.expr = formatNumber(v); }
  return checkParams(rules, p, features);
}

/** Parameters renamed in place (same position, new name): old → new, as configs.js followParams reads them. */
function renames(before, after) {
  const b = before?.vars || [], a = after?.vars || [], out = new Map();
  if (b.length === a.length) b.forEach((v, i) => { if (v.name !== a[i].name) out.set(v.name, a[i].name); });
  return out;
}

export function settle({ rules, rulesWas = rules, was = null, params, features, strict = false }) {
  const now = params || { vars: [], links: [] };
  const res = checkParams(rules, now, features);
  const sets = new Map(Object.entries(res.sets));
  // the values before, under the names they have now
  const ren = renames(was, now);
  const before = new Map();
  if (was) for (const [k, v] of evaluateVars(was).values) before.set(ren.get(k) || k, v);
  const after = evaluateVars(now, sets.size ? sets : null).values;
  const changed = new Set([...after.keys()].filter((k) => !before.has(k) || differs(before.get(k), after.get(k))));
  const heldBefore = (rule) => { const p = parse(rule.when); try { return p.ok && evaluate(p.ast, before) !== 0; } catch (e) { if (!(e instanceof ExprError)) throw e; return false; } };
  const asked = !was || [...evaluateVars(now).values].some(([k, v]) => !before.has(k) || differs(before.get(k), v));
  const refused = res.breaches.filter((b) => strict || (asked && (!heldBefore(b.rule) || [...(parse(b.rule.when).uses || [])].some((n) => changed.has(n)))));
  if (refused.length) return { ok: false, refused };
  for (const [k, v] of sets) varByName(now, k).expr = formatNumber(v);
  const offWas = was ? checkParams(rulesWas, was, features).off : [];
  const off = new Set(res.off);
  return { ok: true, off, release: new Set(offWas.filter((id) => !off.has(id))), sets: res.sets, setBy: res.setBy, offBy: res.offBy, conflicts: res.conflicts, still: res.breaches };
}

/** Did any value change from `before` to `after`? A rename alone is not a change. */
export function valuesChanged(before, after) {
  const ren = renames(before, after), was = new Map(), now = evaluateVars(after || { vars: [], links: [] }).values;
  for (const [k, v] of evaluateVars(before || { vars: [], links: [] }).values) was.set(ren.get(k) || k, v);
  return was.size !== now.size || [...now].some(([k, v]) => !was.has(k) || differs(was.get(k), v));
}

export function followRules(rules, before, after) {
  if (!rules || !rules.length) return null;
  const ren = renames(before, after);
  const had = new Set((before ? allVars(before) : []).map((v) => v.name)), has = new Set((after ? allVars(after) : []).map((v) => v.name));
  return rules.map((r) => {
    const out = { ...r };
    const gone = [...usesOfRule(r)].some((n) => had.has(n) && !has.has(ren.get(n) || n));
    if (gone) { out.on = false; return out; }
    for (const [from, to] of ren) {
      if (!usesOfRule(r).has(from)) continue;
      out.when = renameIn(out.when, from, to);
      if (out.then === 'set') { out.value = renameIn(out.value, from, to); if (out.target === from) out.target = to; }
    }
    return out;
  });
}

export function ruleStates(rules, params, features) {
  const out = new Map();
  const res = checkParams(rules, params, features);
  const inConflict = new Set(res.conflicts.flatMap((c) => c.rules));
  // two sets of one parameter under the same condition with different values conflict whether or not it holds now
  const sets = usableRules(rules, params, features).filter((r) => r.then === 'set');
  const values = params ? evaluateVars(params).values : new Map();
  const valueOf = (r) => { try { return evaluate(parse(r.value).ast, values); } catch (e) { if (!(e instanceof ExprError)) throw e; return NaN; } };
  const bare = (r) => r.when.replace(/\s+/g, '');
  for (const a of sets) for (const b of sets) if (a !== b && a.target === b.target && bare(a) === bare(b) && differs(valueOf(a), valueOf(b))) inConflict.add(a.id);
  const refused = new Set(res.breaches.map((b) => b.rule.id)), toSet = new Set(res.setBy.map((s) => s.rule.id));
  const toOff = new Set(res.offBy.filter((o) => !(features || []).find((f) => f.id === o.target)?.suppressed).map((o) => o.rule.id));
  const failed = new Map(res.errors.map((e) => [e.rule.id, e.message]));
  for (const r of rules || []) {
    const why = ruleProblem(r, params, features) || failed.get(r.id);
    out.set(r.id, why ? { state: 'broken', why } : r.on === false ? { state: 'off' } : inConflict.has(r.id) ? { state: 'conflict' }
      : refused.has(r.id) || toSet.has(r.id) || toOff.has(r.id) ? { state: 'breached' } : { state: 'ok' });
  }
  return out;
}

/** "name is outside min … max" (one end may be left empty); null when neither end is a value. */
export function rangeExpr(name, min, max) {
  const lo = String(min ?? '').trim(), hi = String(max ?? '').trim();
  const parts = [lo ? `${name} < ${lo}` : '', hi ? `${name} > ${hi}` : ''].filter(Boolean);
  const out = parts.join(' or ');
  return out && parse(out).ok ? out : null;
}
/** "name is not one of these" for a list written "1, 2, 3"; null when the list is empty or not made of values. */
export function oneOfExpr(name, list) {
  const items = String(list ?? '').split(/[,;]/).map((s) => s.trim()).filter(Boolean);
  if (!items.length || items.some((x) => !parse(x).ok)) return null;
  const out = `not (${items.map((x) => `${name} == ${x}`).join(' or ')})`;   // i18n-ignore: generated formula text (expression syntax), not words
  return out.length <= LIMITS.expr && parse(out).ok ? out : null;
}
