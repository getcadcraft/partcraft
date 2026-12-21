/* SPDX-License-Identifier: Apache-2.0 */
/**
 * history-folders.js — folders in a part's history (0.13 MW.20; DOM-free, no imports).
 *
 *   part.folders = [{ id, name, first, last, open }]   (optional; absent when none)
 *
 * A folder holds the steps from `first` to `last` of part.features, in the order they have there: so only steps that follow one another,
 * and a step put inside the run joins it. Folders do not nest and never change the build order (the kernel does not read them).
 * Files: `folders` is an extra top-level key. The released reader builds its part from the keys it knows and ignores the others, so
 * no file version is raised for it (an older PartCraft opens the part flat; a later save there drops the folders).
 * Also here: the history's filters (passes) and the steps of one body (bodySteps, 0.15 MW.802).
 */

export const NAME_MAX = 60;
const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, NAME_MAX);

const pos = (part) => new Map(part.features.map((f, i) => [f.id, i]));

/** The folders of a part ([] when none). */
export const list = (part) => part.folders || [];
export const folderById = (part, id) => list(part).find((x) => x.id === id) || null;

/** Step ids inside a folder, in order. */
export function members(part, folder) {
  const p = pos(part), a = p.get(folder.first), b = p.get(folder.last);
  if (a === undefined || b === undefined || b < a) return [];
  return part.features.slice(a, b + 1).map((f) => f.id);
}
/** The folder a step is in (or null). */
export function folderOf(part, stepId) {
  const p = pos(part), i = p.get(stepId);
  if (i === undefined) return null;
  return list(part).find((x) => p.get(x.first) <= i && i <= p.get(x.last)) || null;
}

const nextId = (part) => { let n = 1; const used = new Set(list(part).map((x) => x.id)); while (used.has('d' + n)) n++; return 'd' + n; };

/** May these steps be grouped? → { ok } or { ok:false, reason: lang key, vars } */
export function canGroup(part, ids) {
  const sel = [...new Set(ids)];
  if (sel.length < 2) return { ok: false, reason: 'folders.why.few' };
  const p = pos(part), at = sel.map((i) => p.get(i));
  if (at.some((i) => i === undefined)) return { ok: false, reason: 'folders.why.few' };
  at.sort((a, b) => a - b);
  for (let k = 1; k < at.length; k++) if (at[k] !== at[k - 1] + 1) return { ok: false, reason: 'folders.why.gap', vars: { name: part.features[at[k - 1] + 1].name } };
  for (const i of at) { const fo = folderOf(part, part.features[i].id); if (fo) return { ok: false, reason: 'folders.why.in_folder', vars: { name: fo.name } }; }
  return { ok: true };
}

/** Group the steps into a new open folder (call canGroup first) → the folder. */
export function group(part, ids, name) {
  const c = canGroup(part, ids);
  if (!c.ok) return null;
  const p = pos(part), at = ids.map((i) => p.get(i)).sort((a, b) => a - b);
  const fo = { id: nextId(part), name: clean(name) || 'Folder', first: part.features[at[0]].id, last: part.features[at.at(-1)].id, open: true };
  part.folders = [...list(part), fo];
  sortFolders(part);
  return fo;
}
function sortFolders(part) { const p = pos(part); part.folders.sort((a, b) => p.get(a.first) - p.get(b.first)); }
function store(part, arr) { if (arr.length) part.folders = arr; else delete part.folders; }

export function rename(part, id, name) {
  const fo = folderById(part, id), n = clean(name);
  if (!fo || !n) return false;
  if (fo.use) for (const f of part.features) if (fo.use.ids.includes(f.id) && f.name.startsWith(fo.name + '.')) f.name = (n + f.name.slice(fo.name.length)).slice(0, NAME_MAX);   // 0.16 MW.933: an instance's steps carry its name
  fo.name = n;
  return true;
}
export function setOpen(part, id, open) { const fo = folderById(part, id); if (!fo) return false; fo.open = !!open; return true; }
export function ungroup(part, id) { const fo = folderById(part, id); if (!fo) return false; store(part, list(part).filter((x) => x !== fo)); return true; }

/** Take the step right before `first` or right after `last` into the folder (the order stays) → { ok } or { ok:false, reason }. */
export function takeIn(part, folderId, stepId) {
  const fo = folderById(part, folderId), p = pos(part), i = p.get(stepId);
  if (!fo || i === undefined) return { ok: false, reason: 'folders.why.edge' };
  if (fo.use) return { ok: false, reason: 'folders.why.component' };
  if (folderOf(part, stepId)) return { ok: false, reason: 'folders.why.in_folder', vars: { name: folderOf(part, stepId).name } };
  if (i === p.get(fo.first) - 1) { fo.first = stepId; return { ok: true }; }
  if (i === p.get(fo.last) + 1) { fo.last = stepId; return { ok: true }; }
  return { ok: false, reason: 'folders.why.edge' };
}
/** Take a step at the first or last place of its folder out (the order stays; a folder keeps at least two steps, else use Ungroup). */
export function takeOut(part, stepId) {
  const fo = folderOf(part, stepId);
  if (!fo) return { ok: false, reason: 'folders.why.no_folder' };
  if (fo.use) return { ok: false, reason: 'folders.why.component' };
  const m = members(part, fo);
  if (m.length < 3) return { ok: false, reason: 'folders.why.two' };
  if (m[0] === stepId) { fo.first = m[1]; return { ok: true }; }
  if (m.at(-1) === stepId) { fo.last = m.at(-2); return { ok: true }; }
  return { ok: false, reason: 'folders.why.edge' };
}

/**
 * After a move or a delete of steps: `before` is the list of step ids as it was, `moved` the one step that was moved (null for a delete). A folder keeps its surviving steps that still follow
 * one another (the longest such run); steps put inside the run join; no step left, no folder. Folders that now overlap: the later one
 * shrinks to the steps outside the earlier, or goes.
 */
export function afterChange(part, before, moved = null) {
  if (!part.folders) return;
  const old = new Map(before.map((id, i) => [id, i])), out = [];
  const flat = part.features.filter((f) => f.id !== moved), now = new Map(flat.map((f, i) => [f.id, i]));   // the order without the step that moved
  const real = pos(part);
  for (const fo of part.folders) {
    const a = old.get(fo.first), b = old.get(fo.last);
    if (a === undefined && b === undefined) continue;
    const lo = a ?? 0, hi = b ?? before.length - 1;
    const surv = before.slice(Math.min(lo, hi), Math.max(lo, hi) + 1).filter((id) => now.has(id)).map((id) => now.get(id)).sort((x, y) => x - y);
    let best = [], run = [];
    for (const i of surv) { if (run.length && i === run.at(-1) + 1) run.push(i); else run = [i]; if (run.length > best.length) best = [...run]; }
    if (!best.length) continue;
    // a moved step that was in the folder is out unless it landed between the others; one from outside that landed between them is in (it is inside first..last)
    out.push({ ...fo, first: flat[best[0]].id, last: flat[best.at(-1)].id });
  }
  out.sort((x, y) => real.get(x.first) - real.get(y.first));
  const fixed = [];
  for (const fo of out) {
    const prev = fixed.at(-1);
    if (prev && real.get(fo.first) <= real.get(prev.last)) {
      const i = real.get(prev.last) + 1;
      if (i > real.get(fo.last)) continue;
      fo.first = part.features[i].id;
    }
    fixed.push(fo);
  }
  store(part, fixed);
}

/** Read the `folders` of a file against its steps → { folders: [] | undefined-worthy, notes: [{ key, vars }] } — a broken folder is dropped with a note. */
export function read(raw, part, readUse = null) {
  const notes = [];
  if (raw === undefined || raw === null) return { folders: [], notes };
  if (!Array.isArray(raw)) return { folders: [], notes: [{ key: 'folders.file.bad' }] };
  const p = pos(part), ids = new Set(), out = [];
  for (const r of raw.slice(0, 500)) {
    const nm = r && typeof r === 'object' ? clean(r.name) : '';
    const id = r && typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,20}$/.test(r.id) && !ids.has(r.id) ? r.id : null;
    const fi = p.get(r?.first), la = p.get(r?.last);
    const why = !id ? 'bad_id' : fi === undefined || la === undefined ? 'unknown' : la < fi ? 'order' : out.some((o) => !(la < p.get(o.first) || fi > p.get(o.last))) ? 'overlap' : '';
    if (why) { notes.push({ key: 'folders.file.' + why, vars: { name: nm || String(r?.id ?? '') } }); continue; }
    ids.add(id);
    const use = readUse?.(r.use);   // 0.16 MW.933: the folder is a component instance
    out.push({ id, name: nm || 'Folder', first: r.first, last: r.last, open: r.open !== false, ...(use ? { use } : {}) });
  }
  out.sort((x, y) => p.get(x.first) - p.get(y.first));
  return { folders: out, notes };
}

/** Rows of the history for drawing: [{ kind:'step', id } | { kind:'folder', folder, ids, open }]; a step in a closed folder is not listed. `force(id)`
 *  true opens a folder for display only (a filter match inside, the rollback bar inside). */
export function rows(part, force = () => false) {
  const out = [], inFolder = new Map();
  for (const fo of list(part)) for (const id of members(part, fo)) inFolder.set(id, fo);
  const done = new Set();
  for (const f of part.features) {
    const fo = inFolder.get(f.id);
    if (!fo) { out.push({ kind: 'step', id: f.id }); continue; }
    if (done.has(fo.id)) continue;
    done.add(fo.id);
    const ids = members(part, fo), open = fo.open || ids.some((i) => force(i, fo));
    out.push({ kind: 'folder', folder: fo, ids, open });
    if (open) for (const id of ids) out.push({ kind: 'step', id, in: fo.id });
  }
  return out;
}

import { compile } from './tree-match.js';

/** The filters of the search box. */
let lastText = null, lastFn = null;
const matcher = (text) => { if (text !== lastText) { lastText = text; lastFn = compile(text); } return lastFn; };   // one compile per typed text, not per step
export const FILTERS = ['issues', 'suppressed', 'param', 'sketch', 'body'];
/**
 * Does a step pass? q: { text, filters:Set, param:'' | name, anyParam, body:'' | body id }; ctx: { result(id) → regen result, usesOf(id) → [parameter names], names(id) → [dimension names], inBody(stepId, bodyId) }.
 * Filters combine (all must hold) with the typed text (the step's name or one of its dimension names).
 */
export function passes(f, q, ctx) {
  const text = (q.text || '').trim().toLowerCase();
  if (text && !matcher(text)([f.name, ...(ctx.names?.(f.id) || [])])) return false;   // 0.14 MW.386: `*` and `?` wildcards (tree-match.js)
  const fl = q.filters || new Set();
  if (fl.has('issues')) { const r = ctx.result(f.id) || {}; if (!(r.status === 'error' || r.status === 'skipped' || r.warning || r.addonState)) return false; }
  if (fl.has('suppressed') && !f.suppressed) return false;
  if (fl.has('sketch') && f.type !== 'sketch') return false;
  if (fl.has('param')) { const u = ctx.usesOf(f.id) || []; if (q.param ? !u.includes(q.param) : !u.length) return false; }
  if (fl.has('body') && !ctx.inBody?.(f.id, q.body)) return false;   // 0.15 MW.802 (0.16 MW.1046: q.body may be a list; the set from bodySteps holds the union)
  if (fl.has('body') && q.deed) {   // 0.16 MW.1046: only the moves, or only the other changes
    const d = ctx.deedOf?.(f.id);
    if (q.deed === 'moves' ? !d?.moved : d && !(d.made || d.changed || d.removed)) return false;   // a step with no deed is a sketch or reference the others need: it stays for 'other'
  }
  return true;
}
export const active = (q) => !!((q.text || '').trim() || (q.filters && q.filters.size));

/** 0.15 MW.802: does this build say which steps made which body? (Only an exact build does: `made` on its results, body-made.js.) */
export const knowsBodies = (results) => !!results && [...results.values()].some((r) => r.made?.length);

/**
 * The steps of one body, from the regen result: every step that changed or made it or a body that went into it, plus the sketches and
 * reference features those steps need (and a cosmetic thread on one of them). depsOf(step) → the ids it needs (part.js dependsOn).
 * A step that changed no body (suppressed, rolled back, failed) is not one of them.  → Set of step ids
 */
export function bodySteps(part, results, bodyId, depsOf) {
  const picked = Array.isArray(bodyId) ? bodyId : [bodyId];   // 0.16 MW.1046: one id or a list: the union of each body's steps, the dependency pass once
  const hist = new Map(), builders = new Set();
  for (const f of part.features) {
    const made = results.get(f.id)?.made, gone = results.get(f.id)?.gone || made?.gone || [];
    if (!made?.length && !gone.length) continue;
    builders.add(f.id);
    const next = made.map((m) => [m.id, new Set([...m.from.flatMap((id) => [...(hist.get(id) || [])]), f.id])]);   // all from the state before the step
    for (const [id, steps] of next) hist.set(id, steps);
    for (const id of gone) if (hist.has(id) && !next.some(([n]) => n === id)) hist.get(id).add(f.id);   // 0.16 MW.1046: the step that used a body up (or deleted it) is one of its steps
  }
  const out = new Set(picked.flatMap((id) => [...(hist.get(id) || [])]));
  if (!out.size) return out;
  const byId = new Map(part.features.map((f) => [f.id, f])), ok = (id) => byId.has(id) && results.get(id)?.status === 'ok';
  const stack = [...out];
  while (stack.length) {
    for (const d of depsOf(byId.get(stack.pop())) || []) {
      if (out.has(d) || builders.has(d) || !ok(d)) continue;   // a step that builds another body is not pulled in by a sketch on its face
      out.add(d); stack.push(d);
    }
  }
  for (const f of part.features) if (f.type === 'thread' && !builders.has(f.id) && ok(f.id) && depsOf(f).some((d) => builders.has(d) && out.has(d))) out.add(f.id);
  return out;
}

/** 0.16 MW.1046: the steps that only PLACE a body (a rigid move); every other step on a body is a change (a Scale is one). */
export const MOVE_TYPES = ['movebody'];
/** The order the words come in. */
export const DEEDS = ['made', 'changed', 'moved', 'removed'];

/**
 * What each step did to the picked bodies and to the bodies that went into them: Map step id → { made, changed, moved, removed } (counts).
 * made: a body that was not there before (a first Extrude, a pattern copy); changed: one that was, with its own faces in the result;
 * moved: the same, when the step is a rigid move (MOVE_TYPES); removed: a body that was there and is in no later state (joined away by a
 * Combine, deleted by Remove body). A step that made no body has no entry (sketches and reference features get no word).
 */
export function stepDeeds(part, results, bodyIds) {
  const picked = Array.isArray(bodyIds) ? bodyIds : [bodyIds];
  const anc = new Map(), live = new Set(), steps = [];
  for (const f of part.features) {
    const r = results.get(f.id), made = r?.made;
    if (!made) continue;
    const gone = r.gone || made.gone || [];
    if (!made.length && !gone.length) continue;
    const before = new Set(live), next = new Map();
    for (const m of made) next.set(m.id, new Set([m.id, ...m.from.flatMap((id) => [...(anc.get(id) || [id])])]));
    for (const [id, set] of next) { anc.set(id, set); live.add(id); }
    for (const id of gone) live.delete(id);
    steps.push({ f, made, gone, before });
  }
  const want = new Set();
  for (const id of picked) for (const a of anc.get(id) || [id]) want.add(a);
  const out = new Map();
  const add = (id, k) => { const d = out.get(id) || { made: 0, changed: 0, moved: 0, removed: 0 }; d[k]++; out.set(id, d); };
  for (const { f, made, gone, before } of steps) {
    for (const m of made) {
      if (!want.has(m.id)) continue;
      if (!before.has(m.id)) add(f.id, 'made');
      else if (MOVE_TYPES.includes(f.type) && m.from.includes(m.id) && m.from.length === 1) add(f.id, 'moved');
      else add(f.id, 'changed');
    }
    for (const id of gone) if (want.has(id)) add(f.id, 'removed');
  }
  return out;
}
