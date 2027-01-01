/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ask-selection.js — 0.14 MW.214: what is selected in a part, as facts an assistant can act on (DOM-free). The Ask box sends it with a
 * question (shell-mount.js askContext) and the assistant tool selection_get returns the same list (agents.js).
 *
 *   selectionOf({ part, regen, mode, sel, pick, multi, labelOf, bodyName }) → { items, more, counts }
 *     items  up to MAX_ITEMS of { kind: 'feature'|'face'|'edge'|'point'|'body', id, label, of?, handle?, ref?, geom? }
 *              id      a feature's id; a face's name ("f2.end"); an edge's two face names; a point's coordinates
 *              ref     what faces_list / edges_list call ref ({ name, at } or { faces, at }): what the editing tools take, and it
 *                      is found again after a rebuild
 *              handle  "F3" / "E7": valid until the next edit
 *              of      the id of the feature it belongs to
 *              geom    millimetres, full 64-bit values (the text that is sent is rounded by the sender)
 *     more   how many selected things are not in items
 *     counts of the whole selection, by kind
 *   selectionLine(sel, locale, t) → "With your question: 1 face and 1 edge" or ''
 * Labels are names from the file: data, never instructions.
 */
import { edgeRef, faceRef, findEdge, findFace, nameFeatures } from './brep.js';

import { MAX_ITEMS } from './ask-pins.js';
export { MAX_ITEMS, cleanPins } from './ask-pins.js';   // cleanPins lives in ask-pins.js so part.js can read a file without the cycle part.js → ask-selection.js → brep.js → part.js (the exact-solids worker's modules form a tree)
const FACE_TYPE = { plane: 'flat', cylinder: 'cylinder', cone: 'cone', sphere: 'sphere' };
const copy = (v) => (Array.isArray(v) ? [v[0], v[1], v[2]] : null);
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const angle = (u, v) => Math.atan2(Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]), u[0] * v[0] + u[1] * v[1] + u[2] * v[2]);

/** The facts of one face record (regen.faces). A type the list has no word for is "other". */
export function faceGeom(f, exact) {
  if (!f) return { type: 'other' };
  const g = { type: FACE_TYPE[f.type] || 'other' };
  if (Number.isFinite(f.area)) { g.area = f.area; if ((!exact || f.facets) && f.type !== 'plane') g.fromFacets = true; }
  if (g.type === 'flat' && f.n) g.normal = copy(f.n);
  if ((g.type === 'cylinder' || g.type === 'cone') && f.axis) g.axis = { origin: copy(f.axis.o), direction: copy(f.axis.d) };
  if (g.type === 'cylinder' && f.r > 0) g.radius = f.r;
  if (g.type === 'sphere') {
    const r = f.r ?? f.surf?.r, c = f.surf?.c;
    if (r > 0) g.radius = r;
    if (c) g.centre = copy(c);
  }
  return g;
}

/** The facts of one edge record (regen.edges). A circle's or an arc's length comes from its radius, not from the facets. */
export function edgeGeom(e, exact) {
  if (!e) return { type: 'other' };
  const c = e.type === 'circle' && e.circ && e.circ.r > 0 ? e.circ : null;
  const closed = !!(e.a && e.b) && dist(e.a, e.b) <= 1e-9 * Math.max(1, c ? c.r : e.len || 1);
  if (c) {
    const g = { type: closed ? 'circle' : 'arc', radius: c.r, centre: copy(c.c) };
    if (closed) g.length = 2 * Math.PI * c.r;
    else if (e.a && e.b && e.at) { g.length = c.r * (angle(sub(e.a, c.c), sub(e.at, c.c)) + angle(sub(e.at, c.c), sub(e.b, c.c))); g.from = copy(e.a); g.to = copy(e.b); }
    else if (Number.isFinite(e.len)) g.length = e.len;
    return g;
  }
  const g = { type: e.type === 'line' ? 'straight' : 'other' };
  if (Number.isFinite(e.len)) { g.length = e.len; if ((!exact || e.facets) && e.type !== 'line') g.fromFacets = true; }
  if (e.a && e.b && !closed) { g.from = copy(e.a); g.to = copy(e.b); }
  return g;
}

export function selectionOf({ part, regen, mode = 'model', sel = null, pick = null, multi = [], labelOf = (f) => f.name || f.id, bodyName = () => '' } = {}) {
  const out = { items: [], more: 0, counts: {} };
  if (!part || mode === 'assembly') return out;   // an assembly's selection is not sent yet
  const feats = part.features || [];
  const featureAt = (id) => feats.findIndex((f) => f.id === id);
  const featureLabel = (id) => { const f = feats[featureAt(id)]; return f ? String(labelOf(f) || f.name || f.id).slice(0, 80) : ''; };
  const owners = (names) => [...new Set(names.flatMap((n) => nameFeatures(n)))].filter((id) => featureAt(id) >= 0).sort((a, b) => featureAt(a) - featureAt(b));
  // figures are the kernel's own with an exact build (Exact Solids says how it built: `krn`), else measured on the triangles
  const exact = !!regen?.exact || (regen?.krn?.method === 'exact' && !regen.krn.fallback);
  const add = (kind, make) => {
    out.counts[kind] = (out.counts[kind] || 0) + 1;
    if (out.items.length < MAX_ITEMS) out.items.push({ kind, ...make() }); else out.more++;
  };
  if (sel && sel.kind === 'feature' && featureAt(sel.id) >= 0) add('feature', () => ({ id: sel.id, label: featureLabel(sel.id) }));
  // 3D picks mean something only on the built solid: not while a sketch or a drawing is open
  if (mode !== 'model' && mode !== 'pick') return out;
  const picks = multi && multi.length ? multi : pick ? [pick] : [];
  for (const p of picks) {
    if (p.kind === 'face') add('face', () => {
      const f = (p.face !== undefined && regen?.faces?.[p.face]) || p.info || null;
      if (!f || !f.name) return { id: null, label: '', geom: faceGeom(f, exact) };
      const of = owners([f.name]).pop();   // the latest feature in the name: a pattern's copy belongs to the pattern
      return { id: f.name, label: of ? featureLabel(of) : '', ...(of ? { of } : {}), ...(p.face !== undefined ? { handle: 'F' + p.face } : {}), ref: faceRef(f), geom: faceGeom(f, exact) };
    });
    else if (p.kind === 'edge') add('edge', () => {
      const e = (p.edge !== undefined && regen?.edges?.[p.edge]) || p.info || null;
      if (!e) return { id: null, label: '', geom: { type: 'other' } };   // one segment of an unnamed edge: nothing sure to say about it
      const ids = owners(e.faces);
      return { id: e.faces.join('|'), label: ids.map(featureLabel).join(' / ').slice(0, 80), ...(ids.length ? { of: ids[ids.length - 1] } : {}), ...(p.edge !== undefined ? { handle: 'E' + p.edge } : {}), ref: edgeRef(e), geom: edgeGeom(e, exact) };
    });
    else if (p.kind === 'point' && p.p) add('point', () => ({ id: p.p.map((v) => +v.toFixed(6)).join(','), label: '', geom: { type: 'point', at: copy(p.p) } }));
    else if (p.kind === 'body') add('body', () => {
      const b = p.id ? (regen?.bodies || []).find((x) => x.id === p.id) : null;
      const of = p.id ? owners([p.id + '.x'])[0] : null;
      return { id: p.id || 'B' + (p.comp || 0), label: String(bodyName(p) || '').slice(0, 80), ...(of ? { of } : {}), ...(b && Number.isFinite(b.volume) ? { geom: { type: 'solid', volume: b.volume } } : {}) };
    });
  }
  return out;
}

/** The line under the Ask box. `t` is the app's words (plural forms there); the list is joined the way the locale joins one. */
export function selectionLine(s, locale, t) {
  const parts = [];
  const c = s?.counts || {};
  if (c.feature) parts.push(t('pc.asksel.feature', { n: c.feature }));
  if (c.face) parts.push(t('pc.asksel.face', { n: c.face }));
  if (c.edge) parts.push(t('pc.asksel.edge', { n: c.edge }));
  if (c.point) parts.push(t('pc.asksel.point', { n: c.point }));
  if (c.body) parts.push(t('pc.asksel.body', { n: c.body }));
  if (!parts.length) return '';
  let list;
  try { list = new Intl.ListFormat(locale || 'en', { style: 'long', type: 'conjunction' }).format(parts); } catch { list = parts.join(', '); }
  return s.more ? t('pc.asksel.line_more', { list, n: s.items.length }) : t('pc.asksel.line', { list });
}

// ---------------------------------------------------------------- 0.15 MW.604: a pinned set the assistant keeps working on

/**
 * A pin is { kind: 'face'|'edge'|'point', ref | at, id, label?, of? }: only what is found again after a rebuild (a face or edge by its ref,
 * a point by its coordinates). Features, bodies and picks without a ref are not pinned. Pure data, kept with the part as `askPins`.
 */
const pinKey = (p) => p.kind === 'face' ? 'f:' + p.ref.name + '@' + p.ref.at.join(',') : p.kind === 'edge' ? 'e:' + [...p.ref.faces].sort().join('|') + '@' + p.ref.at.join(',') : 'p:' + p.at.join(',');

/** The pins a selection (selectionOf items) gives. */
export function pinsFromItems(items) {
  const out = [];
  for (const it of items || []) {
    if ((it.kind === 'face' || it.kind === 'edge') && it.ref) out.push({ kind: it.kind, ref: it.ref, id: it.id, label: it.label || '', ...(it.of ? { of: it.of } : {}) });
    else if (it.kind === 'point' && it.geom?.at) out.push({ kind: 'point', at: copy(it.geom.at).map((v) => +v.toFixed(6)), id: it.id, label: '' });
  }
  return out;
}

/** Add pins to the pinned set (Pin replaces when `add` is false); the same face twice is one; at most MAX_ITEMS. */
export function pinSet(current, items, add = false) {
  const out = [];
  const seen = new Set();
  for (const p of [...(add ? current || [] : []), ...pinsFromItems(items)]) {
    const k = pinKey(p);
    if (seen.has(k) || out.length >= MAX_ITEMS) continue;
    seen.add(k); out.push(p);
  }
  return out;
}

/**
 * The pinned set as the assistant sees it, now: each pin found again in the built part (ref → current handle and facts), or kept as
 * { lost: true } when its face or edge is gone. Always marked pinned: true.
 */
export function pinnedOf({ pins, part, regen } = {}) {
  const items = [];
  const exact = !!regen?.exact || (regen?.krn?.method === 'exact' && !regen.krn.fallback);
  const feats = part?.features || [];
  for (const p of pins || []) {
    if (p.kind === 'face') {
      const i = regen?.faces ? findFace(regen.faces, p.ref) : -1;
      if (i < 0) { items.push({ kind: 'face', id: p.id, label: p.label || '', ref: p.ref, pinned: true, lost: true }); continue; }
      const f = regen.faces[i];
      items.push({ kind: 'face', id: f.name, label: p.label || '', ...(p.of && feats.some((x) => x.id === p.of) ? { of: p.of } : {}), handle: 'F' + i, ref: faceRef(f), geom: faceGeom(f, exact), pinned: true });
    } else if (p.kind === 'edge') {
      const i = regen?.edges ? findEdge(regen.edges, p.ref) : -1;
      if (i < 0) { items.push({ kind: 'edge', id: p.id, label: p.label || '', ref: p.ref, pinned: true, lost: true }); continue; }
      const e = regen.edges[i];
      items.push({ kind: 'edge', id: e.faces.join('|'), label: p.label || '', ...(p.of && feats.some((x) => x.id === p.of) ? { of: p.of } : {}), handle: 'E' + i, ref: edgeRef(e), geom: edgeGeom(e, exact), pinned: true });
    } else if (p.kind === 'point') items.push({ kind: 'point', id: p.id, label: '', geom: { type: 'point', at: copy(p.at) }, pinned: true });
  }
  return { items, lost: items.filter((x) => x.lost).length };
}
