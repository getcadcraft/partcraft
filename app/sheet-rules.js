/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-rules.js — 0.17 ORS4.30: named sheet rules of your own (material, thickness, inside radius, K-factor or bend table,
 * relief). DOM-free. The list is kept in the browser's store (localStorage 'partcraft.sheetRules'), never on an account or a
 * server. Picking a rule on a part copies its figures into the part, which therefore opens the same without the list. The
 * list is empty until you add to it: no thickness, gauge or allowance figure comes with PartCraft.
 *
 *   rule = { name, material, t, r, k, table?, relief, reliefWidth }
 *   on a Base flange or Convert feature: rule: { name, material, relief, reliefWidth } (what later flanges start with)
 */
export const STORE_KEY = 'partcraft.sheetRules';
export const MAX_RULES = 100;
export const MAX_NAME = 60;
const RELIEF_KINDS = ['rect', 'slit', 'none'];

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const words = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().replace(/\s+/g, ' ').slice(0, MAX_NAME) : '');

/** The part of a rule a feature keeps: cleaned, or null. */
export function cleanRuleTag(o) {
  if (!o || typeof o !== 'object') return null;
  const name = words(o.name);
  if (!name) return null;
  const out = { name, material: words(o.material) };
  if (typeof o.relief === 'string' && RELIEF_KINDS.includes(o.relief) && num(o.reliefWidth, 0.01, 100)) { out.relief = o.relief; out.reliefWidth = o.reliefWidth; }
  return out;
}

/** A whole rule, cleaned, or null. `cleanTable` is sheetmetal.js's. */
export function cleanRule(o, cleanTable) {
  const tag = cleanRuleTag(o);
  if (!tag || !num(o.t, 0.01, 100) || !num(o.r, 0, 1000) || !num(o.k, 0, 1)) return null;
  const out = { ...tag, t: o.t, r: o.r, k: o.k };
  const table = o.table ? cleanTable(o.table) : null;
  if (table) out.table = table;
  return out;
}

/** The kept list, sorted by name; a damaged entry is left out. */
export function loadRules(storage, cleanTable) {
  try {
    const list = JSON.parse(storage.getItem(STORE_KEY) || '[]');
    return Array.isArray(list) ? list.map((r) => cleanRule(r, cleanTable)).filter(Boolean).slice(0, MAX_RULES).sort((a, b) => a.name.localeCompare(b.name)) : [];
  } catch { return []; }
}
function keep(storage, list) { try { storage.setItem(STORE_KEY, JSON.stringify(list)); return true; } catch { return false; } }

/** Add a rule, or replace the one of the same name → { ok, list, why?: 'bad' | 'full' | 'store' }. */
export function saveRule(storage, rule, cleanTable) {
  const clean = cleanRule(rule, cleanTable), list = loadRules(storage, cleanTable);
  if (!clean) return { ok: false, why: 'bad', list };
  const rest = list.filter((r) => r.name !== clean.name);
  if (rest.length >= MAX_RULES) return { ok: false, why: 'full', list };
  const next = [...rest, clean].sort((a, b) => a.name.localeCompare(b.name));
  return keep(storage, next) ? { ok: true, list: next } : { ok: false, why: 'store', list };
}
export function removeRule(storage, name, cleanTable) {
  const next = loadRules(storage, cleanTable).filter((r) => r.name !== name);
  keep(storage, next);
  return next;
}

/** The rule a feature's own figures make, under a name and material. */
export const ruleFrom = (f, t, { name, material, relief, reliefWidth }) => ({ name, material, t, r: f.r, k: f.k, ...(f.table ? { table: f.table } : {}), relief, reliefWidth });

/** Copy a rule's figures into a Base flange (thickness too) or a Convert (whose thickness is the solid's own). */
export function applyRule(f, rule) {
  if (f.type === 'sheetbase' || f.type === 'sheetloft' || (f.type === 'sheetroll' && f.t !== undefined)) f.t = rule.t;
  f.r = rule.r; f.k = rule.k;
  if (rule.table) f.table = { kind: rule.table.kind, rows: rule.table.rows.map((row) => [...row]) }; else delete f.table;
  f.rule = cleanRuleTag(rule);
}
