/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-pick-words.js — the words of taking one of several edges that lie over each other (0.16 MW.1579, DOM-free).
 * A key in the language files wins; until a translation run has added it, the English here is shown. The comment beside each
 * line is the translator note.
 */
import { t, has, fill } from './i18n.js';

export const PICK_EN = {
  'drawing.pick.mark': '{i} of {n}',   // small mark beside the pointer: which of the things under it is taken
  'drawing.pick.status': '{what}, {depth}, {name}. Tab for the next one, Shift+L for the list.',   // status line; {what} is the kind, {depth} the place in depth, {name} the face names
  'drawing.pick.edge_seen': 'visible edge',
  'drawing.pick.edge_hidden': 'hidden edge',
  'drawing.pick.point_seen': 'visible point',   // a corner, a middle or a center
  'drawing.pick.point_hidden': 'hidden point',
  'drawing.pick.axis': 'axis of a round face',
  'drawing.pick.keys': 'Up, Down or Tab to move, Enter to pick, Esc to close. The edge of the row you are on is drawn thick, dashed when it is hidden.',   // foot of the list of edges
  'drawing.pick.front': 'front',   // nearest the viewer
  'drawing.pick.back': 'behind',   // farthest from the viewer
  'drawing.pick.same_depth': 'same depth',
  'drawing.pick.nth': 'number {n} from the front',
  'drawing.pick.length': '{len} mm',
  'drawing.pick.body': '{body}: {name}',   // a part with several bodies: the body named first
};

export const pw = (key, vars = {}) => (has(key) ? t(key, vars) : fill(PICK_EN[key] ?? key, vars));
