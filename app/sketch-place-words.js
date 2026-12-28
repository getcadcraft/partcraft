/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-place-words.js — 0.16 MW.1584: the words of Move sketch. The English stands here until the keys are in lang/en.json
 * (a translator note stands above each); `tw` takes the language file's string as soon as it has one. DOM-free.
 */
import { t, has, fill, lazyStrings } from './i18n.js';

export const PLACE_WORDS = {
  // translator: command name: move and turn a whole 2D sketch from the 3D view
  'input.cmd.sketch.place': 'Move sketch',
  // translator: error when a part file holds a damaged sketch position
  'model.part.file.place_bad': 'A sketch in this file has a position that cannot be read.',
  // translator: menu entry, button and title of the tool
  'mw1584.name': 'Move sketch',
  // translator: menu entry on a model face: move the sketch the face was made from
  'mw1584.face_menu': 'Move its sketch',
  // translator: the same when the face has more than one sketch; {name} is the sketch's name
  'mw1584.face_menu_named': 'Move its sketch: {name}',
  // translator: title of the small panel; {name} is the sketch's name
  'mw1584.title': 'Move sketch: {name}',
  // translator: field label: shift along the sketch plane's x direction
  'mw1584.u': 'U (mm)',
  // translator: field label: shift along the sketch plane's y direction
  'mw1584.v': 'V (mm)',
  // translator: field label: shift square (at right angles) to the sketch plane
  'mw1584.w': 'W (mm)',
  // translator: field label: rotation about the plane's normal
  'mw1584.turn': 'Turn (degrees)',
  // translator: property row labels of a moved sketch
  'mw1584.prop_u': 'Moved along U (mm)',
  // translator: property row label of a moved sketch
  'mw1584.prop_v': 'Moved along V (mm)',
  // translator: property row label of a moved sketch: at right angles to the plane
  'mw1584.prop_w': 'Moved off the plane (mm)',
  // translator: property row label of a moved sketch
  'mw1584.prop_turn': 'Turned (degrees)',
  // translator: button
  'mw1584.ok': 'OK',
  // translator: button
  'mw1584.cancel': 'Cancel',
  // translator: button: put the sketch back where its plane is
  'mw1584.reset': 'Reset',
  // translator: status line while the tool runs
  'mw1584.hint': 'Drag an arrow, the square or the ring, or type U, V, W and Turn. Hold Shift on the ring for any angle. Enter is OK, Esc puts it back.',
  // translator: status when the command is used with no sketch selected
  'mw1584.pick': 'Select a sketch first, then Move sketch.',
  // translator: refusal; {name} is a sketch's name
  'mw1584.linked': '{name} is linked from another part file, so it cannot be moved here. Move it in that file.',
  // translator: refusal; {name} is a sketch's name
  'mw1584.round': '{name} is wrapped on a round face, so it cannot be moved. Use the sketch\'s angle and shift on the face instead.',
  // translator: refusal; {name} is a sketch's name
  'mw1584.no_plane': '{name} cannot be moved now: its plane or face is not there.',
  // translator: title of a question
  'mw1584.links_title': 'Lines tied to the model',
  // translator: {model} and {sketches} are counts of lines
  'mw1584.links_text': 'Projected lines in {name}: {model} from the model, {sketches} from other sketches. They stay at their sources, so the sketch cannot move as one piece. Keep them as plain lines? The links are dropped and each line is fixed where it is in the sketch.',
  // translator: button
  'mw1584.links_keep': 'Keep them as plain lines',
  // translator: status after the question was answered Cancel
  'mw1584.links_cancel': 'Nothing was changed.',
  // translator: status when a number is set by an equation; {what} is the field name
  'mw1584.driven': '{what} is set by an equation. Change or remove the equation in the sketch\'s properties first.',
  // translator: status after OK; numbers already formatted
  'mw1584.done': '{name} moved: U {u}, V {v}, W {w}, turned {turn}°. The features made from it follow it (one undo step).',
  // translator: status after Esc
  'mw1584.put_back': 'Sketch put back.',
  // translator: status after OK when nothing changed
  'mw1584.no_change': 'The sketch did not move.',
  // translator: status for a number that cannot be read
  'mw1584.bad_number': 'Type a number (a sum such as 10+5, or a length with a unit, is read too).',
};

/** The string for key: the language file's own when it has one, else the English above. */
export const tw = (key, vars = {}) => (has(key) || PLACE_WORDS[key] === undefined ? t(key, vars) : fill(PLACE_WORDS[key], vars));

/** Put the English into the page's catalog for keys read by others (the command list): a language file's entry always wins. */
export function registerPlaceWords() {
  const strings = lazyStrings();
  for (const [k, v] of Object.entries(PLACE_WORDS)) if (!has(k)) strings[k] = v;
}
