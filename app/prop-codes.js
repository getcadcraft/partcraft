/* SPDX-License-Identifier: Apache-2.0 */
/**
 * prop-codes.js (0.16 MW.1021): {codes} in words, and the properties that are worked out from them. DOM-free; no eval.
 *
 *   fillCodes(text, lookup)         each {…} with no brace inside is replaced by lookup(inside) when that gives a string; else it stays
 *   fillNote(text, lookup)          the same for a note's words, which are CAD multi-line text: values are escaped, a code that
 *                                   stays keeps its braces, {dia} and {sdia} are the diameter sign
 *   valueTextOf(part, field)        a property's value as words; a worked-out one is worked out from the part as it is now
 *   paramText(part, name, units)    a parameter's value as words (null = no parameter of that name)
 *
 * A code in a worked-out property is, in this order: a parameter's name; an expression over parameters (expr.js);
 * prop:Name or the bare name of another property (any case). A property that reaches itself shows the circle word.
 */
import { compute } from './expr.js';
import { evaluateVars } from './params.js';
import * as PU from './part-units.js';
import { readUnits, plain } from './drawing-units.js';
import { t } from './i18n.js';

export const MAX_OUT = 500;      // characters a worked-out value may grow to
const MAX_DEPTH = 100;           // properties in a chain (a part holds 100)
const CODE_RE = /\{([^{}]*)\}/g;
/** Symbol names keep their meaning on a drawing: never read as a value. */
export const SYMBOL_NAMES = Object.freeze(['dia', 'sdia', 'square', 'proj', 'free', 'tangent', 'unequal', 'stat', 'cont', 'between']);
const NOTE_SIGNS = Object.freeze({ dia: 'Ø', sdia: 'SØ' });

export const fillCodes = (text, lookup) => String(text).replace(CODE_RE, (m, inside) => { const v = lookup(inside); return typeof v === 'string' ? v : m; });

const escapeNote = (s) => s.replace(/[\\{}]/g, '\\$&');
export function fillNote(text, lookup) {
  const s = String(text);
  if (!s.includes('{')) return s;
  // a brace after a backslash is a typed brace; a group with a format code in it ({\H0.7x;…}) is left to the text reader
  return s.replace(/(?<!\\)\{([^{}\\]*)\}/g, (m, inside) => {
    if (Object.hasOwn(NOTE_SIGNS, inside)) return NOTE_SIGNS[inside];
    const v = SYMBOL_NAMES.includes(inside) ? null : lookup(inside);
    return typeof v === 'string' ? escapeNote(v) : '\\{' + inside + '\\}';
  });
}

// ------------------------------------------------------------------------------------------------ parameters

const paramValues = (part) => (part?.params?.vars || part?.params?.shared ? evaluateVars(part.params).values : new Map());

/** 'count' and 'angle' parameters are not lengths: by the unit in the parameter's own line, or by a field it alone drives. */
function isLength(part, name) {
  const v = part.params.vars?.find((x) => x.name === name) || part.params.shared?.vars?.find((x) => x.name === name);
  if (v && /\d\s*(deg|rad|°)/.test(String(v.expr))) return false;
  if (v?.measure?.kind === 'angle') return false;
  return !(part.params.links || []).some((l) => String(l.expr).trim() === name && /\.(count|countBack|count2|countBack2|layers|[A-Za-z]*[Aa]ngle[A-Za-z]*|taper|teeth|turns)$/.test(l.target));
}

const figure = (v) => String(Number(v.toPrecision(6)) + 0);

/** A length in the given unit ({ unit, places … } as part.sizeUnits) with its places; millimeters by default. */
function lengthText(mm, units) {
  const r = units ? readUnits(units, true) : null, u = plain(r);
  if (u) return PU.show(mm, 'length', u);
  return r && r.places !== undefined ? mm.toFixed(r.places) : String(Number(mm.toFixed(4)) + 0);
}

export function paramText(part, name, units = part?.sizeUnits, values = null) {
  const vals = values || paramValues(part);
  const v = vals.get(name);
  if (v === undefined) return null;
  return isLength(part, name) ? lengthText(v, units) : figure(v);
}

// ------------------------------------------------------------------------------------------------ worked-out properties

const fields = (part) => part?.props?.fields || [];
const byName = (part, name) => { const n = String(name).trim().toLowerCase(); return fields(part).find((f) => f.name.toLowerCase() === n) || null; };

/** What the words inside one pair of braces are → { param } | { number } | { field } | null. */
function read(part, inside, vals) {
  const s = inside.trim();
  if (s.startsWith('prop:')) { const f = byName(part, s.slice(5)); return f ? { field: f } : null; }
  if (vals.has(s)) return { param: s };
  const r = compute(s, vals);
  if (r.ok) return { number: r.value };
  const f = byName(part, s);
  return f ? { field: f } : null;
}

const refsOf = (part, f, vals) => (f.kind !== 'formula' ? [] : [...String(f.value).matchAll(CODE_RE)].map((m) => read(part, m[1], vals)?.field).filter(Boolean));

/** Does this property use itself, straight or through others? */
export function inCircle(part, f, vals = paramValues(part)) {
  const todo = refsOf(part, f, vals), seen = new Set();
  while (todo.length) {
    const g = todo.pop();
    if (g === f) return true;
    if (seen.has(g)) continue;
    seen.add(g);
    todo.push(...refsOf(part, g, vals));
  }
  return false;
}

const plainValue = (f) => (f.kind === 'yesno' ? t(f.value ? 'pprops.yes' : 'pprops.no') : String(f.value));

export function valueTextOf(part, field) {
  if (field.kind !== 'formula') return plainValue(field);
  const vals = paramValues(part), memo = new Map();
  const work = (f, depth) => {
    if (f.kind !== 'formula') return plainValue(f);
    if (memo.has(f)) return memo.get(f);
    if (depth > MAX_DEPTH || inCircle(part, f, vals)) { const w = t('pprops.circle'); memo.set(f, w); return w; }
    const out = fillCodes(f.value, (inside) => {
      const r = read(part, inside, vals);
      if (!r) return null;
      if (r.param !== undefined) return paramText(part, r.param, part.sizeUnits, vals);
      if (r.number !== undefined) return figure(r.number);
      return work(r.field, depth + 1);
    }).slice(0, MAX_OUT);
    memo.set(f, out);
    return out;
  };
  return work(field, 0);
}

/** The lookup for the codes a drawing takes from the part: prop:Name and param:name. */
export function partLookup(part, units = null) {
  let vals = null;
  return (inside) => {
    const s = inside.trim();
    if (s.startsWith('prop:')) { const f = byName(part, s.slice(5)); return f ? valueTextOf(part, f) : null; }
    if (s.startsWith('param:')) return paramText(part, s.slice(6).trim(), units || { unit: 'mm' }, (vals ||= paramValues(part)));
    return null;
  };
}
