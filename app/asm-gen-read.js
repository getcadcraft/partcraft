/* SPDX-License-Identifier: Apache-2.0 */
/** asm-gen-read.js — the recipe a generated sub-assembly keeps, read from a file (untrusted). 0.16 MW.1669 (asm-gen.js). DOM-free. */
export const GEN_LANGS = ['craft', 'lua', 'python', 'ts'];
export const GEN_MAX_TEXT = 200000;
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const KEY_RE = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,39}$/;

/** The recipe read from a file (untrusted) → the recipe, or null when it is damaged (the group stays an ordinary sub-assembly). */
export function readRecipe(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !GEN_LANGS.includes(raw.lang) || typeof raw.text !== 'string' || raw.text.length > GEN_MAX_TEXT) return null;
  const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max);
  const values = {};
  for (const [k, v] of Object.entries(raw.values || {}).slice(0, 40)) {
    if (/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(k) && (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 500))) values[k] = v;
  }
  const ids = { insts: {}, joints: {} };
  for (const [kind, re] of [['insts', /^i\d{1,9}$/], ['joints', /^j\d{1,9}$/]]) for (const [k, v] of Object.entries(raw.ids?.[kind] || {}).slice(0, 1000)) if (KEY_RE.test(k) && k !== '__proto__' && typeof v === 'string' && re.test(v)) ids[kind][k] = v;
  const root = Array.isArray(raw.root) && raw.root.length === 16 && raw.root.every((x) => Number.isFinite(x) && Math.abs(x) < 1e9) ? [...raw.root] : [...IDENT];
  return { v: 1, lang: raw.lang, text: raw.text, title: clean(raw.title, 60) || 'Sub-assembly', values, ids, next: Number.isInteger(raw.next) && raw.next > 0 && raw.next < 1e8 ? raw.next : 1000, root, stamp: clean(raw.stamp, 32), hand: clean(raw.hand, 32) };   // i18n-ignore: a default name saved in the file (data)
}
