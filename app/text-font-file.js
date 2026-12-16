/* SPDX-License-Identifier: Apache-2.0 */
/**
 * text-font-file.js — font files a person picked from disk for sketch text (0.15 MW.708; DOM-free).
 *
 *   part.fontFiles = [{ id, name, size, data (base64) }]      absent when there are none
 *   text record: file = id, fileName = name                  (sketch-text.js)
 *
 * The bytes travel inside the part, so the text can be set again where the file is not. Only the files a text uses are written
 * (part.js toJSON). Nothing is sent anywhere. `id` comes from the bytes, so the same file picked twice is one entry.
 */
import { toB64, fromB64, b64Size, cleanName } from './attachments.js';

export const MAX_FONT_FILE = 5 * 1024 * 1024;
export const MAX_FONT_TOTAL = 15 * 1024 * 1024;
export const FONT_FILE_ID = /^f[0-9a-f]{16}$/;

export { fromB64 };

function idOf(bytes) {
  let a = 0x811c9dc5, b = 0xcbf29ce4;
  for (let i = 0; i < bytes.length; i++) { a = Math.imul(a ^ bytes[i], 0x01000193); b = Math.imul(b ^ bytes[i], 0x01000197) ^ (b >>> 13); }
  return 'f' + (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

const known = new Map();   // every entry seen on this page: a text pasted into another part still finds its file
let partSource = () => null;
/** The app says which part is open: fn() → part. */
export function setFontFilePart(fn) { partSource = typeof fn === 'function' ? fn : () => null; }
export const knownFontFile = (id) => known.get(id) || null;
export const findFontFile = (id) => partSource()?.fontFiles?.find((e) => e.id === id) || knownFontFile(id);
export const partFontFiles = () => partSource()?.fontFiles || [];

/** A picked file → an entry. The caller has checked the size and that the bytes are a font it can read. */
export function fontFileEntry(name, bytes) {
  const e = { id: idOf(bytes), name: cleanName(name), size: bytes.length, data: toB64(bytes) };
  known.set(e.id, e);
  return e;
}

/** Would this entry take the part past its ceiling? (an entry already there costs nothing) */
export const overTotal = (part, entry) => !(part.fontFiles || []).some((e) => e.id === entry.id)
  && usedFontFileIds(part).reduce((n, id) => n + ((part.fontFiles || []).find((e) => e.id === id)?.size || 0), entry.size) > MAX_FONT_TOTAL;

/** Put an entry on the part (a new array: Undo keeps the old one). */
export function keepFontFile(part, entry) {
  if (!(part.fontFiles || []).some((e) => e.id === entry.id)) part.fontFiles = [...(part.fontFiles || []), entry];
}

/** The ids the part's sketch texts name. */
export function usedFontFileIds(part) {
  const ids = new Set();
  const look = (sk) => { for (const r of sk?.texts || []) if (r.file) ids.add(r.file); };
  for (const f of part.features || []) if (f.type === 'sketch') look(f.sketch);
  for (const d of part.sketchBlocks || []) look(d);   // 0.15 MW.713: text kept in a block
  return [...ids];
}
/** The entries a file of this part carries: the used ones, taken from the part or (a pasted text) from this page. */
export const fontFilesToSave = (part) => usedFontFileIds(part).map((id) => (part.fontFiles || []).find((e) => e.id === id) || known.get(id)).filter(Boolean);

/** Untrusted `fontFiles` of an opened part → { list, dropped }: a damaged or too large one is left out. */
export function cleanFontFiles(raw) {
  const list = [];
  let dropped = 0, total = 0;
  for (const r of Array.isArray(raw) ? raw.slice(0, 100) : []) {
    const size = r && typeof r === 'object' ? b64Size(r.data) : -1;
    if (!(size > 0 && size <= MAX_FONT_FILE && total + size <= MAX_FONT_TOTAL && FONT_FILE_ID.test(r.id)) || list.some((e) => e.id === r.id)) { dropped++; continue; }
    total += size;
    const e = { id: r.id, name: cleanName(r.name), size, data: r.data };
    known.set(e.id, e);
    list.push(e);
  }
  return { list, dropped };
}
