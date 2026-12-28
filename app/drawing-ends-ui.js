/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-ends-ui.js (MW.1725): the panel rows for how dimension lines and leaders end (drawing-ends.js): for the whole
 * drawing, for a sheet and for the selected dimensions. `h` = { el, field, selectInput, commit(label, fn(drawing)) }.
 */
import { END_KINDS } from './drawing-ends.js';
import { ew } from './drawing-ends-words.js';
import { t } from './i18n.js';

const kinds = () => END_KINDS.map((k) => [k, ew('mw1725.end.' + k)]);
const select = (h, name, options, value, onchange) => { const s = h.selectInput(options, value, onchange); s.setAttribute('data-end', name); return s; };

/** Drawing-wide: an arrow is what every drawing had, so it is kept as "nothing chosen". */
export function drawingEndRows(d, h) {
  return [['dimEnd', 'mw1725.dim_ends', 'drawing-dim'], ['leaderEnd', 'mw1725.leader_ends', 'drawing-leader']].map(([key, label, name]) =>
    h.field(ew(label), select(h, name, kinds().map(([k, w]) => [k === 'arrow' ? '' : k, w]), d[key] === 'arrow' ? '' : d[key] || '', (v) => h.commit(ew('mw1725.undo'), (dd) => { if (v) dd[key] = v; else delete dd[key]; }))));
}

/** One sheet's two choices. sheet = its row of sheetsOf; patch(values) writes them (drawing-model.js setSheet). */
export function sheetEndRows(sheet, h, patch) {
  return [['dimEnd', 'mw1725.dim_ends', 'sheet-dim'], ['leaderEnd', 'mw1725.leader_ends', 'sheet-leader']].map(([key, label, name]) =>
    h.field(ew(label), select(h, name, [['', ew('mw1725.as_drawing')], ...kinds()], sheet[key] || '', (v) => patch(ew('mw1725.undo'), { [key]: v || null }))));
}

const MIXED = '*';
const oneEnded = (m, shape) => (shape ? shape === 'radial' || shape === 'leader' : ['radius', 'diameter', 'callout'].includes(m.type));
const put = (m, key, v) => { if (v) m[key] = v; else delete m[key]; };

/** MW.1755: the two extension lines of the selected linear and angle dimensions: shown or hidden, each side on its own. */
export function extRows(d, ids, h, shapeOf = () => null) {
  const sides = (d.dims || []).filter((m) => ids.includes(m.id) && ['linear', 'angle'].includes(shapeOf(m.id)));
  if (!sides.length) return [];
  const want = new Set(sides.map((m) => m.id));
  return [['ext1', 'mw1755.ext_start', 'ext-start'], ['ext2', 'mw1755.ext_far', 'ext-far']].map(([key, label, name]) => {
    const v = new Set(sides.map((m) => m[key] || ''));
    const value = v.size === 1 ? [...v][0] : MIXED;
    return h.field(t(label), select(h, name, [...(value === MIXED ? [[MIXED, '—']] : []), ['', t('mw1755.ext_shown')], ['hide', t('mw1755.ext_hidden')]], value, (w) => {
      if (w !== MIXED) h.commit(t('mw1755.ext_undo'), (dd) => { for (const m of dd.dims || []) if (want.has(m.id)) put(m, key, w); });
    }));
  });
}

/** The rows for the selected dimensions `ids` (one or many; other ids are not in d.dims and count for nothing). */
export function endRows(d, ids, h, shapeOf = () => null) {
  const dims = (d.dims || []).filter((m) => ids.includes(m.id));
  if (!dims.length) return [];
  const two = dims.filter((m) => !oneEnded(m, shapeOf(m.id)));
  const common = (list, get) => { const v = new Set(list.map(get)); return v.size === 1 ? [...v][0] : MIXED; };
  const change = (label, fn) => h.commit(label, (dd) => { for (const m of dd.dims || []) if (ids.includes(m.id)) fn(m); });
  const row = (label, name, first, value, apply) => h.field(ew(label), select(h, name, [...(value === MIXED ? [[MIXED, '—']] : []), ['', first], ...kinds()], value, (v) => { if (v !== MIXED) change(ew('mw1725.undo'), (m) => apply(m, v)); }));
  // a dimension with one end keeps its choice in end1
  if (!two.length) return [row('mw1725.end_one', 'end-one', ew('mw1725.as_sheet'), common(dims, (m) => m.end1 || m.end || ''), (m, v) => { delete m.end; put(m, 'end1', v); })];
  const both = (m, v) => { delete m.end1; delete m.end2; put(m, 'end', v); };
  const first = common(two, (m) => (m.end ? 'mw1725.as_both' : 'mw1725.as_sheet'));
  const sideFirst = ew(first === MIXED ? 'mw1725.as_both' : first);
  const side = (label, key, name) => row(label, name, sideFirst, common(two, (m) => m[key] || ''), (m, v) => { if (!oneEnded(m, shapeOf(m.id))) put(m, key, v); });
  return [row('mw1725.end_both', 'end-both', ew('mw1725.as_sheet'), common(dims, (m) => m.end || (oneEnded(m, shapeOf(m.id)) && m.end1) || (m.end1 && m.end1 === m.end2 ? m.end1 : '')), both),
    side('mw1725.end_start', 'end1', 'end-start'), side('mw1725.end_far', 'end2', 'end-far')];
}
