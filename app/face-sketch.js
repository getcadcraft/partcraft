/* SPDX-License-Identifier: Apache-2.0 */
/**
 * face-sketch.js — 0.16 MW.1017: from a face of the model to the sketch that made it (DOM-free). The face's name says which
 * feature made it (the leading id: f4.side:l2, f4.end~f7, f4.side:l2@f9#1 all come from f4); the sketches are the ones that
 * feature reads, in its own order: the profile, then a sweep's path and guide, or a loft's sections and rails.
 * A face with no name is never guessed from the body.
 */

/** → { feature (the part's feature, or null when the face cannot be traced), sketches: [sketch feature ids] }. */
export function sketchOfFace(part, faceInfo) {
  const id = /^(f\d+)\./.exec(typeof faceInfo?.name === 'string' ? faceInfo.name : '')?.[1];
  const feature = (id && part?.features?.find((f) => f.id === id)) || null;
  if (!feature) return { feature: null, sketches: [] };
  const lists = [feature.sections, feature.path, feature.guide, feature.rails, feature.segs];
  const read = [feature.sketch, ...lists.flatMap((l) => (Array.isArray(l) ? l.map((it) => it?.sketch) : []))];
  const isSketch = (x) => part.features.some((f) => f.id === x && f.type === 'sketch');
  return { feature, sketches: [...new Set(read)].filter((x) => typeof x === 'string' && isSketch(x)) };
}
