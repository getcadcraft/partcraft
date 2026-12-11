/* SPDX-License-Identifier: Apache-2.0 */
/**
 * deleted-items.js — 0.14 MW.295: the Deleted items list. DOM-free.
 *
 * part.deleted (optional; absent when empty; older builds ignore the key, so no file version): the last LIMIT deletions of
 * features (a sketch, an extrude, a body, ...) from this part, newest last:
 *   [{ id: 'd<n>', at: ISO time (UTC), items: [{ f: the feature as it was, after: id of the feature before it | null, index }] }]
 * One entry = one delete action: the item the person deleted first, then the features that were deleted along with it.
 *
 *   record(part, removed, now)   called by part.js deleteFeatures with the removed features (and where they sat)
 *   clean(raw)                   untrusted file data → a clean list (bad entries dropped, never throws)
 *   rows(part)                   [{ id, at, name, type, along: [names], n }] newest first, for the dialog
 *   restore(part, id, P)         put an entry back where it was → { ok, names, message? }   (P = part.js: readPart, toJSON, afterChange, builtCount)
 *   remove(part, id) · empty(part)
 * Restoring checks every restored feature the way opening a file does (P.readPart), so a damaged entry is refused with the
 * reason and never reaches the model. Time is kept in UTC and shown with a time zone by the dialog.
 */
export const LIMIT = 50;
const MAX_ITEM_CHARS = 400000;   // one deleted feature (a large imported mesh is far smaller than this once its data is a reference)
const FID = /^f\d{1,16}$/;
const DID = /^d\d{1,9}$/;

const plain = (o) => JSON.parse(JSON.stringify(o));

/** Remember a deletion. `removed` = [{ f, index }] in history order (index = place in the list before the delete). */
export function record(part, removed, now = new Date()) {
  if (!removed.length) return;
  if (removed.some((r) => JSON.stringify(r.f).length > MAX_ITEM_CHARS)) return;   // too large to keep in the file: undo still brings it back
  const list = part.deleted || (part.deleted = []);
  const n = list.reduce((m, e) => Math.max(m, Number(e.id.slice(1)) || 0), 0) + 1;
  list.push({ id: 'd' + n, at: now.toISOString(), items: removed.map((r) => ({ f: plain(r.f), after: r.after ?? null, index: r.index })) });
  while (list.length > LIMIT) list.shift();
}

/** Untrusted file data → a clean list. Never throws. */
export function clean(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [], seen = new Set();
  for (const e of raw.slice(-LIMIT)) {
    if (!e || typeof e !== 'object' || !DID.test(e.id) || seen.has(e.id) || !Array.isArray(e.items) || !e.items.length || e.items.length > 500) continue;
    const at = typeof e.at === 'string' && e.at.length <= 40 && Number.isFinite(Date.parse(e.at)) ? new Date(e.at).toISOString() : null;
    if (!at) continue;
    const items = [];
    for (const it of e.items) {
      const f = it?.f;
      if (!f || typeof f !== 'object' || Array.isArray(f) || !FID.test(f.id) || typeof f.type !== 'string' || typeof f.name !== 'string') { items.length = 0; break; }
      let text; try { text = JSON.stringify(f); } catch { items.length = 0; break; }
      if (text.length > MAX_ITEM_CHARS) { items.length = 0; break; }
      items.push({ f: JSON.parse(text), after: typeof it.after === 'string' && FID.test(it.after) ? it.after : null, index: Number.isInteger(it.index) && it.index >= 0 && it.index < 100000 ? it.index : 0 });
    }
    if (!items.length) continue;
    seen.add(e.id);
    out.push({ id: e.id, at, items });
  }
  return out;
}

/** Rows for the dialog, newest first. */
export function rows(part, labels = {}) {
  return (part.deleted || []).slice().reverse().map((e) => {
    const first = e.items[0].f;
    return { id: e.id, at: e.at, name: first.name, type: first.type, kind: labels[first.type] || first.type, along: e.items.slice(1).map((i) => i.f.name), n: e.items.length };
  });
}

export function remove(part, id) {
  if (!part.deleted) return false;
  const i = part.deleted.findIndex((e) => e.id === id);
  if (i < 0) return false;
  part.deleted.splice(i, 1);
  if (!part.deleted.length) delete part.deleted;
  return true;
}
export function empty(part) { const n = part.deleted?.length || 0; delete part.deleted; return n; }

/**
 * Put an entry back. Each feature goes after the feature it followed (when that one is still there, or was just put back),
 * else at its old place counted from the start; the rollback bar keeps its feature. Names that are taken get a number.
 * Refused, with the reason, when a feature needs one that is not in the part (restore that entry first) or fails the file check.
 */
export function restore(part, id, P) {
  const e = (part.deleted || []).find((x) => x.id === id);
  if (!e) return { ok: false, message: 'gone' };
  const have = new Set(part.features.map((f) => f.id));
  if (e.items.some((i) => have.has(i.f.id))) return { ok: false, message: 'exists' };
  const names = new Set(part.features.map((f) => f.name));
  const added = [], addedIds = new Set(e.items.map((i) => i.f.id));
  // a feature that needs something absent (and not restored with it): name the missing thing
  for (const i of e.items) {
    for (const d of P.buildDeps(i.f)) if (!have.has(d) && !addedIds.has(d)) {
      const other = (part.deleted || []).find((x) => x.id !== e.id && x.items.some((j) => j.f.id === d));
      return { ok: false, message: 'needs', name: i.f.name, needs: other ? other.items.find((j) => j.f.id === d).f.name : null };
    }
  }
  const before = part.features.map((f) => f.id);
  const built = P.builtCount(part);
  const list = part.features.slice();
  let inBuilt = 0;
  for (const it of e.items) {
    const f = plain(it.f);
    let name = f.name, k = 2;
    while (names.has(name)) name = `${f.name} (${k++})`;
    f.name = name; names.add(name);
    let at = it.after ? list.findIndex((x) => x.id === it.after) + 1 : 0;
    if (it.after && at === 0) at = Math.min(it.index, list.length);
    list.splice(at, 0, f);
    if (at <= built + inBuilt) inBuilt++;
    added.push(f);
  }
  // the file check: the same one opening a file does, on the part with the features back in
  let checked;
  try { checked = P.readPart(P.toJSON({ ...part, features: list, deleted: undefined, rollback: null })); }
  catch (err) { return { ok: false, message: 'bad', detail: String(err?.message || err) }; }
  const cleanFeat = new Map(checked.features.map((f) => [f.id, f]));
  part.features = list.map((f) => (addedIds.has(f.id) ? cleanFeat.get(f.id) || f : f));
  P.afterChange(part, before);
  if (part.rollback !== null && part.rollback !== undefined) { part.rollback = built + inBuilt; if (part.rollback >= part.features.length) part.rollback = null; }
  remove(part, id);
  return { ok: true, names: added.map((f) => f.name) };
}
