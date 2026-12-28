/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1578 (Sheet corners), used until their keys are in the language files. */
import { t, has, fill } from './i18n.js';

export const SHEET_CORNER_WORDS = {
  'app.pick.sheet_corners': 'Sheet corners: a click on a panel face takes its free corners',
  'app.pick.sheet_corners_note': 'Holes, bend reliefs and corners on a bent side are left out. Click the face again to take the corners off.',
  'app.pick.sheet_corners_which': 'Corners',
  'app.pick.sheet_corners_outside': 'Outside corners',
  'app.pick.sheet_corners_both': 'Outside and inside',
  'app.pick.sheet_corners_on': 'Clicking a flat face of a sheet panel now takes its free corners. A click on an edge still adds or drops that edge.',
  'app.pick.sheet_corners_off': 'Clicking a panel face takes no corners; click edges one by one.',
  'app.pick.sheet_corners_added': '{added} corner edges added to {name}: {n} edges now.',
  'app.pick.sheet_corners_removed': '{removed} corner edges taken off {name}: {n} edges now.',
  'app.pick.sheet_corners_same': 'These corners are already in {name}: {n} edges.',
  'app.pick.sheet_corners_none': 'This panel has no free corner to take.',
  'app.pick.sheet_corners_face': 'Click a flat face of a sheet panel.',
};

/** The string in the page's language, else the English above. */
export const sheetWords = (key, vars = {}) => (has(key) ? t(key, vars) : fill(SHEET_CORNER_WORDS[key], vars));
