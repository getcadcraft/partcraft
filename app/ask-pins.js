/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ask-pins.js — 0.15 MW.604: reading the pinned set a file carries (askPins). Kept apart from ask-selection.js, which imports brep.js, which imports
 * part.js: part.js reads files with this module, so the Exact Solids worker's module graph stays a tree.
 */
export const MAX_ITEMS = 20;

/** An untrusted file's askPins: what is well formed is kept, the rest dropped (no file version: an older reader ignores the key). */
export function cleanPins(raw) {
  const num3 = (a) => Array.isArray(a) && a.length === 3 && a.every((v) => typeof v === 'number' && Number.isFinite(v));
  const out = [];
  for (const p of Array.isArray(raw) ? raw : []) {
    if (!p || typeof p !== 'object' || out.length >= MAX_ITEMS) continue;
    const id = typeof p.id === 'string' ? p.id.slice(0, 120) : '', label = typeof p.label === 'string' ? p.label.slice(0, 80) : '';
    const of = typeof p.of === 'string' ? { of: p.of.slice(0, 40) } : {};
    if (p.kind === 'face' && p.ref && typeof p.ref.name === 'string' && num3(p.ref.at)) out.push({ kind: 'face', ref: { name: p.ref.name.slice(0, 120), at: [...p.ref.at] }, id, label, ...of });
    else if (p.kind === 'edge' && p.ref && Array.isArray(p.ref.faces) && p.ref.faces.length >= 1 && p.ref.faces.length <= 4 && p.ref.faces.every((x) => typeof x === 'string') && num3(p.ref.at)) out.push({ kind: 'edge', ref: { faces: p.ref.faces.map((x) => x.slice(0, 120)), at: [...p.ref.at] }, id, label, ...of });
    else if (p.kind === 'point' && num3(p.at)) out.push({ kind: 'point', at: [...p.at], id, label: '' });
  }
  return out;
}
