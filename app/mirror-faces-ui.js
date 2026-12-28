/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mirror-faces-ui.js — 0.16 MW.1582: the see-through preview of a Mirror of picked faces while its faces are being picked, and the
 * "which field is waiting for a click" flag of its mirror plane. The preview is the part up to the step, built once more with the
 * step marked `preview` (kernel.js mirror() then hands back the mirrored shape and changes nothing). The part itself is not touched.
 */
import { regenerate, faceRefAt } from './kernel.js';
import { refForName } from './brep.js';
import { hasFaces } from './pattern-faces-file.js';
import * as P from './part.js';

/** The id of the Mirror whose plane the next click in the view sets; null = clicks pick faces. */
export const MIRRORPICK = { id: null };

let last = { sig: null, id: null, out: null, shown: false };

/** What the preview said for this step: { parts, refused } or null. */
export const mirrorPreviewOf = (id) => (last.shown && last.id === id ? last.out : null);

/** Call before the panel is drawn: shows, updates or takes away the preview. Never takes away another tool's preview. */
export function syncMirrorPreview(ST) {
  const f = ST.mode === 'pick' && ST.editing ? P.featureById(ST.part, ST.editing) : null;
  if (!f || f.type !== 'mirror' || !hasFaces(f) || !f.faces.length || !ST.M) {
    if (last.shown) { ST.view?.setCombinePreview?.(null); last = { sig: null, id: null, out: null, shown: false }; }
    return;
  }
  const at = P.indexOf(ST.part, f.id);
  const sig = JSON.stringify(f) + '#' + ST.part.features.slice(0, at).map((g) => g.id).join();
  if (last.shown && last.sig === sig && last.part === ST.part && last.regen === ST.regen) return;
  let out = { parts: [], refused: '' };
  try {
    const part = { ...ST.part, features: [...ST.part.features.slice(0, at), { ...f, preview: true, suppressed: false }] };
    delete part.rollback;
    const res = regenerate(part, ST.M, { checkpoints: 'read' }).results.get(f.id);
    out = res?.preview || { parts: [], refused: res?.message || '' };
  } catch (e) { out = { parts: [], refused: e?.message || String(e) }; }
  last = { sig, part: ST.part, regen: ST.regen, id: f.id, out, shown: true };
  ST.view?.setCombinePreview?.(out.parts);
}

/** The plane a click in the view means: a base plane, a reference plane or a flat face. null = not a plane. */
export function mirrorPlaneOfHit(ST, h, isFlat, named) {
  if (h?.kind === 'plane') return { kind: 'base', name: h.name };
  if (h?.kind === 'ref') return P.featureById(ST.part, h.id)?.type === 'plane' ? { kind: 'ref', feature: h.id } : null;
  if (h?.kind !== 'face' || !isFlat(h)) return null;
  const f = named && h.face !== undefined ? ST.regen.faces[h.face] : null;
  if (!f) return h.feature ? faceRefAt(ST.regen, h.feature, h.normal, h.point) : { kind: 'fixed', o: h.point, n: h.normal };
  const ref = f.name ? refForName(f.name) : null;
  // a face only its body's own name knows is kept as a fixed plane where it is now, unless it is an opened solid's flat face
  if (ref && (ref.face !== 'named' || /^f\d+\.flat:\d+$/.test(ref.name))) return ref;
  return { kind: 'fixed', o: f.o.map((v) => +v.toFixed(9)), n: f.n.map((v) => +v.toFixed(12)) };
}
