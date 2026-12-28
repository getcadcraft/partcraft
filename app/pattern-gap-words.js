/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pattern-gap-words.js — the words of a linear pattern whose spacing is the gap between the copies (0.16 MW.1575, DOM-free).
 * A key in the language files wins; until a translation run has added it, the English here is shown. The comment beside each
 * line is the translator note.
 */
import { t, has, fill } from './i18n.js';

export const GAP_EN = {
  'pattern.gapform.box': 'Spacing is the gap between the copies',   // checkbox in the Linear pattern panel
  'pattern.gapform.spacing': 'Gap (mm)',   // label of the first direction's typed value while the box is on
  'pattern.gapform.spacing2': 'Second gap (mm)',   // the second direction's
  'pattern.gapform.layer': 'Layer gap (mm)',   // between layers
  'pattern.gapform.readout': 'piece {piece} mm, step {step} mm',   // under a gap box: size of one copy, distance from copy to copy
  'pattern.gapform.readout_worked': 'gap {gap} mm: piece {piece} mm, step {step} mm',   // when the gap is worked out (length, face, point)
  'pattern.gapform.err.size': 'The size of what is repeated could not be worked out along this direction, so the gap cannot be used. Untick "Spacing is the gap between the copies".',
  'pattern.gapform.err.length': 'The copies would overlap: {len} mm from outer face to outer face is too short for copies that need {size} mm side by side.',
  'pattern.gapform.err.negative': 'A gap cannot be negative: the copies would overlap. To turn the row, reverse the direction.',
  'pattern.gapform.err.script': 'part.pattern: gap goes with count and dir (and gap2 with count2 and dir2); do not give spacing or step with it.',
};

export const gt = (key, vars = {}) => (has(key) ? t(key, vars) : fill(GAP_EN[key] ?? key, vars));
