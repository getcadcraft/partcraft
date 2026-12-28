/* SPDX-License-Identifier: Apache-2.0 */
/**
 * project-policy.js — 0.16 MW.1080: a design policy kept in the project folder (Documents). DOM-free, no words.
 * The file `partcraft-policy.json` at the top of the folder:
 *   { app: 'PartCraft', kind: 'design-policy', version: 1, mode: 'suggested' | 'required', by, at, defaults: <a new-design-defaults record> }
 *
 *   readPolicy(text)                      → { mode, by, at, defaults } or null (wrong app or kind, a newer version, damaged defaults)
 *   policyText({ mode, by, defaults, at })→ the file's text
 *   diff(part, rec, { grid, settings })   → [{ key, want, has, local? }]  only keys the policy holds; the Sketching ticks and the grid
 *                                           switch belong to the computer: listed with local: true, never counted against a design
 *   differs(list)                         → the entries that are the design's own
 *   diffWords(d, { t, unit })             → one plain line ("Units: inches, the policy asks for millimeters")
 */
import * as N from './new-design-defaults.js';
import { readUnits } from './drawing-units.js';
import { ww } from './weld-std-words.js';   // MW.1605

export const FILE = 'partcraft-policy.json';
export const VERSION = 1;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

export function readPolicy(text) {
  let o;
  try { o = JSON.parse(typeof text === 'string' ? text : new TextDecoder().decode(text)); } catch { return null; }
  if (!isObj(o) || o.app !== 'PartCraft' || o.kind !== 'design-policy') return null;
  if (typeof o.version !== 'number' || o.version > VERSION || o.version < 1) return null;
  if (o.mode !== 'suggested' && o.mode !== 'required') return null;
  const defaults = N.clean(o.defaults);
  if (!defaults) return null;
  return { mode: o.mode, by: typeof o.by === 'string' ? o.by.slice(0, 120) : '', at: typeof o.at === 'string' ? o.at.slice(0, 40) : '', defaults };
}

export function policyText({ mode, by = '', defaults, at } = {}) {
  const d = N.clean(defaults);
  if (!d) throw new Error('policy: no valid defaults');
  return JSON.stringify({ app: 'PartCraft', kind: 'design-policy', version: VERSION, mode: mode === 'required' ? 'required' : 'suggested', by: String(by || ''), at: at || new Date().toISOString(), defaults: d }, null, 2) + '\n';
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const unitKey = (u) => { const r = readUnits(u, true); return r ? JSON.stringify(r) : null; };

/** The keys the policy holds, compared with the design's own record. A key the policy lacks is not compared. */
export function diff(part, rec, { grid = false, settings = {} } = {}) {
  const want = N.clean(rec);
  if (!want) return [];
  const has = N.take(part, { grid, settings }) || { v: 1 };
  const out = [];
  for (const k of ['sizeUnits', 'measureUnits', 'material', 'printClearance', 'sketchGrid', 'weldStandard']) {
    if (k === 'sizeUnits' || k === 'measureUnits') {   // absent = millimeters / the same as the size, as applyPart treats it
      if (unitKey(want[k]) !== unitKey(has[k])) out.push({ key: k, want: want[k] ?? null, has: has[k] ?? null });
      continue;
    }
    if (want[k] === undefined) continue;
    if (k === 'material') { if (!has.material || has.material.name !== want.material.name || has.material.density !== want.material.density) out.push({ key: k, want: want[k], has: has[k] ?? null }); continue; }
    if (!same(want[k], has[k])) out.push({ key: k, want: want[k], has: has[k] ?? null });
  }
  for (const k of ['grid', ...N.TICKS]) if (want[k] !== undefined && want[k] !== has[k]) out.push({ key: k, want: want[k], has: has[k], local: true });
  return out;
}

export const differs = (list) => list.filter((d) => !d.local);

/** One plain line for an entry. env: { t, unit(rec|null) → the unit's name }; the caller's language strings (keys ndd.pol.diff.*). */
export function diffWords(d, { t, unit }) {
  const k = d.key;
  if (k === 'sizeUnits' || k === 'measureUnits') return t('ndd.pol.diff.' + k.toLowerCase(), { has: unit(d.has), want: unit(d.want) });
  if (k === 'weldStandard') return ww('mw1605.policy_diff', { has: ww('mw1605.' + (d.has || 'none')), want: ww('mw1605.' + d.want) });   // MW.1605
  if (k === 'material') return t('ndd.pol.diff.material', { has: d.has ? d.has.name : t('ndd.pol.none'), want: d.want.name });
  if (k === 'printClearance') return t('ndd.pol.diff.printclearance', { has: d.has === null || d.has === undefined ? t('ndd.pol.none') : d.has + ' mm', want: d.want + ' mm' });
  if (k === 'sketchGrid') return t('ndd.pol.diff.sketchgrid', { has: d.has ? d.has.step + ' mm' : t('ndd.pol.none'), want: d.want.step + ' mm' });
  return t('ndd.pol.diff.' + k.toLowerCase(), { has: d.has ? t('ndd.pol.on') : t('ndd.pol.off'), want: d.want ? t('ndd.pol.on') : t('ndd.pol.off') });
}
