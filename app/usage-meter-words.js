/* SPDX-License-Identifier: Apache-2.0 */
/**
 * usage-meter-words.js — 0.16 MW.1593: the words of the usage meter. The English stands here until the keys are in lang/en.json
 * (a translator note stands above each); `tu` takes the language file's string as soon as it has one. DOM-free.
 */
import { t, has, fill, lazyStrings } from './i18n.js';

export const USAGE_WORDS = {
  // translator: command name and View menu entry: the list of undo steps with their sizes
  'input.cmd.view.undo-sizes': 'Undo history sizes',
  // translator: Settings checkbox
  'mw1593.set': 'Show the usage meter in the status bar',
  // translator: hint under that checkbox
  'mw1593.set_hint': 'Two bars: how full the undo history is and how full the browser storage for this site is. Off: nothing is measured.',
  // translator: status line after ticking the checkbox
  'mw1593.on': 'The usage meter is shown in the status bar.',
  // translator: status line after unticking the checkbox
  'mw1593.off': 'The usage meter is hidden.',
  // translator: the word on the status bar chip
  'mw1593.chip': 'Usage',
  // translator: first line of the tooltip. {n} steps kept, {max} the most kept, {used} and {limit} sizes such as 12.4 MB
  'mw1593.tip_undo': 'Undo history: {n} of {max} steps, about {used} of {limit}',
  // translator: second line of the tooltip. {used} and {quota} are sizes; the figure covers every app of this site
  'mw1593.tip_storage': 'Browser storage for this site (all apps): {used} used of about {quota}',
  // translator: instead of the storage figure
  'mw1593.tip_nostorage': 'Browser storage for this site: this browser does not report storage',
  // translator: instead of the storage figure, for the moment before the browser has answered
  'mw1593.tip_wait': 'Browser storage for this site: asking the browser…',
  // translator: title of the card with the steps
  'mw1593.title': 'Undo history',
  // translator: size of one step; {size} such as 12 KB
  'mw1593.about': 'about {size}',
  // translator: mark on the step the document is at now
  'mw1593.now': 'now',
  // translator: mark on a step that can be redone (shown greyed)
  'mw1593.redo': 'redo',
  // translator: mark on one of the three biggest steps
  'mw1593.big': 'large',
  // translator: tooltip of a step in the list
  'mw1593.go': 'Go back to this step',
  // translator: tooltip of a greyed step in the list
  'mw1593.go_redo': 'Redo up to this step',
  // translator: total line under the list; {n} number of undo steps, {size} their size
  'mw1593.total': 'Total: {n} undo steps, about {size}',
  // translator: the total line when there is one step
  'mw1593.total_one': 'Total: 1 undo step, about {size}',
  // translator: shown in place of the list
  'mw1593.none': 'No undo steps yet.',
  // translator: button under the list
  'mw1593.clear': 'Clear undo history',
  // translator: button that closes the card
  'mw1593.close': 'Close',
  // translator: title of the question before clearing
  'mw1593.clear_title': 'Clear the undo history?',
  // translator: text of the question before clearing
  'mw1593.clear_text': 'All undo and redo steps of this document are thrown away. The part itself does not change. This cannot be undone.',
  // translator: status line after clearing
  'mw1593.cleared': 'The undo history is cleared.',
  // translator: status line when a step cannot be taken from the list because another tool keeps its own steps
  'mw1593.busy': 'Finish the current tool first, then choose a step.',
  // translator: status line, once, when the undo history is nearly full
  'mw1593.red_undo': 'The undo history is nearly full: the oldest steps will be dropped. Save your work; you can clear the undo history from the usage meter.',
  // translator: status line, once, when the browser storage is nearly full
  'mw1593.red_storage': 'The browser storage for this site is nearly full. Save your work to a file, then free space in your browser’s settings for site data.',
  // translator: spoken name of the chip when a half is green, yellow or red
  'mw1593.green': 'low',
  // translator: see mw1593.green
  'mw1593.yellow': 'getting full',
  // translator: see mw1593.green
  'mw1593.red': 'nearly full',
};

/** The string for key: the language file's own when it has one, else the English above. */
export const tu = (key, vars = {}) => (has(key) || USAGE_WORDS[key] === undefined ? t(key, vars) : fill(USAGE_WORDS[key], vars));

/** Put the English into the page's catalog for keys read by others (the command list): a language file's entry always wins. */
export function registerUsageWords() {
  const strings = lazyStrings();
  for (const [k, v] of Object.entries(USAGE_WORDS)) if (!has(k)) strings[k] = v;
}
