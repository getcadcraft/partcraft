/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-turn-words.js — 0.16 MW.1581: the words of the lathe's Groove finish. The English stands here until the keys are in
 * lang/en.json (a translator note stands beside each); `tw` takes the language file's string as soon as it has one. DOM-free.
 */
import { t, has, fill } from './i18n.js';

export const TURN_WORDS = {
  // translator: name of a lathe operation in the list of operations
  'mfg.op.turngroovefinish': 'Turn: groove finish',
  // translator: short button label; "groove" is a slot cut round a turned part
  'mfg.tb.turngroovefinish': 'Groove finish',
  // translator: tooltip of the Groove finish button
  'mfg.tb.turngroovefinish.title': 'Turning: one pass down each wall of a groove and along its floor with the grooving blade, corner radius counted',
  // translator: field label; how far each of the two passes goes past the middle of the groove floor
  'mfg.param.overlap': 'Overlap on the floor (mm)',
  // translator: field label; a groove less deep than this is not finished
  'mfg.param.groove_min_depth': 'Skip grooves shallower than (mm)',
  // translator: warning; {z} is the position along the lathe axis, {width} the groove width, {blade} the blade width, all mm
  'mfg.groovefin.narrow': 'The groove at Z {z} is {width} mm wide and the {blade} mm blade cannot get into it. It is not cut.',
  // translator: warning; {depth} is how deep the blade would go, {reach} how deep it can go, mm
  'mfg.groovefin.deep': 'The groove at Z {z} needs the blade {depth} mm deep and it reaches {reach} mm. It is not cut.',
  // translator: warning; an undercut is a wall that overhangs, so a blade going straight in cannot touch it
  'mfg.groovefin.undercut': 'The groove at Z {z} has an undercut wall that the blade cannot follow. What is under the overhang is left.',
  // translator: warning when the operation found no groove
  'mfg.groovefin.none': 'There is no groove here for this operation to finish.',
  // translator: note shown with the operation's numbers
  'mfg.groovefin.confirm': 'Designer is responsible for confirming values.',
};

export const tw = (key, vars = {}) => (has(key) || !(key in TURN_WORDS) ? t(key, vars) : fill(TURN_WORDS[key], vars));
