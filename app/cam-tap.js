/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-tap.js — MW.1751: the thread a tapping operation cuts, read from the part's tapped Hole features (the page has the
 * features; the compute worker does not, so pitch and depth are stored in the operation). DOM-free.
 */
import { holeThread } from './design-features.js';

/** The tapped hole a face belongs to: hole faces are named `<featureId>.wall:<pointId>` (a copy may carry more before it). */
function holeOfFace(features, name) {
  const m = /([^./:|]+)\.wall(?::|$)/.exec(String(name || ''));
  return m ? features.find((f) => f.id === m[1] && f.type === 'hole' && f.kind === 'tapped') : null;
}
const inRange = (d, lo, hi) => (lo > 0 || hi > 0) && d >= (lo || 0) - 1e-3 && (!(hi > 0) || d <= hi + 1e-3);

/**
 * The thread of the holes a Drill operation takes: the picked faces, else (none picked) the tapped holes whose tap drill is in
 * the operation's diameter range or equals its diameter. → {pitch, depth (mm; 0 = as deep as the hole), size} | {mixed: true}
 * (the holes have different threads) | null (no tapped hole among them).
 */
export function threadOfOp(features = [], op) {
  const p = op.params || {}, faces = (op.geo && op.geo.faces) || [];
  let holes;
  if (faces.length) holes = faces.map((f) => holeOfFace(features, f.name));
  else holes = features.filter((f) => {
    if (f.type !== 'hole' || f.kind !== 'tapped' || f.suppressed) return false;
    const th = holeThread(f.size);
    return !!th && (inRange(th[2], p.diaMin, p.diaMax) || (p.diameter > 0 && Math.abs(th[2] - p.diameter) < 1e-3));
  });
  const found = holes.filter((f) => f && holeThread(f.size)).map((f) => ({ size: f.size, pitch: +holeThread(f.size)[1].toFixed(6), depth: typeof f.threadDepth === 'number' && f.threadDepth > 0 ? f.threadDepth : 0 }));
  if (!found.length) return null;
  if (found.some((x) => Math.abs(x.pitch - found[0].pitch) > 1e-6 || x.depth !== found[0].depth)) return { mixed: true };
  return found[0];
}
/** What a change of cycle or holes is compared by. */
export const threadKey = (op) => (op && op.type === 'drill' && op.params.cycle === 'tap' ? JSON.stringify([op.geo.faces.map((f) => f.name), op.params.diaMin || 0, op.params.diaMax || 0, op.params.diameter || 0]) : '');
