/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for a person here. */
/**
 * assist-pack.js — 0.16 MW.1512: how the states behind the list of assistant steps (assist-steps.js) and large restore points
 * (restore-pc.js) are kept small (DOM-free).
 *
 *   snap(doc) → { text, refs }   the saved text of a part or an assembly without its talk, restore points, attachments and lists, with
 *                                every large piece (a mesh, an embedded part of an assembly) replaced by a reference to its content;
 *                                refs: Map(hash → the piece as a string)
 *   inflate(text, get(hash) → string) → the whole saved text again
 *   diff(base, target) → string | null     patch(base, d) → target        (base and target: texts from snap; exact, or null)
 */
import * as P from './part.js';
import * as A from './assembly.js';

export const BIG = 20000;   // a string this long (a mesh's triangles, a picture) is kept once, by its content
const MARK = '\u0001ref:';

/** A content hash (cyrb53) with the length. */
export function hashOf(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + '-' + s.length.toString(36);
}
// the large strings seen: hashed once each (the engine keeps a string's own hash, so a second look costs nothing)
const memo = new Map();
const bigHash = (s) => { let h = memo.get(s); if (!h) { if (memo.size > 400) memo.clear(); h = hashOf(s); memo.set(s, h); } return h; };

/** `v` with every large string replaced; containers are copied only on the way to one. */
function lift(v, refs) {
  if (typeof v === 'string') {
    if (v.length < BIG) return v;
    const h = bigHash(v); refs.set(h, v); return MARK + 's:' + h;
  }
  if (!v || typeof v !== 'object' || ArrayBuffer.isView(v)) return v;
  if (Array.isArray(v)) {
    let out = null;
    for (let i = 0; i < v.length; i++) { const x = lift(v[i], refs); if (x !== v[i]) { out ||= v.slice(); out[i] = x; } }
    return out || v;
  }
  let out = null;
  for (const k of Object.keys(v)) { const x = lift(v[k], refs); if (x !== v[k]) { out ||= { ...v }; out[k] = x; } }
  return out || v;
}

function bare(doc) {
  const d = { ...doc };
  delete d.attachments; delete d.talk; delete d.assistSteps; delete d.pointBlobs;
  if (d.addonData?.restorepoints) { const ad = { ...d.addonData }; delete ad.restorepoints; if (Object.keys(ad).length) d.addonData = ad; else delete d.addonData; }
  return d;
}

export const isAsm = (doc) => Array.isArray(doc?.instances);

export function snap(doc) {
  const refs = new Map();
  if (!isAsm(doc)) return { text: P.toJSON(lift(bare(doc), refs)), refs };
  const d = bare(doc), parts = {};
  for (const [pid, p] of Object.entries(d.parts || {})) {
    if (!p?.part) { parts[pid] = lift(p, refs); continue; }
    const body = JSON.stringify(lift(bare(p.part), refs));
    const h = body.length < BIG ? bigHash(body) : hashOf(body);
    refs.set(h, body);
    parts[pid] = { ...lift({ ...p, part: null }, refs), part: MARK + 'p:' + h };
  }
  return { text: A.toJSON(lift({ ...d, parts }, refs)), refs };
}

/** The references a text holds, embedded parts' own included. */
export function refsOf(text, get = null) {
  const out = new Set();
  const look = (s) => { for (const m of s.matchAll(/\\u0001ref:([sp]):([0-9a-z]+-[0-9a-z]+)/g)) { if (out.has(m[2])) continue; out.add(m[2]); if (m[1] === 'p' && get) { const body = get(m[2]); if (body) look(body); } } };
  look(text);
  return out;
}

export function inflate(text, get) {
  if (!text.includes('\\u0001ref:')) return text;
  const back = (v) => {
    if (typeof v === 'string') {
      if (!v.startsWith(MARK)) return v;
      const kind = v[MARK.length], h = v.slice(MARK.length + 2), got = get(h);
      if (got === undefined || got === null) throw new Error('A piece of that state is no longer kept.');
      return kind === 'p' ? back(JSON.parse(got)) : got;
    }
    if (!v || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(back);
    const o = {}; for (const k of Object.keys(v)) o[k] = back(v[k]); return o;
  };
  return JSON.stringify(back(JSON.parse(text)), null, 1);
}

// ---- differences: by key, and lists of things with an id by id
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const ids = (a) => { const seen = new Set(), out = []; for (const x of a) { const i = isObj(x) ? x.id : undefined; if ((typeof i !== 'string' && typeof i !== 'number') || seen.has(i)) return null; seen.add(i); out.push(i); } return out; };
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** How to make `b` from `a`: { v } a new value, { o, k } an object, { a, o } a list by id. */
function delta(a, b) {
  if (isObj(a) && isObj(b)) {
    const o = {};
    for (const k of Object.keys(b)) if (!(k in a)) o[k] = { v: b[k] }; else if (!same(a[k], b[k])) o[k] = delta(a[k], b[k]);
    const keys = Object.keys(b);
    return keys.join('\u0000') === Object.keys(a).join('\u0000') ? { o } : { o, k: keys };
  }
  if (Array.isArray(a) && Array.isArray(b) && b.length) {
    const ia = ids(a), ib = ids(b);
    if (ia && ib) {
      const by = new Map(a.map((x) => [x.id, x])), o = {};
      for (const x of b) if (!by.has(x.id)) o[x.id] = { v: x }; else if (!same(by.get(x.id), x)) o[x.id] = delta(by.get(x.id), x);
      return { a: ib, o };
    }
  }
  return { v: b };
}
function apply(a, d) {
  if ('v' in d) return d.v;
  if (d.a) { const by = new Map(a.map((x) => [x.id, x])); return d.a.map((i) => (Object.hasOwn(d.o, i) ? apply(by.get(i), d.o[i]) : by.get(i))); }
  const out = {};
  for (const k of d.k || Object.keys(a)) Object.defineProperty(out, k, { value: Object.hasOwn(d.o, k) ? apply(a[k], d.o[k]) : a[k], enumerable: true, writable: true, configurable: true });
  return out;
}
export const patch = (base, d) => JSON.stringify(apply(JSON.parse(base), JSON.parse(d)), null, 1);
export function diff(base, target) {
  try {
    const d = JSON.stringify(delta(JSON.parse(base), JSON.parse(target)));
    return patch(base, d) === target ? d : null;
  } catch { return null; }
}
