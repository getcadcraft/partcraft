/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-materials.js — cutting materials of the person's own (DOM-free; 0.16 MW.1038). A shop keeps its own table of cutting speeds and
 * chip loads in the browser, moves it as a JSON file, and picks one for a part. The part keeps a copy (setup.materialOwn) so it opens
 * anywhere; setup.material stays one of the six ready keys (the base) so an older build cuts with that one.
 * This is the CUTTING table only (not the density/strength material of the part).
 *
 *   record {name, base, vc (m/min), fzk, fzMin, fzMax (mm/tooth), drillVc (× vc), frk (mm/rev per mm), note}
 *   readMaterial(j) → clean record | null · newMaterial(base, name?) · materialOf(setup) → record the speeds use
 *   exportMaterials(list) · readMaterials(src) → {list, skipped, cut} (throws a worded Error for a file that is not ours)
 *   mergeMaterials(existing, incoming) · savedMaterials() · saveMaterial(rec, oldName) · removeMaterial(name)   key partcraft.cutmaterials
 *   materialLabel(m) → the words for a ready material or a record of the person's
 */
import { t } from './i18n.js';
import { MATERIALS } from './cam-tools.js';

export const CUTMAT_FORMAT = 'partcraft-cutting-materials';
export const CUTMAT_VERSION = 1;
export const CUTMAT_MAX = 200;
export const CUTMAT_BYTES = 1e6;
export const CUTMAT_KEY = 'partcraft.cutmaterials';
export const CUTMAT_LIMITS = { vc: [1, 2000], fzk: [0.0001, 0.1], fzMin: [0.0005, 2], fzMax: [0.0005, 2], drillVc: [0.05, 2], frk: [0.001, 0.2] };
const NUM_KEYS = ['vc', 'fzk', 'fzMin', 'fzMax', 'drillVc', 'frk'];
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);

/** One record, checked (out of range or no name → null; never a silent fix). */
export function readMaterial(j) {
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const name = clean(j.name, 60);
  if (!name || !Object.prototype.hasOwnProperty.call(MATERIALS, j.base)) return null;
  const out = { name, base: j.base };
  for (const k of NUM_KEYS) {
    const v = j[k], [lo, hi] = CUTMAT_LIMITS[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) return null;
    out[k] = v;
  }
  if (out.fzMin > out.fzMax) return null;
  out.note = clean(j.note, 200);
  return out;
}
/** A copy of a ready material as a record (a free name when `taken` lists the names in use). */
export function newMaterial(base = 'aluminum', name = '', taken = []) {
  const M = MATERIALS[base] || MATERIALS.aluminum, key = MATERIALS[base] ? base : 'aluminum';
  let n = clean(name, 60) || clean(t('mfg.cutmat.new_name', { name: M.label }), 60), k = 2;
  const stem = n;
  while (taken.includes(n)) n = clean(stem, 54) + ' ' + (k++);
  const r = { name: n, base: key };
  for (const f of NUM_KEYS) r[f] = M[f];
  r.note = '';
  return r;
}
/** The record the speeds use for a setup: the part's own copy, else the ready material. */
export function materialOf(setup) {
  const own = setup && setup.materialOwn ? readMaterial(setup.materialOwn) : null;
  if (own) return own;
  return MATERIALS[setup && setup.material] || MATERIALS.aluminum;
}
export const isOwn = (m) => !!m && typeof m.name === 'string' && typeof m.base === 'string';
/** The name to show: the person's own name, or the ready material's (translated) label. */
export const materialLabel = (m) => (m ? (isOwn(m) ? m.name : m.label) : '');
export const sameMaterial = (a, b) => !!a && !!b && a.name === b.name && a.base === b.base && NUM_KEYS.every((k) => a[k] === b[k]) && (a.note || '') === (b.note || '');

export function exportMaterials(list, name = '') {
  return JSON.stringify({ format: CUTMAT_FORMAT, version: CUTMAT_VERSION, name: clean(name, 80), materials: list.map(readMaterial).filter(Boolean) }, null, 1) + '\n';
}
/** A file (JSON text or an object) → {list, skipped (entries refused), cut (true when more than the limit)}. A file that is not ours, too big or newer throws a worded Error. */
export function readMaterials(src) {
  let j = src;
  if (typeof src === 'string') {
    if (src.length > CUTMAT_BYTES) throw new Error(t('mfg.cutmat.err.big'));
    try { j = JSON.parse(src); } catch { throw new Error(t('mfg.cutmat.err.json')); }
  }
  if (!j || typeof j !== 'object' || j.format !== CUTMAT_FORMAT) throw new Error(t('mfg.cutmat.err.format'));
  if (j.version !== CUTMAT_VERSION) throw new Error(j.version > CUTMAT_VERSION ? t('mfg.cutmat.err.newer') : t('mfg.cutmat.err.version'));
  if (!Array.isArray(j.materials)) throw new Error(t('mfg.cutmat.err.list'));
  const cut = j.materials.length > CUTMAT_MAX, list = [];
  let skipped = 0;
  for (const e of j.materials.slice(0, CUTMAT_MAX)) { const r = readMaterial(e); if (r) list.push(r); else skipped++; }
  return { list, skipped, cut };
}
export function mergeMaterials(existing, incoming) {
  const out = existing.slice(), added = [], replaced = [];
  for (const m of incoming) {
    const i = out.findIndex((x) => x.name === m.name);
    if (i >= 0) { out[i] = m; replaced.push(m); } else { out.push(m); added.push(m); }
  }
  return { materials: out.slice(0, CUTMAT_MAX), added, replaced };
}
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
export function savedMaterials(storage = store()) {
  try { const raw = storage && storage.getItem(CUTMAT_KEY); return raw ? readMaterials(raw).list : []; } catch { return []; }
}
const put = (list, storage) => { try { if (!storage) return false; storage.setItem(CUTMAT_KEY, exportMaterials(list)); return true; } catch { return false; } };
export function saveMaterial(rec, oldName = '', storage = store()) {
  const m = readMaterial(rec);
  if (!m) return false;
  let list = savedMaterials(storage);
  if (oldName && oldName !== m.name) list = list.filter((x) => x.name !== oldName);
  return put(mergeMaterials(list, [m]).materials, storage);
}
export function saveMaterials(incoming, storage = store()) {
  const r = mergeMaterials(savedMaterials(storage), incoming);
  return { ok: put(r.materials, storage), added: r.added.length, replaced: r.replaced.length };
}
export function removeMaterial(name, storage = store()) {
  const list = savedMaterials(storage), k = list.findIndex((x) => x.name === name);
  if (k < 0) return false;
  list.splice(k, 1);
  return put(list, storage);
}
