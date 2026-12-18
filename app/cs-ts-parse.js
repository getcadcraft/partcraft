/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cs-ts-parse.js — the reader of TypeScript scripts (MW.582; our own, DOM-free). It reads the subset a part script needs, and
 * records where every type stood, so the types can be taken out without moving a line: parseTs(src) → { body, strip() }.
 * Types are read and thrown away: nothing is checked. enum, namespace, class, decorators, async and regular expressions are
 * refused with a message and their line. The tree is run by cs-lang-ts.js; nothing is ever handed to JavaScript's eval.
 */
import { CsError } from './cs-values.js';
import { t } from './i18n.js';

const PUNCT = ['...', '===', '!==', '**=', '<<=', '&&=', '||=', '??=', '=>', '==', '!=', '<=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<',
  '{', '}', '(', ')', '[', ']', ';', ',', '<', '>', '+', '-', '*', '/', '%', '&', '|', '^', '!', '~', '?', ':', '=', '.', '@', '#'];   // '>' stays single: it closes type arguments
const ID_START = /[\p{L}_$]/u, ID_PART = /[\p{L}\p{N}_$‌‍]/u;
const ESC = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };
const MAX_DEPTH = 150;

function lineTable(src) { const at = [0]; for (let i = 0; i < src.length; i++) if (src[i] === '\n') at.push(i + 1); return at; }
function posOf(table, i) { let lo = 0, hi = table.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (table[m] <= i) lo = m; else hi = m - 1; } return { line: lo + 1, col: i - table[lo] + 1 }; }

const fail = (table, i, code, params) => { const p = posOf(table, i); throw new CsError(t('script.ts.err.' + code, params), { line: p.line, col: p.col }); };

function tokenize(src, table, from, to) {
  const out = [];
  let i = from, nl = false, operand = false;   // operand: the last token can end an expression (so '/' divides)
  const push = (type, v, s, e, extra) => { const p = posOf(table, s); out.push({ type, v, s, e, line: p.line, col: p.col, nl, ...extra }); nl = false; };
  while (i < to) {
    const c = src[i];
    if (c === '\n') { nl = true; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < to && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      if (end < 0 || end >= to) fail(table, i, 'comment_open');
      if (src.slice(i, end).includes('\n')) nl = true;
      i = end + 2; continue;
    }
    const s = i;
    if (ID_START.test(c)) {
      while (i < to && ID_PART.test(src[i])) i++;
      const w = src.slice(s, i);
      push('name', w, s, i);
      operand = !/^(return|typeof|case|in|of|new|delete|void|throw|else|do)$/.test(w);
      continue;
    }
    if (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1] || ''))) {
      const m = /^(0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*(?:\.(?:\d[\d_]*)?)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?)/.exec(src.slice(i, Math.min(to, i + 400)));
      i += m[0].length;
      if (i < to && ID_START.test(src[i])) fail(table, s, 'bad_number');
      const v = Number(m[0].replace(/_/g, ''));
      if (Number.isNaN(v)) fail(table, s, 'bad_number');
      push('num', v, s, i); operand = true; continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      const parts = [];
      let text = '';
      i++;
      for (;;) {
        if (i >= to || (c !== '`' && src[i] === '\n')) fail(table, s, 'string_open');
        const d = src[i];
        if (d === c) { i++; break; }
        if (d === '\\') {
          const e = src[i + 1];
          if (e === 'u' || e === 'x') {
            const m = /^\\(?:u\{([\da-fA-F]{1,6})\}|u([\da-fA-F]{4})|x([\da-fA-F]{2}))/.exec(src.slice(i, i + 12));
            const cp = m ? parseInt(m[1] || m[2] || m[3], 16) : NaN;
            if (!(cp <= 0x10ffff)) fail(table, i, 'bad_escape');
            text += String.fromCodePoint(cp); i += m[0].length; continue;
          }
          if (e !== '\n') text += Object.hasOwn(ESC, e) ? ESC[e] : e;
          i += 2; continue;
        }
        if (c === '`' && d === '$' && src[i + 1] === '{') {
          const a = i + 2;
          let depth = 1, q = '';
          for (i = a; i < to && depth; i++) {
            const x = src[i];
            if (q) { if (x === '\\') i++; else if (x === q) q = ''; continue; }
            if (x === '"' || x === "'" || x === '`') q = x; else if (x === '{') depth++; else if (x === '}') depth--;
          }
          if (depth) fail(table, s, 'string_open');
          parts.push(text, { from: a, to: i - 1 }); text = ''; continue;
        }
        text += d; i++;
      }
      parts.push(text);
      if (c === '`') push('tpl', null, s, i, { parts }); else push('str', text, s, i);
      operand = true; continue;
    }
    if (c === '/' && !operand && src[i + 1] !== '=') fail(table, i, 'regex');
    let p = null;
    for (const x of PUNCT) if (src.startsWith(x, i) && i + x.length <= to) { p = x; break; }
    if (p === '?.' && /\d/.test(src[i + 2] || '')) p = '?';
    if (!p) fail(table, i, 'bad_char', { char: c });
    i += p.length;
    push('punct', p, s, i);
    operand = p === ')' || p === ']' || p === '}' || p === '++' || p === '--' || (p === '!' && operand);
  }
  const p = posOf(table, to);
  out.push({ type: 'eof', v: '', s: to, e: to, line: p.line, col: p.col, nl: true });
  return out;
}

const BIN = { '??': 1, '||': 2, '&&': 3, '|': 4, '^': 5, '&': 6, '==': 7, '!=': 7, '===': 7, '!==': 7, '<': 8, '>': 8, '<=': 8, '>=': 8, in: 8, instanceof: 8, '<<': 9, '>>': 9, '>>>': 9, '+': 10, '-': 10, '*': 11, '/': 11, '%': 11, '**': 12 };
const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '**=', '<<=', '>>=', '>>>=', '&=', '|=', '^=', '&&=', '||=', '??=']);
const RESERVED = new Set(['break', 'case', 'catch', 'const', 'continue', 'default', 'do', 'else', 'finally', 'for', 'function', 'if', 'in', 'instanceof', 'new', 'return', 'switch', 'throw', 'try', 'typeof', 'var', 'void', 'while', 'delete', 'class', 'enum', 'extends', 'super', 'import', 'export', 'with', 'yield', 'await']);

class Parser {
  constructor(src, table, from, to, blanks) {
    this.src = src; this.table = table; this.blanks = blanks;
    this.toks = tokenize(src, table, from, to); this.i = 0; this.depth = 0;
  }
  get tok() { return this.toks[this.i]; }
  peek(n = 1) { return this.toks[Math.min(this.i + n, this.toks.length - 1)]; }
  next() { const x = this.toks[this.i]; if (this.i < this.toks.length - 1) this.i++; return x; }
  is(v, tk = this.tok) { return (tk.type === 'punct' || tk.type === 'name') && tk.v === v; }
  eat(v) { if (this.is(v)) return this.next(); return null; }
  err(code, params, tk = this.tok) { fail(this.table, tk.s, code, params); }
  unexpected(want) { const tk = this.tok; this.err(want ? 'expected' : 'unexpected', { want, got: tk.type === 'eof' ? t('script.ts.end') : this.src.slice(tk.s, Math.min(tk.e, tk.s + 30)) }); }
  expect(v) { if (this.is(v)) return this.next(); return this.unexpected(v); }
  name() { if (this.tok.type !== 'name' || RESERVED.has(this.tok.v)) this.unexpected(); return this.next().v; }
  down() { if (++this.depth > MAX_DEPTH) this.err('too_deep'); }
  /** Everything from token index a up to the last read token is a type: stripped. */
  blank(a) { if (this.i > a) this.blanks.push([this.toks[a].s, this.toks[this.i - 1].e]); }
  semi() {
    if (this.eat(';')) return;
    if (this.tok.type === 'eof' || this.is('}') || this.tok.nl) return;
    this.unexpected(';');
  }

  // ---- types (read and dropped)
  balanced(open, close) {
    this.expect(open);
    for (let d = 1; d;) {
      if (this.tok.type === 'eof') this.unexpected(close);
      const x = this.next();
      if (x.type !== 'punct') continue;
      if (x.v === open) d++; else if (x.v === close) d--; else if (open === '<' && x.v === '<<') d += 2;
    }
  }
  type() {
    this.down();
    this.unionType();
    if (this.is('extends') && !this.tok.nl) { this.next(); this.unionType(); if (this.eat('?')) { this.type(); this.expect(':'); this.type(); } }
    this.depth--;
  }
  unionType() {
    if (this.is('|') || this.is('&')) this.next();
    do { this.postfixType(); } while (this.eat('|') || this.eat('&'));
  }
  postfixType() {
    this.primaryType();
    while (this.is('[') && !this.tok.nl) { this.next(); if (!this.is(']')) this.type(); this.expect(']'); }
  }
  primaryType() {
    const x = this.tok;
    if (x.type === 'str' || x.type === 'num' || x.type === 'tpl') { this.next(); return; }
    if (this.is('-') && this.peek().type === 'num') { this.next(); this.next(); return; }
    if (this.is('{')) { this.balanced('{', '}'); return; }
    if (this.is('[')) { this.balanced('[', ']'); return; }
    if (this.is('(')) { this.balanced('(', ')'); if (this.eat('=>')) this.type(); return; }
    if (this.is('<')) { this.balanced('<', '>'); this.balanced('(', ')'); this.expect('=>'); this.type(); return; }
    if (x.type !== 'name') this.unexpected(t('script.ts.a_type'));
    this.next();
    if (['keyof', 'typeof', 'readonly', 'unique', 'infer', 'new', 'asserts'].includes(x.v) && (this.tok.type === 'name' || this.is('(') || this.is('[') || this.is('{'))) { this.postfixType(); return; }
    while (this.eat('.')) this.next();
    if (this.is('<') && !this.tok.nl) this.balanced('<', '>');
    if (this.is('is') && !this.tok.nl) { this.next(); this.type(); }
  }
  /** ': Type' (with '?' or '!' before it) if there is one */
  annotation() {
    const a = this.i;
    if (this.is('?') || this.is('!')) this.next();
    if (this.eat(':')) this.type();
    this.blank(a);
  }
  typeParams() { if (this.is('<')) { const a = this.i; this.balanced('<', '>'); this.blank(a); } }

  // ---- patterns and parameters
  pattern() {
    this.down();
    let p;
    const x = this.tok;
    if (this.eat('[')) {
      const items = []; let rest = null;
      while (!this.is(']')) {
        if (this.is(',')) { this.next(); items.push(null); continue; }
        if (this.eat('...')) { rest = this.pattern(); break; }
        const item = this.pattern();
        items.push({ p: item, def: this.eat('=') ? this.assignment() : null });
        if (!this.is(']')) this.expect(',');
      }
      this.expect(']');
      p = { k: 'parr', items, rest, line: x.line };
    } else if (this.eat('{')) {
      const items = []; let rest = null;
      while (!this.is('}')) {
        if (this.eat('...')) { rest = this.pattern(); break; }
        const k = this.tok;
        if (k.type !== 'name' && k.type !== 'str' && k.type !== 'num') this.unexpected();
        this.next();
        const target = this.eat(':') ? this.pattern() : (k.type === 'name' && !RESERVED.has(k.v) ? { k: 'id', name: k.v, line: k.line } : this.unexpected(':'));
        items.push({ key: String(k.v), p: target, def: this.eat('=') ? this.assignment() : null });
        if (!this.is('}')) this.expect(',');
      }
      this.expect('}');
      p = { k: 'pobj', items, rest, line: x.line };
    } else p = { k: 'id', name: this.name(), line: x.line };
    this.depth--;
    return p;
  }
  params() {
    this.expect('(');
    const list = [];
    while (!this.is(')')) {
      if (this.tok.type === 'name' && /^(public|private|protected|readonly)$/.test(this.tok.v) && this.peek().type === 'name') this.err('no_class');
      if (this.is('this')) { const a = this.i; this.next(); if (this.eat(':')) this.type(); this.eat(','); this.blank(a); continue; }
      const rest = !!this.eat('...');
      const p = this.pattern();
      this.annotation();
      list.push({ p, rest, def: this.eat('=') ? this.assignment() : null });
      if (!this.is(')')) this.expect(',');
    }
    this.expect(')');
    return list;
  }
  /** Try an arrow function here: ( … ) [: T] => or <T>( … ) =>. null (and nothing consumed) when it is not one. */
  tryArrow() {
    const x = this.tok;
    if (x.type === 'name' && this.is('=>', this.peek()) && !RESERVED.has(x.v)) {
      this.next(); this.next();
      return this.arrowBody([{ p: { k: 'id', name: x.v, line: x.line }, rest: false, def: null }], x);
    }
    if (!this.is('(') && !this.is('<')) return null;
    const i = this.i, n = this.blanks.length, d = this.depth;
    let params;
    try {
      this.typeParams();
      params = this.params();
      if (this.is(':')) { const a = this.i; this.next(); this.type(); this.blank(a); }
      this.expect('=>');
    } catch (e) {
      if (!(e instanceof CsError)) throw e;
      this.i = i; this.blanks.length = n; this.depth = d; return null;
    }
    return this.arrowBody(params, x);
  }
  arrowBody(params, x) {
    if (this.is('{')) return { k: 'fn', params, body: this.block(), arrow: true, name: '', line: x.line };
    const e = this.assignment();
    return { k: 'fn', params, body: [{ k: 'return', e, line: e.line, col: e.col }], arrow: true, name: '', line: x.line };
  }
  funcRest(name, x) {
    this.typeParams();
    const params = this.params();
    if (this.is(':')) { const a = this.i; this.next(); this.type(); this.blank(a); }
    if (!this.is('{')) return null;   // an overload's declaration: no body
    return { k: 'fn', params, body: this.block(), arrow: false, name, line: x.line };
  }

  // ---- expressions
  expression() {
    const x = this.tok, first = this.assignment();
    if (!this.is(',')) return first;
    const list = [first];
    while (this.eat(',')) list.push(this.assignment());
    return { k: 'seq', list, line: x.line, col: x.col };
  }
  assignment() {
    this.down();
    let out = this.tryArrow();
    if (!out) {
      const x = this.tok, left = this.conditional();
      const op = this.peekOp();
      if (op && ASSIGN.has(op.v)) {
        this.i += op.n;
        const simple = left.k === 'id' || left.k === 'member';
        const target = simple ? left : op.v === '=' && (left.k === 'array' || left.k === 'object') ? this.toPattern(left, x) : this.err('bad_target', undefined, x);
        out = { k: 'assign', op: op.v, target, e: this.assignment(), line: x.line, col: x.col };
      } else out = left;
    }
    this.depth--;
    return out;
  }
  toPattern(e, x) {
    if (e.k === 'id' || e.k === 'member') return e;
    if (e.k === 'assign' && e.op === '=') return this.err('bad_target', undefined, x);
    if (e.k === 'array') return { k: 'parr', items: e.items.map((i) => (i === null ? null : { p: this.toPattern(i, x), def: null })), rest: null };
    return this.err('bad_target', undefined, x);
  }
  conditional() {
    const x = this.tok, c = this.binary(1);
    if (!this.is('?')) return c;
    this.next();
    const a = this.assignment();
    this.expect(':');
    return { k: 'cond', c, a, b: this.assignment(), line: x.line, col: x.col };
  }
  /** The operator here ('>=', '>>', '>>>' … are written as separate '>' tokens) → { v, n tokens } or null. */
  peekOp() {
    const x = this.tok;
    if (x.type !== 'punct') return x.v === 'in' || x.v === 'instanceof' ? { v: x.v, n: 1 } : null;
    if (x.v !== '>') return { v: x.v, n: 1 };
    let v = '>', n = 1;
    while (n < 3 && this.peek(n).s === this.peek(n - 1).e && this.peek(n).v === '>') { v += '>'; n++; }
    const y = this.peek(n);
    if (y.s === this.peek(n - 1).e && (y.v === '=' || y.v === '==')) return { v: v + '=', n: n + 1 };
    return { v, n };
  }
  binary(min) {
    const x = this.tok;
    let left = this.unary();
    for (;;) {
      if (!this.tok.nl && (this.is('as') || this.is('satisfies'))) {
        const a = this.i; this.next();
        if (!this.eat('const')) this.type();
        this.blank(a);
        continue;
      }
      const op = this.peekOp();
      if (!op || !Object.hasOwn(BIN, op.v) || BIN[op.v] < min) return left;
      if (op.v === 'instanceof') this.err('no_class');
      this.i += op.n;
      const right = this.binary(op.v === '**' ? BIN[op.v] : BIN[op.v] + 1);
      left = { k: op.v === '&&' || op.v === '||' || op.v === '??' ? 'logic' : 'bin', op: op.v, a: left, b: right, line: x.line, col: x.col };
    }
  }
  unary() {
    this.down();
    const x = this.tok;
    let out;
    if (x.type === 'punct' && (x.v === '!' || x.v === '-' || x.v === '+' || x.v === '~')) { this.next(); out = { k: 'unary', op: x.v, e: this.unary(), line: x.line, col: x.col }; }
    else if (this.is('typeof') || this.is('void')) { this.next(); out = { k: 'unary', op: x.v, e: this.unary(), line: x.line, col: x.col }; }
    else if (this.is('++') || this.is('--')) { this.next(); out = this.update(x, this.unary(), true); }
    else if (this.is('await') || this.is('yield')) out = this.err('no_async');
    else if (this.is('delete')) { this.next(); const e = this.unary(); out = e.k === 'member' ? { k: 'delete', e, line: x.line, col: x.col } : this.err('bad_target', undefined, x); }
    else if (this.is('<')) { const a = this.i; this.balanced('<', '>'); this.blank(a); out = this.unary(); }   // an old-style <T>value cast
    else {
      out = this.postfix();
      if ((this.is('++') || this.is('--')) && !this.tok.nl) { const op = this.next(); out = this.update(op, out, false); }
    }
    this.depth--;
    return out;
  }
  update(op, target, prefix) {
    if (target.k !== 'id' && target.k !== 'member') this.err('bad_target', undefined, op);
    return { k: 'update', op: op.v, target, prefix, line: op.line, col: op.col };
  }
  args() {
    this.expect('(');
    const list = [];
    while (!this.is(')')) {
      const x = this.tok;
      if (this.eat('...')) list.push({ k: 'spread', e: this.assignment(), line: x.line }); else list.push(this.assignment());
      if (!this.is(')')) this.expect(',');
    }
    this.expect(')');
    return list;
  }
  postfix() {
    let e = this.primary(), optional = false;
    const done = () => (optional ? { k: 'chain', e, line: e.line, col: e.col } : e);   // a?.b.c: a missing a ends the whole chain
    for (;;) {
      const x = this.tok;
      if (this.eat('.')) { if (this.tok.type !== 'name') this.unexpected(); const n = this.next(); e = { k: 'member', o: e, key: n.v, computed: false, optional: false, line: n.line, col: n.col }; }
      else if (this.eat('?.')) {
        optional = true;
        if (this.is('(')) e = { k: 'call', f: e, args: this.args(), optional: true, line: e.line, col: e.col };
        else if (this.eat('[')) { const key = this.expression(); this.expect(']'); e = { k: 'member', o: e, key, computed: true, optional: true, line: x.line, col: x.col }; }
        else { if (this.tok.type !== 'name') this.unexpected(); const n = this.next(); e = { k: 'member', o: e, key: n.v, computed: false, optional: true, line: n.line, col: n.col }; }
      } else if (this.is('[')) { this.next(); const key = this.expression(); this.expect(']'); e = { k: 'member', o: e, key, computed: true, optional: false, line: x.line, col: x.col }; }
      else if (this.is('(')) e = { k: 'call', f: e, args: this.args(), optional: false, line: e.line, col: e.col };
      else if (this.is('!') && !this.tok.nl && this.peek().v !== '=') { const a = this.i; this.next(); this.blank(a); }   // non-null '!'
      else if (this.is('<') && (e.k === 'id' || e.k === 'member') && this.genericCall()) continue;
      else if (x.type === 'tpl') this.err('tagged');
      else return done();
    }
  }
  /** f<number>(x): type arguments only when a '(' follows them. */
  genericCall() {
    const i = this.i, d = this.depth;
    try {
      this.expect('<');
      do { this.type(); } while (this.eat(','));
      this.expect('>');
      if (!this.is('(')) throw new CsError('no');
    } catch (e) {
      if (!(e instanceof CsError)) throw e;
      this.i = i; this.depth = d; return false;
    }
    this.blank(i);
    return true;
  }
  primary() {
    const x = this.tok, at = { line: x.line, col: x.col };
    if (x.type === 'num' || x.type === 'str') { this.next(); return { k: 'lit', v: x.v, ...at }; }
    if (x.type === 'tpl') {
      this.next();
      const parts = x.parts.map((p) => {
        if (typeof p === 'string') return p;
        const sub = new Parser(this.src, this.table, p.from, p.to, this.blanks);
        sub.depth = this.depth;
        const e = sub.expression();
        if (sub.tok.type !== 'eof') sub.unexpected();
        return e;
      });
      return { k: 'tpl', parts, ...at };
    }
    if (this.eat('(')) { const e = this.expression(); this.expect(')'); return e; }
    if (this.eat('[')) {
      const items = [];
      while (!this.is(']')) {
        if (this.is(',')) { this.next(); items.push(null); continue; }
        const y = this.tok;
        if (this.eat('...')) items.push({ k: 'spread', e: this.assignment(), line: y.line }); else items.push(this.assignment());
        if (!this.is(']')) this.expect(',');
      }
      this.expect(']');
      return { k: 'array', items, ...at };
    }
    if (this.eat('{')) {
      const props = [];
      while (!this.is('}')) {
        const k = this.tok;
        if (this.eat('...')) props.push({ spread: this.assignment() });
        else if (this.eat('[')) { const key = this.expression(); this.expect(']'); this.expect(':'); props.push({ key, v: this.assignment() }); }
        else {
          if (k.type !== 'name' && k.type !== 'str' && k.type !== 'num') this.unexpected();
          this.next();
          if (this.eat(':')) props.push({ key: String(k.v), v: this.assignment() });
          else if (this.is('(') || this.is('<')) props.push({ key: String(k.v), v: this.funcRest(String(k.v), k) });
          else if (k.type === 'name' && !RESERVED.has(k.v)) props.push({ key: k.v, v: { k: 'id', name: k.v, line: k.line, col: k.col } });
          else this.unexpected(':');
        }
        if (!this.is('}')) this.expect(',');
      }
      this.expect('}');
      return { k: 'object', props, ...at };
    }
    if (x.type === 'name') {
      if (x.v === 'true' || x.v === 'false') { this.next(); return { k: 'lit', v: x.v === 'true', ...at }; }
      if (x.v === 'null') { this.next(); return { k: 'lit', v: null, ...at }; }
      if (x.v === 'function') { this.next(); const name = this.tok.type === 'name' ? this.name() : ''; return this.funcRest(name, x) || this.unexpected('{'); }
      if (x.v === 'class') this.err('no_class');
      if (x.v === 'async' && !this.peek().nl && (this.is('function', this.peek()) || this.is('(', this.peek()) && this.asyncArrow())) this.err('no_async');
      if (x.v === 'this') this.err('no_class');
      if (x.v === 'new') {
        this.next();
        const what = this.name();
        if (what !== 'Error' && what !== 'Array') this.err('no_new', { name: what }, x);
        this.typeParams();
        const args = this.is('(') ? this.args() : [];
        return { k: 'call', f: { k: 'id', name: what, ...at }, args, optional: false, ...at };
      }
      if (RESERVED.has(x.v)) this.unexpected();
      this.next();
      return { k: 'id', name: x.v, ...at };
    }
    if (this.is('@')) this.err('no_decorator');
    return this.unexpected();
  }
  asyncArrow() { let j = this.i + 1, d = 0; for (; j < this.toks.length - 1; j++) { const v = this.toks[j].v; if (v === '(') d++; else if (v === ')' && --d === 0) break; } return this.toks[j + 1]?.v === '=>'; }

  // ---- statements
  block() {
    this.expect('{');
    const list = [];
    while (!this.is('}')) { if (this.tok.type === 'eof') this.unexpected('}'); this.statement(list); }
    this.expect('}');
    return list;
  }
  sub() { const list = []; this.statement(list); return { k: 'block', body: list }; }
  varDecl(kind) {
    const decls = [];
    do {
      const x = this.tok, p = this.pattern();
      this.annotation();
      decls.push({ p, init: this.eat('=') ? this.assignment() : null, line: x.line, col: x.col });
    } while (this.eat(','));
    return { k: 'var', kind, decls };
  }
  statement(out) {
    this.down();
    const x = this.tok, at = { line: x.line, col: x.col }, y = this.peek();
    const add = (n) => { if (n) out.push({ ...at, ...n }); };
    const sameLineName = y.type === 'name' && !y.nl;
    if (this.is('{')) add({ k: 'block', body: this.block() });
    else if (this.eat(';')) { /* empty */ }
    else if (x.type === 'name' && (x.v === 'enum' || (x.v === 'const' && y.v === 'enum'))) this.err('no_enum');
    else if ((this.is('namespace') || this.is('module')) && sameLineName) this.err('no_namespace');
    else if (this.is('class') || (this.is('abstract') && y.v === 'class')) this.err('no_class');
    else if (this.is('@')) this.err('no_decorator');
    else if (this.is('interface') && sameLineName) {
      const a = this.i; this.next(); this.next();
      if (this.is('<')) this.balanced('<', '>');
      if (this.eat('extends')) do { this.type(); } while (this.eat(','));
      this.balanced('{', '}'); this.blank(a);
    } else if (this.is('type') && sameLineName) {
      const a = this.i; this.next(); this.next();
      if (this.is('<')) this.balanced('<', '>');
      this.expect('='); this.type(); this.eat(';'); this.blank(a);
    } else if (this.is('declare') && sameLineName) {
      const a = this.i; this.next();
      if (this.is('function')) { this.next(); this.name(); this.funcRest('', x); this.eat(';'); }
      else if (this.is('const') || this.is('let') || this.is('var')) { this.next(); this.varDecl('var'); this.eat(';'); }
      else this.statement([]);
      this.blank(a);
    } else if (this.is('import') && y.v !== '(') {
      const a = this.i; this.next();
      const typeOnly = this.is('type') && this.peek().v !== 'from';
      while (this.tok.type !== 'str') { if (this.tok.type === 'eof') this.unexpected(); this.next(); }
      const from = this.next().v;
      if (!typeOnly && from !== 'partcraft') this.err('no_import', { name: from }, x);
      this.eat(';'); this.blank(a);
    } else if (this.is('export')) {
      this.next();
      if (this.is('{') || this.is('*')) { while (this.tok.type !== 'eof' && !this.tok.nl && !this.is(';')) this.next(); this.eat(';'); }
      else { this.eat('default'); this.statement(out); }
    } else if (this.is('var') || this.is('const') || (this.is('let') && (y.type === 'name' || y.v === '[' || y.v === '{'))) {
      this.next(); add(this.varDecl(x.v)); this.semi();
    } else if (this.is('function')) {
      this.next();
      if (this.is('*')) this.err('no_async');
      const name = this.name(), fn = this.funcRest(name, x);
      if (fn) add({ k: 'func', name, fn }); else { this.eat(';'); this.blanks.push([x.s, this.toks[this.i - 1].e]); }
    } else if (this.is('async') && y.v === 'function') this.err('no_async');
    else if (this.eat('if')) {
      this.expect('('); const c = this.expression(); this.expect(')');
      const a = this.sub();
      add({ k: 'if', c, a, b: this.eat('else') ? this.sub() : null });
    } else if (this.eat('while')) {
      this.expect('('); const c = this.expression(); this.expect(')');
      add({ k: 'for', init: null, c, step: null, body: this.sub() });
    } else if (this.eat('do')) {
      const body = this.sub();
      this.expect('while'); this.expect('('); const c = this.expression(); this.expect(')'); this.eat(';');
      add({ k: 'do', c, body });
    } else if (this.eat('for')) {
      if (this.is('await')) this.err('no_async');
      this.expect('(');
      let init = null;
      if (this.is('const') || this.is('let') || this.is('var')) {
        const kind = this.next().v, a = this.i, p = this.pattern();
        this.annotation();
        if (this.is('of') || this.is('in')) {
          const of = this.next().v, e = this.expression(); this.expect(')');
          add({ k: 'forof', kind, p, of: of === 'of', e, body: this.sub() });
          this.depth--; return;
        }
        this.i = a; init = { ...at, ...this.varDecl(kind) };
      } else if (!this.is(';')) {
        const e = this.expression();
        if (this.is('of')) this.err('for_of');
        init = { k: 'expr', e, ...at };
      }
      this.expect(';');
      const c = this.is(';') ? null : this.expression();
      this.expect(';');
      const step = this.is(')') ? null : this.expression();
      this.expect(')');
      add({ k: 'for', init, c, step, body: this.sub() });
    } else if (this.eat('return')) {
      const e = this.is(';') || this.is('}') || this.tok.nl ? null : this.expression();
      this.semi(); add({ k: 'return', e });
    } else if (this.is('break') || this.is('continue')) { this.next(); this.semi(); add({ k: x.v }); }
    else if (this.eat('throw')) { const e = this.expression(); this.semi(); add({ k: 'throw', e }); }
    else if (this.eat('try')) {
      const body = this.block();
      let param = null, handler = null, fin = null;
      if (this.eat('catch')) {
        if (this.eat('(')) { param = this.pattern(); this.annotation(); this.expect(')'); }
        handler = this.block();
      }
      if (this.eat('finally')) fin = this.block();
      if (!handler && !fin) this.unexpected('catch');
      add({ k: 'try', body, param, handler, fin });
    } else if (this.eat('switch')) {
      this.expect('('); const e = this.expression(); this.expect(')'); this.expect('{');
      const cases = [];
      while (!this.eat('}')) {
        let test = null;
        if (this.eat('case')) test = this.expression(); else this.expect('default');
        this.expect(':');
        const body = [];
        while (!this.is('case') && !this.is('default') && !this.is('}')) { if (this.tok.type === 'eof') this.unexpected('}'); this.statement(body); }
        cases.push({ test, body });
      }
      add({ k: 'switch', e, cases });
    } else { const e = this.expression(); this.semi(); add({ k: 'expr', e }); }
    this.depth--;
  }
}

/** → { body: statements, strip(): the source with every type blanked (same lines and columns) }. Throws CsError with line, col. */
export function parseTs(source) {
  const src = String(source).replace(/^﻿/, ' '), table = lineTable(src), blanks = [];
  const p = new Parser(src, table, 0, src.length, blanks);
  const body = [];
  while (p.tok.type !== 'eof') p.statement(body);
  return {
    body,
    strip() {
      const out = src.split('');
      for (const [a, b] of blanks) for (let i = a; i < b; i++) if (out[i] !== '\n' && out[i] !== '\r') out[i] = ' ';
      return out.join('');
    },
  };
}

export const stripTypes = (source) => parseTs(source).strip();
