/* SPDX-License-Identifier: Apache-2.0 */
/** seatpad-ui.js — 0.15 MW.649: the Seating pad panel's Rubber foot rows. The model is seatpad.js. */
import { t } from './i18n.js';
import { BUMPERS, SEAT_PROUD, bumperFacts } from './seatpad.js';

const R = (v) => String(+Number(v).toFixed(4));

export function seatBumperRows(f, grid, { field, selectInput, numInput, check, set }) {
  const name = ([shape, d, h]) => t('hardware.ui.bumper.' + shape, { d: R(d), h: R(h) });
  const pick = selectInput([['', t('hardware.ui.bumper.none')], ...Object.entries(BUMPERS).map(([k, b]) => [k, name(b)])], f.bumper || '', (v) => set(t('hardware.ui.bumper'), (g) => {
    if (v) g.bumper = v; else {   // back to typed sizes: the seat stays as it was
      const was = bumperFacts(g);
      if (was) Object.assign(g, { op: 'cut', shape: was.shape === 'square' ? 'rect' : 'round', size: was.wide, length: was.wide, width: was.wide, sink: was.depth });
      delete g.bumper; delete g.proud; delete g.printedPad;
    }
  }));
  pick.dataset.seatBumper = '';
  grid.push(...field(t('hardware.ui.bumper'), pick));
  if (!f.bumper) return;
  const proud = numInput(f.proud ?? SEAT_PROUD, (v) => set(t('hardware.ui.proud'), (g) => { g.proud = v; }), { min: 0.000001, key: f.id + '.proud' });   // a parameter target (hardware.js)
  proud.dataset.seatProud = '';
  grid.push(...field(t('hardware.ui.proud'), proud));
  grid.push(check(t('hardware.ui.printedpad'), f.printedPad === true, (v) => set(t('hardware.ui.printedpad'), (g) => { if (v) g.printedPad = true; else delete g.printedPad; })));
}

export function seatBumperNotes(f, r, el) {
  const b = bumperFacts(f);
  if (!b || !(b.depth > 0)) return [];
  const out = [el('p', { className: 'pc-note', dataset: { bumperDepth: String(b.depth), bumperWide: String(b.wide), bumperProud: String(b.proud) } }, t('hardware.ui.facts.bumper', { wide: R(b.wide), depth: R(b.depth), proud: R(b.proud) }))];
  if (r.info?.foot) out.push(el('p', { className: 'pc-note', dataset: { bumperFoot: r.info.foot.at.join(',') } }, t('hardware.ui.printedpad_note')));
  return out;
}
