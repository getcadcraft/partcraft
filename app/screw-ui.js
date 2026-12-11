/* SPDX-License-Identifier: Apache-2.0 */
/**
 * screw-ui.js — the Hole panel's rows for a hole sized by its screw (0.14 MW.159): Screw size, Fit, the nut pocket's
 * numbers, and under them what is typed over (with Back to table), what has no table and what is only a starting value.
 * The model is screw-sizes.js. A size's label says "typed" or "starting value" itself, so it shows in the property grid too.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { ALL_SIZES, isInch, FITS, SCREW_KINDS, FIT_KINDS, screwValues, isTyped, applyScrew, setScrew, backToTable, typeOver } from './screw-sizes.js';

const STARTING = ['insert', 'selftap'];
const NAMES = { d: 'app.hole.diameter_mm', depth: 'app.props.depth_mm', cboreD: 'app.hole.cbore_d', cboreDepth: 'app.hole.cbore_depth', csinkD: 'ui.design.csink_d', csinkAngle: 'ui.design.csink_angle', nutAF: 'app.hole.nut_width', nutDepth: 'app.hole.nut_depth' };
/** The sizes the table fills for this hole that are on show. */
const filled = (f) => Object.keys(screwValues(f) || {}).filter((k) => k !== 'depth' || !f.through);

/** A size's label, saying when the number is typed over the table's, or is only a starting value. */
export function sizedLabel(f, key, label) {
  if (!f.screw || !filled(f).includes(key)) return label;
  if (isTyped(f, key)) return t('app.hole.typed_label', { label });
  return STARTING.includes(f.kind) ? t('app.hole.starting_label', { label }) : label;
}

export function screwRows(f, grid, { field, selectInput, set }) {
  if (!SCREW_KINDS.includes(f.kind)) return;
  const sizes = [['', t('app.hole.screw_none')], ...ALL_SIZES.map((s) => [s, isInch(s) ? t('app.hole.screw_inch', { size: s }) : s])];   // 0.14 MW.340: the Unified inch series after the metric one
  const size = selectInput(sizes, f.screw || '', (v) => set(t('app.hole.screw'), (g) => setScrew(g, v || null)));
  size.dataset.holeScrew = '';
  grid.push(...field(t('app.hole.screw'), size));
  if (f.screw && FIT_KINDS.includes(f.kind)) {
    const fit = selectInput(FITS.map((k) => [k, t('app.hole.fit.' + k)]), f.fit || 'normal', (v) => set(t('app.hole.fit'), (g) => { g.fit = v; applyScrew(g); }));
    fit.dataset.holeFit = '';
    grid.push(...field(t('app.hole.fit'), fit));
  }
}

export function nutRows(f, grid, { field, numInput, set }) {
  const row = (key, label, min, max) => grid.push(...field(sizedLabel(f, key, label),
    numInput(f[key], (v) => set(label, (g) => { g[key] = v; typeOver(g, key); if (key === 'gap') applyScrew(g); }), { min, max, key: f.id + '.' + key })));
  row('nutAF', t('app.hole.nut_width'), 0.000001, null);
  row('nutDepth', t('app.hole.nut_depth'), 0.000001, null);
  row('gap', t('app.hole.nut_gap'), 0, 5);
  row('turn', t('app.hole.nut_turn'), -360, 360);
}

export function screwNotes(f, grid, { btn, set }) {
  if (!SCREW_KINDS.includes(f.kind)) return;
  const note = (key, vars, data) => grid.push(el('span', { className: 'span pc-muted', dataset: data || {} }, t(key, vars)));
  if (f.kind === 'insert') note('app.hole.insert_needs', {}, { holeInsertNeeds: '' });   // 0.14 MW.340: what the wall and floor check asks for
  if (!f.screw && f.kind === 'insert') note('app.hole.screw_custom', {}, { holeCustom: '' });
  if (!f.screw) return;
  if (!screwValues(f)) { note('app.hole.no_table', { size: f.screw }, { holeNoTable: '' }); return; }
  if (f.kind === 'insert') note('app.hole.start_insert', {}, { holeStarting: '' });
  else if (f.kind === 'selftap') note('app.hole.start_selftap', {}, { holeStarting: '' });
  else if (f.kind === 'cbore') note('app.hole.cbore_note');
  else if (f.kind === 'nut') note('app.hole.nut_note');
  for (const key of filled(f)) {
    if (!isTyped(f, key)) continue;
    const back = btn(t('app.hole.back'), () => set(t('app.hole.back'), (g) => backToTable(g, key)), 'pc-linkbtn');
    back.dataset.holeBack = key;
    grid.push(el('span', { className: 'span pc-muted' }, t('app.hole.typed_line', { label: t(NAMES[key]) }), ' ', back));
  }
}
