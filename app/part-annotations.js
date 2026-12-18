/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-annotations.js — datum flags, tolerance frames and size notes on the faces of the part (0.14 MW.405 lane 1; DOM-free).
 *
 *   part.annotations = [{ id, kind: 'datum'|'fcf'|'size', on: { kind: 'face'|'edge', ref }, at: [x, y, z], off: [dx, dy], hidden?, lost?,
 *                         …the fields gdt.js gives that kind }]
 *
 * `datum` = { letter }; `fcf` = { char, dia, tol, mod, datums, pre?, post?, above?, below? } (gdt.js newAnnotation / validate);
 * `size` = { text, plus?, minus? } (a plus and minus size) or { text?, upper?, lower? } (two limits). `on` and `at` are the stable
 * reference and the pinned point exactly as a note keeps them (part-notes.js, topo-refs.js); `off` is the screen offset in pixels of
 * the symbol from its pinned point, so the symbol keeps a readable size while the view turns.
 * Annotations are not history steps of the model and never ask for a rebuild: resolveAnnotations() runs after one and moves each to
 * its face, or marks it `lost` (it stays where it was). A file key `annotations` that an older reader ignores (no version change).
 * Save as script leaves them out (a script is made from the features). Limits: 2,000 annotations.
 * Symbols are gdt.js's own; none is drawn or tabulated here.
 */
import * as G from './gdt.js';
import { cleanOn, resolveItems } from './part-notes.js';
import * as TR from './topo-refs.js';
import { t } from './i18n.js';
import * as D from './part-dimensions.js';   // 0.14 MW.456: dimensions and ordinate series

export const MAX_ANNOTATIONS = 2000;
export const KINDS = ['datum', 'fcf', 'size', 'dim', 'ord'];
export const isDim = (a) => a && (a.kind === 'dim' || a.kind === 'ord');   // these carry `refs` or `origin`, not `on`
const ON_KINDS = ['face', 'edge'];
const FCF_KEYS = ['char', 'dia', 'tol', 'mod', 'datums', 'pre', 'post', 'above', 'below'];

const r6 = (v) => +v.toFixed(6);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const pt3 = (p) => Array.isArray(p) && p.length === 3 && p.every((x) => fin(x) && Math.abs(x) <= 1e7);
const off2 = (p) => Array.isArray(p) && p.length === 2 && p.every((x) => fin(x) && Math.abs(x) <= 2000);
const clean1 = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').slice(0, n);
const list = (part) => part.annotations || [];
export const DEFAULT_OFF = [46, -34];

/** The gdt.js fields of an annotation, cleaned and checked: { fields } or { error } (a plain-English reason). */
function gdtFields(kind, src) {
  if (kind === 'size') {
    const o = { text: clean1(src.text, 40).trim() };
    const num = (v) => (v === undefined || v === null || v === '' ? undefined : fin(v) && Math.abs(v) <= 1e6 ? v : NaN);
    for (const k of ['plus', 'minus', 'upper', 'lower']) { const v = num(src[k]); if (Number.isNaN(v)) return { error: t('annot.err.size_number') }; if (v !== undefined) o[k] = v; }
    const pm = o.plus !== undefined || o.minus !== undefined, lim = o.upper !== undefined || o.lower !== undefined;
    if (pm && lim) return { error: t('annot.err.size_both') };
    if (!o.text && !pm && !lim) return { error: t('annot.err.size_empty') };
    if (lim && o.upper !== undefined && o.lower !== undefined && o.upper < o.lower) return { error: t('annot.err.size_limits') };
    return { fields: o };
  }
  const probe = { id: 'g1', kind, view: 'front', at: [0, 0], off: [0, 0] };
  if (kind === 'datum') probe.letter = String(src.letter ?? '');
  else for (const k of FCF_KEYS) if (src[k] !== undefined) probe[k] = src[k];
  let got;
  try { got = G.readNotes([probe])[0]; } catch (e) { return { error: String(e.message || e) }; }
  const out = {};
  for (const k of kind === 'datum' ? ['letter'] : FCF_KEYS) if (got[k] !== undefined) out[k] = got[k];
  return { fields: out };
}

/** A file's `annotations` → the clean list (a broken one is dropped; ids kept when sound and not repeated). */
export function cleanAnnotations(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [], ids = new Set();
  for (const r of raw) {
    if (out.length >= MAX_ANNOTATIONS) break;
    if (!r || typeof r !== 'object' || !KINDS.includes(r.kind)) continue;
    if (r.kind === 'dim' || r.kind === 'ord') {   // MW.456
      const c = D.cleanItem(r);
      if (!c) continue;
      const cid = typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(r.id) && !ids.has(r.id) ? r.id : null;
      out.push({ id: cid, ...c, ...(r.from === 'file' ? { from: 'file' } : {}) });
      if (cid) ids.add(cid);
      continue;
    }
    const on = cleanOn(r.on);
    if (!on || !ON_KINDS.includes(on.kind) || on.inst || !pt3(r.at)) continue;
    const g = gdtFields(r.kind, r);
    if (g.error) continue;
    const id = typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(r.id) && !ids.has(r.id) ? r.id : null;
    out.push({ id, kind: r.kind, on, at: r.at.map(r6), off: off2(r.off) ? r.off.map(r6) : [...DEFAULT_OFF], ...(r.hidden === true ? { hidden: true } : {}), ...(r.lost === true ? { lost: true } : {}), ...(r.from === 'file' ? { from: 'file' } : {}), ...g.fields });
    if (id) ids.add(id);
  }
  let seq = 1;
  for (const o of out) if (!o.id) { while (ids.has('an' + seq)) seq++; o.id = 'an' + seq; ids.add(o.id); }
  return out;
}

export const byId = (part, id) => list(part).find((x) => x.id === id) || null;
const nextId = (part) => { const used = new Set(list(part).map((x) => x.id)); let i = list(part).length + 1; while (used.has('an' + i)) i++; return 'an' + i; };

/** The datum letters that have a flag on the part. */
export const lettersUsed = (part) => list(part).filter((a) => a.kind === 'datum').map((a) => a.letter);
/** The first datum letter (gdt.js's list) that has no flag yet, or '' when all are used. */
export const nextLetter = (part) => { const used = new Set(lettersUsed(part)); return G.DATUM_LETTERS.find((L) => !used.has(L)) || ''; };

/** What a new annotation of this kind starts as (the gdt.js defaults; a datum takes the next free letter). */
export function defaults(part, kind) {
  if (kind === 'datum') return { letter: nextLetter(part) || 'A' };
  if (kind === 'fcf') { const a = G.newAnnotation('fcf', { char: 'flatness', tol: 0.05 }); const o = {}; for (const k of FCF_KEYS) if (a[k] !== undefined) o[k] = a[k]; return o; }
  return { text: '' };
}

/** Add one: { kind, on, at, off?, ...fields } → the annotation, or { error }. */
export function addAnnotation(part, spec = {}) {
  if (!KINDS.includes(spec.kind) || isDim(spec)) return { error: t('annot.err.kind') };
  if (list(part).length >= MAX_ANNOTATIONS) return { error: t('annot.err.many') };
  const on = cleanOn(spec.on);
  if (!on || !ON_KINDS.includes(on.kind) || on.inst || !pt3(spec.at)) return { error: t('annot.err.where') };
  const g = gdtFields(spec.kind, { ...defaults(part, spec.kind), ...spec });
  if (g.error) return { error: g.error };
  const a = { id: nextId(part), kind: spec.kind, on, at: spec.at.map(r6), off: off2(spec.off) ? spec.off.map(r6) : [...DEFAULT_OFF], ...g.fields };
  (part.annotations = list(part).slice()).push(a);
  return a;
}

/** Change fields of one (gdt.js fields, `off`). The change is checked as a whole and refused whole. → the annotation, null (none) or { error }. */
export function editAnnotation(part, id, patch = {}) {
  const a = byId(part, id);
  if (!a) return null;
  if (isDim(a)) {   // MW.456: the figure's tolerance, digits, plane and gap
    const r = D.editItem(a, patch);
    if (r.error) return { error: t(r.error) };
    if (patch.off !== undefined) { if (!off2(patch.off)) return { error: t('annot.err.where') }; a.off = patch.off.map(r6); }
    return a;
  }
  const merged = { ...a, ...patch };
  const g = gdtFields(a.kind, merged);
  if (g.error) return { error: g.error };
  if (patch.off !== undefined && !off2(patch.off)) return { error: t('annot.err.where') };
  const drop = a.kind === 'fcf' ? FCF_KEYS : a.kind === 'size' ? ['text', 'plus', 'minus', 'upper', 'lower'] : ['letter'];
  for (const k of drop) delete a[k];
  Object.assign(a, g.fields);
  if (patch.off !== undefined) a.off = patch.off.map(r6);
  return a;
}

/** Hide or show one (it stays in the list). → the annotation or null. */
export function hideAnnotation(part, id, hidden = true) {
  const a = byId(part, id);
  if (!a) return null;
  if (hidden) a.hidden = true; else delete a.hidden;
  return a;
}

/** Hide or show every one. → how many changed. */
export function hideAll(part, hidden) {
  let n = 0;
  for (const a of list(part)) if (!!a.hidden !== !!hidden) { if (hidden) a.hidden = true; else delete a.hidden; n++; }
  return n;
}

export function removeAnnotation(part, id) {
  const a = byId(part, id);
  if (!a) return false;
  part.annotations = list(part).filter((x) => x !== a);
  if (!part.annotations.length) delete part.annotations;
  return true;
}

/**
 * Problems on the part: a frame naming a datum letter with no flag; two flags with one letter (these two first, in list order, as
 * before); then, in list order, `lost`, `kind_face`, `needs_datum`, `tol_bad`, `size_limits`, `same`, and one `hidden` line with the count.
 * `regen` (a rebuild) is optional: without it the checks that need the faces (`kind_face`, and `lost` beyond the flag already kept) are skipped.
 * → [{ id, code, letter?, count?, fix? }]; `fix` is the name of the one-click remedy (applyFix), absent when the person must change it.
 */
export function issues(part, regen = null) {
  const out = [], seen = new Map(), first = new Map();
  for (const a of list(part)) if (a.kind === 'datum') { seen.set(a.letter, (seen.get(a.letter) || 0) + 1); if (!first.has(a.letter)) first.set(a.letter, a.id); }
  const free = nextLetter(part);
  for (const a of list(part)) {
    if (a.kind === 'datum' && seen.get(a.letter) > 1) out.push({ id: a.id, code: 'twice', letter: a.letter, ...(first.get(a.letter) !== a.id && free ? { fix: 'next_letter' } : {}) });
    if (a.kind === 'fcf') for (const d of a.datums || []) if (!seen.has(d.letter)) out.push({ id: a.id, code: 'no_flag', letter: d.letter, ...(dropLetterOk(a, d.letter) ? { fix: 'drop_letter' } : {}) });
  }
  const tbl = regen && regen.faces && regen.faces.length ? TR.tables(regen) : null;
  const dupe = new Set();
  let hidden = 0, firstHidden = null;
  for (const a of list(part)) {
    if (isDim(a)) { if (a.hidden) { hidden++; firstHidden = firstHidden || a.id; } continue; }   // MW.456's kinds get their own checks
    const rec = !a.lost && tbl && a.on ? TR.find(a.on.kind === 'edge' ? 'edge' : 'face', tbl, a.on.ref) : null;
    if (a.lost || (tbl && !rec)) out.push({ id: a.id, code: 'lost', fix: 'repick' });
    if (a.kind === 'fcf') {
      const c = G.CHARACTERISTICS[a.char];
      if (rec && a.on.kind === 'face' && c && typeof rec.type === 'string' && rec.type) {
        if (a.char === 'flatness' && rec.type !== 'plane') out.push({ id: a.id, code: 'kind_face', char: a.char });
        else if ((a.char === 'cylindricity' || a.char === 'circularity') && rec.type !== 'cylinder' && rec.type !== 'cone') out.push({ id: a.id, code: 'kind_face', char: a.char });
      }
      if (c && c.datums === 'required' && !(a.datums || []).length) out.push({ id: a.id, code: 'needs_datum', char: a.char });
      if (!fin(a.tol) || a.tol <= 0) out.push({ id: a.id, code: 'tol_bad' });
    } else if (a.kind === 'size') {
      if (['plus', 'minus', 'upper', 'lower'].some((k) => a[k] !== undefined && !fin(a[k]))) out.push({ id: a.id, code: 'tol_bad' });
      else if (fin(a.upper) && fin(a.lower) && a.upper < a.lower) out.push({ id: a.id, code: 'size_limits', fix: 'swap' });
    }
    if (a.kind !== 'datum' && a.on) {
      const key = JSON.stringify([a.kind, a.on.kind, a.on.ref && a.on.ref.name, a.on.ref && a.on.ref.at && a.on.ref.at.map((v) => +v.toFixed(3)), sameValues(a)]);
      if (dupe.has(key)) out.push({ id: a.id, code: 'same', fix: 'delete' }); else dupe.add(key);
    }
    if (a.hidden) { hidden++; firstHidden = firstHidden || a.id; }
  }
  if (hidden) out.push({ id: firstHidden, code: 'hidden', count: hidden, fix: 'show_all' });
  return out;
}
const sameValues = (a) => { const o = {}; for (const k of a.kind === 'fcf' ? FCF_KEYS : ['text', 'plus', 'minus', 'upper', 'lower']) if (a[k] !== undefined) o[k] = a[k]; return o; };
/** Removing a letter from a frame is offered only when what is left is still a frame gdt.js accepts. */
const dropLetterOk = (a, letter) => { const c = G.CHARACTERISTICS[a.char]; return !(c && c.datums === 'required' && (a.datums || []).filter((d) => d.letter !== letter).length === 0); };

/**
 * The one-click remedy of an issue from issues(): 'drop_letter' (the letter leaves the frame), 'next_letter' (the later flag takes the next
 * free letter; frames that name the old letter are listed, not changed), 'swap' (the limits), 'delete' (the second of two alike),
 * 'show_all'. 'repick' is the app's (it needs a click on the part: repickAnnotation). → { ok: true, … } or { error: code }.
 */
export function applyFix(part, issue) {
  const a = byId(part, issue.id);
  if (!a && issue.fix !== 'show_all') return { error: 'gone' };
  switch (issue.fix) {
    case 'drop_letter': {
      if (a.kind !== 'fcf' || !dropLetterOk(a, issue.letter)) return { error: 'refused' };
      a.datums = a.datums.filter((d) => d.letter !== issue.letter);
      return { ok: true };
    }
    case 'next_letter': {
      const L = nextLetter(part);
      if (a.kind !== 'datum' || !L) return { error: 'no_letter' };
      const old = a.letter;
      a.letter = L;
      return { ok: true, letter: L, frames: list(part).filter((f) => f.kind === 'fcf' && (f.datums || []).some((d) => d.letter === old)).map((f) => f.id) };
    }
    case 'swap': {
      if (a.kind !== 'size' || !fin(a.upper) || !fin(a.lower)) return { error: 'refused' };
      [a.upper, a.lower] = [a.lower, a.upper];
      return { ok: true };
    }
    case 'delete': return removeAnnotation(part, issue.id) ? { ok: true } : { error: 'gone' };
    case 'show_all': return { ok: true, n: hideAll(part, false) };
    default: return { error: 'no_fix' };
  }
}

/** Pick again: the annotation now stands on this face or edge ({ on, at } as addAnnotation takes them); `lost` clears. → the annotation, or { error }. */
export function repickAnnotation(part, id, tg = {}) {
  const a = byId(part, id);
  if (!a || isDim(a)) return { error: t('annot.err.kind') };
  const on = cleanOn(tg.on);
  if (!on || !ON_KINDS.includes(on.kind) || on.inst || !pt3(tg.at) || (a.kind !== 'size' && on.kind !== 'face')) return { error: t('annot.err.where') };
  a.on = on; a.at = tg.at.map(r6); delete a.lost;
  return a;
}

/** The words of an issue for a row's mark. */
export const issueText = (i) => t('annot.issue.' + i.code, { letter: i.letter, n: i.count, char: i.char ? (G.CHARACTERISTICS[i.char]?.label || '').replace(/ \(.*\)$/, '') : '' });

const num = (v) => String(Number(v.toFixed(4)));
const sgn = (v) => (v >= 0 ? '+' : '−') + num(Math.abs(v));
/** Short words for a list row: gdt.js describe() for a datum and a frame; a size note as its own text and limits. */
export function describeAnnotation(a) {
  if (isDim(a)) return D.describeItem(a, t);
  if (a.kind === 'size') {
    const lim = a.upper !== undefined || a.lower !== undefined
      ? [a.upper !== undefined ? t('annot.size.upper', { v: num(a.upper) }) : '', a.lower !== undefined ? t('annot.size.lower', { v: num(a.lower) }) : ''].filter(Boolean).join(' ')
      : [a.plus !== undefined ? sgn(Math.abs(a.plus)) : '', a.minus !== undefined ? sgn(-Math.abs(a.minus)) : ''].filter(Boolean).join(' ');
    return [a.text, lim].filter(Boolean).join(' ');
  }
  return G.describe(G.newAnnotation(a.kind, { ...a, id: 'g1', view: 'front', at: [0, 0], off: [0, 0] }));
}

/** The face or edge record each annotation is on, after a rebuild: found → `at` moves with it, `lost` clears; not found → `lost`. → the number changed. */
export function resolveAnnotations(part, regen, only = null) {
  const all = list(part), plain = all.filter((a) => !isDim(a));
  let n = resolveItems(part, only ? plain.filter((a) => only.includes(a)) : plain, regen, only ? only.filter((a) => !isDim(a)) : null);
  if (regen && all.length > plain.length && (regen.faces || []).length) {   // MW.456: no named geometry (the mesh kernel without names) is not judged
    const tbl = TR.tables(regen);
    if (tbl.faces.length) for (const a of all) if (isDim(a) && (!only || only.includes(a))) n += D.resolveItem(a, tbl);
  }
  return n;
}

// ------------------------------------------------------------------------------------------------ dimensions and ordinate series (MW.456)

/** Add a size dimension: spec = { mode, refs: [member], plane?, gap?, plus… } → the annotation or { error }. */
export function addDimension(part, regen, spec = {}) {
  if (list(part).length >= MAX_ANNOTATIONS) return { error: t('annot.err.many') };
  const it = D.makeDim(spec, TR.tables(regen));
  if (it.error) return { error: t(it.error) };
  const a = { id: nextId(part), ...it };
  (part.annotations = list(part).slice()).push(a);
  return a;
}
/** Add an ordinate series: spec = { origin, dir, members?, plane?, gap? } → the annotation or { error }. */
export function addOrdinate(part, regen, spec = {}) {
  if (list(part).length >= MAX_ANNOTATIONS) return { error: t('annot.err.many') };
  const it = D.makeOrd(spec, TR.tables(regen));
  if (it.error) return { error: t(it.error) };
  const a = { id: nextId(part), ...it };
  (part.annotations = list(part).slice()).push(a);
  return a;
}
/** A click with a series selected adds a member. → the series or { error }. */
export function addOrdinateMember(part, regen, id, member) {
  const a = byId(part, id);
  if (!a || a.kind !== 'ord') return { error: t('annot.err.kind') };
  const r = D.addMember(a, member, TR.tables(regen));
  if (r !== true) return { error: t(r.error) };
  return a;
}
/** The same origin, the other direction: a new, empty series. → the annotation or { error }. */
export function addOtherDirection(part, regen, id) {
  const a = byId(part, id);
  if (!a || a.kind !== 'ord') return { error: t('annot.err.kind') };
  const it = D.otherDirection(a, TR.tables(regen));
  if (it.error) return { error: t(it.error) };
  if (list(part).length >= MAX_ANNOTATIONS) return { error: t('annot.err.many') };
  const b = { id: nextId(part), ...it };
  (part.annotations = list(part).slice()).push(b);
  return b;
}
/** The key that cycles the annotation plane of a dimension or series. */
export function cyclePlane(part, regen, id) {
  const a = byId(part, id);
  if (!isDim(a)) return null;
  const tbl = TR.tables(regen);
  const dir = a.kind === 'ord' ? D.measureOrd(a, tbl).axis : (() => { const g = D.measureDim(a, tbl); return g.c ? g.d : g.p1 && g.p2 ? (() => { const v = [g.p2[0] - g.p1[0], g.p2[1] - g.p1[1], g.p2[2] - g.p1[2]]; const l = Math.hypot(...v) || 1; return v.map((x) => x / l); })() : null; })();
  if (!dir) return null;
  a.plane = D.nextPlane(a.plane, dir, a.kind === 'dim' && (a.mode === 'diameter' || a.mode === 'radius'));
  return a;
}

// ------------------------------------------------------------------------------------------------ onto a drawing view (lane 3)

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const segDist = (p, s) => {
  const dx = s[2] - s[0], dy = s[3] - s[1], L2 = dx * dx + dy * dy;
  const u = L2 < 1e-18 ? 0 : Math.max(0, Math.min(1, ((p[0] - s[0]) * dx + (p[1] - s[1]) * dy) / L2));
  return Math.hypot(p[0] - (s[0] + u * dx), p[1] - (s[1] + u * dy));
};

/**
 * Which annotations of the part go onto one drawing view, and where. view = { id, basis: { right, up, dir } (dir toward the viewer),
 * visible?: [[u1, v1, u2, v2]…] (the view's own visible edges, view millimetres), size? (model size, for a tolerance) };
 * notes = the drawing's notes (a symbol made from an annotation before is not made again: `src` + `view`).
 * A flat face is carried when its normal faces the viewer; a round hole is carried when seen end-on and its circle is among the view's
 * visible edges (else, without that data, when seen end-on); size notes have no drawing symbol of gdt.js and are not carried; a hidden
 * annotation is carried like a shown one. → { add: [{ src, kind, props: { at: [u, v], …gdt fields } }], skipped, why: { behind, again, lost, size }, wrong } (wrong = how many annotations Check annotations marks lost, tolerance or face kind).
 */
export function forDrawingView(part, regen, view, notes = []) {
  const why = { behind: 0, again: 0, lost: 0, size: 0 }, add = [];
  const tbl = TR.tables(regen);
  const { right, up, dir } = view.basis;
  const tol = Math.max(1e-6, (view.size || 100) * 1e-4);
  const done = new Set((notes || []).filter((n) => n.src && n.view === view.id).map((n) => n.src));
  for (const a of list(part)) {
    if (isDim(a)) continue;   // MW.456: carried by part-dimensions.js forDrawingView
    if (a.kind === 'size') { why.size++; continue; }
    if (done.has(a.id)) { why.again++; continue; }
    const rec = a.lost || a.on.kind !== 'face' ? null : TR.find('face', tbl, a.on.ref);
    if (!rec) { why.lost++; continue; }
    let at = [dot3(a.at, right), dot3(a.at, up)];
    if (rec.type === 'plane' && rec.n) {   // MW.952: a frame or flag read from a file also goes onto the edge view of its face (the face seen as a line)
      const facing = dot3(rec.n, dir);
      if (facing <= 0.1 && !(a.from === 'file' && Math.abs(facing) < 0.03)) { why.behind++; continue; }
    }
    else if (rec.type === 'cylinder' && rec.axis && rec.r > 0) {
      if (Math.abs(dot3(rec.axis.d, dir)) < 0.97) { why.behind++; continue; }
      const c = [dot3(rec.axis.o, right), dot3(rec.axis.o, up)];
      if (view.visible && !view.visible.some((s) => Math.abs(Math.hypot(s[0] - c[0], s[1] - c[1]) - rec.r) <= 0.05 * rec.r + tol && Math.abs(Math.hypot(s[2] - c[0], s[3] - c[1]) - rec.r) <= 0.05 * rec.r + tol)) { why.behind++; continue; }
      at = [c[0] + rec.r, c[1]];   // the rim of the hole at its right
    } else { why.behind++; continue; }
    const props = { at: at.map((v) => +v.toFixed(6)) };
    for (const k of a.kind === 'datum' ? ['letter'] : FCF_KEYS) if (a[k] !== undefined) props[k] = JSON.parse(JSON.stringify(a[k]));
    add.push({ src: a.id, kind: a.kind, props });
  }
  const wrong = new Set(issues(part, regen).filter((i) => i.code === 'lost' || i.code === 'tol_bad' || i.code === 'kind_face').map((i) => i.id)).size;   // MW.478: named in the message, carried as before
  return { add, skipped: why.behind + why.again + why.lost + why.size, why, wrong };
}
