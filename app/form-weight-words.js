/* SPDX-License-Identifier: Apache-2.0 */
/**
 * form-weight-words.js — 0.17 MW.1632: the words of the Form cage's point weight. The English stands here until the keys
 * are in lang/en.json (a translator note stands beside each); `fw` takes the language file's string as soon as it has one.
 * DOM-free.
 */
import { t, has, fill } from './i18n.js';

export const WEIGHT_WORDS = {
  // translator: field label in the freeform (Form) panel; how hard a corner point of the control cage pulls the smooth surface (a plain number, 1 = normal)
  'form.point_weight': 'Point weight',
  // translator: small button beside the "Point weight" field; puts the typed number on the picked points
  'form.act.set_weight': 'Set',
  // translator: name of the change in the undo history
  'form.act.point_weight': 'Point weight',
  // translator: tooltip of the Set button; {min} and {max} are the smallest and largest weight allowed
  'form.weight_title': 'Give the picked points this weight, {min} to {max}. Above 1 pulls the smooth sheet toward the point harder than its neighbours do, below 1 softer. 1 is normal.',
  // translator: error; a typed point weight is outside the allowed range
  'form.err.point_weight': 'A point weight runs from {min} to {max}.',
  // translator: hint when Set is pressed and no corner point of the cage is picked
  'form.err.pick_weight': 'Pick at least one cage point first.',
  // translator: error when opening a damaged file
  'form.file.weights': 'The file’s point weights are damaged.',
};

export const fw = (key, vars = {}) => (has(key) || !(key in WEIGHT_WORDS) ? t(key, vars) : fill(WEIGHT_WORDS[key], vars));
