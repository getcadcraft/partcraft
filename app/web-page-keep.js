/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here. */
/**
 * web-page-keep.js — the last choices of "Save as a web page", kept with the part (0.14 MW.157; DOM-free, no imports).
 *
 *   part.webPage (optional; no file version: an older PartCraft opens the part without it):
 *     { mode: 'sliders' | 'configs', picks: [{ name, min, max, steps }] (3 at most), configs?: [<configuration name>] }
 *   cleanWebPage(raw) → the choices from untrusted file data, or null (nothing usable). A bad entry is left out.
 */
export function cleanWebPage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = (s) => String(s).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80);
  const num = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e12;
  const picks = (Array.isArray(raw.picks) ? raw.picks : [])
    .filter((p) => p && typeof p.name === 'string' && p.name && num(p.min) && num(p.max) && Number.isInteger(p.steps) && p.steps >= 2 && p.steps <= 12)
    .slice(0, 3).map((p) => ({ name: text(p.name), min: p.min, max: p.max, steps: p.steps }));
  const configs = (Array.isArray(raw.configs) ? raw.configs : []).filter((n) => typeof n === 'string' && n).slice(0, 500).map(text);
  const mode = raw.mode === 'configs' ? 'configs' : 'sliders';
  if (!picks.length && !configs.length) return null;
  return { mode, picks, ...(configs.length ? { configs } : {}) };
}
