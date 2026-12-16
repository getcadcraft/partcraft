/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export-on-save.js — "Export on every save" (0.14 MW.590). DOM-free.
 *
 * The part file may carry `exportOnSave: { on, formats, pattern, cutThreads?, threadClearance? }`: after a real Save (not the automatic copy) the chosen exports are written again
 * beside the part, so the STEP the shop gets is never older than the part. A failed format never fails the save: its reason goes on the line under Save.
 *
 *   FORMATS · cleanExportOnSave(v) → null | {on, formats, pattern}         the setting as the file keeps it
 *   fileNameFor(pattern, {name, sheet}, ext) → a safe file name             the name pattern ({name}, {name}-{sheet})
 *   usesExportOnSave(part) → boolean                                         the file then says version 54
 *   runExportOnSave(cfg, {produce, write, now}) → {files, ms, wrote, failed, line}    never throws
 */
import { t } from './i18n.js';
export const FORMATS = Object.freeze(['step', 'stl', '3mf', 'pdf', 'dxf']);
export const EXT = Object.freeze({ step: 'step', stl: 'stl', '3mf': '3mf', pdf: 'pdf', dxf: 'dxf' });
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
  return { on: v.on === true && formats.length > 0, formats, pattern, ...threads };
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

/**
 * Write every chosen format once. produce(format) → a file {bytes, ext?, sheet?} or an array of them (or throws / returns nothing = it says why);
 * write(fileName, bytes) writes one file beside the part (throws with the reason). Order is the formats' order; one failure does not stop the next.
 */
export async function runExportOnSave(cfg, { produce, write, now = () => Date.now(), name = 'part' }) {
  const c = cleanExportOnSave(cfg), t0 = now(), files = [];
  if (!c || !c.on) return { files, ms: 0, wrote: 0, failed: 0, line: '' };
  for (const format of c.formats) {
    let made;
    try { made = await produce(format); } catch (e) { files.push({ format, ok: false, error: reason(e) }); continue; }
    const list = (Array.isArray(made) ? made : made ? [made] : []).filter((m) => m && m.bytes);
    if (!list.length) { files.push({ format, ok: false, error: (made && made.error) || t('eos.nothing_to_write') }); continue; }
    for (const m of list) {
      const file = fileNameFor(c.pattern, { name, sheet: m.sheet || '' }, m.ext || EXT[format]);
      try { await write(file, m.bytes); files.push({ format, ok: true, file }); } catch (e) { files.push({ format, ok: false, file, error: reason(e) }); }
    }
  }
  const ms = Math.max(0, now() - t0), wrote = files.filter((f) => f.ok).length;
  return { files, ms, wrote, failed: files.length - wrote };
}

function reason(e) { return String((e && e.message) || e || 'failed').slice(0, 200) || 'failed'; }
