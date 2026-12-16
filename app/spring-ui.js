/* SPDX-License-Identifier: Apache-2.0 */
/**
 * spring-ui.js — 0.15 MW.677: the Properties rows and notes of the Printed spring (a kind of Printed hardware; see spring.js).
 */
import { t } from './i18n.js';
import { SPRING_FORMS, SPRING_DEFAULTS, springProblem, springShows, springStiffness, springModulus, springWarnings } from './spring.js';

/** The Kind box was switched to a spring: it takes the spring's starting sizes and keeps where it stands. */
export function springSwitch(g) {
  Object.assign(g, SPRING_DEFAULTS);
  delete g.followClearance;
}

export function springRows(f, grid, { field, selectInput, set }) {
  grid.push(...field(t('hardware.ui.spform'), selectInput(SPRING_FORMS.map((x) => [x, t('hardware.ui.spform.' + x)]), f.spForm, (v) => set(t('hardware.undo.choice'), (g) => { g.spForm = v; }))));
}

export const springFieldShown = (f, k) => springShows(f, k);
export const SPRING_MAY_BE_ZERO = ['spGap', 'spBore', 'spHole', 'spCamber', 'spCurve', 'spMinGap'];

/** A number with three figures, as a rough result should be read. */
const rough = (v) => String(+Number(v).toPrecision(3));

export function springNotes(f, part, el) {
  const out = [];
  if (springProblem(f)) return out;
  const m = springModulus(part), k = springStiffness(f, m.E);
  const spiral = f.spForm === 'spiral';
  out.push(el('p', { className: 'pc-note', dataset: { springStiffness: String(spiral ? k.torque : k.rate), springLength: String(k.length), springModulus: String(m.E) } },
    t(spiral ? 'hardware.ui.facts.spring_torque' : f.spForm === 'centering' ? 'hardware.ui.facts.spring_arm' : 'hardware.ui.facts.spring_rate', { k: rough(spiral ? k.torque : k.rate), len: String(+k.length.toFixed(1)) })
    + ' ' + t(m.assumed ? (m.other ? 'hardware.ui.spring_assumed_for' : 'hardware.ui.spring_assumed') : 'hardware.ui.spring_material', { name: m.name, other: m.other || '', e: String(+m.E.toPrecision(6)) })));
  out.push(el('p', { className: 'pc-note' }, t('hardware.ui.spring_load.' + f.spForm)));
  for (const [key, vals] of springWarnings(f)) out.push(el('p', { className: 'pc-note pc-wall-thin', role: 'status', dataset: { springWarn: key.replace('hardware.warn.spring_', '') } }, t(key, vals)));
  out.push(el('p', { className: 'pc-note' }, t('hardware.ui.spring_note')));
  return out;
}
