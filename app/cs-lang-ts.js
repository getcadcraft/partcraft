/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cs-lang-ts.js — TypeScript as a script language (MW.582; registers 'ts', files .ts). DOM-free: script worker and Node.
 * cs-ts-parse.js reads the script and drops the types; this file runs the tree itself, one node at a time. Nothing is handed to
 * JavaScript's eval, so a script reaches only what is listed here: no network, no page, no host objects (the same seal the other
 * script languages have). Before a run the types are checked (cs-ts-check.js, MW.932); a finding refuses the run unless the
 * caller turns the check off (partcraft run --no-check).
 *
 * What a TypeScript script sees: every script tool by its name (meshBox(…), extrude(…), show(…), param('width')) and as
 * cs.name(…); cs.call('eig', 2, A) → an array of results; cs.tensor/struct/cell; ws.name (the workspace); print / console.log;
 * Math, JSON, the everyday array, string and object methods. Arrays of numbers arrive at a tool as arrays; results come back as
 * arrays (0-based) and plain objects; meshes, fields and models stay as they are (m.nodes, m.elems read as arrays).
 * `part` (MW.1096, cs-ts-part.js) gathers steps for the history (sketch, extrude, hole, pattern, fillet …) as plain records the
 * Script workspace applies after a good run; nothing is applied or read from the part while the script runs.
 */
import { rimWords } from './rim-corners-words.js';   // MW.1668
import { registerLanguage, hasBuiltin, builtinList } from './cs-runtime.js';
import * as PF from './cs-ts-profile.js';
import { createPartGather, cleanRecords } from './cs-ts-part.js';
import { gt } from './pattern-gap-words.js';
import { typeCheck } from './cs-ts-check.js';
import { pt, PART_EDIT_EN } from './part-edit-words.js';   // MW.1613
import { cornerWords } from './corner-meet-words.js';   // MW.1623
import { CsError, StopError, CALL, typeOf, valueText, tensor, isTensor, struct, cell, func } from './cs-values.js';
import { parseTs } from './cs-ts-parse.js';
import { VM } from './cs-vm.js';
import { loadLibrary, errorInfo } from './cs-lang-craft.js';
import { t } from './i18n.js';

export const highlight = {
  keywords: ['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'of', 'in', 'while', 'do', 'break', 'continue', 'switch', 'case', 'default', 'try', 'catch', 'finally', 'throw', 'new', 'typeof',
    'interface', 'type', 'as', 'satisfies', 'declare', 'import', 'export', 'from', 'number', 'string', 'boolean', 'any', 'unknown', 'void', 'readonly', 'keyof'],
  comment: ['//', '/*', '*/'],
  string: ['"', "'", '`'],
  number: true,
  constants: ['true', 'false', 'null', 'undefined', 'Infinity', 'NaN'],
};

const MAX_ITEMS = 5_000_000, MAX_STR = 20_000_000, MAX_CALLS = 300, BIG = 2_000_000;
const err = (code, params) => new CsError(code === 'part_corners' ? rimWords('script.ts.err.part_corners', params) : code === 'part_corner' ? cornerWords('script.ts.err.part_corner', params) : PART_EDIT_EN['script.ts.err.' + code] ? pt('script.ts.err.' + code, params) : code === 'part_gap' ? gt('pattern.gapform.err.script', params) : code === 'part_gap_negative' ? gt('pattern.gapform.err.negative', params) : t('script.ts.err.' + code, params));   // MW.1575: the gap words live in pattern-gap-words.js
/** A value the script threw. */
class Thrown { constructor(value, line, col) { this.value = value; this.line = line; this.col = col; } }
/** A function, the script's own or the host's: never a real JavaScript function in the script's hands. */
class Fn { constructor(call, name = '') { this.call = call; this.name = name; } }
/** A named group of host things (cs, Math, console, ws …). */
class Ns { constructor(get, set = null) { this.get = get; this.set = set; } }
const BREAK = { k: 'break' }, CONTINUE = { k: 'continue' };
const SHORT = { k: 'short' };   // thrown by ?. on a missing value, caught at the end of its chain

const isPlain = (v) => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === null;
const dict = () => Object.create(null);

/** A script's profile value → its geometry (cs-ts-profile.js). */
const PROFILES = new WeakMap();
function profileValue(d) {
  const o = dict(), method = (name, f) => { o[name] = new Fn((args) => profileValue(f(d, ...args)), name); };
  o.state = d.closed ? 'closed' : 'open';
  o.shape = d.free ? 'free' : 'planar';
  o.points = PF.pointsOf(d);
  if (!d.closed) { method('lineTo', PF.lineTo); method('arcTo', PF.arcTo); method('close', PF.close); }
  method('flatten', PF.flatten);
  PROFILES.set(o, d);
  return o;
}
/** An argument of extrude, revolve or cut: a profile must be closed and flat (the check says the same before a run). */
function outline(v) {
  const d = isPlain(v) ? PROFILES.get(v) : undefined;
  if (!d) return v;
  if (!d.closed) throw PF.profileError('open');
  if (d.free) throw PF.profileError('not_flat');
  return PF.pointsOf(d);
}
/** extrude(p, { height }) and the like → the plain argument list; an unknown option name is refused. */
const OPTION_ARGS = { extrude: [1, ['height', 'holes']], revolve: [1, ['angle', 'segments']], cut: [2, ['depth']] };
function shapeArgs(name, args) {
  if (!Object.hasOwn(OPTION_ARGS, name)) return args;
  const [at, keys] = OPTION_ARGS[name], o = args[at];
  let list = args;
  if (isPlain(o) && !PROFILES.has(o)) {
    const bad = Object.keys(o).find((k) => !keys.includes(k));
    if (bad !== undefined) throw PF.profileError('option', { name: bad, tool: name });
    list = [...args.slice(0, at), ...keys.map((k) => o[k])];
  }
  const out = list.map((v, i) => (name === 'extrude' && i === 2 && Array.isArray(v) ? v.map(outline) : outline(v)));
  while (out.length && out[out.length - 1] === undefined) out.pop();
  return out;
}
const at = (e, node) => {
  if (e instanceof Thrown || e === SHORT) return e;
  if (e instanceof RangeError) e = err(/call stack/i.test(e.message) ? 'recursion' : 'too_big');
  else if (e instanceof TypeError) e = err('bad_value', { why: e.message });
  if (e && typeof e === 'object' && (e.line === undefined || e.line === null)) { e.line = node.line ?? null; e.col = node.col ?? null; }
  return e;
};

// ------------------------------------------------------------------------------------------------ values

/** A tool's result → the script's value. */
function fromCs(v, depth = 0) {
  if (v === undefined || v === null || typeof v !== 'object') return v;
  if (depth > 20) return v;
  if (isTensor(v)) {
    const sh = v.shape, d = v.data, one = v.dtype === 'u8' ? (i) => d[i] !== 0 : (i) => d[i];
    if (sh.length > 2 || d.length > BIG) return v;
    const [r, c] = sh;
    if (r === 1 && c === 1) return one(0);
    if (r === 1 || c === 1) return Array.from({ length: d.length }, (_, i) => one(i));
    return Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_x, j) => one(i + j * r)));
  }
  if (v.t === 'struct') { const o = dict(); for (const [k, x] of Object.entries(v.fields)) o[k] = fromCs(x, depth + 1); return o; }
  if (v.t === 'cell') return v.items.map((x) => fromCs(x, depth + 1));
  if (v.t === 'func') return new Fn((args) => fromCs(v[CALL](args.map((a) => toCs(a)), 1)[0]), v.name);
  if (ArrayBuffer.isView(v)) { if (v.length > BIG) throw err('too_big'); return Array.from(v); }
  return v;   // mesh, field, model, sparse … (and plain records read off them)
}

const numeric = (x) => typeof x === 'number' || typeof x === 'boolean';
/** The script's value → a tool's argument. */
function toCs(v, depth = 0) {
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') return v;
  if (v === null || v === undefined) throw err('no_value');
  if (depth > 20) throw err('too_deep');
  if (isPlain(v) && PROFILES.has(v)) return toCs(PF.pointsOf(PROFILES.get(v)), depth + 1);
  if (Array.isArray(v)) {
    if (!v.length) return tensor([0, 0], new Float64Array(0));
    if (v.every(numeric)) return tensor([1, v.length], v.every((x) => typeof x === 'boolean') ? Uint8Array.from(v) : Float64Array.from(v));
    const w = Array.isArray(v[0]) ? v[0].length : 0;
    if (w && v.every((row) => Array.isArray(row) && row.length === w && row.every(numeric))) {
      const r = v.length, d = new Float64Array(r * w);
      for (let i = 0; i < r; i++) for (let j = 0; j < w; j++) d[i + j * r] = Number(v[i][j]);
      return tensor([r, w], d);
    }
    return cell(v.map((x) => toCs(x, depth + 1)));
  }
  if (v instanceof Fn) return func('ts', v.name || 'fn', (args) => { const r = v.call(args.map((a) => fromCs(a))); return [r === undefined ? tensor([0, 0], new Float64Array(0)) : toCs(r)]; });
  if (v instanceof Ns) throw err('not_a_value');
  if (isPlain(v)) { const f = {}; for (const k of Object.keys(v)) if (v[k] !== undefined && v[k] !== null && k !== '__proto__') f[k] = toCs(v[k], depth + 1); return struct(f); }
  return v;
}

export function toText(v, depth = 0) {
  if (typeof v === 'string') return depth ? "'" + v + "'" : v;
  if (v === null || v === undefined || typeof v !== 'object') return String(v);
  if (v instanceof Fn) return `[function ${v.name || ''}]`.replace(' ]', ']');
  if (v instanceof Ns) return '[object]';
  if (depth > 3) return '…';
  if (Array.isArray(v)) return '[' + v.slice(0, 100).map((x) => toText(x, depth + 1)).join(', ') + (v.length > 100 ? ', … ' + v.length : '') + ']';
  if (isPlain(v)) { const k = Object.keys(v); return k.length ? '{ ' + k.slice(0, 100).map((x) => x + ': ' + toText(v[x], depth + 1)).join(', ') + ' }' : '{}'; }
  if (typeof v.t === 'string') return isTensor(v) || v.t === 'sparse' ? valueText(v) : `[${v.t}${v.kind ? ' ' + v.kind : ''}]`;
  return '[object]';
}
const num = (v) => { if (typeof v === 'object' && v !== null) throw err('object_math'); return Number(v); };
const prim = (v) => { if (typeof v === 'object' && v !== null) throw err('object_math'); return v; };
const str = (s) => { if (s.length > MAX_STR) throw err('too_big'); return s; };
const count = (n) => { if (!(n <= MAX_ITEMS)) throw err('too_big'); return n; };

const BINOP = {
  '+': (a, b) => {
    if (typeof a === 'string' || typeof b === 'string') return str(toText(a) + toText(b));
    return num(a) + num(b);
  },
  '-': (a, b) => num(a) - num(b), '*': (a, b) => num(a) * num(b), '/': (a, b) => num(a) / num(b), '%': (a, b) => num(a) % num(b), '**': (a, b) => num(a) ** num(b),
  '<': (a, b) => prim(a) < prim(b), '>': (a, b) => prim(a) > prim(b), '<=': (a, b) => prim(a) <= prim(b), '>=': (a, b) => prim(a) >= prim(b),
  '===': (a, b) => a === b, '!==': (a, b) => a !== b,
  '==': (a, b) => (a === null || a === undefined || b === null || b === undefined || typeof a === 'object' || typeof b === 'object' ? (a ?? null) === (b ?? null) : a == b),   // eslint-disable-line eqeqeq
  '!=': (a, b) => !BINOP['=='](a, b),
  '&': (a, b) => num(a) & num(b), '|': (a, b) => num(a) | num(b), '^': (a, b) => num(a) ^ num(b), '<<': (a, b) => num(a) << num(b), '>>': (a, b) => num(a) >> num(b), '>>>': (a, b) => num(a) >>> num(b),
  in: (a, b) => (Array.isArray(b) ? Number(a) >= 0 && Number(a) < b.length : isPlain(b) ? Object.hasOwn(b, String(a)) : (() => { throw err('object_math'); })()),
};
const typeName = (v) => (v instanceof Fn ? 'function' : typeof v);
const truthy = (v) => !!v;

// ------------------------------------------------------------------------------------------------ members

const own = (o, k) => Object.hasOwn(o, k);
const cb = (f) => { if (!(f instanceof Fn)) throw err('not_function', { name: toText(f).slice(0, 40) }); return f; };
const each = (f, arr) => { const g = cb(f); return (x, i) => g.call([x, i, arr]); };
const ARRAY = {
  push: (a, ...x) => { count(a.length + x.length); return a.push(...x); }, pop: (a) => a.pop(), shift: (a) => a.shift(), unshift: (a, ...x) => { count(a.length + x.length); return a.unshift(...x); },
  slice: (a, i, j) => a.slice(i, j), splice: (a, ...x) => a.splice(...x), at: (a, i) => a.at(i), reverse: (a) => a.reverse(), concat: (a, ...x) => { const r = a.concat(...x); count(r.length); return r; },
  map: (a, f) => a.map(each(f, a)), filter: (a, f) => a.filter(each(f, a)), forEach: (a, f) => { a.forEach(each(f, a)); }, find: (a, f) => a.find(each(f, a)), findIndex: (a, f) => a.findIndex(each(f, a)),
  some: (a, f) => a.some(each(f, a)), every: (a, f) => a.every(each(f, a)), flatMap: (a, f) => { const r = a.flatMap(each(f, a)); count(r.length); return r; },
  reduce: (a, f, ...init) => { const g = cb(f); if (!a.length && !init.length) throw err('empty_reduce'); return a.reduce((s, x, i) => g.call([s, x, i, a]), ...init); },
  sort: (a, f) => (f === undefined ? a.sort() : a.sort((x, y) => Number(cb(f).call([x, y])))),
  includes: (a, x) => a.includes(x), indexOf: (a, x) => a.indexOf(x), join: (a, s) => str(a.map((x) => (x === null || x === undefined ? '' : toText(x))).join(s === undefined ? ',' : toText(s))),
  flat: (a, d) => { const r = a.flat(d); count(r.length); return r; }, fill: (a, x, i, j) => a.fill(x, i, j), entries: (a) => a.map((x, i) => [i, x]), keys: (a) => a.map((_x, i) => i), toString: (a) => toText(a),
};
const STRING = {
  slice: (s, i, j) => s.slice(i, j), substring: (s, i, j) => s.substring(i, j), split: (s, x, n) => s.split(x === undefined ? undefined : toText(x), n), toUpperCase: (s) => s.toUpperCase(), toLowerCase: (s) => s.toLowerCase(),
  trim: (s) => s.trim(), padStart: (s, n, f) => s.padStart(count(n), f), padEnd: (s, n, f) => s.padEnd(count(n), f), includes: (s, x) => s.includes(toText(x)), indexOf: (s, x) => s.indexOf(toText(x)),
  startsWith: (s, x) => s.startsWith(toText(x)), endsWith: (s, x) => s.endsWith(toText(x)), replace: (s, a, b) => str(s.replace(toText(a), () => toText(b instanceof Fn ? b.call([a]) : b))),
  replaceAll: (s, a, b) => str(s.replaceAll(toText(a), () => toText(b instanceof Fn ? b.call([a]) : b))), repeat: (s, n) => { if (!(n >= 0 && s.length * n <= MAX_STR)) throw err('too_big'); return s.repeat(n); },
  charAt: (s, i) => s.charAt(i), charCodeAt: (s, i) => s.charCodeAt(i), at: (s, i) => s.at(i), concat: (s, ...x) => str(s + x.map((v) => toText(v)).join('')), toString: (s) => s,
};
const NUMBER = { toFixed: (n, d) => n.toFixed(d), toPrecision: (n, d) => n.toPrecision(d), toString: (n, r) => n.toString(r) };
const bound = (table, self, key) => (own(table, key) ? new Fn((args) => table[key](self, ...args), key) : undefined);
const index = (k) => (typeof k === 'number' ? k : /^(0|[1-9]\d*)$/.test(k) ? Number(k) : -1);

function getMember(o, k) {
  if (o === null || o === undefined) throw err('read_of', { key: String(k), what: String(o) });
  if (typeof k !== 'string' && typeof k !== 'number') k = toText(k);
  if (Array.isArray(o) || typeof o === 'string') {
    if (k === 'length') return o.length;
    const i = index(k);
    if (i >= 0) return o[i];
    return bound(Array.isArray(o) ? ARRAY : STRING, o, String(k));
  }
  if (typeof o === 'number' || typeof o === 'boolean') return bound(NUMBER, o, String(k));
  const key = String(k);
  if (o instanceof Ns) return o.get(key);
  if (o instanceof Fn) return o.members && own(o.members, key) ? o.members[key] : key === 'name' ? o.name : undefined;
  if (isPlain(o)) return own(o, key) ? o[key] : undefined;
  if (key === '__proto__') return undefined;
  if (isTensor(o)) return key === 'shape' ? o.shape.slice() : key === 'length' ? o.data.length : undefined;
  return own(o, key) ? fromCs(o[key]) : undefined;   // a mesh, field or model: its own fields
}
function setMember(o, k, v) {
  if (typeof k !== 'string' && typeof k !== 'number') k = toText(k);
  if (Array.isArray(o)) {
    if (k === 'length') { o.length = count(Number(v)); return; }
    const i = index(k);
    if (i < 0) throw err('bad_index', { key: String(k) });
    count(i + 1); o[i] = v; return;
  }
  if (isPlain(o)) { o[String(k)] = v; return; }
  if (o instanceof Ns && o.set) { o.set(String(k), v); return; }
  throw err('cannot_set', { key: String(k) });
}

// ------------------------------------------------------------------------------------------------ compiling the tree

const scopeOf = (up) => ({ m: new Map(), up });
const find = (s, name) => { for (; s; s = s.up) { const c = s.m.get(name); if (c) return c; } return null; };
const declare = (s, name, v, isConst = false) => { s.m.set(name, { v, c: isConst }); };

/** The names `var` declares anywhere in a body (not inside inner functions): they belong to the whole function. */
function varNames(list, out = []) {
  const pat = (p) => { if (!p) return; if (p.k === 'id') out.push(p.name); else if (p.k === 'parr') { p.items.forEach((i) => i && pat(i.p)); pat(p.rest); } else if (p.k === 'pobj') { p.items.forEach((i) => pat(i.p)); pat(p.rest); } };
  const walk = (n) => {
    if (!n) return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.k === 'var' && n.kind === 'var') n.decls.forEach((d) => pat(d.p));
    if (n.k === 'forof' && n.kind === 'var') pat(n.p);
    if (n.k === 'block') walk(n.body);
    if (n.k === 'if') { walk(n.a); walk(n.b); }
    if (n.k === 'for') { walk(n.init); walk(n.body); }
    if (n.k === 'do' || n.k === 'forof') walk(n.body);
    if (n.k === 'try') { walk(n.body); walk(n.handler); walk(n.fin); }
    if (n.k === 'switch') n.cases.forEach((c) => walk(c.body));
  };
  walk(list);
  return out;
}

/** → { run(globalScope) } for a parsed script. rt = { global(name) → value or MISSING, step() } */
function compile(body, rt) {
  let calls = 0;

  function lookup(n) {
    return (s) => {
      const c = find(s, n.name);
      if (c) return c.v;
      const g = rt.global(n.name);
      if (g === undefined && !rt.known(n.name)) throw at(err('not_defined', { name: n.name }), n);
      return g;
    };
  }

  /** (scope, value, declaring) → binds the pattern. kind: 'let' | 'const' | 'var' | null (assignment). */
  function binder(p, kind) {
    if (p.k === 'id') {
      if (kind === 'let' || kind === 'const' || kind === 'param') return (s, v) => declare(s, p.name, v, kind === 'const');
      return (s, v) => {
        const c = find(s, p.name);
        if (c) { if (c.c) throw at(err('const', { name: p.name }), p); c.v = v; } else if (!rt.assign(p.name, v)) throw at(err('not_defined', { name: p.name }), p);
      };
    }
    if (p.k === 'member') { const o = expr(p.o), k = keyOf(p); return (s, v) => setMember(o(s), k(s), v); }
    const rest = p.rest ? binder(p.rest, kind) : null;
    if (p.k === 'parr') {
      const items = p.items.map((i) => (i ? { b: binder(i.p, kind), def: i.def ? expr(i.def) : null } : null));
      return (s, v) => {
        if (!Array.isArray(v) && typeof v !== 'string') throw at(err('not_iterable'), p);
        items.forEach((it, i) => { if (it) it.b(s, v[i] === undefined && it.def ? it.def(s) : v[i]); });
        if (rest) rest(s, Array.from(v).slice(items.length));
      };
    }
    const items = p.items.map((i) => ({ key: i.key, b: binder(i.p, kind), def: i.def ? expr(i.def) : null }));
    return (s, v) => {
      if (v === null || v === undefined) throw at(err('read_of', { key: items[0]?.key ?? '', what: String(v) }), p);
      for (const it of items) { const x = getMember(v, it.key); it.b(s, x === undefined && it.def ? it.def(s) : x); }
      if (rest) { const o = dict(); for (const k of Object.keys(v)) if (!items.some((it) => it.key === k)) o[k] = v[k]; rest(s, o); }
    };
  }

  function makeFn(f) {
    const params = f.params.map((p) => ({ b: binder(p.p, 'param'), rest: p.rest, def: p.def ? expr(p.def) : null }));
    const run = list(f.body), vars = varNames(f.body);
    return (outer) => new Fn((args) => {
      rt.step();
      if (++calls > MAX_CALLS) { calls = 0; throw err('recursion'); }
      const s = scopeOf(outer);
      for (const v of vars) declare(s, v, undefined);
      for (let i = 0; i < params.length; i++) {
        const p = params[i];
        const a = p.rest ? args.slice(i) : args[i];
        p.b(s, a === undefined && p.def ? p.def(s) : a);
      }
      const r = run(s);
      calls--;
      return r && r.ret !== undefined ? r.ret : undefined;
    }, f.name);
  }

  const keyOf = (n) => { if (!n.computed) return () => n.key; const k = expr(n.key); return (s) => k(s); };
  const spreadInto = (items) => {
    const list_ = items.map((i) => (i === null ? null : i.k === 'spread' ? { spread: true, f: expr(i.e), n: i } : { f: expr(i) }));
    return (s) => {
      const out = [];
      for (const it of list_) {
        if (it === null) out.push(undefined);
        else if (it.spread) { const v = it.f(s); if (!Array.isArray(v) && typeof v !== 'string') throw at(err('not_iterable'), it.n); count(out.length + v.length); for (const x of v) out.push(x); } else out.push(it.f(s));
      }
      return out;
    };
  };

  /** A place that can be read and written (for = += ++). */
  function place(n) {
    if (n.k === 'id') { const get = lookup(n), set = binder(n, null); return (s) => ({ get: () => get(s), set: (v) => set(s, v) }); }
    const o = expr(n.o), k = keyOf(n);
    return (s) => { const obj = o(s), key = k(s); return { get: () => getMember(obj, key), set: (v) => setMember(obj, key, v) }; };
  }

  function expr(n) {
    const g = rawExpr(n);
    if (n.k === 'lit' || n.k === 'fn') return g;
    return (s) => { try { return g(s); } catch (e) { throw at(e, n); } };
  }

  function rawExpr(n) {
    switch (n.k) {
      case 'lit': { const v = n.v; return () => v; }
      case 'id': return lookup(n);
      case 'tpl': { const parts = n.parts.map((p) => (typeof p === 'string' ? () => p : ((f) => (s) => toText(f(s)))(expr(p)))); return (s) => str(parts.map((f) => f(s)).join('')); }
      case 'array': return spreadInto(n.items);
      case 'object': {
        const props = n.props.map((p) => (p.spread ? { spread: expr(p.spread) } : { key: typeof p.key === 'string' ? () => p.key : expr(p.key), v: expr(p.v) }));
        return (s) => {
          const o = dict();
          for (const p of props) {
            if (p.spread) { const v = p.spread(s); if (isPlain(v)) Object.assign(o, v); else if (Array.isArray(v)) v.forEach((x, i) => { o[i] = x; }); } else o[toText(p.key(s))] = p.v(s);
          }
          return o;
        };
      }
      case 'fn': { const make = makeFn(n); if (!n.name || n.arrow) return (s) => make(s); return (s) => { const own_ = scopeOf(s), f = make(own_); declare(own_, n.name, f); return f; }; }
      case 'seq': { const l = n.list.map(expr); return (s) => { let v; for (const f of l) v = f(s); return v; }; }
      case 'cond': { const c = expr(n.c), a = expr(n.a), b = expr(n.b); return (s) => (truthy(c(s)) ? a(s) : b(s)); }
      case 'logic': {
        const a = expr(n.a), b = expr(n.b);
        if (n.op === '&&') return (s) => a(s) && b(s);
        if (n.op === '||') return (s) => a(s) || b(s);
        return (s) => a(s) ?? b(s);
      }
      case 'bin': { const a = expr(n.a), b = expr(n.b), op = BINOP[n.op]; return (s) => op(a(s), b(s)); }
      case 'unary': {
        const e = expr(n.e);
        if (n.op === '!') return (s) => !truthy(e(s));
        if (n.op === '-') return (s) => -num(e(s));
        if (n.op === '+') return (s) => num(e(s));
        if (n.op === '~') return (s) => ~num(e(s));
        if (n.op === 'void') return (s) => { e(s); return undefined; };
        if (n.e.k === 'id') return (s) => (find(s, n.e.name) || rt.known(n.e.name) ? typeName(e(s)) : 'undefined');
        return (s) => typeName(e(s));
      }
      case 'assign': {
        const value = expr(n.e);
        if (n.target.k === 'parr' || n.target.k === 'pobj') { const b = binder(n.target, null); return (s) => { const v = value(s); b(s, v); return v; }; }
        const p = place(n.target), op = n.op.slice(0, -1);
        if (!op) { const b = binder(n.target, null); return (s) => { const v = value(s); b(s, v); return v; }; }
        if (op === '&&' || op === '||' || op === '??') return (s) => { const at_ = p(s), x = at_.get(); if (op === '&&' ? !x : op === '||' ? x : x !== null && x !== undefined) return x; const v = value(s); at_.set(v); return v; };
        const f = BINOP[op];
        return (s) => { const at_ = p(s), v = f(at_.get(), value(s)); at_.set(v); return v; };
      }
      case 'update': { const p = place(n.target), d = n.op === '++' ? 1 : -1; return (s) => { const at_ = p(s), x = num(at_.get()); at_.set(x + d); return n.prefix ? x + d : x; }; }
      case 'delete': { const o = expr(n.e.o), k = keyOf(n.e); return (s) => { const obj = o(s); if (!isPlain(obj)) throw err('cannot_set', { key: toText(k(s)) }); return delete obj[toText(k(s))]; }; }
      case 'chain': { const e = expr(n.e); return (s) => { try { return e(s); } catch (x) { if (x === SHORT) return undefined; throw x; } }; }
      case 'member': {
        const o = expr(n.o), k = keyOf(n);
        return (s) => { const obj = o(s); if (n.optional && (obj === null || obj === undefined)) throw SHORT; return getMember(obj, k(s)); };
      }
      case 'call': {
        const f = expr(n.f), args = spreadInto(n.args);
        const name = n.f.k === 'id' ? n.f.name : n.f.k === 'member' && !n.f.computed ? n.f.key : '';
        return (s) => {
          const fn = f(s);
          if (n.optional && (fn === null || fn === undefined)) throw SHORT;
          if (!(fn instanceof Fn)) throw err('not_function', { name: name || toText(fn).slice(0, 40) });
          rt.step();
          if (rt.at) rt.at(n.line);   // MW.1096: the line of the call, for the steps `part` gathers
          return fn.call(args(s));
        };
      }
      default: throw at(err('unsupported'), n);
    }
  }

  function stmt(n) {
    const g = rawStmt(n);
    return (s) => { try { return g(s); } catch (e) { throw at(e, n); } };
  }
  function list(body) {
    const funcs = body.filter((x) => x.k === 'func').map((x) => ({ name: x.name, make: makeFn(x.fn) }));
    const run = body.filter((x) => x.k !== 'func').map(stmt);
    return (s) => {
      for (const f of funcs) declare(s, f.name, f.make(s));
      for (const r of run) { const sig = r(s); if (sig) return sig; }
      return null;
    };
  }
  function loop(n, bodyRun, s) {   // one turn of a loop body: → null to go on, or what the loop must do
    rt.step();
    const sig = bodyRun(s);
    if (!sig || sig === CONTINUE) return null;
    return sig === BREAK ? { stop: null } : { stop: sig };
  }

  function rawStmt(n) {
    switch (n.k) {
      case 'expr': { const e = expr(n.e); return (s) => { e(s); return null; }; }
      case 'var': {
        const kind = n.kind === 'const' ? 'const' : n.kind === 'let' ? 'let' : null;   // var: already declared on the function
        const decls = n.decls.map((d) => ({ b: binder(d.p, kind), init: d.init ? expr(d.init) : null, named: d.p.k === 'id' && d.init && d.init.k === 'fn' ? d.p.name : '' }));
        return (s) => {
          for (const d of decls) {
            if (!d.init && !kind) continue;
            const v = d.init ? d.init(s) : undefined;
            if (d.named && v instanceof Fn && !v.name) v.name = d.named;
            d.b(s, v);
          }
          return null;
        };
      }
      case 'block': { const run = list(n.body); return (s) => run(scopeOf(s)); }
      case 'if': { const c = expr(n.c), a = stmt(n.a), b = n.b ? stmt(n.b) : null; return (s) => (truthy(c(s)) ? a(s) : b ? b(s) : null); }
      case 'return': { const e = n.e ? expr(n.e) : null; return (s) => ({ ret: e ? e(s) : undefined }); }
      case 'break': return () => BREAK;
      case 'continue': return () => CONTINUE;
      case 'throw': { const e = expr(n.e); return (s) => { throw new Thrown(e(s), n.line, n.col); }; }
      case 'for': {
        const init = n.init ? stmt(n.init) : null, c = n.c ? expr(n.c) : null, step = n.step ? expr(n.step) : null, body = stmt(n.body);
        return (s) => {
          let cur = scopeOf(s);
          if (init) init(cur);
          for (;;) {
            if (c && !truthy(c(cur))) return null;
            const r = loop(n, body, cur);
            if (r) return r.stop;
            const next = scopeOf(s);   // each turn its own variables, so a closure keeps its turn's
            for (const [k, v] of cur.m) next.m.set(k, { ...v });
            cur = next;
            if (step) step(cur);
          }
        };
      }
      case 'do': { const c = expr(n.c), body = stmt(n.body); return (s) => { do { const r = loop(n, body, s); if (r) return r.stop; } while (truthy(c(s))); return null; }; }
      case 'forof': {
        const e = expr(n.e), body = stmt(n.body), b = binder(n.p, n.kind === 'var' ? null : n.kind);
        return (s) => {
          const v = e(s);
          let items;
          if (n.of) { if (!Array.isArray(v) && typeof v !== 'string') throw err('not_iterable'); items = v; } else items = Array.isArray(v) ? v.map((_x, i) => String(i)) : isPlain(v) ? Object.keys(v) : [];
          for (const x of items) {
            const cur = scopeOf(s);
            b(cur, x);
            const r = loop(n, body, cur);
            if (r) return r.stop;
          }
          return null;
        };
      }
      case 'switch': {
        const e = expr(n.e), cases = n.cases.map((c) => ({ test: c.test ? expr(c.test) : null, run: list(c.body) }));
        return (s) => {
          const v = e(s), inner = scopeOf(s);
          let i = cases.findIndex((c) => c.test && c.test(inner) === v);
          if (i < 0) i = cases.findIndex((c) => !c.test);
          if (i < 0) return null;
          for (; i < cases.length; i++) { const sig = cases[i].run(inner); if (sig === BREAK) return null; if (sig) return sig; }
          return null;
        };
      }
      case 'try': {
        const body = list(n.body), handler = n.handler ? list(n.handler) : null, fin = n.fin ? list(n.fin) : null, b = n.param ? binder(n.param, 'let') : null;
        return (s) => {
          const depth = calls;
          let sig = null;
          try { sig = body(scopeOf(s)); } catch (e) {
            if (!handler || e instanceof StopError || !(e instanceof Thrown || e instanceof CsError)) throw e;
            calls = depth;
            const cur = scopeOf(s);
            if (b) { let v = e.value; if (e instanceof CsError) { v = dict(); v.name = 'Error'; v.message = e.message; } b(cur, v); }
            sig = handler(cur);
          } finally {
            if (fin) { const f = fin(scopeOf(s)); if (f) sig = f; }   // eslint-disable-line no-unsafe-finally
          }
          return sig;
        };
      }
      default: throw at(err('unsupported'), n);
    }
  }

  const run = list(body), vars = varNames(body);
  return { run(s) { for (const v of vars) declare(s, v, undefined); return run(s); } };
}

// ------------------------------------------------------------------------------------------------ the host's names

function jsonIn(v) {
  if (Array.isArray(v)) return v.map(jsonIn);
  if (v && typeof v === 'object') { const o = dict(); for (const k of Object.keys(v)) o[k] = jsonIn(v[k]); return o; }
  return v;
}
const jsonOut = (v, d = 0) => {
  if (d > 30) throw err('too_deep');
  if (Array.isArray(v)) return v.map((x) => jsonOut(x, d + 1));
  if (isPlain(v)) { const o = {}; for (const k of Object.keys(v)) if (k !== '__proto__') o[k] = jsonOut(v[k], d + 1); return o; }
  return v instanceof Fn || v instanceof Ns || (v && typeof v === 'object') ? undefined : v;
};

const nsOf = (table) => new Ns((k) => (own(table, k) ? table[k] : undefined));
const hostFn = (f, name) => new Fn((args) => f(...args), name);

function hostGlobals(ctx, ws) {
  const print = hostFn((...a) => ctx.print(a.map((x) => toText(x)).join(' ') + '\n'), 'print');
  const math = {};
  for (const k of Object.getOwnPropertyNames(Math)) math[k] = typeof Math[k] === 'function' ? hostFn((...a) => Math[k](...a.map(num)), k) : Math[k];
  const object = {
    keys: hostFn((o) => (Array.isArray(o) ? o.map((_x, i) => String(i)) : isPlain(o) ? Object.keys(o) : []), 'keys'),
    values: hostFn((o) => (Array.isArray(o) ? o.slice() : isPlain(o) ? Object.values(o) : []), 'values'),
    entries: hostFn((o) => (Array.isArray(o) ? o.map((x, i) => [String(i), x]) : isPlain(o) ? Object.entries(o) : []), 'entries'),
    assign: hostFn((to, ...from) => { if (!isPlain(to)) throw err('cannot_set', { key: '' }); for (const f of from) if (isPlain(f)) for (const k of Object.keys(f)) to[k] = f[k]; return to; }, 'assign'),
    fromEntries: hostFn((list) => { const o = dict(); for (const [k, v] of list) o[toText(k)] = v; return o; }, 'fromEntries'),
    freeze: hostFn((o) => o, 'freeze'),
  };
  const array = new Fn((args) => (args.length === 1 && typeof args[0] === 'number' ? new Array(count(args[0])).fill(undefined) : args.slice()), 'Array');
  // Array, Number, String are both callable and have members: an Fn with its own member table
  const callable = (call, name, table) => { const f = new Fn(call, name); f.members = table; return f; };
  const number = callable((a) => (a.length ? num(a[0]) : 0), 'Number', {
    isFinite: hostFn(Number.isFinite, 'isFinite'), isInteger: hostFn(Number.isInteger, 'isInteger'), isNaN: hostFn(Number.isNaN, 'isNaN'),
    parseFloat: hostFn((s) => parseFloat(toText(s)), 'parseFloat'), parseInt: hostFn((s, r) => parseInt(toText(s), r), 'parseInt'),
    EPSILON: Number.EPSILON, MAX_SAFE_INTEGER: Number.MAX_SAFE_INTEGER, MIN_SAFE_INTEGER: Number.MIN_SAFE_INTEGER, MAX_VALUE: Number.MAX_VALUE, MIN_VALUE: Number.MIN_VALUE,
  });
  const arrayFn = callable(array.call, 'Array', {
    from: hostFn((src, f) => {
      const items = Array.isArray(src) || typeof src === 'string' ? Array.from(src) : isPlain(src) && typeof src.length === 'number' ? new Array(count(src.length)).fill(undefined) : [];
      return f === undefined ? items : items.map((x, i) => cb(f).call([x, i]));
    }, 'from'),
    of: hostFn((...a) => a, 'of'),
    isArray: hostFn((a) => Array.isArray(a), 'isArray'),
  });
  const error = new Fn((a) => { const o = dict(); o.name = 'Error'; o.message = a.length ? toText(a[0]) : ''; return o; }, 'Error');
  const wsNs = new Ns((k) => (ws.has(k) ? fromCs(ws.get(k)) : undefined), (k, v) => ws.set(k, toCs(v)));
  const g = new Map(Object.entries({
    print, console: nsOf({ log: print, info: print, warn: print, error: print }),
    Math: nsOf(math), Object: nsOf(object), Array: arrayFn, Number: number, Error: error,
    String: new Fn((a) => (a.length ? toText(a[0]) : ''), 'String'), Boolean: new Fn((a) => !!a[0], 'Boolean'),
    JSON: nsOf({ stringify: hostFn((v, _r, sp) => str(JSON.stringify(jsonOut(v), null, sp) ?? 'undefined'), 'stringify'), parse: hostFn((s) => { try { return jsonIn(JSON.parse(toText(s))); } catch { throw err('json'); } }, 'parse') }),
    parseFloat: number.members.parseFloat, parseInt: number.members.parseInt, isNaN: hostFn((x) => Number.isNaN(num(x)), 'isNaN'), isFinite: hostFn((x) => Number.isFinite(num(x)), 'isFinite'),
    Infinity, NaN, undefined: undefined, ws: wsNs, ws_names: hostFn(() => ws.names(), 'ws_names'),
    display: hostFn((cmd) => { const c = toCs(cmd); ctx.display(c && c.t === 'struct' ? c.fields : c); }, 'display'),
  }));
  return g;
}

/** Check a script without running it: our reader first (its own words for what is not supported), then the types (MW.932).
 *  → { ok, error?, diagnostics: [{ line, col, length, message }] } */
export async function check(source, file = null, { ws = null, library = null } = {}) {
  try { parseTs(source); } catch (e) {
    const error = errorInfo(e instanceof RangeError ? err('too_deep') : e, file);
    return { ok: false, error, diagnostics: [{ line: error.line || 1, col: error.col || 1, length: 1, message: error.message }] };
  }
  const text = String(source), local = declaredIn(text), functions = [];
  if (library) for (const n of wantedIn(text)) if (!hasBuiltin(n) && !local.has(n) && await library(n)) functions.push(n);
  let found;
  try { found = await typeCheck(text, { builtins: builtinList(), functions, variables: ws ? ws.names().filter((n) => /^[A-Za-z_]\w*$/.test(n)) : [] }); }
  catch (e) { return { ok: false, error: { message: e.message, line: null, col: null, file }, diagnostics: [] }; }
  if (!found.length) return { ok: true, diagnostics: [] };
  return { ok: false, error: { message: found[0].message, line: found[0].line, col: found[0].col, file }, diagnostics: found };
}
/** The names a script calls, and the ones it declares itself. */
function wantedIn(source) {
  const wanted = new Set([...source.matchAll(/(?<![.\w$])(?:cs\s*\.\s*)?([A-Za-z_]\w*)\s*\(/g)].map((m) => m[1]));
  for (const m of source.matchAll(/\bcs\s*\.\s*call\s*\(\s*(['"])([A-Za-z_]\w*)\1/g)) wanted.add(m[2]);
  return wanted;
}
const declaredIn = (source) => new Set([...source.matchAll(/\b(?:function|const|let|var)\s+([A-Za-z_]\w*)/g)].map((m) => m[1]));

/** MW.1686: a script value as JSON. What JSON cannot hold is named in words, never dropped. */
function jsonValue(v, depth = 0, seen = new Set(), room = { n: 5000 }) {
  if (--room.n < 0) return '[cut: too many items]';
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.length > 2000 ? v.slice(0, 2000) + '[cut: ' + (v.length - 2000) + ' more characters]' : v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : '[' + String(v) + ']';
  if (v === undefined) return '[undefined]';
  if (v instanceof Fn) return '[function' + (v.name ? ' ' + v.name : '') + ']';
  if (v instanceof Ns) return '[a group of tools]';
  if (typeof v !== 'object') return '[' + typeof v + ']';
  if (depth > 12) return '[cut: nested too deep]';
  if (seen.has(v)) return '[a value that holds itself]';
  seen.add(v);
  let out;
  if (Array.isArray(v)) out = v.map((x) => jsonValue(x, depth + 1, seen, room));
  else if (isPlain(v)) { out = {}; for (const k of Object.keys(v)) if (k !== '__proto__') out[k] = jsonValue(v[k], depth + 1, seen, room); }
  else if (ArrayBuffer.isView(v)) out = jsonValue(Array.from(v), depth, seen, room);
  else out = '[' + (typeof v.t === 'string' ? v.t : 'a value') + ' that cannot be written as JSON]';
  seen.delete(v);
  return out;
}

export const adapter = {
  id: 'ts',
  highlight,
  check,
  async run(source, { ws, call, ctx }) {
    const file = ctx.file || null;
    const bad = (e, vars = []) => ({ ok: false, error: e, vars });
    if (ctx.typeCheck !== false) {
      const c = await check(source, file, { ws, library: ctx.library });
      if (!c.ok) return { ...bad(c.error), diagnostics: c.diagnostics };
    }
    let parsed;
    try { parsed = parseTs(source); } catch (e) { return bad(errorInfo(e instanceof RangeError ? err('too_deep') : e, file)); }
    // the library functions the script names, found before the run (as Lua and Python do)
    const vm = new VM({ rt: { ...ctx, call } });
    let lib = new Set();
    try {
      const local = declaredIn(String(source));
      lib = new Set(await loadLibrary(vm, [...wantedIn(String(source))].filter((n) => !hasBuiltin(n) && !local.has(n)), ctx.library));
    } catch (e) { return bad({ message: e.message, line: null, col: null, file }); }

    let pending = 0;
    const flush = () => { if (pending) { const n = pending; pending = 0; ctx.check(n); } };
    const callAny = (name, args, n) => {
      flush();
      while (args.length && args[args.length - 1] === undefined) args.pop();
      const a = shapeArgs(name, args).map((x) => (x === undefined ? undefined : toCs(x)));
      if (lib.has(name)) { const r = vm.callUnit(vm.lib.get(name).unit, a, n, vm.lib.get(name).locals); vm.flushSteps(); return n > 1 ? r : r[0]; }
      return call(name, a, n);
    };
    const tools = new Map();
    const tool = (name) => {
      if (!tools.has(name)) tools.set(name, new Fn((args) => fromCs(callAny(name, args, 1)), name));
      return tools.get(name);
    };
    const isTool = (name) => hasBuiltin(name) || lib.has(name);
    const g = hostGlobals(ctx, ws);
    for (const [name, make] of [['draw', PF.draw], ['rect', PF.rect], ['circle', PF.circle], ['polygon', PF.polygon]]) {
      if (!hasBuiltin(name) && !lib.has(name)) g.set(name, new Fn((args) => profileValue(make(...args)), name));
    }
    // MW.1096: `part` gathers the steps a script adds to the history (cs-ts-part.js); it stays callable as the tool part() too
    let callLine = 0;
    const gather = createPartGather({ fn: (name, impl) => new Fn((a) => impl(...a), name), dict, fail: (code, params) => { throw err(code, params); }, line: () => callLine, asmKey: () => ctx.runtime?.asm?.current || null, picture: ctx.partPicture || null });
    const partValue = new Fn((a) => fromCs(callAny('part', a, 1)), 'part');
    partValue.members = gather.table;
    g.set('part', partValue);
    g.set('cs', new Ns((k) => {
      if (k === 'call') return hostFn((name, n, ...a) => { const w = Math.max(1, Math.min(16, num(n) | 0)); const r = callAny(toText(name), a, w); return (w > 1 ? r : [r]).map((x) => fromCs(x)); }, 'call');
      if (k === 'tensor') return hostFn((v) => toCs(v), 'tensor');
      if (k === 'struct') return hostFn((v) => toCs(v), 'struct');
      if (k === 'cell') return hostFn((v = []) => cell(v.map((x) => toCs(x))), 'cell');
      if (k === 'display') return g.get('display');
      return isTool(k) ? tool(k) : undefined;
    }));
    const known = (name) => g.has(name) || isTool(name) || ws.has(name);
    const rt = {
      known,
      global: (name) => (g.has(name) ? g.get(name) : ws.has(name) ? fromCs(ws.get(name)) : isTool(name) ? tool(name) : undefined),
      assign: (name, v) => { if (!ws.has(name)) return false; ws.set(name, toCs(v)); return true; },
      step: () => { if (++pending >= 1000) flush(); },
      at: (line) => { callLine = Number.isInteger(line) ? line : 0; },
    };

    const top = scopeOf(null);
    const save = () => {
      const vars = [];
      for (const [k, c] of top.m) {
        if (c.v === undefined || c.v === null || c.v instanceof Fn || c.v instanceof Ns || k.includes('$')) continue;
        const d = isPlain(c.v) ? PROFILES.get(c.v) : undefined;
        if (d && (!d.closed || d.free)) continue;   // the workspace keeps points only: an open outline must not come back as a closed one
        try { ws.set(k, toCs(c.v)); vars.push(k); } catch { /* a value the workspace cannot hold */ }
      }
      return vars;
    };
    try {
      const out = compile(parsed.body, rt).run(top);
      flush();
      // MW.1686: what the program returns, as JSON (ctx.wantValue); its checks go back with its steps
      return { ok: true, vars: save(), ...(ctx.wantValue && out && typeof out === 'object' && Object.hasOwn(out, 'ret') && out.ret !== undefined ? { value: jsonValue(out.ret) } : {}), ...(gather.expects.length ? { partExpects: gather.expects.slice(), ...(gather.stamp() ? { partStamp: gather.stamp() } : {}) } : {}), ...(gather.records.length ? { partSteps: cleanRecords(gather.records), ...(gather.stamp() ? { partStamp: gather.stamp() } : {}) } : {}) };
    } catch (e) {
      if (e instanceof Thrown) {
        const v = e.value;
        return bad({ message: isPlain(v) && typeof v.message === 'string' ? v.message : toText(v), line: e.line, col: e.col, file }, save());
      }
      const x = at(e, {});
      if (!(x instanceof CsError || x instanceof StopError)) x.internal = true;
      return bad(errorInfo(x, file), save());
    }
  },
};

registerLanguage({ id: 'ts', name: 'TypeScript', ext: ['.ts'], load: async () => adapter });
