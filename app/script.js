/* SPDX-License-Identifier: Apache-2.0 */
/**
 * script.js — "PartCraft script" (.pcscript): a line-oriented text that builds a part, and the writer that turns any
 * part back into one (DOM-free). Forward: scriptToPart(text) → { part, warnings }. Backward: partToScript(part) →
 * { text, files }. part → script → part gives the same part (ids, order and every field; numbers to 12 significant
 * digits unless { exact: true }), so a script is a faithful, diff-friendly copy of the history.
 *
 * The format, for a person to read and write by hand:
 *
 *   pcscript 1                       optional first line (the format version)
 *   part "Bracket"                   a line at the left edge starts a statement …
 *     resolution 64                  … indented lines are its settings
 *   param width = 100                a variable (any expression of other variables; units mm cm m in ft ' " deg rad)
 *     note Overall width
 *   sketch Sketch1                   a feature: its type, then its name
 *     on top                         plane: front | top | right | face <feature> start|end | face <feature> side <curve>
 *                                     | face named <face> | plane <plane feature> | fixed x, y, z normal x, y, z
 *     point p1 0, 0                  geometry: point <id> x, y · line <id> <p> <p> · circle <id> <centre> <r>
 *     point p2 100, 0                  · arc <id> <centre> <start> <end> (counter-clockwise)
 *     line l1 p1 p2                    · spline <id> fit|control <points…> [closed; a0 <rad>; a1 <rad>; knots …]
 *     text t1 "FRONT" sans 10 5, 20    text: <id> "<words>" <font> <size> <x>, <y> [angle <deg>; align center; bold; italic; kern; tracking <n>; tabular;
 *       [align center]                   family "<name>"; file <id> "<file>"; stencil <width> <count> <angle> <height?>]; its outlines follow as `#@loops <id> …` data
 *     pattern n1 linear 5 20, 0 of l1 p1 p2 -> l2 p3 p4 | …   linked pattern: linear <count> <dx>, <dy> [grid <count2> <dx2>, <dy2>] | circular <count> <center> <angle>
 *                                      | curve <count> <path> [at; rev; spacing; align], then `of` the originals, `->` the copies of each step (`-` = none)
 *     coincident p1 O                relations: <type> <ids…> (O is the sketch origin)
 *     horizontal l1
 *     distance l1 = width            dimensions: <type> <ids…> <number> — or = <expression>, which makes an equation
 *   extrude Extrude1
 *     sketch Sketch1
 *     depth = width / 5              a number, or = <expression> (an equation that drives it)
 *     reverse                        a flag on its own = yes
 *   expect size x <= 120             a condition the built part must meet (checked on every rebuild; expect.js): kind volume | area |
 *     note Fits the printer bed       size x|y|z | mass | bodies | wall; comparison < <= > >= = (= takes `within <tol>`) or `between a, b`;
 *                                     the right side is a number or an expression of the parameters (size x <= width + 20)
 *   rollback Extrude1                the rollback bar sits above Extrude1 (it and later features are not built)
 *
 * A part that is a start shape and a few operations also has a one-line form (0.16 MW.935, script-chain.js):
 *   box 40 30 10 | round 2 | shell 1.5 | cut (cylinder 5 20 | move 10 0 0)
 *
 * Optional settings of a geometry or relation line go in [ ] at its end, separated by ";": [construction],
 * [side -1; label 5, 3] (side = which side a signed dimension was made on; label = where its text sits). A "#" at the
 * start of a line or after a space starts a comment. Names with spaces go in "double quotes". Feature ids count the
 * features from f1 in order unless an "id f7" setting says otherwise; face names in edge/face references use them
 * (edge f2.side:l3 f2.end [at 50, 0, 10]). Settings this format has no words for are written "json …" and read back
 * as they are, so every feature type (today's and future ones) round-trips. Everything read is checked again by
 * part.js readPart (the same limits as opening a file), then solved; errors carry line numbers.
 */
import { cleanPlace } from './sketch-place.js';   // 0.16 MW.1584
import * as S from './sketch.js';
import { solveSketch } from './solver.js';
import * as P from './part.js';
import { readColor } from './sketch-color.js';
import { parse as parseExpr, evaluate, literal, formatNumber, ExprError } from './expr.js';
import { evaluateVars, nameProblem, emptyParams, valueProblem, cleanFrom, cleanSlider, flatParams, checkWord, checkChoices, isText, LIMITS as PLIMITS } from './params.js';
import { PARAM_FIELDS, partAdapter, applyPartParams, paramTargetKeys, withEquations, liftEquations, staleMoveSurfaces } from './params-part.js';
import { settleScrew, screwValues, isTyped } from './screw-sizes.js';   // 0.14 MW.159
import { EXPECT_KINDS, EXPECT_OPS, MAX_EXPECTS, MAX_NOTE } from './expect.js';
import { parseRule, RuleError } from './select-rules.js';   // 0.14 MW.309
import { t } from './i18n.js';
import { tolFields, sketchTol } from './dim-figures.js';   // MW.1169
import { COMBINE_TOL_MAX } from './bodies.js';   // 0.16 MW.1188
import * as SC from './script-components.js';   // 0.16 MW.933: component / use / end
import * as CH from './script-chain.js';   // 0.16 MW.935: the one-line chain form
import * as ST from './script-text.js';   // 0.16 MW.1098: sketch text and its outline data lines
import * as TX from './sketch-text.js';
import { tw } from './sketch-text-words.js';   // 0.16 MW.1620
import * as LK from './sketch-link.js';
import { placesOf, tidyPlaces, PEG_MAX_ROWS } from './wallmount.js';   // 0.16 MW.1576

export const SCRIPT_VERSION = 1;
export const SCRIPT_EXT = '.pcscript';
export const SCRIPT_LIMITS = Object.freeze({ bytes: 32 * 1024 * 1024, lines: 400000, line: 2 * 1024 * 1024, errors: 25 });

export class ScriptError extends Error {
  constructor(errors) {
    super(errors.map((e) => (e.line ? t('xch.script.at_line', { line: e.line, message: e.message }) : e.message)).join('\n'));
    this.errors = errors;
  }
}

const COMPONENT_WORDS = ['component', 'use', 'end'];
const TOP = new Set(['pcscript', 'kernel', 'part', 'param', 'rollback', 'drawing', 'study', 'material', 'configs', 'rules', 'expect', 'props']);
const ENTITY_KW = new Set(['point', 'line', 'circle', 'arc', 'spline', 'ellipse', 'conic']);
const BARE = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const KEY_RE = /^[A-Za-z][A-Za-z0-9-]{0,40}$/;
const WORD_RE = /^[A-Za-z0-9_.:@~#+-]+$/;
const COMBINE_WORDS = ['tolerance', 'merge-faces', 'tool-order', 'shared-faces', 'keep-target', 'targets'];   // 0.16 MW.1188: a Combine's Options, written as settings; MW.1779: keep-target and targets
const RESERVED_WORDS = new Set(['yes', 'no', 'true', 'false', 'none', 'null', 'json']);

/** Every kind of line the reader takes (0.14 MW.135): script-grammar.js must list them all; its test compares the two. */
export const statementKinds = () => ({ top: [...TOP, ...COMPONENT_WORDS], features: Object.keys(P.FEATURE_LABELS), entities: [...ENTITY_KW], sketchWords: ['on', 'seq', 'text', 'pattern'], relations: Object.keys(S.CONSTRAINTS) });

// ================================================================= lexing

/** A parameter's recorded source (0.14 MW.127): a comment line, so older readers pass over it. */
const SOURCE_LINE = /^[ \t]*#@source[ \t]+([A-Za-z_][A-Za-z0-9_]*)[ \t]+([a-z]+)(?:[ \t]+(.*?))?[ \t]*\r?$/gm;
/** 0.14 MW.541: a source's link, page and quote, and Precise mode: comment lines too ("#@sourceref <name> {json}", "#@precise"). */
const SOURCEREF_LINE = /^[ \t]*#@sourceref[ \t]+([A-Za-z_][A-Za-z0-9_]*)[ \t]+(\{.*\})[ \t]*\r?$/gm;
const PRECISE_LINE = /^[ \t]*#@precise[ \t]*\r?$/m;
const KEEPS_LINE = /^[ \t]*#@keeps[ \t]+([A-Za-z_][A-Za-z0-9_]*)[ \t]*\r?$/gm;   // 0.14 MW.378: a parameter that keeps its value when a size is made by a factor
const SLIDER_LINE = /^[ \t]*#@slider[ \t]+([A-Za-z_][A-Za-z0-9_]*)[ \t]+(\{.*\})[ \t]*\r?$/gm;
/** 0.16 MW.1149: a word or choice is `param <name> = 0` plus "#@word <name> {json}" (kind, text, choices), and a link of sketch text to it "#@textlink <target> <name>"; an older reader passes over both and reads the number. */
const WORD_LINE = /^[ \t]*#@word[ \t]+([A-Za-z_][A-Za-z0-9_]*)[ \t]+(\{.*\})[ \t]*\r?$/gm;
const TEXTLINK_LINE = /^[ \t]*#@textlink[ \t]+([A-Za-z0-9_.:@#-]{1,120})[ \t]+([A-Za-z_][A-Za-z0-9_]*)[ \t]*\r?$/gm;
const NOZZLE_LINE = /^[ \t]*#@nozzle[ \t]+([0-9]*\.?[0-9]+)[ \t]*\r?$/m;
const unquoteSafe = (s) => { try { const x = JSON.parse(s); return typeof x === 'string' ? x : s; } catch { return s; } };

/** Cut a comment: "#" at the start or after whitespace, outside "quotes". */
function stripComment(s) {
  let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === '"') q = false; continue; }
    if (c === '"') q = true;
    else if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i);
  }
  return s;
}

/** → [{ n, indent, body }] without blank and comment-only lines. */
function lexLines(text, errors) {
  const src = String(text ?? '');
  if (src.length > SCRIPT_LIMITS.bytes) throw new ScriptError([{ message: t('xch.script.max_mb', { mb: SCRIPT_LIMITS.bytes / 1048576 }) }]);
  const raw = src.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  if (raw.length > SCRIPT_LIMITS.lines) throw new ScriptError([{ message: t('xch.script.max_lines', { n: SCRIPT_LIMITS.lines }) }]);
  const out = [];
  raw.forEach((line, i) => {
    if (line.length > SCRIPT_LIMITS.line) { errors.push({ line: i + 1, message: t('xch.script.line_too_long') }); return; }
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(line)) { errors.push({ line: i + 1, message: t('xch.script.control_chars') }); return; }
    const body = stripComment(line).replace(/\s+$/, '');
    if (!body.trim()) return;
    out.push({ n: i + 1, indent: /^\s/.test(body), body: body.trim() });
  });
  return out;
}

/** First token: a "quoted string" (JSON escapes) or a run up to whitespace , [ ] =. → { tok, rest, quoted } | null */
function token(s) {
  s = s.replace(/^\s+/, '');
  if (!s) return null;
  if (s[0] === '"') {
    let i = 1;
    for (; i < s.length; i++) { if (s[i] === '\\') { i++; continue; } if (s[i] === '"') break; }
    if (i >= s.length) throw new Error(t('xch.script.quote_open'));
    let tok;
    try { tok = JSON.parse(s.slice(0, i + 1)); } catch { throw new Error(t('xch.script.quote_escape')); }
    return { tok, rest: s.slice(i + 1), quoted: true };
  }
  const m = /^[^\s,[\]=]+/.exec(s);
  if (!m) return { tok: s[0], rest: s.slice(1), quoted: false, punct: true };
  return { tok: m[0], rest: s.slice(m[0].length), quoted: false };
}
function tokens(s) {
  const out = [];
  let tk;
  while ((tk = token(s))) { if (!(tk.punct && tk.tok === ',')) out.push(tk.tok); s = tk.rest; }
  return out;
}

/** "head [a; b c]" → [head, ['a', 'b c']] (the [ ] must end the line). */
function splitMods(s) {
  let q = false, depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === '"') q = false; continue; }
    if (c === '"') q = true;
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === '[' && depth === 0) {
      if (!s.endsWith(']')) throw new Error(t('xch.script.mods_end'));
      const inner = s.slice(i + 1, -1).trim();
      return [s.slice(0, i).trim(), inner ? inner.split(';').map((x) => x.trim()).filter(Boolean) : []];
    }
  }
  return [s.trim(), []];
}

/** Split on commas outside ( ). */
function splitTopCommas(s) {
  const out = [];
  let depth = 0, cur = '';
  for (const c of s) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  if (cur.trim() !== '' || out.length) out.push(cur.trim());
  return out;
}

// ================================================================= reading

/**
 * Build a part from script text. `readFile(path)` (optional) returns the text of a file a script names (the STEP of an
 * import: "step-file x.step"). → { part, warnings: [{ line, message }] }. Throws ScriptError ({ errors }) when the script
 * cannot be read.
 */
export function scriptToPart(text, { readFile = null, ids = null, _sub = null } = {}) {   // ids: Map(header line → id) for steps with no id line (0.16 MW.936, the Code view)
  const errors = [];
  const fail = (line, message) => { errors.push({ line, message }); if (errors.length >= SCRIPT_LIMITS.errors) throw new ScriptError(errors); };
  const allLines = _sub ? _sub.lines : lexLines(text, errors);
  const loopScan = _sub ? new Map() : ST.scanLoops(text);   // 0.16 MW.1098: the outlines of the sketch texts (data lines)

  // ---- components (0.16 MW.933): the blocks come out first, so a script may use one before it is written
  const split = SC.splitComponents(allLines, fail);
  const lines = split.rest;
  const defs = new Map(_sub ? _sub.defs : []);
  const libraries = new Set();
  const takeLibrary = (path, line, depth) => {
    if (libraries.has(path)) return;
    libraries.add(path);
    if (depth > SC.COMPONENT_LIMITS.depth) { fail(line, t('xch.script.comp.deep', { n: SC.COMPONENT_LIMITS.depth })); return; }
    if (!readFile) { fail(line, t('xch.script.comp.needs_file', { file: clip(path) })); return; }
    let txt;
    try { txt = readFile(path); } catch (e) { fail(line, t('xch.script.cannot_read', { file: clip(path), why: e.message })); return; }
    const inner = [];
    const lib = SC.splitComponents(lexLines(txt, inner), (n, message) => fail(line, `${clip(path)}: ${message}`));
    for (const e of inner) fail(line, `${clip(path)}: ${e.message}`);
    for (const im of lib.imports) takeLibrary(im.path, line, depth + 1);
    for (const [name, def] of lib.defs) if (!split.defs.has(name)) defs.set(name, def);
  };
  for (const im of split.imports) takeLibrary(im.path, im.n, 1);
  for (const [name, def] of split.defs) defs.set(name, def);

  // ---- pass 1: statements (a line at the left edge) and their indented settings
  const stmts = [];
  for (const L of lines) {
    if (L.indent) {
      if (!stmts.length) { fail(L.n, t('xch.script.orphan')); continue; }
      if (stmts[stmts.length - 1].chain) { fail(L.n, t('xch.script.chain.indented')); continue; }
      stmts[stmts.length - 1].props.push(L);
      continue;
    }
    let tk;
    try { tk = token(L.body); } catch (e) { fail(L.n, e.message); continue; }
    const kw = tk.tok;
    if (!TOP.has(kw) && !P.FEATURE_LABELS[kw] && kw !== 'use' && CH.looksLikeChain(L.body)) {   // 0.16 MW.935: a chain line stands for several steps
      const steps = CH.readChain(L.body, L.n, fail);
      stmts.push(...(steps || [{ kw: null, rest: '', line: L.n, props: [], chain: true }]));
      continue;
    }
    if (!TOP.has(kw) && !P.FEATURE_LABELS[kw] && kw !== 'use') { fail(L.n, t('xch.script.not_statement', { word: clip(kw), statements: [...TOP].join(', '), types: Object.keys(P.FEATURE_LABELS).join(', ') })); stmts.push({ kw: null, rest: '', line: L.n, props: [] }); continue; }
    stmts.push({ kw, rest: tk.rest.trim(), line: L.n, props: [] });
  }

  const raw = { format: P.FORMAT, version: P.VERSION, name: 'Part1', units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] };
  const params = emptyParams();
  if (_sub) params.vars.push(..._sub.params);   // a component's inputs are its parameters
  const paramLine = new Map();
  let surfaceLine;   // the line of the surface set, for a kept move that no longer gives its surface
  let rollbackStmt = null;
  const expectStmts = [];
  const featStmts = [];

  // ---- pass 2: part, params, rollback, drawing, studies; ids and names of features
  for (const st of stmts) {
    if (!st.kw) continue;
    try {
      if (_sub && !P.FEATURE_LABELS[st.kw] && st.kw !== 'use') { fail(st.line, t('xch.script.comp.not_inside', { word: st.kw })); continue; }
      if (st.kw === 'pcscript') {
        const v = Number(st.rest);
        if (!Number.isInteger(v) || v < 1) fail(st.line, t('xch.script.version_word'));
        else if (v > SCRIPT_VERSION) fail(st.line, t('xch.script.newer', { v, reads: SCRIPT_VERSION }));
        noProps(st, fail);
      } else if (st.kw === 'kernel') {
        if (raw.kernel) fail(st.line, t('xch.script.kernel_twice'));
        else if (!P.KERNEL_CHOICES.includes(st.rest)) fail(st.line, t('xch.script.kernel_unknown', { word: clip(st.rest), kernels: P.KERNEL_CHOICES.join(', ') }));
        else raw.kernel = st.rest;
        noProps(st, fail);
      } else if (st.kw === 'part') {
        const tk = token(st.rest);
        if (tk) raw.name = String(tk.tok).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120);
        for (const pr of st.props) {
          const [k, v] = keyValue(pr.body);
          if (k === 'resolution') { const n = literal(v); if (n === null || !Number.isInteger(n) || n < 8 || n > 512) fail(pr.n, t('xch.script.resolution')); else raw.resolution = n; }
          else if (k === 'units') { if (v !== 'mm') fail(pr.n, t('xch.script.units')); }
          else if (k === 'print-clearance') { const n = literal(v); if (n === null || !(n >= 0 && n <= 2)) fail(pr.n, t('pgap.script.bad')); else raw.printClearance = n; }   // 0.14 MW.176
          else fail(pr.n, t('xch.script.not_part_setting', { word: clip(k) }));
        }
      } else if (st.kw === 'param') {
        const m = /^([^\s=]+)\s*=\s*(.*)$/.exec(st.rest);
        if (!m) { fail(st.line, t('xch.script.param_form')); continue; }
        const [, name, expr] = m;
        const bad = nameProblem(name, params);
        if (bad) { fail(st.line, bad); continue; }
        const pe = parseExpr(expr);
        if (!pe.ok) { fail(st.line, t('xch.script.named_error', { name, error: pe.error })); continue; }
        if (params.vars.length >= PLIMITS.vars) { fail(st.line, t('xch.script.max_params', { n: PLIMITS.vars })); continue; }
        const v = { name, expr: expr.trim() };
        for (const pr of st.props) {
          const [k, val] = keyValue(pr.body);
          if (k === 'note') v.note = unquote(val).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, PLIMITS.note);
          else fail(pr.n, t('xch.script.not_param_setting', { word: clip(k) }));
        }
        params.vars.push(v);
        paramLine.set(name, st.line);
      } else if (st.kw === 'expect') {
        expectStmts.push(st);   // read after the parameters are known (expressions are checked against their names)
      } else if (st.kw === 'rollback') {
        if (rollbackStmt) fail(st.line, t('xch.script.rollback_twice'));
        rollbackStmt = st; noProps(st, fail);
      } else if (st.kw === 'drawing') {
        raw.drawing = jsonValue(st.rest); noProps(st, fail);
      } else if (st.kw === 'material' || st.kw === 'configs' || st.kw === 'rules' || st.kw === 'props') {
        raw[st.kw] = jsonValue(st.rest); noProps(st, fail);   // 0.4 P14 material, P18 configurations (part.js reads both)
      } else if (st.kw === 'study') {
        const tk = token(st.rest);
        if (!tk || !/^[a-z][a-z0-9-]{0,30}$/.test(tk.tok)) { fail(st.line, t('xch.script.study_form', { form: 'study <key> json {…}' })); continue; }
        (raw.studies ||= {})[tk.tok] = jsonValue(tk.rest.trim()); noProps(st, fail);
        if (tk.tok === 'nurbs') surfaceLine = st.line;
      } else featStmts.push(st);
    } catch (e) { fail(st.line, e.message); }
  }
  if (featStmts.length > 2000) fail(featStmts[2000].line, t('xch.script.max_features'));

  // 0.14 MW.127: where each value came from travels in comment lines ("#@source <name> <kind> "how""), which a reader
  // that does not know them skips; a line naming no parameter or no known kind is skipped here too
  for (const m of String(text).matchAll(SOURCE_LINE)) {
    const v = params.vars.find((x) => x.name === m[1]);
    const from = v && cleanFrom({ kind: m[2], how: m[3] ? String(unquoteSafe(m[3])) : '' });
    if (from) v.from = from;
  }

  for (const m of String(text).matchAll(SOURCEREF_LINE)) {
    const v = params.vars.find((x) => x.name === m[1]);
    let ref = null;
    try { ref = JSON.parse(m[2]); } catch { /* a damaged line is skipped */ }
    const from = v?.from && ref && typeof ref === 'object' ? cleanFrom({ ...v.from, link: ref.link, page: ref.page, quote: ref.quote }) : null;
    if (from) v.from = from;
  }
  if (PRECISE_LINE.test(String(text))) params.precise = true;

  // 0.14 MW.177: sliders and the nozzle width, in comment lines too ("#@slider <name> {json}", "#@nozzle <mm>")
  for (const m of String(text).matchAll(SLIDER_LINE)) {
    const v = params.vars.find((x) => x.name === m[1]);
    let slider = null;
    try { slider = v && cleanSlider(JSON.parse(m[2])); } catch { /* a damaged line is skipped */ }
    if (slider) v.slider = slider;
  }
  for (const m of String(text).matchAll(WORD_LINE)) {   // 0.16 MW.1149
    const v = params.vars.find((x) => x.name === m[1]);
    if (!v) continue;
    let j = null;
    try { j = JSON.parse(m[2]); } catch { fail(paramLine.get(m[1]), t('param.word_file_bad', { name: m[1] })); continue; }
    const w = j && (j.kind === 'word' || j.kind === 'choice') && typeof j.text === 'string' ? checkWord(j.text) : null;
    const c = w && j.kind === 'choice' ? checkChoices(j.choices) : null;
    const why = !w ? t('param.word_file_bad', { name: m[1] }) : !w.ok ? w.error : c && !c.ok ? c.error : c && !c.choices.includes(w.text) ? t('param.choice_not_listed', { name: m[1], value: w.text.slice(0, 40) }) : null;
    if (why) { fail(paramLine.get(m[1]), `${m[1]}: ${why}`); continue; }
    v.expr = '0'; v.kind = j.kind; v.text = w.text; delete v.slider;
    if (c) v.choices = c.choices;
  }
  for (const m of String(text).matchAll(TEXTLINK_LINE)) {
    const v = params.vars.find((x) => x.name === m[2]);
    if (!v || !isText(v)) { fail(paramLine.get(m[2]), t('param.link_needs_word', { label: m[1], name: m[2] })); continue; }
    (params.wlinks ||= []).push({ target: m[1], name: m[2] });
  }
  for (const m of String(text).matchAll(KEEPS_LINE)) { const v = params.vars.find((x) => x.name === m[1]); if (v) v.scale = false; }
  const nz = NOZZLE_LINE.exec(String(text));
  if (nz) raw.nozzle = Number(nz[1]);   // part.js keeps it only inside its range

  // parameter values (for placeholders of driven numbers and expressions in coordinates)
  const ev = evaluateVars(params);
  for (const [name, msg] of ev.errors) fail(paramLine.get(name), t('xch.script.named_error', { name, error: msg }));
  const vals = ev.values;
  const names = params.vars.map((v) => v.name);
  const calc = (src, what) => {
    const r = parseExpr(src, names);
    if (!r.ok) throw new Error(t('xch.script.named_error', { name: what, error: r.error }));
    try { return evaluate(r.ast, vals); } catch (e) { if (e instanceof ExprError) throw new Error(t('xch.script.named_error', { name: what, error: e.message })); throw e; }
  };

  // ---- expect statements (0.13 MW.52): expect <kind> <op> <number | expression>, or between a, b; settings note, id
  const expects = [];
  const expectIds = new Set();
  for (const st of expectStmts) {
    try {
      if (expects.length >= MAX_EXPECTS) throw new Error(t('expect.warn.max', { n: MAX_EXPECTS }));
      const m = /^(size\s+\S+|\S+?)\s*(<=|>=|<|>|=|between\b)\s*(.*)$/.exec(st.rest);
      if (!m) throw new Error(t('xch.script.expect_form'));
      const kind = m[1].replace(/\s+/g, ' ');
      if (!EXPECT_KINDS.includes(kind)) throw new Error(t('xch.script.expect_kind', { word: clip(kind), kinds: EXPECT_KINDS.join(', ') }));
      const op = m[2];
      let rest = m[3].trim();
      const e = { id: '', kind, op };
      if (op === '=') {
        const w = /\s+within\s+(.+)$/.exec(rest);
        if (w) { const tol = literal(w[1].trim()); if (tol === null || tol < 0) throw new Error(t('xch.script.expect_tol')); e.tol = tol; rest = rest.slice(0, w.index).trim(); }
      }
      const sideOf = (src, what) => {
        const x = src.replace(/^=\s*/, '').trim();
        if (!x) throw new Error(t('xch.script.expect_value', { kind }));
        const lit = literal(x);
        if (lit !== null) return { value: lit };
        const r = parseExpr(x, names);
        if (!r.ok) throw new Error(t('xch.script.named_error', { name: what, error: r.error }));
        return { expr: x };
      };
      if (op === 'between') {
        const parts = splitTopCommas(rest);
        if (parts.length !== 2) throw new Error(t('xch.script.expect_between'));
        const a = sideOf(parts[0], kind), b = sideOf(parts[1], kind);
        if (a.expr !== undefined) e.expr = a.expr; else e.value = a.value;
        if (b.expr !== undefined) e.expr2 = b.expr; else e.value2 = b.value;
      } else {
        const a = sideOf(rest, kind);
        if (a.expr !== undefined) e.expr = a.expr; else e.value = a.value;
      }
      for (const pr of st.props) {
        const [k, v] = keyValue(pr.body);
        if (k === 'note') e.note = unquote(v).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, MAX_NOTE);
        else if (k === 'id') { if (!/^[A-Za-z0-9_-]{1,24}$/.test(v) || expectIds.has(v)) fail(pr.n, t('xch.script.expect_id')); else { e.id = v; expectIds.add(v); } }
        else fail(pr.n, t('xch.script.expect_setting', { word: clip(k) }));
      }
      expects.push(e);
    } catch (err) { fail(st.line, err.message); }
  }
  { let n = 1; for (const e of expects) if (!e.id) { while (expectIds.has('e' + n)) n++; e.id = 'e' + n; expectIds.add(e.id); } }

  // ids: "id fN" or the next number; names: the header's, else the type's next free name
  const tmp = P.newPart();
  let maxN = 0;
  const metas = [];
  const instances = [];   // 0.16 MW.933: what each `use` made
  const instanceNames = new Set();
  const uses = new Map();   // statement → { use, features }: built before ids are handed out
  let steps = 0;
  for (const st of featStmts) {
    if (st.kw !== 'use') continue;
    try {
      const use = SC.parseUse(st.rest);
      const def = defs.get(use.comp);
      const values = SC.valuesOf(use, def, calc), place = SC.placeOf(use, calc);
      const chain = _sub ? _sub.chain : [];
      const made = SC.expand(def, values, place, { defs, chain, read: (l, sub) => scriptToPart('', { readFile, _sub: { ...sub, lines: l } }) });
      steps += made.features.length;
      if (steps > SC.COMPONENT_LIMITS.steps) throw new Error(t('xch.script.max_features'));
      uses.set(st, { use, features: made.features, vals: SC.stateKey(values, place) });
    } catch (e) {
      const inner = e instanceof ScriptError ? e.errors : null;
      if (inner) for (const x of inner) fail(x.line || st.line, x.message);
      else fail(st.line, e.message);
    }
  }
  const takenIds = new Set();
  const readId = (prop) => {
    const v = prop.body.slice(2).trim();
    if (!/^f\d{1,16}$/.test(v)) { fail(prop.n, t('xch.script.feature_id')); return null; }
    if (takenIds.has(v)) { fail(prop.n, t('xch.script.id_twice', { id: v })); return null; }
    return v;
  };
  const nextId = () => { let id = 'f' + (maxN + 1); while (takenIds.has(id)) id = 'f' + (+id.slice(1) + 1); return id; };
  const claim = (id) => { takenIds.add(id); maxN = Math.max(maxN, +id.slice(1)); return id; };
  for (const st of featStmts) {
    const idProp = st.props.find((pr) => /^id\s/.test(pr.body));
    const given = idProp ? readId(idProp) : (ids?.get(st.line) && !takenIds.has(ids.get(st.line)) ? ids.get(st.line) : null);
    if (st.kw === 'use') {
      const u = uses.get(st);
      if (!u) continue;
      for (const pr of st.props) if (pr !== idProp) fail(pr.n, t('xch.script.comp.use_setting'));
      const label = u.use.as || SC.autoName(u.use.comp, instanceNames);
      if (instanceNames.has(label)) fail(st.line, t('xch.script.comp.name_twice', { name: label }));
      instanceNames.add(label);
      let first = given ? +given.slice(1) : +nextId().slice(1);
      const ids = u.features.map((f, i) => {
        const id = 'f' + (first + i);
        if (takenIds.has(id)) fail(st.line, t('xch.script.id_twice', { id }));
        return claim(id);
      });
      for (const f of SC.settle(u.features, ids, label)) metas.push({ st, id: f.id, f, made: true });
      instances.push({ use: u.use, label, ids, vals: u.vals });
      continue;
    }
    const id = claim(given || nextId());
    let name = null;
    try { const tk = token(st.rest); if (tk) { name = String(tk.tok); if (tk.rest.trim()) fail(st.line, t('xch.script.after_name', { text: clip(tk.rest.trim()) })); } } catch (e) { fail(st.line, e.message); }
    const f = P.addFeature(tmp, st.kw, name ? { name } : {});   // defaults of the type, a free name
    f.id = id;
    metas.push({ st, id, f });
  }
  const byName = new Map();
  for (const m of metas) { if (!byName.has(m.f.name)) byName.set(m.f.name, []); byName.get(m.f.name).push(m); }
  const ref = (tok, line) => {
    const hits = byName.get(tok) || [];
    if (hits.length === 1) return hits[0].id;
    if (hits.length > 1) throw new Error(t('xch.script.name_twice', { name: clip(tok), ids: hits.map((h) => h.id).reduce((a, b) => t('xch.script.or', { a, b })) }));
    if (metas.some((m) => m.id === tok)) return tok;
    throw new Error(t('xch.script.no_feature', { name: clip(tok) }));
  };

  // ---- pass 3: features
  const links = [];   // { target, expr, line }
  const listed = new WeakMap();   // feature → list keys (edges, faces) started by edge/face lines
  const sketchLines = new Map();   // feature id → header line
  const featLine = new Map();
  for (const { st, id, f, made } of metas) {
    featLine.set(id, st.line);
    if (made) { raw.features.push(f); continue; }
    const feat = { ...f };
    if (st.seedOf) feat.seeds = [metas.find((m) => m.st === st.seedOf).id];   // 0.16 MW.935: a chain's row / ring repeats the step before
    if (st.sketchOf) feat.sketch = metas.find((m) => m.st === st.sketchOf).id;   // … and its prism / hole stands on the sketch made with it
    const done = new Set();
    for (const pr of st.props) {
      try {
        if (/^id\s/.test(pr.body)) continue;
        if (f.type === 'sketch' && /^buildWhen\s/.test(pr.body)) { feat.buildWhen = unquoteSafe(pr.body.slice(9).trim()); continue; }   // 0.14 MW.227
        if (f.type === 'sketch') { sketchProp(feat, pr); continue; }
        const [k, v] = keyValue(pr.body);
        if (!KEY_RE.test(k)) throw new Error(t('xch.script.not_setting_name', { word: clip(k) }));
        const once = !['edge', 'face'].includes(k);
        if (once && done.has(k)) throw new Error(t('xch.script.set_twice', { key: k }));
        done.add(k);
        featureProp(feat, k, v, pr.n);
      } catch (e) { fail(pr.n, pr.where ? pr.where(e.message) : e.message); }
    }
    if (f.type === 'sketch') {
      try { finishSketch(feat, st.line); } catch (e) { fail(st.line, e.message); }
      sketchLines.set(id, st.line);
    }
    settleScrew(feat, [...done]);   // 0.14 MW.159: a size written beside `screw` is typed over; the table fills the rest
    raw.features.push(feat);
  }

  function featureProp(feat, k, v, line) {
    const type = feat.type;
    if (k === 'buildWhen') { feat.buildWhen = unquote(v.trim()); return; }   // 0.14 MW.227
    if (k === 'suppressed') { const b = v === '' ? true : boolWord(v); if (b === null) throw new Error(t('xch.script.suppressed')); if (b) feat.suppressed = true; else delete feat.suppressed; return; }
    if (k === 'bodies' && type === 'deform') {   // 0.16 MW.1625: the bodies of a wrap by name ("Extrude2 (3)" = that step's third body) or id
      feat.bodies = tokens(v).map((tk) => {
        if (byName.has(tk)) return ref(tk, line);
        if (/^f\d+(?::\d+)?(?:@f\d+#\d+)*$/.test(tk)) return tk;
        const m = /^(.*) \((\d+)\)$/.exec(tk);
        return m ? ref(m[1], line) + ':' + m[2] : ref(tk, line);
      });
      return;
    }
    if ((k === 'a' || k === 'b') && type === 'sheetloft') { feat[k] = ref(oneToken(v, 'sketch'), line); return; }   // MW.1431: the two profiles
    if (k === 'sketch' && ['extrude', 'revolve', 'hole', 'sweep', 'addonfeature', 'sheetbase', 'sheetcontour', 'sheetroll', 'sheetjog', 'sheetbend', 'sheetflatcut', 'sheetprojcut', 'rib', 'web'].includes(type)) { feat.sketch = ref(oneToken(v, 'sketch'), line); return; }   // the sheet types name their sketch too (0.14 MW.137)
    if (k === 'seeds' && ['lpattern', 'cpattern', 'mirror'].includes(type)) { feat.seeds = v.trim() === 'body' && type === 'mirror' ? 'body' : tokens(v).map((tk) => ref(tk, line)); if (!feat.seeds.length) throw new Error(t('xch.script.seeds')); return; }
    if ((k === 'dir' && type === 'lpattern') || (k === 'axis' && type === 'cpattern')) { feat[k] = readDir(v, line); return; }
    if (k === 'axis' && type === 'revolve') {
      const tk = tokens(v);
      if (tk.length === 1 && tk[0] === 'first') feat.axis = null;
      else if (tk.length === 1 && !['x', 'y', 'z'].includes(tk[0])) feat.axis = tk[0];
      else feat.axis = readDir(v, line);
      return;
    }
    if (k === 'plane' && type === 'mirror') { feat.plane = readPlane(v, line); return; }
    if (type === 'cellgrid' && k === 'sketch' && v.trim() !== 'none') { feat.sketch = ref(oneToken(v, 'sketch'), line); return; }   // 0.14 MW.144: a grid's outline is a sketch's name
    if ((k === 'edges' || k === 'faces') && /^where(\s|$)/.test(v) && ['fillet', 'chamfer', 'shell'].includes(type) && (k === 'edges') === (type !== 'shell')) {   // 0.14 MW.309: faces and edges picked by rule, found again at every rebuild
      const text = v.replace(/^where\s*/, '').trim();
      try { parseRule(text, k); } catch (e) { if (e instanceof RuleError) throw new Error(e.message); throw e; }
      const rk = k === 'edges' ? 'edgeRule' : 'faceRule';
      if (feat[rk] !== undefined) throw new Error(t('xch.script.rule_twice', { key: k }));
      feat[rk] = text;
      if (!Array.isArray(feat[k])) feat[k] = [];
      const seen = listed.get(feat) || new Set();
      listed.set(feat, seen); seen.add(k);
      return;
    }
    if ((k === 'edge' || k === 'face') && !(type === 'cellgrid' && k === 'edge') && !(type === 'hardware' && k === 'edge') && v !== 'none' && !v.startsWith('json')) {   // (a cell grid's "edge whole | clip" and a knob's "edge none | chamfer | round" are choices; 0.14 MW.525)   // "edge none" / "face json …": a design feature's own key
      const key = k + 's', seen = listed.get(feat) || new Set();
      listed.set(feat, seen);
      if (!seen.has(key)) { feat[key] = []; seen.add(key); }
      if (feat[key].length >= 2000) throw new Error(t(key === 'edges' ? 'xch.script.max_edges' : 'xch.script.max_faces'));
      feat[key].push(k === 'edge' ? readEdge(v) : readFace(v));
      return;
    }
    if (k === 'step-file' && type === 'import') {
      const path = unquote(v);
      if (!readFile) throw new Error(t('xch.script.needs_step', { file: clip(path) }));
      let txt;
      try { txt = readFile(path); } catch (e) { throw new Error(t('xch.script.cannot_read', { file: clip(path), why: e.message })); }
      feat.step = String(txt);
      if (!feat._file) feat.file = path.split(/[\\/]/).pop().slice(0, 200);
      return;
    }
    if (k === 'file' && type === 'import') { feat.file = unquote(v); feat._file = true; return; }
    if (type === 'combine' && COMBINE_WORDS.includes(k)) { combineOption(feat, k, v); return; }   // 0.16 MW.1188
    if (type === 'hardware' && k === 'places') {   // 0.16 MW.1576: board pegs, "places hppp…"; a wrong letter or length is tidied
      feat.places = unquote(v);
      const k2 = Number.isInteger(feat.columns) && feat.columns > 0 ? feat.places.length / feat.columns : 0;
      if (Number.isInteger(k2) && k2 >= 1 && k2 <= PEG_MAX_ROWS) {
        if (!(feat.rows > 1)) feat.rows = k2;   // no rows written: the letters say how many
        else if (feat.rows !== k2) feat.places = tidyPlaces(feat.places, Math.min(PEG_MAX_ROWS, Math.round(feat.rows)), feat.columns);   // a written `rows` wins
      }
      return;
    }
    if (type === 'hardware' && k === 'rows' && feat.kind === 'boardpegs' && literal(v.trim()) !== null) {   // the written places keep their columns
      const was = placesOf(feat), rows = Math.max(1, Math.min(PEG_MAX_ROWS, Math.round(literal(v.trim()))));
      if (feat.places !== undefined) feat.places = tidyPlaces(was.places, rows, was.columns);
      feat.rows = rows; return;
    }
    if (type === 'hardware' && k === 'strip' && boolWord(v) !== null) { feat[k] = boolWord(v); return; }   // 0.16: the wall peg's "strip yes | no" (a hinge's strip is a length)
    const spec = PARAM_FIELDS[type]?.[k];
    if (spec) { numberProp(feat, k, v, line, spec); return; }
    feat[k] = genericValue(v, k);
  }

  /** 0.16 MW.1188: a Combine's options by name: `tolerance auto | <mm>`, `merge-faces off | flat | all` (or the older yes | no), `tool-order all | one-at-a-time`. A wrong value is refused with what can be given. */
  function combineOption(feat, k, v) {
    if (k === 'keep-target') {   // MW.1779: yes | no (absent = no)
      const b = boolWord(v.trim() || 'yes');
      if (b === null) throw new Error(t('xch.script.combine_option', { key: k, got: clip(v.trim()), list: t('xch.script.combine_list.keep-target') }));
      if (b) feat.keepTarget = true; else delete feat.keepTarget;
      return;
    }
    if (k === 'targets') {   // MW.1779: the further target bodies, "targets a b c" (ids, as `tools` takes them)
      const w = v.trim(), list = w.startsWith('json') ? jsonValue(w) : w.split(/[\s,]+/).filter(Boolean).map((x) => (x.startsWith('"') ? unquote(x) : x));
      if (!Array.isArray(list) || !list.length) throw new Error(t('xch.script.needs_value', { key: k }));
      feat.targets = list;
      return;
    }
    if (k === 'shared-faces') {   // 0.16 MW.1468: full | surface | identical
      const w = v.trim();
      if (!['full', 'surface', 'identical'].includes(w)) throw new Error(t('xch.script.combine_option', { key: k, got: clip(w), list: t('xch.script.combine_list.shared-faces') }));
      if (w === 'full') delete feat.shared; else feat.shared = w;
      return;
    }
    const o = { ...(feat.opts && typeof feat.opts === 'object' ? feat.opts : {}) };
    const word = v.trim();
    const refuse = () => { throw new Error(t('xch.script.combine_option', { key: k, got: clip(word), list: t(k === 'merge-faces' ? 'xch.script.combine_list.merge-levels' : 'xch.script.combine_list.' + k, { max: COMBINE_TOL_MAX }) })); };
    if (k === 'tolerance') {
      if (word === 'auto') delete o.tol;
      else { const n = literal(word); if (n === null || !(n > 0) || n > COMBINE_TOL_MAX) refuse(); o.tol = n; }
    } else if (k === 'merge-faces') {
      // MW.1309: off | flat | all; the yes/no (true/false) of MW.1188 still read
      const b = boolWord(word);
      const level = b === true || word === 'all' ? true : word === 'flat' ? 'flat' : b === false || word === 'off' ? '' : null;
      if (level === null) refuse();
      if (level) o.merge = level; else delete o.merge;
    } else {
      if (word === 'one-at-a-time') o.each = true; else if (word === 'all') delete o.each; else refuse();
    }
    if (Object.keys(o).length) feat.opts = o; else delete feat.opts;
  }

  function numberProp(feat, k, v, line, spec) {
    let expr = v.trim(), linked = false;
    if (expr.startsWith('=')) { expr = expr.slice(1).trim(); linked = true; }
    if (!expr) throw new Error(t('xch.script.needs_value', { key: k }));
    const lit = linked ? null : literal(expr);
    if (lit !== null) { feat[k] = lit; return; }
    if (expr === 'none' && !linked) { feat[k] = null; return; }
    let val = calc(expr, k);
    if (spec.integer) val = Math.round(val);
    const vp = valueProblem({ ...spec, label: `${feat.name} ${spec.label}` }, val);
    if (vp) throw new Error(t('xch.script.expr_error', { expr, error: vp }));
    feat[k] = val;
    links.push({ target: feat.id + '.' + k, expr, line });
  }

  function readPlane(v, line) {
    const s = v.trim();
    if (s.startsWith('json ')) return jsonValue(s);
    const tk = tokens(s);
    if (tk.length === 1 && ['front', 'top', 'right'].includes(tk[0])) return { kind: 'base', name: tk[0] };
    if (tk[0] === 'face' && tk[1] === 'named' && tk.length === 3) return { kind: 'face', feature: P.nameFeatures(tk[2])[0] || '', face: 'named', name: tk[2] };
    if (tk[0] === 'face' && (tk[2] === 'start' || tk[2] === 'end') && tk.length === 3) return { kind: 'face', feature: ref(tk[1], line), face: tk[2] };
    if (tk[0] === 'face' && tk[2] === 'side' && tk.length === 4) return { kind: 'face', feature: ref(tk[1], line), face: 'side', entity: tk[3] };
    if (tk[0] === 'plane' && tk.length === 2) return { kind: 'ref', feature: ref(tk[1], line) };
    if (tk[0] === 'fixed') { const m = /^fixed\s+(.+?)\s+normal\s+(.+)$/.exec(s); if (m) return { kind: 'fixed', o: vec(m[1], 3), n: vec(m[2], 3) }; }
    throw new Error(t('xch.script.plane_form', { form: 'front, top, right, face <feature> start|end, face <feature> side <curve>, face named <face>, plane <plane feature>, fixed x, y, z normal x, y, z' }));
  }
  function readDir(v, line) {
    const s = v.trim();
    if (s.startsWith('json ')) return jsonValue(s);
    const tk = tokens(s);
    if (tk.length === 1 && ['x', 'y', 'z'].includes(tk[0])) return { kind: 'world', axis: tk[0] };
    if (tk[0] === 'line' && tk.length === 3) return { kind: 'line', sketch: ref(tk[1], line), entity: tk[2] };
    if (tk[0] === 'axis-of' && tk.length === 2) return { kind: 'axis', feature: ref(tk[1], line) };
    if (tk[0] === 'ref' && tk.length === 2) return { kind: 'ref', feature: ref(tk[1], line) };
    if (tk[0] === 'fixed') { const m = /^fixed\s+(.+?)\s+dir\s+(.+)$/.exec(s); if (m) return { kind: 'fixed', o: vec(m[1], 3), d: vec(m[2], 3) }; }
    throw new Error(t('xch.script.dir_form', { form: 'x, y, z, line <sketch> <line>, axis-of <revolve>, ref <axis or plane feature>, fixed x, y, z dir x, y, z' }));
  }
  function readEdge(v) {
    const [head, mods] = splitMods(v);
    const tk = tokens(head);
    if (tk.length !== 2) throw new Error(t('xch.script.edge_form', { form: 'edge <face> <face> [at x, y, z]' }));
    const e = { faces: [tk[0], tk[1]] };
    for (const m of mods) { const [mk, mv] = keyValue(m); if (mk === 'at') e.at = vec(mv, 3); else throw new Error(t('xch.script.not_edge_setting', { word: clip(mk) })); }
    return e;
  }
  function readFace(v) {
    const [head, mods] = splitMods(v);
    const tk = tokens(head);
    if (tk.length !== 1) throw new Error(t('xch.script.face_form', { form: 'face <face name> [at x, y, z]' }));
    const r = { name: tk[0] };
    for (const m of mods) { const [mk, mv] = keyValue(m); if (mk === 'at') r.at = vec(mv, 3); else throw new Error(t('xch.script.not_face_setting', { word: clip(mk) })); }
    return r;
  }
  function vec(s, n) {
    let parts = splitTopCommas(s);
    if (parts.length === 1) parts = s.trim().split(/\s+/);
    if (parts.length !== n || parts.some((x) => x === '')) throw new Error(t('xch.script.expected_numbers', { n }));
    return parts.map((x, i) => calc(x, t('xch.script.what.number', { n: i + 1 })));
  }

  // ---- sketch text and linked patterns (0.16 MW.1098)
  function sketchExtra(sk, id, n) {   // ids of texts and patterns live in the sketch's id space
    if (!/^[A-Za-z][A-Za-z0-9_:-]{0,40}$/.test(id) || id === 'O') throw new Error(t('xch.script.bad_geometry_name', { name: clip(id) }));
    if (sk.ids.has(id) || sk.extra?.has(id)) throw new Error(t('xch.script.geometry_twice', { name: id }));
    (sk.extra ||= new Set()).add(id);
  }
  function splitModsQ(s) {   // like splitMods, but a ";" inside a "quoted" word does not split
    const [head, inner] = (() => {
      let q = false;
      for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (q) { if (c === '\\') i++; else if (c === '"') q = false; continue; }
        if (c === '"') q = true;
        else if (c === '[') { if (!s.endsWith(']')) throw new Error(t('xch.script.mods_end')); return [s.slice(0, i), s.slice(i + 1, -1)]; }
      }
      return [s, ''];
    })();
    const mods = [];
    let cur = '', q = false;
    for (let i = 0; i < inner.length; i++) {
      const c = inner[i];
      if (q) { cur += c; if (c === '\\') cur += inner[++i] ?? ''; else if (c === '"') q = false; continue; }
      if (c === '"') { q = true; cur += c; } else if (c === ';') { if (cur.trim()) mods.push(cur.trim()); cur = ''; } else cur += c;
    }
    if (cur.trim()) mods.push(cur.trim());
    return [head.trim(), mods];
  }
  function readTextLine(sk, body, n) {
    const form = 'text <id> "<words>" <font> <size> <x>, <y> [angle <deg>; align center; bold; italic; …]';
    const [head, mods] = splitModsQ(body);
    const a = token(head), w = a && token(a.rest), f = w && token(w.rest);
    if (!a || !w || !w.quoted || !f) throw new Error(t('xch.script.text_form', { form }));
    const nums = tokens(f.rest);
    if (nums.length !== 3) throw new Error(t('xch.script.text_form', { form }));
    sketchExtra(sk, String(a.tok), n);
    const [size, x, y] = nums.map((v, i) => calc(v, t('xch.script.what.number', { n: i + 1 })));
    const rec = { id: String(a.tok), text: w.tok, font: f.tok, size, x, y, angle: 0, align: 'left' };
    if (!TX.FAMILIES.includes(rec.font)) throw new Error(t('xch.script.text_font', { word: clip(rec.font), list: TX.FAMILIES.join(', ') }));
    for (const m of mods) {
      const [mk, mv] = keyValue(m);
      if (mk === 'angle') rec.angle = calc(mv, mk);
      else if (mk === 'align') { if (!TX.ALIGNS.includes(mv)) throw new Error(t('xch.script.text_align', { list: TX.ALIGNS.join(', ') })); rec.align = mv; }
      else if ((mk === 'bold' || mk === 'italic' || mk === 'kern' || mk === 'tabular') && !mv) rec[mk] = true;
      else if (mk === 'tracking') rec.tracking = calc(mv, mk);
      else if (mk === 'family') rec.family = unquote(mv);
      else if (mk === 'path') rec.path = readTextPath(mv);   // 0.16 MW.1620
      else if (mk === 'color') { const c = readColor('#' + mv); if (!c) throw new Error(t('xch.script.text_color', { form: 'color d93a3a' })); rec.color = c; }   // 0.16 MW.1555 (without the #, which starts a comment)
      else if (mk === 'file') { const fa = token(mv), fb = fa && token(fa.rest); if (!fa || !fb || !fb.quoted || token(fb.rest)) throw new Error(t('xch.script.text_file', { form: 'file <id> "<file name>"' })); rec.file = fa.tok; rec.fileName = fb.tok; }
      else if (mk === 'stencil') { const k = tokens(mv).map((v) => calc(v, mk)); if (k.length < 3 || k.length > 4) throw new Error(t('xch.script.text_stencil', { form: 'stencil <width> <count> <angle> <height>' })); rec.stencil = { width: k[0], count: k[1], angle: k[2], ...(k[3] !== undefined ? { height: k[3] } : {}) }; }
      else throw new Error(t('xch.script.not_geometry_setting', { word: clip(m), kw: 'text' }));
    }
    const found = loopScan.get(n);
    if (found) {
      if (found.bad || found.id !== rec.id) throw new Error(t('model.sketch.text.bad_outlines'));
      rec.loops = found.stamp === ST.textStamp(rec) ? found.loops : [];
      if (rec.path && rec.loops.length && found.glyphs) {
        rec.glyphs = [];
        for (let i = 0; i + 3 < found.glyphs.length; i += 4) rec.glyphs.push(found.glyphs.slice(i, i + 4));
        if (found.glyphs.length % 4 || rec.glyphs.reduce((n, g) => n + g[2], 0) !== rec.loops.length) delete rec.glyphs;   // does not fit the outlines: the letters are set again
      }
    } else rec.loops = [];
    try { TX.readTexts({}, [rec], (id) => id); } catch (e) { throw new Error(e.message); }
    (sk.texts ||= []).push({ rec, line: n });
  }
  /** 0.16 MW.1620: `path <curves…> at start|middle|end side 1|-1 across above|center|below offset <mm> [upright] [fit]`. */
  function readTextPath(v) {
    const form = 'path <curve ids…> at start side 1 across above offset 0 [upright] [fit]';
    const words = tokens(v), at = words.indexOf('at');
    const p = { start: 'start', side: 1, across: 'above', offset: 0 };
    const bad = () => new Error(tw('xch.script.text_path', { form }));
    const ids = at < 0 ? words : words.slice(0, at);
    if (!ids.length) throw bad();
    Object.assign(p, ids.length === 1 ? { curve: ids[0] } : { curves: ids });
    for (let i = at < 0 ? words.length : at; i < words.length; i++) {
      const w = words[i];
      if (w === 'upright' || w === 'fit') p[w] = true;
      else {
        const x = words[++i];
        if (x === undefined) throw bad();
        if (w === 'at') p.start = x;
        else if (w === 'across') p.across = x;
        else if (w === 'side') p.side = calc(x, w);
        else if (w === 'offset') p.offset = calc(x, w);
        else throw bad();
      }
    }
    const clean = TX.readPath(p);
    if (!clean) throw bad();
    return clean;
  }
  function readPatternLine(sk, body, n) {
    const form = 'pattern <id> linear <count> <dx>, <dy> of <ids…> -> <copy ids> | <copy ids> …';
    const [head, mods] = splitModsQ(body);
    const arrow = head.indexOf('->');
    const left = tokens(arrow < 0 ? head : head.slice(0, arrow)), right = arrow < 0 ? [] : tokens(head.slice(arrow + 2));
    const of = left.indexOf('of');
    if (arrow < 0 || of < 0 || left.length < 4) throw new Error(t('xch.script.pattern_form', { form }));
    const id = left[0], kind = left[1], count = calc(left[2], t('xch.script.what.number', { n: 1 }));
    if (!/^n\d+$/.test(id)) throw new Error(t('xch.script.pattern_id'));
    sketchExtra(sk, id, n);
    const items = left.slice(of + 1), set = left.slice(3, of), val = (v, i) => calc(v, t('xch.script.what.number', { n: i + 1 }));
    const p = { id, kind, count, items };
    if (kind === 'linear') {
      p.step = [val(set[0], 0), val(set[1], 1)];
      if (set.length > 2) { if (set[2] !== 'grid' || set.length !== 6) throw new Error(t('xch.script.pattern_form', { form })); p.count2 = val(set[3], 2); p.step2 = [val(set[4], 3), val(set[5], 4)]; }
    } else if (kind === 'circular') {
      if (set.length === 2 && (set[0] === 'O' || sk.entities.some((e) => e.id === set[0] && e.type === 'point'))) { p.center = set[0]; p.angle = val(set[1], 0); }
      else if (set.length === 3) { p.center = [val(set[0], 0), val(set[1], 1)]; p.angle = val(set[2], 2); }
      else if (set.length === 2) { p.center = set[0]; p.angle = val(set[1], 0); }
      else throw new Error(t('xch.script.pattern_form', { form: 'pattern <id> circular <count> <center id or x, y> <angle> of <ids…> -> …' }));
    } else if (kind === 'curve') {
      if (set.length !== 1) throw new Error(t('xch.script.pattern_form', { form: 'pattern <id> curve <count> <path id> of <ids…> -> … [at <0..1>; rev; spacing <mm>; align]' }));
      p.path = set[0]; p.at = 0; p.rev = false; p.spacing = null; p.align = false;
      for (const m of mods) {
        const [mk, mv] = keyValue(m);
        if (mk === 'at') p.at = calc(mv, mk); else if (mk === 'rev' && !mv) p.rev = true; else if (mk === 'align' && !mv) p.align = true; else if (mk === 'spacing') p.spacing = calc(mv, mk);
        else throw new Error(t('xch.script.not_geometry_setting', { word: clip(m), kw: 'pattern' }));
      }
      mods.length = 0;
    } else throw new Error(t('xch.script.pattern_form', { form }));
    if (mods.length) throw new Error(t('xch.script.not_geometry_setting', { word: clip(mods[0]), kw: 'pattern' }));
    p.rows = [[]];
    for (const tok of right) { if (tok === '|') p.rows.push([]); else p.rows[p.rows.length - 1].push(tok === '-' ? null : tok); }
    const want = p.count * (p.count2 || 1) - 1;
    if (!Number.isInteger(p.count) || p.count < 2 || (p.count2 !== undefined && (!Number.isInteger(p.count2) || p.count2 < 2))) throw new Error(t('xch.script.pattern_count', { n: p.rows.length + 1 }));
    if (p.rows.length !== want) throw new Error(t('xch.script.pattern_count', { n: p.rows.length + 1 }));
    (sk.patterns ||= []).push({ p, line: n });
  }

  // ---- sketches
  function sketchProp(feat, pr) {
    const sk = (feat._sk ||= { entities: [], constraints: [], ids: new Set(['O']), lines: new Map() });
    const [head, mods] = splitMods(pr.body);
    let tk = token(head);
    let label = null;
    if (tk && !tk.quoted && tk.tok.endsWith(':') && tk.tok.length > 1) { label = tk.tok.slice(0, -1); tk = token(tk.rest); }
    if (!tk) throw new Error(t('xch.script.empty_sketch_line'));
    const kw = tk.tok, rest = tk.rest.trim();
    if (kw === 'on') { if (label || mods.length) throw new Error(t('xch.script.on_plane_only')); feat.plane = readPlane(rest, pr.n); return; }
    if (kw === 'seq') return;
    if (kw === 'text' || kw === 'pattern') { if (label) throw new Error(t('xch.script.geometry_label')); if (kw === 'text') readTextLine(sk, pr.body.slice(kw.length), pr.n); else readPatternLine(sk, pr.body.slice(kw.length), pr.n); return; }
    if (kw === 'place') { const n = rest.split(/\s+/).map(Number), pl = n.length === 4 ? cleanPlace({ u: n[0], v: n[1], w: n[2], turn: n[3] }) : null; if (!pl) throw new Error(t('xch.script.not_number', { text: rest.slice(0, 60) })); feat.place = pl; return; }   // MW.1584: the sketch moved and turned
    if (kw === 'color') { const c = readColor('#' + rest); if (c) feat.color = c; return; }   // 0.14 MW.162 (written without the #, which starts a comment)
    if (ENTITY_KW.has(kw)) {
      if (label) throw new Error(t('xch.script.geometry_label'));
      if (sk.entities.length >= 5000) throw new Error(t('xch.script.max_geometry'));
      const it = token(rest);
      if (!it) throw new Error(t('xch.script.needs_name', { kw, example: kw[0] + '1' }));
      const id = String(it.tok);
      if (!/^[A-Za-z][A-Za-z0-9_:-]{0,40}$/.test(id) || id === 'O') throw new Error(t('xch.script.bad_geometry_name', { name: clip(id) }));
      if (sk.ids.has(id)) throw new Error(t('xch.script.geometry_twice', { name: id }));
      const after = it.rest.trim();
      const e = { id, type: kw };
      const pt = (tok) => { if (!sk.entities.some((x) => x.id === tok && x.type === 'point') && tok !== 'O') throw new Error(t('xch.script.not_point', { name: tok })); return tok; };
      if (kw === 'point') { const [x, y] = vec(after, 2); e.x = x; e.y = y; }
      else if (kw === 'line') { const a = tokens(after); if (a.length !== 2) throw new Error(t('xch.script.line_form', { form: 'line <id> <point> <point>' })); e.p1 = pt(a[0]); e.p2 = pt(a[1]); }
      else if (kw === 'circle') { const a = token(after); if (!a || !a.rest.trim()) throw new Error(t('xch.script.circle_form', { form: 'circle <id> <center point> <radius>' })); e.c = pt(a.tok); e.r = calc(a.rest.trim(), t('xch.script.what.radius')); }
      else if (kw === 'arc') { const a = tokens(after); if (a.length !== 3) throw new Error(t('xch.script.arc_form', { form: 'arc <id> <center> <start> <end>' })); e.c = pt(a[0]); e.s = pt(a[1]); e.e = pt(a[2]); }
      else if (kw === 'ellipse' || kw === 'conic') {   // ORS4.20: ellipse <centre> <major end> <minor radius> · conic <p0> <apex> <p1> <rho>
        const bad = () => new Error(t(kw === 'ellipse' ? 'xch.script.ellipse_form' : 'xch.script.conic_form', { form: kw === 'ellipse' ? 'ellipse <id> <center> <major end> <minor radius> [arc <start> <end>]' : 'conic <id> <start> <apex> <end> <rho>' }));
        let rest2 = after;
        for (const key of kw === 'ellipse' ? ['c', 'm'] : ['p0', 'a', 'p1']) { const a = token(rest2); if (!a) throw bad(); e[key] = pt(a.tok); rest2 = a.rest.trim(); }
        if (!rest2) throw bad();
        e[kw === 'ellipse' ? 'r' : 'rho'] = calc(rest2, t('xch.script.what.radius'));
      }
      else {
        const a = tokens(after);
        if (a[0] !== 'fit' && a[0] !== 'control') throw new Error(t('xch.script.spline_form', { form: 'spline <id> fit|control <points…>' }));
        e.kind = a[0]; e.pts = a.slice(1).map(pt);
      }
      for (const m of mods) {
        const [mk, mv] = keyValue(m);
        if (mk === 'construction' && !mv) e.construction = true;
        else if (kw === 'spline' && mk === 'closed' && !mv) e.closed = true;
        else if (kw === 'spline' && mk === 'degree') e.deg = calc(mv, mk);   // ORS4.20
        else if (kw === 'spline' && mk === 'weights') e.w = splitTopCommas(mv).map((x) => calc(x, mk));
        else if (kw === 'ellipse' && mk === 'arc') { const a = tokens(mv); if (a.length !== 2) throw new Error(t('xch.script.ellipse_form', { form: 'arc <start> <end>' })); e.s = pt(a[0]); e.e = pt(a[1]); }
        else if (kw === 'spline' && (mk === 'a0' || mk === 'a1')) e[mk] = calc(mv, mk);
        else if (kw === 'spline' && mk === 'knots') e.knots = splitTopCommas(mv).flatMap((x) => x.split(/\s+/)).filter(Boolean).map((x, i) => calc(x, t('xch.script.what.knot', { n: i + 1 })));
        else throw new Error(t('xch.script.not_geometry_setting', { word: clip(m), kw }));
      }
      sk.entities.push(e); sk.ids.add(id); sk.lines.set(id, pr.n);
      return;
    }
    const def = S.CONSTRAINTS[kw];
    if (!def) throw new Error(t('xch.script.not_sketch_word', { word: clip(kw), list: Object.keys(S.CONSTRAINTS).join(', ') }));
    if (sk.constraints.length >= 10000) throw new Error(t('xch.script.max_relations'));
    let refPart = rest, valPart = null, linked = false;
    const eq = topEquals(rest);
    if (eq >= 0) { refPart = rest.slice(0, eq); valPart = rest.slice(eq + 1).trim(); linked = true; }
    const toks = tokens(refPart);
    const refs = [];
    while (toks.length && (sk.ids.has(toks[0]))) refs.push(toks.shift());
    if (!linked && toks.length) valPart = toks.join(' ');
    else if (toks.length) throw new Error(t('xch.script.not_geometry', { name: toks[0] }));
    const c = { type: kw, refs, _line: pr.n };
    if (label) { if (!/^[A-Za-z][A-Za-z0-9_:-]{0,40}$/.test(label) || sk.ids.has(label)) throw new Error(t('xch.script.bad_label', { label: clip(label) })); c.id = label; sk.ids.add(label); }
    if (valPart !== null) {
      if (!def.dim) throw new Error(t('xch.script.no_value', { label: def.label }));
      if (!valPart) throw new Error(t('xch.script.value_missing'));
      const lit = linked ? null : literal(valPart);
      if (lit !== null) c.value = lit;
      else if (!linked) throw new Error(t('xch.script.not_number', { text: clip(valPart) }));
      else { c.value = calc(valPart, def.label); c._link = valPart; }
      if (!(c.value >= 0) || (kw === 'angle' && c.value > 180) || ((kw === 'radius' || kw === 'diameter' || kw === 'arclength') && c.value <= 0)) throw new Error(t(kw === 'angle' ? 'xch.script.bad_angle' : 'xch.script.bad_size', { label: def.label, value: formatNumber(c.value) }));
    }
    for (const m of mods) {
      const [mk, mv] = keyValue(m);
      if (mk === 'side') { if (mv === 'none') c.sign = null; else if (mv === '1' || mv === '+1' || mv === '-1') c.sign = Number(mv); else throw new Error(t('xch.script.side')); }
      else if ((mk === 'ext' || mk === 'int') && !mv) c.kind = mk;
      else if (mk === 'kind' && mv === 'none') c.kind = null;
      else if (mk === 'label') c.off = vec(mv, 2);
      else if (mk === 'at') c.at = vec(mv, 2);
      else if (mk === 'ends' && def.dim) c.side = splitTopCommas(mv).map((x) => x.trim());   // MW.719: per item as written: center | near | far
      else if (mk === 'crossed' && !mv && def.dim) c.over = -1;
      else if (mk === 'value' && kw === 'fix') c.fixValue = splitTopCommas(mv).map((x, i) => calc(x, t('xch.script.what.value', { n: i + 1 })));
      else if (mk === 'of' && kw === 'offsetlink') c.of = mv;
      else if (mk === 'driven' && !mv && def.dim) c.driven = true;   // ORS4.20: a reference dimension
      else if (mk === 'along' && kw === 'coincident') c.u = calc(mv, mk);
      else if (def.dim && ['plus', 'minus', 'upper', 'lower'].includes(mk) && mv) (c.tol ||= {})[mk] = calc(mv, mk);   // MW.1169: a tolerance
      else if (def.dim && mk === 'decimals' && mv) c.dec = calc(mv, mk);
      else throw new Error(t(kw === 'fix' ? 'xch.script.not_setting_fix' : kw === 'offsetlink' ? 'xch.script.not_setting_offsetlink' : 'xch.script.not_setting_relation', { word: clip(m), label: def.label.toLowerCase() }));
    }
    sk.constraints.push(c);
  }

  function finishSketch(feat, headLine) {
    const sk = feat._sk || { entities: [], constraints: [], ids: new Set(['O']) };
    delete feat._sk;
    // ids for unlabelled relations: k<n> after the highest number any id uses
    let n = 0;
    for (const id of [...sk.ids, ...(sk.extra || [])]) { const m = /(\d+)$/.exec(id); if (m) n = Math.max(n, +m[1]); }
    const used = new Set([...sk.ids, ...(sk.extra || [])]);
    for (const c of sk.constraints) if (!c.id) { do { n++; } while (used.has('k' + n)); c.id = 'k' + n; used.add(c.id); }
    const geo = { seq: n + 1, entities: sk.entities.map((e) => ({ ...e })), constraints: [] };
    for (const c of sk.constraints) {
      const ln = c._line;
      const m = S.matchSig(geo, c.type, c.refs);
      if (!m && c.type === 'midpoint' && S.midpointRefused(geo, c.refs)) { fail(ln, t('model.sketch.midpoint_needs')); continue; }
      if (!m) { fail(ln, c.refs.length ? t('xch.script.not_apply', { label: S.CONSTRAINTS[c.type].label, refs: c.refs.join(', ') }) : t('xch.script.not_apply_nothing', { label: S.CONSTRAINTS[c.type].label })); continue; }
      const k = { id: c.id, type: c.type, refs: m.refs };
      if (c.side && S.isEdgeDim(c.type, m.sig)) {   // MW.719: the ends follow their items into the solver's order
        const side = m.refs.map((r) => (['circle', 'arc'].includes(S.byId(geo, r)?.type) ? c.side[c.refs.indexOf(r)] || 'center' : 'center'));
        if (!side.every((x) => S.SIDES.includes(x))) { fail(ln, t('model.sketch.edge_side')); continue; }
        if (side.some((x) => x !== 'center')) k.side = side;
      }
      const meas = S.measure(geo, c.type, m.refs, m.sig, { side: k.side });
      const over = c.value === undefined ? meas.over : c.over;
      if (over !== undefined) k.over = over;
      if (c.type === 'fix') k.value = c.fixValue ?? meas.value;
      else if (S.CONSTRAINTS[c.type].dim) k.value = c.value ?? meas.value;
      const sign = c.sign === null ? undefined : c.sign ?? meas.sign;
      if (sign !== undefined) k.sign = sign;
      const kind = c.kind === null ? undefined : c.kind ?? meas.kind;
      if (kind !== undefined) k.kind = kind;
      if (c.driven) k.driven = true;   // ORS4.20
      if (c.tol || c.dec !== undefined) {   // MW.1169
        const bad = tolFields({ ...c.tol, dec: c.dec }).error;
        if (bad) { fail(ln, t(bad)); continue; }
        Object.assign(k, sketchTol(c));
      }
      if (c.u !== undefined) k.u = c.u;
      if (c.at) k.at = c.at;
      if (c.off) k.off = c.off;
      if (c.type === 'offsetlink') { if (!c.of) { fail(ln, t('xch.script.offsetlink_of', { form: '[of <label>]' })); continue; } k.of = c.of; }
      if (c._link !== undefined) links.push({ target: feat.id + '.' + c.id, expr: c._link, line: ln });
      geo.constraints.push(k);
    }
    if (sk.texts?.length) {   // 0.16 MW.1098: texts and linked patterns go through the same checks as a file
      try { TX.readTexts({}, sk.texts.map((x) => x.rec), (id) => id); } catch (e) { fail(sk.texts[0].line, e.message); }
      geo.texts = sk.texts.map((x) => x.rec);
      for (const x of sk.texts) {   // 0.16 MW.1620: a path names curves of this sketch
        const gone = (x.rec.path?.curves || (x.rec.path ? [x.rec.path.curve] : [])).find((id) => !geo.entities.some((e) => e.id === id && e.type !== 'point'));
        if (gone !== undefined) fail(x.line, tw('xch.script.text_path_curve', { id: clip(gone) }));
      }
    }
    if (sk.patterns?.length) {
      const tmp = { entities: geo.entities, seq: geo.seq };
      LK.readPatterns(tmp, sk.patterns.map((x) => x.p));
      for (const x of sk.patterns) if (!tmp.patterns?.some((q) => q.id === x.p.id)) fail(x.line, t('xch.script.pattern_refused', { id: x.p.id }));
      if (tmp.patterns) geo.patterns = sk.patterns.map((x) => x.p).filter((p) => tmp.patterns.some((q) => q.id === p.id));
    }
    feat.sketch = geo;
  }

  if (errors.length) throw new ScriptError(errors);

  for (const f of raw.features) delete f._file;
  if (rollbackStmt) {
    const v = rollbackStmt.rest.trim();
    if (v && v !== 'end') {
      try { const id = ref(unquote(v), rollbackStmt.line); raw.rollback = raw.features.findIndex((f) => f.id === id); } catch (e) { fail(rollbackStmt.line, e.message); }
    }
  }
  liftEquations(raw.studies?.nurbs, links);   // 0.16 MW.1749: the equations of kept control point moves
  params.links = links.map(({ target, expr }) => ({ target, expr }));
  if (instances.length) raw.folders = instances.map((x, i) => ({ id: 'd' + (i + 1), name: x.label, first: x.ids[0], last: x.ids[x.ids.length - 1], open: false, use: { comp: x.use.comp, args: x.use.args, ...(x.use.at ? { at: x.use.at } : {}), ...(x.use.turned ? { turned: x.use.turned } : {}), ids: x.ids, vals: x.vals } }));
  if (defs.size && !_sub) raw.components = [...defs.values()].map((d) => ({ name: d.name, text: d.text }));
  if (params.vars.length || params.links.length || params.precise) raw.params = params;   // wlinks ride along (0.16 MW.1149)
  if (expects.length) raw.expects = expects;
  if (errors.length) throw new ScriptError(errors);

  // ---- check it like a file, then resolve the equations and solve the sketches
  let part;
  try { part = P.readPart(raw); } catch (e) {
    const fname = /^(.+?): /.exec(e.message)?.[1];
    const m = fname && metas.find((x) => x.f.name === fname);
    const linkHit = /drives "([^"]+)"/.exec(e.message);
    throw new ScriptError([{ line: m ? m.st.line : linkHit ? links.find((l) => l.target === linkHit[1])?.line : undefined, message: e.message }]);
  }
  const warnings = [];
  // 0.16 MW.1749: kept moves are refused when the reader could not take them or their stored numbers no longer give the surface
  for (const name of staleMoveSurfaces(part, raw.studies?.nurbs)) fail(surfaceLine, t('model.params_part.kept_script', { name }));
  if (errors.length) throw new ScriptError(errors);
  const ap = applyPartParams(part);
  for (const er of ap.errors) {
    const ln = paramLine.get(er.where) ?? links.find((l) => l.target === er.where)?.line ?? metas.find((x) => x.f.name === er.where)?.st.line;
    errors.push({ line: ln, message: t('xch.script.named_error', { name: partAdapter.targets(part).get(er.where)?.label || er.where, error: er.message }) });
  }
  if (errors.length) throw new ScriptError(errors);
  for (const f of part.features) {
    if (f.type !== 'sketch') continue;
    const r = solveSketch(f.sketch);
    const ln = sketchLines.get(f.id);
    if (!r.ok) warnings.push({ line: ln, message: t('xch.script.unsolvable', { name: f.name, list: describeIds(f.sketch, [...r.conflicts, ...r.redundant]) }) });
    else if (r.status === 'over') warnings.push({ line: ln, message: t('xch.script.over_defined', { name: f.name, list: describeIds(f.sketch, [...r.conflicts, ...r.redundant]) }) });
  }
  return { part, warnings };
}

const describeIds = (sk, ids) => [...new Set(ids)].map((id) => { const c = sk.constraints.find((k) => k.id === id); return c ? S.describe(c, (v) => formatNumber(v)) + ` (${c.refs.join(' ')})` : id; }).join(', ') || t('xch.script.its_relations');

function noProps(st, fail) { for (const pr of st.props) fail(pr.n, t('xch.script.no_settings', { kw: st.kw })); }
function keyValue(s) { const m = /^(\S+)\s*(.*)$/.exec(s.trim()); return m ? [m[1], m[2].trim()] : ['', '']; }
function oneToken(v, what) { const tk = tokens(v); if (tk.length !== 1) throw new Error(t('xch.script.one_name', { key: what })); return tk[0]; }
function unquote(v) { const s = v.trim(); if (s.startsWith('"')) { const tk = token(s); if (tk.rest.trim()) throw new Error(t('xch.script.after_quote')); return tk.tok; } return s; }
function boolWord(v) { return v === 'yes' || v === 'true' ? true : v === 'no' || v === 'false' ? false : null; }
function topEquals(s) { let q = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '\\') i++; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '=' && s[i + 1] !== '=' && s[i - 1] !== '=' && s[i - 1] !== '<' && s[i - 1] !== '>' && s[i - 1] !== '!') return i; } return -1; }
function jsonValue(s) {
  const v = s.trim();
  if (!v.startsWith('json')) throw new Error(t('xch.script.json_form'));
  try { return JSON.parse(v.slice(4).trim()); } catch (e) { throw new Error(t('xch.script.json_bad', { why: String(e.message).slice(0, 120) })); }
}
function genericValue(v, k) {
  if (v === '') return true;
  const b = boolWord(v);
  if (b !== null) return b;
  if (v === 'none' || v === 'null') return null;
  if (v.startsWith('json ') || v === 'json') return jsonValue(v);
  if (v.startsWith('"')) return unquote(v);
  if (v.startsWith('=')) throw new Error(t('xch.script.no_equation', { key: k }));
  const lit = literal(v);
  if (lit !== null) return lit;
  if (WORD_RE.test(v)) return v;
  throw new Error(t('xch.script.bad_value', { key: k }));
}
const clip = (s) => String(s).slice(0, 40);

// ================================================================= writing

/**
 * Write any part as a script. → { text, files: [{ name, text }] } — files are the STEP texts of imported solids,
 * written beside the script and named by "step-file" (with { inlineStep: true } the STEP goes inside the script).
 * { exact: true } writes every number with all its digits (default: 12 significant digits).
 */
export function partToScript(part, { exact = false, inlineStep = false, comment = true, only = null, leanOn = null, paramsOnly = null, notes = null, chain = false } = {}) {
  if (chain) return partToChain(part, { exact });   // 0.16 MW.935
  // 0.14 MW.402 (Record steps, script-record.js): { only: Set of feature ids } writes just those features in history order (no expectations,
  // rollback or part-level tables); { leanOn: Set } adds one "needs:" comment per feature from before; { paramsOnly: Set of names } limits
  // the parameters written; { notes: [text] } adds comment lines at the top. All absent → the whole part, as always.
  const num = (v) => (exact ? String(Object.is(v, -0) ? 0 : v) : formatNumber(v));
  // positions (sketch points, picked points) carry the solver's residue (30.0000000000558): written to 9 decimals of
  // a millimetre, which the reader solves back onto the relations
  const pos = (v) => (exact ? num(v) : formatNumber(Math.abs(v) < 1e12 ? Number(v.toFixed(9)) : v));
  const vecS = (a) => a.map(pos).join(', ');
  const out = [];
  const files = [];
  const links = new Map((part.params?.links || []).map((l) => [l.target, l.expr]));
  const nameCount = new Map();
  for (const f of part.features) nameCount.set(f.name, (nameCount.get(f.name) || 0) + 1);
  const ids = new Set(part.features.map((f) => f.id));
  const tok = (s) => (BARE.test(s) && !RESERVED_WORDS.has(s) ? s : JSON.stringify(s));
  const fref = (id) => {
    const f = part.features.find((g) => g.id === id);
    if (!f) return id;
    return nameCount.get(f.name) === 1 && !(ids.has(f.name) && f.name !== id) && !['body', 'end', 'first', 'named'].includes(f.name) ? tok(f.name) : id;
  };
  const strVal = (s) => (WORD_RE.test(s) && !RESERVED_WORDS.has(s) && literal(s) === null && !/^[=-]/.test(s) ? s : JSON.stringify(s));
  const generic = (v) => {
    if (v === true) return 'yes';
    if (v === false) return 'no';
    if (v === null) return 'none';
    if (typeof v === 'number') return num(v);
    if (typeof v === 'string') return strVal(v);
    return 'json ' + JSON.stringify(v);
  };
  const planeS = (p) => {
    if (!p || typeof p !== 'object') return 'json ' + JSON.stringify(p);
    const keys = Object.keys(p).sort().join(',');
    if (p.kind === 'base' && keys === 'kind,name') return p.name;
    if (p.kind === 'face' && (p.face === 'start' || p.face === 'end') && keys === 'face,feature,kind') return `face ${fref(p.feature)} ${p.face}`;   // i18n-ignore: pcscript file text
    if (p.kind === 'face' && p.face === 'side' && keys === 'entity,face,feature,kind' && /^[A-Za-z][A-Za-z0-9_:-]*$/.test(p.entity)) return `face ${fref(p.feature)} side ${p.entity}`;   // i18n-ignore: pcscript file text
    if (p.kind === 'face' && p.face === 'named' && keys === 'face,feature,kind,name' && /^\S+$/.test(p.name)) return `face named ${p.name}`;   // i18n-ignore: pcscript file text
    if (p.kind === 'ref' && keys === 'feature,kind') return `plane ${fref(p.feature)}`;   // i18n-ignore: pcscript file text
    if (p.kind === 'fixed' && keys === 'kind,n,o') return `fixed ${vecS(p.o)} normal ${vecS(p.n)}`;   // i18n-ignore: pcscript file text
    return 'json ' + JSON.stringify(p);
  };
  const dirS = (d) => {
    if (!d || typeof d !== 'object') return 'json ' + JSON.stringify(d);
    const keys = Object.keys(d).sort().join(',');
    if (d.kind === 'world' && keys === 'axis,kind') return d.axis;
    if (d.kind === 'line' && keys === 'entity,kind,sketch' && /^[A-Za-z][A-Za-z0-9_:-]*$/.test(d.entity)) return `line ${fref(d.sketch)} ${d.entity}`;   // i18n-ignore: pcscript file text
    if (d.kind === 'axis' && keys === 'feature,kind') return `axis-of ${fref(d.feature)}`;
    if (d.kind === 'ref' && keys === 'feature,kind') return `ref ${fref(d.feature)}`;   // i18n-ignore: pcscript file text
    if (d.kind === 'fixed' && keys === 'd,kind,o') return `fixed ${vecS(d.o)} dir ${vecS(d.d)}`;   // i18n-ignore: pcscript file text
    return 'json ' + JSON.stringify(d);
  };
  const isEdgeRef = (e) => e && Array.isArray(e.faces) && e.faces.length === 2 && e.faces.every((n) => typeof n === 'string' && /^\S+$/.test(n) && !n.includes('[') && !n.includes('"')) && Object.keys(e).every((k) => k === 'faces' || (k === 'at' && Array.isArray(e.at) && e.at.length === 3));
  const isFaceRef = (r) => r && typeof r.name === 'string' && /^\S+$/.test(r.name) && !r.name.includes('[') && !r.name.includes('"') && Object.keys(r).every((k) => k === 'name' || (k === 'at' && Array.isArray(r.at) && r.at.length === 3));

  if (comment) out.push(`# ${part.name} — a PartCraft script. A line at the left edge starts a statement; indented lines are its settings.`);
  for (const n of notes || []) out.push(`# ${String(n).replace(/[\r\n]+/g, ' ')}`);
  out.push(`pcscript ${SCRIPT_VERSION}`);   // i18n-ignore: pcscript file text
  if (part.kernel && !only) out.push(`kernel ${part.kernel}`);   // i18n-ignore: pcscript file text
  out.push(`part ${JSON.stringify(part.name)}`, `  resolution ${part.resolution}`);   // i18n-ignore: pcscript file text
  if (part.printClearance !== undefined) out.push(`  print-clearance ${part.printClearance}`);   // i18n-ignore: pcscript file text
  if (part.params?.precise) out.push('  #@precise');   // i18n-ignore: pcscript file text
  if (part.nozzle) out.push(`  #@nozzle ${part.nozzle}`);   // i18n-ignore: pcscript file text
  const vars = (part.params ? flatParams(part.params).vars : []).filter((v) => !paramsOnly || paramsOnly.has(v.name));   // 0.14 MW.227: a shared file's names are written as parameters
  if (vars.length) {
    out.push('');
    for (const v of vars) {
      out.push(`param ${v.name} = ${v.expr}`);
      if (isText(v)) out.push(`  #@word ${v.name} ${JSON.stringify({ kind: v.kind, text: v.text, ...(v.choices ? { choices: v.choices } : {}) })}`);   // i18n-ignore: pcscript file text
      if (v.note) out.push(`  note ${/[#"\\]|^\s|\s$/.test(v.note) ? JSON.stringify(v.note) : v.note}`);   // i18n-ignore: pcscript file text
      if (v.from) out.push(`  #@source ${v.name} ${v.from.kind}${v.from.how ? ' ' + JSON.stringify(v.from.how) : ''}`);   // i18n-ignore: pcscript file text
      if (v.from && (v.from.link || v.from.page || v.from.quote)) out.push(`  #@sourceref ${v.name} ${JSON.stringify({ ...(v.from.link ? { link: v.from.link } : {}), ...(v.from.page ? { page: v.from.page } : {}), ...(v.from.quote ? { quote: v.from.quote } : {}) })}`);   // i18n-ignore: pcscript file text
      if (v.slider) out.push(`  #@slider ${v.name} ${JSON.stringify(v.slider)}`);   // i18n-ignore: pcscript file text
      if (v.scale === false) out.push(`  #@keeps ${v.name}`);   // i18n-ignore: pcscript file text
    }
    for (const l of part.params?.wlinks || []) if (vars.some((v) => v.name === l.name)) out.push(`  #@textlink ${l.target} ${l.name}`);   // i18n-ignore: pcscript file text
  }
  // 0.16 MW.933: the components, then one `use` line for each instance whose steps are still what its definition makes
  const useAt = new Map(), inUse = new Set(), edited = new Set();
  if (!only && (part.components || []).length) {
    for (const c of part.components) out.push('', c.text);
    const taken = new Set();
    for (const fo of SC.instanceFolders(part)) {
      if (!SC.isFaithful(part, fo, componentIo)) { edited.add(fo.use.ids[0]); continue; }
      useAt.set(fo.use.ids[0], { fo, auto: SC.autoName(fo.use.comp, taken) });
      taken.add(fo.name);
      for (const id of fo.use.ids) inUse.add(id);
    }
  }
  let maxN = 0;
  if (leanOn && leanOn.size) { out.push(''); for (const f of part.features) if (leanOn.has(f.id)) out.push(`# ${t('xch.script.needs', { name: f.name })}`); }
  for (const f of part.features) {
    if (only && !only.has(f.id)) continue;
    const u = useAt.get(f.id);
    if (u) {
      out.push('', SC.useLine(u.fo, u.auto));
      if (f.id !== 'f' + (maxN + 1)) out.push(`  id ${f.id}`);   // i18n-ignore: pcscript file text
      maxN = Math.max(maxN, ...u.fo.use.ids.map((id) => +id.slice(1)));
    }
    if (inUse.has(f.id)) continue;
    if (edited.has(f.id)) out.push('', '# The next steps were changed by hand, so they are written out in full.');   // i18n-ignore: pcscript file text
    out.push('');
    out.push(`${f.type} ${tok(f.name)}`);
    const want = 'f' + (maxN + 1);
    if (f.id !== want) out.push(`  id ${f.id}`);   // i18n-ignore: pcscript file text
    maxN = Math.max(maxN, +f.id.slice(1));
    if (f.suppressed) out.push('  suppressed');
    if (f.buildWhen) out.push(`  buildWhen ${JSON.stringify(f.buildWhen)}`);   // i18n-ignore: pcscript file text
    if (f.type === 'sketch') { writeSketch(f); continue; }
    const tabled = f.type === 'hole' ? screwValues(f) || {} : {};   // 0.14 MW.159: the table's own sizes are not written
    for (const [k, v] of Object.entries(f)) {
      if (['id', 'type', 'name', 'suppressed', 'buildWhen', 'codeNote'].includes(k)) continue;   // codeNote: the Code view's kept comments (0.16 MW.936)
      const key = f.id + '.' + k;
      if (k in tabled && !isTyped(f, k) && !links.has(key)) continue;
      if (links.has(key)) { out.push(`  ${k} = ${links.get(key)}`); continue; }
      if (k === 'sketch' && typeof v === 'string') { out.push(`  sketch ${fref(v)}`); continue; }   // i18n-ignore: pcscript file text
      if (f.type === 'combine' && k === 'keepTarget') { if (v) out.push('  keep-target yes'); continue; }   // i18n-ignore: pcscript file text (MW.1779)
      if (f.type === 'combine' && k === 'targets' && Array.isArray(v) && v.length && v.every((x) => /^[A-Za-z0-9_:@#]+$/.test(x))) { out.push(`  targets ${v.join(' ')}`); continue; }   // i18n-ignore: pcscript file text
      if (k === 'bodies' && f.type === 'deform' && Array.isArray(v) && v.length) {   // 0.16 MW.1625
        out.push(`  bodies ${v.map((id) => { const m = /^(f\d+)(?::(\d+))?$/.exec(id), g = m && part.features.find((x) => x.id === m[1]); return g && nameCount.get(g.name) === 1 ? tok(m[2] ? `${g.name} (${m[2]})` : g.name) : id; }).join(', ')}`);   // i18n-ignore: pcscript file text
        continue;
      }
      if (k === 'seeds' && Array.isArray(v) && !v.length && Array.isArray(f.faces)) continue;   // 0.16 MW.1329: a pattern of picked faces has no seeds
      if (k === 'seeds' && ['lpattern', 'cpattern', 'mirror'].includes(f.type)) { out.push(`  seeds ${v === 'body' ? 'body' : Array.isArray(v) && v.length ? v.map(fref).join(', ') : generic(v)}`); continue; }   // i18n-ignore: pcscript file text
      if ((k === 'dir' && f.type === 'lpattern') || (k === 'axis' && f.type === 'cpattern')) { out.push(`  ${k} ${dirS(v)}`); continue; }
      if (k === 'axis' && f.type === 'revolve') { out.push(`  axis ${v === null ? 'first' : typeof v === 'string' && /^[A-Za-z][A-Za-z0-9_:-]*$/.test(v) && !['x', 'y', 'z', 'first'].includes(v) ? v : dirS(v)}`); continue; }   // i18n-ignore: pcscript file text
      if (k === 'plane' && f.type === 'mirror') { out.push(`  plane ${planeS(v)}`); continue; }   // i18n-ignore: pcscript file text
      if ((k === 'edges' || k === 'faces') && typeof f[k === 'edges' ? 'edgeRule' : 'faceRule'] === 'string' && Array.isArray(v) && v.every(k === 'edges' ? isEdgeRef : isFaceRef)) {   // 0.14 MW.309: a rule, written as typed
        for (const e of v) out.push(k === 'edges' ? `  edge ${e.faces[0]} ${e.faces[1]}${e.at ? ` [at ${vecS(e.at)}]` : ''}` : `  face ${e.name}${e.at ? ` [at ${vecS(e.at)}]` : ''}`);   // i18n-ignore: pcscript file text
        out.push(`  ${k} where ${f[k === 'edges' ? 'edgeRule' : 'faceRule']}`);   // i18n-ignore: pcscript file text
        continue;
      }
      if ((k === 'edgeRule' || k === 'faceRule') && typeof v === 'string') continue;   // (written with its list above)
      if (k === 'edges' && Array.isArray(v) && v.length && v.every(isEdgeRef)) { for (const e of v) out.push(`  edge ${e.faces[0]} ${e.faces[1]}${e.at ? ` [at ${vecS(e.at)}]` : ''}`); continue; }   // i18n-ignore: pcscript file text
      if (k === 'faces' && Array.isArray(v) && v.length && v.every(isFaceRef)) { for (const r of v) out.push(`  face ${r.name}${r.at ? ` [at ${vecS(r.at)}]` : ''}`); continue; }   // i18n-ignore: pcscript file text
      if (f.type === 'import' && k === 'step') {
        if (inlineStep) { out.push(`  step ${JSON.stringify(v)}`); continue; }   // i18n-ignore: pcscript file text
        const base = (f.file || f.name).replace(/\.(step|stp)$/i, '').replace(/[^A-Za-z0-9 _.-]+/g, '_').slice(0, 80) || f.id;
        let name = base + '.step', i = 2;
        while (files.some((x) => x.name === name)) name = `${base} (${i++}).step`;   // i18n-ignore: pcscript file text
        files.push({ name, text: v });
        out.push(`  step-file ${JSON.stringify(name)}`);
        continue;
      }
      if (f.type === 'import' && k === 'file') { out.push(`  file ${JSON.stringify(v)}`); continue; }   // i18n-ignore: pcscript file text
      if (typeof v === 'boolean' && PARAM_FIELDS[f.type]?.[k] === undefined && ['reverse', 'through', 'outward'].includes(k)) { if (v) out.push(`  ${k}`); continue; }
      out.push(`  ${k} ${generic(v)}`);
    }
  }
  if (only) return { text: out.join('\n') + '\n', files };   // Record steps: the steps alone
  const expDefault = (part.expects || []).every((e, i) => e.id === 'e' + (i + 1));   // ids are written only when they are not e1, e2 … (then for every one)
  for (const e of part.expects || []) {   // 0.13 MW.52
    const side = (x, ex) => (ex !== undefined ? ex : num(x));
    const a = side(e.value, e.expr);
    const rhs = e.op === 'between' ? `${a}, ${side(e.value2, e.expr2)}` : a;
    out.push('', `expect ${e.kind} ${e.op} ${rhs}${e.op === '=' && e.tol !== undefined ? ' within ' + num(e.tol) : ''}`);   // i18n-ignore: pcscript file text
    if (!expDefault) out.push(`  id ${e.id}`);   // i18n-ignore: pcscript file text
    if (e.note) out.push(`  note ${/[#"\\]|^\s|\s$/.test(e.note) ? JSON.stringify(e.note) : e.note}`);   // i18n-ignore: pcscript file text
  }
  if (part.rollback !== null && part.rollback !== undefined && part.rollback < part.features.length) {
    out.push('', `rollback ${fref(part.features[part.rollback].id)}`);   // i18n-ignore: pcscript file text
  }
  if (part.material) out.push('', 'material json ' + JSON.stringify(part.material));   // i18n-ignore: pcscript file text
  if (part.props) out.push('', 'props json ' + JSON.stringify(part.props));   // i18n-ignore: pcscript file text
  if (part.configs && part.configs.rows && part.configs.rows.length) out.push('', 'configs json ' + JSON.stringify(part.configs));   // i18n-ignore: pcscript file text
  if (part.rules && part.rules.length) out.push('', 'rules json ' + JSON.stringify(part.rules));   // i18n-ignore: pcscript file text
  if (part.drawing) out.push('', 'drawing json ' + JSON.stringify(part.drawing));   // i18n-ignore: pcscript file text
  if (part.studies) for (const [k, v] of Object.entries(part.studies)) out.push('', `study ${k} json ` + JSON.stringify(k === 'nurbs' ? withEquations(v, links) : v));   // i18n-ignore: pcscript file text
  return { text: out.join('\n') + '\n', files };

  function writeSketch(f) {
    out.push(`  on ${planeS(f.plane)}`);   // i18n-ignore: pcscript file text
    if (f.color) out.push(`  color ${f.color.slice(1)}`);   // i18n-ignore: pcscript file text
    if (f.place) out.push(`  place ${f.place.u} ${f.place.v} ${f.place.w} ${f.place.turn}`);   // i18n-ignore: pcscript file text
    const sk = f.sketch;
    // sides and fix values are compared with what the reader will measure: the geometry as written
    const skW = JSON.parse(JSON.stringify(sk));
    for (const e of skW.entities) { if (e.type === 'point') { e.x = Number(pos(e.x)); e.y = Number(pos(e.y)); } if (e.type === 'circle') e.r = Number(pos(e.r)); }
    const labelled = new Set(sk.constraints.filter((c) => c.type === 'offsetlink').map((c) => c.of));
    for (const e of sk.entities) {
      const mods = [];
      if (e.construction) mods.push('construction');
      let body;
      if (e.type === 'point') body = `point ${e.id} ${pos(e.x)}, ${pos(e.y)}`;   // i18n-ignore: pcscript file text
      else if (e.type === 'line') body = `line ${e.id} ${e.p1} ${e.p2}`;   // i18n-ignore: pcscript file text
      else if (e.type === 'circle') body = `circle ${e.id} ${e.c} ${pos(e.r)}`;   // i18n-ignore: pcscript file text
      else if (e.type === 'arc') body = `arc ${e.id} ${e.c} ${e.s} ${e.e}`;   // i18n-ignore: pcscript file text
      else if (e.type === 'spline') {
        body = `spline ${e.id} ${e.kind} ${e.pts.join(' ')}`;   // i18n-ignore: pcscript file text
        if (e.closed) mods.unshift('closed');
        for (const k of ['a0', 'a1']) if (Number.isFinite(e[k])) mods.push(`${k} ${num(e[k])}`);
        if (e.knots) mods.push(`knots ${e.knots.map(num).join(', ')}`);   // i18n-ignore: pcscript file text
        if (e.deg !== undefined) mods.push(`degree ${e.deg}`);   // i18n-ignore: pcscript file text
        if (e.w) mods.push(`weights ${e.w.map(num).join(', ')}`);   // i18n-ignore: pcscript file text
      } else if (e.type === 'ellipse') { body = `ellipse ${e.id} ${e.c} ${e.m} ${pos(e.r)}`; if (e.s) mods.push(`arc ${e.s} ${e.e}`); }   // i18n-ignore: pcscript file text
      else if (e.type === 'conic') body = `conic ${e.id} ${e.p0} ${e.a} ${e.p1} ${num(e.rho)}`;   // i18n-ignore: pcscript file text
      else body = `# unknown geometry ${e.type}`;
      out.push(`  ${body}${mods.length ? ` [${mods.join('; ')}]` : ''}`);
    }
    for (const r of sk.texts || []) {   // 0.16 MW.1098: a text is a line, its outlines data lines after it (script-text.js)
      const m = [];
      if (r.angle) m.push(`angle ${num(r.angle)}`);   // i18n-ignore: pcscript file text
      if (r.align !== 'left') m.push(`align ${r.align}`);   // i18n-ignore: pcscript file text
      if (r.bold) m.push('bold');
      if (r.italic) m.push('italic');
      if (r.family) m.push(`family ${JSON.stringify(r.family)}`);   // i18n-ignore: pcscript file text
      if (r.file) m.push(`file ${r.file} ${JSON.stringify(r.fileName)}`);   // i18n-ignore: pcscript file text
      if (r.kern) m.push('kern');
      if (r.tracking) m.push(`tracking ${num(r.tracking)}`);   // i18n-ignore: pcscript file text
      if (r.tabular) m.push('tabular');
      if (r.path) m.push(`path ${(r.path.curves || [r.path.curve]).join(' ')} at ${r.path.start} side ${r.path.side} across ${r.path.across} offset ${num(r.path.offset)}${r.path.upright ? ' upright' : ''}${r.path.fit ? ' fit' : ''}`);   // i18n-ignore: pcscript file text
      if (r.color) m.push(`color ${r.color.slice(1)}`);   // i18n-ignore: pcscript file text
      if (r.stencil) m.push(`stencil ${[r.stencil.width, r.stencil.count, r.stencil.angle, ...(r.stencil.height !== undefined ? [r.stencil.height] : [])].map(num).join(' ')}`);   // i18n-ignore: pcscript file text
      out.push(`  text ${r.id} ${JSON.stringify(r.text)} ${r.font} ${pos(r.size)} ${pos(r.x)}, ${pos(r.y)}${m.length ? ` [${m.join('; ')}]` : ''}`);   // i18n-ignore: pcscript file text
      out.push(...ST.loopLines(r));
    }
    for (const p of sk.patterns || []) {
      const rows = p.rows.map((row) => row.map((id) => id ?? '-').join(' ')).join(' | ');
      let set, tail = '';
      if (p.kind === 'linear') set = `${num(p.step[0])}, ${num(p.step[1])}${p.count2 !== undefined ? ` grid ${p.count2} ${num(p.step2[0])}, ${num(p.step2[1])}` : ''}`;
      else if (p.kind === 'circular') set = `${Array.isArray(p.center) ? `${pos(p.center[0])}, ${pos(p.center[1])}` : p.center} ${num(p.angle)}`;
      else { set = p.path; tail = ` [at ${num(p.at)}${p.rev ? '; rev' : ''}${p.spacing !== null && p.spacing !== undefined ? `; spacing ${num(p.spacing)}` : ''}${p.align ? '; align' : ''}]`; }
      out.push(`  pattern ${p.id} ${p.kind} ${p.count} ${set} of ${p.items.join(' ')} -> ${rows}${tail}`);   // i18n-ignore: pcscript file text
    }
    for (const c of sk.constraints) {
      const def = S.CONSTRAINTS[c.type];
      let body = `${labelled.has(c.id) ? c.id + ': ' : ''}${c.type} ${c.refs.join(' ')}`;
      const key = f.id + '.' + c.id;
      if (def?.dim) body += links.has(key) ? ` = ${links.get(key)}` : ` ${num(c.value)}`;
      const mods = [];
      let meas = {};
      try { meas = S.measure(skW, c.type, c.refs, undefined, { side: c.side }); } catch { /* unknown: everything is written */ }
      if (c.sign !== meas.sign) mods.push(c.sign === undefined ? 'side none' : `side ${c.sign}`);   // i18n-ignore: pcscript file text
      if (c.kind !== meas.kind) mods.push(c.kind === undefined ? 'kind none' : c.kind);   // i18n-ignore: pcscript file text
      if (c.type === 'fix' && Array.isArray(c.value) && !(Array.isArray(meas.value) && meas.value.length === c.value.length && meas.value.every((x, i) => Math.abs(x - c.value[i]) <= 1e-9 * Math.max(1, Math.abs(x))))) mods.push(`value ${c.value.map(pos).join(', ')}`);   // i18n-ignore: pcscript file text
      if (c.at) mods.push(`at ${vecS(c.at)}`);   // i18n-ignore: pcscript file text
      if (c.off) mods.push(`label ${vecS(c.off)}`);   // i18n-ignore: pcscript file text
      if (c.type === 'offsetlink') mods.push(`of ${c.of}`);   // i18n-ignore: pcscript file text
      if (c.driven) mods.push('driven');   // i18n-ignore: pcscript file text
      for (const k of ['plus', 'minus', 'upper', 'lower']) if (c.tol?.[k] !== undefined) mods.push(`${k} ${num(c.tol[k])}`);   // i18n-ignore: pcscript file text (MW.1169)
      if (c.dec !== undefined) mods.push(`decimals ${c.dec}`);   // i18n-ignore: pcscript file text (MW.1169)
      if (c.side) mods.push(`ends ${c.side.join(', ')}`);   // i18n-ignore: pcscript file text (MW.719)
      if (c.over === -1) mods.push('crossed');   // i18n-ignore: pcscript file text (MW.719)
      if (c.u !== undefined) mods.push(`along ${num(c.u)}`);   // i18n-ignore: pcscript file text
      out.push(`  ${body}${mods.length ? ` [${mods.join('; ')}]` : ''}`);
    }
  }
}

// ================================================================= the one-line chain (0.16 MW.935)

/**
 * A part as a chain, with its name and parameters on lines of their own above it when it has them. The text is read back
 * and compared: a part that keeps anything a chain cannot say throws ScriptError instead of losing it. Ids are counted
 * again from f1.
 */
function partToChain(part, { exact = false } = {}) {
  const num = (v) => (exact ? String(Object.is(v, -0) ? 0 : v) : formatNumber(v));
  const made = CH.writeChain(part, { num });
  if (made.why) throw new ScriptError([{ message: made.why }]);
  const out = [];
  const settings = [...(part.resolution !== 64 ? [`  resolution ${part.resolution}`] : []), ...(part.printClearance !== undefined ? [`  print-clearance ${part.printClearance}`] : [])];   // i18n-ignore: pcscript file text
  if (part.name !== 'Part1' || settings.length) out.push(`part ${JSON.stringify(part.name)}`, ...settings);   // i18n-ignore: pcscript file text
  if (part.kernel) out.push(`kernel ${part.kernel}`);   // i18n-ignore: pcscript file text
  for (const v of part.params ? flatParams(part.params).vars : []) out.push(`param ${v.name} = ${v.expr}`);   // i18n-ignore: pcscript file text
  out.push(made.text);
  const text = out.join('\n') + '\n';
  let back;
  try { back = scriptToPart(text).part; } catch (e) { throw new ScriptError([{ message: t('xch.script.chain.not_same', { what: e.message.slice(0, 160) }) }]); }
  const diff = chainDifference(part, back, exact);
  if (diff) throw new ScriptError([{ message: t('xch.script.chain.not_same', { what: diff }) }]);
  return { text, files: [] };
}

/** The first top-level key two parts differ in, with feature ids counted again and numbers to 12 digits, else null. */
function chainDifference(a, b, exact) {
  const norm = (part) => {
    const ids = new Map(part.features.map((f, i) => [f.id, `f${i + 1}`]));
    const walk = (v, k) => {
      if (typeof v === 'number') return exact ? v : Number(v.toPrecision(12));
      if (typeof v === 'string') return ids.has(v) && k !== 'name' ? ids.get(v) : k === 'target' ? v.replace(/^[^.]+/, (id) => ids.get(id) || id) : v;
      if (Array.isArray(v)) return v.map((x) => walk(x, k));
      if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((key) => [key, walk(v[key], key)]));
      return v;
    };
    const { seq, ...rest } = part;
    return walk(rest, '');
  };
  const x = norm(a), y = norm(b);
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].find((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])) || null;
}

// ================================================================= components in a part (0.16 MW.933)

const lexOnly = (text) => { const errors = []; const lines = lexLines(text, errors); if (errors.length) throw new ScriptError(errors); return lines; };
export const componentIo = { lex: lexOnly, read: (lines, sub) => scriptToPart('', { _sub: { ...sub, lines } }), check: (raw) => P.readPart(raw) };
/** Change one instance's inputs or place (expression texts) and build its steps again. */
export const setComponentInstance = (part, folderId, changes) => SC.setInstance(part, folderId, changes, componentIo);
/** After a parameter change: instances whose inputs now come to other numbers are built again → [{ name, error }]. */
export const refreshComponents = (part) => SC.refresh(part, componentIo);
/** An instance's component and its values as they are now: { def, values } or null. */
export function componentInstanceInfo(part, folderId) {
  const fo = SC.instanceFolders(part).find((f) => f.id === folderId);
  const def = fo && SC.defsOf(part, lexOnly).get(fo.use.comp);
  if (!def) return null;
  let values = null;
  try { values = SC.valuesOf({ comp: fo.use.comp, args: fo.use.args }, def, SC.calcFor(part.params)); } catch { /* a bad input: the boxes show what was written */ }
  return { folder: fo, def, values };
}

/** Does this text look like a script (rather than a part file)? */
export function looksLikeScript(text) {
  const s = String(text ?? '').replace(/^\uFEFF/, '');
  if (/^\s*\{/.test(s)) return false;
  for (const line of s.split(/\r?\n/, 50)) {
    const b = stripComment(line).trim();
    if (!b) continue;
    const kw = b.split(/\s/)[0];
    return TOP.has(kw) || !!P.FEATURE_LABELS[kw] || COMPONENT_WORDS.includes(kw) || CH.looksLikeChain(b);
  }
  return false;
}

/** Keys of everything an equation in this part may drive (for tools). */
export const scriptTargetKeys = (part) => paramTargetKeys(part);
