/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English of this row, until a translation run adds the keys (none of the lang/*.json files is written here). */
/**
 * moveface-words.js — 0.16 MW.1672: the words of Move face's curved faces and By X, Y, Z move. A key the language catalog has is
 * read from it; until then the English below is shown. Notes for the translator are beside each line.
 */
import { t } from './i18n.js';

export const WORDS = {
  'moveface.vec.dir': 'By X, Y, Z',   // a choice of the Direction list: the move is typed as three lengths
  'moveface.vec.field.x': 'By X',   // the length the faces move along the part's X axis (also Y, Z)
  'moveface.vec.field.y': 'By Y',
  'moveface.vec.field.z': 'By Z',
  'moveface.vec.faces': 'Faces',   // heading of the list of picked faces (they need not be flat)
  'moveface.vec.note_any': 'The picked faces move and the faces beside them follow. Straight out of each face needs flat faces; an axis, a straight edge and By X, Y, Z move faces of any kind. A whole hole, pocket or boss moved along the face it sits on keeps its shape.',   // note under the step's settings
  'moveface.vec.pick_faces': '{name}: click the faces to move (click again to drop one), then Done picking.',   // status line while picking; {name} is the step
  'moveface.vec.show': 'Show in the view',   // tooltip of a line of the neighbor list
  'moveface.vec.note': 'The picked faces move by these three lengths, along the part’s axes. A whole hole, pocket or boss moved along the face it sits on keeps its shape; otherwise the faces beside it follow.',
  'moveface.vec.waits': 'Type how far to move, or pull an arrow. The step waits until one of X, Y or Z is not zero.',
  'moveface.vec.switched': 'A curved face has no “straight out”, so Direction is now By X, Y, Z. Type how far, or pull an arrow.',
  'moveface.vec.beside': 'What the faces beside it did',   // heading of a short list of neighbour faces
  'moveface.vec.did.longer': '{face}: longer or shorter',   // {face} is a face name such as “Box1 side”
  'moveface.vec.did.leaned': '{face}: leaned',   // still one flat face, at a new slant
  'moveface.vec.did.bent': '{face}: bent (no longer one flat face)',
  'moveface.vec.did.same': '{face}: the same shape',   // unchanged, or moved along whole
  'moveface.vec.whole': 'Moved as a whole {n}-face shape: it was taken out and made again at the new place.',   // a hole, pocket or boss
  'moveface.vec.result': '{n} faces moved. Volume {vol} mm³ (was {vol0} mm³).',
  'moveface.vec.undo': 'Move the faces',   // name of an undo step
  'moveface.vec.handle.x': 'Move along X',   // tooltip of a drag arrow
  'moveface.vec.handle.y': 'Move along Y',
  'moveface.vec.handle.z': 'Move along Z',
  'moveface.vec.dragging': 'Dragging the faces. Release to build; Esc cancels.',
  'moveface.vec.err.curved_normal': '{face} is not flat, so it has no one “straight out”. Choose By X, Y, Z, the X, Y or Z axis, or a straight edge as the Direction.',
  'moveface.vec.err.off': 'The shape would be off the body. Nothing was changed.',
  'moveface.vec.err.partly': 'The shape would land only partly on the body. Nothing was changed.',
};

export function vecWords(key, vars = {}) {
  const got = t(key, vars);
  if (got !== key && WORDS[key] !== undefined) return got;
  return String(WORDS[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
}
