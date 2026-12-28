/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pattern-moved.js — move single copies of a pattern, 0.16 MW.1263 (DOM-free). All kernels place a moved copy through here.
 *
 *   lpattern / cpattern / pointpattern / pathpattern gain, written only when used:
 *     moved  { "<copy number>": [along, across, up] }   mm
 *   The copy numbers are those of the skip list (pattern-skip.js) and never change. A moved copy stands at its pattern place plus
 *   the offset, measured in the pattern's own directions at that copy, so a change of spacing keeps the offset.
 *     linear    along = the direction the copies run; up = the world axis most square to it (ties: Z), with a second direction
 *               square to both; across = up x along
 *     circular  along = round the circle (the tangent, the way the pattern turns); across = outward from the axis; up = the axis
 *     point     the sketch's own x, y and normal
 *     path      along = the path's direction at the copy; up and across as for linear
 *   A file with a moved copy gets its own version (part.js fileVersion), so an older PartCraft refuses it.
 */
import { t } from './i18n.js';
import * as V from './vec.js';
import { squareAxis } from './pattern-extent.js';

export const MOVE_MAX = 1e6;
export const NUMBER_MAX = 100000;
const PATTERNS = ['lpattern', 'cpattern', 'pointpattern', 'pathpattern'];
export const canMove = (f) => PATTERNS.includes(f.type);
export const hasMoved = (f) => !!f.moved && Object.keys(f.moved).length > 0;
export const usesPatternMoved = (part) => part.features.some((f) => canMove(f) && hasMoved(f));

const goodOffset = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= MOVE_MAX);
const goodNumber = (n) => Number.isInteger(n) && n >= 1 && n <= NUMBER_MAX;

/** The map as the file keeps it (numbers in order; a copy with no offset is left out), or null when there is nothing. */
export function cleanMoved(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const n of Object.keys(raw).map(Number).filter(goodNumber).sort((a, b) => a - b)) {
    const v = raw[n];
    if (goodOffset(v) && v.some((x) => x !== 0)) out[n] = [...v];
  }
  return Object.keys(out).length ? out : null;
}

/** part.js readPart: a damaged entry is refused in words, not dropped (the pattern would silently build something else). */
export function readMoved(f, g) {
  if (f.moved === undefined) return;
  const ok = f.moved && typeof f.moved === 'object' && !Array.isArray(f.moved) && Object.entries(f.moved).every(([k, v]) => goodNumber(Number(k)) && goodOffset(v));
  if (!ok) throw new Error(t('patternmove.err.file', { name: g.name }));
  const m = cleanMoved(f.moved);
  if (m) g.moved = m;
}

/** Put the offset of copy n on feature f (a draft or the feature itself); [0, 0, 0] or null resets it. */
export function setMoved(f, n, offset) {
  const m = { ...(f.moved || {}) };
  if (offset) m[n] = offset; else delete m[n];
  const c = cleanMoved(m);
  if (c) f.moved = c; else delete f.moved;
}

const signed = (v) => (Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) && [2, 1, 0].reduce((s, k) => (Math.abs(v[k]) > Math.abs(v[s]) + 1e-9 ? k : s), 2));

/** A frame { along, across, up } from the direction of travel and, when the pattern has one, a second direction. */
export function straightFrame(dir, dir2 = null) {
  const along = V.norm(dir);
  let up = dir2 ? V.cross(along, V.norm(dir2)) : null;
  if (up && V.len(up) > 1e-6) {
    up = V.norm(up);
    if (up[signed(up)] < 0) up = V.mul(up, -1);   // "up" looks to the positive side of its main world axis
  } else {
    const a = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[squareAxis(along)], q = V.dot(a, along);
    up = V.norm(V.sub(a, V.mul(along, q)));
  }
  return { along, across: V.cross(up, along), up };
}

/** A linear pattern: `pl` = patternPlaces' result, dir2 the second direction or null. */
export const linearFrames = (pl, dir2) => { const fr = straightFrame(pl.spacing < 0 ? V.mul(pl.dir, -1) : pl.dir, dir2); return () => fr; };

/** A circular pattern about the axis (o, d): `at(k)` the copy's matrix, `boxes()` the original's, reverse the pattern's box. */
export function circleFrames(o, d, at, boxes, reverse) {
  const up = V.norm(d);
  let ref = null;
  return (k) => {
    if (!ref) {
      const bs = boxes();
      ref = [0, 1, 2].map((c) => (Math.min(...bs.map((b) => b.min[c])) + Math.max(...bs.map((b) => b.max[c]))) / 2);
    }
    const M = at(k), rel = V.sub(V.applyMat(M, ref), o);
    let out = V.sub(rel, V.mul(up, V.dot(rel, up)));
    if (V.len(out) < 1e-6) {   // the original stands on the axis: outward is a fixed direction turned with the copy
      const u = straightFrame(up).up;
      out = V.sub(V.applyMat(M, V.add(o, u)), V.applyMat(M, o));
    }
    const across = V.norm(out);
    return { along: V.mul(V.cross(up, across), reverse ? -1 : 1), across, up };
  };
}

/** A Point pattern: the sketch's frame. */
export const sketchFrames = (frame) => { const fr = { along: V.norm(frame.x), across: V.norm(frame.y), up: V.norm(frame.n) }; return () => fr; };

/** at(k) → 4×4 with the copy's offset added; a pattern without moved copies gets `at` back unchanged. */
export function movedAt(f, at, frameAt) {
  if (!hasMoved(f)) return at;
  return (k) => {
    const M = at(k), m = f.moved[k];
    if (!m) return M;
    const fr = frameAt(k), out = Array.from(M);
    for (let c = 0; c < 3; c++) out[12 + c] += fr.along[c] * m[0] + fr.across[c] * m[1] + fr.up[c] * m[2];
    return out;
  };
}
