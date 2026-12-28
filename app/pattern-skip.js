/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pattern-skip.js — skip single copies of a linear or circular pattern, 0.13 MW.5 (DOM-free).
 *
 *   lpattern / cpattern gain `skip: [n, ...]` (written only when used): the copy numbers left out. Copy 1 is the first copy after
 *   the original (the original, at the seed's own place, is never counted and cannot be skipped); the last copy is count - 1. The
 *   copy keeps its number and its place when others are skipped (a skipped copy leaves a gap), and a copy's faces are still named
 *   `...@<pattern id>#<n>`, which is how a click in the view finds the number.
 *
 *   When the count shrinks the list is kept in the file but only numbers 1 .. count - 1 act, so growing the count back brings the
 *   same copies back skipped (`activeSkips`). Spacing, angle and direction edits do not touch the list: copy n stays copy n.
 *   A file with a skip list says version 3 (fileVersion) so an older PartCraft refuses it instead of building every copy.
 *
 *   0.14 MW.171 (Both sides, pattern-extent.js): the forward copies keep their numbers; the copies behind the original are numbered
 *   AFTER all forward copies (and after the second direction's), nearest first, so a skip list in an older file means what it
 *   meant. Because they follow on, a change of a count renumbers the copies behind (never the forward ones of a single direction).
 */
import { t } from './i18n.js';
import { places } from './pattern-extent.js';

export const SKIP_MAX = 1000;
/** 0.13 ORS4.28: a linear pattern may have a second direction (count2 > 1, dir2, spacing2): copy k = i + j * count sits i steps along dir and j along dir2. */
export const second = (f) => f.type === 'lpattern' && Number.isInteger(f.count2) && f.count2 > 1;
/** How many places the pattern has, the original included: count, or count x count2, with the copies behind when Both sides is on. */
export const copyTotal = (f) => (f.type === 'lpattern' || f.type === 'cpattern' ? places(f) : Number.isFinite(f.count) ? f.count : 1);
export const usesPattern2 = (part) => part.features.some((f) => second(f));   // file version 8: an older PartCraft would build one row
export const hasSkip = (f) => Array.isArray(f.skip) && f.skip.length > 0;
export const usesPatternSkip = (part) => part.features.some((f) => (f.type === 'lpattern' || f.type === 'cpattern') && hasSkip(f));
/** 0.14 MW.540: a Path pattern with a skip list. An older PartCraft would read the pattern and ignore `skip` (every copy built), so the file says version 47. */
export const usesPathSkip = (part) => part.features.some((f) => f.type === 'pathpattern' && hasSkip(f));

/** The skip list as the file keeps it: whole numbers 1 .. 1000, no repeats, in order. */
export const cleanSkip = (list) => [...new Set((Array.isArray(list) ? list : []).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= SKIP_MAX))].sort((a, b) => a - b);

/** The numbers that act for the count the pattern has now (a Set), and so what the kernels leave out. 0.16 MW.1242: `outside`
 *  (a Set a kernel puts on its own copy of the feature, pattern-bounds.js; never stored) holds the copies a boundary leaves out. */
export const activeSkips = (f) => {
  const out = new Set(hasSkip(f) ? cleanSkip(f.skip).filter((n) => n < copyTotal(f)) : []);
  if (f.outside) for (const n of f.outside) out.add(n);
  return out;
};

/** The copies the pattern really makes: how many of 1 .. count - 1 are not skipped. */
export const copiesMade = (f) => Math.max(0, copyTotal(f) - 1 - activeSkips(f).size);

/** "2, 4-6, 9" → [2, 4, 5, 6, 9]; a word that is not a number or a range → { error }. */
export function parseSkip(text) {
  const out = [];
  for (const raw of String(text ?? '').split(/[,;\s]+/)) {
    if (!raw) continue;
    const m = /^(\d+)(?:\s*[-–:]\s*(\d+))?$/.exec(raw);
    if (!m) return { error: t('skip.err.bad', { text: raw }) };
    const a = +m[1], b = m[2] === undefined ? a : +m[2];
    if (a < 1 || b < a || b > SKIP_MAX) return { error: t('skip.err.range', { text: raw }) };
    for (let n = a; n <= b; n++) out.push(n);
  }
  return { list: cleanSkip(out) };
}

/** [2, 4, 5, 6, 9] → "2, 4-6, 9" */
export function formatSkip(list) {
  const l = cleanSkip(list), parts = [];
  for (let i = 0; i < l.length; i++) {
    let j = i;
    while (j + 1 < l.length && l[j + 1] === l[j] + 1) j++;
    parts.push(j > i + 1 ? `${l[i]}-${l[j]}` : j === i + 1 ? `${l[i]}, ${l[j]}` : String(l[i]));
    i = j;
  }
  return parts.join(', ');
}

/** Put copy n on or off the list of feature f (a draft or the feature itself); the list is deleted when empty. */
export function setSkipped(f, n, on) {
  const s = new Set(cleanSkip(f.skip));
  if (on) s.add(n); else s.delete(n);
  if (s.size) f.skip = cleanSkip([...s]); else delete f.skip;
}

/** The copy number a face name belongs to for pattern id (`<face>@<id>#<n>...`), else 0. A nested name takes the OUTERMOST pattern's. */
export function copyOfName(name, id) {
  if (!name || !id) return 0;
  const m = new RegExp('@' + String(id).replace(/[^\w]/g, '\\$&') + '#(\\d+)(?![\\w])').exec(String(name));
  return m ? +m[1] : 0;
}
