/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pattern-points.js — the Point pattern, 0.14 MW.540 (DOM-free): copies of the chosen features at the points of a sketch.
 *
 *   pointpattern { seeds:[featureId], sketch: featureId, centers: bool (Also circle centers), skip?: [n] }
 *
 *   The places are the sketch's loose points (and, with `centers`, the centers of its circles that are not construction), in the
 *   order of their ids (p2 before p10: by the number inside the id, which never changes when a point is moved), so the copy numbers
 *   stay the same across rebuilds and the skip list of MW.5 keeps pointing at the same copies. The first place is where the seed
 *   stands: copy n is the seed moved by the vector from the first place to place n + 1. Copy 1 is the first copy after the original
 *   and cannot be skipped. Only the sketch's own points count; no solver or face is read.
 *   A file with a Point pattern says version 55, so an older PartCraft refuses the part instead of dropping the feature.
 */
import { loosePoints } from './sketch.js';
import { activeSkips } from './pattern-skip.js';

export const usesPointPattern = (part) => part.features.some((f) => f.type === 'pointpattern');

const num = (id) => { const m = /(\d+)$/.exec(String(id)); return m ? +m[1] : 0; };

/** The places of sketch sk as [{ id, x, y }] in id order. */
export function patternPoints(sk, centers) {
  const out = loosePoints(sk).filter((p) => !p.construction).map((p) => ({ id: p.id, x: p.x, y: p.y }));
  if (centers) {
    const seen = new Set(out.map((p) => p.id));
    for (const e of sk.entities) {
      if (e.type !== 'circle' || e.construction || seen.has(e.c)) continue;
      const c = sk.entities.find((p) => p.id === e.c);
      if (c) { seen.add(c.id); out.push({ id: c.id, x: c.x, y: c.y }); }
    }
  }
  return out.sort((a, b) => num(a.id) - num(b.id) || String(a.id).localeCompare(String(b.id)));
}

/**
 * The moves of a Point pattern: { total, offsets, skip }. frame is the sketch's frame ({o, x, y, n} as V.toWorld takes), toWorld
 * the function that puts a sketch point into the model. offsets[i] is the vector from place 0 to place i.
 */
export function pointPlaces(f, sk, toWorld) {
  const pts = patternPoints(sk, f.centers === true);
  if (pts.length < 2) return { error: 'few', total: pts.length, offsets: [], skip: new Set() };
  const w = pts.map((p) => toWorld(p.x, p.y)), a = w[0];
  return { total: pts.length, ids: pts.map((p) => p.id), offsets: w.map((q) => [q[0] - a[0], q[1] - a[1], q[2] - a[2]]), skip: activeSkips({ ...f, count: pts.length }) };
}
