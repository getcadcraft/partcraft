/* SPDX-License-Identifier: Apache-2.0 */
/**
 * feature-links.js — what a step of the history needs, what uses it and what a change to it would reach, each link with its
 * reason (0.16 MW.1318; DOM-free). The links are part.js's (dependsOn, dependents): nothing is added or guessed here, only the
 * reason is named, by which field of the step holds the id.
 *
 *   linksOf(part, f)      → [{ id, why, refs }]   the steps f needs; the ids are exactly dependsOn(f)
 *   usedBy(part, id)      → [{ id, why, refs }]   the steps built on `id`, each with the reason it needs it
 *   refsOf(part, f)       → [{ kind, ref, ids, label }]   every face, edge, vertex and sketch item step f stores (MW.1573)
 *   nameRefs(part, regen, refs) → the same, a face the person named shown by that name first
 *   resolveRef(part, regen, r)  → index into regen.faces / regen.edges, the vertex record, true for a sketch item, or -1 / null / false (lost)
 * `refs` of a link are the stored references of the NEEDING step that point into the needed one, [{ kind, ref, label }]; the labels
 * come from the stored reference alone (no build), so linksOf stays cheap while the history is drawn.
 *   reach(part, ids)      → [id]            every step built on any of `ids`, directly or through others, in history order
 *   paramsOf(part, id)    → [{ name, why }] the parameters a step reads
 *   paramReaders(part, n) → [{ id, why }]   the steps that read parameter n
 *   paramSources(part, n) → [name]          the parameters n's own formula reads
 */
import { dependsOn, dependents, featureById } from './part.js';
import { namer, curveLabels } from './topo-names.js';
import { findFace, findEdge, refName, nameFeatures } from './brep.js';
import { givenNames, isDefaultName } from './step-face-names.js';
import * as TR from './topo-refs.js';
import { paramUses } from './params-uses.js';

/** The closed list of reasons, strongest first: a step held by two fields is listed once, under the first of these. */
export const REASONS = ['profile', 'plane', 'mirror', 'pattern', 'target', 'tool', 'pick', 'start', 'reference', 'other'];

const FIELD_REASON = {
  sections: 'profile', sketches: 'profile', profile: 'profile', a: 'profile', b: 'profile',
  seeds: 'pattern',
  target: 'target', body: 'target', bodies: 'target', sheet: 'target', sheets: 'target',
  tool: 'tool', tools: 'tool',
  edges: 'pick', faces: 'pick', corners: 'pick', full: 'pick', face: 'pick', edge: 'pick', edge2: 'pick', nutSlot: 'pick',
  startFace: 'start',
  dir: 'reference', axis: 'reference', upto: 'reference', upto2: 'reference', upTo: 'reference', vertex: 'reference', vertex2: 'reference', to: 'reference',
  bounds: 'reference', path: 'reference', guide: 'reference', rails: 'reference', points: 'reference', neutral: 'reference', pull: 'reference', binormal: 'reference', helix: 'reference',
};

/** The reason for what field `key` of step f holds, or null when no rule names it. */
function fieldReason(f, key) {
  if (key === 'sketch') return typeof f.sketch === 'string' ? 'profile' : 'reference';   // a sketch's own curves: projected edges, named spots
  if (key === 'plane' || key === 'planes') {
    if (f.type === 'mirror') return 'mirror';
    if (f.type === 'sketch') return 'plane';
    return f.type === 'split' || f.type === 'cells' || f.type === 'boundaryfill' ? 'tool' : 'reference';
  }
  return Object.hasOwn(FIELD_REASON, key) ? FIELD_REASON[key] : null;
}

/** Does a value inside a step name the step `id` (the id itself, a face name "f2.end" or a body id)? */
function holds(v, id, depth = 0) {
  if (typeof v === 'string') return v === id || (v.match(/f\d+/g) || []).includes(id);
  if (!v || typeof v !== 'object' || depth > 8) return false;
  return Object.values(v).some((x) => holds(x, id, depth + 1));
}

// ---------------------------------------------------------------- the faces and edges a step follows (MW.1573)

const FACE_NAME = /^f\d+\./;
const isFaceName = (n) => typeof n === 'string' && FACE_NAME.test(n);

/** Every reference stored in a step, found by its shape (an edge's two faces, a face's name, a plane on a face, a sketch's item). */
function collect(node, out, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 8) return;
  if (Array.isArray(node)) { for (const v of node) collect(v, out, depth + 1); return; }
  if (Array.isArray(node.faces) && node.faces.length === 2 && node.faces.every(isFaceName)) { out.push({ kind: 'edge', ref: node }); return; }
  if (node.kind === 'vertex' && typeof node.name === 'string' && node.name.split('|').every(isFaceName)) { out.push({ kind: 'vertex', ref: node }); return; }
  if (isFaceName(node.name)) { out.push({ kind: 'face', ref: node }); return; }
  if (node.kind === 'face' && typeof node.feature === 'string' && typeof node.face === 'string') { out.push({ kind: 'face', ref: { name: refName(node) } }); return; }
  if (typeof node.sketch === 'string' && typeof node.entity === 'string') out.push({ kind: 'sketch-item', ref: { sketch: node.sketch, entity: node.entity } });
  for (const v of Object.values(node)) if (v && typeof v === 'object') collect(v, out, depth + 1);
}

/** The words for one reference, from the stored names (and the feature and curve names of the part). */
function labelOf(part, say, kind, ref) {
  if (kind === 'edge') return ref.faces.map(say).sort().join(' | ');
  if (kind === 'vertex') return ref.name.split('|').map(say).join(' | ');
  if (kind === 'face') return say(ref.name);
  const sk = featureById(part, ref.sketch);
  return (sk?.name || ref.sketch) + '.' + (curveLabels(sk?.sketch).get(ref.entity) ?? ref.entity);
}

const namesIn = (kind, ref) => (kind === 'edge' ? ref.faces : kind === 'vertex' ? ref.name.split('|') : kind === 'face' ? [ref.name] : []);

export function refsOf(part, f, say = namer(part)) {
  const found = [], seen = new Set(), out = [];
  for (const [k, v] of Object.entries(f)) if (k !== 'id' && k !== 'name' && k !== 'type' && v && typeof v === 'object') collect(v, found);
  for (const { kind, ref } of found) {
    const key = kind + ':' + JSON.stringify([ref.faces ?? ref.name ?? [ref.sketch, ref.entity], ref.at ?? null]);
    if (seen.has(key)) continue;
    seen.add(key);
    const ids = kind === 'sketch-item' ? [ref.sketch] : [...new Set(namesIn(kind, ref).flatMap((n) => nameFeatures(n)))];
    out.push({ kind, ref, ids, label: labelOf(part, say, kind, ref) });
  }
  return out;
}

const into = (refs, id) => refs.filter((r) => r.ids.includes(id)).map(({ kind, ref, label }) => ({ kind, ref, label }));

export function linksOf(part, f) {
  const keys = Object.keys(f).filter((k) => k !== 'id' && k !== 'name' && k !== 'type');
  const refs = refsOf(part, f);
  return dependsOn(f).map((id) => {
    let best = REASONS.length - 1;
    for (const k of keys) {
      const why = fieldReason(f, k);
      if (why && REASONS.indexOf(why) < best && holds(f[k], id)) best = REASONS.indexOf(why);
    }
    return { id, why: REASONS[best], refs: into(refs, id) };
  });
}

export function usedBy(part, id) {
  return dependents(part, id).map((g) => {
    const l = linksOf(part, g).find((x) => x.id === id);
    return { id: g.id, why: l?.why || 'other', refs: l?.refs || [] };
  });
}

/** Where a reference is in a rebuild: a face or edge's index, a vertex record, true for a sketch item that is still drawn. */
export function resolveRef(part, regen, { kind, ref }) {
  if (kind === 'face') return findFace(regen?.faces || [], ref);
  if (kind === 'edge') return findEdge(regen?.edges || [], ref);
  if (kind === 'vertex') return ref.at ? TR.find('vertex', TR.tables(regen), ref) : null;
  return !!featureById(part, ref.sketch)?.sketch?.entities.some((e) => e.id === ref.entity);
}

/** The labels with the person's own face names first ("Lid (Extrude1.end)"): a selection set of one face, or a named point on it. */
export function nameRefs(part, regen, refs) {
  if (!regen?.faces?.length) return refs;
  const given = givenNames(part, regen, isDefaultName);
  if (!given.size) return refs;
  const say = namer(part);
  const one = (name, ref) => {
    let i = -1;
    if (ref) i = findFace(regen.faces, ref);
    else { const at = regen.faces.flatMap((x, k) => (x.name === name ? [k] : [])); if (at.length === 1) i = at[0]; }   // an edge says only the face's name
    return given.has(i) ? given.get(i) + ' (' + say(name) + ')' : say(name);
  };
  return refs.map((r) => (r.kind === 'face' ? { ...r, label: one(r.ref.name, r.ref) }
    : r.kind === 'edge' ? { ...r, label: r.ref.faces.map((n) => one(n)).sort().join(' | ') } : r));
}

export function reach(part, ids) {
  const from = new Set([ids].flat()), seen = new Set(), stack = [...from];
  while (stack.length) {
    for (const g of dependents(part, stack.pop())) if (!seen.has(g.id)) { seen.add(g.id); stack.push(g.id); }
  }
  return part.features.filter((f) => seen.has(f.id) && !from.has(f.id)).map((f) => f.id);
}

// ---------------------------------------------------------------- parameters

/** Every place one parameter is read by a step → [{ feature, why }] */
function readsOf(part, u) {
  const out = [];
  for (const x of u.direct) if (x.feature) out.push({ feature: x.feature, why: x.kind === 'dimension' ? 'dimension' : 'value' });
  for (const x of u.when) out.push({ feature: x.feature, why: 'when' });
  for (const x of u.values) out.push({ feature: x.feature, why: 'value' });
  for (const w of part.params?.wlinks || []) {
    if (!u.texts.includes(w.target)) continue;
    const feature = String(w.target).split('.')[0];
    out.push({ feature, why: 'text' });
  }
  return out;
}
const WHY_ORDER = ['dimension', 'value', 'text', 'when', 'through'];
const stronger = (a, b) => (WHY_ORDER.indexOf(a) <= WHY_ORDER.indexOf(b) ? a : b);

/** The parameters step `id` reads itself (not the ones behind their formulas: paramSources gives those). */
export function paramsOf(part, id) {
  const out = [];
  for (const [name, u] of paramUses(part)) {
    const why = readsOf(part, u).filter((r) => r.feature === id).map((r) => r.why).reduce((a, b) => (a ? stronger(a, b) : b), null);
    if (why) out.push({ name, why });
  }
  return out;
}

/** The steps that read parameter `name`, itself or through another parameter, in history order. */
export function paramReaders(part, name) {
  const u = paramUses(part).get(name);
  if (!u) return [];
  const got = new Map();
  const add = (id, why) => got.set(id, got.has(id) ? stronger(got.get(id), why) : why);
  for (const r of readsOf(part, u)) add(r.feature, r.why);
  for (const x of u.via) if (x.feature) add(x.feature, 'through');
  return part.features.filter((f) => got.has(f.id) && featureById(part, f.id)).map((f) => ({ id: f.id, why: got.get(f.id) }));
}

export function paramSources(part, name) {
  return [...paramUses(part)].filter(([n, u]) => n !== name && u.vars.includes(name)).map(([n]) => n);
}
