/* SPDX-License-Identifier: Apache-2.0 */
/**
 * param-sweep-keep.js — the last parameter sweep's settings, kept with the part (0.14 MW.263; DOM-free, imports nothing).
 *
 *   part.paramSweep (optional, written only after a sweep was run; no file version: an older reader ignores the key):
 *     { specs: [{ name, mode: 'range' | 'list', start, end, steps, list }] }   one or two parameters. The results are not kept.
 *   cleanSweep(raw) → the settings from untrusted file data, or null (nothing usable).
 */
export function cleanSweep(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.specs)) return null;
  const text = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, n);
  const specs = raw.specs.filter((s) => s && typeof s === 'object' && typeof s.name === 'string' && s.name).slice(0, 2)
    .map((s) => ({ name: text(s.name, 40), mode: s.mode === 'list' ? 'list' : 'range', start: text(s.start, 40), end: text(s.end, 40), steps: text(s.steps, 6), list: text(s.list, 2000) }));
  return specs.length ? { specs } : null;
}
