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
 */
import * as TR from './topo-refs.js';
import { t } from './i18n.js';

export const MAX_TEXT = 2000;
export const MAX_NOTES = 2000;
export const KINDS = ['face', 'edge', 'point', 'sketch'];
const REF_KIND = { face: 'face', edge: 'edge', point: 'vertex' };

const r6 = (v) => +v.toFixed(6);
const pt3 = (p) => Array.isArray(p) && p.length === 3 && p.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e7);
const clean1 = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').slice(0, n);
const isoDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? String(d) : '';
const today = () => new Date().toISOString().slice(0, 10);
const list = (part) => part.notes || [];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The `on` of an untrusted note → clean, or null. */
export function cleanOn(on) {
  if (!on || typeof on !== 'object' || !KINDS.includes(on.kind) || !on.ref || typeof on.ref !== 'object') return null;
  if (on.kind === 'sketch') {
    if (typeof on.ref.feature !== 'string' || !/^f\d+$/.test(on.ref.feature)) return null;
    const out = { kind: 'sketch', ref: { feature: on.ref.feature, ...(typeof on.ref.item === 'string' && /^[A-Za-z0-9_.-]{1,40}$/.test(on.ref.item) ? { item: on.ref.item } : {}) } };
    if (typeof on.inst === 'string') out.inst = on.inst.slice(0, 40);
    return out;
  }
  const ref = TR.cleanRef(REF_KIND[on.kind], on.ref);
  if (!ref) return null;
  return { kind: on.kind, ref, ...(typeof on.inst === 'string' ? { inst: on.inst.slice(0, 40) } : {}) };
}

/** A file's `notes` → the clean list (a broken note is dropped; the rest renumbered only when numbers clash). */
export function cleanNotes(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [], ids = new Set(), ns = new Set();
  for (const r of raw) {
    if (out.length >= MAX_NOTES) break;
    if (!r || typeof r !== 'object' || typeof r.text !== 'string') continue;
    const on = cleanOn(r.on);
    if (!on || !pt3(r.at)) continue;
    let id = typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(r.id) && !ids.has(r.id) ? r.id : null;
    let n = Number.isInteger(r.n) && r.n > 0 && !ns.has(r.n) ? r.n : null;
    out.push({ id, n, text: clean1(r.text, MAX_TEXT), on, at: r.at.map(r6), by: clean1(r.by, 60), date: isoDay(r.date), done: !!r.done, lost: !!r.lost });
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
export function addNote(part, { text, on, at, by = '', date } = {}) {
  const tx = clean1(text, MAX_TEXT).trim();
  if (!tx) return { error: 'notes.err.empty' };
  if (list(part).length >= MAX_NOTES) return { error: 'notes.err.many' };
  const o = cleanOn(on);
  if (!o || !pt3(at)) return { error: 'notes.err.where' };
  const note = { id: nextId(part), n: nextN(part), text: tx, on: o, at: at.map(r6), by: clean1(by, 60), date: isoDay(date) || today(), done: false, lost: false };
  (part.notes = list(part).slice()).push(note);
  return note;
}

/** Change the text and / or the done tick. → the note or null. */
export function editNote(part, id, { text, done } = {}) {
  const note = byId(part, id);
  if (!note) return null;
  if (text !== undefined) { const tx = clean1(text, MAX_TEXT).trim(); if (!tx) return { error: 'notes.err.empty' }; note.text = tx; }
  if (done !== undefined) note.done = !!done;
  return note;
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
  return [...list(part), ...extra].filter((n) => (filter === 'all' || stateOf(n) === filter)
    && (!q || n.text.toLowerCase().includes(q) || String(n.by || '').toLowerCase().includes(q) || String(n.n) === q)).sort((a, b) => a.n - b.n);
}

// ------------------------------------------------------------------------------------------------ following a rebuild

/** The nearest point of a record's geometry to p (face: its plane or axis; edge: its segment or circle; vertex: itself). */
function nearestOn(kind, rec, p) {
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

/**
 * After a rebuild: find what each note is on through the stable reference code (topo-refs.js, "nearest of the same name"). Found →
 * `at` moves to the nearest point of that face / edge / corner to the old `at`, `lost` is cleared; not found → `lost: true`, `at` stays.
 * A sketch note follows its feature (lost when that step is gone). Returns the number of notes that changed. `regen` = the rebuild.
 * With no named geometry (a mesh-only kernel) nothing is judged: a note is never marked lost for want of names.
 */
export function resolveNotes(part, regen, only = null) {
  let changed = 0;
  const own = list(part).filter((x) => !x.on.inst);
  if (!own.length || !regen) return 0;
  const tbl = TR.tables(regen);
  const named = tbl.faces.length > 0;
  const feats = new Set(part.features.map((g) => g.id));
  for (const nt of (only || own)) {
    if (nt.on.kind === 'sketch') {
      const lost = !feats.has(nt.on.ref.feature);
      if (lost !== nt.lost) { nt.lost = lost; changed++; }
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

// ------------------------------------------------------------------------------------------------ words and CSV

/** "Face of Extrude 2" from the feature and face names. `part` gives feature names; the face name is '<feature>.<face>…'. */
export function onLabel(part, note, nameOf = null) {
  const featName = (id) => { const g = part.features.find((x) => x.id === id); return g ? (g.name || g.type) : id; };
  const o = note.on;
  if (o.kind === 'sketch') return t('notes.on.sketch', { feature: featName(o.ref.feature) });
  const ref = o.ref;
  if (o.kind === 'point') return t('notes.on.point', { feature: featName(TR.featuresOf(ref.name)[0] || '') });
  if (o.kind === 'edge') {
    const f = (ref.faces || []).map((n) => TR.featuresOf(n)[0]).filter(Boolean);
    return t('notes.on.edge', { feature: featName(f[0] || '') });
  }
  return t('notes.on.face', { feature: featName(TR.featuresOf(ref.name)[0] || '') });
}

const csvCell = (s) => { s = String(s ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
/** Save as CSV: number, text, on what, by, date, state. */
export function notesCsv(part, extra = []) {
  const rows = [[t('notes.csv.number'), t('notes.csv.text'), t('notes.csv.on'), t('notes.csv.by'), t('notes.csv.date'), t('notes.csv.state')]];
  for (const n of [...list(part), ...extra].sort((a, b) => a.n - b.n)) rows.push([n.n, n.text, n.label || onLabel(part, n), n.by || '', n.date || '', t('notes.state.' + stateOf(n))]);
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
