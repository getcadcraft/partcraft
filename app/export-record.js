/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — DOM-free library: codes and rows only; the words a person reads come from export-record-ui.js (t()), e.g. the CSV head handed to recordCsv. */
/**
 * export-record.js — what a part remembers about the files it exported (MW.1434). DOM-free.
 *
 * The part file may carry `exportRecord: [{ name, kind, bytes, sha256, partPrint, at }]`, one line per exported file that carries the
 * shape, oldest first, written only when it has lines. `sha256` is the fingerprint of the exported bytes ('' when the file was too big
 * to fingerprint), `partPrint` the fingerprint of the part's design when it was exported.
 *
 *   RECORD_KINDS · MAX_LINES · MAX_HASH_BYTES
 *   kindOfName(name) → 'stl' | '3mf' | 'obj' | 'glb' | 'step' | ''          '' = not recorded (pictures, PDF, CSV …)
 *   cleanRecord(v) → [] of bounded lines (at most MAX_LINES, the oldest dropped)
 *   addExport(part, line) → the line kept, or null
 *   findBySha(part, sha256) → the newest line with that fingerprint, or null
 *   sha256Hex(bytes | string) → hex
 *   designText(part) → the text partPrint is made of        partPrint(part) → hex
 *   recordCsv(lines, head) → text
 *
 * MW.1439: `exportDesigns: { <partPrint>: { text, bytes, at } | { bytes, at, too: 'large'|'dropped' } }`, the design at an export, once per partPrint;
 * `keepExportDesigns: false` keeps none from then on. The limits are in export-record-lines.js.
 *   keepDesign(part, partPrint, designText, at) · pruneDesigns(part) · designState(part, line) → 'kept'|'large'|'dropped'|''
 *   keptDesigns(part) → [{ print, at, lastAt, names, text }] newest first · designPart(text, current, name) → a part
 */
import { toJSON, readPart, VERSION } from './part.js';
import { RECORD_KINDS, MAX_LINES, HEX, cleanLine, cleanRecord, MAX_DESIGN_BYTES, MAX_DESIGNS_BYTES, cleanDesigns, trimDesigns } from './export-record-lines.js';

export { RECORD_KINDS, MAX_LINES, cleanRecord, MAX_DESIGN_BYTES, MAX_DESIGNS_BYTES, cleanDesigns };
export const MAX_HASH_BYTES = 500 * 1000 * 1000;
const EXT_KIND = { stl: 'stl', '3mf': '3mf', obj: 'obj', glb: 'glb', step: 'step', stp: 'step' };

export const kindOfName = (name) => EXT_KIND[(/\.([a-z0-9]+)$/i.exec(String(name ?? '')) || [])[1]?.toLowerCase()] || '';

export function addExport(part, line) {
  const l = cleanLine(line);
  if (!part || !l) return null;
  part.exportRecord = [...cleanRecord(part.exportRecord), l].slice(-MAX_LINES);
  pruneDesigns(part);
  return l;
}

/** A design goes when the last line that names it has left the record. */
export function pruneDesigns(part) {
  if (!part?.exportDesigns) return;
  const named = new Set(cleanRecord(part.exportRecord).map((l) => l.partPrint));
  const out = Object.fromEntries(Object.entries(part.exportDesigns).filter(([k]) => named.has(k)));
  if (Object.keys(out).length) part.exportDesigns = out; else delete part.exportDesigns;
}

/** Keep the design behind the export just noted: once per partPrint, within the limits, unless the part says not to. */
export function keepDesign(part, print, text, at) {
  if (!part || part.keepExportDesigns === false || !HEX.test(print || '') || part.exportDesigns?.[print]?.text) return;
  if (!cleanRecord(part.exportRecord).some((l) => l.partPrint === print)) return;
  const bytes = new TextEncoder().encode(text).length;
  const entry = bytes > MAX_DESIGN_BYTES ? { bytes, at, too: 'large' } : { text, bytes, at };
  part.exportDesigns = trimDesigns({ ...part.exportDesigns, [print]: entry });
}

export function designState(part, line) {
  const e = line?.partPrint ? part?.exportDesigns?.[line.partPrint] : null;
  return !e ? '' : e.text ? 'kept' : e.too || '';
}

/** The designs that can be compared with or opened, the one most lately exported first; its files are the lines that name it. */
export function keptDesigns(part) {
  const by = new Map();
  for (const l of cleanRecord(part?.exportRecord)) {
    const e = l.partPrint ? part.exportDesigns?.[l.partPrint] : null;
    if (!e?.text) continue;
    const d = by.get(l.partPrint) || { print: l.partPrint, at: e.at, lastAt: l.at, names: [], text: e.text };
    if (!d.names.includes(l.name)) d.names.push(l.name);
    d.lastAt = l.at;
    by.delete(l.partPrint); by.set(l.partPrint, d);   // the order of the latest line
  }
  return [...by.values()].reverse();
}

/** A kept design as a part. The design text leaves out what is not shape, so the names, colors and units the steps have now are put back. */
export function designPart(text, current = null, name = '') {
  const part = readPart({ ...JSON.parse(text), version: VERSION });   // the design text leaves the file's version out
  const now = new Map((current?.features || []).map((f) => [f.id, f]));
  for (const f of part.features) {
    const c = now.get(f.id);
    if (!c || c.type !== f.type) continue;
    for (const k of ['name', 'color']) if (c[k] !== undefined) f[k] = structuredClone(c[k]);
  }
  for (const k of ['sizeUnits', 'measureUnits', 'ownUnit']) if (current?.[k] !== undefined) part[k] = structuredClone(current[k]);
  if (name) part.name = name;
  return part;
}

export function findBySha(part, sha256) {
  if (!HEX.test(sha256 || '')) return null;
  const list = cleanRecord(part?.exportRecord);
  for (let i = list.length - 1; i >= 0; i--) if (list[i].sha256 === sha256) return list[i];
  return null;
}

export async function sha256Hex(data) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const d = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// What is not the design: the record itself, the file's markers, the part's name (saving under a name is not a change of shape),
// what the camera and the tree show, notes about the file, settings of commands, and the drawing and studies (no exported solid changes with them).
const NOT_DESIGN = ['exportRecord', 'exportDesigns', 'keepExportDesigns', 'version', 'formatVersion', 'seq', 'name', 'combView', 'homeView', 'designKind', 'savedViews', 'selSets', 'deleted',
  'imported', 'openReport', 'printFindings', 'printChoice', 'exportOnSave', 'exportVisibleOnly', 'exportSavedView', 'webPage', 'paramForm', 'drawing', 'drawingSet', 'studies',
  'sizeUnits', 'measureUnits', 'ownUnit', 'paramGroups', 'paramGroupPrefix', 'attachments', 'refpics', 'refpicData', 'notes'];
const NOT_DESIGN_FEATURE = ['name', 'hidden', 'nopick', 'color'];

const sorted = (v) => (Array.isArray(v) ? v.map(sorted)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);

export function designText(part) {
  const text = typeof part === 'string' ? part : toJSON(part);
  let j;
  // read back and written again, so a part just made and the same part opened from its file say the same
  try { j = JSON.parse(toJSON(readPart(text))); } catch { j = JSON.parse(text); }
  for (const k of NOT_DESIGN) delete j[k];
  if (Array.isArray(j.features)) for (const f of j.features) for (const k of NOT_DESIGN_FEATURE) delete f[k];
  return JSON.stringify(sorted(j));
}

/** `part` = the part, or its file text (taken at the moment of an export). */
export const partPrint = (part) => sha256Hex(designText(part));

const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const two = (n) => String(n).padStart(2, '0');
const stamp = (iso) => { const d = new Date(iso); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()); };

/** head = [Name, Kind, Date, Size (bytes), Fingerprint (SHA-256)] in the person's language. */
export function recordCsv(lines, head = []) {
  const out = [head.map(cell).join(',')];
  for (const l of cleanRecord(lines)) out.push([l.name, l.kind, stamp(l.at), l.bytes, l.sha256].map(cell).join(','));
  return '\ufeff' + out.join('\r\n') + '\r\n';
}
