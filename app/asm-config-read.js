/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-config-read.js — a placed part's configuration, as the assembly file keeps it (0.14 MW.245; DOM-free, light).
 *
 *   asm.parts[pid].cfg (optional) = { name: <configuration name, '' = as saved>, family: <16 hex>, saved: { vars: { parameter: expression },
 *     feat?: { feature id: turned off }, active: <name> | null }, form?: values typed in the placed part's form (0.16 MW.1504, asm-form.js;
 *     saved.text then holds the own words and choices) }. No file version of its own: an older PartCraft reads the part as it is held.
 *   formWords(entry) → "len = 80, holes = 1": the values that differ, for the parts list
 *   The entry's `part` is the part WITH the configuration applied, so everything that reads asm.parts (building, the parts list, exports)
 *   sees the right size. `saved` is what the configuration changed, as the part was saved, so another configuration starts from the saved
 *   part and not from this one. Entries of one `family` are the same part in different configurations. A file with a named one is version 13.
 *
 *   readEntryCfg(raw) → a clean copy, or null            labelOf(entry) → "Bracket (M8)", or the entry's name
 *   restoreSaved(part, saved) → the part as it was saved (a new object)      baseOf(entry) → the saved part of an entry (a new object)
 *   hasName(entry) → the entry's part still has its configuration          missingConfigs(asm) → [{ pid, name }]
 */
import { applyPartParams } from './params-part.js';
import { cleanName } from './configs.js';

const MAX_KEYS = 2000, MAX_EXPR = 2000;
const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);

const goodName = (k) => /^[A-Za-z_]\w{0,63}$/.test(k) && k !== '__proto__';
function readForm(raw) {
  if (!obj(raw) || !obj(raw.vars)) return null;
  const vars = {};
  for (const [k, v] of Object.entries(raw.vars).slice(0, MAX_KEYS)) {
    if (!goodName(k) || !obj(v)) continue;
    if (typeof v.expr === 'string' && v.expr.length <= MAX_EXPR) vars[k] = { expr: v.expr };
    else if (typeof v.text === 'string' && v.text.length <= MAX_EXPR) vars[k] = { text: v.text };
  }
  const lost = [...new Set((Array.isArray(raw.lost) ? raw.lost : []).filter((n) => typeof n === 'string' && goodName(n)))].slice(0, 60);
  return Object.keys(vars).length || lost.length ? { vars, ...(lost.length ? { lost } : {}) } : null;
}

export const formWords = (entry) => Object.entries(entry.cfg?.form?.vars || {}).map(([n, v]) => `${n} = ${v.text ?? v.expr}`).join(', ');   // i18n-ignore: the part's own names and values

export function readEntryCfg(raw) {
  if (!obj(raw) || typeof raw.name !== 'string' || typeof raw.family !== 'string' || !/^[0-9a-f]{16}$/.test(raw.family) || !obj(raw.saved) || !obj(raw.saved.vars)) return null;
  const vars = Object.fromEntries(Object.entries(raw.saved.vars).slice(0, MAX_KEYS).filter(([k, v]) => /^[A-Za-z_]\w{0,63}$/.test(k) && k !== '__proto__' && typeof v === 'string' && v.length <= MAX_EXPR));
  const saved = { vars, active: typeof raw.saved.active === 'string' ? cleanName(raw.saved.active) : null };
  if (obj(raw.saved.text)) saved.text = Object.fromEntries(Object.entries(raw.saved.text).slice(0, MAX_KEYS).filter(([k, v]) => goodName(k) && typeof v === 'string' && v.length <= MAX_EXPR));
  if (obj(raw.saved.feat)) saved.feat = Object.fromEntries(Object.entries(raw.saved.feat).slice(0, MAX_KEYS).filter(([k, v]) => /^f\d{1,16}$/.test(k) && typeof v === 'boolean'));
  const form = readForm(raw.form);
  return { name: cleanName(raw.name), family: raw.family, saved, ...(form ? { form } : {}) };
}

export const labelOf = (entry) => (entry.cfg?.name ? `${entry.name} (${entry.cfg.name})` : entry.name);   // i18n-ignore: a name made of the part's and the configuration's own words

export function restoreSaved(part, saved) {
  const p = structuredClone(part);
  for (const [n, expr] of Object.entries(saved.vars)) { const v = p.params?.vars?.find((x) => x.name === n); if (v) v.expr = expr; }
  for (const [n, words] of Object.entries(saved.text || {})) { const v = p.params?.vars?.find((x) => x.name === n); if (v?.kind) v.text = words; }
  for (const f of p.features) if (saved.feat && Object.hasOwn(saved.feat, f.id)) { if (saved.feat[f.id]) f.suppressed = true; else delete f.suppressed; }
  if (p.configs) p.configs = { rows: p.configs.rows, active: p.configs.rows.some((r) => r.name === saved.active) ? saved.active : null };
  if (p.params) applyPartParams(p);
  return p;
}

export const baseOf = (entry) => (entry.cfg ? restoreSaved(entry.part, entry.cfg.saved) : structuredClone(entry.part));

export const hasName = (entry) => !entry.cfg?.name || !!entry.part.configs?.rows.some((r) => r.name === entry.cfg.name);

export const missingConfigs = (asm) => Object.entries(asm.parts).filter(([, e]) => !hasName(e)).map(([pid, e]) => ({ pid, name: e.cfg.name }));
