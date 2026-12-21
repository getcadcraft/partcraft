/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-hide.js — hide one sketch, or the sketches and bodies of a history folder (0.16 MW.1132). DOM-free.
 *   a sketch feature keeps `hidden: true`; no key = shown (the way a body keeps `hidden` in part.bodyInfo).
 *   Display only: the build, exports, mass and drawings do not change. A sketch that is open for editing is always drawn.
 * File: `hidden` is an extra key on the sketch feature. The released reader builds the feature from the keys it knows and
 * ignores this one, so no file version is raised: an older PartCraft shows the sketch (and a later save there drops the flag).
 */
import { bodyFeatures } from './bodies.js';

export const hiddenSketchIds = (features) => features.filter((f) => f.type === 'sketch' && f.hidden === true).map((f) => f.id);
/** Hide (on) or show the sketches `ids` in place → how many changed. */
export function setSketchesHidden(features, ids, on) {
  const want = new Set(ids);
  let n = 0;
  for (const f of features) {
    if (f.type !== 'sketch' || !want.has(f.id) || (f.hidden === true) === !!on) continue;
    n++;
    if (on) f.hidden = true; else delete f.hidden;
  }
  return n;
}
/** The bodies of a folder: those made only of the folder's steps. `bodyIds` = the ids of the bodies built now. */
export function folderBodies(memberIds, bodyIds) {
  const m = new Set(memberIds);
  return bodyIds.filter((id) => { const fs = bodyFeatures(id); return fs.length > 0 && fs.every((x) => m.has(x)); });
}
/** Is everything in the folder hidden? (There must be something to hide.) */
export function folderHidden(part, memberIds, bodyIds) {
  const sk = memberIds.filter((id) => part.features.find((f) => f.id === id)?.type === 'sketch');
  const bs = folderBodies(memberIds, bodyIds);
  if (!sk.length && !bs.length) return false;
  return sk.every((id) => part.features.find((f) => f.id === id).hidden === true) && bs.every((id) => part.bodyInfo?.[id]?.hidden === true);
}
