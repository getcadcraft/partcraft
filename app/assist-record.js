/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for a person here. */
/**
 * assist-record.js — 0.16 MW.1512: the list of assistant steps as a part or an assembly file keeps it (top-level key assistSteps,
 * no file version: an older PartCraft ignores the key and does not write it back). Rows kept in a file are untrusted on open.
 *   record = { v: 1, dropped, rows: [{ id, at, who, did, tool, s, n, b, h, z, d?, r?, k?, in? }], blobs?: { hash: packed } }   rows oldest first
 */
const B64 = /^[A-Za-z0-9+/=]+$/;
const HASH = /^[0-9a-z]+-[0-9a-z]+$/;
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').slice(0, n) : '');

/** Large pieces a part's restore points keep (part.pointBlobs): hash → packed. */
export function cleanPieces(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const b = {};
  for (const [h, z] of Object.entries(raw)) if (HASH.test(h) && typeof z === 'string' && B64.test(z)) b[h] = z;
  return Object.keys(b).length ? b : null;
}

export function cleanSteps(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.rows)) return null;
  const rows = [];
  for (const r of raw.rows.slice(-2000)) {
    // a difference needs every row after it: one that does not read takes the rows before it with it
    if (!r || typeof r.id !== 'string' || r.id.length > 40 || !Number.isFinite(r.at) || typeof r.z !== 'string' || !B64.test(r.z)) { rows.length = 0; continue; }
    const o = { id: r.id, at: r.at, who: str(r.who, 40), did: str(r.did, 200), tool: str(r.tool, 80), s: str(r.s, 40), n: Number.isInteger(r.n) && r.n >= 0 ? r.n : 0, b: str(r.b, 60), h: str(r.h, 60), z: r.z };
    if (r.d) o.d = 1;
    if (Array.isArray(r.r)) { const refs = r.r.filter((h) => typeof h === 'string' && HASH.test(h)).slice(0, 2000); if (refs.length) o.r = refs; }
    if (r.k === 'a' || r.k === 'd') o.k = r.k;
    if (r.in) o.in = str(r.in, 80);
    rows.push(o);
  }
  if (rows.length && rows.at(-1).d) return null;   // the newest row is whole
  const out = { v: 1, dropped: Number.isInteger(raw.dropped) && raw.dropped > 0 ? raw.dropped : 0, rows };
  if (raw.blobs && typeof raw.blobs === 'object') {
    const b = {};
    for (const [h, z] of Object.entries(raw.blobs)) if (HASH.test(h) && typeof z === 'string' && B64.test(z)) b[h] = z;
    if (Object.keys(b).length) out.blobs = b;
  }
  return rows.length || out.dropped ? out : null;
}
