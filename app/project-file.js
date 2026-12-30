/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — DOM-free library: its literals are file data and codes; every word a person reads comes from the app (t()). */
/**
 * project-file.js — 0.16 MW.1435: a project file in the project folder (Documents) that names the designs and STEP files. DOM-free, no words.
 * The file `partcraft-project.json` at the top of the folder:
 *   { app: 'PartCraft', kind: 'project', version: 1, name, note, at, files: [{ path, kind, bytes, sha256, added }] }
 * Two-space JSON with a final newline, files sorted by path, so the text is stable under version control.
 *
 *   readProject(text)            → the record, or null (wrong app or kind, a newer version, a damaged list). Unknown keys are kept.
 *   newerProject(text)           → { name, count } when a newer build wrote the file, else null
 *   newProject(name)             → an empty record
 *   projectText(rec)             → the file's text
 *   scan(fsx, opts)              → { ok: true, files: [{ path, kind, bytes, sha256 }], other: [paths] } | { ok: false, code }
 *                                  `other` = .json files that are not PartCraft designs (they are not named)
 *   check(rec, fsx, opts)        → { ok: true, gone, changed, unnamed, other } | { ok: false, code }
 *   update(rec, fsx, opts)       → { ok: true, rec } | { ok: false, code }: the record brought up to date; name and note stay
 *   freeName(fsx, rel)           → rel when nothing is there, else "name (2).ext", "(3)" … (also when only the capitals differ)
 *   addFiles(fsx, rec, items, opts) → { rec, added: [{ from, path, renamed }], skipped: [names], stopped }
 *                                  items = [{ name, bytes: Uint8Array | () => Promise<Uint8Array> }]; never writes over a file
 *   writeProject(fsx, rec)       writes the project file, unless the one there is of a newer version (throws { code: 'newer' })
 *   opts: { cancelled(), onProgress(done, total), now, limits }
 */
import { cleanRel, VAULT_DIR } from './vault/vault-fs.js';
import { listFolder } from './vault/vault-list.js';
import { isLockPath } from './vault/vault-backup.js';
import { vaultFacts } from './vault-facts.js';
import { FILE as POLICY_FILE } from './project-policy.js';

export const FILE = 'partcraft-project.json';
export const VERSION = 1;
export const SCAN_KINDS = ['part', 'assembly', 'step'];
export const HASH_LIMITS = { files: 5000, bytes: 200 * 1024 * 1024 };

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const decode = (v) => (typeof v === 'string' ? v : new TextDecoder().decode(v));
const isStep = (p) => /\.(step|stp)$/i.test(p);

function parse(text) {
  let o;
  try { o = JSON.parse(decode(text).replace(/^\uFEFF/, '')); } catch { return null; }
  return isObj(o) && o.app === 'PartCraft' && o.kind === 'project' && typeof o.version === 'number' ? o : null;
}

const safePath = (p) => { try { return typeof p === 'string' && cleanRel(p) === p; } catch { return false; } };

export function readProject(text) {
  const o = parse(text);
  if (!o || o.version < 1 || o.version > VERSION || !Array.isArray(o.files)) return null;
  const seen = new Set();
  const files = [];
  for (const f of o.files) {
    if (!isObj(f) || !safePath(f.path) || seen.has(f.path) || !Number.isFinite(f.bytes) || f.bytes < 0) return null;
    seen.add(f.path);
    files.push({ ...f, kind: str(f.kind, 20) || 'file', sha256: str(f.sha256, 64), added: str(f.added, 40) });
  }
  return { ...o, name: str(o.name, 200), note: str(o.note, 4000), at: str(o.at, 40), files };
}

export function newerProject(text) {
  const o = parse(text);
  if (!o || !(o.version > VERSION)) return null;
  return { name: str(o.name, 200), count: Array.isArray(o.files) ? o.files.length : 0 };
}

export const newProject = (name, now = new Date().toISOString()) => ({ app: 'PartCraft', kind: 'project', version: VERSION, name: str(name, 200), note: '', at: now, files: [] });

export function projectText(rec) {
  const { app, kind, version, name, note, at, files, ...rest } = rec;
  const list = [...(files || [])].sort((a, b) => cmp(a.path, b.path)).map((f) => {
    const { path, kind: k, bytes, sha256, added, ...more } = f;
    return { path: cleanRel(path), kind: k, bytes, sha256: sha256 || '', added: added || '', ...more };
  });
  return JSON.stringify({ app: 'PartCraft', kind: 'project', version: VERSION, name: str(name, 200), note: str(note, 4000), at: str(at, 40), files: list, ...rest }, null, 2) + '\n';
}

export async function hashOf(bytes) {
  const d = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** What a file is: 'part' | 'assembly' | 'step', or null. A design is told by vault-facts.js (the file list's reader). */
function kindFor(path, bytes) {
  if (isStep(path)) return 'step';
  if (!/\.partcraft(-asm)?\.json$/i.test(path)) return null;
  if (bytes && !vaultFacts(path, bytes)) return null;   // no bytes: too large to read, the name is all there is
  return /\.partcraft-asm\.json$/i.test(path) ? 'assembly' : 'part';
}

/** Every file of the folder (vault-list.js's walker: no .ccvault, no lock files) without our own two files: path → size. */
async function folderFiles(fsx) {
  const r = await listFolder(fsx);
  if (!r.ok) return r;
  const map = new Map();
  for (const row of r.rows) {
    const path = row.folder ? row.folder + '/' + row.name : row.name;
    if (path === FILE || path === POLICY_FILE) continue;
    map.set(path, row.size);
  }
  return { ok: true, map };
}

/** One file's size and fingerprint; bytes are read only up to the limit, and only `limits.files` files are fingerprinted. */
async function look(fsx, path, size, budget, limits) {
  const tooBig = Number.isFinite(size) && size > limits.bytes;
  const bytes = tooBig ? null : await fsx.read(path);
  const n = bytes ? bytes.length : (Number.isFinite(size) ? size : 0);
  let sha256 = '';
  if (bytes && bytes.length <= limits.bytes && budget.hashed < limits.files) { sha256 = await hashOf(bytes); budget.hashed++; }
  return { bytes, size: n, sha256 };
}

export async function scan(fsx, { kinds = SCAN_KINDS, limits = HASH_LIMITS, cancelled, onProgress } = {}) {
  const all = await folderFiles(fsx);
  if (!all.ok) return all;
  const wanted = [...all.map.keys()].filter((p) => isStep(p) || /\.json$/i.test(p)).sort(cmp);
  const files = [], other = [], budget = { hashed: 0 };
  for (let i = 0; i < wanted.length; i++) {
    if (cancelled?.()) return { ok: false, code: 'cancelled' };
    onProgress?.(i, wanted.length);
    const path = wanted[i];
    if (!isStep(path) && !/\.partcraft(-asm)?\.json$/i.test(path)) { other.push(path); continue; }
    const f = await look(fsx, path, all.map.get(path), budget, limits);
    const kind = kindFor(path, f.bytes);
    if (!kind) { other.push(path); continue; }
    if (kinds.includes(kind)) files.push({ path, kind, bytes: f.size, sha256: f.sha256 });
  }
  onProgress?.(wanted.length, wanted.length);
  return { ok: true, files, other };
}

export async function check(rec, fsx, opts = {}) {
  const { limits = HASH_LIMITS, cancelled, onProgress } = opts;
  const s = await scan(fsx, opts);
  if (!s.ok) return s;
  const all = await folderFiles(fsx);
  if (!all.ok) return all;
  const found = new Map(s.files.map((f) => [f.path, f]));
  const named = new Set(rec.files.map((f) => f.path));
  const gone = [], changed = [], budget = { hashed: 0 };
  for (let i = 0; i < rec.files.length; i++) {
    if (cancelled?.()) return { ok: false, code: 'cancelled' };
    onProgress?.(i, rec.files.length);
    const f = rec.files[i];
    if (!all.map.has(f.path)) { gone.push(f.path); continue; }
    let now = found.get(f.path);
    if (!now) { const x = await look(fsx, f.path, all.map.get(f.path), budget, limits); now = { bytes: x.size, sha256: x.sha256 }; }
    if (now.bytes !== f.bytes || (f.sha256 && now.sha256 && now.sha256 !== f.sha256)) changed.push(f.path);
  }
  return { ok: true, gone, changed, unnamed: s.files.filter((f) => !named.has(f.path)).map((f) => f.path), other: s.other.filter((p) => !named.has(p)) };
}

export async function update(rec, fsx, opts = {}) {
  const { limits = HASH_LIMITS, cancelled, now = new Date().toISOString() } = opts;
  const s = await scan(fsx, opts);
  if (!s.ok) return s;
  const all = await folderFiles(fsx);
  if (!all.ok) return all;
  const old = new Map(rec.files.map((f) => [f.path, f]));
  const files = s.files.map((f) => ({ ...old.get(f.path), ...f, added: old.get(f.path)?.added || now }));
  // a file named here that is not a design or a STEP file (added by hand through Add files) stays named while it is there
  const have = new Set(files.map((f) => f.path)), budget = { hashed: 0 };
  for (const f of rec.files) {
    if (cancelled?.()) return { ok: false, code: 'cancelled' };
    if (have.has(f.path) || !all.map.has(f.path)) continue;
    const x = await look(fsx, f.path, all.map.get(f.path), budget, limits);
    files.push({ ...f, bytes: x.size, sha256: x.sha256 });
  }
  return { ok: true, rec: { ...rec, at: now, files: files.sort((a, b) => cmp(a.path, b.path)) } };
}

const SUFFIXES = ['.partcraft-asm.json', '.partcraft.json'];
function splitName(name) {
  const low = name.toLowerCase();
  for (const s of SUFFIXES) if (low.endsWith(s) && name.length > s.length) return [name.slice(0, -s.length), name.slice(-s.length)];
  const i = name.lastIndexOf('.');
  return i > 0 ? [name.slice(0, i), name.slice(i)] : [name, ''];
}

/** The folders of `dir` written the way they already are on disk (a folder that differs only in capitals is the same folder). */
async function realDir(fsx, dir) {
  let at = '';
  for (const part of dir ? cleanRel(dir).split('/') : []) {
    const list = await fsx.list(at);
    const hit = list.find((e) => e.dir && e.name === part) || list.find((e) => e.dir && e.name.toLowerCase() === part.toLowerCase());
    at = at ? at + '/' + (hit?.name || part) : (hit?.name || part);
  }
  return at;
}

export async function freeName(fsx, rel) {
  const clean = cleanRel(rel), cut = clean.lastIndexOf('/');
  const dir = await realDir(fsx, cut < 0 ? '' : clean.slice(0, cut)), name = clean.slice(cut + 1);
  const taken = new Set((await fsx.list(dir)).map((e) => e.name.toLowerCase()));
  const [stem, ext] = splitName(name);
  let out = name;
  for (let n = 2; taken.has(out.toLowerCase()); n++) out = stem + ' (' + n + ')' + ext;
  return dir ? dir + '/' + out : out;
}

/** Write bytes as a new file. Where the folder has a real exclusive create it is used; else the name is asked again just before. */
async function writeNew(fsx, rel, bytes) {
  for (let tries = 0; tries < 50; tries++) {
    const path = await freeName(fsx, rel);
    if (fsx.kind === 'node' || fsx.kind === 'memory') { if (await fsx.create(path, bytes)) return path; continue; }
    if (fsx.stat && await fsx.stat(path)) continue;
    try { await fsx.write(path, bytes); } catch (e) {
      try { await fsx.remove(path); } catch { /* the half file stays; the name was free, so nothing was lost */ }
      throw e;
    }
    return path;
  }
  throw Object.assign(new Error('project: no free name for ' + rel), { code: 'no_name' });
}

export async function writeProject(fsx, rec) {
  const there = await fsx.read(FILE);
  if (there && newerProject(there)) throw Object.assign(new Error('project: written by a newer version'), { code: 'newer' });
  await fsx.write(FILE, projectText(rec));
}

export async function addFiles(fsx, rec, items, { sub = '', cancelled, onProgress, now = new Date().toISOString(), limits = HASH_LIMITS } = {}) {
  const there = await fsx.read(FILE);
  if (there && newerProject(there)) throw Object.assign(new Error('project: written by a newer version'), { code: 'newer' });
  const trimmed = String(sub || '').replace(/\\/g, '/').trim().replace(/\/+$/, '');
  const dir = trimmed ? cleanRel(trimmed) : '';
  if (dir && dir.split('/')[0].toLowerCase() === VAULT_DIR) throw Object.assign(new Error('project: that folder is Documents\' own'), { code: 'outside' });
  const added = [], skipped = [], entries = [];
  let stopped = false;
  try {
    for (let i = 0; i < items.length; i++) {
      if (cancelled?.()) { stopped = true; break; }
      onProgress?.(i, items.length);
      const from = String(items[i].name || '');
      const name = from.replace(/\\/g, '/').split('/').pop();
      const rel = dir ? dir + '/' + name : name;
      if (!safePath(rel) || isLockPath(rel) || (!dir && name.toLowerCase() === VAULT_DIR)) { skipped.push(from); continue; }
      const bytes = typeof items[i].bytes === 'function' ? await items[i].bytes() : items[i].bytes;
      const path = await writeNew(fsx, rel, bytes);
      added.push({ from, path, renamed: path.slice(path.lastIndexOf('/') + 1) !== name });
      entries.push({ path, kind: kindFor(path, bytes) || 'file', bytes: bytes.length, sha256: bytes.length <= limits.bytes ? await hashOf(bytes) : '', added: now });
    }
    if (!entries.length) return { rec, added, skipped, stopped };
    const fresh = new Set(entries.map((f) => f.path));
    const next = { ...rec, at: now, files: [...rec.files.filter((f) => !fresh.has(f.path)), ...entries].sort((a, b) => cmp(a.path, b.path)) };
    await writeProject(fsx, next);   // last, once
    return { rec: next, added, skipped, stopped };
  } catch (e) {
    throw Object.assign(e, { added });   // what did arrive; the old project file is as it was
  }
}
