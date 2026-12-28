/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sim-kept.js — the results a person keeps with a part, to compare them (DOM-free; imports nothing).
 *
 *   part.simKept (optional, written only after Keep; no file version: an older reader ignores the key and drops it on save):
 *     [{ id, name, when, kind, words, nums: [{id, n?, v, unit}], picture, shows }]
 *   picture is a JPEG data URL or ''. Limits: LIMITS below. A full list refuses a new one, it never drops an old one.
 *
 *   cleanKept(raw) → the list from untrusted file data ([] when nothing is usable)
 *   addKept(list, item) → {list} or {error: 'full' | 'name'}
 *   compareTables(columns, baseId) → [{kind, base, columns, rows: [{id, n, unit, cells: [{v, diff, pct}]}]}], one per kind
 */
export const LIMITS = Object.freeze({ count: 12, name: 60, words: 900, nums: 40, picture: 24000, shows: 160 });

const text = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, n);
const PICTURE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const KINDS = ['static', 'modal', 'buckling', 'thermal', 'flow'];

function cleanOne(raw, seen) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = text(raw.id, 24), name = text(raw.name, LIMITS.name).trim();
  if (!/^k[a-z0-9]{1,20}$/.test(id) || seen.has(id) || !name || !KINDS.includes(raw.kind) || !Array.isArray(raw.nums)) return null;
  const nums = raw.nums.slice(0, LIMITS.nums)
    .filter((x) => x && typeof x.id === 'string' && /^[a-zA-Z]{1,20}$/.test(x.id) && typeof x.v === 'number' && Number.isFinite(x.v))
    .map((x) => ({ id: x.id, ...(Number.isInteger(x.n) && x.n > 0 && x.n <= 100 ? { n: x.n } : {}), v: x.v, unit: text(x.unit, 12) }));
  const picture = typeof raw.picture === 'string' && raw.picture.length <= LIMITS.picture && PICTURE.test(raw.picture) ? raw.picture : '';
  seen.add(id);
  return { id, name, when: text(raw.when, 30), kind: raw.kind, words: text(raw.words, LIMITS.words), nums, picture, shows: text(raw.shows, LIMITS.shows) };
}

export function cleanKept(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set(), out = [];
  for (const r of raw) { const k = cleanOne(r, seen); if (k) out.push(k); if (out.length >= LIMITS.count) break; }
  return out;
}

export function addKept(list, item) {
  const have = cleanKept(list);
  if (have.length >= LIMITS.count) return { error: 'full' };
  let n = 1;
  const ids = new Set(have.map((k) => k.id));
  while (ids.has('k' + n)) n++;
  const made = cleanOne({ ...item, id: 'k' + n }, ids);
  if (!made) return { error: 'name' };
  return { list: [...have, made] };
}

const key = (x) => x.id + (x.n ? ':' + x.n : '');

/** columns: kept items, and the current result with id 'now'. The base column of a kind is baseId when it is of that kind, else the first. */
export function compareTables(columns, baseId = null) {
  const out = [];
  for (const kind of KINDS) {
    const cols = columns.filter((c) => c.kind === kind);
    if (!cols.length) continue;
    const base = Math.max(0, cols.findIndex((c) => c.id === baseId));
    const order = [], seen = new Map();
    for (const c of cols) for (const x of c.nums) if (!seen.has(key(x))) { seen.set(key(x), x); order.push(key(x)); }
    const rows = order.map((k) => {
      const first = seen.get(k), b = cols[base].nums.find((x) => key(x) === k);
      const cells = cols.map((c, i) => {
        const x = c.nums.find((y) => key(y) === k);
        const v = x ? x.v : null;
        let diff = i !== base && x && b ? x.v - b.v : null;
        if (diff !== null && Math.abs(diff) <= 1e-6 * Math.abs(b.v)) diff = 0;   // the solver's own round-off is no difference
        return { v, diff, pct: diff !== null && b.v !== 0 ? (100 * diff) / Math.abs(b.v) : null };
      });
      return { id: first.id, n: first.n || null, unit: first.unit, cells };
    });
    out.push({ kind, base, columns: cols, rows });
  }
  return out;
}
