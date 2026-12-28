/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1583 (Move face: Copy), used until their keys are in the language files. */
import { t, has, fill } from './i18n.js';

export const COPY_FACES_WORDS = {
  'moveface.copy.label': 'Copy',
  'moveface.copy.note': 'A second one of the picked hole, pocket or boss is turned about its center and moved. The original stays. Click its wall (and its floor if it has one). Designer is responsible for confirming values.',
  'moveface.copy.exact_note': 'The copy is built by the mesh kernel, so with Exact Solids on the body has facets from this step on.',
  'moveface.copy.field.x': 'Move X',
  'moveface.copy.field.y': 'Move Y',
  'moveface.copy.field.z': 'Move Z',
  'moveface.copy.field.angle': 'Turn (degrees)',
  'moveface.copy.field.axis': 'Turn about',
  'moveface.copy.axis.x': 'X axis',
  'moveface.copy.axis.y': 'Y axis',
  'moveface.copy.axis.z': 'Z axis',
  'moveface.copy.axis.face': 'Normal of the face it sits on',
  'moveface.copy.lift_note': 'The grey {axis} arrow points out of the face the shape sits on: pulling along it would lift the copy off the face. You can still type a value.',
  'moveface.copy.undo.copy': 'Change Copy',
  'moveface.copy.undo.move': 'Move the copy',
  'moveface.copy.undo.turn': 'Turn the copy',
  'moveface.copy.undo.axis': 'Change the copy turn axis',
  'moveface.copy.result': '{n} faces copied.',
  'moveface.copy.tree': 'copy',
  'moveface.copy.pick_start': '{name}: click a face of the hole, pocket or boss to copy. Click it again to drop it.',
  'moveface.copy.handle.x': 'Move X of the copy',
  'moveface.copy.handle.y': 'Move Y of the copy',
  'moveface.copy.handle.z': 'Move Z of the copy',
  'moveface.copy.handle.lift': '(points out of the face: type only)',
  'moveface.copy.handle.turn': 'Turn of the copy',
  'moveface.copy.dragging': 'Dragging the copy. Release to build it; Esc cancels.',
  'moveface.copy.done': '{name}: the copy is placed.',
  'moveface.copy.still': 'The copy is still on the original: pull an arrow or type where it goes.',
  'moveface.copy.err.none': 'Pick the faces of the hole, pocket or boss to copy.',
  'moveface.copy.err.refused': 'These faces cannot be copied: {why}',
  'moveface.copy.err.apart': 'The picked faces must be joined to each other.',
  'moveface.copy.err.distance': 'The Move X, Y and Z of a copy must be numbers.',
  'moveface.copy.err.angle': 'The turn of a copy must be a number from -3600 to 3600 degrees.',
  'moveface.copy.err.axis': 'The turn axis of a copy must be X, Y, Z or the normal of the face it sits on.',
  'moveface.copy.err.no_face': 'The picked shape does not sit on a flat face. Choose X, Y or Z to turn about.',
  'moveface.copy.err.overlap': 'The copy would lie over the original and the two would merge. Pull it farther. Nothing was changed.',
  'moveface.copy.err.off': 'The copy would be off the body. Nothing was changed.',
  'moveface.copy.err.partly': 'The copy would land only partly on the body. Nothing was changed.',
};

/** The string in the page's language, else the English above. */
export const copyWords = (key, vars = {}) => (has(key) ? t(key, vars) : fill(COPY_FACES_WORDS[key], vars));
