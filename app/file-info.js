/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — DOM-free: values of the part and assembly file, no words for a person. */
/**
 * file-info.js — what a part or an assembly says about its file (0.16 MW.1490). DOM-free.
 *
 *   created      ISO time in UTC, set once when a person makes a new part or assembly (New, a new document, an opened foreign file) and
 *                kept through every save, Save as and copy. A file without it stays without it: nothing is guessed.
 *   description  words of up to 2000 characters, line breaks kept; absent when empty.
 *   print plates part.print.plates / asm.print.plates: how many plates the last downloaded print layout had (Several copies on a plate,
 *                Parts for printing). The plates themselves are laid from the shapes, so only their number is kept; absent = never laid.
 *   workedSeconds  the time worked, whole seconds (0.16 MW.1760, work-time.js); written only while the setting is on, absent when none.
 * No file version change: an older PartCraft ignores all of it, and drops it when it saves the file.
 */
export const DESCRIPTION_MAX = 2000, PLATES_MAX = 9999;

import { cleanWorked } from './work-time.js';

/** Words from the box or a file → as kept ('' = none). */
export function cleanDescription(v) {
  if (typeof v !== 'string') return '';
  return v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '').slice(0, DESCRIPTION_MAX).replace(/^\n+|\s+$/g, '');
}

/** A created time from a file → the same instant as ISO words, or '' when it is not one. */
export function cleanCreated(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/.test(v)) return '';
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : '';
}

export const cleanPlates = (v) => (Number.isInteger(v) && v >= 1 && v <= PLATES_MAX ? v : 0);

/** Call where a person's new part or assembly is made: stamps it once. Returns the same object. */
export function bornNow(doc, now = Date.now()) {
  if (doc && !doc.created) doc.created = new Date(now).toISOString();
  return doc;
}

/** From a file (untrusted) onto the object being read. */
export function readInfo(j, doc) {
  const c = cleanCreated(j?.created), d = cleanDescription(j?.description), w = cleanWorked(j?.workedSeconds);   // MW.1760
  if (w) doc.workedSeconds = w;
  if (c) doc.created = c;
  if (d) doc.description = d;
}

/** Keep the plate count of a layout just downloaded; true when it changed. */
export function keepPlates(doc, n) {
  const plates = cleanPlates(n);
  if (!plates || doc.print?.plates === plates) return false;
  doc.print = { ...(doc.print || {}), plates };
  return true;
}
