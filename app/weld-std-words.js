/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English of MW.1605's new keys, used until lang/en.json holds them. */
/**
 * weld-std-words.js: 0.16 MW.1605: the words of the design's welding symbol standard. lang/*.json is written by the translation
 * run only, so the English stands here under the key each string will have there; a key the catalogue holds wins.
 */
import { t, has, fill } from './i18n.js';

export const WELD_STD_EN = {
  'mw1605.label': 'Welding symbols',
  'mw1605.none': 'As before',
  'mw1605.iso': 'ISO',
  'mw1605.aws': 'AWS',
  'mw1605.hint': 'Welding symbols belong to the design, not to this one sheet: every drawing of the design draws them this way.',
  'mw1605.hint_file': 'Set the welding symbols in the assembly this drawing file is made from.',
  'mw1605.uses_none': 'Welding symbols of this design: as before (no standard chosen in the drawing settings).',
  'mw1605.uses_iso': 'Welding symbols of this design: ISO (chosen in the drawing settings).',
  'mw1605.uses_aws': 'Welding symbols of this design: AWS (chosen in the drawing settings).',
  'mw1605.undo': 'Welding symbol standard',
  'mw1605.arrow_size_kind': 'Arrow side: fillet size is',
  'mw1605.other_size_kind': 'Other side: fillet size is',
  'mw1605.size_a': 'a (throat)',
  'mw1605.size_z': 'z (leg)',
  'mw1605.arrow_count': 'Arrow side: number of welds',
  'mw1605.other_count': 'Other side: number of welds',
  'mw1605.arrow_gap': 'Arrow side: spacing between welds',
  'mw1605.other_gap': 'Other side: spacing between welds',
  'mw1605.arrow_pitch': 'Arrow side: pitch, center to center',
  'mw1605.other_pitch': 'Other side: pitch, center to center',
  'mw1605.dash': 'Dashed line',
  'mw1605.dash_below': 'Below the reference line',
  'mw1605.dash_above': 'Above the reference line',
  'mw1605.policy_diff': 'Welding symbols: {has}, the policy asks for {want}',
};
export const ww = (key, vars = {}) => (has(key) ? t(key, vars) : fill(WELD_STD_EN[key] ?? key, vars));
