/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-stamp.js — 0.14 MW.304: every exported drawing carries a stamp of the part it was made from. DOM-free.
 *
 * The stamp is a small record written inside the file by each of the four writers (PDF, SVG, DXF, DWG) and read back by Check an export:
 *   { v: 1, name, rev, at (ISO, UTC), kernel: 'mesh'|'exact', fp: { part }, views: { id: hex }, sheets: [{ id, name, fp }], file?: n }
 * `fp.part` and `views` are the fingerprints drawing-follow.js already keeps for the views (stampOf); a sheet's `fp` is a fingerprint of what a
 * person put on it (dimensions, notes, symbols). `file` is the 0-based sheet a one-sheet file (SVG, DXF, DWG) holds; a PDF holds every sheet.
 * The stamp is NOT a signature: it shows what a file was made from, not that nobody changed it.
 *
 *   hashText(s)                         a short fingerprint of text
 *   sheetFingerprint(sheet)             what is on a composed sheet that a person added
 *   makeStamp({ ... }) → stamp · encode(stamp) → 'CCSTAMP1:<base64url>' · decode(text) → a clean stamp or null (untrusted input)
 *   chunks(encoded, n) / join(parts)    the encoded text in lines of at most n characters (DXF comments, DWG text) and back
 *   findInText(text)                    the encoded stamp in the text of a PDF or an SVG, or a DXF's PC-DATA text lines → stamp | null
 *   fromDwgModel(model)                 the stamp in a read DWG (text on layer PC-DATA) → stamp | null
 *   judge(stamp, now)                   → { state: 'current'|'part'|'sheet'|'other'|'kernel'|'none', views, added, removed, sheets, ... }
 *   line(stamp, labels)                 the small line of the same facts printed at the edge of a sheet
 */
export const TAG = 'CCSTAMP1';
export const LAYER = 'PC-DATA';
const HEX = /^[0-9a-f]{16}$/;

export function hashText(s) {
  let h1 = 0x811c9dc5, h2 = 0x1000193;
  s = String(s);
  for (let i = 0; i < s.length; i++) { h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619) >>> 0; h2 = Math.imul(h2 + s.charCodeAt(i), 2246822519) >>> 0; }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

const PRIM = ['kind', 'type', 'text', 'value', 'letter', 'char', 'label', 'rev'];
/** What a person put on a composed sheet: dimensions, symbols, ordinates, notes, added things (their words and kinds, not where they sit). */
export function sheetFingerprint(sheet) {
  const one = (q) => PRIM.map((k) => (typeof q?.[k] === 'number' ? Math.round(q[k] * 1e4) / 1e4 : typeof q?.[k] === 'string' ? q[k] : '')).join('|');
  const parts = [];
  for (const key of ['dims', 'marks', 'ordinates', 'notes', 'items']) parts.push(key + ':' + (sheet?.[key] || []).map(one).sort().join(';'));
  return hashText(parts.join('\n'));
}

const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, max) : '');
export function makeStamp({ name, rev, at, kernel, part, views, sheets, file }) {
  const s = { v: 1, name: str(name, 120), rev: str(rev, 20), at: str(at, 40), kernel: kernel === 'exact' ? 'exact' : 'mesh', fp: { part }, views: { ...views }, sheets: sheets.map((q) => ({ id: str(q.id, 24), name: str(q.name, 80), fp: q.fp })) };
  if (Number.isInteger(file)) s.file = file;
  return s;
}

const b64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (t) => { const s = atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4)); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };
export const encode = (stamp) => TAG + ':' + b64(new TextEncoder().encode(JSON.stringify(stamp)));

/** Untrusted text → a clean stamp, or null. Every field is range-checked; unknown keys are dropped. */
export function decode(text) {
  const m = new RegExp('^' + TAG + ':([A-Za-z0-9_-]{8,40000})$').exec(String(text).trim());
  if (!m) return null;
  let j;
  try { j = JSON.parse(new TextDecoder().decode(unb64(m[1]))); } catch { return null; }
  if (!j || typeof j !== 'object' || j.v !== 1 || !j.fp || !HEX.test(j.fp.part)) return null;
  const views = {};
  if (j.views && typeof j.views === 'object' && !Array.isArray(j.views)) {
    for (const [k, v] of Object.entries(j.views).slice(0, 200)) if (/^[A-Za-z0-9_.-]{1,40}$/.test(k) && HEX.test(v)) views[k] = v;
  }
  const sheets = (Array.isArray(j.sheets) ? j.sheets : []).slice(0, 200).filter((q) => q && HEX.test(q.fp)).map((q) => ({ id: str(q.id, 24), name: str(q.name, 80), fp: q.fp }));
  if (!sheets.length) return null;
  const at = str(j.at, 40);
  const out = { v: 1, name: str(j.name, 120), rev: str(j.rev, 20), at: Number.isFinite(Date.parse(at)) ? at : '', kernel: j.kernel === 'exact' ? 'exact' : 'mesh', fp: { part: j.fp.part }, views, sheets };
  if (Number.isInteger(j.file) && j.file >= 0 && j.file < sheets.length) out.file = j.file;
  return out;
}

export const chunks = (enc, n = 200) => { const out = []; for (let i = 0; i < enc.length; i += n) out.push(enc.slice(i, i + n)); return out.map((c, i, a) => TAG + ' ' + (i + 1) + '/' + a.length + ' ' + c); };
/** Lines made by chunks() (any order, other lines mixed in) → the encoded text or null. */
export function join(lines) {
  const got = new Map();
  let total = 0;
  for (const l of lines) {
    const m = new RegExp('^' + TAG + ' (\\d{1,3})/(\\d{1,3}) ([A-Za-z0-9_:-]+)$').exec(String(l).trim());
    if (m) { got.set(Number(m[1]), m[3]); total = Number(m[2]); }
  }
  if (!total || got.size !== total) return null;
  let s = '';
  for (let i = 1; i <= total; i++) { if (!got.has(i)) return null; s += got.get(i); }
  return s;
}

/** The stamp in the text of a file: a PDF's or an SVG's own text, or a DXF's PC-DATA text lines. */
export function findInText(text) {
  text = String(text);
  const parts = text.split(/\r?\n/).filter((l) => l.startsWith(TAG + ' '));   // a DXF holds the stamp as its text lines on layer PC-DATA (group 1)
  if (parts.length) { const e = join(parts); const s = e && decode(e); if (s) return s; }
  const m = new RegExp(TAG + ':[A-Za-z0-9_-]{8,40000}').exec(text);
  return m ? decode(m[0]) : null;
}

/** A read DWG (or any { blocks: [{ entities }] } model): the TEXT lines of layer PC-DATA. */
export function fromDwgModel(model) {
  const lines = [];
  for (const b of model?.blocks || []) for (const e of b.entities || []) {
    const v = e.value ?? e.text;
    if ((e.type === 'TEXT' || e.type === 'MTEXT') && e.layer === LAYER && typeof v === 'string') lines.push(v);
  }
  const e = join(lines);
  return e ? decode(e) : null;
}

/**
 * Compare a file's stamp with the part and sheets as they are now.
 * now = { name, kernel, part, views: { id: hex }, sheets: [{ id, name, fp }] }.
 */
export function judge(stamp, now) {
  if (!stamp) return { state: 'none' };
  const norm = (s) => String(s || '').trim().toLowerCase();
  const sameName = norm(stamp.name) === norm(now.name);
  const sameKernel = stamp.kernel === now.kernel;
  const partSame = stamp.fp.part === now.part;
  if (!sameName && !partSame) return { state: 'other', name: stamp.name };
  if (!sameKernel) return { state: 'kernel', kernel: stamp.kernel };
  const ids = Object.keys(stamp.views);
  const views = ids.filter((id) => now.views[id] && now.views[id] !== stamp.views[id]);
  const removed = ids.filter((id) => !now.views[id]);
  const added = Object.keys(now.views).filter((id) => !stamp.views[id]);
  const sheetFiles = Number.isInteger(stamp.file) ? [stamp.file] : stamp.sheets.map((_, i) => i);
  const sheets = [];
  for (const i of sheetFiles) {
    const was = stamp.sheets[i], cur = now.sheets.find((q) => q.id === was.id);
    if (!cur) sheets.push({ id: was.id, name: was.name, gone: true });
    else if (cur.fp !== was.fp) sheets.push({ id: was.id, name: was.name });
  }
  if (!partSame || views.length) return { state: 'part', views, added, removed, sheets };
  if (sheets.length) return { state: 'sheet', sheets };
  return { state: 'current', added, removed };
}

/** The small line printed at the edge of a sheet: part, revision, date, sheet and the first characters of the fingerprints. */
export function line(stamp, { sheet = '', labels }) {
  const day = stamp.at ? stamp.at.slice(0, 10) : '';
  return [stamp.name, stamp.rev ? labels.rev + ' ' + stamp.rev : '', day, sheet ? labels.sheet + ' ' + sheet : '', labels.part + ' ' + stamp.fp.part.slice(0, 8), (stamp.sheets[stamp.file ?? 0]?.fp || '').slice(0, 8) ? labels.sheetfp + ' ' + stamp.sheets[stamp.file ?? 0].fp.slice(0, 8) : ''].filter(Boolean).join('  ');
}
