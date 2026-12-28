/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-links.js — a part linked to its file (0.14 MW.359; DOM-free). Not the BimCraft / .3dm links (link-pc.js, part-link-pc.js).
 *
 * The assembly keeps its own copy of a linked part (it opens alone); asm.parts[pid].link = { file, hash, at, size, local } remembers the
 * file (asm-links-read.js). Nothing is read by itself: the page asks a host adapter (asm-links-host.js) when the assembly opens, when the
 * window gets focus and on "Check links", and this module compares what came back.
 *
 *   fileHash(part) → 16 hex digits                      the part as a file would hold it (without its id counter)
 *   linkOf(asm, pid) · isEdited(asm, pid)               edited here since it was read
 *   stateOf(entry, seen) → 'current' | 'changed' | 'missing' | 'noaccess' | 'unchecked'
 *       seen = { hash } (the file was read) | { missing: true } | { denied: true } | null (not asked yet)
 *   listLinks(asm, seen: Map(file → seen)) → [{ file, pids, copies, state, edited, name }]
 *   insertLinkedPart(asm, part, { file, at, size, place }) → instance           a second insert of the same file shares the entry
 *   planLinkUpdate(asm, pid, part, { builds, nextBuild }) → plan | null (null: the file is the part already)   changes nothing
 *   applyLinkUpdate(asm, plan, part, { file, size, at }) → { pid, instances }       one edit; joints kept as Replace part keeps them
 *   relink(asm, pid, part, ...) = the same with a new file name                   breakLink(asm, pid) → keeps the copy
 *   linkInstance(asm, instId, part, plan opts) → plan / applyLink(…): Replace with a link (a copied part picks its file)
 */
import * as A from './assembly.js';
import * as P from './part.js';
import * as R from './asm-replace.js';
import { hashOf } from './asm-sub.js';
import { applyForm, savedState, familyOf } from './asm-form.js';
import { configure } from './asm-config.js';
import { t } from './i18n.js';

const clean = (part) => { const j = JSON.parse(P.toJSON(P.readPart(JSON.parse(JSON.stringify(part))))); delete j.seq; delete j.formatVersion; return j; };
export const fileHash = (part) => hashOf(clean(part));
export const linkOf = (asm, pid) => asm.parts[pid]?.link || null;
export const isEdited = (asm, pid) => { const e = asm.parts[pid]; return !!e?.link?.local && fileHash(e.part) !== e.link.local; };

export function stateOf(entry, seen) {
  if (!entry?.link) return 'unchecked';
  if (!seen) return 'unchecked';
  if (seen.denied) return 'noaccess';
  if (seen.missing) return 'missing';
  return seen.hash === entry.link.hash ? 'current' : 'changed';
}

/** One row for each linked file (copies of it share one part, and so do parts of the same file read twice). */
export function listLinks(asm, seen = new Map()) {
  const rows = new Map();
  for (const [pid, e] of Object.entries(asm.parts)) {
    if (!e.link) continue;
    let r = rows.get(e.link.file);
    if (!r) rows.set(e.link.file, r = { file: e.link.file, name: e.name, pids: [], copies: 0, state: 'current', edited: false });
    r.pids.push(pid);
    r.copies += asm.instances.filter((i) => i.part === pid).length;
    r.edited = r.edited || isEdited(asm, pid);
    const s = stateOf(e, seen.get(e.link.file));
    const rank = { current: 0, unchecked: 1, noaccess: 2, missing: 3, changed: 4 };
    if (r.pids.length === 1 || rank[s] > rank[r.state]) r.state = s;
  }
  return [...rows.values()];
}

const stamp = (part, file, size, at) => ({ file: String(file).slice(0, 300), hash: fileHash(part), local: fileHash(part), ...(at ? { at: String(at).slice(0, 40) } : {}), ...(Number.isFinite(size) ? { size } : {}) });

export function insertLinkedPart(asm, part, { file, at = null, size = null, place = null } = {}) {
  if (!file) throw new Error(t('mw359.err_no_file'));
  const h = fileHash(part);
  let pid = Object.keys(asm.parts).find((k) => asm.parts[k].link?.file === file && asm.parts[k].link.hash === h && !asm.parts[k].cfg?.form && !isEdited(asm, k));
  if (!pid) {
    const inst = A.insertPart(asm, P.readPart(JSON.parse(JSON.stringify(part))), { place });
    asm.parts[inst.part].link = stamp(part, file, size, at);
    return inst;
  }
  return A.insertPart(asm, null, { pid, place });
}

/** What an update does to the joints, without doing it. null when the file's part is the one here. */
export function planLinkUpdate(asm, pid, part, { builds, nextBuild = null } = {}) {
  const e = asm.parts[pid];
  if (!e?.link) throw new Error(t('mw359.err_not_linked'));
  const inst = asm.instances.find((i) => i.part === pid);
  if (!inst) throw new Error(t('mw181.err_no_part'));
  const next = heldIn(part, e.cfg).part;   // MW.1504: the file's part with this placement's own values
  if (fileHash(next) === fileHash(e.part)) return null;
  return { ...R.planReplace(asm, inst.id, { part: next }, { all: true, builds, nextBuild }), linkPid: pid };
}

/** 0.16 MW.1504: the file's part as a placement holding form values (or their family) takes it → { part, cfg | null }. */
function heldIn(part, cfg) {
  if (!cfg || (cfg.name && !cfg.form)) return { part, cfg: null };
  const made = cfg.name ? configure(part, cfg.name) : { part, refused: [] };
  const name = cfg.name && !made.refused.length && part.configs?.rows.some((r) => r.name === cfg.name) ? cfg.name : '';
  const held = applyForm(name ? made.part : part, cfg.form, { check: false });
  const form = held.form && (Object.keys(held.form.vars).length || held.form.lost) ? held.form : null;
  return { part: held.part, cfg: { name, family: familyOf(part), saved: savedState(part, Object.keys(form?.vars || {})), ...(form ? { form } : {}) } };
}

/** Do it (the caller makes it one undo step). The name stays what the assembly calls it; the link follows the part. */
export function applyLinkUpdate(asm, plan, part, { file = null, size = null, at = null, world = null } = {}) {
  const old = asm.parts[plan.oldPid];
  const link = stamp(part, file ?? old.link.file, size ?? old.link.size, at ?? old.link.at);
  const cfg = heldIn(part, old.cfg).cfg;
  const done = R.applyReplace(asm, plan, { takeName: false, world });
  if (cfg) { asm.parts[done.pid].cfg = cfg; link.local = fileHash(asm.parts[done.pid].part); }
  asm.parts[done.pid].link = link;
  return done;
}

/** 0.15 MW.881: the file differs from the part here in looks or names only (the caller knows: asm-geo-key.js sameSolid): the part is
 *  swapped where it is. No face changes, so no joint, contact face or kept arrangement is touched. The assembly keeps its own name. */
export function applyLooksUpdate(asm, pid, part, { file = null, size = null, at = null } = {}) {
  const e = asm.parts[pid];
  const next = JSON.parse(P.toJSON(P.readPart(JSON.parse(JSON.stringify(part)))));
  next.name = e.part.name;
  e.part = next;
  e.link = { ...stamp(part, file ?? e.link.file, size ?? e.link.size, at ?? e.link.at), local: fileHash(next) };
  return e;
}

/** The part is the file's already (only the record changes): hash, time and size are taken again. */
export function touchLink(asm, pid, part, { file = null, size = null, at = null } = {}) {
  const e = asm.parts[pid];
  e.link = stamp(part, file ?? e.link.file, size ?? e.link.size, at ?? e.link.at);
  if (e.cfg?.form) e.link.local = fileHash(e.part);
}

export function breakLink(asm, pid) {
  const e = asm.parts[pid];
  if (!e?.link) return false;
  delete e.link;
  return true;
}

/** Replace with a link: a copied part takes the file's part (all its copies), faces matched as Replace part matches them. */
export function planLinkInstance(asm, instId, part, { builds, nextBuild = null } = {}) {
  const pid = asm.instances.find((i) => i.id === instId)?.part;
  if (!pid) throw new Error(t('mw181.err_no_part'));
  if (fileHash(part) === fileHash(asm.parts[pid].part)) return null;
  return { ...R.planReplace(asm, instId, { part }, { all: true, builds, nextBuild }), linkPid: pid };
}
export function applyLinkInstance(asm, plan, part, opts = {}) {
  const link = stamp(part, opts.file, opts.size, opts.at);
  const done = R.applyReplace(asm, plan, { takeName: false, world: opts.world || null });
  asm.parts[done.pid].link = link;
  return done;
}
/** The part is the file's already: just link it. */
export function linkAsIs(asm, pid, part, opts = {}) { asm.parts[pid].link = stamp(part, opts.file, opts.size, opts.at); }

/** What a file's text says about its part: { hash, part } or { missing: true } when it is no longer a part file. */
export function seenOf(text) {
  try {
    const part = P.readPart(JSON.parse(text));
    return { hash: fileHash(part), part };
  } catch { return { missing: true, bad: true }; }
}
