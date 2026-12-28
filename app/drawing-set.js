/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-set.js (0.17 ORS4.42): more than one drawing of a part or assembly, listed, renamed and deleted. The drawing on screen stays in
 * `owner.drawing`, so every drawing tool works on it as before; the others wait in `owner.drawingSet = { at, list: [{ name, drawing? }] }`,
 * where the entry at `at` is the one on screen (it holds only the name). An owner with one drawing has no `drawingSet`.
 */
export const MAX_DRAWINGS = 20;
const NAME_MAX = 60;
export const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);

/** The names in order, the one on screen marked. */
export const drawingList = (owner, first) => (owner.drawingSet ? owner.drawingSet.list.map((e, i) => ({ name: e.name, current: i === owner.drawingSet.at })) : [{ name: first, current: true }]);

const ensure = (owner, first) => (owner.drawingSet ||= { at: 0, list: [{ name: first }] });
/** A name not in the list yet: `base 2`, `base 3` … */
export function freeName(owner, base) {
  const have = new Set((owner.drawingSet?.list || []).map((e) => e.name));
  let n = (owner.drawingSet?.list.length || 1) + 1;
  while (have.has(base + ' ' + n)) n++;
  return base + ' ' + n;
}
const stash = (owner) => { const e = owner.drawingSet.list[owner.drawingSet.at]; if (owner.drawing) e.drawing = owner.drawing; delete owner.drawing; };
const take = (owner, i) => { const s = owner.drawingSet, e = s.list[i]; s.at = i; if (e.drawing) owner.drawing = e.drawing; delete e.drawing; };

/** A new drawing `drawing` at the end of the list, shown. → false at the limit. */
export function addDrawing(owner, first, name, drawing) {
  const s = ensure(owner, first);
  if (s.list.length >= MAX_DRAWINGS) return false;
  stash(owner);
  s.list.push({ name: cleanName(name) || freeName(owner, first) });
  s.at = s.list.length - 1;
  owner.drawing = drawing;
  return true;
}
export function openDrawing(owner, i) {
  const s = owner.drawingSet;
  if (!s || !s.list[i] || i === s.at) return false;
  stash(owner);
  take(owner, i);
  return true;
}
export function renameDrawing(owner, first, name) {
  const n = cleanName(name);
  if (!n) return false;
  const s = ensure(owner, first);
  s.list[s.at].name = n;
  return true;
}
/** Delete the drawing on screen; the one before it (or the next) is shown. The last one cannot be deleted. */
export function removeDrawing(owner) {
  const s = owner.drawingSet;
  if (!s || s.list.length < 2) return false;
  delete owner.drawing;
  s.list.splice(s.at, 1);
  take(owner, Math.max(0, s.at - 1));
  return true;
}
/** A file's drawing set, checked; `read` checks one drawing. Throws on a bad one. */
export function readDrawingSet(j, read, bad) {
  if (!j || typeof j !== 'object' || !Array.isArray(j.list) || !j.list.length || j.list.length > MAX_DRAWINGS || !Number.isInteger(j.at) || j.at < 0 || j.at >= j.list.length) throw new Error(bad);
  return {
    at: j.at,
    list: j.list.map((e, i) => {
      const name = e && typeof e.name === 'string' ? cleanName(e.name) : '';
      if (!name) throw new Error(bad);
      return i !== j.at && e.drawing ? { name, drawing: read(e.drawing) } : { name };
    }),
  };
}
