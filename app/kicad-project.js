/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kicad-project.js — a whole circuit board project (a folder read with its sub-folders, or one zip): which board to open, and where each part model
 * the board names is (MW.1423). DOM-free; test-kicad-project.mjs drives it in Node. The screens are in kicad-project-ui.js.
 * Our own design from the public file format: a footprint names a model by path, often with a variable in front of it (${KIPRJMOD} is the project's
 * own folder). Nothing outside the picked files is ever read: a path is only matched against them.
 *
 *   file = { path, size, bytes() }        path is relative to the picked folder or zip, with "/"
 *   filesFromZip(bytes)                  → [file]  (throws MeshError: err.code names the reason)
 *   findProject(files, { prefer? })      → { project: file | null, boards: [{ file, root, name, preferred }] }   root ends with "/" or is ""
 *   makeResolver(files, root)            → resolve(modelPath) → { name: file path, how: 'path' | 'name' } | null
 */
import * as MI from './meshimport.js';
import { modelKey } from './kicad-models.js';

export const MAX_ENTRIES = 20000;   // names looked at in a folder or a zip
export const MAX_DEPTH = 12;        // folder levels walked

export const isBoard = (n) => /\.kicad_pcb$/i.test(n);
export const isProject = (n) => /\.kicad_pro$/i.test(n);
export const isModel = (n) => /\.(step|stp|wrl|x3d)$/i.test(n);
export const isWanted = (n) => isBoard(n) || isProject(n) || isModel(n);
/** Backups, autosaves and archive leftovers are never taken for the board or a model. */
export const isJunk = (p) => /(^|\/)(__MACOSX|[^/]*-backups)\//i.test(p) || /(^|\/)(\._|_autosave-|~)[^/]*$/i.test(p);

/** Path segments with "." and ".." worked out ("/" or "\"); null when ".." climbs above the start. */
export function segments(p) {
  const out = [];
  for (const s of String(p).replace(/[\u0000-\u001f]/g, '').split(/[\\/]+/)) {
    if (!s || s === '.') continue;
    if (s === '..') { if (!out.length) return null; out.pop(); continue; }
    out.push(s);
  }
  return out;
}

export async function filesFromZip(bytes) {
  const map = MI.readZip(bytes);
  const out = [];
  for (const [entry, read] of map) {
    if (out.length >= MAX_ENTRIES) break;
    const segs = segments(entry);
    if (!segs || !segs.length || /[\\/]$/.test(entry)) continue;
    const path = segs.join('/');
    if (isWanted(path) && !isJunk(path)) out.push({ path, size: 0, bytes: read });
  }
  return out;
}

const dirOf = (p) => p.slice(0, p.lastIndexOf('/') + 1);
const baseOf = (p) => p.slice(p.lastIndexOf('/') + 1);
const stemOf = (p) => baseOf(p).replace(/\.[^.]*$/, '');
const depth = (p) => p.split('/').length;
const byPlace = (a, b) => depth(a.path) - depth(b.path) || a.path.localeCompare(b.path);

export function findProject(files, { prefer = '' } = {}) {
  const kept = files.filter((f) => !isJunk(f.path));
  const pros = kept.filter((f) => isProject(f.path)).sort(byPlace);
  const project = pros.find((f) => prefer && baseOf(f.path).toLowerCase() === prefer.toLowerCase()) || pros[0] || null;
  const proDir = project ? dirOf(project.path) : null;
  const boards = kept.filter((f) => isBoard(f.path)).map((file) => {
    const dir = dirOf(file.path);
    const own = pros.some((p) => dirOf(p.path) === dir);
    const root = own ? dir : project && dir.startsWith(proDir) ? proDir : dir;   // the folder of the board's project file, else of the board
    return { file, root, name: baseOf(file.path), preferred: !!project && dir === proDir && stemOf(file.path).toLowerCase() === stemOf(project.path).toLowerCase() };
  }).sort((a, b) => Number(b.preferred) - Number(a.preferred) || byPlace(a.file, b.file));
  return { project, boards };
}

const RANK = (n) => (/\.(step|stp)$/i.test(n) ? 0 : /\.wrl$/i.test(n) ? 1 : 2);   // STEP, then .wrl, then .x3d

export function makeResolver(files, root = '') {
  const models = files.filter((f) => isModel(f.path) && !isJunk(f.path));
  const list = models.map((f, i) => {
    const segs = f.path.split('/');
    segs[segs.length - 1] = stemOf(f.path);   // compared without the extension
    return { path: f.path, segs, lower: segs.map((s) => s.toLowerCase()), rank: RANK(f.path), under: f.path.startsWith(root), i };
  });
  const best = (hits) => hits.sort((a, b) => a.rank - b.rank || Number(b.under) - Number(a.under) || a.segs.length - b.segs.length || a.i - b.i)[0].path;
  /** Files whose last segments are `want` (whole = the whole path, not only its end): the case as given first, then any case. */
  const find = (want, whole) => {
    const fits = (segs, w) => (whole ? segs.length === w.length : segs.length >= w.length) && w.every((s, k) => segs[segs.length - w.length + k] === s);
    let hits = list.filter((m) => fits(m.segs, want));
    if (!hits.length) { const low = want.map((s) => s.toLowerCase()); hits = list.filter((m) => fits(m.lower, low)); }
    return hits.length ? best(hits) : null;
  };
  const noExt = (segs) => [...segs.slice(0, -1), stemOf(segs[segs.length - 1])];
  return function resolve(modelPath) {
    const raw = String(modelPath);
    const v = /^\s*(?:\$\{([^}]*)\}|\$\(([^)]*)\))/.exec(raw);
    const variable = v ? (v[1] ?? v[2]) : null;
    const rest = v ? raw.slice(v[0].length) : raw;
    const absolute = !v && /^([A-Za-z]:|[\\/])/.test(raw);
    // the project folder variable, or a relative path: from the project root
    if (variable === 'KIPRJMOD' || (variable === null && !absolute)) {
      const at = segments(root + rest.replace(/^[\\/]+/, ''));
      if (at && at.length) { const hit = find(noExt(at), true); if (hit) return { name: hit, how: 'path' }; }
    }
    // the longest end of the path that fits a file: at least a folder and a name (a name alone is the next rule)
    const tail = segments(rest.replace(/^[A-Za-z]:/, '').split(/[\\/]+/).filter((s) => s !== '..' && s !== '.').join('/'));
    if (tail && tail.length > 1) {
      const want = noExt(tail);
      for (let n = want.length; n >= 2; n--) { const hit = find(want.slice(-n), false); if (hit) return { name: hit, how: 'path' }; }
    }
    // by name, as with picked files: a STEP file first, then the first in the list
    const key = modelKey(raw);
    const named = list.filter((m) => modelKey(m.path) === key).sort((a, b) => a.rank - b.rank || a.i - b.i);
    return named.length ? { name: named[0].path, how: 'name' } : null;
  };
}
