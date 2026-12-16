/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-params.js — the shared parameter file in an assembly (0.14 MW.556 lane 1; DOM-free).
 *
 *   An assembly keeps a copy of every placed part, and a part may link a shared parameter file (params.shared, MW.227).
 *   Here the parts of one assembly that link the same file (by its name) are updated together: the file is read once,
 *   by params-share.js (the only reader of the untrusted text), and each part takes it under its own link id.
 *
 *   sharedFiles(asm)                 → [{ name, pids: [part ids], count }] one entry per linked file name
 *   planUpdate(asm, name, text)      → { ok, name, shared: Map(pid → shared), changes: [{ name, was, now }], parts: [pid], bad } | { ok: false, error }
 *   applyUpdate(asm, plan)           → { rebuilt: [pid], errors } puts the file in each part and applies its equations (caller makes one undo step)
 *
 *   Lane 2: the assembly's own link (asm.shared) and formulas in joint Offset / Angle and pattern count / spacing.
 *   sharedFiles also lists it (`asm: true`); planUpdate / applyUpdate carry it.
 *   evalFormula(asm, text, key)      → { ok, expr, value } | { ok: false, error }  among the assembly's file names only
 *   setFormula(asm, target, key, text) → the same; keeps the formula on the joint or pattern (the value is applied by applyFormulas)
 *   dropFormula(target, key)         a number typed over it
 *   applyFormulas(asm)               → { changed: [{ name, key, was, now }], errors: [{ name, key, message }] } writes the results
 *   linkAsm(asm, text, name, id)     → { ok, bad } | { ok: false, error };  unlinkAsm(asm) keeps the numbers
 */
import { readSharedText, textHash } from './params-share.js';
import { allVars, evaluateVars } from './params.js';
import { applyPartParams } from './params-part.js';
import { JOINT_KEYS, PATTERN_KEYS } from './asm-params-read.js';
import { formatNumber, parse, evaluate } from './expr.js';
import { editPattern } from './asm-pattern.js';
import { t } from './i18n.js';

/** The files the placed parts link and the assembly's own, by file name; a part no instance uses is not counted. */
export function sharedFiles(asm) {
  const used = new Set((asm?.instances || []).map((i) => i.part));
  const by = new Map();
  if (asm?.shared) by.set(asm.shared.name, { name: asm.shared.name, pids: [], asm: true });
  for (const [pid, p] of Object.entries(asm?.parts || {})) {
    const s = p.part?.params?.shared;
    if (!s || !used.has(pid)) continue;
    if (!by.has(s.name)) by.set(s.name, { name: s.name, pids: [] });
    by.get(s.name).pids.push(pid);
  }
  return [...by.values()].map((f) => ({ ...f, count: f.pids.length }));
}

/** The values changed by an Update, as words for the status line. */
export const changeWords = (changes) => changes.slice(0, 6).map((c) => t('mw556.change', { name: c.name, was: c.was || '-', now: c.now || '-' })).join('; ') + (changes.length > 6 ? ' …' : '');

/** The value of each shared name a part uses, as text: "was" and "now" for the status line. */
const valueOf = (params, name) => { const v = evaluateVars(params).values.get(name); return v === undefined ? '' : formatNumber(v); };

export function planUpdate(asm, name, text) {
  const file = sharedFiles(asm).find((f) => f.name === name);
  if (!file) return { ok: false, error: 'none' };
  const shared = new Map(), changes = new Map(), parts = [];
  let bad = [];
  for (const pid of file.pids) {
    const params = asm.parts[pid].part.params;
    const r = readSharedText(text, name, params.shared.id);
    if (!r.ok) return { ok: false, error: r.error, bad: r.bad };
    if (!bad.length) bad = r.bad;
    if (r.shared.hash === params.shared.hash) continue;
    shared.set(pid, params.shared.follow ? { ...r.shared, follow: true } : r.shared);   // the part keeps its own Follow tick
    parts.push(pid);
    const trial = { ...params, shared: r.shared };
    for (const v of allVars(trial)) {
      const was = valueOf(params, v.name), now = valueOf(trial, v.name);
      if (was !== now) { if (!changes.has(v.name)) changes.set(v.name, { name: v.name, was, now }); }
    }
  }
  let own = null;   // the assembly's own link (lane 2)
  if (file.asm) {
    const r = readSharedText(text, name, asm.shared.id);
    if (!r.ok) return { ok: false, error: r.error, bad: r.bad };
    if (!bad.length) bad = r.bad;
    if (r.shared.hash !== asm.shared.hash) {
      own = r.shared;
      const before = { vars: [], links: [], shared: asm.shared }, after = { vars: [], links: [], shared: own };
      for (const v of new Set([...asm.shared.vars, ...own.vars].map((x) => x.name))) {
        const was = valueOf(before, v), now = valueOf(after, v);
        if (was !== now && !changes.has(v)) changes.set(v, { name: v, was, now });
      }
    }
  }
  return { ok: true, name, shared, own, changes: [...changes.values()], parts, bad, hash: textHash(text) };
}

// ---------------------------------------------------------------- the assembly's link and formulas (lane 2)

const asmValues = (asm) => (asm.shared ? evaluateVars({ vars: [], links: [], shared: asm.shared }).values : new Map());

/** What a value may be, by key: the same bounds the fields have. */
function bounded(value, key) {
  if (!Number.isFinite(value) || Math.abs(value) >= 1e9) return t('mw556.err.number');
  if (key === 'count' && !(Number.isInteger(Math.round(value * 1e9) / 1e9))) return t('mw556.err.whole', { value: formatNumber(value) });
  return null;
}

export function evalFormula(asm, text, key) {
  const expr = String(text ?? '').trim().replace(/^=\s*/, '');
  const r = parse(expr);
  if (!r.ok) return { ok: false, error: r.error };
  const values = asmValues(asm);
  const missing = r.uses.filter((n) => !values.has(n));
  if (missing.length) return { ok: false, error: asm.shared ? t('mw556.err.missing', { names: missing.join(', '), file: asm.shared.name }) : t('mw556.err.nolink', { names: missing.join(', ') }) };
  let value;
  try { value = evaluate(r.ast, values); } catch (e) { return { ok: false, error: e.message }; }
  const why = bounded(value, key);
  if (why) return { ok: false, error: why };
  return { ok: true, expr, value: key === 'count' ? Math.round(value) : Number(value.toPrecision(15)) };
}

export function setFormula(asm, target, key, text) {
  const r = evalFormula(asm, text, key);
  if (r.ok) target.expr = { ...target.expr, [key]: r.expr };
  return r;
}

export function dropFormula(target, key) {
  if (!target.expr) return;
  delete target.expr[key];
  if (!Object.keys(target.expr).length) delete target.expr;
}

/** Writes every formula's result into its joint or pattern. A formula that cannot be worked out keeps the old number and is listed. */
export function applyFormulas(asm) {
  const changed = [], errors = [];
  const run = (o, key, set) => {
    const r = evalFormula(asm, o.expr[key], key);
    if (!r.ok) { errors.push({ name: o.name, key, message: r.error }); return; }
    const was = o[key] ?? 0;
    if (Math.abs(was - r.value) <= 1e-12 * Math.max(1, Math.abs(was))) return;
    try { set(r.value); changed.push({ name: o.name, key, was, now: r.value }); }
    catch (e) { errors.push({ name: o.name, key, message: e.message }); }
  };
  for (const j of asm.joints || []) {
    if (!j.expr || j.sub) continue;   // a sub-assembly's formulas name its own file: its numbers are kept
    for (const k of JOINT_KEYS) if (j.expr[k] !== undefined) run(j, k, (v) => { j[k] = v; });
  }
  for (const p of asm.patterns || []) {
    if (!p.expr) continue;
    for (const k of PATTERN_KEYS) if (p.expr?.[k] !== undefined && !(k === 'spacing' && p.kind === 'circular')) run(p, k, (v) => editPattern(asm, p.id, { [k]: v }));
  }
  return { changed, errors };
}

export function linkAsm(asm, text, name, id) {
  const r = readSharedText(text, name, id);
  if (!r.ok) return r;
  asm.shared = r.shared;
  return { ok: true, bad: r.bad };
}

export function unlinkAsm(asm) {
  if (asm.follow && asm.shared) { asm.follow = asm.follow.filter((n) => n !== asm.shared.name); if (!asm.follow.length) delete asm.follow; }
  delete asm.shared;
  for (const o of [...(asm.joints || []), ...(asm.patterns || [])]) delete o.expr;
}

export function applyUpdate(asm, plan) {
  const rebuilt = [], errors = [];
  if (plan.own) asm.shared = plan.own;
  for (const pid of plan.parts) {
    const part = asm.parts[pid].part;
    part.params = { ...part.params, shared: plan.shared.get(pid) };
    const res = applyPartParams(part);
    if (res.errors?.length) errors.push(...res.errors.map((e) => ({ pid, ...e })));
    // a new object: the assembly builds this part again
    asm.parts[pid].part = JSON.parse(JSON.stringify(part));
    rebuilt.push(pid);
  }
  const formulas = plan.own ? applyFormulas(asm) : { changed: [], errors: [] };
  return { rebuilt, errors: [...errors, ...formulas.errors], formulas };
}
