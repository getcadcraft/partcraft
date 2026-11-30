/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer errors only; an add-on words what a person reads. */
/**
 * addon-data.js — an add-on's own data in the part file (0.12 EC.22; api.file in partcraft-api.js). DOM-free.
 *
 *   part.addonData = { <add-on id>: <one JSON object> }
 * It is kept IN THE PART FILE, so Save, Open and the part's history carry it and setting it is one undo step (no rebuild: it is never part of
 * the solid). No file-version change: an older PartCraft opens the part without it, as with addonBodies. A file's copy is untrusted: bounded
 * here (how many add-ons, how large each one's JSON) and otherwise kept as it is — the add-on that owns it cleans what it reads.
 * First user: the Safety and requirements add-on (the project's safety file).
 */
export const DATA_LIMITS = { addons: 20, chars: 4_000_000 };
const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,40}$/;

/** A value fit to keep: a plain JSON object within the size limit → a clean copy; otherwise it throws. */
export function cleanValue(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('file.set: the value must be a JSON object');
  let text; try { text = JSON.stringify(value); } catch { throw new Error('file.set: the value cannot be written as JSON'); }
  if (text.length > DATA_LIMITS.chars) throw new Error('file.set: the data is ' + text.length + ' characters as JSON; the limit is ' + DATA_LIMITS.chars);
  return JSON.parse(text);
}
/** The whole slot from an untrusted file → the clean object, or null when nothing in it can be kept. */
export function readAddonData(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const [id, value] of Object.entries(raw).slice(0, DATA_LIMITS.addons)) {
    if (!SAFE_ID.test(id)) continue;
    try { out[id] = cleanValue(value); } catch { /* not kept */ }
  }
  return Object.keys(out).length ? out : null;
}
export const get = (part, addon) => (part.addonData && Object.prototype.hasOwnProperty.call(part.addonData, addon) ? part.addonData[addon] : null);
/** Set (a cleaned value) or remove (null) one add-on's data; an empty slot is removed. Use inside commit(). */
export function set(part, addon, value) {
  if (!SAFE_ID.test(String(addon))) throw new Error('file.set: bad add-on id');
  if (value === null || value === undefined) { if (part.addonData) delete part.addonData[addon]; }
  else {
    const all = part.addonData || (part.addonData = {});
    if (!(addon in all) && Object.keys(all).length >= DATA_LIMITS.addons) throw new Error('file.set: too many add-ons keep data in this part');
    all[addon] = value;
  }
  if (part.addonData && !Object.keys(part.addonData).length) delete part.addonData;
}
