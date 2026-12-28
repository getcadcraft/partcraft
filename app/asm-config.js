/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-config.js — placing a part in one of its configurations, and changing it later (0.14 MW.245; DOM-free). The part file is never
 * changed: the assembly's own copy of the part takes the row's values (asm-config-read.js says how it is kept).
 *
 *   canPick(part) → the part has more than one configuration
 *   choices(part) → [{ name ('' = as saved), refused: [words] }]   the one the part shows now first; a row the part's rules refuse (or
 *       that cannot be built) says why and cannot be picked
 *   insertConfigured(asm, source, name, { place }) → instance     source = { name, part, cfg?, … } (a part file or an entry already here)
 *   setConfig(asm, instId, name) → [instance ids changed]         a pattern changes as a whole; joints keep their faces and holes
 *   followEdit(asm, pid) → { dropped: name | null }               after Edit part: the same part's other configurations follow the edit
 *   setFormValue(asm, instId, name, value | null) → [instance ids changed]   0.16 MW.1504: a value of this placement's form
 *       ({ expr } | { text }; name null = back to the part's own values). Identical sets share one entry; throws in words.
 */
import * as A from './assembly.js';
import * as CF from './configs.js';
import * as CR from './config-rules.js';
import { variantPart } from './variants.js';
import { targetsOf } from './asm-replace.js';
import { toJSON as partJSON } from './part.js';
import { evaluateVars } from './params.js';
import { baseOf, restoreSaved, labelOf } from './asm-config-read.js';
import { savedState, applyForm, isOwnValue, familyOf, formKey } from './asm-form.js';
import { fileHash } from './asm-links.js';
import { t } from './i18n.js';

export const canPick = (part) => (part?.configs?.rows.length || 0) > 1;

const plain = (part) => JSON.parse(partJSON(part));
export { savedState };

/** The saved part in a configuration → { part, refused: [words] }. name '' or a name it lacks = as saved. */
export function configure(base, name) {
  const row = name ? base.configs?.rows.find((r) => r.name === name) : null;
  if (!row) return { part: base, refused: [] };
  const v = variantPart(base, row);
  return { part: v.part, refused: [...v.refused, ...v.errors] };
}

/** Does the part as it stands show this row? (Features a rule turns off do not count against it.) */
function shows(part, row) {
  if (!part.params) return false;
  const off = new Set(part.rules ? CR.checkRow(part.rules, part.params, part.features, row).off : []);
  return CF.rowMatches(part.params, row, part.features.filter((f) => !off.has(f.id)), part.configs);
}

export function choices(part) {
  const rows = part?.configs?.rows || [];
  const now = rows.find((r) => r.name === part.configs.active && shows(part, r));
  const list = rows.map((r) => ({ name: r.name, refused: configure(part, r.name).refused }));
  if (!now) return [{ name: '', refused: [] }, ...list];
  return [...list.filter((c) => c.name === now.name), ...list.filter((c) => c.name !== now.name)];
}

const KEPT = ['description', 'supplier', 'material', 'fastener'];   // a part number belongs to one size and is not carried to another

/** The assembly's entry for `source` in configuration `name` (not yet in the assembly). */
function entryFor(source, name) {
  const base = baseOf(source);
  const made = configure(base, name);
  if (made.refused.length) throw new Error(t('mw245.err.refused', { name, why: made.refused.join(' ') }));
  const held = applyForm(made.part, source.cfg?.form);   // MW.1504: values typed for this placement stay over the configuration
  if (held.refused.length) throw new Error(t('mw245.err.refused', { name, why: held.refused.join(' ') }));
  const cfg = { name: name || '', family: source.cfg?.family || familyOf(base), saved: source.cfg?.form ? savedState(base, Object.keys(source.cfg.form.vars)) : source.cfg?.saved || savedState(base), ...(held.form ? { form: held.form } : {}) };
  return { name: source.name || source.part.name, part: plain(held.part), ...Object.fromEntries(KEPT.filter((k) => source[k] !== undefined).map((k) => [k, structuredClone(source[k])])), cfg };
}

/** An entry already in the assembly that is the same part in the same configuration. */
function sameEntry(asm, entry, not = null) {
  const text = partJSON(entry.part);
  return Object.keys(asm.parts).find((pid) => { const e = asm.parts[pid]; return pid !== not && e.cfg?.family === entry.cfg.family && e.cfg.name === entry.cfg.name && formKey(e.cfg.form) === formKey(entry.cfg.form) && partJSON(e.part) === text; }) || null;
}

export function insertConfigured(asm, source, name, { place = null } = {}) {
  const entry = entryFor(source, name);
  let pid = sameEntry(asm, entry);
  if (!pid) { pid = 'p' + asm.seq++; asm.parts[pid] = entry; }
  return A.insertPart(asm, null, { pid, place });
}

/** The first free "<name> (n)", n from 2; a number the name already ends in is counted on from. */
function newPartName(asm, name) {
  const stem = String(name).replace(/ \((?:[2-9]|[1-9]\d+)\)$/, '');
  const used = new Set(Object.values(asm.parts).flatMap((e) => [e.name, e.part.name]).map((x) => String(x).toLowerCase()));
  let n = 2, out;
  do { const end = ' (' + n++ + ')'; out = stem.slice(0, 120 - end.length) + end; } while (used.has(out.toLowerCase()));
  return out;
}

/** A separate copy of an instance's part, placed once at `place`: its own part, so editing it changes nothing else. The copy of a
 *  linked part is not linked, and it gets no part number (a number names one part). → { inst, from: the old label, file: the link's
 *  file or null }. Joints, pattern membership and cuts made in the assembly belong to the old instance and are not carried. */
export function copyAsNewPart(asm, instId, { place = null } = {}) {
  const src = asm.instances.find((i) => i.id === instId), old = src && asm.parts[src.part];
  if (!old) throw new Error(t('mw181.err_no_part'));
  if (old.part.mirrored) throw new Error(t('mw850.err_mirrored', { name: src.name }));
  const { number, link, handedOf, cfg: had, ...keep } = old;
  let cfg = had;
  if (had?.form) {   // MW.1504: the copy takes the values as its own; only a named configuration is kept
    const saved = structuredClone(had.saved);
    for (const n of Object.keys(had.form.vars)) { delete saved.vars[n]; if (saved.text) delete saved.text[n]; }
    cfg = had.name ? { name: had.name, saved } : null;
  }
  const name = newPartName(asm, old.name);
  const entry = { ...structuredClone(keep), name };
  entry.part.name = name;
  if (cfg) {   // a family of its own: editing one must not rewrite the other's configurations (followEdit)
    const saved = structuredClone(cfg.saved);
    entry.cfg = { name: cfg.name, family: familyOf(cfg.name ? restoreSaved(entry.part, saved) : entry.part), saved };
  }
  const pid = 'p' + asm.seq++;
  asm.parts[pid] = entry;
  const inst = A.insertPart(asm, null, { pid, place });
  if (src.color) inst.color = src.color;
  return { inst, from: labelOf(old), file: link?.file || null };
}

const autoName = (name, label) => name.startsWith(label + '<') && /^<\d+>$/.test(name.slice(label.length));

export function setConfig(asm, instId, name) {
  const inst = asm.instances.find((i) => i.id === instId);
  if (!inst) return [];
  if (inst.mir || inst.hs) throw new Error(t('mw245.err.placed', { name: inst.name }));
  const was = inst.part, old = asm.parts[was];
  if (old.part.mirrored) throw new Error(t('mw245.err.placed', { name: inst.name }));
  const ids = targetsOf(asm, instId, false);
  const entry = entryFor(old, name);
  const label = labelOf(old);
  const others = asm.instances.some((i) => i.part === was && !ids.includes(i.id));
  let pid = sameEntry(asm, entry, was);
  if (!pid) {
    if (others) { pid = 'p' + asm.seq++; asm.parts[pid] = entry; }
    else { pid = was; asm.parts[was] = { ...old, part: entry.part, cfg: entry.cfg }; }   // only these use it: it keeps its id, number and parts list line
  }
  const next = labelOf(asm.parts[pid]);
  for (const i of asm.instances.filter((x) => ids.includes(x.id))) {
    const rename = autoName(i.name, label);
    i.part = pid;
    if (!rename) continue;
    let n = 1; while (asm.instances.some((x) => x !== i && x.name === next + '<' + n + '>')) n++;
    i.name = next + '<' + n + '>';
  }
  if (pid !== was && !asm.instances.some((i) => i.part === was)) delete asm.parts[was];
  return ids;
}

/** Are the values and features the configurations change the same in both? */
function sameState(a, b) {
  const sa = savedState(a), sb = savedState(b);
  const va = evaluateVars(a.params).values, vb = evaluateVars(b.params).values;
  return Object.keys(sa.vars).every((n) => Math.abs(va.get(n) - vb.get(n)) <= 1e-12 * Math.max(1, Math.abs(vb.get(n)))) && JSON.stringify(sa.feat || {}) === JSON.stringify(sb.feat || {});
}

export function followEdit(asm, pid) {
  const entry = asm.parts[pid];
  if (!entry?.cfg) return { dropped: null };
  const { family } = entry.cfg;
  let { name } = entry.cfg;
  const edited = entry.part;
  // MW.1504: a form value typed over in Edit part is the placement's new value; the base takes its own values back
  let form = entry.cfg.form ? structuredClone(entry.cfg.form) : null;
  if (form) for (const n of Object.keys(form.vars)) {
    const v = edited.params?.vars?.find((x) => x.name === n);
    if (!v) { delete form.vars[n]; (form.lost ||= []).push(n); }
    else form.vars[n] = v.kind ? { text: v.text } : { expr: v.expr };
  }
  const only = (saved) => ({ ...saved, vars: Object.fromEntries(Object.entries(saved.vars).filter(([n]) => form.vars[n] || entry.cfg.form.vars[n])), feat: saved.feat });
  const base = name ? restoreSaved(edited, entry.cfg.saved) : form ? restoreSaved(edited, only(entry.cfg.saved)) : structuredClone(edited);
  const saved = form ? savedState(base, Object.keys(form.vars)) : name ? entry.cfg.saved : savedState(base);
  const next = familyOf(base);
  for (const [other, e] of Object.entries(asm.parts)) {
    if (other === pid || e.cfg?.family !== family) continue;
    const made = configure(base, e.cfg.name);
    const held = applyForm(made.refused.length ? base : made.part, e.cfg.form, { check: false });
    asm.parts[other] = { ...e, name: entry.name, part: plain(held.part), cfg: { name: e.cfg.name, family: next, saved: held.form ? savedState(base, Object.keys(held.form.vars)) : saved, ...(held.form ? { form: held.form } : {}) } };
  }
  // the edited one keeps its configuration while it still shows it; a size typed over it makes it a part of its own
  const row = name ? edited.configs?.rows.find((r) => r.name === name) : null;
  let dropped = null;
  if (row && !sameState(edited, applyForm(configure(base, name).part, form, { check: false }).part)) {
    if (!form) { delete entry.cfg; return { dropped: name }; }
    dropped = name; name = '';
  }
  if (name && !row) entry.part = plain(base);
  entry.cfg = { name, family: next, saved, ...(form ? { form } : {}) };
  return { dropped };
}

export function setFormValue(asm, instId, name, value) {
  const inst = asm.instances.find((i) => i.id === instId);
  if (!inst) return [];
  if (inst.mir || inst.hs) throw new Error(t('mw245.err.placed', { name: inst.name }));
  const was = inst.part, old = asm.parts[was];
  if (old.part.mirrored) throw new Error(t('mw245.err.placed', { name: inst.name }));
  const ids = targetsOf(asm, instId, false);
  const cfgName = old.cfg?.name || '';
  // the part's own values: the configuration applied to the saved part (entries without cfg are their own base)
  const base = !old.cfg ? structuredClone(old.part) : !cfgName && !old.cfg.form ? structuredClone(old.part) : baseOf(old);
  const made = configure(base, cfgName);
  if (made.refused.length) throw new Error(t('mw245.err.refused', { name: cfgName, why: made.refused.join(' ') }));
  const own = evaluateVars(made.part.params).values;
  const vars = name === null ? {} : { ...old.cfg?.form?.vars, [name]: value };
  for (const [n, v] of Object.entries(vars)) if (isOwnValue(made.part, own, n, v)) delete vars[n];
  const lost = name === null ? [] : old.cfg?.form?.lost || [];
  const held = applyForm(made.part, Object.keys(vars).length || lost.length ? { vars, lost } : null);
  if (held.refused.length) throw new Error(t('pform.err.rule', { why: held.refused.join(' ') }));
  const family = old.cfg?.family || familyOf(base);
  const form = held.form && (Object.keys(held.form.vars).length || held.form.lost) ? held.form : null;
  if (formKey(form) === formKey(old.cfg?.form) && (form?.lost?.length || 0) === (old.cfg?.form?.lost?.length || 0)) return [];
  const cfg = { name: cfgName, family, saved: savedState(base, Object.keys(form?.vars || {})), ...(form ? { form } : {}) };
  const part = form ? plain(held.part) : cfgName ? plain(made.part) : plain(base);
  const others = asm.instances.some((i) => i.part === was && !ids.includes(i.id));
  // identical values of one family share one entry
  let pid = Object.keys(asm.parts).find((k) => k !== was && asm.parts[k].cfg?.family === family && asm.parts[k].cfg.name === cfgName && formKey(asm.parts[k].cfg.form) === formKey(form)) || null;
  if (!pid) {
    const { number, cfg: _c, part: _p, link, ...keep } = old;
    const linked = link ? { link: { ...link, local: fileHash(part) } } : {};
    if (others) {
      pid = 'p' + asm.seq++;
      asm.parts[pid] = { ...structuredClone(keep), part, cfg, ...linked };
      // the entry that stays is part of the same family: an edit of either reaches both
      if (!old.cfg) asm.parts[was] = { ...old, cfg: { name: '', family, saved: savedState(old.part) } };
    } else {
      pid = was;
      asm.parts[was] = { ...old, part, cfg, ...linked };
      if (!form && !cfgName && !Object.entries(asm.parts).some(([k, e]) => k !== was && e.cfg?.family === family)) delete asm.parts[was].cfg;
    }
  }
  const label = labelOf(old), after = labelOf(asm.parts[pid]);
  for (const i of asm.instances.filter((x) => ids.includes(x.id))) {
    const rename = autoName(i.name, label) && label !== after;
    i.part = pid;
    if (!rename) continue;
    let n = 1; while (asm.instances.some((x) => x !== i && x.name === after + '<' + n + '>')) n++;
    i.name = after + '<' + n + '>';
  }
  if (pid !== was && !asm.instances.some((i) => i.part === was)) delete asm.parts[was];
  return ids;
}
