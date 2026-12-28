/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: identifiers and checks for an add-on's developer; no words a person reads. */
/**
 * topo-refs.js — stable references to faces, edges and vertices of a rebuild, for add-ons (0.13 MW.13, add-on API 1.5; DOM-free).
 *
 * One rule for all three: a reference is `{ name, at }` (plus `kind` for an edge or a vertex).
 *   face    { name: '<feature>.<face>[:entity][@…]', at }                the part's own face name (the same as api.view 1.3)
 *   edge    { kind: 'edge', name: '<faceA>|<faceB>', faces: [A, B], at } the two faces it lies between (names sorted), at = a point on it
 *   vertex  { kind: 'vertex', name: '<face>|<face>|…', at }              the faces that meet there (names sorted), at = the corner
 * After a rebuild a reference means the record of the SAME name that is nearest its `at` ("nearest of the same name"): the name is
 * what survives an edit upstream, `at` tells apart several records with one name (the four sides of a pocket, a row of holes).
 * Nothing is found when no record has the name any more: the reference is `gone`, never moved to something else.
 * The edge reference is also the app's own EdgeRef ({ faces, at } of brep.js), so findEdge() reads it too.
 */

import { lineScore, edgeScore } from './lineage.js';   // MW.946: the pieces of a split face

const POINT_Q = 1e-4;   // mm: two edge ends closer than this are one vertex
const NAME = /^[A-Za-z0-9_.:@~#|?-]{1,400}$/;
const KINDS = ['face', 'edge', 'vertex'];
const PLURAL = { face: 'faces', edge: 'edges', vertex: 'vertices' };
export const MAX_REFS = 20;

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const r6 = (v) => +v.toFixed(6);
const pt3 = (p) => Array.isArray(p) && p.length === 3 && p.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e7);

/** The feature ids a name depends on (its maker, and every pattern/mirror/shell in its suffixes). */
export function featuresOf(name) {
  const out = new Set();
  const m = /^(f\d+)\./.exec(String(name || ''));
  if (m) out.add(m[1]);
  for (const k of String(name || '').matchAll(/[@~](f\d+)/g)) out.add(k[1]);
  return [...out];
}

// ------------------------------------------------------------------------------------------------ the tables of a rebuild

const CACHE = new WeakMap();

/** The vertices of a rebuild's edges: one per place where edge ends meet, named by the faces around it. */
function vertexTable(edges) {
  const byKey = new Map();
  const add = (p, e) => {
    const k = Math.round(p[0] / POINT_Q) + ',' + Math.round(p[1] / POINT_Q) + ',' + Math.round(p[2] / POINT_Q);
    let v = byKey.get(k);
    if (!v) byKey.set(k, v = { at: [p[0], p[1], p[2]], names: new Set(), edges: [] });
    for (const n of e.faces) v.names.add(n);
    v.edges.push(e.index);
  };
  for (const e of edges) { add(e.a, e); if (dist(e.a, e.b) > POINT_Q) add(e.b, e); }
  return [...byKey.values()].map((v, index) => {
    const faces = [...v.names].sort();
    return { index, kind: 'vertex', name: faces.join('|'), faces, at: v.at.map(r6), edges: v.edges };
  });
}

/**
 * { faces, edges, vertices } of a rebuild (regen = the mesh or exact kernel's answer): plain records, each with its index into
 * regen.faces / regen.edges (a vertex has its own index in this list), `name`, `at`, and the geometry an add-on may read.
 * Faces and edges whose name is unknown ('?') are left out: nothing can be referred to by them.
 */
export function tables(regen) {
  if (!regen || !regen.faces) return { faces: [], edges: [], vertices: [] };
  let t = CACHE.get(regen);
  if (t) return t;
  const faces = [];
  regen.faces.forEach((f, index) => {
    if (!f || !f.name || f.name === '?' || !f.at) return;
    faces.push({ index, kind: 'face', name: f.name, at: f.at.map(r6), type: f.type, area: f.area, ...(f.line ? { line: f.line } : {}),
      ...(f.n ? { n: [...f.n] } : {}), ...(f.axis ? { axis: { o: [...f.axis.o], d: [...f.axis.d] } } : {}), ...(typeof f.r === 'number' ? { r: f.r } : {}),
      ...(f.type === 'torus' ? { ...(f.surf ? { surf: f.surf } : {}), ...(f.R !== undefined ? { R: f.R } : {}) } : {}) });   // MW.1756: a ring's center, axis and radius (OpenCascade's face has no `axis`)
  });
  const edges = [];
  (regen.edges || []).forEach((e, index) => {
    if (!e || !e.at || !e.a || !e.b || !Array.isArray(e.faces) || e.faces.length !== 2 || e.faces.includes('?')) return;
    const faceNames = [...e.faces].sort();
    edges.push({ index, kind: 'edge', name: faceNames.join('|'), faces: faceNames, ...(e.lines ? { lines: [...e.lines] } : {}), at: e.at.map(r6), a: e.a.map(r6), b: e.b.map(r6), len: e.len, type: e.type,
      ...(e.circ ? { circ: { c: [...e.circ.c], n: [...e.circ.n], r: e.circ.r } } : {}) });
  });
  const vertices = vertexTable(edges);
  t = { faces, edges, vertices };
  CACHE.set(regen, t);
  return t;
}

// ------------------------------------------------------------------------------------------------ references

/** A reference to one record of tables(): { name, at } for a face, { kind, name, (faces,) at } for an edge or a vertex. */
export function refOf(kind, rec) {
  if (kind === 'face') return { name: rec.name, at: [...rec.at], ...(rec.line ? { line: rec.line } : {}) };
  if (kind === 'edge') return { kind: 'edge', name: rec.name, faces: [...rec.faces], at: [...rec.at], ...(rec.lines ? { lines: [...rec.lines] } : {}) };
  if (kind === 'vertex') return { kind: 'vertex', name: rec.name, at: [...rec.at] };
  throw new Error('topo-refs: kind is face, edge or vertex');
}

/** A reference an add-on or a file gave → the clean one, or null. Faces may omit `kind`; an edge needs its two face names. */
export function cleanRef(kind, raw) {
  if (!KINDS.includes(kind) || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (typeof raw.name !== 'string' || !NAME.test(raw.name) || !pt3(raw.at)) return null;
  if (raw.kind !== undefined && raw.kind !== kind && !(kind === 'face' && raw.kind === 'face')) return null;
  const line = typeof raw.line === 'string' && /^[A-Za-z0-9_.:@~#|?\/-]{1,800}$/.test(raw.line) ? { line: raw.line } : {};
  if (kind === 'face') return { name: raw.name, at: raw.at.map(r6), ...line };
  if (kind === 'vertex') return { kind, name: raw.name, at: raw.at.map(r6) };
  const faces = Array.isArray(raw.faces) && raw.faces.length === 2 && raw.faces.every((n) => typeof n === 'string' && NAME.test(n)) ? [...raw.faces].sort() : null;
  if (!faces || faces.join('|') !== raw.name) return null;
  const lines = Array.isArray(raw.lines) && raw.lines.length === 2 && raw.lines.every((x) => x === null || (typeof x === 'string' && x.length <= 800));
  return { kind, name: raw.name, faces, at: raw.at.map(r6), ...(lines ? { lines: [...raw.lines] } : {}) };
}

/** The kind a stored reference is (a face has no `kind`). */
export const kindOfRef = (ref) => (ref && ref.kind === 'edge' ? 'edge' : ref && ref.kind === 'vertex' ? 'vertex' : 'face');

/** Which record of tables(regen)[kind + 's'] a reference means now: the same name, nearest its `at`. → the record or null (gone). */
export function find(kind, tbl, ref) {
  const list = tbl[PLURAL[kind]] || [];
  let best = null, bd = Infinity, bs = 0;
  for (const r of list) {
    if (r.name !== ref.name) continue;
    const s = kind === 'face' ? lineScore(ref.line, r.line) : kind === 'edge' ? edgeScore(ref, r) : 1, d = dist(r.at, ref.at);
    if (s && (s > bs || (s === bs && d < bd))) { bs = s; bd = d; best = r; }
  }
  return best;
}

/** The record nearest a point, among those of a kind (for a click on a corner): → record or null beyond `within` mm. */
export function nearest(kind, tbl, p, within = Infinity) {
  let best = null, bd = within;
  for (const r of tbl[PLURAL[kind]] || []) { const d = dist(r.at, p); if (d <= bd) { bd = d; best = r; } }
  return best;
}

/** What an add-on's build() is told of one record: plain numbers and names (no indices into the app's tables). */
export function describe(kind, rec) {
  if (kind === 'face') return { type: rec.type, at: [...rec.at], area: rec.area, ...(rec.n ? { n: [...rec.n] } : {}), ...(rec.axis ? { axis: { o: [...rec.axis.o], d: [...rec.axis.d] } } : {}), ...(rec.r !== undefined ? { r: rec.r } : {}) };
  if (kind === 'edge') return { type: rec.type, at: [...rec.at], a: [...rec.a], b: [...rec.b], len: rec.len, faces: [...rec.faces], ...(rec.circ ? { circ: { c: [...rec.circ.c], n: [...rec.circ.n], r: rec.circ.r } } : {}) };
  return { at: [...rec.at], faces: [...rec.faces] };
}

/**
 * Resolve a list of references against a rebuild's tables, for feature `ownIndex` of a part (only earlier features' geometry counts:
 * a feature may not depend on what it or a later feature makes). → [{ ref, found, … describe() }] in the order given.
 */
export function resolveList(kind, list, tbl, part, ownIndex) {
  const idx = new Map(part.features.map((g, i) => [g.id, i]));
  return list.map((ref) => {
    const early = featuresOf(ref.name).every((id) => idx.has(id) && idx.get(id) < ownIndex);
    const rec = early ? find(kind, tbl, ref) : null;
    return rec ? { ref, found: true, ...describe(kind, rec) } : { ref, found: false, ...(early ? {} : { later: true }) };
  });
}
