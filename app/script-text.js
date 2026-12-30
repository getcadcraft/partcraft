/* SPDX-License-Identifier: Apache-2.0 */
/**
 * script-text.js — sketch text in a part script (0.16 MW.1098; DOM-free).
 *
 * A script writes a sketch text as a `text` line and keeps its letters' outlines in `#@loops` data lines right after it, because the
 * letters can only be made again where the font is loaded (it is fetched, or read from the computer or from a font file), and a script
 * reader is synchronous. ONE rule: the outlines are always written; they carry a stamp of the fields they were made from (words, font,
 * style, size, alignment, spacing). A reader keeps the outlines only when the stamp still fits the line; when a person changed the words
 * or the font in the text, the outlines are left empty ("stale") and bakeStale() sets them again once the font is there.
 *
 *   #@loops <id> <stamp> n n n …     a new outline (stamp: 8 hex digits)
 *   #@loops <id> + n n n …           another outline (same stamp)
 *   #@loops <id> . n n n …           the rest of the outline above (a line holds at most CHUNK numbers)
 *   #@loops <id> @ x0 x1 n line …    (0.16 MW.1620, a text along a path) where each letter sits among the outlines, four numbers a letter
 */
export const CHUNK = 240;
import { layoutRecord } from './sketch-text-path.js';   // 0.16 MW.1620

/** A short stamp of what the letters depend on. */
export function textStamp(r) {
  const key = [r.text, r.font, r.family || '', r.file || '', r.bold ? 1 : 0, r.italic ? 1 : 0, r.size, r.align, r.kern ? 1 : 0, r.tracking || 0, r.tabular ? 1 : 0].join('\u0001');
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** The `#@loops` lines of one text record (indent included). */
export function loopLines(rec, indent = '  ') {
  const out = [], stamp = textStamp(rec);
  (rec.loops || []).forEach((flat, li) => {
    for (let i = 0; i < flat.length; i += CHUNK) out.push(`${indent}#@loops ${rec.id} ${i ? '.' : li ? '+' : stamp} ${flat.slice(i, i + CHUNK).join(' ')}`);
  });
  if (rec.path && out.length) {
    const g = (rec.glyphs || []).flat();
    for (let i = 0; i < g.length; i += CHUNK) out.push(`${indent}#@loops ${rec.id} @ ${g.slice(i, i + CHUNK).join(' ')}`);
  }
  return out;
}

/** Collect the `#@loops` lines of a script by the line number of the text line they follow: Map(line → { id, stamp, loops }) (untrusted: numbers are checked later). */
export function scanLoops(src) {
  const by = new Map(), lines = String(src).split(/\r\n|\n|\r/);
  let last = 0, cur = null;
  const codeOf = (s) => { let q = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '\\') i++; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i); } return s; };
  lines.forEach((line, i) => {
    const m = /^[ \t]+#@loops[ \t]+(\S+)[ \t]+(\S+)(?:[ \t]+(.*?))?[ \t]*$/.exec(line);
    if (m) {
      if (!last) return;
      let rec = by.get(last);
      if (!rec || rec.id !== m[1]) { rec = { id: m[1], stamp: null, loops: [], bad: false }; by.set(last, rec); }
      const nums = (m[3] || '').split(/\s+/).filter(Boolean).map(Number);
      if (!nums.every(Number.isFinite)) rec.bad = true;
      if (m[2] === '@') (rec.glyphs ||= []).push(...nums);
      else if (m[2] === '.') { if (!rec.loops.length) rec.bad = true; else rec.loops[rec.loops.length - 1].push(...nums); }
      else if (m[2] === '+') rec.loops.push(nums);
      else { if (rec.stamp !== null && rec.stamp !== m[2]) rec.bad = true; rec.stamp = m[2]; rec.loops.push(nums); }
      return;
    }
    if (codeOf(line).trim()) last = i + 1;
  });
  return by;
}

/** 0.16 MW.1620: a text along a path is not laid out yet: its outlines are there but not where each letter sits (a script carries no
 *  places), so it has to be set again like a stale one. */
export const needsLetters = (rec) => !rec.loops?.length || (!!rec.path && !rec.glyphs);

/** Texts of a part whose outlines are missing or no longer fit their fields: [{ sk, rec }]. */
export function staleTexts(part) {
  const out = [];
  for (const f of part.features || []) if (f.type === 'sketch') for (const rec of f.sketch?.texts || []) if (needsLetters(rec) && rec.text.trim()) out.push({ sk: f.sketch, rec });
  return out;
}

/** Make the outlines of every stale text (loads fonts; `TF` is text-font.js, passed in so Node tests need no fonts). Throws a plain Error. */
export async function bakeStale(part, TF) {
  for (const { sk, rec } of staleTexts(part)) {
    const got = await TF.resolveText(rec);
    TF.bake(rec, got.font);
    if (rec.path) layoutRecord(sk, rec);   // 0.16 MW.1620: set along its path at once
  }
}
