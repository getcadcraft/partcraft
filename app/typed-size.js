/* SPDX-License-Identifier: Apache-2.0 */
/**
 * typed-size.js — what a person types into a size box, read as one number (0.14 MW.164). DOM-free.
 *
 *   readSize(text, { kind: 'length' | 'angle' | 'count' | 'number' })
 *     → { ok: true, value, note } | { ok: false, why }      value: millimeters, degrees, a whole count or a plain number
 *   isFormula(text, names) → true when the text belongs to the parameters (an equation: expr.js), not to this reader
 *
 * Our own small recursive-descent reader (NEVER eval / Function):
 *   sum     := term (('+' | '-') term)*
 *   term    := unary (('*' | '/') unary)*
 *   unary   := ('-' | '+') unary | primary
 *   primary := quantity | '(' sum ')' unit?
 *   quantity := (number | whole ' ' n/d) unit? | feet inches
 *
 * expr.js stays the equation language and gives the unit factors; it is not the reader here because it turns a unit into a
 * plain factor as it reads (so "units cannot be multiplied" cannot be told), and has no mixed numbers or feet-and-inches.
 * "1 1/2" is one and a half; "1-1/2" is a subtraction. A unit on the bottom of a fraction names the whole fraction (1/4in is
 * a quarter inch). A number with no unit is millimeters (or degrees). No decimal comma here: where the app's language writes
 * one, a typed box turns it into a point before this reads it (decimal-comma.js); files and scripts keep the point.
 */
import { UNITS, parse as parseExpr } from './expr.js';
import { t } from './i18n.js';

export const MAX_TEXT = 200;
export const MAX_DEPTH = 20;

const NUMBER = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/;
const UNIT = /^(?:(mm|cm|m|in|ft|deg)(?![A-Za-z_])|(°|"|″|”|'|′|’))/;
const MARK = { '″': '"', '”': '"', '′': "'", '’': "'" };
const OPS = { '+': '+', '-': '-', '−': '-', '–': '-', '*': '*', '×': '*', '·': '*', '/': '/', '÷': '/', '(': '(', ')': ')' };
const UNIT_WORDS = new Set(['mm', 'cm', 'm', 'in', 'ft', 'deg']);
const isAngle = (u) => u === '°' || u === 'deg';
// ⌀ Ø in front of a diameter, R in front of a radius: said by the box already, so they are dropped
const PREFIX = /^(?:[⌀Øø]|[Rr](?=\s*[\d.(]))\s*/;
const PLAIN = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

class Refused extends Error {}
const no = (key, fills) => { throw new Refused(t(key, fills)); };

function tokenize(src, unread) {
  const out = [];
  let i = 0, space = false;
  while (i < src.length) {
    const rest = src.slice(i);
    if (/^\s/.test(rest)) { i++; space = true; continue; }
    const n = rest.match(NUMBER), u = n ? null : rest.match(UNIT);
    if (n) { out.push({ t: 'num', v: Number(n[0]), whole: /^\d+$/.test(n[0]), space }); i += n[0].length; }
    else if (u) { const w = u[1] || u[2]; out.push({ t: 'unit', u: MARK[w] || w, space }); i += u[0].length; }
    else if (OPS[src[i]]) { out.push({ t: OPS[src[i]], space }); i++; }
    else unread();
    space = false;
  }
  out.push({ t: 'end' });
  return out;
}

/** The tree walk and the arithmetic in one pass: a value is { v, dim: 0 | 'len' | 'ang', fraction? }. */
function evaluate(tk, unread, bare = 1) {
  let i = 0, depth = 0;
  const deeper = () => { if (++depth > MAX_DEPTH) no('size.err.deep'); };
  const withUnit = (v, u) => ({ v: v * UNITS[u], dim: isAngle(u) ? 'ang' : 'len' });

  /** A number, a mixed number (and with `bare`, a fraction n/d) at token k → { v, next } or null. */
  const numberAt = (k, bare = false) => {
    const a = tk[k];
    if (a.t !== 'num') return null;
    const b = tk[k + 1], c = tk[k + 2], d = tk[k + 3];
    if (a.whole && b.t === 'num' && b.whole && b.space && c.t === '/' && !c.space && d.t === 'num' && d.whole && !d.space && b.v < d.v) return { v: a.v + b.v / d.v, next: k + 4 };
    if (bare && a.whole && b.t === '/' && c.t === 'num' && c.whole && c.v > 0) return { v: a.v / c.v, next: k + 3 };
    return { v: a.v, next: k + 1 };
  };

  const quantity = () => {
    const n = numberAt(i);
    i = n.next;
    if (tk[i].t !== 'unit') return { v: n.v, dim: 0 };
    const u = tk[i++].u;
    const q = withUnit(n.v, u);
    q.fraction = { under: n.v, unit: u };   // for 1/4in: the unit may belong to the whole fraction
    // 1' 6" and 1ft 6in: feet with inches after them are one length
    if (u === "'" || u === 'ft') {
      const inch = numberAt(i, true);
      if (inch && tk[inch.next].t === 'unit' && (tk[inch.next].u === '"' || tk[inch.next].u === 'in')) {
        i = inch.next + 1;
        return { v: q.v + inch.v * UNITS.in, dim: 'len' };
      }
    }
    return q;
  };

  const primary = () => {
    if (tk[i].t === 'num') return quantity();
    if (tk[i].t !== '(') unread();
    i++;
    deeper();
    const inner = sum();
    depth--;
    if (tk[i].t !== ')') unread();
    i++;
    if (tk[i].t !== 'unit') return { v: inner.v, dim: inner.dim };
    const u = tk[i++].u;
    if (inner.dim) no('size.err.times');
    return withUnit(inner.v, u);
  };

  const unary = () => {
    if (tk[i].t !== '-' && tk[i].t !== '+') return primary();
    const minus = tk[i++].t === '-';
    deeper();
    const a = unary();
    depth--;
    return minus ? { v: -a.v, dim: a.dim } : a;
  };

  const term = () => {
    let a = unary();
    while (tk[i].t === '*' || tk[i].t === '/') {
      const op = tk[i++].t, b = unary();
      if (op === '*') {
        if (a.dim && b.dim) no('size.err.times');
        a = { v: a.v * b.v, dim: a.dim || b.dim };
        continue;
      }
      if (b.v === 0) no('size.err.zero');
      if (b.dim && !a.dim && b.fraction) a = withUnit(a.v / b.fraction.under, b.fraction.unit);
      else if (b.dim) no(a.dim ? 'size.err.by_unit' : 'size.err.into_unit');
      else a = { v: a.v / b.v, dim: a.dim };
    }
    return a;
  };

  const sum = () => {
    let a = term();
    while (tk[i].t === '+' || tk[i].t === '-') {
      let b;
      const op = tk[i++].t; b = term();
      if (a.dim && b.dim && a.dim !== b.dim) no('size.err.mixed');
      // 0.14 MW.358: a bare number beside a length is in the part's unit ("1in + 2" in an inch part is 3 in)
      if (bare !== 1) { if (a.dim === 'len' && !b.dim) b = { v: b.v * bare, dim: 'len' }; else if (b.dim === 'len' && !a.dim) a = { v: a.v * bare, dim: 'len' }; }
      a = { v: op === '+' ? a.v + b.v : a.v - b.v, dim: a.dim || b.dim };
    }
    return a;
  };

  const r = sum();
  if (tk[i].t === 'unit' && r.dim) no('size.err.times');
  if (tk[i].t !== 'end') unread();
  return !r.dim && bare !== 1 ? r.v * bare : r.v;
}

export function readSize(text, { kind = 'length', bare = 1 } = {}) {   // bare: millimeters in one unit-less number (0.14 MW.358: 25.4 in an inch part)
  const raw = String(text ?? '').trim();
  const refuse = (why) => ({ ok: false, why });
  if (!raw) return refuse(t('size.err.empty'));
  if (raw.length > MAX_TEXT) return refuse(t('size.err.long', { n: MAX_TEXT }));
  const body = raw.replace(PREFIX, '');
  const unread = () => no('size.err.read', { text: raw });
  try {
    let value;
    // a plain number, with or without the mm or ° the box has always ignored, is kept to the last digit
    const plain = body.replace(/\s*(?:mm|°)$/i, '');
    if (PLAIN.test(plain)) { value = Number(plain); if (kind === 'length' && bare !== 1 && !/mm$/i.test(body)) value = Number((value * bare).toPrecision(15)); }
    else {
      const tk = tokenize(body, unread);
      for (const k of tk) {
        if (k.t !== 'unit') continue;
        if (kind === 'count' || kind === 'number') no('size.err.no_unit');
        if (kind === 'angle' && !isAngle(k.u)) no('size.err.length_here');
        if (kind !== 'angle' && isAngle(k.u)) no('size.err.angle_here');
      }
      value = evaluate(tk, unread, kind === 'length' ? bare : 1);
      if (Number.isFinite(value)) value = Number(value.toPrecision(15));   // 1.5 × 25.4 is 38.1, not 38.099999999999994
    }
    if (!Number.isFinite(value)) no('size.err.finite');
    if (kind === 'count') {
      if (Math.abs(value - Math.round(value)) > 1e-9) no('size.err.whole', { v: String(Number(value.toPrecision(12))) });
      value = Math.round(value);
    }
    return { ok: true, value: Object.is(value, -0) ? 0 : value, note: '' };
  } catch (err) {
    if (!(err instanceof Refused)) throw err;
    return refuse(err.message);
  }
}

/**
 * Is this an equation (the parameters read it, as they always have)? It starts with "=", names only parameters the part
 * has, or uses a word or a sign that sizes do not have (a function, pi, rad, a name; ^ % < > = !).
 */
export function isFormula(text, names = []) {
  const s = String(text ?? '').trim();
  if (s.startsWith('=')) return true;
  const have = new Set(names);
  const p = have.size ? parseExpr(s) : null;
  if (p?.ok && p.uses.length && p.uses.every((n) => have.has(n))) return true;
  const body = s.replace(PREFIX, '');
  const words = [...body.matchAll(/([A-Za-z_][A-Za-z0-9_]*)|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/g)].map((m) => m[1]).filter(Boolean);
  // "1ft6in" reads as one word "in" after the numbers are taken, and "MM" is the old trailing unit
  return words.some((w) => !UNIT_WORDS.has(w) && !/^mm$/i.test(w)) || /[\^%<>=!]/.test(body);
}
