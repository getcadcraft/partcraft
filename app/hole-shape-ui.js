/* SPDX-License-Identifier: Apache-2.0 */
/** hole-shape-ui.js — 0.15 MW.649: the Hole panel's Print shape rows. The model is hole-shape.js. */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { HOLE_SHAPES, ROOF_TIP, ROOF_MIN, ROOF_MAX, ROUND_UP_TO, holeShapeAt, holeShapeProblem } from './hole-shape.js';

export function holeShapeRows(f, grid, regen, { field, selectInput, numInput, set }) {
  const pick = selectInput(HOLE_SHAPES.map((k) => [k, t('holeshape.opt.' + k)]), f.printShape || 'round', (v) => set(t('holeshape.label'), (g) => {
    if (v === 'round') { delete g.printShape; delete g.roofTip; delete g.roundUpTo; } else { g.printShape = v; if (v !== 'auto') delete g.roundUpTo; }
  }));
  pick.dataset.holeShape = '';
  grid.push(...field(t('holeshape.label'), pick));
  if (!f.printShape) return;
  const num = (data, label, value, key, opts) => {   // the key makes it a parameter target (params-part.js)
    const i = numInput(value, (v) => set(label, (g) => { g[key] = v; }), { ...opts, key: f.id + '.' + key });
    i.dataset[data] = '';
    grid.push(...field(label, i));
  };
  num('holeRoofTip', t('holeshape.tip'), f.roofTip ?? ROOF_TIP, 'roofTip', { min: ROOF_MIN, max: ROOF_MAX, kind: 'angle' });
  if (f.printShape === 'auto') num('holeRoundUpTo', t('holeshape.upto'), f.roundUpTo ?? ROUND_UP_TO, 'roundUpTo', { min: 0.000001 });
  const frame = regen?.frames?.get(f.sketch);
  if (holeShapeProblem(f) || !frame) return;   // the feature says why in its error
  const s = holeShapeAt(f, frame);
  grid.push(el('span', { className: 'span pc-muted', dataset: { holeShapeNote: s.shape } }, t('holeshape.note.' + (s.why || s.shape), { d: String(+f.d.toFixed(4)), max: String(f.roundUpTo ?? ROUND_UP_TO) })));
}
