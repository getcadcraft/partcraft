/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-links-read.js — the saved form of a step of linked bodies (0.16 MW.1451; DOM-free, untrusted input; no imports, so that
 * part.js can use it). The fields are described in part-links.js.
 */
const HEX = /^[0-9a-f]{16}$/;
const names = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string').slice(0, 500).map((x) => x.slice(0, 1010)) : []);
export const srcOf = (src, picks, skip) => ({ file: String(src.file).slice(0, 300), hash: src.hash, ...(src.at ? { at: String(src.at).slice(0, 40) } : {}), ...(Number.isFinite(src.size) && src.size >= 0 ? { size: Math.floor(src.size) } : {}), picks, skip, ...(src.place ? { place: src.place } : {}), ...(src.set ? { set: src.set } : {}) });
export function readPartLink(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.file !== 'string' || !raw.file.trim() || !HEX.test(raw.hash || '')) return null;
  return srcOf({ file: raw.file.trim(), hash: raw.hash, at: typeof raw.at === 'string' ? raw.at : '', size: raw.size, place: readPlace(raw.place), set: typeof raw.set === 'string' && /^[fk]\d{1,16}$/.test(raw.set) ? raw.set : null }, names(raw.picks), names(raw.skip));
}
/** 0.16 MW.1810: partLink.place (part-place.js), checked; null when it places nothing. A reference is stored as other steps store it. */
export function readPlace(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const three = (a, max) => (Array.isArray(a) && a.length === 3 && a.every((v) => Number.isFinite(v) && Math.abs(v) <= max) ? [...a] : [0, 0, 0]);
  const ref = (r, kinds) => {
    if (!r || typeof r !== 'object' || !kinds.includes(r.kind)) return null;
    const s = JSON.stringify(r);
    return s.length < 3000 ? JSON.parse(s) : null;
  };
  const point = ref(raw.onto?.point, ['fixed', 'ref', 'sketch', 'vertex', 'center']), plane = ref(raw.onto?.plane, ['base', 'fixed', 'ref', 'face']);
  const onto = point || plane ? { ...(point ? { point } : {}), ...(plane ? { plane } : {}), ...(raw.onto.flip === true ? { flip: true } : {}) } : null;
  const move = three(raw.move, 1e7), turn = three(raw.turn, 36000);
  const r = raw.last?.r, t = raw.last?.t;
  const last = Array.isArray(r) && r.length === 9 && r.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.000001) && Array.isArray(t) && t.length === 3 && t.every((v) => Number.isFinite(v) && Math.abs(v) < 1e9) ? { r: [...r], t: [...t] } : null;
  if (!onto && !last && !move.some(Boolean) && !turn.some(Boolean)) return null;
  return { move, turn, ...(onto ? { onto } : {}), ...(last ? { last } : {}) };
}
/** The linked sketches and planes of a part: [{ id, name, partLink, map: { s, p } }]; `map`: the other file's id → the id here. */
const BLOCK_ID = /^[A-Za-z0-9_-]{1,40}$/;
export function readLayoutLinks(raw, features) {
  const out = [], ids = new Set(features.map((f) => f.id));
  const map = (m) => Object.fromEntries(Object.entries(m && typeof m === 'object' ? m : {}).filter(([k, v]) => /^f\d{1,16}$/.test(k) && ids.has(v)).slice(0, 2000));
  for (const l of Array.isArray(raw) ? raw.slice(0, 50) : []) {
    const partLink = readPartLink(l?.partLink);
    if (!partLink || typeof l.id !== 'string' || !/^k\d{1,16}$/.test(l.id) || out.some((x) => x.id === l.id)) continue;
    const extra = {};   // axes, points and sketch blocks: a link made before them has none
    for (const k of ['a', 't']) { const m = map(l.map?.[k]); if (Object.keys(m).length) extra[k] = m; }
    const blocks = Object.fromEntries(Object.entries(l.map?.b && typeof l.map.b === 'object' ? l.map.b : {}).filter(([k, v]) => BLOCK_ID.test(k) && typeof v === 'string' && BLOCK_ID.test(v)).slice(0, 200));
    if (Object.keys(blocks).length) extra.b = blocks;
    const on = Object.entries(l.map?.on && typeof l.map.on === 'object' ? l.map.on : {}).filter(([k, v]) => ids.has(k) && ids.has(v)).slice(0, 2000);
    if (on.length) extra.on = Object.fromEntries(on);
    out.push({ id: l.id, name: String(l.name || '').slice(0, 120), partLink, map: { s: map(l.map?.s), p: map(l.map?.p), ...extra } });
  }
  return out;
}
/** `bodies` and `surfs`: how many the step's data holds. */
export function readLinkKeys(raw, bodies, surfs) {
  const nums = (a, n) => Array.isArray(a) && a.length === n && a.every((x) => Number.isInteger(x) && x >= 0 && x < 1e9) && new Set(a).size === n;
  if (!raw || typeof raw !== 'object' || !nums(raw.ids, bodies) || !nums(raw.keys, surfs)) return null;
  let nb = Number.isInteger(raw.nb) && raw.nb < 1e9 ? raw.nb : 0, nf = Number.isInteger(raw.nf) && raw.nf < 1e9 ? raw.nf : 0;
  for (const x of raw.ids) if (x >= nb) nb = x + 1;
  for (const x of raw.keys) if (x >= nf) nf = x + 1;
  return { ids: [...raw.ids], keys: [...raw.keys], nb, nf };
}
