/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1712 (size refusals and the largest size that fits), used until their keys are in the language files. */
import { t, has, fill } from './i18n.js';

export const FIT_WORDS = {
  'kernel.mesh.chamfer_too_big': 'A {size} mm chamfer does not fit here: the face beside the edge is only {room} mm wide. The largest distance that works is {max} mm.',
  'kernel.mesh.chamfer_too_big_two': 'A {size} mm chamfer on both edges does not fit: the face between them is only {room} mm wide. The largest distance that works is {max} mm.',
  'kernel.mesh.chamfer_old': 'This chamfer is larger than its face: built as before. Edit the size to correct it.',
  'kernel.mesh.fillet_old': 'This round is larger than its face: built as before. Edit the size to correct it.',
  'fit.button': 'Use the largest that fits',
  'fit.button_param': 'Set parameter {name} to {value}',
  'fit.searching': 'Looking for the largest size that fits…',
  'fit.stop': 'Stop',
  'fit.done': 'Largest that fits: {value}',
  'fit.done_param': 'Largest that fits: {value}. Parameter {name} was set.',
  'fit.none': 'No size fits here: check the picked edges.',
  'fit.stopped': 'Search stopped. Nothing was changed.',
  'fit.equation': 'Largest that fits: {value}. An equation sets this size, so it was not changed.',
  'fit.failed': 'The search did not finish: {error}',
  'fit.undo': 'Largest size that fits',
  'fit.walls_note': 'Only the wall thickness is changed. Faces with a wall of their own keep it.',
};

/** The string in the page's language, else the English above. */
export const fitWords = (key, vars = {}) => (has(key) ? t(key, vars) : fill(FIT_WORDS[key], vars));
