/* SPDX-License-Identifier: Apache-2.0 */
/**
 * look3d-words.js — MW.1679: the words of Settings › PartCraft › 3D look. The English stands here until the keys are in lang/en.json
 * (a translator note stands above each); `tl` takes the language file's string as soon as it has one. settings.inc carries the same
 * English for the lines the server writes.
 */
import { t, has, fill } from './i18n.js';

export const LOOK_WORDS = {
  // translator: status line after choosing Classic under Settings, 3D look
  'mw1679.on_classic': '3D look: Classic.',
  // translator: status line after choosing Soft
  'mw1679.on_soft': '3D look: Soft.',
  // translator: line under the choice while Soft is chosen on a computer where the processor draws the view or safe graphics is on
  'mw1679.plain': 'This computer draws the view without graphics acceleration, so Soft leaves out the shading where faces meet.',
};

export const tl = (key, vars = {}) => (has(key) || LOOK_WORDS[key] === undefined ? t(key, vars) : fill(LOOK_WORDS[key], vars));
