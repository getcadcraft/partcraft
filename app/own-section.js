/* SPDX-License-Identifier: Apache-2.0 */
/**
 * own-section.js — 0.17 ORS4.39: a person's own structural member profile, taken from a sketch (a drawing imported into a sketch
 * works the same way). DOM-free. A profile is { name, loops: [[[u, v]…]…] } in millimeters: the first loop is the outside
 * (counter-clockwise), the rest are holes (clockwise), centered on the outside's box. It is kept inside the member feature, so the
 * part opens anywhere; a copy is also kept in this browser for the next part. Standard section tables are not touched.
 */
import { profile, insideLoops, loopArea } from './sketch.js';

export const OWN_FAMILY = 'OWN';
export const OWN_KEY = 'partcraft.ownSections';
export const MAX_OWN = 50, MAX_LOOPS = 40, MAX_POINTS = 2000, MIN_SIZE = 0.5, MAX_SIZE = 2000;

export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, 40);

/** The profile if it is sound, as a fresh copy; else null. For files and saved lists (untrusted). */
export function cleanOwn(o) {
  const name = cleanName(o?.name);
  if (!name || !Array.isArray(o.loops) || !o.loops.length || o.loops.length > MAX_LOOPS) return null;
  let n = 0;
  for (const l of o.loops) {
    if (!Array.isArray(l) || l.length < 3) return null;
    n += l.length;
    if (n > MAX_POINTS || !l.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= MAX_SIZE))) return null;
  }
  return { name, loops: o.loops.map((l) => l.map(([u, v]) => [u, v])) };
}

/** → { own } or { error: 'name' | 'open' (with message) | 'empty' | 'shape' | 'size' | 'points' }. One outside loop, holes inside it. */
export function ownFromSketch(sk, name) {
  const nm = cleanName(name);
  if (!nm) return { error: 'name' };
  const pr = profile(sk, 48);
  if (pr.error) return { error: 'open', message: pr.error };
  if (!pr.loops.length) return { error: 'empty' };
  const sorted = [...pr.loops].sort((a, b) => Math.abs(loopArea(b)) - Math.abs(loopArea(a)));
  const [outer, ...holes] = sorted;
  if (holes.some((h) => !insideLoops([outer], h[0]) || holes.some((g) => g !== h && insideLoops([g], h[0])))) return { error: 'shape' };
  const us = outer.map((p) => p[0]), vs = outer.map((p) => p[1]);
  const w = Math.max(...us) - Math.min(...us), ht = Math.max(...vs) - Math.min(...vs);
  if (!(Math.min(w, ht) >= MIN_SIZE && Math.max(w, ht) <= MAX_SIZE)) return { error: 'size' };
  const cu = (Math.max(...us) + Math.min(...us)) / 2, cv = (Math.max(...vs) + Math.min(...vs)) / 2;
  const fix = (l, ccw) => { const pts = l.map(([u, v]) => [Math.round((u - cu) * 1e6) / 1e6, Math.round((v - cv) * 1e6) / 1e6]); return (loopArea(pts) > 0) === ccw ? pts : pts.reverse(); };
  const own = cleanOwn({ name: nm, loops: [fix(outer, true), ...holes.map((h) => fix(h, false))] });
  return own ? { own } : { error: 'points' };
}

export function loadOwn(store) {
  try { const a = JSON.parse(store?.getItem(OWN_KEY) || '[]'); return Array.isArray(a) ? a.slice(0, MAX_OWN).map(cleanOwn).filter(Boolean) : []; } catch { return []; }
}
export function saveOwn(store, own) {
  const list = [own, ...loadOwn(store).filter((x) => x.name !== own.name)].slice(0, MAX_OWN);
  try { store?.setItem(OWN_KEY, JSON.stringify(list)); return true; } catch { return false; }
}
