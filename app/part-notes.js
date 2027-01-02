/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-notes.js — numbered notes pinned to the part (0.13 MW.65; DOM-free).
 *
 *   part.notes = [{ id, n, text, on: { kind: 'face'|'edge'|'point'|'sketch', ref }, at: [x, y, z], by, date, done, lost }]
 *
 * `ref` is the stable reference of topo-refs.js ({name, at} face, {kind:'edge', faces, ...} edge, {kind:'vertex', ...} point); a
 * sketch note's ref is { feature: '<sketch feature id>', item?: '<entity id>' }. Notes are not history steps of the model and
 * never ask for a rebuild: only resolveNotes() runs after one, to move each note with what it is on, or mark it `lost` (it stays at
 * its last place). A file key `notes`; an older reader builds the part from the keys it knows and ignores it (no version change).
 * Save as script leaves notes out. Limits: text 2,000 characters, 2,000 notes.
 *
 * 0.16 MW.1710: a sketch note may be on a 3D sketch (item P1, L2, A1, O1, S4, S1:2) and, on a curve, keeps `t` in its ref: the
 * share of the curve's length. After a rebuild it moves with its item, plane sketches too (note-curves.js). Older readers
 * ignore `t` (no version change); they show a note on a 3D sketch as lost.
 *
 * 0.14 MW.251, both optional and absent when unused (so an older note reads and writes as before, no version change):
 * `ai: true` the note is ticked For the assistant; `replies: [{ text, by, date }]` answers under it (20 at most, 2,000 characters
 * each; `date` is a UTC time "2026-12-07T14:03:00Z"). The assistant's tools are note-tools.js.
 *
 * 0.16 MW.1148 four kinds that need no place: `feature` (ref { feature: 'fN' }), `body` (ref { body: <body id> }), `param` (ref { name })
 * and `part` (ref {}: the whole part, never lost). For these `at` may be absent (no marker is drawn); the other kinds keep `at` as before.
 * Lost: the feature, the body (among the bodies of the build) or the parameter is gone; found again when it is back. An older release
 * drops these kinds when it reads the file and loses them on its next save.
 * 0.15 MW.604 `pic`: a small JPEG of the view. 0.15 MW.700 `marks`: what was drawn on it, optional and only with a `pic`
 * (absent when nothing is drawn): [{ kind: 'pen'|'arrow'|'oval'|'box', color, width, points: [[x, y], …] }] in picture pixels.
 * A pen stroke has 2 points or more, the others exactly 2 (tail and head, or opposite corners). note-marks.js draws them.
 */
import * as TR from './topo-refs.js';
import { ORIGIN } from './sketch.js';
import { t } from './i18n.js';
import { itemCurve, itemExists } from './note-curves.js';
import { nw } from './note-s3d-words.js';

export const MAX_TEXT = 2000;
export const MAX_NOTES = 2000;
export const MAX_REPLIES = 20;
export const KINDS = ['face', 'edge', 'point', 'sketch', 'feature', 'body', 'param', 'part'];
/** 0.16 MW.1148: kinds of a note about a thing that has no place in the view: `at` is optional. */
export const NO_AT = ['feature', 'body', 'param', 'part'];
const BODY_ID = /^f\d{1,16}(:\d{1,4})?(@f\d{1,16}#\d{1,4}){0,24}$/;   // the body id of bodies.js (not imported: that file pulls in the kernel)
const PARAM_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;
const REF_KIND = { face: 'face', edge: 'edge', point: 'vertex' };

const r6 = (v) => +v.toFixed(6);
const pt3 = (p) => Array.isArray(p) && p.length === 3 && p.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e7);
const clean1 = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').slice(0, n);
const isoDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? String(d) : '';
const today = () => new Date().toISOString().slice(0, 10);
const list = (part) => part.notes || [];
const isoTime = (d) => (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z)?$/.test(String(d)) ? String(d) : '');
const nowTime = () => new Date().toISOString().slice(0, 19) + 'Z';
/** A file's `replies` → the clean list (empty or broken answers are dropped). */
function cleanReplies(raw) {
  const out = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    if (out.length >= MAX_REPLIES) break;
    if (!r || typeof r !== 'object' || typeof r.text !== 'string') continue;
    const text = clean1(r.text, MAX_TEXT).trim();
    if (text) out.push({ text, by: clean1(r.by, 60), date: isoTime(r.date) });
  }
  return out;
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The `on` of an untrusted note → clean, or null. */
export function cleanOn(on) {
  if (!on || typeof on !== 'object' || !KINDS.includes(on.kind)) return null;
  if (on.kind === 'part') return { kind: 'part', ref: {} };
  if (!on.ref || typeof on.ref !== 'object') return null;
  if (on.kind === 'feature') return typeof on.ref.feature === 'string' && /^f\d+$/.test(on.ref.feature) ? { kind: 'feature', ref: { feature: on.ref.feature } } : null;
  if (on.kind === 'body') return typeof on.ref.body === 'string' && on.ref.body.length <= 300 && BODY_ID.test(on.ref.body) ? { kind: 'body', ref: { body: on.ref.body } } : null;
  if (on.kind === 'param') return typeof on.ref.name === 'string' && PARAM_NAME.test(on.ref.name) ? { kind: 'param', ref: { name: on.ref.name } } : null;
  if (on.kind === 'sketch') {
    if (typeof on.ref.feature !== 'string' || !/^f\d+$/.test(on.ref.feature)) return null;
    const out = { kind: 'sketch', ref: { feature: on.ref.feature, ...(typeof on.ref.item === 'string' && /^[A-Za-z0-9_.-]{1,40}(:\d{1,4})?$/.test(on.ref.item) ? { item: on.ref.item } : {}),
      ...(typeof on.ref.t === 'number' && on.ref.t >= 0 && on.ref.t <= 1 ? { t: +on.ref.t.toFixed(9) } : {}) } };   // 0.16 MW.1710: the place along the curve
    if (typeof on.inst === 'string') out.inst = on.inst.slice(0, 40);
    return out;
  }
  const ref = TR.cleanRef(REF_KIND[on.kind], on.ref);
  if (!ref) return null;
  return { kind: on.kind, ref, ...(typeof on.inst === 'string' ? { inst: on.inst.slice(0, 40) } : {}) };
}

/** A file's `notes` → the clean list (a broken note is dropped; the rest renumbered only when numbers clash). */
export const MARK_KINDS = ['pen', 'arrow', 'oval', 'box'];
export const MARK_COLORS = ['red', 'yellow', 'blue', 'black'];
export const MARK_WIDTHS = [3, 7];
export const MAX_MARKS = 100;
export const MAX_MARK_POINTS = 4000;
/** A file's or the drawing tool's strokes → the clean list (a broken stroke is dropped; [] when nothing is left). */
export function cleanMarks(raw) {
  const out = [];
  let total = 0;
  for (const m of Array.isArray(raw) ? raw : []) {
    if (out.length >= MAX_MARKS) break;
    if (!m || !MARK_KINDS.includes(m.kind) || !MARK_COLORS.includes(m.color) || !MARK_WIDTHS.includes(m.width) || !Array.isArray(m.points)) continue;
    const n = m.points.length;
    if (m.kind === 'pen' ? n < 2 : n !== 2) continue;
    if (total + n > MAX_MARK_POINTS || !m.points.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && v >= -4000 && v <= 4000))) continue;
    total += n;
    out.push({ kind: m.kind, color: m.color, width: m.width, points: m.points.map((p) => [+p[0].toFixed(1), +p[1].toFixed(1)]) });
  }
  return out;
}
/** `pic` and, only when there are any, its `marks`, as the keys of a note. */
const picKeys = (pic, marks) => { const p = cleanPic(pic); if (!p) return {}; const m = cleanMarks(marks); return { pic: p, ...(m.length ? { marks: m } : {}) }; };

/** 0.15 MW.604: the picture of the view kept on a note: a small JPEG as a data address, at most MAX_PIC characters; anything else is dropped. */
export const MAX_PIC = 90000;
export const cleanPic = (v) => (typeof v === 'string' && v.length <= MAX_PIC && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '');
export function cleanNotes(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [], ids = new Set(), ns = new Set();
  for (const r of raw) {
    if (out.length >= MAX_NOTES) break;
    if (!r || typeof r !== 'object' || typeof r.text !== 'string') continue;
    const on = cleanOn(r.on);
    const free = !!on && NO_AT.includes(on.kind);
    if (!on || (!pt3(r.at) && !(free && r.at === undefined))) continue;
    let id = typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(r.id) && !ids.has(r.id) ? r.id : null;
    let n = Number.isInteger(r.n) && r.n > 0 && !ns.has(r.n) ? r.n : null;
    const replies = cleanReplies(r.replies);
    out.push({ id, n, text: clean1(r.text, MAX_TEXT), on, ...(pt3(r.at) ? { at: r.at.map(r6) } : {}), by: clean1(r.by, 60), date: isoDay(r.date), done: !!r.done, lost: !!r.lost,
      ...(r.ai === true ? { ai: true } : {}), ...picKeys(r.pic, r.marks), ...(replies.length ? { replies } : {}) });
    if (id) ids.add(id); if (n) ns.add(n);
  }
  let seq = 1;
  for (const o of out) { if (!o.id) { while (ids.has('n' + seq)) seq++; o.id = 'n' + seq; ids.add(o.id); } }
  let m = 1;
  for (const o of out) { if (!o.n) { while (ns.has(m)) m++; o.n = m; ns.add(m); } }
  return out;
}

/** The note with this id or number, or null. */
export const byId = (part, id) => list(part).find((x) => x.id === id || x.n === id) || null;
const nextId = (part) => { const used = new Set(list(part).map((x) => x.id)); let i = list(part).length + 1; while (used.has('n' + i)) i++; return 'n' + i; };
const nextN = (part) => list(part).reduce((m, x) => Math.max(m, x.n), 0) + 1;

/** Add a note: { text, on, at, by? } → the note, or { error } (empty text, too many, a reference nobody can keep). */
export function addNote(part, { text, on, at, by = '', date, ai = false, pic = '', marks } = {}) {
  const tx = clean1(text, MAX_TEXT).trim();
  if (!tx) return { error: 'notes.err.empty' };
  if (list(part).length >= MAX_NOTES) return { error: 'notes.err.many' };
  const o = cleanOn(on);
  if (!o || (!pt3(at) && !(NO_AT.includes(o.kind) && at == null))) return { error: 'notes.err.where' };
  const note = { id: nextId(part), n: nextN(part), text: tx, on: o, ...(pt3(at) ? { at: at.map(r6) } : {}), by: clean1(by, 60), date: isoDay(date) || today(), done: false, lost: false, ...(ai ? { ai: true } : {}), ...picKeys(pic, marks) };
  (part.notes = list(part).slice()).push(note);
  return note;
}

/** Change the text, the done tick, the For the assistant tick and / or the drawing on the picture. → the note or null. */
export function editNote(part, id, { text, done, ai, marks } = {}) {
  const note = byId(part, id);
  if (!note) return null;
  if (text !== undefined) { const tx = clean1(text, MAX_TEXT).trim(); if (!tx) return { error: 'notes.err.empty' }; note.text = tx; }
  if (done !== undefined) note.done = !!done;
  if (ai !== undefined) { if (ai) note.ai = true; else delete note.ai; }
  if (marks !== undefined) { const m = note.pic ? cleanMarks(marks) : []; if (m.length) note.marks = m; else delete note.marks; }
  return note;
}

/** Put an answer under a note. → the answer, null (no such note) or { error } (empty text, 20 answers already). */
export function addReply(part, id, { text, by = '', date } = {}) {
  const note = byId(part, id);
  if (!note) return null;
  const tx = clean1(text, MAX_TEXT).trim();
  if (!tx) return { error: 'notes.err.empty' };
  if ((note.replies || []).length >= MAX_REPLIES) return { error: 'notes.err.replies' };
  const reply = { text: tx, by: clean1(by, 60), date: isoTime(date) || nowTime() };
  note.replies = [...(note.replies || []), reply];
  return reply;
}

/** Delete a note (the others keep their numbers until Renumber). → true when there was one. */
export function removeNote(part, id) {
  const note = byId(part, id);
  if (!note) return false;
  part.notes = list(part).filter((x) => x !== note);
  if (!part.notes.length) delete part.notes;
  return true;
}

/** Number the notes 1, 2, 3 … in their present order of number. */
export function renumber(part) {
  const l = list(part).slice().sort((a, b) => a.n - b.n);
  l.forEach((x, i) => { x.n = i + 1; });
  return l.length;
}

/** Counts for the panel's tab: open (not done, not lost), done, lost. A lost note is counted apart. */
export function counts(part, extra = []) {
  const all = [...list(part), ...extra];
  return { open: all.filter((x) => !x.done && !x.lost).length, done: all.filter((x) => x.done && !x.lost).length, lost: all.filter((x) => x.lost).length, all: all.length };
}
export const stateOf = (n) => (n.lost ? 'lost' : n.done ? 'done' : 'open');

/** The notes the filter and search let through. filter: 'all' | 'open' | 'done' | 'lost'. */
export function filtered(part, { filter = 'all', query = '', extra = [] } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const keep = (n) => (filter === 'all' || stateOf(n) === filter)
    && (!q || n.text.toLowerCase().includes(q) || String(n.by || '').toLowerCase().includes(q) || String(n.n) === q || String(n.partName || '').toLowerCase().includes(q));
  return [...list(part).filter(keep).sort((a, b) => a.n - b.n), ...extra.filter(keep)];   // a placed part's own notes follow, in their own order
}

// ------------------------------------------------------------------------------------------------ following a rebuild

/** The nearest point of a record's geometry to p (face: its plane or axis; edge: its segment or circle; vertex: itself). */
export function nearestOn(kind, rec, p) {
  if (kind === 'vertex') return [...rec.at];
  if (kind === 'face') {
    if (rec.type === 'plane' && rec.n) { const d = (p[0] - rec.at[0]) * rec.n[0] + (p[1] - rec.at[1]) * rec.n[1] + (p[2] - rec.at[2]) * rec.n[2]; return [p[0] - d * rec.n[0], p[1] - d * rec.n[1], p[2] - d * rec.n[2]]; }
    return [...rec.at];
  }
  if (rec.circ) {
    const { c, n, r } = rec.circ;
    const v = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
    const d = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
    const q = [v[0] - d * n[0], v[1] - d * n[1], v[2] - d * n[2]];
    const l = Math.hypot(q[0], q[1], q[2]);
    if (l < 1e-12) return [...rec.at];
    return [c[0] + q[0] / l * r, c[1] + q[1] / l * r, c[2] + q[2] / l * r];
  }
  const a = rec.a, b = rec.b, ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  const u = L2 < 1e-18 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / L2));
  return [a[0] + u * ab[0], a[1] + u * ab[1], a[2] + u * ab[2]];
}

/** 0.14 MW.65 lane 2: a sketch note holds while its sketch step is there and, when it names an item, the item is in the sketch.
 *  0.16 MW.1710: a 3D sketch too. */
export function sketchHolds(part, ref) {
  const f = part.features.find((g) => g.id === ref.feature && (g.type === 'sketch' || g.type === 'sketch3d'));
  if (!f) return false;
  if (!ref.item || ref.item === ORIGIN) return true;
  return itemExists(f, ref.item);
}

/**
 * 0.16 MW.1710: a sketch note follows its item: `at` is the point, or the curve's point at `t`. A note with no `t` takes the
 * place of the curve nearest its old `at` once and keeps that `t`. An item that cannot be placed now (the sketch is not built)
 * leaves the note where it was. → true when something changed.
 */
function followSketch(part, nt, regen) {
  const c = itemCurve(part, nt.on.ref, regen);
  if (!c || !nt.at) return false;
  let moved = false;
  if (!c.point && nt.on.ref.t === undefined) { nt.on.ref = { ...nt.on.ref, t: +c.nearest(nt.at).toFixed(9) }; moved = true; }
  const at = (c.point || c.at(nt.on.ref.t)).map(r6);
  if (!pt3(at) || dist(at, nt.at) <= 1e-9) return moved;
  nt.at = at;
  return true;
}

/**
 * After a rebuild: find what each note is on through the stable reference code (topo-refs.js, "nearest of the same name"). Found →
 * `at` moves to the nearest point of that face / edge / corner to the old `at`, `lost` is cleared; not found → `lost: true`, `at` stays.
 * A sketch note follows its feature (lost when that step is gone). Returns the number of notes that changed. `regen` = the rebuild.
 * With no named geometry (a mesh-only kernel) nothing is judged: a note is never marked lost for want of names.
 */
export function resolveNotes(part, regen, only = null) {
  return resolveItems(part, list(part).filter((x) => !x.on.inst), regen, only);
}

/** The rule of resolveNotes for any list of pinned things ({ on, at, lost }): notes, and the annotations of part-annotations.js. */
export function resolveItems(part, own, regen, only = null) {
  let changed = 0;
  if (!own.length || !regen) return 0;
  const tbl = TR.tables(regen);
  const named = tbl.faces.length > 0;
  for (const nt of (only || own)) {
    if (nt.on.kind === 'sketch') {
      const lost = !sketchHolds(part, nt.on.ref);
      const moved = !lost && followSketch(part, nt, regen);
      if (lost !== nt.lost || moved) { nt.lost = lost; changed++; }
      continue;
    }
    if (NO_AT.includes(nt.on.kind)) {   // 0.16 MW.1148: held by the feature id, the body id or the parameter name; the whole part is never judged
      const lost = heldGone(part, nt.on, regen);
      if (lost !== null && lost !== nt.lost) { nt.lost = lost; changed++; }
      continue;
    }
    if (!named) continue;
    const kind = REF_KIND[nt.on.kind];
    const rec = TR.find(kind, tbl, nt.on.ref);
    if (!rec) { if (!nt.lost) { nt.lost = true; changed++; } continue; }
    const at = nearestOn(kind, rec, nt.at).map(r6);
    if (nt.lost || dist(at, nt.at) > 1e-9) changed++;
    nt.lost = false; nt.at = at;
    nt.on.ref = { ...nt.on.ref, at: [...rec.at] };
  }
  return changed;
}

/** 0.16 MW.1148: a parameter was renamed: the notes on it follow the new name (called inside the rename's own undo step). → the number of notes changed. */
export function renameParam(part, from, to) {
  let n = 0;
  for (const nt of list(part)) if (nt.on.kind === 'param' && nt.on.ref.name === from && !nt.on.inst) { nt.on.ref = { name: to }; n++; }
  return n;
}

/** 0.16 MW.1148: is what a feature, body or parameter note is on gone? → true / false, or null when it cannot be judged (a part note; a body with no list of bodies). */
function heldGone(part, on, regen) {
  if (on.kind === 'feature') return !(part.features || []).some((f) => f.id === on.ref.feature);
  if (on.kind === 'param') return !(part.params?.vars || []).some((v) => v.name === on.ref.name);
  if (on.kind === 'body') {
    const bs = regen && Array.isArray(regen.bodies) ? regen.bodies : null;
    if (!bs || (!bs.length && !regen.exact)) return null;   // the default kernel has one solid and no bodies: not judged
    return !bs.some((b) => b.id === on.ref.body);
  }
  return null;
}

/**
 * 0.14 MW.65 lane 2: notes on a placed part belong to the ASSEMBLY (`asm.notes`, each `on` also holds `inst`, the instance id; `at` is in
 * the part's own axes so the marker rides with the part when a joint moves it). `buildOf(instId)` → { part, regen } of that instance, or
 * null when the instance is gone (the note is then lost). A part with no named geometry is not judged. Returns the number that changed.
 */
export function resolveAsmNotes(asm, buildOf, only = null) {
  let changed = 0;
  for (const nt of (only || list(asm))) {
    const b = nt.on.inst ? buildOf(nt.on.inst) : null;
    if (!b) { if (!nt.lost) { nt.lost = true; changed++; } continue; }
    if (nt.on.kind === 'sketch') {
      const lost = !sketchHolds(b.part, nt.on.ref), moved = !lost && followSketch(b.part, nt, b.regen);
      if (lost !== nt.lost || moved) { nt.lost = lost; changed++; }
      continue;
    }
    const tbl = TR.tables(b.regen || { faces: [], edges: [] });
    if (!tbl.faces.length) continue;
    const kind = REF_KIND[nt.on.kind];
    const rec = TR.find(kind, tbl, nt.on.ref);
    if (!rec) { if (!nt.lost) { nt.lost = true; changed++; } continue; }
    const at = nearestOn(kind, rec, nt.at).map(r6);
    if (nt.lost || dist(at, nt.at) > 1e-9) changed++;
    nt.lost = false; nt.at = at;
    nt.on.ref = { ...nt.on.ref, at: [...rec.at] };
  }
  return changed;
}

/** An assembly file's `notes`: the clean list, a note with no instance dropped. */
export const cleanAsmNotes = (raw) => cleanNotes(raw).filter((n) => !!n.on.inst);

/** A placed part's own notes, as read-only rows of the assembly's list: { ...note, ro: true, inst, key, label, partName }. */
export function partNotesIn(asm) {
  const out = [];
  for (const inst of asm.instances || []) {
    const entry = asm.parts?.[inst.part];
    for (const n of entry?.part?.notes || []) out.push({ ...n, on: { ...n.on, inst: inst.id }, ro: true, inst: inst.id, key: 'p:' + inst.id + ':' + n.id, partName: inst.name || entry.name, label: (inst.name || entry.name) + ': ' + onLabel(entry.part, n) });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ words and CSV

/** "Face of Extrude 2" from the feature and face names. `part` gives feature names; the face name is '<feature>.<face>…'. */
export function onLabel(part, note, nameOf = null) {
  const featName = (id) => { const g = (part.features || []).find((x) => x.id === id); return g ? (g.name || g.type) : id; };
  const o = note.on;
  if (o.kind === 'part') return t('notes.on.part');
  if (o.kind === 'feature') return t('notes.on.feature', { name: featName(o.ref.feature) });
  if (o.kind === 'param') return t('notes.on.param', { name: o.ref.name });
  if (o.kind === 'body') return t('notes.on.body', { name: nameOf ? nameOf(o.ref.body) : bodyWords(part, o.ref.body, featName) });
  if (o.kind === 'sketch') {
    const f = (part.features || []).find((x) => x.id === o.ref.feature);
    const words = f?.type === 'sketch3d' ? itemWords(f.sketch3d, o.ref.item) : '';   // 0.16 MW.1710: "3D sketch 2, arc A1"
    return words ? featName(o.ref.feature) + ', ' + words : t('notes.on.sketch', { feature: featName(o.ref.feature) });
  }
  const ref = o.ref;
  if (o.kind === 'point') return t('notes.on.point', { feature: featName(TR.featuresOf(ref.name)[0] || '') });
  if (o.kind === 'edge') {
    const f = (ref.faces || []).map((n) => TR.featuresOf(n)[0]).filter(Boolean);
    return t('notes.on.edge', { feature: featName(f[0] || '') });
  }
  return t('notes.on.face', { feature: featName(TR.featuresOf(ref.name)[0] || '') });
}

/** 0.16 MW.1710: "arc A1", "side 2 of spline S1" for an item of a 3D sketch; '' for none. */
export function itemWords(sk, id) {
  if (!id) return '';
  const side = /^(S\d+):(\d+)$/.exec(id);
  if (side) return nw('notes.item.side', { n: Number(side[2]) + 1, id: side[1] });
  const kind = { P: 'point', L: 'line', S: 'spline', A: 'arc', O: 'circle', B: 'blend', X: 'meet' }[String(id)[0]];
  return kind ? nw('notes.item.' + kind, { id }) : String(id);
}

/** A body's name: its own (part.bodyInfo), else the name of the feature that made it. */
export const bodyWords = (part, id, featName = null) => part.bodyInfo?.[id]?.name || (featName ? featName((String(id).match(/f\d+/) || [''])[0]) : id);

const csvCell = (s) => { s = String(s ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
/** Save as CSV: number, text, on what, by, date, state. */
export function notesCsv(part, extra = []) {
  const rows = [[t('notes.csv.number'), t('notes.csv.text'), t('notes.csv.on'), t('notes.csv.by'), t('notes.csv.date'), t('notes.csv.state')]];
  for (const n of [...list(part).slice().sort((a, b) => a.n - b.n), ...extra]) rows.push([n.partName ? n.partName + ' ' + n.n : n.n, n.text, n.label || onLabel(part, n), n.by || '', n.date || '', t('notes.state.' + stateOf(n))]);
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
