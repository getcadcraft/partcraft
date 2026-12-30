/* SPDX-License-Identifier: Apache-2.0 */
/**
 * history-folders.js — folders in a part's history (0.13 MW.20; DOM-free, no imports).
 *
 *   part.folders = [{ id, name, first, last, open }]   (optional; absent when none)
 *
 * A folder holds the steps from `first` to `last` of part.features, in the order they have there: so only steps that follow one another,
 * and a step put inside the run joins it. Folders never change the build order (the kernel does not read them).
 * 0.16 MW.1604: folders inside folders. Two folders share no step, or one lies wholly inside the other (it may share an end; never the same
 * run), at most MAX_DEPTH deep. No parent field: the nesting follows from the runs. The list is kept outer first, the order it is written in
 * (an older reader drops the later of two folders that share a step, so it keeps the outer one).
 * Files: `folders` is an extra top-level key. The released reader builds its part from the keys it knows and ignores the others, so
 * no file version is raised for it (an older PartCraft opens the part flat; a later save there drops the folders).
 * Also here: the history's filters (passes) and the steps of one body (bodySteps, 0.15 MW.802).
 */

export const NAME_MAX = 60;
export const MAX_DEPTH = 8;   // 0.16 MW.1604: folders inside folders
const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, NAME_MAX);

const pos = (part) => new Map(part.features.map((f, i) => [f.id, i]));

/** The folders of a part ([] when none). */
export const list = (part) => part.folders || [];
export const folderById = (part, id) => list(part).find((x) => x.id === id) || null;

/** Step ids inside a folder, in order (the steps of the folders inside it too). */
export function members(part, folder) {
  const p = pos(part), a = p.get(folder.first), b = p.get(folder.last);
  if (a === undefined || b === undefined || b < a) return [];
  return part.features.slice(a, b + 1).map((f) => f.id);
}
/** 0.16 MW.1604: folders as runs of places [a, b]. Outer before inner: by the first step, then the longer run. */
const span = (p, x) => [p.get(x.first), p.get(x.last)];
const byRun = (p) => (x, y) => p.get(x.first) - p.get(y.first) || p.get(y.last) - p.get(x.last);
const holds = (p, outer, inner) => { const [a, b] = span(p, outer), [c, d] = span(p, inner); return a <= c && d <= b; };
/** The folders around a step, the outermost first ([] when in none). */
export function foldersOf(part, stepId) {
  const p = pos(part), i = p.get(stepId);
  if (i === undefined) return [];
  return list(part).filter((x) => p.get(x.first) <= i && i <= p.get(x.last)).sort(byRun(p));
}
/** The innermost folder a step is in (or null). */
export const folderOf = (part, stepId) => foldersOf(part, stepId).at(-1) || null;
/** A folder and the folders around it, the outermost first. */
export function chainOf(part, folderId) {
  const fo = folderById(part, folderId);
  if (!fo) return [];
  const p = pos(part);
  return list(part).filter((x) => holds(p, x, fo)).sort(byRun(p));
}
/** The folder right around a folder (or null). */
export const parentOf = (part, folderId) => chainOf(part, folderId).at(-2) || null;
/** How many levels a folder and the folders inside it make (1: it holds none). */
function height(part, fo) {
  const p = pos(part), inside = list(part).filter((x) => holds(p, fo, x));
  return Math.max(...inside.map((x) => chainOf(part, x.id).length)) - chainOf(part, fo.id).length + 1;
}

const nextId = (part) => { let n = 1; const used = new Set(list(part).map((x) => x.id)); while (used.has('d' + n)) n++; return 'd' + n; };

/** May these steps be grouped? → { ok } or { ok:false, reason: lang key, vars }. One step may make a folder only inside a folder. */
export function canGroup(part, ids) {
  const sel = [...new Set(ids)];
  const no = (reason, vars) => ({ ok: false, reason, ...(vars ? { vars } : {}) });
  const p = pos(part), at = sel.map((i) => p.get(i));
  if (!sel.length || at.some((i) => i === undefined)) return no('folders.why.few');
  if (sel.length < 2 && !folderOf(part, sel[0])) return no('folders.why.few');
  at.sort((a, b) => a - b);
  for (let k = 1; k < at.length; k++) if (at[k] !== at[k - 1] + 1) return no('folders.why.gap', { name: part.features[at[k - 1] + 1].name });
  const lo = at[0], hi = at.at(-1);
  let around = 0, within = 0;
  for (const fo of list(part)) {
    const [a, b] = span(p, fo);
    if (b < lo || a > hi) continue;
    if (a === lo && b === hi) return no('folders.why.same', { name: fo.name });
    if (lo <= a && b <= hi) { within = Math.max(within, height(part, fo)); continue; }
    if (a <= lo && hi <= b) { if (fo.use) return no('folders.why.in_component', { name: fo.name }); around++; continue; }
    return no('folders.why.cut', { name: fo.name });
  }
  if (around + 1 + within > MAX_DEPTH) return no('folders.why.deep', { n: MAX_DEPTH });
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
function sortFolders(part) { if (part.folders) part.folders.sort(byRun(pos(part))); }
function store(part, arr) { if (arr.length) part.folders = arr; else delete part.folders; }

export function rename(part, id, name) {
  const fo = folderById(part, id), n = clean(name);
  if (!fo || !n) return false;
  if (fo.use) for (const f of part.features) if (fo.use.ids.includes(f.id) && f.name.startsWith(fo.name + '.')) f.name = (n + f.name.slice(fo.name.length)).slice(0, NAME_MAX);   // 0.16 MW.933: an instance's steps carry its name
  fo.name = n;
  return true;
}
export function setOpen(part, id, open) { const fo = folderById(part, id); if (!fo) return false; fo.open = !!open; return true; }
/** Remove one folder; its steps and the folders inside it stay in the folder around it. */
export function ungroup(part, id) { const fo = folderById(part, id); if (!fo) return false; store(part, list(part).filter((x) => x !== fo)); return true; }

/**
 * Take the step right before `first` or right after `last` into the folder (the order stays) → { ok } or { ok:false, reason }.
 * The folders around it grow with it. A step of another folder cannot come.
 */
export function takeIn(part, folderId, stepId) {
  const fo = folderById(part, folderId), p = pos(part), i = p.get(stepId);
  if (!fo || i === undefined) return { ok: false, reason: 'folders.why.edge' };
  if (fo.use) return { ok: false, reason: 'folders.why.component' };
  const chain = chainOf(part, folderId), other = foldersOf(part, stepId).filter((x) => !chain.includes(x)).at(-1);
  if (other || holds(p, fo, { first: stepId, last: stepId })) { const x = other || fo; return { ok: false, reason: 'folders.why.in_folder', vars: { name: x.name } }; }
  const [a, b] = span(p, fo);
  if (i !== a - 1 && i !== b + 1) return { ok: false, reason: 'folders.why.edge' };
  const grown = chain.map((x) => { const [c, d] = span(p, x); return [Math.min(c, i), Math.max(d, i)]; });
  for (let k = 1; k < grown.length; k++) if (grown[k][0] === grown[k - 1][0] && grown[k][1] === grown[k - 1][1]) return { ok: false, reason: 'folders.why.same', vars: { name: chain[k - 1].name } };
  chain.forEach((x, k) => { x.first = part.features[grown[k][0]].id; x.last = part.features[grown[k][1]].id; });
  sortFolders(part);
  return { ok: true };
}
/** Take a step at the first or last place of its innermost folder out (the order stays; it stays in the folder around). */
export function takeOut(part, stepId) {
  const fo = folderOf(part, stepId);
  if (!fo) return { ok: false, reason: 'folders.why.no_folder' };
  if (fo.use) return { ok: false, reason: 'folders.why.component' };
  const m = members(part, fo);
  if (m.length < (parentOf(part, fo.id) ? 2 : 3)) return { ok: false, reason: 'folders.why.two' };
  if (m[0] !== stepId && m.at(-1) !== stepId) return { ok: false, reason: 'folders.why.edge' };
  const first = m[0] === stepId ? m[1] : m[0], last = m.at(-1) === stepId ? m.at(-2) : m.at(-1);
  const twin = list(part).find((x) => x !== fo && x.first === first && x.last === last);
  if (twin) return { ok: false, reason: 'folders.why.same', vars: { name: twin.name } };
  fo.first = first; fo.last = last;
  sortFolders(part);
  return { ok: true };
}

/** Make the folders obey the rule: two that cross: the later is trimmed; two with the same steps: the inner goes; deeper than 8 goes. */
export function tidy(part) {
  if (!part.folders) return;
  const p = pos(part), out = [];
  for (const fo of [...part.folders].sort(byRun(p))) {
    let [a, b] = span(p, fo);
    for (const o of out) { const [c, d] = span(p, o); if (a > c && a <= d && b > d) a = d + 1; }
    if (a === undefined || b === undefined || b < a) continue;
    fo.first = part.features[a].id;
    if (out.some((o) => o.first === fo.first && o.last === fo.last)) continue;
    if (out.filter((o) => holds(p, o, fo)).length >= MAX_DEPTH) continue;
    out.push(fo);
  }
  store(part, out.sort(byRun(p)));
}

/**
 * After a move, a delete, a restore or a cut of steps: `before` is the list of step ids as it was, `moved` the step that was moved (an id),
 * the steps moved together (a Set), or null. Each folder keeps its surviving steps that still follow one another (the longest such run);
 * a moved or restored step that lands between them is in; no step left, no folder. With a Set, a folder made only of moved steps goes with them.
 */
export function afterChange(part, before, moved = null) {
  if (!part.folders) return;
  const old = new Map(before.map((id, i) => [id, i])), out = [];
  const gone = moved instanceof Set ? moved : new Set(moved === null ? [] : [moved]);
  const flat = part.features.filter((f) => !gone.has(f.id) && old.has(f.id)), now = new Map(flat.map((f, i) => [f.id, i]));   // the order without the steps that moved or came back
  for (const fo of part.folders) {
    const a = old.get(fo.first), b = old.get(fo.last);
    if (a === undefined && b === undefined) continue;
    const was = before.slice(Math.min(a ?? 0, b ?? before.length - 1), Math.max(a ?? 0, b ?? before.length - 1) + 1);
    if (moved instanceof Set && was.every((id) => gone.has(id))) { out.push({ ...fo }); continue; }
    const surv = was.filter((id) => now.has(id)).map((id) => now.get(id)).sort((x, y) => x - y);
    let best = [], run = [];
    for (const i of surv) { if (run.length && i === run.at(-1) + 1) run.push(i); else run = [i]; if (run.length > best.length) best = [...run]; }
    if (!best.length) continue;
    out.push({ ...fo, first: flat[best[0]].id, last: flat[best.at(-1)].id });   // a step that landed between first and last is inside
  }
  store(part, out);
  tidy(part);
}

/**
 * The steps `ids` (next to each other in the list, already where they belong) are to sit directly in the folder `folderId` (null: in none):
 * the folders around it grow over them, folders that are not around it let them go. A folder made only of these steps stays as it is when
 * `keep` (a whole folder was moved). → { ok } or { ok:false, reason, vars }; the part is changed only when ok.
 */
export function place(part, ids, folderId, keep = false) {
  const p = pos(part), at = ids.map((id) => p.get(id)).sort((a, b) => a - b), lo = at[0], hi = at.at(-1);
  const inner = keep ? list(part).filter((x) => { const [a, b] = span(p, x); return a >= lo && b <= hi; }) : [];
  const chain = folderId ? chainOf(part, folderId) : [];
  if (chain.some((x) => inner.includes(x))) return { ok: false, reason: 'folders.why.itself' };
  const want = new Map();
  for (const fo of list(part)) {
    if (inner.includes(fo)) continue;
    let [a, b] = span(p, fo);
    if (chain.includes(fo)) {
      if (b < lo - 1 || a > hi + 1) return { ok: false, reason: 'folders.why.edge' };
      a = Math.min(a, lo); b = Math.max(b, hi);
    } else if (a >= lo && b <= hi) continue;   // emptied: its steps left it
    else if (a < lo && b > hi) return { ok: false, reason: 'folders.why.edge' };
    else if (a >= lo && a <= hi) a = hi + 1;
    else if (b >= lo && b <= hi) b = lo - 1;
    want.set(fo, [a, b]);
  }
  const runs = [...want.values(), ...inner.map((x) => span(p, x))].map(String);
  for (const fo of chain) if (runs.indexOf(String(want.get(fo))) !== runs.lastIndexOf(String(want.get(fo)))) return { ok: false, reason: 'folders.why.same', vars: { name: fo.name } };
  const under = inner.length ? Math.max(...inner.map((x) => chainOf(part, x.id).length)) - Math.min(...inner.map((x) => chainOf(part, x.id).length)) + 1 : 0;
  if (chain.length + under > MAX_DEPTH) return { ok: false, reason: 'folders.why.deep', vars: { n: MAX_DEPTH } };
  if (chain.some((x) => x.use)) return { ok: false, reason: 'folders.why.component' };
  for (const [fo, [a, b]] of want) { fo.first = part.features[a].id; fo.last = part.features[b].id; }
  store(part, [...want.keys(), ...inner]);
  tidy(part);
  return { ok: true };
}

/**
 * The steps of an instance folder were built again (script-components.js): `was` are the ids of the old steps, `ids` of the new ones,
 * standing where the old ones stood. Every folder that held them holds the new ones.
 */
export function replaceSteps(part, orig, folderId, was, ids) {
  const gone = new Set(was), now = pos(part);
  for (const fo of list(part)) {
    if (fo.id === folderId) continue;
    const o = folderById(orig, fo.id), m = o ? members(orig, o) : [];
    if (!m.some((id) => gone.has(id))) continue;
    const run = [...m.filter((id) => !gone.has(id) && now.has(id)), ...ids].sort((a, b) => now.get(a) - now.get(b));
    fo.first = run[0]; fo.last = run.at(-1);
  }
  sortFolders(part);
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
    const use = readUse?.(r?.use);   // 0.16 MW.933: the folder is a component instance
    // 0.16 MW.1604: folders may lie inside one another; dropped: crossing ones, the same steps twice, a plain folder inside a component
    const crosses = () => out.some((o) => {
      const c = p.get(o.first), d = p.get(o.last);
      if (la < c || fi > d) return false;
      if (fi === c && la === d) return true;
      if (c <= fi && la <= d) return !!o.use && !use;
      return !(fi <= c && d <= la) || (!!use && !o.use);
    });
    const why = !id ? 'bad_id' : fi === undefined || la === undefined ? 'unknown' : la < fi ? 'order' : crosses() ? 'overlap' : '';
    if (why) { notes.push({ key: 'folders.file.' + why, vars: { name: nm || String(r?.id ?? '') } }); continue; }
    ids.add(id);
    out.push({ id, name: nm || 'Folder', first: r.first, last: r.last, open: r.open !== false, ...(use ? { use } : {}) });
  }
  out.sort(byRun(p));
  const kept = [];
  for (const fo of out) {
    if (kept.filter((o) => holds(p, o, fo)).length >= MAX_DEPTH) { notes.push({ key: 'folders.file.deep', vars: { name: fo.name, n: MAX_DEPTH } }); continue; }
    kept.push(fo);
  }
  return { folders: kept, notes };
}

/**
 * Rows of the history for drawing, in order: a folder { kind:'folder', folder, ids, open, depth } before what it holds; a step { kind:'step', id }
 * with, inside folders, `in` (the innermost) and `chain` (all, outermost first). Nothing inside a closed folder is listed (the folders inside keep
 * their own state). `force(id)` true opens every folder around a step for display only (a filter match inside, the rollback bar inside).
 */
export function rows(part, force = () => false) {
  const out = [], p = pos(part), sorted = [...list(part)].sort(byRun(p));
  const around = new Map(part.features.map((f) => [f.id, []]));
  for (const fo of sorted) for (const id of members(part, fo)) around.get(id).push(fo);
  const open = new Map(), idsOf = new Map(), done = new Set();
  const isOpen = (fo) => { if (!open.has(fo.id)) { idsOf.set(fo.id, members(part, fo)); open.set(fo.id, fo.open || idsOf.get(fo.id).some((i) => force(i, fo))); } return open.get(fo.id); };
  for (const f of part.features) {
    const chain = around.get(f.id);
    let shut = false;
    for (let k = 0; k < chain.length && !shut; k++) {
      const fo = chain[k], o = isOpen(fo);
      if (!done.has(fo.id)) { done.add(fo.id); out.push({ kind: 'folder', folder: fo, ids: idsOf.get(fo.id), open: o, depth: k }); }
      shut = !o;
    }
    if (shut) continue;
    out.push(chain.length ? { kind: 'step', id: f.id, in: chain.at(-1).id, chain: chain.map((x) => x.id) } : { kind: 'step', id: f.id });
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

/**
 * 0.16 MW.1336: the steps under each body, for the Bodies list. One pass says which steps built which body; a body's own list is
 * worked out when it is asked for.  → { of(id) → [step ids in build order], rest() → [ids in no listed body] }
 * memory (a Map the caller keeps): a suppressed, rolled back or failing step builds nothing, so it stays under the bodies it built
 * while it was last built (nothing is written into the part). Never throws on partial results.
 */
export function bodyLists(part, results, bodyIds, depsOf, memory = new Map()) {
  const res = results || new Map(), hist = new Map(), builders = new Set(), own = new Map();
  for (const f of part.features) {
    const made = res.get(f.id)?.made || [], gone = res.get(f.id)?.gone || made.gone || [];
    if (!made.length && !gone.length) continue;
    builders.add(f.id);
    const next = made.map((m) => [m.id, new Set([...(m.from || []).flatMap((id) => [...(hist.get(id) || [])]), f.id])]);
    for (const [id, steps] of next) hist.set(id, steps);
    for (const id of gone) if (hist.has(id) && !next.some(([n]) => n === id)) hist.get(id).add(f.id);
  }
  const byId = new Map(part.features.map((f) => [f.id, f]));
  const ok = (id) => res.get(id)?.status === 'ok';
  const key = (f) => [f.id, f.type, f.sketch ?? f.name].join(' ');   // a step's own sizes may change while it is off or being edited
  for (const [body, steps] of hist) {
    for (const id of steps) {
      const f = byId.get(id);
      if (!f) continue;
      const k = key(f);
      if (!own.has(k)) own.set(k, new Set());
      own.get(k).add(body);
    }
  }
  for (const [k, set] of own) memory.set(k, set);
  const kept = new Map();   // body id → the steps that are not built now and were its steps when they were
  for (const f of part.features) {
    if (ok(f.id) || builders.has(f.id)) continue;
    for (const body of memory.get(key(f)) || []) { if (!kept.has(body)) kept.set(body, new Set()); kept.get(body).add(f.id); }
  }
  const closure = (seeds) => {
    const out = new Set(seeds.filter((id) => byId.has(id))), stack = [...out];
    while (stack.length) {
      const f = byId.get(stack.pop());
      for (const d of depsOf(f) || []) {
        if (out.has(d) || builders.has(d) || !byId.has(d) || (ok(f.id) && !ok(d))) continue;
        if (!ok(d) && memory.has(key(byId.get(d)))) continue;   // a step that built another body is not pulled in while it is off
        out.add(d); stack.push(d);
      }
    }
    for (const f of part.features) if (f.type === 'thread' && !builders.has(f.id) && ok(f.id) && (depsOf(f) || []).some((d) => builders.has(d) && out.has(d))) out.add(f.id);
    return out;
  };
  const seedsOf = (body) => [...(hist.get(body) || []), ...(kept.get(body) || [])];
  const inOrder = (ids) => part.features.filter((f) => ids.has(f.id)).map((f) => f.id);
  return {
    of: (body) => inOrder(closure(seedsOf(body))),
    rest: () => { const held = closure(bodyIds.flatMap(seedsOf)); return part.features.filter((f) => !held.has(f.id)).map((f) => f.id); },
  };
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
