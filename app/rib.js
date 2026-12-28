/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rib.js — the Rib feature's data (DOM-free; 0.4 P20). brep-rib.js builds it with OpenCascade.
 *
 *   rib { sketch, t, side: 'mid' | 'front' | 'back', flip }
 *     An open chain of lines, arcs, splines and elliptical arcs in a sketch (one piece, or several end to end) is the rib's
 *     free edge (0.14 MW.384: arcs; 0.15 MW.714: splines and ellipses, Exact Solids only). The rib fills the sketch
 *     plane from that edge to the body, on the side toward the body's centre of mass (flip: the other side; the same whichever
 *     end was drawn first), `t` thick across the plane: centred on it
 *     (mid) or all on the side of the plane's normal (front) or against it (back). The chain is carried on past both ends along
 *     its end tangents until it meets the body, so it may stop short of the walls. A side where the edge never meets the body is refused.
 *   join (0.16, optional; written only when given): false keeps each wall as a body of its own, still fitted to the part
 *     (bodies.js: the same name and meaning as Web's). In a part of several bodies the wall is fitted against all of them.
 *   draft (0.16, optional; degrees, 0 < a <= 30), draftAt ('edge' default | 'root'): both faces lean by `a` away from the rib's
 *     middle surface, so it thickens from its free edge (s = 0: the chain's point farthest against the fill direction) toward
 *     the body: t + 2 s tan a when t is at the edge; t at the rib's deepest point when t is at the root. Exact Solids.
 */
import { registerParamField } from './params-part.js';
import { t, has, fill } from './i18n.js';

// MW.1602: English until the keys are in lang/en.json
export const RIB_KEPT_WORDS = {
  'rib.ui.join': 'Join to the body',
  'rib.err.join_many': 'This wall meets more than one body. Switch off Join to the body to keep it as a body of its own, or draw it so that it meets one body only.',
};
export const ribWords = (key, vars = {}) => (has(key) ? t(key, vars) : fill(RIB_KEPT_WORDS[key], vars));

// the type's name for people, read when shown (a getter: never translated at import)
export const RIB_LABELS = { get rib() { return t('model.feature.rib'); } };
export const RIB_BASE = { rib: 'Rib' };
export const RIB_EXACT_ONLY = ['rib'];
export const RIB_SIDES = ['mid', 'front', 'back'];
export const RIB_DEFAULTS = { rib: () => ({ sketch: null, t: 3, side: 'mid', flip: false }) };

export const RIB_DRAFT_MAX = 30;
export const RIB_DRAFT_AT = ['edge', 'root'];

/**
 * The thickness at the free edge (s = 0) of a drafted rib whose piece without draft lies between s = sMin and sMax along the
 * fill direction. → { te }, or { max }: the largest angle (degrees) at which no point of the rib has zero thickness.
 */
export function ribEdgeThickness(f, sMin, sMax) {
  const tan = Math.tan(f.draft * Math.PI / 180), back = Math.max(0, -sMin), root = f.draftAt === 'root', least = 1e-4;
  const te = root ? f.t - 2 * sMax * tan : f.t, span = back + (root ? sMax : 0);
  if (te - 2 * back * tan > least) return { te, back };
  return { max: Math.floor(Math.atan((f.t - least) / (2 * span)) * 180 / Math.PI * 100) / 100 };
}
/**
 * The wedge's cross-section [s, w] (w across the sketch plane from the rib's middle surface), counter-clockwise: te + 2 s tan a
 * thick from a hair behind `back` up to s = cap, then as thick as at cap out to `far` (the body ends before cap).
 */
export function ribWedge(f, { te, back }, cap, far) {
  const tan = Math.tan(f.draft * Math.PI / 180), m = back + Math.min(0.25 * f.t, 0.5 * (te / 2 - back * tan) / tan);   // well behind the chain: no sliver
  const h = (s) => te / 2 + s * tan;
  return { poly: [[-m, -h(-m)], [cap, -h(cap)], [far, -h(cap)], [far, h(cap)], [cap, h(cap)], [-m, h(-m)]], half: h(cap) };
}

registerParamField('rib', 't', { get label() { return t('rib.param.t'); }, kind: 'length', min: 1e-4, max: 1e5 });

/** Fill g from the untrusted feature f; c = part.js's reader context. → true for a rib. */
export function readRib(f, g, c) {
  if (f.type !== 'rib') return false;
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };   // key: "{name}: … is bad."
  need(c.ids.has(f.sketch) && c.types.get(f.sketch) === 'sketch', 'model.file.bad.its_sketch');
  need(typeof f.t === 'number' && Number.isFinite(f.t) && f.t >= 1e-4 && f.t <= 1e5, 'model.file.bad.its_thickness');
  need(RIB_SIDES.includes(f.side), 'model.file.bad.its_side');
  Object.assign(g, { sketch: f.sketch, t: f.t, side: f.side, flip: f.flip === true });
  if (f.join !== undefined) g.join = f.join !== false;   // MW.1602
  if (f.draft !== undefined) {
    need(typeof f.draft === 'number' && Number.isFinite(f.draft) && f.draft > 0 && f.draft <= RIB_DRAFT_MAX, 'model.file.bad.its_draft');
    need(f.draftAt === undefined || RIB_DRAFT_AT.includes(f.draftAt), 'model.file.bad.its_draft');
    g.draft = f.draft;
    if (f.draftAt !== undefined) g.draftAt = f.draftAt;
  }
  return true;
}
export const usesRib = (part) => part.features.some((f) => f.type === 'rib');
/** 0.16: a drafted rib (an older PartCraft would drop the draft and build it at one thickness). */
export const usesRibDraft = (part) => part.features.some((f) => f.type === 'rib' && f.draft > 0);
/** 0.16 MW.1602: a rib kept as a body of its own (an older PartCraft would join it without a word). */
export const usesRibKept = (part) => part.features.some((f) => f.type === 'rib' && f.join === false);
