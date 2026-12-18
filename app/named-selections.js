/* SPDX-License-Identifier: Apache-2.0 */
/**
 * named-selections.js — selections kept under a name in a part or an assembly (0.14 MW.379). DOM-free.
 *
 *   doc.selSets = [{ id: 's1', name, items: [item …] }]
 *   item = { k: 'f', ref }      a face, kept the way Fillet and Shell keep it (brep.js faceRef: { name, at })
 *        | { k: 'e', ref }      an edge (brep.js edgeRef: { faces, at })
 *        | { k: 'p', p: [x,y,z] }  a point, mm
 *        | { k: 'b', id }       a body of a part (the body id of bodies.js)
 *        | { k: 'i', id }       a part (an instance) of an assembly
 *
 * A face or an edge follows a rebuild because it is found again by its reference, not by its number. An item that is not
 * found any more is counted as lost and never guessed at. A document with no sets has no key, so an older file reads and
 * writes as before; no file version (an older build ignores the key).
 */

import { goodLine } from './lineage.js';   // MW.946
export const MAX_SETS = 200, NAME_MAX = 80, MAX_ITEMS = 20000;
const ID = /^s[1-9]\d{0,8}$/;
const KINDS = new Set(['f', 'e', 'p', 'b', 'i']);

export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, NAME_MAX);
export const listSets = (doc) => doc?.selSets || [];
export const findSet = (doc, id) => listSets(doc).find((s) => s.id === id) || null;

const num3 = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && Number.isFinite(x));
/** One text per distinct thing, so a thing is never in a set twice. */
export function itemKey(it) {
  if (it.k === 'f') return 'f:' + it.ref.name + '@' + (it.ref.at ? it.ref.at.join(',') : '');
  if (it.k === 'e') return 'e:' + [...it.ref.faces].sort().join('|') + '@' + (it.ref.at ? it.ref.at.join(',') : '');
  if (it.k === 'p') return 'p:' + it.p.join(',');
  return it.k + ':' + it.id;
}
/** A clean copy of an item, or null when it is not one. */
export function cleanItem(raw) {
  if (!raw || typeof raw !== 'object' || !KINDS.has(raw.k)) return null;
  if (raw.k === 'f') {
    const r = raw.ref;
    if (!r || typeof r.name !== 'string' || !r.name || r.name.length > 300 || (r.at !== undefined && !num3(r.at))) return null;
    return { k: 'f', ref: { name: r.name, ...(r.at ? { at: [...r.at] } : {}), ...(goodLine(r.line) ? { line: r.line } : {}) } };
  }
  if (raw.k === 'e') {
    const r = raw.ref;
    if (!r || !Array.isArray(r.faces) || r.faces.length < 1 || r.faces.length > 8 || !r.faces.every((x) => typeof x === 'string' && x.length <= 300) || (r.at !== undefined && !num3(r.at))) return null;
    return { k: 'e', ref: { faces: [...r.faces], ...(r.at ? { at: [...r.at] } : {}), ...(Array.isArray(r.lines) && r.lines.length === 2 && r.lines.every((x) => x === null || goodLine(x)) ? { lines: [...r.lines] } : {}) } };
  }
  if (raw.k === 'p') return num3(raw.p) ? { k: 'p', p: [...raw.p] } : null;
  return typeof raw.id === 'string' && raw.id && raw.id.length <= 300 ? { k: raw.k, id: raw.id } : null;
}
function cleanItems(raw) {
  const seen = new Set(), out = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    const it = cleanItem(r);
    if (!it || seen.has(itemKey(it)) || out.length >= MAX_ITEMS) continue;
    seen.add(itemKey(it)); out.push(it);
  }
  return out;
}

const sameName = (a, b) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
const taken = (list, name, except) => list.some((v) => v.id !== except && sameName(v.name, name));
export function uniqueName(doc, name, except = null) {
  const base = cleanName(name), list = listSets(doc);
  if (!base || !taken(list, base, except)) return base;
  for (let n = 2; ; n++) {
    const tail = ' ' + n, next = base.slice(0, NAME_MAX - tail.length) + tail;
    if (!taken(list, next, except)) return next;
  }
}
export function defaultName(doc, word) {
  for (let n = listSets(doc).length + 1; ; n++) { const name = cleanName(word(n)); if (!taken(listSets(doc), name, null)) return name; }
}

function nextId(doc) {
  let n = 1;
  for (const s of listSets(doc)) { const m = /^s(\d+)$/.exec(s.id); if (m) n = Math.max(n, +m[1] + 1); }
  return 's' + n;
}

/** Add a set; its name is made unique. → the set, or null when it has no name, no items, or the list is full. */
export function addSet(doc, { name, items }) {
  const list = listSets(doc), clean = cleanItems(items), nm = uniqueName(doc, name);
  if (!nm || !clean.length || list.length >= MAX_SETS) return null;
  const set = { id: nextId(doc), name: nm, items: clean };
  doc.selSets = [...list, set];
  return set;
}
export function renameSet(doc, id, name) {
  const s = findSet(doc, id), nm = uniqueName(doc, name, id);
  if (!s || !nm) return false;
  s.name = nm; return true;
}
export function removeSet(doc, id) {
  const list = listSets(doc);
  if (!list.some((s) => s.id === id)) return false;
  const rest = list.filter((s) => s.id !== id);
  if (rest.length) doc.selSets = rest; else delete doc.selSets;
  return true;
}
/** Put items into a set (what it holds already is not added twice). → how many were new. */
export function addItems(doc, id, items) {
  const s = findSet(doc, id);
  if (!s) return 0;
  const have = new Set(s.items.map(itemKey));
  let n = 0;
  for (const it of cleanItems(items)) {
    if (have.has(itemKey(it)) || s.items.length >= MAX_ITEMS) continue;
    have.add(itemKey(it)); s.items.push(it); n++;
  }
  return n;
}
/** Take items out of a set. A set that would be left empty is kept empty (delete it to remove it). → how many went. */
export function removeItems(doc, id, items) {
  const s = findSet(doc, id);
  if (!s) return 0;
  const out = new Set(cleanItems(items).map(itemKey)), before = s.items.length;
  s.items = s.items.filter((it) => !out.has(itemKey(it)));
  return before - s.items.length;
}

/**
 * What a set means now. env: { faces, edges (the rebuild's lists), findFace(faces, ref), findEdge(edges, ref),
 * bodies: Set of body ids that exist, insts: Set of instance ids that exist }. Only the lists the document has need be given.
 * → { faces: [index], edges: [index], points: [[x,y,z]], bodies: [id], parts: [id], lost: n, lostItems: [item] }
 */
export function resolve(set, env) {
  const out = { faces: [], edges: [], points: [], bodies: [], parts: [], lost: 0, lostItems: [] };
  const lose = (it) => { out.lost++; out.lostItems.push(it); };
  for (const it of set.items) {
    if (it.k === 'f') { const i = env.faces ? env.findFace(env.faces, it.ref) : -1; if (i >= 0) out.faces.push(i); else lose(it); }
    else if (it.k === 'e') { const i = env.edges ? env.findEdge(env.edges, it.ref) : -1; if (i >= 0) out.edges.push(i); else lose(it); }
    else if (it.k === 'p') out.points.push(it.p);
    else if (it.k === 'b') { if (env.bodies?.has(it.id)) out.bodies.push(it.id); else lose(it); }
    else if (it.k === 'i') { if (env.insts?.has(it.id)) out.parts.push(it.id); else lose(it); }
  }
  return out;
}
/** Clear the lost items of a set. → how many went. */
export function removeLost(doc, id, env) {
  const s = findSet(doc, id);
  if (!s) return 0;
  const r = resolve(s, env), gone = new Set(r.lostItems.map(itemKey));
  s.items = s.items.filter((it) => !gone.has(itemKey(it)));
  return gone.size;
}

/** The sets of a file. → { sets, bad } (bad: the key was not a list; a damaged set or item is left out). */
export function readSets(raw) {
  if (!Array.isArray(raw)) return { sets: [], bad: raw !== undefined && raw !== null };
  const sets = [], ids = new Set();
  for (const r of raw) {
    if (!r || typeof r !== 'object' || !ID.test(r.id) || ids.has(r.id) || sets.length >= MAX_SETS) continue;
    const name = cleanName(r.name);
    if (!name) continue;
    ids.add(r.id);
    sets.push({ id: r.id, name, items: cleanItems(r.items) });
  }
  const used = new Set();   // two sets cannot share a name
  for (const s of sets) { let nm = s.name, n = 2; while (used.has(nm.toLocaleLowerCase())) nm = s.name.slice(0, NAME_MAX - String(n).length - 1) + ' ' + n++; s.name = nm; used.add(nm.toLocaleLowerCase()); }
  return { sets, bad: false };
}
