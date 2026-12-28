/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-text-words.js — MW.1620: the words of a sketch text along a path of several curves (DOM-free). A key in the language files
 * wins; until a translation run has added it, the English here is shown. The comment beside each is the note for translators.
 */
import { t, has, fill } from './i18n.js';

export const SKETCH_TEXT_EN = {
  'ui.sketch.text.path_pick_chain': 'Click a curve: its whole joined chain carries the text. Shift+click adds or takes off one curve at an end. Esc leaves.',   // status line while picking the path
  'ui.sketch.text.path_not_end': 'Shift+click a curve that joins an end of the path, or the curve at an end to take it off.',   // status line: that curve cannot be added or taken off
  'ui.sketch.text.path_set': 'The path has {n} curves. Shift+click adds or takes off one at an end; Esc ends.',   // status line after Shift+click; {n} = how many curves
  'app.sketch.text.path.again': 'Pick the path again',   // button: then click a curve (or Shift+click) to change which curves carry the text
  'app.sketch.text.path.upright': 'Upright letters',   // checkbox: the letters are not turned along the curve
  'app.sketch.text.path.fit': 'Shrink to fit',   // checkbox: a text longer than the path is drawn smaller
  'app.sketch.text.path.shown': 'Shown at {n} % to fit the path.',   // note; {n} = percent of the typed size
  'app.sketch.text.path.short': 'Part of the path is gone or no longer joined. The text keeps the curves that still hang together.',   // note after a curve was deleted or moved apart
  'xch.script.text_path': 'Write the path of a text as: {form}.',   // part script error
  'xch.script.text_path_curve': 'The path of a text names "{id}", which is not a curve of this sketch.',   // part script error; {id} = the name
};

export const tw = (key, vars = {}) => (has(key) ? t(key, vars) : fill(SKETCH_TEXT_EN[key] ?? key, vars));
