/* SPDX-License-Identifier: Apache-2.0 */
/**
 * keep-place.js — 0.15 MW.468: the state of a "Keep placing" run (Printed hardware of every kind, and Hole), DOM-free.
 * A run holds the NEXT piece as a draft feature that is not in the part: the Properties panel edits it, and each click adds
 * an ordinary feature with a copy of its numbers. Pieces already placed are never touched again, and nothing about the run
 * is saved in the file.
 *
 *   newRun(part, tool, from) → run        tool 'hardware' | 'hole'; from: { kind } or a feature to copy the sizes of
 *   editDraft(run, fn)                    change the next piece
 *   placeSpot(part, run, spot) → f        add the piece at a spot { plane, frame, point, normal } (hardware: one feature;
 *                                         hole: a sketch with one point on the face, then a Hole). The caller makes it one
 *                                         undo step. → the feature
 *   placedCount(part, run) → n            how many of the run's pieces are in the part (Undo takes one away, Redo brings it back)
 */
import * as P from './part.js';
import * as S from './sketch.js';
import * as FA from './face-actions.js';
import * as V from './vec.js';

/** The draft's id: no feature in a part can have it (their ids are "f" and a number). */
export const KEEP_ID = 'keep-next';
/** What belongs to where a piece stands (or what it is called), not to its sizes. */
const SPOT_KEYS = ['id', 'name', 'plane', 'at', 'wallAt', 'wallDir', 'sketch', 'suppressed', 'buildWhen'];
const clone = (x) => JSON.parse(JSON.stringify(x));
const sizesOf = (f) => Object.fromEntries(Object.entries(clone(f)).filter(([k]) => !SPOT_KEYS.includes(k)));

export function newRun(part, tool, from = {}) {
  let draft;
  if (from.id) draft = clone(from);
  else {
    const scratch = { ...part, features: [], rollback: null };   // a new feature's defaults, without adding one to the part
    draft = P.addFeature(scratch, tool, tool === 'hole' ? { sketch: null, through: true } : { kind: from.kind });
  }
  draft = { ...draft, id: KEEP_ID };
  if (tool === 'hole') draft.sketch = null;
  // both strips of a cleat on a face would fuse the wall strip to the part (as when the tool is used on a picked face)
  if (!from.id && draft.kind === 'cleat') Object.assign(draft, { side: 'part', op: 'add' });
  return { tool, draft, ids: [] };
}

export function editDraft(run, fn) { fn(run.draft); }

/** The added feature gets exactly the draft's numbers: what addFeature filled in and the draft lacks is taken out again. */
function carry(f, draft, keep) {
  const sizes = sizesOf(draft);
  for (const k of Object.keys(f)) if (!(k in sizes) && !keep.includes(k)) delete f[k];
  Object.assign(f, sizes);
}

export function placeSpot(part, run, spot) {
  const { draft, tool } = run;
  let f;
  if (tool === 'hole') {
    const sk = S.newSketch();
    FA.pointAt(sk, spot.frame, spot.point);
    const s = P.addFeature(part, 'sketch', { plane: spot.plane, sketch: sk });
    f = P.addFeature(part, 'hole', { ...sizesOf(draft), sketch: s.id });
    carry(f, draft, ['id', 'name', 'type', 'sketch']);
  } else {
    const where = draft.kind === 'seatpad'
      ? { wallAt: spot.point.map((x) => +x.toFixed(4)), wallDir: V.norm(spot.normal).map((x) => +x.toFixed(6)) }
      : { plane: clone(spot.plane), at: V.toPlane(spot.frame, spot.point).map((x) => +x.toFixed(3) || 0) };
    f = P.addFeature(part, 'hardware', { ...sizesOf(draft), ...where });
    // a seating pad finds its wall by the ray; its plane and point keep the feature's own starting values
    carry(f, draft, ['id', 'name', 'type', 'wallAt', 'wallDir', 'plane', 'at']);
  }
  run.ids = [...run.ids.filter((id) => id !== f.id), f.id];   // after an Undo the next piece is given the undone one's id
  return f;
}

export const placedCount = (part, run) => run.ids.filter((id) => part.features.some((f) => f.id === id)).length;
