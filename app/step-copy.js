/* SPDX-License-Identifier: Apache-2.0 */
/**
 * step-copy.js — a past step of a part as a part of its own (0.14 MW.324; DOM-free, imports only ./expr.js).
 *
 *   stepCopy(part, id | index, { refuse? })  → { ok:true, part, name, at, of } | { ok:false, reason: lang key, vars }
 *
 * The result is a deep copy: the steps up to and including the one asked for, the sketches among them, every variable and
 * equation that still has a step to act on, material and units. The rollback bar is cleared and the name is
 * "<name> at <step name>". The source object is only read. A variable that no kept step or kept variable reads, and
 * that a dropped step read, goes; when in doubt a variable stays. Studies, drawing sheets and findings describe the
 * finished part, so they are not carried.
 */
import { parse } from './expr.js';
import { t } from './i18n.js';
import { tidy } from './history-folders.js';

const stepKey = (id) => String(id).split('.')[0];
const usesOf = (expr) => { const r = parse(String(expr)); return r && r.ok ? r.uses : null; };   // null: unreadable, so unsure

export function stepIndex(part, which) {
  if (Number.isInteger(which)) return which >= 0 && which < part.features.length ? which : -1;
  const s = String(which);
  let i = part.features.findIndex((f) => f.id === s);
  if (i < 0) i = part.features.findIndex((f) => f.name === s);
  if (i < 0 && /^\d+$/.test(s) && +s >= 1 && +s <= part.features.length) i = +s - 1;   // "3" = the third step
  return i;
}

export function stepCopy(part, which, opts = {}) {
  if (/assembly/.test(String(part?.format))) return { ok: false, reason: 'stepcopy.no_assembly' };
  const at = stepIndex(part, which);
  if (at < 0) return { ok: false, reason: 'stepcopy.no_step', vars: { step: String(which) } };
  const step = part.features[at];
  const bad = opts.refuse?.(step, at);   // the app / CLI says which steps failed to build
  if (bad) return { ok: false, reason: 'stepcopy.failed', vars: { name: step.name } };
  const src = JSON.parse(JSON.stringify(part));
  const keep = new Set(src.features.slice(0, at + 1).map((f) => f.id));
  const gone = new Set(src.features.slice(at + 1).map((f) => f.id));
  const out = { ...src, features: src.features.slice(0, at + 1), rollback: null, name: t('stepcopy.name', { part: part.name, step: step.name }) };
  for (const k of ['studies', 'drawing', 'printFindings', 'deleted', 'mirrored']) delete out[k];
  if (out.folders) {
    const ids = out.features.map((f) => f.id);
    const fo = out.folders.filter((x) => keep.has(x.first)).map((x) => (keep.has(x.last) ? x : { ...x, last: ids[ids.length - 1] }));
    if (fo.length) { out.folders = fo; tidy(out); } else delete out.folders;   // 0.16 MW.1604: an outer folder cut down to its inner one
  }
  const p = out.params;
  if (p) {
    const late = [];   // expressions of steps and variables that went: what they read may go with them
    for (const l of p.links) if (gone.has(stepKey(l.target))) late.push(l.expr);
    p.links = p.links.filter((l) => !gone.has(stepKey(l.target)));
    const reads = (list) => { const s = new Set(); for (const e of list) { const u = usesOf(e); if (u === null) return null; u.forEach((n) => s.add(n)); } return s; };
    for (let again = true; again;) {
      again = false;
      const live = reads([...p.links.map((l) => l.expr), ...p.vars.map((v) => v.expr)]), was = reads(late);
      if (!live || !was) break;   // an expression that cannot be read: keep everything
      for (const v of [...p.vars]) {
        if (!live.has(v.name) && was.has(v.name) && !v.fav) { p.vars.splice(p.vars.indexOf(v), 1); late.push(v.expr); again = true; }
      }
    }
  }
  return { ok: true, part: out, name: out.name, at: at + 1, of: part.features.length };
}
