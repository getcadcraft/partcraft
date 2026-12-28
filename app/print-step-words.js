/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English of MW.1603's new keys, used until lang/en.json holds them. */
/**
 * print-step-words.js: the words of the print check's Download STEP. lang/*.json is written by the translation run only, so the
 * English stands here under the key each string will have there; a key the catalogue holds wins.
 */
import { t, has } from './i18n.js';

export const PRINT_STEP_EN = {
  'mw1603.btn': 'Download STEP',
  'mw1603.hint.turned': 'The exact solid as a STEP file, turned as the part lies on the bed.',
  'mw1603.hint.drawn': 'The exact solid as a STEP file, as drawn: no print face is chosen (Lay it down).',
  'mw1603.effect': 'Use this keeps the way with the part: this check, its STL, 3MF and STEP files, copies on a plate and parts for printing turn the part that way. The model itself and File › Export are not turned.',
};

export const stepWord = (key) => (has(key) ? t(key) : PRINT_STEP_EN[key]);
