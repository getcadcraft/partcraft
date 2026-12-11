/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-links-read.js — the saved form of a part's link to its file (0.14 MW.359; DOM-free, untrusted input).
 *   asm.parts[pid].link = { file, hash, at, size, local }
 *     file   the name (or path in Studio) the part was read from, as the person gave it
 *     hash   16 hex digits: the file's part as it was when last read
 *     at     when it was last read (ISO text)       size  the file's bytes then
 *     local  hash of the part as this assembly holds it: when it differs from `hash` the part was edited here
 * readLink(raw) → the cleaned link or null.
 */
const HEX = /^[0-9a-f]{16}$/;
export function readLink(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.file !== 'string' || !raw.file.trim() || !HEX.test(raw.hash || '')) return null;
  const out = { file: raw.file.trim().slice(0, 300), hash: raw.hash };
  if (typeof raw.at === 'string' && raw.at.length <= 40) out.at = raw.at;
  if (Number.isFinite(raw.size) && raw.size >= 0) out.size = Math.floor(raw.size);
  if (HEX.test(raw.local || '')) out.local = raw.local;
  return out;
}
