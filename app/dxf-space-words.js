/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1693 (the picture in Open a DXF), used until their keys are in the language files. */
/**
 * dxf-space-words.js — the words of the picture of the curves in space (dxf-space-view.js).
 * Translator notes: this is a small 3D picture in the "Open a DXF" window, shown while "Keep heights" is ticked. "Height" is the
 * z value in the file; "Lowest" and "Highest" label the two ends of a color scale. "{v}" is a length with its unit; "{n}" a count.
 */
import { t, has, fill } from './i18n.js';

export const DXF_PICTURE_WORDS = {
  'dxf.sp.pic_label': 'Picture of the curves that will be added, colored by height. Drag or use the arrow keys to turn it, the wheel to zoom; double-click fits it again. The summary beside it says the same in words.',
  'dxf.sp.pic_low': 'Lowest {v}',
  'dxf.sp.pic_high': 'Highest {v}',
  'dxf.sp.pic_over': 'Too many curves to add: showing the first {n}.',
  'dxf.sp.pic_flat': 'This browser cannot draw a second 3D view here, so the curves are drawn flat from a three-quarter view. It cannot be turned.',
};

/** The string in the page's language, else the English above. */
export const picWords = (key, vars = {}) => (has(key) ? t(key, vars) : fill(DXF_PICTURE_WORDS[key], vars));
