/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ws-script-part.js — MW.1096: the page's side of `part` in a TypeScript script. A good run in the Script workspace hands back
 * the list of records the script gathered (cs-ts-part.js); this applies them in order through the same tools a connected assistant
 * calls (sketch_add, feature_add: feature-edit.js), replacing { $step: n } by the id of the feature step n made. The records are
 * treated as an assistant's tool calls: the tools check their own inputs, and only the fields the tools read are passed on.
 * All the steps are ONE undo step (the history's squash: undo puts back the oldest values, redo the newest) ("Script: N steps"); when a tool refuses one, everything made so far is undone, nothing is
 * added, and the tool's own words come back with the line of the call.
 *
 *   applyPartSteps(records, env) → Promise<{ ok: true, count, undo } | { ok: false, message, line }>
 *   env = { part(), regen(), built(): Promise, commit(label, fn), check?(), undoDepth(), squash(n, label), relabelUndo(label), undo(), dropRedo(),
 *           label(count) → the undo step's name, prefix (the tools' own labels, replaced by label) }
 * Each tool still rebuilds after its change (the tool table has no way to hold the rebuild), so a run of N records builds N times.
 */
import { t } from './i18n.js';

const KEYS = { sketch_add: ['plane', 'name', 'entities', 'dimensions', 'constraints'], feature_add: ['kind', 'inputs', 'name', 'equations'] };
const MAX = 200;

const plainCopy = (v, depth = 0) => {
  if (depth > 12) throw new Error(t('script.ws.part.bad_record'));
  if (Array.isArray(v)) return v.map((x) => plainCopy(x, depth + 1));
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') o[k] = plainCopy(v[k], depth + 1); return o; }
  if (v === null || typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return v;
  return undefined;
};
/** { $step: n [, face] } → the id the tool made for step n (and ".face" for a face of it); the rest as it is. */
function resolve(v, ids, depth = 0) {
  if (Array.isArray(v)) return v.map((x) => resolve(x, ids, depth + 1));
  if (!v || typeof v !== 'object') return v;
  const keys = Object.keys(v);
  if (Object.hasOwn(v, '$step')) {
    if (keys.some((k) => k !== '$step' && k !== 'face') || !Number.isInteger(v.$step) || !ids.has(v.$step)) throw new Error(t('script.ws.part.bad_step'));
    const id = ids.get(v.$step);
    if (v.face === undefined) return id;
    if (typeof v.face !== 'string' || !/^[A-Za-z0-9_:.-]{1,40}$/.test(v.face)) throw new Error(t('script.ws.part.bad_face'));
    return id + '.' + v.face;
  }
  const o = {};
  for (const k of keys) o[k] = resolve(v[k], ids, depth + 1);
  return o;
}

export async function applyPartSteps(records, env) {
  const list = Array.isArray(records) ? records.slice(0, MAX) : [];
  if (!list.length) return { ok: true, count: 0 };
  const { TOOL_DEFS } = await import('./feature-edit.js');
  const tools = new Map(TOOL_DEFS.filter((d) => d.name === 'sketch_add' || d.name === 'feature_add').map((d) => [d.name, d]));
  const ctx = { prefix: env.prefix, part: env.part, regen: env.regen, built: env.built, commit: env.commit, check: env.check,
    revert: async () => { env.undo(); env.dropRedo(); } };
  const d0 = env.undoDepth();
  const ids = new Map();
  let at = null;
  try {
    for (const rec of list) {
      at = rec;
      const def = rec && tools.get(rec.tool);
      if (!def || !Number.isInteger(rec.n) || !rec.args || typeof rec.args !== 'object') throw new Error(t('script.ws.part.bad_record'));
      const given = plainCopy(rec.args);
      const args = {};
      for (const k of KEYS[rec.tool]) if (given[k] !== undefined) args[k] = given[k];
      const r = await def.exec(ctx, resolve(args, ids));
      const id = r && r.feature && r.feature.id;
      if (typeof id !== 'string') throw new Error(t('script.ws.part.not_made'));
      ids.set(rec.n, id);
    }
  } catch (e) {
    // the whole run goes: fold what was made into one step, then undo it (and drop it from redo)
    try {
      const n = env.undoDepth() - d0;
      if (n > 1) env.squash(n, env.label(list.length));
      if (n > 0) { env.undo(); env.dropRedo(); }
      await env.built();
    } catch { /* the first refusal is the one to report */ }
    return { ok: false, message: String(e && e.message ? e.message : e).slice(0, 600), line: at && Number.isInteger(at.line) ? at.line : 0 };
  }
  const label = env.label(list.length);
  const n = env.undoDepth() - d0;
  if (n > 1) env.squash(n, label);            // the newest n steps become one: undo puts back the oldest values, redo the newest
  else if (n === 1) env.relabelUndo(label);
  await env.built();
  return { ok: true, count: list.length, undo: label };
}
