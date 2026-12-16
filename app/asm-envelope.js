/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here (the card, asm-envelope-ui.js, says them). */
/**
 * asm-envelope.js — 0.15 MW.632: the envelope body an assembly file keeps (DOM-free, millimetres). The mesh is made by asm-simplify.js
 * (the outside of the parts as one closed solid, then coarsened to the detail size); this file holds the entry:
 *
 *   asm.envelope = { detail, under, parts: [copy ids] | null (the whole assembly), show, sig, stats: { parts, before, after, pieces, used },
 *                    pos: base64 of Float64 x,y,z, idx: base64 of Uint32 triangles }
 *
 * It is not a copy of a part: parts list, mass and clash do not see it. A file that holds one is assembly version 23.
 */

const MAX_TRIS = 2e6;

function toB64(arr) {
  const b = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(s, Type) {
  const bin = atob(s), b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  if (b.length % Type.BYTES_PER_ELEMENT) throw new Error('length');
  return new Type(b.buffer);
}

const nonNeg = (x) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0);

export function makeEntry({ mesh, detail, under, parts, sig, stats }) {
  return { detail: nonNeg(detail), under: nonNeg(under), parts: parts ? [...parts] : null, show: true, sig, stats: { ...stats }, pos: toB64(Float64Array.from(mesh.positions)), idx: toB64(Uint32Array.from(mesh.indices)) };
}

/** The triangles of an entry, or null when they cannot be read. */
export function meshOf(e) {
  try {
    const positions = fromB64(e.pos, Float64Array), indices = fromB64(e.idx, Uint32Array), nv = positions.length / 3;
    if (!nv || positions.length % 3 || !indices.length || indices.length % 3 || indices.length / 3 > MAX_TRIS) return null;
    if (!positions.every(Number.isFinite) || !indices.every((v) => v < nv)) return null;
    return { positions, indices };
  } catch { return null; }
}

/** The entry of a file, cleaned; null when there is none or it cannot be read. */
export function readEnvelope(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.pos !== 'string' || typeof raw.idx !== 'string' || !meshOf(raw)) return null;
  const parts = Array.isArray(raw.parts) ? raw.parts.filter((x) => typeof x === 'string') : null;
  const s = raw.stats && typeof raw.stats === 'object' ? raw.stats : {}, stats = {};
  for (const k of ['parts', 'before', 'after', 'pieces', 'used', 'lostx', 'losty', 'lostz']) stats[k] = nonNeg(s[k]);
  return { detail: nonNeg(raw.detail), under: nonNeg(raw.under), parts, show: raw.show !== false, sig: typeof raw.sig === 'string' ? raw.sig : '', stats, pos: raw.pos, idx: raw.idx };
}

/** A short mark of what an envelope is made from: the copies, where they stand and their facets (to 1 µm). */
export function signatureOf(instances) {
  let h = 0x811c9dc5;
  const add = (n) => { h = Math.imul(h ^ (n | 0), 0x01000193); };
  for (const i of instances) {
    for (let k = 0; k < i.id.length; k++) add(i.id.charCodeAt(k));
    add(i.indices.length);
    for (let k = 0; k < i.positions.length; k++) add(Math.round(i.positions[k] * 1000));
  }
  return instances.length + ':' + (h >>> 0).toString(16);
}
