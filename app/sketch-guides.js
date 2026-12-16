/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-guides.js — level and plumb guides from points the pointer rested on (DOM-free).
 *
 * A point the pointer rests on for REST_MS, or touches, is remembered (up to MAX_GUIDES, the oldest goes first; a tool change
 * clears them). While something is being placed, a remembered point whose height (or side position) is within the snap
 * distance of the pointer pulls the pointer onto that level (or plumb) line, and the point then placed gets a Horizontal
 * (or Vertical) relation to it. A relation that would say something the sketch already says is left out.
 */
import * as S from './sketch.js';
import { analyze } from './solver.js';

export const REST_MS = 400, MAX_GUIDES = 4;
/** Tools that place no point of their own, or place copies: no guides. */
export const NO_GUIDE_TOOLS = new Set(['select', 'dimension', 'fillet', 'blend', 'trim', 'extend', 'offset', 'mirror', 'project', 'surfline', 'intersect', 'outline', 'swept',
  'freehand', 'paste', 'lpattern', 'cpattern', 'ppattern', 'block', 'text', 'svgfile']);

/** The list with `id` as the newest entry. */
export const remember = (list, id, max = MAX_GUIDES) => [...list.filter((x) => x !== id), id].slice(-max);

/**
 * Which remembered points the pointer is level or plumb with. refs: [{ id, xy: sketch position, at: screen position }];
 * (x, y): the pointer on screen; tol: screen px; p: the pointer in the sketch. The nearest of each kind wins.
 * → null, or { xy: p moved onto the guides, guide: [{ ref, type: 'horizontal' | 'vertical', from: [u, v] }] }
 */
export function hit(refs, [x, y], tol, p) {
  let h = null, v = null;
  for (const r of refs) {
    const dy = Math.abs(r.at[1] - y), dx = Math.abs(r.at[0] - x);
    if (dy <= tol && (!h || dy < h.d)) h = { r, d: dy };
    if (dx <= tol && (!v || dx < v.d)) v = { r, d: dx };
  }
  if (h && v && h.r === v.r) { if (h.d <= v.d) v = null; else h = null; }   // on the point itself: not both
  if (!h && !v) return null;
  const guide = [];
  if (h) guide.push({ ref: h.r.id, type: 'horizontal', from: [...h.r.xy] });
  if (v) guide.push({ ref: v.r.id, type: 'vertical', from: [...v.r.xy] });
  return { xy: [v ? v.r.xy[0] : p[0], h ? h.r.xy[1] : p[1]], guide };
}

const trouble = (sk) => { const a = analyze(sk); return { n: (a.redundant?.length || 0) + (a.conflicts?.length || 0), a }; };

/** Relate point `id` to the guides' points; one that over-defines is not kept. → the relations added. */
export function relate(sk, id, links) {
  const made = [];
  for (const { ref, type } of links) {
    if (ref === id || !(ref === S.ORIGIN || S.byId(sk, ref))) continue;
    const before = trouble(sk).n;
    let c;
    try { c = S.addConstraint(sk, type, [id, ref]); } catch { continue; }
    const after = trouble(sk);
    if (after.n > before || after.a.redundant?.includes(c.id)) S.removeConstraints(sk, [c.id]);
    else made.push(c);
  }
  return made;
}

/** After a tool ran: every point that is new (not in `before`) and lies where a guided click put it gets that click's relations.
 *  guided: [{ xy, links }]; the entries used are taken out of it. → the relations added. */
export function relateNew(sk, before, guided) {
  const made = [];
  for (const e of sk.entities.filter((q) => q.type === 'point' && !before.has(q.id))) {
    const i = guided.findIndex((g) => Math.hypot(g.xy[0] - e.x, g.xy[1] - e.y) < 1e-9);
    if (i < 0) continue;
    made.push(...relate(sk, e.id, guided.splice(i, 1)[0].links));
  }
  return made;
}
