/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1623 (chamfer corner choice), used until their keys are in the language files. */
import { t, has, fill } from './i18n.js';

export const CORNER_MEET_WORDS = {
  'ui.cornercut.label': 'Corner',
  'ui.cornercut.miter': 'Mitred',
  'ui.cornercut.flat': 'Flat',
  'app.cornercut.undo': 'Corner shape',
  'script.ts.err.part_corner': 'part.{call}: corner must be \'flat\' or \'mitred\'',
  'xch.swm.note.chamfer_corner_cut': '{name}: the Mitred or Flat choice where chamfered edges meet is SolidWorks\' own; check the corner.',
  'model.cornercut.curved': 'A flat corner needs straight edges between flat faces. The corner at {at} has a curved one.',
  'model.cornercut.mixed': 'A flat corner is not made where inside and outside edges meet: the corner at {at}. Nothing of this chamfer was built.',
  'model.cornercut.room': 'The flat face at the corner at {at} does not fit on its edges. Use a smaller distance.',
};

/** The string in the page's language, else the English above. */
export const cornerWords = (key, vars = {}) => (has(key) ? t(key, vars) : fill(CORNER_MEET_WORDS[key], vars));
