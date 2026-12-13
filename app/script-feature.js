/* SPDX-License-Identifier: Apache-2.0 */
/**
 * script-feature.js — a script as one step of the history (0.14 MW.434; DOM-free; the core of lane 1 and 2, no dialog yet).
 *
 * The step is stored in the add-on feature form (addon-features.js) with a built-in owner id, so an older PartCraft keeps the
 * shape and shows it as a feature whose owner is missing:
 *   { type:'addonfeature', addon:'cadcraft.script', kind:'script', v:1, inputs:{ <declared name>: value }, stamp, out?, fail?,
 *     script: { lang:'craft'|'lua'|'python', text, op:'add'|'cut'|'new' } }
 * The script text is data. Nothing here runs a script on open: planRuns() looks at the stamp (text + op + input values + the part
 * parameters the text reads) and asks the injected `runner` only for a step whose stamp changed. The runner is the sealed worker
 * (cs-client.js); it never runs in the kernel. What it returns is bounded by addon-features.js cleanOut().
 *
 * Declared values (parsed without running the script; failures are codes with a line, the app words them):
 *   python      def part(count=5, hole=4.0, pitch=(12, 6, 30), side=['left','right'], on=True, label='x'):
 *               a tuple is (default, min, max) or (default, min, max, step); a list of strings is a choice (first is the default)
 *   craft/lua   leading comment lines   % input pitch = 12 in 6..30 step 1   ·   -- input mode = a in a|b|c   ·   input flag = true
 *               (a comment, so the script still reads as plain script; `param('name')` reads the part, an input belongs to the step)
 */
import { cleanOut, LIMITS } from './addon-features.js';
import { t } from './i18n.js';

export const OWNER = 'cadcraft.script', KIND = 'script';
export const LANGS = ['craft', 'lua', 'python'];
export const MODES = ['add', 'cut', 'new'];
export const MAX_TEXT = 200000, MAX_INPUTS = 30;
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,30}$/;
const err = (code, line = 0, name = '') => ({ ok: false, code, line, name });   // codes: no_part, bad_default, bad_range, bad_name, dup, too_many, bad_line

const splitTop = (s) => {   // split at commas outside brackets and quotes
  const out = []; let d = 0, q = '', cur = '';
  for (const c of s) {
    if (q) { cur += c; if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === '(' || c === '[') d++; if (c === ')' || c === ']') d--;
    if (c === ',' && d === 0) { out.push(cur); cur = ''; } else cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim());
};
const str = (s) => { const m = /^(["'])(.*)\1$/.exec(s); return m ? m[2] : null; };
const numOf = (s) => (/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s) ? Number(s) : null);

/** One python default / one comment value → a definition without its name, or a code. */
function pyDefault(raw, line, name) {
  const s = raw.trim();
  if (s === 'True' || s === 'False') return { type: 'boolean', value: s === 'True' };
  const n = numOf(s);
  if (n !== null) return { type: Number.isInteger(n) && !/[.eE]/.test(s) ? 'integer' : 'number', value: n };
  if (str(s) !== null) return { type: 'text', value: str(s) };
  if (s[0] === '(' && s.endsWith(')')) {
    const p = splitTop(s.slice(1, -1)).map(numOf);
    if (![3, 4].includes(p.length) || p.some((x) => x === null)) return err('bad_range', line, name);
    const [value, min, max, step] = p;
    if (!(min < max) || value < min || value > max || (p.length === 4 && !(step > 0))) return err('bad_range', line, name);
    return { type: p.every((x) => Number.isInteger(x)) ? 'integer' : 'number', value, min, max, ...(step ? { step } : {}) };
  }
  if (s[0] === '[' && s.endsWith(']')) {
    const o = splitTop(s.slice(1, -1)).map(str);
    if (!o.length || o.some((x) => x === null) || new Set(o).size !== o.length) return err('bad_default', line, name);
    return { type: 'select', value: o[0], options: o };
  }
  return err('bad_default', line, name);
}

function parsePython(text) {
  const m = /^def[ \t]+part[ \t]*\(/m.exec(text);
  if (!m) return err('no_part');
  const line = text.slice(0, m.index).split('\n').length;
  let i = m.index + m[0].length, d = 1, q = '';
  const start = i;
  for (; i < text.length && d > 0; i++) {
    const c = text[i];
    if (q) { if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--;
  }
  if (d !== 0) return err('bad_line', line);
  const parts = splitTop(text.slice(start, i - 1));
  const inputs = [], seen = new Set();
  for (const a of parts) {
    const eq = a.indexOf('=');
    const name = (eq < 0 ? a : a.slice(0, eq)).trim();
    if (!NAME.test(name)) return err('bad_name', line, name);
    if (eq < 0) return err('bad_default', line, name);   // every value needs a default
    if (seen.has(name)) return err('dup', line, name);
    seen.add(name);
    const d1 = pyDefault(a.slice(eq + 1), line, name);
    if (d1.ok === false) return d1;
    inputs.push({ key: name, ...d1 });
  }
  if (inputs.length > MAX_INPUTS) return err('too_many', line);
  return { ok: true, inputs };
}

const commentLine = { craft: /^\s*%\s*input\b(.*)$/, lua: /^\s*--\s*input\b(.*)$/ };
function parseComment(lang, text) {
  const inputs = [], seen = new Set();
  const lines = text.split('\n');
  for (let k = 0; k < lines.length; k++) {
    const raw = lines[k].replace(/\r$/, '');
    if (!raw.trim()) continue;
    const m = commentLine[lang].exec(raw);
    if (!m) { if (/^\s*(%|--)\s*input\b/.test(raw)) return err('bad_line', k + 1); break; }   // the block is leading lines only
    const mm = /^\s+([A-Za-z]\w*)\s*=\s*(.+)$/.exec(m[1]);
    if (!mm) return err('bad_line', k + 1);
    const name = mm[1];
    if (!NAME.test(name)) return err('bad_name', k + 1, name);
    if (seen.has(name)) return err('dup', k + 1, name);
    seen.add(name);
    let rest = mm[2].trim(), d1;
    const rg = /^(\S+)\s+in\s+(.+)$/.exec(rest);
    if (rg) {
      const val = rg[1], spec = rg[2].trim();
      if (spec.includes('|')) {   // a choice
        const o = spec.split('|').map((x) => x.trim());
        if (o.some((x) => !x) || !o.includes(val) || new Set(o).size !== o.length) return err('bad_default', k + 1, name);
        d1 = { type: 'select', value: val, options: o };
      } else {
        const r = /^(\S+?)\.\.(\S+?)(?:\s+step\s+(\S+))?$/.exec(spec);
        const [v, lo, hi, st] = [numOf(val), r && numOf(r[1]), r && numOf(r[2]), r && r[3] !== undefined ? numOf(r[3]) : undefined];
        if (!r || v === null || lo === null || hi === null || st === null || !(lo < hi) || v < lo || v > hi || (st !== undefined && !(st > 0))) return err('bad_range', k + 1, name);
        d1 = { type: [v, lo, hi].every(Number.isInteger) ? 'integer' : 'number', value: v, min: lo, max: hi, ...(st ? { step: st } : {}) };
      }
    } else if (rest === 'true' || rest === 'false') d1 = { type: 'boolean', value: rest === 'true' };
    else if (numOf(rest) !== null) d1 = { type: Number.isInteger(numOf(rest)) && !/[.eE]/.test(rest) ? 'integer' : 'number', value: numOf(rest) };
    else if (str(rest) !== null) d1 = { type: 'text', value: str(rest) };
    else return err('bad_default', k + 1, name);
    inputs.push({ key: name, ...d1 });
  }
  if (inputs.length > MAX_INPUTS) return err('too_many', 0);
  return { ok: true, inputs };
}

/** → { ok:true, inputs:[{ key, type, value, min?, max?, step?, options? }] } or { ok:false, code, line, name } */
export function parseDeclared(lang, text) {
  if (!LANGS.includes(lang) || typeof text !== 'string' || text.length > MAX_TEXT) return err('bad_line');
  return lang === 'python' ? parsePython(text) : parseComment(lang, text);
}

/** Values for the declared inputs: the stored one when it still fits, else the default. */
export function valuesFor(inputs, stored = {}) {
  const out = {};
  for (const d of inputs) {
    const v = Object.prototype.hasOwnProperty.call(stored, d.key) ? stored[d.key] : undefined;
    const good = d.type === 'boolean' ? typeof v === 'boolean' : d.type === 'text' ? typeof v === 'string' && v.length <= LIMITS.text : d.type === 'select' ? d.options.includes(v)
      : typeof v === 'number' && Number.isFinite(v) && (d.type !== 'integer' || Number.isInteger(v)) && (d.min === undefined || v >= d.min) && (d.max === undefined || v <= d.max);
    out[d.key] = good ? v : d.value;
  }
  return out;
}

const lit = (v) => (typeof v === 'string' ? JSON.stringify(v) : String(v));
/**
 * The source the sealed worker runs. Python: the text, then a call of part() with the values as keywords (so lines stay true).
 * CraftScript and Lua: one line of assignments put in front on the SAME line as the first line of text (lines stay true).
 */
export function sourceFor(lang, text, values, { preview = false } = {}) {
  const keys = Object.keys(values);
  // `preview` is a flag the script may read (true while a value is dragged: build coarser); a declared value of the same name wins
  if (lang === 'python') return text + '\n' + (Object.hasOwn(values, 'preview') ? '' : `preview = ${preview ? 'True' : 'False'}\n`) + '__result__ = part(' + keys.map((k) => `${k}=${typeof values[k] === 'boolean' ? (values[k] ? 'True' : 'False') : lit(values[k])}`).join(', ') + ')\n'
    + 'for __m in (__result__ if isinstance(__result__, (list, tuple)) else [__result__]):\n    if __m is not None:\n        cs.show(__m)\n';   // what part() returns is shown: the step takes the shown meshes
  return (Object.hasOwn(values, 'preview') ? '' : `preview = ${preview ? 'true' : 'false'}; `) + keys.map((k) => `${k} = ${lit(values[k])}; `).join('') + text;
}

/** The part parameters a script names with param('x') / param("x"). */
export const paramsRead = (text) => [...new Set([...String(text).matchAll(/\bparam\s*\(\s*(["'])([A-Za-z]\w*)\1\s*\)/g)].map((m) => m[2]))].sort();

const hash = (s) => {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + '.' + (h1 >>> 0).toString(36);
};
/** What a step is built from: language, text, op, input values and the part parameters it reads (to 1e-9). */
export function stampOf(f, params = {}) {
  const read = paramsRead(f.script.text).map((k) => [k, params[k] === undefined ? null : params[k]]);
  const inputs = Object.keys(f.inputs || {}).sort().map((k) => [k, f.inputs[k]]);
  return hash(JSON.stringify([f.script.lang, f.script.text, f.script.op, inputs, read], (k, v) => (typeof v === 'number' ? Math.round(v * 1e9) / 1e9 + 0 : v)));
}

/** A step's failure ({ code, line, message }) in the app's words. */
export const failWords = (fail) => t('scriptfeat.fail.' + (fail && fail.code), { where: fail && fail.line ? t('scriptfeat.where', { line: fail.line }) : '', message: fail && fail.message || '', name: fail && fail.message || '' });

/** The declared values of a step (parsed again from its text; nothing runs). */
export const declaredOf = (f) => { const p = parseDeclared(f.script.lang, f.script.text); return p.ok ? p.inputs : []; };

/** The shown meshes of a run (display commands { show:'mesh'|'model', value }) → plain { nodes, elems } triangle meshes. */
export function meshesFromDisplays(displays) {
  const out = [];
  for (const d of displays || []) {
    if (!d || !d.show) continue;
    const m = d.value && d.value.t === 'model' ? d.value.mesh : d.value;
    if (m && m.t === 'mesh' && m.kind === 'tri' && m.nodes && m.elems) out.push({ nodes: m.nodes, elems: m.elems });
  }
  return out;
}

/** Is a step due a run? (the same test planRuns makes; the page asks it before a rebuild so an unchanged part never starts a worker). */
export function needsRun(part, { params = {}, upTo = null } = {}) {
  const n = upTo === null ? part.features.length : Math.min(upTo, part.features.length);
  for (let i = 0; i < n; i++) {
    const f = part.features[i];
    if (!isScriptStep(f) || f.suppressed) continue;
    if (!parseDeclared(f.script.lang, f.script.text).ok) { if (!f.fail) return true; continue; }   // a bad declaration is said once
    if (!f.out && f.fail && f.stamp === stampOf(f, params)) continue;   // a failed step waits for a change
    if (f.stamp !== stampOf(f, params) || !f.out && !f.fail) return true;
  }
  return false;
}

/** After a rebuild: a step whose last run failed says so on its result (the kept shape stands). */
export function decorateScripts(part, regen) {
  if (!regen || !regen.results) return;
  for (const f of part.features) {
    if (!isScriptStep(f) || !f.fail) continue;
    const r = regen.results.get(f.id);
    if (r && r.status === 'ok') { r.warning = failWords(f.fail) + (f.out ? ' ' + t('scriptfeat.kept') : ''); r.scriptFailed = true; }
  }
}

export const isScriptStep = (f) => !!f && f.type === 'addonfeature' && f.addon === OWNER && f.kind === KIND && !!f.script;

/** A new step. `values` are checked against the declared inputs (unknown or misfitting ones fall back to the default). */
export function makeStep({ id, name = 'Script', lang, text, op = 'add', values = {} }) {
  const p = parseDeclared(lang, text);
  if (!p.ok) throw new Error('script-feature: ' + p.code);
  if (!MODES.includes(op)) throw new Error('script-feature: bad_op');
  return { id, type: 'addonfeature', name, addon: OWNER, kind: KIND, v: 1, label: name, addonName: name, by: '0', inputs: valuesFor(p.inputs, values), script: { lang, text, op } };
}

/** A runner's meshes ({ nodes: Float64Array|[] (3n), elems: Int32Array|[] (3 per triangle, 0-based) }) → cleanOut() input. */
export function toolsFrom(meshes, op) {
  const o = op === 'cut' ? 'cut' : 'add';   // 'new' bodies are added tools too: the kernel unions them, a body of their own is a later step
  return { tools: meshes.map((m) => ({ op: o, solid: { type: 'mesh', positions: Array.from(m.nodes), indices: Array.from(m.elems) } })) };
}

/**
 * Run the steps whose stamp changed. runner(source, { lang, timeoutMs }) → Promise<{ ok, error?: { message, line }, meshes? }>.
 * A failure or a time-out keeps the last good `out`, sets `fail` ({code, line, message}); nothing changed → no run. → { ran, skipped, changed }
 */
export async function planRuns(part, runner, { params = {}, timeoutMs = 20000, upTo = null } = {}) {
  const n = upTo === null ? part.features.length : Math.min(upTo, part.features.length);
  const res = { ran: 0, skipped: 0, changed: false };
  for (let i = 0; i < n; i++) {
    const f = part.features[i];
    if (!isScriptStep(f) || f.suppressed) continue;
    const p = parseDeclared(f.script.lang, f.script.text);
    if (!p.ok) { const fail = { code: p.code, line: p.line, message: p.name || '' }; if (JSON.stringify(f.fail) !== JSON.stringify(fail) || f.stamp !== 'bad') { f.fail = fail; f.stamp = 'bad'; res.changed = true; } continue; }   // a stamp that fits nothing: mending the text runs it
    const values = valuesFor(p.inputs, f.inputs);
    if (JSON.stringify(values) !== JSON.stringify(f.inputs)) { f.inputs = values; res.changed = true; }
    const stamp = stampOf(f, params);
    if (f.stamp === stamp && f.out) { res.skipped++; continue; }
    res.ran++;
    let r;
    try {
      let timer;
      const late = new Promise((ok) => { timer = setTimeout(() => ok({ ok: false, timeout: true }), timeoutMs); });
      r = await Promise.race([Promise.resolve(runner(sourceFor(f.script.lang, f.script.text, values), { lang: f.script.lang, timeoutMs })), late]);
      clearTimeout(timer);
    } catch (e) { r = { ok: false, error: { message: String(e && e.message || e).slice(0, 300), line: 0 } }; }
    let fail = null;
    if (r && r.timeout) fail = { code: 'timeout', line: 0, message: '' };
    else if (!r || !r.ok) fail = { code: 'error', line: Number.isInteger(r?.error?.line) ? r.error.line : 0, message: String(r?.error?.message || '').slice(0, 300) };
    else {
      try {
        if (!Array.isArray(r.meshes) || !r.meshes.length) fail = { code: 'no_shape', line: 0, message: '' };
        else { f.out = JSON.parse(JSON.stringify(cleanOut(toolsFrom(r.meshes, f.script.op)))); delete f.fail; }
      } catch (e) { fail = { code: 'too_much', line: 0, message: String(e.message).replace(/^features: /, '').slice(0, 300) }; }
    }
    if (fail) f.fail = fail;
    f.stamp = stamp;   // a failed build is not run again until something changes
    res.changed = true;
  }
  return res;
}

// ------------------------------------------------------------------------------------------------ files

export const FILE_KIND = 'pcfeature';
/** "Save feature as a file": the .pcfeature.json text of a step. */
export function toFile(f, { name, description = '' } = {}) {
  if (!isScriptStep(f)) throw new Error('script-feature: not_script');
  const p = parseDeclared(f.script.lang, f.script.text);
  return JSON.stringify({ kind: FILE_KIND, v: 1, name: String(name || f.name).slice(0, 60), description: String(description).slice(0, 300), lang: f.script.lang, text: f.script.text, op: f.script.op, declared: p.ok ? p.inputs : [] }, null, 1);
}
/** "Add script feature from a file": untrusted text → { name, description, lang, text, op, inputs } or { error: code }. Declared values are read again from the text. */
export function fromFile(raw) {
  let j;
  try { j = JSON.parse(raw); } catch { return { error: 'bad_json' }; }
  if (!j || j.kind !== FILE_KIND || j.v !== 1 || !LANGS.includes(j.lang) || typeof j.text !== 'string' || j.text.length > MAX_TEXT) return { error: 'bad_file' };
  const p = parseDeclared(j.lang, j.text);
  if (!p.ok) return { error: p.code, line: p.line };
  return { name: String(j.name || 'Script').replace(/[\u0000-\u001f<>]/g, ' ').slice(0, 60), description: String(j.description || '').replace(/[\u0000-\u001f<>]/g, ' ').slice(0, 300), lang: j.lang, text: j.text, op: MODES.includes(j.op) ? j.op : 'add', inputs: p.inputs };
}

/** part.js readPart (after readAddonFeature): the step's own fields from an untrusted file. need(cond, key) throws the app's message. */
export function readScriptFeature(f, g, need) {
  if (g.addon !== OWNER || g.kind !== KIND) return;
  const s = f.script;
  need(s && typeof s === 'object' && LANGS.includes(s.lang) && typeof s.text === 'string' && s.text.length <= MAX_TEXT && MODES.includes(s.op), 'addonfeat.file.bad_type');
  g.script = { lang: s.lang, text: s.text, op: s.op };
  if (f.fail && typeof f.fail === 'object') g.fail = { code: String(f.fail.code || '').slice(0, 20), line: Number.isInteger(f.fail.line) ? f.fail.line : 0, message: String(f.fail.message || '').slice(0, 300) };
}
