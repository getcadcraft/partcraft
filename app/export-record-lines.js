/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file */
/**
 * export-record-lines.js — the checked shape of a part's export record (MW.1434). Apart from export-record.js because part.js reads it
 * and export-record.js reads part.js: with both in one file the two imported each other, and a worker linked from blob URLs cannot
 * start on such a circle ("Import cycle at part.js", s-3214). Imports nothing.
 */
export const RECORD_KINDS = Object.freeze(['stl', '3mf', 'obj', 'glb', 'step']);
export const MAX_LINES = 200;
export const HEX = /^[0-9a-f]{64}$/;

export function cleanLine(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !RECORD_KINDS.includes(v.kind)) return null;
  const name = typeof v.name === 'string' ? v.name.replace(/[\u0000-\u001f]/g, ' ').slice(0, 200) : '';
  const at = typeof v.at === 'string' && v.at.length <= 40 && !Number.isNaN(Date.parse(v.at)) ? v.at : '';
  if (!name || !at) return null;
  return {
    name, kind: v.kind,
    bytes: Number.isSafeInteger(v.bytes) && v.bytes >= 0 ? v.bytes : 0,
    sha256: typeof v.sha256 === 'string' && HEX.test(v.sha256) ? v.sha256 : '',
    partPrint: typeof v.partPrint === 'string' && HEX.test(v.partPrint) ? v.partPrint : '',
    at,
  };
}

export function cleanRecord(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (let i = v.length - 1; i >= 0 && out.length < MAX_LINES; i--) { const l = cleanLine(v[i]); if (l) out.push(l); }
  return out.reverse();
}

// MW.1439: the design kept with an export, so a print can be compared with the part as it was then.
/** A larger design is not kept: each one is a whole copy of the part inside its own file, and mesh imports would double it per export. */
export const MAX_DESIGN_BYTES = 2 * 1000 * 1000;
/** All kept designs together: past this a part file is slow to save, to open and to autosave. The oldest go first. */
export const MAX_DESIGNS_BYTES = 20 * 1000 * 1000;
const WHY = ['large', 'dropped'];   // why an entry has no text

/** Drops the text of the oldest designs until the total fits; their entries stay and say so. Changes `map`. */
export function trimDesigns(map) {
  const held = Object.keys(map).filter((k) => map[k].text).sort((a, b) => Date.parse(map[a].at) - Date.parse(map[b].at));
  let total = held.reduce((n, k) => n + map[k].bytes, 0);
  for (const k of held) {
    if (total <= MAX_DESIGNS_BYTES) break;
    total -= map[k].bytes;
    map[k] = { bytes: map[k].bytes, at: map[k].at, too: 'dropped' };
  }
  return map;
}

/** `exportDesigns` as a part file may hold it, checked and bounded: only designs a line of `record` names. */
export function cleanDesigns(v, record) {
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const l of cleanRecord(record)) {
    const k = l.partPrint, e = k && Object.hasOwn(v, k) ? v[k] : null;
    if (out[k] || !e || typeof e !== 'object') continue;
    const at = typeof e.at === 'string' && e.at.length <= 40 && !Number.isNaN(Date.parse(e.at)) ? e.at : l.at;
    const bytes = Number.isSafeInteger(e.bytes) && e.bytes >= 0 ? e.bytes : 0;
    if (typeof e.text === 'string' && e.text) {
      out[k] = e.text.length > MAX_DESIGN_BYTES ? { bytes: Math.max(bytes, e.text.length), at, too: 'large' } : { text: e.text, bytes: Math.max(bytes, e.text.length), at };
    } else if (WHY.includes(e.too)) out[k] = { bytes, at, too: e.too };
  }
  return trimDesigns(out);
}
