/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-text-pick.js — MW.1620: which curves a click, or a Shift+click, puts under a sketch text (DOM-free). Kept apart from
 * sketch-text-path.js so the solver does not load the sketch tools.
 */
import { chainOf } from './sketch-tools.js';
import { MAX_PATH_CURVES } from './sketch-text.js';
import { curveSampler, orientChain } from './sketch-text-path.js';

/** The ids of a picked chain in the order the text runs: an open one is read from left to right (upward when upright), so its first
 *  curve is where the text starts. */
function inReadingOrder(sk, ids) {
  if (ids.length < 2) return ids;
  const c = curveSampler(sk, ids);
  return c && !c.closed && c.dir === -1 ? ids.slice().reverse() : ids;
}

/** A click on a curve while picking a path: the whole joined chain it belongs to (the curve alone when it stands alone). */
export function pathFromClick(sk, id) {
  let ids = [id];
  try { ids = chainOf(sk, id).items.map((i) => i.id); } catch { /* not a curve that chains */ }
  if (ids.length > 1 && (ids.length > MAX_PATH_CURVES || !orientChain(sk, ids))) ids = [id];
  return inReadingOrder(sk, ids);
}

/** Shift+click: `id` added at an end of the path `ids`, or taken off when it is the curve at an end. null = it cannot be either. */
export function pathWithCurve(sk, ids, id) {
  if (!ids.length) return [id];
  const at = ids.indexOf(id);
  if (at >= 0) {
    if (ids.length === 1) return null;
    const closed = orientChain(sk, ids)?.closed;
    if (closed) return inReadingOrder(sk, [...ids.slice(at + 1), ...ids.slice(0, at)]);
    return at === 0 ? ids.slice(1) : at === ids.length - 1 ? ids.slice(0, -1) : null;
  }
  if (ids.length >= MAX_PATH_CURVES) return null;
  if (orientChain(sk, [...ids, id])) return inReadingOrder(sk, [...ids, id]);
  if (orientChain(sk, [id, ...ids])) return inReadingOrder(sk, [id, ...ids]);
  return null;
}
