/* SPDX-License-Identifier: Apache-2.0 */
/** asm-order-read.js — reads a kept build order from an assembly file (untrusted; 0.16 MW.1588). Imports nothing (assembly.js uses it). */
export const MAX_STEPS = 500;
/** 0.16 MW.1635: what a person can say about how a step goes together (none kept = worked out). */
export const HOW_CHOICES = ['screws', 'snap', 'thread', 'press', 'slide', 'hinge', 'glue', 'place'];
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const cleanNote = (s) => String(s ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, 2000);
const isId = (s) => typeof s === 'string' && /^i\d{1,9}$/.test(s);
const vec = (v) => (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1.001) ? [...v] : null);

export function readOrder(raw, instIds) {
  if (!raw || typeof raw !== 'object' || raw.edited !== true || !Array.isArray(raw.steps)) return null;
  const used = new Set();
  const take = (list) => (Array.isArray(list) ? list.slice(0, 5000) : []).filter((id) => isId(id) && instIds.has(id) && !used.has(id) && used.add(id));
  const steps = raw.steps.slice(0, MAX_STEPS).filter((s) => s && typeof s === 'object').map((s) => ({
    adds: take(s.adds), fasteners: take(s.fasteners),
    ...(typeof s.sub === 'string' && /^[a-z]\d{1,9}$/.test(s.sub) ? { sub: s.sub } : {}), ...(s.loose === true ? { loose: true } : {}), ...(HOW_CHOICES.includes(s.how) ? { how: s.how } : {}),
    ...(clean(s.title, 120) ? { title: clean(s.title, 120) } : {}), ...(cleanNote(s.note).trim() ? { note: cleanNote(s.note) } : {}),
  })).filter((s) => s.adds.length || s.fasteners.length);
  return steps.length ? { edited: true, steps } : null;
}
