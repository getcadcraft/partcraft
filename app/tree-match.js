/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tree-match.js — the matcher of the tree's search box (0.14 MW.386; DOM-free, no regular expressions: the typed text is never turned into one).
 *   compile(text) → null (nothing typed) | (fields: string[]) → boolean
 * Words are split at spaces; every word must match some field. A word with `*` or `?` is a pattern over the WHOLE field (`*` any run, `?` one
 * character); a word with neither is found as a piece of a field. `\*` and `\?` mean the character itself, `\\` a backslash. Case ignored, accents folded.
 */

/** Lower case, accents folded (é → e), so "Ecrou" finds "Écrou". */
export const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** One word → [{ lit: char } | { any } | { one }] tokens, or null when it has no wildcard. */
function tokens(word) {
  const out = []; let wild = false;
  for (let i = 0; i < word.length; i++) {
    const c = word[i];
    if (c === '\\' && (word[i + 1] === '*' || word[i + 1] === '?' || word[i + 1] === '\\')) { out.push({ lit: word[++i] }); continue; }
    if (c === '*') { wild = true; if (!out.length || !out[out.length - 1].any) out.push({ any: true }); continue; }
    if (c === '?') { wild = true; out.push({ one: true }); continue; }
    out.push({ lit: c });
  }
  return wild ? out : null;
}

/** Does the whole of `s` fit the tokens? Greedy with one backtrack point (linear enough for a name). */
function fits(tk, s) {
  const chars = [...s];
  let i = 0, j = 0, star = -1, mark = 0;
  while (j < chars.length) {
    const k = tk[i];
    if (k && k.any) { star = i++; mark = j; }
    else if (k && (k.one || k.lit === chars[j])) { i++; j++; }
    else if (star >= 0) { i = star + 1; j = ++mark; }
    else return false;
  }
  while (tk[i] && tk[i].any) i++;
  return i === tk.length;
}

/** The literal text of a word without wildcards, with escapes taken off (`m6` stays `m6`; `a\*b` → `a*b`). */
const plain = (w) => w.replace(/\\([*?\\])/g, '$1');

export function compile(text) {
  const words = fold(text).split(/ +/).filter(Boolean);
  if (!words.length) return null;
  const tests = words.map((w) => { const tk = tokens(w); return tk ? (f) => fits(tk, f) : ((p) => (f) => f.includes(p))(plain(w)); });
  return (fields) => {
    const fs = (fields || []).filter((x) => x !== undefined && x !== null && x !== '').map(fold);
    return tests.every((test) => fs.some(test));
  };
}
