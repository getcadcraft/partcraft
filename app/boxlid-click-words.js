/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of Click at each divider, put into the catalog until the language files carry them. */
/**
 * boxlid-click-words.js — 0.16 MW.1696: the words of the sliding lid's click at each divider. A language file's own entry always wins.
 *   click_each       checkbox under Click bumps.   click_each_need  its tooltip while greyed.
 *   err.click_each_* why the step is red; {min} is a length in mm, {wall} the least roof left over a dimple, mm.
 */
import { has, lazyStrings } from './i18n.js';

export const BOXLID_CLICK_EN = {
  'boxlid.ui.click_each': 'Click at each divider',
  'boxlid.ui.click_each_need': 'Needs at least one divider across the lid\'s travel: 2 or more compartments along the length.',
  'boxlid.err.click_each_none': 'Click at each divider needs a divider across the lid\'s travel: make 2 or more compartments along the length, or turn it off.',
  'boxlid.err.click_each_along': 'Click at each divider cannot work here: these dividers run along the lid\'s travel: there is nothing for the lid to stop at. Make 2 or more compartments along the length, or turn it off.',
  'boxlid.err.click_each_roof': 'The dimples would leave less than {wall} mm of roof over the grooves: make the lid at least {min} mm thick, lower the clearance, or turn Click at each divider off.',
  'boxlid.err.click_each_narrow': 'The compartments are too short for a click at each divider: make each at least {min} mm long (a longer box or fewer compartments), or turn it off.',
};

/** Put the English into the page's catalog. */
export function boxlidClickStrings() {
  const strings = lazyStrings();
  for (const [k, v] of Object.entries(BOXLID_CLICK_EN)) if (!has(k)) strings[k] = v;
}
