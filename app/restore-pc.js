/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — codes and developer errors; the words a person reads are in restore-pc-ui.js and the assistant tools' own text. */
/**
 * restore-pc.js — 0.14 MW.357: restore points of a part (DOM-free; the window, the assistant tools and the tests use it).
 *
 *   A point = the part as saved text (what Save writes, without the points themselves), gzip-packed, a small picture and the time,
 *   kept in the part file under part.addonData.restorepoints = { list: [{ id, name, at, bytes, z, img?, auto? }], auto?: true, stopped?: <ms> }.
 *   The store is restore-core.js (shared with ModelCraft). Changing the list is not an undo step (like the other add-on data it is
 *   kept by hist.adopt); bringing a point back IS one step ("Restore: <name>") and the points stay.
 *
 *   readData(part) → { list, auto, stopped }          writeData(part, data)        (null clears; use inside hist.adopt)
 *   snapshotText(part) → string                        makePoint(part, name, { img, auto, at }) → Promise<point>
 *   addTo(part, point) → { ok, code?, dropped? }       (sets data.stopped when an automatic point is refused for the limit)
 *   rename(part, id, name) · remove(part, id) · removeMany(part, ids)
 *   textOf(point) → Promise<string>                    putBack(part, text) → the part, replaced in place, the points kept
 */
import * as P from './part.js';
import * as AD from './addons/addon-data.js';
import * as RC from './restore-core.js';
import { snap, inflate } from './assist-pack.js';   // 0.16 MW.1512

export const KEY = 'restorepoints';
/** The add-on data of one part file may hold 4,000,000 characters as JSON (addon-data.js); the points stay well under it. */
export const LIMITS = { maxPoints: 20, maxTotal: 3_200_000 };
export const PICTURE = { w: 160, h: 120 };
export { RC };

// 0.16 MW.1512: a part too large for a whole copy keeps a point as its text with the large pieces (meshes) named by content: a
// piece the part still has is not written again; one it has lost is written once, under part.pointBlobs.
const pieces = new Map();        // hash → the piece, as seen in this window
const owner = new WeakMap();     // point → the part it was read from
export function readData(part) {
  const raw = AD.get(part, KEY);
  const list = RC.cleanList(raw && raw.list, LIMITS);
  for (const p of list) if (p.split) owner.set(p, part);
  return { list, auto: !!(raw && raw.auto === true), stopped: raw && Number.isFinite(raw.stopped) ? raw.stopped : 0 };
}
export function writeData(part, data) {
  const keep = data && (data.list.length || data.auto);
  if (!keep) { AD.set(part, KEY, null); return; }
  const v = { list: data.list };
  if (data.auto) v.auto = true;
  if (data.stopped) v.stopped = data.stopped;
  AD.set(part, KEY, v);
}

/** The part as the file would have it, without the restore points (a point never holds the points). */
export function snapshotText(part) {
  const rest = { ...(part.addonData || {}) };
  delete rest[KEY];
  const copy = { ...part };
  delete copy.attachments;   // 0.15 MW.691: attached files are not geometry, and would not fit a point
  delete copy.talk;   // 0.16 MW.1447: the kept conversation is no state of the part
  delete copy.assistSteps;   // 0.16 MW.1512: nor is the list of assistant steps
  delete copy.pointBlobs;
  if (Object.keys(rest).length) copy.addonData = rest; else delete copy.addonData;
  return P.toJSON(copy);
}

const newId = () => 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
export async function makePoint(part, name, { img = null, auto = false, at = Date.now() } = {}) {
  const text = snapshotText(part);
  const p = { id: newId(), name: String(name).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80) || 'Restore point', at, bytes: text.length, z: await RC.packSnapshot(text) };
  if (p.z.length + (img ? img.length : 0) + RC.pointsBytes(readData(part).list) > LIMITS.maxTotal) {
    const s = snap(part);
    if (s.refs.size) { p.z = await RC.packSnapshot(s.text); p.split = 1; p.refs = [...s.refs.keys()]; for (const [h, v] of s.refs) pieces.set(h, v); owner.set(p, part); }
  }
  if (img) p.img = img;
  if (auto) p.auto = true;
  return p;
}

/** Put a point in the part's list. An automatic point the limit refuses is noted (data.stopped) so the list can say so. */
export function addTo(part, point) {
  const d = readData(part);
  const r = RC.addPoint(d.list, point, LIMITS);
  if (!r.ok) {
    if (point.auto) { d.stopped = point.at; writeData(part, d); }
    return { ok: false, code: r.code };
  }
  d.list = r.list; d.stopped = 0;
  writeData(part, d);
  return { ok: true, dropped: r.dropped || 0, point };
}
export function remove(part, id) { const d = readData(part); d.list = RC.removePoint(d.list, id); d.stopped = 0; writeData(part, d); }
export function removeMany(part, ids) { const d = readData(part); d.list = RC.removePoints(d.list, ids); d.stopped = 0; writeData(part, d); }
export function rename(part, id, name) { const d = readData(part); d.list = RC.renamePoint(d.list, id, String(name).slice(0, 80)); writeData(part, d); }
export function setAuto(part, on) { const d = readData(part); d.auto = !!on; writeData(part, d); }

/** 0.15 MW.731: the text of a part file with its restore points left out, before the part is built (nothing is unpacked). The "a point at
 *  every save" switch stays. → { text, n, size } (n points, size = the characters their list took), or null when it is not a part file. */
export function stripPoints(text) {
  let j; try { j = JSON.parse(text); } catch { return null; }
  if (!j || typeof j !== 'object' || j.format !== P.FORMAT) return null;
  const a = j.addonData;
  if (!a || typeof a !== 'object' || !Object.prototype.hasOwnProperty.call(a, KEY)) return { text, n: 0, size: 0 };
  const raw = a[KEY];
  const n = raw && Array.isArray(raw.list) ? raw.list.length : 0;
  const size = n ? JSON.stringify(raw.list).length : 0;
  if (raw && raw.auto === true) a[KEY] = { list: [], auto: true }; else delete a[KEY];
  if (!Object.keys(a).length) delete j.addonData;
  delete j.pointBlobs;   // MW.1512: only the points used them
  return { text: JSON.stringify(j), n, size };
}

/** Before the part is written: the pieces its points need and it no longer has go under part.pointBlobs. */
export async function syncPieces(part) {
  const need = new Set(readData(part).list.flatMap((p) => p.refs || []));
  if (!need.size) { delete part.pointBlobs; return; }
  const have = snap(part).refs, out = {};
  for (const h of need) if (!have.has(h)) { const z = part.pointBlobs?.[h] || (pieces.has(h) ? await RC.packSnapshot(pieces.get(h)) : null); if (z) out[h] = z; }
  if (Object.keys(out).length) part.pointBlobs = out; else delete part.pointBlobs;
}

export async function textOf(point, part = owner.get(point)) {
  let text = await RC.unpackSnapshot(point.z);
  if (point.split) {
    const have = new Map(part ? snap(part).refs : []);
    for (const h of point.refs) if (!pieces.has(h) && !have.has(h) && part?.pointBlobs?.[h]) have.set(h, await RC.unpackSnapshot(part.pointBlobs[h]));
    text = inflate(text, (h) => pieces.get(h) ?? have.get(h));
  }
  JSON.parse(text);   // a point that does not read is refused before anything changes
  return text;
}

/** Replace the part by the saved text in place (the rest of the app holds the same object); the points of the part now stay. */
export function putBack(part, text, keepPoints = true) {
  const keep = keepPoints ? AD.get(part, KEY) : null;
  const next = P.readPart(text);
  if (keepPoints && part.attachments) next.attachments = part.attachments;   // 0.15 MW.691: a point has none; Revert (keepPoints false) takes the saved list
  if (keepPoints) { if (part.talk) next.talk = part.talk; else delete next.talk; }   // 0.16 MW.1447: going back keeps what was said
  if (keepPoints) { if (part.assistSteps) next.assistSteps = part.assistSteps; else delete next.assistSteps; }   // 0.16 MW.1512
  if (keepPoints) { if (part.pointBlobs) next.pointBlobs = part.pointBlobs; else delete next.pointBlobs; }
  if (part.workedSeconds) next.workedSeconds = part.workedSeconds; else delete next.workedSeconds;   // MW.1760: going back keeps the time worked
  for (const k of Object.keys(part)) delete part[k];
  Object.assign(part, next);
  if (keep) AD.set(part, KEY, keep); else AD.set(part, KEY, null);
  return part;
}

export const sizeText = (n) => (n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
