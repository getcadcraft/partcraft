/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pack.mjs — `.pcpack`: one zip with pack.json (format, name, version, the scripts in run order with their language and the
 * parameters each declares, the files to load by name, the limits, a SHA-256 of every file) and the files. Only the files named
 * are packed. The same files give the same bytes (stored zip, fixed dates). `run` and `check` unpack it to a temp folder, check
 * every hash and run the scripts in fresh processes (fresh.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const FORMAT = 1;
const LANGS = { '.craft': 'craft', '.m': 'craft', '.lua': 'lua', '.ts': 'ts', '.py': 'python', '.pcscript': 'pcscript' };
const LENGTH = /(?:\d|\.)\s*(mm|cm|in|ft|m|'|")(?![A-Za-z_])/, ANGLE = /(?:\d|\.)\s*(deg|rad)(?![A-Za-z_])/;
const sha = (b) => createHash('sha256').update(b).digest('hex');
export const langOf = (file) => LANGS[path.extname(file).toLowerCase()] || null;

/** A name a pack may hold: plain, no folder, no drive, not leading out. */
export const safeName = (n) => typeof n === 'string' && n.length > 0 && n.length <= 200 && !/[\\/:\u0000-\u001f]/.test(n) && n !== '.' && n !== '..';

/** What a .pcscript's `param` lines declare. env: { SC, PR, PP } → { part, params } */
export function declared(env, text, readFile) {
  const { SC, PR, PP } = env;
  const part = SC.scriptToPart(text, { readFile }).part;
  const p = part.params || PR.emptyParams();
  const values = PR.evaluateVars(p).values;
  const targets = part.params ? PP.partAdapter.targets(part) : new Map();
  const params = p.vars.map((v) => {
    const word = v.kind === 'word' || v.kind === 'choice';
    let unit = ANGLE.test(v.expr) ? 'angle' : LENGTH.test(v.expr) ? 'length' : null;
    if (!unit && !word) {
      const used = new RegExp(`(^|[^A-Za-z0-9_])${v.name}([^A-Za-z0-9_]|$)`);
      for (const [key, t] of targets) {
        const link = PP.linkOf(part, key);
        if (link && used.test(link.expr) && (t.kind === 'length' || t.kind === 'angle' || t.kind === 'count')) { unit = t.kind; break; }
      }
    }
    return {
      name: v.name, default: word ? v.text : v.expr, ...(word ? { kind: v.kind, ...(v.choices ? { choices: v.choices } : {}) } : { value: values.get(v.name) ?? null }),
      unit: word ? null : unit || 'number', ...(v.slider && !v.slider.stops ? { min: v.slider.min, max: v.slider.max } : v.slider ? { min: v.slider.min, max: v.slider.max, stops: v.slider.stops } : {}),
    };
  });
  return { part, params };
}

/** Is `value` right for a declared parameter? → null, or why not. `num` is the number it came to (null = not a plain number). */
export function refuseValue(d, value, num) {
  if (d.kind) return d.choices && !d.choices.includes(value) ? `${d.name} is one of: ${d.choices.join(', ')}.` : null;
  const len = LENGTH.test(value), ang = ANGLE.test(value);
  if ((ang && d.unit !== 'angle') || (len && d.unit !== 'length')) return `${d.name} is ${d.unit === 'number' || d.unit === 'count' ? 'a plain number' : d.unit === 'angle' ? 'an angle' : 'a length'}: "${value}" has the wrong unit.`;
  if (num !== null && d.min !== undefined && (num < d.min - 1e-12 || num > d.max + 1e-12)) return `${d.name} is from ${d.min} to ${d.max} (got ${value}).`;
  return null;
}

/** Plain-text file names a script reads that are not in the pack (a warning from `pack`). */
export function unnamed(text, lang, have) {
  const out = new Set();
  const re = lang === 'pcscript' ? /\bimport\b[^"'\n]*(["'])([^"'\n]+\.[A-Za-z0-9]{1,8})\1/g : /\b(?:load\w*|read\w*|csvread|fopen|h5read|open|importdata)\s*\(\s*(["'])([^"'\n]+\.[A-Za-z0-9]{1,8})\1/g;
  for (const m of text.matchAll(re)) if (!have.has(path.basename(m[2])) || m[2] !== path.basename(m[2])) out.add(m[2]);
  return [...out];
}

/** → { bytes, manifest, warnings }. args: scripts and data files in order; load: ['name=file']. Throws with words on a bad input. */
export function makePack(env, { files, load = [], name, version, limits, zipStored }) {
  const taken = new Map(), entries = [], scripts = [], warnings = [], loads = [];
  const add = (file) => {
    const base = path.basename(file), full = path.resolve(file);
    if (!safeName(base) || base === 'pack.json') throw new Error(`${file}: a pack cannot hold a file of that name.`);
    if (taken.has(base)) { if (taken.get(base) !== full) throw new Error(`Two files are named ${base}: a pack holds each name once.`); return base; }
    let data;
    try { data = fs.readFileSync(file); } catch (e) { throw new Error(`Cannot read ${file}: ${e.code === 'ENOENT' ? 'no such file' : e.message}`); }
    taken.set(base, full); entries.push({ name: base, data: new Uint8Array(data) });
    return base;
  };
  for (const f of files) {
    const base = add(f), lang = langOf(f);
    if (lang) scripts.push({ file: base, lang });
  }
  for (const a of load) {
    const i = a.indexOf('=');
    if (i <= 0) throw new Error(`--load takes name=file (got "${a}").`);
    loads.push({ name: a.slice(0, i), file: add(a.slice(i + 1)) });
  }
  if (!scripts.length) throw new Error('Name at least one script (.craft .lua .ts .py .pcscript).');
  for (const s of scripts) {
    const text = new TextDecoder().decode(entries.find((e) => e.name === s.file).data);
    if (s.lang === 'pcscript') {
      try { s.params = declared(env, text, (p) => fs.readFileSync(path.resolve(path.dirname(taken.get(s.file)), p), 'utf8')).params; }
      catch (e) { throw new Error(`${s.file}: ${e.errors ? e.errors.map((x) => `${x.line ?? ''}: ${x.message}`).join(' ') : e.message}`); }
    }
    for (const w of unnamed(text, s.lang, taken)) warnings.push(`${s.file} reads "${w}", which the pack does not hold under that name.`);
  }
  const manifest = {
    format: FORMAT, name, version, scripts, load: loads, limits,
    files: entries.map((e) => ({ name: e.name, sha256: sha(e.data), size: e.data.length })),
  };
  return { bytes: zipStored([{ name: 'pack.json', data: JSON.stringify(manifest, null, 1) + '\n' }, ...entries]), manifest, warnings };
}

/** Read and verify a pack: names, format, every hash. → { manifest, files: Map(name → bytes) }. readZip: meshimport.js. */
export async function readPack(file, readZip) {
  let bytes;
  try { bytes = new Uint8Array(fs.readFileSync(file)); } catch (e) { throw Object.assign(new Error(`Cannot read ${file}: ${e.code === 'ENOENT' ? 'no such file' : e.message}`), { usage: true }); }
  const bad = (why) => Object.assign(new Error(`${file}: ${why}`), { problem: true });
  let zip;
  try { zip = readZip(bytes); } catch { throw bad('not a pack (the zip cannot be read).'); }
  // the central directory as written: a name that leaves the folder is refused, not tidied
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && dv.getUint32(end, true) !== 0x06054b50) end--;
  const names = [];
  for (let i = 0, p = dv.getUint32(end + 16, true); i < dv.getUint16(end + 10, true); i++) {
    const n = dv.getUint16(p + 28, true);
    names.push(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + n)));
    p += 46 + n + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
  for (const n of names) if (!safeName(n)) throw bad(`refused: the zip holds "${n}", a path that leaves the pack's folder.`);
  if (new Set(names).size !== names.length) throw bad('refused: the zip holds a name twice.');
  if (!zip.has('pack.json')) throw bad('not a pack (no pack.json).');
  let m;
  try { m = JSON.parse(new TextDecoder().decode(await zip.get('pack.json')())); } catch { throw bad('pack.json cannot be read.'); }
  if (!m || m.format !== FORMAT) throw bad(`pack format ${m?.format} is not one this program reads (${FORMAT}).`);
  const list = Array.isArray(m.files) ? m.files : [];
  const listed = new Set(list.map((f) => f?.name));
  if (!safeName(m.name) || !Array.isArray(m.scripts) || !m.scripts.length || !Array.isArray(m.load)) throw bad('pack.json is not complete.');
  for (const n of names) if (n !== 'pack.json' && !listed.has(n)) throw bad(`refused: "${n}" is in the zip but not listed in pack.json.`);
  const files = new Map();
  for (const f of list) {
    if (!safeName(f?.name) || f.name === 'pack.json' || !zip.has(f.name)) throw bad(`refused: the file "${f?.name}" is missing or has a bad name.`);
    let data;
    try { data = await zip.get(f.name)(); } catch { throw bad(`refused: ${f.name} cannot be read from the zip.`); }
    if (sha(data) !== f.sha256) throw bad(`refused: ${f.name} was changed after the pack was made (its SHA-256 does not match).`);
    files.set(f.name, data);
  }
  for (const s of m.scripts) if (!files.has(s?.file) || langOf(s.file) !== s.lang) throw bad(`refused: the script "${s?.file}" is not a file of the pack.`);
  for (const l of m.load) if (!files.has(l?.file) || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(l.name || '')) throw bad(`refused: the loaded file "${l?.file}" is not a file of the pack.`);
  return { manifest: m, files };
}
