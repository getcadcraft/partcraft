/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English of MW.1640's new keys, used until lang/en.json holds them. */
/**
 * print-light-words.js: the words of Use less filament. lang/*.json is written by the translation run only, so the English stands
 * here under the key each string will have there; a key the catalogue holds wins. Translator note: 3D printing with filament;
 * "walls" are the outline loops of a layer, "infill" the pattern inside, "bed" the printer's build plate.
 */
import { t, has } from './i18n.js';

export const PRINT_LIGHT_EN = {
  'mw1640.button': 'Use less filament',
  'mw1640.title': 'Use less filament',
  'mw1640.intro': 'Fewer walls and less infill everywhere except round the places ticked below, which keep the walls and infill they have now. The outside shape stays the same. No strength is checked.',
  'mw1640.level': 'How light',
  'mw1640.level.light': 'Light: 2 walls, 10 % infill',
  'mw1640.level.lighter': 'Lighter: 2 walls, 5 % infill',
  'mw1640.level.typed': 'My own values',
  'mw1640.walls': 'Walls',
  'mw1640.infill': 'Infill %',
  'mw1640.margin': 'Kept round each place (mm)',
  'mw1640.places': 'Places that keep their strength',
  'mw1640.places.none': 'No holes, threads, clips or screw seats were found. Add a place by picking a face, or everything gets the lighter setting.',
  'mw1640.what.hole': 'Hole',
  'mw1640.what.thread': 'Thread',
  'mw1640.what.screw': 'Screw seat',
  'mw1640.what.pin': 'Pin or boss',
  'mw1640.what.tab': 'Tab',
  'mw1640.what.slot': 'Slot',
  'mw1640.what.clip': 'Clip',
  'mw1640.what.hinge': 'Hinge',
  'mw1640.what.standoff': 'Standoff',
  'mw1640.what.lip': 'Lip and groove',
  'mw1640.what.lid': 'Lid seat',
  'mw1640.what.own': 'Your own',
  'mw1640.on': 'on {body}',
  'mw1640.add': 'Add a place',
  'mw1640.add.pick': 'Click a face of the part on the bed. Escape cancels.',
  'mw1640.add.miss': 'That was not a face of the part on the bed.',
  'mw1640.work': 'Work it out',
  'mw1640.working': 'Slicing the plate as it is and as it would be…',
  'mw1640.col.now': 'Now',
  'mw1640.col.lighter': 'Lighter',
  'mw1640.row.grams': 'Filament',
  'mw1640.row.time': 'Print time',
  'mw1640.row.cost': 'Cost',
  'mw1640.grams': '{g} g',
  'mw1640.saved': 'Saves {g} g, {pct} % of the filament.',
  'mw1640.estimate': 'Estimated with CadCraft basic.',
  'mw1640.already': 'The print settings are already as light as this ({walls} walls, {infill} % infill), so nothing is changed.',
  'mw1640.merged': 'Places that touch or lie close were joined: {n} places fewer as separate regions.',
  'mw1640.offbed': 'Places that are not on a part on the bed were left out: {n}.',
  'mw1640.effect': 'Apply sets this print to {walls} walls and {infill} % infill and adds {n} stronger regions. Put it back restores the settings and removes those regions.',
  'mw1640.apply': 'Apply',
  'mw1640.putback': 'Put it back',
  'mw1640.close': 'Close',
  'mw1640.applied': 'Applied: {walls} walls and {infill} % infill, with {n} stronger regions.',
  'mw1640.restored': 'The walls and infill are as before, and the regions this added are removed.',
  'mw1640.line': 'This part prints lighter: {walls} walls, {infill} % infill. {n} stronger regions keep the places.',
  'mw1640.stale': 'The part was changed, moved or turned since. The stronger regions are out of date.',
  'mw1640.again': 'Work them out again',
  'mw1640.failed': 'The plate could not be sliced: {why}',
  'mw1640.no.vase': 'Vase mode prints one wall with no infill, so there is nothing to lower. Turn vase mode off first.',
  'mw1640.no.resin': 'This is for filament printing. The way of printing chosen here has no walls or infill.',
  'mw1640.no.bed': 'No part is on the bed.',
  'mw1640.no.off': 'Not on the bed: {names}. Arrange the bed first.',
  'mw1640.undo': 'Use less filament',
  'mw1640.undo.back': 'Put the print settings back',
  'mw1640.undo.extras': 'Stronger regions',
};

export function lightWord(key, fills = {}) {
  const k = 'mw1640.' + key;
  if (has(k)) return t(k, fills);
  return String(PRINT_LIGHT_EN[k] ?? k).replace(/\{(\w+)\}/g, (m, n) => (fills[n] === undefined ? m : String(fills[n])));
}
