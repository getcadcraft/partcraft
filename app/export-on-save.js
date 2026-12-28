/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export-on-save.js — "Export on every save" (0.14 MW.590; DWG, Write now and "when the status changes" 0.17 MW.1175). DOM-free.
 *
 * The part file may carry `exportOnSave: { on, formats, pattern, when?, cutThreads?, threadClearance? }`: after a real Save (not the automatic copy) the chosen exports are written again
 * beside the part, so the STEP the shop gets is never older than the part. A failed format never fails the save: its reason goes on the line under Save.
 *
 *   FORMATS · cleanExportOnSave(v) → null | {on, formats, pattern}         the setting as the file keeps it
 *   fileNameFor(pattern, {name, sheet}, ext) → a safe file name             the name pattern ({name}, {name}-{sheet})
 *   usesExportOnSave(part) → boolean                                         the file then says version 54
 *   statusSnapshot(part) → [{name, key, text}]                             the status of every drawing of the part
 *   dueNow(cfg, {statusBefore, statusNow}) → {due, why, status?}           whether this save writes (when: save | status | released)
 *   runExportOnSave(cfg, {produce, write, now, name, force}) → {files, ms, wrote, failed}    never throws; force: Write now
 */
import { t } from './i18n.js';
export const FORMATS = Object.freeze(['step', 'stl', '3mf', 'pdf', 'dxf', 'dwg']);
export const EXT = Object.freeze({ step: 'step', stl: 'stl', '3mf': '3mf', pdf: 'pdf', dxf: 'dxf', dwg: 'dwg' });
/** When a save writes the files. 'save' (every save) is the start and is not written to the file. */
export const WHEN = Object.freeze(['save', 'status', 'released']);
export const DEFAULT_PATTERN = '{name}';
const PATTERN_OK = /\{(name|sheet)\}/;

/** The setting from anything (a file): null, or {on, formats (known ones, once each, in the order above), pattern}. */
export function cleanExportOnSave(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const want = Array.isArray(v.formats) ? v.formats : [];
  const formats = FORMATS.filter((f) => want.includes(f));
  let pattern = typeof v.pattern === 'string' ? v.pattern.replace(/[\\/\u0000-\u001f]/g, '').trim().slice(0, 120) : '';
  if (!pattern || !PATTERN_OK.test(pattern)) pattern = DEFAULT_PATTERN;   // a pattern with no {name} would write every part to the same file
  // "Cut cosmetic threads in the file" (export-threads.js), written only when it is on
  const gap = v.threadClearance;
  const threads = v.cutThreads === true ? { cutThreads: true, ...(typeof gap === 'number' && gap >= 0 && gap <= 5 ? { threadClearance: gap } : {}) } : {};
  const when = v.when !== 'save' && WHEN.includes(v.when) ? { when: v.when } : {};
  return { on: v.on === true && formats.length > 0, formats, pattern, ...when, ...threads };
}

export const usesExportOnSave = (part) => !!(part && part.exportOnSave && cleanExportOnSave(part.exportOnSave));

const safe = (s) => String(s ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\s+/g, ' ').trim();

/** The file's name: the pattern with {name} and {sheet} filled, a dangling "-" or space left by an empty {sheet} trimmed, plus the extension. */
export function fileNameFor(pattern, { name = 'part', sheet = '' } = {}, ext = 'step') {
  const p = PATTERN_OK.test(pattern || '') ? pattern : DEFAULT_PATTERN;
  let s = safe(p.replace(/\{name\}/g, safe(name)).replace(/\{sheet\}/g, safe(sheet)));
  s = s.replace(/^[-_ .]+|[-_ .]+$/g, '').slice(0, 150) || 'part';
  return s + '.' + ext;
}

/** The status of every drawing of a part ([] when none has one): the drawing on screen and the others waiting beside it (drawing-set.js). */
export function statusSnapshot(part) {
  const set = part?.drawingSet?.list?.length ? part.drawingSet : null;
  const all = set ? set.list.map((e, i) => [e.name, i === set.at ? part.drawing : e.drawing]) : [['', part?.drawing]];
  return all.map(([name, d]) => ({ name, key: d?.status?.key || '', text: d?.status?.key === 'own' ? d.status.text || '' : '' }));
}

const asList = (v) => (Array.isArray(v) ? v : [{ name: '', key: v?.key || '', text: v?.key === 'own' ? v.text || '' : '' }]);
const ident = (s) => (s?.key ? s.key + (s.key === 'own' ? '\n' + (s.text || '') : '') : '');

/**
 * Whether a save writes the files. statusBefore / statusNow: a statusSnapshot (or one drawing's status, or null) at the last save (or the
 * opening) and now. Drawings are matched by name, then by place (a renamed one). Only a change since then counts, so undoing it leaves nothing due.
 */
export function dueNow(cfg, { statusBefore = null, statusNow = null } = {}) {
  const when = cleanExportOnSave(cfg)?.when || 'save';
  if (when === 'save') return { due: true, why: 'save' };
  const before = asList(statusBefore), now = asList(statusNow), used = new Set();
  const match = now.map((n) => { const i = before.findIndex((b, k) => !used.has(k) && b.name === n.name); if (i >= 0) used.add(i); return i; });
  now.forEach((n, k) => { if (match[k] < 0 && before[k] && !used.has(k)) { match[k] = k; used.add(k); } });
  for (let k = 0; k < now.length; k++) {
    const was = before[match[k]], n = now[k];
    if (ident(was) === ident(n)) continue;
    if (when === 'status' || n.key === 'released') return { due: true, why: when === 'status' ? 'changed' : 'released', status: n };
  }
  return { due: false, why: when === 'status' ? 'unchanged' : 'not_released' };
}

/**
 * Write every chosen format once. produce(format) → a file {bytes, ext?, sheet?} or an array of them (or throws / returns nothing = it says why);
 * write(fileName, bytes) writes one file beside the part (throws with the reason). Order is the formats' order; one failure does not stop the next.
 * A file marked perSheet (one of several of its format) gets the sheet in its name even when the pattern has none. force: write with the setting off.
 */
export async function runExportOnSave(cfg, { produce, write, now = () => Date.now(), name = 'part', force = false }) {
  const c = cleanExportOnSave(cfg), t0 = now(), files = [], taken = new Set();
  if (!c || (!c.on && !force)) return { files, ms: 0, wrote: 0, failed: 0, line: '' };
  for (const format of c.formats) {
    let made;
    try { made = await produce(format); } catch (e) { files.push({ format, ok: false, error: reason(e) }); continue; }
    const list = (Array.isArray(made) ? made : made ? [made] : []).filter((m) => m && m.bytes);
    if (!list.length) { files.push({ format, ok: false, error: (made && made.error) || t('eos.nothing_to_write') }); continue; }
    for (const m of list) {
      const pattern = m.perSheet && !c.pattern.includes('{sheet}') ? c.pattern + '-{sheet}' : c.pattern;
      let file = fileNameFor(pattern, { name, sheet: m.sheet || '' }, m.ext || EXT[format]);
      for (let k = 2; taken.has(file.toLowerCase()); k++) file = file.replace(/( \(\d+\))?(\.[^.]*)$/, ` (${k})$2`);   // two sheets of one name
      taken.add(file.toLowerCase());
      try { await write(file, m.bytes); files.push({ format, ok: true, file }); } catch (e) { files.push({ format, ok: false, file, error: reason(e) }); }
    }
  }
  const ms = Math.max(0, now() - t0), wrote = files.filter((f) => f.ok).length;
  return { files, ms, wrote, failed: files.length - wrote };
}

function reason(e) { return String((e && e.message) || e || 'failed').slice(0, 200) || 'failed'; }
