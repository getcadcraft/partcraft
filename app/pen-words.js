/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pen-words.js — the words of the pen settings (0.16 MW.1664, DOM-free). A key in the language files wins; until a translation
 * run has added it, the English here is shown. The comment beside each line is the translator note.
 */
import { t, has, fill } from './i18n.js';

export const PEN_EN = {
  'pen.group': 'Pen',   // heading of the settings group about drawing with a pen (stylus)
  'pen.never': 'The pen never turns the view',   // tick box
  'pen.never.hint': 'A drag with the pen over empty space draws a box that picks faces. Fingers, the view cube and the keys still turn the view.',   // under the tick box
  'pen.buttons': 'Side button: {side}. Second button: {second}. Eraser end: {eraser}.',   // what the pen's buttons do now; each {…} is a command's name, or one of the three below
  'pen.buttons.app': 'what the app does',   // inside that line: the button does what it always did
  'pen.buttons.off': 'nothing',   // inside that line: the button does nothing
  'pen.buttons.fit': 'Fit everything in view',   // inside that line: a command
  'pen.buttons.choose': 'Choose what the pen buttons do',   // button: opens Settings, Input devices, Pen
  'pen.hold': 'Hold the pen still to open the right-click menu',   // tick box, for a pen with no side button
  'pen.after': 'After',   // label of the number of seconds the pen has to be held still
  'pen.seconds': 'seconds',   // unit beside that number
  'pen.shake': 'A quick back and forth switches Line to an arc',   // drop-down: who the gesture works for
  'pen.shake.off': 'Off',
  'pen.shake.pen': 'Pen',
  'pen.shake.both': 'Pen and mouse',
  'pen.shake.hint': 'While drawing a line in a sketch, move quickly back and forth: the next piece is an arc; again: a line. It does what the G key does.',   // under the drop-down
  'pen.key.penturn': 'The pen never turns the view',   // setting name in a settings profile
  'pen.key.penhold': 'Hold the pen still for the menu',
  'pen.key.penholdms': 'Time the pen is held (milliseconds)',
  'pen.key.penshake': 'Back and forth switches Line to an arc',
  'pen.val.auto': 'Decided by the device',   // the setting was never chosen
  'pen.val.never': 'On',
  'pen.val.as-mouse': 'Off',
};

export const pw = (key, vars = {}) => (has(key) ? t(key, vars) : fill(PEN_EN[key] ?? key, vars));

/** A pen setting's value in words for the profiles list, or null when the key is not one with its own words. */
export function penValueWords(key, v) {
  if (key === 'penTurn') return pw('pen.val.' + (v || 'auto'));
  if (key === 'penShake') return pw('pen.shake.' + v);
  return null;
}
