/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-postdef.js — PartCraft's post-processor file format (DOM-free): a post is a short text file you can read and
 * edit; this module parses it and runs it over a program to write G-code. The format is ours (a line-oriented list of
 * events and statements with a fixed set of variables), written from what a post has to do, not from any other
 * program's post files.
 *
 *   parsePost(text)                      → def  (throws PostError with .line)
 *   renderPost(def, program, {name})     → {text, ext, post}
 *   POST_EVENTS · POST_VARS              what the editor lists
 *
 * The file (one statement a line; blank lines and lines starting // are ignored; `end` closes `on`, `if` and `for`):
 *
 *   post fanuc                        id (letters, digits, - _)
 *   name Fanuc-style control (.nc)    shown in the Control list
 *   extension nc
 *   line-numbers 10                   N10, N20 … on every `emit` line; `off` for none. Options after the step (0.14, conversational controls):
 *                                     `from 0` the first number (default: the step), `bare` the number alone with no letter (0, 1, 2 …),
 *                                     `all` raw and comment lines are counted too
 *   helical-arcs lines                an arc that also changes the tool-axis position is written as short lines (default: as an arc)
 *   decimal-point yes                 10. instead of 10 (comments never carry the point)
 *   canned-cycles yes                 no = holes are written as the moves they stand for
 *   modal motion G0 G1 G2 G3          words of a group are written only when they change
 *
 *   on <event>
 *     raw TEXT              a line exactly as typed (after {…} are filled in), no line number
 *     comment TEXT          (TEXT) with ASCII only and no brackets inside
 *     emit WORD WORD …      a line of words; words that come out empty are left out; no words, no line
 *     word WORD …           add words to the line being built; `emit` alone ends it
 *     if EXPR … else … end  · for tool in tools … end
 *     set NAME EXPR         · reset NAME …  (a modal group, an address letter like Z, or at.z)
 *     do rapid X Y Z        run the rapid event for a point
 *   end
 *
 * A word is typed text with {variable|filter} holes. Suffix ~ makes it modal (G0~, X{x}~, {hole.x}~): it is written only
 * when it differs from what was last written (a group word against its group, a letter+number against that letter);
 * suffix ! forces it to be written (it is still remembered). Filters: upper lower pad:N cut:N safe int ident, and for numbers
 * sign (explicit sign, +10.5 and -3) and dec:N (at most N decimals, 0 to 6, trailing zeros dropped; dec:0 is a whole number).
 * ident = letters, digits and _ only (every other character becomes _), for a program name a control reads.
 * EXPR: a variable, a number, yes/no/none, text, `a??b` (a, else b), `a == b`, `a != b`, `not a`, `a and b`, `a or b`.
 * A name that is not a variable is plain text (G81, mist, r).
 *
 * Events, in the order a program runs them: start · (per operation) operation · tool-change · index · spindle · approach ·
 * coolant-on · rapid · feed · arc · cycle-start · cycle-hole · cycle-end · dwell · end.
 *
 * 0.15 MW.742, a wait at the bottom of a hole: `dwell-cycles drill peck chipbreak` (top level) names the canned cycles this
 * post can give a wait (dwell.s seconds, dwell.ms milliseconds, both empty with none). A cycle it does not name, and a peck that
 * gets shorter, is written out as moves, with `on dwell` for the wait.
 *
 * MW.1751, tap, ream and bore: `hole-cycles tap ream bore borestop` (top level) names which of them this post's cycle events
 * write (cycle.kind is then that word; borestop = a boring bar that leaves at rapid with the spindle stopped). cycle.pitch
 * (mm), cycle.spitch (negative for a left-hand tap) and cycle.left go with a tap. A post that does not name tap refuses a
 * tapping operation; ream and bore are then written as moves, with M5 and M3 round a boring bar's way out.
 *
 * 0.11 Track CAM (CAM.7) — rotary axes, lathes and probing:
 *   machine lathe                     a top-level line: this post writes turning programs (X and Z only). A lathe post
 *                                     refuses milling paths and a milling post refuses turning paths.
 *   lathe-x diameter | radius         how X is written on a lathe (diameter is the default)
 *   on index                          before an operation whose tool direction differs from the last one (and before the first
 *                                     operation on a machine with rotary axes): rot.a rot.b rot.c are the positions to go to,
 *                                     first.x first.y first.z where the tool goes next. A machine with rotary axes needs it.
 *   on rapid-rotary · feed-rotary     the moves of an operation whose rotary axes move while it cuts (rot.a/b/c with x y z;
 *                                     `inverse` yes when the feed has to be written as inverse time, invf = 1/minutes)
 *   on rotary-end                     after such an operation
 *   on probe-move                     a move that stops when the probe trips (probe.n 1–4, probe.axis x|y|z, probe.k 1|2|3)
 *   on probe-set                      what to do with what was found (probe.kind z|x|y|center, probe.action set|measure,
 *                                     probe.expect, probe.cx, probe.cy)
 *   on thread                         a threading move on a lathe (thread.lead, mm per revolution)
 * The rotary positions come from the machine in Setup (cam-kin.js: which axes, table or head, whether the control keeps the
 * tool tip on the path). Without tool-tip control a table machine's X Y Z are written as the turned table carries them
 * (about the pivot in Setup); arcs and canned cycles are kept while the written frame is only turned about Z, otherwise arcs
 * become short lines and cycles the moves they stand for. A letter word whose value is empty (A{rot.a} on a machine with no
 * A axis) is left out.
 */
import { expandCycle, HOLE_CYCLES } from './cam-cycle.js';
import { q, num, safeComment } from './cam-fmt.js';
import { describeTool } from './cam-tools.js';
import { ORIGINS } from './cam-origins.js';
import { solveAngles, outputTransform, mulMV, mulMM, keepsZ, kinMessage } from './cam-kin.js';
import { t } from './i18n.js';

export class PostError extends Error {
  constructor(line, key, params = {}) { super(t(key, { line, ...params })); this.line = line; this.key = key; }
}

/** Events and the variables each one sees (names; the editor's reference list). */
export const POST_VARS = {
  global: ['name', 'program', 'setup.axis', 'setup.origin', 'setup.coolant', 'stock.kind', 'stock.d', 'stock.sx', 'stock.sy', 'stock.sz', 'stock.minx', 'stock.miny', 'stock.minz', 'stock.maxx', 'stock.maxy', 'stock.maxz', 'cool', 'offset', 'at.x', 'at.y', 'at.z', 'at.f',
    'kin', 'rotary', 'tcp', 'rot.a', 'rot.b', 'rot.c', 'pivot.x', 'pivot.y', 'pivot.z'],
  tool: ['tool.number', 'tool.desc', 'tool.kind', 'tool.d', 'tool.flutes', 'tool.fluteLen', 'tool.nose'],
  operation: ['op.name', 'op.type', 'op.kind', 'op.tilt', 'op.turn'],
  toolChange: ['previous'],
  spindle: ['rpm', 'spin.mode', 'spin.css', 'spin.max'],
  rotary: ['rot.moved', 'inverse', 'invf'],
  probe: ['probe.n', 'probe.k', 'probe.axis', 'probe.kind', 'probe.action', 'probe.expect', 'probe.cx', 'probe.cy'],
  thread: ['thread.lead'],
  dwell: ['dwell.s', 'dwell.ms'],
  approach: ['first.x', 'first.y', 'first.z'],
  coolant: ['coolant.mode'],
  motion: ['x', 'y', 'z', 'f', 'moved'],
  arc: ['arc.g', 'arc.i', 'arc.j', 'arc.cx', 'arc.cy'],
  cycle: ['cycle.kind', 'cycle.init', 'cycle.left', 'cycle.pitch', 'cycle.spitch', 'feed', 'code', 'hole.x', 'hole.y', 'hole.z', 'hole.r', 'hole.q', 'hole.top', 'hole.return', 'hole.first', 'hole.depth', 'hole.clear', 'hole.clear2', 'hole.pass'],
};
export const POST_EVENTS = {
  start: ['global', 'tool'], operation: ['global', 'operation'], 'tool-change': ['global', 'tool', 'toolChange'], spindle: ['global', 'spindle'],
  approach: ['global', 'tool', 'approach'], 'coolant-on': ['global', 'coolant'], rapid: ['global', 'motion'], feed: ['global', 'motion'],
  arc: ['global', 'motion', 'arc'], 'cycle-start': ['global', 'cycle', 'dwell'], 'cycle-hole': ['global', 'cycle', 'dwell'], 'cycle-end': ['global', 'cycle', 'dwell'], dwell: ['global', 'dwell'], end: ['global'],
  index: ['global', 'tool', 'approach'], 'rapid-rotary': ['global', 'motion', 'rotary'], 'feed-rotary': ['global', 'motion', 'rotary'], 'rotary-end': ['global'],
  'probe-move': ['global', 'motion', 'probe'], 'probe-set': ['global', 'probe'], thread: ['global', 'motion', 'thread'],
};
const KNOWN = new Set(Object.values(POST_VARS).flat());
const NAMESPACES = new Set(['tool', 'op', 'stock', 'setup', 'first', 'hole', 'arc', 'at', 'cycle', 'coolant', 'rot', 'probe', 'thread', 'spin', 'pivot', 'dwell']);
const FILTERS = { upper: (s) => String(s).toUpperCase(), lower: (s) => String(s).toLowerCase(), safe: safeComment, int: (s) => String(Math.round(+s)), ident: (s) => String(s).replace(/[^A-Za-z0-9_]/g, '_') };
const NUM_FILTERS = new Set(['sign', 'dec']);
/** A number as a word writes it: the 1 µm form of num() (or `dec:N` decimals), with `sign` an explicit + on a number that is not negative. */
function fmtNum(v, filters, point) {
  let dec = null, sign = false;
  for (const f of filters) { if (f.name === 'dec') dec = f.n; else if (f.name === 'sign') sign = true; }
  let s;
  if (dec === null) s = num(v, point);
  else {
    s = (dec > 3 ? v : q(v)).toFixed(dec);
    if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, point ? '.' : '');
    if (/^-0(\.0*)?\.?$/.test(s)) s = s.slice(1);
  }
  return sign && !s.startsWith('-') ? '+' + s : s;
}

// ------------------------------------------------------------------------------------------------ parsing

const LIT = { yes: true, true: true, no: false, false: false, none: null, null: null };
const NUMBER = /^-?\d+(\.\d+)?$/;

function parseOperand(tok, ctx, ln) {
  if (tok.includes('??')) { const [a, ...b] = tok.split('??'); return { k: 'co', a: parseOperand(a, ctx, ln), b: parseOperand(b.join('??'), ctx, ln) }; }
  if (Object.prototype.hasOwnProperty.call(LIT, tok)) return { k: 'lit', v: LIT[tok] };
  if (NUMBER.test(tok)) return { k: 'lit', v: +tok };
  if (/^"[^"]*"$/.test(tok)) return { k: 'lit', v: tok.slice(1, -1) };
  if (/^[A-Za-z_][\w.]*$/.test(tok)) {
    if (KNOWN.has(tok) || ctx.names.has(tok)) return { k: 'var', name: tok };
    if (tok.includes('.') && NAMESPACES.has(tok.split('.')[0])) throw new PostError(ln, 'cam.post.err.unknown_var', { name: tok });
    return { k: 'lit', v: tok };
  }
  throw new PostError(ln, 'cam.post.err.bad_expr', { text: tok });
}
function parseExpr(str, ctx, ln) {
  const toks = str.trim().split(/\s+/).filter(Boolean);
  if (!toks.length) throw new PostError(ln, 'cam.post.err.empty_expr');
  let i = 0;
  const or = () => { let a = and(); while (toks[i] === 'or') { i++; a = { k: 'or', a, b: and() }; } return a; };
  const and = () => { let a = not(); while (toks[i] === 'and') { i++; a = { k: 'and', a, b: not() }; } return a; };
  const not = () => { if (toks[i] === 'not') { i++; return { k: 'not', a: not() }; } return cmp(); };
  const cmp = () => {
    if (i >= toks.length) throw new PostError(ln, 'cam.post.err.bad_expr', { text: str });
    const a = parseOperand(toks[i++], ctx, ln);
    if (toks[i] === '==' || toks[i] === '!=') { const op = toks[i++]; if (i >= toks.length) throw new PostError(ln, 'cam.post.err.bad_expr', { text: str }); return { k: 'cmp', op, a, b: parseOperand(toks[i++], ctx, ln) }; }
    return a;
  };
  const e = or();
  if (i < toks.length) throw new PostError(ln, 'cam.post.err.bad_expr', { text: str });
  return e;
}
/** Text with {expr|filter} holes → parts [string | {e, filters}] */
function parseTemplate(text, ctx, ln) {
  const parts = [];
  let i = 0;
  while (i < text.length) {
    const o = text.indexOf('{', i);
    if (o < 0) { parts.push(text.slice(i)); break; }
    if (o > i) parts.push(text.slice(i, o));
    const c = text.indexOf('}', o);
    if (c < 0) throw new PostError(ln, 'cam.post.err.unclosed');
    const [ex, ...fs] = text.slice(o + 1, c).split('|');
    const filters = fs.map((f) => {
      const [name, arg] = f.split(':');
      if (name === 'dec') { if (!/^[0-6]$/.test(arg || '')) throw new PostError(ln, 'cam.post.err.filter_arg', { name }); return { name, n: +arg }; }
      if (name === 'pad' || name === 'cut') { if (!/^\d{1,3}$/.test(arg || '')) throw new PostError(ln, 'cam.post.err.filter_arg', { name }); return { name, n: +arg }; }
      if (!FILTERS[name] && !NUM_FILTERS.has(name)) throw new PostError(ln, 'cam.post.err.unknown_filter', { name });
      return { name };
    });
    parts.push({ e: parseOperand(ex.trim(), ctx, ln), filters });
    i = c + 1;
  }
  return parts;
}
/** Split a words line on spaces outside { }. */
function splitWords(s) {
  const out = [];
  let cur = '', d = 0;
  for (const ch of s) {
    if (ch === '{') d++;
    if (ch === '}') d = Math.max(0, d - 1);
    if (ch === ' ' && d === 0) { if (cur) out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
function parseWord(w, ctx, ln) {
  let modal = false, force = false;
  let core = w;
  if (core.endsWith('!')) { force = true; core = core.slice(0, -1); }
  if (core.endsWith('~')) { modal = true; core = core.slice(0, -1); }
  if (force && !modal) throw new PostError(ln, 'cam.post.err.force_alone', { word: w });
  const m = /^([A-Za-z])\{([^{}|]+)((?:\|[^{}|]+)*)\}$/.exec(core);
  const parts = parseTemplate(core, ctx, ln);
  const node = { parts, modal, force, addr: m ? m[1] : null, expr: m ? parseOperand(m[2].trim(), ctx, ln) : null, src: core, filters: m ? parts[1].filters.filter((f) => NUM_FILTERS.has(f.name)) : [] };
  if (modal && !node.parts.some((p) => typeof p !== 'string')) {
    if (!ctx.groupOf.has(core) && !m) throw new PostError(ln, 'cam.post.err.not_in_group', { word: core });
  }
  return node;
}

/** Text → a post definition. */
export function parsePost(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const def = { id: '', name: '', ext: 'nc', lineStep: 0, lineFrom: null, lineBare: false, lineAll: false, helixLines: false, point: false, canned: true, dwellCycles: [], holeCycles: [], groups: {}, events: {}, lathe: false, latheDia: true };
  const ctx = { names: new Set(), groupOf: new Map() };
  // pre-pass: names made by `set` and `for`, and the modal groups (so the order of lines does not matter)
  lines.forEach((raw, k) => {
    const s = raw.trim();
    let m;
    if ((m = /^set\s+([A-Za-z_][\w.]*)(\s|$)/.exec(s))) ctx.names.add(m[1]);
    if ((m = /^for\s+([A-Za-z_]\w*)\s+in\s/.exec(s))) ctx.names.add(m[1]);
    if ((m = /^modal\s+([A-Za-z_]\w*)\s+(.+)$/.exec(s))) { def.groups[m[1]] = m[2].trim().split(/\s+/); for (const w of def.groups[m[1]]) ctx.groupOf.set(w, m[1]); }
  });
  const stack = [];   // open blocks: {kind, node}
  let cur = null;     // the list statements go into
  let event = null;
  lines.forEach((raw, k) => {
    const ln = k + 1;
    const s = raw.trim();
    if (!s || s.startsWith('//')) return;
    const sp = s.search(/\s/);
    const kw = sp < 0 ? s : s.slice(0, sp);
    const rest = sp < 0 ? '' : s.slice(sp + 1).trim();
    if (!cur) {   // top level
      switch (kw) {
        case 'post': if (!/^[A-Za-z0-9_-]{1,40}$/.test(rest)) throw new PostError(ln, 'cam.post.err.id'); def.id = rest; return;
        case 'name': def.name = rest.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80); return;
        case 'extension': if (!/^[A-Za-z0-9]{1,8}$/.test(rest)) throw new PostError(ln, 'cam.post.err.extension'); def.ext = rest.toLowerCase(); return;
        case 'line-numbers': {
          if (rest === 'off') { def.lineStep = 0; return; }
          const m = /^(\d{1,4})((?:\s+(?:from\s+\d{1,5}|bare|all))*)$/.exec(rest);
          if (!m || !(+m[1] > 0)) throw new PostError(ln, 'cam.post.err.line_numbers');
          def.lineStep = +m[1]; def.lineFrom = null; def.lineBare = /\bbare\b/.test(m[2]); def.lineAll = /\ball\b/.test(m[2]);
          const f = /from\s+(\d+)/.exec(m[2]); if (f) def.lineFrom = +f[1];
          return;
        }
        case 'helical-arcs': if (rest !== 'lines' && rest !== 'arcs') throw new PostError(ln, 'cam.post.err.helical'); def.helixLines = rest === 'lines'; return;
        case 'decimal-point': case 'canned-cycles':
          if (rest !== 'yes' && rest !== 'no') throw new PostError(ln, 'cam.post.err.yes_no', { name: kw });
          if (kw === 'decimal-point') def.point = rest === 'yes'; else def.canned = rest === 'yes';
          return;
        case 'machine': if (rest !== 'mill' && rest !== 'lathe') throw new PostError(ln, 'cam.post.err.machine'); def.lathe = rest === 'lathe'; return;
        case 'lathe-x': if (rest !== 'diameter' && rest !== 'radius') throw new PostError(ln, 'cam.post.err.lathe_x'); def.latheDia = rest === 'diameter'; return;
        case 'dwell-cycles': {
          const list = rest.split(/\s+/).filter(Boolean);
          if (!list.length || !list.every((k) => ['drill', 'peck', 'chipbreak', 'ream', 'bore', 'borestop'].includes(k))) throw new PostError(ln, 'cam.post.err.dwell_cycles');
          def.dwellCycles = list; return;
        }
        case 'hole-cycles': {   // MW.1751: which of tap, ream, bore (feed out) and borestop (spindle stop) this post's cycle events write
          const list = rest.split(/\s+/).filter(Boolean);
          if (!list.length || !list.every((k) => ['tap', 'ream', 'bore', 'borestop'].includes(k))) throw new PostError(ln, 'cam.post.err.hole_cycles');
          def.holeCycles = list; return;
        }
        case 'modal': return;   // read in the pre-pass
        case 'end': throw new PostError(ln, 'cam.post.err.end');
        case 'on': {
          if (!POST_EVENTS[rest]) throw new PostError(ln, 'cam.post.err.unknown_event', { name: rest, list: Object.keys(POST_EVENTS).join(', ') });
          if (def.events[rest]) throw new PostError(ln, 'cam.post.err.twice', { name: rest });
          event = rest; def.events[rest] = []; cur = def.events[rest]; stack.push({ kind: 'on' }); return;
        }
        default: throw new PostError(ln, 'cam.post.err.unknown_statement', { word: kw });
      }
    }
    switch (kw) {
      case 'raw': cur.push({ t: 'raw', parts: parseTemplate(rest, ctx, ln) }); return;
      case 'comment': cur.push({ t: 'comment', parts: parseTemplate(rest, ctx, ln) }); return;
      case 'emit': case 'word': cur.push({ t: kw, words: splitWords(rest).map((w) => parseWord(w, ctx, ln)) }); return;
      case 'set': {
        const m = /^([A-Za-z_][\w.]*)\s+(.+)$/.exec(rest);
        if (!m) throw new PostError(ln, 'cam.post.err.set');
        cur.push({ t: 'set', name: m[1], e: parseExpr(m[2], ctx, ln) }); return;
      }
      case 'reset': if (!rest) throw new PostError(ln, 'cam.post.err.reset'); cur.push({ t: 'reset', names: rest.split(/\s+/) }); return;
      case 'do': {
        const a = rest.split(/\s+/);
        if (a[0] !== 'rapid' || a.length !== 4) throw new PostError(ln, 'cam.post.err.do');
        cur.push({ t: 'do', args: a.slice(1).map((x) => parseOperand(x, ctx, ln)) }); return;
      }
      case 'if': { const node = { t: 'if', cond: parseExpr(rest, ctx, ln), then: [], else: [] }; cur.push(node); stack.push({ kind: 'if', node, parent: cur }); cur = node.then; return; }
      case 'else': {
        const top = stack[stack.length - 1];
        if (!top || top.kind !== 'if' || top.elsed) throw new PostError(ln, 'cam.post.err.else');
        top.elsed = true; cur = top.node.else; return;
      }
      case 'for': {
        const m = /^([A-Za-z_]\w*)\s+in\s+(\w+)$/.exec(rest);
        if (!m || m[2] !== 'tools') throw new PostError(ln, 'cam.post.err.for');
        const node = { t: 'for', v: m[1], body: [] };
        cur.push(node); stack.push({ kind: 'for', node, parent: cur }); cur = node.body; return;
      }
      case 'end': {
        const top = stack.pop();
        if (!top) throw new PostError(ln, 'cam.post.err.end');
        cur = top.kind === 'on' ? null : top.parent;
        return;
      }
      default: throw new PostError(ln, 'cam.post.err.unknown_statement', { word: kw });
    }
  });
  if (stack.length) throw new PostError(lines.length, 'cam.post.err.unclosed_block');
  if (!def.id) throw new PostError(1, 'cam.post.err.no_id');
  if (!def.name) def.name = def.id;
  return def;
}

// ------------------------------------------------------------------------------------------------ running

const truthy = (v) => !(v === null || v === undefined || v === false || v === '');
function same(a, b) {
  if (a == null || b == null) return a == null && b == null;
  if (typeof a === 'number' && typeof b === 'number') return q(a) === q(b);
  return String(a) === String(b);
}

/** 0.15 MW.725: how this post writes a comment: `;` when its operation lines are written that way (or it has no `comment` at all), else ( ). */
function semicolonComments(def) {
  const find = (list) => {
    for (const s of list || []) {
      if (s.t === 'comment') return false;
      if (s.t === 'raw' && typeof s.parts[0] === 'string' && s.parts[0].startsWith(';')) return true;
      const inner = s.t === 'if' ? [...s.then, ...s.else] : s.t === 'for' ? s.body : null;
      const r = inner ? find(inner) : null;
      if (r !== null) return r;
    }
    return null;
  };
  return find(def.events.operation) ?? find(Object.values(def.events).flat()) ?? false;
}
/** Words a setting line of the program start may hold to be written again (not a move, a homing or an offset change). */
const MOVING = /^G0*(0|1|2|3|10|28|30|38(\.\d)?|53|92)$/;

class Runner {
  constructor(def) {
    this.assigned = new Set();   // names the post has `set`
    this.recording = null;       // while `start` runs: its setting lines (G words only)
    this.def = def; this.out = []; this.n = def.lineFrom == null ? 0 : def.lineFrom - def.lineStep; this.v = Object.create(null);
    this.slot = Object.create(null);    // modal numeric words by letter: raw value last written
    this.group = Object.create(null);   // modal text words by group: last word written
    this.pend = null;                   // words of the line being built
    this.groupOf = new Map();
    for (const [g, ws] of Object.entries(def.groups)) for (const w of ws) this.groupOf.set(w, g);
    this.v.cool = false; this.v.offset = null;
  }
  get(name) {
    if (name.startsWith('at.')) { const l = name.slice(3).toUpperCase(); return this.slot[l] ?? null; }
    const v = this.v[name];
    return v === undefined ? null : v;
  }
  ev(n) {
    switch (n.k) {
      case 'lit': return n.v;
      case 'var': return this.get(n.name);
      case 'co': { const a = this.ev(n.a); return a === null || a === undefined || a === '' ? this.ev(n.b) : a; }
      case 'not': return !truthy(this.ev(n.a));
      case 'and': return truthy(this.ev(n.a)) && truthy(this.ev(n.b));
      case 'or': return truthy(this.ev(n.a)) || truthy(this.ev(n.b));
      case 'cmp': {
        // posts saved with a study or a file may spell probe.kind the older way, so both spellings match
        const spell = (v) => (v === 'centre' ? 'center' : v);
        const e = same(spell(this.ev(n.a)), spell(this.ev(n.b))); return n.op === '==' ? e : !e;
      }
      default: return null;
    }
  }
  text(parts, point) {
    let s = '';
    for (const p of parts) {
      if (typeof p === 'string') { s += p; continue; }
      let v = this.ev(p.e);
      const nf = p.filters.filter((f) => NUM_FILTERS.has(f.name));
      if (nf.length && (typeof v === 'number' || (typeof v === 'string' && NUMBER.test(v)))) v = fmtNum(+v, nf, point);
      else if (typeof v === 'number') v = num(v, point);
      else if (v === true) v = 'yes'; else if (v === false || v === null || v === undefined) v = '';
      v = String(v);
      for (const f of p.filters) {
        if (NUM_FILTERS.has(f.name)) continue;
        if (f.name === 'pad') v = v.padStart(f.n, '0'); else if (f.name === 'cut') v = v.slice(0, f.n); else v = FILTERS[f.name](v);
      }
      s += v;
    }
    return s;
  }
  top(s) { if (this.note && !/^(%|O\d|BEGIN PGM)/.test(s)) { const n = this.note; this.note = null; this.plain(n); } }
  line(s) { this.top(s); if (this.def.lineStep) { this.n += this.def.lineStep; this.out.push((this.def.lineBare ? '' : 'N') + this.n + ' ' + s); } else this.out.push(s); }
  /** A raw or comment line: counted only when the post says `line-numbers … all`. */
  plain(s) { this.top(s); if (this.def.lineAll) this.line(s); else this.out.push(s); }
  /** A word → {text} or null (left out); a modal word is remembered as it is made, so two in one line see each other. */
  word(w) {
    const point = this.def.point;
    if (w.modal) {
      if (w.addr) {
        const val = this.ev(w.expr);
        if (val === null || val === undefined || val === '') return null;   // A{rot.a} on a machine with no A axis
        if (typeof val === 'number') {
          if (!w.force && this.slot[w.addr] != null && q(this.slot[w.addr]) === q(val)) return null;
          this.slot[w.addr] = val;
          return { text: w.addr + fmtNum(val, w.filters, point) };
        }
      }
      const txt = this.text(w.parts, point);
      if (!txt) return null;
      const g = this.groupOf.get(txt);
      if (!g) return { text: txt };
      if (!w.force && this.group[g] === txt) return null;
      this.group[g] = txt;
      return { text: txt };
    }
    if (w.addr) { const val = this.ev(w.expr); if (val === null || val === undefined || val === '') return null; }
    const txt = this.text(w.parts, point);
    return txt ? { text: txt } : null;
  }
  flush() {
    const p = this.pend || [];
    this.pend = null;
    if (!p.length) return;
    if (this.recording && p.every((x) => /^G\d{1,3}(\.\d)?$/.test(x.text) && !MOVING.test(x.text))) this.recording.push(p.map((x) => x.text));
    this.line(p.map((x) => x.text).join(' '));
  }
  exec(list) {
    for (const s of list) {
      switch (s.t) {
        case 'raw': this.plain(this.text(s.parts, this.def.point)); break;
        case 'comment': this.plain('(' + safeComment(this.text(s.parts, false)) + ')'); break;
        case 'word': case 'emit': {
          const ws = s.words.map((w) => this.word(w)).filter(Boolean);
          this.pend = (this.pend || []).concat(ws);
          if (s.t === 'emit') this.flush();
          break;
        }
        case 'if': this.exec(truthy(this.ev(s.cond)) ? s.then : s.else); break;
        case 'for': for (const tl of this.tools) { this.toolVars(tl, s.v); this.exec(s.body); } break;
        case 'set': {
          const val = this.ev(s.e);
          if (s.name.startsWith('at.')) this.slot[s.name.slice(3).toUpperCase()] = val; else { this.v[s.name] = val; this.assigned.add(s.name); }
          break;
        }
        case 'reset':
          for (const nme of s.names) {
            if (nme.startsWith('at.')) delete this.slot[nme.slice(3).toUpperCase()];
            else if (this.def.groups[nme]) delete this.group[nme];
            else if (/^[A-Za-z]$/.test(nme)) delete this.slot[nme];
            else this.v[nme] = null;
          }
          break;
        case 'do': { const a = s.args.map((x) => this.ev(x)); this.move('rapid', a); break; }
        default: break;
      }
    }
  }
  fire(name) { const e = this.def.events[name]; if (e) { this.exec(e); this.flush(); } }
  toolVars(tl, p = 'tool') {
    const v = this.v;
    v[p + '.number'] = String(tl.number); v[p + '.desc'] = describeTool(tl); v[p + '.kind'] = tl.kind; v[p + '.d'] = tl.d;
    v[p + '.flutes'] = String(tl.flutes); v[p + '.fluteLen'] = tl.fluteLen; v[p + '.nose'] = tl.cornerR ?? null;
  }
  /** A point move: kind rapid|feed (p = [x, y, z], f) or arc (m with c, sw). */
  move(kind, p, m = null) {
    if ((this.depth = (this.depth || 0) + 1) > 4) { this.depth = 0; throw new Error(t('cam.post.err.recursion')); }
    try { this.move1(kind, p, m); } finally { if (this.depth) this.depth--; }
  }
  move1(kind, p, m) {
    const v = this.v, S = this.slot;
    v.x = p[0]; v.y = p[1]; v.z = p[2];
    v.f = m && m.f !== undefined ? m.f : null;
    const diff = (L, val) => S[L] == null || q(val) !== q(S[L]);
    v.moved = diff('X', p[0]) || diff('Y', p[1]) || diff('Z', p[2]);
    if (kind === 'arc') {
      const x0 = q(S.X ?? 0), y0 = q(S.Y ?? 0);
      v['arc.g'] = m.sw < 0 ? '2' : '3';
      v['arc.cx'] = m.c[0]; v['arc.cy'] = m.c[1];
      v['arc.i'] = q(m.c[0] - x0); v['arc.j'] = q(m.c[1] - y0);
    }
    this.fire(kind);
  }
  /** The words of a wait (seconds; null = none) for the dwell and cycle events. */
  dwellVars(sec) { this.v['dwell.s'] = sec > 0 ? sec : null; this.v['dwell.ms'] = sec > 0 ? Math.round(sec * 1000) : null; }
  /** A wait at the bottom of a written-out hole. */
  wait(sec) { this.need('dwell'); this.dwellVars(sec); this.fire('dwell'); }
  /** A lathe move: X (diameter or radius) and Z only. kind rapid | feed | thread; p = [radius, 0, z]. */
  latheMove(kind, p, m = null) {
    const v = this.v, S = this.slot;
    v.x = this.def.latheDia ? 2 * p[0] : p[0]; v.y = null; v.z = p[2];
    v.f = m && m.f !== undefined ? m.f : null;
    v['thread.lead'] = kind === 'thread' ? m.f : null;
    const diff = (L, val) => S[L] == null || q(val) !== q(S[L]);
    v.moved = diff('X', v.x) || diff('Z', v.z);
    this.need(kind);
    this.fire(kind);
  }
  /** A move with rotary positions: p in the written frame, ang {a, b, c}. kind rapid-rotary | feed-rotary. */
  rotaryMove(kind, p, ang, extra) {
    const v = this.v, S = this.slot;
    v.x = p[0]; v.y = p[1]; v.z = p[2];
    v['rot.a'] = ang.a; v['rot.b'] = ang.b; v['rot.c'] = ang.c;
    v.f = extra.f ?? null; v.inverse = !!extra.inverse; v.invf = extra.invf ?? null;
    const diff = (L, val) => val != null && (S[L] == null || q(val) !== q(S[L]));
    v['rot.moved'] = diff('A', ang.a) || diff('B', ang.b) || diff('C', ang.c);
    v.moved = v['rot.moved'] || diff('X', p[0]) || diff('Y', p[1]) || diff('Z', p[2]);
    this.fire(kind);
  }
  /** Refuse a program this post has no event for. */
  need(name) { if (!this.def.events[name]) throw new Error(t('cam.post.err.no_event', { post: this.def.name, name })); }
}

/** Points along an arc move (XY plane, helical) from `from`, within tol of the arc. */
function arcPoints(from, m, tol = 0.005) {
  const r = Math.hypot(from[0] - m.c[0], from[1] - m.c[1]);
  const a0 = Math.atan2(from[1] - m.c[1], from[0] - m.c[0]);
  const da = r > tol ? 2 * Math.acos(Math.max(-1, 1 - tol / r)) : Math.PI / 4;
  const n = Math.max(2, Math.ceil(Math.abs(m.sw) / da));
  const out = [];
  for (let i = 1; i <= n; i++) {
    const a = a0 + (m.sw * i) / n;
    out.push(i === n ? m.p : [m.c[0] + r * Math.cos(a), m.c[1] + r * Math.sin(a), from[2] + ((m.p[2] - from[2]) * i) / n]);
  }
  return out;
}

/** Run a parsed post over a program ({setup, model: {stock}, paths}) → {text, ext, post}. */
export function renderPost(def, program, { name = 'Part', note = null } = {}) {
  const R = new Runner(def);
  const setup = program.setup;
  const paths = program.paths.filter((p) => p.kind === 'manual' || (p.moves && p.moves.length));
  const v = R.v;
  const s = program.model.stock;
  v.name = name; v.program = String(setup.program);
  v['setup.axis'] = setup.axis; v['setup.origin'] = ORIGINS[setup.origin] || setup.origin; v['setup.coolant'] = setup.coolant;
  v['stock.kind'] = s.kind; v['stock.d'] = s.kind === 'cylinder' ? 2 * s.r : null;
  v['stock.sx'] = s.max[0] - s.min[0]; v['stock.sy'] = s.max[1] - s.min[1]; v['stock.sz'] = s.max[2] - s.min[2];
  v['stock.minx'] = s.min[0]; v['stock.miny'] = s.min[1]; v['stock.minz'] = s.min[2];
  v['stock.maxx'] = s.max[0]; v['stock.maxy'] = s.max[1]; v['stock.maxz'] = s.max[2];
  const machine = setup.machine || {};
  const rotaryMachine = (machine.kin || 'none') !== 'none';
  v.kin = machine.kin || 'none'; v.rotary = rotaryMachine; v.tcp = rotaryMachine && !!machine.tcp;
  const pv = machine.pivot || [0, 0, 0];
  v['pivot.x'] = pv[0]; v['pivot.y'] = pv[1]; v['pivot.z'] = pv[2];
  v['rot.a'] = null; v['rot.b'] = null; v['rot.c'] = null;
  if (paths.some((p) => p.kind === 'lathe') && !def.lathe) throw new Error(t('cam.post.err.need_lathe', { post: def.name }));
  if (def.lathe && paths.some((p) => p.kind !== 'lathe' && p.kind !== 'manual')) throw new Error(t('cam.post.err.lathe_only', { post: def.name }));
  R.tools = [];
  for (const p of paths) if (p.tool && !R.tools.find((x) => x.id === p.tool.id)) R.tools.push(p.tool);
  // 0.16 MW.901: one comment of the caller's, written above the program's first line (after its opening %, number or BEGIN)
  if (note) R.note = semicolonComments(def) ? '; ' + safeComment(note) : '(' + safeComment(note) + ')';
  R.recording = [];
  R.fire('start');
  const settings = R.recording; R.recording = null;
  const atStart = Object.fromEntries([...R.assigned].map((n) => [n, v[n]]));
  const semi = semicolonComments(def);
  // 0.15 MW.725: after a manual step nothing is known about the machine: the start's setting lines (units, plane, absolute, work offset) are written again
  const restate = () => {
    const seen = new Set();
    for (const words of settings) { if (words.every((w) => seen.has(w))) continue; for (const w of words) seen.add(w); R.line(words.join(' ')); }
  };
  const coolOn = setup.coolant === 'mist' || setup.coolant === 'flood' ? setup.coolant : null;
  let tool = null, rpm = null;
  let ang = null;          // the rotary positions as last written (null before the first index)
  const sameAng = (a, b) => !!a && !!b && ['a', 'b', 'c'].every((k) => (a[k] == null && b[k] == null) || (a[k] != null && b[k] != null && q(a[k]) === q(b[k])));
  const solve = (vec) => { try { return solveAngles(machine, vec, ang); } catch (e) { throw new Error(kinMessage(e)); } };
  const xfOf = (a) => { try { return outputTransform(machine, a); } catch (e) { throw new Error(kinMessage(e)); } };
  let broke = false, held = null, coolLeft = false;
  // 0.15 MW.727: a copied section says which place it cuts
  const placeNote = (p) => {
    if (!p.place) return;
    const words = `Place ${p.place.n} of ${p.place.of}, X${num(p.place.x)} Y${num(p.place.y)}`;   // i18n-ignore: G-code comment
    R.plain(semi ? '; ' + words : '(' + words + ')');
  };
  for (const p of paths) {
    if (p.kind === 'manual') {   // 0.15 MW.725: the name as a comment, then the lines exactly as typed; none of the post's own events
      const words = safeComment(p.op.name);
      R.plain(semi ? '; ' + words : '(' + words + ')');
      placeNote(p);
      for (const line of p.lines || p.op.lines || []) R.plain(line);
      broke = true;
      continue;
    }
    const resumed = broke;
    if (broke) {   // forget everything the post remembers, so tool, spindle, feed, coolant and positions are written again
      broke = false; held = tool; tool = null; rpm = null; ang = null;
      coolLeft = coolLeft || !!v.cool;
      R.slot = Object.create(null); R.group = Object.create(null);
      for (const n of R.assigned) v[n] = atStart[n] ?? null;
      v.cool = false; v.offset = null;
    }
    v['op.name'] = p.op.name; v['op.type'] = p.op.type || null; v['op.kind'] = p.kind || null;
    const Q = p.frame && p.frame.Q ? p.frame.Q : null;
    v['op.tilt'] = Q ? p.frame.orient.tilt : null; v['op.turn'] = Q ? p.frame.orient.turn : null;
    R.fire('operation');
    placeNote(p);
    if (resumed) restate();
    if (!tool || tool.id !== p.tool.id) {
      // after a manual step a stop to change tools is written only when the tool really differs from the one left in the spindle
      v.previous = resumed && held ? held.id !== p.tool.id : !!tool;
      tool = p.tool; rpm = null;
      R.toolVars(tool);
      R.fire('tool-change');
    }
    // ---- a lathe path: X and Z
    if (p.kind === 'lathe') {
      const sk = p.speeds.css != null ? 'css:' + p.speeds.css : 'rpm:' + p.speeds.rpm;
      if (sk !== rpm) {
        rpm = sk;
        v['spin.mode'] = p.speeds.css != null ? 'css' : 'rpm'; v['spin.css'] = p.speeds.css != null ? String(p.speeds.css) : null;
        v['spin.max'] = String(Math.round(p.speeds.maxRpm || machine.maxRpm || 0)); v.rpm = String(p.speeds.rpm);
        R.fire('spindle');
      }
      const f0 = p.moves[0].p;
      v['first.x'] = def.latheDia ? 2 * f0[0] : f0[0]; v['first.y'] = null; v['first.z'] = f0[2];
      R.fire('approach');
      R.latheMove('rapid', f0);
      if (coolOn && !v.cool) { v['coolant.mode'] = coolOn; R.fire('coolant-on'); v.cool = true; }
      for (const m of p.moves.slice(1)) R.latheMove(m.k, m.p, m);
      continue;
    }
    // ---- where this path's coordinates land in the written frame, and the rotary positions it needs
    const multi = p.kind === 'multi';
    let tx = null, zKept = true;
    const m0 = p.moves[0];
    let firstAng = null;
    if (rotaryMachine || Q || multi) {
      firstAng = solve(multi ? m0.a || [0, 0, 1] : Q ? mulMV(Q, [0, 0, 1]) : [0, 0, 1]);
      const X = xfOf(firstAng);
      if (!multi) {
        const M = Q ? mulMM(X.M, Q) : X.M;
        const same = M.every((row, i) => row.every((c, j) => Math.abs(c - (i === j ? 1 : 0)) < 1e-15));
        if (!same || X.d.some((c) => Math.abs(c) > 1e-12)) { tx = (pt) => { const o = mulMV(M, pt); return [o[0] + X.d[0], o[1] + X.d[1], o[2] + X.d[2]]; }; zKept = keepsZ(M); }
      }
    }
    const out = (pt) => (tx ? tx(pt) : pt);
    const first = multi ? (() => { const X = xfOf(firstAng); const o = mulMV(X.M, m0.p); return [o[0] + X.d[0], o[1] + X.d[1], o[2] + X.d[2]]; })() : out(m0.p);
    v['first.x'] = first[0]; v['first.y'] = first[1]; v['first.z'] = first[2];
    if (firstAng && rotaryMachine && !sameAng(firstAng, ang)) {
      R.need('index');
      v['rot.a'] = firstAng.a; v['rot.b'] = firstAng.b; v['rot.c'] = firstAng.c;
      R.fire('index');
      ang = firstAng;
    }
    if (p.kind !== 'probe' && p.speeds.rpm !== rpm) { rpm = p.speeds.rpm; v.rpm = String(rpm); R.fire('spindle'); }
    R.fire('approach');
    // ---- a path whose rotary axes move while it cuts
    if (multi) {
      R.need('rapid-rotary'); R.need('feed-rotary');
      let prevTip = null;
      p.moves.forEach((m, k) => {
        const a = solve(m.a || [0, 0, 1]);
        const X = xfOf(a), o = mulMV(X.M, m.p), w = [o[0] + X.d[0], o[1] + X.d[1], o[2] + X.d[2]];
        const turned = !sameAng(a, ang);
        let invf = null;
        if (m.k !== 'rapid' && prevTip) {
          const dist = Math.hypot(m.p[0] - prevTip[0], m.p[1] - prevTip[1], m.p[2] - prevTip[2]);
          const deg = ang ? Math.max(...['a', 'b', 'c'].map((c) => (a[c] != null && ang[c] != null ? Math.abs(a[c] - ang[c]) : 0))) : 0;
          invf = 1 / Math.max(dist / m.f, deg / 3600, 1e-6);   // 1/minutes: the tip at its feed, a turn on the spot at 10°/s
        }
        R.rotaryMove(m.k === 'rapid' ? 'rapid-rotary' : 'feed-rotary', w, a, { f: m.f, inverse: m.k !== 'rapid' && !machine.tcp && turned, invf });
        if (k === 0 && coolOn && !v.cool) { v['coolant.mode'] = coolOn; R.fire('coolant-on'); v.cool = true; }
        ang = a; prevTip = m.p;
      });
      R.fire('rotary-end');
      continue;
    }
    R.move('rapid', first);
    if (coolOn && !v.cool && p.kind !== 'probe') { v['coolant.mode'] = coolOn; R.fire('coolant-on'); v.cool = true; }
    let lp = m0.p;           // where the tool is, in the path's own coordinates
    for (const m of p.moves.slice(1)) {
      if (m.k === 'probeset') {
        v['probe.kind'] = m.kind; v['probe.action'] = m.action; v['probe.expect'] = m.expect; v['probe.cx'] = m.cx; v['probe.cy'] = m.cy;
        R.need('probe-set'); R.fire('probe-set');
        continue;
      }
      if (m.k === 'probe') {
        const w = out(m.p);
        v.x = w[0]; v.y = w[1]; v.z = w[2]; v.f = m.f; v.moved = true;
        v['probe.n'] = String(m.n); v['probe.axis'] = m.axis; v['probe.k'] = String({ x: 1, y: 2, z: 3 }[m.axis]);
        R.need('probe-move'); R.fire('probe-move');
        lp = m.p;
        continue;
      }
      if (m.k === 'arc') {
        if (zKept && !(def.helixLines && q(m.p[2]) !== q(lp[2]))) { const c = out([m.c[0], m.c[1], m.p[2]]); R.move('arc', out(m.p), tx ? { ...m, c: [c[0], c[1]] } : m); }
        else for (const pt of arcPoints(lp, m)) R.move('feed', out(pt), { f: m.f });
        lp = m.p;
        continue;
      }
      if (m.k !== 'cycle') { R.move(m.k, out(m.p), m); lp = m.p; continue; }
      const lastHole = m.holes[m.holes.length - 1];
      // a cycle is written out when the control cannot make it: a shrinking peck, or a wait its canned cycle has no word for
      // MW.1751: a post says which of tap, ream and bore it writes; a tap is never written as plain moves
      const fin = HOLE_CYCLES.includes(m.kind), kindName = m.kind === 'bore' && m.out === 'stop' ? 'borestop' : m.kind;
      const has = !fin || def.holeCycles.includes(kindName);
      if (m.kind === 'tap' && (!def.canned || !has || !zKept)) throw new Error(t(!def.canned ? 'cam.post.err.tap_plain' : !has ? 'cam.post.err.tap_none' : 'cam.post.err.tap_tilted', { post: def.name, op: p.op.name }));
      if (m.kind === 'tap') rpm = null;   // the control's tapping cycle turns the spindle its own way: the next operation states it again
      if (!def.canned || !zKept || !has || m.reduce > 0 || (m.dwell > 0 && !def.dwellCycles.includes(kindName))) { for (const e of expandCycle(m)) { if (e.k === 'dwell') R.wait(e.s); else if (e.k === 'spindle') R.line(e.on ? 'M3' : 'M5'); else R.move(e.k, out(e.p), e); } lp = [lastHole.at[0], lastHole.at[1], lastHole.ret === 'r' ? lastHole.r : m.init]; continue; }
      const dzc = tx ? tx([0, 0, 0])[2] : 0;
      v['cycle.kind'] = kindName; v['cycle.init'] = m.init + dzc; v.feed = m.f;
      v['cycle.left'] = m.left ? true : null; v['cycle.pitch'] = m.pitch ?? null; v['cycle.spitch'] = m.pitch ? (m.left ? -m.pitch : m.pitch) : null;
      R.dwellVars(m.dwell || 0);
      R.fire('cycle-start');
      const hv = (hl, k) => {
        const at = tx ? tx([hl.at[0], hl.at[1], 0]) : hl.at;
        v['hole.x'] = at[0]; v['hole.y'] = at[1]; v['hole.z'] = hl.z + dzc; v['hole.r'] = hl.r + dzc; v['hole.q'] = hl.q; v['hole.top'] = hl.top + dzc;
        v['hole.return'] = hl.ret === 'r' ? 'r' : 'init'; v['hole.first'] = k === 0;
        // measured from the hole's top face (a conversational cycle gives its heights that way): depth (negative), clearance, second clearance, step
        v['hole.depth'] = hl.z - hl.top; v['hole.clear'] = hl.r - hl.top; v['hole.clear2'] = (hl.ret === 'r' ? hl.r : m.init) - hl.top;
        v['hole.pass'] = hl.q > 0 ? hl.q : hl.top - hl.z;
      };
      m.holes.forEach((hl, k) => { hv(hl, k); R.fire('cycle-hole'); });
      hv(lastHole, m.holes.length - 1);
      R.fire('cycle-end');
      lp = [lastHole.at[0], lastHole.at[1], lastHole.ret === 'r' ? lastHole.r : m.init];
    }
  }
  if (broke) restate();
  if (coolLeft) v.cool = true;
  R.fire('end');
  return { text: R.out.join('\n') + '\n', ext: def.ext, post: def.id };
}
