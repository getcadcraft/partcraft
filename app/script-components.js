/* SPDX-License-Identifier: Apache-2.0 */
/**
 * script-components.js — components in PartCraft script: a named piece of model with its own inputs that scripts place
 * and nest (DOM-free). script.js hands its reader in, so this file does not import it.
 *
 *   component Standoff(height = 10 in 2..80, bore = 3.4, lid = no)     inputs: a number (with a range) or yes | no
 *   sketch Base                  the body: ordinary statements, written as anywhere else
 *     …
 *   end
 *   use Standoff(height = 20) at (30, 0, 0) turned (0, 0, 90) as Post    degrees about X, then Y, then Z, then moved
 *   import "library.pcscript"    takes the components written in that file
 *
 * In the part, one `use` is a folder of the history (history-folders.js) that carries `use`:
 *   { comp, args: { <input>: "expression" }, at?: [3 expressions], turned?: [3 expressions], ids: [its steps], vals }
 * and part.components = [{ name, text }] keeps each definition. The steps are ordinary features, so the kernel and an older
 * PartCraft need to know nothing about components. Changing an input builds the steps again from the definition.
 */
import { replaceSteps } from './history-folders.js';
import { literal, parse as parseExpr, evaluate } from './expr.js';
import { frameFor, BASE_PLANES } from './vec.js';
import { evaluateVars, emptyParams, nameProblem } from './params.js';
import { t } from './i18n.js';

export const COMPONENT_LIMITS = Object.freeze({ depth: 8, defs: 100, inputs: 30, steps: 2000, text: 100000 });
const NAME = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const INPUT = /^[A-Za-z_][A-Za-z0-9_]{0,30}$/;
export const LIB_EXT = '.pcscript';
/** Features a moved or turned component may hold: everything they place is rewritten by transform() below. */
export const PLACEABLE = Object.freeze(['sketch', 'extrude', 'revolve', 'hole', 'lpattern', 'cpattern', 'mirror', 'fillet', 'chamfer', 'shell']);

const fail = (key, vars) => { throw new Error(t(key, vars)); };
const clip = (s) => String(s).slice(0, 40);

/** Split at commas outside brackets. */
function commas(s) {
  const out = [];
  let d = 0, cur = '';
  for (const c of s) {
    if (c === '(') d++; if (c === ')') d--;
    if (c === ',' && d === 0) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  if (cur.trim() !== '' || out.length) out.push(cur.trim());
  return out;
}
/** "(…) rest" → [inside, rest] */
function bracket(s) {
  if (s[0] !== '(') return null;
  let d = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') d++;
    else if (s[i] === ')' && --d === 0) return [s.slice(1, i), s.slice(i + 1).trim()];
  }
  return null;
}

/** `Name(a = 1 in 0..5, lid = yes)` → { name, inputs } */
export function parseHeader(rest) {
  const m = /^([^\s(]+)\s*(.*)$/.exec(rest.trim());
  if (!m || !NAME.test(m[1])) fail('xch.script.comp.header');
  const name = m[1];
  let list = '';
  if (m[2]) {
    const b = bracket(m[2]);
    if (!b || b[1]) fail('xch.script.comp.header');
    list = b[0];
  }
  const inputs = [], seen = new Set(), known = emptyParams();
  for (const a of commas(list)) {
    const ch = /^([^\s=]+)\s*=\s*([^\s=|]+)\s+in\s+([^=]*\|.*)$/.exec(a);   // a choice: style = round in round|square
    if (ch) {
      const [, key, value, spec] = ch;
      const options = spec.split('|').map((x) => x.trim());
      if (!INPUT.test(key) || nameProblem(key, known) || options.some((o) => !/^[A-Za-z0-9_]{1,30}$/.test(o) || o === 'yes' || o === 'no') || new Set(options).size !== options.length || !options.includes(value)) fail('xch.script.comp.input', { text: clip(a) });
      if (seen.has(key)) fail('xch.script.comp.input_twice', { name: key });
      seen.add(key);
      inputs.push({ key, type: 'choice', value, options });
      continue;
    }
    const mm = /^([^\s=]+)\s*=\s*(.+?)(?:\s+in\s+(\S+?)\s*\.\.\s*(\S+))?$/.exec(a);
    if (!mm || !INPUT.test(mm[1]) || nameProblem(mm[1], known)) fail('xch.script.comp.input', { text: clip(a) });
    const [, key, raw, lo, hi] = mm;
    if (seen.has(key)) fail('xch.script.comp.input_twice', { name: key });
    seen.add(key);
    if (raw === 'yes' || raw === 'no') { if (lo !== undefined) fail('xch.script.comp.input', { text: clip(a) }); inputs.push({ key, type: 'boolean', value: raw === 'yes' }); continue; }
    const v = literal(raw);
    if (v === null) fail('xch.script.comp.input', { text: clip(a) });
    const def = { key, type: 'number', value: v };
    if (lo !== undefined) {
      const min = literal(lo), max = literal(hi);
      if (min === null || max === null || !(min < max) || v < min || v > max) fail('xch.script.comp.range', { name: key });
      def.min = min; def.max = max;
    }
    inputs.push(def);
  }
  if (inputs.length > COMPONENT_LIMITS.inputs) fail('xch.script.comp.too_many_inputs', { n: COMPONENT_LIMITS.inputs });
  return { name, inputs };
}

/** `Name(a = expr) at (x, y, z) turned (a, b, c) as Label` → { comp, args, at, turned, as } */
export function parseUse(rest) {
  const m = /^([^\s(]+)\s*(.*)$/.exec(rest.trim());
  if (!m || !NAME.test(m[1])) fail('xch.script.comp.use_form');
  const out = { comp: m[1], args: {}, at: null, turned: null, as: null };
  let left = m[2].trim();
  if (left.startsWith('(')) {
    const b = bracket(left);
    if (!b) fail('xch.script.comp.use_form');
    for (const a of commas(b[0])) {
      const mm = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/.exec(a);
      if (!mm || Object.hasOwn(out.args, mm[1])) fail('xch.script.comp.use_arg', { text: clip(a) });
      out.args[mm[1]] = mm[2].trim();
    }
    left = b[1];
  }
  while (left) {
    const w = /^(at|turned|as)\b\s*(.*)$/.exec(left);
    if (!w || out[w[1]] !== null) fail('xch.script.comp.use_form');
    if (w[1] === 'as') {
      const mm = /^(\S+)\s*(.*)$/.exec(w[2]);
      if (!mm || !NAME.test(mm[1])) fail('xch.script.comp.use_as');
      out.as = mm[1]; left = mm[2];
    } else {
      const b = bracket(w[2]);
      const v = b && commas(b[0]);
      if (!v || v.length !== 3 || v.some((x) => !x)) fail('xch.script.comp.triple', { word: w[1] });
      out[w[1]] = v; left = b[1];
    }
  }
  return out;
}

/**
 * Take the component blocks out of lexed lines ([{ n, indent, body }]) → { rest, defs: Map name → def, imports: [{ n, path }] }.
 * The words only count at the left edge, so an indented setting called `end` stays a setting. `fail(line, message)` collects.
 */
export function splitComponents(lines, report) {
  const rest = [], defs = new Map(), imports = [];
  let open = null, skip = false;
  const word = (L) => (L.indent ? '' : (/^(\S+)(?:\s+(.*))?$/.exec(L.body) || [])[1] || '');
  for (const L of lines) {
    const w = word(L), after = L.body.slice(w.length).trim();
    if (w === 'component') {
      if (open) { report(L.n, t('xch.script.comp.inside')); continue; }
      open = { line: L.n, lines: [], header: L, name: null, inputs: [] };
      try {
        Object.assign(open, parseHeader(after));
        if (defs.has(open.name)) report(L.n, t('xch.script.comp.twice', { name: open.name }));
      } catch (e) { report(L.n, e.message); }
      continue;
    }
    if (w === 'end') {
      if (!open) { report(L.n, t('xch.script.comp.end_alone')); skip = true; continue; }
      if (open.name) { open.text = [open.header, ...open.lines, L].map((x) => (x.indent ? '  ' : '') + x.body).join('\n'); defs.set(open.name, open); }
      open = null;
      continue;
    }
    if (open) { open.lines.push(L); continue; }
    const lib = w === 'import' && /^("?)(.+\.pcscript)\1$/i.exec(after);
    if (lib) { imports.push({ n: L.n, path: lib[2] }); skip = true; continue; }
    if (skip && L.indent) { report(L.n, t('xch.script.comp.no_settings')); continue; }
    skip = false;
    rest.push(L);
  }
  if (open) report(open.line, t('xch.script.comp.no_end', { name: open.name || '?' }));
  if (defs.size > COMPONENT_LIMITS.defs) report(undefined, t('xch.script.comp.too_many', { n: COMPONENT_LIMITS.defs }));
  return { rest, defs, imports };
}

/** The values a `use` gives its component: calc(expression) → number. */
export function valuesOf(use, def, calc) {
  if (!def) fail('xch.script.comp.unknown', { name: clip(use.comp) });
  for (const k of Object.keys(use.args)) if (!def.inputs.some((i) => i.key === k)) fail('xch.script.comp.no_input', { name: def.name, input: clip(k) });
  const values = {};
  for (const i of def.inputs) {
    const src = use.args[i.key];
    let v = i.value;
    if (src !== undefined) {
      if (i.type === 'choice') {   // the option's word; a component passing its own choice on gives its position
        let n;
        if (!i.options.includes(src)) { try { n = calc(src, i.key); } catch { n = -1; } }
        v = i.options.includes(src) ? src : i.options[n];
        if (v === undefined) fail('xch.script.comp.not_choice', { name: def.name, input: i.key, list: i.options.join(', ') });
      } else if (i.type === 'boolean') {
        if (src === 'yes' || src === 'no') v = src === 'yes';
        else v = calc(src, i.key) !== 0;
      } else v = calc(src, i.key);
    }
    if (i.type === 'number' && i.min !== undefined && !(v >= i.min && v <= i.max)) fail('xch.script.comp.out_of_range', { name: def.name, input: i.key, value: v, min: i.min, max: i.max });
    values[i.key] = v;
  }
  return values;
}
export const placeOf = (use, calc) => ({ at: use.at ? use.at.map((s) => calc(s, 'at')) : null, turned: use.turned ? use.turned.map((s) => calc(s, 'turned')) : null });   // i18n-ignore: script words

/** A calc(expression) over a part's parameters. */
export function calcFor(params) {
  const ev = params ? evaluateVars(params) : { values: new Map() };
  const names = params ? params.vars.map((v) => v.name) : [];
  return (src, what) => {
    const r = parseExpr(src, names);
    if (!r.ok) fail('xch.script.named_error', { name: what, error: r.error });
    return evaluate(r.ast, ev.values);
  };
}

// ================================================================= placing

const clean = (v) => { const r = Math.round(v * 1e12) / 1e12; return r === 0 ? 0 : r; };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const IDENTITY = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** Rows of the rotation: about X, then Y, then Z (degrees). Quarter turns are exact. */
export function rotation(deg) {
  if (!deg) return IDENTITY;
  const cs = (d) => { const q = ((d % 360) + 360) % 360; if (q % 90 === 0) return [[1, 0], [0, 1], [-1, 0], [0, -1]][q / 90]; const r = (d * Math.PI) / 180; return [Math.cos(r), Math.sin(r)]; };
  const mm = (a, b) => a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));
  const [cx, sx] = cs(deg[0]), [cy, sy] = cs(deg[1]), [cz, sz] = cs(deg[2]);
  const X = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]], Y = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], Z = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  return mm(Z, mm(Y, X));
}

/** Move and turn a component's steps (their ids are the local f1…). Returns new feature objects. */
export function transform(features, { at, turned }) {
  const t3 = at || [0, 0, 0];
  if (!t3.some(Boolean) && !(turned || []).some(Boolean)) return features;
  const R = rotation(turned);
  const dir = (v) => [dot(R[0], v), dot(R[1], v), dot(R[2], v)].map(clean);
  const point = (p) => add([dot(R[0], p), dot(R[1], p), dot(R[2], p)], t3).map(clean);
  const byId = new Map(features.map((f) => [f.id, f]));
  const localFrames = new Map();   // sketch id → its frame before placing
  const localPlane = (ref, owner) => {
    if (ref.kind === 'base') return BASE_PLANES[ref.name];
    if (ref.kind === 'fixed') return frameFor(ref.n, ref.o);
    if (ref.kind === 'face' && (ref.face === 'start' || ref.face === 'end')) {
      const ex = byId.get(ref.feature), fr = ex && localFrames.get(ex.sketch);
      if (ex?.type === 'extrude' && fr && ex.op !== 'cut' && (ex.end === 'blind' || ex.end === 'mid') && !ex.dir) {
        const sign = ex.reverse ? -1 : 1;
        const off = ex.end === 'mid' ? (ref.face === 'end' ? 0.5 : -0.5) * ex.depth : ref.face === 'end' ? ex.depth : 0;
        const n = mul(fr.n, ref.face === 'end' ? sign : -sign);
        return frameFor(n, add(fr.o, mul(fr.n, sign * off)));
      }
    }
    return fail('xch.script.comp.cannot_place_plane', { name: owner });
  };
  const fixedOf = (F) => ({ kind: 'fixed', o: point(F.o), n: dir(F.n) });
  const dirRef = (d) => {
    if (!d) return d;
    if (d.kind === 'world') return { kind: 'fixed', o: point([0, 0, 0]), d: dir({ x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[d.axis]) };
    if (d.kind === 'fixed') return { kind: 'fixed', o: point(d.o), d: dir(d.d) };
    return d;   // a sketch line or a feature's axis moves with its feature
  };
  const picked = (r) => (r.at ? { ...r, at: point(r.at) } : r);
  return features.map((f0) => {
    if (!PLACEABLE.includes(f0.type) || f0.dir && f0.type === 'extrude' || f0.upto || f0.vertex || f0.from) fail('xch.script.comp.cannot_place', { name: f0.name });
    const f = JSON.parse(JSON.stringify(f0));
    if (f.type === 'sketch') {
      const F = localPlane(f0.plane, f0.name);
      localFrames.set(f.id, F);
      const o = point(F.o), x = dir(F.x), y = dir(F.y), G = frameFor(dir(F.n), o);
      const du = dot(sub(o, G.o), G.x), dv = dot(sub(o, G.o), G.y);
      const xu = dot(x, G.x), xv = dot(x, G.y), yu = dot(y, G.x), yv = dot(y, G.y);
      const turn = Math.atan2(xv, xu);
      for (const e of f.sketch.entities) {
        if (e.type === 'point') { const a = e.x, b = e.y; e.x = clean(du + a * xu + b * yu); e.y = clean(dv + a * xv + b * yv); }
        for (const k of ['a0', 'a1']) if (Number.isFinite(e[k])) e[k] += turn;
      }
      f.sketch.constraints = [];   // the steps are driven by the component's inputs; level and plumb would not survive a turn
      f.plane = { kind: 'fixed', o: G.o.map(clean), n: G.n.map(clean) };
      return f;
    }
    if (f.type === 'lpattern') { f.dir = dirRef(f.dir); if (f.dir2) f.dir2 = dirRef(f.dir2); if (f.layerDir) f.layerDir = dirRef(f.layerDir); }
    if (f.type === 'cpattern') f.axis = dirRef(f.axis);
    if (f.type === 'revolve' && f.axis && typeof f.axis === 'object') f.axis = dirRef(f.axis);
    if (f.type === 'mirror' && f.plane) { if (f.plane.kind === 'base' || f.plane.kind === 'fixed') f.plane = fixedOf(localPlane(f.plane, f.name)); else fail('xch.script.comp.cannot_place_plane', { name: f.name }); }
    if (Array.isArray(f.edges)) f.edges = f.edges.map(picked);
    if (Array.isArray(f.faces)) f.faces = f.faces.map(picked);
    return f;
  });
}

// ================================================================= ids and names

const REF_ID = /(^|[@~.])(f\d+)(?=$|[.:@~#])/g;
/** The same features under other ids: every reference (sketch, seeds, planes, face names …) follows. */
export function renumber(features, map) {
  const text = (s) => s.replace(REF_ID, (all, pre, id) => pre + (map.get(id) ?? id));
  const walk = (v, key) => {
    if (typeof v === 'string') return ['name', 'label', 'text', 'step', 'file', 'edgeRule', 'faceRule', 'buildWhen'].includes(key) ? v : text(v);
    if (Array.isArray(v)) return v.map((x) => walk(x, key));
    if (v && typeof v === 'object') {
      if (key === 'sketch' && Array.isArray(v.entities)) return v;   // the drawing itself: its ids are its own
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
    }
    return v;
  };
  return features.map((f) => walk(f, ''));
}

/**
 * The steps of one component with these values: local ids f1…, names not yet prefixed.
 * read(lines, { params, defs, chain }) → { part, warnings } is script.js's reader.
 */
export function expand(def, values, place, { defs, read, chain = [] }) {
  if (chain.includes(def.name)) fail('xch.script.comp.loop', { name: def.name });
  if (chain.length >= COMPONENT_LIMITS.depth) fail('xch.script.comp.deep', { n: COMPONENT_LIMITS.depth });
  const params = def.inputs.flatMap((i) => {
    if (i.type !== 'choice') return [{ name: i.key, expr: String(i.type === 'boolean' ? (values[i.key] ? 1 : 0) : values[i.key]) }];
    // a choice is its position (0, 1, 2 …), and <input>_<option> is 1 for the one picked
    return [{ name: i.key, expr: String(i.options.indexOf(values[i.key])) }, ...i.options.map((o) => ({ name: `${i.key}_${o}`, expr: values[i.key] === o ? '1' : '0' }))];
  });
  const { part, warnings } = read(def.lines, { params, defs, chain: [...chain, def.name] });
  if (!part.features.length) fail('xch.script.comp.empty', { name: def.name });
  const scope = calcFor(part.params);
  let features = part.features.map((f) => {
    if (!f.buildWhen) return f;
    const g = { ...f };
    let on;
    try { on = scope(g.buildWhen, g.name) !== 0; } catch { on = true; }
    delete g.buildWhen;
    if (!on) g.suppressed = true;
    return g;
  });
  const local = new Map(features.map((f, i) => [f.id, 'f' + (i + 1)]));
  features = renumber(features, local);
  // 0.16 MW.1070: the components this one uses, with their values and places as numbers (in this component's own frame, steps by local id)
  const nested = [];
  for (const fo of part.folders || []) {
    if (!fo.use) continue;
    try {
      const child = defs.get(fo.use.comp);
      const values = valuesOf(fo.use, child, scope), at = placeOf(fo.use, scope);
      const args = {};
      for (const i of child.inputs) args[i.key] = i.type === 'boolean' ? (values[i.key] ? 'yes' : 'no') : String(values[i.key]);
      const ids = fo.use.ids.map((id) => local.get(id));
      if (ids.some((id) => !id)) throw new Error('gone');
      nested.push({ name: fo.name, comp: fo.use.comp, args, at: at.at ? at.at.map(String) : null, turned: at.turned ? at.turned.map(String) : null, ids });
    } catch { nested.length = 0; nested.broken = true; break; }
  }
  return { features: transform(features, place), warnings, nested: nested.broken ? null : nested };
}

/** Give local steps their ids in the part and the instance's name in front of theirs. */
export function settle(features, ids, label) {
  const map = new Map(features.map((f, i) => [f.id, ids[i]]));
  return renumber(features, map).map((f) => ({ ...f, name: `${label}.${f.name}`.slice(0, 60) }));
}

// ================================================================= in a part

export const instanceFolders = (part) => (part.folders || []).filter((f) => f.use);
export const instanceOf = (part, stepId) => instanceFolders(part).find((f) => f.use.ids.includes(stepId)) || null;

/** The definitions a part keeps → Map name → def (lex: script.js's line reader). */
export function defsOf(part, lex) {
  const lines = [];
  let n = 0;
  for (const c of part.components || []) for (const L of lex(c.text)) lines.push({ ...L, n: ++n });
  return splitComponents(lines, () => {}).defs;
}

/** part.components of an untrusted file. */
export function readComponents(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  return raw.slice(0, COMPONENT_LIMITS.defs).filter((c) => c && typeof c.name === 'string' && NAME.test(c.name) && typeof c.text === 'string' && c.text.length <= COMPONENT_LIMITS.text && !seen.has(c.name) && seen.add(c.name)).map((c) => ({ name: c.name, text: c.text }));
}
/** The `use` of a folder from an untrusted file, or null. */
export function readUse(u) {
  if (!u || typeof u !== 'object' || typeof u.comp !== 'string' || !NAME.test(u.comp) || !Array.isArray(u.ids)) return null;
  const expr = (s) => typeof s === 'string' && s.length <= 200;
  const args = {};
  for (const [k, v] of Object.entries(u.args && typeof u.args === 'object' ? u.args : {}).slice(0, COMPONENT_LIMITS.inputs)) if (INPUT.test(k) && expr(v)) args[k] = v;
  const triple = (a) => (Array.isArray(a) && a.length === 3 && a.every(expr) ? [...a] : null);
  const ids = u.ids.filter((id) => typeof id === 'string' && /^f\d{1,16}$/.test(id)).slice(0, COMPONENT_LIMITS.steps);
  return { comp: u.comp, args, ...(triple(u.at) ? { at: triple(u.at) } : {}), ...(triple(u.turned) ? { turned: triple(u.turned) } : {}), ids, vals: typeof u.vals === 'string' ? u.vals.slice(0, 4000) : '' };
}

export const stateKey = (values, place) => JSON.stringify([values, place.at, place.turned]);

/**
 * Build one instance again (changes: { args?, at?, turned? } as expression texts). The steps it made are replaced in place and
 * keep their ids; other steps stay. Changes `part` only when the whole thing works; throws the reason otherwise.
 * io = { lex, read, check: readPart }.
 */
export function setInstance(part, folderId, changes, { lex, read, check }) {
  const next = JSON.parse(JSON.stringify(part));
  const fo = instanceFolders(next).find((f) => f.id === folderId);
  if (!fo) fail('xch.script.comp.gone');
  const use = { comp: fo.use.comp, args: { ...fo.use.args }, at: fo.use.at || null, turned: fo.use.turned || null, ...changes };
  const defs = defsOf(next, lex);
  const calc = calcFor(next.params);
  const def = defs.get(use.comp);
  const values = valuesOf(use, def, calc), place = placeOf(use, calc);
  const { features } = expand(def, values, place, { defs, read });
  const old = fo.use.ids.filter((id) => next.features.some((f) => f.id === id));
  if (!old.length) fail('xch.script.comp.gone');
  let max = Math.max(next.seq || 0, ...next.features.map((f) => Number(f.id.slice(1)) || 0));
  const ids = features.map((f, i) => old[i] ?? 'f' + (++max));
  if (features.length > old.length) next.seq = max + 1;
  const made = settle(features, ids, fo.name);
  const gone = new Set(old);
  const at = next.features.findIndex((f) => gone.has(f.id));
  const before = next.rollback === null || next.rollback === undefined ? null : next.features.slice(next.rollback).find((f) => !gone.has(f.id))?.id;
  const rest = next.features.filter((f) => !gone.has(f.id));
  rest.splice(at, 0, ...made);
  next.features = rest;
  if (before) next.rollback = rest.findIndex((f) => f.id === before);
  else if (next.rollback !== null && next.rollback !== undefined) next.rollback = null;
  if (next.params?.links) next.params.links = next.params.links.filter((l) => !gone.has(l.target.split('.')[0]));
  fo.use = { comp: use.comp, args: use.args, ...(use.at ? { at: use.at } : {}), ...(use.turned ? { turned: use.turned } : {}), ids, vals: stateKey(values, place) };
  const pos = new Map(rest.map((f, i) => [f.id, i]));
  const run = [...ids, ...[fo.first, fo.last].filter((id) => pos.has(id) && !gone.has(id))].sort((a, b) => pos.get(a) - pos.get(b));
  fo.first = run[0]; fo.last = run[run.length - 1];
  replaceSteps(next, part, folderId, old, ids);   // 0.16 MW.1604: the folders around the instance keep holding its steps
  const checked = check(next);
  for (const k of ['features', 'folders', 'params', 'rollback', 'seq']) { if (checked[k] === undefined) delete part[k]; else part[k] = checked[k]; }
  return { ids };
}

/**
 * After the part's parameters changed: build again each instance whose inputs or place now come to other numbers.
 * → [{ name, error }] for the ones that could not (they keep their steps).
 */
export function refresh(part, io) {
  const bad = [];
  if (!instanceFolders(part).length) return bad;
  for (const { id, name } of instanceFolders(part)) {
    const fo = instanceFolders(part).find((f) => f.id === id);
    if (!fo) continue;
    try {
      const calc = calcFor(part.params);
      const use = { args: fo.use.args, at: fo.use.at || null, turned: fo.use.turned || null, comp: fo.use.comp };
      const def = defsOf(part, io.lex).get(use.comp);
      if (stateKey(valuesOf(use, def, calc), placeOf(use, calc)) === fo.use.vals) continue;
      setInstance(part, id, {}, io);
    } catch (e) { bad.push({ name, error: e.message }); }
  }
  return bad;
}

// ================================================================= writing back

/** The same value however the object was put together (numbers to 9 decimals). */
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : typeof x === 'number' ? Math.round(x * 1e9) / 1e9 + 0 : x));
/** A feature as the file reader keeps it, so an expansion and the part's own step compare fairly. */
function normal(features, check, part) {
  return check({ format: part.format, version: part.version, name: part.name, units: part.units, resolution: part.resolution, seq: part.seq, rollback: null, features: JSON.parse(JSON.stringify(features)) }).features;
}
/**
 * Are this instance's steps still exactly what its definition makes (so the script may say `use …` for them)?
 */
export function isFaithful(part, fo, { lex, read, check }) {
  try {
    const defs = defsOf(part, lex), calc = calcFor(part.params), def = defs.get(fo.use.comp);
    const use = { args: fo.use.args, at: fo.use.at || null, turned: fo.use.turned || null, comp: fo.use.comp };
    const { features } = expand(def, valuesOf(use, def, calc), placeOf(use, calc), { defs, read });
    const ids = fo.use.ids;
    if (features.length !== ids.length) return false;
    const a = part.features.findIndex((f) => f.id === ids[0]);
    if (a < 0 || ids.some((id, i) => part.features[a + i]?.id !== id) || fo.first !== ids[0] || fo.last !== ids[ids.length - 1]) return false;
    if (part.params?.links?.some((l) => ids.includes(l.target.split('.')[0]))) return false;
    const made = settle(features, ids, fo.name);
    const strip = (list) => list.map((f) => (f.type !== 'sketch' ? f : { ...f, sketch: { entities: f.sketch.entities, constraints: f.sketch.constraints } }));
    const before = part.features.slice(0, a);
    return canon(strip(normal([...before, ...made], check, part).slice(a))) === canon(strip(normal([...before, ...part.features.slice(a, a + ids.length)], check, part).slice(a)));
  } catch { return false; }
}

/** The `use` line of an instance. `auto` = the name the reader would give it without `as`. */
export function useLine(fo, auto) {
  const u = fo.use;
  const args = Object.entries(u.args).map(([k, v]) => `${k} = ${v}`).join(', ');
  return `use ${u.comp}(${args})${u.at ? ` at (${u.at.join(', ')})` : ''}${u.turned ? ` turned (${u.turned.join(', ')})` : ''}${fo.name !== auto ? ` as ${fo.name}` : ''}`;   // i18n-ignore: pcscript file text
}
/** The name an instance gets when none is written: the component's and the first free number. */
export function autoName(comp, taken) { let i = 1; while (taken.has(comp + i)) i++; return comp + i; }
