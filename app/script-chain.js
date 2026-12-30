/* SPDX-License-Identifier: Apache-2.0 */
/**
 * script-chain.js — the one-line chain form of a PartCraft script (0.16 MW.935; DOM-free).
 *
 *   box 40 30 10 | round 2 | shell 1.5 | cut (cylinder 5 20 | move 10 0 0)
 *
 * A start shape, then steps, read left to right. Every link is one ordinary history step (a Shape, Fillet, Chamfer, Shell,
 * Mirror or pattern feature); script.js reads the steps with the same code as the indented form, so parameters,
 * rules and limits work the same way. `move`, `turn` and `scale` place and size the shape before them and add no step
 * of their own. `prism` is a sketch and an Extrude, `hole` a sketch point and a Hole.
 *
 *   readChain(body, line, fail) → [statement] | null     statements as script.js holds them: { kw, rest, line, props }
 *   writeChain(part, { num, fref }) → { text } | { why }  the chain of a part that a chain can say
 */
import * as P from './part.js';
import { SHAPE_KINDS, SHAPE_DEFAULTS, SHAPE_FIELDS } from './shape.js';
import { parseRule, RuleError } from './select-rules.js';
import { literal } from './expr.js';
import { t } from './i18n.js';

/** The words a chain may start with (a shape), and what each size word of the shape is, in order. */
export const CHAIN_SIZES = Object.freeze({
  box: ['length', 'width', 'height'],
  cube: ['length'],
  cylinder: ['diameter', 'height'],
  cone: ['diameter', 'diameter2', 'height'],
  sphere: ['diameter'],
  torus: ['diameter', 'diameter2'],
  tube: ['diameter', 'wall', 'height'],
  pyramid: ['sides', 'diameter', 'height'],
  wedge: ['length', 'width', 'height', 'topLength', 'topWidth'],
  ellipsoid: ['diameter', 'diameter2', 'height'],
});
export const CHAIN_SHAPES = Object.freeze([...Object.keys(CHAIN_SIZES), 'prism']);
export const CHAIN_STEPS = Object.freeze(['move', 'turn', 'scale', 'hole', 'round', 'fillet', 'bevel', 'chamfer', 'shell', 'cut', 'add', 'common', 'mirror', 'row', 'ring']);
const PLACE = new Set(['move', 'turn', 'scale']);
const RATIO = new Set(['sides', 'top']);   // sizes `scale` leaves alone
const tidy = (v) => Number(v.toFixed(9)) + 0;
const OPS = { cut: 'cut', add: 'add', common: 'intersect' };
const MIRROR = { x: 'right', y: 'top', z: 'front' };   // the plane that flips this axis
const FACE_FIRST = new Set(['top', 'bottom', 'sides', 'facing', 'flat', 'largest', 'smallest', 'at', 'area']);

const clip = (s) => String(s).slice(0, 40);

/** Edit distance with swapped neighbors counted once. */
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
export function nearestWord(word, list) {
  const w = String(word).toLowerCase();
  let best = list[0], score = Infinity;
  for (const c of list) { const s = distance(w, c); if (s < score) { score = s; best = c; } }
  return best;
}

/** Split at "|" outside "quotes" and ( ). → [{ text, at }] (at = index in the line). */
function splitBars(s, base = 0) {
  const out = [];
  let q = false, depth = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === '"') q = false; continue; }
    if (c === '"') q = true;
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === '|' && depth === 0) { out.push({ text: s.slice(from, i), at: base + from }); from = i + 1; }
  }
  out.push({ text: s.slice(from), at: base + from });
  return out;
}

/** The words of one step: { w, at, end, quoted?, group? } (group: the text inside a ( ) that is the whole word). */
function words(seg) {
  const s = seg.text, out = [];
  let i = 0;
  while (i < s.length) {
    if (/[\s,]/.test(s[i])) { i++; continue; }
    const from = i;
    if (s[i] === '"') {
      for (i++; i < s.length && s[i] !== '"'; i++) if (s[i] === '\\') i++;
      if (i >= s.length) throw new Error(t('xch.script.quote_open'));
      i++;
      let name;
      try { name = JSON.parse(s.slice(from, i)); } catch { throw new Error(t('xch.script.quote_escape')); }
      out.push({ w: name, at: seg.at + from, end: seg.at + i, quoted: true });
      continue;
    }
    let depth = 0, closedAt = -1;
    for (; i < s.length; i++) {
      const c = s[i];
      if (c === '(') depth++;
      else if (c === ')') { depth--; if (depth === 0 && closedAt < 0) closedAt = i; }
      else if (depth <= 0 && /[\s,"]/.test(c)) break;
    }
    const w = s.slice(from, i);
    const whole = w[0] === '(' && closedAt === i - 1;
    out.push({ w, at: seg.at + from, end: seg.at + i, ...(whole ? { group: w.slice(1, -1), groupAt: seg.at + from + 1 } : {}) });
  }
  return out;
}

/** Is this left-edge line (whose first word is no statement) meant as a chain? */
export function looksLikeChain(body) {
  const first = /^[A-Za-z]+/.exec(body)?.[0]?.toLowerCase() || '';
  if (CHAIN_SHAPES.includes(first)) return true;
  if (first && splitBars(body).length > 1) return true;
  return first.length >= 3 && CHAIN_SHAPES.some((s) => distance(first, s) === 1) && /^[A-Za-z]+\s+[-+.\d(]/.test(body);
}

/**
 * One chain line → the history statements it stands for. Errors go to fail(line, message) with the step and the column;
 * a line with an error gives no statements.
 */
export function readChain(body, line, fail) {
  const stmts = [];
  let step = 0;
  const where = (at) => (message) => t('xch.script.chain.at', { step, column: at + 1, message });
  const bad = (at, key, p) => { const e = new Error(t(key, p)); e.at = at; return e; };
  const prop = (st, body2, at) => st.props.push({ n: line, body: body2, where: where(at) });
  const unknown = (tok, list) => bad(tok.at, 'xch.script.chain.unknown', { word: clip(tok.w), nearest: nearestWord(tok.w, list) });

  /** A shape and its sizes, held until its placement words are read. */
  function shape(ws, op) {
    const head = ws[0];
    const word = String(head.w).toLowerCase();
    if (!CHAIN_SHAPES.includes(word) || head.quoted) throw unknown(head, CHAIN_SHAPES);
    let name = null;
    const given = [];
    for (const tok of ws.slice(1)) {
      if (tok.quoted) { if (name !== null) throw bad(tok.at, 'xch.script.chain.extra', { word: clip(tok.w) }); name = tok.w; continue; }
      given.push({ v: tok.group ?? tok.w, at: tok.at, word: tok.w });
    }
    const sh = { word, op, name: name === null ? '' : JSON.stringify(name), at: head.at, move: null, angle: null, factor: 1 };
    if (word === 'prism') {   // x z pairs on the ground, then the height
      if (given.length < 7 || given.length % 2 === 0 || given.length > 401) throw bad(head.at, 'xch.script.chain.sizes', { word, form: 'prism x,z x,z x,z height' });   // i18n-ignore: chain syntax
      sh.height = given.pop();
      const n = given.map((g) => { const v = literal(g.v); if (v === null || !Number.isFinite(v)) throw bad(g.at, 'xch.script.chain.number', { word: clip(g.word) }); return v; });
      sh.points = Array.from({ length: n.length / 2 }, (_, i) => [n[2 * i], n[2 * i + 1]]);
      return sh;
    }
    const kind = word === 'cube' ? 'box' : word;
    const names = CHAIN_SIZES[word];
    if (given.length > names.length) { const x = given[names.length]; throw bad(x.at, 'xch.script.chain.extra', { word: clip(x.word) }); }
    const least = word === 'wedge' ? 3 : names.length;
    if (given.length < least || (word === 'wedge' && given.length === 4)) throw bad(head.at, 'xch.script.chain.sizes', { word, form: `${word} ${names.map((n) => t('xch.script.chain.size.' + n.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase()))).join(' ')}` });
    sh.kind = kind;
    sh.sizes = {};
    for (const f of SHAPE_FIELDS[kind]) sh.sizes[f] = { v: String(SHAPE_DEFAULTS.shape(kind)[f]), at: head.at };
    given.forEach((g, i) => { sh.sizes[names[i]] = g; });
    if (word === 'cube') { sh.sizes.width = sh.sizes.length; sh.sizes.height = sh.sizes.length; }
    if (word === 'wedge' && given.length === 3) { sh.sizes.topLength = { v: '0', at: head.at }; sh.sizes.topWidth = sh.sizes.width; }
    return sh;
  }

  function place(sh, ws) {
    const head = ws[0], word = head.w.toLowerCase();
    const n = word === 'move' ? 3 : 1;
    if (ws.length !== n + 1) throw bad(head.at, 'xch.script.chain.form', { form: word === 'move' ? 'move x y z' : word === 'turn' ? 'turn degrees' : 'scale factor' });   // i18n-ignore: chain syntax
    const vals = ws.slice(1).map((tok) => { const v = literal(tok.group ?? tok.w); if (v === null || !Number.isFinite(v)) throw bad(tok.at, 'xch.script.chain.number', { word: clip(tok.w) }); return v; });
    if (word === 'move') sh.move = sh.move ? sh.move.map((v, i) => v + vals[i]) : vals;
    else if (word === 'turn') sh.angle = (sh.angle ?? 0) + vals[0];
    else { if (!(vals[0] > 0)) throw bad(ws[1].at, 'xch.script.chain.number', { word: clip(ws[1].w) }); sh.factor *= vals[0]; }
  }

  /** A size word times the scale: a number stays a number, an expression stays linked to its parameters. */
  const sized = (v, k) => { if (k === 1) return v; const n = literal(v); return n === null ? `(${v})*${k}` : String(tidy(n * k)); };

  /**
   * The shape's statements. move and turn end up in its placement: the Top plane looks down, its axes are x and -z.
   * → the statement a row or ring repeats
   */
  function finish(sh) {
    if (!sh) return null;
    const [x, y, z] = sh.move || [0, 0, 0];
    const cut = sh.op === 'cut';
    if (sh.points) {
      const a = (sh.angle || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), k = sh.factor;
      const sk = { kw: 'sketch', rest: '', line, props: [], chain: true };
      prop(sk, y === 0 ? 'on top' : `on fixed 0, ${y}, 0 normal 0, 1, 0`, sh.at);
      sh.points.forEach(([px, pz], i) => { const u = px * k, v = -pz * k; prop(sk, `point p${i + 1} ${tidy(u * ca - v * sa + x)}, ${tidy(u * sa + v * ca - z)}`, sh.at); });
      sh.points.forEach((p, i) => prop(sk, `line l${i + 1} p${i + 1} p${(i + 1) % sh.points.length + 1}`, sh.at));
      const ex = { kw: 'extrude', rest: sh.name, line, props: [], chain: true, sketchOf: sk };
      prop(ex, `depth ${sized(sh.height.v, k)}`, sh.height.at);
      if (sh.op !== 'add') prop(ex, `op ${sh.op}`, sh.at);
      if (cut) prop(ex, 'reverse yes', sh.at);
      stmts.push(sk, ex);
      return ex;
    }
    const st = { kw: 'shape', rest: sh.name, line, props: [], chain: true };
    prop(st, `kind ${sh.kind}`, sh.at);
    if (sh.kind === 'pyramid') prop(st, 'base polygon', sh.at);
    for (const [f, g] of Object.entries(sh.sizes)) prop(st, `${f} ${RATIO.has(f) ? g.v : sized(g.v, sh.factor)}`, g.at);
    if (sh.op !== 'add') prop(st, `op ${sh.op}`, sh.at);
    if (cut) prop(st, 'reverse yes', sh.at);   // a Cut goes into its plane: turned round, the cutter stands where the same shape added would
    if (sh.move) {
      prop(st, `at json ${JSON.stringify([x + 0, z === 0 ? 0 : -z])}`, sh.at);
      if (y !== 0) prop(st, `plane json ${JSON.stringify({ kind: 'fixed', o: [0, y, 0], n: [0, 1, 0] })}`, sh.at);
    }
    if (sh.angle !== null) prop(st, `angle ${sh.angle}`, sh.at);
    stmts.push(st);
    return st;
  }

  /** row and ring: a pattern of the step `seed`. */
  function repeat(word, ws, seed, name) {
    const head = ws[0], rest = ws.slice(1);
    if (!seed) throw bad(head.at, 'xch.script.chain.repeat', { word });
    const st = { kw: null, rest: name, line, props: [], chain: true, seedOf: seed };
    const value = (tok, key) => prop(st, `${key} ${tok.group ?? tok.w}`, tok.at);
    if (word === 'row') {
      const gapped = String(rest[1]?.w ?? '').toLowerCase() === 'gap';   // MW.1575: row <count> gap <g> [x|y|z]
      const size = rest[gapped ? 2 : 1], dirTok = rest[gapped ? 3 : 2], axis = String(dirTok?.w ?? 'x').toLowerCase();
      if (!size || rest.length > (gapped ? 4 : 3) || !['x', 'y', 'z'].includes(axis)) throw bad(head.at, 'xch.script.chain.form', { form: 'row <count> <spacing> [x|y|z] | row <count> gap <g> [x|y|z]' });   // i18n-ignore: chain syntax
      if (gapped && Number(size.w) < 0) throw bad(size.at, 'xch.script.chain.form', { form: 'row <count> gap <g> [x|y|z], g >= 0' });   // i18n-ignore: chain syntax
      st.kw = 'lpattern';
      value(rest[0], 'count');
      value(size, 'spacing');
      if (gapped) prop(st, 'spacingIs gap', rest[1].at);
      prop(st, `dir ${axis}`, dirTok?.at ?? head.at);
    } else {
      if (rest.length < 1 || rest.length > 2) throw bad(head.at, 'xch.script.chain.form', { form: 'ring <count> [degrees]' });   // i18n-ignore: chain syntax
      st.kw = 'cpattern';
      value(rest[0], 'count');
      if (rest[1]) value(rest[1], 'angle');
      prop(st, 'axis y', head.at);
    }
    stmts.push(st);
  }

  /** The words that pick edges or faces → the rule's text (faces: kind 'faces'). */
  function pickText(toks, kind, src) {
    const first = String(toks[0].w).toLowerCase();
    let from = toks[0].at, text;
    if (first === 'where') {
      if (toks.length < 2) throw bad(toks[0].at, 'xch.script.chain.form', { form: 'where <rule>' });   // i18n-ignore: chain syntax
      from = toks[1].at;
    }
    text = src.slice(from, toks[toks.length - 1].end).trim();
    if (kind === 'edges' && first === 'all' && toks.length === 1) return 'sharp';
    if (kind === 'edges' && FACE_FIRST.has(first)) text = `of ${text}`;
    try { parseRule(text, kind); } catch (e) { if (e instanceof RuleError) { const x = new Error(e.message); x.at = from; throw x; } throw e; }
    return text;
  }

  const segs = splitBars(body);
  let open = null;   // the shape move and turn still apply to
  let last = null;   // the last cut / add step, which row and ring repeat
  try {
    for (let s = 0; s < segs.length; s++) {
      step = s + 1;
      const ws = words(segs[s]);
      if (!ws.length) throw bad(segs[s].at, 'xch.script.chain.empty');
      if (s === 0) { open = shape(ws, 'add'); continue; }
      const head = ws[0];
      const word = String(head.w).toLowerCase();
      if (head.quoted || !CHAIN_STEPS.includes(word)) throw unknown(head, CHAIN_STEPS);
      if (PLACE.has(word)) {
        if (!open) throw bad(head.at, 'xch.script.chain.place', { word });
        place(open, ws);
        continue;
      }
      finish(open);
      open = null;
      let name = null;
      const rest = ws.slice(1);
      if (rest.length && rest[rest.length - 1].quoted) name = rest.pop().w;
      const named = name === null ? '' : JSON.stringify(name);
      if (OPS[word]) {
        const g = rest[0];
        if (rest.length !== 1 || g.group === undefined) throw bad(head.at, 'xch.script.chain.form', { form: `${word} (cylinder 5 20 | move 10 0 0)` });   // i18n-ignore: chain syntax
        const inner = splitBars(g.group, g.groupAt);
        const iw = words(inner[0]);
        if (!iw.length) throw bad(g.at, 'xch.script.chain.empty');
        const sh = shape(iw, OPS[word]);
        if (named) sh.name = named;
        let made = null;   // the cutter's own statement, once a row or ring inside the brackets needs it
        for (const seg of inner.slice(1)) {
          const pw = words(seg);
          if (!pw.length) throw bad(seg.at, 'xch.script.chain.empty');
          const w = String(pw[0].w).toLowerCase();
          if (PLACE.has(w) && !made) place(sh, pw);
          else if (w === 'row' || w === 'ring') { made ||= finish(sh); repeat(w, pw, made, ''); }
          else throw bad(pw[0].at, 'xch.script.chain.inner', { word: clip(pw[0].w) });
        }
        last = made || finish(sh);
        continue;
      }
      if (word === 'row' || word === 'ring') { repeat(word, rest.length === ws.length - 1 ? ws : ws.slice(0, -1), last, named); continue; }
      const st = { kw: null, rest: named, line, props: [], chain: true };
      const value = (tok, key) => { if (!tok || tok.quoted) throw bad(head.at, 'xch.script.chain.needs', { word }); prop(st, `${key} ${tok.group ?? tok.w}`, tok.at); };
      if (word === 'round' || word === 'fillet' || word === 'bevel' || word === 'chamfer') {
        st.kw = word === 'round' || word === 'fillet' ? 'fillet' : 'chamfer';
        value(rest[0], st.kw === 'fillet' ? 'r' : 'd');
        const picks = rest.slice(1);
        prop(st, `edges where ${picks.length ? pickText(picks, 'edges', body) : 'sharp'}`, picks[0]?.at ?? head.at);
      } else if (word === 'shell') {
        st.kw = 'shell';
        value(rest[0], 't');
        let more = rest.slice(1);
        if (more.length && String(more[more.length - 1].w).toLowerCase() === 'out') { prop(st, 'outward yes', more[more.length - 1].at); more = more.slice(0, -1); }
        let rule = 'top';
        if (more.length) {
          if (String(more[0].w).toLowerCase() !== 'open' || more.length < 2) throw bad(more[0].at, 'xch.script.chain.form', { form: 'shell <thickness> [open <faces>] [out]' });   // i18n-ignore: chain syntax
          rule = pickText(more.slice(1), 'faces', body);
        }
        prop(st, `faces where ${rule}`, more[0]?.at ?? head.at);
      } else if (word === 'mirror') {
        const axis = String(rest[0]?.w || '').toLowerCase();
        if (rest.length !== 1 || !MIRROR[axis]) throw bad(head.at, 'xch.script.chain.form', { form: 'mirror x|y|z' });   // i18n-ignore: chain syntax
        st.kw = 'mirror';
        prop(st, 'seeds body', head.at);
        prop(st, `plane ${MIRROR[axis]}`, rest[0].at);
      } else if (word === 'hole') {   // through, along the up axis: a point on the ground and a Hole drilled upward from it
        if (rest.length !== 1 && rest.length !== 3) throw bad(head.at, 'xch.script.chain.form', { form: 'hole <diameter> [x z]' });   // i18n-ignore: chain syntax
        const [x, z] = rest.length === 3 ? rest.slice(1).map((tok) => { const v = literal(tok.group ?? tok.w); if (v === null || !Number.isFinite(v)) throw bad(tok.at, 'xch.script.chain.number', { word: clip(tok.w) }); return v; }) : [0, 0];
        const sk = { kw: 'sketch', rest: '', line, props: [], chain: true };
        prop(sk, 'on top', head.at);
        prop(sk, `point p1 ${x + 0}, ${z === 0 ? 0 : -z}`, rest[1]?.at ?? head.at);
        stmts.push(sk);
        st.kw = 'hole';
        st.sketchOf = sk;
        value(rest[0], 'd');
        prop(st, 'through yes', head.at);
        prop(st, 'reverse yes', head.at);
        stmts.push(st);
        last = st;
        continue;
      }
      stmts.push(st);
    }
    finish(open);
  } catch (e) {
    fail(line, where(e.at ?? segs[step - 1].at)(e.message));
    return null;
  }
  return stmts;
}

// ================================================================= writing

/** The height of a horizontal plane a chain can name with `move`, else null. */
const levelOf = (p) => (p?.kind === 'base' && p.name === 'top' ? 0 : p?.kind === 'fixed' && p.n?.[0] === 0 && p.n[1] === 1 && p.n[2] === 0 && p.o[0] === 0 && p.o[2] === 0 ? p.o[1] : null);

/**
 * The chain for a part's features, or why there is none: { text } | { why }. `num` writes a number as partToScript does.
 * Only the steps are written here; script.js writes the part's name and parameters and checks that the result reads
 * back as the same part.
 */
export function writeChain(part, { num }) {
  const links = new Map((part.params?.links || []).map((l) => [l.target, l.expr]));
  const no = (f, key) => ({ why: t('xch.script.chain.' + key, { name: f.name }) });
  if (!part.features.length) return { why: t('xch.script.chain.no_steps') };
  const tmp = P.newPart();
  const out = [];
  let last = null;
  const val = (f, k) => {
    const x = links.get(`${f.id}.${k}`);
    if (x === undefined) return num(f[k]);
    return /[\s,|"]/.test(x) || (x[0] === '(') ? `(${x})` : x;
  };
  for (let i = 0; i < part.features.length; i++) {
    const f = part.features[i];
    if (f.suppressed || f.buildWhen) return no(f, 'switched_off');
    const auto = P.addFeature(tmp, f.type, {});
    const quoted = auto.name === f.name ? '' : ` ${JSON.stringify(f.name)}`;
    auto.name = f.name;
    if (f.type === 'sketch') {   // the sketch of a prism or of a hole: written with the step that uses it
      const g = part.features[i + 1];
      if (!g || g.sketch !== f.id || quoted || f.suppressed || f.sketch.constraints.length || !(g.type === 'hole' || g.type === 'extrude')) return i === 0 ? { why: t('xch.script.chain.start') } : no(f, 'step');
      const level = levelOf(f.plane);
      if (level === null) return no(f, 'plane');
      const auto2 = P.addFeature(tmp, g.type, {});
      const named = auto2.name === g.name ? '' : ` ${JSON.stringify(g.name)}`;
      auto2.name = g.name;
      const points = f.sketch.entities.filter((e) => e.type === 'point');
      if (g.suppressed || g.buildWhen) return no(g, 'switched_off');
      if (g.type === 'hole') {
        if (i === 0) return { why: t('xch.script.chain.start') };
        if (points.length !== 1 || level !== 0) return no(g, 'step');
        const [p] = points;
        out.push(`hole ${val(g, 'd')}${p.x || p.y ? ` ${num(p.x)} ${num(p.y === 0 ? 0 : -p.y)}` : ''}${named}`);
        last = g.id;
      } else {
        const op = g.op || 'add';
        if (i === 0 && op !== 'add') return { why: t('xch.script.chain.start') };
        if (points.length < 3 || f.sketch.entities.length !== 2 * points.length) return no(g, 'step');
        const prism = `prism ${points.map((p) => `${num(p.x)},${num(p.y === 0 ? 0 : -p.y)}`).join(' ')} ${val(g, 'depth')}`;
        const places = level ? [`move 0 ${num(level)} 0`] : [];
        if (i === 0) out.push(prism + named, ...places);
        else { const word = Object.keys(OPS).find((k) => OPS[k] === op); if (!word) return no(g, 'step'); out.push(`${word} (${[prism, ...places].join(' | ')})${named}`); last = g.id; }
      }
      i++;
      continue;
    }
    if (i === 0 && !(f.type === 'shape' && f.op === 'add')) return { why: t('xch.script.chain.start') };
    if (f.type === 'shape') {
      if (!SHAPE_KINDS.includes(f.kind) || f.kind === 'dome' || f.op === 'new' || f.reverse !== (f.op === 'cut')) return no(f, 'step');
      const word = f.kind;
      let fields = CHAIN_SIZES[word];
      if (word === 'wedge' && f.topLength === 0 && f.topWidth === f.width && !links.has(f.id + '.topLength') && !links.has(f.id + '.topWidth')) fields = fields.slice(0, 3);
      const sizes = `${word} ${fields.map((k) => val(f, k)).join(' ')}`;
      const places = [];
      const y = levelOf(f.plane);
      if (y === null) return no(f, 'plane');
      const [u, v] = f.at;
      if (u !== 0 || v !== 0 || y !== 0) places.push(`move ${num(u)} ${num(y)} ${num(v === 0 ? 0 : -v)}`);
      if (f.angle || links.has(f.id + '.angle')) places.push(`turn ${links.has(f.id + '.angle') ? val(f, 'angle') : num(f.angle)}`);
      if (i === 0) out.push(sizes + quoted, ...places);
      else { out.push(`${Object.keys(OPS).find((k) => OPS[k] === f.op)} (${[sizes, ...places].join(' | ')})${quoted}`); last = f.id; }
    } else if (f.type === 'fillet' || f.type === 'chamfer') {
      if (typeof f.edgeRule !== 'string' || f.edges.length) return no(f, 'picked');
      if (f.corners === 'swept') return no(f, 'step');   // MW.1668: nor for swept inside corners
      if (f.cornerCut) return no(f, 'step');   // MW.1623: the chain form has no word for it, so it is never dropped
      const r = f.edgeRule;
      const short = r.startsWith('of ') ? r.slice(3) : null;
      const pick = r === 'sharp' ? '' : short && FACE_FIRST.has(short.split(' ')[0]) ? ` ${short}` : /^(vertical|horizontal|straight|tangent)$/.test(r) ? ` ${r}` : ` where ${r}`;
      out.push(`${f.type === 'fillet' ? 'round' : 'bevel'} ${val(f, f.type === 'fillet' ? 'r' : 'd')}${pick}${quoted}`);
    } else if (f.type === 'shell') {
      if (typeof f.faceRule !== 'string' || f.faces.length) return no(f, 'picked');
      out.push(`shell ${val(f, 't')} open ${f.faceRule}${f.outward ? ' out' : ''}${quoted}`);
    } else if (f.type === 'mirror') {
      const axis = Object.keys(MIRROR).find((k) => f.plane?.kind === 'base' && f.plane.name === MIRROR[k]);
      if (f.seeds !== 'body' || !axis) return no(f, 'step');
      out.push(`mirror ${axis}${quoted}`);
    } else if (f.type === 'lpattern' || f.type === 'cpattern') {
      if (!last || f.seeds?.length !== 1 || f.seeds[0] !== last || f.layers !== undefined || f.rings !== undefined) return no(f, 'step');
      if (f.type === 'lpattern' && f.dir?.kind === 'world') out.push(`row ${val(f, 'count')} ${f.spacingIs === 'gap' ? 'gap ' : ''}${val(f, 'spacing')} ${f.dir.axis}${quoted}`);
      else if (f.type === 'cpattern' && f.axis?.kind === 'world' && f.axis.axis === 'y') out.push(`ring ${val(f, 'count')}${f.angle === 360 && !links.has(f.id + '.angle') ? '' : ` ${val(f, 'angle')}`}${quoted}`);
      else return no(f, 'step');
    } else return no(f, 'step');
  }
  return { text: out.join(' | ') };
}
