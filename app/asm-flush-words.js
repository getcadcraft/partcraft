/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1592 (Flush, Faces level, Center the faces), used until their keys are in the language files. */
import { t, has, fill } from './i18n.js';

export const FLUSH_WORDS = {
  'mw1592.kind': 'Joint kind',
  'mw1592.kind.auto': 'Automatic',
  'mw1592.kind.flush': 'Flush',
  'mw1592.kind.level': 'Faces level',
  'mw1592.note.flush': 'Flush turns the second part by the smallest amount until its face rests against the first face, then moves it straight towards that face. It does not slide sideways. The joint made is a Planar joint.',
  'mw1592.note.level': 'Faces level does the same with both faces pointing the same way, so both end up on one plane. The joint made is a Planar joint.',
  'mw1592.flat': 'Flush and Faces level need two flat faces.',
  'mw1592.center': 'Center the faces',
  'mw1592.center_note': 'Keeps the middle of each face on the other, also after a part is edited. The part can then turn but not slide. Without it the two distances are measured from the face origin, so editing a part can shift it.',
  'mw1592.undo.center': 'Center the faces',
  'mw1592.end_middle': 'Middle of the face',
};

/** The string in the page's language, else the English above. */
export const flushWords = (key, vars = {}) => (has(key) ? t(key, vars) : fill(FLUSH_WORDS[key], vars));
