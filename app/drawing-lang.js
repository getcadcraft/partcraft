/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-lang.js — MW.385: the language of the words a drawing writes itself (view names, SCALE, title block and table
 * headings, status words), apart from the app's language. The words are the app's own lang/<code>.json (no second list);
 * a key the chosen file lacks falls back to the app's words. Typed text is never touched.
 *
 *   DRAWING_LANGS                   the codes offered: Latin-script languages (the PDF writer's WinAnsi has no other letters)
 *   await loadWords(code)           read lang/<code>.json once → true when the words are there
 *   wordsFor(code) → { key: text } | null     what loadWords read (null: none, or "as the app")
 */
export const DRAWING_LANGS = ['en', 'es-ES', 'es-MX', 'de', 'fr', 'it', 'pt-BR', 'pt-PT', 'nl', 'sv', 'da', 'nb', 'ca', 'gl', 'id'];
export const isLangCode = (c) => typeof c === 'string' && DRAWING_LANGS.includes(c);

const cache = new Map();   // code → words | null (failed)
const inflight = new Map();

export const wordsFor = (code) => (code && cache.get(code)) || null;

export async function loadWords(code) {
  if (!isLangCode(code)) return false;
  if (cache.has(code)) return !!cache.get(code);
  if (!inflight.has(code)) {
    inflight.set(code, (async () => {
      try {
        const url = new URL('./lang/' + code + '.json', import.meta.url);
        const r = typeof fetch === 'function' ? await fetch(url) : null;
        const data = r && r.ok ? await r.json() : null;
        cache.set(code, data && typeof data === 'object' ? data : null);
      } catch { cache.set(code, null); }
      inflight.delete(code);
      return !!cache.get(code);
    })());
  }
  return inflight.get(code);
}

/** Tests and Node: give the words of a language directly. */
export const putWords = (code, words) => { cache.set(code, words); };

/** The name of a language in itself ("Deutsch"). */
export function langName(code) {
  try { const n = new Intl.DisplayNames([code], { type: 'language' }).of(code); return n ? n.charAt(0).toLocaleUpperCase(code) + n.slice(1) : code; } catch { return code; }
}

/** "Use as my default": the drawing settings new drawings start with, kept in this browser. */
const DEFAULT_KEY = 'pc.drawing.defaults';
const DEFAULT_KEYS = ['projection', 'standard', 'dimText', 'decimal', 'zeros', 'viewNames', 'lineGroup', 'font', 'language', 'autoTable', 'dimEnd', 'leaderEnd'];
export function readDefaults() {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(DEFAULT_KEY) || 'null');
    if (!v || typeof v !== 'object') return {};
    const out = {};
    for (const k of DEFAULT_KEYS) if (v[k] !== undefined && v[k] !== null) out[k] = v[k];
    return out;
  } catch { return {}; }
}
/** Keep the settings of this drawing as the default (the keys it does not have are cleared). */
export function saveDefaults(d) {
  const out = {};
  for (const k of DEFAULT_KEYS) if (d && d[k] !== undefined && d[k] !== null) out[k] = d[k];
  try { globalThis.localStorage?.setItem(DEFAULT_KEY, JSON.stringify(out)); return true; } catch { return false; }
}
