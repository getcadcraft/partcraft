/* SPDX-License-Identifier: Apache-2.0 */
/** drawing-ends-words.js (MW.1725): the words of the dimension-end and leader-end choices, in English until the language files have them. */
import { t, has } from './i18n.js';

export const ENDS_EN = {
  'mw1725.end.arrow': 'Arrow',          // end of a dimension line or leader: a filled arrowhead
  'mw1725.end.open': 'Open arrow',      // an arrowhead of two strokes
  'mw1725.end.slash': 'Slash',          // a short 45 degree tick through the end
  'mw1725.end.dot': 'Dot',
  'mw1725.end.none': 'None',
  'mw1725.dim_ends': 'Dimension ends',  // label: how dimension lines end
  'mw1725.leader_ends': 'Leader ends',  // label: how leaders (lines from a note or symbol to the part) end
  'mw1725.as_drawing': 'As the drawing',
  'mw1725.as_sheet': 'As the sheet',
  'mw1725.as_both': 'As both ends',     // one end of a dimension follows the choice made for both ends
  'mw1725.end_both': 'Both ends',       // label: the ends of the selected dimension
  'mw1725.end_one': 'End',              // label: the one end of a radius, diameter or hole callout
  'mw1725.end_start': 'Start end',
  'mw1725.end_far': 'Far end',
  'mw1725.undo': 'Dimension ends',      // name of the undo step
  'mw1725.undo_leader': 'Leader end',
  'mw1725.ends_note': 'An end chosen on a dimension wins over the sheet, and the sheet over the drawing.',
};
export const ew = (key) => (has(key) ? t(key) : ENDS_EN[key] ?? key);
