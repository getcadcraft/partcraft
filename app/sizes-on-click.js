/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sizes-on-click.js (0.16 MW.1069): "Show sizes on click". With the setting on, a click on a face or an edge shows the sizes of the
 * feature that made it (its arrows, handles-ui.js) and the dimensions of that feature's sketch, as labels standing on the sketch
 * plane. This file is the DOM-free part, tested by Node (tools/partcraft-test/test-sizes-on-click.mjs): which feature made a face
 * or an edge, which sketch it stands on, and where each dimension's label goes in the model. The boxes are sizes-on-click-ui.js.
 */
import { nameFeatures } from './part.js';
import { CONSTRAINTS } from './sketch.js';
import { toWorld } from './vec.js';

const byId = (part, id) => (part?.features || []).find((f) => f.id === id) || null;

/** The feature that made the face: the one the mesh hit carries, else the first id of the face's name (f3.side:0 → f3). */
export function makerOfFace(part, regen, hit) {
  if (!hit) return null;
  const rec = hit.face !== undefined ? regen?.faces?.[hit.face] : null;
  const id = (hit.feature && byId(part, hit.feature) ? hit.feature : null) || nameFeatures(rec?.name || hit.name)[0];
  return id && byId(part, id) ? id : null;
}

/** The feature of an edge: the one both of its faces come from, else the later of the two in the history. */
export function makerOfEdge(part, regen, edge) {
  const rec = typeof edge === 'number' ? regen?.edges?.[edge] : edge;
  const ids = (rec?.faces || []).map((n) => nameFeatures(n)[0]).filter((id) => id && byId(part, id));
  if (!ids.length) return null;
  const at = (id) => part.features.findIndex((f) => f.id === id);
  return ids.reduce((a, b) => (at(b) > at(a) ? b : a));
}

/** The sketch a feature's sizes come from: the feature itself when it is a sketch, else the sketch it consumes. */
export function sketchOf(part, f) {
  if (!f) return null;
  if (f.type === 'sketch') return f;
  const sf = typeof f.sketch === 'string' ? byId(part, f.sketch) : null;
  return sf?.type === 'sketch' ? sf : null;
}

/** 0.16 MW.1154: a click on a drawn sketch line (a hit { kind: 'sketchline', sketch } or the id itself) → the sketch's feature id, or null:
 *  not a sketch, not pickable (nopick), or not ok in the rebuild. */
export function sketchHitMaker(part, regen, hit) {
  const id = typeof hit === 'string' ? hit : hit?.kind === 'sketchline' ? hit.sketch : null;
  const f = id ? byId(part, id) : null;
  if (!f || f.type !== 'sketch' || f.nopick === true) return null;
  return regen?.results?.get(f.id)?.status === 'ok' ? f.id : null;
}

/**
 * The labels of one sketch: one per dimension, at the place the sketch editor draws it, carried to the model by the sketch's plane
 * frame. geometry(sk, c) is sketchview.js dimGeometry (injected so a test needs no view); a reference (driven) dimension is
 * marked: it is drawn in brackets and does not open. → [{ id, type, value, driven, text, uv, pos }]
 */
export function dimLabels(sk, frame, geometry) {
  const out = [];
  if (!sk || !frame) return out;
  for (const c of sk.constraints || []) {
    if (!CONSTRAINTS[c.type]?.dim) continue;
    let g = null;
    try { g = geometry(sk, c); } catch { g = null; }
    if (!g?.at || !Number.isFinite(g.at[0]) || !Number.isFinite(g.at[1])) continue;
    out.push({ id: c.id, type: c.type, value: c.value, driven: !!c.driven, text: g.text, uv: g.at, pos: toWorld(frame, g.at[0], g.at[1]) });
  }
  return out;
}

/** What the panel refuses, said in the panel's words keys (null = fine): the same rules as sketchDimsBlock. */
export function dimRefusal(c, v) {
  if ((c.type === 'radius' || c.type === 'diameter' || c.type === 'arclength') && v <= 0) return c.type === 'arclength' ? 'model.sketch.arclength_zero' : 'app.dims.radius_positive';
  if (c.type === 'angle' && v > 180) return 'app.dims.angle_range';
  if (c.side && !(v > 0)) return 'model.sketch.edge_zero';
  return null;
}
